import { useId, useRef, useState, type CSSProperties } from 'react'
import Icon, { type IconName } from './Icon'

export type KhoMenuItem = { label: string; icon: IconName; danger?: boolean; onSelect: () => void }

const WIDTH = 220

/** Menu thả xuống bằng popover: nằm lớp trên cùng nên không bị khung cuộn hay ngăn kéo cắt; Esc và bấm ngoài tự đóng. */
export default function KhoMenu({ label, title = label, items, className, children }: {
  label: string; title?: string; items: KhoMenuItem[]; className: string; children: React.ReactNode
}) {
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<CSSProperties>({})
  return <>
    <button type="button" className={className} aria-label={label} title={label} popoverTarget={id}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        const below = r.bottom + items.length * 44 + 20 < window.innerHeight
        setPlace({
          left: Math.max(8, Math.min(r.right - WIDTH, window.innerWidth - WIDTH - 8)),
          ...(below ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }),
        })
      }}>{children}</button>
    <div ref={menu} id={id} popover="auto" className="kho-menu" style={{ width: WIDTH, ...place }}>
      {/* Chỉ hiện ở màn nhỏ, khi menu thành bảng chọn (kho-nho.css) */}
      <div className="kho-menu-head"><strong>{title}</strong>
        <button type="button" aria-label="Đóng" popoverTarget={id} popoverTargetAction="hide"><Icon name="close" size={18} /></button>
      </div>
      {items.map((item) => (
        <button key={item.label} type="button" className={item.danger ? 'is-danger' : ''} onClick={() => {
          menu.current?.hidePopover()
          item.onSelect()
        }}><Icon name={item.icon} size={14} /> {item.label}</button>
      ))}
    </div>
  </>
}
