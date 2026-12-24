import { maxScores, questionLabels } from '../exam.js'

export type AssignKind = 'assignment' | 'lesson' | 'course'

export type ExamSchedule = { opensAt: string | null; closesAt: string; publishAt: string | null }

export interface AssignSelection {
  kind: AssignKind
  id: string
  studentIds: string[]
  groupId?: string
  timing?: { dueDate: string; timeLimit: string; previous: { dueDate: string; timeLimit: string } }
  /** publishAt (giờ công bố điểm và đáp án): bỏ trống = giờ đóng + 30 phút, hoặc giữ giờ đã đặt trước đó. Sớm nhất: giờ đóng + 1 phút. */
  examSchedule?: { opensAt: string; closesAt: string; publishAt?: string | null; previous: ExamSchedule | null }
}

/** Em đang có bài này chưa, do ai giao. Tính theo họ bài: em còn giữ bản cũ vẫn là đã có. */
export interface RecipientState {
  studentId: string
  /** unknown: đã có bài nhưng dòng giao không còn ghi ai giao */
  source: 'none' | 'mine' | 'other' | 'course' | 'unknown'
  /** null = không rõ: chưa thấy lượt làm, nhưng em có thể đã lưu nháp mà máy chủ không cho giáo viên đọc.
   *  source 'other' và worked true: bấm giao thì người chấm giữ nguyên, em không thành của mình. */
  worked: boolean | null
}

export interface RecipientStateRow {
  student_id: string
  assigned_by: string[]
  from_course: boolean
  status: string
  started_at: string | null
  attempt_no: number | null
}

/** @param common Kiểm tra chung: chỉ lưu nháp được sau khi bấm Bắt đầu, nên chưa bắt đầu là chắc chắn chưa làm */
export function recipientStates(studentIds: string[], rows: RecipientStateRow[], teacherId: string, common: boolean): RecipientState[] {
  const byStudent = new Map(rows.map((row) => [row.student_id, row]))
  return studentIds.map((studentId) => {
    const row = byStudent.get(studentId)
    if (!row) return { studentId, source: 'none', worked: false }
    const worked = row.status !== 'todo' || Boolean(row.started_at) || row.attempt_no > 0
    return {
      studentId, worked: worked || (common ? false : null),
      source: row.assigned_by.includes(teacherId) ? 'mine' : row.assigned_by.length ? 'other' : row.from_course ? 'course' : 'unknown',
    }
  })
}

export interface AssignOptions {
  groups: { id: string; name: string }[]
  students: { id: string; name: string; groupId: string | null; grade: number | null }[]
  recipients: string[]
  /** Từng em trong students, cùng thứ tự. null: bài giảng, khóa học. */
  recipientStates: RecipientState[] | null
  timing: { dueDate: string; timeLimit: string; editable: boolean; isExam: boolean } | null
  examSchedule?: ExamSchedule | null
  /** Điểm tối đa từng câu để xem trước khi giao (đã chia đều nếu bài không đặt riêng). null: bài giảng, khóa học. */
  questions: QuestionMaxScore[] | null
}

/** maxScore chưa làm tròn (10/3): làm tròn khi hiện */
export interface QuestionMaxScore {
  exerciseId: string
  no: string
  kind: string
  maxScore: number
}

export interface QuestionMaxScores {
  questions: QuestionMaxScore[]
  /** true: giáo viên đã đặt riêng; false: đang chia đều (để ô trống) hoặc đề thi */
  custom: boolean
  /** Lý do không đổi được mức điểm, hiện cho giáo viên và để ô chỉ xem. null: đổi được */
  lockReason: string | null
}

export const EXAM_SCORES_LOCK = 'Đề thi dùng thang điểm THPT, không đặt điểm từng câu.'

/** @param rows câu theo đúng thứ tự trong bài */
export function questionMaxScores(rows: { id: string; kind: string; max_score?: number | null }[], isExam: boolean): QuestionMaxScore[] {
  const labels: Record<string, string> = questionLabels(rows, isExam)
  const max = maxScores(rows, isExam)
  return rows.map((e, i) => ({ exerciseId: e.id, no: labels[e.id], kind: e.kind, maxScore: max[i] }))
}

