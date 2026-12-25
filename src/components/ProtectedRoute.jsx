import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import ConsentGate from './ConsentGate.jsx'
import Loading from './Loading.jsx'
import ErrorBox from './ErrorBox.jsx'
import Icon from './Icon.jsx'

/** Trang đầu của mỗi vai trò @param {string} role */
export const homeOf = (role) => (role === 'student' ? '/student' : role === 'admin' ? '/admin' : '/teacher')

// Chặn trang theo vai trò (roles: mảng): sai vai trò thì chuyển về trang của mình; chưa đồng ý chính sách thì hỏi trước.
// redirect = false: trang nằm trong khung Kho, khung ngoài đã hỏi đồng ý rồi
export default function ProtectedRoute({ roles, children, redirect = true }) {
  const { session, profile, profileError, loading, signOut, reloadProfile } = useAuth()
  const location = useLocation()

  if (loading) return <Loading full text="Đang kiểm tra đăng nhập..." />
  const denied = <p role="alert">Hãy quay lại Kho và đăng nhập bằng tài khoản giáo viên hoặc quản trị viên.</p>
  if (!session) return redirect ? <Navigate to="/login" replace state={{ from: location.pathname + location.search }} /> : denied
  if (profileError || !profile) {
    return (
      <div className="page narrow">
        <ErrorBox message={profileError || 'Không đọc được hồ sơ tài khoản.'} onRetry={reloadProfile}>
          <button type="button" className="btn btn-small btn-ghost" onClick={signOut}>
            <Icon name="logout" />
            Đăng xuất
          </button>
        </ErrorBox>
      </div>
    )
  }
  if (!roles.includes(profile.role)) return redirect ? <Navigate to={homeOf(profile.role)} replace /> : denied
  return redirect ? <ConsentGate>{children}</ConsentGate> : children
}
