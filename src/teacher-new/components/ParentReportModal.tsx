import { classText } from '../utils/quickSearch'
import { useEffect, useState } from 'react'
import { downloadParentReportPng, type ParentReportData } from '../utils/exportTools'
import Icon from './Icon'

export default function ParentReportModal({
  report,
  onClose,
}: {
  report: ParentReportData | null
  onClose: () => void
}) {
  const [schoolName, setSchoolName] = useState('TRUNG TÂM STUDY WITH DUY ANH')
  const [note, setNote] = useState('')

  useEffect(() => {
    if (report) setNote(report.teacherNote)
  }, [report])

  if (!report) return null

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-head no-print">
          <div>
            <h2>Phiếu báo điểm gửi phụ huynh</h2>
            <p className="muted">Chỉnh sửa tên trường/nhận xét nếu cần rồi tải ảnh PNG gửi nhóm Zalo hoặc In PDF.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Đóng">
            <Icon name="close" />
          </button>
        </div>

        <div className="report-form-grid no-print">
          <label className="field">
            <span>Tên trường / Trung tâm (logo phiếu)</span>
            <input value={schoolName} onChange={(e) => setSchoolName(e.target.value)} />
          </label>
          <label className="field">
            <span>Lời nhận xét gửi phụ huynh</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
        </div>

        <div className="report-sheet printable-report">
          <div className="report-banner">
            <img src="/images/panda-logo.webp" alt="" />
            <div>
              <small>{schoolName}</small>
              <h3>PHIẾU BÁO ĐIỂM CÁ NHÂN</h3>
              <span>Phụ trách: {report.teacherName} · Ngày xuất: {new Date().toLocaleDateString('vi-VN')}</span>
            </div>
          </div>
          <div className="report-student">
            <div>
              <small>HỌC SINH</small>
              <strong>{report.studentName}</strong>
              <span>{classText(report.className)} · Mã HS: {report.studentCode}</span>
            </div>
            <div className="report-kpis">
              <div>
                <small>HOÀN THÀNH</small>
                <strong>{report.completionText}</strong>
              </div>
              <div>
                <small>ĐIỂM TRUNG BÌNH</small>
                <strong className="score-big">{report.average}</strong>
              </div>
            </div>
          </div>
          <table className="clean-table">
            <thead>
              <tr>
                <th>Bài kiểm tra / Bài tập</th>
                <th>Phân loại</th>
                <th>Hạn / Ngày</th>
                <th className="num">Điểm / 10</th>
              </tr>
            </thead>
            <tbody>
              {report.items.map((it, i) => (
                <tr key={i}>
                  <td><strong>{it.title}</strong></td>
                  <td><span className="pill">{it.kind}</span></td>
                  <td className="muted">{it.date}</td>
                  <td className="num"><strong>{it.score}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="report-note">
            <strong>Nhận xét của Thầy / Cô:</strong>
            <p>{note}</p>
          </div>
        </div>

        <div className="modal-actions no-print">
          <button type="button" className="btn-secondary" onClick={onClose}>Đóng</button>
          <button type="button" className="btn-secondary" onClick={() => window.print()}>
            <Icon name="printer" size={17} /> In / Lưu PDF
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => downloadParentReportPng({ ...report, schoolName, teacherNote: note })}
          >
            <Icon name="download" size={17} /> Tải ảnh PNG gửi phụ huynh
          </button>
        </div>
      </div>
    </div>
  )
}
