import { classText } from '../utils/quickSearch'
import ToolSheet, { useCompactLayout } from '../components/ToolSheet'
import ModalBackdrop from '../components/ModalBackdrop'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Icon from '../components/Icon'
import AnswerItems from '../components/AnswerItems'
import { ResultGroups, Solution } from '../components/QuestionResults'
import { type GradingSubmission as QueueItem, type GradingQuestionItem } from '../data/mockData'
import { DevLock, num, useDataMode } from '../components/DataMode'
import { renderMathMarkdown } from '../utils/mathRenderer'
import { classKeyOf, examKeyOf, filterOptions } from '../../lib/teacherData/gradingFilter'
import ExamActionDialog, { examActionError, ExamRetakeDialog } from '../components/ExamActionDialog'
import { latestActiveExtension } from '../components/AssignmentTrackingDialog'
import type { AssignmentTrackingData, AssignmentTrackingRow, GradingSubmission as TeacherSubmission, TeacherData } from '../../lib/teacherData'
import {
  clearGradingDraft,
  draftForAttempt,
  getGradingDraft,
  hasDirtyGradingDraft,
  saveGradingDraft,
  shouldConfirmLeaveCurrent,
  shouldConfirmSwitchStudent,
  type GradingDraft,
  type GradingDraftMap,
} from '../utils/gradingDrafts'
import { fmtPoints, questionLabel, changedNotes, gradePlan, isUnseen, parsePoints, pointsOf, questionKey, questionStatus, scoreText, type Question, type ScoreEdits } from '../utils/gradingScores'
import { groupSubmissions, isWaiting, matchesName, nextToGrade, orderAuto, recentExams, tabOf, type GradingTab } from '../utils/gradingList'
import '../styles/grading.css'

type GradingSubmission = QueueItem & Partial<Pick<TeacherSubmission, 'dueDate' | 'isLate' | 'isBlank' | 'submittedAtIso'>>

const GRADING_COMPACT_QUERY = '(width < 1366px)'

function formatScore(val: number) {
  return val.toFixed(2).replace('.', ',')
}

const dayMonth = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit' })

// 3 Nhóm nhận xét sư phạm trong Popover Gợi ý nhanh
const FEEDBACK_GROUPS = [
  {
    category: 'Khen ngợi & Động viên',
    icon: 'star' as const,
    items: [
      'Bài làm rõ ràng, lập luận đúng và trình bày sạch sẽ.',
      'Tiến bộ vượt bậc trong tuần này, tiếp tục phát huy!',
      'Nắm rất chắc kiến thức trọng tâm, tính toán chính xác.',
    ],
  },
  {
    category: 'Nhắc nhở lỗi sai phổ biến',
    icon: 'alertCircle' as const,
    items: [
      'Câu 3 còn sai sót nhỏ ở bước tính, em cần chú ý hơn.',
      'Chú ý đổi đơn vị m/s trước khi thế số vào công thức.',
      'Cần ghi đủ điều kiện xác định trước khi giải phương trình.',
    ],
  },
  {
    category: 'Định hướng ôn tập',
    icon: 'book' as const,
    items: [
      'Xem lại công thức động năng và định luật bảo toàn cơ năng.',
      'Cần rèn thêm kỹ năng phân tích đồ thị dao động điều hòa.',
      'Đọc lại phần lý thuyết định luật II Newton và quy tắc tổng hợp lực.',
    ],
  },
]

// Các huy hiệu đánh giá nhanh
const QUICK_EVAL_TAGS = [
  { label: 'Xuất sắc', text: 'Xuất sắc! Bài làm hoàn hảo.', icon: 'star' as const, color: 'is-gold' },
  { label: 'Đạt yêu cầu', text: 'Đạt yêu cầu, cần cẩn thận hơn ở bước tính.', icon: 'check' as const, color: 'is-green' },
  { label: 'Cần rèn thêm', text: 'Cần rèn luyện thêm dạng bài tập này.', icon: 'alertCircle' as const, color: 'is-warn' },
]

// Helper phân tách lời phê văn bản và các nhãn huy hiệu
function parseFeedbackAndBadges(raw: string): { cleanText: string; badges: string[] } {
  if (!raw) return { cleanText: '', badges: [] }
  const regex = /\[(.*?)\]/g
  const badges: string[] = []
  let match: RegExpExecArray | null
  while ((match = regex.exec(raw)) !== null) {
    const candidate = match[1].trim()
    if (
      ['Xuất sắc', 'Đạt yêu cầu', 'Cần rèn thêm'].some((b) =>
        candidate.toLowerCase().includes(b.toLowerCase())
      )
    ) {
      if (candidate.toLowerCase().includes('xuất sắc') && !badges.includes('Xuất sắc')) {
        badges.push('Xuất sắc')
      } else if (candidate.toLowerCase().includes('đạt yêu cầu') && !badges.includes('Đạt yêu cầu')) {
        badges.push('Đạt yêu cầu')
      } else if (candidate.toLowerCase().includes('cần rèn thêm') && !badges.includes('Cần rèn thêm')) {
        badges.push('Cần rèn thêm')
      }
    }
  }
  const cleanText = raw.replace(/\[(Xuất sắc|Đạt yêu cầu|Cần rèn thêm)\]/gi, '').trim()
  return { cleanText, badges }
}

/** Nút mở khung nhỏ ở lớp trên cùng (không bị khung cuộn cắt); Esc và bấm ngoài tự đóng. */
function HeadPopover({ label, className, trigger, children }: { label: string; className: string; trigger: ReactNode; children: ReactNode }) {
  const id = useId()
  return (
    <>
      <button type="button" className={className} aria-label={label} title={label} popoverTarget={id}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const pop = e.currentTarget.nextElementSibling as HTMLElement
          pop.style.top = `${box.bottom + 4}px`
          pop.style.right = `${Math.max(8, Math.min(document.documentElement.clientWidth - box.right, document.documentElement.clientWidth - 268))}px`
        }}>{trigger}</button>
      <div id={id} popover="auto" className="grading-pop"
        onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }}
        onClick={(e) => { if ((e.target as HTMLElement).closest('button')) e.currentTarget.hidePopover() }}>
        {children}
      </div>
    </>
  )
}

const REVIEW_BATCH = 200

const ZOOMS = [1, 1.5, 2, 3, 4]

/** Khung xem ảnh bài làm: phủ kín màn, đứng trên Bảng điểm chi tiết. Esc do trang xử lý để đóng đúng lớp trên cùng. */
function ImageViewer({ name, urls, onClose }: { name: string; urls: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLImageElement>(null)
  // Điểm đang nhìn (tỉ lệ trên ảnh), giữ ở giữa khung khi đổi cỡ
  const focus = useRef([0.5, 0.5])
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [ratio, setRatio] = useState(0)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  function show(next: number) {
    if (next < 0 || next >= urls.length) return
    setIndex(next)
    setZoom(1)
    setRatio(0)
    setFailed(false)
  }
  function zoomTo(next: number | undefined, point?: { clientX: number; clientY: number }) {
    if (!next || !img.current || !stage.current) return
    const pic = img.current.getBoundingClientRect()
    const box = stage.current.getBoundingClientRect()
    focus.current = [
      ((point?.clientX ?? box.x + box.width / 2) - pic.x) / pic.width,
      ((point?.clientY ?? box.y + box.height / 2) - pic.y) / pic.height,
    ]
    setZoom(next)
  }

  // showModal nhớ nút đã bấm, close trả tiêu điểm về đó
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useLayoutEffect(() => {
    const box = stage.current!
    if (!img.current) return
    box.scrollLeft = focus.current[0] * img.current.offsetWidth - box.clientWidth / 2
    box.scrollTop = focus.current[1] * img.current.offsetHeight - box.clientHeight / 2
  }, [zoom])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      e.preventDefault()
      show(index + (e.key === 'ArrowRight' ? 1 : -1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index])

  const ready = ratio > 0 && !failed
  return (
    <dialog ref={dialog} className="grading-photo" aria-label={`Ảnh bài làm của ${name}`} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className="grading-photo-bar">
        <strong>{name}</strong>
        {urls.length > 1 && <>
          <button type="button" className="icon-btn" aria-label="Ảnh trước" title="Ảnh trước (Phím ←)" aria-disabled={index === 0} onClick={() => show(index - 1)}><Icon name="chevronLeft" size={16} /></button>
          <span aria-live="polite">{index + 1}/{urls.length}</span>
          <button type="button" className="icon-btn" aria-label="Ảnh sau" title="Ảnh sau (Phím →)" aria-disabled={index === urls.length - 1} onClick={() => show(index + 1)}><Icon name="chevronRight" size={16} /></button>
        </>}
        <span className="grading-photo-gap" />
        <button type="button" className="icon-btn" aria-label="Thu nhỏ" title="Thu nhỏ" aria-disabled={!ready || zoom === 1} onClick={() => zoomTo(ZOOMS[ZOOMS.indexOf(zoom) - 1])}>−</button>
        <button type="button" className="icon-btn" aria-label="Phóng to" title="Phóng to" aria-disabled={!ready || zoom === ZOOMS.at(-1)} onClick={() => zoomTo(ZOOMS[ZOOMS.indexOf(zoom) + 1])}>+</button>
        <button type="button" className="icon-btn" aria-label="Đóng ảnh" title="Đóng (Esc)" autoFocus onClick={onClose}><Icon name="close" size={16} /></button>
      </div>
      <div className="grading-photo-frame">
        <div ref={stage} className={`grading-photo-stage ${zoom > 1 ? 'is-zoomed' : ''}`}
          onPointerDown={(e) => {
            drag.current = e.pointerType === 'mouse' && e.button === 0
              ? { x: e.clientX, y: e.clientY, left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop, moved: false } : null
          }}
          onPointerMove={(e) => {
            const from = drag.current
            if (!from || !(e.buttons & 1)) return
            if (Math.abs(e.clientX - from.x) + Math.abs(e.clientY - from.y) > 4) from.moved = true
            e.currentTarget.scrollLeft = from.left - (e.clientX - from.x)
            e.currentTarget.scrollTop = from.top - (e.clientY - from.y)
          }}
          onClick={(e) => {
            if (drag.current?.moved) return
            if (e.target === img.current) zoomTo(zoom > 1 ? 1 : 2, e)
            else if (e.target === e.currentTarget) onClose()
          }}>
          {failed ? (
            <div className="grading-photo-note" role="alert">
              <p>Không tải được ảnh này. Kiểm tra mạng rồi thử lại; vẫn lỗi thì tải lại trang.</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>Thử lại</button>
            </div>
          ) : (
            <>
              {!ratio && <p className="grading-photo-note" role="status">Đang tải ảnh…</p>}
              <img key={`${index}-${attempt}`} ref={img} src={urls[index]} alt={`Ảnh bài làm ${index + 1}`} className="zoom-full-img" draggable={false}
                style={ratio ? { width: `calc(min(100cqw, 100cqh * ${ratio}) * ${zoom})` } : { position: 'absolute', opacity: 0 }}
                onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight || 1)}
                onError={() => setFailed(true)} />
            </>
          )}
        </div>
      </div>
    </dialog>
  )
}

