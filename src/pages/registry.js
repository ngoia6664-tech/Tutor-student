import { lazy } from 'react'

// Mỗi trang là một file JS riêng, chỉ tải khi cần (mở app nhanh trên điện thoại).
const loaders = {
  // Dùng chung cho cả hai vai trò; ít mở nên không tải sẵn
  shared: {
    Help: () => import('./Help.jsx'),
    JoinGroup: () => import('./JoinGroup.jsx'),
    Legal: () => import('./Legal.jsx'),
  },
  student: {
    StudentToday: () => import('./student/StudentToday.jsx'),
    StudentMe: () => import('./student/StudentMe.jsx'),
    StudentAccount: () => import('./student/StudentAccount.jsx'),
    StudentHome: () => import('./student/StudentHome.jsx'),
    StudentShop: () => import('./student/StudentShop.jsx'),
    StudentAssignment: () => import('./student/StudentAssignment.jsx'),
    StudentResults: () => import('./student/StudentResults.jsx'),
    StudentMistakes: () => import('./student/StudentMistakes.jsx'),
    StudentLibrary: () => import('./student/StudentLibrary.jsx'),
    StudentLesson: () => import('./student/StudentLesson.jsx'),
  },
  tutor: {
    TutorStudents: () => import('./tutor/TutorStudents.jsx'),
    StudentDetail: () => import('./tutor/StudentDetail.jsx'),
    Library: () => import('./tutor/Library.jsx'),
    TutorAssignments: () => import('./tutor/TutorAssignments.jsx'),
    AssignmentEditor: () => import('./tutor/AssignmentEditor.jsx'),
    AssignmentTracking: () => import('./tutor/AssignmentTracking.jsx'),
    ImportJson: () => import('./tutor/ImportJson.jsx'),
    TutorReports: () => import('./tutor/TutorReports.jsx'),
    TutorFeedback: () => import('./tutor/TutorFeedback.jsx'),
    TutorLessonView: () => import('./tutor/TutorLessonView.jsx'),
    LessonEditor: () => import('./tutor/LessonEditor.jsx'),
    VersionCompare: () => import('./tutor/VersionCompare.tsx'),
    TeacherOverview: () => import('./tutor/TeacherOverview.jsx'),
    TeacherGradebook: () => import('./tutor/TeacherGradebook.jsx'),
    UiKit: () => import('./tutor/UiKit.jsx'),
  },
  admin: {
    AdminUsers: () => import('./admin/AdminUsers.jsx'),
    AdminStreaks: () => import('./admin/AdminStreaks.jsx'),
    AdminArchives: () => import('./admin/AdminArchives.jsx'),
  },
}

export const Pages = Object.fromEntries(
  Object.values(loaders).flatMap((group) => Object.entries(group).map(([name, load]) => [name, lazy(load)]))
)

// Khung iframe giáo viên mới: chỉ tải ở /preview/teacher hoặc trang đầu giáo viên.
export const TeacherPreview = lazy(() => import('./tutor/TeacherPreview.jsx'))

// Sau khi đăng nhập, tải sẵn các trang của vai trò đó lúc trình duyệt rảnh,
// để bấm menu là trang hiện ngay, không phải chờ tải mã.
let done = false
export function prefetchPages(role) {
  if (done || !loaders[role]) return
  done = true
  const run = () => Object.values(loaders[role]).forEach((load) => load().catch(() => {}))
  if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 })
  else setTimeout(run, 1500)
}
