import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export default function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  const node = useRef<HTMLDivElement>(null)
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null)
  useLayoutEffect(() => {
    const syncDialog = (records: MutationRecord[] = []) => {
      const opened = records.map((r) => r.target).filter((el): el is HTMLDialogElement =>
        el instanceof HTMLDialogElement && el.matches(':modal'))
      // Popover ngoài dialog vẫn bị inert; đặt nó trong hộp modal trên cùng.
      setDialog((current) => opened.at(-1) ?? (current?.matches(':modal') ? current :
        [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1) ?? null))
    }
    syncDialog()
    const observer = new MutationObserver(syncDialog)
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const raise = () => {
      const el = node.current
      if (!el?.isConnected || !el.showPopover) return
      try {
        if (el.matches(':popover-open')) el.hidePopover()
        el.showPopover()
      } catch { /* Hộp có thể vừa bị tháo khi chuyển trang. */ }
    }
    raise()
    // Hộp soạn mới mở sau layout effect: đưa thông báo lên sau dialog đó.
    const observer = new MutationObserver((records) => {
      if (records.some((r) => r.target instanceof HTMLDialogElement)) raise()
    })
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] })
    return () => observer.disconnect()
  }, [message, dialog])
  const content = <div ref={node} popover="manual" className="toast-banner" role="status">
    <span>{message}</span><button type="button" aria-label="Đóng thông báo" onClick={onClose}>×</button>
  </div>
  return dialog ? createPortal(content, dialog) : content
}
