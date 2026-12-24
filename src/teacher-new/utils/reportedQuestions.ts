import type { QuestionReport, ReportedQuestion } from '../../lib/teacherData'

export const questionKey = (q: ReportedQuestion) => `${q.assignmentId}/${q.exercise.id}`
export function reportQuestionLabel(no: string) {
  const part = /^([IVXLCDM]+)\.(\d+)$/.exec(no)
  return part ? `Phần ${part[1]} · Câu ${part[2]}` : `Câu ${no}`
}
export const reportsInTab = (q: ReportedQuestion, tab: 'open' | 'done') => q.reports.filter((r) => (r.status === 'open') === (tab === 'open'))
export function waitingRows(data: ReportedQuestion[]): QuestionReport[] {
  return data.flatMap((q) => {
    const r = reportsInTab(q, 'open')[0]
    return r ? [{ id: questionKey(q), exercise_id: q.exercise.id, student_id: r.studentId, note: r.note, status: 'open' as const, created_at: r.createdAt }] : []
  })
}

type Place = Pick<ReportedQuestion, 'grade' | 'subject' | 'courseTitle' | 'section' | 'topic' | 'assignmentTitle'>
const NO_TOPIC = 'Chưa xếp chủ đề'
// Không có trường nào (mục do hộp Sửa lỗi câu tự dựng) khác với null (máy chủ nói chưa xếp)
const unknownPlace = (q: Place) => q.courseTitle === undefined && q.section === undefined && q.topic === undefined
// Bỏ phần thiếu và phần trùng với phần đứng ngay trước (chủ đề hay trùng tên bài)
function placeParts(parts: (string | null | undefined)[]) {
  const same = (a: string, b: string) => a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi')
  return parts.filter((p): p is string => Boolean(p?.trim())).filter((p, i, all) => !i || !same(p, all[i - 1]))
}
const gradeName = (grade: number | null) => grade == null ? null : `Lớp ${grade}`

export function reportLocation(q: Place): string | null {
  if (unknownPlace(q)) return null
  const chapter = q.section || q.topic ? [q.section, q.topic] : [NO_TOPIC]
  return placeParts([gradeName(q.grade), q.subject, q.courseTitle, ...chapter, q.assignmentTitle]).join(' › ')
}

export function reportShortLocation(q: Place): string | null {
  if (unknownPlace(q)) return null
  return placeParts([gradeName(q.grade), q.subject, q.section?.split(':')[0] || q.topic || NO_TOPIC]).join(' · ')
}
