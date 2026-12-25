import { useEffect, useRef, useState } from 'react'
import GoogleButton from '../../components/GoogleButton.jsx'
import { errMsg } from '../../lib/errors.js'
import type { GoogleLink, TeacherData } from '../../lib/teacherData'

/** leave: chạy việc rời trang, hỏi trước nếu còn thay đổi chưa lưu; chọn ở lại thì không gọi. */
export function useGoogleAccount({ src, leave, setOpen }: {
  src: TeacherData
  leave: (go: () => void) => void
  setOpen: (open: boolean) => void
}) {
  // Giữ nguồn lúc mở giao diện: "Làm mới" tạo nguồn khác, không còn nhớ `returned`
  const [source] = useState(src)
  const [link, setLink] = useState<GoogleLink | null>(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const asked = useRef(false)

  function lock(on: boolean) {
    busyRef.current = on
    setBusy(on)
  }

  async function load() {
    setLoadError('')
    try {
      const next = await source.googleLink()
      setLink(next)
      if (next.returned) {
        setError(next.returned.error ?? '')
        setOpen(true)
      }
    } catch (e) {
      setLoadError(errMsg(e))
    }
  }

  useEffect(() => {
    if (asked.current) return
    asked.current = true
    void load()
  }, [])

  async function go() {
    if (busyRef.current) return
    lock(true)
    setError('')
    setOpen(true)
    try {
      await source.linkGoogle()
      if (source.mode === 'mock') {
        setLink(await source.googleLink())
        lock(false)
      } else {
        // Trang đang rời đi. Bấm Hủy ở hộp hỏi của trình duyệt thì trang ở lại, nên phải mở lại nút
        setTimeout(() => lock(false), 5000)
      }
    } catch (e) {
      setError(errMsg(e))
      setOpen(true)
      lock(false)
    }
  }

  function start() {
    if (busyRef.current) return
    let left = false
    leave(() => { left = true; void go() })
    // Đang hỏi về thay đổi chưa lưu: đóng Cài đặt để hộp hỏi không bị che
    if (!left) setOpen(false)
  }

  return { link, loadError, error, busy, load, start, setError }
}

export type GoogleAccountState = ReturnType<typeof useGoogleAccount>

export default function GoogleAccount({ name, google }: { name: string; google: GoogleAccountState }) {
  const { link, loadError, error, busy, load, start, setError } = google
  const canLink = link?.enabled === true && !link.email
  return (
    <section className="settings-section" aria-labelledby="settings-account-title">
      <h3 id="settings-account-title" className="settings-section-title">Tài khoản</h3>
      <div className="settings-account">
        <div className="settings-account-row">
          <div id="settings-account-who" className="settings-account-who">
            <strong>{name}</strong>
            {link?.account && <span>{link.account}</span>}
          </div>
          {canLink && !link.openOutside && (
            <button type="button" className="btn-primary" aria-describedby="settings-account-who" disabled={busy} onClick={start}>
              {busy ? 'Đang mở Google...' : 'Liên kết Google'}
            </button>
          )}
        </div>
        {error && !link?.email && <p className="settings-account-error" role="alert">{error}</p>}
        {loadError ? (
          <div className="settings-account-row">
            <p className="settings-account-error" role="alert">Chưa tải được phần Google. {loadError}</p>
            <button type="button" className="btn-secondary" onClick={() => void load()}>Thử lại</button>
          </div>
        ) : !link ? <p role="status">Đang kiểm tra Google...</p>
        : link.enabled === null ? <p role="status">Chưa kiểm được đăng nhập Google. Hãy tải lại trang.</p>
        : link.email ? (
          <p className="settings-account-linked" role="status">{link.returned && 'Liên kết thành công. '}Đã liên kết: {link.email}</p>
        ) : canLink && (link.openOutside
          ? <GoogleButton label="Liên kết Google" link={link.openOutside} start={async () => start()} onError={setError} />
          : <p>Chưa liên kết. Liên kết xong, lần sau bấm “Tiếp tục với Google” là vào đúng tài khoản này.</p>)}
      </div>
    </section>
  )
}