export default function GradingPage({
  queue,
  onSaveGrade,
  canEditNotes,
  onReopen,
  onMarkReviewed,
  trackingSource,
  onRetaken,
  onTrackAssignment,
  onOpen,
  onToast,
  drafts: controlledDrafts,
  onDraftsChange,
  onDirtyChange,
  leaveGuardRef,
  onReload,
  refreshing,
  refreshError,
  headerSlot,
  initialId,
  onSelectId,
  target,
  onTargetOpened,
  newCount = 0,
}: {
  queue: GradingSubmission[]
  /** Mock: đổi ngay. Thật (C3-2): trả Promise, chỉ xong khi máy chủ xác nhận; lỗi → ném lỗi */
  /** notes: chỉ lời phê đã đổi, theo mã câu ('' = xóa) */
  onSaveGrade: (id: string, score: number, feedback: string, questionScores?: Record<string, number>, attemptNo?: number, status?: string, notes?: Record<string, string>) => void | Promise<void>
  /** Không bật thì lời phê từng câu chỉ đọc */
  canEditNotes?: boolean
  onReopen?: (id: string, attemptNo: number, feedback?: string, status?: string) => Promise<void>
  /** Có thì mới hiện mục "Máy đã chấm"; ném lỗi khi máy chủ từ chối */
  onMarkReviewed?: TeacherData['markReviewed']
  trackingSource?: TeacherData
  onRetaken?: (id: string, attemptNo: number) => void
  onTrackAssignment?: (id: string) => void
  /** Chế độ thật: mở bài nào thì tải câu hỏi + ảnh bài đó */
  onOpen?: (id: string) => void
  onToast: (msg: string) => void
  drafts?: GradingDraftMap
  onDraftsChange?: (next: GradingDraftMap | ((prev: GradingDraftMap) => GradingDraftMap)) => void
  onDirtyChange?: (dirty: boolean) => void
  leaveGuardRef?: MutableRefObject<((proceed: () => void) => void) | null>
  refreshing?: boolean
  refreshError?: string
  onReload?: () => void
  /** Chỗ trên thanh đầu trang chung; không truyền thì vẽ ngay trong trang */
  headerSlot?: HTMLElement | null
  /** Bài đang chấm trước khi F5 */
  initialId?: string
  onSelectId?: (id: string) => void
  /** Bài bấm từ chuông: có trong hàng đợi thì mở, rồi báo onTargetOpened */
  target?: { id: string; attemptNo: number }
  onTargetOpened?: () => void
  /** Số bài mới nộp chưa có trong danh sách đang mở */
  newCount?: number
}) {
  const compact = useCompactLayout(GRADING_COMPACT_QUERY)
  const { real, blockWrite } = useDataMode()
  const [localDrafts, setLocalDrafts] = useState<GradingDraftMap>({})
  const drafts = controlledDrafts ?? localDrafts
  const setDrafts = onDraftsChange ?? setLocalDrafts
  const draftsRef = useRef(drafts)
  draftsRef.current = drafts

  const restored = queue.find((q) => q.id === initialId)
  // autoGraded thiếu ở mọi bài: máy chủ chưa có dấu này hoặc lần này đọc dấu quá giờ
  const canReview = Boolean(onMarkReviewed) && queue.some((q) => q.autoGraded !== undefined)
  const tabFor = (q: GradingSubmission) => tabOf(q, canReview)
  const initialSubmission = restored ?? groupSubmissions(queue.filter((q) => q.status === 'pending')).ordered[0] ?? queue[0]
  const initialDraft = draftForAttempt(drafts, initialSubmission)

  // null = ô Tổng điểm đi theo tổng các câu (hoặc điểm đã lưu)
  const [totalInput, setTotalInput] = useState<string | null>(() => (initialDraft?.dirty ? initialDraft.totalInput : null))
  const [saveConfirm, setSaveConfirm] = useState<{ id: string; goNext: boolean; after?: () => void } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [staleGrade, setStaleGrade] = useState(false)
  const reloadGradeId = useRef<string | null>(null)
  const tx = renderMathMarkdown
  const [toolsOpen, setToolsOpen] = useState(false)
  const [pickedTab, setTabMode] = useState<GradingTab>(restored ? tabFor(restored) : 'pending')
  const tabMode = pickedTab === 'auto' && !canReview ? 'graded' : pickedTab
  const [examFilter, setExamFilter] = useState('all')
  const [classFilter, setClassFilter] = useState('all')
  const [selectedId, setSelectedId] = useState(initialSubmission?.id || '')
  // Chỉ các ô giáo viên đã đụng tới; ô khác đọc thẳng điểm của câu
  const [questionScores, setQuestionScores] = useState<ScoreEdits>(() => (initialDraft?.dirty ? initialDraft.questionScores : {}))
  // Có khóa = ô lời phê của câu đó đang mở
  const [noteEdits, setNoteEdits] = useState<Record<string, string>>(() => (initialDraft?.dirty && initialDraft.questionNotes) || {})
  const [feedback, setFeedback] = useState(() =>
    initialDraft?.dirty
      ? initialDraft.feedback
      : parseFeedbackAndBadges(initialSubmission?.feedback || '').cleanText
  )
  const [dirty, setDirty] = useState(() => Boolean(initialDraft?.dirty))
  const [pendingNav, setPendingNav] = useState<(() => void) | null>(null)
  const stayBtnRef = useRef<HTMLButtonElement>(null)
  const [toolsCollapsed, setToolsCollapsed] = useState(false)
  const [detailModalOpen, setDetailModalOpen] = useState(false)
  const [showFeedbackModal, setShowFeedbackModal] = useState(false)
  const [selectedTemplates, setSelectedTemplates] = useState<string[]>([])
  const [lastGradedId, setLastGradedId] = useState<string | null>(null)
  const [isEditingGraded, setIsEditingGraded] = useState(() => Boolean(initialDraft?.dirty && initialDraft.isEditingGraded))
  const [expandedQuestions, setExpandedQuestions] = useState<Record<number, boolean>>({})
  const [selectedBadges, setSelectedBadges] = useState<string[]>(() =>
    initialDraft?.dirty
      ? initialDraft.selectedBadges
      : parseFeedbackAndBadges(initialSubmission?.feedback || '').badges
  )
  const [matrixSelectedQNo, setMatrixSelectedQNo] = useState<number>(1)
  const [matrixShowAnswer, setMatrixShowAnswer] = useState<boolean>(true)
  const [matrixThptTab, setMatrixThptTab] = useState('I')
  // Bài đang tích ở mục Máy đã chấm
  const [picked, setPicked] = useState<string[]>([])

  // AL-04: Thêm các trạng thái mới
  const [studentQuery, setStudentQuery] = useState('')
  // Giữ tên cùng ảnh: đang lưu dở mà mở ảnh thì trang có thể đã sang em khác
  const [photos, setPhotos] = useState<{ name: string; urls: string[] } | null>(null)
  const [reopening, setReopening] = useState<{
    id: string; studentName: string; attemptNo: number; status: string; feedback?: string; unsaved: boolean
    retake?: { id: string; exam: NonNullable<AssignmentTrackingData['exam']>; row: AssignmentTrackingRow; latest: number }
  } | null>(null)
  const [openingRetake, setOpeningRetake] = useState(false)
  const [savedTeacherTemplates, setSavedTeacherTemplates] = useState<string[]>([
    'Bài làm tiến bộ rõ rệt, lưu ý câu tính toán cần đổi đơn vị trước.',
    'Lập luận chặt chẽ, trình bày sạch đẹp chuẩn mực.',
  ])
  const [newTemplateInput, setNewTemplateInput] = useState('')
  const [marking, setMarking] = useState(false)

  const questionsScrollRef = useRef<HTMLDivElement>(null)
  const drawerRef = useRef<HTMLDialogElement>(null)
  const nameRef = useRef<HTMLButtonElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLElement>(null)

  // G5-06: lọc theo ID bài / ID nhóm; hai bài / lớp trùng tên không bị gộp (nhãn thêm hậu tố ngắn)
  const uniqueExams = useMemo(() => filterOptions(queue, examKeyOf, (q) => q.examTitle), [queue])
  const uniqueClasses = useMemo(() => filterOptions(queue, classKeyOf, (q) => q.className), [queue])

  // Số đếm theo bài tập đang chọn; vẫn liệt kê mọi lớp để nút lớp đang chọn không biến mất khi đổi bài
  const examQueue = useMemo(
    () => (examFilter === 'all' ? queue : queue.filter((q) => examKeyOf(q) === examFilter)),
    [queue, examFilter]
  )
  const pendingCount = examQueue.filter((q) => q.status === 'pending').length
  const gradedCount = examQueue.filter((q) => tabFor(q) === 'graded').length
  const unreviewedCount = examQueue.filter((q) => tabFor(q) === 'auto' && !q.reviewedAt).length
  const classOptions = [
    { value: 'all', text: 'Tất cả lớp' },
    ...uniqueClasses.map(({ value, label }) => {
      const waiting = examQueue.filter((q) => q.status === 'pending' && classKeyOf(q) === value).length
      return { value, text: waiting ? `${label} · ${waiting}` : `${label} ✓` }
    }),
  ]
  const examTitles = new Map(uniqueExams.map((ex) => [ex.value, ex.label]))

  const matches = (q: GradingSubmission, classValue = classFilter, examValue = examFilter) =>
    (examValue === 'all' || examKeyOf(q) === examValue) &&
    (classValue === 'all' || classKeyOf(q) === classValue) &&
    matchesName(q, studentQuery)

  /** Bài của một mục, đúng thứ tự trên màn; ‹ ›, đổi lớp, đổi bài đều đi theo thứ tự này. */
  const listOf = (mode: GradingTab, classValue = classFilter, examValue = examFilter) => {
    const rows = queue.filter((q) => tabFor(q) === mode && matches(q, classValue, examValue))
    return mode === 'auto' ? { groups: [], ordered: orderAuto(rows) } : groupSubmissions(rows)
  }
  const list = useMemo(() => listOf(tabMode), [queue, examFilter, classFilter, tabMode, studentQuery, canReview])
  const filteredQueue = list.ordered
  // Nhóm cuối của ngăn danh sách ở Cần chấm và Đã chấm (máy đã ghi 0 điểm)
  const blankRows = tabMode === 'auto' ? [] : queue.filter((q) => q.isBlank && matches(q))
  const blankStudents = new Set(blankRows.map((q) => q.studentId)).size

  const currentIdx = Math.max(0, filteredQueue.findIndex((q) => q.id === selectedId))
  const candidate = filteredQueue[currentIdx] || filteredQueue[0]
  const draftAnchor = useRef<GradingSubmission | undefined>(candidate)
  const updated = queue.find((q) => q.id === draftAnchor.current?.id)
  const draftChanged = dirty && selectedId === draftAnchor.current?.id &&
    (!updated || updated.attemptNumber !== draftAnchor.current?.attemptNumber || updated.status !== draftAnchor.current?.status)
  const current = draftChanged ? draftAnchor.current : candidate
  if (!draftChanged) draftAnchor.current = current
  const currentIdRef = useRef(current?.id)
  currentIdRef.current = current?.id
  const selectedIdRef = useRef(selectedId)
  selectedIdRef.current = selectedId

  useEffect(() => {
    if (current) onSelectId?.(current.id)
  }, [current?.id, onSelectId])

  useEffect(() => {
    const id = reloadGradeId.current
    if (!id) return
    reloadGradeId.current = null
    const refreshed = queue.find((row) => row.id === id)
    if (refreshed) {
      setTabMode(tabFor(refreshed))
      setSelectedId(refreshed.id)
    }
  }, [queue])

  useEffect(() => {
    const row = target && queue.find((q) => q.id === target.id && (q.attemptNumber ?? 1) >= target.attemptNo)
    if (!row) return
    onTargetOpened?.()
    setStudentQuery('')
    setExamFilter('all')
    setClassFilter('all')
    setDetailModalOpen(false)
    setToolsOpen(false)
    setIsEditingGraded(false)
    setTabMode(tabFor(row))
    setSelectedId(row.id)
  }, [target, queue])

  useEffect(() => {
    if (current) onOpen?.(current.id)
  }, [current?.id, current?.loaded, onOpen])

  useEffect(() => {
    if (!current) return
    if (draftChanged) return
    setStaleGrade(false)
    const savedDraft = draftForAttempt(draftsRef.current, current)
    // Nháp của lượt làm cũ: bỏ, không áp vào lượt mới
    if (!savedDraft && getGradingDraft(draftsRef.current, current.id)) clearCurrentDraft(current.id)
    setSaveError('')
    setSaveConfirm(null)
    if (savedDraft && savedDraft.dirty) {
      setTotalInput(savedDraft.totalInput)
      setQuestionScores(savedDraft.questionScores)
      setNoteEdits(savedDraft.questionNotes ?? {})
      setFeedback(savedDraft.feedback)
      setSelectedBadges(savedDraft.selectedBadges)
      setIsEditingGraded(savedDraft.isEditingGraded || current.status === 'graded')
      setDirty(true)
    } else {
      resetInputs()
      setDirty(false)
      setIsEditingGraded(false)
    }

    setShowFeedbackModal(false)
    setSelectedTemplates([])
    setExpandedQuestions({})
    setMatrixSelectedQNo(current.questions[0]?.no || 1)
    setMatrixThptTab('I')
    if (questionsScrollRef.current) {
      if (!compact) questionsScrollRef.current.scrollTop = 0
    }
  }, [current?.id, updated?.loaded ?? current?.loaded])

  // Màn hẹp: đổi bài thì đưa đầu bài làm vào tầm nhìn
  const shownId = useRef(current?.id)
  useEffect(() => {
    if (shownId.current === current?.id) return
    shownId.current = current?.id
    if (!compact) return
    const still = document.documentElement.dataset.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    paperRef.current?.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' })
  }, [current?.id])

  /** Trả các ô về đúng số đã lưu của lượt đang mở. */
  function resetInputs() {
    setTotalInput(null)
    setQuestionScores({})
    setNoteEdits({})
    // Tách lời phê văn bản và các nhãn huy hiệu
    const { cleanText, badges } = parseFeedbackAndBadges(current?.feedback || '')
    setFeedback(cleanText)
    setSelectedBadges(badges)
  }

  const persistDraft = useCallback((patch: Partial<GradingDraft>) => {
    if (!current) return
    const nextDraft: GradingDraft = {
      totalInput: 'totalInput' in patch ? patch.totalInput! : totalInput,
      questionScores: patch.questionScores ?? questionScores,
      questionNotes: patch.questionNotes ?? noteEdits,
      feedback: patch.feedback ?? feedback,
      selectedBadges: patch.selectedBadges ?? selectedBadges,
      isEditingGraded: patch.isEditingGraded ?? isEditingGraded,
      dirty: patch.dirty ?? true,
      attemptNo: current.attemptNumber,
    }
    setDrafts((prev) => saveGradingDraft(prev, current.id, nextDraft))
  }, [current, totalInput, questionScores, noteEdits, feedback, selectedBadges, isEditingGraded, setDrafts])

  const clearCurrentDraft = useCallback((id: string) => {
    setDrafts((prev) => clearGradingDraft(prev, id))
  }, [setDrafts])

  const sectionGroups = useMemo(() => {
    const groups = new Map<string, { key: string; title: string; questions: GradingQuestionItem[] }>()
    for (const q of current?.questions ?? []) {
      const roman = q.part?.roman ?? (q.part === undefined ? (q.type.includes('Trắc nghiệm') ? 'I' : /Đúng|Sai/.test(q.type) ? 'II' : /ngắn|Trả lời/.test(q.type) ? 'III' : '') : '')
      const key = roman || 'other'
      if (!groups.has(key)) groups.set(key, { key, title: roman ? `Phần ${roman}${q.part?.title ? `: ${q.part.title}` : ''}` : 'Câu khác', questions: [] })
      groups.get(key)!.questions.push(q)
    }
    return [...groups.values()]
  }, [current])

  const selectedMatrixQ = useMemo(() => {
    if (!current || !current.questions.length) return null
    return current.questions.find((q) => q.no === matrixSelectedQNo) || current.questions[0]
  }, [current, matrixSelectedQNo])

  const questions = (current?.questions ?? []) as Question[]
  // Chỉ mở ô điểm câu khi cổng dữ liệu báo lưu được (máy chủ chưa có gói, bài chưa tải: khóa)
  const canSaveScores = Boolean((current as { canSaveQuestionScores?: boolean } | undefined)?.canSaveQuestionScores) &&
    questions.every((q) => q.exerciseId)
  const canNote = Boolean(canEditNotes) && questions.every((q) => q.exerciseId)
  const plan = current ? gradePlan(current, questionScores, totalInput, canSaveScores) : null
  const totalScore = plan && Number.isFinite(plan.total) ? plan.total : 0
  const maxTotalScore = 10
  const totalText = totalInput ?? (plan && Number.isFinite(plan.total) ? String(plan.total).replace('.', ',') : '')
  const scoreOf = (q: GradingQuestionItem) => pointsOf(q, questionScores)
  const unseen = (q: Question) => isUnseen(q, questionScores)
  const hasPhotos = Boolean(current?.images?.length || current?.submissionPath)
  const statusOf = (q: Question) => questionStatus(q, questionScores, hasPhotos)
  // Ô điểm để trống thì chỗ khác cũng ghi "—", không ghi 0
  const shownScore = (q: Question) => (scoreText(q, questionScores) === '' ? '—' : fmtPoints(scoreOf(q)))
  const noQuestionScores = current?.status === 'graded' && !current.autoGraded && questions.length > 0 && questions.every((q) => q.teacherScore == null)

  const sectionBreakdown = current && sectionGroups.length > 0 && (current.isThpt || (!real && sectionGroups.some((g) => g.key !== 'other')))
    ? sectionGroups.map((group) => ({ key: group.key, sectionName: group.title,
        score: group.questions.reduce((sum, q) => sum + scoreOf(q), 0),
        maxScore: group.questions.reduce((sum, q) => sum + q.maxScore, 0), questionCount: group.questions.length,
        note: group.key === 'other' ? 'Giáo viên xem lại' : 'Điểm từng câu' }))
    : null

  // Thống kê phân tích kết quả bài làm cho chế độ Đã chấm
  const reviewStats = useMemo(() => {
    if (!current) return { correct: 0, total: 0, percent: 0 }
    const correct = questions.filter((q) => statusOf(q).result === 'correct').length
    const percent = maxTotalScore > 0 ? Math.round((totalScore / maxTotalScore) * 100) : 0
    return { correct, total: questions.length, percent }
  }, [current, questionScores, totalScore, maxTotalScore])

  const requestLeave = useCallback((proceed: () => void) => {
    if (!shouldConfirmLeaveCurrent(dirty)) {
      proceed()
      return
    }
    setPendingNav(() => proceed)
  }, [dirty])

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    if (!onDirtyChange) return
    return () => onDirtyChange(false)
  }, [onDirtyChange])

  useEffect(() => {
    if (!leaveGuardRef) return
    leaveGuardRef.current = requestLeave
    return () => { leaveGuardRef.current = null }
  }, [leaveGuardRef, requestLeave])

  useEffect(() => {
    if (!dirty && !hasDirtyGradingDraft(drafts)) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty, drafts])

  useEffect(() => {
    if (pendingNav) stayBtnRef.current?.focus()
  }, [pendingNav])

  function selectStudent(id: string) {
    if (shouldConfirmSwitchStudent(dirty, current?.id, id)) {
      setPendingNav(() => () => setSelectedId(id))
      return
    }
    setSelectedId(id)
  }

  function openDrawer() {
    const dialog = drawerRef.current
    if (!dialog || dialog.open) return
    const area = areaRef.current?.getBoundingClientRect()
    if (area) {
      const top = Math.max(0, area.top)
      dialog.style.setProperty('--drawer-left', `${area.left}px`)
      dialog.style.setProperty('--drawer-top', `${top}px`)
      dialog.style.setProperty('--drawer-height', `${Math.min(area.height, window.innerHeight - top)}px`)
    }
    dialog.showModal()
    const row = dialog.querySelector<HTMLElement>('.grading-student-row.is-selected')
    row?.focus({ preventScroll: true })
    row?.scrollIntoView({ block: 'nearest' })
  }

  // Trả focus ngay trong lượt bấm: hộp hỏi chưa lưu (nếu có) lấy focus sau đó
  function closeDrawer() {
    if (!drawerRef.current?.open) return
    drawerRef.current.close()
    nameRef.current?.focus({ preventScroll: true })
  }

  function openFromList(q: GradingSubmission) {
    closeDrawer()
    if (tabFor(q) === tabMode) selectStudent(q.id)
    else requestLeave(() => {
      setTabMode(tabFor(q))
      setIsEditingGraded(false)
      setSelectedId(q.id)
    })
  }

  /** Mở bài tập gần đây: em chờ chấm trước, không còn ai chờ thì em nộp mới nhất. */
  function openRecent(exam: { key: string; latest: GradingSubmission }) {
    closeDrawer()
    requestLeave(() => {
      const first = listOf('pending', classFilter, exam.key).ordered.find(isWaiting) ?? exam.latest
      setStudentQuery('')
      setExamFilter(exam.key)
      setTabMode(tabFor(first))
      setIsEditingGraded(false)
      setSelectedId(first.id)
    })
  }

  async function markReviewed(rows: GradingSubmission[]) {
    if (!onMarkReviewed || !rows.length || marking) return
    setMarking(true)
    const items = rows.map((q) => ({ id: q.id, attemptNo: q.attemptNumber ?? 1 }))
    let done = 0
    try {
      // Máy chủ nhận tối đa 200 bài mỗi lần
      for (; done < items.length; done += REVIEW_BATCH) await onMarkReviewed(items.slice(done, done + REVIEW_BATCH))
      setPicked([])
    } catch (e) {
      onToast(`${done ? `Mới đánh dấu được ${done}/${items.length} bài, ${items.length - done} bài còn lại thì chưa` : 'Chưa đánh dấu được'}: ${examActionError(e)}`)
    } finally {
      setMarking(false)
    }
  }

  function openDetail(q?: GradingQuestionItem) {
    if (q) {
      setMatrixThptTab(sectionGroups.find((g) => g.questions.includes(q))?.key ?? 'I')
      setMatrixSelectedQNo(q.no)
    }
    setToolsOpen(false)
    setDetailModalOpen(true)
  }

  function goToQuestion(q: Question) {
    const card = document.getElementById(`grade-q-${q.no}`)
    if (!card) return openDetail(q)
    card.focus({ preventScroll: true })
    card.scrollIntoView({ block: 'start' })
  }

  function switchTab(status: GradingTab) {
    if (tabMode === status) return
    requestLeave(() => {
      setTabMode(status)
      setIsEditingGraded(false)
      const first = listOf(status).ordered[0]
      if (first) setSelectedId(first.id)
    })
  }

  // Gửi điểm + nhận xét, chỉ báo "Đã lưu" khi cổng dữ liệu trả OK; lỗi (sai điểm, RLS chặn, mất mạng) → báo, giữ nguyên chữ đã gõ
  async function submitCurrent(goNext: boolean, after?: () => void, confirmed = false): Promise<boolean> {
    if (!current || !plan || saving) return false
    if (draftChanged) {
      setSaveError('Lượt làm đã đổi hoặc bài không còn trong hàng đợi. Điểm và nhận xét đang gõ vẫn được giữ; hãy sao lại trước khi bỏ nháp để xem lượt mới.')
      return false
    }
    if (real && !current.loaded) {
      setSaveError('Bài làm chưa tải xong, chờ một chút rồi lưu.')
      return false
    }
    const { total: score, scores, warnings } = plan
    if (!(score >= 0 && score <= 10)) {
      setSaveError('Điểm phải là số từ 0 đến 10.')
      onToast('Chưa lưu được: Điểm phải là số từ 0 đến 10.')
      return false
    }
    const id = current.id
    if (warnings.length && !confirmed) {
      setSaveConfirm({ id, goNext, after })
      return false
    }
    // Gộp văn bản lời phê và các huy hiệu đã chọn (huy hiệu chưa có chỗ lưu ở chế độ thật)
    const finalFeedback = (
      feedback.trim() +
      (!real && selectedBadges.length > 0 ? ' ' + selectedBadges.map((b) => `[${b}]`).join(' ') : '')
    ).trim()
    const next = tabMode === 'pending' ? nextToGrade(queue, current, classFilter, studentQuery)
      : tabMode === 'auto' ? filteredQueue[currentIdx + 1] ?? filteredQueue[currentIdx - 1] : undefined
    const notes = canNote ? changedNotes(questions, noteEdits) : {}
    const selectedAtSave = selectedId
    setSaving(true)
    setSaveError('')
    try {
      await onSaveGrade(id, score, finalFeedback, scores, current.attemptNumber, current.status === 'graded' ? 'checked' : 'done',
        ...(Object.keys(notes).length ? [notes] : []))
      setLastGradedId(id)
      clearCurrentDraft(id)
      onToast(`Đã lưu ${formatScore(score)} điểm cho ${current.studentName}.`)
      // Màn đã sang bài khác thì không đụng ô của bài đó (lúc đổi bài đã tự nạp lại)
      if (!currentIdRef.current || currentIdRef.current === id) {
        setTotalInput(null)
        setQuestionScores({})
        setNoteEdits({})
        setDirty(false)
        setShowFeedbackModal(false)
        setIsEditingGraded(false)
      }
      // Màn hẹp: lưu được thì đóng bảng, kẻo che bài kế và dễ lưu nhầm điểm máy
      if (selectedIdRef.current === selectedAtSave) setToolsOpen(false)
      // Giáo viên tự chọn bài khác trong lúc chờ thì không kéo đi
      if (goNext && selectedIdRef.current === selectedAtSave) {
        if (next && tabMode === 'auto') setSelectedId(next.id)
        else if (next) goToNext(current, next)
        else {
          setTabMode('graded')
          setStudentQuery('')
          setSelectedId(id)
          if (tabMode === 'pending') onToast('Đã chấm hết, không còn bài nào chờ.')
        }
      }
      after?.()
      return true
    } catch (e) {
      const msg = examActionError(e)
      setStaleGrade((e as { code?: string })?.code === 'P5035')
      setSaveError(msg)
      onToast(`Chưa lưu được: ${msg}`)
      return false
    } finally {
      setSaving(false)
    }
  }

  /** Sang bài kế: đang lọc mà bài kế nằm ngoài bộ lọc thì đổi bộ lọc theo, và nói rõ. */
  function goToNext(done: GradingSubmission, next: GradingSubmission) {
    const exam = examKeyOf(done)
    const nextExam = examKeyOf(next)
    const classText = (q: GradingSubmission) => (real ? q.className : `Lớp ${q.className}`)
    const changesClass = classFilter !== 'all' && classKeyOf(next) !== classFilter
    if (examFilter !== 'all') setExamFilter(nextExam)
    if (changesClass) setClassFilter(classKeyOf(next))
    if (!matchesName(next, studentQuery)) setStudentQuery('')
    setSelectedId(next.id)
    if (nextExam !== exam) {
      // Đề còn bài ở lớp khác thì chỉ mới xong ở lớp đang lọc
      const left = queue.some((q) => q.id !== done.id && isWaiting(q) && examKeyOf(q) === exam)
      onToast(`Đã xong ${examTitles.get(exam)}${left ? ` ở ${classText(done)}` : ''}, sang ${examTitles.get(nextExam)}.`)
    } else if (changesClass) onToast(`Đã xong ${classText(done)}, sang ${classText(next)}.`)
  }

  async function openReopening() {
    if (!current || current.attemptNumber == null || openingRetake || current.canReopen === false) return
    const request = {
      id: current.id, studentName: current.studentName, attemptNo: current.attemptNumber,
      status: current.status === 'graded' ? 'checked' : 'done',
      feedback: dirty && feedback.trim() !== parseFeedbackAndBadges(current.feedback).cleanText ? feedback.trim() : undefined,
      unsaved: dirty,
    }
    if (!current.commonExam || !trackingSource || !current.examId) {
      setReopening(request)
      return
    }
    setOpeningRetake(true)
    try {
      const data = await trackingSource.assignmentTracking(current.examId)
      const row = data?.rows.find((item) => item.studentId === current.studentId)
      if (!data?.exam || !row?.canGrade || !row.canReopen || data.exam.answersOpen) {
        throw new Error('Không thể cho làm lại. Hãy kiểm tra quyền chấm và giờ công bố đáp án.')
      }
      if (row.attemptNo !== request.attemptNo || row.status !== request.status) {
        throw new Error('Lượt này đã đổi, hãy tải lại trang chấm.')
      }
      setReopening({ ...request, retake: { id: current.examId, exam: data.exam, row, latest: latestActiveExtension(data.rows) } })
    } catch (error) {
      onToast(examActionError(error))
    } finally {
      setOpeningRetake(false)
    }
  }

  async function handleConfirmSaveAndContinue() {
    const action = pendingNav
    if (!action) return
    await submitCurrent(false, action)
    setPendingNav(null)
  }

  function handleConfirmDiscardAndContinue() {
    const action = pendingNav
    if (current) clearCurrentDraft(current.id)
    resetInputs()
    setDirty(false)
    setPendingNav(null)
    action?.()
  }

  const submitCurrentRef = useRef(submitCurrent)
  submitCurrentRef.current = submitCurrent

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Đang xem ảnh: phím chỉ dành cho khung ảnh, không chuyển em hay lưu điểm
      if (photos) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setPhotos(null) }
        return
      }
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') {
        if (pendingNav) { e.preventDefault(); setPendingNav(null); return }
        if (saveConfirm) { e.preventDefault(); setSaveConfirm(null); return }
        if (showFeedbackModal) { e.preventDefault(); setShowFeedbackModal(false); return }
        if (detailModalOpen) { e.preventDefault(); setDetailModalOpen(false); return }
      }
      if (detailModalOpen) return
      if (pendingNav || saveConfirm) return
      const targetEl = e.target as HTMLElement | null
      const tag = targetEl?.tagName
      const inField = tag === 'INPUT' || tag === 'TEXTAREA'
      if (e.key === 'ArrowRight' && (!inField || e.altKey) && currentIdx < filteredQueue.length - 1) {
        e.preventDefault()
        selectStudent(filteredQueue[currentIdx + 1].id)
      } else if (e.key === 'ArrowLeft' && (!inField || e.altKey) && currentIdx > 0) {
        e.preventDefault()
        selectStudent(filteredQueue[currentIdx - 1].id)
      } else if (
        e.key === 'Enter' &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !detailModalOpen &&
        !showFeedbackModal &&
        !targetEl?.closest('.top-header, .chatbot-dock, .modal-backdrop, .cs-menu, .tool-sheet') &&
        tag !== 'TEXTAREA' &&
        tag !== 'BUTTON' &&
        tag !== 'A' &&
        tag !== 'SELECT' &&
        !document.querySelector('.modal-backdrop')
      ) {
        if (tabMode === 'pending' || isEditingGraded) {
          e.preventDefault()
          if (compact) { setToolsCollapsed(false); setToolsOpen(true) }
          else void submitCurrentRef.current(true)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [currentIdx, filteredQueue, dirty, detailModalOpen, showFeedbackModal, tabMode, isEditingGraded, compact, pendingNav, saveConfirm, photos])

  function updateQuestionScore(q: Question, raw: string) {
    if (!canSaveScores || saving) return
    if (parsePoints(raw, q.maxScore) === null) {
      onToast(`${questionLabel(q)}: điểm từ 0 đến ${fmtPoints(q.maxScore)}, tối đa 3 số lẻ.`)
      return
    }
    const nextScores = { ...questionScores, [questionKey(q)]: raw }
    setQuestionScores(nextScores)
    setDirty(true)
    setSaveError('')
    persistDraft({ questionScores: nextScores })
  }

  function scoreInput(q: Question) {
    return (
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={`Điểm ${questionLabel(q)}`}
        disabled={!canSaveScores || saving || q.maxScore === 0}
        title={!canSaveScores ? 'Bài này chưa sửa được điểm từng câu. Chấm bằng ô Tổng điểm.'
          : q.maxScore === 0 ? 'Cộng điểm câu này ở ô Tổng điểm.' : undefined}
        placeholder="—"
        value={scoreText(q, questionScores)}
        onChange={(e) => updateQuestionScore(q, e.target.value)}
      />
    )
  }

  function closeNote(key: string) {
    const { [key]: _, ...rest } = noteEdits
    setNoteEdits(rest)
    if (dirty) persistDraft({ questionNotes: rest })
  }

  function noteBox(q: Question) {
    const key = questionKey(q)
    const saved = q.teacherNote ?? ''
    const text = noteEdits[key]
    const editable = canNote && !isReviewMode
    const open = () => setNoteEdits({ ...noteEdits, [key]: saved })
    if (editable && text !== undefined) {
      return (
        <div className="q-note is-open">
          <textarea
            rows={2}
            autoFocus={text === saved}
            aria-label={`Lời phê ${questionLabel(q)}`}
            placeholder="Lời phê cho câu này..."
            disabled={saving}
            value={text}
            onChange={(e) => {
              const next = { ...noteEdits, [key]: e.target.value }
              setNoteEdits(next)
              setDirty(true)
              setSaveError('')
              persistDraft({ questionNotes: next })
            }}
          />
          <button type="button" className="btn-link small" disabled={saving} onClick={() => closeNote(key)}>Hủy</button>
          <small className="muted">{current?.commonExam
            ? 'Học sinh đã nộp thấy ngay khi lưu. Đừng ghi đáp án khi còn em chưa thi xong.'
            : 'Học sinh thấy ngay khi lưu.'}</small>
        </div>
      )
    }
    if (saved) {
      return (
        <div className="q-note">
          <div className="q-note-text"><strong>Lời phê:</strong> {saved}</div>
          {editable && <button type="button" className="btn-link small" aria-label={`Sửa lời phê ${questionLabel(q)}`} disabled={saving} onClick={open}>Sửa</button>}
        </div>
      )
    }
    return editable && (
      <button type="button" className="btn-link small q-note-add" aria-label={`Thêm lời phê ${questionLabel(q)}`} disabled={saving} onClick={open}>+ Lời phê</button>
    )
  }

  function handleApplySelectedTemplates() {
    if (selectedTemplates.length === 0) return
    const combined = selectedTemplates.join(' ')
    const nextFeedback = feedback.trim() ? `${feedback.trim()} ${combined}` : combined
    setFeedback(nextFeedback)
    setDirty(true)
    persistDraft({ feedback: nextFeedback, dirty: true })
    setShowFeedbackModal(false)
    setSelectedTemplates([])
    onToast(`Đã chèn ${selectedTemplates.length} câu nhận xét mẫu.`)
  }

  function toggleTemplate(tpl: string) {
    setSelectedTemplates((prev) =>
      prev.includes(tpl) ? prev.filter((t) => t !== tpl) : [...prev, tpl]
    )
  }

  function toggleQuestionExpand(no: number) {
    setExpandedQuestions((prev) => ({ ...prev, [no]: !prev[no] }))
  }

  /** Ảnh riêng của một câu tự luận */
  const essayPhoto = (item: GradingQuestionItem) => item.imageUrl && (
    <button type="button" className="essay-image-thumb-card" title="Bấm để phóng to ảnh bài làm viết tay" onClick={() => setPhotos({ name: current!.studentName, urls: [item.imageUrl!] })}>
      <img src={item.imageUrl} alt="Ảnh bài làm tự luận viết tay" className="essay-thumb-img" />
      <span className="essay-thumb-overlay">
        <Icon name="search" size={14} />
        <span>Phóng to ảnh bài làm viết tay</span>
      </span>
    </button>
  )

  // Chế độ đang hiển thị: Đang chấm mới (Pending/Editing) hay Đang xem bài đã chấm (Review)
  const isReviewMode = tabMode !== 'pending' && !isEditingGraded && !draftChanged

  const canTrack = Boolean(current?.examId && onTrackAssignment)
  const reopenNote = !current ? ''
    : current.canReopen === false ? 'Bài này không mở cho làm lại được.'
    : current.attemptNumber == null ? 'Chưa rõ lượt làm nên chưa mở lại được.'
    : real && !current.loaded ? 'Chờ bài tải xong mới mở lại được.'
    : saving || openingRetake ? 'Đang xử lý, chờ một chút.'
    : current.retriesLeft !== undefined ? `Còn ${current.retriesLeft} lượt làm lại` : ''
  const headInfo = current ? [
    `Lần ${current.attemptNumber || 1}`, classText(current.className), current.examTitle, `Nộp ${current.submittedAt}`,
    `Làm ${Number.isFinite(current.durationMinutes) ? `${num(current.durationMinutes, 0)} phút` : '—'}`,
    ...(current.isOldVersion ? [`Đề hiện hành: Bản ${current.currentVersion || 2}`] : []),
  ].join(' · ') : ''

  const reloadButton = onReload && (
    <button type="button" className="btn-secondary btn-xs grading-reload" disabled={refreshing} onClick={onReload}
      aria-label={refreshing ? 'Đang tải…' : 'Làm mới'} title={refreshing ? 'Đang tải…' : 'Làm mới'} aria-busy={refreshing}>
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8M21 3v5h-5" />
      </svg>
    </button>
  )

  const headerBar = (
    <>
      <h1 className="grading-header-title">Chấm bài</h1>
      <div className="grading-count-tabs" role="group" aria-label="Trạng thái bài nộp">
        <button type="button" aria-pressed={tabMode === 'pending'} onClick={() => switchTab('pending')}>Cần chấm {pendingCount}</button>
        {canReview && (
          <button type="button" aria-pressed={tabMode === 'auto'} title={unreviewedCount ? `${unreviewedCount} bài chưa xem` : undefined} onClick={() => switchTab('auto')}>
            Máy <span className="slim-hide">đã </span>chấm{unreviewedCount > 0 && <small> {unreviewedCount}</small>}
          </button>
        )}
        <button type="button" aria-pressed={tabMode === 'graded'} onClick={() => switchTab('graded')}>Đã chấm {gradedCount}</button>
      </div>

      <div className="grading-exam-select-wrap">
        <select
          className="grading-exam-native-select"
          aria-label="Chọn bài tập"
          value={examFilter}
          onChange={(e) => {
            const nextVal = e.target.value
            if (nextVal === examFilter) return
            requestLeave(() => {
              setExamFilter(nextVal)
              const firstMatch = listOf(tabMode, classFilter, nextVal).ordered[0]
              if (firstMatch) setSelectedId(firstMatch.id)
            })
          }}
        >
          <option value="all">Tất cả bài tập ({uniqueExams.length})</option>
          {uniqueExams.map((ex) => (
            <option key={ex.value} value={ex.value}>
              {ex.label}
            </option>
          ))}
        </select>
      </div>
    </>
  )

  const listRow = (q: GradingSubmission) => {
    const isSelected = current?.id === q.id
    return (
      <button
        key={q.id}
        type="button"
        className={`grading-student-row ${isSelected ? 'is-selected' : ''}`}
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => openFromList(q)}
      >
        <strong className="grading-student-name">{q.studentName}</strong>
        <span className="grading-row-tags">
          {q.id === lastGradedId && tabMode === 'graded' && <span className="just-graded-tag">Vừa chấm ✨</span>}
          {q.isLate && <span className="pill is-warn grading-flag">Nộp trễ</span>}
          {q.isBlank && <span className="pill is-bad grading-flag">Nộp trắng</span>}
          {tabMode === 'auto' && !!q.reviewCount && <span className="pill is-warn grading-flag">{q.reviewCount} câu cần xem lại</span>}
          {tabMode === 'auto' && <span className={`grading-reviewed ${q.reviewedAt ? 'is-seen' : ''}`}>{q.reviewedAt ? `✓ Đã xem ${dayMonth(q.reviewedAt)}` : 'Chưa xem'}</span>}
          {q.status === 'graded' && q.score !== null && <span className="grading-score-pill is-graded">{formatScore(q.score)}</span>}
        </span>
        <span className="grading-student-meta">{real ? q.className : `Lớp ${q.className}`}{tabMode === 'auto' && ` · ${examTitles.get(examKeyOf(q))}`}</span>
        <span className="grading-student-meta grading-student-time">{q.submittedAt}</span>
      </button>
    )
  }
  const noRowsText = studentQuery.trim() ? 'Không tìm thấy học sinh phù hợp.'
    : tabMode === 'auto' ? 'Chưa có bài nào máy tự chấm xong trong bộ lọc này.'
    : tabMode === 'pending' ? 'Tuyệt vời! Không còn bài nào chờ chấm.'
    : 'Chưa có bài nào được chấm xong trong bộ lọc này.'

  const recent = recentExams(queue, classFilter)
  const unreviewed = tabMode === 'auto' ? filteredQueue.filter((q) => !q.reviewedAt) : []
  const pickedRows = unreviewed.filter((q) => picked.includes(q.id))

  return (
    <div className="page-block grading-viewport">
      {headerSlot ? createPortal(headerBar, headerSlot) : headerBar}
      {refreshError && <div className="grading-notice" role="alert">{refreshError}</div>}
      {newCount > 0 && <div className="grading-notice is-new" role="status">
        <span>Có {newCount} bài mới nộp{dirty && '. Điểm đang gõ vẫn được giữ khi tải lại'}</span>
        <button type="button" className="btn-secondary btn-xs" disabled={refreshing} onClick={onReload}>{refreshing ? 'Đang tải…' : 'Tải lại danh sách'}</button>
      </div>}
      {draftChanged && <div className="grading-notice" role="alert">Lượt làm đã đổi hoặc không còn trong hàng đợi. Nháp vẫn được giữ. <button type="button" onClick={() => { clearCurrentDraft(current!.id); setDirty(false); resetInputs() }}>Bỏ nháp để xem lượt mới</button></div>}

      {/* Bài làm (rộng) + Công cụ chấm (chỉ khi chấm hoặc sửa bài) */}
      <div
        ref={areaRef}
        className={`grading-work ${isReviewMode || !current ? 'is-single' : toolsCollapsed ? 'no-right' : ''}`}
      >
        {/* CỘT 2: NỘI DUNG BÀI LÀM (CHẾ ĐỘ CHẤM BÀI vs PHIẾU KẾT QUẢ ĐÃ CHẤM) */}
        {current ? (
          <section ref={paperRef} className="panel grading-mid-col" aria-label="Bài làm của học sinh">
            <div className="grading-mid-head">
              <div className="grading-pager">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={currentIdx <= 0}
                  onClick={() => selectStudent(filteredQueue[currentIdx - 1].id)}
                  aria-label="Học sinh trước"
                  title="Học sinh trước (Phím ←)"
                >
                  <Icon name="chevronLeft" size={15} />
                </button>
                <h2 className="grading-student-headline">
                  <button ref={nameRef} type="button" className="grading-name-btn" aria-haspopup="dialog" title={`${current.studentName} · Mở danh sách bài nộp`} onClick={openDrawer}>
                    <span>{current.studentName}{filteredQueue.length > 0 && ` · ${currentIdx + 1}/${filteredQueue.length}`}</span>
                    <Icon name="chevronDown" size={15} />
                  </button>
                </h2>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={currentIdx >= filteredQueue.length - 1}
                  onClick={() => selectStudent(filteredQueue[currentIdx + 1].id)}
                  aria-label="Học sinh kế tiếp"
                  title="Học sinh kế tiếp (Phím →)"
                >
                  <Icon name="chevronRight" size={15} />
                </button>
              </div>

              <div className="grading-head-info">
                {current.isLate && <span className="pill is-warn grading-flag">Nộp trễ{current.dueDate && ` · hạn ${current.dueDate}`}</span>}
                {current.isBlank && <span className="pill is-bad grading-flag">Nộp trắng</span>}
                {dirty && <span className="pill is-warn">Chưa lưu</span>}
                {current.isOldVersion && (
                  <span
                    className="badge-new-ver"
                    title="Học sinh nộp theo Bản 1; đề thi đã cập nhật lên Bản 2 mới hơn"
                  >
                    Làm bản cũ (Bản {current.assignmentVersion || 1}) ⚡
                  </span>
                )}
                <small className="muted grading-student-sub" title={headInfo}>{headInfo}</small>
              </div>

              <div className="grading-mid-actions">
                {isReviewMode && (
                  <button
                    type="button"
                    className="btn-secondary btn-xs"
                    onClick={() => setIsEditingGraded(true)}
                    title="Mở chế độ sửa lại điểm hoặc nhận xét"
                  >
                    <Icon name="edit" size={13} />
                    <span>Sửa điểm bài này</span>
                  </button>
                )}
                {tabMode === 'auto' && isReviewMode && (current.reviewedAt
                  ? <span className="grading-reviewed is-seen">✓ Đã xem {dayMonth(current.reviewedAt)}</span>
                  : <button type="button" className="btn-primary btn-xs" disabled={marking} title={real ? 'Đánh dấu đã xem bài máy chấm' : 'Bản xem mẫu: chưa lưu thật'} onClick={() => void markReviewed([current])}>
                      <Icon name="check" size={13} /><span>Đánh dấu đã xem</span>
                    </button>)}
                {!!current.images?.length && (
                  <button type="button" className="btn-secondary btn-xs" aria-label={`Ảnh bài làm (${current.images.length})`} title="Bấm để phóng to" onClick={() => setPhotos({ name: current.studentName, urls: current.images! })}>
                    Ảnh ({current.images.length})
                  </button>
                )}
                {reloadButton}
                {(canTrack || onReopen) && (
                  <HeadPopover label="Việc khác" className="btn-secondary btn-xs grading-more" trigger={<Icon name="more" size={16} />}>
                    {canTrack && (
                      <button type="button" disabled={saving} onClick={() => {
                        const open = () => onTrackAssignment!(current.examId!)
                        if (dirty) setPendingNav(() => open)
                        else open()
                      }}>Danh sách học sinh</button>
                    )}
                    {onReopen && current.canReopen !== false && (
                      <button type="button"
                        disabled={saving || openingRetake || current.attemptNumber == null || (real && !current.loaded)}
                        onClick={openReopening}>Cho làm lại</button>
                    )}
                    {onReopen && reopenNote && <small className="muted">{reopenNote}</small>}
                  </HeadPopover>
                )}
              </div>
            </div>

            <ResultGroups questions={questions} edits={questionScores} hasPhotos={hasPhotos} onPick={goToQuestion} />

            {/* A. GIAO DIỆN XEM PHIẾU KẾT QUẢ KHI ĐÃ CHẤM (REVIEW MODE: BỐ CỤC CHIA ĐÔI SPLIT VIEW) */}
            {isReviewMode ? (
              <div
                key={`review-${tabMode}-${current?.id}`}
                className="grading-review-split-container tab-motion-slide-fade"
              >
                {/* CỘT TRÁI: ĐIỂM SỐ NỔI BẬT & CÁC CHỈ SỐ PHÂN TÍCH (Cố định, không cuộn) */}
                <aside className="review-sidebar-col" aria-label="Tổng quan điểm và chỉ số">
                  {/* 1. Thẻ Điểm chính thức Hero Box siêu to */}
                  <div className="review-hero-score-box">
                    <span className="review-hero-score-title">Điểm chính thức</span>
                    <div className="review-big-score-row">
                      <strong className="review-score-huge">{formatScore(totalScore)}</strong>
                      <span className="review-score-max">/ {formatScore(maxTotalScore)}</span>
                    </div>
                    {/* Thước đo phần trăm điểm trực quan */}
                    <div className="review-progress-track" title={`Đạt ${reviewStats.percent}% tổng điểm`}>
                      <div
                        className="review-progress-fill"
                        style={{ width: `${Math.min(100, Math.max(0, reviewStats.percent))}%` }}
                      />
                    </div>
                    <span className="review-progress-caption">Đạt {reviewStats.percent}% tổng điểm bài thi</span>
                  </div>

                  {/* 2. Danh sách chỉ số thống kê phẳng nổi bật */}
                  <div className="review-metric-cards-list">
                    <div className="review-metric-card is-correct">
                      <div className="review-metric-card-head">
                        <Icon name="check" size={15} />
                        <span>Số câu đúng</span>
                      </div>
                      <strong className="review-metric-card-val">
                        {reviewStats.correct}/{reviewStats.total} câu
                      </strong>
                    </div>

                    <div className="review-metric-card is-time">
                      <div className="review-metric-card-head">
                        <Icon name="clock" size={15} />
                        <span>Thời gian làm bài</span>
                      </div>
                      <strong className="review-metric-card-val">
                        {Number.isFinite(current.durationMinutes) ? `${num(current.durationMinutes, 0)} phút` : '—'}
                      </strong>
                    </div>
                  </div>

                  {/* 3. Thẻ Huy hiệu bài thi dạng Label đẹp mắt */}
                  <div className="review-badges-box">
                    <div className="review-badges-title-row">
                      <Icon name="star" size={14} />
                      <strong>Huy hiệu bài thi</strong>
                    </div>
                    <div className="review-badges-list">
                      {selectedBadges.length > 0 ? (
                        selectedBadges.map((badgeName) => {
                          const tag = QUICK_EVAL_TAGS.find((t) => t.label === badgeName)
                          return (
                            <span key={badgeName} className={`review-badge-pill ${tag?.color || 'is-teal'}`}>
                              <Icon name={tag?.icon || 'star'} size={13} />
                              <span>{badgeName}</span>
                            </span>
                          )
                        })
                      ) : (
                        <span className="small muted">Chưa gắn huy hiệu cho bài này</span>
                      )}
                    </div>
                  </div>

                  {/* Cụm 2 nút hành động ở chân cột: Xuất PDF & Sửa điểm bài làm */}
                  <div className="review-action-stack">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => (real ? blockWrite() : onToast(`Đã xuất phiếu điểm PDF cho ${current.studentName}.`))}
                      title={`Xuất phiếu điểm PDF cho ${current.studentName}`}
                    >
                      <Icon name="download" size={13} />
                      <span>Xuất phiếu PDF</span>
                    </button>
                    <button
                      type="button"
                      className="btn-primary grading-save-btn"
                      onClick={() => setIsEditingGraded(true)}
                      title="Mở giao diện sửa lại điểm hoặc nhận xét"
                    >
                      <Icon name="edit" size={13} />
                      <span>Sửa lại điểm</span>
                    </button>
                  </div>
                </aside>

                {/* CỘT PHẢI: LỜI PHÊ Ở TRÊN + BẢNG TÓM TẮT CÂU HỎI Ở DƯỚI (1 VIEW DUY NHẤT) */}
                <main className="review-content-col" aria-label="Chi tiết kết quả bài làm">
                  {/* Phần trên: Hộp Lời phê của thầy/cô (Cố định, trang trọng, không bị cuộn) */}
                  <div className="review-feedback-quote-box">
                    <div className="quote-head">
                      <div className="row-gap" style={{ gap: '6px' }}>
                        <Icon name="edit" size={15} />
                        <strong>Lời phê của thầy/cô</strong>
                      </div>
                      <button
                        type="button"
                        className="btn-link small"
                        onClick={() => setIsEditingGraded(true)}
                      >
                        Chỉnh sửa lời phê ✎
                      </button>
                    </div>
                    <blockquote className="quote-text">
                      "{feedback || (real || current.autoGraded ? 'Chưa có nhận xét.' : 'Bài làm đạt yêu cầu, nắm vững kiến thức cơ bản.')}"
                    </blockquote>
                  </div>

                  {/* Phần dưới: Bảng câu hỏi (Cấu trúc THPT: Phần I, II, III / Bình thường: 3 câu đầu) */}
                  <div className="review-questions-scroll-area" ref={questionsScrollRef}>
                    <div className="review-section-title-row">
                      <div className="row-gap" style={{ gap: '6px' }}>
                        <strong style={{ fontSize: '13.5px' }}>Bảng chi tiết các câu đã chấm</strong>
                        {noQuestionScores && <span className="pill is-warn">Chưa có điểm từng câu</span>}
                        <span className="small muted">
                          {sectionBreakdown ? '(Cấu trúc đề chuẩn THPT)' : '(Hiển thị 3 câu đầu)'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn-link small review-view-detail-btn"
                        onClick={() => openDetail()}
                        title="Mở bảng điểm chi tiết ma trận câu hỏi & đối chiếu đáp án"
                      >
                        <Icon name="eye" size={13} />
                        <span>Chi tiết bài làm ↗</span>
                      </button>
                    </div>

                    {sectionBreakdown ? (
                      // 1. CẤU TRÚC ĐỀ THPT: Hiển thị tóm tắt Phần I, Phần II, Phần III siêu gọn gàng
                      <div className="review-thpt-sections-list">
                        {sectionBreakdown.map((sec, idx) => {
                          const tabTarget = sec.key
                          const targetQuestions = sectionGroups.find((g) => g.key === tabTarget)?.questions ?? []

                          return (
                            <div
                              key={idx}
                              className="review-thpt-section-card clickable-card"
                              onClick={() => {
                                setMatrixThptTab(tabTarget)
                                if (targetQuestions[0]) setMatrixSelectedQNo(targetQuestions[0].no)
                                setDetailModalOpen(true)
                              }}
                              title={`Bấm để mở xem chi tiết & đối chiếu đáp án ${sec.sectionName}`}
                            >
                              <div className="review-sec-info">
                                <strong className="review-sec-title">{sec.sectionName}</strong>
                                <small className="muted">
                                  {sec.note} · {sec.questionCount} câu
                                </small>
                              </div>
                              <div className="row-gap" style={{ gap: '8px' }}>
                                <div className="review-sec-score-badge">
                                  <strong className="txt-teal">{fmtPoints(sec.score)}</strong>
                                  <span className="muted">/ {fmtPoints(sec.maxScore)} đ</span>
                                </div>
                                <Icon name="chevronRight" size={14} className="muted" />
                              </div>
                            </div>
                          )
                        })}

                        <div
                          className="review-thpt-hint-box"
                          style={{ cursor: 'pointer' }}
                          onClick={() => openDetail()}
                          title="Bấm để mở bảng điểm chi tiết"
                        >
                          <span className="small muted">
                            💡 Bấm nút <strong>"Chi tiết bài làm ↗"</strong> ở trên hoặc từng phần để mở bảng xem chi tiết trắc nghiệm &amp; tự luận.
                          </span>
                        </div>
                      </div>
                    ) : (
                      // 2. BÀI THÔNG THƯỜNG: Chỉ hiển thị 3 câu đầu tiên
                      <div className="review-q-accordion-list">
                        {current.questions.slice(0, 3).map((q) => {
                          const scoreVal = scoreOf(q)
                          const status = statusOf(q)
                          const isExpanded = !!expandedQuestions[q.no]

                          return (
                            <div key={q.no} className="review-q-item">
                              <button
                                type="button"
                                className="review-q-head-btn"
                                onClick={() => toggleQuestionExpand(q.no)}
                              >
                                <div className="row-gap" style={{ gap: '8px' }}>
                                  <span className={`pill ${status.tone}`}>{status.text}</span>
                                  <strong className="review-q-title">
                                    {questionLabel(q)} <span className="muted small font-normal">· {q.type}</span>
                                  </strong>
                                </div>

                                <div className="row-gap" style={{ gap: '10px' }}>
                                  <strong className="review-q-score-tag">
                                    {fmtPoints(scoreVal)} / {fmtPoints(q.maxScore)} đ
                                  </strong>
                                  <span className={`tree-chevron-wrap ${isExpanded ? 'is-open' : ''}`}>
                                    <Icon name="chevronRight" size={14} />
                                  </span>
                                </div>
                              </button>

                              {isExpanded && (
                                <div className="review-q-body-expanded">
                                  <p className="grading-q-prompt" style={{ marginBottom: '8px' }}>
                                    {tx(q.prompt)}
                                  </p>
                                  {q.items?.length ? (
                                    <AnswerItems items={q.items} render={tx} />
                                  ) : (
                                    <div className="q-compare">
                                      <div className="q-answer-box is-student">
                                        <small className="q-box-caption">Bài làm học sinh</small>
                                        <div className="q-box-content">{tx(q.studentAnswer)}</div>
                                      </div>
                                      <div className="q-answer-box is-correct">
                                        <small className="q-box-caption">Đáp án đúng</small>
                                        <div className="q-box-content">{tx(q.correctAnswer)}</div>
                                      </div>
                                    </div>
                                  )}
                                  <Solution text={q.methodMd} />
                                </div>
                              )}
                            </div>
                          )
                        })}

                        {current.questions.length > 3 && (
                          <div className="review-more-hint">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              style={{ width: '100%', marginTop: '4px' }}
                              onClick={() => openDetail()}
                            >
                              <Icon name="eye" size={13} />
                              <span>Xem toàn bộ {current.questions.length} câu trong bảng điểm chi tiết ↗</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </main>
              </div>
            ) : (
              // B. GIAO DIỆN CHẤM BÀI ĐỐI CHIẾU SONG SONG (PENDING / EDITING)
              <div
                key={`pending-${tabMode}-${current?.id}`}
                ref={questionsScrollRef}
                className="questions-list grading-q-scroll tab-motion-slide-fade"
              >
                {isEditingGraded && (
                  <div className="editing-banner">
                    <span className="small">
                      ⚠️ Bạn đang ở chế độ <strong>Sửa điểm/nhận xét bài đã chấm</strong>.
                    </span>
                    <button
                      type="button"
                      className="btn-secondary btn-xs"
                      onClick={() => requestLeave(() => setIsEditingGraded(false))}
                    >
                      Hủy sửa
                    </button>
                  </div>
                )}

                {real && !current.loaded && (
                  <p className="muted small grading-load-line" role="status">
                    {current.loadError ? `Không tải được bài làm: ${current.loadError}` : 'Đang tải bài làm...'}
                  </p>
                )}
                {current.questions.map((item) => {
                  const status = statusOf(item)
                  return (
                    <div key={item.no} id={`grade-q-${item.no}`} tabIndex={-1} className="q-box grading-q-card">
                      <div className="grading-q-card-head">
                        <div className="row-gap" style={{ gap: '8px', flexWrap: 'wrap' }}>
                          <strong>
                            {questionLabel(item)} ({fmtPoints(item.maxScore)} điểm)
                            <span className="muted grading-q-type-label"> · {item.type}</span>
                          </strong>
                          <span className={`pill ${status.tone}`} style={{ fontSize: '11px' }}>{status.text}</span>
                        </div>
                      </div>

                      <p className="grading-q-prompt">{tx(item.prompt)}</p>

                      {/* Hiển thị danh sách phương án lựa chọn cho câu trắc nghiệm */}
                      {item.options && item.options.length > 0 && (
                        <div className="mcq-option-row" style={{ marginBottom: '8px' }}>
                          {item.options.map((opt, oIdx) => {
                            const optKey = opt.slice(0, 1)
                            const isChosen = item.studentAnswer?.includes(optKey) || item.studentAnswer === opt
                            const isCorrectKey = item.correctAnswer?.includes(optKey) || item.correctAnswer === opt
                            return (
                              <div
                                key={oIdx}
                                className={`mcq-option-chip ${
                                  isCorrectKey ? 'is-correct-key' : isChosen ? 'is-chosen' : ''
                                }`}
                              >
                                {tx(opt)} {isCorrectKey ? ' ✓ (Đáp án)' : isChosen ? ' (Học sinh chọn)' : ''}
                              </div>
                            )
                          })}
                        </div>
                      )}

                      {/* 2 Cột so sánh song song đối chiếu */}
                      {item.items?.length ? (
                        <div className="q-items-block">
                          <AnswerItems items={item.items} render={tx} />
                          {/* Ảnh bài làm tự luận của học sinh (nếu có) */}
                          {essayPhoto(item)}
                        </div>
                      ) : (
                        <div className="q-compare">
                          <div className="q-answer-box is-student">
                            <small className="q-box-caption">Bài làm của học sinh</small>
                            <div className="q-box-content">{tx(item.studentAnswer)}</div>

                            {/* Ảnh bài làm tự luận của học sinh (nếu có) */}
                            {essayPhoto(item)}
                          </div>
                          <div className="q-answer-box is-correct">
                            <small className="q-box-caption">Đáp án đúng</small>
                            <div className="q-box-content">{tx(item.correctAnswer)}</div>
                          </div>
                        </div>
                      )}

                      <Solution key={current.id} text={item.methodMd} fold />

                      {/* Ô nhập điểm câu & Lời phê */}
                      <div className="q-score-footer">
                        {noteBox(item)}
                        <label className="q-score-editor">
                          <span>Điểm:</span>
                          {scoreInput(item)}
                          <span className="muted">/ {fmtPoints(item.maxScore)}</span>
                        </label>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        ) : (
          <section ref={paperRef} className="panel grading-mid-col grading-empty" aria-label="Bài làm của học sinh">
            <p className="muted" role="status">{noRowsText}</p>
            {tabMode === 'pending' && blankStudents > 0 && (
              <p>
                {blankStudents} em nộp trắng, đã ghi 0 điểm ·{' '}
                <button type="button" className="btn-link" onClick={() => openFromList(blankRows[0])}>Xem</button>
              </p>
            )}
            <div className="grading-mid-actions">
              <button ref={nameRef} type="button" className="btn-secondary btn-sm" aria-haspopup="dialog" onClick={openDrawer}>Mở danh sách bài nộp</button>
              {reloadButton}
            </div>
          </section>
        )}

        {/* CỘT 3: CÔNG CỤ CHẤM (CHỈ HIỂN THỊ KHI Ở TAB CẦN CHẤM HOẶC KHI ĐANG SỬA BÀI) */}
        {!isReviewMode && current && (
          <ToolSheet open={toolsOpen} onClose={() => setToolsOpen(false)} title="Rà soát điểm & Nhận xét"
            desktopClassName="grading-tools-host" compactQuery={GRADING_COMPACT_QUERY}>
          <aside
            className={`panel grading-tools-col ${toolsCollapsed ? 'is-collapsed' : ''}`}
            aria-label="Công cụ chấm"
          >
            {toolsCollapsed ? (
              <div className="grading-rail-inner">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setToolsCollapsed(false)}
                  title="Mở rộng công cụ chấm"
                  aria-label="Mở rộng công cụ chấm"
                >
                  <Icon name="panelRightOpen" size={18} />
                </button>
                <span className="grading-rail-label">Công cụ chấm</span>
              </div>
            ) : (
              <>
                <div className="panel-head grading-tools-head">
                  <h3>Công cụ chấm</h3>
                  <button
                    type="button"
                    className="icon-btn icon-btn-xs"
                    onClick={() => compact ? setToolsOpen(false) : setToolsCollapsed(true)}
                    title="Thu gọn công cụ chấm"
                    aria-label="Thu gọn công cụ chấm"
                  >
                    <Icon name="panelRightClose" size={15} />
                  </button>
                </div>

                <div className="grading-tools-scroll-body">
                  {/* 1. TỔNG ĐIỂM SIÊU TO & NỔI BẬT */}
                  <div className="grading-total-highlight-card">
                    <label className="grading-total-label" htmlFor="real-total-score">Tổng điểm (thang 10)</label>
                    <div className="grading-total-val-row">
                      <input
                        id="real-total-score"
                        data-testid="grading-total-score"
                        className="grading-total-input"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="—"
                        disabled={saving}
                        value={totalText}
                        onChange={(e) => {
                          const val = e.target.value
                          setTotalInput(val)
                          setDirty(true)
                          setSaveError('')
                          persistDraft({ totalInput: val })
                        }}
                      />
                      <span className="grading-max-score">/ 10</span>
                    </div>
                    {!!plan?.unseen.length && (current.status === 'pending' || !!plan.scores) && (
                      <small className="grading-total-note is-warn" role="status" title={plan.unseen.map(questionLabel).join(', ')}>Còn {plan.unseen.length} câu chưa xem</small>
                    )}
                    {plan?.overrides && (
                      <small className="grading-total-note">
                        Gõ tay, khác tổng các câu ({fmtPoints(plan.sum!)}).{' '}
                        <button type="button" className="btn-link small" disabled={saving} onClick={() => {
                          setTotalInput(null)
                          setDirty(true)
                          persistDraft({ totalInput: null })
                        }}>Dùng tổng các câu</button>
                      </small>
                    )}
                    {noQuestionScores && <small className="grading-total-note">Chưa có điểm từng câu.</small>}
                    {canSaveScores && questions.some((q) => q.maxScore === 0) && (
                      <small className="grading-total-note">Có câu máy không chia điểm (tự luận, điền khuyết): cộng điểm phần đó ở ô này.</small>
                    )}
                    {!canSaveScores && (!real || current.loaded) && (
                      <small className="grading-total-note">Bài này chưa sửa được điểm từng câu: chấm bằng ô này.</small>
                    )}
                    {Number.isFinite(current.autoSuggested) && (
                      <button
                        type="button"
                        className="btn-link small"
                        disabled={saving}
                        title={current.isThpt ? 'Tổng điểm THPT phần trắc nghiệm, đúng/sai, trả lời ngắn' : 'Số câu đúng / số câu máy chấm × 10, làm tròn 0,25'}
                        onClick={() => {
                          const val = String(current.autoSuggested).replace('.', ',')
                          setTotalInput(val)
                          setDirty(true)
                          setSaveError('')
                          persistDraft({ totalInput: val })
                        }}
                      >
                        Dùng điểm máy chấm ({formatScore(current.autoSuggested)})
                      </button>
                    )}
                    {saveError && (
                      <div className="grading-save-error" role="alert">
                        <p style={{ margin: 0 }}>{saveError}</p>
                        {(staleGrade || saveError.includes('Lượt này đã đổi')) && onReload && (
                          <button type="button" className="btn-link small" onClick={() => {
                            reloadGradeId.current = current.id
                            onReload()
                          }} style={{ marginTop: '4px' }}>
                            Tải lại trang chấm
                          </button>
                        )}
                      </div>
                    )}
                    {current.heldFeedback && (
                      <div className="q-box" style={{ marginTop: '8px' }}>
                        <strong style={{ fontSize: '12px' }}>Nhận xét lượt trước{current.answersOpen === false && ' (đang giữ tới giờ công bố)'}</strong>
                        <p style={{ margin: '4px 0 0', fontSize: '12.5px', whiteSpace: 'pre-wrap' }}>{current.heldFeedback}</p>
                      </div>
                    )}
                  </div>

                  {/* 2. CHI TIẾT ĐIỂM (Tự động thích ứng Đề chuẩn THPT vs Tự luận) */}
                  <div className="grading-detail-box">
                    <div className="grading-detail-head">
                      <span className="grading-detail-title">Chi tiết điểm</span>
                      <button
                        type="button"
                        className="btn-link small grading-modal-trigger"
                        onClick={() => openDetail()}
                      >
                        Bảng điểm chi tiết ↗
                      </button>
                    </div>

                    {sectionBreakdown ? (
                      // Đề chuẩn THPT (Phần I, II, III tổng hợp)
                      <div className="grading-section-list">
                        {sectionBreakdown.map((sec, idx) => (
                          <div key={idx} className="grading-section-row">
                            <div className="grading-sec-info">
                              <strong>{sec.sectionName}</strong>
                              <small className="muted">{sec.note}</small>
                            </div>
                            <div className="grading-sec-score">
                              <strong>{fmtPoints(sec.score)}</strong>
                              <span className="muted">/ {fmtPoints(sec.maxScore)}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      // Đề tự luận thông thường (liệt kê câu gọn gàng)
                      <div className="grading-detail-rows">
                        {current.questions.slice(0, 4).map((q) => (
                          <div key={q.no} className="grading-detail-row">
                            <span>{questionLabel(q)}</span>
                            <strong>
                              {shownScore(q)} / {fmtPoints(q.maxScore)}
                            </strong>
                          </div>
                        ))}
                        {current.questions.length > 4 && (
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            style={{ width: '100%', marginTop: '4px' }}
                            onClick={() => openDetail()}
                          >
                            Xem thêm {current.questions.length - 4} câu khác ↗
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* 3. KHUNG NHẬN XÉT THÔNG MINH (Smart Comment Box) */}
                  <div className="smart-comment-box">
                    {/* Tầng 1: Header công cụ + Nút Gợi ý nhanh */}
                    <div className="smart-comment-head">
                      <span className="smart-comment-title">
                        <Icon name="edit" size={13} />
                        <span>Nhận xét cho học sinh</span>
                      </span>
                      <button
                        type="button"
                        className="smart-suggest-btn"
                        onClick={() => setShowFeedbackModal(true)}
                        title="Mở bảng gợi ý nhận xét mẫu"
                      >
                        <Icon name="sparkles" size={13} />
                        <span>Gợi ý nhanh</span>
                      </button>
                    </div>

                    {/* Tầng 2: Vùng nhập textarea chuyên dụng */}
                    <div className="smart-comment-body">
                      <textarea
                        rows={3}
                        className="smart-textarea"
                        disabled={saving}
                        value={feedback}
                        onChange={(e) => {
                          const val = e.target.value
                          setFeedback(val)
                          setDirty(true)
                          persistDraft({ feedback: val, dirty: true })
                        }}
                        placeholder="Gõ nhận xét hoặc bấm 'Gợi ý nhanh' để chọn lời phê chuẩn mực..."
                      />
                    </div>

                    {/* Tầng 3: Huy hiệu đánh giá nhanh (Quick Evaluation Badges dạng Toggle Label) */}
                    <div className="smart-comment-footer">
                      <span className="small muted">Huy hiệu:</span>
                      <div className="smart-badge-row">
                        {real ? <DevLock note="Huy hiệu chưa có chỗ lưu trong CSDL" /> : QUICK_EVAL_TAGS.map((tag) => {
                          const isSelected = selectedBadges.includes(tag.label)
                          return (
                            <button
                              key={tag.label}
                              type="button"
                              className={`smart-eval-tag ${tag.color} ${isSelected ? 'is-active' : ''}`}
                              onClick={() => {
                                const nextBadges = selectedBadges.includes(tag.label)
                                  ? selectedBadges.filter((b) => b !== tag.label)
                                  : [...selectedBadges, tag.label]
                                setSelectedBadges(nextBadges)
                                setDirty(true)
                                persistDraft({ selectedBadges: nextBadges, dirty: true })
                              }}
                              title={
                                isSelected
                                  ? `Bỏ chọn huy hiệu: ${tag.label}`
                                  : `Gắn huy hiệu: ${tag.label}`
                              }
                            >
                              <Icon name={tag.icon} size={11} />
                              <span>{tag.label}</span>
                              {isSelected && <span className="tag-check-mark">✓</span>}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* CHÂN CỘT: NÚT LƯU CỐ ĐỊNH & CHO LÀM LẠI */}
                <div className="grading-tools-fixed-footer" style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn-primary grading-save-btn"
                    style={{ flex: 1 }}
                    disabled={saving}
                    onClick={() => void submitCurrent(true)}
                  >
                    <span>{saving ? 'Đang lưu...' : isEditingGraded ? 'Lưu thay đổi (Enter ↵)' : 'Lưu & Tiếp (Enter ↵)'}</span>
                    <Icon name="chevronRight" size={16} />
                  </button>
                </div>
              </>
            )}
          </aside>
          </ToolSheet>
        )}
      </div>
      <dialog
        ref={drawerRef}
        className="grading-drawer"
        aria-label="Danh sách bài nộp"
        onCancel={(e) => { e.preventDefault(); closeDrawer() }}
        onClick={(e) => { if (e.target === e.currentTarget) closeDrawer() }}
      >
        <div className="grading-drawer-body">
          <div className="grading-drawer-head">
            <div className="grading-drawer-title">
              <h2>Danh sách bài nộp</h2>
              <button type="button" className="icon-btn" aria-label="Đóng danh sách" onClick={closeDrawer}>
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="grading-drawer-filters">
              <input
                placeholder="Tìm tên học sinh..."
                aria-label="Tìm tên học sinh"
                value={studentQuery}
                onChange={(e) => {
                  const nextQ = e.target.value
                  if (dirty && current && !matchesName(current, nextQ)) {
                    closeDrawer()
                    requestLeave(() => setStudentQuery(nextQ))
                    return
                  }
                  setStudentQuery(nextQ)
                }}
              />
              <select
                aria-label="Lọc theo lớp"
                value={classFilter}
                onChange={(e) => {
                  const v = e.target.value
                  if (dirty) closeDrawer()
                  requestLeave(() => {
                    setClassFilter(v)
                    const first = listOf(tabMode, v).ordered[0]
                    if (first) setSelectedId(first.id)
                  })
                }}
              >
                {classOptions.map((c) => <option key={c.value} value={c.value}>{c.text}</option>)}
              </select>
            </div>
          </div>
          <div className="grading-drawer-list">
            {recent.length > 0 && (
              <section className="grading-recent" aria-label="Bài tập nộp gần nhất">
                <h3 className="grading-group-head"><span>{recent.length} bài gần nhất{classFilter !== 'all' && ` · ${classOptions.find((c) => c.value === classFilter)?.text.split(' ·')[0].replace(' ✓', '')}`}</span></h3>
                {recent.map((exam) => (
                  <button key={exam.key} type="button" onClick={() => openRecent(exam)}>
                    <span>{examTitles.get(exam.key)}</span>
                    <small>{exam.students} em · {exam.latest.submittedAt}</small>
                  </button>
                ))}
              </section>
            )}
            {tabMode === 'auto' && filteredQueue.length > 0 && (
              <section aria-label="Bài máy đã chấm">
                <div className="grading-auto-bar">
                  <label>
                    <input type="checkbox" disabled={!unreviewed.length} checked={!!unreviewed.length && pickedRows.length === unreviewed.length}
                      onChange={(e) => setPicked(e.target.checked ? unreviewed.map((q) => q.id) : [])} />
                    <span>Chọn hết bài chưa xem</span>
                  </label>
                  <button type="button" className="btn-primary btn-xs" disabled={!pickedRows.length || marking} onClick={() => void markReviewed(pickedRows)}>
                    Đánh dấu đã xem{pickedRows.length > 0 && ` (${pickedRows.length})`}
                  </button>
                  {!real && <small className="muted">Bản xem mẫu: dấu "Đã xem" chưa lưu thật.</small>}
                </div>
                {filteredQueue.map((q) => (
                  <div key={q.id} className="grading-auto-row">
                    <input type="checkbox" aria-label={`Chọn bài của ${q.studentName}, ${q.examTitle}`} disabled={!!q.reviewedAt}
                      checked={pickedRows.includes(q)} onChange={(e) => setPicked(e.target.checked ? [...picked, q.id] : picked.filter((id) => id !== q.id))} />
                    {listRow(q)}
                  </div>
                ))}
              </section>
            )}
            {list.groups.map((group) => (
              <section key={group.key} aria-label={examTitles.get(group.key)}>
                <h3 className="grading-group-head">
                  <span>{examTitles.get(group.key)}</span>
                  <span>{group.rows.length} em {tabMode === 'pending' ? 'chờ' : 'đã chấm'}</span>
                </h3>
                {group.rows.map(listRow)}
              </section>
            ))}
            {blankRows.length > 0 && (
              <section aria-label="Bài nộp trắng">
                <h3 className="grading-group-head"><span>Nộp trắng, máy đã ghi 0 điểm ({blankRows.length})</span></h3>
                {blankRows.map(listRow)}
              </section>
            )}
            {!filteredQueue.length && !blankRows.length && <p className="muted grading-drawer-none">{noRowsText}</p>}
          </div>
        </div>
      </dialog>

      {compact && !isReviewMode && current && <div className="compact-action-bar grading-review-bar"><span><strong>{formatScore(totalScore)}</strong><small>điểm tạm tính</small></span><button type="button" className="btn-primary" onClick={() => { setToolsCollapsed(false); setToolsOpen(true) }}>Rà soát điểm & Nhận xét →</button></div>}

      {/* 3. MODAL MA TRẬN BẢNG ĐIỂM CHI TIẾT (Master-Detail Split View: 35% Thao tác chọn câu & 65% Preview đối chiếu) */}
      {detailModalOpen && current && (
        <div
          className="modal-backdrop review-full-exam-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Bảng điểm chi tiết"
          onClick={(e) => e.target === e.currentTarget && setDetailModalOpen(false)}
        >
          <div className="modal-card grading-matrix-modal">
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '10px' }}>
                <span className="title-badge compact-badge">
                  <Icon name="sliders" size={18} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: '16.5px' }}>
                    Bảng điểm chi tiết — {current.studentName}
                  </h2>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>
                    {current.examTitle} · {classText(current.className)} · Tổng điểm:{' '}
                    <strong className="txt-teal" style={{ fontSize: '13px' }}>
                      {formatScore(totalScore)} / {formatScore(maxTotalScore)} đ
                    </strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setDetailModalOpen(false)}
                aria-label="Đóng"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="modal-body grading-matrix-body matrix-split-body">
              {/* CỘT TRÁI (35%): THAO TÁC CHỌN CÂU & NHẬP ĐIỂM */}
              <div className="matrix-col-left">
                <ResultGroups questions={questions} edits={questionScores} hasPhotos={hasPhotos} selectedNo={selectedMatrixQ?.no} onPick={openDetail} />
                {sectionBreakdown ? (
                  // A. ĐỀ CHUẨN THPT: 3 TAB CHUYỂN NHANH TRÊN ĐỈNH
                  <div className="matrix-thpt-container">
                    <div className="matrix-thpt-tabs">
                      {sectionGroups.map((group) => <button key={group.key} type="button"
                        className={`matrix-thpt-tab-btn ${matrixThptTab === group.key ? 'is-active' : ''}`}
                        onClick={() => { setMatrixThptTab(group.key); if (group.questions[0]) setMatrixSelectedQNo(group.questions[0].no) }}>
                        <strong>{group.title}</strong><span>{group.questions.length} câu</span>
                      </button>)}
                    </div>
                    <div className="matrix-q-cards-scroll"><div className="matrix-q-grid-inputs">
                      {(sectionGroups.find((g) => g.key === matrixThptTab) ?? sectionGroups[0])?.questions.map((q) => <div key={q.no}
                        aria-label={questionLabel(q)} className={`matrix-q-item-input ${selectedMatrixQ?.no === q.no ? 'is-selected' : ''} ${unseen(q) ? 'is-pending' : scoreOf(q) === q.maxScore ? 'is-full' : scoreOf(q) === 0 ? 'is-zero' : 'is-partial'}`}
                        onClick={() => setMatrixSelectedQNo(q.no)}>
                        <div className="matrix-q-input-head"><strong>{questionLabel(q)}</strong>
                          <span className={`tab-chip pill ${statusOf(q).tone}`}>{statusOf(q).text}</span>
                        </div>
                        {isReviewMode ? <div className="matrix-q-score-static-pill"><strong className="static-score-val">{fmtPoints(scoreOf(q))}</strong><span className="static-score-slash">/ {fmtPoints(q.maxScore)} đ</span></div>
                          : <div className="matrix-q-input-row" onClick={(e) => e.stopPropagation()}>{scoreInput(q)}<span>/ {fmtPoints(q.maxScore)} đ</span></div>}
                      </div>)}
                    </div></div>
                  </div>
                ) : (
                  // B. BÀI TẬP BÌNH THƯỜNG: LƯỚI THẺ CÂU GỌN GÀNG
                  <div className="matrix-normal-container">
                    <div className="matrix-q-cards-scroll">
                      <div className="matrix-q-grid-inputs">
                        {current.questions.map((q) => {
                            const scoreNum = scoreOf(q)
                            const isFull = scoreNum === q.maxScore
                            const isZero = scoreNum === 0
                            const isSelected = selectedMatrixQ?.no === q.no

                            return (
                              <div
                                key={q.no}
                                className={`matrix-q-item-input ${isSelected ? 'is-selected' : ''} ${
                                  unseen(q) ? 'is-pending' : isFull ? 'is-full' : isZero ? 'is-zero' : 'is-partial'
                                }`}
                                onClick={() => setMatrixSelectedQNo(q.no)}
                              >
                                <div className="matrix-q-input-head">
                                  <strong>{questionLabel(q)}</strong>
                                  <span className="matrix-type-tag" title={q.type}>
                                    {q.type}
                                  </span>
                                </div>
                                {isReviewMode ? (
                                  <div className="matrix-q-score-static-pill">
                                    <strong className="static-score-val">
                                      {fmtPoints(scoreOf(q))}
                                    </strong>
                                    <span className="static-score-slash">/ {fmtPoints(q.maxScore)} đ</span>
                                  </div>
                                ) : (
                                  <div
                                    className="matrix-q-input-row"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {scoreInput(q)}
                                    <span>/ {fmtPoints(q.maxScore)} đ</span>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* CỘT PHẢI (65%): VÙNG PREVIEW ĐỐI CHIẾU ĐỀ BÀI & BÀI LÀM */}
              {selectedMatrixQ ? (
                <div className="matrix-col-right">
                  {/* Thanh Header Preview: Tên câu + Công tắc Bật/Tắt đáp án chuẩn */}
                  <div className="matrix-preview-head">
                    <div className="row-gap" style={{ gap: '8px' }}>
                      <strong style={{ fontSize: '15px' }}>
                        {questionLabel(selectedMatrixQ)}
                      </strong>
                      <span className="muted small">· {selectedMatrixQ.type}</span>
                      <span className={`pill ${statusOf(selectedMatrixQ).tone}`}>{statusOf(selectedMatrixQ).text}</span>
                      <span className="matrix-score-pill">
                        {shownScore(selectedMatrixQ)} /{' '}
                        {fmtPoints(selectedMatrixQ.maxScore)} đ
                      </span>
                    </div>

                    {/* Công tắc gạt Bật/Tắt đáp án chuẩn */}
                    <label className="matrix-switch-toggle" title="Bật/Tắt hiển thị đáp án đúng">
                      <input
                        type="checkbox"
                        checked={matrixShowAnswer}
                        onChange={(e) => setMatrixShowAnswer(e.target.checked)}
                      />
                      <span className="switch-slider" />
                      <span className="switch-label">
                        {matrixShowAnswer ? '👁️ Đang hiện đáp án' : '🙈 Đã ẩn đáp án'}
                      </span>
                    </label>
                  </div>

                  {/* Nội dung câu hỏi cuộn độc lập */}
                  <div className="matrix-preview-scroll-body">
                    <div className="matrix-prompt-box">
                      <small className="muted font-bold" style={{ display: 'block', marginBottom: '4px' }}>
                        NỘI DUNG ĐỀ BÀI:
                      </small>
                      <p className="matrix-prompt-text">{tx(selectedMatrixQ.prompt)}</p>
                    </div>

                    {/* Khung đối chiếu bài làm */}
                    {selectedMatrixQ.items?.length ? (
                      <div className="matrix-compare-container is-1col">
                        <AnswerItems
                          items={selectedMatrixQ.items}
                          showAnswer={matrixShowAnswer}
                          render={tx}
                        />
                      </div>
                    ) : (
                      <div className={`matrix-compare-container ${matrixShowAnswer ? 'is-2col' : 'is-1col'}`}>
                        <div className="q-answer-box is-student">
                          <small className="q-box-caption">Bài làm của học sinh</small>
                          <div className="q-box-content">{tx(selectedMatrixQ.studentAnswer)}</div>
                        </div>

                        {matrixShowAnswer && (
                          <div className="q-answer-box is-correct">
                            <small className="q-box-caption">Đáp án đúng</small>
                            <div className="q-box-content">{tx(selectedMatrixQ.correctAnswer)}</div>
                          </div>
                        )}
                      </div>
                    )}
                    {matrixShowAnswer && <Solution text={selectedMatrixQ.methodMd} />}
                  </div>

                  {/* Thanh nhập điểm nhanh & ghi chú ngay dưới chân preview */}
                  <div className="matrix-preview-footer-bar">
                    {isReviewMode ? (
                      <div className="matrix-footer-score-static">
                        <span>Điểm câu này:</span>
                        <div className="matrix-q-score-static-pill">
                          <strong className="static-score-val">
                            {fmtPoints(scoreOf(selectedMatrixQ))}
                          </strong>
                          <span className="static-score-slash">
                            / {fmtPoints(selectedMatrixQ.maxScore)} đ
                          </span>
                        </div>
                      </div>
                    ) : (
                      <label className="matrix-footer-input-group">
                        <span>Điểm câu này:</span>
                        {scoreInput(selectedMatrixQ)}
                        <span className="muted">/ {fmtPoints(selectedMatrixQ.maxScore)} đ</span>
                      </label>
                    )}

                    {noteBox(selectedMatrixQ)}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="modal-foot" style={{ justifyContent: 'space-between' }}>
              <span className="small muted">
                {isReviewMode
                  ? '🔒 Bảng điểm bài thi đã chấm hoàn tất · Điểm số hiển thị dạng nhãn tĩnh (chỉ xem).'
                  : '💡 Điểm và lời phê chỉ được lưu khi bấm nút Lưu.'}
              </span>
              <button
                type="button"
                className="btn-primary motion-press"
                onClick={() => setDetailModalOpen(false)}
              >
                Hoàn tất xem bảng điểm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL GỢI Ý NHẬN XÉT SƯ PHẠM (Card giữa màn hình rộng rãi, 3 cột chuẩn mực) */}
      {showFeedbackModal && (
        <ModalBackdrop
          label="Gợi ý nhận xét sư phạm"
          onClose={() => setShowFeedbackModal(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Gợi ý nhận xét sư phạm"
          onClick={(e) => e.target === e.currentTarget && setShowFeedbackModal(false)}
        >
          <div className="modal-card feedback-suggest-modal">
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '10px' }}>
                <span className="title-badge compact-badge">
                  <Icon name="sparkles" size={18} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: '17px' }}>Gợi ý nhận xét sư phạm</h2>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>
                    Chọn lời phê chuẩn mực để chèn vào bài làm của {current?.studentName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowFeedbackModal(false)}
                aria-label="Đóng"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            <div className="modal-body feedback-suggest-body">
              <div className="feedback-groups-grid">
                {FEEDBACK_GROUPS.map((grp) => (
                  <div key={grp.category} className="feedback-modal-col">
                    <div className="feedback-group-header">
                      <span className="feedback-group-ico">
                        <Icon name={grp.icon} size={15} />
                      </span>
                      <strong>{grp.category}</strong>
                    </div>
                    <div className="feedback-cards-list">
                      {grp.items.map((it) => {
                        const isChecked = selectedTemplates.includes(it)
                        return (
                          <div
                            key={it}
                            className={`feedback-choice-card ${isChecked ? 'is-selected' : ''}`}
                            onClick={() => toggleTemplate(it)}
                          >
                            <div className="choice-checkbox">
                              {isChecked && <Icon name="check" size={13} />}
                            </div>
                            <span className="choice-text">{it}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* PHẦN MẪU LỜI PHÊ GIÁO VIÊN TỰ LƯU (AL-04) */}
              <div className="teacher-saved-templates-section">
                <div className="row-gap" style={{ justifyContent: 'space-between', marginBottom: '8px' }}>
                  <div className="row-gap" style={{ gap: '6px' }}>
                    <Icon name="star" size={14} />
                    <strong style={{ fontSize: '13px' }}>Mẫu lời phê riêng của Thầy/Cô (Tự lưu)</strong>
                  </div>
                  <span className="small muted">Đã lưu {savedTeacherTemplates.length} câu</span>
                </div>

                <div className="row-gap" style={{ gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    placeholder="Gõ lời phê bạn hay dùng để lưu lại vào kho cá nhân..."
                    value={newTemplateInput}
                    onChange={(e) => setNewTemplateInput(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      fontSize: '12.5px',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                    }}
                  />
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      if (newTemplateInput.trim()) {
                        setSavedTeacherTemplates((prev) => [newTemplateInput.trim(), ...prev])
                        setNewTemplateInput('')
                        onToast('Đã lưu mẫu nhận xét mới vào kho cá nhân.')
                      }
                    }}
                  >
                    + Lưu mẫu này
                  </button>
                </div>

                {savedTeacherTemplates.length > 0 && (
                  <div className="saved-template-list">
                    {savedTeacherTemplates.map((item, sIdx) => {
                      const isChecked = selectedTemplates.includes(item)
                      return (
                        <div
                          key={sIdx}
                          className={`saved-template-item ${isChecked ? 'is-selected' : ''}`}
                          onClick={() => toggleTemplate(item)}
                        >
                          <div className="row-gap" style={{ gap: '8px' }}>
                            <div className="choice-checkbox">
                              {isChecked && <Icon name="check" size={12} />}
                            </div>
                            <span>{item}</span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn icon-btn-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              setSavedTeacherTemplates((prev) => prev.filter((_, i) => i !== sIdx))
                            }}
                            title="Xóa mẫu này"
                          >
                            <Icon name="close" size={12} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
              <div className="small muted">
                {selectedTemplates.length > 0 ? (
                  <span>
                    Đã chọn <strong>{selectedTemplates.length}</strong> câu nhận xét
                  </span>
                ) : (
                  <span>Bấm chọn một hoặc nhiều câu gợi ý bên trên</span>
                )}
              </div>
              <div className="row-gap" style={{ gap: '8px' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowFeedbackModal(false)}
                >
                  Hủy bỏ
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={selectedTemplates.length === 0}
                  onClick={handleApplySelectedTemplates}
                >
                  Áp dụng nhận xét {selectedTemplates.length > 0 ? `(${selectedTemplates.length})` : ''}
                </button>
              </div>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {photos && <ImageViewer {...photos} onClose={() => setPhotos(null)} />}

      {reopening?.retake && trackingSource ? (
        <ExamRetakeDialog source={trackingSource} id={reopening.retake.id} submissionId={reopening.id}
          exam={reopening.retake.exam} row={reopening.retake.row} latestActiveExtension={reopening.retake.latest}
          feedback={reopening.feedback} unsaved={reopening.unsaved} onClose={(reopened, complete) => {
            setReopening(null)
            if (!reopened) return
            clearCurrentDraft(reopening.id)
            if (current?.id === reopening.id) setDirty(false)
            onRetaken?.(reopening.id, reopening.attemptNo)
            onToast(complete ? `Đã cho ${reopening.studentName} làm lại.`
              : `Đã mở lại bài cho ${reopening.studentName}. Hãy kiểm tra hạn làm bài trong danh sách học sinh.`)
          }} />
      ) : reopening && onReopen && (
        <ExamActionDialog kind="reopen" student={reopening.studentName} unsaved={reopening.unsaved} common={false}
          onClose={() => setReopening(null)}
          onConfirm={async () => {
            await onReopen(reopening.id, reopening.attemptNo, reopening.feedback, reopening.status)
            clearCurrentDraft(reopening.id)
            setDirty(false)
            onToast(`Đã cho ${reopening.studentName} làm lại.`)
          }} />
      )}

      {/* Hỏi trước khi lưu: còn câu chưa xem, hoặc Tổng điểm gõ tay */}
      {saveConfirm && current?.id === saveConfirm.id && !!plan?.warnings.length && (
        <ModalBackdrop label="Lưu điểm" onClose={() => setSaveConfirm(null)} role="dialog" aria-modal="true" aria-labelledby="grading-save-title" onClick={() => setSaveConfirm(null)}>
          <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '8px' }}>
                <span className="badge-pill is-warn"><Icon name="alertCircle" size={16} /></span>
                <h2 id="grading-save-title">Lưu điểm của {current.studentName}?</h2>
              </div>
            </div>
            {plan.warnings.map((line) => <p key={line} style={{ margin: '6px 0' }}>{line}</p>)}
            <div className="modal-actions" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <button type="button" className="btn-secondary btn-sm" autoFocus onClick={() => setSaveConfirm(null)}>Xem lại</button>
              <button type="button" className="btn-primary btn-sm" disabled={saving} onClick={() => {
                const { goNext, after } = saveConfirm
                setSaveConfirm(null)
                void submitCurrent(goNext, after, true)
              }}>Vẫn lưu {fmtPoints(plan.total)} điểm</button>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* 8. HỘP XÁC NHẬN RỜI BÀI KHI CÓ THAY ĐỔI CHƯA LƯU (G5-05) */}
      {pendingNav && (
        <ModalBackdrop
          label="Thay đổi chưa lưu"
          onClose={() => setPendingNav(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="grading-leave-title"
          onClick={() => setPendingNav(null)}
        >
          <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '8px' }}>
                <span className="badge-pill is-warn">
                  <Icon name="alertCircle" size={16} />
                </span>
                <h2 id="grading-leave-title">Bạn có điểm hoặc lời phê chưa lưu</h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                aria-label="Đóng"
                onClick={() => setPendingNav(null)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <p className="muted" style={{ margin: '6px 0 14px' }}>
              Bài làm của <strong>{current?.studentName}</strong> đang có thay đổi chưa lưu. Bạn muốn xử lý thế nào trước khi chuyển?
            </p>
            <div className="modal-actions" style={{ flexWrap: 'wrap', gap: '8px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={saving}
                onClick={handleConfirmDiscardAndContinue}
              >
                Bỏ thay đổi
              </button>
              <button
                ref={stayBtnRef}
                type="button"
                className="btn-primary btn-sm"
                autoFocus
                disabled={saving}
                onClick={() => setPendingNav(null)}
              >
                Ở lại
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={saving}
                onClick={() => void handleConfirmSaveAndContinue()}
              >
                {saving ? 'Đang lưu...' : 'Lưu rồi tiếp tục'}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}
    </div>
  )
}