export function checkExamSchedule(opensAt: string, closesAt: string) {
  if (!Number.isFinite(Date.parse(opensAt)) || !Number.isFinite(Date.parse(closesAt))) {
    throw new Error('Hãy nhập đủ Giờ mở đề và Giờ đóng.')
  }
  if (Date.parse(closesAt) <= Date.parse(opensAt)) throw new Error('Giờ đóng phải sau Giờ mở đề.')
  if (Date.parse(closesAt) <= Date.now()) throw new Error('Giờ đóng phải ở tương lai.')
}

export function checkExamPublish(closesAt: string, publishAt: string) {
  if (!Number.isFinite(Date.parse(publishAt))) throw new Error('Giờ công bố đáp án không hợp lệ.')
  if (Date.parse(publishAt) < Date.parse(closesAt) + 60_000) throw new Error('Giờ công bố phải sau Giờ đóng ít nhất 1 phút.')
}

export function sameExamSchedule(a: Pick<ExamSchedule, 'opensAt' | 'closesAt'> | null, b: typeof a) {
  const time = (value: string | null) => value === null ? null : Date.parse(value)
  return a === null || b === null ? a === b
    : time(a.opensAt) === time(b.opensAt) && time(a.closesAt) === time(b.closesAt)
}

export interface AssignResult {
  recipientCount: number
  addedCount: number
  keptGraderCount?: number
  settingsError?: string
}

export function checkAssignSelection(kind: string, id: string, studentIds: string[]) {
  if (!['assignment', 'lesson', 'course'].includes(kind)) throw new Error('Loại học liệu không hợp lệ.')
  const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i
  if (!uuid.test(id) || studentIds.some((studentId) => !uuid.test(studentId))) throw new Error('Mã học liệu hoặc học sinh không hợp lệ.')
  if (!studentIds.length) throw new Error('Hãy chọn lớp có học sinh hoặc chọn ít nhất một học sinh.')
  return [...new Set(studentIds.map((studentId) => studentId.toLowerCase()))]
}

export function checkAssignmentTiming({ dueDate, timeLimit }: { dueDate: string; timeLimit: string }, isExam: boolean) {
  if (dueDate) {
    const date = new Date(`${dueDate}T00:00:00Z`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dueDate || dueDate.startsWith('0000')) {
      throw new Error('Hạn nộp không hợp lệ.')
    }
  }
  const minutes = timeLimit.trim() ? Number(timeLimit) : null
  if (minutes !== null && (!isExam || !/^\d+$/.test(timeLimit.trim()) || minutes < 1 || minutes > 600)) {
    throw new Error(isExam ? 'Thời gian làm bài phải từ 1 đến 600 phút.' : 'Chỉ đề thi có giới hạn thời gian.')
  }
  return { due_date: dueDate || null, time_limit_minutes: minutes }
}

type CourseLink = { course_id: string; chapter_id: string }
type CourseRecipient = { course_id: string; student_id: string }
type CourseHidden = { course_id: string; assignment_id: string }
export type AssignmentClaim = {
  student_id: string
  assigned_by: string[]
  from_course: boolean
  assignment: { id: string; hidden: boolean; chapter: { id: string; course_id: string | null } | null } | null
}

/** Dòng giao qua khóa không có mã khóa. Ghép chủ đề gốc và chủ đề được liên kết theo từng học sinh. */
export function myAssignmentRows<T extends AssignmentClaim>(
  rows: T[], teacherId: string, courses: CourseRecipient[], links: CourseLink[], hidden: CourseHidden[]
): T[] {
  const claimed = new Set(courses.map((r) => `${r.student_id}:${r.course_id}`))
  const exclusions = new Set(hidden.map((r) => `${r.assignment_id}:${r.course_id}`))
  const linked = new Map<string, string[]>()
  for (const r of links) {
    const courseIds = linked.get(r.chapter_id) || []
    courseIds.push(r.course_id)
    linked.set(r.chapter_id, courseIds)
  }
  return rows.filter((r) => {
    if (r.assigned_by.includes(teacherId)) return true
    const chapter = r.assignment?.chapter
    if (!r.from_course || r.assigned_by.length || !chapter || r.assignment?.hidden) return false
    const courseIds = [chapter.course_id, ...(linked.get(chapter.id) || [])]
    return courseIds.some((id) => id && claimed.has(`${r.student_id}:${id}`) && !exclusions.has(`${r.assignment?.id}:${id}`))
  })
}
