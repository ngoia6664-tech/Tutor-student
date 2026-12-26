import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Outlet, Route, Routes, useBlocker, useLocation, useParams } from 'react-router-dom'
import Login from './pages/Login.jsx'
import NotFound from './pages/NotFound.jsx'
import Layout from './components/Layout.jsx'
import ConsentGate from './components/ConsentGate.jsx'
import ProtectedRoute, { homeOf } from './components/ProtectedRoute.jsx'
import RootRedirect from './components/RootRedirect.jsx'
import { Pages, TeacherPreview } from './pages/registry.js'
import { useAuth } from './contexts/AuthContext.jsx'
import { isTeacherUiNew, useSettings } from './lib/settings.js'
import { isAppProject } from './lib/teacherData/access'
import Loading from './components/Loading.jsx'
import DialogHost from './components/DialogHost.jsx'
import { isLibraryEditorFrame, isLibraryEditorRoute, LIBRARY_EDITOR_CLOSE, libraryEditorAllowed, libraryEditorState, TEACHER_TAB_PATHS } from './lib/libraryEditorFrame'

// Khung giáo viên mới (Chặng 2): chỉ nạp khi bật công tắc
const TeacherShell = lazy(() => import('./components/TeacherShell.jsx'))

const {
  StudentAccount,
  StudentHome,
  StudentMe,
  StudentToday,
  StudentShop,
  StudentAssignment,
  StudentResults,
  StudentMistakes,
  StudentLibrary,
  StudentLesson,
  TutorStudents,
  StudentDetail,
  Library,
  TutorAssignments,
  AssignmentEditor,
  AssignmentTracking,
  ImportJson,
  TutorReports,
  TutorFeedback,
  TutorLessonView,
  LessonEditor,
  VersionCompare,
  TeacherOverview,
  TeacherGradebook,
  UiKit,
  AdminUsers,
  AdminStreaks,
  AdminArchives,
  Help,
  JoinGroup,
  Legal,
} = Pages

// Đường cũ /tutor/* (đã đổi thành /teacher/*): chuyển hướng giữ đuôi + query + hash
function OldTutorRedirect() {
  const { '*': rest } = useParams()
  const { search, hash } = useLocation()
  return <Navigate to={`/teacher/${rest || 'students'}${search}${hash}`} replace />
}

// /teacher/chapters(/:id) → /teacher/library(/:id), giữ nguyên ?lop=&mon=&cd=
function OldChaptersRedirect() {
  const { id } = useParams()
  const { search } = useLocation()
  return <Navigate to={(id ? `/teacher/library/${id}` : '/teacher/library') + search} replace />
}

// Trang đầu và các đường dẫn tab của giáo viên dùng iframe (giao diện mới). Các trang cũ vẫn dùng khung theo cài đặt.
function TeacherFrame() {
  const { profile } = useAuth()
  const { pathname } = useLocation()
  const settings = useSettings()
  if (isLibraryEditorFrame()) {
    if (!libraryEditorAllowed()) return <p role="alert">Trình soạn trong Kho chỉ dùng được với dữ liệu thật.</p>
    return <main className="page" style={{ padding: 'clamp(12px, 3vw, 24px)' }}>
      <Outlet context={true} />
      <DialogHost />
    </main>
  }
  const tab = pathname.replace(/\/$/, '')
  const isTab = TEACHER_TAB_PATHS.includes(tab)
  if (profile?.role === 'teacher' && isTab && isAppProject(import.meta.env.VITE_SUPABASE_URL)) {
    return (
      <Suspense fallback={<Loading full />}>
        <TeacherPreview realOnly />
      </Suspense>
    )
  }
  // Đường dẫn tab chỉ có ở giao diện mới: ai không thấy giao diện đó thì về trang của mình
  if (isTab && tab !== '/teacher') return <Navigate to={homeOf(profile.role)} replace />
  if (profile?.role !== 'teacher' || !isTeacherUiNew(settings, profile.id)) return <Layout />
  return (
    <Suspense fallback={<Loading full />}>
      <TeacherShell />
    </Suspense>
  )
}

export default function App() {
  return isLibraryEditorFrame() ? <LibraryEditorGuard /> : <AppRoutes />
}

function LibraryEditorGuard() {
  const { pathname, search } = useLocation()
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!isLibraryEditorRoute(nextLocation.pathname, nextLocation.search)) return true
    const changingEditor = currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search
    return changingEditor && ['dirty', 'saving'].includes(libraryEditorState(document))
  })
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  useEffect(() => {
    /** @param {KeyboardEvent} event */
    function closeOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.repeat ||
          document.querySelector('dialog[open]')) return
      event.preventDefault()
      window.parent.postMessage({ type: LIBRARY_EDITOR_CLOSE }, window.location.origin)
    }
    /** @param {BeforeUnloadEvent} event */
    function unload(event) {
      if (!['dirty', 'saving'].includes(libraryEditorState(document))) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('beforeunload', unload)
    }
  }, [])

  if (!isLibraryEditorRoute(pathname, search)) {
    return <p role="alert">Hãy quay lại Kho để mở trình soạn.</p>
  }
  return <AppRoutes embedded />
}

