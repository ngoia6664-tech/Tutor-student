import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useNotifications } from '../contexts/NotificationsContext.jsx'
import { listUrl, placeUrl, rememberPlace } from '../lib/navMemory.js'
import { useStudying } from '../lib/studyLock.js'
import { FeedbackPanel } from './FeedbackButton.jsx'
import Icon from './Icon.jsx'
import { RESTORE } from './ListLink.jsx'
import NotificationBell from './NotificationBell.jsx'
import StreakFlame from './StreakFlame.jsx'
import { useThemeToggle } from './ThemeToggle.jsx'
import { useTheme } from '../lib/theme.js'

// Khung của học sinh (Layout.jsx, styles/student.css): bốn mục ở thanh trên (máy tính) hoặc thanh đáy (điện thoại, iPad),
// trang con của Học tập, menu tài khoản, cảnh rừng tre sau đầu trang (cảnh theo mùa: SeasonScene.jsx).

/** `badge`: tab trong studentTabs.js có số thông báo mới */
const TABS = [
  { to: '/student', label: 'Trang chủ', icon: 'home', on: /^\/student\/?$/ },
  { to: '/student/todo', label: 'Học tập', icon: 'lesson', on: /^\/student\/(todo|library|mistakes|lessons|assignments)(\/|$)/, badge: '/student' },
  { to: '/student/results', label: 'Kết quả', icon: 'trend', on: /^\/student\/results/, badge: '/student/results' },
  { to: '/student/me', label: 'Của em', icon: 'user', on: /^\/student\/(me|shop|help)(\/|$)/ },
]
const STUDY = [
  { to: '/student/todo', label: 'Bài cần làm', on: /^\/student\/todo\/?$/ },
  { to: '/student/library', label: 'Thư viện', on: /^\/student\/library(\/|$)/ },
  { to: '/student/mistakes', label: 'Ôn tập', on: /^\/student\/mistakes\/?$/ },
]

/** Chỗ đang xem của Bài cần làm (kèm bộ lọc cây) */
export const todoUrl = () => placeUrl('hs-todo') || '/student/todo'
const studyUrl = (to) => (to === '/student/todo' ? todoUrl() : listUrl(to))
const tabUrl = (to) => (to === '/student/todo' ? studyUrl(placeUrl('hs-hoc') || to) : listUrl(to))

/** Nhớ trang con đang mở của Học tập, để bấm lại "Học tập" là về đúng chỗ @param {string} pathname @param {string} search */
export function rememberStudy(pathname, search) {
  const sub = STUDY.find((s) => s.on.test(pathname))
  if (!sub) return
  rememberPlace('hs-hoc', sub.to, '')
  if (sub.to === '/student/todo') rememberPlace('hs-todo', pathname, search)
}

function TabLinks({ dock = false }) {
  const { pathname } = useLocation()
  const { tabNew } = useNotifications()
  return TABS.map((t) => {
    const on = t.on.test(pathname)
    const n = (t.badge && tabNew[t.badge]) || 0
    return (
      <Link key={t.to} to={tabUrl(t.to)} state={RESTORE} className={on ? 'hs-tab is-on' : 'hs-tab'} aria-current={on ? 'page' : undefined}>
        {dock && <Icon name={/** @type {import('./Icon.jsx').IconName} */ (t.icon)} size={23} />}
        <span>{t.label}</span>
        {n > 0 && <b className="hs-tab-so" aria-label={`${n} thông báo mới`}>{n}</b>}
      </Link>
    )
  })
}

/** @param {{ scrolled: boolean, onSettings: () => void, onSignOut: () => void, onLab: () => void, onCtx: () => void, ctxOpen: boolean }} props */
export function StudentHeader({ scrolled, onSettings, onSignOut, onLab, onCtx, ctxOpen }) {
  const theme = useTheme()
  return (
    <header className={`topbar hs-top${scrolled ? ' is-scrolled' : ''}`}>
      <a className="hs-bo-qua" href="#noi-dung">Tới nội dung chính</a>
      <div className="hs-top-in">
        <Link to="/student" className="hs-logo" aria-label="Danlora, về Trang chủ">
          <img src={`/logo-ngang-${theme === 'dark' ? 'dark' : 'light'}.svg`} alt="" width="106" height="34" />
        </Link>
        <nav className="hs-nav" aria-label="Menu chính"><TabLinks /></nav>
        <div className="hs-top-phai">
          <button type="button" className="hs-lab" onClick={onLab}><Icon name="flask" size={17} /> Phòng Khoa học</button>
          <StreakFlame />
          <NotificationBell />
          <button type="button" className="hs-tron ctx-btn-topbar" onClick={onCtx} aria-controls="ctx-panel" aria-expanded={ctxOpen} aria-label="Mở Bảng bên" title="Bảng bên">
            <Icon name="grid" size={19} />
          </button>
          <AccountMenu onSettings={onSettings} onSignOut={onSignOut} />
        </div>
      </div>
    </header>
  )
}

/** Thanh đáy. `slot`: chừa ô tròn bên phải cho gấu @param {{ slot: boolean }} props */
export function StudentDock({ slot }) {
  return (
    <div className="hs-dock">
      <nav aria-label="Menu chính"><TabLinks dock /></nav>
      {slot && <span className="hs-o-gau" aria-hidden="true" />}
    </div>
  )
}

