import type { GradingSubmission, Inbox, LibraryData, OverviewData, Roster, SharedVersionNotice } from '../../lib/teacherData'

/** undefined = chưa có, null = tải lỗi. Mỗi phần hiện ngay khi có, không chờ đủ. */
export interface Parts {
  overview?: OverviewData | null
  roster?: Roster | null
  queue?: GradingSubmission[] | null
  inbox?: Inbox | null
  library?: LibraryData | null
  /** Bản mới của bài Kho chung: đọc riêng để Trang chủ không phải chờ */
  versions?: SharedVersionNotice[] | null
}
export type Part = keyof Parts
/** Báo lỗi đề do useReportedQuestions giữ, nhưng xếp hàng tải chung với các phần khác */
export type Job = Part | 'reports'

/** Bốn phần này đọc chung một lượt danh sách giao bài nên tải cùng nhau */
export const SHARED: Part[] = ['overview', 'roster', 'queue', 'inbox']
const LATER: Job[] = ['versions', 'library', 'reports']
export const TAB_JOB: Partial<Record<string, Job>> = { overview: 'overview', students: 'roster', library: 'library', grading: 'queue', reports: 'reports', versions: 'versions' }

/** Các phần cần bắt đầu tải lúc này: phần của tab đang mở trước, xong nhóm trước mới tới nhóm sau. */
export function jobsDue(tab: string, started: ReadonlySet<Job>, settled: (job: Job) => boolean): Job[] {
  const own = TAB_JOB[tab]
  const due = new Set<Job>()
  for (const group of own && LATER.includes(own) ? [[own], SHARED, LATER] : [SHARED, LATER]) {
    for (const job of group) if (!started.has(job)) due.add(job)
    if (!group.every(settled)) break
  }
  return [...due]
}

/** Các phần đang hỏng, kể cả phần về được một nửa, để một lần "Thử lại" đọc lại hết. */
export function failedJobs(parts: Parts, reportsFailed: boolean): Job[] {
  const { overview, inbox, library } = parts
  const failed: Job[] = [...SHARED, 'versions' as const, 'library' as const].filter((part) => parts[part] === null
    || (part === 'overview' && overview?.pendingCount === null)
    || (part === 'inbox' && inbox?.feedback === null)
    || (part === 'library' && library?.versionUpdatesUnavailable))
  return reportsFailed ? [...failed, 'reports'] : failed
}
