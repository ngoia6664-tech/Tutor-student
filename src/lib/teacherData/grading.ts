// Hàm THUẦN cho trang Chấm bài (C3-2): dòng Supabase → kiểu giao diện mẫu, điểm máy chấm, kiểm điểm nhập. Không gọi mạng.
// Test: tests/teacherGrading.test.js. Luật điểm lấy đúng app cũ (AssignmentTracking.jsx GradeCard, src/lib/exam.js, assignments.js).
import { UNGROUPED, assignmentKind, vnDate } from './map'
import { recState } from '../studentReport.js'
import { exactScore, groupExercises, hasAnswerContent, maxScores, questionTotal } from '../exam.js'
import { autoShare, blankMatches, questionResult } from '../questionResult.js'
import { isSubmittedLate } from '../../teacher-new/utils/trackingUtils'
import type { GradingQuestion, GradingSubmission } from './index'

// Một bài nộp = một dòng assignment_recipients. Mã trên giao diện "<assignment_id>:<student_id>" chỉ là địa chỉ gửi lên máy chủ:
// quyền chấm do RLS quyết (teaches(student) và bài mình đọc được), không tin mã từ giao diện.
export const submissionId = (assignmentId: string, studentId: string) => `${assignmentId}:${studentId}`
export function parseSubmissionId(id: string): { assignmentId: string; studentId: string } {
  const parts = String(id).split(':')
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new Error('Mã bài nộp không hợp lệ.')
  return { assignmentId: parts[0], studentId: parts[1] }
}

export interface QueueRow {
  assignment_id: string
  student_id: string
  status: string
  score: number | string | null
  feedback: string | null
  submitted_at: string | null
  started_at: string | null
  submission_path: string | null
  attempt_no: number | null
  assignment: { id: string; title: string; type?: string | null; is_exam?: boolean | null; due_date?: string | null; exam_settings?: { assignment_id: string } | { assignment_id: string }[] | null } | null
  student: { id: string; full_name: string | null } | null
}

/** Một dòng teacher_review_states (SQL GOP-Y-2) */
export interface ReviewState {
  assignment_id: string
  student_id: string
  attempt_no: number
  auto_graded: boolean
  reviewed_at: string | null
  review_count: number
}

const avatarOf = (id: string) => [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % 6

/** Phút làm bài (làm tròn lên) như minutesUsed (src/lib/exam.js); thiếu mốc giờ → NaN (giao diện hiện "—") */
function minutes(start: string | null, end: string | null): number {
  if (!start || !end) return NaN
  return Math.max(0, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 60000))
}

const shortTime = (d: string | null) =>
  d ? new Date(d).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—'

export const isCommonExam = ({ assignment }: Pick<QueueRow, 'assignment'>) => {
  const settings = assignment?.exam_settings
  return Boolean(Array.isArray(settings) ? settings.length : settings)
}

/** Có thể là nộp trắng máy tự ghi 0 điểm: Kiểm tra chung, 0 điểm, không ảnh (thư mục "-none"). Còn phải xem câu trả lời: blankSubmissions. */
export const maybeBlank = (r: QueueRow) =>
  isCommonExam(r) && r.status === 'checked' && Number(r.score) === 0 && Boolean(r.submission_path?.endsWith('-none'))

/** Mã bài nộp trắng trong số các dòng maybeBlank. answers: câu trả lời đã lưu của chúng (cùng luật exam_answers_blank). */
export function blankSubmissions(rows: QueueRow[], answers: { assignment_id: string; student_id: string; answer: unknown }[]): Set<string> {
  const answered = new Set(answers.filter((a) => hasAnswerContent(a.answer)).map((a) => submissionId(a.assignment_id, a.student_id)))
  return new Set(rows.map((r) => submissionId(r.assignment_id, r.student_id)).filter((id) => !answered.has(id)))
}

