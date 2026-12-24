import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Icon from './Icon'

export interface SelectOption {
  value: string
  label: string
  meta?: string
}

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Chọn...',
  searchable = false,
  searchPlaceholder = 'Tìm kiếm...',
  ariaLabel,
  className = '',
  disabled,
}: {
  value: string
  onChange: (val: string) => void
  options: SelectOption[]
  placeholder?: string
  searchable?: boolean
  searchPlaceholder?: string
  ariaLabel?: string
  className?: string
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    if (searchable) searchRef.current?.focus({ preventScroll: true })
    const list = listRef.current
    if (!list) return
    const activeEl = list.querySelector<HTMLElement>('.cs-opt.is-active')
    if (!activeEl) return
    const listRect = list.getBoundingClientRect()
    const itemRect = activeEl.getBoundingClientRect()
    const nextTop = list.scrollTop + (itemRect.top - listRect.top) - (list.clientHeight - itemRect.height) / 2
    list.scrollTop = Math.max(0, nextTop)
  }, [open, searchable])

  const selected = options.find((o) => o.value === value)
  const shown =
    searchable && query.trim()
      ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
      : options

  return (
    <div ref={rootRef} className={`cs-wrap ${open ? 'is-open' : ''} ${className}`}>
      <button
        type="button"
        className="cs-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          setOpen((v) => !v)
          setQuery('')
        }}
      >
        <span className="cs-val">
          {selected ? selected.label : <span className="muted">{placeholder}</span>}
        </span>
        <Icon name="chevronDown" size={16} className="cs-caret" />
      </button>

      {open && (
        <div className="cs-menu" id={listId} role="listbox">
          {searchable && (
            <div className="cs-search">
              <Icon name="search" size={14} />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
              />
            </div>
          )}
          <div ref={listRef} className="cs-list">
            {shown.length === 0 ? (
              <div className="cs-empty">Không tìm thấy mục phù hợp</div>
            ) : (
              shown.map((opt) => {
                const active = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`cs-opt ${active ? 'is-active' : ''}`}
                    onClick={() => {
                      onChange(opt.value)
                      setOpen(false)
                    }}
                  >
                    <span className="cs-opt-label">{opt.label}</span>
                    {opt.meta && <span className="cs-opt-meta">{opt.meta}</span>}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
