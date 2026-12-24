/**
 * Thanh tab (điều khiển từ ngoài). tabs: [{ id, label, count? }]; value = id đang chọn; onChange(id).
 * Mũi tên trái / phải đổi tab (chuẩn role="tablist"). Nội dung từng tab do nơi dùng tự hiện theo `value`.
 * @param {{ tabs: { id: string, label: string, count?: number }[], value: string, onChange: (id: string) => void, label?: string }} props
 */
export default function Tabs({ tabs, value, onChange, label = 'Các mục' }) {
  /** @param {import('react').KeyboardEvent} e */
  function onKeyDown(e) {
    const i = tabs.findIndex((t) => t.id === value)
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    onChange(tabs[(i + step + tabs.length) % tabs.length].id)
  }
  return (
    <div className="td-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          className={`td-tab ${t.id === value ? 'is-active' : ''}`}
          onClick={() => onChange(t.id)}
        >
          {t.label}
          {t.count !== undefined && <span className="td-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}
