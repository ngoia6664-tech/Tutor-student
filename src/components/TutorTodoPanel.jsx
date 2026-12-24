import { Link } from 'react-router-dom'
import { useNotifications } from '../contexts/NotificationsContext.jsx'
import { countOpenReports, REPORTS_CHANGED } from '../lib/reports.js'
import { countUnseenFeedback, FEEDBACK_CHANGED } from '../lib/feedback.js'
import { useAsync, useReloadOn } from '../lib/useAsync.js'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../contexts/AuthContext.jsx'
import Icon from './Icon.jsx'

// Khối mặc định cột phải của giáo viên (Layout): "Việc cần xử lý" thu thành một dải số một dòng, luôn ở đầu cột.
// Số bài chờ chấm lấy từ chuông thông báo (NotificationsContext), số báo lỗi / góp ý đếm như menu.
const EVENTS = [REPORTS_CHANGED, FEEDBACK_CHANGED]

export default function TutorTodoPanel() {
  const { items } = useNotifications()
  const { profile } = useAuth()
  // Bài Kho chung có bản mới cần chọn Cập nhật / Giữ (2.4, chỉ giáo viên); lỗi thì coi như 0
  const versions = () =>
    profile?.role === 'teacher'
      ? supabase.rpc('my_version_updates').then((r) => (r.error ? 0 : (r.data || []).length))
      : Promise.resolve(0)
  const { data, reload } = useAsync(() => Promise.all([countOpenReports(), countUnseenFeedback(), versions()]), [profile?.role])
  useReloadOn(reload, EVENTS)
  const [reports = 0, feedback = 0, updates = 0] = data || []
  const pending = items.filter((it) => it.kind === 'submission' && it.status === 'done').length // đã nộp, chưa chấm

  const todo = [
    { to: '/teacher/assignments', n: pending, short: 'chấm', label: 'bài mới nộp chờ chấm', tone: 'warn' },
    { to: '/teacher/reports', n: reports, short: 'lỗi', label: 'câu bị báo lỗi', tone: 'bad' },
    { to: '/teacher/feedback', n: feedback, short: 'góp ý', label: 'góp ý chưa xem', tone: 'info' },
    { to: '/teacher/versions', n: updates, short: 'bản mới', label: 'bài Kho chung có bản mới cần chọn', tone: 'info' },
  ].filter((t) => t.n)

  return (
    // ctx-card để cột phải hiện ra; ctx-default để trang `replace` ẩn được; ctx-top để luôn nằm đầu cột
    <nav className="ctx-card ctx-default ctx-top ctx-strip" aria-label="Việc cần xử lý">
      <Icon name="todo" className="ctx-strip-icon" title="Việc cần xử lý" />
      {todo.length ? (
        todo.map((t) => (
          <Link key={t.to} to={t.to} className={`ctx-strip-item tone-${t.tone}`} title={`${t.n} ${t.label}`}>
            <strong className="ctx-num">{t.n}</strong> {t.short}
          </Link>
        ))
      ) : (
        <span className="muted small">Không còn việc nào chờ.</span>
      )}
    </nav>
  )
}
