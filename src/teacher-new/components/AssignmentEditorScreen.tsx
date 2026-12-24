import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { canEditOwned } from '../../lib/chapters.js'
import { errMsg } from '../../lib/errors.js'
import { EXAM_MINUTES, examStructure, viNum } from '../../lib/exam.js'
import { LIBRARY_EDITOR_LEAVE, LIBRARY_EDITOR_OPEN } from '../../lib/libraryEditorFrame'
import { parseMaxScores, type AssignmentEditLock, type AssignmentEditorData, type Chapter, type Course, type LibraryExercise, type Me, type TeacherData } from '../../lib/teacherData'
import { checkAssignmentDraft } from '../../lib/teacherData/assignmentDraft'
import { editWithAnswer } from '../utils/reportedQuestionEdit'
import {
  KINDS, blankQuestion, duplicateQuestion, labelsOf, questionErrors, questionGroups, switchKind, toDraft, toState,
  type EditorQuestion, type EditorState, type Kind,
} from '../utils/assignmentDraftEdit'
import { ReportExercise, type ReportsLeaveGuard } from '../pages/ReportsPage'
import FixQuestionDialog from './FixQuestionDialog'
import Icon from './Icon'
import {
  ORDER, allIssues, analyzeScores, canGroup, draftKey, fmtCents, grouped, inferPlan, readLocalDraft, suggestScores, writeLocalDraft,
  type Issue, type LocalDraft, type ScoreEditOrigin, type ScorePlan,
} from '../utils/authoring'
import { saveDraftCopy } from '../utils/saveDraftCopy'
import QuestionFields from './QuestionFields'
import ReportDialog from './ReportDialog'
import '../styles/assignment-editor.css'

const message = (e: unknown) => {
  const err = e as { code?: string; message?: string }
  return err?.code === 'P0001' && err.message ? err.message : errMsg(e)
}

const PREVIEW_KEY = 'teacher-new:preview-collapsed'
const readCollapsed = () => {
  try {
    if (window.innerWidth < 1200) return true
    return localStorage.getItem(PREVIEW_KEY) === 'true'
  } catch {
    return window.innerWidth < 1200
  }
}

export type EditorSaved = { id: string; title: string; unassigned: boolean; published: boolean }

