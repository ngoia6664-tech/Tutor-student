import { useState } from 'react'
import { createPortal } from 'react-dom'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import type { ClassGroup, OverviewData, SharedVersionNotice, Student } from '../../lib/teacherData'
import { needsSupport, NEEDS_SUPPORT_THRESHOLD } from '../../lib/teacherData'
import VersionChoiceDialog, { type ChooseVersion } from '../components/VersionChoiceDialog'
import { WaitNote, WaitRows } from '../components/Waiting'
import { DevLockBox, GRADING_PATH, LoadRetry, useDataMode } from '../components/DataMode'

function getClassPillTone(className: string) {
  if (className.includes('12')) return 'class-pill is-c12'
  if (className.includes('8B')) return 'class-pill is-c8b'
  return 'class-pill is-c8a'
}

export default function OverviewPage({
  students,
  classes,
  overview,
  overviewState,
  pendingCount = overview.pendingCount,
  gradingUnavailable = false,
  onNavigate,
  onOpenReport = () => onNavigate('reports'),
  onToast,
  onRetry,
  onTrackAssignment,
  refreshing = false,
  onRefresh = onRetry,
  rosterState,
  reportsLoading = false,
  versionsLoading = false,
  onChooseVersion = async () => {},
  headerSlot = null,
}: {
  students: Student[]
  classes: ClassGroup[]
  overview: OverviewData
  /** Số liệu Trang chủ chưa về / hỏng: overview khi đó chỉ là khung trống */
  overviewState?: 'loading' | 'error'
  pendingCount?: number | null
  gradingUnavailable?: boolean
  onNavigate: (tab: string) => void
  onOpenReport?: (key: string) => void
  onToast: (msg: string) => void
  onRetry: () => void
  onTrackAssignment: (id: string) => void
  refreshing?: boolean
  /** Nút Làm mới: đọc lại mọi phần; onRetry chỉ đọc lại các phần đang hỏng */
  onRefresh?: () => void
  /** Danh sách học sinh tải riêng: đang tải / lỗi thì nói, đừng để như không có em nào cần kèm */
  rosterState?: 'loading' | 'error'
  reportsLoading?: boolean
  versionsLoading?: boolean
  onChooseVersion?: ChooseVersion
  headerSlot?: HTMLElement | null
}) {
  // 1. Chỉ số thực tế: Bài chờ chấm (AL-07)
  const { real, blockWrite } = useDataMode()

  // 2. Chỉ số thực tế: Báo lỗi câu hỏi chưa xử lý từ học sinh (AL-07)
  const questionReports = overview.questionReports
  const openReports = questionReports?.filter((r) => r.status === 'open') ?? []

  // 3. Chỉ số thực tế: Bài Kho chung có bản mới cần quyết định (AL-07)
  const { versionNotices } = overview
  const completed = pendingCount === 0 && questionReports !== null && openReports.length === 0
    && versionNotices !== null && versionNotices.length === 0
  const [activeVersion, setActiveVersion] = useState<SharedVersionNotice | null>(null)

  const waiting = overviewState === 'loading'
  const tasksWaiting = waiting || rosterState === 'loading' || (questionReports === null && reportsLoading)
  const noProgress = overviewState === 'error' || overview.pendingCount === null

  const decliningStudents = students.filter(needsSupport)

  // 5. Tiến độ nộp bài & hạn nộp (AL-07: Sắp hạn <= 3 ngày và quá hạn) + 6. Ca dạy hôm nay: lấy qua cổng teacherData
  const homeworkList = overview.homework
  const slotsToday = overview.slotsToday

  // Modal giao bài nhanh từ Trang chủ
  const [quickOpen, setQuickOpen] = useState(false)
  const [qMaterial, setQMaterial] = useState('Bài tập: Sóng dừng & Giao thoa')
  const [qClass, setQClass] = useState(classes[0]?.name || 'Lớp 8A')
  const [qDue, setQDue] = useState('2026-11-20')

  const selectedQuickClass = classes.find((c) => c.name === qClass)
  const isQuickClassEmpty = Boolean(selectedQuickClass && selectedQuickClass.studentCount === 0)

  function submitQuickAssign(e: React.FormEvent) {
    e.preventDefault()
    if (isQuickClassEmpty) return
    setQuickOpen(false)
    if (blockWrite()) return
    onToast(`Đã giao "${qMaterial}" cho ${qClass}.`)
  }

  const headerContent = (
    <>
          <h1 className="ov-header-title">
            Trang chủ {waiting ? <small className="wait-date" aria-hidden="true">· Thứ Năm, 00/00/0000{real && ' · Cập nhật lúc 00:00'}</small>
              : overview.todayLabel && <small>· {overview.todayLabel}</small>}
            {real && overview.loadedAt && <small> · Cập nhật lúc {new Date(overview.loadedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</small>}
          </h1>
          <div className="row-gap compact-tb-actions">
            {real && <button type="button" className="btn-secondary btn-sm" disabled={refreshing} onClick={onRefresh}>
              {refreshing ? 'Đang làm mới…' : 'Làm mới'}
            </button>}
            <button type="button" className="btn-secondary btn-sm" onClick={() => blockWrite() || setQuickOpen(true)}>
              <Icon name="assign" size={15} /> Giao bài
            </button>
            {gradingUnavailable ? (
              <a className="btn-primary btn-sm" href={GRADING_PATH} target="_top">Không tải được · Mở Chấm bài ở giao diện cũ</a>
            ) : (
              <button type="button" className="btn-primary btn-sm" onClick={() => onNavigate('grading')}>
                <Icon name="check" size={15} /> Chấm bài ({pendingCount ?? '—'})
              </button>
            )}
          </div>
    </>
  )

  return (
    <div className="page-block ov-page-wrap">
      {/* Thanh đầu trang chung: tiêu đề + 2 nút nằm ngay trên header, không lặp số ở thẻ riêng */}
      {/* Có ô trên thanh đầu trang thì đặt vào đó; không có (trang dựng riêng) thì hiện ngay đầu trang */}
      {headerSlot ? createPortal(headerContent, headerSlot) : <div className="ov-header-slot">{headerContent}</div>}

      {/* 3 CARD LỚN NGHIỆP VỤ SƯ PHẠM */}
      <div className="overview-3col-board">
        {/* CARD 1: Lịch dạy hôm nay */}
        <section className="panel ov-col-panel">
          <div className="panel-head ov-card-head">
            <h3>
              <Icon name="calendar" size={17} /> Lịch dạy hôm nay
            </h3>
            {slotsToday && <button
              type="button"
              className="btn-link ov-link-compact"
              onClick={() => onNavigate('schedule')}
              title="Xem đầy đủ lịch giảng dạy trong tuần"
            >
              Xem lịch dạy →
            </button>}
          </div>

          <div className="stack-col ov-slot-list">
            {waiting ? <WaitRows rows={3} tall /> : overviewState === 'error' ? <LoadRetry label="Lịch dạy" onRetry={onRetry} />
              : !slotsToday && <DevLockBox badge="Sắp có" note="Lịch dạy chưa có dữ liệu thật (cần bảng lịch dạy theo nhóm)." />}
            {slotsToday?.map((sl) => {
              const isDone = sl.status === 'done'
              const isNext = sl.status === 'upcoming'
              return (
                <div
                  key={sl.id}
                  className={`list-action-row ov-schedule-row ${isNext ? 'is-next' : ''} ${isDone ? 'is-past' : ''}`}
                >
                  <div className="ov-schedule-body">
                    <div className="ov-schedule-top">
                      <strong className="ov-slot-time">{sl.time}</strong>
                      <span className={getClassPillTone(sl.className)}>{sl.className}</span>
                      <span className="ov-room-chip">
                        <Icon name="mapPin" size={12} />
                        {sl.room}
                      </span>
                      <span className={`ov-status-pill ${sl.badgeClass}`}>{sl.badge}</span>
                    </div>

                    <div className="ov-topic-text">{sl.topic}</div>

                    <div className="ov-slot-meta-bar">
                      <span className="ov-slot-size">Sĩ số: {sl.studentsCount} học sinh</span>
                      <button
                        type="button"
                        className="ov-slot-btn"
                        onClick={() => onNavigate(sl.actionTab)}
                        title={`Mở ${sl.actionLabel.toLowerCase()} cho ${sl.className}`}
                      >
                        <Icon name={sl.actionTab === 'library' ? 'book' : 'chart'} size={12} />
                        <span>{sl.actionLabel}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="ov-card-footer">
            <Icon name="clock" size={13} />
            {waiting ? <WaitNote /> : <span>{slotsToday ? overview.slotsFooter : 'Lịch dạy: đang phát triển'}</span>}
          </div>
        </section>

        {/* CARD 2: Việc cần xử lý khẩn thiết (AL-07: Báo lỗi câu, Bản mới cần quyết định, Chấm bài) */}
        <section className="panel ov-col-panel">
          <div className="panel-head ov-card-head">
            <h3>
              <Icon name="assign" size={17} /> Việc cần xử lý khẩn thiết
            </h3>
          </div>

          <div className="stack-col ov-task-list">
            {/* Việc 1: Chấm bài nộp */}
            {pendingCount === null && waiting ? <WaitRows /> : pendingCount === null ? <LoadRetry label="Chờ chấm" onRetry={onRetry} /> : <button
              type="button"
              className="list-action-row ov-task-row"
              onClick={() => onNavigate('grading')}
              title="Chấm các bài nộp đang chờ"
            >
              <span className="ov-task-pill-badge is-warn">{pendingCount}</span>
              <div className="ov-task-text-col">
                <strong>Chấm bài kiểm tra & Tự luyện</strong>
                <small className="muted">{pendingCount} bài nộp {real ? 'bạn phụ trách chấm' : 'cần hoàn tất điểm số'}</small>
              </div>
              <Icon name="chevronRight" size={15} />
            </button>}

            {/* Việc 2: Báo lỗi câu hỏi từ học sinh: mỗi báo lỗi một dòng, khớp số trên thanh bên */}
            {questionReports === null && (reportsLoading ? <WaitRows />
              : <LoadRetry label="Báo lỗi đề" onRetry={onRetry} />)}
            {openReports.map((rep) => (
              <div
                key={rep.id}
                className="list-action-row ov-task-row is-urgent-report"
              >
                <span className="ov-task-pill-badge">
                  !
                </span>
                <div
                  className="ov-task-text-col"
                  style={{ flex: 1 }}
                >
                  <div className="row-gap" style={{ gap: '6px', alignItems: 'center' }}>
                    <strong className="ov-urgent-title">
                      Báo lỗi câu hỏi từ {overview.reporterNames[rep.student_id] ?? rep.student_id}
                    </strong>
                    <span className="pill ov-urgent-pill">
                      CẦN XỬ LÝ
                    </span>
                  </div>
                  <small className="muted">{rep.note}</small>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-sm ov-urgent-btn"
                  onClick={() => onOpenReport(rep.id)}
                  title="Mở trang chi tiết báo lỗi đề để hiệu đính"
                >
                  Xem &amp; Sửa câu →
                </button>
              </div>
            ))}

            {/* Việc 3: Học sinh cần kèm theo điểm trung bình */}
            {rosterState === 'loading' && <WaitRows />}
            {rosterState === 'error' && <LoadRetry label="Học sinh cần kèm" onRetry={onRetry} />}
            {decliningStudents.length > 0 && (
              <button
                type="button"
                className="list-action-row ov-task-row"
                onClick={() => onNavigate('students')}
                title="Mở danh sách học sinh cần hỗ trợ"
              >
                <span className="ov-task-pill-badge is-bad">{decliningStudents.length}</span>
                <div className="ov-task-text-col">
                  <strong>Cần kèm · Điểm trung bình dưới {NEEDS_SUPPORT_THRESHOLD}</strong>
                  <small className="muted">{decliningStudents.map((s) => s.name).join(', ')} cần kèm riêng</small>
                </div>
                <Icon name="chevronRight" size={15} />
              </button>
            )}

            {/* Việc 4: Kho chung có bản mới: một dòng gọn, chọn bản trong hộp xem */}
            {versionNotices === null && !versionsLoading && <LoadRetry label="Bản mới" onRetry={onRetry} />}
            {versionNotices?.map((v) => (
              <button
                key={v.assignmentId}
                type="button"
                className="list-action-row ov-task-row"
                onClick={() => setActiveVersion(v)}
                title={v.changeNote}
              >
                <span className="ov-task-pill-badge is-mint"><Icon name="book" size={14} /></span>
                <div className="ov-task-text-col">
                  <strong>Kho chung có Bản {v.newVersion}</strong>
                  <small className="muted">{v.title}</small>
                </div>
                <Icon name="chevronRight" size={15} />
              </button>
            ))}
          </div>

          <div className="ov-card-footer">
            <Icon name="check" size={13} />
            {tasksWaiting ? <WaitNote /> : <span>{completed ? 'Đã hoàn tất các đầu việc quan trọng' : 'Bấm một dòng để xử lý'}</span>}
          </div>
        </section>

        {/* CARD 3: Tiến độ nộp bài & Hạn nộp (AL-07) */}
        <section className="panel ov-col-panel">
          <div className="panel-head ov-card-head">
            <h3>
              <Icon name="chart" size={17} /> Tiến độ nộp bài & Hạn nộp
            </h3>
            <button type="button" className="btn-link ov-link-compact" onClick={() => onNavigate('students')} title="Xem chi tiết sổ điểm từng lớp">
              Xem sổ điểm →
            </button>
          </div>

          <div className="stack-col ov-progress-list">
            {waiting ? <WaitRows rows={3} tall /> : noProgress && <LoadRetry label="Tiến độ nộp bài" onRetry={onRetry} />}
            {real && !waiting && !noProgress && homeworkList.length === 0 && (
              <p className="muted small">Không có bài nào hạn trong 7 ngày qua hoặc 3 ngày tới.</p>
            )}
            {homeworkList.map((hw) => (
              <div key={hw.id} className="ov-hw-card">
                <div className="ov-hw-head">
                  <div className="row-gap" style={{ gap: '6px' }}>
                    <span className={getClassPillTone(hw.className)}>{hw.className}</span>
                    <span className="ov-hw-assignment-name">{hw.assignment}</span>
                  </div>
                  <span className="ov-hw-stat">
                    <strong>
                      {hw.submitted}/{hw.total}
                    </strong>{' '}
                    em ({hw.pct}%)
                  </span>
                </div>

                <div className="track ov-hw-track">
                  <div
                    className="fill-green"
                    style={{
                      width: `${hw.pct}%`,
                      background: hw.pct === 100 ? 'var(--green)' : 'var(--mint-dark, #0d9488)',
                    }}
                  />
                </div>

                <div className="ov-hw-bottom-row">
                  <span className="ov-hw-missing">
                    {hw.isOverdue ? (
                      <span className="txt-red">⚠️ Quá hạn · Còn {hw.missingCount} em chưa nộp</span>
                    ) : hw.missingCount === 0 ? (
                      <span className="txt-green">✓ {hw.submitted}/{hw.total} em được giao đã nộp</span>
                    ) : (
                      <span>Hạn {hw.dueDate} (còn {hw.daysLeft} ngày) · {hw.missingCount} em chưa nộp</span>
                    )}
                  </span>
                  <button type="button" className="ov-remind-btn" onClick={() => onTrackAssignment(hw.id)}>Ai chưa nộp</button>
                </div>
              </div>
            ))}
          </div>

          <div className="ov-card-footer">
            <Icon name="trendingUp" size={13} />
            {waiting ? <WaitNote /> : <span>{overview.homeworkFooter}</span>}
          </div>
        </section>
      </div>

      {activeVersion && <VersionChoiceDialog notice={activeVersion} onChoose={onChooseVersion} onClose={() => setActiveVersion(null)} />}

      {/* Modal Giao bài nhanh */}
      {quickOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setQuickOpen(false)}
        >
          <form className="modal-card modal-sm" onSubmit={submitQuickAssign}>
            <div className="modal-head">
              <div>
                <h2>Giao bài nhanh</h2>
                <p className="muted">Chọn tài liệu từ kho và lớp nhận bài.</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setQuickOpen(false)}>
                <Icon name="close" />
              </button>
            </div>
            <div className="field">
              <span>Bài giảng / Bài tập</span>
              <CustomSelect
                value={qMaterial}
                onChange={setQMaterial}
                options={[
                  { value: 'Bài tập: Sóng dừng & Giao thoa', label: 'Bài tập: Sóng dừng & Giao thoa' },
                  { value: 'Kiểm tra 15 phút: Phương trình bậc hai', label: 'Kiểm tra 15 phút: Phương trình bậc hai' },
                  { value: 'Đề thi thử THPT Quốc gia số 02', label: 'Đề thi thử THPT Quốc gia số 02' },
                ]}
              />
            </div>
            <div className="field">
              <span>Giao cho lớp</span>
              <CustomSelect
                value={qClass}
                onChange={setQClass}
                searchable
                options={classes.map((c) => ({ value: c.name, label: c.name, meta: `${c.studentCount} HS` }))}
              />
            </div>
            {isQuickClassEmpty && (
              <p id="quick-empty-group-note" className="pill is-warn" role="status">
                Lớp chưa có học sinh — chọn lớp khác hoặc thêm học sinh trước
              </p>
            )}
            <label className="field">
              <span>Hạn nộp</span>
              <input type="date" value={qDue} onChange={(e) => setQDue(e.target.value)} />
            </label>
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setQuickOpen(false)}>
                Hủy
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={isQuickClassEmpty}
                aria-describedby={isQuickClassEmpty ? 'quick-empty-group-note' : undefined}
                title={isQuickClassEmpty ? 'Lớp chưa có học sinh — chọn lớp khác hoặc thêm học sinh trước' : undefined}
              >
                <Icon name="send" size={16} /> Giao bài
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
