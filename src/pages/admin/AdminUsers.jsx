// Khu quản trị — Tài khoản (/admin): mọi tài khoản (RPC admin_users, kèm email), lọc theo quyền, ô tìm, đổi quyền
// (UPDATE profiles; máy chủ chặn tự đổi quyền mình). Tạo / xóa tài khoản vẫn làm trên Supabase (Authentication › Users).
import { memo, useCallback, useState } from 'react'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { errMsg, requireRows } from '../../lib/errors.js'
import { matchTitle, formatDate } from '../../lib/format.js'
import { askConfirm, notifyDone, notifyError } from '../../lib/dialog.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'
import CustomSelect from '../../components/CustomSelect.jsx'

export const ROLE_LABEL = { student: 'Học sinh', teacher: 'Giáo viên', admin: 'Quản trị viên' }

/** @typedef {{ id: string, email: string | null, full_name: string, role: 'student' | 'teacher' | 'admin', created_at: string, links: number, items: number }} AdminUser */

/** @returns {Promise<AdminUser[]>} */
export async function fetchAdminUsers() {
  return unwrap(await supabase.rpc('admin_users'))
}

export default function AdminUsers() {
  const { profile } = useAuth()
  const [role, setRole] = useState('teacher')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState('')
  const { data, loading, error, reload } = useAsync(fetchAdminUsers, [])

  const changeRole = useCallback(
    /** @param {AdminUser} u @param {string} next */
    async (u, next) => {
      const name = u.full_name || u.email || 'tài khoản này'
      const ok = await askConfirm({
        title: `Đổi quyền ${name}?`,
        message: `${ROLE_LABEL[u.role]} → ${ROLE_LABEL[next]}. ${
          u.role === 'teacher' ? 'Kho bài riêng + nhóm của giáo viên giữ nguyên nhưng không dùng được khi không còn là giáo viên.' : ''
        }`,
        confirmText: 'Đổi quyền',
      })
      if (!ok) return
      setBusy(u.id)
      try {
        requireRows(unwrap(await supabase.from('profiles').update({ role: next }).eq('id', u.id).select('id')), 'Không đổi được quyền (không có quyền hoặc tài khoản đã bị xóa).')
        notifyDone({ title: 'Đã đổi quyền', say: `${name} giờ là ${ROLE_LABEL[next].toLowerCase()} rồi.` })
        reload()
      } catch (e) {
        notifyError('Chưa đổi được quyền', errMsg(e))
      } finally {
        setBusy('')
      }
    },
    [reload]
  )

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  const all = data || []
  const rows = all.filter((u) => (role === 'all' || u.role === role) && (matchTitle(u.full_name, query) || matchTitle(u.email || '', query)))
  const count = (r) => all.filter((u) => u.role === r).length

  return (
    <section>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="users" /></span>Tài khoản <span className="muted small">({rows.length})</span>
        </h1>
      </div>
      <p className="muted small">Tạo / xóa tài khoản trên Supabase (Authentication › Users). Xóa giáo viên: kho bài riêng chuyển vào Kho lưu trữ.</p>
      <div className="row" style={{ marginBottom: '0.75rem' }}>
        {['teacher', 'student', 'admin', 'all'].map((r) => (
          <button key={r} type="button" className={role === r ? 'tab active' : 'tab'} onClick={() => setRole(r)}>
            {r === 'all' ? `Tất cả (${all.length})` : `${ROLE_LABEL[r]} (${count(r)})`}
          </button>
        ))}
        <input type="search" placeholder="Tìm tên / email" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm tài khoản" />
      </div>
      {rows.length === 0 ? (
        <p className="muted">Không có tài khoản nào.</p>
      ) : (
        rows.map((u) => <UserRow key={u.id} u={u} self={u.id === profile?.id} busy={busy === u.id} onRole={changeRole} />)
      )}
    </section>
  )
}

const UserRow = memo(
  /** @param {{ u: AdminUser, self: boolean, busy: boolean, onRole: (u: AdminUser, next: string) => void }} props */
  function UserRow({ u, self, busy, onRole }) {
  return (
    <div className="list-item">
      <div className="row row-between" style={{ alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px', minWidth: 0 }}>
          <div className="list-item-title">{u.full_name || <span className="muted">(chưa có tên)</span>}</div>
          <div className="small muted">
            {u.email} · tạo {formatDate(u.created_at?.slice(0, 10))}
            {u.role === 'teacher' && ` · ${u.links} học sinh · ${u.items} bài riêng`}
            {u.role === 'student' && ` · ${u.links} giáo viên`}
          </div>
        </div>
        <div style={{ minWidth: '160px' }}>
          <CustomSelect
            value={u.role}
            disabled={self || busy}
            onChange={(val) => {
              if (val !== u.role) onRole(u, val)
            }}
            options={[
              { value: 'teacher', label: 'Giáo viên', icon: 'users' },
              { value: 'student', label: 'Học sinh', icon: 'book' },
              { value: 'admin', label: 'Quản trị viên', icon: 'zap' },
            ]}
            ariaLabel={`Quyền của ${u.full_name || u.email}`}
          />
        </div>
      </div>
      {self && <div className="small muted" style={{ marginTop: '0.25rem' }}>Đây là bạn (không tự đổi quyền được).</div>}
    </div>
  )
})
