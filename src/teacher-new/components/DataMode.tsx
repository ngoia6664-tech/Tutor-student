// Chế độ dữ liệu của khung giáo viên mới (mock / thật) cho các trang đã nối, và khối khóa "Đang phát triển" (SKILL_GIAO_DIEN mục 6).
import { createContext, useContext, type ReactNode } from 'react'

export const DEV_MSG = 'Tính năng demo (đang phát triển): thao tác này chưa nối dữ liệu thật, chưa lưu gì.'
export const GRADING_PATH = '/teacher/assignments'

export function LoadRetry({ label, onRetry }: { label?: string; onRetry: () => void }) {
  const { retrying } = useDataMode()
  return (
    <button type="button" className="btn-link" disabled={retrying} onClick={onRetry}>
      {label && `${label} · `}{retrying ? 'Đang tải lại…' : 'Không tải được · Thử lại'}
    </button>
  )
}

interface DataModeValue {
  real: boolean
  /** Chế độ thật: báo "Đang phát triển" và trả true (người gọi dừng, không giả vờ lưu). Mock: false. */
  blockWrite: () => boolean
  /** Đang tải lại các phần hỏng: khóa mọi nút Thử lại */
  retrying?: boolean
}

export const DataModeContext = createContext<DataModeValue>({ real: false, blockWrite: () => false })
export const useDataMode = () => useContext(DataModeContext)

/** Số chưa có nguồn (NaN) → '—' */
export const num = (n: number, digits = 1) => (Number.isFinite(n) ? n.toLocaleString('vi-VN', { maximumFractionDigits: digits }) : '—')

/** Nhãn khóa nhỏ thay cho một số / dòng chưa có dữ liệu thật */
export function DevLock({ note }: { note?: string }) {
  return (
    <span className="dev-lock" title={note || 'Tính năng demo — chưa có dữ liệu thật cho mục này'}>
      🔒 Demo · Đang phát triển
    </span>
  )
}

/** Khối khóa thay nội dung một thẻ / trang: giữ chỗ, không số, không bấm được */
export function DevLockBox({ title, note, children, badge = 'demo' }: { title?: string; note?: string; children?: ReactNode; badge?: string }) {
  return (
    <div className="dev-lock-box" aria-disabled="true">
      <span className="dev-lock-ico" aria-hidden="true">🔒</span>
      <strong>{title || 'Đang phát triển'}{!title?.toLowerCase().includes(badge.toLowerCase()) && <> <span className="dev-lock">{badge}</span></>}</strong>
      {note && <small>{note}</small>}
      {children}
    </div>
  )
}
