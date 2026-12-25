import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import 'katex/dist/katex.min.css'
import './styles/app.css'
import './styles/palette.css'
import './styles/responsive.css'
import './styles/compact-pages.css'
import Icon, { type IconName } from './components/Icon'
import TeacherChatbot from './components/TeacherChatbot'
import { CrashGuard, StartupError, StartupWait } from './components/StartupScreens'
import Toast from './components/Toast'
import DailyWelcome from './components/DailyWelcome'
import SettingsDialog from './components/SettingsDialog'
import { useGoogleAccount } from './components/GoogleAccount'
import './styles/data-mode.css'
import './styles/forest-theme.css'
import {
  type DataMode,
  type GradingSubmission,
  type LibraryMaterial,
  type Me,
  type OverviewData,
  type Student,
  createTeacherData,
  type TeacherData,
  type GradingQuestion,
} from '../lib/teacherData'
import { isTestProject } from '../lib/teacherData/access'
import { DEV_MSG, DataModeContext, DevLockBox, GRADING_PATH, LoadRetry } from './components/DataMode'
import AdminPages from './pages/AdminPages'
import CommunityPage from './pages/CommunityPage'
import ExamBuilderPage from './pages/ExamBuilderPage'
import GradingPage from './pages/GradingPage'
import LibraryPage, { type LibraryTarget } from './pages/LibraryPage'
import OverviewPage from './pages/OverviewPage'
import { useCompactLayout } from './components/ToolSheet'
import AssignmentTrackingDialog from './components/AssignmentTrackingDialog'
import SchedulePage from './pages/SchedulePage'
import StudentsPage, { getInitials, type StudentsTarget } from './pages/StudentsPage'
import VersionsPage from './pages/VersionsPage'
import type { ChooseVersion } from './components/VersionChoiceDialog'
import StudentFeedbackDrawer, { FEEDBACK_KIND } from './components/StudentFeedbackDrawer'
import { choiceResult } from './utils/sharedVersion'
import { viDate } from './utils/studentProgress'
import ReportsPage from './pages/ReportsPage'
import { PageWait } from './components/Waiting'
import { failedJobs, jobsDue, SHARED, TAB_JOB, type Job, type Part, type Parts } from './utils/loadOrder'
import { classText, quickSearch, type QuickSearchItem } from './utils/quickSearch'
import { useReportedQuestions } from './utils/useReportedQuestions'
import { hasSubmission, isHandled, useNewSubmissions, type NewItem } from './utils/newSubmissions'
import { formatDateTime } from '../lib/format.js'
import { mergeGradingQueue } from './utils/gradingRefresh'
import { waitingRows } from './utils/reportedQuestions'
import { exitPresenterFullscreen } from './utils/lessonPresenter'
import { useTabRoute, readTab } from './utils/tabRoute'
import { LIBRARY_EDITOR_LEAVE } from '../lib/libraryEditorFrame'
import { clearGradingDraft, clearStored, readStored, readStoredDrafts, storeKey, writeStored, type GradingDraftMap } from './utils/gradingDrafts'

const TEACHER_NAV: { id: string; label: string; icon: IconName }[] = [
  { id: 'overview', label: 'Trang chủ', icon: 'home' },
  { id: 'students', label: 'Lớp & Học sinh', icon: 'users' },
  { id: 'library', label: 'Kho tài liệu', icon: 'library' },
  { id: 'exam-builder', label: 'Soạn & trộn đề', icon: 'assign' },
  { id: 'grading', label: 'Chấm bài', icon: 'check' },
  { id: 'reports', label: 'Báo lỗi đề', icon: 'alertCircle' },
  { id: 'versions', label: 'Phiên bản bài', icon: 'sparkles' },
  { id: 'schedule', label: 'Lịch dạy', icon: 'calendar' },
  { id: 'community', label: 'Bảng tin', icon: 'megaphone' },
]

const ADMIN_NAV: { id: 'analytics' | 'bulk-users' | 'moderation' | 'settings'; label: string; icon: IconName }[] = [
  { id: 'analytics', label: 'Phân tích toàn trường', icon: 'chart' },
  { id: 'bulk-users', label: 'Nhập Excel tạo TK', icon: 'upload' },
  { id: 'moderation', label: 'Duyệt vào Kho chung', icon: 'check' },
  { id: 'settings', label: 'Năm học & Thang điểm', icon: 'sliders' },
]

function getDockScale(idx: number, hoveredIdx: number | null) {
  if (hoveredIdx === null) return 1
  return idx === hoveredIdx ? 1.05 : 1
}

function readPref(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}

function writePref(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* trình duyệt chặn bộ nhớ */ }
}

const LOAD: { [K in Part]: (source: TeacherData) => Promise<NonNullable<Parts[K]>> } = {
  overview: (s) => s.overview(),
  roster: (s) => s.roster(),
  library: (s) => s.library(),
  queue: (s) => s.gradingQueue(),
  inbox: (s) => s.inbox(),
  versions: (s) => s.versionNotices(),
}
// Trang chủ dựng khung ngay, số liệu điền sau
const EMPTY_OVERVIEW: OverviewData = {
  todayLabel: '', slotsToday: null, slotsFooter: '', pendingCount: null, questionReports: null,
  reporterNames: {}, versionNotices: null, homework: [], homeworkFooter: '',
}

/** Bản làm việc của một phần đã tải: đổi ngay trong lượt vẽ khi phần đó có dữ liệu mới, để trang con không mở với danh sách cũ */
function usePartState<P, T>(part: P, pick: (part: P) => T) {
  const [state, setState] = useState(() => ({ part, value: pick(part) }))
  if (state.part !== part) setState({ part, value: pick(part) })
  const set = useCallback((next: T | ((previous: T) => T)) => setState((s) => (
    { ...s, value: typeof next === 'function' ? (next as (previous: T) => T)(s.value) : next }
  )), [])
  return [state.value, set] as const
}

// Trang chưa nối dữ liệu thật (C3-1 nối Trang chủ, Lớp & Học sinh, Kho tài liệu; C3-2 nối Chấm bài): chế độ thật khóa cả trang, không hiện số mẫu
const REAL_TABS = new Set(['overview', 'students', 'library', 'grading', 'reports', 'versions'])

type AppProps = {
  mode?: DataMode
  staff?: Me
  onSignOut?: () => Promise<void>
}

/** Nạp dữ liệu qua cổng teacherData rồi vẽ khung; chế độ thật lỗi thì báo + thử lại. */
export default function TeacherNewApp(props: AppProps) {
  return <CrashGuard><AppBody {...props} /></CrashGuard>
}

function AppBody({ mode = 'mock', staff, onSignOut }: AppProps) {
  const [state, setState] = useState<{ src?: TeacherData; me?: Me; session?: number; parts: Parts; busy: Part[]; error?: string }>({ parts: {}, busy: [] })
  const [attempt, setAttempt] = useState(0)
  const startupTurn = useRef(0)
  // Lượt đọc mới nhất của từng phần: kết quả cũ (hoặc của phiên cũ) về muộn thì bỏ
  const turns = useRef(0)
  const latest = useRef<Partial<Record<Part, number>>>({})

  /** keep: đọc lại sau khi ghi, lỗi thì giữ dữ liệu đang hiện và báo cho người gọi */
  const load = useCallback((source: TeacherData | Promise<TeacherData>, keys: Part[], keep = false) => Promise.all(keys.map((key) => {
    const turn = latest.current[key] = ++turns.current
    setState((p) => ({ ...p, busy: [...p.busy.filter((k) => k !== key), key],
      parts: p.parts[key] === null ? { ...p.parts, [key]: undefined } : p.parts }))
    const settle = (value: Parts[Part]) => {
      if (latest.current[key] !== turn) return
      setState((p) => ({ ...p, busy: p.busy.filter((k) => k !== key),
        parts: { ...p.parts, [key]: value === null && keep ? p.parts[key] ?? null : value } }))
    }
    return Promise.resolve(source).then((s): Promise<Parts[Part]> => LOAD[key](s)).then(settle, (e) => {
      settle(null)
      if (keep) throw e
    })
  })), [])

  useEffect(() => {
    let live = true
    const turn = ++startupTurn.current
    latest.current = {}
    createTeacherData(mode)
      .then(async (src) => {
        if (!live || startupTurn.current !== turn) return
        // Hồ sơ / quyền phải xong trước khi hiện dữ liệu
        const me = staff ?? await src.me()
        if (!live || startupTurn.current !== turn) return
        setState({ src, me, session: turn, parts: {}, busy: [] })
      })
      .catch((e: Error) => live && startupTurn.current === turn && setState({ error: e.message || 'Lỗi không rõ', parts: {}, busy: [] }))
    return () => {
      live = false
      latest.current = {}
    }
  }, [mode, staff, attempt])

  /** Thử lại / làm mới: đọc bằng nguồn mới, vì cổng dữ liệu nhớ một số lượt đọc (kể cả lượt lỗi) */
  function retry(keys: Part[]) {
    const session = latest.current
    const fresh = createTeacherData(mode)
    void load(fresh, keys)
    fresh.then((src) => { if (latest.current === session) setState((p) => ({ ...p, src })) }, () => {})
  }

  function retryStartup() {
    ++startupTurn.current
    latest.current = {}
    setState({ parts: {}, busy: [] })
    setAttempt((n) => n + 1)
  }

  if (state.error) return <StartupError message={`Không tải được dữ liệu: ${state.error}`} onRetry={retryStartup} />
  if (!state.me || !state.src || state.src.mode !== mode) return mode === 'real'
    ? <StartupWait key={attempt} text="Đang tải dữ liệu thật..." onRetry={retryStartup} /> : null
  const source = state.src
  return <Workspace key={state.session} real={mode === 'real'} src={source} data={{ me: state.me, ...state.parts }}
    busy={state.busy} onLoad={(keys) => { void load(source, keys) }}
    reload={async (keys) => { await load(source, keys, true) }}
    onSignOut={onSignOut} onRetry={retry} />
}

