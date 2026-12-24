import { classText } from '../utils/quickSearch'
import { useEffect, useMemo, useState } from 'react'
import { gradebookColumnPage, needsSupport, type Gradebook, type GradebookAssignment, type RealTeacherData, type Student } from '../../lib/teacherData'
import { DEV_MSG, DevLock } from '../components/DataMode'
import Icon from '../components/Icon'
import ParentReportModal from '../components/ParentReportModal'
import ToolSheet, { useCompactLayout } from '../components/ToolSheet'
import { downloadExcelCsv, type ParentReportData } from '../utils/exportTools'
import { getInitials } from './StudentsPage'

interface GradebookColumn extends GradebookAssignment {
  kind: '15 phút' | '1 tiết' | 'Tự luyện' | 'Thi thử' | 'Chuyên đề'
  period?: 'jan' | 'nov' | 'all'
  isCustom?: boolean
}

// Cột bài tập theo từng nhóm (Bỏ hoàn toàn hệ số - Tính trung bình số học thuần túy)
const DEFAULT_GROUP_ASSIGNMENTS: Record<string, GradebookColumn[]> = {
  '8A': [
    { id: 'as-8a-1', short: 'BTVN PT Bậc hai', title: 'Phương trình bậc hai nâng cao', kind: 'Tự luyện', date: '27/01', period: 'jan' },
    { id: 'as-8a-2', short: '1 tiết Chương 3', title: 'Kiểm tra 1 tiết chương 3: Hệ PT & Hàm số', kind: '1 tiết', date: '25/01', period: 'jan' },
    { id: 'as-8a-3', short: 'Thi thử HK I', title: 'Đề thi thử tổng hợp học kỳ I', kind: 'Thi thử', date: '29/01', period: 'jan' },
    { id: 'as-8a-4', short: 'Định lý Vi-ét', title: 'Bài tập Định lý Vi-ét & Ứng dụng', kind: 'Tự luyện', date: '22/01', period: 'jan' },
    { id: 'as-8a-5', short: '15p Áp suất', title: 'Kiểm tra 15 phút: Áp suất chất lỏng', kind: '15 phút', date: '19/01', period: 'jan' },
    { id: 'as-8a-6', short: 'BTVN Công & Suất', title: 'Bài tự luyện: Công và Công suất', kind: 'Tự luyện', date: '15/11', period: 'nov' },
  ],
  '12A1': [
    { id: 'as-12a1-1', short: 'Thi thử THPT 02', title: 'Đề thi thử THPT Vật lí số 02 (Chất khí & Nhiệt học)', kind: 'Thi thử', date: '20/11', period: 'nov' },
    { id: 'as-12a1-2', short: '1 tiết Cực trị', title: 'Đề rèn luyện thực chiến Toán 12: Khảo sát hàm số & Cực trị', kind: '1 tiết', date: '22/11', period: 'nov' },
    { id: 'as-12a1-3', short: '15p Giao thoa', title: 'Kiểm tra 15 phút: Giao thoa ánh sáng & Sóng ánh sáng', kind: '15 phút', date: '18/11', period: 'nov' },
    { id: 'as-12a1-4', short: 'BTVN Khí lý tưởng', title: 'Chuyên đề Vật lí: Phương trình trạng thái khí lý tưởng', kind: 'Tự luyện', date: '15/11', period: 'nov' },
  ],
  '8B': [
    { id: 'as-8b-1', short: '15p Hệ PT', title: 'Hệ phương trình chứa tham số m', kind: '15 phút', date: '19/11', period: 'nov' },
    { id: 'as-8b-2', short: 'BTVN Tam giác', title: 'Hình học 8: Định lý Talet & Tam giác đồng dạng', kind: 'Tự luyện', date: '16/11', period: 'nov' },
    { id: 'as-8b-3', short: '15p Cơ năng', title: 'Vật lí 8: Cơ năng và Định luật bảo toàn cơ năng', kind: '15 phút', date: '12/11', period: 'nov' },
  ],
}