/** @param {{ embedded?: boolean }} props */
function AppRoutes({ embedded = false }) {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/join" element={<ConsentGate><JoinGroup /></ConsentGate>} />
      <Route path="/join/:code" element={<ConsentGate><JoinGroup /></ConsentGate>} />
      <Route path="/chinh-sach" element={<Legal />} />
      <Route path="/dieu-khoan" element={<Legal terms />} />

      <Route path="/tutor/*" element={<OldTutorRedirect />} />

      {/* Khu quản trị (chỉ admin): tài khoản, chuỗi học sinh, kho lưu trữ. Thư viện gốc / Nhập bài dùng chung khu /teacher */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute roles={['admin']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminUsers />} />
        <Route path="streaks" element={<AdminStreaks />} />
        <Route path="archives" element={<AdminArchives />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Giáo viên; admin dùng Thư viện gốc / Nhập bài / Góp ý ở đây. Học sinh vào đây sẽ bị chuyển về /student */}
      <Route
        path="/teacher"
        element={
          <ProtectedRoute roles={['teacher', 'admin']} redirect={!embedded}>
            <TeacherFrame />
          </ProtectedRoute>
        }
      >
        <Route index element={<TutorStudents />} />
        <Route path="students" element={<TutorStudents />} />
        <Route path="overview" element={<TeacherOverview />} />
        <Route path="gradebook" element={<TeacherGradebook />} />
        <Route path="shop" element={<StudentShop />} />
        <Route path="students/:id" element={<StudentDetail />} />
        <Route path="library/:id?" element={<Library />} />
        {/* Link cũ của mục Chủ đề */}
        <Route path="chapters" element={<OldChaptersRedirect />} />
        <Route path="chapters/:id" element={<OldChaptersRedirect />} />
        <Route path="assignments" element={<TutorAssignments />} />
        <Route path="assignments/new" element={<AssignmentEditor />} />
        <Route path="assignments/:id" element={<AssignmentTracking />} />
        <Route path="assignments/:id/edit" element={<AssignmentEditor />} />
        {/* Danh sách Bài giảng đã gộp vào Thư viện (link cũ) */}
        <Route path="lessons" element={<Navigate to="/teacher/library" replace />} />
        <Route path="lessons/new" element={<LessonEditor />} />
        <Route path="lessons/:id" element={<TutorLessonView />} />
        <Route path="lessons/:id/edit" element={<LessonEditor />} />
        <Route path="versions" element={<VersionCompare />} />
        <Route path="versions/:kind/:sourceId" element={<VersionCompare />} />
        <Route path="import" element={<ImportJson />} />
        <Route path="reports" element={<TutorReports />} />
        <Route path="feedback" element={<TutorFeedback />} />
        <Route path="help" element={<Help />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* Bản mẫu giao diện giáo viên mới (C2-3): dữ liệu mô phỏng, CSS chỉ nạp khi vào route này */}
      <Route
        path="/preview/teacher/*"
        element={
          <ProtectedRoute roles={['teacher', 'admin']}>
            <TeacherPreview />
          </ProtectedRoute>
        }
      />

      {/* Trang thử linh kiện giao diện mới, không gắn thanh bên */}
      <Route
        path="/ui-kit"
        element={
          <ProtectedRoute roles={['teacher', 'admin']}>
            <UiKit />
          </ProtectedRoute>
        }
      />

      {/* Chỉ học sinh. Giáo viên vào đây sẽ được chuyển về /teacher */}
      <Route
        path="/student"
        element={
          <ProtectedRoute roles={['student']}>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<StudentToday />} />
        <Route path="todo" element={<StudentHome />} />
        <Route path="me" element={<StudentMe />} />
        <Route path="me/tai-khoan" element={<StudentAccount />} />
        <Route path="shop" element={<StudentShop />} />
        <Route path="assignments/:id" element={<StudentAssignment />} />
        <Route path="results" element={<StudentResults />} />
        <Route path="mistakes" element={<StudentMistakes />} />
        <Route path="library/:id?" element={<StudentLibrary />} />
        <Route path="lessons" element={<Navigate to="/student/library" replace />} />
        <Route path="lessons/:id" element={<StudentLesson />} />
        <Route path="help" element={<Help />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
