import { classKeyOf, examKeyOf } from '../../lib/teacherData/gradingFilter'
import type { GradingSubmission } from '../data/mockData'
import { nextInAssignment } from './gradingScores'

type Row = GradingSubmission & { isBlank?: boolean }

export function matchesName(q: Row, query: string) {
  const text = query.trim().toLowerCase()
  return !text || q.studentName.toLowerCase().includes(text) || q.studentId.toLowerCase().includes(text)
}

/** Danh sách bài nộp: gom theo bài tập (bài có em nộp sớm đứng trước), nộp trắng xếp cuối. ‹ › đi đúng thứ tự `ordered`. */
export function groupSubmissions<T extends Row>(rows: T[]) {
  const byExam = new Map<string, T[]>()
  const blanks: T[] = []
  for (const row of rows) {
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
  const { groups } = groupSubmissions(queue.filter((q) => q.id === current.id || isWaiting(q)))
  const at = Math.max(0, groups.findIndex((g) => g.key === examKeyOf(current)))
  const inClass = (q: T) => classValue === 'all' || classKeyOf(q) === classValue
  const search = (ok: (q: T) => boolean) => {
    for (const { key, rows } of [...groups.slice(at), ...groups.slice(0, at)]) {
      const open = rows.filter((q) => q.id === current.id || ok(q))
      const hit = key === examKeyOf(current) ? nextInAssignment(open, current) : open[0]
      if (hit) return hit
    }
  }
  const named = groups.flatMap((g) => g.rows).filter((q) => q.id === current.id || (inClass(q) && matchesName(q, query)))
  return nextInAssignment(named, current) ?? search(inClass) ?? search(() => true)
}
