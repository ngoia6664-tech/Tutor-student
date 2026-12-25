import { classKeyOf, examKeyOf } from '../../lib/teacherData/gradingFilter'
import type { GradingSubmission as TeacherSubmission } from '../../lib/teacherData'
import type { GradingSubmission } from '../data/mockData'
import { nextInAssignment } from './gradingScores'

type Row = GradingSubmission & Partial<Pick<TeacherSubmission, 'submittedAtIso' | 'isBlank'>>

export function matchesName(q: Row, query: string) {
  const text = query.trim().toLowerCase()
  return !text || q.studentName.toLowerCase().includes(text) || q.studentId.toLowerCase().includes(text)
}

const submittedTime = (q: Row) => Date.parse(q.submittedAtIso ?? '') || 0
/** Mới nộp trước; thiếu giờ nộp gốc thì giữ thứ tự của hàng đợi. */
const newestFirst = <T extends Row>(rows: T[]) => [...rows].sort((a, b) => submittedTime(b) - submittedTime(a))

export type GradingTab = 'pending' | 'auto' | 'graded'
/** canReview: nguồn dữ liệu lưu được dấu "đã xem"; không thì bài máy chấm vẫn nằm ở Đã chấm. */
export const tabOf = (q: Row, canReview: boolean): GradingTab =>
  q.status === 'pending' ? 'pending' : canReview && q.autoGraded && !q.isBlank ? 'auto' : 'graded'

/** Mục Máy đã chấm: bài còn câu cần xem đứng đầu. Không xếp theo đã xem / chưa xem để bấm "Đã xem" bài không nhảy chỗ. */
export const orderAuto = <T extends Row>(rows: T[]) =>
  newestFirst(rows).sort((a, b) => Number(!!b.reviewCount) - Number(!!a.reviewCount))

/** Bài tập gần nhất có em nộp, theo lớp đang chọn. Chưa có giờ nộp gốc thì trả rỗng, không đoán. */
export function recentExams<T extends Row>(queue: T[], classValue: string, count = 3) {
  const rows = newestFirst(queue.filter((q) => submittedTime(q) && (classValue === 'all' || classKeyOf(q) === classValue)))
  return [...new Set(rows.map(examKeyOf))].slice(0, count).map((key) => {
    const same = rows.filter((q) => examKeyOf(q) === key)
    return { key, latest: same[0], students: new Set(same.map((q) => q.studentId)).size }
  })
}

/** Danh sách bài nộp: gom theo bài tập (bài có em vừa nộp đứng trước), nộp trắng xếp cuối. ‹ › đi đúng thứ tự `ordered`. */
export function groupSubmissions<T extends Row>(rows: T[]) {
  const byExam = new Map<string, T[]>()
  const blanks: T[] = []
  for (const row of newestFirst(rows)) {
    if (row.isBlank) blanks.push(row)
    else {
      const key = examKeyOf(row)
      if (!byExam.has(key)) byExam.set(key, [])
      byExam.get(key)!.push(row)
    }
  }
  const groups = [...byExam].map(([key, list]) => ({ key, rows: list }))
  return { groups, blanks, ordered: [...groups.flatMap((g) => g.rows), ...blanks] }
}

/** Còn chờ thầy cô chấm: nộp trắng không tính. */
export const isWaiting = (q: Row) => q.status === 'pending' && !q.isBlank

/** "Lưu & Tiếp" sang bài nào: cùng đề rồi tới đề kế tiếp; lớp đang lọc trước, hết mới sang lớp khác. undefined = đã chấm hết. */
export function nextToGrade<T extends Row>(queue: T[], current: T, classValue: string, query: string): T | undefined {
  const inClass = (q: T) => classValue === 'all' || classKeyOf(q) === classValue
  // Lọc rồi mới gom, để thứ tự đề giống hệt danh sách đang thấy
  const waiting = (ok: (q: T) => boolean) => groupSubmissions(queue.filter((q) => q.id === current.id || (isWaiting(q) && ok(q)))).groups
  const search = (ok: (q: T) => boolean) => {
    const groups = waiting(ok)
    const at = Math.max(0, groups.findIndex((g) => g.key === examKeyOf(current)))
    for (const { key, rows } of [...groups.slice(at), ...groups.slice(0, at)]) {
      const hit = key === examKeyOf(current) ? nextInAssignment(rows, current) : rows[0]
      if (hit) return hit
    }
  }
  const named = waiting((q) => inClass(q) && matchesName(q, query)).flatMap((g) => g.rows)
  return nextInAssignment(named, current) ?? search(inClass) ?? search(() => true)
}
