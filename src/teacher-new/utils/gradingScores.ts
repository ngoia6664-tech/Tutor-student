// Điểm từng câu ở trang Chấm bài: đọc ô điểm, nhãn từng câu, tổng và những gì gửi khi lưu. Hàm thuần.
import { questionTotal, type GradingQuestion } from '../../lib/teacherData'
import type { QuestionResult } from '../../lib/questionResult.js'
import type { GradingQuestionItem, GradingSubmission } from '../data/mockData'

/** Câu trong hàng đợi: đã tải chi tiết thì có đủ trường của GradingQuestion. */
export type Question = GradingQuestionItem & Partial<GradingQuestion>
/** Chữ đã gõ trong ô điểm, theo mã câu. Không có khóa = chưa đụng tới. */
export type ScoreEdits = Record<string, string>

export function questionLabel(q: Pick<Question, 'no' | 'part' | 'partNo'>): string {
  return q.part ? `${q.part.roman ? `Phần ${q.part.roman}` : 'Câu khác'} · Câu ${q.partNo ?? q.no}` : `Câu ${q.no}`
}

export function nextInAssignment<T extends { id: string; examId?: string; examTitle: string; status: string }>(rows: T[], current: T) {
  const same = rows.filter((q) => q.id !== current.id && q.status === 'pending' &&
    (current.examId ? q.examId === current.examId : q.examTitle === current.examTitle))
  const index = rows.findIndex((q) => q.id === current.id)
  return same.find((q) => rows.indexOf(q) > index) ?? same[0]
}

const round2 = (n: number) => Math.round(n * 100) / 100
const round3 = (n: number) => Math.round(n * 1000) / 1000

export const questionKey = (q: Question) => q.exerciseId ?? String(q.no)
export const fmtPoints = (n: number) => String(round3(n)).replace('.', ',')

/** Lời phê khác bản đã lưu, theo mã câu ('' = xóa). */
export const changedNotes = (questions: Question[], edits: Record<string, string>): Record<string, string> =>
  Object.fromEntries(questions.flatMap((q) => {
    const text = edits[questionKey(q)]?.trim()
    return text === undefined || text === (q.teacherNote ?? '').trim() ? [] : [[questionKey(q), text]]
  }))

/** '' = 0. null: không nhận (âm, không phải số, vượt điểm tối đa). Gõ đúng số đang hiện của mức tối đa (1,667 cho 10/6) là trọn điểm. */
export function parsePoints(text: string, maxScore: number): number | null {
  const t = text.trim().replace(',', '.')
  if (!/^\d*\.?\d{0,3}$/.test(t)) return null
  const n = t === '.' ? 0 : Number(t)
  if (n === round3(maxScore) || n === round2(maxScore)) return maxScore
  return n <= maxScore ? n : null
}

/** Ô chưa sửa: nguyên q.score, không làm tròn. */
export function pointsOf(q: Question, edits: ScoreEdits): number {
  const text = edits[questionKey(q)]
  return text === undefined ? q.score : parsePoints(text, q.maxScore) ?? 0
}

const isEssay = (q: Question) => /Tự luận|Tính toán/.test(q.type)

/** Câu cần giáo viên xem mà chưa có điểm nào của giáo viên. Không phải câu sai. */
export const isUnseen = (q: Question, edits: ScoreEdits) =>
  !edits[questionKey(q)]?.trim() && q.teacherScore == null &&
  // Tự luận "bỏ trống" vẫn nhắc: bài viết tay có thể nằm trong ảnh
  (q.result ? q.result === 'review' || (q.result === 'blank' && isEssay(q))
    : Boolean(q.needsReview || q.autoScore == null || (q.isCorrect === null && (isEssay(q) || q.type.includes('Điền khuyết')))))

/** Chữ trong ô điểm. Câu chưa xem mà máy chưa cho điểm nào thì để trống, không điền 0. */
export const scoreText = (q: Question, edits: ScoreEdits) =>
  edits[questionKey(q)] ?? (q.teacherScore == null && (q.autoScore === null || (!q.score && isUnseen(q, edits))) ? '' : fmtPoints(q.score))

const isEmptyAnswer = (text: string) => ['', '—', '(Không trả lời)'].includes(text.trim())

/** Kết quả máy chấm. Vừa lưu, chưa đọc lại được `result` thì suy từ đúng/sai và điểm máy đã có, không chắc thì 'review'. */
function machineResult(q: Question): QuestionResult {
  if (q.result) return q.result
  if (q.items?.length ? q.items.every((item) => isEmptyAnswer(item.student)) : isEmptyAnswer(q.studentAnswer)) return 'blank'
  if (q.isCorrect) return 'correct'
  if ((q.autoScore ?? (q.isCorrect === false ? q.score : 0)) > 0) return 'partial'
  return q.isCorrect === false ? 'wrong' : 'review'
}

