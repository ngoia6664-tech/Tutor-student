import { useEffect, useId, useRef } from 'react'
import GoogleAccount, { type GoogleAccountState } from './GoogleAccount'
import Icon from './Icon'
import '../styles/settings.css'

export interface SettingsDialogProps {
  open: boolean
  onClose: () => void
  name: string
  google: GoogleAccountState
  dark: boolean
  onDarkChange: (dark: boolean) => void
  rail: boolean
  onRailChange: (rail: boolean) => void
  reduceMotion: boolean
  onReduceMotionChange: (reduced: boolean) => void
  focusMode: boolean
  onFocusModeChange: (focus: boolean) => void
}

function TickIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={12}
      height={12}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5L19 7" />
    </svg>
  )
}

function ThemePreview({ variant }: { variant: 'light' | 'dark' }) {
  return (
    <div className={`settings-preview is-${variant}`} aria-hidden="true">
      <div className="spv-sidebar">
        <span className="spv-dot" />
        <span className="spv-nav is-active" />
        <span className="spv-nav" />
        <span className="spv-nav" />
      </div>
      <div className="spv-main">
        <div className="spv-header">
          <span className="spv-bar" />
          <span className="spv-chip" />
        </div>
        <div className="spv-cards">
          <div className="spv-card">
            <span className="spv-line is-accent" />
            <span className="spv-line" />
          </div>
          <div className="spv-card">
            <span className="spv-line is-short" />
            <span className="spv-line" />
          </div>
        </div>
      </div>
    </div>
  )
}

export default function SettingsDialog({
  open,
  onClose,
  name,
  google,
  dark,
  onDarkChange,
  rail,
  onRailChange,
  reduceMotion,
  onReduceMotionChange,
  focusMode,
  onFocusModeChange,
}: SettingsDialogProps) {
  const titleId = useId()
  const themeRadioName = useId()
  const cardRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const wasOpen = useRef(false)

  useEffect(() => {
    if (open && !wasOpen.current) {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      cardRef.current?.focus({ preventScroll: true })
    } else if (!open && wasOpen.current) {
      const opener = openerRef.current
      openerRef.current = null
      // Đóng để nhường hộp hỏi khác thì không giành tiêu điểm của hộp đó
      if (opener?.isConnected && !document.querySelector('[aria-modal="true"]')) opener.focus({ preventScroll: true })
    }
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={cardRef} className="modal-card settings-dialog" tabIndex={-1}>
        <div className="modal-head settings-head">
          <div>
            <h2 id={titleId}>Cài đặt</h2>
            <p className="muted">Thay đổi có hiệu lực ngay và được nhớ trên máy này.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Đóng cài đặt" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        <div className="settings-sections">
          <GoogleAccount name={name} google={google} />

          <fieldset className="settings-section">
            <legend className="settings-section-title">Giao diện</legend>
            <div className="settings-theme-grid">
              <label className={`settings-theme-card ${!dark ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name={themeRadioName}
                  className="settings-sr-input"
                  checked={!dark}
                  onChange={() => onDarkChange(false)}
                />
                <ThemePreview variant="light" />
                <span className="settings-theme-foot">
                  <span>Sáng</span>
                  <span className="settings-theme-check" aria-hidden="true">
                    {!dark && <TickIcon />}
                  </span>
                </span>
              </label>

              <label className={`settings-theme-card ${dark ? 'is-selected' : ''}`}>
                <input
                  type="radio"
                  name={themeRadioName}
                  className="settings-sr-input"
                  checked={dark}
                  onChange={() => onDarkChange(true)}
                />
                <ThemePreview variant="dark" />
                <span className="settings-theme-foot">
                  <span>Tối</span>
                  <span className="settings-theme-check" aria-hidden="true">
                    {dark && <TickIcon />}
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          <div className="settings-section settings-inline-section">
            <span className="settings-section-title">Thanh bên</span>
            <div className="settings-segmented" role="group" aria-label="Chiều rộng thanh bên">
              <button
                type="button"
                className={`settings-seg-btn ${!rail ? 'is-active' : ''}`}
                aria-pressed={!rail}
                onClick={() => onRailChange(false)}
              >
                Đầy đủ
              </button>
              <button
                type="button"
                className={`settings-seg-btn ${rail ? 'is-active' : ''}`}
                aria-pressed={rail}
                onClick={() => onRailChange(true)}
              >
                Thu gọn
              </button>
            </div>
          </div>

          <div className="settings-section">
            <div className="settings-section-title">Khi làm việc</div>
            <div className="settings-switch-list">
              <label className="settings-switch-row">
                <span className="settings-switch-copy">
                  <strong>Giảm chuyển động</strong>
                  <small>Tắt hiệu ứng trượt, vẽ đồ thị và số chạy.</small>
                </span>
                <span className="settings-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    className="settings-switch-input"
                    checked={reduceMotion}
                    onChange={(e) => onReduceMotionChange(e.target.checked)}
                  />
                  <span className="settings-switch-track" aria-hidden="true" />
                </span>
              </label>

              <label className="settings-switch-row">
                <span className="settings-switch-copy">
                  <strong>Chế độ tập trung</strong>
                  <small>Ẩn chấm đỏ trên chuông và số đếm ở thanh bên.</small>
                </span>
                <span className="settings-switch">
                  <input
                    type="checkbox"
                    role="switch"
                    className="settings-switch-input"
                    checked={focusMode}
                    onChange={(e) => onFocusModeChange(e.target.checked)}
                  />
                  <span className="settings-switch-track" aria-hidden="true" />
                </span>
              </label>
            </div>
          </div>
        </div>

        <div className="modal-actions settings-actions">
          <button type="button" className="btn-primary" onClick={onClose}>Xong</button>
        </div>
      </div>
    </div>
  )
}
