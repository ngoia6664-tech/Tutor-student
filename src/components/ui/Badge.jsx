/**
 * Nhãn nhỏ. tone: 'neutral' | 'positive' (xong, đạt) | 'warning' (chờ, sắp hạn) | 'danger' (quá hạn, lỗi) | 'info'.
 * Màu không là cách duy nhất báo ý nghĩa: luôn kèm chữ trong children.
 * @param {{ tone?: 'neutral' | 'positive' | 'warning' | 'danger' | 'info', className?: string, children?: import('react').ReactNode }} props
 */
export default function Badge({ tone = 'neutral', className = '', children }) {
  return <span className={`td-badge td-badge-${tone} ${className}`.trim()}>{children}</span>
}
