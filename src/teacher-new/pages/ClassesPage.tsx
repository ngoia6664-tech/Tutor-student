import { useState } from 'react'
import Icon from '../components/Icon'
import type { ClassGroup } from '../data/mockData'
import { downloadExcelCsv } from '../utils/exportTools'

export default function ClassesPage({
  classes,
  onAddClass,
  onToast,
  onOpenStudents,
}: {
  classes: ClassGroup[]
  onAddClass: (c: ClassGroup) => void
  onToast: (msg: string) => void
  onOpenStudents: () => void
}) {
  const [name, setName] = useState('')
  const [grade, setGrade] = useState('Khối 12')
  const [schedule, setSchedule] = useState('Thứ 2 & Thứ 5 · 19:00')
  const [note, setNote] = useState('')

  // Modal QR & Link mời tham gia nhóm (AL-05)
  const [qrModalClass, setQrModalClass] = useState<ClassGroup | null>(null)

  // Modal Đổi mã mời tham gia lớp (AL-05)
  const [renameModalClass, setRenameModalClass] = useState<ClassGroup | null>(null)
  const [newCodeInput, setNewCodeInput] = useState('')

  function createClass(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    const code = `DA-${name.trim().replace(/\s+/g, '').toUpperCase().slice(0, 6)}`
    onAddClass({
      id: `c-${Date.now()}`,
      name: name.trim(),
      grade,
      schedule,
      inviteCode: code,
      studentCount: 0,
      avgScore: 0,
      completionRate: 100,
      pendingCount: 0,
      overdueCount: 0,
      note: note.trim() || 'Nhóm lớp học tập mới',
    })
    setName('')
    setNote('')
    onToast(`Đã tạo nhóm "${name.trim()}" với mã mời ${code}.`)
  }

  function handleSaveNewCode(e: React.FormEvent) {
    e.preventDefault()
    if (!renameModalClass || !newCodeInput.trim()) return
    const formattedCode = newCodeInput.trim().toUpperCase()
    renameModalClass.inviteCode = formattedCode
    onToast(`Đã đổi mã mời của ${renameModalClass.name} thành: ${formattedCode}`)
    setRenameModalClass(null)
  }

  return (
    <div className="page-block">
      <div className="toolbar">
        <div className="title-row">
          <span className="title-badge"><Icon name="classes" size={22} /></span>
          <div>
            <h1>Quản lí nhóm &amp; Lớp học</h1>
            <p className="muted">
              Quản lý nhóm học sinh, mã mời + QR tham gia, theo dõi sĩ số, bài chờ chấm và bài quá hạn.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => {
            downloadExcelCsv(
              'Tong-hop-cac-lop',
              ['Tên lớp', 'Khối', 'Lịch học', 'Mã mời', 'Sĩ số', 'Điểm TB', 'Chờ chấm', 'Quá hạn', 'Ghi chú'],
              classes.map((c) => [
                c.name,
                c.grade,
                c.schedule,
                c.inviteCode,
                c.studentCount,
                c.avgScore,
                c.pendingCount,
                c.overdueCount ?? 0,
                c.note ?? '',
              ])
            )
            onToast('Đã xuất danh sách tổng hợp các lớp ra file Excel.')
          }}
        >
          <Icon name="download" size={16} /> Xuất thống kê lớp (Excel)
        </button>
      </div>

      <form className="panel inline-create-form" onSubmit={createClass}>
        <label className="field">
          <span>Tên nhóm lớp mới *</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Lớp 12A2 - Vận dụng cao"
          />
        </label>
        <label className="field">
          <span>Khối / Cấp độ</span>
          <select value={grade} onChange={(e) => setGrade(e.target.value)}>
            <option value="Khối 8">Khối 8</option>
            <option value="Khối 9">Khối 9</option>
            <option value="Khối 10">Khối 10</option>
            <option value="Khối 11">Khối 11</option>
            <option value="Khối 12 · Luyện thi THPT">Khối 12 · Luyện thi THPT</option>
          </select>
        </label>
        <label className="field">
          <span>Lịch học dự kiến</span>
          <input value={schedule} onChange={(e) => setSchedule(e.target.value)} />
        </label>
        <label className="field">
          <span>Ghi chú mục tiêu</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: Ôn thi THPT 2026, kèm riêng buổi tối..."
          />
        </label>
        <button type="submit" className="btn-primary">
          <Icon name="plus" size={17} /> Tạo nhóm mới
        </button>
      </form>

      <div className="cards-3">
        {classes.map((c) => (
          <article key={c.id} className="panel class-card">
            <div className="panel-head" style={{ alignItems: 'flex-start' }}>
              <div>
                <div className="row-gap" style={{ gap: '6px', marginBottom: '4px' }}>
                  <span className="pill">{c.grade}</span>
                  {c.studentCount === 0 && (
                    <span className="pill is-warn">0 học sinh</span>
                  )}
                </div>
                <h3 style={{ margin: 0 }}>{c.name}</h3>
                {c.note && (
                  <p className="small muted" style={{ margin: '3px 0 0' }}>
                    {c.note}
                  </p>
                )}
              </div>

              {/* KHỐI MÃ MỜI + QR + ĐỔI MÃ (AL-05) */}
              <div style={{ textAlign: 'right' }}>
                <button
                  type="button"
                  className="code-badge"
                  title="Bấm để sao chép mã tham gia lớp"
                  onClick={() => {
                    navigator.clipboard?.writeText(c.inviteCode)
                    onToast(`Đã sao chép mã tham gia lớp ${c.name}: ${c.inviteCode}`)
                  }}
                >
                  Mã: <strong>{c.inviteCode}</strong>
                </button>
                <div className="row-gap" style={{ gap: '4px', marginTop: '5px', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-xs btn-secondary motion-press"
                    onClick={() => setQrModalClass(c)}
                    title="Mở mã QR và đường link mời học sinh"
                  >
                    QR / Link
                  </button>
                  <button
                    type="button"
                    className="btn-xs btn-ghost motion-press"
                    onClick={() => {
                      setRenameModalClass(c)
                      setNewCodeInput(c.inviteCode)
                    }}
                    title="Đổi mã mời mới cho nhóm này"
                  >
                    Đổi mã
                  </button>
                </div>
              </div>
            </div>

            <p className="muted small" style={{ margin: '8px 0 10px', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Icon name="calendar" size={13} />
              {c.schedule}
            </p>

            {/* HIỂN THỊ METRICS: SĨ SỐ, CHỜ CHẤM, QUÁ HẠN (AL-05) */}
            <div className="class-metrics">
              <div>
                <small>Sĩ số</small>
                <strong>{c.studentCount} em</strong>
              </div>
              <div>
                <small>Chờ chấm</small>
                <strong className={c.pendingCount > 0 ? 'txt-amber' : ''}>
                  {c.pendingCount} bài
                </strong>
              </div>
              <div>
                <small>Quá hạn</small>
                <strong className={(c.overdueCount ?? 0) > 0 ? 'txt-red' : ''}>
                  {c.overdueCount ?? 0} bài
                </strong>
              </div>
            </div>

            {/* NHÓM 0 HỌC SINH: VẪN HIỆN ĐỦ KHUNG VÀ NÚT MỜI HỌC SINH (AL-05) */}
            {c.studentCount === 0 && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px 12px',
                  background: 'rgba(245, 158, 11, 0.08)',
                  border: '1px dashed rgba(245, 158, 11, 0.35)',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span className="small muted">Chưa có học sinh nào</span>
                <button
                  type="button"
                  className="btn-primary btn-sm motion-press"
                  onClick={() => setQrModalClass(c)}
                >
                  <Icon name="plus" size={13} /> Mời học sinh
                </button>
              </div>
            )}

            <div className="class-foot" style={{ marginTop: '12px' }}>
              <span className={`pill ${c.pendingCount > 0 ? 'is-warn' : 'is-ok'}`}>
                {c.pendingCount > 0 ? `${c.pendingCount} bài chờ chấm` : 'Đã chấm hết ✓'}
              </span>
              <button type="button" className="btn-secondary btn-sm" onClick={onOpenStudents}>
                Xem học sinh →
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* MODAL MÃ QR & LINK MỜI THAM GIA LỚP (AL-05) */}
      {qrModalClass && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setQrModalClass(null)}
        >
          <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>Mã mời &amp; QR tham gia nhóm</h2>
                <p className="muted">{qrModalClass.name} · {qrModalClass.grade}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setQrModalClass(null)}
                aria-label="Đóng"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            {/* MOCKUP MÃ QR CHUẨN */}
            <div style={{ textAlign: 'center', padding: '16px 0' }}>
              <div
                style={{
                  width: '160px',
                  height: '160px',
                  margin: '0 auto',
                  background: '#ffffff',
                  padding: '12px',
                  borderRadius: '12px',
                  border: '2px solid var(--teal, #0d9488)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                }}
              >
                {/* SVG QR Code Mockup */}
                <svg viewBox="0 0 100 100" width="130" height="130">
                  <rect x="0" y="0" width="30" height="30" fill="#000" />
                  <rect x="5" y="5" width="20" height="20" fill="#fff" />
                  <rect x="10" y="10" width="10" height="10" fill="#000" />

                  <rect x="70" y="0" width="30" height="30" fill="#000" />
                  <rect x="75" y="5" width="20" height="20" fill="#fff" />
                  <rect x="80" y="10" width="10" height="10" fill="#000" />

                  <rect x="0" y="70" width="30" height="30" fill="#000" />
                  <rect x="5" y="75" width="20" height="20" fill="#fff" />
                  <rect x="10" y="80" width="10" height="10" fill="#000" />

                  <rect x="40" y="10" width="15" height="10" fill="#000" />
                  <rect x="45" y="25" width="10" height="15" fill="#000" />
                  <rect x="15" y="45" width="20" height="10" fill="#000" />
                  <rect x="70" y="45" width="20" height="10" fill="#000" />
                  <rect x="40" y="40" width="20" height="20" fill="#0d9488" rx="4" />
                  <rect x="40" y="70" width="15" height="15" fill="#000" />
                  <rect x="65" y="70" width="25" height="10" fill="#000" />
                  <rect x="80" y="85" width="10" height="10" fill="#000" />
                </svg>
              </div>

              <div style={{ marginTop: '12px' }}>
                <span className="small muted">Mã mời học sinh:</span>
                <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--teal)', letterSpacing: '1px' }}>
                  {qrModalClass.inviteCode}
                </div>
              </div>
            </div>

            {/* ĐƯỜNG LINK THAM GIA */}
            <div className="field">
              <span>Đường dẫn tham gia lớp học:</span>
              <div className="row-gap" style={{ gap: '6px' }}>
                <input
                  readOnly
                  value={`https://study.duyanh.vn/join?code=${qrModalClass.inviteCode}`}
                  style={{ fontSize: '12px' }}
                />
                <button
                  type="button"
                  className="btn-primary btn-sm motion-press"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `https://study.duyanh.vn/join?code=${qrModalClass.inviteCode}`
                    )
                    onToast('Đã sao chép link tham gia lớp học.')
                  }}
                >
                  Sao chép link
                </button>
              </div>
            </div>

            <div className="modal-actions" style={{ justifyContent: 'space-between', marginTop: '16px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(qrModalClass.inviteCode)
                  onToast(`Đã sao chép mã mời: ${qrModalClass.inviteCode}`)
                }}
              >
                Sao chép mã
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={() => setQrModalClass(null)}
              >
                Hoàn tất
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL ĐỔI MÃ MỜI THAM GIA NHÓM (AL-05) */}
      {renameModalClass && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => setRenameModalClass(null)}
        >
          <form
            className="modal-card modal-sm"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveNewCode}
          >
            <div className="modal-head">
              <div>
                <h2>Đổi mã mời nhóm lớp</h2>
                <p className="muted">{renameModalClass.name}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRenameModalClass(null)}
                aria-label="Đóng"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <label className="field">
              <span>Mã mời mới *</span>
              <input
                required
                value={newCodeInput}
                onChange={(e) => setNewCodeInput(e.target.value.toUpperCase())}
                placeholder="Ví dụ: DA-12VIP"
              />
              <small className="muted" style={{ display: 'block', marginTop: '4px' }}>
                Mã mời nên ngắn gọn, dễ nhớ (viết hoa không dấu).
              </small>
            </label>

            <div className="modal-actions" style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setRenameModalClass(null)}
              >
                Hủy
              </button>
              <button type="submit" className="btn-primary btn-sm motion-press">
                <Icon name="save" size={14} /> Lưu mã mời mới
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
