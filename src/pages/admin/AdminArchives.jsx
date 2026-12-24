// Khu quản trị — Kho lưu trữ (/admin/archives): kho bài riêng của giáo viên đã xóa tài khoản (RPC admin_archives).
// Chuyển cả kho cho một giáo viên (admin_move_archive) hoặc xóa hẳn (admin_delete_archive → dọn file bài giảng trên Storage).
import { useState } from 'react'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { errMsg } from '../../lib/errors.js'
import { formatDateTime } from '../../lib/format.js'
import { askConfirm, confirmDelete, notifyDone, notifyError } from '../../lib/dialog.js'
import { removeLessonFile } from '../../lib/lessons.js'
import { fetchAdminUsers } from './AdminUsers.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'

/** @typedef {{ id: string, title: string }} Item
 * @typedef {{ teacher_id: string, full_name: string, archived_at: string, courses: Item[], chapters: Item[], lessons: Item[], assignments: Item[] }} Archive */

export default function AdminArchives() {
  const [busy, setBusy] = useState('')
  const { data, loading, error, reload } = useAsync(async () => {
    const [archives, users] = await Promise.all([supabase.rpc('admin_archives').then(unwrap), fetchAdminUsers()])
    return { archives: /** @type {Archive[]} */ (archives), teachers: users.filter((u) => u.role === 'teacher') }
  }, [])

  /** @param {Archive} a @param {string} to */
  async function move(a, to) {
    const t = data.teachers.find((x) => x.id === to)
    if (!t) return
    const ok = await askConfirm({
      title: `Chuyển kho của ${a.full_name || 'giáo viên cũ'} cho ${t.full_name || t.email}?`,
      message: 'Toàn bộ khóa, chủ đề, bài giảng, bài tập thành của giáo viên nhận. Tên trùng sẽ thêm tên giáo viên cũ. Học sinh giữ bài đã giao.',
      confirmText: 'Chuyển kho',
    })
    if (!ok) return
    setBusy(a.teacher_id)
    try {
      unwrap(await supabase.rpc('admin_move_archive', { p_teacher: a.teacher_id, p_to: to }))
      notifyDone({ title: 'Đã chuyển kho', say: `Kho đã về tay ${t.full_name || t.email} 📦` })
      reload()
    } catch (e) {
      notifyError('Chưa chuyển được kho', errMsg(e))
    } finally {
      setBusy('')
    }
  }

  /** @param {Archive} a */
  async function remove(a) {
    if (!(await confirmDelete('kho lưu trữ', a.full_name || 'giáo viên cũ', 'Mọi bài trong kho, bài giao + bài nộp của học sinh trên các bài đó sẽ mất.'))) return
    setBusy(a.teacher_id)
    try {
      /** @type {string[]} */
      const files = unwrap(await supabase.rpc('admin_delete_archive', { p_teacher: a.teacher_id })) || []
      // Dữ liệu đã xóa; file đính kèm dọn sau, lỗi từng file không chặn
      await Promise.all(files.map((f) => removeLessonFile(f).catch((e) => console.warn('Không xóa được file', f, e))))
      notifyDone({ title: 'Đã xóa kho lưu trữ' })
      reload()
    } catch (e) {
      notifyError('Chưa xóa được kho', errMsg(e))
    } finally {
      setBusy('')
    }
  }

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />

  return (
    <section>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="inbox" /></span>Kho lưu trữ <span className="muted small">({data.archives.length})</span>
        </h1>
      </div>
      <p className="muted small">Xóa tài khoản giáo viên (trên Supabase) thì kho bài riêng vào đây; không giáo viên nào khác thấy cho tới khi bạn chuyển.</p>
      {data.archives.length === 0 ? (
        <p className="muted">Không có kho lưu trữ nào.</p>
      ) : (
        data.archives.map((a) => (
          <div key={a.teacher_id} className="card">
            <h2>{a.full_name || '(giáo viên không tên)'}</h2>
            <div className="small muted">Lưu trữ lúc {formatDateTime(a.archived_at)}</div>
            <div className="row small" style={{ margin: '0.5rem 0' }}>
              <span className="badge">{a.courses.length} khóa</span>
              <span className="badge">{a.chapters.length} chủ đề</span>
              <span className="badge">{a.lessons.length} bài giảng</span>
              <span className="badge">{a.assignments.length} bài tập</span>
            </div>
            <details>
              <summary>Xem tên bài</summary>
              <ul className="small">
                {[...a.lessons, ...a.assignments].map((it) => (
                  <li key={it.id}>{it.title}</li>
                ))}
              </ul>
            </details>
            <div className="row" style={{ marginTop: '0.5rem' }}>
              <select value="" disabled={busy === a.teacher_id || !data.teachers.length} onChange={(e) => move(a, e.target.value)} aria-label="Chuyển cho giáo viên">
                <option value="">Chuyển cho giáo viên…</option>
                {data.teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name || t.email}
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-small btn-danger" disabled={busy === a.teacher_id} onClick={() => remove(a)}>
                <Icon name="trash" /> Xóa kho
              </button>
            </div>
          </div>
        ))
      )}
    </section>
  )
}