function toneOf(v: number | null | undefined) {
  if (v === null || v === undefined) return 'is-empty'
  if (v < 5.0) return 'is-low'
  if (v < 6.5) return 'is-warn'
  if (v >= 8.5) return 'is-high'
  return 'is-mid'
}

export function RealGradebookPage({ source, groupId, keyword, onToast, onTrackAssignment }: {
  source: RealTeacherData
  groupId: string
  keyword: string
  onToast: (msg: string) => void
  onTrackAssignment: (id: string) => void
}) {
  const [state, setState] = useState<{ book?: Gradebook; error?: string }>({})
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let live = true
    source.gradebook(groupId)
      .then((book) => { if (live) setState({ book }) })
      .catch((error) => {
        if (live) setState({ error: error?.message || 'Lỗi không rõ' })
      })
    return () => { live = false }
  }, [source, groupId, attempt])

  if (state.error) return (
    <div className="data-state is-error">
      <div>
        <p>Không tải được sổ điểm: {state.error}</p>
        <button type="button" onClick={() => { setState({}); setAttempt((n) => n + 1) }}>Thử lại</button>
      </div>
    </div>
  )
  if (!state.book) return <div className="data-state" role="status">Đang tải sổ điểm…</div>
  return <GradebookPage students={state.book.students} book={state.book} keyword={keyword} onToast={onToast}
    onTrackAssignment={onTrackAssignment} />
}

