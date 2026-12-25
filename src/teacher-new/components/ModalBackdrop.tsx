import { useEffect, useState, type ComponentProps } from 'react'
import ReportDialog from './ReportDialog'

/** Nền .modal-backdrop. ToolSheet đang mở chiếm top layer nên hộp mở từ đó phải nằm trong dialog mới bấm được. */
export default function ModalBackdrop({ label, onClose, ...props }: ComponentProps<'div'> & { label: string; onClose: () => void }) {
  const [overSheet] = useState(() => typeof document !== 'undefined' && !!document.querySelector('dialog.tool-sheet[open]'))
  useEffect(() => {
    if (!overSheet) return
    // Esc để dialog tự lo (onCancel): nếu bộ nghe phím ở window đóng hộp trước, trình duyệt đóng luôn cả bảng.
    const stop = (e: KeyboardEvent) => { if (e.key === 'Escape') e.stopPropagation() }
    window.addEventListener('keydown', stop, true)
    return () => window.removeEventListener('keydown', stop, true)
  }, [overSheet])
  const backdrop = <div className="modal-backdrop" {...props} />
  return overSheet ? <ReportDialog label={label} className="rep-guide-dialog" onClose={onClose}>{backdrop}</ReportDialog> : backdrop
}
