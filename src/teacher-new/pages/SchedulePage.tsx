import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import { SCHEDULE_WEEKS, TEACHING_SCHEDULE, type ScheduleSlot } from '../data/mockData'

const ROW1_DAYS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5']
const ROW2_DAYS = ['Thứ 6', 'Thứ 7', 'Chủ nhật']
const ALL_DAYS = [...ROW1_DAYS, ...ROW2_DAYS]

const STATUS_CYCLE: ScheduleSlot['status'][] = ['Đã dạy', 'Hôm nay', 'Sắp tới']

const CLASS_STUDENT_COUNTS: Record<string, number> = {
  'Lớp 12A1': 44,
  'Lớp 8A': 42,
  'Lớp 8B': 18,
}

const PAGE_SIZE = 2 // Mỗi card ngày hiển thị cố định 2 ca, tránh kéo dài thẻ

// Chuyển chuỗi giờ "18:30 – 20:00" thành phút trong ngày
function parseTimeRange(timeStr: string): { start: number; end: number } | null {
  const clean = timeStr.replace(/\s+/g, '').replace(/–/g, '-')
  const parts = clean.split('-')
  if (parts.length !== 2) return null

  function toMin(t: string): number {
    const [h, m] = t.replace('h', ':').split(':').map((x) => Number(x) || 0)
    return h * 60 + m
  }

  const start = toMin(parts[0])
  const end = toMin(parts[1])
  if (start >= end || Number.isNaN(start) || Number.isNaN(end)) return null
  return { start, end }
}

