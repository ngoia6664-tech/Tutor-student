import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useTeacherNames } from '../../lib/teacherNames.js'
import Icon from '../../components/Icon.jsx'
import { GoogleSection } from '../../components/SettingsPanel.jsx'

// Tài khoản của học sinh: thông tin chỉ đọc và liên kết Google
export default function StudentAccount() {
  const { profile, user } = useAuth()
  const names = useTeacherNames()
  const { state } = useLocation()
  const rows = [
    ['Họ tên', profile.full_name],
    ['Email', user?.email],
    ['Khối lớp', profile.grade && `Lớp ${profile.grade}`],
    ['Thầy cô', [...names.values()].join(', ')],
  ]
  return (
    <div className="hs-trang hs-tk-trang">
      <div className="hs-tk-dau">
        <Link to="/student/me" className="hs-ve"><Icon name="left" size={16} /> Quay lại</Link>
        <h1 className="hs-ngoai">Tài khoản</h1>
      </div>
      <div className="hs-tk-luoi">
        <section className="hs-the">
          <h2>Thông tin của em</h2>
          <dl className="hs-tin">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || 'Chưa có'}</dd></div>)}
          </dl>
          <p className="muted small">Thông tin sai thì em nhắn thầy cô sửa giúp.</p>
        </section>
        <div className="hs-the hs-gg"><GoogleSection returnError={state?.googleError ?? null} page /></div>
      </div>
    </div>
  )
}