/** Hàng đợi chấm: dòng đã nộp (done = chờ chấm, checked = đã chấm), mới nộp trước, thiếu giờ nộp xếp cuối. Câu hỏi để trống: mở bài mới tải (gradingDetail). */
/** groupOf: học sinh → ID nhóm (G5-06: lọc theo ID, hai nhóm trùng tên không bị gộp). reviews: hai lượt đọc riêng nên ghép theo cả lượt làm */
export function toGradingQueue(rows: QueueRow[], classOf: Record<string, string>, groupOf: Record<string, string | null> = {}, blank = new Set<string>(), reviews: ReviewState[] = []): GradingSubmission[] {
  const reviewOf = new Map(reviews.map((v) => [`${submissionId(v.assignment_id, v.student_id)}:${v.attempt_no}`,
    { autoGraded: v.auto_graded, reviewedAt: v.reviewed_at, reviewCount: v.review_count }]))
  return rows
    .filter((r) => r.assignment && ['done', 'checked'].includes(recState(r, null)))
    .sort((a, b) => (Date.parse(b.submitted_at!) || 0) - (Date.parse(a.submitted_at!) || 0))
    .map((r) => ({
      id: submissionId(r.assignment_id, r.student_id),
      studentId: r.student_id,
      studentName: r.student?.full_name || 'Học sinh',
      className: classOf[r.student_id] || UNGROUPED,
      classId: groupOf[r.student_id] || '',
      avatar: avatarOf(r.student_id),
      examId: r.assignment_id,
      examTitle: r.assignment!.title,
      kind: assignmentKind(r.assignment!),
      submittedAt: shortTime(r.submitted_at),
      submittedAtIso: r.submitted_at,
      durationMinutes: minutes(r.started_at, r.submitted_at),
      status: r.status === 'checked' ? 'graded' : 'pending',
      score: r.status === 'checked' && r.score !== null ? Number(r.score) : null,
      autoSuggested: NaN,
      feedback: r.feedback || '',
      questions: [],
      attemptNumber: r.attempt_no ?? undefined,
      isThpt: !!r.assignment!.is_exam,
      commonExam: isCommonExam(r),
      dueDate: vnDate(r.assignment!.due_date),
      isLate: !isCommonExam(r) && isSubmittedLate(r.submitted_at, r.assignment!.due_date),
      isBlank: blank.has(submissionId(r.assignment_id, r.student_id)),
      submissionPath: r.submission_path,
      loaded: false,
      ...reviewOf.get(`${submissionId(r.assignment_id, r.student_id)}:${r.attempt_no}`),
    }))
}

/** Một câu như fetchAssignmentFull (src/lib/assignments.js) trả về */
export interface FullExercise {
  id: string
  kind: string
  question_md: string | null
  options: unknown
  correct: unknown
  answer_md: string
  method_md: string
  max_score?: number | string | null
}
export interface AnswerRow {
  answer?: Record<string, unknown> | null
  is_correct?: boolean | null
  points?: number | string | null
}

const KIND_TYPE: Record<string, string> = { mcq: 'Trắc nghiệm', true_false: 'Đúng / Sai', short: 'Trả lời ngắn', fill_blank: 'Điền khuyết', essay: 'Tự luận' }
const AUTO = ['mcq', 'fill_blank', 'true_false', 'short'] // như AUTO_KINDS
const round2 = (n: number) => Math.round(n * 100) / 100
type Opt = { label?: string; id?: string; text?: string; statement?: string }
const optsOf = (ex: FullExercise): Opt[] => (Array.isArray(ex.options) ? (ex.options as Opt[]) : [])
const tfText = (v: unknown) => (v === true || v === 'true' ? 'Đúng' : v === false || v === 'false' ? 'Sai' : '—')
const objOf = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const own = (o: Record<string, unknown>, k: string) => (Object.hasOwn(o, k) ? o[k] : undefined)
const optText = (o: Opt) => String(o?.statement ?? o?.text ?? '')
const blankText = (v: unknown) => String(v ?? '').trim() || '—'

/** Từng ý (Đúng/Sai, Điền khuyết) theo thứ tự options; giữ nguyên LaTeX trong text. Loại câu khác → null. Ô điền khuyết chưa khớp là null: cách viết khác vẫn có thể đúng. */
function itemsOf(ex: FullExercise, a?: AnswerRow): GradingQuestion['items'] {
  if (ex.kind === 'true_false') {
    const tf = objOf(a?.answer?.tf)
    const key = objOf(ex.correct)
    return optsOf(ex).map((o) => {
      const id = String(o?.id ?? '')
      const student = tfText(own(tf, id))
      const correct = tfText(own(key, id))
      return { id, text: optText(o), student, correct, isCorrect: correct === '—' ? null : student === correct }
    })
  }
  if (ex.kind === 'fill_blank') {
    const blanks = objOf(a?.answer?.blanks)
    const key = objOf(ex.correct)
    return optsOf(ex).map((o) => {
      const id = String(o?.id ?? '')
      return { id, text: optText(o), student: blankText(own(blanks, id)), correct: blankText(own(key, id)), isCorrect: blankMatches(id, own(key, id), a) || null }
    })
  }
  return null
}

/** Câu trả lời / đáp án ({ choice } | { tf } | { blanks } | { text } như ExerciseBody) → một dòng chữ */
export function answerText(ex: FullExercise, value: unknown): string {
  if (value == null || typeof value !== 'object') return ''
  const v = value as Record<string, unknown>
  if (ex.kind === 'mcq') return String(v.choice ?? '')
  if (ex.kind === 'true_false' && v.tf && typeof v.tf === 'object') {
    const tf = v.tf as Record<string, unknown>
    return optsOf(ex).map((o) => `${o.id}) ${tfText(tf[o.id!])}`).join(' · ')
  }
  if (ex.kind === 'fill_blank' && v.blanks && typeof v.blanks === 'object') {
    const b = v.blanks as Record<string, unknown>
    return optsOf(ex).map((o) => `(${o.id}) ${String(b[o.id!] ?? '').trim() || '—'}`).join(' · ')
  }
  return String(v.text ?? '').trim()
}

