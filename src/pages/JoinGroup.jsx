import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { homeOf } from '../components/ProtectedRoute.jsx'
import { useAuth } from '../contexts/AuthContext.jsx'
import { joinGroup } from '../lib/students.js'
import { errMsg } from '../lib/errors.js'
import Loading from '../components/Loading.jsx'
import ErrorBox from '../components/ErrorBox.jsx'
import Icon from '../components/Icon.jsx'

// Trang /join hoặc /join/<mã>: học sinh tham gia nhóm lớp bằng mã mời của giáo viên
export default function JoinGroup() {
  const { code: urlCode = '' } = useParams()
  const { session, profile, loading } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [inputCode, setInputCode] = useState(urlCode)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(/** @type {any} */ (null))
  const [error, setError] = useState(/** @type {string | null} */ (null))
  const autoTried = useRef(false)
  const isStudent = profile?.role === 'student'

  // Tự động kiểm tra và vào nhóm nếu URL có sẵn mã hợp lệ
  useEffect(() => {
    if (!isStudent || autoTried.current || !urlCode.trim()) return
    autoTried.current = true
    setSubmitting(true)
    joinGroup(urlCode.trim().toUpperCase())
      .then(setResult)
      .catch((e) => setError(errMsg(e)))
      .finally(() => setSubmitting(false))
  }, [isStudent, urlCode])

  async function handleManualSubmit(e) {
    e.preventDefault()
    const cleanCode = inputCode.trim().toUpperCase()
    if (!cleanCode) return
    setError(null)
    setSubmitting(true)
    try {
      const res = await joinGroup(cleanCode)
      setResult(res)
    } catch (err) {
      setError(errMsg(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <Loading full text="Đang kiểm tra đăng nhập..." />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (profile && !isStudent) return <Navigate to={homeOf(profile.role)} replace />

  return (
    <div className="page narrow">
      <div className="card">
        <div className="page-head" style={{ marginBottom: '1rem' }}>
          <h1>
            <span className="title-icon"><Icon name="users" /></span>Vào nhóm học
          </h1>
        </div>

        {result ? (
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
        ) : (
          <form onSubmit={handleManualSubmit} className="join-form" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p className="muted small" style={{ margin: 0 }}>
              Nhập mã gồm 6 ký tự do thầy cô cung cấp (ví dụ: gửi qua Zalo hoặc trên lớp) để tham gia nhóm và nhận bài tập.
            </p>

            {error && <ErrorBox message={error} />}

            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="groupCodeInput" style={{ fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                Mã nhóm
              </label>
              <input
                id="groupCodeInput"
                type="text"
                value={inputCode}
                onChange={(e) => {
                  setInputCode(e.target.value.toUpperCase())
                  if (error) setError(null)
                }}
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
                disabled={submitting}
                autoFocus
              />
            </div>

            <div className="row" style={{ marginTop: '0.5rem', gap: '0.6rem' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || !inputCode.trim()}
                style={{ flex: 1 }}
              >
                {submitting ? 'Đang kiểm tra mã...' : 'Tham gia nhóm'}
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