/** Ba trang con của Học tập; trang khác thì không hiện */
export function StudySubNav() {
  const { pathname } = useLocation()
  if (!STUDY.some((s) => s.on.test(pathname))) return null
  return (
    <nav className="hs-con" aria-label="Học tập">
      {STUDY.map((s) => {
        const on = s.on.test(pathname)
        return <Link key={s.to} to={studyUrl(s.to)} state={RESTORE} className={on ? 'is-on' : ''} aria-current={on ? 'page' : undefined}>{s.label}</Link>
      })}
    </nav>
  )
}

function AccountMenu({ onSettings, onSignOut }) {
  const { profile, user } = useAuth()
  const { pathname } = useLocation()
  const studying = useStudying()
  const { theme, toggle } = useThemeToggle()
  const [open, setOpen] = useState(false)
  const [feedback, setFeedback] = useState(false)
  const box = useRef(/** @type {HTMLDivElement | null} */ (null))
  const btn = useRef(/** @type {HTMLButtonElement | null} */ (null))
  const name = profile.full_name?.trim() || 'Tài khoản'

  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    /** @param {MouseEvent} e */
    const onDown = (e) => !box.current?.contains(/** @type {Node} */ (e.target)) && setOpen(false)
    /** @param {KeyboardEvent} e */
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      btn.current?.focus()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  /** @param {() => void} fn */
  const pick = (fn) => () => {
    btn.current?.focus() // hộp mở ra sẽ trả focus về đây khi đóng, mục trong menu lúc đó đã mất
    setOpen(false)
    fn()
  }

  return (
    <div className="hs-tk" ref={box} onBlur={(e) => open && e.relatedTarget && !box.current?.contains(e.relatedTarget) && setOpen(false)}>
      <button ref={btn} type="button" className="hs-avatar" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={`Tài khoản: ${name}`} title={name}>
        {name.split(/\s+/).at(-1)?.[0].toUpperCase()}
      </button>
      {open && (
        <div className="hs-menu">
          <p className="hs-menu-ten"><b>{name}</b><small>{user?.email}</small></p>
          <NavLink to="/student/me/tai-khoan"><Icon name="user" /> Tài khoản và Google</NavLink>
          <button type="button" onClick={pick(onSettings)}><Icon name="settings" /> Cài đặt</button>
          {/* Đổi nền không đóng menu */}
          <button type="button" role="switch" aria-checked={theme === 'dark'} onClick={toggle}>
            <Icon name="moon" /> Nền tối <span className={`settings-switch ${theme === 'dark' ? 'is-on' : ''}`} aria-hidden="true" />
          </button>
          {!studying && <button type="button" onClick={pick(() => setFeedback(true))}><Icon name="chat" /> Góp ý cho Danlora</button>}
          <NavLink to="/student/help"><Icon name="help" /> Hỏi đáp</NavLink>
          {/* Trang giới thiệu là trang tĩnh riêng (home.html), không thuộc router */}
          <a href="/home.html"><Icon name="flag" /> Giới thiệu Danlora</a>
          <button type="button" className="is-ra" onClick={pick(onSignOut)}><Icon name="logout" /> Đăng xuất</button>
        </div>
      )}
      {feedback && <FeedbackPanel onClose={() => setFeedback(false)} />}
    </div>
  )
}

// Cảnh rừng tre sau đầu trang: chỉ trang trí, màu theo biến --hs-* nên tự đổi sáng / tối
const LEAF = 'M0 0C9-9 24-10 38-1 25 6 10 7 0 0z'
/** @type {{ x: number, h: number, w: number, near?: boolean, leaves: number[][] }[]} leaves: [đốt, góc, cỡ] */
const STALKS = [
  { x: 38, h: 190, w: 8, leaves: [[4, -150, 0.8], [5, -25, 0.8]] },
  { x: 196, h: 232, w: 9, leaves: [[5, -160, 0.8], [6, -20, 0.8]] },
  { x: 84, h: 236, w: 13, near: true, leaves: [[3, -28, 1], [5, -152, 1], [6, -35, 1.05], [4, 170, 0.8]] },
  { x: 146, h: 205, w: 12, near: true, leaves: [[3, -155, 0.95], [4, -22, 1], [5, -148, 1], [2, -18, 0.8]] },
]
export function StudentScene() {
  return (
    <div className="hs-canh" aria-hidden="true">
      <div>
        <svg className="hs-doi" viewBox="0 0 400 100" preserveAspectRatio="none">
          <path d="M0 58C50 28 92 34 138 52S240 22 296 44s72 4 104-6v62H0z" />
          <path d="M0 76c60-26 118-16 176-4s128-22 224-6v34H0z" />
        </svg>
        <svg className="hs-bui" viewBox="0 0 230 260">
          {STALKS.map(({ x, h, w, near, leaves }) => {
            const n = Math.round(h / 38)
            const d = h / n
            return (
              <g key={x} className={near ? 'gan' : 'xa'}>
                {Array.from({ length: n }, (_, i) => <rect key={i} x={x - w / 2} y={260 - (i + 1) * d + 1.5} width={w} height={d - 3} rx="3" />)}
                {leaves.map(([i, r, s]) => <path key={`${i}${r}`} d={LEAF} transform={`translate(${x} ${260 - i * d}) rotate(${r}) scale(${s})`} />)}
              </g>
            )
          })}
        </svg>
        <svg className="hs-dat" viewBox="0 0 400 40" preserveAspectRatio="none"><path d="M0 18C70 2 130 6 200 14s130 8 200-6v32H0z" /></svg>
      </div>
    </div>
  )
}