/** Đáp án đúng: cột correct (cùng dạng câu trả lời) hoặc lời giải answer_md (tự luận) */
function keyText(ex: FullExercise): string {
  const c = ex.correct
  if (c != null) {
    if (ex.kind === 'mcq' || ex.kind === 'short') return String(c)
    if (ex.kind === 'true_false') return answerText(ex, { tf: c })
    if (ex.kind === 'fill_blank') return answerText(ex, { blanks: c })
  }
  return ex.answer_md || 'Chưa nhập đáp án'
}

/**
 * Câu hỏi + điểm từng câu, đúng thứ tự và số câu học sinh thấy (đề thi: Phần I, II, III, câu khác). Điểm tối đa theo maxScores (chưa làm tròn: màn hình tự làm tròn khi hiện, đừng cộng số đã làm tròn).
 * Điểm máy: đề thi = điểm THPT máy chủ tính (submission_answers.points); bài thường = điểm câu × autoShare.
 * saved: điểm giáo viên đã lưu theo mã câu; graded: bài đã có điểm tổng (không nhắc xem lại nữa); hasImages: đọc được ảnh nộp kèm (chỉ dùng cho result).
 */
export function toGradingQuestions(
  exercises: FullExercise[],
  answers: Record<string, AnswerRow>,
  isExam: boolean,
  notes: Record<string, string> = {},
  saved: Record<string, number | string> = {},
  graded = false,
  hasImages = false
): GradingQuestion[] {
  const max = maxScores(exercises, isExam)
  const maxOf = new Map(exercises.map((ex, i) => [ex, max[i]]))
  const shown: { ex: FullExercise; no: number; part: GradingQuestion['part'] }[] = groupExercises(exercises, isExam)
    .flatMap(({ part, items }) => items.map((item) => ({ ...item, part: part && { roman: part.roman, title: part.title } })))
  return shown.map(({ ex, no: partNo, part }, i) => {
    const a = answers[ex.id]
    const maxScore = maxOf.get(ex)!
    const isCorrect = a?.is_correct ?? null
    const autoScore = !AUTO.includes(ex.kind) || (isExam && !maxScore) ? null
      : isExam ? Number(a?.points || 0) : maxScore * autoShare(ex.kind, ex.correct, a)
    const teacherScore = saved[ex.id] === undefined ? null : exactScore(Number(saved[ex.id]), maxScore)
    return {
      no: i + 1,
      part,
      partNo,
      exerciseId: ex.id,
      type: KIND_TYPE[ex.kind] || 'Tự luận',
      prompt: ex.question_md || '',
      studentAnswer: answerText(ex, a?.answer) || '(Không trả lời)',
      correctAnswer: keyText(ex),
      methodMd: ex.method_md || '',
      maxScore,
      score: teacherScore ?? autoScore ?? 0,
      autoScore,
      teacherScore,
      needsReview: !graded && teacherScore === null && isCorrect === null && (ex.kind === 'essay' || ex.kind === 'fill_blank'),
      isCorrect,
      result: questionResult(ex, a, ex.correct, teacherScore === null ? null : { score: teacherScore, maxScore }, isExam, hasImages),
      teacherNote: notes[ex.id] || '',
      options: ex.kind === 'mcq' ? optsOf(ex).map((o) => `${o.label}. ${o.text ?? ''}`) : undefined,
      items: itemsOf(ex, a),
    }
  })
}

/** "Dùng điểm máy chấm" (cả app cũ): tổng điểm máy của từng câu, chưa gồm câu giáo viên tự chấm. null = không câu nào máy chấm. */
export function suggestedScore(exercises: FullExercise[], answers: Record<string, AnswerRow>, isExam: boolean): number | null {
  const auto = toGradingQuestions(exercises, answers, isExam).flatMap(({ autoScore, maxScore }) => autoScore === null ? [] : [{ score: autoScore, maxScore }])
  return auto.length ? questionTotal(auto, isExam) : null
}

/** Điểm giáo viên nhập (thang 10 như ô "Điểm (thang 10)" của app cũ; nhận cả dấu phẩy). Sai → báo lỗi, không gửi gì. */
export function checkScore(raw: string | number): number {
  const s = String(raw).trim().replace(',', '.')
  const n = s === '' ? NaN : Number(s)
  if (!Number.isFinite(n) || n < 0 || n > 10) throw new Error('Điểm phải là số từ 0 đến 10.')
  return round2(n)
}
