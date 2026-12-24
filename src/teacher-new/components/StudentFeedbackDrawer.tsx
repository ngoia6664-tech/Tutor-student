import { useState } from 'react'
import { errMsg } from '../../lib/errors.js'
import type { TeacherData } from '../../lib/teacherData'
import type { FeedbackItem } from '../../lib/teacherData/reviewExtras'
import { useAsync } from '../../lib/useAsync.js'
import { viDate } from '../utils/studentProgress'
import Icon from './Icon'
import ReportDialog from './ReportDialog'
import '../styles/reports.css'
import '../styles/feedback-drawer.css'

// Nhãn như KINDS ở src/lib/feedback.js; tệp đó kéo theo Supabase nên không nhập vào đây được
export const FEEDBACK_KIND: Record<FeedbackItem['kind'], string> = { idea: 'Ý tưởng', bug: 'Báo lỗi', praise: 'Lời khen', other: 'Khác' }
const RATING = ['Chưa ổn', 'Tạm', 'Được', 'Thích', 'Rất thích']
// Như trang Góp ý cũ: trang học sinh đang mở lúc gửi
const PAGES: [RegExp, string][] = [
  [/^\/student\/assignments\//, 'Làm bài tập'],
  [/^\/student\/lessons\/./, 'Xem bài giảng'],
  [/^\/student\/lessons/, 'Bài giảng'],
  [/^\/student\/results/, 'Kết quả'],
  [/^\/student\/mistakes/, 'Ôn tập'],
  [/^\/student\/library/, 'Thư viện'],
  [/^\/student\/?$/, 'Bài cần làm'],
]
export const feedbackPage = (page: string | null) => (page ? PAGES.find(([re]) => re.test(page))?.[1] ?? page : null)

export default function StudentFeedbackDrawer({ source, onChanged, onClose }: {
  source: Pick<TeacherData, 'feedbackList' | 'markFeedbackSeen' | 'deleteFeedback'>
  /** Đọc lại phần góp ý ở chuông */
  onChanged: () => void
  onClose: () => void
}) {
  const { data, loading, refreshing, error, reload } = useAsync(() => source.feedbackList(), []) as {
    data: FeedbackItem[] | null; loading: boolean; refreshing: boolean; error: string | null; reload: () => void
  }
  const [tab, setTab] = useState<'new' | 'all'>('new')
  const [kind, setKind] = useState('')
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState('')
  const [deleting, setDeleting] = useState<FeedbackItem | null>(null)
  const busy = saving || refreshing
  const all = data ?? []
  const unseen = all.filter((f) => !f.seen)
  const shown = (tab === 'new' ? unseen : all).filter((f) => !kind || f.kind === kind)

  async function act(write: () => Promise<void>) {
    if (busy) return
    setSaving(true)
    setActionError('')
    try {
      await write()
      setDeleting(null)
    } catch (e) {
      setActionError(errMsg(e))
    } finally {
      // Lỗi cũng đọc lại: máy chủ có thể đã ghi được một phần
      reload()
      onChanged()
      setSaving(false)
    }
  }
  const askDelete = (f: FeedbackItem | null) => { setActionError(''); setDeleting(f) }

  return (
    <ReportDialog label="Góp ý của học sinh" className="fb-drawer" onClose={() => { if (!saving) onClose() }}>
      <div className="fb-drawer-card">
        <header className="fb-drawer-head">
          <h2>Góp ý của học sinh</h2>
          {unseen.length > 0 && <button type="button" className="btn-secondary btn-sm" disabled={busy}
            onClick={() => void act(() => source.markFeedbackSeen(unseen.map((f) => f.id), true))}>Đã xem hết</button>}
          <button type="button" className="icon-btn" aria-label="Đóng" disabled={saving} onClick={onClose}><Icon name="close" /></button>
        </header>
        {data && <div className="fb-drawer-filter">
          {([['new', 'Chưa xem', unseen.length], ['all', 'Tất cả', all.length]] as const).map(([id, label, n]) => (
            <button key={id} type="button" className={`subtab-pill ${tab === id ? 'is-active' : ''}`} aria-pressed={tab === id} onClick={() => setTab(id)}>{label} {n}</button>
          ))}
          <label>Loại <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Tất cả</option>
            {Object.entries(FEEDBACK_KIND).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
        </div>}
        {actionError && !deleting && <p className="rep-error" role="alert">{actionError}</p>}
        <div className="fb-drawer-list" aria-busy={busy}>
          {loading ? <p className="fb-drawer-empty" role="status">Đang tải góp ý…</p>
            : error ? <p className="fb-drawer-empty" role="alert">{error} <button type="button" className="btn-secondary btn-sm" onClick={reload}>Thử lại</button></p>
            : shown.length === 0 ? <p className="fb-drawer-empty">{all.length === 0 ? 'Chưa có góp ý nào.' : kind && (tab === 'all' || unseen.length) ? 'Không có góp ý loại này.' : 'Đã xem hết góp ý.'}</p>
            : shown.map((f) => (
              <article key={f.id} className={`fb-drawer-item ${f.seen ? '' : 'is-new'}`}>
                <div className="fb-drawer-meta">
                  {!f.seen && <span className="fb-drawer-dot" role="img" aria-label="Chưa xem" />}
                  <strong>{f.studentName}</strong>
                  <span>{[FEEDBACK_KIND[f.kind] ?? FEEDBACK_KIND.other, feedbackPage(f.page), viDate(f.createdAt), f.rating && `${RATING[f.rating - 1]} (${f.rating}/5)`].filter(Boolean).map((t) => ` · ${t}`)}</span>
                </div>
                <p>{f.message}</p>
                <div className="fb-drawer-actions">
                  <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void act(() => source.markFeedbackSeen([f.id], !f.seen))}>{f.seen ? 'Đánh dấu chưa xem' : 'Đã xem'}</button>
                  <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => askDelete(f)}>Xóa</button>
                </div>
              </article>
            ))}
        </div>
      </div>
      {deleting && <ReportDialog label="Xóa góp ý?" onClose={() => { if (!saving) askDelete(null) }}>
        <div className="modal-card rep-confirm">
          <h2>Xóa góp ý này?</h2>
          <p>Góp ý của {deleting.studentName}: “{deleting.message.length > 120 ? `${deleting.message.slice(0, 120)}…` : deleting.message}”. Xóa rồi không lấy lại được.</p>
          {actionError && <p className="rep-error" role="alert">{actionError}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => askDelete(null)}>Hủy</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void act(() => source.deleteFeedback(deleting.id))}>{saving ? 'Đang xóa…' : 'Xóa góp ý'}</button>
          </div>
        </div>
      </ReportDialog>}
    </ReportDialog>
  )
}
