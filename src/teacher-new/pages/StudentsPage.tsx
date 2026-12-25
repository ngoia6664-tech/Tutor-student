import { useEffect, useMemo, useRef, useState } from 'react'
import { ClassFormDialog, InviteDialog, MoreMenu, SaveDialog, classError } from '../components/ClassDialogs'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import ToolSheet from '../components/ToolSheet'
import ParentReportModal from '../components/ParentReportModal'
import type { ClassGroup, Student, TeacherData } from '../../lib/teacherData'
import { needsSupport, NEEDS_SUPPORT_THRESHOLD } from '../../lib/teacherData'
import { DevLock, DevLockBox, num, useDataMode } from '../components/DataMode'
import { FeedbackPanel, ProgressPanel } from '../components/StudentProgress'
import type { ParentReportData } from '../utils/exportTools'
import { RESULT_FILTERS, filterResults, type ResultFilter } from '../utils/resultFilter'
import GradebookPage, { RealGradebookPage } from './GradebookPage'
// Sau mọi CSS khác của trang
import '../styles/slim.css'

const PHONE_QUERY = '(max-width: 600px)'

const PROFILE_TABS = [
  { id: 'overview', label: 'Tổng quan', icon: 'home' as const },
  { id: 'profile', label: 'Hồ sơ', icon: 'profile' as const },
  { id: 'results', label: 'Kết quả học tập', icon: 'chart' as const },
]

