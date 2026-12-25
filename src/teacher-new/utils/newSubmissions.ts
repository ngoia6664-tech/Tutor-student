import { useEffect, useMemo, useState } from 'react'
import type { GradingSubmission, NewSubmissions, TeacherData } from '../../lib/teacherData'

export type NewItem = NewSubmissions['items'][number]
type State = { news: NewSubmissions | null; items: NewItem[] }
type Source = Pick<TeacherData, 'newSubmissions' | 'markSubmissionsSeen'>

export const POLL_MS = 60_000

const countOf = (news: NewSubmissions | null) => (news ? news.pendingCount + news.autoCount : 0)

/** Bài mới nộp cho chuông. Đọc lỗi thì im lặng giữ số cũ; bài đã hiện vẫn ở lại sau khi xem, để mở chuông lần nữa còn bấm được. */
export function createNewsFeed(source: Source, onChange: (state: State) => void) {
  let state: State = { news: null, items: [] }
  // Lượt đọc bắt đầu trước khi ghi mốc xem sẽ về với số cũ: bỏ
  let turn = 0
  let marking = false
  let readAt = -Infinity
  const set = (next: State) => onChange(state = next)

  async function refresh() {
    if (marking) return
    const mine = ++turn
    readAt = Date.now()
    try {
      const news = await source.newSubmissions()
      if (mine !== turn) return
      const ids = new Set(news?.items.map((item) => item.id))
      set({ news, items: news ? [...news.items, ...state.items.filter((item) => !ids.has(item.id))].slice(0, 40) : [] })
    } catch { /* giữ số cũ, lượt sau đọc lại */ }
  }

  /** Mở chuông: ghi mốc của đúng lần đang hiện. Ghi hỏng thì số vẫn còn. */
  async function see() {
    const { news } = state
    if (!news || !countOf(news) || marking) return
    marking = true
    ++turn
    try {
      await source.markSubmissionsSeen(news.seenUpTo)
      set({ ...state, news: { ...news, pendingCount: 0, autoCount: 0, items: [] } })
    } catch {
      return
    } finally {
      marking = false
    }
    await refresh()
  }

  /** Hỏi định kỳ; thẻ trình duyệt ẩn thì thôi, hiện lại thì hỏi ngay (trừ khi vừa hỏi) */
  function start(doc: Document = document) {
    const poll = () => { if (!doc.hidden) void refresh() }
    const onShow = () => { if (Date.now() - readAt >= 15_000) poll() }
    poll()
    const timer = setInterval(poll, POLL_MS)
    doc.addEventListener('visibilitychange', onShow)
    return () => {
      ++turn
      clearInterval(timer)
      doc.removeEventListener('visibilitychange', onShow)
    }
  }
  return { start, refresh, see }
}

export function useNewSubmissions(source: Source) {
  const [state, setState] = useState<State>({ news: null, items: [] })
  const feed = useMemo(() => createNewsFeed(source, setState), [source])
  useEffect(() => feed.start(), [feed])
  return { ...state, see: feed.see }
}

type Row = Pick<GradingSubmission, 'id' | 'attemptNumber' | 'status' | 'autoGraded' | 'reviewedAt'>
/** Hàng đợi đang mở đã có lượt nộp này (hoặc lượt mới hơn) chưa */
export const hasSubmission = (rows: Row[], item: Pick<NewItem, 'id' | 'attemptNo'>) =>
  rows.some((q) => q.id === item.id && (q.attemptNumber ?? 1) >= item.attemptNo)
/** Đã chấm, hoặc máy chấm và đã xem: không cần hiện ở chuông nữa */
export const isHandled = (rows: Row[], item: NewItem) =>
  rows.some((q) => q.id === item.id && (q.attemptNumber ?? 1) >= item.attemptNo && q.status !== 'pending' && !(q.autoGraded && !q.reviewedAt))
