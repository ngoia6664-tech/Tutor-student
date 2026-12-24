import { Link } from 'react-router-dom'
import { Card, EmptyState } from '../../components/ui/index.js'
import TutorTodoPanel from '../../components/TutorTodoPanel.jsx'
import TutorRecentPanel from '../../components/TutorRecentPanel.jsx'

// Trang TẠM "Tổng quan" của khung giáo viên mới (/teacher/overview): bản cũ chưa có trang tổng quan, chỉ có hai khối ở cột phải.
// Hiện lại đúng hai khối đó (việc cần xử lý + học sinh vừa nộp) và lối vào việc chính. Chặng 3 thay bằng Tổng quan thật (DASHBOARD_DATA.md mục 1).
export default function TeacherOverview() {
  return (
    <div className="td-stop">
      <h1>Tổng quan</h1>
      <TutorTodoPanel />
      <TutorRecentPanel />
      <Card title="Lối tắt">
        <EmptyState
          title="Trang Tổng quan đang được dựng"
          hint="Trong lúc chờ, vào thẳng việc bạn cần:"
          action={
            <>
              <Link className="td-btn td-btn-primary" to="/teacher/assignments/new">
                Giao bài
              </Link>
              <Link className="td-btn" to="/teacher/assignments">
                Chấm bài
              </Link>
              <Link className="td-btn" to="/teacher/students">
                Lớp &amp; Học sinh
              </Link>
            </>
          }
        />
      </Card>
    </div>
  )
}
