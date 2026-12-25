import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { homeOf } from '../components/ProtectedRoute.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { joinGroup, previewGroup } from '../lib/students.js'
import { errMsg } from '../lib/errors.js'
import { useAsync } from '../lib/useAsync.js'
import Loading from '../components/Loading.jsx'
import ErrorBox from '../components/ErrorBox.jsx'
import Icon from '../components/Icon.jsx'

const MAX_NAME = 80 // khớp join_group_with_name
const COLUMN = /** @type {const} */ ({ display: 'flex', flexDirection: 'column', gap: '1rem' })

// Trang /join (nhập mã) và /join/<mã> (xác nhận rồi mới vào): học sinh tham gia nhóm lớp bằng mã mời của giáo viên
export default function JoinGroup() {
  const { code: urlCode = '' } = useParams()
  const { session, profile, profileError, loading, signOut, reloadProfile } = useAuth()
  const navigate = useNavigate()

  const [inputCode, setInputCode] = useState('')
  // Giữ ở đây chứ không trong JoinConfirm: tải lại hồ sơ sau khi đổi tên làm JoinConfirm bị gỡ ra.
  // Kèm mã: bấm Back hoặc sang mã khác thì không hiện lại lớp vừa vào
  const [result, setResult] = useState(/** @type {any} */ (null))
  const code = urlCode.trim().toUpperCase()

  // Mã nằm trên địa chỉ để bước xác nhận, đăng xuất rồi đăng nhập lại đều dùng chung một link
  function handleManualSubmit(e) {
    e.preventDefault()
    const cleanCode = inputCode.trim().toUpperCase()
    if (cleanCode) navigate(`/join/${encodeURIComponent(cleanCode)}`)
  }

  if (loading) return <Loading full text="Đang kiểm tra đăng nhập..." />
  if (!session) return <Navigate to="/login" replace state={{ from: code ? `/join/${code}` : '/join' }} />
  if (profile && profile.role !== 'student') return <Navigate to={homeOf(profile.role)} replace />

  return (
    <div className="page narrow">
      <div className="card">
        <div className="page-head" style={{ marginBottom: '1rem' }}>
          <h1>
            <span className="title-icon"><Icon name="users" /></span>Vào nhóm học
          </h1>
        </div>

        {result?.code === code ? (
          <div className="join-success" style={{ textAlign: 'center', padding: '0.75rem 0' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🎉</div>
            <h2 style={{ fontSize: '1.25rem', marginBottom: '0.5rem' }}>Đã vào nhóm thành công!</h2>
            <p className="muted" style={{ margin: '0.5rem 0 1.5rem' }}>
              Bạn đã là thành viên của nhóm <b>{result.group_name}</b> do thầy/cô <b>{result.teacher_name || 'giáo viên'}</b> phụ trách.
            </p>
            <div className="row" style={{ justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Link className="btn btn-primary" to="/student">
                Vào học ngay
              </Link>
              <Link className="btn btn-ghost" to="/student/library">
                Xem Thư viện bài
              </Link>
            </div>
          </div>
        ) : !profile ? (
          <ErrorBox message={profileError || 'Không đọc được hồ sơ tài khoản.'} onRetry={reloadProfile}>
            <button type="button" className="btn btn-small btn-ghost" onClick={signOut}>
              <Icon name="logout" />
              Đăng xuất
            </button>
          </ErrorBox>
        ) : code ? (
          <JoinConfirm key={`${profile.id} ${code}`} code={code} onJoined={(joined) => setResult({ ...joined, code })} />
        ) : (
          <form onSubmit={handleManualSubmit} className="join-form" style={COLUMN}>
            <p className="muted small" style={{ margin: 0 }}>
              Nhập mã gồm 6 ký tự do thầy cô cung cấp (ví dụ: gửi qua Zalo hoặc trên lớp) để tham gia nhóm và nhận bài tập.
            </p>

            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="groupCodeInput" style={{ fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                Mã nhóm
              </label>
              <input
                id="groupCodeInput"
                type="text"
                value={inputCode}
                onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                placeholder="Mã 6 ký tự (VD: X9K2P1)"
                maxLength={12}
                autoCapitalize="characters"
                style={{
                  fontSize: '1.2rem',
                  letterSpacing: '0.12em',
                  textAlign: 'center',
                  textTransform: 'uppercase',
                  fontWeight: 700,
                  padding: '0.65rem 0.75rem',
                }}
                required
                autoFocus
              />
            </div>

            <div className="row" style={{ marginTop: '0.5rem', gap: '0.6rem' }}>
              <button type="submit" className="btn btn-primary" disabled={!inputCode.trim()} style={{ flex: 1 }}>
                Tiếp tục
              </button>
              <Link className="btn btn-ghost" to="/student">
                Về Trang chủ
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

/**
 * Bước xác nhận: đúng lớp, đúng tài khoản rồi mới vào. Em chưa có giáo viên nào thì ghi họ tên thật ở đây.
 * @param {{ code: string, onJoined: (result: any) => void }} props
 */
function JoinConfirm({ code, onJoined }) {
  const { user, profile, signOut, reloadProfile } = useAuth()
  const { data: group, loading, error, reload } = useAsync(() => previewGroup(code), [code])
  const [name, setName] = useState(profile.full_name || '')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(/** @type {string | null} */ (null))

  async function join(e) {
    e.preventDefault()
    setBusy(true)
    setFailed(null)
    try {
      onJoined(await joinGroup(code, name))
      if (name !== profile.full_name) reloadProfile() // tên mới hiện ngay ở mọi nơi
    } catch (err) {
      setFailed(errMsg(err))
      setBusy(false)
    }
  }

  // Ra khỏi phiên thì JoinGroup tự chuyển sang trang Đăng nhập và nhớ link này
  async function leave() {
    setBusy(true)
    setFailed(null)
    const { error: stuck } = await signOut()
    if (!stuck) return
    setFailed(errMsg(stuck))
    setBusy(false)
  }

  if (loading) return <Loading text="Đang kiểm tra mã..." />
  return (
    <form onSubmit={join} className="join-form" style={COLUMN}>
      {error ? (
        <ErrorBox message={error} onRetry={reload}>
          <Link className="btn btn-small btn-ghost" to="/join">Nhập mã khác</Link>
        </ErrorBox>
      ) : (
        <p style={{ margin: 0 }}>
          Lớp: <b>{group.group_name}</b>
          <br />
          Giáo viên: <b>{group.teacher_name || 'chưa ghi tên'}</b>
        </p>
      )}
      <p style={{ margin: 0, overflowWrap: 'anywhere' }}>
        Tài khoản đang dùng: <b>{profile.full_name || 'chưa có tên'}</b> ({user.email})
      </p>

      {group?.joined && <p role="status" style={{ margin: 0 }}><b>Em đã ở trong lớp này rồi.</b></p>}
      {group?.moving && (
        <p className="muted" style={{ margin: 0 }}>Em đang ở nhóm khác của thầy cô này. Bấm Vào lớp thì em chuyển sang nhóm này.</p>
      )}
      {group?.firstTime && (
        <label className="field" style={{ margin: 0 }}>
          <span>Họ và tên thật</span>
          <input
            type="text" autoComplete="name" required maxLength={MAX_NAME} value={name} disabled={busy}
            onChange={(e) => setName(e.target.value)} aria-describedby="join-name-hint"
          />
          <small id="join-name-hint" className="muted">Thầy cô nhận ra em qua tên này. Vào lớp rồi thì em không tự sửa được nữa.</small>
        </label>
      )}

      <ErrorBox message={failed} />
      <div className="row" style={{ gap: '0.6rem', flexWrap: 'wrap' }}>
        {group?.joined && <Link className="btn btn-primary" to="/student" style={{ flex: 1 }}>Vào học</Link>}
        {group && !group.joined && (
          <button type="submit" className="btn btn-primary" disabled={busy || (group.firstTime && !name.trim())} style={{ flex: 1 }}>
            {busy ? 'Đang xử lý...' : 'Vào lớp'}
          </button>
        )}
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={leave}>
          Không phải em? Đăng xuất
        </button>
      </div>
    </form>
  )
}