export default function AssignmentEditorScreen({ source, id, isExam, chapterId, unassigned, chapters, courses, lessons, staff, real, onClose, onSaved, onOldEditor, onCopy, onDraftCopied, onFixed }: {
  source: TeacherData
  /** null: soạn bài mới */
  id: string | null
  isExam?: boolean
  chapterId?: string
  /** Bản sao vừa tạo: chưa giao cho ai */
  unassigned?: boolean
  chapters: Chapter[]
  courses: Course[]
  lessons: { id: string; title: string }[]
  staff: Me
  real: boolean
  onClose: () => void
  onSaved: (saved: EditorSaved) => void
  /** Phần khung soạn cũ còn lo (danh sách và so sánh các bản) */
  onOldEditor?: () => void
  /** Tạo bản sao rồi mở bản sao (đổi key của màn này); trả lý do khi không tạo được */
  onCopy: () => Promise<string | undefined>
  onDraftCopied: (id: string) => void
  /** Vừa sửa một câu: nơi gọi tải lại dữ liệu của mình */
  onFixed: () => void
}) {
  const [loaded, setLoaded] = useState<{ original: AssignmentEditorData; initial: EditorState } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<EditorState | null>(null)
  const [selected, setSelected] = useState('')
  const [previewCollapsed, setPreviewCollapsed] = useState(readCollapsed)
  const [answers, setAnswers] = useState(false)
  const [preserveOrder, setPreserveOrder] = useState(false)
  const [regrouped, setRegrouped] = useState(false)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const [plan, setPlan] = useState<ScorePlan>({ levels: {}, own: {} })
  const [scoreEdited, setScoreEdited] = useState(false)
  const [lastScoreEdit, setLastScoreEdit] = useState<ScoreEditOrigin>(null)
  const [suggest, setSuggest] = useState(false)
  const [undo, setUndo] = useState<{ plan: ScorePlan; edited: boolean } | null>(null)
  const [restoredAt, setRestoredAt] = useState('')
  const [draftStatus, setDraftStatus] = useState('')
  const [conflict, setConflict] = useState<{ draft: LocalDraft; lockBlocked: boolean } | null>(null)
  const [badDate, setBadDate] = useState(false)
  const [jumpReq, setJumpReq] = useState<{ issue: Issue; seq: number } | null>(null)

  const key = draftKey(staff.id, real, id, Boolean(isExam))
  const baseline = useRef('')
  const persisted = useRef<LocalDraft | null>(null)
  const loadedRef = useRef(false)
  const conflictRef = useRef(false)
  const saved = useRef(false)
  const root = useRef<HTMLDivElement>(null)

  const restore = (d: LocalDraft) => {
    const label = `Đã lấy lại bản nháp lúc ${new Date(d.at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
    setState(d.state)
    setPlan(d.plan)
    setScoreEdited(d.scoreEdited)
    setLastScoreEdit(null)
    setSelected(d.state.questions[0]?.key ?? '')
    setRestoredAt(label)
    setDraftStatus(label)
  }
  const forget = () => {
    persisted.current = null
    writeLocalDraft(localStorage, key, null)
    setRestoredAt('')
    setDraftStatus('')
  }
  const togglePreview = () => setPreviewCollapsed((v) => {
    const next = !v
    if (window.innerWidth >= 1200) {
      try { localStorage.setItem(PREVIEW_KEY, String(next)) } catch { /* Không chặn soạn bài */ }
    }
    return next
  })

  useEffect(() => {
    let narrow = window.innerWidth < 1200
    const onResize = () => {
      const nowNarrow = window.innerWidth < 1200
      if (nowNarrow && !narrow) setPreviewCollapsed(true)
      narrow = nowNarrow
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const [adding, setAdding] = useState(false)
  const [focusKey, setFocusKey] = useState('')
  const [infoOpen, setInfoOpen] = useState(false)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const [copyAllowed, setCopyAllowed] = useState(false)
  const [working, setWorking] = useState('')
  const busy = Boolean(working)
  const busyRef = useRef(false)
  const work = (label: string) => { busyRef.current = true; setWorking(label); setError('') }
  const idle = () => { busyRef.current = false; setWorking('') }
  const [lock, setLock] = useState<AssignmentEditLock | null>(null)
  const [fixing, setFixing] = useState<{ exercise: LibraryExercise; no: string; title: string; isExam: boolean } | null>(null)
  const [opening, setOpening] = useState(false)
  const [notice, setNotice] = useState('')
  const [stale, setStale] = useState('')
  const fixGuard: ReportsLeaveGuard = useRef(null)
  const [confirm, setConfirm] = useState<{ title: string; text: string; stay: string; go: string; action: () => void } | null>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const currentItem = useRef<HTMLButtonElement>(null)

  const chapterList = [...new Map(chapters.map((c) => [c.id, c])).values()]
    .filter((c) => canEditOwned(c, staff) || c.id === loaded?.original.draft.chapterId)

  useEffect(() => {
    let live = true
    loadedRef.current = false
    setLoadError('')
    source.assignmentEditor(id).then(async (original) => {
      if (!live) return
      const checkedLock = id ? await source.editLock(id).catch(() => null) : null
      if (!live) return
      setLock(checkedLock ?? (id && original.lockReason
        ? { locked: true, reason: original.lockReason, canFixQuestion: false, fixReason: 'Chưa kiểm tra được có sửa lỗi từng câu được không. Đóng rồi mở lại bài để thử.', workedCount: 0 }
        : null))
      const allowGroup = !id || canGroup(original, checkedLock)
      setPreserveOrder(!allowGroup)
      const next = toState(original.draft)
      if (!id) {
        next.isExam = Boolean(isExam)
        next.timeLimit = isExam ? String(EXAM_MINUTES) : ''
        next.chapterId = chapters.some((c) => c.id === chapterId && canEditOwned(c, staff)) ? chapterId! : null
        next.questions = [blankQuestion('mcq')]
      }
      baseline.current = JSON.stringify(original.draft)
      if (allowGroup) {
        const sorted = grouped(next.questions)
        setRegrouped(sorted.some((q, i) => q.key !== next.questions[i].key))
        next.questions = sorted
      } else {
        setRegrouped(false)
      }
      setPlan(inferPlan(next.questions))
      setScoreEdited(false)
      setLastScoreEdit(null)
      setLoaded({ original, initial: next })
      setState(next)
      setSelected(next.questions[0]?.key ?? '')
      if (!id) setFocusKey(next.questions[0].key)
      loadedRef.current = true

      const local = readLocalDraft(localStorage, key)
      if (local) {
        const lockBlocked = Boolean(original.lockReason || original.maxScoreLock || checkedLock?.locked || (id && !checkedLock))
        if (lockBlocked) {
          conflictRef.current = true
          setConflict({ draft: local, lockBlocked: true })
        } else if (local.baseline !== baseline.current) {
          conflictRef.current = true
          setConflict({ draft: local, lockBlocked: false })
        } else {
          restore(local)
        }
      }
    }).catch((e) => { if (live) setLoadError(message(e)) })
    return () => { live = false }
    // Chỉ nạp theo bài và lượt thử lại: nạp lại giữa chừng sẽ xóa chữ đang gõ
  }, [source, id, attempt])

  const analysis = useMemo(() => analyzeScores(state?.questions ?? [], plan, lastScoreEdit), [state?.questions, plan, lastScoreEdit])
  const editingState = useMemo(() => state && scoreEdited && !state.isExam
    ? { ...state, questions: state.questions.map((q, i) => ({ ...q, score: analysis.texts[i] })) }
    : state, [state, scoreEdited, analysis])
  const draft = editingState && toDraft(editingState)
  const dirty = Boolean(loaded && draft && JSON.stringify(draft) !== JSON.stringify(toDraft(loaded.initial)))

  const requestLeave = useCallback((action: () => void) => {
    if (busyRef.current) return
    const leave = () => {
      // Đang hỏi dùng nháp hay bản đã lưu: chưa chọn thì chưa được xóa nháp
      if (!conflictRef.current) forget()
      onClose()
      action()
    }
    if (!dirty) return leave()
    setConfirm({ title: 'Bỏ thay đổi chưa lưu?', text: 'Nội dung đang soạn sẽ mất nếu rời trình soạn.', stay: 'Ở lại', go: 'Bỏ thay đổi', action: leave })
  }, [dirty, onClose])

  useLayoutEffect(() => {
    conflictRef.current = Boolean(conflict)
  }, [conflict])

  useLayoutEffect(() => {
    persisted.current = dirty && state ? { version: 1, at: Date.now(), baseline: baseline.current, state, plan, scoreEdited } : null
  }, [dirty, state, plan, scoreEdited])

  // frame.tsx gỡ cây React đồng bộ trong sự kiện pagehide trước khi listener gắn sau kịp chạy, nên xả nháp ở cả pagehide lẫn cleanup khi unmount.
  useLayoutEffect(() => {
    const flush = () => {
      if (saved.current || conflictRef.current || !loadedRef.current) return
      writeLocalDraft(localStorage, key, persisted.current)
    }
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [key])

  useEffect(() => {
    if (!state || conflict || saved.current) return
    const timer = window.setTimeout(() => {
      const ok = writeLocalDraft(localStorage, key, persisted.current)
      if (!dirty) {
        setRestoredAt('')
        setDraftStatus('')
      } else {
        setDraftStatus(ok ? (restoredAt || 'Đã giữ nháp trên máy này') : 'Chưa giữ được nháp')
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [state, plan, scoreEdited, dirty, key, conflict, restoredAt])

  useEffect(() => {
    const leave = (event: Event) => {
      // Hộp sửa câu đang mở thì nó tự giữ chữ và hỏi
      if (fixGuard.current) return
      event.preventDefault()
      const action = (event as CustomEvent<() => void>).detail
      requestLeave(typeof action === 'function' ? action : () => {})
    }
    const unload = (event: BeforeUnloadEvent) => { if (dirty || busyRef.current) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener(LIBRARY_EDITOR_LEAVE, leave)
    window.addEventListener('beforeunload', unload)
    return () => { window.removeEventListener(LIBRARY_EDITOR_LEAVE, leave); window.removeEventListener('beforeunload', unload) }
  }, [dirty, requestLeave])

  useEffect(() => {
    // Hộp sửa câu đóng thì nó báo open: false, phải báo lại là trình soạn vẫn đang mở
    window.parent.postMessage({ type: LIBRARY_EDITOR_OPEN, open: true }, window.location.origin)
    return () => window.parent.postMessage({ type: LIBRARY_EDITOR_OPEN, open: false }, window.location.origin)
  }, [fixing])

  useEffect(() => { currentItem.current?.scrollIntoView({ block: 'nearest' }) }, [selected, loaded])

  useEffect(() => {
    if (!jumpReq) return
    const { field } = jumpReq.issue
    const el = field === 'score'
      ? (root.current?.querySelector<HTMLElement>('[data-score-input][aria-invalid="true"]')
        ?? root.current?.querySelector<HTMLElement>('[data-score-input]')
        ?? root.current?.querySelector<HTMLElement>('[data-field="score"]'))
      : root.current?.querySelector<HTMLElement>(`[data-field="${field}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center', inline: 'nearest' })
    const focusable = el.matches('input,textarea,select,button') ? el : el.querySelector<HTMLElement>('input,textarea,select,button')
    focusable?.focus()
  }, [jumpReq])

  const original = loaded?.original
  const locked = Boolean(original?.lockReason)
  const scoreLock = original?.lockReason || original?.maxScoreLock || null
  const exam = Boolean(state?.isExam)
  const questions = editingState?.questions ?? []
  const labels = labelsOf(questions, exam)
  const groups = preserveOrder
    ? [{ part: null, items: questions.map((q) => ({ q, no: labels[q.key] })) }]
    : exam
      ? questionGroups(questions, true)
      : ORDER.filter((kind) => questions.some((q) => q.kind === kind)).map((kind, idx) => ({
        part: { roman: String(idx + 1), title: KINDS[kind], kind },
        items: questions.filter((q) => q.kind === kind).map((q) => ({ q, no: labels[q.key] })),
      }))
  const orderedKeys = groups.flatMap((g) => g.items.map((it) => it.q.key))
  const errors = tried && !locked ? questionErrors(questions, exam) : {}
  const q = questions.find((x) => x.key === selected) ?? groups[0]?.items[0]?.q
  const group = groups.find((g) => g.items.some((it) => it.q.key === q?.key))
  const position = group?.items.findIndex((it) => it.q.key === q?.key) ?? 0
  const visualIndex = q ? orderedKeys.indexOf(q.key) : -1
  const scoreTexts = questions.map((x) => x.score)
  const points = parseMaxScores(scoreTexts)
  const activeScoreWarning = scoreEdited ? analysis.warning : points.error
  const issues = tried && editingState && original ? allIssues(editingState, original, badDate, activeScoreWarning) : []
  const deferredQuestion = useDeferredValue(q)
  const fieldErrors = Object.fromEntries(issues.filter((i) => i.key === q?.key).map((i) => [i.field, i.text]))
  const fieldIssue = (field: string) => issues.find((i) => !i.key && i.field === field)?.text
  const heading = `${id ? unassigned ? 'Sửa bản sao' : 'Sửa' : 'Soạn'} ${(state ? exam : isExam) ? 'đề thi' : 'bài tập'}`

  const addableKinds = preserveOrder
    ? ORDER
    : exam
      ? ORDER.filter((kind) => !questions.some((x) => x.kind === kind) || kind === 'fill_blank' || kind === 'essay')
      : ORDER.filter((kind) => !questions.some((x) => x.kind === kind))

  const updatePlan = (next: ScorePlan, origin: ScoreEditOrigin = null) => {
    setPlan(next)
    setLastScoreEdit(origin)
    setScoreEdited(true)
    setError('')
  }
  const jump = (issue: Issue) => {
    if (issue.key) { setInfoOpen(false); setSelected(issue.key); setClosed({}) }
    else setInfoOpen(!['title', 'score', 'questions'].includes(issue.field))
    setJumpReq((prev) => ({ issue, seq: (prev?.seq ?? 0) + 1 }))
  }

  const change = (next: (s: EditorState) => EditorState) => { setError(''); setState((s) => next(s!)) }
  const set = <K extends keyof EditorState>(field: K, value: EditorState[K]) => change((s) => ({ ...s, [field]: value }))
  const changeQuestion = (qKey: string, next: (x: EditorQuestion) => EditorQuestion) =>
    change((s) => ({ ...s, questions: s.questions.map((x) => x.key === qKey ? next(x) : x) }))
  function show(qKey: string) {
    setSelected(qKey)
    setFocusKey('')
  }
  function insert(question: EditorQuestion, after?: string) {
    change((s) => {
      const at = after ? s.questions.findIndex((x) => x.key === after) + 1 : s.questions.length
      const pos = preserveOrder ? s.questions.length : at
      const next = [...s.questions.slice(0, pos), question, ...s.questions.slice(pos)]
      return { ...s, questions: preserveOrder ? next : grouped(next) }
    })
    if (!scoreLock && !exam && analysis.custom) setScoreEdited(true)
    setSelected(question.key)
    setFocusKey(question.key)
    setClosed({})
    setAdding(false)
  }
  function remove(question: EditorQuestion) {
    setConfirm({
      title: `Xóa câu ${labels[question.key]}?`, text: 'Nội dung đã soạn ở câu này sẽ mất.', stay: 'Giữ lại', go: 'Xóa câu',
      action: () => {
        const at = orderedKeys.indexOf(question.key)
        show(orderedKeys[at + 1] ?? orderedKeys[at - 1] ?? '')
        const willRemainOfKind = (state?.questions ?? []).some((x) => x.key !== question.key && x.kind === question.kind)
        change((s) => ({ ...s, questions: s.questions.filter((x) => x.key !== question.key) }))
        setPlan((prev) => {
          const own = { ...prev.own }
          delete own[question.key]
          const levels = { ...prev.levels }
          if (!willRemainOfKind) delete levels[question.kind]
          return { levels, own }
        })
        if (!scoreLock && !exam && analysis.custom) setScoreEdited(true)
      },
    })
  }
  function moveInGroup(delta: -1 | 1) {
    if (!q || !group || preserveOrder) return
    const other = group.items[position + delta]?.q
    if (!other) return
    change((s) => {
      const first = s.questions.find((x) => x.key === q.key)
      const second = s.questions.find((x) => x.key === other.key)
      if (!first || !second) return s
      return { ...s, questions: s.questions.map((x) => x.key === first.key ? second : x.key === second.key ? first : x) }
    })
  }

  async function save() {
    if (busyRef.current || !state || !draft || !original) return
    const dateInvalid = badDate || Boolean(dateInput.current?.validity.badInput)
    setBadDate(dateInvalid)
    setTried(true)
    try {
      const found = allIssues(editingState!, original, dateInvalid, activeScoreWarning)
      if (found.length) { jump(found[0]); return }
      if (dateInvalid) throw new Error('Hạn nộp chưa đủ ngày, tháng, năm.')
      checkAssignmentDraft(draft, original)
    } catch (e) {
      setError(message(e))
      const bad = locked ? undefined : groups.flatMap((g) => g.items).find((it) => questionErrors(state.questions, state.isExam)[it.q.key])
      if (bad) show(bad.q.key)
      if (!state.title.trim()) titleInput.current?.focus()
      else if (dateInvalid) {
        setInfoOpen(true)
        requestAnimationFrame(() => dateInput.current?.focus())
      }
      return
    }
    work('Đang lưu…')
    try {
      const savedId = await source.saveAssignment(original, draft)
      saved.current = true
      forget()
      onSaved({ id: savedId, title: draft.title.trim(), unassigned: !draft.id || Boolean(unassigned), published: original.needsChangeNote })
    } catch (e) {
      setError(message(e))
      const latestLock = id ? await source.editLock(id).catch(() => null) : null
      setCopyAllowed(Boolean(latestLock?.locked) || /khóa/i.test(message(e)))
      idle()
    }
  }

  async function copyDraft() {
    if (busyRef.current) return
    const local = conflict?.draft
    const current = local?.state ?? editingState
    if (!current) return
    work('Đang lưu bản sao…')
    try {
      const score = local ? analyzeScores(current.questions, local.plan) : analysis
      const withScores = (local ? local.scoreEdited : scoreEdited) && !current.isExam
        ? { ...current, questions: current.questions.map((q, i) => ({ ...q, score: score.texts[i] })) } : current
      const chapter = chapters.find((c) => c.id === current.chapterId && canEditOwned(c, staff))?.id ?? null
      const newId = await saveDraftCopy(source, withScores, chapter, localStorage, key, lessons)
      saved.current = true
      persisted.current = null
      onDraftCopied(newId)
    } catch (e) { setError(`Chưa lưu được bản sao: ${message(e)} Nháp vẫn còn.`); idle() }
  }

  async function copy() {
    if (busyRef.current) return
    work('Đang tạo bản sao…')
    const failed = await onCopy()
    if (failed) setError(failed)
    else { saved.current = true; forget() }
    idle()
  }
  function askCopy() {
    if (!dirty) return void copy()
    setConfirm({
      title: 'Tạo bản sao khi đang sửa dở?', text: 'Bản sao lấy nội dung đã lưu. Chữ đang gõ chưa lưu sẽ mất.',
      stay: 'Ở lại', go: 'Bỏ chữ chưa lưu và tạo', action: () => void copy(),
    })
  }

  async function openFix() {
    if (busyRef.current || !q?.id) return
    busyRef.current = true; setOpening(true); setError(''); setNotice('')
    try {
      // Câu gốc đúng như máy chủ đang giữ, để fixQuestion phát hiện sửa chồng
      const detail = await source.libraryDetail('assignment', id!)
      const exercise = detail?.kind === 'assignment' ? detail.exercises.find((e) => e.id === q.id) : undefined
      if (detail?.kind !== 'assignment' || !exercise) throw new Error('Không tìm thấy câu này. Đóng rồi mở lại bài.')
      setFixing({ exercise, no: labels[q.key], title: detail.title, isExam: detail.isExam })
    } catch (e) {
      setError(message(e))
    }
    busyRef.current = false; setOpening(false)
  }

  /** Nạp lại bài sau khi sửa câu, giữ những ô thông tin đang gõ dở và câu đang chọn */
  async function refresh(fixedId: string) {
    work('Đang tải lại bài…'); setStale('')
    try {
      const fresh = await source.assignmentEditor(id)
      const initial = toState(fresh.draft)
      const before = loaded!.initial
      setPlan(inferPlan(initial.questions))
      setScoreEdited(false)
      setLastScoreEdit(null)
      baseline.current = JSON.stringify(fresh.draft)
      setState((s) => ({
        ...initial,
        ...Object.fromEntries(Object.entries(s!).filter(([field, value]) => field !== 'questions' && value !== before[field as keyof EditorState])),
      }))
      setLoaded({ original: fresh, initial })
      setSelected(initial.questions.find((x) => x.id === fixedId)?.key ?? initial.questions[0]?.key ?? '')
    } catch {
      setStale(fixedId)
    }
    idle()
  }

  const qIdx = q ? questions.indexOf(q) : -1
  const qScoreErr = q && scoreEdited ? analysis.questionErrors[q.key] : undefined
  const qEffective = qIdx >= 0
    ? (scoreEdited ? fmtCents(analysis.values[qIdx] ?? 0) : (q!.score || viNum(10 / Math.max(1, questions.length))))
    : ''
  const totalText = scoreEdited ? fmtCents(analysis.totalCents) : viNum(points.total)
  const totalHasWarning = Boolean(activeScoreWarning)
  const totalSummary = activeScoreWarning
    || (scoreTexts.some((t) => t.trim()) || (scoreEdited && analysis.custom) ? 'Đủ 10 điểm' : 'Đủ 10 điểm · Đang chia đều')

  const suggestionCards = useMemo(() => {
    if (!suggest) return []
    const modes: { mode: 'weighted' | 'equal' | 'sections'; name: string; badge?: string; desc: string }[] = [
      { mode: 'weighted', name: 'Câu khó nhiều điểm hơn', badge: 'Khuyên dùng', desc: 'Câu khó nhận nhiều điểm hơn theo trọng số từng loại (1 · 4 · 2 · 2 · 6).' },
      { mode: 'equal', name: 'Mọi câu bằng điểm', desc: 'Chia đều 10 điểm cho tất cả câu hỏi.' },
      { mode: 'sections', name: 'Các phần bằng điểm', desc: 'Mỗi phần nhận tổng điểm bằng nhau; chia đều trong phần.' },
    ]
    return modes.map((m) => ({ ...m, values: suggestScores(questions, m.mode) }))
  }, [suggest, questions])

  return <ReportDialog label={heading} className="aed-dialog" onClose={() => requestLeave(() => {})}>
    <div className="modal-card aed" aria-busy={busy} ref={root}>
      <header className="aed-head">
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => requestLeave(() => {})}>← Kho</button>
        <h2>{heading}</h2>
        {state && <label className="aed-title">
          <span className="aed-sr">Tên bài *</span>
          <input data-field="title" aria-label="Tên bài" placeholder="Tên bài *" ref={titleInput} value={state.title}
            aria-invalid={Boolean(fieldIssue('title'))} onChange={(e) => set('title', e.target.value)} />
          {fieldIssue('title') && <small className="aed-field-error">{fieldIssue('title')}</small>}
        </label>}
        <span className="aed-state" role="status">{working || draftStatus || (dirty ? 'Chưa lưu' : '')}</span>
        {restoredAt && <button type="button" className="btn-link aed-discard-draft" onClick={() => setConfirm({
          title: 'Bỏ bản nháp trên máy?', text: 'Nội dung nháp sẽ mất. Bài đã lưu vẫn giữ nguyên.', stay: 'Giữ nháp', go: 'Bỏ nháp',
          action: () => { forget(); setState(loaded!.initial); setPlan(inferPlan(loaded!.initial.questions)); setScoreEdited(false); setLastScoreEdit(null) },
        })}>Bỏ nháp</button>}
        <button type="button" className="btn-primary btn-sm" disabled={busy || !state || Boolean(conflict)} onClick={() => void save()}>
          <Icon name="check" size={14} /> Lưu
        </button>
      </header>

      {!state && !loadError && <p className="muted" role="status">Đang tải bài và kiểm tra khóa…</p>}
      {loadError && <div className="aed-note"><p className="rep-error" role="alert">{loadError}</p>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button></div>}

      {state && original && <>
        <nav className="aed-tabs" role="tablist" aria-label="Nội dung bài">
          <button type="button" role="tab" aria-selected={!infoOpen} aria-controls="aed-questions" onClick={() => setInfoOpen(false)}>Câu hỏi</button>
          <button type="button" role="tab" aria-selected={infoOpen} aria-controls="aed-info" onClick={() => setInfoOpen(true)}>Thông tin bài</button>
          <span className="muted">Soạn câu bên trái, xem ngay bên phải</span>
          <button type="button" className="btn-secondary btn-sm aed-mobile-preview" aria-expanded={!previewCollapsed} onClick={togglePreview}>
            {previewCollapsed ? 'Xem trước' : 'Ẩn xem trước'}
          </button>
        </nav>

        {error && <div className="rep-error" role="alert">{error}
          {copyAllowed && <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void copyDraft()}>Lưu nháp này thành bản sao</button>}
        </div>}
        {issues.length > 0 && <div className="aed-errors" role="alert">
          <b>Còn {issues.length} chỗ cần bổ sung</b>
          <div>{issues.map((issue, i) => <button type="button" key={i} onClick={() => jump(issue)}>{issue.text}</button>)}</div>
        </div>}
        {regrouped && <p className="aed-note">Đã xếp câu theo phần. Lưu để giữ thứ tự này.</p>}
        {preserveOrder && !locked && <p className="aed-note">Giữ thứ tự và số câu đã lưu vì đã có em làm hoặc chưa xác định được. Câu mới được thêm cuối bài.</p>}
        {original.needsChangeNote && !state.changeNote.trim() && !infoOpen && <p className="aed-note">
          Bài Kho chung đang được giao: lưu sẽ phát hành bản mới.{' '}
          <button type="button" className="btn-link" onClick={() => setInfoOpen(true)}>Nhập ghi chú bản mới</button>
        </p>}
        {original.lockReason && <div className="aed-note aed-locked" role="status">
          <span>{original.lockReason}</span>
          <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={askCopy}>Tạo bản sao</button>
        </div>}
        {!original.lockReason && original.maxScoreLock && <p className="aed-note" role="status">{original.maxScoreLock}</p>}
        {notice && <p className="aed-note" role="status">{notice}</p>}
        {stale && <div className="aed-note aed-locked"><span role="alert">Đã lưu câu, nhưng chưa tải lại được bài.</span>
          <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void refresh(stale)}>Tải lại</button></div>}

        <div id="aed-questions" role="tabpanel" hidden={infoOpen} className={`aed-main ${previewCollapsed ? 'is-collapsed' : ''}`} inert={busy || Boolean(conflict) || undefined}>
          <nav className="aed-list" aria-label="Danh sách câu hỏi">
            <div className="aed-list-head"><b>Câu hỏi</b><small>{questions.length} câu</small></div>
            <div className="aed-items">
              {groups.map((g, gi) => {
                const groupKey = String(gi)
                const kinds = [...new Set<Kind>(g.items.map((it) => it.q.kind))]
                const sectionTitle = g.part?.roman
                  ? (exam ? `Phần ${g.part.roman} · ${g.part.title}` : `Phần ${g.part.roman}. ${g.part.title}`)
                  : g.part?.title || 'Theo thứ tự đã lưu'
                return <section className="aed-section" key={groupKey}>
                  <button type="button" className="aed-section-title" aria-expanded={!closed[groupKey]} onClick={() => setClosed((s) => ({ ...s, [groupKey]: !s[groupKey] }))}>
                    <span>{closed[groupKey] ? '▸' : '▾'} {sectionTitle}</span>
                    <small>{g.items.length} câu</small>
                  </button>
                  {!closed[groupKey] && <>
                    {!exam && kinds.map((kind) => {
                      const stat = analysis.sections[kind]
                      const secErr = scoreEdited ? analysis.sectionErrors[kind] : undefined
                      const hasLevel = Boolean(plan.levels[kind]?.trim())
                      return <div className="aed-section-score" key={kind}>
                        <div className="aed-section-score-row">
                          <label>{preserveOrder ? KINDS[kind] : 'Mỗi câu'}
                            <input
                              data-score-input=""
                              aria-label={`Mức điểm phần ${KINDS[kind]}`}
                              inputMode="decimal"
                              disabled={Boolean(scoreLock)}
                              aria-invalid={Boolean(secErr)}
                              value={plan.levels[kind] ?? ''}
                              placeholder={stat ? fmtCents(stat.regularSampleCents) : 'tự chia'}
                              onChange={(e) => updatePlan({ ...plan, levels: { ...plan.levels, [kind]: e.target.value } }, { kind: 'section', section: kind })}
                            />
                          </label>
                          {stat && <span className="aed-section-sum">
                            × {stat.regularCount}{stat.ownCount > 0 ? ` + ${fmtCents(stat.ownCents)} riêng` : ''} = {fmtCents(stat.totalCents)}đ
                          </span>}
                        <div className="aed-section-meta">
                          <small>
                            {hasLevel ? 'đã đặt' : (stat?.approx ? `tự chia · ~${fmtCents(stat.regularSampleCents)}` : 'tự chia')}
                            {stat && stat.ownCount > 0 ? ` · ${stat.ownCount} câu đặt riêng` : ''}
                          </small>
                          {hasLevel && !scoreLock && <button type="button" className="aed-reset-pt" aria-label={`Trả phần ${KINDS[kind]} về tự chia`} title="Trả về tự chia"
                            onClick={() => updatePlan({ ...plan, levels: { ...plan.levels, [kind]: '' } }, { kind: 'section', section: kind })}>×</button>}
                        </div>
                        </div>
                        {secErr && <small className="aed-field-error">{secErr}</small>}
                      </div>
                    })}
                    <div className="aed-number-grid">
                      {g.items.map(({ q: item, no }) => <button type="button" key={item.key} ref={item.key === q?.key ? currentItem : undefined}
                        className={`aed-item ${errors[item.key] ? 'has-error' : ''}`}
                        aria-label={`Câu ${no} ${KINDS[item.kind]}${errors[item.key] ? ', còn thiếu' : ''}`}
                        aria-current={item.key === q?.key || undefined} onClick={() => show(item.key)}>
                        {no}
                        {!exam && plan.own[item.key]?.trim() && <span className="aed-own" title="Điểm riêng">•</span>}
                        {errors[item.key] && <span className="aed-bad">!</span>}
                      </button>)}
                      {!locked && !preserveOrder && <button type="button" className="aed-item aed-plus"
                        aria-label={`Thêm câu ${KINDS[g.items[0].q.kind]}`}
                        onClick={() => insert(blankQuestion(g.items[0].q.kind), g.items.at(-1)?.q.key)}>+</button>}
                    </div>
                  </>}
                </section>
              })}
            </div>
            {!locked && addableKinds.length > 0 && <div className="aed-add">
              <button type="button" data-field="questions" className="btn-secondary btn-sm" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
                {preserveOrder ? '+ Thêm câu' : '+ Thêm phần'}
              </button>
              {adding && <div className="aed-kinds">{addableKinds.map((kind) =>
                <button type="button" className="btn-secondary btn-sm" key={kind} onClick={() => insert(blankQuestion(kind))}>{KINDS[kind]}</button>)}</div>}
            </div>}
            <div className="aed-total" data-field="score" tabIndex={-1}>
              {exam ? examSummaryText(questions) : <><span>Tổng điểm</span><b>{totalText} / 10</b></>}
            </div>
            {!exam && <>
              <small className={totalHasWarning ? 'aed-field-error' : 'muted'}>{totalSummary}</small>
              {!scoreLock && <button type="button" className="btn-secondary btn-sm" onClick={() => setSuggest(true)}>Gợi ý chia điểm</button>}
              {undo && <button type="button" className="btn-link aed-undo" onClick={() => { setPlan(undo.plan); setScoreEdited(undo.edited); setLastScoreEdit(null); setUndo(null) }}>Hoàn tác chia điểm</button>}
            </>}
          </nav>

          <section className="aed-pane" aria-label={q ? `Câu ${labels[q.key]}` : 'Chưa có câu hỏi'}>
            {!q && <p className="muted">Chưa có câu nào. Bấm “Thêm phần”.</p>}
            {q && <>
              <div className="aed-qhead">
                <h3>Câu {labels[q.key]}</h3>
                <label>Loại câu <select value={q.kind} disabled={locked || (preserveOrder && Boolean(q.id))} onChange={(e) => {
                  const nextKind = e.target.value as Kind
                  change((s) => {
                    const next = s.questions.map((x) => x.key === q.key ? switchKind(x, nextKind) : x)
                    return { ...s, questions: preserveOrder ? next : grouped(next) }
                  })
                  if (!scoreLock && !exam && analysis.custom) setScoreEdited(true)
                }}>{ORDER.map((kind) => <option value={kind} key={kind}>{KINDS[kind]}</option>)}</select></label>
              </div>
              {!exam && <div className="aed-question-score">
                <label>Điểm câu này
                  <input
                    data-score-input=""
                    aria-label="Điểm câu này"
                    disabled={Boolean(scoreLock)}
                    inputMode="decimal"
                    aria-invalid={Boolean(qScoreErr)}
                    placeholder={plan.levels[q.kind]?.trim() ? `Theo phần · ${plan.levels[q.kind]}` : `Tự chia · ${qEffective}`}
                    value={plan.own[q.key] ?? ''}
                    onChange={(e) => updatePlan({ ...plan, own: { ...plan.own, [q.key]: e.target.value } }, { kind: 'question', key: q.key })}
                  />
                </label>
                {plan.own[q.key]?.trim() && !scoreLock && <button type="button" className="aed-reset-pt" aria-label="Trả câu về theo phần" title="Trả về theo phần"
                  onClick={() => updatePlan({ ...plan, own: { ...plan.own, [q.key]: '' } }, { kind: 'question', key: q.key })}>×</button>}
                <span className="muted">
                  {plan.own[q.key]?.trim() ? 'đặt riêng' : plan.levels[q.kind]?.trim() ? 'theo mức phần' : 'tự chia'} · {qEffective} điểm
                </span>
                {qScoreErr && <small className="aed-field-error">{qScoreErr}</small>}
              </div>}
              <QuestionFields key={`${q.key}:${q.kind}`} kind={q.kind} value={q} structural={!locked} disabled={busy || locked}
                allowImages={!real && !locked} onError={setError} errors={fieldErrors} autoFocus={focusKey === q.key}
                onChange={(next) => changeQuestion(q.key, (x) => next(x) as EditorQuestion)} />
              <footer className="aed-qfoot">
                <button type="button" className="btn-secondary btn-sm" disabled={visualIndex <= 0} onClick={() => show(orderedKeys[visualIndex - 1])}>Câu trước</button>
                <button type="button" className="btn-secondary btn-sm" disabled={visualIndex < 0 || visualIndex >= orderedKeys.length - 1} onClick={() => show(orderedKeys[visualIndex + 1])}>Câu sau</button>
                <span className="aed-gap" />
                {locked && q.id && (lock?.canFixQuestion
                  ? <button type="button" className="btn-secondary btn-sm" disabled={opening} onClick={() => void openFix()}>Sửa lỗi câu này</button>
                  : lock?.fixReason && <small className="muted">{lock.fixReason}</small>)}
                {!locked && <>
                  <button type="button" className="btn-secondary btn-sm" aria-label="Đưa câu lên" title="Đưa câu lên" disabled={preserveOrder || position === 0} onClick={() => moveInGroup(-1)}>↑</button>
                  <button type="button" className="btn-secondary btn-sm" aria-label="Đưa câu xuống" title="Đưa câu xuống" disabled={preserveOrder || position === (group?.items.length ?? 1) - 1} onClick={() => moveInGroup(1)}>↓</button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => insert(duplicateQuestion(q, !scoreLock), q.key)}>Nhân đôi</button>
                  <button type="button" className="btn-secondary btn-sm aed-del-btn" disabled={questions.length === 1 || (preserveOrder && Boolean(q.id))} onClick={() => remove(q)}>Xóa câu</button>
                </>}
              </footer>
            </>}
          </section>

          <aside className="aed-preview" aria-label="Học sinh thấy">
            <div className="aed-preview-head">
              <h3>Học sinh thấy</h3>
              <button type="button" className="btn-secondary btn-sm aed-collapse-btn"
                aria-label={previewCollapsed ? 'Mở xem trước' : 'Thu gọn xem trước'}
                aria-expanded={!previewCollapsed} onClick={togglePreview}>
                {previewCollapsed ? '←' : 'Thu gọn →'}
              </button>
            </div>
            {previewCollapsed ? <span className="aed-rail">Học sinh thấy</span> : <>
              <label className="aed-preview-toggle">
                <input type="checkbox" checked={answers} onChange={(e) => setAnswers(e.target.checked)} />
                Hiện đáp án <small>· Chỉ giáo viên xem</small>
              </label>
              <div className="aed-preview-body">
                {deferredQuestion && <>
                  <div className="aed-preview-meta">
                    <strong>Câu {labels[deferredQuestion.key]}</strong>
                    <span className="muted"> · {KINDS[deferredQuestion.kind]}</span>
                  </div>
                  <ReportExercise
                    exercise={{ ...deferredQuestion, id: deferredQuestion.key, ...editWithAnswer({ ...deferredQuestion, id: deferredQuestion.key, correct: null, options: null, answer_md: '' }, deferredQuestion) }}
                    preview
                    showAnswers={answers}
                  />
                </>}
              </div>
              <small className="muted">Xem trước câu đang soạn. Nội dung cập nhật khi gõ.</small>
            </>}
          </aside>
        </div>

        <section id="aed-info" className="aed-info-tab" role="tabpanel" hidden={!infoOpen} inert={busy || undefined}>
          <h3>Thông tin bài</h3>
          <div className="aed-info">
            <label className="aed-wide">Chủ đề
              <select data-field="chapterId" value={state.chapterId ?? ''} onChange={(e) => set('chapterId', e.target.value || null)}>
                <option value="">Chưa xếp chủ đề</option>
                {state.chapterId && !chapterList.some((c) => c.id === state.chapterId) && <option value={state.chapterId}>Chủ đề đang gắn</option>}
                {chapterList.map((c) => <option key={c.id} value={c.id}>{[courses.find((x) => x.id === c.course_id)?.title, c.section, c.title].filter(Boolean).join(' › ')}</option>)}
              </select>
            </label>
            <label>Loại
              <select value={state.type} onChange={(e) => set('type', e.target.value as EditorState['type'])}>
                <option value="homework">Về nhà</option>
                <option value="classwork">Làm trên lớp</option>
              </select>
            </label>
            <label>Hạn nộp
              <input data-field="dueDate" ref={dateInput} type="date" value={state.dueDate} aria-invalid={Boolean(fieldIssue('dueDate'))}
                onChange={(e) => { setBadDate(e.currentTarget.validity.badInput); set('dueDate', e.target.value) }} />
              {fieldIssue('dueDate') && <small className="aed-field-error">{fieldIssue('dueDate')}</small>}
            </label>
            <label className="aed-wide">Bài giảng liên quan
              <select value={state.lessonId ?? ''} onChange={(e) => set('lessonId', e.target.value || null)}>
                <option value="">Không</option>
                {state.lessonId && !lessons.some((l) => l.id === state.lessonId) && <option value={state.lessonId}>Bài giảng đang gắn</option>}
                {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </label>
            <label className="aed-check aed-wide">
              <input type="checkbox" checked={state.isExam} disabled={locked} onChange={(e) => {
                const on = e.target.checked
                change((s) => ({ ...s, isExam: on, timeLimit: on && !s.id && !s.timeLimit ? String(EXAM_MINUTES) : s.timeLimit }))
              }} />
              Đề thi (chấm theo thang THPT)
            </label>
            {exam && <label>Thời gian làm (phút)
              <input data-field="timeLimit" inputMode="numeric" value={state.timeLimit} aria-invalid={Boolean(fieldIssue('timeLimit'))}
                placeholder="không giới hạn" onChange={(e) => set('timeLimit', e.target.value)} />
              {fieldIssue('timeLimit') && <small className="aed-field-error">{fieldIssue('timeLimit')}</small>}
            </label>}
            {original.needsChangeNote && <label className="aed-wide">Ghi chú bản mới *
              <small className="muted">Bài đang được giao: lưu sẽ phát hành bản mới, học sinh đang có bản cũ giữ bản cũ.</small>
              <textarea data-field="changeNote" rows={2} value={state.changeNote} aria-invalid={Boolean(fieldIssue('changeNote'))}
                placeholder="Ví dụ: sửa đáp án câu 3" onChange={(e) => set('changeNote', e.target.value)} />
              {fieldIssue('changeNote') && <small className="aed-field-error">{fieldIssue('changeNote')}</small>}
            </label>}
            {onOldEditor && <button type="button" className="btn-link aed-wide" onClick={() => requestLeave(onOldEditor)}>Xem và so sánh các bản (mở khung soạn cũ)</button>}
          </div>
        </section>
      </>}
    </div>

    {suggest && <ReportDialog label="Gợi ý chia điểm" onClose={() => setSuggest(false)}>
      <div className="modal-card aed-suggest">
        <div className="aed-suggest-head">
          <div>
            <h2>Gợi ý chia điểm</h2>
            <p className="muted">Tổng 10 điểm. Chọn cách phù hợp với bài của thầy cô.</p>
          </div>
          <button type="button" className="icon-btn icon-btn-sm" aria-label="Đóng" onClick={() => setSuggest(false)}><Icon name="close" size={14} /></button>
        </div>
        <div className="aed-suggestions">
          {suggestionCards.map(({ mode, name, badge, desc, values }) => {
            const hasRounding = values.some((v) => Math.round(v * 100) % 5 !== 0)
            return <section key={mode} className={badge ? 'is-recommended' : ''}>
              <div className="aed-suggest-title">
                <h3>{name}</h3>
                {badge && <span className="aed-badge">{badge}</span>}
              </div>
              <p>{desc}</p>
              <table>
                <tbody>
                  {ORDER.filter((kind) => questions.some((x) => x.kind === kind)).map((kind) => {
                    const kindCents = values.reduce<number[]>((acc, v, i) => (questions[i].kind === kind ? [...acc, Math.round(v * 100)] : acc), [])
                    const uniform = new Set(kindCents).size === 1
                    const perLabel = uniform ? fmtCents(kindCents[0]) : `${fmtCents(Math.min(...kindCents))}–${fmtCents(Math.max(...kindCents))}`
                    const sumCents = kindCents.reduce((a, b) => a + b, 0)
                    return <tr key={kind}>
                      <th>{KINDS[kind]}</th>
                      <td className="aed-num">{perLabel} × {kindCents.length}</td>
                      <td className="aed-num">= {fmtCents(sumCents)}</td>
                    </tr>
                  })}
                </tbody>
                <tfoot><tr><th colSpan={2}>Tổng</th><td className="aed-num">10,00</td></tr></tfoot>
              </table>
              {hasRounding && <small className="muted aed-round-note">Không chia tròn được, có câu lệch 0,01.</small>}
              <button type="button" className="btn-primary btn-sm" onClick={() => {
                setUndo({ plan, edited: scoreEdited })
                const next = questions.map((x, i) => ({ ...x, score: fmtCents(Math.round(values[i] * 100)) }))
                updatePlan(inferPlan(next))
                setSuggest(false)
              }}>Dùng cách này</button>
            </section>
          })}
        </div>
      </div>
    </ReportDialog>}

    {conflict && <ReportDialog label="Chọn bản để soạn" onClose={() => {}}>
      <div className="modal-card rep-confirm">
        <h2>{conflict.lockBlocked ? 'Bài đã khóa hoặc chưa kiểm tra được khóa' : 'Bài đã lưu có thay đổi'}</h2>
        <p>{conflict.lockBlocked
          ? 'Chưa thể sửa bài gốc. Có thể giữ toàn bộ nội dung nháp bằng cách lưu thành bản sao.'
          : 'Bài trên máy chủ khác lúc viết nháp. Chọn bản muốn tiếp tục; chưa bản nào bị ghi đè.'}</p>
        {error && <p role="alert" className="rep-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" disabled={busy} className="btn-secondary" onClick={() => { forget(); conflictRef.current = false; setConflict(null) }}>Dùng bản đã lưu</button>
          {conflict.lockBlocked && <button type="button" className="btn-primary" disabled={busy} onClick={() => void copyDraft()}>Lưu nháp này thành bản sao</button>}
          {!conflict.lockBlocked && <button type="button" className="btn-primary" onClick={() => { restore(conflict.draft); conflictRef.current = false; setConflict(null) }}>Dùng bản nháp</button>}
        </div>
      </div>
    </ReportDialog>}

    {fixing && <FixQuestionDialog source={source} assignmentId={id!} {...fixing} workedCount={lock?.workedCount ?? 0} leaveGuardRef={fixGuard}
      onClose={() => setFixing(null)} onSaved={(msg, exerciseId) => { setNotice(msg); onFixed(); void refresh(exerciseId) }} />}

    {confirm && <ReportDialog label={confirm.title} onClose={() => setConfirm(null)}><div className="modal-card rep-confirm">
      <h2>{confirm.title}</h2><p>{confirm.text}</p>
      <div className="modal-actions">
        <button type="button" autoFocus className="btn-secondary" onClick={() => setConfirm(null)}>{confirm.stay}</button>
        <button type="button" className="btn-primary" onClick={() => { const { action } = confirm; setConfirm(null); action() }}>{confirm.go}</button>
      </div>
    </div></ReportDialog>}
  </ReportDialog>
}

function examSummaryText(questions: EditorQuestion[]) {
  const { counts, other, max } = examStructure(questions)
  return `Phần I ${counts.mcq}/18 · II ${counts.true_false}/4 · III ${counts.short}/6${other ? ` · ${other} câu khác` : ''}. Máy chấm tối đa ${viNum(max)} điểm, khi chấm quy về thang 10.`
}
