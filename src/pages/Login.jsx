import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { homeOf } from '../components/ProtectedRoute.jsx'
import { supabase } from '../lib/supabase.js'
import { errMsg } from '../lib/errors.js'
import { GOOGLE_UNKNOWN, googleEnabled, isEmbeddedBrowser, loginLink, readGoogleReturn, signInWithGoogle } from '../lib/googleAuth.js'
import { prefersReducedMotion } from '../lib/settings.js'
import { canAnimateClick, clearTransition, DASH_INTRO_KEY, markTransition, readTransition } from '../lib/authTransition.js'
import { useAuth } from '../contexts/AuthContext.jsx'
import Loading from '../components/Loading.jsx'
import ErrorBox from '../components/ErrorBox.jsx'
import GoogleButton from '../components/GoogleButton.jsx'
import LoginLeaves from '../components/LoginLeaves.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import Icon from '../components/Icon.jsx'

const LEAVE_MS = 260
// Thời lượng các cảnh ngắn, hết thì về 'idle' (khớp styles/login.css)
const PHASE_MS = { arrive: 420, error: 360, success: 540 }
const EMAIL_KEY = 'login-email'
const readEmail = () => { try { return localStorage.getItem(EMAIL_KEY) || '' } catch { return '' } }

// Chỉ quay lại đường dẫn trong app: mỗi đoạn chỉ gồm chữ, số, _ và - nên không lọt //máy-khác, /.., \ hay %2f
const BACK_PATH = /^\/(join|teacher)(\/[\w-]+)*\/?(\?[^\\#]*)?$/
const safeBack = (to) => (typeof to === 'string' && BACK_PATH.test(to) ? to : null)
/** @param {string | null} to đã qua safeBack */
function afterLogin(to, role) {
  return to && (to.startsWith('/join') || role === 'teacher' || role === 'admin') ? to : homeOf(role)
}

export default function Login() {
  const { session, profile, profileError, loading, signOut } = useAuth()
  const [email, setEmail] = useState(readEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [capsLock, setCapsLock] = useState(false)
  const [showForgot, setShowForgot] = useState(false)
  const [google, setGoogle] = useState(/** @type {boolean | null} */ (false)) // máy chủ đã bật Google; null: không hỏi được
  // Từ Trang chủ bấm Đăng nhập sang thì diễn cảnh vào; xong thì về 'idle' để hover/focus chạy bình thường
  const [phase, setPhase] = useState(() => (readTransition('login') ? 'arrive' : 'idle'))
  useEffect(clearTransition, [])
  const location = useLocation()
  const navigate = useNavigate()
  // Trang bị chặn vì chưa đăng nhập, link mời /join/<mã> hoặc ?next=: đăng nhập xong quay lại
  const params = new URLSearchParams(location.search)
  const backTo = safeBack(location.state?.from ?? params.get('next'))

  useEffect(() => {
    let active = true
    googleEnabled().then((on) => active && setGoogle(on))
    return () => { active = false }
  }, [])

  // Về từ Google mà không có phiên (em hủy, bị chặn, lỗi): báo rồi dọn địa chỉ
  useEffect(() => {
    if (loading || session) return
    const back = readGoogleReturn(window.location.href)
    if (!back) return
    setError(back.error)
    navigate(back.path, { replace: true })
  }, [loading, session, navigate])

  useEffect(() => {
    if (!(phase in PHASE_MS)) return
    // Thành công: hết cảnh 'success' mới cho chuyển vào app (xem Navigate bên dưới)
    const t = setTimeout(() => setPhase(phase === 'success' ? 'done' : 'idle'), PHASE_MS[phase])
    return () => clearTimeout(t)
  }, [phase])

  // Chỉ hiện màn hình kiểm tra toàn trang khi đã có session đăng nhập cũ và đang lấy profile,
  // hoặc khi phase là 'done' mà profile mạng chậm chưa về kịp.
  // Khi đang diễn cảnh 'arrive' (từ Trang chủ sang) hoặc 'success' (đang trượt vào app): không chặn bằng Loading full để hoạt cảnh liền mạch.
  if (phase === 'done' && !profileError && (!session || !profile)) {
    return <Loading full text="Đang vào không gian học tập..." />
  }
  if (loading && params.has('code')) return <Loading full text="Đang đăng nhập bằng Google..." />
  if (loading && session && !profile && phase !== 'arrive' && phase !== 'success') {
    return <Loading full text="Đang kiểm tra đăng nhập..." />
  }
  // Đã đăng nhập: chuyển thẳng tới trang theo vai trò (khi không trong cảnh success đang diễn)
  if (session && profile && phase !== 'success')
    return <Navigate to={afterLogin(backTo, profile.role)} replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setSubmitting(false)
    if (error) {
      setError(errMsg(error))
      if (!prefersReducedMotion()) setPhase('error')
      return
    }
    try {
      localStorage.setItem(EMAIL_KEY, email.trim())
      sessionStorage.removeItem(DASH_INTRO_KEY) // vào dashboard thì diễn màn xuất hiện
    } catch { /* không lưu được thì thôi */ }
    if (!prefersReducedMotion()) setPhase('success')
  }

  // Về Trang chủ: khối đăng nhập mờ đi rồi mới chuyển trang
  function handleBack(e) {
    if (phase === 'leave' || !canAnimateClick(e)) return
    e.preventDefault()
    const href = e.currentTarget.href
    markTransition('home')
    setPhase('leave')
    setTimeout(() => window.location.assign(href), LEAVE_MS)
  }

  return (
    <div className={`dn is-${phase}`}>
      <LoginLeaves />
      <nav className="dn-top" aria-label="Trang đăng nhập">
        <a href="/home.html" className="dn-ghost" onClick={handleBack}>
          <Icon name="left" />
          Trang chủ
        </a>
        <ThemeToggle className="dn-ghost" withLabel />
      </nav>
      <main className="dn-body">
        <h1 className="dn-logo">
          <img className="logo-dark" src="/logo-dang-nhap-dark.svg?v=4" alt="Danlora" />
          <img className="logo-light" src="/logo-dang-nhap-light.svg?v=4" alt="Danlora" />
        </h1>
        <p className="muted">Đăng nhập bằng {google && 'Google hoặc '}tài khoản được giáo viên cấp.</p>

        {google && (
          <>
            <div className="dn-google">
              <GoogleButton label="Tiếp tục với Google" link={loginLink(backTo)} start={() => signInWithGoogle(backTo)} onError={setError} />
              <p className="dn-note">Đã có tài khoản thầy cô cấp? Hãy đăng nhập bằng email trước, rồi liên kết Google trong Cài đặt.</p>
              {!isEmbeddedBrowser() && (
                <p className="dn-note">
                  <strong>Em mới?</strong> Bấm Tiếp tục với Google rồi nhập mã lớp. Lần đầu bấm, Danlora tạo tài khoản bằng tên, email và ảnh Google của em:
                  {' '}<Link to="/chinh-sach">xem chính sách</Link>.
                </p>
              )}
            </div>
            <div className="dn-or" aria-hidden="true">hoặc</div>
          </>
        )}

        {session && profileError && (
          <ErrorBox message={profileError}>
            <button type="button" className="btn btn-small btn-ghost" onClick={signOut}>
              <Icon name="logout" />
              Đăng xuất
            </button>
          </ErrorBox>
        )}
        <ErrorBox message={error} />

        <form onSubmit={handleSubmit}>
          <label className="dn-label" htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="dn-label" htmlFor="login-password">Mật khẩu</label>
          <div className="dn-password">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => setCapsLock(e.getModifierState('CapsLock'))}
              onKeyUp={(e) => setCapsLock(e.getModifierState('CapsLock'))}
              onBlur={() => setCapsLock(false)}
              aria-describedby={capsLock ? 'login-caps' : undefined}
            />
            <button
              type="button"
              className="dn-eye"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={showPassword}
            >
              <Icon name={showPassword ? 'eyeOff' : 'eye'} />
            </button>
          </div>
          <div className="dn-aux">
            {capsLock && <small id="login-caps" className="dn-caps" role="status">Đang bật Caps Lock</small>}
            <button type="button" className="dn-link" aria-expanded={showForgot} onClick={() => setShowForgot((v) => !v)}>
              Quên mật khẩu?
            </button>
          </div>
          {showForgot && <p className="dn-forgot">Tài khoản do giáo viên cấp: nhắn giáo viên để được đặt lại mật khẩu.</p>}
          <button type="submit" className="dn-submit" disabled={submitting}>
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>
        {google === null && <p className="dn-note" role="status">{GOOGLE_UNKNOWN}</p>}
        <p className="dn-note">
          <Link to="/chinh-sach">Chính sách quyền riêng tư</Link> · <Link to="/dieu-khoan">Điều khoản sử dụng</Link>
        </p>
      </main>
    </div>
  )
}
