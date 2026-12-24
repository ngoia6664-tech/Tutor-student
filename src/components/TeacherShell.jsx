import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { NotificationsProvider, useNotifications } from '../contexts/NotificationsContext.jsx'
import { PandaShopProvider } from '../contexts/PandaShopContext.jsx'
import { askConfirm } from '../lib/dialog.js'
import { setTeacherUiNew } from '../lib/settings.js'
import { listUrl, rememberList, rememberPlace } from '../lib/navMemory.js'
import { useCrumbLabel } from '../lib/crumbs.js'
import { crumbsOf, sectionOf, TEACHER_NAV, targetFor } from '../lib/teacherNav.js'
import { useTheme } from '../lib/theme.js'
import ErrorBoundary from './ErrorBoundary.jsx'
import Loading from './Loading.jsx'
import Icon from './Icon.jsx'
import NotificationBell from './NotificationBell.jsx'
import DialogHost from './DialogHost.jsx'
import ScrollMemory from './ScrollMemory.jsx'
import ScrollJump from './ScrollJump.jsx'
import { RESTORE } from './ListLink.jsx'
import { EmptyState } from './ui/index.js'
import '../styles/teacher/index.css'

// Danh sách 11 mục thanh bên chuẩn bản mẫu (Teacher Dashboard New)
const SHELL_NAV = /** @type {const} */ ([
  { id: 'overview', label: 'Trang chủ', icon: 'home', to: '/teacher/overview' },
  { id: 'students', label: 'Lớp & Học sinh', icon: 'users', to: '/teacher/students' },
  { id: 'gradebook', label: 'Sổ điểm', icon: 'table', to: '/teacher/gradebook' },
  { id: 'library', label: 'Kho tài liệu', icon: 'library', to: '/teacher/library' },
  { id: 'assign', label: 'Giao bài & Trộn đề', icon: 'send', to: '/teacher/assignments/new' },
  { id: 'grading', label: 'Chấm bài', icon: 'check', to: '/teacher/assignments' },
  { id: 'reports', label: 'Báo lỗi đề', icon: 'flag', to: '/teacher/reports' },
  { id: 'versions', label: 'Phiên bản bài', icon: 'refresh', to: '/teacher/versions' },
  { id: 'schedule', label: 'Lịch dạy', icon: 'calendar', to: '/teacher/schedule' },
  { id: 'community', label: 'Bảng tin', icon: 'chat', to: '/teacher/community' },
  { id: 'shop', label: 'Cửa hàng gấu', icon: 'shop', to: '/teacher/shop' },
])

function getDockScale(idx, hoveredIdx) {
  if (hoveredIdx === null) return 1
  return idx === hoveredIdx ? 1.05 : 1
}

function getActiveNavId(pathname) {
  if (pathname === '/teacher/schedule') return 'schedule'
  if (pathname === '/teacher/community') return 'community'
  if (pathname === '/teacher/reports') return 'reports'
  if (pathname.startsWith('/teacher/versions')) return 'versions'
  if (pathname === '/teacher/shop') return 'shop'
  return sectionOf(pathname)
}

