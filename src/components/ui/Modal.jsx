import { useEffect, useRef } from 'react'

/**
 * Hộp thoại nội dung bất kỳ (form, xem chi tiết). Hỏi xác nhận Có / Không thì dùng askConfirm ở lib/dialog.js (có gấu), không dùng cái này.
 * Esc hoặc bấm nền để đóng; focus vào hộp khi mở và trả về nút cũ khi đóng. Không mở thì không render.
 * @param {{ open: boolean, title: string, onClose: () => void, footer?: import('react').ReactNode, children?: import('react').ReactNode }} props
 */
export default function Modal({ open, title, onClose, footer, children }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null))
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement
    box.current?.focus()
    /** @param {KeyboardEvent} e */
    const onKey = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (prev instanceof HTMLElement) prev.focus()
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="td-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="td-modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <header className="td-modal-head">
          <h2 className="td-modal-title">{title}</h2>
          <button type="button" className="td-btn td-btn-ghost td-btn-small" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </header>
        <div className="td-modal-body">{children}</div>
        {footer && <footer className="td-modal-foot">{footer}</footer>}
      </div>
    </div>
  )
}
