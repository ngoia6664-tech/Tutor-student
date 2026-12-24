import { useState } from 'react'
import Icon from './Icon'

const CLASSES = [
  ['12A1', 'Lớp 12A1 (44 học sinh · Thứ 2 & Thứ 7)'],
  ['8A', 'Lớp 8A (38 học sinh · Thứ 3 & Thứ 5)'],
  ['8B', 'Lớp 8B (42 học sinh · Thứ 4 & Thứ 6)'],
]

export interface AssignResult {
  className: string
  minutes: number
  message: string
}

const showTime = (v: string) => v.replace(/^(\d+)-(\d+)-(\d+)T(.*)$/, '$4 ngày $3/$2/$1')

// Hộp "Giao bài" dùng chung cho Kho tài liệu và Soạn & trộn đề
export default function AssignDialog({
  title,
  version = 1,
  initialClass,
  initialMinutes = 50,
  onClose,
  onConfirm,
}: {
  title: string
  version?: number
  initialClass?: string
  initialMinutes?: number
  onClose: () => void
  onConfirm: (result: AssignResult) => void
}) {
  const preset = initialClass?.replace('Lớp ', '')
  const classes = !preset || CLASSES.some(([v]) => v === preset) ? CLASSES : [...CLASSES, [preset, `Lớp ${preset}`]]
  const [className, setClassName] = useState(preset || '12A1')
  const [openAt, setOpenAt] = useState('')
  const [closeAt, setCloseAt] = useState('2026-11-25T23:59')
  const [minutes, setMinutes] = useState(initialMinutes)

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Giao bài cho học sinh" onClick={onClose}>
      <form
        className="modal-card modal-sm"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          const when = openAt ? `Mở ${showTime(openAt)}` : 'Mở ngay'
          const limit = minutes > 0 ? `${minutes} phút` : 'không giới hạn giờ'
          onConfirm({
            className,
            minutes,
            message: `Đã giao "${title}" cho lớp ${className}. ${when}, đóng ${showTime(closeAt)} (${limit}).`,
          })
        }}
      >
        <div className="modal-head">
          <div className="row-gap" style={{ gap: '8px' }}>
            <Icon name="send" size={18} />
            <h2>Giao bài cho học sinh</h2>
          </div>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="Đóng">
            <Icon name="close" size={15} />
          </button>
        </div>

        <p style={{ margin: '0 0 12px', fontSize: '13.5px' }}>
          Bài: <strong>{title}</strong> <span className="version-pill">Bản {version}</span>
        </p>

        <div className="assign-fields">
          <label className="assign-wide">
            Chọn lớp học
            <select value={className} onChange={(e) => setClassName(e.target.value)}>
              {classes.map(([v, label]) => (
                <option key={v} value={v}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Giờ mở đề (trống = mở ngay)
            <input type="datetime-local" value={openAt} onChange={(e) => setOpenAt(e.target.value)} />
          </label>
          <label>
            Giờ đóng đề / hạn nộp
            <input type="datetime-local" required min={openAt || undefined} value={closeAt} onChange={(e) => setCloseAt(e.target.value)} />
          </label>
          <label className="assign-wide">
            Thời gian làm bài (phút, 0 = không giới hạn)
            <input type="number" min={0} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
          </label>
          <label className="assign-wide">
            Lời dặn của Thầy/Cô
            <textarea rows={2} defaultValue="Các em đọc kỹ đề trước khi làm bài, nháp cẩn thận." />
          </label>
          {/* shortcut: dữ liệu mẫu nên quy chế chỉ hiện, chưa gửi đi; nối vào onConfirm khi có hàm giao thật */}
          <details className="assign-wide">
            <summary>Quy chế phòng thi</summary>
            <label className="assign-check">
              <input type="checkbox" defaultChecked /> Tự động thu bài khi hết giờ
            </label>
            <label className="assign-check">
              <input type="checkbox" defaultChecked /> Cảnh báo khi học sinh chuyển tab
            </label>
            <label>
              Công bố điểm và đáp án
              <select defaultValue="after_close">
                <option value="after_close">Sau khi đóng đề cả lớp</option>
                <option value="immediate">Ngay sau khi nộp</option>
              </select>
            </label>
          </details>
        </div>

        <p className="mock-note">Dữ liệu mẫu: chưa lưu thật, học sinh không nhận được bài.</p>
        <div className="modal-actions" style={{ marginTop: '10px' }}>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>Hủy bỏ</button>
          <button type="submit" className="btn-primary btn-sm">Xác nhận giao bài</button>
        </div>
      </form>
    </div>
  )
}
