import { Link } from 'react-router-dom'
import { EmptyState } from '../../components/ui/index.js'

// Trang TẠM "Sổ điểm" của khung giáo viên mới (/teacher/gradebook): app cũ chưa có sổ điểm (bảng học sinh × bài).
// Dẫn tới hai chỗ xem điểm hiện có. Chặng 3 thay bằng Sổ điểm thật (DASHBOARD_DATA.md mục 3).
export default function TeacherGradebook() {
  return (
    <div className="td-stop">
      <h1>Sổ điểm</h1>
      <EmptyState
        title="Sổ điểm đang được dựng"
        hint="Hiện bạn xem điểm theo từng học sinh (hồ sơ học sinh) hoặc theo từng bài (trang Chấm bài)."
        action={
          <>
            <Link className="td-btn td-btn-primary" to="/teacher/students">
              Xem điểm theo học sinh
            </Link>
            <Link className="td-btn" to="/teacher/assignments">
              Xem điểm theo bài
            </Link>
          </>
        }
      />
    </div>
  )
}
