import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Native dialog giữ focus, chặn nền và trả focus, kể cả hộp xác nhận lồng nhau. */
export default function ReportDialog({ label, onClose, children, className = '' }: {
  label: string; onClose: () => void; children: ReactNode; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    // StrictMode chạy lại effect khi tiêu điểm đã vào hộp: giữ nút mở của lần đầu
    opener.current ??= document.activeElement as HTMLElement | null
    ref.current?.showModal()
    return () => { if (opener.current?.isConnected) opener.current.focus() }
  }, [])
  return createPortal(<dialog ref={ref} className={`rep-dialog ${className}`} aria-label={label} tabIndex={-1}
    onKeyDown={(e) => {
      if (e.key !== 'Tab' || document.activeElement?.closest('dialog') !== e.currentTarget) return
      const items = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], [tabindex="0"]')]
        .filter((el) => el.getClientRects().length && !el.closest('[inert]'))
      const first = items[0], last = items[items.length - 1]
      if (!first) { e.preventDefault(); return }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === e.currentTarget)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === e.currentTarget)) { e.preventDefault(); first.focus() }
    }}
    onCancel={(e) => { e.preventDefault(); e.stopPropagation(); close.current() }}
    // Chrome vẫn đóng hẳn dialog khi bấm Esc dồn dập dù đã chặn: mở lại để không mất chữ đang gõ, hộp đang đè trên nó giữ nguyên ở trên.
    onClose={(e) => {
      const el = e.currentTarget
      if (e.target !== el || el.open || !el.isConnected) return
      el.showModal()
      for (const top of document.querySelectorAll<HTMLDialogElement>('dialog.rep-dialog[open]')) {
        if (el.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING) { top.close(); top.showModal() }
      }
      close.current()
    }}
    onClick={(e) => { if (e.target === e.currentTarget) close.current() }}>
    {children}
  </dialog>, document.body)
}