function TeacherShellInner() {
  const { profile, signOut } = useAuth()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const theme = useTheme()
  const { items } = useNotifications()

  // Trạng thái khung
  const [menu, setMenu] = useState(false)
  const [rail, setRail] = useState(false)
  const [focusMode, setFocusMode] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)

  // Popovers & Modals
  const [accountOpen, setAccountOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [recentOpen, setRecentOpen] = useState(false)
  const [globalQuery, setGlobalQuery] = useState('')

  // Refs & Layout
  const appFrameRef = useRef(null)
  const sidebarRef = useRef(null)
  const headerToolsRef = useRef(null)
  const searchInputRef = useRef(null)
  const navListRef = useRef(null)
  const recentDropRef = useRef(null)

  const [navPill, setNavPill] = useState(null)
  const [hoveredNavIdx, setHoveredNavIdx] = useState(null)

  const activeSection = getActiveNavId(pathname)
  const activeNavIdx = SHELL_NAV.findIndex((it) => it.id === activeSection)
  const sliderScale = getDockScale(activeNavIdx, hoveredNavIdx)

  // Ghi nhớ chỗ đang làm
  rememberList(pathname, search)
  const curSection = sectionOf(pathname)
  if (curSection) rememberPlace(curSection, pathname, search)

  const crumbs = crumbsOf(pathname, useCrumbLabel(pathname))
  const pageKey = pathname.match(/^\/teacher\/library/)?.[0] ?? pathname
  const canBack = (window.history.state?.idx ?? 0) > 0

  // Đếm bài nộp chờ chấm & báo lỗi mở
  const pendingGradingCount = items?.filter((it) => it.kind === 'submission' && it.status === 'done').length || 0
  const openReportsCount = items?.filter((it) => it.kind === 'report' && it.status === 'open').length || 0

  // 3-5 Điểm đến vừa mở gần đây (Recent Destinations)
  const [recentItems, setRecentItems] = useState([
    { id: 'r1', type: 'student', badge: 'Học sinh', label: 'Lớp 12A1', subLabel: 'Danh sách học sinh', to: '/teacher/students' },
    { id: 'r2', type: 'grading', badge: 'Chấm bài', label: 'Bài kiểm tra', subLabel: 'Khu vực chấm bài', to: '/teacher/assignments' },
    { id: 'r3', type: 'library', badge: 'Tài liệu', label: 'Kho học liệu', subLabel: 'Bài giảng & bài tập', to: '/teacher/library' },
  ])

  useEffect(() => {
    const lastCrumb = crumbs[crumbs.length - 1]
    if (!lastCrumb || pathname === '/teacher/overview') return
    const label = lastCrumb.label || 'Mục'
    const type = activeSection === 'students' ? 'student' : activeSection === 'grading' ? 'grading' : activeSection === 'library' ? 'library' : 'tab'
    const badge = type === 'student' ? 'Học sinh' : type === 'grading' ? 'Chấm bài' : type === 'library' ? 'Tài liệu' : 'Mục'
    setRecentItems((prev) => {
      const filtered = prev.filter((it) => it.to !== pathname && it.label !== label)
      return [{ id: `r-${Date.now()}`, type, badge, label, subLabel: 'Không gian sư phạm', to: pathname }, ...filtered].slice(0, 5)
    })
  }, [pathname])

  // Đo vị trí dock slider nav-pill
  const measureNavPill = useCallback(() => {
    const nav = navListRef.current
    if (!nav) return
    const activeEl = nav.querySelector('.nav-item.is-active')
    if (!activeEl) {
      setNavPill(null)
      return
    }
    const nextTop = activeEl.offsetTop
    const nextHeight = activeEl.offsetHeight
    setNavPill((prev) =>
      prev && prev.top === nextTop && prev.height === nextHeight ? prev : { top: nextTop, height: nextHeight }
    )
  }, [])

  useLayoutEffect(() => {
    measureNavPill()
  }, [activeSection, rail, measureNavPill])

  useEffect(() => {
    const nav = navListRef.current
    const frame = appFrameRef.current
    const sidebar = sidebarRef.current
    if (!nav) return

    const ro = new ResizeObserver(() => {
      measureNavPill()
    })
    ro.observe(nav)
    const activeEl = nav.querySelector('.nav-item.is-active')
    if (activeEl) ro.observe(activeEl)

    const onTransitionEnd = (e) => {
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
  }, [activeSection, rail, measureNavPill])

  // Đóng popovers khi click ngoài hoặc Esc
  useEffect(() => setMenu(false), [pathname])

  useEffect(() => {
    const onDown = (e) => {
      if (!headerToolsRef.current?.contains(e.target)) {
        setAccountOpen(false)
      }
      if (!recentDropRef.current?.contains(e.target)) {
        setRecentOpen(false)
      }
    }
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        navigate(-1)
      }
      if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        navigate(1)
      }
      if (e.key === 'Escape') {
        setMenu(false)
        setAccountOpen(false)
        setSettingsOpen(false)
        setHelpOpen(false)
        setRecentOpen(false)
      }
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [navigate])

  async function confirmSignOut() {
    if (await askConfirm({ title: 'Đăng xuất?', scene: 'logout', danger: true, confirmText: 'Đăng xuất', cancelText: 'Ở lại' })) {
      signOut()
    }
  }

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {}
  }

  const showGreeting = pathname === '/teacher/overview'
  const isUpcoming = pathname === '/teacher/schedule' || pathname === '/teacher/community'

  return (
    <div
      className="td-shell"
      data-theme={theme === 'dark' ? 'dark' : 'light'}
      data-motion={reduceMotion ? 'reduced' : 'smooth'}
    >
      <div
        ref={appFrameRef}
        className={`app-frame ${rail ? 'is-rail' : ''} ${focusMode ? 'is-focus' : ''}`}
      >
        {/* Sidebar trái - Glassy SideBar V5 */}
        {menu && <button type="button" className="mobile-nav-backdrop" aria-label="Đóng menu" onClick={() => setMenu(false)} />}
        <aside id="td-side" ref={sidebarRef} className={`sidebar ${menu ? 'is-open' : ''}`} aria-label="Menu giáo viên">
          <div className="sidebar-top-row td-brand">
            <Link
              className="brand"
              to="/teacher/overview"
              onClick={() => setMenu(false)}
            >
              <img className="brand-logo" src="/images/panda-logo.webp" alt="Panda Logo" width="32" height="32" />
              {!rail && (
                <div className="brand-text-wrap">
                  <small>Study with</small>
                  <strong>
                    Duy Anh <span className="leaf-badge" style={{ display: 'inline-flex', verticalAlign: 'middle', color: '#16a34a' }}>🌿</span>
                  </strong>
                </div>
              )}
            </Link>
            <button
              type="button"
              className="sidebar-glass-toggle td-side-close"
              onClick={() => {
                if (window.matchMedia('(max-width: 1366px)').matches) {
                  setMenu(false)
                } else {
                  setRail((v) => !v)
                }
              }}
              title={rail ? 'Mở rộng menu' : 'Thu gọn menu'}
              aria-label={menu ? 'Đóng menu' : rail ? 'Mở rộng menu' : 'Thu gọn menu'}
            >
              <Icon name={rail ? 'right' : 'left'} size={13} />
            </button>
          </div>

          {/* Danh sách menu 11 mục chính */}
          <nav
            ref={navListRef}
            className="nav-list td-nav"
            aria-label="Điều hướng chính"
            onMouseLeave={() => setHoveredNavIdx(null)}
          >
            {navPill && (
              <span
                className="nav-pill-slider"
                aria-hidden="true"
                style={/** @type {any} */ ({
                  '--pill-top': `${navPill.top}px`,
                  '--slider-scale': sliderScale,
                  height: `${navPill.height}px`,
                  zIndex: hoveredNavIdx === activeNavIdx ? 5 : 0,
                })}
              />
            )}
            {SHELL_NAV.map((it, idx) => {
              const isActive = activeSection === it.id
              const scale = getDockScale(idx, hoveredNavIdx)
              const badgeCount =
                it.id === 'grading'
                  ? pendingGradingCount
                  : it.id === 'reports'
                  ? openReportsCount
                  : 0
              const isBadgeRed = it.id === 'reports'
              const isBadgeOrange = it.id === 'grading'

              // Nếu là mục trong TEACHER_NAV thật thì dùng targetFor để giữ chỗ đang làm
              const navMatch = TEACHER_NAV.find((n) => n.id === it.id)
              const destUrl = navMatch ? targetFor(navMatch, pathname) : it.to

              return (
                <Link
                  key={it.id}
                  to={destUrl}
                  state={RESTORE}
                  className={`nav-item td-nav-link ${isActive ? 'is-active' : ''}`}
                  style={/** @type {any} */ ({ '--dock-scale': scale })}
                  onMouseEnter={() => setHoveredNavIdx(idx)}
                  onClick={() => setMenu(false)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon name={it.icon} size={19} />
                  {!rail ? (
                    <>
                      <span className="nav-item-label">{it.label}</span>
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
                </Link>
              )
            })}
          </nav>

          {/* Công cụ phụ bổ sung gọn gàng */}
          {!rail && (
            <div style={{ display: 'flex', gap: '6px', padding: '6px 12px', borderTop: '1px solid rgba(255,255,255,0.08)', flexWrap: 'wrap' }}>
              <Link to="/teacher/import" className="btn-link" style={{ fontSize: '11px', color: 'var(--td-muted)' }} title="Nhập bài từ JSON">Nhập bài</Link>
              <span style={{ color: 'var(--td-muted)', fontSize: '10px' }}>·</span>
              <Link to="/teacher/feedback" className="btn-link" style={{ fontSize: '11px', color: 'var(--td-muted)' }} title="Góp ý bài giảng">Góp ý</Link>
              <span style={{ color: 'var(--td-muted)', fontSize: '10px' }}>·</span>
              <Link to="/teacher/help" className="btn-link" style={{ fontSize: '11px', color: 'var(--td-muted)' }} title="Hỏi đáp">Hỏi đáp</Link>
            </div>
          )}

          {!rail && (
            <div className="sidebar-term-badge td-side-foot">
              <strong>Học kỳ I · 2026–2027</strong>
              <span>Study with Duy Anh</span>
            </div>
          )}
        </aside>

        {/* Không gian làm việc chính */}
        <div className="workspace td-main">
          <header className={`top-header td-top ${showGreeting ? '' : 'is-compact'}`}>
            <div className="header-left-slot">
              <button
                type="button"
                className="icon-btn mobile-only td-menu-btn"
                onClick={() => { setRail(false); setMenu((v) => !v); }}
                aria-label={menu ? 'Đóng menu' : 'Mở menu'}
                aria-expanded={menu}
                aria-controls="td-side"
              >
                <Icon name="menu" />
              </button>
              <strong className="mobile-page-title">{SHELL_NAV.find((item) => item.id === activeSection)?.label || 'Giáo viên'}</strong>

              {/* CỤM ĐIỀU HƯỚNG SƯ PHẠM: QUAY LẠI/TIẾN + GẦN ĐÂY + DẢI ĐƯỜNG ĐI (BREADCRUMB) */}
              <div className="pedagogical-breadcrumb-bar">
                {/* 1. Nút Lịch sử: Quay lại / Tiến */}
                <div className="nav-history-controls" aria-label="Lịch sử điều hướng">
                  <button
                    type="button"
                    className="nav-history-btn"
                    onClick={() => navigate(-1)}
                    disabled={!canBack}
                    title="Quay lại (Alt+←)"
                    aria-label="Quay lại"
                  >
                    <Icon name="left" size={13} />
                    <span className="history-btn-text">Quay lại</span>
                  </button>
                  <button
                    type="button"
                    className="nav-history-btn"
                    onClick={() => navigate(1)}
                    title="Tiến (Alt+→)"
                    aria-label="Tiến"
                  >
                    <span className="history-btn-text">Tiến</span>
                    <Icon name="right" size={13} />
                  </button>
                </div>

                {/* 2. Menu thả xuống Gần đây ▾ */}
                <div className="recent-dest-wrap" ref={recentDropRef}>
                  <button
                    type="button"
                    className={`recent-dest-toggle ${recentOpen ? 'is-active' : ''}`}
                    onClick={() => setRecentOpen((v) => !v)}
                    title="Xem các điểm đến vừa mở gần đây"
                    aria-expanded={recentOpen}
                  >
                    <Icon name="clock" size={13} />
                    <span>Gần đây</span>
                    <Icon name="down" size={11} />
                  </button>
                  {recentOpen && (
                    <div className="recent-dest-popover">
                      <div className="recent-dest-head">
                        <strong>Vừa làm việc gần đây</strong>
                        <small className="muted">{recentItems.length} mục</small>
                      </div>
                      <div className="recent-dest-items">
                        {recentItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="recent-dest-item"
                            onClick={() => {
                              navigate(item.to, { state: RESTORE })
                              setRecentOpen(false)
                            }}
                          >
                            <span className={`recent-item-tag is-${item.type}`}>{item.badge}</span>
                            <div className="recent-item-info">
                              <strong>{item.label}</strong>
                              <small>{item.subLabel}</small>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. Dải đường đi Breadcrumbs */}
                <nav className="pedagogical-breadcrumb td-crumbs" aria-label="Đường dẫn sư phạm">
                  {crumbs.map((c, i) => (
                    <span key={i} className="breadcrumb-segment td-crumb">
                      {i > 0 && <span className="breadcrumb-sep td-crumb-sep" aria-hidden="true">›</span>}
                      {c.to ? (
                        <Link to={listUrl(c.to)} state={RESTORE} className="breadcrumb-btn">
                          {c.label}
                        </Link>
                      ) : (
                        <span className="breadcrumb-text is-current" aria-current={i === crumbs.length - 1 ? 'page' : undefined}>
                          {c.label}
                        </span>
                      )}
                    </span>
                  ))}
                </nav>
              </div>

              {showGreeting && (
                <div className="greeting">
                  <div>
                    <h2>Xin chào, {profile.full_name || 'thầy/cô Duy Anh'}!</h2>
                    <p>Không gian làm việc sư phạm · Đồng hành cùng sự tiến bộ của học sinh.</p>
                  </div>
                </div>
              )}
            </div>

            {/* Cụm công cụ bên phải */}
            <div className="header-tools td-top-right" ref={headerToolsRef}>
              {/* Tìm kiếm nhanh toàn cục Ctrl+K */}
              <div className="global-search-wrap">
                <div className="search-box">
                  <Icon name="search" size={16} />
                  <input
                    ref={searchInputRef}
                    value={globalQuery}
                    onChange={(e) => setGlobalQuery(e.target.value)}
                    placeholder="Tìm lớp, học sinh, bài tập, tài liệu... (Ctrl+K)"
                  />
                </div>
                {globalQuery.trim() && (
                  <div className="global-search-drop">
                    <div style={{ padding: '8px 12px', fontSize: '12px', color: 'var(--td-muted)' }}>
                      (Chức năng tìm kiếm sâu đang được đồng bộ ở Chặng 3)
                    </div>
                    <button type="button" onClick={() => { navigate('/teacher/students'); setGlobalQuery(''); }}>
                      <span className="pill">Lớp & Học sinh</span>
                      <span>Tìm &quot;{globalQuery}&quot; trong học sinh</span>
                    </button>
                    <button type="button" onClick={() => { navigate('/teacher/library'); setGlobalQuery(''); }}>
                      <span className="pill">Kho tài liệu</span>
                      <span>Tìm &quot;{globalQuery}&quot; trong tài liệu</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Cụm 4 tiện ích: Sáng/Tối, Chuông thật, Cài đặt, Hỏi đáp */}
              <div className="utility-pill">
                <button
                  type="button"
                  aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                  title={theme === 'dark' ? 'Giao diện sáng kem dịu' : 'Chế độ chấm bài đêm'}
                  onClick={toggleTheme}
                >
                  {theme === 'dark' ? '☀' : '☾'}
                </button>
                <NotificationBell />
                <button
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
                </button>
              </div>

              {/* Công tắc Về giao diện cũ */}
              <button
                type="button"
                className="td-switch"
                onClick={() => setTeacherUiNew(profile.id, false)}
                title="Quay về giao diện cũ (các trang giữ nguyên)"
              >
                Về giao diện cũ
              </button>

              {/* Chip Tài khoản + Menu Đăng xuất */}
              <div className="account-wrap">
                <button
                  type="button"
                  className="account-chip"
                  aria-expanded={accountOpen}
                  onClick={() => setAccountOpen((v) => !v)}
                >
                  <img className="avatar-img" src="/images/avatar-4.webp" alt="" />
                  <div style={{ textAlign: 'left' }}>
                    <strong>{profile.full_name || 'Thầy Duy Anh'}</strong>
                    <small>Giáo viên</small>
                  </div>
                  <Icon name="down" size={16} />
                </button>

                {accountOpen && (
                  <div className="account-popover" role="dialog" aria-label="Tài khoản giáo viên" style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, width: '240px', background: 'var(--td-surface)', border: '1px solid var(--td-border)', borderRadius: '12px', padding: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)', zIndex: 1000 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid var(--td-border)' }}>
                      <img src="/images/avatar-4.webp" alt="" width="36" height="36" style={{ borderRadius: '50%' }} />
                      <div style={{ overflow: 'hidden' }}>
                        <strong style={{ display: 'block', fontSize: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{profile.full_name || 'Thầy Duy Anh'}</strong>
                        <small className="muted" style={{ fontSize: '11.5px', color: 'var(--td-muted)' }}>{profile.email || 'ta@test.local'}</small>
                      </div>
                    </div>
                    <div style={{ paddingTop: '8px' }}>
                      <button
                        type="button"
                        className="btn-link is-danger"
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%', padding: '6px 8px', border: 0, background: 'transparent', color: 'var(--td-danger, #ad3527)', fontWeight: 600, cursor: 'pointer', textAlign: 'left', borderRadius: '6px' }}
                        onClick={() => {
                          setAccountOpen(false)
                          confirmSignOut()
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

          {/* Vùng nội dung trang thật */}
          <main className="main-sheet td-page">
            <div className="td-body">
              <div key={pageKey} className="page-enter">
                <ErrorBoundary>
                  <Suspense fallback={<Loading />}>
                    {isUpcoming ? (
                      <div className="td-stop">
                        <EmptyState
                          title={pathname === '/teacher/schedule' ? 'Lịch dạy (Sắp có)' : 'Bảng tin (Sắp có)'}
                          hint="Tính năng này đang được thiết kế ở Chặng 4 và sẽ sớm ra mắt thầy cô!"
                          action={
                            <Link to="/teacher/overview" className="td-btn td-btn-primary">
                              Về Trang chủ
                            </Link>
                          }
                        />
                      </div>
                    ) : (
                      <Outlet />
                    )}
                  </Suspense>
                </ErrorBoundary>
              </div>
            </div>

            {/* Bảng bên dành cho ContextPanel của các trang cũ */}
            <aside id="ctx-panel" className="td-ctx" aria-label="Bảng bên" />
          </main>
        </div>

        {/* Điện thoại: thanh dưới điều hướng nhanh */}
        <nav className="td-tabbar" aria-label="Menu chính (điện thoại)">
          {SHELL_NAV.slice(0, 6).map((it) => {
            const isActive = activeSection === it.id
            const navMatch = TEACHER_NAV.find((n) => n.id === it.id)
            const destUrl = navMatch ? targetFor(navMatch, pathname) : it.to
            return (
              <Link
                key={it.id}
                to={destUrl}
                state={RESTORE}
                className={`td-tab-link ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon name={it.icon} size={20} />
                <span>{it.label}</span>
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Modal Cài đặt */}
      {settingsOpen && (
        <div className="modal-backdrop" role="dialog" aria-label="Cài đặt không gian làm việc" onClick={() => setSettingsOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '440px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Cài đặt không gian làm việc</h3>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => setSettingsOpen(false)} aria-label="Đóng">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="modal-body stack-col" style={{ gap: '14px' }}>
              <label className="toggle-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>Chế độ giảm chuyển động</strong>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--td-muted)' }}>Hạn chế các hiệu ứng trượt và phóng to để làm việc ổn định hơn.</p>
                </div>
                <input
                  type="checkbox"
                  checked={reduceMotion}
                  onChange={(e) => setReduceMotion(e.target.checked)}
                />
              </label>
              <label className="toggle-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>Chế độ tập trung</strong>
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--td-muted)' }}>Ẩn bớt các thanh công cụ phụ khi chấm bài hoặc duyệt đề thi.</p>
                </div>
                <input
                  type="checkbox"
                  checked={focusMode}
                  onChange={(e) => setFocusMode(e.target.checked)}
                />
              </label>
            </div>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" className="td-btn td-btn-primary" onClick={() => setSettingsOpen(false)}>
                Hoàn tất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hỏi đáp & Phím tắt */}
      {helpOpen && (
        <div className="modal-backdrop" role="dialog" aria-label="Hướng dẫn phím tắt sư phạm" onClick={() => setHelpOpen(false)}>
          <div className="modal-card" style={{ maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Phím tắt & Thao tác sư phạm</h3>
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => setHelpOpen(false)} aria-label="Đóng">
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="modal-body stack-col" style={{ gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--td-border)' }}>
                <span>Tìm kiếm nhanh toàn cục</span>
                <kbd style={{ padding: '2px 6px', background: 'var(--td-surface-soft)', border: '1px solid var(--td-border)', borderRadius: '4px', fontSize: '11px' }}>Ctrl + K</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--td-border)' }}>
                <span>Quay lại trang trước (Lịch sử)</span>
                <kbd style={{ padding: '2px 6px', background: 'var(--td-surface-soft)', border: '1px solid var(--td-border)', borderRadius: '4px', fontSize: '11px' }}>Alt + ←</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--td-border)' }}>
                <span>Đi tới trang sau (Lịch sử)</span>
                <kbd style={{ padding: '2px 6px', background: 'var(--td-surface-soft)', border: '1px solid var(--td-border)', borderRadius: '4px', fontSize: '11px' }}>Alt + →</kbd>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span>Đóng popup / menu</span>
                <kbd style={{ padding: '2px 6px', background: 'var(--td-surface-soft)', border: '1px solid var(--td-border)', borderRadius: '4px', fontSize: '11px' }}>Esc</kbd>
              </div>
            </div>
            <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" className="td-btn td-btn-primary" onClick={() => setHelpOpen(false)}>
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      <ScrollMemory />
      <ScrollJump />
      <DialogHost />
    </div>
  )
}

export default function TeacherShell() {
  return (
    <NotificationsProvider>
      <PandaShopProvider>
        <TeacherShellInner />
      </PandaShopProvider>
    </NotificationsProvider>
  )
}
