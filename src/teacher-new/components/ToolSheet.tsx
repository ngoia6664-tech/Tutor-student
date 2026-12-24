import { useCallback, useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react'

export function useCompactLayout(query = '(max-width: 1366px)') {
  const subscribe = useCallback((notify: () => void) => {
    const media = window.matchMedia(query)
    media.addEventListener('change', notify)
    return () => media.removeEventListener('change', notify)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false)
}

export default function ToolSheet({ open, onClose, title, desktopClassName, compactQuery, children }: {
  open: boolean
  onClose: () => void
  title: string
  desktopClassName?: string
  compactQuery?: string
  children: ReactNode
}) {
  const compact = useCompactLayout(compactQuery)
  const ref = useRef<HTMLDialogElement>(null)
  const headingId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!compact || !dialog) return
    if (!open) { if (dialog.open) dialog.close(); return }
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      if (dialog.open) dialog.close()
      document.body.style.overflow = previous
    }
  }, [open, compact])
  if (!compact) return <div className={desktopClassName}>{children}</div>
  return (
    <dialog ref={ref} className="tool-sheet" aria-labelledby={headingId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) {
        const rect = event.currentTarget.getBoundingClientRect()
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose()
      } }}>
      <header className="tool-sheet-head"><h2 id={headingId}>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Đóng bảng công cụ" onClick={onClose}>×</button>
      </header>
      <div className="tool-sheet-body">{children}</div>
    </dialog>
  )
}