export default function GradebookPage({
  students,
  book,
  keyword = '',
  classFilterLocked,
  filterMode = 'all',
  kindFilter = '',
  onUpdateCell,
  onToast,
  onTrackAssignment,
}: {
  students: Student[]
  book?: Gradebook
  keyword?: string
  classFilterLocked?: string
  filterMode?: 'all' | 'top9' | 'risk'
  kindFilter?: string
  onUpdateCell?: (studentId: string, examId: string, val: number | null) => void
  onToast: (msg: string) => void
  onTrackAssignment?: (id: string) => void
}) {
  const compact = useCompactLayout()
  const [compactView, setCompactView] = useState<'students' | 'exam'>('students')
  const [activeClass] = useState(classFilterLocked || '8A')
  const [periodFilter, setPeriodFilter] = useState<'all' | 'jan' | 'nov'>('all')
  const [columnPage, setColumnPage] = useState(0)
  const [report, setReport] = useState<ParentReportData | null>(null)
  const [editingCell, setEditingCell] = useState<{ studentId: string; colId: string } | null>(null)

  // Danh sách cột bài tập động theo từng lớp (Bỏ hoàn toàn hệ số - Điểm trung bình chia đều)
  const [columnsMap, setColumnsMap] = useState<Record<string, GradebookColumn[]>>(DEFAULT_GROUP_ASSIGNMENTS)
  const [showAddColumnModal, setShowAddColumnModal] = useState(false)
  const [newColTitle, setNewColTitle] = useState('')
  const [newColShort, setNewColShort] = useState('')
  const [newColKind, setNewColKind] = useState<GradebookColumn['kind']>('15 phút')
  const [newColPeriod, setNewColPeriod] = useState<'jan' | 'nov' | 'all'>('jan')
  const [newColDate, setNewColDate] = useState('Hôm nay')

  // Lấy các cột bài đã giao của nhóm hiện tại
  const currentGroupCols = useMemo<(GradebookAssignment & Pick<GradebookColumn, 'period'>)[]>(() => {
    if (book) return book.columns
    const rawClass = (classFilterLocked || activeClass).replace('Lớp ', '')
    return columnsMap[rawClass] || columnsMap['8A'] || []
  }, [book, columnsMap, classFilterLocked, activeClass])

  const filteredExams = useMemo(() => {
    return currentGroupCols.filter((e) => {
      if (kindFilter && e.kind !== kindFilter) return false
      if (book) return true
      if (periodFilter === 'jan') return e.period === 'jan' || e.date.includes('/01')
      if (periodFilter === 'nov') return e.period === 'nov' || e.date.includes('/11')
      return true
    })
  }, [book, currentGroupCols, kindFilter, periodFilter])
  const matrixPage = gradebookColumnPage(filteredExams, columnPage)
  const matrixExams = book ? matrixPage.columns : filteredExams

  const [selectedExamId, setSelectedExamId] = useState(filteredExams[0]?.id || '')
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null)

  useEffect(() => {
    if (filteredExams.length > 0 && !filteredExams.some((e) => e.id === selectedExamId)) {
      setSelectedExamId(filteredExams[0].id)
    }
  }, [filteredExams, selectedExamId])

  // Tra cứu trạng thái và điểm của học sinh đối với cột bài tập
  function getStudentExamData(student: Student, exam: GradebookAssignment) {
    if (book) return book.cells[student.id]?.[exam.id] ?? { score: null, status: '—' as const }
    // 1. Kiểm tra điểm lưu trực tiếp
    const scoreVal = student.scores[exam.id]
    if (typeof scoreVal === 'number' && !Number.isNaN(scoreVal)) {
      return { score: scoreVal, status: 'Đã chấm' as const }
    }

    // 2. Tra cứu từ danh sách assignments của học sinh
    const matched = student.assignments?.find(
      (a) =>
        a.title.toLowerCase().includes(exam.short.toLowerCase()) ||
        exam.title.toLowerCase().includes(a.title.toLowerCase())
    )
    if (matched) {
      return { score: matched.score, status: matched.status }
    }

    // 3. Phân bố trạng thái thực tế dựa theo index/tên
    if (exam.id === 'as-8a-5' && student.id === 'HS0003') {
      return { score: null, status: 'Chờ chấm' as const }
    }
    if (exam.id === 'as-8a-6' && student.id === 'HS0003') {
      return { score: null, status: 'Quá hạn' as const }
    }
    if (exam.id.includes('as-8a-6')) {
      return { score: null, status: 'Chưa nộp' as const }
    }

    return { score: null, status: 'Chưa nộp' as const }
  }

  // Tính Điểm Trung Bình số học thuần túy (ĐTB = Tổng điểm / Số bài đã chấm)
  function calculateSimpleAvg(student: Student) {
    if (book) return Number.isFinite(student.average) ? student.average : null
    let sum = 0
    let count = 0
    for (const col of currentGroupCols) {
      const { score } = getStudentExamData(student, col)
      if (typeof score === 'number' && !Number.isNaN(score)) {
        sum += score
        count += 1
      }
    }
    return count > 0 ? Math.round((sum / count) * 100) / 100 : null
  }

  // Thêm cột bài tập mới vào sổ điểm của nhóm
  function handleAddColumn(e: React.FormEvent) {
    e.preventDefault()
    if (!newColTitle.trim()) return
    const rawClass = (classFilterLocked || activeClass).replace('Lớp ', '')
    const created: GradebookColumn = {
      id: `as-col-${Date.now()}`,
      title: newColTitle.trim(),
      short: newColShort.trim() || newColTitle.trim().slice(0, 16),
      kind: newColKind,
      date: newColDate.trim() || 'Hôm nay',
      period: newColPeriod,
      isCustom: true,
    }
    setColumnsMap((prev) => ({
      ...prev,
      [rawClass]: [created, ...(prev[rawClass] || [])],
    }))
    setShowAddColumnModal(false)
    setNewColTitle('')
    setNewColShort('')
    onToast(`Đã thêm cột bài "${created.short}" vào Sổ điểm.`)
  }

  // Lọc học sinh theo nhóm và chế độ xem
  const rows = useMemo(() => {
    const rawClass = (classFilterLocked || activeClass).replace('Lớp ', '')
    const query = keyword.trim().toLowerCase()
    return students.filter((s) => {
      if (book) {
        if (query && ![s.name, s.id].some((value) => value.toLowerCase().includes(query))) return false
      } else if (rawClass && s.className !== rawClass && s.className !== `Lớp ${rawClass}`) return false
      const avg = calculateSimpleAvg(s)
      if (filterMode === 'risk') return needsSupport({ average: avg ?? NaN })
      if (filterMode === 'top9') return (avg ?? s.average) >= 9.0
      return true
    })
  }, [book, keyword, students, classFilterLocked, activeClass, filterMode, currentGroupCols])

  const selectedExam = filteredExams.find((exam) => exam.id === selectedExamId) || filteredExams[0]
  const detailStudent = rows.find((student) => student.id === detailStudentId)

  function openReport(student: Student) {
    if (book) return onToast(DEV_MSG)
    const avg = calculateSimpleAvg(student)
    setDetailStudentId(null)
    setReport({
      teacherName: 'Thầy Duy Anh',
      studentName: student.name,
      studentCode: student.id,
      className: student.className,
      average: `${avg ?? student.average} / 10`,
      completionText: `${student.completion}%`,
      teacherNote: student.comment,
      items: currentGroupCols.map((exam) => {
        const { score, status } = getStudentExamData(student, exam)
        return {
          title: exam.title,
          kind: exam.kind,
          date: exam.date,
          score: score != null ? `${score.toLocaleString('vi-VN')} / 10` : status,
        }
      }),
    })
  }

  // Render ô điểm ma trận: Hiển thị điểm số, Chờ chấm, Chưa nộp, Quá hạn (AL-06)
  function renderMatrixCell(student: Student, exam: GradebookAssignment) {
    const isEditing = editingCell?.studentId === student.id && editingCell?.colId === exam.id
    const data = getStudentExamData(student, exam)
    const gradeNote = book?.cells[student.id]?.[exam.id]?.gradeNote

    if (gradeNote) return (
      <div className="matrix-cell-status">
        <span>{data.score ?? (data.status === 'Chờ chấm' ? 'Đã nộp' : data.status)}</span>
        <small className="muted">{gradeNote === 'Chỉ xem' ? 'Chỉ xem' : `Chỉ xem · ${gradeNote}`}</small>
      </div>
    )

    if (isEditing || typeof data.score === 'number') {
      const val = data.score
      const inputEl = (
        <input
          type="number"
          inputMode="decimal"
          step="0.25"
          min="0"
          max="10"
          autoFocus={isEditing}
          aria-label={`Điểm ${student.name} · ${exam.short}`}
          className={`matrix-cell ${toneOf(val)}`}
          value={val == null ? '' : val}
          placeholder="—"
          readOnly={!!book}
          title={book ? 'Chỉ xem — mở Chấm bài để chấm lượt bạn phụ trách' : undefined}
          onBlur={() => setEditingCell(null)}
          onChange={book ? undefined : (event) => {
            const raw = event.target.value.trim()
            if (raw === '') {
              onUpdateCell?.(student.id, exam.id, null)
            } else {
              const num = Number(raw)
              if (Number.isFinite(num)) {
                onUpdateCell?.(student.id, exam.id, Math.max(0, Math.min(10, num)))
              }
            }
          }}
        />
      )
      if (!book) return inputEl
      return (
        <div className="matrix-cell-readonly">
          {inputEl}
          <small className="muted matrix-readonly-tag">Chỉ xem</small>
        </div>
      )
    }

    if (book) {
      if (data.status === '—' || data.status === 'Đã chấm') return (
        <span className="matrix-placeholder-dash" title={data.status === '—' ? 'Không có lượt giao' : 'Đã chấm · chưa có điểm'}>—</span>
      )
      const tone = data.status === 'Chờ chấm' ? 'is-warn' : data.status === 'Quá hạn' ? 'is-bad' : ''
      return <div className="matrix-cell-status"><span className={`pill ${tone}`}>{data.status}</span></div>
    }

    // Hiển thị trạng thái rõ ràng khi chưa có điểm số (AL-06)
    if (data.status === 'Chờ chấm') {
      return (
        <div
          className="matrix-cell-status is-pending"
          onClick={() => setEditingCell({ studentId: student.id, colId: exam.id })}
          title="Học sinh đã nộp bài, đang chờ chấm. Bấm vào đây để nhập điểm trực tiếp nếu chấm giấy."
        >
          <span className="pill is-warn">Chờ chấm</span>
        </div>
      )
    }

    if (data.status === 'Quá hạn') {
      return (
        <div
          className="matrix-cell-status is-overdue"
          onClick={() => setEditingCell({ studentId: student.id, colId: exam.id })}
          title="Đã quá hạn nộp. Bấm vào đây để nhập điểm bù nếu có."
        >
          <span className="pill is-bad">Quá hạn</span>
        </div>
      )
    }

    return (
      <div
        className="matrix-cell-status is-missing"
        onClick={() => setEditingCell({ studentId: student.id, colId: exam.id })}
        title="Chưa nộp bài. Bấm vào đây để nhập điểm."
      >
        <span className="matrix-placeholder-dash">—</span>
      </div>
    )
  }

  // Xuất file CSV / Excel với danh sách cột động (Bỏ hệ số, Điểm TB tính số học)
  function exportClass() {
    if (book) return onToast(DEV_MSG)
    const rawClass = (classFilterLocked || activeClass).replace('Lớp ', '')
    const colHeaders = currentGroupCols.map((c) => c.short)
    downloadExcelCsv(
      `So-diem-Lop-${rawClass || 'tat-ca'}`,
      ['Mã HS', 'Họ và tên', 'Lớp', ...colHeaders, 'Điểm TB', 'Đánh giá học lực'],
      rows.map((s) => {
        const avg = calculateSimpleAvg(s)
        return [
          s.id,
          s.name,
          s.className,
          ...currentGroupCols.map((c) => {
            const d = getStudentExamData(s, c)
            return d.score != null ? String(d.score) : d.status
          }),
          avg ?? '',
          needsSupport({ average: avg ?? NaN })
            ? 'Cần kèm riêng'
            : avg !== null && avg >= 8.5
              ? 'Học sinh Xuất sắc'
              : 'Đạt chuẩn',
        ]
      })
    )
    onToast(`Đã xuất Sổ điểm Lớp ${rawClass} (${rows.length} học sinh) ra file Excel/CSV.`)
  }

  return (
    <div className="page-block gradebook-clean-block">
      {/* Giao diện xem trên di động (Mobile / Compact) */}
      {compact && (
        <section className="panel compact-gradebook">
          <div className="sheet-tabs gradebook-view-tabs" aria-label="Cách xem bảng điểm">
            <button
              type="button"
              className={compactView === 'students' ? 'is-active' : ''}
              aria-pressed={compactView === 'students'}
              onClick={() => setCompactView('students')}
            >
              Theo học sinh
            </button>
            <button
              type="button"
              className={compactView === 'exam' ? 'is-active' : ''}
              aria-pressed={compactView === 'exam'}
              onClick={() => setCompactView('exam')}
            >
              {book ? 'Theo bài' : 'Nhập theo bài'}
            </button>
          </div>

          <div className="compact-gradebook-summary">
            <span className="muted">{rows.length} học sinh · {currentGroupCols.length} bài đã giao</span>
            <button type="button" className="btn-secondary" onClick={exportClass} title={book ? 'Đang phát triển' : undefined}>
              <Icon name="download" size={16} /> Xuất Excel
            </button>
          </div>
          {book && (
            <p className="muted small" style={{ margin: '0 0 10px' }}>
              <span className="pill">Chỉ xem</span> Mở Chấm bài để chấm lượt bạn phụ trách.
            </p>
          )}

          {compactView === 'exam' && (
            <>
              <label className="field">
                <span>{book ? 'Bài kiểm tra / Bài tập' : 'Bài kiểm tra / Bài tập đang chấm'}</span>
                <select
                  aria-label={book ? 'Chọn bài tập để xem điểm' : 'Chọn bài tập để nhập điểm'}
                  value={selectedExam?.id || ''}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                >
                  {filteredExams.map((ex) => (
                    <option value={ex.id} key={ex.id}>
                      {ex.short}{book ? ` · Hạn nộp ${ex.date || '—'}` : ` · ${ex.date}`}
                    </option>
                  ))}
                </select>
              </label>
              {selectedExam && (
                <p className="muted small">
                  {selectedExam.title}{!book && ' · Điểm được lưu tự động khi nhập.'}
                </p>
              )}
              {selectedExam && onTrackAssignment && <button type="button" className="btn-secondary btn-sm"
                onClick={() => onTrackAssignment(selectedExam.id)}>Ai chưa nộp</button>}
            </>
          )}

          <div className="compact-gradebook-rows">
            {rows.length === 0 && <p className="muted">Không có học sinh phù hợp bộ lọc.</p>}
            {book && rows.length > 0 && compactView === 'students' && !currentGroupCols.length && <p className="muted">Nhóm chưa có bài được giao.</p>}
            {compactView === 'students'
              ? rows.map((student) => {
                  const avg = calculateSimpleAvg(student)
                  const missingCount = currentGroupCols.filter(
                    (col) => {
                      const { status, score } = getStudentExamData(student, col)
                      return status !== '—' && score == null
                    }
                  ).length

                  return (
                    <button
                      type="button"
                      key={student.id}
                      className="gradebook-person-row"
                      onClick={() => setDetailStudentId(student.id)}
                    >
                      <div className="avatar-initials-sm">{getInitials(student.name)}</div>
                      <span className="gradebook-person-name">
                        <strong>{student.name}</strong>
                        <small>
                          {classText(student.className)}{book
                            ? (missingCount > 0 ? ` · ${missingCount} bài chưa có điểm` : '')
                            : ` · ${missingCount ? `${missingCount} bài chưa có điểm` : 'Đủ điểm các bài'}`}
                        </small>
                      </span>
                      <span className={`pill-score ${toneOf(avg)}`}>
                        {avg == null ? '—' : avg.toLocaleString('vi-VN')}
                        <small>TB</small>
                      </span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  )
                })
              : selectedExam
                ? rows.map((student) => (
                    <label className="gradebook-entry-row" key={student.id}>
                      <span className="gradebook-person-name">
                        <strong>{student.name}</strong>
                        <small>{classText(student.className)} · {student.id}</small>
                      </span>
                      {renderMatrixCell(student, selectedExam)}
                    </label>
                  ))
                : <p className="muted">Chưa có bài kiểm tra phù hợp.</p>}
          </div>
        </section>
      )}

      {/* ToolSheet xem chi tiết điểm học sinh trên di động */}
      <ToolSheet
        open={compact && !!detailStudent}
        onClose={() => setDetailStudentId(null)}
        title={detailStudent ? `Sổ điểm · ${detailStudent.name}` : 'Điểm học sinh'}
        desktopClassName="compact-hidden"
      >
        {detailStudent && (
          <>
            <p className="muted">
              {classText(detailStudent.className)} · Mã: {detailStudent.id} · Điểm TB:{' '}
              <strong>{calculateSimpleAvg(detailStudent)?.toLocaleString('vi-VN') ?? '—'}</strong>
            </p>
            {filteredExams.map((exam) => (
              <label className="gradebook-detail-row" key={exam.id}>
                <span>
                  <strong>{exam.short}</strong>
                  <small>{exam.title}{book ? ` · Hạn nộp ${exam.date || '—'}` : ` · ${exam.date}`}</small>
                </span>
                {renderMatrixCell(detailStudent, exam)}
              </label>
            ))}
            <button type="button" className="btn-secondary" onClick={() => openReport(detailStudent)} title={book ? 'Đang phát triển' : undefined}>
              <Icon name="printer" size={16} /> Xuất phiếu phụ huynh
            </button>
          </>
        )}
      </ToolSheet>

      {/* Giao diện máy tính: Bảng ma trận điểm chuẩn (Desktop Matrix) */}
      <section className="panel gradebook-matrix-panel gradebook-desktop">
        <div className="panel-head" style={{ flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <div className="row-gap" style={{ gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            {!book && <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600 }}>
              <Icon name="calendar" size={15} />
              <span>Khoảng thời gian:</span>
              <select
                aria-label="Chọn khoảng thời gian xem điểm"
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value as 'all' | 'jan' | 'nov')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <option value="all">Toàn bộ Học kỳ I ({currentGroupCols.length} bài)</option>
                <option value="jan">Tháng 01/2026 ({currentGroupCols.filter((c) => c.period === 'jan' || c.date.includes('/01')).length} bài gần nhất)</option>
                <option value="nov">Tháng 11/2026 ({currentGroupCols.filter((c) => c.period === 'nov' || c.date.includes('/11')).length} bài trước đó)</option>
              </select>
            </label>}
            <span className="muted small" style={{ fontSize: '12px' }}>
              {book
                ? `Hiển thị ${matrixExams.length}/${currentGroupCols.length} cột bài · ĐTB tính từ tất cả điểm đã chấm · Chỉ xem — Mở Chấm bài để chấm lượt bạn phụ trách`
                : `Hiển thị ${filteredExams.length} cột bài · Điểm TB tính trung bình số học thuần túy`}
            </span>
            {book && matrixPage.pageCount > 1 && (
              <div className="row-gap">
                <button type="button" className="btn-secondary btn-sm" disabled={matrixPage.index === 0}
                  aria-label="Xem trang cột bài trước" onClick={() => setColumnPage(matrixPage.index - 1)}>Trước</button>
                <span className="muted small" role="status">Trang {matrixPage.index + 1}/{matrixPage.pageCount}</span>
                <button type="button" className="btn-secondary btn-sm" disabled={matrixPage.index + 1 === matrixPage.pageCount}
                  aria-label="Xem trang cột bài sau" onClick={() => setColumnPage(matrixPage.index + 1)}>Sau</button>
              </div>
            )}
          </div>

          <div className="row-gap" style={{ gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={Boolean(book)}
              onClick={() => book ? onToast(DEV_MSG) : setShowAddColumnModal(true)}
              title={book ? 'Tính năng demo — đang phát triển' : 'Thêm một cột bài tập hoặc bài kiểm tra vào sổ điểm của nhóm này'}
            >
              <Icon name="plus" size={14} /> {book ? 'Thêm cột bài (demo)' : 'Thêm cột bài'}
            </button>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={Boolean(book)}
              onClick={exportClass}
              title={book ? 'Tính năng demo — đang phát triển' : 'Tải bảng điểm Excel / CSV'}
            >
              <Icon name="download" size={14} /> {book ? 'Xuất Excel / CSV (demo)' : 'Xuất Excel / CSV'}
            </button>
          </div>
        </div>

        {book && rows.length === 0 && <p className="muted">Không có học sinh phù hợp bộ lọc.</p>}
        {book && rows.length > 0 && currentGroupCols.length === 0 && <p className="muted">Nhóm chưa có bài được giao.</p>}
        <div className="matrix-wrap" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="sticky-col">Học sinh</th>
                {matrixExams.map((ex) => (
                  <th key={ex.id} title={ex.title}>
                    <div className="gradebook-col-header">
                      <div className="gradebook-col-top">
                        <strong>{ex.short}</strong>
                      </div>
                      <small className="muted">{ex.kind}{book ? ` · Hạn nộp ${ex.date || '—'}` : ` · ${ex.date}`}</small>
                      {onTrackAssignment && <button type="button" className="btn-link"
                        aria-label={`Ai chưa nộp: ${ex.title}`} onClick={() => onTrackAssignment(ex.id)}>Ai chưa nộp</button>}
                    </div>
                  </th>
                ))}
                <th title="Điểm trung bình cộng các bài đã chấm (Toàn bộ bài)">ĐTB</th>
                <th>Đánh giá</th>
                <th className="num">Phiếu báo điểm</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const avg = calculateSimpleAvg(s)
                const isRisk = !book && needsSupport({ average: avg ?? NaN })

                return (
                  <tr key={s.id} className={isRisk ? 'risk-row' : ''}>
                    <td className="sticky-col">
                      <div className="row-gap" style={{ alignItems: 'center' }}>
                        <div className="avatar-initials-sm">{getInitials(s.name)}</div>
                        <div>
                          <strong>{s.name}</strong>
                          <div className="small muted">{classText(s.className)} · {s.id}</div>
                        </div>
                      </div>
                    </td>
                    {matrixExams.map((ex) => (
                      <td key={ex.id}>{renderMatrixCell(s, ex)}</td>
                    ))}
                    <td>
                      <span className={`pill-score ${toneOf(avg)}`}>
                        {avg !== null ? avg.toLocaleString('vi-VN') : '—'}
                      </span>
                    </td>
                    <td>
                      {book ? (
                        <DevLock note="Chưa có tiêu chí đánh giá học lực" />
                      ) : isRisk ? (
                        <span className="pill is-bad">Cần kèm riêng</span>
                      ) : avg !== null && avg >= 8.5 ? (
                        <span className="pill is-ok">Xuất sắc</span>
                      ) : (
                        <span className="pill">Đạt chuẩn</span>
                      )}
                    </td>
                    <td className="num">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => openReport(s)}
                        title={book ? 'Đang phát triển' : 'Xuất phiếu báo điểm gửi phụ huynh (PNG / PDF)'}
                      >
                        <Icon name="printer" size={14} /> In phiếu
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Thêm cột bài tập vào sổ điểm */}
      {showAddColumnModal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setShowAddColumnModal(false)}
        >
          <form className="modal-card modal-sm" onSubmit={handleAddColumn}>
            <div className="modal-head">
              <div>
                <h2>Thêm cột bài tập vào Sổ điểm</h2>
                <p className="muted">Lớp {(classFilterLocked || activeClass).replace('Lớp ', '')} · Thêm bài đã giao để chấm điểm</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowAddColumnModal(false)}>
                <Icon name="close" />
              </button>
            </div>

            <label className="field">
              <span>Tên đầy đủ bài tập / Đề thi *</span>
              <input
                required
                value={newColTitle}
                onChange={(e) => setNewColTitle(e.target.value)}
                placeholder="Ví dụ: Kiểm tra 1 tiết: Định luật Newton"
              />
            </label>

            <div className="report-form-grid">
              <label className="field">
                <span>Tên rút gọn trên cột</span>
                <input
                  value={newColShort}
                  onChange={(e) => setNewColShort(e.target.value)}
                  placeholder="Ví dụ: 1 tiết Newton"
                />
              </label>

              <label className="field">
                <span>Phân loại</span>
                <select
                  value={newColKind}
                  onChange={(e) => setNewColKind(e.target.value as GradebookColumn['kind'])}
                >
                  <option value="15 phút">15 phút</option>
                  <option value="1 tiết">1 tiết</option>
                  <option value="Tự luyện">Tự luyện</option>
                  <option value="Thi thử">Thi thử</option>
                  <option value="Chuyên đề">Chuyên đề</option>
                </select>
              </label>
            </div>

            <div className="report-form-grid">
              <label className="field">
                <span>Khoảng thời gian</span>
                <select
                  value={newColPeriod}
                  onChange={(e) => setNewColPeriod(e.target.value as 'jan' | 'nov' | 'all')}
                >
                  <option value="jan">Tháng 01/2026 (Đợt gần đây)</option>
                  <option value="nov">Tháng 11/2026 (Đợt trước đó)</option>
                  <option value="all">Toàn bộ Học kỳ I</option>
                </select>
              </label>

              <label className="field">
                <span>Hạn nộp / Ngày kiểm tra</span>
                <input
                  value={newColDate}
                  onChange={(e) => setNewColDate(e.target.value)}
                  placeholder="20/01"
                />
              </label>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowAddColumnModal(false)}>
                Hủy
              </button>
              <button type="submit" className="btn-primary">
                <Icon name="plus" size={15} /> Thêm cột vào sổ điểm
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Phiếu báo điểm gửi phụ huynh */}
      <ParentReportModal report={report} onClose={() => setReport(null)} />
    </div>
  )
}
