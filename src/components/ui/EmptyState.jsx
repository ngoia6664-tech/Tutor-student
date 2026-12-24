/**
 * Trạng thái rỗng: nói rõ chưa có gì và giáo viên nên làm gì tiếp (đặt nút ở `action`).
 * @param {{ title: string, hint?: string, action?: import('react').ReactNode }} props
 */
export default function EmptyState({ title, hint, action }) {
  return (
    <div className="td-empty" role="status">
      <strong className="td-empty-title">{title}</strong>
      {hint && <p className="td-empty-hint">{hint}</p>}
      {action && <div className="td-empty-action">{action}</div>}
    </div>
  )
}