function Workspace({ real, src, data, busy, onLoad, onSignOut, onRetry, reload: reloadData }: {
  real: boolean
  src: TeacherData
  data: Parts & { me: Me }
  busy: Part[]
  onLoad: (keys: Part[]) => void
  onSignOut?: () => Promise<void>
  onRetry: (keys: Part[]) => void
  reload: (keys: Part[]) => Promise<void>
}) {
  // Tab theo đường dẫn (trang xem mẫu không có đường dẫn riêng thì theo bộ nhớ); vai, bài đang chấm và bản nháp giữ qua F5 bằng bộ nhớ của trình duyệt
  const mode = real ? 'real' : 'mock'
  const viewKey = storeKey('view', mode, data.me.id)
  const draftsKey = storeKey('drafts', mode, data.me.id)
  const [savedView] = useState(() => (readStored(viewKey) ?? {}) as { role?: string; tab?: string; adminTab?: string; gradingId?: string })
  const [role, setRole] = useState<'teacher' | 'admin'>('teacher')
  const [tab, setTab] = useState(() => readTab() ?? TEACHER_NAV.find((it) => it.id === savedView.tab)?.id ?? 'overview')
  const [tracking, setTracking] = useState<{ id: string; groupId?: string; mine?: boolean } | null>(null)
  const [adminTab, setAdminTab] = useState<'analytics' | 'bulk-users' | 'moderation' | 'settings'>(() => ADMIN_NAV.find((it) => it.id === savedView.adminTab)?.id ?? 'analytics')
  const [students, setStudents] = usePartState(data.roster, (r): Student[] => r?.students ?? [])
  const classes = data.roster?.classes ?? []
  const [gradingQueue, setGradingQueue] = usePartState(data.queue, (q): GradingSubmission[] => q ?? [])
  const [overview, setOverview] = usePartState(data.overview, (o) => o ?? null)
  const [toast, setToast] = useState('')
  const [queueRefreshing, setQueueRefreshing] = useState(false)
  const [queueError, setQueueError] = useState('')
  const queueRead = useRef(0)
  const queueChanges = useRef(new Map<string, number>())
  const queueVersion = useRef(0)
  const queueSource = useRef(src)
  const queueData = useRef(data.queue)
  queueData.current = data.queue
  const { news, items: newItems, see: seeNews } = useNewSubmissions(src)
  // Số ở đầu chuông lúc mở: mở là về 0 ở máy chủ nhưng khung đang đọc vẫn phải ghi số vừa thấy
  const [bellCounts, setBellCounts] = useState<{ pendingCount: number; autoCount: number } | null>(null)
  // Bài đã báo mà đọc lại hàng đợi vẫn không có (cho làm lại, gỡ bài): thôi nhắc
  const [goneItems, setGoneItems] = useState<NewItem[]>([])
  const [gradingTarget, setGradingTarget] = useState<{ id: string; attemptNo: number }>()
  const detailGeneration = useRef(0)
  const [detailEpoch, setDetailEpoch] = useState(0)
  async function refreshQueue() {
    const turn = ++queueRead.current
    const version = queueVersion.current
    setQueueRefreshing(true); setQueueError('')
    try {
      const fresh = real ? await createTeacherData(mode) : src
      const rows = await fresh.gradingQueue()
      if (turn !== queueRead.current) return
      queueSource.current = fresh
      ++detailGeneration.current
      detailLoading.current.clear()
      setDetailEpoch((n) => n + 1)
      setGradingQueue((previous) => mergeGradingQueue(previous, rows,
        new Set([...queueChanges.current].filter(([, v]) => v > version).map(([id]) => id))))
      setGoneItems(newItems.filter((item) => !hasSubmission(rows, item)))
      return rows
    } catch (error) {
      if (turn === queueRead.current) setQueueError(`Chưa tải lại được hàng đợi. ${error instanceof Error ? error.message : 'Hãy thử lại.'}`)
    } finally { if (turn === queueRead.current) setQueueRefreshing(false) }
  }
  async function reload(keys: Part[]) {
    // Hàng đợi chưa có hoặc đang đọc dở: đọc lại cả phần, để lượt cũ về muộn không đè lên
    const queueOnly = keys.includes('queue') && !!data.queue && !busy.includes('queue')
    const rest = queueOnly ? keys.filter((k) => k !== 'queue') : keys
    await Promise.all([queueOnly && refreshQueue(), rest.length > 0 && reloadData(rest)])
  }

  // Chế độ thật: các thao tác ghi chưa nối báo "Đang phát triển".
  const blockWrite = useCallback(() => {
    if (real) setToast(DEV_MSG)
    return real
  }, [real])
  const reports = useReportedQuestions(src)
  const started = useRef(new Set<Job>())
  const isBusy = (job: Job) => (job === 'reports' ? reports.loading : busy.includes(job))
  function reloadReports() {
    started.current.add('reports')
    return reports.reload()
  }
  const previousTab = useRef(tab)
  // Tab đang mở tải trước, xong nhóm trước mới tới nhóm sau; layout effect để nút Làm mới không nháy giữa hai nhóm
  useLayoutEffect(() => {
    const due = jobsDue(tab, started.current, (job) => started.current.has(job) && !isBusy(job) && (job === 'reports' || data[job] !== undefined))
    for (const job of due) started.current.add(job)
    const entered = previousTab.current !== tab
    previousTab.current = tab
    if (due.includes('reports') || (entered && tab === 'reports' && !reports.loading)) void reports.reload()
    const parts = due.filter((job) => job !== 'reports')
    if (parts.length) onLoad(parts)
    if (entered && tab === 'grading' && data.queue && !busy.includes('queue') && !queueRefreshing) void refreshQueue()
  }, [tab, data, busy, reports.loading])
  const refreshing = busy.length > 0 || reports.loading || queueRefreshing
  /** Làm mới: đọc lại nhóm chung trước, Kho và Báo lỗi đề theo sau như lúc mở app */
  function refreshAll() {
    if (refreshing) return
    started.current = new Set(SHARED)
    onRetry(SHARED)
  }
  const failed = failedJobs(data, !!reports.error)
  /** Một lần bấm đọc lại mọi phần đang hỏng; phần nào đang đọc thì thôi */
  function retryFailed() {
    const jobs = failed.filter((job) => !isBusy(job))
    if (jobs.includes('reports')) void reloadReports()
    const parts = jobs.filter((job) => job !== 'reports')
    if (parts.length) onRetry(parts)
  }
  const [reportTarget, setReportTarget] = useState<string>()
  const reportsLeaveGuardRef = useRef<((proceed: () => void) => void) | null>(null)
  const reportRows = reports.data ? waitingRows(reports.data) : null
  const reportsOverview = { ...(overview ?? EMPTY_OVERVIEW), questionReports: reportRows, versionNotices: data.versions ?? null, reporterNames: { ...overview?.reporterNames, ...Object.fromEntries((reports.data ?? []).flatMap((q) => q.reports.map((r) => [r.studentId, r.studentName]))) } }
  function openReport(key: string) { navigateWithGuard(() => { setReportTarget(key); setRole('teacher'); setTab('reports') }) }
  const bellItems = newItems.filter((item) => !goneItems.some((gone) => gone.id === item.id && gone.attemptNo === item.attemptNo) && !isHandled(gradingQueue, item))
  const missingCount = data.queue ? bellItems.filter((item) => !hasSubmission(gradingQueue, item)).length : 0
  function openNewSubmission(item: NewItem) {
    setNotifOpen(false)
    const ready = hasSubmission(gradingQueue, item)
    if (ready && role === 'teacher' && tab === 'grading' && gradingId === item.id) return
    navigateWithGuard(() => {
      setRole('teacher')
      setTab('grading')
      setGradingTarget(item)
      if (ready || !data.queue) return
      void refreshQueue().then((rows) => {
        if (!rows || hasSubmission(rows, item)) return
        setGradingTarget(undefined)
        setToast('Bài này không còn trong danh sách chấm. Có thể em vừa được cho làm lại.')
      })
    })
  }
  const openReports = reportRows?.filter((report) => report.status === 'open') ?? []
  const [mobileMenu, setMobileMenu] = useState(false)
  const [rail, setRail] = useState(() => readPref('teacher_rail') === '1')
  // Mặc định sáng như bản xanh rừng đã duyệt; nhớ lựa chọn sáng/tối qua F5
  const [dark, setDark] = useState(() => readPref('glass_theme') === 'dark')

  // Popovers & Modals Header: Tài khoản + Cài đặt + Thông báo + Tìm nhanh
  const [accountOpen, setAccountOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const bellRef = useRef<HTMLButtonElement>(null)
  const newFeedback = data.inbox?.feedback?.find((fb) => !fb.seen)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [globalQuery, setGlobalQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchIndex, setSearchIndex] = useState(0)
  const searchListId = useId()
  const searchWrapRef = useRef<HTMLDivElement>(null)
  const targetSeq = useRef(0)
  const [studentsTarget, setStudentsTarget] = useState<StudentsTarget>()
  const [libraryTarget, setLibraryTarget] = useState<LibraryTarget>()
  const [reduceMotion, setReduceMotion] = useState(() => readPref('teacher_motion') === 'reduced')
  // Chế độ mẫu: đề vừa trộn ở Soạn & trộn đề, cất vào Kho (chưa lưu thật; trang này khóa ở chế độ thật)
  const [savedExams, setSavedExams] = useState<LibraryMaterial[]>([])
  const [assignContext, setAssignContext] = useState<{ className?: string; topic?: string } | null>(null)
  const [focusMode, setFocusMode] = useState(() => readPref('teacher_focus') === '1')
  const [gradingDrafts, setGradingDrafts] = useState<GradingDraftMap>(() => readStoredDrafts(draftsKey))
  const [gradingId, setGradingId] = useState(savedView.gradingId)
  // Chỉ mở lại đúng bài này ở lần vẽ đầu sau F5; đổi tab qua lại vẫn như cũ
  const restoredGradingId = useRef(tab === 'grading' ? savedView.gradingId : undefined)
  const handleSelectSubmission = useCallback((id: string) => {
    restoredGradingId.current = undefined
    setGradingId(id)
  }, [])
  useEffect(() => { writeStored(draftsKey, gradingDrafts) }, [draftsKey, gradingDrafts])
  useEffect(() => { writeStored(viewKey, { role, tab, adminTab, gradingId }) }, [viewKey, role, tab, adminTab, gradingId])
  const [gradingDirty, setGradingDirty] = useState(false)
  const gradingLeaveGuardRef = useRef<((proceed: () => void) => void) | null>(null)
  const [studentsInitialView, setStudentsInitialView] = useState<'students' | 'gradebook'>('students')

  const navigateWithGuard = useCallback(
    (action: () => void) => {
      if (role === 'teacher' && tab === 'reports' && reportsLeaveGuardRef.current) { reportsLeaveGuardRef.current(action); return }
      if (role === 'teacher' && tab === 'grading' && gradingDirty && gradingLeaveGuardRef.current) {
        gradingLeaveGuardRef.current(action)
        return
      }
      action()
    },
    [role, tab, gradingDirty]
  )

  const navItems = role === 'teacher' ? TEACHER_NAV : ADMIN_NAV
  const activeNavIdx = navItems.findIndex((it) => it.id === (role === 'teacher' ? tab : adminTab))
  const navLabel = navItems[activeNavIdx].label
  // Khung soạn / nhập bài và hộp sửa câu tự hỏi qua LIBRARY_EDITOR_LEAVE; Chấm bài hỏi qua navigateWithGuard
  function leave(go: () => void) {
    if (window.dispatchEvent(new CustomEvent(LIBRARY_EDITOR_LEAVE, { cancelable: true, detail: go }))) navigateWithGuard(go)
  }
  const google = useGoogleAccount({ src, leave, setOpen: setSettingsOpen })
  useTabRoute({
    tab: role === 'teacher' ? tab : null,
    leave,
    open: (next) => {
      exitPresenterFullscreen()
      setRole('teacher')
      setTab(next)
      setTracking(null)
      setSettingsOpen(false)
      setHelpOpen(false)
      setNotifOpen(false)
      setAccountOpen(false)
      setMobileMenu(false)
    },
  })

  const appFrameRef = useRef<HTMLDivElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const headerToolsRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const navListRef = useRef<HTMLElement>(null)
  const [navPill, setNavPill] = useState<{ top: number; height: number } | null>(null)
  const [hoveredNavIdx, setHoveredNavIdx] = useState<number | null>(null)
  const [gradingHeaderSlot, setGradingHeaderSlot] = useState<HTMLDivElement | null>(null)
  const [ovHeaderSlot, setOvHeaderSlot] = useState<HTMLDivElement | null>(null)
  const [libHeaderSlot, setLibHeaderSlot] = useState<HTMLDivElement | null>(null)

  const measureNavPill = useCallback(() => {
    const nav = navListRef.current
    if (!nav) return
    const activeEl = nav.querySelector('.nav-item.is-active') as HTMLElement | null
    if (!activeEl) return
    const nextTop = activeEl.offsetTop
    const nextHeight = activeEl.offsetHeight
    setNavPill((prev) =>
      prev && prev.top === nextTop && prev.height === nextHeight ? prev : { top: nextTop, height: nextHeight }
    )
  }, [])

  useLayoutEffect(() => {
    measureNavPill()
  }, [tab, adminTab, role, rail, measureNavPill])

  useEffect(() => {
    const nav = navListRef.current
    const frame = appFrameRef.current
    const sidebar = sidebarRef.current
    if (!nav) return

    const ro = new ResizeObserver(() => {
      measureNavPill()
    })
    ro.observe(nav)
    const activeEl = nav.querySelector('.nav-item.is-active') as HTMLElement | null
    if (activeEl) ro.observe(activeEl)

    const onTransitionEnd = (e: TransitionEvent) => {
      if (e.propertyName === 'grid-template-columns' || e.propertyName === 'width' || e.propertyName === 'padding') {
        measureNavPill()
      }
    }
    frame?.addEventListener('transitionend', onTransitionEnd)
    sidebar?.addEventListener('transitionend', onTransitionEnd)

    return () => {
      ro.disconnect()
      frame?.removeEventListener('transitionend', onTransitionEnd)
      sidebar?.removeEventListener('transitionend', onTransitionEnd)
    }
  }, [tab, adminTab, role, rail, measureNavPill])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    writePref('glass_theme', dark ? 'dark' : 'light')
  }, [dark])

  useEffect(() => {
    writePref('teacher_rail', rail ? '1' : '0')
  }, [rail])

  useEffect(() => {
    document.documentElement.dataset.role = 'teacher'
  }, [])

  useEffect(() => {
    if (window.matchMedia('(max-width: 1366px)').matches) window.scrollTo(0, 0)
  }, [tab, adminTab])

  useEffect(() => {
    if (role !== 'teacher' || tab !== 'students') setStudentsTarget(undefined)
    if (role !== 'teacher' || tab !== 'library') setLibraryTarget(undefined)
  }, [role, tab])

  useEffect(() => {
    document.documentElement.dataset.motion = reduceMotion ? 'reduced' : 'smooth'
    writePref('teacher_motion', reduceMotion ? 'reduced' : 'smooth')
  }, [reduceMotion])

  useEffect(() => {
    writePref('teacher_focus', focusMode ? '1' : '0')
  }, [focusMode])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), Math.max(4200, toast.length * 60)) // câu dài cần thêm giờ đọc
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!headerToolsRef.current?.contains(e.target as Node)) {
        setAccountOpen(false)
        setNotifOpen(false)
      }
      if (!searchWrapRef.current?.contains(e.target as Node)) {
        setSearchOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
      if (e.key === 'Escape') {
        setAccountOpen(false)
        setNotifOpen(false)
        setSearchOpen(false)
        setHelpOpen(false)
        setMobileMenu(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  /** Lỗi thì ném ra cho hộp hỏi hiện; chờ đọc lại xong mới trả về để không bấm nhầm lần hai trên danh sách cũ */
  const chooseVersion: ChooseVersion = async (notice, choice) => {
    const done = choiceResult(notice, choice, await src.applyVersion(notice.kind, notice.sourceId, choice))
    // Trang chủ đếm bài nộp theo từng bản nên cũng đọc lại
    await reload(['versions', 'library', 'overview']).then(() => setToast(done), () => setToast(`${done} Chưa tải lại được dữ liệu, hãy tải lại trang.`))
  }

  const refreshOverview = () => { void reload(['overview']).catch(() => {}) }
  const rereadBusyQueue = () => { if (busy.includes('queue')) void reload(['queue']).catch(() => {}) }

  // Chờ cổng dữ liệu xác nhận (saveGrade ném lỗi nếu bị từ chối), rồi mới ghi số trả về.
  function handleSaveGrade(id: string, score: number, feedback: string, questionScores?: Record<string, number>, attemptNo?: number, status?: string, notes?: Record<string, string>): Promise<void> {
    return src.saveGrade(id, score, feedback, attemptNo, status, questionScores, notes)
      .then((saved) => {
        applyGrade(id, saved.score, saved.feedback, questionScores, notes)
        // Còn lượt đọc bắt đầu trước khi lưu thì đọc lại, kẻo số cũ về muộn đè số mới
        if (busy.includes('overview')) refreshOverview()
        rereadBusyQueue()
        void rereadQuestions(id)
      })
  }

  /** Lưu xong thì đọc lại các câu để lấy kết quả mới của máy chủ. Lỗi thì thôi: điểm đã lưu, applyGrade đã bỏ kết quả theo điểm cũ. */
  async function rereadQuestions(id: string) {
    const turn = detailGeneration.current
    const version = queueVersion.current
    const rows = queueData.current
    try {
      // src, không phải queueSource: saveGrade chỉ xóa bộ nhớ đệm chi tiết của chính nguồn đã lưu
      const { questions } = await src.gradingDetail(id)
      if (!questions || turn !== detailGeneration.current || rows !== queueData.current || (queueChanges.current.get(id) ?? 0) > version) return
      setGradingQueue((prev) => prev.map((q) => (q.id === id ? { ...q, questions } : q)))
    } catch { /* xem ghi chú ở đầu hàm */ }
  }

  function removeReopened(id: string, attemptNo: number) {
    queueChanges.current.set(id, ++queueVersion.current)
    setGradingQueue((previous) => previous.filter((row) => row.id !== id || row.attemptNumber !== attemptNo))
    setGradingDrafts((previous) => clearGradingDraft(previous, id))
    detailLoading.current.delete(id)
  }

  function handleRetaken(id: string, attemptNo: number) {
    removeReopened(id, attemptNo)
    refreshOverview()
    rereadBusyQueue()
  }

  async function handleReopen(id: string, attemptNo: number, feedback?: string, status?: string) {
    await src.reopenSubmission(id, attemptNo, feedback, status)
    handleRetaken(id, attemptNo)
  }

  function handleAssigned(message: string) {
    setToast(message)
    reload(['roster', 'overview', 'queue'])
      .catch(() => setToast(`${message} Chưa tải lại được danh sách. Hãy tải lại trang.`))
  }

  // Chế độ thật: hàng đợi chỉ có tóm tắt, mở bài nào tải câu hỏi + ảnh bài đó (một lần)
  const detailLoading = useRef(new Set<string>())
  // Layout effect: phải xóa trước khi trang Chấm bài (effect con) xin lại chi tiết cho hàng đợi mới
  useLayoutEffect(() => {
    detailLoading.current.clear()
    queueSource.current = src
    // Danh sách vừa về mới hơn lượt làm mới còn đang chạy
    ++queueRead.current
    setQueueRefreshing(false)
    setQueueError('')
  }, [data.queue])
  const handleOpenSubmission = useCallback(
    (id: string) => {
      if (detailLoading.current.has(id)) return
      detailLoading.current.add(id)
      const turn = detailGeneration.current
      const version = queueVersion.current
      const patch = (p: Partial<GradingSubmission>) => {
        if (turn !== detailGeneration.current || (queueChanges.current.get(id) ?? 0) > version) return
        setGradingQueue((prev) => prev.map((q) => (q.id === id ? { ...q, ...p } : q)))
      }
      queueSource.current
        .gradingDetail(id)
        .then(patch)
        .catch((e: Error) => {
          if (turn !== detailGeneration.current) return
          detailLoading.current.delete(id)
          setGradingQueue((prev) => prev.map((q) => q.id === id && !q.loaded && turn === detailGeneration.current
            ? { ...q, loadError: e.message || 'Lỗi không rõ' } : q))
        })
    },
    [src, real, detailEpoch]
  )

  async function handleMarkReviewed(items: { id: string; attemptNo: number }[]) {
    await src.markReviewed(items)
    const reviewedAt = new Date().toISOString()
    setGradingQueue((prev) => prev.map((q) => (items.some((item) => item.id === q.id) ? { ...q, reviewedAt } : q)))
    // Lượt làm mới bắt đầu trước đó sẽ về với dấu cũ: đọc lại
    if (queueRefreshing) void refreshQueue()
  }

  function applyGrade(id: string, score: number, feedback: string, questionScores?: Record<string, number>, notes?: Record<string, string>) {
    queueChanges.current.set(id, ++queueVersion.current)
    if (real && gradingQueue.some((q) => q.id === id && q.status === 'pending')) {
      setOverview((previous) => previous?.pendingCount != null
        ? { ...previous, pendingCount: Math.max(0, previous.pendingCount - 1) } : previous)
    }
    setGradingQueue((prev) =>
      prev.map((q) =>
        q.id === id
          ? {
              ...q,
              status: 'graded',
              score,
              feedback,
              autoGraded: false,
              reviewedAt: new Date().toISOString(),
              // Giáo viên đã cho điểm khác 0 thì không còn là bài máy ghi 0
              isBlank: q.isBlank && score === 0,
              // Cùng luật máy chủ: không gửi điểm câu mà đổi tổng thì điểm câu đã lưu bị bỏ
              questions: q.questions.map((item: GradingQuestion) => {
                const teacherScore = questionScores ? questionScores[item.exerciseId] : score === q.score ? item.teacherScore : null
                return { ...item, teacherScore, score: teacherScore ?? item.autoScore ?? item.score, needsReview: false,
                  // Kết quả theo điểm câu cũ không còn đúng: bỏ, màn hình suy lại tới khi đọc xong từ máy chủ
                  result: item.teacherScore != null && item.maxScore > 0 ? undefined : item.result,
                  teacherNote: notes?.[item.exerciseId] ?? item.teacherNote }
              }),
            }
          : q
      )
    )
  }

  function handleUpdateMatrixCell(studentId: string, examId: string, val: number | null) {
    if (blockWrite()) return
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, scores: { ...s.scores, [examId]: val } } : s))
    )
  }

  /** Sau khi ghi lớp, học sinh: người gọi chờ danh sách; Trang chủ và Chấm bài (có tên lớp, tên em) đọc lại phía sau */
  function reloadRoster() {
    const roster = reload(['roster'])
    reload(['overview', 'queue']).catch(() => {})
    return roster
  }

  // Gợi ý tìm kiếm nhanh toàn cục
  const allLibraryMaterials = useMemo(
    () => (real ? data.library?.materials : [...savedExams, ...(data.library?.materials ?? [])]),
    [real, data.library, savedExams],
  )
  const quickMatches = useMemo(
    () => quickSearch(globalQuery, { students, classes, materials: allLibraryMaterials }),
    [globalQuery, students, classes, allLibraryMaterials],
  )
  const activeSearchIdx = quickMatches.length > 0 ? Math.min(searchIndex, quickMatches.length - 1) : -1
  const openQuickMatch = useCallback(
    (item: QuickSearchItem) => {
      setSearchOpen(false)
      setGlobalQuery('')
      setSearchIndex(0)
      searchInputRef.current?.blur()
      navigateWithGuard(() => {
        setRole('teacher')
        const n = ++targetSeq.current
        if (item.type === 'Học sinh') {
          setStudentsInitialView('students')
          setStudentsTarget({ kind: 'student', id: item.id, n })
          setTab('students')
        } else if (item.type === 'Lớp') {
          setStudentsInitialView('students')
          setStudentsTarget({ kind: 'class', id: item.id, n })
          setTab('students')
        } else {
          setLibraryTarget({ id: item.id, n })
          setTab('library')
        }
      })
    },
    [navigateWithGuard],
  )
  const displayName = real ? data.me.name : 'Thầy Duy Anh'
  const fullDisplayName = real ? data.me.name : 'Thầy Nguyễn Duy Anh'
  const roleLabel = real
    ? data.me.role === 'admin' ? 'Quản trị viên' : 'Giáo viên'
    : role === 'teacher' ? 'Giáo viên' : 'Quản trị viên'

  const sliderScale = getDockScale(activeNavIdx, hoveredNavIdx)
  // Cả hai chế độ đếm từ hàng đợi (chế độ thật: bài mình giao, status 'done'), lưu chấm xong là giảm ngay
  const pendingGradingCount = gradingQueue.filter((q) => q.status === 'pending').length
  // Hàng đợi về trước số liệu Trang chủ thì đếm luôn từ đó
  const pendingCount = (real ? overview?.pendingCount : null) ?? (data.queue ? pendingGradingCount : overview?.pendingCount ?? null)
  const showGreeting = role === 'teacher' && tab === 'overview'
  // Màn chào lấy số từ cùng nguồn với Trang chủ (teacherData); thiếu nguồn thì nói thẳng, không bịa
  const nextSlot = overview?.slotsToday?.find((s) => s.status === 'upcoming')
  const nextClassLine = data.overview === undefined ? 'Đang tải lịch dạy…'
    : !overview || overview.slotsToday === null ? 'Lịch dạy đang phát triển'
    : nextSlot ? `${nextSlot.time} · ${nextSlot.className} · ${nextSlot.room}` : 'Hôm nay không còn ca dạy nào'
  const welcomeSummary = [
    pendingCount === null ? null : `${pendingCount} bài chờ chấm`,
    reportRows === null ? null : `${openReports.length} báo lỗi đề`,
  ].filter(Boolean).join(' · ') || (data.overview === undefined || reports.loading ? 'Đang tải số liệu…' : 'Chưa tải được số liệu')
  // Trang chủ tự chờ từng khối; tab khác chờ phần của mình (undefined = đang tải, null = hỏng)
  const job = tab === 'overview' ? undefined : TAB_JOB[tab]
  const tabData = !job ? true : job !== 'reports' ? data[job] : reports.data ?? (reports.loading ? undefined : null)
  // Điện thoại, iPad dọc: thanh đầu gọn một hàng; ô riêng của từng trang xuống hàng ngay dưới (.slim-under)
  const compact = useCompactLayout('(max-width: 1024px)')
  const slim = compact && role === 'teacher'
  const pageSlot = role !== 'teacher' ? null : tab === 'grading' ? <div className="grading-header-slot" ref={setGradingHeaderSlot} />
    : tab === 'library' ? <div className="library-header-slot" ref={setLibHeaderSlot} />
    : tab === 'exam-builder' ? <div id="exam-header-slot" className="exam-header-slot" />
    : tab === 'reports' ? <div id="reports-header-slot" className="reports-header-slot" />
    : ['versions', 'schedule', 'community'].includes(tab) ? <div id="page-header-slot" className="page-header-slot" />
    : showGreeting ? <div className="ov-header-slot" ref={setOvHeaderSlot} /> : null
  const isFixedViewport =
    role === 'teacher' &&
    (tab === 'overview' || tab === 'students' || tab === 'library' || tab === 'exam-builder' || tab === 'grading' || tab === 'reports')

  return (
    <DataModeContext.Provider value={{ real, blockWrite, retrying: failed.some(isBusy) }}>
      {/* isTestProject: nhãn cho biết đang ở bản THỬ; trên app thật chỉ dữ liệu mẫu mới có nhãn */}
      {!real && <div className="data-real-strip" role="status">Dữ liệu mẫu, không phải lớp của bạn</div>}
      {real && isTestProject(import.meta.env.VITE_SUPABASE_URL) && <div className="data-real-strip" role="status">Dữ liệu thật trên Supabase THỬ</div>}
      <div
        ref={appFrameRef}
        className={`app-frame ${rail ? 'is-rail' : ''} ${focusMode ? 'is-focus' : ''} ${isFixedViewport ? 'is-fixed-viewport' : ''}`}
      >
        {/* Sidebar trái - Glassy SideBar V5 */}
        {mobileMenu && <button type="button" className="mobile-nav-backdrop" aria-label="Đóng menu" onClick={() => setMobileMenu(false)} />}
        <aside id="app-navigation" ref={sidebarRef} className={`sidebar ${mobileMenu ? 'is-open' : ''}`}>
          <div className="sidebar-top-row">
            <a
              className="brand"
              href="#top"
              onClick={(e) => {
                e.preventDefault()
                setMobileMenu(false)
                navigateWithGuard(() => {
                  setRole('teacher')
                  setTab('overview')
                })
              }}
            >
              <img className="brand-logo" src="/app-icon.svg?v=4" alt="Danlora" />
              {!rail && (
                <div className="brand-text-wrap">
                  <strong>Danlora</strong>
                </div>
              )}
            </a>
            <button
              type="button"
              className="sidebar-glass-toggle"
              onClick={() => window.matchMedia('(max-width: 1366px)').matches ? setMobileMenu(false) : setRail((v) => !v)}
              title={rail ? 'Mở rộng menu' : 'Thu gọn menu'}
              aria-label={mobileMenu ? 'Đóng menu' : rail ? 'Mở rộng menu' : 'Thu gọn menu'}
            >
              <Icon name={rail ? 'chevronRight' : 'chevronLeft'} size={13} />
            </button>
          </div>

          {/* Danh sách menu chính */}
          <nav
            ref={navListRef}
            className="nav-list"
            aria-label="Điều hướng chính"
            onMouseLeave={() => setHoveredNavIdx(null)}
          >
            {navPill && (
              <span
                className="nav-pill-slider"
                aria-hidden="true"
                style={
                  {
                    '--pill-top': `${navPill.top}px`,
                    '--slider-scale': sliderScale,
                    height: `${navPill.height}px`,
                    zIndex: hoveredNavIdx === activeNavIdx ? 5 : 0,
                  } as CSSProperties
                }
              />
            )}
            {navItems.map((it, idx) => {
              const isActive = role === 'teacher' ? tab === it.id : adminTab === it.id
              const scale = getDockScale(idx, hoveredNavIdx)
              const openReportsCount = openReports.length
              const badgeCount =
                it.id === 'grading'
                  ? pendingGradingCount
                  : it.id === 'reports'
                  ? openReportsCount
                  : it.id === 'students'
                  ? students.length
                  : 0
              const isBadgeRed = it.id === 'reports'
              const isBadgeOrange = it.id === 'grading'
              const isDemoLocked = real && (role === 'admin' || !REAL_TABS.has(it.id))
              const NavItem = 'button'

              return (
                <NavItem
                  key={it.id}
                  type="button"
                  className={`nav-item ${isActive ? 'is-active' : ''}`}
                  style={{ '--dock-scale': scale } as CSSProperties}
                  title={rail ? it.label : undefined}
                  aria-label={rail ? it.label : undefined}
                  onMouseEnter={() => setHoveredNavIdx(idx)}
                  onClick={() => {
                    setMobileMenu(false)
                    navigateWithGuard(() => {
                      if (role === 'teacher') {
                        if (it.id === 'students') setStudentsInitialView('students')
                        setTab(it.id)
                      } else {
                        setAdminTab(it.id as typeof adminTab)
                      }
                    })
                  }}
                >
                  <Icon name={it.icon} size={19} />
                  {!rail ? (
                    <>
                      <span className="nav-item-label">{it.label}</span>
                      {isDemoLocked && (
                        <span className="nav-item-badge">{it.id === 'schedule' ? 'Sắp có' : 'demo'}</span>
                      )}
                      {badgeCount > 0 && (
                        <span className={`nav-item-badge ${isBadgeRed ? 'is-red' : isBadgeOrange ? 'is-orange' : 'is-teal'}`}>
                          {badgeCount}
                        </span>
                      )}
                    </>
                  ) : (
                    badgeCount > 0 && (
                      <span className={`nav-item-dot-badge ${isBadgeRed ? 'is-red' : isBadgeOrange ? 'is-orange' : ''}`} />
                    )
                  )}
                </NavItem>
              )
            })}
          </nav>

          {!rail && (
            <div className="sidebar-term-badge">
              {!real && <strong>Học kỳ I · 2026–2027</strong>}
              <span>Danlora</span>
            </div>
          )}
        </aside>

        {/* Không gian làm việc chính */}
        <div className="workspace">
          <header className={`top-header ${showGreeting && !slim ? '' : 'is-compact'} ${slim ? 'is-slim' : ''}`}>
            <div className="header-left-slot">
              <button
                type="button"
                className="icon-btn mobile-only"
                onClick={() => { setRail(false); setMobileMenu((v) => !v) }}
                aria-label={mobileMenu ? "Đóng menu" : "Mở menu"}
                aria-expanded={mobileMenu}
                aria-controls="app-navigation"
              >
                ☰
              </button>
              <strong className="mobile-page-title">{navLabel}</strong>
              {role === 'teacher' && tabData === undefined && <h1 className="library-header-title">{navLabel}</h1>}
              {!slim && pageSlot}
            </div>

            <div className="header-tools" ref={headerToolsRef}>
              {/* Tìm kiếm nhanh toàn cục Ctrl+K */}
              <div ref={searchWrapRef} className={`global-search-wrap ${slim && searchOpen ? 'is-open' : ''}`}
                onBlur={(e) => { if (slim && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setSearchOpen(false) }}>
                <div className="search-box">
                  <Icon name="search" size={16} />
                  <input
                    ref={searchInputRef}
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={searchOpen}
                    aria-controls={searchOpen ? searchListId : undefined}
                    aria-activedescendant={searchOpen && activeSearchIdx >= 0 ? `${searchListId}-opt-${activeSearchIdx}` : undefined}
                    value={globalQuery}
                    onFocus={() => {
                      setSearchOpen(true)
                      setAccountOpen(false)
                      setNotifOpen(false)
                    }}
                    onChange={(e) => {
                      setGlobalQuery(e.target.value)
                      setSearchIndex(0)
                      setSearchOpen(true)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        if (!quickMatches.length) return
                        e.preventDefault()
                        setSearchOpen(true)
                        setSearchIndex((i) => (i + 1) % quickMatches.length)
                      } else if (e.key === 'ArrowUp') {
                        if (!quickMatches.length) return
                        e.preventDefault()
                        setSearchOpen(true)
                        setSearchIndex((i) => (i - 1 + quickMatches.length) % quickMatches.length)
                      } else if (e.key === 'Enter') {
                        e.stopPropagation()
                        if (e.nativeEvent.isComposing) return
                        e.preventDefault()
                        if (searchOpen && quickMatches.length > 0) {
                          openQuickMatch(quickMatches[activeSearchIdx >= 0 ? activeSearchIdx : 0])
                        }
                      } else if (e.key === 'Escape') {
                        e.preventDefault()
                        e.stopPropagation()
                        setSearchOpen(false)
                        searchInputRef.current?.blur()
                      }
                    }}
                    placeholder="Tìm nhanh..."
                    aria-label="Tìm lớp, học sinh, bài tập, tài liệu"
                    title="Tìm lớp, học sinh, bài tập, tài liệu... (Ctrl+K)"
                  />
                </div>
                {slim && searchOpen && (
                  <button type="button" className="icon-btn slim-search-close" aria-label="Đóng tìm nhanh" onClick={() => { setSearchOpen(false); searchInputRef.current?.blur() }}>
                    <Icon name="close" size={18} />
                  </button>
                )}
                {searchOpen && (
                  <div id={searchListId} className="global-search-drop" role="listbox" aria-label="Kết quả tìm nhanh">
                    {!globalQuery.trim() ? (
                      <div className="global-search-hint">Gõ tên học sinh, lớp hoặc bài. Không cần gõ dấu.</div>
                    ) : quickMatches.length > 0 ? (
                      quickMatches.map((m, idx) => {
                        const isActive = idx === activeSearchIdx
                        const fullTitle = m.meta ? `${m.label} — ${m.meta}` : m.label
                        return (
                          <button
                            key={`${m.type}-${m.id}`}
                            id={`${searchListId}-opt-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isActive}
                            className={`global-search-opt ${isActive ? 'is-active' : ''}`}
                            title={fullTitle}
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setSearchIndex(idx)}
                            onClick={() => openQuickMatch(m)}
                          >
                            <span className="pill">{m.type}</span>
                            <span className="global-search-label">{m.label}</span>
                            {m.meta && <span className="global-search-meta">{m.meta}</span>}
                          </button>
                        )
                      })
                    ) : (
                      <div className="global-search-empty">Không tìm thấy &ldquo;{globalQuery.trim()}&rdquo;</div>
                    )}
                    {(data.roster === undefined || data.library === undefined) && (
                      <div className="global-search-status" role="status">Đang tải thêm…</div>
                    )}
                    {data.roster === null && (
                      <div className="global-search-status is-error">Chưa tải được danh sách học sinh</div>
                    )}
                    {data.library === null && (
                      <div className="global-search-status is-error">Chưa tải được Kho tài liệu</div>
                    )}
                  </div>
                )}
              </div>

              {/* Cụm icon: Sáng/Tối, Thông báo, Cài đặt, Hỏi đáp */}
              <div className="utility-pill">
                {slim && (
                  <button type="button" className="slim-search-btn" aria-label="Tìm nhanh trong cả app" onClick={() => searchInputRef.current?.focus()}>
                    <Icon name="search" size={20} />
                  </button>
                )}
                {!slim && <button
                  type="button"
                  aria-label={dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                  title={dark ? 'Giao diện sáng' : 'Giao diện tối'}
                  onClick={() => setDark((d) => !d)}
                >
                  {dark ? '☀' : '☾'}
                </button>}
                <button
                  ref={bellRef}
                  type="button"
                  aria-label={news?.pendingCount ? `Thông báo, ${news.pendingCount} bài mới cần chấm` : 'Thông báo'}
                  title="Thông báo nộp bài"
                  onClick={() => {
                    if (!notifOpen) {
                      setBellCounts(news)
                      void seeNews()
                    }
                    setNotifOpen((v) => !v)
                    setAccountOpen(false)
                    setSearchOpen(false)
                  }}
                >
                  <Icon name="bell" size={18} />
                  {news?.pendingCount ? <span className="notif-count" aria-hidden="true">{news.pendingCount > 99 ? '99+' : news.pendingCount}</span>
                    : (openReports.length > 0 || newFeedback) && <span className="notif-dot" />}
                </button>
                {!slim && <><button
                  type="button"
                  aria-label="Cài đặt"
                  title="Cài đặt không gian làm việc"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Icon name="settings" size={18} />
                </button>
                <button
                  type="button"
                  aria-label="Hỏi đáp"
                  title="Hướng dẫn phím tắt & thao tác"
                  onClick={() => setHelpOpen(true)}
                >
                  <Icon name="help" size={18} />
                </button></>}
              </div>

              {/* Popover Thông báo (AL-09: Bài nộp, Báo lỗi câu hỏi, Góp ý) */}
              {notifOpen && (
                <div className="header-popover" role="dialog" aria-label="Thông báo mới" style={{ width: '340px' }}>
                  <div className="panel-head">
                    <strong>Thông báo mới</strong>
                    {real && data.queue === null ? (
                      <a className="btn-link" href={GRADING_PATH} target="_top">Mở Chấm bài ở giao diện cũ</a>
                    ) : (
                      <button type="button" className="btn-link" onClick={() => { setNotifOpen(false); setRole('teacher'); setTab('grading') }}>Chấm ngay</button>
                    )}
                  </div>
                  <div className="stack-col" style={{ gap: '6px' }}>
                    {/* Bài mới nộp từ lần xem trước; máy chủ chưa có phần này (null) thì ẩn */}
                    {news && (
                      <section className="notif-new" aria-label="Bài mới nộp">
                        {!!bellCounts?.pendingCount && <strong>{bellCounts.pendingCount} bài mới cần chấm</strong>}
                        {!!bellCounts?.autoCount && <small className="muted">{bellCounts.autoCount} bài mới máy đã chấm</small>}
                        {!bellCounts?.pendingCount && !bellCounts?.autoCount && <small className="muted">{bellItems.length ? 'Các bài vừa báo' : 'Chưa có bài mới nộp.'}</small>}
                        {bellItems.length > 0 && <div className="notif-new-list">
                          {bellItems.map((item) => (
                            <button key={item.id} type="button" className="notif-item-row" onClick={() => openNewSubmission(item)}>
                              <span><strong>{item.studentName}</strong> · {classText(item.className)}</span>
                              <span>{item.examTitle}</span>
                              <small className="muted">Nộp {formatDateTime(item.submittedAtIso)}{item.autoGraded && ' · Máy đã chấm'}</small>
                            </button>
                          ))}
                        </div>}
                      </section>
                    )}

                    {reportRows === null && (reports.loading ? <small className="muted" role="status">Đang tải báo lỗi đề…</small>
                      : <LoadRetry label="Báo lỗi đề" onRetry={retryFailed} />)}
                    {/* Báo lỗi câu hỏi từ học sinh (AL-09) */}
                    {openReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="notif-item-row"
                        style={{ borderLeft: '3px solid var(--red, #ef4444)', cursor: 'pointer' }}
                        onClick={() => { setNotifOpen(false); openReport(rep.id) }}
                        role="button" tabIndex={0}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setNotifOpen(false); openReport(rep.id) } }}
                        title="Bấm để mở trang xử lý báo lỗi đề"
                      >
                        <div className="row-between">
                          <strong style={{ color: 'var(--red, #ef4444)', fontSize: '12.5px' }}>Báo lỗi câu hỏi · {reportsOverview.reporterNames[rep.student_id] ?? rep.student_id}</strong>
                          <small className="muted">Mới</small>
                        </div>
                        <span style={{ fontSize: '12px' }}>{rep.note}</span>
                      </div>
                    ))}

                    {/* Góp ý của học sinh (AL-09) */}
                    {data.inbox === undefined ? <small className="muted" role="status">Đang tải góp ý…</small>
                      : data.inbox?.feedback == null && <LoadRetry label="Góp ý" onRetry={retryFailed} />}
                    {newFeedback && (
                      <div className="notif-item-row" style={{ borderLeft: '3px solid var(--mint, #0d9488)' }}>
                        <div className="row-between">
                          <strong style={{ color: 'var(--mint-dark, #0d9488)', fontSize: '12.5px' }}>{FEEDBACK_KIND[newFeedback.kind] ?? 'Góp ý'} · {students.find((s) => s.id === newFeedback.user_id)?.name ?? 'Học sinh'}</strong>
                          <small className="muted">{viDate(newFeedback.created_at)}</small>
                        </div>
                        <span style={{ fontSize: '12px' }}>{newFeedback.message}</span>
                      </div>
                    )}
                    <button type="button" className="btn-link" onClick={() => { bellRef.current?.focus(); setNotifOpen(false); setFeedbackOpen(true) }}>Xem tất cả góp ý</button>
                  </div>
                </div>
              )}

              {/* Chip Tài khoản + Popover Card Tài khoản & Đăng xuất */}
              <div className="account-wrap">
                <button
                  type="button"
                  className="account-chip"
                  aria-label={slim ? 'Tài khoản và cài đặt' : undefined}
                  aria-expanded={accountOpen}
                  onClick={() => {
                    setAccountOpen((v) => !v)
                    setNotifOpen(false)
                    setSearchOpen(false)
                  }}
                >
                  <span className="avatar-img avatar-letters" aria-hidden="true">{getInitials(displayName)}</span>
                  <div style={{ textAlign: 'left' }}>
                    <strong>{displayName}</strong>
                    <small>{roleLabel}</small>
                  </div>
                  <Icon name="chevronDown" size={16} />
                </button>

                {accountOpen && (
                  <div className="header-popover account-popover" role="dialog" aria-label="Tài khoản giáo viên">
                    <div className="account-pop-head">
                      <span className="avatar-img avatar-letters" aria-hidden="true">{getInitials(fullDisplayName)}</span>
                      <div>
                        <strong>{fullDisplayName}</strong>
                        <small className="muted">{real ? roleLabel : 'duyanh@studyduyanh.vn'}</small>
                      </div>
                    </div>

                    <div className="account-pop-actions">
                      {slim && (
                        <button type="button" className="pop-menu-btn" onClick={() => { setAccountOpen(false); setDark((d) => !d) }}>
                          <Icon name={dark ? 'sun' : 'moon'} size={16} /> {dark ? 'Giao diện sáng' : 'Giao diện tối'}
                        </button>
                      )}
                      <button type="button" className="pop-menu-btn" onClick={() => { setAccountOpen(false); setSettingsOpen(true) }}>
                        <Icon name="settings" size={16} /> Cài đặt hiển thị
                      </button>
                      {slim && (
                        <button type="button" className="pop-menu-btn" onClick={() => { setAccountOpen(false); setHelpOpen(true) }}>
                          <Icon name="help" size={16} /> Hướng dẫn thao tác
                        </button>
                      )}
                      <button type="button" className="pop-menu-btn" onClick={() => { setAccountOpen(false); if (!blockWrite()) setToast('Đã mở hộp thoại đổi mật khẩu an toàn.') }}>
                        <Icon name="shield" size={16} /> Bảo mật & Đổi mật khẩu
                      </button>
                      {window.parent !== window && (
                        <button type="button" className="pop-menu-btn" onClick={() => { setAccountOpen(false); navigateWithGuard(() => window.top!.location.assign('/teacher/students')) }}>
                          <span aria-hidden="true" style={{ width: 16, textAlign: 'center' }}>←</span> Giao diện cũ
                        </button>
                      )}
                      <button
                        type="button"
                        className="pop-menu-btn is-danger"
                        onClick={() => {
                          setAccountOpen(false)
                          if (onSignOut) navigateWithGuard(() => { void onSignOut().then(clearStored, () => setToast('Không đăng xuất được. Hãy thử lại.')) })
                          else if (!real) setToast('Đã đăng xuất khỏi phiên làm việc hiện tại.')
                        }}
                      >
                        <Icon name="logout" size={16} /> Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </header>
          {slim && <div className="slim-under">{pageSlot}</div>}

          <main className="main-sheet" key={`${role}-${role === 'teacher' ? tab : adminTab}`}>
            {real && (role === 'admin' || !REAL_TABS.has(tab)) ? (
              <div className="dev-lock-page">
                <DevLockBox
                  badge={tab === 'schedule' ? 'Sắp có' : undefined}
                  title="Đang phát triển"
                  note="Chế độ dữ liệu thật mới nối Trang chủ, Lớp & Học sinh, Kho tài liệu, Chấm bài. Trang này đang phát triển, sẽ mở sau."
                />
              </div>
            ) : role === 'admin' ? (
              <AdminPages section={adminTab} onToast={setToast} />
            ) : tabData === undefined ? <PageWait title={navLabel} />
            : tabData === null ? <div className="data-state is-error"><LoadRetry label={navLabel} onRetry={retryFailed} /></div>
            : (
              <>
                {tab === 'overview' && (
                  <OverviewPage
                    students={students}
                    classes={classes}
                    pendingCount={pendingCount}
                    overview={reportsOverview}
                    versionsLoading={data.versions === undefined}
                    onChooseVersion={chooseVersion}
                    overviewState={data.overview === undefined ? 'loading' : data.overview === null ? 'error' : undefined}
                    gradingUnavailable={real && data.queue === null}
                    rosterState={data.roster === undefined ? 'loading' : data.roster === null ? 'error' : undefined}
                    reportsLoading={reports.loading}
                    headerSlot={ovHeaderSlot}
                    onNavigate={(next) => navigateWithGuard(() => setTab(next))}
                    onOpenReport={openReport}
                    onToast={setToast}
                    onRetry={retryFailed}
                    onRefresh={refreshAll}
                    refreshing={refreshing}
                    onTrackAssignment={(id) => setTracking({ id, mine: true })}
                  />
                )}
                {tab === 'library' && data.library && (
                  <LibraryPage
                    staff={data.me}
                    materials={real ? data.library.materials : [...savedExams, ...data.library.materials]}
                    courses={data.library.courses}
                    chapters={data.library.chapters}
                    versionUpdatesUnavailable={data.library.versionUpdatesUnavailable}
                    target={libraryTarget}
                    onRetry={retryFailed}
                    onReloadLibrary={() => reload(['library'])}
                    source={src}
                    onAssigned={handleAssigned}
                    onToast={setToast}
                    onGoBuilder={() => setTab('exam-builder')}
                    onTrackAssignment={(id) => setTracking({ id })}
                    onContentChanged={() => {
                      void reloadReports()
                      reload(['roster', 'overview', 'queue', 'versions']).catch(() => setToast('Đã lưu. Chưa tải lại được dữ liệu, hãy tải lại trang.'))
                    }}
                    headerSlot={libHeaderSlot}
                  />
                )}
                {tab === 'exam-builder' && (
                  <ExamBuilderPage
                    key={assignContext ? `${assignContext.className}-${assignContext.topic}` : 'default-builder'}
                    onToast={setToast}
                    onSaveExam={(exam) => setSavedExams((prev) => (prev.some((m) => m.id === exam.id) ? prev : [exam, ...prev]))}
                    initialClass={assignContext?.className}
                    initialExamTitle={assignContext?.topic ? `Bài kiểm tra: ${assignContext.topic}` : undefined}
                  />
                )}
                {tab === 'grading' && (
                  <GradingPage
                    queue={gradingQueue}
                    onSaveGrade={handleSaveGrade}
                    canEditNotes={data.me.role === 'teacher'}
                    initialId={restoredGradingId.current}
                    onSelectId={handleSelectSubmission}
                    onReopen={data.me.role === 'teacher' ? handleReopen : undefined}
                    onMarkReviewed={handleMarkReviewed}
                    trackingSource={src}
                    onRetaken={handleRetaken}
                    onTrackAssignment={(id) => setTracking({ id })}
                    onOpen={handleOpenSubmission}
                    onToast={setToast}
                    drafts={gradingDrafts}
                    onDraftsChange={setGradingDrafts}
                    onDirtyChange={setGradingDirty}
                    leaveGuardRef={gradingLeaveGuardRef}
                    target={gradingTarget}
                    onTargetOpened={() => setGradingTarget(undefined)}
                    newCount={missingCount}
                    onReload={() => void refreshQueue()}
                    refreshing={queueRefreshing}
                    refreshError={queueError}
                    headerSlot={gradingHeaderSlot}
                  />
                )}
                {tab === 'students' && (
                  <StudentsPage
                    students={students}
                    classes={classes}
                    source={src}
                    teacherName={real ? data.me.name : 'Thầy Duy Anh'}
                    pendingGradingCount={pendingCount}
                    initialViewTab={studentsInitialView}
                    target={studentsTarget}
                    onTrackAssignment={(id, groupId) => setTracking({ id, groupId })}
                    canWrite={data.me.role === 'teacher'}
                    compact={compact}
                    onReload={reloadRoster}
                    onUpdateCell={handleUpdateMatrixCell}
                    onToast={setToast}
                    onOpenSubmission={(id) => navigateWithGuard(() => {
                      // Không có trong hàng đợi thì không chuyển tab, tránh mở nhầm bài em khác
                      if (!data.queue) return setToast('Chưa tải xong bài nộp. Hãy thử lại sau giây lát.')
                      if (!gradingQueue.some((q) => q.id === id)) return setToast('Không tìm thấy bài này trong mục Chấm bài.')
                      restoredGradingId.current = id
                      setGradingId(id)
                      setTab('grading')
                    })}
                  />
                )}
                {tab === 'schedule' && (
                  <SchedulePage
                    onToast={setToast}
                    onGoAssign={(info) => {
                      if (info) setAssignContext(info)
                      setTab('exam-builder')
                    }}
                  />
                )}
                {tab === 'reports' && (
                  <ReportsPage reports={reports} onToast={setToast} targetKey={reportTarget} leaveGuardRef={reportsLeaveGuardRef} />
                )}
                {tab === 'versions' && (
                  <VersionsPage notices={data.versions ?? []} source={src} onChoose={chooseVersion} />
                )}
                {tab === 'community' && <CommunityPage onToast={setToast} />}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Modal Cài đặt */}
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        name={data.me.name}
        google={google}
        dark={dark}
        onDarkChange={setDark}
        rail={rail}
        onRailChange={setRail}
        reduceMotion={reduceMotion}
        onReduceMotionChange={setReduceMotion}
        focusMode={focusMode}
        onFocusModeChange={setFocusMode}
      />

      {/* Modal Hỏi đáp & Cẩm nang nghiệp vụ sư phạm (AL-09) */}
      {helpOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setHelpOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '640px' }}>
            <div className="modal-head">
              <div>
                <h2>Hỏi đáp & Cẩm nang giáo viên</h2>
                <p className="muted">Hướng dẫn nghiệp vụ giảng dạy, chấm bài và quản lý phiên bản học liệu.</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setHelpOpen(false)}><Icon name="close" /></button>
            </div>
            <div className="stack-col" style={{ gap: '10px' }}>
              <div className="q-box">
                <strong>1. Soạn bài giảng & Bài tập:</strong> Vào <em>Kho tài liệu</em> hoặc <em>Soạn & trộn đề</em>. Hệ thống hỗ trợ đầy đủ 5 loại câu hỏi (Trắc nghiệm, Đúng/Sai, Trả lời ngắn, Điền khuyết, Tự luận) và công thức Toán/Lí $...$.
              </div>
              <div className="q-box">
                <strong>2. Trộn đề mã ổn định:</strong> Khi trộn đề nhiều mã (101, 102, 103, 104), Mã 1 luôn giữ nguyên thứ tự câu gốc. Với câu có phương án "Cả A và B", bấm nút "Khóa đảo A-D" để không bị xáo trộn.
              </div>
              <div className="q-box">
                <strong>3. Phiên bản bài:</strong> Khi Kho chung có bản mới, hệ thống không tự động thay đổi lớp của bạn. Bạn vào tab Phiên bản bài và chọn "Cập nhật" (học sinh chưa làm nhận bản mới) hoặc "Giữ bản cũ".
              </div>
              <div className="q-box">
                <strong>4. Độc lập sư phạm:</strong> Một học sinh có thể theo học nhiều giáo viên trong trường. Mỗi giáo viên chỉ quản lý nhóm lớp, bài tập và điểm số riêng của mình.
              </div>
              <div className="q-box">
                <strong>5. Phím tắt tăng tốc:</strong> Bấm <kbd>Enter</kbd> trong phòng chấm để lưu điểm và chuyển học sinh kế tiếp; <kbd>Ctrl + K</kbd> để tìm kiếm nhanh toàn trường.
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-primary" onClick={() => setHelpOpen(false)}>Đã hiểu</button>
            </div>
          </div>
        </div>
      )}

      {tracking && <AssignmentTrackingDialog key={tracking.id} source={src} id={tracking.id}
        initialGroup={tracking.groupId} myProgress={tracking.mine} onClose={() => setTracking(null)}
        onChanged={(message, reopened) => {
          setToast(message)
          if (reopened) {
            const row = gradingQueue.find((q) => q.examId === tracking.id && q.studentId === reopened.studentId)
            if (row) removeReopened(row.id, reopened.attemptNo)
          }
          // Hàng đợi còn đang tải thì đọc lại, kẻo lượt đọc cũ vẫn còn bài vừa cho làm lại
          if (reopened) rereadBusyQueue()
          refreshOverview()
        }} />}
      {feedbackOpen && <StudentFeedbackDrawer source={src} onClose={() => setFeedbackOpen(false)}
        onChanged={() => { void reload(['inbox']).catch(() => {}) }} />}
      {!real && <TeacherChatbot />}
      <DailyWelcome
        role="teacher"
        eligible={role === 'teacher' && tab === 'overview'}
        greeting={real ? `Chào ${data.me.name}!` : 'Chào thầy Duy Anh!'}
        detail={nextClassLine}
        summary={welcomeSummary}
      />

      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </DataModeContext.Provider>
  )
}
