import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { ClassGroup } from '../../lib/teacherData'
import { errMsg } from '../../lib/errors.js'
import '../styles/classes.css'
import Icon, { type IconName } from './Icon'
import ReportDialog from './ReportDialog'

/** Lời máy chủ còn gọi lớp là "nhóm"; chỉ đổi chỗ đầu, phần sau có thể là tên lớp giáo viên tự đặt. */
export const classError = (e: unknown) => errMsg(e).replace(/nhóm/i, (word: string) => (word[0] === 'N' ? 'Lớp' : 'lớp'))

/** Nút ⋯: bảng chọn nằm ở lớp trên cùng của trình duyệt nên không bị khung cuộn cắt; Esc hoặc bấm ngoài thì đóng. */
export function MoreMenu({ label, disabled, items }: {
  label: string
  disabled?: boolean
  items: { icon: IconName; label: string; danger?: boolean; onClick: () => void }[]
}) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  return (
    <>
      <button ref={button} type="button" className="icon-btn more-btn" aria-label={label} title={label} disabled={disabled} popoverTarget={id}>
        <Icon name="more" size={18} />
      </button>
      <div ref={menu} id={id} popover="auto" className="popover more-menu"
        onBeforeToggle={(e) => {
          if (e.newState !== 'open') return
          const box = button.current!.getBoundingClientRect()
          // Canh mép phải theo nút, trừ khi nút sát mép trái (điện thoại)
          menu.current!.style.right = `${document.documentElement.clientWidth - Math.max(box.right, 212)}px`
          menu.current!.style.top = `${Math.min(box.bottom + 6, window.innerHeight - items.length * 44 - 20)}px`
        }}
        onToggle={(e) => { if (e.newState === 'open') menu.current?.querySelector('button')?.focus() }}>
        {items.map((item) => (
          <button key={item.label} type="button" className={`pop-menu-btn ${item.danger ? 'is-danger' : ''}`}
            onClick={() => { menu.current?.hidePopover(); item.onClick() }}>
            <Icon name={item.icon} size={16} /> {item.label}
          </button>
        ))}
      </div>
    </>
  )
}

/** Hộp có nút lưu: đang lưu thì không đóng được, lỗi hiện trong hộp. Hủy đứng trước nên là nút nhận Enter khi hộp không có ô nhập. */
export function SaveDialog({ title, action, danger, onSave, onClose, children }: {
  title: string
  action: string
  danger?: boolean
  onSave: () => Promise<void>
  onClose: () => void
  children: ReactNode
}) {
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () => { if (!saving.current) onClose() }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving.current) return
    saving.current = true
    setBusy(true)
    setError('')
    try {
      await onSave()
    } catch (reason) {
      setError(classError(reason))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return (
    <ReportDialog label={title} onClose={close}>
      <form className="modal-card class-dialog" onSubmit={submit}>
        <h2>{title}</h2>
        <fieldset disabled={busy}>{children}</fieldset>
        {error && <p className="rep-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" disabled={busy} onClick={close}>Hủy</button>
          <button type="submit" className={`btn-primary ${danger ? 'is-danger' : ''}`} disabled={busy}>{busy ? 'Đang lưu…' : action}</button>
        </div>
      </form>
    </ReportDialog>
  )
}

/** Tạo lớp (không có cls) hoặc sửa tên, ghi chú. Khi sửa chỉ gửi trường có đổi. */
export function ClassFormDialog({ cls, onSave, onClose }: {
  cls?: ClassGroup
  onSave: (change: { name?: string; note?: string }) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState(cls?.name ?? '')
  const [note, setNote] = useState(cls?.note ?? '')
  return (
    <SaveDialog title={cls ? 'Sửa tên, ghi chú' : 'Tạo lớp'} action={cls ? 'Lưu' : 'Tạo và mời học sinh'} onClose={onClose}
      onSave={async () => {
        const next = { name: name.trim(), note: note.trim() }
        if (!next.name) throw new Error('Hãy nhập tên lớp.')
        const change = {
          ...(next.name !== cls?.name && { name: next.name }),
          ...(next.note !== (cls?.note ?? '') && { note: next.note }),
        }
        if (Object.keys(change).length) await onSave(change)
        else onClose()
      }}>
      <label className="field">
        <span>Tên lớp *</span>
        <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Lớp 12A2" />
      </label>
      <label className="field">
        <span>Ghi chú</span>
        <textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lịch học, mục tiêu..." />
      </label>
    </SaveDialog>
  )
}

function InviteQr({ link }: { link: string }) {
  const [src, setSrc] = useState<string>()
  useEffect(() => {
    let off = false
    import('qrcode')
      .then((m) => m.toDataURL(link, { margin: 2, width: 240 }))
      .then((url: string) => { if (!off) setSrc(url) })
      .catch(() => { if (!off) setSrc('') })
    return () => { off = true }
  }, [link])
  if (src === '') return <p className="muted small">Không vẽ được mã QR. Hãy gửi mã hoặc link bên dưới.</p>
  return <div className="invite-qr">{src && <img src={src} alt="Mã QR vào lớp" width={200} height={200} />}</div>
}

/** cls null: có nhiều lớp mà chưa chọn lớp nào, để giáo viên tự chọn, tránh gửi nhầm mã. */
export function InviteDialog({ classes, cls, onPick, onCreate, onToast, onClose }: {
  classes: ClassGroup[]
  cls: Pick<ClassGroup, 'id' | 'name' | 'inviteCode'> | null
  onPick: (cls: ClassGroup) => void
  onCreate?: () => void
  onToast: (message: string) => void
  onClose: () => void
}) {
  // Lớp vừa tạo có thể chưa về trong danh sách
  const options = cls && !classes.some((c) => c.id === cls.id) ? [cls, ...classes] : classes
  const link = cls ? `${location.origin}/join/${cls.inviteCode}` : ''
  async function copy(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text)
      onToast(done)
    } catch {
      onToast('Trình duyệt không cho chép. Hãy bấm vào chữ để chọn rồi chép tay.')
    }
  }
  return (
    <ReportDialog label="Mời học sinh" onClose={onClose}>
      <div className="modal-card class-dialog">
        <h2>Mời học sinh</h2>
        {options.length === 0 ? <p>Chưa có lớp nào. Hãy tạo lớp trước để có mã mời.</p> : (
          <label className="field">
            <span>Vào lớp</span>
            <select value={cls?.id ?? ''} onChange={(e) => onPick(classes.find((c) => c.id === e.target.value)!)}>
              {!cls && <option value="" disabled>Chọn lớp</option>}
              {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
        {cls && (
          <>
            <p className="muted small">Học sinh quét mã QR, mở link hoặc nhập mã để vào lớp.</p>
            <InviteQr key={link} link={link} />
            <div className="invite-row">
              <strong className="invite-code">{cls.inviteCode}</strong>
              <button type="button" className="btn-secondary" onClick={() => copy(cls.inviteCode, `Đã chép mã ${cls.inviteCode}.`)}>
                <Icon name="copy" size={14} /> Chép mã
              </button>
            </div>
            <div className="invite-row">
              <input readOnly aria-label="Link mời" value={link} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn-secondary" onClick={() => copy(link, 'Đã chép link mời.')}>
                <Icon name="copy" size={14} /> Chép link
              </button>
            </div>
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>Đóng</button>
          {options.length === 0 && onCreate && <button type="button" className="btn-primary" onClick={onCreate}><Icon name="plus" size={15} /> Tạo lớp</button>}
        </div>
      </div>
    </ReportDialog>
  )
}
