import { useEffect, useState } from 'react'
import { isEmbeddedBrowser } from '../lib/googleAuth.js'
import { errMsg } from '../lib/errors.js'

/**
 * Nút chuyển sang Google; trong Zalo, Facebook... thì thay bằng cách mở ở trình duyệt ngoài (Google từ chối ở đó).
 * @param {{ label: string, link: string, start: () => Promise<void>, onError: (message: string | null) => void }} props link: địa chỉ để mở ở trình duyệt ngoài
 */
export default function GoogleButton({ label, link, start, onError }) {
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')

  // Bấm Back từ trang Google mà trình duyệt trả trang cũ từ bộ nhớ đệm: mở lại nút
  useEffect(() => {
    const reset = () => setBusy(false)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  async function go() {
    setBusy(true)
    onError(null)
    try {
      await start()
    } catch (e) {
      onError(errMsg(e))
      setBusy(false)
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied('Đã sao chép. Dán vào Chrome hoặc Safari để mở.')
    } catch {
      setCopied('Không tự sao chép được: nhấn giữ vào link ở trên để chép.')
    }
  }

  if (isEmbeddedBrowser())
    return (
      <div>
        <p className="muted small">
          Muốn dùng Google, hãy mở trang này bằng Chrome hoặc Safari: Google không cho đăng nhập ngay trong Zalo, Facebook, Messenger hay Instagram.
        </p>
        <input type="text" readOnly value={link} aria-label="Link để mở bằng Chrome hoặc Safari" onFocus={(e) => e.target.select()} style={{ width: '100%' }} />
        <button type="button" className="btn btn-block" style={{ marginTop: '0.5rem' }} onClick={copy}>Sao chép link</button>
        <p className="muted small" role="status">{copied}</p>
      </div>
    )
  return (
    <button type="button" className="btn btn-block" disabled={busy} onClick={go}>
      {busy ? 'Đang mở Google...' : label}
    </button>
  )
}