function formatMinutes(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

interface ConflictResult {
  hasConflict: boolean
  overlapMsg: string
  shortOverlapMsg: string
  conflictingSlot?: ScheduleSlot
  sameRoom: boolean
}

// Kiểm tra trùng giờ giữa 1 ca và các ca khác trong cùng ngày
function checkConflict(
  slot: { id?: string; day: string; time: string; room?: string; className?: string },
  slotsInDay: ScheduleSlot[]
): ConflictResult {
  const currentRange = parseTimeRange(slot.time)
  if (!currentRange) {
    return { hasConflict: false, overlapMsg: '', shortOverlapMsg: '', sameRoom: false }
  }

  for (const other of slotsInDay) {
    if (slot.id && other.id === slot.id) continue
    if (other.day !== slot.day) continue

    const otherRange = parseTimeRange(other.time)
    if (!otherRange) continue

    const overlapStart = Math.max(currentRange.start, otherRange.start)
    const overlapEnd = Math.min(currentRange.end, otherRange.end)

    if (overlapStart < overlapEnd) {
      const sameRoom =
        !!slot.room &&
        !!other.room &&
        slot.room.trim().toLowerCase() === other.room.trim().toLowerCase()
      const overlapDuration = overlapEnd - overlapStart
      const overlapText = `${formatMinutes(overlapStart)} – ${formatMinutes(overlapEnd)} (${overlapDuration} phút)`

      const shortOverlapMsg = `Trùng ${overlapDuration}p với ${other.className}`
      const overlapMsg = sameRoom
        ? `Trùng ${overlapText} & cùng ${slot.room} với ${other.className}`
        : `Trùng giờ ${overlapText} với ca dạy ${other.className}`

      return {
        hasConflict: true,
        overlapMsg,
        shortOverlapMsg,
        conflictingSlot: other,
        sameRoom,
      }
    }
  }

  return { hasConflict: false, overlapMsg: '', shortOverlapMsg: '', sameRoom: false }
}

export default function SchedulePage({
  onToast,
  onGoAssign,
}: {
  onToast: (msg: string) => void
  onGoAssign: (info?: { className?: string; topic?: string }) => void
}) {
  const [slots, setSlots] = useState<ScheduleSlot[]>(TEACHING_SCHEDULE)
  const [weekIdx, setWeekIdx] = useState(1) // offset 0 (Tuần 09 – 15 tháng 11, 2026)

  // Phân trang mini cho từng ngày (mỗi ngày hiển thị 2 ca)
  const [dayPages, setDayPages] = useState<Record<string, number>>({})

  // 1. Modal Xem chi tiết ca dạy (khi bấm vào thẻ thu gọn)
  const [detailSlot, setDetailSlot] = useState<ScheduleSlot | null>(null)

  // 2. Modal Thêm / Chỉnh sửa ca dạy
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null)
  const [formDay, setFormDay] = useState('Thứ 4')
  const [formTime, setFormTime] = useState('19:30 – 21:00')
  const [formClass, setFormClass] = useState('Lớp 8A')
  const [formRoom, setFormRoom] = useState('Phòng P102')
  const [formTopic, setFormTopic] = useState('')
  const [formStatus, setFormStatus] = useState<ScheduleSlot['status']>('Sắp tới')
  const [formDate, setFormDate] = useState('2026-11-11')

  const todayIso = new Date().toISOString().split('T')[0] // Chặn ngày quá khứ

  const activeWeek = SCHEDULE_WEEKS[weekIdx] || SCHEDULE_WEEKS[1]
  const weekSlots = useMemo(
    () => slots.filter((s) => s.weekOffset === activeWeek.offset),
    [slots, activeWeek.offset]
  )

  // Kiểm tra xung đột thời gian thực trong modal chỉnh sửa / thêm
  const liveFormConflict = useMemo(() => {
    return checkConflict(
      {
        id: editingSlotId || undefined,
        day: formDay,
        time: formTime,
        room: formRoom,
        className: formClass,
      },
      weekSlots
    )
  }, [editingSlotId, formDay, formTime, formRoom, formClass, weekSlots])

  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setHeaderSlot(document.getElementById('page-header-slot')))

  function toggleStatus(id: string) {
    setSlots((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s
        const nextIdx = (STATUS_CYCLE.indexOf(s.status) + 1) % STATUS_CYCLE.length
        const updated = { ...s, status: STATUS_CYCLE[nextIdx] }
        if (detailSlot && detailSlot.id === id) setDetailSlot(updated)
        return updated
      })
    )
  }

  function openAddModal(dayPref?: string) {
    setDetailSlot(null)
    setEditingSlotId(null)
    setFormDay(dayPref || 'Thứ 4')
    setFormTime('18:30 – 20:00')
    setFormClass('Lớp 8A')
    setFormRoom('Phòng P102')
    setFormTopic('')
    setFormStatus('Sắp tới')
    setFormDate(todayIso)
    setEditModalOpen(true)
  }

  function openEditModal(slot: ScheduleSlot) {
    setDetailSlot(null)
    setEditingSlotId(slot.id)
    setFormDay(slot.day)
    setFormTime(slot.time)
    setFormClass(slot.className)
    setFormRoom(slot.room)
    setFormTopic(slot.topic)
    setFormStatus(slot.status)
    setEditModalOpen(true)
  }

  function deleteSlot(id: string) {
    const target = slots.find((s) => s.id === id)
    setSlots((prev) => prev.filter((s) => s.id !== id))
    setDetailSlot(null)
    onToast(`Đã xóa ca dạy "${target?.topic || 'Buổi dạy'}" (${target?.day}, ${target?.className}).`)
  }

  function handleSubmitSlot(e: React.FormEvent) {
    e.preventDefault()
    const cleanTopic = formTopic.trim()
    if (!cleanTopic) return

    if (editingSlotId) {
      setSlots((prev) =>
        prev.map((s) =>
          s.id === editingSlotId
            ? {
                ...s,
                day: formDay,
                date: dateOfDay(formDay),
                time: formTime.trim(),
                className: formClass,
                topic: cleanTopic,
                room: formRoom.trim(),
                status: formStatus,
              }
            : s
        )
      )
      onToast(`Đã cập nhật ca dạy "${cleanTopic}" (${formDay}, ${formClass}).`)
    } else {
      const created: ScheduleSlot = {
        id: `sc-custom-${Date.now()}`,
        day: formDay,
        date: dateOfDay(formDay),
        weekOffset: activeWeek.offset,
        time: formTime.trim() || '18:30 – 20:00',
        className: formClass,
        topic: cleanTopic,
        room: formRoom.trim() || 'Phòng P102',
        status: formStatus,
      }
      setSlots((prev) => [...prev, created])
      onToast(`Đã thêm buổi dạy "${created.topic}" (${created.day}, ${created.className}).`)
    }

    setEditModalOpen(false)
  }

  function handleGoAssignFromSlot(slot: ScheduleSlot) {
    onToast(`Đã thiết lập thông tin từ ca dạy ${slot.className} sang trang Giao bài.`)
    setDetailSlot(null)
    onGoAssign({ className: slot.className, topic: slot.topic })
  }

  // Ngày của một thứ trong tuần đang xem (dữ liệu mẫu: tuần offset 0 bắt đầu 09/11/2026)
  function dateOfDay(day: string) {
    return `${String(9 + activeWeek.offset * 7 + ALL_DAYS.indexOf(day)).padStart(2, '0')}/11/2026`
  }

  // Render 1 Card Ngày gọn gàng (~275px) với Phân trang mini
  function renderDayCard(day: string) {
    const daySlots = weekSlots.filter((s) => s.day === day)
    const dateLabel = daySlots[0]?.date || dateOfDay(day)
    const hasToday = daySlots.some((s) => s.status === 'Hôm nay')

    // Phân trang 2 ca / trang
    const totalSlots = daySlots.length
    const totalPages = Math.ceil(totalSlots / PAGE_SIZE) || 1
    const currentPage = Math.min(dayPages[day] || 0, totalPages - 1)
    const pagedSlots = daySlots.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

    return (
      <section key={day} className={`panel schedule-day-card ${hasToday ? 'is-today' : ''}`}>
        <div className="sc-day-head">
          <div className="row-gap" style={{ gap: '6px' }}>
            <h3>{day}</h3>
            {totalSlots > 0 && (
              <span className="sc-day-count-badge" title={`${totalSlots} ca dạy trong ngày`}>
                {totalSlots} ca
              </span>
            )}
            {totalPages > 1 && (
              <div className="sc-head-pager-group" title={`Chuyển trang ca dạy cho ${day}`}>
                <button
                  type="button"
                  className="sc-head-page-btn"
                  disabled={currentPage <= 0}
                  onClick={(e) => {
                    e.stopPropagation()
                    setDayPages((prev) => ({ ...prev, [day]: Math.max(0, currentPage - 1) }))
                  }}
                  title="Xem các ca trước"
                  aria-label="Xem ca trước"
                >
                  <Icon name="chevronLeft" size={10} />
                </button>
                <span className="sc-head-page-text">
                  {currentPage + 1}/{totalPages}
                </span>
                <button
                  type="button"
                  className="sc-head-page-btn"
                  disabled={currentPage >= totalPages - 1}
                  onClick={(e) => {
                    e.stopPropagation()
                    setDayPages((prev) => ({
                      ...prev,
                      [day]: Math.min(totalPages - 1, currentPage + 1),
                    }))
                  }}
                  title="Xem các ca tiếp theo"
                  aria-label="Xem ca tiếp theo"
                >
                  <Icon name="chevronRight" size={10} />
                </button>
              </div>
            )}
          </div>

          <div className="row-gap" style={{ gap: '4px' }}>
            <span className="muted small">{dateLabel}</span>
            <button
              type="button"
              className="icon-btn icon-btn-xs"
              onClick={() => openAddModal(day)}
              title={`Thêm ca dạy cho ${day}`}
              aria-label={`Thêm ca dạy cho ${day}`}
            >
              <Icon name="plus" size={12} />
            </button>
          </div>
        </div>

        {totalSlots === 0 ? (
          <div className="sc-empty-day">
            <p className="muted small">Không có ca dạy.</p>
            <button
              type="button"
              className="btn-secondary btn-sm motion-press"
              onClick={() => openAddModal(day)}
            >
              <Icon name="plus" size={12} /> Thêm ca
            </button>
          </div>
        ) : (
          <>
            <div className="sc-slots-page-body">
              {pagedSlots.map((s) => {
                const conflict = checkConflict(s, daySlots)
                const studentCount = CLASS_STUDENT_COUNTS[s.className] || 40

                return (
                  <div
                    key={s.id}
                    className={`sc-slot-compact ${conflict.hasConflict ? 'is-conflict' : ''}`}
                    onClick={() => setDetailSlot(s)}
                    title="Bấm để xem chi tiết ca dạy & giao bài tập"
                  >
                    {/* Dòng 1: Giờ học + Trạng thái */}
                    <div className="sc-compact-row-top">
                      <div className="sc-compact-time">
                        <Icon name="clock" size={12} />
                        <strong>{s.time}</strong>
                      </div>
                      <span
                        className={`pill sc-mini-status ${
                          s.status === 'Đã dạy'
                            ? 'is-ok'
                            : s.status === 'Hôm nay'
                            ? 'is-blue'
                            : 'is-warn'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>

                    {/* Cảnh báo xung đột nếu có */}
                    {conflict.hasConflict && (
                      <div className="sc-compact-conflict-pill" title={conflict.overlapMsg}>
                        <span>⚠️</span>
                        <span>{conflict.shortOverlapMsg}</span>
                      </div>
                    )}

                    {/* Dòng 2: Lớp học + Sĩ số + Phòng */}
                    <div className="sc-compact-row-meta">
                      <span className="sc-compact-class">
                        <strong>{s.className}</strong>
                        <span className="sc-student-count-chip">👥 {studentCount}</span>
                      </span>
                      <span className="sc-compact-room muted" title={s.room}>
                        <Icon name="door" size={11} />
                        <span>{s.room}</span>
                      </span>
                    </div>

                    {/* Dòng 3: Tên bài dạy (thu gọn 1 dòng với tooltip) */}
                    <div className="sc-compact-topic" title={s.topic}>
                      {s.topic}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </section>
    )
  }

  return (
    <div className="page-block">
      {headerSlot && createPortal(
        <>
          <h1 className="page-header-title">Lịch dạy</h1>
          <div className="schedule-week-nav" aria-label="Điều hướng tuần">
            <button
              type="button"
              className="icon-btn"
              disabled={weekIdx <= 0}
              onClick={() => setWeekIdx((i) => Math.max(0, i - 1))}
              aria-label="Tuần trước"
              title="Tuần trước"
            >
              <Icon name="chevronLeft" size={16} />
            </button>
            <CustomSelect
              value={String(weekIdx)}
              onChange={(v) => setWeekIdx(Number(v))}
              className="schedule-week-select"
              ariaLabel="Chọn tuần"
              options={SCHEDULE_WEEKS.map((w, i) => ({ value: String(i), label: w.label }))}
            />
            <button
              type="button"
              className="icon-btn"
              disabled={weekIdx >= SCHEDULE_WEEKS.length - 1}
              onClick={() => setWeekIdx((i) => Math.min(SCHEDULE_WEEKS.length - 1, i + 1))}
              aria-label="Tuần sau"
              title="Tuần sau"
            >
              <Icon name="chevronRight" size={16} />
            </button>
          </div>
          <button type="button" className="btn-primary btn-sm motion-press" aria-label="Thêm buổi dạy" onClick={() => openAddModal()}>
            <Icon name="plus" size={14} /> <span className="slim-hide">Thêm buổi dạy</span><span className="slim-only">Thêm</span>
          </button>
        </>,
        headerSlot,
      )}

      {/* BỐ CỤC 2 DÒNG VỪA VẶN MÀN HÌNH: DÒNG 1 (4 CỘT) + DÒNG 2 (3 CỘT DÀN ĐỀU) */}
      <div className="schedule-two-rows-wrap">
        {/* DÒNG 1: THỨ 2, THỨ 3, THỨ 4, THỨ 5 (4 CỘT) */}
        <div className="schedule-row-4cols">
          {ROW1_DAYS.map((day) => renderDayCard(day))}
        </div>

        {/* DÒNG 2: THỨ 6, THỨ 7, CHỦ NHẬT (3 CỘT DÀN ĐỀU) */}
        <div className="schedule-row-3cols">
          {ROW2_DAYS.map((day) => renderDayCard(day))}
        </div>
      </div>

      {/* 1. MODAL XEM CHI TIẾT CA DẠY (Bấm vào thẻ thu gọn mở ra) */}
      {detailSlot && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setDetailSlot(null)}
        >
          <div className="modal-card modal-sm sc-detail-modal">
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '10px' }}>
                <span className="title-badge compact-badge">
                  <Icon name="calendar" size={18} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: '16.5px' }}>
                    Chi tiết ca dạy — {detailSlot.className}
                  </h2>
                  <span className="small muted">
                    {detailSlot.day}, {detailSlot.date} · {detailSlot.time}
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDetailSlot(null)}
                aria-label="Đóng"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="modal-body sc-detail-body">
              {/* Cảnh báo xung đột nếu có */}
              {(() => {
                const conflict = checkConflict(
                  detailSlot,
                  weekSlots.filter((x) => x.day === detailSlot.day)
                )
                if (!conflict.hasConflict) return null
                return (
                  <div className="sc-modal-conflict-alert">
                    <span style={{ fontSize: '18px' }}>⚠️</span>
                    <div>
                      <strong style={{ fontSize: '13px' }}>Phát hiện xung đột lịch dạy!</strong>
                      <p style={{ margin: '3px 0 0', fontSize: '12.5px', lineHeight: 1.4 }}>
                        {conflict.overlapMsg}
                      </p>
                    </div>
                  </div>
                )
              })()}

              {/* Thông tin phòng học & sĩ số */}
              <div className="sc-detail-meta-grid">
                <div className="sc-meta-box">
                  <small className="muted font-bold">LỚP HỌC &amp; SĨ SỐ</small>
                  <div className="row-gap" style={{ gap: '6px', marginTop: '4px' }}>
                    <strong>{detailSlot.className}</strong>
                    <span className="sc-student-count-chip">
                      👥 {CLASS_STUDENT_COUNTS[detailSlot.className] || 40} học sinh
                    </span>
                  </div>
                </div>

                <div className="sc-meta-box">
                  <small className="muted font-bold">ĐỊA ĐIỂM / PHÒNG</small>
                  <div className="row-gap" style={{ gap: '6px', marginTop: '4px' }}>
                    <Icon name="door" size={14} className="muted" />
                    <strong>{detailSlot.room}</strong>
                  </div>
                </div>
              </div>

              {/* Khung bài học nổi bật */}
              <div className="sc-detail-topic-box">
                <small className="muted font-bold" style={{ display: 'block', marginBottom: '6px' }}>
                  NỘI DUNG / CHUYÊN ĐỀ BÀI DẠY:
                </small>
                <p className="sc-detail-topic-title">{detailSlot.topic}</p>
              </div>

              {/* Trạng thái ca dạy với nút xoay vòng nhanh */}
              <div className="sc-detail-status-row">
                <span className="small muted font-bold">Trạng thái buổi dạy:</span>
                <button
                  type="button"
                  className={`pill sc-status-btn motion-press ${
                    detailSlot.status === 'Đã dạy'
                      ? 'is-ok'
                      : detailSlot.status === 'Hôm nay'
                      ? 'is-blue'
                      : 'is-warn'
                  }`}
                  onClick={() => toggleStatus(detailSlot.id)}
                  title="Bấm để xoay vòng trạng thái: Đã dạy ↔ Hôm nay ↔ Sắp tới"
                >
                  {detailSlot.status === 'Đã dạy' && '✓ Đã dạy'}
                  {detailSlot.status === 'Hôm nay' && (
                    <>
                      <Icon name="calendar" size={12} /> Hôm nay
                    </>
                  )}
                  {detailSlot.status === 'Sắp tới' && (
                    <>
                      <Icon name="clock" size={12} /> Sắp tới
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* CHÂN MODAL: CỤM HÀNH ĐỘNG RÕ RÀNG */}
            <div className="modal-foot sc-detail-footer">
              <div className="row-gap" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  style={{ color: '#dc2626' }}
                  onClick={() => deleteSlot(detailSlot.id)}
                >
                  <Icon name="trash" size={13} /> Xóa ca
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => openEditModal(detailSlot)}
                >
                  <Icon name="edit" size={13} /> Sửa ca dạy
                </button>
              </div>

              <button
                type="button"
                className="btn-primary motion-press"
                onClick={() => handleGoAssignFromSlot(detailSlot)}
              >
                <Icon name="assign" size={15} /> Giao bài buổi này ➔
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. MODAL THÊM / CHỈNH SỬA CA DẠY */}
      {editModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setEditModalOpen(false)}
        >
          <form className="modal-card modal-sm" onSubmit={handleSubmitSlot}>
            <div className="modal-head">
              <div>
                <h2>{editingSlotId ? 'Chỉnh sửa ca dạy' : 'Thêm buổi dạy mới'}</h2>
                <p className="muted">
                  {editingSlotId
                    ? 'Điều chỉnh khung giờ hoặc phòng học để giải quyết xung đột.'
                    : `Bổ sung tiết dạy vào ${activeWeek.label}.`}
                </p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setEditModalOpen(false)}>
                <Icon name="close" />
              </button>
            </div>

            {/* Cảnh báo xung đột thời gian thực */}
            {liveFormConflict.hasConflict && (
              <div className="sc-modal-conflict-alert">
                <span style={{ fontSize: '15px' }}>⚠️</span>
                <div>
                  <strong>Phát hiện xung đột lịch dạy!</strong>
                  <p style={{ margin: '2px 0 0', fontSize: '12px' }}>
                    {liveFormConflict.overlapMsg}
                  </p>
                </div>
              </div>
            )}

            <div className="report-form-grid">
              <div className="field">
                <span>Ngày trong tuần *</span>
                <CustomSelect
                  value={formDay}
                  onChange={setFormDay}
                  options={ALL_DAYS.map((d) => ({ value: d, label: d }))}
                />
              </div>

              <label className="field">
                <span>Khung giờ học *</span>
                <input
                  required
                  value={formTime}
                  onChange={(e) => setFormTime(e.target.value)}
                  placeholder="18:30 – 20:00"
                />
              </label>

              <div className="field">
                <span>Lớp học *</span>
                <CustomSelect
                  value={formClass}
                  onChange={setFormClass}
                  options={[
                    { value: 'Lớp 12A1', label: 'Lớp 12A1 (44 em)' },
                    { value: 'Lớp 8A', label: 'Lớp 8A (42 em)' },
                    { value: 'Lớp 8B', label: 'Lớp 8B (18 em)' },
                  ]}
                />
              </div>

              <label className="field">
                <span>Phòng học / Hình thức *</span>
                <input
                  required
                  value={formRoom}
                  onChange={(e) => setFormRoom(e.target.value)}
                  placeholder="Phòng P102 hoặc Trực tuyến"
                />
              </label>
            </div>

            <div className="field" style={{ margin: '4px 0 10px' }}>
              <div className="row-gap" style={{ gap: '6px', flexWrap: 'wrap' }}>
                <span className="small muted">Gợi ý phòng:</span>
                {['Phòng P102', 'Phòng P201', 'Phòng P301', 'Trực tuyến (Meet)'].map((rm, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="pill is-neutral"
                    style={{ fontSize: '11px', cursor: 'pointer' }}
                    onClick={() => setFormRoom(rm)}
                  >
                    {rm}
                  </button>
                ))}
              </div>
            </div>

            {!editingSlotId && (
              <label className="field">
                <span>Ngày dạy (Chỉ chọn từ hôm nay trở đi) *</span>
                <input
                  type="date"
                  required
                  min={todayIso}
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                />
              </label>
            )}

            <div className="field">
              <span>Nội dung bài học / Chủ đề (chọn từ cây hoặc gõ tự do) *</span>
              <input
                required
                value={formTopic}
                onChange={(e) => setFormTopic(e.target.value)}
                placeholder="Ví dụ: Giao thoa ánh sáng & Luyện đề 18-4-6"
              />
              <div className="row-gap" style={{ gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                {[
                  'Phương trình bậc hai & Định lý Vi-ét',
                  'Giao thoa ánh sáng & Sóng',
                  'Áp suất. Áp suất chất lỏng',
                  'Khảo sát hàm số & Cực trị',
                ].map((top, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="pill is-neutral"
                    style={{ fontSize: '11px', cursor: 'pointer' }}
                    onClick={() => setFormTopic(top)}
                  >
                    + {top}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>Trạng thái</span>
              <CustomSelect
                value={formStatus}
                onChange={(v) => setFormStatus(v as ScheduleSlot['status'])}
                options={[
                  { value: 'Sắp tới', label: '🕒 Sắp tới' },
                  { value: 'Hôm nay', label: '📅 Hôm nay' },
                  { value: 'Đã dạy', label: '✓ Đã dạy' },
                ]}
              />
            </div>

            <div className="modal-actions sc-edit-actions" style={{ justifyContent: 'space-between' }}>
              {editingSlotId ? (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ color: '#dc2626' }}
                  onClick={() => {
                    deleteSlot(editingSlotId)
                    setEditModalOpen(false)
                  }}
                >
                  <Icon name="trash" size={14} /> Xóa ca này
                </button>
              ) : (
                <span />
              )}

              <div className="row-gap" style={{ gap: '8px' }}>
                <button type="button" className="btn-secondary" onClick={() => setEditModalOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn-primary motion-press">
                  <Icon name={editingSlotId ? 'check' : 'plus'} size={16} />
                  <span>{editingSlotId ? 'Lưu thay đổi' : 'Thêm buổi dạy'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