// Helper: Lấy 2 chữ cái đầu viết tắt họ tên (Avatar Initials thay cho ảnh chụp cá nhân - AL-05)
export function getInitials(name: string): string {
  if (!name) return 'HS'
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

const EMPTY_RESULTS: Record<ResultFilter, string> = {
  'Tất cả': 'Em chưa được giao bài nào.',
  'Chưa nộp': 'Không còn bài nào chưa nộp.',
  'Chờ chấm': 'Không có bài nào chờ chấm.',
  'Đã chấm': 'Chưa có bài nào được chấm.',
}

/** Giá trị trong ô chọn lớp, không trùng mã lớp nào */
const NO_CLASS = 'chua-xep-lop'
const LEAVE_CLASS = 'bo-khoi-lop'

type OpenDialog =
  | { kind: 'create' }
  | { kind: 'edit' | 'code' | 'delete'; cls: ClassGroup }
  | { kind: 'stop'; student: Student }
  | { kind: 'move'; student: Student; to: ClassGroup | null }
  | { kind: 'invite'; cls: Pick<ClassGroup, 'id' | 'name' | 'inviteCode'> | null }

export type StudentsTarget = { kind: 'student' | 'class'; id: string; n: number }

/** Các dòng bấm trong bảng ⋯ và Chuyển lớp; bấm dòng nào cũng đóng bảng trước */
function SheetActions({ items, onClose }: {
  items: { label: string; note?: string; danger?: boolean; onClick: () => void }[]
  onClose: () => void
}) {
  return (
    <div className="slim-acts">
      {items.map((item, i) => (
        <button key={i} type="button" className={item.danger ? 'is-danger' : ''} onClick={() => { onClose(); item.onClick() }}>
          {item.label}
          {item.note && <small>{item.note}</small>}
        </button>
      ))}
    </div>
  )
}

export default function StudentsPage({
  students,
  classes,
  source,
  teacherName = 'Thầy Duy Anh',
  initialViewTab = 'students',
  target,
  onTrackAssignment,
  canWrite = true,
  compact = false,
  onReload,
  onUpdateCell,
  onToast,
  onOpenSubmission,
}: {
  students: Student[]
  classes: ClassGroup[]
  source: TeacherData
  teacherName?: string
  pendingGradingCount: number | null
  initialViewTab?: 'students' | 'gradebook'
  target?: StudentsTarget
  onTrackAssignment: (id: string, groupId: string) => void
  /** Quản trị viên chỉ xem: máy chủ chỉ cho giáo viên sửa lớp của mình */
  canWrite?: boolean
  /** Điện thoại, iPad dọc (từ 1024px trở xuống) */
  compact?: boolean
  /** Đọc lại danh sách lớp và học sinh sau khi ghi; lỗi thì ném ra */
  onReload: () => Promise<void>
  onUpdateCell: (studentId: string, examId: string, val: number | null) => void
  onToast: (msg: string) => void
  onOpenSubmission?: (submissionId: string) => void
}) {
  const { real, blockWrite } = useDataMode()
  const [viewTab, setViewTab] = useState<'students' | 'gradebook'>(initialViewTab)
  useEffect(() => {
    setViewTab(initialViewTab)
  }, [initialViewTab])
  const [classFilter, setClassFilter] = useState('')
  const [gradebookGroupId, setGradebookGroupId] = useState('')
  const [keyword, setKeyword] = useState('')
  const [supportOnly, setSupportOnly] = useState(false)
  const [selectedId, setSelectedId] = useState(students[0]?.id || '')
  const [page, setPage] = useState(0)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const [subTab, setSubTab] = useState('overview')
  const studentListRef = useRef<HTMLDivElement>(null)
  const appliedTarget = useRef<number | null>(null)
  // Điện thoại: chỗ đang cuộn của danh sách lúc mở hồ sơ, để quay lại đúng chỗ
  const listScroll = useRef<number | null>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null)
  const subtabsRef = useRef<HTMLDivElement>(null)
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 })

  useEffect(() => {
    if (!target || target.n === appliedTarget.current) return
    appliedTarget.current = target.n
    setViewTab('students')
    setKeyword('')
    setSupportOnly(false)
    setPage(0)
    listScroll.current = 0
    if (compact && window.matchMedia(PHONE_QUERY).matches) window.scrollTo(0, 0)
    if (target.kind === 'student') {
      setClassFilter('')
      setSelectedId(target.id)
      setMobileDetailOpen(true)
      setPendingScrollId(target.id)
    } else {
      setClassFilter(target.id)
      setMobileDetailOpen(false)
      setPendingScrollId(null)
    }
  }, [target])

  useEffect(() => {
    if (!subtabsRef.current) return
    const activeBtn = subtabsRef.current.querySelector<HTMLElement>('.subtab-pill-dock-btn.is-active')
    if (activeBtn) {
      setPillStyle({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
      })
    }
  }, [subTab, mobileDetailOpen, compact])

  useEffect(() => {
    if (!compact || !window.matchMedia(PHONE_QUERY).matches) return
    if (mobileDetailOpen) {
      window.scrollTo(0, 0)
      backRef.current?.focus({ preventScroll: true })
    } else if (listScroll.current !== null) {
      window.scrollTo(0, listScroll.current)
      listScroll.current = null
      studentListRef.current?.querySelector<HTMLElement>('.is-selected')?.focus({ preventScroll: true })
    }
  }, [mobileDetailOpen])

  const [showAllResults, setShowAllResults] = useState(false)
  const [resultFilter, setResultFilter] = useState<ResultFilter>('Tất cả')
  const [report, setReport] = useState<ParentReportData | null>(null)

  const [dialog, setDialog] = useState<OpenDialog | null>(null)
  const [sheet, setSheet] = useState<'class' | 'student' | 'move' | null>(null)
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  // Em đang mở, đọc được cả sau khi chờ máy chủ
  const openStudentId = useRef(selectedId)
  openStudentId.current = selectedId

  const [showUpdateContactModal, setShowUpdateContactModal] = useState(false)
  const [tempParent, setTempParent] = useState('')
  const [tempPhone, setTempPhone] = useState('')

  const classOf = (s: Student) => classes.find((c) => c.id === s.groupId)
  const classNameOf = (s: Student) => classOf(s)?.name ?? 'Chưa xếp lớp'
  const noClassCount = students.filter((s) => !classOf(s)).length
  // Lớp đang lọc đã bị xóa, hoặc hết em chưa xếp lớp: về Tất cả
  const groupId = (classFilter === NO_CLASS ? noClassCount > 0 : classes.some((c) => c.id === classFilter)) ? classFilter : ''
  const selectedClassObj = classes.find((c) => c.id === groupId)
  const realGradebook = viewTab === 'gradebook' && source.mode === 'real'
  const gradebookGroup = classes.find((c) => c.id === gradebookGroupId) || selectedClassObj || classes[0]

  const classStudents = useMemo(
    () => students.filter((s) => !groupId || (classOf(s)?.id ?? NO_CLASS) === groupId),
    [students, classes, groupId]
  )
  const supportCount = classStudents.filter(needsSupport).length

  const filtered = useMemo(
    () =>
      classStudents.filter((s) => {
        if (supportOnly && !needsSupport(s)) return false
        const q = keyword.trim().toLowerCase()
        if (!q) return true
        return (
          s.name.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          classNameOf(s).toLowerCase().includes(q)
        )
      }),
    [classStudents, classes, keyword, supportOnly]
  )

  const selected = filtered.find((s) => s.id === selectedId) || filtered[0]

  useEffect(() => {
    setShowAllResults(false)
    setResultFilter('Tất cả')
  }, [selected?.id])

  useEffect(() => {
    if (!pendingScrollId || viewTab !== 'students') return
    const list = studentListRef.current
    if (!list) return
    const rows = list.querySelectorAll<HTMLElement>('[data-student-id]')
    for (const row of rows) {
      if (row.dataset.studentId === pendingScrollId) {
        row.scrollIntoView?.({ block: 'nearest' })
        setPendingScrollId(null)
        return
      }
    }
  }, [pendingScrollId, filtered, viewTab])

  const pageCount = Math.max(1, Math.ceil(filtered.length / 6))
  const safePage = Math.min(page, pageCount - 1)
  void safePage

  /** Ghi xong thì done (đóng hộp, báo), rồi đọc lại danh sách; có danh sách mới thì refreshed. Đọc lại hỏng không tính là lưu hỏng. */
  async function write<T>(action: () => Promise<T>, done: (result: T) => void, refreshed?: (result: T) => void) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    let result: T
    try {
      result = await action()
    } finally {
      saving.current = false
      setBusy(false)
    }
    done(result)
    onReload().then(() => refreshed?.(result), () => onToast('Đã lưu, nhưng chưa tải lại được danh sách. Hãy tải lại trang.'))
  }

  function createClass({ name = '', note }: { name?: string; note?: string }) {
    return write(() => source.createClass(name, note), ({ id, code }) => {
      setDialog({ kind: 'invite', cls: { id, name, inviteCode: code } })
      onToast(`Đã tạo ${name}.`)
    }, ({ id }) => {
      setViewTab('students')
      setClassFilter(id)
      setKeyword('')
      setSupportOnly(false)
      setMobileDetailOpen(false)
    })
  }

  function moveStudent(student: Student, to: ClassGroup | null) {
    const from = classOf(student)?.id ?? NO_CLASS
    setSelectedId(student.id)
    return write(() => source.moveStudent(student.id, to?.id ?? null), () => {
      setDialog(null)
      onToast(to
        ? `Đã chuyển ${student.name} sang ${to.name}. Bài đã giao giữ nguyên, bài cũ của lớp mới không tự thêm.`
        : `Đã bỏ ${student.name} khỏi ${classNameOf(student)}. Em vẫn là học sinh của thầy cô, bài đã giao giữ nguyên.`)
    }, () => {
      // Giữ em vừa chuyển đang mở; đã sang em khác thì để yên bộ lọc
      if (openStudentId.current !== student.id) return
      setClassFilter((current) => (current === from ? to?.id ?? NO_CLASS : current))
      setKeyword((current) => (`${student.name} ${student.id}`.toLowerCase().includes(current.trim().toLowerCase()) ? current : ''))
    })
  }

  function openReport(student: Student) {
    if (blockWrite()) return
    setReport({
      teacherName,
      studentName: student.name,
      studentCode: student.id,
      className: student.className,
      average: `${student.average.toLocaleString('vi-VN')} / 10`,
      completionText: `${student.completion}%`,
      teacherNote: student.comment,
      items: student.assignments.map((a) => ({
        title: a.title,
        kind: a.kind,
        date: a.due,
        score: a.score != null ? a.score.toLocaleString('vi-VN') : a.status,
      })),
    })
  }

  function handleSaveContact(e: React.FormEvent) {
    e.preventDefault()
    if (!selected) return
    selected.parent = tempParent.trim() || undefined
    selected.phone = tempPhone.trim() || undefined
    onToast(`Đã cập nhật thông tin liên hệ phụ huynh cho ${selected.name}.`)
    setShowUpdateContactModal(false)
  }

  const matchedAssignments = selected ? filterResults(selected.assignments, resultFilter) : []
  const shownAssignments = compact || showAllResults ? matchedAssignments : matchedAssignments.slice(0, 3)

  const countOf = (classId: string) => students.filter((s) => s.groupId === classId).length
  const deleteCount = dialog?.kind === 'delete' ? countOf(dialog.cls.id) : 0
  /** Máy tính: sĩ số ở mép phải danh sách; điện thoại, iPad: đi liền tên lớp để ô đang đóng cũng thấy */
  const withCount = (label: string, count: number) => (compact ? { label: `${label} · ${count} em` } : { label, meta: `${count} HS` })
  const inviteClass = () => setDialog({ kind: 'invite',
    cls: (realGradebook ? gradebookGroup : selectedClassObj) ?? (classes.length === 1 ? classes[0] : null) })
  // Sổ điểm thật đang xem lớp nào thì bảng ⋯ nói về lớp đó
  const sheetClass = realGradebook ? gradebookGroup : selectedClassObj
  const closeSheet = () => setSheet(null)

  const viewTabs = (
    <div className={compact ? 'slim-seg' : 'segmented-subtabs'}>
      <button
        type="button"
        className={`segmented-btn ${viewTab === 'students' ? 'is-active' : ''}`}
        aria-pressed={viewTab === 'students'}
        onClick={() => setViewTab('students')}
      >
        <Icon name="users" size={14} />
        <span>Danh sách</span>
      </button>
      <button
        type="button"
        className={`segmented-btn ${viewTab === 'gradebook' ? 'is-active' : ''}`}
        aria-pressed={viewTab === 'gradebook'}
        onClick={() => setViewTab('gradebook')}
      >
        <Icon name="chart" size={14} />
        <span>Sổ điểm</span>
      </button>
    </div>
  )
  const classSelect = (
    <CustomSelect
      value={realGradebook ? gradebookGroup?.id || '' : groupId}
      searchable
      searchPlaceholder="Tìm lớp..."
      ariaLabel="Chọn lớp học"
      options={realGradebook ? classes.map((c) => ({ value: c.id, label: c.name })) : [
        { value: '', ...withCount(`Tất cả các lớp (${classes.length})`, students.length) },
        ...classes.map((c) => ({
          value: c.id,
          ...withCount(c.name, compact ? countOf(c.id) : c.studentCount),
        })),
        ...(noClassCount ? [{ value: NO_CLASS, ...withCount('Chưa xếp lớp', noClassCount) }] : []),
      ]}
      onChange={(val) => {
        if (realGradebook) {
          setGradebookGroupId(val)
          return
        }
        setClassFilter(val)
        setPage(0)
      }}
    />
  )
  const searchBox = (
    <div className="search-box compact-search">
      <Icon name="search" size={16} />
      <input
        placeholder="Tìm học sinh..."
        aria-label="Tìm học sinh theo tên hoặc mã HS"
        title="Tìm học sinh (tên, mã HS...)"
        value={keyword}
        onChange={(e) => {
          setKeyword(e.target.value)
          setPage(0)
        }}
      />
    </div>
  )

  const studentMore = selected && (
    <button type="button" className="icon-btn more-btn" aria-label={`Thao tác với ${selected.name}`} aria-haspopup="dialog" disabled={busy} onClick={() => setSheet('student')}>
      <Icon name="more" size={18} />
    </button>
  )

  return (
    <div className={`page-block students-viewport ${compact ? 'is-slim' : ''}`}>
      {compact ? (
        <div className="slim-bar">
          {viewTabs}
          {classSelect}
          <button type="button" className="btn-primary slim-invite" onClick={inviteClass}>Mời học sinh</button>
          <button type="button" className="icon-btn more-btn" aria-label={`Thao tác với ${sheetClass?.name ?? 'lớp'}`} aria-haspopup="dialog"
            disabled={busy} onClick={() => setSheet('class')}>
            <Icon name="more" size={18} />
          </button>
          {viewTab === 'gradebook' && searchBox}
        </div>
      ) : (
        <div className="compact-students-toolbar">
          {/* Một dải: tiêu đề, mục con, lọc lớp, tìm, hành động */}
          <div className="compact-tb-row1">
            <div className="row-gap compact-tb-title">
              <span className="title-badge compact-badge">
                <Icon name="users" size={20} />
              </span>
              <h1>Lớp &amp; Học sinh</h1>
              {viewTabs}
            </div>

            <div className="compact-filters-group">
              {classSelect}
              {searchBox}
            </div>

            <div className="row-gap compact-tb-actions">
              {canWrite && (
                <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => setDialog({ kind: 'create' })}>
                  <Icon name="plus" size={15} /> Tạo lớp
                </button>
              )}
              <button type="button" className="btn-primary btn-sm" onClick={inviteClass}>
                <Icon name="users" size={15} /> Mời học sinh
              </button>
            </div>
          </div>
        </div>
      )}

      {viewTab === 'gradebook' && source.mode === 'real' ? (
        gradebookGroup ? (
          <RealGradebookPage key={gradebookGroup.id} source={source} groupId={gradebookGroup.id} keyword={keyword}
            onToast={onToast} onTrackAssignment={(id) => onTrackAssignment(id, gradebookGroup.id)} />
        ) : <p className="muted">Chưa có lớp để xem sổ điểm.</p>
      ) : viewTab === 'gradebook' ? (
        <GradebookPage
          students={students}
          classFilterLocked={selectedClassObj?.name}
          onUpdateCell={onUpdateCell}
          onToast={onToast}
        />
      ) : (
        <>
          <div className={compact ? `slim-md ${mobileDetailOpen && selected ? 'has-detail' : ''}`
            : `master-detail students-master-detail ${mobileDetailOpen ? 'is-mobile-detail' : ''}`}>
            {/* Cột Danh sách học sinh: Cuộn độc lập cố định chiều cao, không bị trôi */}
            <section className={compact ? 'slim-list-col' : 'panel list-panel students-nav-col'}>
              {compact ? <>
                {searchBox}
                {selectedClassObj?.note && <p className="slim-note">{selectedClassObj.note}</p>}
              </> : <>
              <div className="panel-head compact-panel-head">
                <div className="class-head">
                  <h2 title={selectedClassObj?.name}>{selectedClassObj?.name ?? (groupId ? 'Chưa xếp lớp' : 'Danh sách học sinh')}</h2>
                  <span>· {classStudents.length} em</span>
                </div>
                {selectedClassObj && canWrite && (
                  <MoreMenu key={selectedClassObj.id} label={`Thao tác với ${selectedClassObj.name}`} disabled={busy} items={[
                    { icon: 'edit', label: 'Sửa tên, ghi chú', onClick: () => setDialog({ kind: 'edit', cls: selectedClassObj }) },
                    { icon: 'shuffle', label: 'Đổi mã mời', onClick: () => setDialog({ kind: 'code', cls: selectedClassObj }) },
                    { icon: 'trash', label: 'Xóa lớp', danger: true, onClick: () => setDialog({ kind: 'delete', cls: selectedClassObj }) },
                  ]} />
                )}
              </div>

              {selectedClassObj && (
                <div className="nav-class-info-card">
                  {selectedClassObj.note && <p className="nav-class-note" title={selectedClassObj.note}>{selectedClassObj.note}</p>}
                  <span className="small">Mã <strong>{selectedClassObj.inviteCode}</strong></span>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'invite', cls: selectedClassObj })}>Mời</button>
                </div>
              )}
              </>}

              <div className={compact ? 'slim-seg' : 'segmented-subtabs'}>
                <button
                  type="button"
                  className={`segmented-btn ${!supportOnly ? 'is-active' : ''}`}
                  aria-pressed={!supportOnly}
                  onClick={() => { setSupportOnly(false); setPage(0) }}
                >
                  Tất cả {classStudents.length}
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${supportOnly ? 'is-active' : ''}`}
                  aria-pressed={supportOnly}
                  onClick={() => { setSupportOnly(true); setPage(0) }}
                >
                  Cần kèm <span className="txt-red">{supportCount}</span>
                </button>
              </div>

              <div ref={studentListRef} className={compact ? 'slim-list' : 'student-rows scrollable-student-list'}>
                {filtered.length === 0 && <p className="small muted">{classStudents.length ? 'Không có học sinh phù hợp.' : `Chưa có em nào. Bấm ${compact ? '⋯ rồi Mời học sinh' : 'Mời'} để gửi mã cho học sinh.`}</p>}
                {filtered.map((s) => {
                  const isSel = selected?.id === s.id
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-student-id={s.id}
                      className={`${compact ? 'slim-row' : 'student-row'} ${isSel ? 'is-selected' : ''}`}
                      onClick={() => {
                        listScroll.current = window.scrollY
                        setSelectedId(s.id)
                        setMobileDetailOpen(true)
                      }}
                    >
                      {/* Avatar Initials thay cho ảnh chụp cá nhân (AL-05) */}
                      <div className="avatar-initials-sm" title={s.name}>
                        {getInitials(s.name)}
                      </div>
                      {compact ? <>
                        <span className="slim-row-text">
                          <strong>{s.name}</strong>
                          <small>{classNameOf(s)}{needsSupport(s) && <> · <b>Cần kèm</b></>}</small>
                        </span>
                        <span className={`slim-tb ${needsSupport(s) ? 'is-low' : ''}`}>{num(s.average, 2)}<small>TB</small></span>
                      </> : <>
                      <span className="student-row-text">
                        <strong>{s.name}</strong>
                        <span>{!groupId && `${classNameOf(s)} · `}TB {num(s.average, 2)}</span>
                      </span>
                      {s.average >= 9 ? (
                        <span className="crown-badge" title="Học sinh Xuất sắc (TB >= 9.0)">👑</span>
                      ) : !real && s.active !== undefined && (
                        <span className={`dot-state ${needsSupport(s) ? 'is-warn' : 'is-ok'}`} />
                      )}
                      </>}
                    </button>
                  )
                })}
              </div>
            </section>

            {selected && (
              <section className={compact ? 'slim-detail' : 'detail-col'}>
                {compact ? <>
                  <header className="slim-back">
                    <button ref={backRef} type="button" className="icon-btn" aria-label="Quay lại danh sách học sinh" onClick={() => setMobileDetailOpen(false)}><Icon name="chevronLeft" size={20} /></button>
                    <h1>Hồ sơ học sinh</h1>
                    {studentMore}
                  </header>
                  <div className="panel slim-who">
                    <div className="slim-who-name">
                      <span className="avatar-initials-sm" aria-hidden="true">{getInitials(selected.name)}</span>
                      <div>
                        <h2>{selected.name}</h2>
                        <p title={selected.id}>{real ? selected.id.slice(0, 8) : selected.id} · Vào {selected.joined || '—'}</p>
                      </div>
                      {studentMore}
                    </div>
                    <div className="slim-who-class">
                      <span>Đang học <strong>{classNameOf(selected)}</strong></span>
                      {canWrite && <button type="button" className="btn-secondary" aria-haspopup="dialog" disabled={busy} onClick={() => setSheet('move')}>{classOf(selected) ? 'Chuyển lớp' : 'Xếp lớp'}</button>}
                    </div>
                    <div className="slim-nums">
                      <span className={needsSupport(selected) ? 'is-low' : ''}><strong>{num(selected.average, 2)}</strong>Điểm TB</span>
                      {selected.scoreHistory && <span><strong>{selected.scoreHistory.length}</strong>Bài đã chấm</span>}
                      <span><strong>{num(selected.completion, 0)}{Number.isFinite(selected.completion) ? '%' : ''}</strong>Hoàn thành</span>
                    </div>
                  </div>
                  <div className="slim-seg" role="group" aria-label="Phần hồ sơ">
                    {PROFILE_TABS.map((t) => (
                      <button key={t.id} type="button" className={`segmented-btn ${subTab === t.id ? 'is-active' : ''}`} aria-pressed={subTab === t.id}
                        onClick={() => setSubTab(t.id)}>{t.id === 'results' ? 'Kết quả' : t.label}</button>
                    ))}
                  </div>
                </> : <>
                <button type="button" className="btn-secondary student-mobile-back" onClick={() => setMobileDetailOpen(false)}><Icon name="chevronLeft" size={18} /> Danh sách học sinh</button>
                {/* Banner Học sinh thu gọn: Layout ngang hiện đại, tiết kiệm 50% chiều cao */}
                <div className="profile-banner compact-profile-banner">
                  <div className="profile-left">
                    <div className="profile-avatar-wrap">
                      {/* Avatar Initials thay cho ảnh chụp cá nhân (AL-05) */}
                      <div className="avatar-initials-badge" title={selected.name}>
                        {getInitials(selected.name)}
                      </div>
                      {selected.average >= 9 && <span className="avatar-crown">👑</span>}
                    </div>
                    <div className="profile-titles">
                      <div className="profile-name-row">
                        <h2 className="profile-name">{selected.name}</h2>
                        {canWrite ? (
                          <CustomSelect
                            key={selected.id}
                            className="class-switch"
                            value={classOf(selected)?.id ?? ''}
                            placeholder="Chưa xếp lớp"
                            searchable={classes.length > 6}
                            searchPlaceholder="Tìm lớp..."
                            ariaLabel={`Đổi lớp của ${selected.name}, đang ở ${classNameOf(selected)}`}
                            disabled={busy}
                            options={[
                              ...classes.map((c) => ({ value: c.id, label: c.name })),
                              ...(classOf(selected) ? [{ value: LEAVE_CLASS, label: 'Bỏ khỏi lớp' }] : []),
                            ]}
                            onChange={(val) => {
                              if (val !== classOf(selected)?.id) {
                                moveStudent(selected, classes.find((c) => c.id === val) ?? null)
                                  .catch((e) => onToast(`Chưa đổi được lớp. ${classError(e)}`))
                              }
                            }}
                          />
                        ) : <span className="class-chip">{classNameOf(selected)}</span>}
                      </div>
                      <div className="profile-meta">
                        <span className="muted small">Mã HS: <strong title={selected.id}>{real ? selected.id.slice(0, 8) : selected.id}</strong></span>
                        <span className="muted small">· Ngày vào: {selected.joined || '—'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="badge-showcase compact-badges">
                    <span className="profile-stats">
                      Điểm TB <strong>{num(selected.average, 2)}</strong>
                      {selected.scoreHistory && <><span aria-hidden="true">·</span> Bài đã chấm <strong>{selected.scoreHistory.length}</strong></>}
                      <span aria-hidden="true">·</span> Hoàn thành <strong>{num(selected.completion, 0)}{Number.isFinite(selected.completion) ? '%' : ''}</strong>
                    </span>
                    <button
                      type="button"
                      className="badge-pill is-btn"
                      onClick={() => openReport(selected)}
                      title="Xuất phiếu báo điểm gửi phụ huynh"
                    >
                      <Icon name="printer" size={15} />
                      <span>Xuất phiếu</span>
                    </button>
                    {canWrite && (
                      <MoreMenu key={selected.id} label={`Thao tác với ${selected.name}`} disabled={busy} items={[
                        { icon: 'logout', label: 'Thôi dạy em này', danger: true, onClick: () => setDialog({ kind: 'stop', student: selected }) },
                      ]} />
                    )}
                  </div>
                </div>

                <div ref={subtabsRef} className="subtabs-sliding-dock">
                  {pillStyle.width > 0 && (
                    <span
                      className="subtabs-dock-pill"
                      style={{
                        transform: `translateX(${pillStyle.left}px)`,
                        width: `${pillStyle.width}px`,
                      }}
                      aria-hidden="true"
                    />
                  )}
                  {PROFILE_TABS.map((t) => {
                    const isAct = subTab === t.id
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`subtab-pill-dock-btn ${isAct ? 'is-active' : ''}`}
                        onClick={() => setSubTab(t.id)}
                      >
                        <Icon name={t.icon} size={15} />
                        <span>{t.label}</span>
                      </button>
                    )
                  })}
                </div>
                </>}

                {subTab === 'overview' && (
                  <div key="overview" className="student-tab-content fixed-overview-layout sp-overview subtab-pane-transition">
                    <ProgressPanel key={selected.id} history={selected.scoreHistory} real={real} />
                    <FeedbackPanel feedback={selected.latestFeedback} real={real} onOpen={onOpenSubmission} />
                  </div>
                )}

                {subTab === 'profile' && (
                  <div key="profile" className="panel subtab-pane-transition student-profile-panel">
                    <div className="panel-head">
                      <h3>Thông tin hồ sơ &amp; Liên hệ</h3>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => openReport(selected)}
                      >
                        <Icon name="printer" size={16} /> Xuất phiếu gửi phụ huynh{!compact && ' (PNG / PDF)'}
                      </button>
                    </div>

                    <div className="info-grid">
                      <div><small>Họ và tên</small><strong>{selected.name}</strong></div>
                      <div><small>Mã học sinh</small><strong>{selected.id}</strong></div>
                      <div>
                        <small>Khối lớp</small>
                        <strong>{real ? selected.grade || '—' : `Khối ${selected.className.match(/\d+/)?.[0] || '8'}`}</strong>
                      </div>
                      <div>
                        <small>Lớp đang học</small>
                        <strong>{classNameOf(selected)}</strong>
                      </div>
                      <div>
                        <small>Chủ đề đang học</small>
                        <strong>{selected.studyingTopic ? [selected.studyingTopic.section, selected.studyingTopic.title].filter(Boolean).join(' › ') : 'Chưa đánh dấu'}</strong>
                      </div>
                      <div>
                        <small>Ngày gia nhập lớp</small>
                        <strong>{selected.joined || (real ? '—' : '05/09/2025')}</strong>
                      </div>
                    </div>

                    {/* Khối liên hệ phụ huynh (Tùy chọn theo AL-05) */}
                    {real ? (
                      <div style={{ marginTop: '16px' }}>
                        <DevLockBox title="Thông tin phụ huynh: đang phát triển" note="Chưa hiển thị thông tin liên hệ phụ huynh." />
                      </div>
                    ) : (
                    <div className="other-teachers-card" style={{ marginTop: '16px' }}>
                      <div className="row-between" style={{ alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '13.5px', color: 'var(--text)' }}>
                            <Icon name="users" size={16} />
                            <span>Thông tin phụ huynh (Tùy chọn)</span>
                          </div>
                          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--text-subtle)' }}>
                            {selected.parent || selected.phone
                              ? `${selected.parent || 'Chưa ghi tên phụ huynh'} · SĐT: ${selected.phone || 'Chưa có SĐT'}`
                              : 'Chưa có thông tin liên hệ phụ huynh. Thầy/Cô có thể bổ sung nếu cần.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => {
                            setTempParent(selected.parent || '')
                            setTempPhone(selected.phone || '')
                            setShowUpdateContactModal(true)
                          }}
                        >
                          <Icon name="edit" size={14} /> {selected.parent || selected.phone ? 'Sửa liên hệ' : '+ Bổ sung liên hệ'}
                        </button>
                      </div>
                    </div>
                    )}

                    {/* Thẻ Giáo viên khác cùng dạy (chỉ tên - AL-05) */}
                    <div className="other-teachers-card" style={{ marginTop: '16px' }}>
                      <div className="other-teachers-title">
                        <Icon name="shield" size={16} />
                        <span>Giáo viên khác cùng dạy học sinh này trong hệ thống:</span>
                      </div>
                      <div className="other-teachers-list">
                        {real && <DevLock note="Chưa hiển thị danh sách giáo viên cùng dạy" />}
                        {!real && (selected.otherTeachers || ['Cô Mai (Toán 8)', 'Thầy Tuấn (Hóa học)']).map((t, idx) => (
                          <span key={idx} className="other-teacher-badge">
                            👨‍🏫 {t}
                          </span>
                        ))}
                      </div>
                      <div className="other-teachers-hint">
                        <span style={{ fontSize: '15px', lineHeight: 1 }}>💡</span>
                        <span>
                          <strong>Hệ thống độc lập sư phạm:</strong> Một học sinh có thể theo học nhiều giáo viên. Mỗi giáo viên chỉ quản lý lớp, bài tập và điểm số riêng của mình, không can thiệp vào dữ liệu của giáo viên khác.
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {subTab === 'results' && (
                  <div key="results" className="panel results-panel-box subtab-pane-transition">
                    <div className="results-head">
                      <h3>Kết quả học tập &amp; Bài tập đã giao</h3>
                      <p>Gồm bài thầy cô giao và bài Kho chung đã giao cho em.</p>
                    </div>
                    <div className="results-bar">
                      <div className={compact ? 'slim-seg is-four' : 'segmented-subtabs'} role="group" aria-label="Lọc bài theo trạng thái">
                        {RESULT_FILTERS.map((f) => (
                          <button key={f} type="button" className={`segmented-btn ${resultFilter === f ? 'is-active' : ''}`}
                            aria-pressed={resultFilter === f} onClick={() => setResultFilter(f)}>
                            {f} {filterResults(selected.assignments, f).length}
                          </button>
                        ))}
                      </div>
                      {!compact && <span className="muted small">Đang hiện {shownAssignments.length} / {matchedAssignments.length} bài</span>}
                      {!compact && matchedAssignments.length > 3 && (
                        <button type="button" className="btn-secondary btn-sm" onClick={() => setShowAllResults(!showAllResults)}>
                          {showAllResults ? 'Thu gọn (3 bài)' : `Xem tất cả (${matchedAssignments.length} bài)`}
                        </button>
                      )}
                    </div>
                    <div className="results-table-container">
                      <table className="clean-table">
                        <thead>
                          <tr>
                            <th>Bài kiểm tra / Chuyên đề</th>
                            <th>Môn</th>
                            <th>Phân loại</th>
                            <th>Hạn nộp</th>
                            <th>Trạng thái</th>
                            <th className="num">Điểm / 10</th>
                          </tr>
                        </thead>
                        <tbody>
                          {shownAssignments.map((a, idx) => (
                            <tr key={idx}>
                              <td><strong>{a.title}</strong></td>
                              <td style={{ whiteSpace: 'nowrap' }}>{a.subject}</td>
                              <td><span className="pill">{a.kind}</span></td>
                              <td className="muted">{a.due}</td>
                              <td>
                                <span className={`pill ${a.status === 'Đã chấm' ? 'is-ok' : a.status === 'Chờ chấm' ? 'is-warn' : 'is-bad'}`}>
                                   {a.gradeNote && a.status === 'Chờ chấm' ? 'Đã nộp' : a.status}
                                </span>
                              </td>
                              <td className="num">
                                <strong>{a.score != null ? a.score.toLocaleString('vi-VN') : '—'}</strong>
                                {a.gradeNote && <div className="muted">{a.gradeNote}</div>}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {matchedAssignments.length === 0 && <p className="results-empty">{EMPTY_RESULTS[resultFilter]}</p>}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </>
      )}

      {dialog?.kind === 'create' && <ClassFormDialog onClose={() => setDialog(null)} onSave={createClass} />}
      {dialog?.kind === 'edit' && (
        <ClassFormDialog cls={dialog.cls} onClose={() => setDialog(null)}
          onSave={(change) => write(() => source.updateClass(dialog.cls.id, change), () => {
            setDialog(null)
            onToast(`Đã lưu ${change.name ?? dialog.cls.name}.`)
          })} />
      )}
      {dialog?.kind === 'code' && (
        <SaveDialog title={`Đổi mã mời của ${dialog.cls.name}?`} action="Đổi mã" onClose={() => setDialog(null)}
          onSave={() => write(() => source.newClassCode(dialog.cls.id), (inviteCode) => {
            setDialog({ kind: 'invite', cls: { ...dialog.cls, inviteCode } })
            onToast(`Đã đổi mã mời của ${dialog.cls.name}.`)
          })}>
          <p>Mã, link và QR cũ hết dùng. Em đã vào lớp không bị ảnh hưởng.</p>
        </SaveDialog>
      )}
      {dialog?.kind === 'delete' && (
        <SaveDialog danger title={`Xóa ${dialog.cls.name}?`} action="Xóa lớp" onClose={() => setDialog(null)}
          onSave={() => write(() => source.deleteClass(dialog.cls.id), () => {
            setDialog(null)
            onToast(`Đã xóa ${dialog.cls.name}.`)
          }, () => setClassFilter((current) => (current === dialog.cls.id ? NO_CLASS : current)))}>
          <p>
            {deleteCount > 0 && `${deleteCount} em về Chưa xếp lớp, không mất bài hay điểm. `}
            Mã mời của lớp hết dùng.
          </p>
        </SaveDialog>
      )}
      {dialog?.kind === 'stop' && (
        <SaveDialog danger title={`Thôi dạy ${dialog.student.name}?`} action="Thôi dạy" onClose={() => setDialog(null)}
          onSave={() => write(() => source.removeStudent(dialog.student.id), () => {
            setDialog(null)
            onToast(`Đã thôi dạy ${dialog.student.name}.`)
          }, () => setMobileDetailOpen(false))}>
          <p>Khóa học, bài giảng và bài chưa làm do thầy cô giao cho em sẽ bị gỡ; thêm em lại cũng không tự trả. Thầy cô không xem được điểm của em nữa. Tài khoản của em vẫn còn.</p>
          <p>Nếu chỉ muốn đổi lớp, dùng {compact ? 'nút Chuyển lớp dưới tên em' : 'ô lớp cạnh tên em'}.</p>
        </SaveDialog>
      )}
      {dialog?.kind === 'move' && (
        <SaveDialog danger={!dialog.to} onClose={() => setDialog(null)}
          title={dialog.to ? `Chuyển ${dialog.student.name} sang ${dialog.to.name}?` : `Bỏ ${dialog.student.name} khỏi ${classNameOf(dialog.student)}?`}
          action={dialog.to ? 'Chuyển lớp' : 'Bỏ khỏi lớp'} onSave={() => moveStudent(dialog.student, dialog.to)}>
          <p>{classNameOf(dialog.student)} → <strong>{dialog.to?.name ?? 'Chưa xếp lớp'}</strong></p>
          <p>{dialog.to ? 'Bài đã giao giữ nguyên. Bài cũ của lớp mới không tự thêm.' : 'Em vẫn là học sinh của thầy cô, bài đã giao giữ nguyên.'}</p>
        </SaveDialog>
      )}
      {dialog?.kind === 'invite' && (
        <InviteDialog classes={classes} cls={dialog.cls} onPick={(cls) => setDialog({ kind: 'invite', cls })}
          onCreate={canWrite ? () => setDialog({ kind: 'create' }) : undefined} onToast={onToast} onClose={() => setDialog(null)} />
      )}

      {compact && (
        <ToolSheet open={sheet !== null} onClose={closeSheet} compactQuery="(max-width: 1024px)"
          title={sheet === 'class' ? sheetClass?.name ?? 'Lớp & Học sinh'
            : sheet === 'move' && selected ? `${classOf(selected) ? 'Chuyển' : 'Xếp'} lớp cho ${selected.name}` : selected?.name ?? ''}>
          {sheet === 'class' && <>
            <p className="slim-sheet-note">{sheetClass
              ? <>Mã vào lớp <strong>{sheetClass.inviteCode}</strong>{sheetClass.note && ` · ${sheetClass.note}`}</>
              : canWrite && 'Chọn một lớp để sửa tên, đổi mã mời hoặc xóa lớp.'}</p>
            <SheetActions onClose={closeSheet} items={[
              { label: 'Mời học sinh', note: 'Mã, link hoặc QR', onClick: inviteClass },
              ...(canWrite ? [{ label: 'Tạo lớp', onClick: () => setDialog({ kind: 'create' }) }] : []),
              ...(canWrite && sheetClass ? [
                { label: 'Sửa tên, ghi chú', onClick: () => setDialog({ kind: 'edit', cls: sheetClass }) },
                { label: 'Đổi mã mời', onClick: () => setDialog({ kind: 'code', cls: sheetClass }) },
                { label: 'Xóa lớp', danger: true, onClick: () => setDialog({ kind: 'delete', cls: sheetClass }) },
              ] : []),
            ]} />
          </>}
          {sheet === 'student' && selected && <SheetActions onClose={closeSheet} items={[
            { label: 'Xuất phiếu', note: 'Phiếu báo điểm gửi phụ huynh', onClick: () => openReport(selected) },
            ...(canWrite ? [{ label: 'Thôi dạy em này', danger: true, onClick: () => setDialog({ kind: 'stop', student: selected }) }] : []),
          ]} />}
          {sheet === 'move' && selected && <>
            <p className="slim-sheet-note">Đang học: {classNameOf(selected)}. Chọn lớp xong còn một bước hỏi lại.</p>
            <SheetActions onClose={closeSheet} items={[
              ...classes.filter((c) => c.id !== classOf(selected)?.id).map((c) => (
                { label: c.name, note: c.note, onClick: () => setDialog({ kind: 'move' as const, student: selected, to: c }) })),
              ...(classOf(selected) ? [{ label: 'Bỏ khỏi lớp', note: 'Em vẫn là học sinh của thầy cô', danger: true,
                onClick: () => setDialog({ kind: 'move', student: selected, to: null }) }] : []),
            ]} />
          </>}
        </ToolSheet>
      )}

      {/* Modal Cập nhật Liên hệ Phụ huynh (AL-05) */}
      {showUpdateContactModal && selected && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={(e) => e.target === e.currentTarget && setShowUpdateContactModal(false)}>
          <form className="modal-card modal-sm" onSubmit={handleSaveContact}>
            <div className="modal-head">
              <div>
                <h2>Thông tin phụ huynh (Tùy chọn)</h2>
                <p className="muted">Học sinh: <strong>{selected.name}</strong> ({selected.id})</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setShowUpdateContactModal(false)}><Icon name="close" /></button>
            </div>

            <label className="field">
              <span>Họ tên phụ huynh (tùy chọn)</span>
              <input
                value={tempParent}
                onChange={(e) => setTempParent(e.target.value)}
                placeholder="Ví dụ: Anh Nguyễn Văn A (bố)"
              />
            </label>

            <label className="field">
              <span>Số điện thoại phụ huynh (tùy chọn)</span>
              <input
                value={tempPhone}
                onChange={(e) => setTempPhone(e.target.value)}
                placeholder="0912 345 678"
              />
            </label>

            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setShowUpdateContactModal(false)}>Hủy</button>
              <button type="submit" className="btn-primary"><Icon name="check" size={15} /> Lưu thông tin</button>
            </div>
          </form>
        </div>
      )}

      <ParentReportModal report={report} onClose={() => setReport(null)} />
    </div>
  )
}
