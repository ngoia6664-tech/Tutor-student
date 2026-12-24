import type { Student } from '../../lib/teacherData'

type Assignment = Student['assignments'][number]

export const RESULT_FILTERS = ['Tất cả', 'Chưa nộp', 'Chờ chấm', 'Đã chấm'] as const
export type ResultFilter = (typeof RESULT_FILTERS)[number]

/** Mỗi bài đúng một nhóm. "Quá hạn" là chưa nộp mà đã qua hạn; em đang làm dở thì máy chủ vẫn ghi "Chưa nộp". */
export function resultGroup(status: Assignment['status']): Exclude<ResultFilter, 'Tất cả'> {
  return status === 'Đã chấm' || status === 'Chờ chấm' ? status : 'Chưa nộp'
}

export function filterResults(items: Assignment[], filter: ResultFilter): Assignment[] {
  return filter === 'Tất cả' ? items : items.filter((a) => resultGroup(a.status) === filter)
}
