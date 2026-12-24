// Khu quản trị — Chuỗi học sinh (/admin/streaks): chuỗi 🔥 mọi học sinh, sửa tay từng em (RPC tutor_set_streak, chỉ admin),
// sao lưu / khôi phục cả lớp bằng file JSON (lib/streakBackup.js, tạm thời — chuyển từ trang Học sinh của giáo viên).
import { memo, useState } from 'react'
import { useAsync } from '../../lib/useAsync.js'
import { errMsg } from '../../lib/errors.js'
import { matchTitle } from '../../lib/format.js'
import { askConfirm, notifyDone, notifyError } from '../../lib/dialog.js'
import { buildBackup, downloadBackup, fetchStreaks, parseBackup, restoreStreaks, setStreak } from '../../lib/streakBackup.js'
import { fetchAdminUsers } from './AdminUsers.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'

export default function AdminStreaks() {
  const [query, setQuery] = useState('')
  const { data, loading, error, reload } = useAsync(async () => {
    const [users, streaks] = await Promise.all([fetchAdminUsers(), fetchStreaks()])
    const by = new Map(streaks.map((r) => [r.student_id, r]))
    const students = users.filter((u) => u.role === 'student')
    return { students, streaks, by }
  }, [])

  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  const rows = data.students.filter((s) => matchTitle(s.full_name, query) || matchTitle(s.email || '', query))

  return (
    <section>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="zap" /></span>Chuỗi học sinh <span className="muted small">({rows.length})</span>
        </h1>
        <StreakBackupButtons students={data.students} onRestored={reload} />
      </div>
      <input type="search" placeholder="Tìm tên / email" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm học sinh" />
      {rows.length === 0 ? (
        <p className="muted">Không có học sinh nào.</p>
      ) : (
        rows.map((s) => (
          <StreakRow
            key={s.id}
            student={s}
            current={data.by.get(s.id)?.current_streak ?? 0}
            longest={data.by.get(s.id)?.longest_streak ?? 0}
            onSaved={reload}
          />
        ))
      )}
    </section>
  )
}

const StreakRow = memo(
  /** @param {{ student: { id: string, full_name: string, email: string | null }, current: number, longest: number, onSaved: () => void }} props */
  function StreakRow({ student, current, longest, onSaved }) {
  const [value, setValue] = useState(/** @type {string | null} */ (null)) // null = không sửa
  const [saving, setSaving] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    const n = Number(value)
    if (!value?.trim() || !Number.isInteger(n) || n < 0 || n > 5000) {
      notifyError('Chuỗi không hợp lệ', 'Nhập số ngày nguyên từ 0 đến 5000.')
      return
    }
    setSaving(true)
    try {
      await setStreak(student.id, n)
      setValue(null)
      onSaved()
      notifyDone({ title: 'Đã sửa chuỗi', message: `${student.full_name || student.email}: ${n} ngày.` })
    } catch (err) {
      notifyError('Chưa sửa được chuỗi', errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="list-item">
      <div className="row row-between">
        <div>
          <div className="list-item-title">{student.full_name || student.email}</div>
          <div className="small muted">
            🔥 {current} ngày · dài nhất {longest} ngày
          </div>
        </div>
        {value === null ? (
          <button type="button" className="btn btn-small" onClick={() => setValue(String(current))}>
            <Icon name="edit" /> Sửa
          </button>
        ) : (
          <form onSubmit={save} className="row" style={{ alignItems: 'center' }}>
            <input type="number" min="0" max="5000" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Số ngày chuỗi" style={{ width: '6rem' }} />
            <button type="submit" className="btn btn-primary btn-small" disabled={saving}>
              {saving ? 'Đang lưu…' : 'Lưu'}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setValue(null)} disabled={saving}>
              Hủy
            </button>
          </form>
        )}
      </div>
    </div>
  )
})

/** @param {{ students: { id: string, full_name?: string | null }[], onRestored: () => void }} props */
function StreakBackupButtons({ students, onRestored }) {
  const [busy, setBusy] = useState(false)

  const backup = async () => {
    setBusy(true)
    try {
      downloadBackup(buildBackup(students, await fetchStreaks()))
      notifyDone({ title: 'Đã tải file sao lưu chuỗi', message: 'Hãy giữ file này trước khi đổi cơ sở dữ liệu.' })
    } catch (err) {
      notifyError('Chưa sao lưu được chuỗi', errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  const restore = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const rows = parseBackup(await file.text())
      const ok = await askConfirm({
        title: 'Khôi phục chuỗi từ file?',
        message: `Đặt lại chuỗi của ${rows.length} học sinh theo file. Chuỗi hiện tại sẽ bị thay.`,
        confirmText: 'Khôi phục',
      })
      if (!ok) return
      const { done, failed } = await restoreStreaks(rows)
      onRestored()
      notifyDone({ title: 'Đã khôi phục chuỗi', message: failed ? `${done} học sinh xong, ${failed} lỗi (học sinh không còn tồn tại?).` : `${done} học sinh.` })
    } catch (err) {
      notifyError('Chưa khôi phục được chuỗi', errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="row" style={{ gap: '0.5rem' }}>
      <button type="button" className="btn btn-small" onClick={backup} disabled={busy}>
        🔥 Sao lưu chuỗi
      </button>
      <label className="btn btn-small" aria-disabled={busy}>
        Khôi phục chuỗi
        <input type="file" accept="application/json,.json" onChange={restore} disabled={busy} hidden />
      </label>
    </div>
  )
}
