import { useEffect, useState } from 'react'
import { newGroupCode } from '../../lib/students.js'
import { askConfirm, notifyDone, notifyError } from '../../lib/dialog.js'
import { errMsg } from '../../lib/errors.js'
import { groupLabel } from '../../lib/studentGroups.js'
import Icon from '../Icon.jsx'

/** Thẻ "Mời vào nhóm": mã lớn + mã QR của link /join/<mã> + Sao chép mã/link + Đổi mã. */
export default function GroupInvite(/** @type {{ group: { id: string, name: string, joinCode: string }, onClose: () => void, onChanged: () => void }} */ { group, onClose, onChanged }) {
  const [code, setCode] = useState(group.joinCode)
  const [qr, setQr] = useState('')
  const [busy, setBusy] = useState(false)
  const link = `${location.origin}/join/${code}`

  // Thư viện qrcode chỉ tải khi thẻ mở (và khi đổi mã)
  useEffect(() => {
    let off = false
    import('qrcode')
      .then((m) => m.toDataURL(link, { margin: 1, width: 240 }))
      .then((url) => !off && setQr(url))
      .catch(() => !off && setQr(''))
    return () => {
      off = true
    }
  }, [link])

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link)
      notifyDone({ title: 'Đã sao chép link mời', say: 'Học sinh mở link là vào nhóm ngay 🔗', autoClose: 1500 })
    } catch {
      notifyError('Không sao chép được', `Hãy chép tay link này: ${link}`)
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code)
      notifyDone({ title: `Đã sao chép mã: ${code}`, say: 'Gửi mã 6 ký tự này cho học sinh qua Zalo/tin nhắn nhé 📨', autoClose: 1500 })
    } catch {
      notifyError('Không sao chép được', `Hãy chép tay mã: ${code}`)
    }
  }

  async function renew() {
    const ok = await askConfirm({
      title: 'Đổi mã mời?',
      message: 'Mã và link cũ sẽ hết dùng. Các em đã vào nhóm vẫn ở nguyên trong nhóm.',
      confirmText: 'Đổi mã',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      const nextCode = await newGroupCode(group.id)
      setCode(nextCode)
      onChanged()
    } catch (err) {
      notifyError('Không đổi được mã', errMsg(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card group-invite" style={{ position: 'relative' }}>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={onClose}
        style={{ position: 'absolute', right: '0.8rem', top: '0.8rem', padding: '0.35rem' }}
        title="Đóng"
        aria-label="Đóng"
      >
        <Icon name="close" size={16} />
      </button>

      <h2>Mời học sinh vào {groupLabel(group.name)}</h2>
      <p className="muted small" style={{ maxWidth: '480px', margin: '0.4rem auto 1rem' }}>
        Học sinh quét mã QR bằng camera điện thoại, hoặc nhập mã 6 ký tự dưới đây tại trang chủ học sinh (nút <b>Vào nhóm</b>).
      </p>

      <div
        className="group-invite-code"
        onClick={copyCode}
        title="Bấm để sao chép mã 6 ký tự"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && copyCode()}
        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.3rem 0.8rem', borderRadius: '6px' }}
      >
        <span>{code}</span>
        <span style={{ fontSize: '1rem', opacity: 0.6 }} aria-hidden="true">📋</span>
      </div>

      {qr && <img className="group-invite-qr" src={qr} alt={`Mã QR vào nhóm ${group.name}`} width={240} height={240} />}
      <p className="muted small group-invite-link">{link}</p>

      <div className="row" style={{ justifyContent: 'center', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
        <button type="button" className="btn btn-primary" onClick={copyCode}>
          Sao chép mã ({code})
        </button>
        <button type="button" className="btn" onClick={copyLink}>
          Sao chép link mời
        </button>
        <button type="button" className="btn btn-ghost" onClick={renew} disabled={busy}>
          Đổi mã mới
        </button>
      </div>
    </section>
  )
}