/** Kết quả đang hiện: điểm giáo viên (đang gõ hoặc đã lưu) quyết định trước, rồi mới tới máy. hasPhotos: em có nộp ảnh bài làm. */
export function resultOf(q: Question, edits: ScoreEdits = {}, hasPhotos = false): QuestionResult {
  const machine = machineResult(q)
  const given = edits[questionKey(q)]?.trim() ? pointsOf(q, edits) : q.teacherScore
  if (given != null && q.maxScore > 0) {
    return given >= q.maxScore ? 'correct' : given > 0 ? 'partial' : machine === 'blank' && !(hasPhotos && isEssay(q)) ? 'blank' : 'wrong'
  }
  return machine === 'blank' && hasPhotos && isEssay(q) ? 'review' : machine
}

const RESULTS: Record<QuestionResult, { text: string; tone: '' | 'is-ok' | 'is-bad' | 'is-warn' }> = {
  correct: { text: 'Đúng', tone: 'is-ok' },
  partial: { text: 'Đúng một phần', tone: 'is-warn' },
  wrong: { text: 'Sai', tone: 'is-bad' },
  blank: { text: 'Bỏ trống', tone: '' },
  review: { text: 'Cần xem', tone: 'is-warn' },
}

export function questionStatus(q: Question, edits: ScoreEdits = {}, hasPhotos = false) {
  const result = resultOf(q, edits, hasPhotos)
  const { text, tone } = RESULTS[result]
  const cells = q.type.includes('Điền khuyết') && result !== 'correct' && result !== 'blank' ? q.items ?? [] : []
  return { result, tone, text: cells.length ? `${text} · khớp ${cells.filter((c) => c.isCorrect).length}/${cells.length} ô` : text }
}

/**
 * @param totalInput chữ gõ thẳng ở ô Tổng điểm; null = đi theo tổng các câu (hoặc điểm đã lưu)
 * @param canSave máy chủ nhận điểm từng câu
 */
export function gradePlan(
  submission: Pick<GradingSubmission, 'status' | 'score' | 'isThpt' | 'questions'>,
  edits: ScoreEdits,
  totalInput: string | null,
  canSave: boolean,
) {
  const questions = submission.questions as Question[]
  const pending = submission.status === 'pending'
  const sum = canSave && questions.length
    ? questionTotal(questions.map((q) => ({ score: pointsOf(q, edits), maxScore: q.maxScore })), !!submission.isThpt)
    : null
  const edited = questions.some((q) => edits[questionKey(q)] !== undefined)
  const follows = sum !== null && (edited || pending)
  const auto = follows ? sum : submission.score
  const typed = totalInput?.trim().replace(',', '.')
  const total = typed === undefined ? auto ?? NaN : typed === '' ? NaN : Number(typed)
  const overrides = sum !== null && totalInput !== null && total !== sum
  const scores = follows && !overrides
    ? Object.fromEntries(questions.map((q) => [q.exerciseId!, pointsOf(q, edits)]))
    : undefined
  // Câu 0 điểm (tự luận trong đề thi) không nhập được: hết nhắc khi giáo viên đã gõ Tổng điểm.
  const unseen = sum === null ? [] : questions.filter((q) => isUnseen(q, edits) && (q.maxScore > 0 || (q.needsReview && totalInput === null)))

  const warnings: string[] = []
  const hadScores = questions.some((q) => q.teacherScore != null)
  const dropsScores = overrides && (edited || (total !== submission.score && (pending || hadScores)))
  if ((scores || (overrides && pending)) && unseen.length) {
    warnings.push(`Còn ${unseen.map(questionLabel).join(', ')} chưa xem. Điểm các câu này đang tính như ô đang hiện (ô trống = 0).`)
  }
  if (dropsScores) {
    warnings.push(`Tổng điểm gõ tay khác tổng các câu (${fmtPoints(sum!)}). Lưu sẽ xóa điểm từng câu, chỉ giữ Tổng điểm.`)
  }
  if (scores && !pending && !hadScores && total !== submission.score) {
    warnings.push(`Bài này chưa có điểm từng câu: Tổng điểm sẽ đổi từ ${fmtPoints(submission.score ?? 0)} thành ${fmtPoints(total)}.`)
  }
  return { sum, total, overrides, scores, unseen, warnings }
}
