import { dueInfo, officialScore, STATUS_LABEL, TYPE_LABEL } from '../lib/format.js'
import { Link } from 'react-router-dom'
import { teacherLabel } from '../lib/teacherNames.js'
import Icon from './Icon.jsx'

export function DueBadge({ date }) {
  const info = dueInfo(date)
  return (
    <span className={`badge badge-${info.tone}`}>
      <span className="badge-dot" aria-hidden="true" />
      {info.text}
    </span>
  )
}

export function StatusBadge({ status }) {
  const tone = status === 'checked' ? 'ok' : status === 'done' ? 'primary' : 'warn'
  return (
    <span className={`badge badge-${tone}`}>
      {status === 'done' ? <Icon name="clock" size={14} /> : <span className="badge-dot" aria-hidden="true" />}
      {STATUS_LABEL[status] || status}
    </span>
  )
}

export function StudentAssignmentStatus({ status, score }) {
  if (status === 'checked' && officialScore({ status, score }) === null) {
    return <span className="badge badge-muted"><Icon name="clipboard" size={14} /> Chưa có điểm</span>
  }
  return <StatusBadge status={status} />
}

// Nhãn "GV <tên>" của dòng giao bài (học sinh xem); names từ useTeacherNames()
/** @param {{ ids: string[] | null | undefined, names: Map<string, string> }} props */
export function TeacherBadge({ ids, names }) {
  const label = teacherLabel(ids, names)
  return label ? (
    <span className="badge badge-teacher" title={`Giáo viên giao: ${label}`}>
      <span className="badge-teacher-icon" aria-hidden="true">👨‍🏫</span>
      {label}
    </span>
  ) : null
}

export function TypeBadge({ type }) {
  return (
    <span className="badge">
      <span className="badge-dot dot-purple" aria-hidden="true" />
      {TYPE_LABEL[type] || type}
    </span>
  )
}

// Bài / chủ đề / khóa thuộc kho gốc (admin soạn): giáo viên xem + giao được, không sửa / xóa
export function SharedBadge() {
  return (
    <span className="badge badge-muted" title="Kho chung do quản trị viên soạn: bạn xem và giao cho học sinh được, không sửa / xóa">
      Kho chung
    </span>
  )
}

// Trang soạn mở trên bài Kho chung (giáo viên): báo chỉ xem, không có nút Lưu. viewTo: trang xem bài, backTo: danh sách
/** @param {{ what: string, viewTo?: string, backTo?: string, backLabel: string }} props */
export function SharedNotice({ what, viewTo, backTo, backLabel }) {
  return (
    <div className="card">
      <h1>
        {what} trong Kho chung <SharedBadge />
      </h1>
      <p className="muted">
        {what} này do quản trị viên soạn: bạn xem và giao cho học sinh được (nút <b>Giao</b> ở Thư viện / Chấm bài), nhưng không sửa được.
      </p>
      <div className="row">
        {viewTo && <Link className="btn btn-primary" to={viewTo}>
          Xem {what.toLowerCase()}
        </Link>}
        {backTo && <Link className="btn" to={backTo}>
          {backLabel}
        </Link>}
      </div>
    </div>
  )
}
