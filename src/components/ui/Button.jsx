/**
 * Nút. variant: 'primary' (việc chính, xanh) · 'secondary' (mặc định) · 'ghost' (nhẹ) · 'danger' (xóa / hoàn tác).
 * Dẫn sang trang khác: dùng <Link className="td-btn td-btn-primary"> (cùng kiểu dáng), không bọc <button> trong <a>.
 * @param {import('react').ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger', small?: boolean }} props
 */
export default function Button({ variant = 'secondary', small = false, className = '', type = 'button', ...rest }) {
  return <button type={type} className={`td-btn td-btn-${variant} ${small ? 'td-btn-small' : ''} ${className}`.trim()} {...rest} />
}
