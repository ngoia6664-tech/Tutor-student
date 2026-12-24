/**
 * Thẻ nội dung có viền + bóng nhẹ (CSS: styles/teacher/ui.css, chỉ trong .td-shell).
 * @param {{ title?: import('react').ReactNode, actions?: import('react').ReactNode, className?: string, children?: import('react').ReactNode }} props
 */
export default function Card({ title, actions, className = '', children }) {
  return (
    <section className={`td-card ${className}`.trim()}>
      {(title || actions) && (
        <header className="td-card-head">
          {title && <h2 className="td-card-title">{title}</h2>}
          {actions && <div className="td-card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}
