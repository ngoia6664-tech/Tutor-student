import ToolSheet, { useCompactLayout } from '../components/ToolSheet'
import { Fragment, useState, useMemo, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import AssignLibraryDialog from '../components/AssignLibraryDialog'
import LibraryReader from '../components/LibraryReader'
import LessonPresenter from '../components/LessonPresenter'
import LibraryEditorDialog, { LibraryCreateDialog } from '../components/LibraryEditorDialog'
import AssignmentEditorScreen, { type EditorSaved } from '../components/AssignmentEditorScreen'
import ReportDialog from '../components/ReportDialog'
import LibraryItemActions, { confirmLibraryChange, materialKind } from '../components/LibraryItemActions'
import KhoDialogs, { KhoConfirmHost, type KhoDialog, type KhoDone } from '../components/KhoDialogs'
import KhoMenu from '../components/KhoMenu'
import KhoNodeMenu, { KhoFolderMenu, type KhoActions } from '../components/KhoNodeMenu'
import { isLooseCourse, type Chapter, type Course, type ItemsResult, type LibraryChange, type LibraryFolder, type LibraryKind, type LibraryMaterial, type Me, type TeacherData } from '../../lib/teacherData'
import { libraryEditorUrl, libraryImportUrl } from '../../lib/libraryEditorFrame'
import { errMsg } from '../../lib/errors.js'
import { confirmDeleteMany } from '../../lib/dialog.js'
import { MISSING_ITEM, NO_SECTION } from '../../lib/teacherData/libraryTree'
import { LoadRetry, useDataMode } from '../components/DataMode'
import { buildTree, filterMaterials, materialsIn, nodePath, survivingSelection, treePath, type SourceFilter, type TreeNode, type TreeSelection } from '../utils/libraryNav'
import { canPick, deleteManyText, groupByFolder, isMine, itemRef, placeOf, submittedCount, submittedText } from '../utils/khoTree'
import { readLessonProgress, requestPresenterFullscreen, resumeLabel } from '../utils/lessonPresenter'
import '../styles/kho-2412.css'
import '../styles/kho-nho.css'

/** Điện thoại và iPad dọc: danh sách gọn, bảng chọn, chi tiết có nút ghim đáy (kho-nho.css dùng cùng mốc) */
const SMALL = '(max-width: 1024px)'

function renderMaterialBadge(type: LibraryMaterial['type']) {
  if (type === 'Bài giảng') {
    return (
      <span className="mat-icon is-video" title="Video / Bài giảng">
        <Icon name="video" size={16} />
      </span>
    )
  }
  if (type === 'Đề thi thử THPT') {
    return (
      <span className="mat-icon is-exam" title="Đề kiểm tra / Thi thử">
        <Icon name="check" size={16} />
      </span>
    )
  }
  return (
    <span className="mat-icon is-doc" title="Bài tập luyện tập">
      <Icon name="fileDoc" size={16} />
    </span>
  )
}

function getMaterialScale(m: LibraryMaterial, real = false): { text: string; icon: 'clock' | 'check' } {
  // Chế độ thật: không có cột thời lượng bài giảng; số câu lấy từ exercises(count)
  if (real) return m.type === 'Bài giảng'
    ? { text: '—', icon: 'clock' }
    : { text: m.questionCount === undefined ? '—' : `${m.questionCount} câu`, icon: 'check' }
  if (m.type === 'Bài giảng') {
    if (m.id === 'lib1') return { text: '24 phút', icon: 'clock' }
    if (m.id === 'lib3') return { text: '32 phút', icon: 'clock' }
    if (m.id === 'lib6') return { text: '28 phút', icon: 'clock' }
    if (m.id === 'lib7') return { text: '20 phút', icon: 'clock' }
    if (m.id === 'lib10') return { text: '35 phút', icon: 'clock' }
    return { text: '25 phút', icon: 'clock' }
  }
  return {
    text: m.questionCount ? `${m.questionCount} câu` : '15 câu',
    icon: 'check',
  }
}

export type LibraryTarget = { id: string; n: number }

export default function LibraryPage({
  materials,
  courses,
  chapters,
  versionUpdatesUnavailable,
  target,
  onRetry,
  onReloadLibrary,
  staff,
  source,
  onAssigned,
  onToast,
  onGoBuilder,
  onTrackAssignment,
  onContentChanged,
  headerSlot,
}: {
  materials: LibraryMaterial[]
  courses: Course[]
  chapters: Chapter[]
  versionUpdatesUnavailable?: boolean
  target?: LibraryTarget
  onRetry: () => void
  onReloadLibrary: () => Promise<void>
  staff: Me
  source: TeacherData
  onAssigned: (message: string) => void
  onToast: (msg: string) => void
  onGoBuilder: () => void
  onTrackAssignment?: (id: string) => void
  /** Vừa lưu bài hoặc sửa câu: Trang chủ, Chấm bài... tải lại */
  onContentChanged?: () => void
  headerSlot?: HTMLElement | null
}) {
  const { real, blockWrite } = useDataMode()
  const small = useCompactLayout(SMALL)
  const [mockItems, setItems] = useState<LibraryMaterial[]>(materials)
  const items = real ? materials : mockItems
  const [scopeOpen, setScopeOpen] = useState(false)
  const [treeCollapsed, setTreeCollapsed] = useState(false)
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [query, setQuery] = useState('')
  const [treeSelection, setTreeSelection] = useState<TreeSelection>({ type: 'all' })
  // Chưa bấm mũi tên: mở lớp đầu tiên (và môn đầu tiên của lớp đó)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [selectedId, setSelectedId] = useState<string>(materials[0]?.id || '')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const tableScrollRef = useRef<HTMLDivElement>(null)
  const appliedTarget = useRef<number | null>(null)
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null)

  useEffect(() => {
    if (!target || target.n === appliedTarget.current) return
    appliedTarget.current = target.n
    setSourceFilter('all')
    setTypeFilter('all')
    setTreeSelection({ type: 'all' })
    setQuery('')
    setSelectedId(target.id)
    setMutationError('')
    setDrawerOpen(true)
    setPendingScrollId(target.id)
  }, [target])
  const [readItem, setReadItem] = useState<{ id: string; kind: LibraryKind } | null>(null)
  const [readerRevision, setReaderRevision] = useState(0)
  const [presenting, setPresenting] = useState<{ id: string; title: string; fromReader: boolean } | null>(null)
  const [presentRevision, setPresentRevision] = useState(0)
  const presentTriggerRef = useRef<HTMLElement | null>(null)
  const [editor, setEditor] = useState<{ url: string; title: string } | null>(null)
  const importedIds = useRef<string[]>([])
  // Màn soạn bài tập / đề thi; khung cũ (editor) còn lo bài giảng và so sánh các bản
  const [authoring, setAuthoring] = useState<{ id: string | null; isExam?: boolean; chapterId?: string; unassigned?: boolean } | null>(null)
  // Sửa câu ngay trong trình soạn: trang xem đề nằm dưới phải nạp lại khi đóng
  const fixedInEditor = useRef(false)
  const [savedNotice, setSavedNotice] = useState<EditorSaved | null>(null)
  const [mutationBusy, setMutationBusy] = useState(false)
  const mutationRunning = useRef(false)
  const [mutationError, setMutationError] = useState('')
  const [libraryRefreshFailed, setLibraryRefreshFailed] = useState(false)
  const [khoDialog, setKhoDialog] = useState<KhoDialog | null>(null)
  const [reveal, setReveal] = useState<TreeSelection | null>(null)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [topicFolders, setTopicFolders] = useState<{ chapterId: string; list: LibraryFolder[]; failed?: boolean } | null>(null)
  const [foldersRevision, setFoldersRevision] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !readItem && !presenting && !editor && !authoring && !document.querySelector('dialog[open]')) {
        setDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [readItem, presenting, editor, authoring])

  function startPresenting(id: string, title: string, trigger: HTMLElement | null, fromReader = false) {
    presentTriggerRef.current = trigger
    // Xin toàn màn hình ngay trong thao tác bấm, trước khi chờ tải nội dung bài giảng.
    requestPresenterFullscreen()
    setPresenting({ id, title, fromReader })
  }

  function finishPresenting() {
    setPresenting(null)
    setPresentRevision((n) => n + 1)
    requestAnimationFrame(() => {
      const trigger = presentTriggerRef.current
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    })
  }

  // Modals state
  const [showJsonModal, setShowJsonModal] = useState(false)
  const [jsonText, setJsonText] = useState('')
  const [assignModalItem, setAssignModalItem] = useState<LibraryMaterial | null>(null)
  const [assignCourseModalItem, setAssignCourseModalItem] = useState<Course | null>(null)
  // Màn nhỏ hỏi loại bài trước; 'form': đã chọn bài giảng, mở khung nhập của bản mẫu
  const [showCreateModal, setShowCreateModal] = useState<boolean | 'form'>(false)
  const [createType, setCreateType] = useState<LibraryMaterial['type']>('Bài giảng')
  const [createTitle, setCreateTitle] = useState('')
  const [createCourseId, setCreateCourseId] = useState('course-phys-my')
  const [createSection, setCreateSection] = useState('Chuyên đề Dao động cơ nâng cao')
  const [createTopic, setCreateTopic] = useState('')
  const [createContent, setCreateContent] = useState('')
  const [editModalItem, setEditModalItem] = useState<LibraryMaterial | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editSummary, setEditSummary] = useState('')

  function openEditor(kind: LibraryKind, title: string, options?: Parameters<typeof libraryEditorUrl>[1]) {
    if (kind === 'assignment') {
      setShowCreateModal(false)
      setAuthoring({ id: options?.id ?? null, isExam: options?.exam, chapterId: options?.chapterId })
      return
    }
    if (!real || source.mode !== 'real') return
    setShowCreateModal(false)
    setEditor({ title, url: libraryEditorUrl(kind, options) })
  }

  function openImport() {
    if (!real || source.mode !== 'real') return
    importedIds.current = []
    setShowCreateModal(false)
    setEditor({ title: 'Nhập bài từ file', url: libraryImportUrl() })
  }

  function importSaved(ids: string[]) {
    importedIds.current = [...new Set([...importedIds.current, ...ids])]
    void refreshLibrary()
    onContentChanged?.()
  }

  function closeEditor() {
    setEditor(null)
    if (!importedIds.current.length) return
    setSourceFilter('all')
    setTypeFilter('all')
    setQuery('')
    setTreeSelection({ type: 'imported', ids: importedIds.current })
    setSelectedId(importedIds.current[0])
    importedIds.current = []
  }

  async function refreshLibrary() {
    setLibraryRefreshFailed(false)
    try {
      await onReloadLibrary()
      if (!real) {
        // Dữ liệu mẫu giữ thêm bài tự tạo ngay trên màn, nguồn không biết: giữ các bài đó, phần còn lại lấy bản mới
        const fresh = (await source.library()).materials
        setItems((prev) => [...prev.filter((m) => !fresh.some((f) => f.id === m.id)), ...fresh])
      }
    } catch {
      setLibraryRefreshFailed(true)
    }
  }

  function editorSaved(id: string) {
    setEditor(null)
    setSelectedId(id)
    if (readItem) {
      setReadItem({ ...readItem, id })
      setReaderRevision((n) => n + 1)
    }
    onToast('Đã lưu học liệu.')
    void refreshLibrary()
    onContentChanged?.()
  }

  function authoringSaved(saved: EditorSaved) {
    setAuthoring(null)
    setSelectedId(saved.id)
    if (readItem) {
      setReadItem({ ...readItem, id: saved.id })
      setReaderRevision((n) => n + 1)
    }
    if (saved.unassigned || saved.published) setSavedNotice(saved)
    else onToast('Đã lưu bài.')
    void refreshLibrary()
    fixedInEditor.current = false
    onContentChanged?.()
  }

  /** Trả lý do khi không tạo được (trình soạn đang che cột bên phải) */
  async function copyAssignment(sourceId: string): Promise<string | undefined> {
    if (mutationRunning.current) return 'Đang có thao tác khác. Thử lại sau giây lát.'
    mutationRunning.current = true
    setMutationBusy(true)
    setMutationError('')
    try {
      const id = await source.copyAssignment(sourceId)
      await refreshLibrary()
      setSelectedId(id)
      setDrawerOpen(false)
      setAuthoring({ id, unassigned: true })
      onToast('Đã tạo bản sao trong Kho của tôi.')
    } catch (error) {
      const reason = error?.code === 'P0001' && typeof error.message === 'string' ? error.message : errMsg(error)
      setMutationError(reason)
      return reason
    } finally {
      mutationRunning.current = false
      setMutationBusy(false)
    }
  }

  async function changeMaterial(item: LibraryMaterial, action: LibraryChange) {
    if (mutationRunning.current) return
    mutationRunning.current = true
    setMutationBusy(true)
    setMutationError('')
    try {
      // Bản mẫu chỉ có đường xóa
      const target = source.mode === 'real' ? source : { changeLibraryItem: async () => { await source.deleteItems([itemRef(item)]) } }
      const note = action === 'delete' && item.type !== 'Bài giảng' ? submittedText(await submittedCount(source, [item])) : ''
      if (!(await confirmLibraryChange(target, item, action, note))) return
      if (action === 'delete') {
        setDrawerOpen(false)
        if (!real) setItems((prev) => prev.filter((m) => m.id !== item.id))
        onContentChanged?.()
      }
      const done = { delete: 'Đã xóa', hide: 'Đã ẩn', show: 'Đã hiện' }
      onToast(`${done[action]} “${item.title}”.`)
      await refreshLibrary()
    } catch (error) {
      setMutationError(error?.code === 'P0001' && typeof error.message === 'string' ? error.message : errMsg(error))
    } finally {
      mutationRunning.current = false
      setMutationBusy(false)
    }
  }

  /** Mọi thao tác sửa cây: một việc một lúc, lỗi thì đọc lại Kho vì có thể đã ghi một phần */
  async function runKho(job: () => Promise<KhoDone | null>) {
    if (mutationRunning.current) return
    mutationRunning.current = true
    setMutationBusy(true)
    setMutationError('')
    try {
      const done = await job()
      if (done) await khoSaved(done)
    } catch (error) {
      setScopeOpen(false)
      setMutationError(errMsg(error))
      await refreshLibrary()
    } finally {
      mutationRunning.current = false
      setMutationBusy(false)
    }
  }

  async function khoSaved({ message, reveal: next }: KhoDone) {
    setKhoDialog(null)
    onToast(message)
    await refreshLibrary()
    setFoldersRevision((n) => n + 1)
    if (!next) return
    if (sourceFilter === 'shared') setSourceFilter('all')
    setReveal(next)
  }

  async function finishItems(verb: string, result: ItemsResult) {
    setPicked(result.failed.map((f) => f.id))
    await khoSaved({ message: `Đã ${verb} ${result.done} bài.` })
    if (result.failed.length) setKhoDialog({ type: 'result', title: `${result.failed.length} bài chưa ${verb} được`,
      failed: result.failed.map((f) => ({ ...f, title: f.title || items.find((m) => m.id === f.id)?.title || '' })) })
  }

  function deletePicked() {
    void runKho(async () => {
      const list = pickedItems
      if (!(await confirmDeleteMany(`${list.length} bài đã chọn`, deleteManyText(list, await submittedCount(source, list))))) return null
      const result = await source.deleteItems(list.map(itemRef))
      if (!real) {
        // Bài tự tạo trên màn mẫu: nguồn không có, gỡ khỏi màn là xong
        const failed = result.failed.filter((f) => f.reason !== MISSING_ITEM)
        setItems((prev) => prev.filter((m) => !list.some((x) => x.id === m.id) || failed.some((f) => f.id === m.id)))
        await finishItems('xóa', { done: list.length - failed.length, failed })
      } else await finishItems('xóa', result)
      onContentChanged?.()
      return null
    })
  }

  const sourceItems = useMemo(() => filterMaterials(items, sourceFilter), [items, sourceFilter])
  // Nguồn + loại đã lọc: số trong cây và danh sách đều lấy từ đây
  const base = useMemo(() => filterMaterials(items, sourceFilter, typeFilter), [items, sourceFilter, typeFilter])
  // Khóa của kho kia vẫn hiện khi còn bài thuộc nguồn đang lọc
  const tree = useMemo(() => buildTree(courses.filter((c) => sourceFilter === 'all'
    || (c.owner_id === null) === (sourceFilter === 'shared')
    || materialsIn(sourceItems, courses, chapters, { type: 'course', courseId: c.id }).length > 0), chapters),
  [courses, chapters, sourceFilter, sourceItems])
  const countOf = (selection: TreeSelection) => materialsIn(base, courses, chapters, selection).length

  // Lọc danh sách tài liệu
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const inNode = materialsIn(base, courses, chapters, treeSelection)
    if (!q) return inNode
    return inNode.filter((m) => [m.title, m.chapter, m.section, m.topic, m.summary, m.subject]
      .some((text) => text?.toLowerCase().includes(q)))
  }, [base, courses, chapters, treeSelection, query])

  // Đọc lại Kho xong: mở nhánh của mục vừa lưu; mục đang chọn không còn thì về cấp trên
  const previousTree = useRef(tree)
  useEffect(() => {
    const before = previousTree.current
    previousTree.current = tree
    const path = reveal && nodePath(tree, JSON.stringify(reveal))
    if (reveal) setReveal(null)
    if (path) {
      setExpanded((prev) => ({ ...prev, ...Object.fromEntries(path.slice(0, -1).map((n) => [n.key, true])) }))
      setTreeSelection(reveal)
    } else setTreeSelection((now) => survivingSelection(before, tree, now, chapters))
  }, [tree, reveal])

  // Thư mục chỉ có ở chủ đề đang xem
  const topicId = treeSelection.type === 'topic' ? treeSelection.chapterId : null
  useEffect(() => {
    if (!topicId) return
    let live = true
    source.folders(topicId).then(
      (list) => { if (live) setTopicFolders({ chapterId: topicId, list }) },
      () => { if (live) setTopicFolders({ chapterId: topicId, list: [], failed: true }) },
    )
    return () => { live = false }
  }, [source, topicId, foldersRevision])
  const folderState = topicId && topicFolders?.chapterId === topicId ? topicFolders : null
  const folders = folderState?.list ?? []
  const topicMine = Boolean(topicId) && isMine(chapters.find((c) => c.id === topicId), staff)
  const searching = Boolean(query.trim())
  const groups = groupByFolder(filtered, folders).filter((g) => !folders.length || !searching || g.items.length)

  const pickable = filtered.filter((m) => canPick(m, staff))
  // Chỉ thao tác trên bài đang thấy, để không xóa nhầm bài bị bộ lọc che
  const pickedItems = pickable.filter((m) => picked.includes(m.id))
  const togglePick = (id: string) => setPicked((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])

  // Khóa của mình đang xem: ẩn / hiện riêng bài Kho chung trong khóa này
  const viewedCourse = 'courseId' in treeSelection && !isLooseCourse(treeSelection.courseId) ? courses.find((c) => c.id === treeSelection.courseId) : undefined
  const myCourse = isMine(viewedCourse, staff) ? viewedCourse : undefined
  const hiddenHere = (m: LibraryMaterial) => Boolean(myCourse && m.hiddenInCourses?.includes(myCourse.id))

  function toggleHiddenHere(item: LibraryMaterial) {
    void runKho(async () => {
      const hidden = !hiddenHere(item)
      await source.setHiddenInCourse(myCourse!.id, itemRef(item), hidden)
      return { message: `${hidden ? 'Đã ẩn' : 'Đã hiện'} “${item.title}” trong khóa “${myCourse!.title}”.` }
    })
  }

  const khoActions: KhoActions = { source, staff, courses, chapters, open: setKhoDialog, run: runKho, onAssignCourse: setAssignCourseModalItem,
    onNotify: notifyNode }

  function notifyNode(selection: TreeSelection, title: string) {
    openNotify(title, materialsIn(items, courses, chapters, selection), 'courseId' in selection ? selection.courseId : undefined, selection.type !== 'course')
  }

  /** Bài đang ẩn thì học sinh không thấy: không đưa vào danh sách Báo */
  function openNotify(title: string, list: LibraryMaterial[], courseId?: string, all = false) {
    setKhoDialog({ type: 'notify', title, all, items: list.filter((m) => !m.hidden && !m.hiddenInCourses?.includes(courseId!)) })
  }

  function selectSource(value: typeof sourceFilter) {
    setSourceFilter(value)
    setTreeSelection({ type: 'all' })
  }

  const activeItem = useMemo(() => {
    return real ? items.find((m) => m.id === selectedId) : filtered.find((m) => m.id === selectedId) || filtered[0]
  }, [filtered, items, real, selectedId])

  useEffect(() => {
    if (!pendingScrollId) return
    const container = tableScrollRef.current
    if (!container) return
    const rows = container.querySelectorAll<HTMLElement>('[data-material-id]')
    for (const row of rows) {
      if (row.dataset.materialId === pendingScrollId) {
        row.scrollIntoView?.({ block: 'nearest' })
        setPendingScrollId(null)
        return
      }
    }
  }, [pendingScrollId, filtered])

  const activeResumeLabel = useMemo(() => {
    if (!activeItem || activeItem.type !== 'Bài giảng') return ''
    return resumeLabel(readLessonProgress(activeItem.id, staff.id))
  }, [activeItem, staff.id, presentRevision])

  // Đường dẫn đủ cấp của mục đang chọn
  const selectedKey = JSON.stringify(treeSelection)
  const breadcrumbText = treeSelection.type === 'imported' ? `Vừa nhập (${treeSelection.ids.length} bài)`
    : treeSelection.type === 'recent' ? 'Mới thêm'
    : treeSelection.type === 'updates' ? 'Bản mới'
    : treeSelection.type === 'all' ? 'Tất cả học liệu'
    : treeSelection.type === 'orphan' ? 'Chưa xếp chủ đề'
    : treePath(tree, selectedKey)?.join(' › ') ?? 'Kho tài liệu'

  function selectNode(selection: TreeSelection) {
    setTreeSelection(selection)
    setScopeOpen(false)
    if (small) window.scrollTo(0, 0)
  }

  function renderNode(node: TreeNode, openByDefault = false) {
    const count = countOf(node.selection)
    const on = selectedKey === node.key
    const open = expanded[node.key] ?? openByDefault
    const hasChildren = node.children.length > 0
    const railLabel = node.selection.type === 'grade' ? node.selection.grade ?? '?' : count
    return (
      <div key={node.key} className={`tree-node-group ${node.selection.type === 'grade' && node.selection.grade === null ? 'kho-tree-sep' : ''}`}>
        <div className={`tree-branch-row ${on ? 'is-on' : ''}`}>
          {!treeCollapsed && (hasChildren ? (
            <button type="button" className="tree-expand" aria-expanded={open}
              aria-label={`${open ? 'Thu gọn' : 'Mở rộng'} ${node.label}`}
              onClick={() => setExpanded((prev) => ({ ...prev, [node.key]: !open }))}>
              <Icon name={open ? 'chevronDown' : 'chevronRight'} size={14} />
            </button>
          ) : <span className="kho-tree-spacer" />)}
          <button type="button" className={`tree-btn ${on ? 'is-on' : ''} ${treeCollapsed ? 'is-rail-item' : ''}`}
            aria-current={on ? 'true' : undefined} title={`${node.label} (${count})`}
            aria-label={treeCollapsed ? `${node.label} (${count})` : undefined}
            onClick={() => selectNode(node.selection)}>
            {treeCollapsed ? <span className="tree-rail-count">{railLabel}</span> : <>
              <span className="tree-label-text">{node.label}</span><span className="pill">{count}</span>
            </>}
          </button>
          {!treeCollapsed && <KhoNodeMenu node={node} {...khoActions} />}
        </div>
        {hasChildren && open && !treeCollapsed && (
          <div className="tree-level-2">
            {node.children.map((child, i) => renderNode(child, openByDefault && i === 0 && child.selection.type === 'grade'))}
          </div>
        )}
      </div>
    )
  }

  // Thao tác sao chép từ Kho chung về Kho của tôi
  function handleCloneToSelf(item: LibraryMaterial) {
    if (blockWrite()) return
    const cloned: LibraryMaterial = {
      ...item,
      id: `lib-clone-${Date.now()}`,
      title: `${item.title} (Bản sao của tôi)`,
      source: 'Bài tự soạn',
      ownerId: 'teacher-duyanh',
      version: 1,
      hasNewerVersion: false,
      updatedAt: 'Hôm nay',
    }
    setItems((prev) => [cloned, ...prev])
    setSelectedId(cloned.id)
    onToast(`Đã tạo bản sao "${cloned.title}" về Kho của tôi. Thầy/Cô có toàn quyền chỉnh sửa!`)
  }

  // Thao tác nhập JSON
  function handleImportJson() {
    if (blockWrite()) return setShowJsonModal(false)
    if (!jsonText.trim()) {
      onToast('Vui lòng dán nội dung JSON hợp lệ.')
      return
    }
    try {
      const parsed = JSON.parse(jsonText)
      const isExisting = items.find((x) => x.id === parsed.id || x.title === parsed.title)

      if (isExisting) {
        // Cập nhật phiên bản mới
        const nextVer = (isExisting.version || 1) + 1
        setItems((prev) =>
          prev.map((m) =>
            m.id === isExisting.id
              ? {
                  ...m,
                  version: nextVer,
                  hasNewerVersion: false,
                  summary: parsed.summary || m.summary,
                  updatedAt: 'Vừa xong',
                }
              : m
          )
        )
        onToast(`⚡ Đã cập nhật phiên bản mới (Bản ${nextVer}) cho bài "${isExisting.title}".`)
      } else {
        // Tạo bài mới
        const newMat: LibraryMaterial = {
          id: parsed.id || `lib-json-${Date.now()}`,
          title: parsed.title || 'Bài tập nhập từ JSON',
          grade: parsed.grade || 'Lớp 12',
          subject: parsed.subject || 'Vật lý',
          chapter: parsed.chapter || 'Chuyên đề tự nhập',
          type: parsed.type || 'Đề thi thử THPT',
          source: 'Bài tự soạn',
          ownerId: 'teacher-duyanh',
          version: parsed.version || 1,
          hasNewerVersion: false,
          questionCount: parsed.questionCount || 28,
          updatedAt: 'Vừa xong',
          summary: parsed.summary || 'Đề thi nhập tự động từ cấu trúc JSON chuẩn hóa.',
          courseId: 'course-phys-my',
          chapterId: null,
          section: 'Chưa xếp chủ đề',
          topic: 'Chưa xếp chủ đề',
        }
        setItems((prev) => [newMat, ...prev])
        setSelectedId(newMat.id)
        onToast(`Đã nhập thành công bài mới: "${newMat.title}".`)
      }
      setShowJsonModal(false)
      setJsonText('')
    } catch {
      onToast('Định dạng JSON chưa đúng cú pháp, vui lòng kiểm tra lại.')
    }
  }

  const selectedCourseId = treeSelection.type === 'course' ? treeSelection.courseId : null
  const selectedCourse = selectedCourseId && !isLooseCourse(selectedCourseId) ? courses.find((c) => c.id === selectedCourseId) : null

  // Đang mở một chủ đề hoặc một chương trong khóa của mình: báo cả nhóm bài đó
  const notifyScope = !myCourse ? null
    : treeSelection.type === 'topic' ? { what: 'chủ đề', title: chapters.find((c) => c.id === treeSelection.chapterId)?.title ?? '' }
    : treeSelection.type === 'section' && treeSelection.section !== NO_SECTION ? { what: 'chương', title: treeSelection.section } : null

  // Bài mới vào luôn chủ đề đang xem
  const createChapterId = treeSelection.type === 'topic' ? treeSelection.chapterId : undefined

  // Thao tác tạo tài liệu mới
  function handleCreateSubmit() {
    if (blockWrite()) return setShowCreateModal(false)
    if (createType !== 'Bài giảng') return openEditor('assignment', '', {
      exam: createType === 'Đề thi thử THPT', chapterId: createChapterId,
    })
    if (!createTitle.trim()) {
      onToast('Vui lòng nhập tên tài liệu.')
      return
    }
    const newMat: LibraryMaterial = {
      id: `lib-new-${Date.now()}`,
      title: createTitle.trim(),
      grade: 'Lớp 12',
      subject: 'Vật lý',
      chapter: createSection || 'Chuyên đề tự soạn',
      type: createType,
      source: 'Bài tự soạn',
      ownerId: 'teacher-duyanh',
      version: 1,
      hasNewerVersion: false,
      questionCount: createType === 'Bài giảng' ? undefined : 15,
      updatedAt: 'Hôm nay',
      summary: createContent || 'Tài liệu tự biên soạn phục vụ giảng dạy chuyên sâu.',
      courseId: createCourseId,
      chapterId: null,
      section: createSection,
      topic: createTopic || 'Chủ đề tự chọn',
    }
    setItems((prev) => [newMat, ...prev])
    setSelectedId(newMat.id)
    setShowCreateModal(false)
    setCreateTitle('')
    setCreateContent('')
    onToast(`Đã lưu "${newMat.title}" vào Kho của tôi.`)
  }

  // Thao tác sửa tài liệu Kho của tôi
  function handleEditSubmit() {
    if (blockWrite()) return setEditModalItem(null)
    if (!editModalItem || !editTitle.trim()) return
    setItems((prev) =>
      prev.map((m) =>
        m.id === editModalItem.id
          ? {
              ...m,
              title: editTitle.trim(),
              summary: editSummary.trim() || m.summary,
              updatedAt: 'Vừa sửa',
            }
          : m
      )
    )
    onToast(`Đã cập nhật tài liệu "${editTitle.trim()}".`)
    setEditModalItem(null)
  }

  const typeOptions = [
    ['all', 'Tất cả'],
    ['Bài giảng', 'Bài giảng'],
    ['Bài tự luyện về nhà', 'Bài tập'],
    ['Đề thi thử THPT', 'Đề kiểm tra'],
  ].map(([value, name]) => ({ value, name, count: filterMaterials(sourceItems, 'all', value).length }))

  function openRow(m: LibraryMaterial) {
    if (picking) {
      if (canPick(m, staff)) togglePick(m.id)
      return
    }
    setSelectedId(m.id)
    setMutationError('')
    setDrawerOpen(true)
  }
  const isSharedItem = (m: LibraryMaterial) => m.ownerId === null || m.source === 'Kho chung chuẩn hóa'
  const pickBox = (m: LibraryMaterial) => <input type="checkbox" className="kho-pick" aria-label={`Chọn ${m.title}`} disabled={!canPick(m, staff)}
    checked={canPick(m, staff) && picked.includes(m.id)} onChange={() => togglePick(m.id)} onClick={(e) => e.stopPropagation()} />

  // Các mảnh của màn nhỏ
  function kindLine(m: LibraryMaterial) {
    const place = [m.subject !== 'Chưa rõ môn' && m.subject, m.grade !== 'Chưa rõ lớp' && m.grade.replace(/^Lớp /, '')].filter(Boolean).join(' ')
    const scale = getMaterialScale(m, real).text
    return <>
      <b className={m.type === 'Đề thi thử THPT' ? 'is-exam' : ''}>{m.type === 'Bài giảng' ? 'Bài giảng' : m.type === 'Đề thi thử THPT' ? 'Đề thi' : 'Bài tập'}</b>
      {[place, scale !== '—' && scale].filter(Boolean).map((text) => ` · ${text}`)}
    </>
  }
  const tagsOf = (m: LibraryMaterial) => [m.hasNewerVersion && 'Có bản mới', m.hasOlderRecipients && 'Có em còn dùng bản cũ',
    m.hidden && 'Ẩn với học sinh', hiddenHere(m) && 'Đang ẩn trong khóa này'].filter((t): t is string => Boolean(t))
    .map((t) => <span key={t} className="kho-tag">{t}</span>)
  const placesOf = (m: LibraryMaterial) => [...new Set([m.section || m.chapter, m.topic].filter(Boolean))]
  const renderSmallRow = (m: LibraryMaterial) => (
    <div key={m.id} data-material-id={m.id} className={`kho-row ${picking && !canPick(m, staff) ? 'is-unpickable' : ''}`}>
      {picking && <label className="kho-row-tick">{pickBox(m)}</label>}
      <button type="button" className="kho-row-open" onClick={() => openRow(m)}>
        <strong>{m.title}</strong>
        <span>{kindLine(m)}{!isSharedItem(m) && ' · Của\u00a0tôi'}</span>
        <span className="kho-row-path">{placesOf(m).join(' › ')}</span>
        {tagsOf(m)}
      </button>
      <span className="kho-row-date">{m.updatedAt}</span>
      {!picking && <button type="button" className="btn-primary" aria-label={`Giao ${m.title}`} onClick={() => setAssignModalItem(m)}>Giao</button>}
    </div>
  )
  const scopePath = treePath(tree, selectedKey)

  // Các mảnh dùng ở cả hai cỡ màn, chỉ khác chỗ đặt
  const addMenu = staff.role === 'teacher' && (
    <KhoMenu className="btn-secondary btn-xs kho-add" label="Thêm vào Kho" items={[
      { label: 'Khóa', icon: 'library', onSelect: () => setKhoDialog({ type: 'course', place: placeOf(treeSelection, courses, chapters, staff) }) },
      { label: 'Chủ đề', icon: 'plus', onSelect: () => setKhoDialog({ type: 'chapter', place: placeOf(treeSelection, courses, chapters, staff) }) },
      { label: 'Nhập mục lục', icon: 'fileDoc', onSelect: () => setKhoDialog({ type: 'outline', place: placeOf(treeSelection, courses, chapters, staff) }) },
    ]}><Icon name="plus" size={13} /> {small ? 'Thêm khóa, chủ đề, mục lục' : <>Thêm <Icon name="chevronDown" size={12} /></>}</KhoMenu>
  )
  const orphanNode = (
    <div className="tree-node-group kho-tree-sep">
      <button
        type="button"
        className={`tree-btn ${treeSelection.type === 'orphan' ? 'is-on' : ''} ${treeCollapsed ? 'is-rail-item' : ''}`}
        aria-pressed={treeSelection.type === 'orphan'}
        onClick={() => selectNode({ type: 'orphan' })}
        title={`Chưa xếp chủ đề (${countOf({ type: 'orphan' })})`}
        aria-label={treeCollapsed ? `Chưa xếp chủ đề (${countOf({ type: 'orphan' })})` : undefined}
      >
        <span className="row-gap" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
          <span className="folder-badge is-warn">
            <Icon name="alertCircle" size={13} />
          </span>
          {!treeCollapsed && <span className="tree-label-text">Chưa xếp chủ đề</span>}
        </span>
        {!treeCollapsed && <span className="pill is-warn">{countOf({ type: 'orphan' })}</span>}
      </button>
    </div>
  )
  const pickButton = staff.role === 'teacher' && (
    <button type="button" className={`btn-secondary btn-sm ${picking ? 'is-active' : ''}`} aria-pressed={picking}
      onClick={() => { setPicking(!picking); setPicked([]) }}>{picking ? 'Thôi chọn' : small ? 'Chọn' : 'Chọn nhiều'}</button>
  )
  const createButton = (
    <button type="button" className="btn-primary btn-sm" onClick={() => setShowCreateModal(true)}
      title="Tạo bài giảng, bài tập mới hoặc tải lên tài liệu">
      <Icon name="plus" size={14} /> {real && !small ? 'Soạn mới' : 'Tạo bài'}
    </button>
  )
  const assignButton = activeItem && (
    <button
      type="button"
      className="btn-primary btn-sm"
      onClick={() => {
        setDrawerOpen(false)
        setAssignModalItem(activeItem)
      }}
    >
      <Icon name="send" size={14} /> Giao bài
    </button>
  )
  const presentButton = activeItem && (
    <button
      type="button"
      className="btn-primary btn-sm lib-present-btn"
      aria-haspopup="dialog"
      onClick={(e) => startPresenting(activeItem.id, activeItem.title, e.currentTarget, false)}
    >
      <span className="lib-present-btn-main">
        <Icon name="present" size={14} /> Chiếu
      </span>
      {activeResumeLabel && <small className="lib-present-resume">{activeResumeLabel}</small>}
    </button>
  )
  const readButton = activeItem && (
    <button
      type="button"
      className="btn-secondary btn-sm"
      aria-haspopup="dialog"
      autoFocus={!small}
      onClick={() => setReadItem({ id: activeItem.id, kind: materialKind(activeItem) })}
    >
      <Icon name="eye" size={14} /> Xem nội dung
    </button>
  )

  return (
    <div className="page-block library-viewport">
      {/* Tiêu đề + lọc loại nằm trên thanh đầu trang (App chừa .library-header-slot) */}
      {headerSlot && createPortal(
        <>
          <h1 className="library-header-title">Kho tài liệu</h1>
          {/* Đủ chỗ: bốn nút một hàng; hẹp: một ô chọn. CSS (.kho-type) chỉ cho một trong hai hiện. */}
          {!small && <div className="kho-type">
            <div className="subtabs-row lib-subtabs">
              {typeOptions.map(({ value, name, count }) => (
                <button
                  key={value}
                  type="button"
                  className={`subtab-pill ${typeFilter === value ? 'is-active' : ''}`}
                  aria-pressed={typeFilter === value}
                  onClick={() => setTypeFilter(value)}
                >
                  {name} {count}
                </button>
              ))}
            </div>
            <CustomSelect
              value={typeFilter}
              onChange={setTypeFilter}
              options={typeOptions.map(({ value, name, count }) => ({ value, label: `${name} (${count})` }))}
            />
          </div>}
        </>,
        headerSlot,
      )}
      {versionUpdatesUnavailable && <LoadRetry label="Bản mới" onRetry={onRetry} />}

      {/* 3 CỘT KHO TÀI LIỆU */}
      {!small && <button
        type="button"
        className="btn-secondary compact-only library-scope-trigger"
        onClick={() => {
          setTreeCollapsed(false)
          setScopeOpen(true)
        }}
      >
        ☰ Danh mục: {breadcrumbText}
      </button>}

      <div className={`library-3col ${treeCollapsed ? 'is-tree-collapsed' : ''}`}>
        {/* CỘT 1: CÂY KHÓA › CHƯƠNG › CHỦ ĐỀ & CHƯA XẾP CHỦ ĐỀ */}
        <ToolSheet
          open={scopeOpen}
          onClose={() => setScopeOpen(false)}
          title={small ? 'Chọn khóa, chủ đề' : 'Cây Khóa học & Chủ đề'}
          desktopClassName="library-tree-host"
        >
          <aside className={`panel tree-col ${treeCollapsed ? 'is-collapsed' : ''}`}>
            {!small && <div className="panel-head lib-tree-head">
              <div className="row-gap" style={{ gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 3v12a4 4 0 0 0 4 4h2M4 7h6M14 5h6M14 9h6M14 17h6M14 21h6" /></svg>
                {!treeCollapsed && <h3>Cây danh mục</h3>}
              </div>
              {!treeCollapsed && addMenu}
              <button
                type="button"
                className="icon-btn icon-btn-xs tree-collapse-toggle"
                onClick={() => setTreeCollapsed((v) => !v)}
                title={treeCollapsed ? 'Mở rộng danh mục' : 'Thu gọn danh mục'}
                aria-label={treeCollapsed ? 'Mở rộng danh mục' : 'Thu gọn danh mục'}
              >
                <Icon name={treeCollapsed ? 'panelLeftOpen' : 'panelLeftClose'} size={16} />
              </button>
            </div>}

            {/* BỘ LỌC NGUỒN TRÊN ĐỈNH CÂY */}
            {!treeCollapsed && (
              <div className="tree-source-tabs" role="tablist" aria-label="Lọc nguồn kho học liệu">
                <button
                  type="button"
                  className={`tree-source-btn ${sourceFilter === 'all' ? 'is-active' : ''}`}
                  onClick={() => selectSource('all')}
                >
                  Tất cả
                </button>
                <button
                  type="button"
                  className={`tree-source-btn ${sourceFilter === 'shared' ? 'is-active' : ''}`}
                  onClick={() => selectSource('shared')}
                  title="Chỉ tài liệu Kho chung do Admin kiểm định"
                >
                  Kho chung
                </button>
                <button
                  type="button"
                  className={`tree-source-btn ${sourceFilter === 'self' ? 'is-active' : ''}`}
                  onClick={() => selectSource('self')}
                  title="Chỉ tài liệu trong Kho của tôi do tôi tự soạn"
                >
                  Kho của tôi
                </button>
              </div>
            )}

            {/* DANH SÁCH CÂY */}
            <div className="tree-list">
              {/* Lối tắt */}
              <div className="tree-shortcuts">
                {([
                  { selection: { type: 'all' }, label: 'Tất cả học liệu', icon: 'library' },
                  { selection: { type: 'recent' }, label: 'Mới thêm', icon: 'clock' },
                  { selection: { type: 'updates' }, label: 'Bản mới', icon: 'sparkles' },
                ] as const).map(({ selection, label, icon }) => {
                  const count = countOf(selection)
                  return (
                    <button key={selection.type} type="button"
                      className={`tree-btn ${treeSelection.type === selection.type ? 'is-on' : ''} ${treeCollapsed ? 'is-rail-item' : ''}`}
                      aria-pressed={treeSelection.type === selection.type}
                      title={`${label} (${count})`} aria-label={treeCollapsed ? `${label} (${count})` : undefined}
                      onClick={() => selectNode(selection)}>
                      <span className="row-gap"><Icon name={icon} size={14} />
                        {!treeCollapsed && <span className="tree-label-text">{label}</span>}
                      </span>
                      {!treeCollapsed && <span className="pill">{count}</span>}
                    </button>
                  )
                })}
              </div>

              {/* Lớp › Môn › Khóa › Chương › Chủ đề: tên lọc danh sách, mũi tên mở nhánh */}
              {small && orphanNode}
              {tree.map((node, i) => renderNode(node, i === 0))}

              {!small && orphanNode}
            </div>
            {small && addMenu}
          </aside>
        </ToolSheet>

        {/* CỘT 2: DANH SÁCH TÀI LIỆU Ở GIỮA */}
        <section className="panel library-mid-col">
          <div className={small ? 'kho-tools' : 'panel-head lib-mid-head'}>
            <div className="search-box lib-search-box">
              <Icon name="search" size={15} />
              <input
                placeholder={small ? 'Tìm bài, chủ đề' : 'Tìm theo tên bài, chương, chủ đề'}
                aria-label="Tìm theo tên bài, chương, chủ đề"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            {small ? <>
              {createButton}
              <button type="button" className="kho-scope" aria-haspopup="dialog" onClick={() => { setTreeCollapsed(false); setScopeOpen(true) }}>
                <span>
                  {scopePath?.[scopePath.length - 1] ?? breadcrumbText}
                  {sourceFilter !== 'all' && <small> · {sourceFilter === 'shared' ? 'Kho chung' : 'Kho của tôi'}</small>}
                  {scopePath && scopePath.length > 1 && <small className="kho-scope-path">{scopePath.slice(0, -1).join(' › ')}</small>}
                </span>
                <Icon name="chevronDown" size={18} />
              </button>
              {pickButton}
              <div className="kho-seg" role="group" aria-label="Loại tài liệu">
                {typeOptions.map(({ value, name, count }) => (
                  <button key={value} type="button" aria-pressed={typeFilter === value} onClick={() => setTypeFilter(value)}>
                    {name === 'Đề kiểm tra' ? 'Đề thi' : name} {count}
                  </button>
                ))}
              </div>
            </> : <>{pickButton}{createButton}</>}
          </div>
          {(!small || treeSelection.type === 'imported' || selectedCourse || notifyScope) && <div className="kho-path">
            <strong>{small && selectedCourse ? 'Cả khóa này' : small && notifyScope ? `Cả ${notifyScope.what} này` : <>{breadcrumbText}{treeSelection.type !== 'imported' && ` (${filtered.length})`}</>}</strong>
            {treeSelection.type === 'imported' && (
              <button type="button" className="btn-secondary btn-xs" onClick={() => setTreeSelection({ type: 'all' })}>Xem cả Kho</button>
            )}
            {selectedCourse && (
              <button type="button" className="btn-primary btn-xs" onClick={() => setAssignCourseModalItem(selectedCourse)}>Giao khóa</button>
            )}
            {notifyScope && (
              <button type="button" className="btn-primary btn-xs" aria-haspopup="dialog" disabled={mutationBusy}
                onClick={() => notifyNode(treeSelection, notifyScope.title)}><Icon name="bell" size={14} /> Báo cả {notifyScope.what}</button>
            )}
          </div>}
          {picking && (
            <label className="kho-pick-all">
              <input type="checkbox" disabled={!pickable.length} checked={pickable.length > 0 && pickedItems.length === pickable.length}
                onChange={(e) => {
                  const ids = pickable.map((m) => m.id)
                  setPicked((prev) => e.target.checked ? [...new Set([...prev, ...ids])] : prev.filter((id) => !ids.includes(id)))
                }} />
              Chọn tất cả ({pickable.length} bài của bạn)
              {pickable.length < filtered.length && <span className="muted">· {filtered.length - pickable.length} bài Kho chung {small ? 'không chọn được' : 'chỉ xem và giao được'}</span>}
            </label>
          )}
          {folderState?.failed && <LoadRetry label="Thư mục" onRetry={() => setFoldersRevision((n) => n + 1)} />}
          {libraryRefreshFailed && <LoadRetry label="Kho tài liệu" onRetry={refreshLibrary} />}
          {!drawerOpen && mutationError && <p role="alert">{mutationError}</p>}

          {/* BẢNG TÀI LIỆU (Bảng 4 cột tinh gọn theo Grill-me: Quy mô & Nguồn nằm ở dòng phụ, vừa khít 100% không gian) */}
          {small ? (
            <div ref={tableScrollRef} className="kho-list">
              {filtered.length === 0 && (!folders.length || searching)
                ? <p className="muted">Chưa có tài liệu nào khớp bộ lọc trong danh mục này.</p>
                : groups.map(({ folder, items: inGroup }) => <Fragment key={folder?.id ?? 'chua-xep'}>
                  {folders.length > 0 && (
                    <div className="kho-list-folder">
                      <strong>{folder?.name ?? 'Chưa xếp thư mục'} ({inGroup.length})</strong>
                      {folder && topicMine && <KhoFolderMenu folder={folder} chapterId={topicId!} {...khoActions} />}
                    </div>
                  )}
                  {inGroup.map(renderSmallRow)}
                </Fragment>)}
            </div>
          ) : <div ref={tableScrollRef} className="library-table-scroll">
            <table className="clean-table lib-table">
              <thead>
                <tr>
                  <th style={{ minWidth: '240px' }}>Tên tài liệu &amp; Chi tiết</th>
                  <th style={{ width: '95px' }}>Loại</th>
                  <th style={{ width: '90px' }}>{real ? 'Ngày tạo' : 'Cập nhật'}</th>
                  <th style={{ width: '75px', textAlign: 'right', paddingRight: '18px' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 && (!folders.length || searching) ? (
                  <tr>
                    <td colSpan={4} className="muted" style={{ textAlign: 'center', padding: '36px' }}>
                      Chưa có tài liệu nào khớp bộ lọc trong danh mục này.
                    </td>
                  </tr>
                ) : (
                  groups.map(({ folder, items: inGroup }) => <Fragment key={folder?.id ?? 'chua-xep'}>
                  {folders.length > 0 && (
                    <tr className="kho-folder-row"><td colSpan={4}><div>
                      <strong>{folder?.name ?? 'Chưa xếp thư mục'} ({inGroup.length})</strong>
                      {folder && topicMine && <KhoFolderMenu folder={folder} chapterId={topicId!} {...khoActions} />}
                    </div></td></tr>
                  )}
                  {inGroup.map((m) => {
                    const scaleInfo = getMaterialScale(m, real)
                    const isShared = isSharedItem(m)
                    const courseTitle = courses.find((c) => c.id === m.courseId && !isLooseCourse(c.id))?.title
                    const where = [m.grade, m.subject !== 'Chưa rõ môn' && m.subject, courseTitle,
                      m.section || m.chapter, m.section && m.topic].filter(Boolean).join(' › ')
                    const canPickRow = canPick(m, staff)
                    return (
                      <tr
                        key={m.id}
                        data-material-id={m.id}
                        className={`lib-item-row ${picking && !canPickRow ? 'is-unpickable' : ''}`}
                        style={{ cursor: 'pointer' }}
                        onClick={() => openRow(m)}
                        title={!picking ? 'Bấm để xem chi tiết học liệu' : canPickRow ? undefined : 'Bài Kho chung chỉ xem và giao được'}
                      >
                        {/* 1. Tên, Phiên bản & Dòng phụ (Vị trí • Quy mô • Nguồn) */}
                        <td>
                          <div className="row-gap" style={{ flexWrap: 'nowrap', gap: '8px' }}>
                            {picking && pickBox(m)}
                            {renderMaterialBadge(m.type)}
                            <div className="lib-item-title-wrap" style={{ minWidth: 0 }}>
                              <div className="row-gap" style={{ gap: '6px', flexWrap: 'nowrap', alignItems: 'center' }}>
                                <button type="button" className="lib-item-title lib-title-button">{m.title}</button>
                                <span className="version-pill">Bản {m.version || 1}</span>
                                {m.hasNewerVersion && (
                                  <span
                                    className="badge-new-ver"
                                    title="Đã có phiên bản mới hơn trong kho"
                                  >
                                    Có bản mới ⚡
                                  </span>
                                )}
                                {m.hasOlderRecipients && <span className="badge-new-ver">Có học sinh vẫn dùng bản cũ</span>}
                              </div>
                              <div className="small muted lib-item-sub" style={{ marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {m.hidden && <span className="pill">Ẩn với học sinh</span>}
                                {hiddenHere(m) && <span className="pill" title="Học sinh có khóa này không thấy bài">Đang ẩn</span>}
                                <span className="lib-item-where">{where}</span>
                                <span style={{ opacity: 0.4 }}>•</span>
                                <span className="mat-scale-chip" style={{ fontSize: '11px', padding: '1px 6px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  <Icon name={scaleInfo.icon} size={11} />
                                  <span>{scaleInfo.text}</span>
                                </span>
                                <span style={{ opacity: 0.4 }}>•</span>
                                <span
                                  className={`pill ${isShared ? 'is-shared' : 'is-self'}`}
                                  style={{ fontSize: '10.5px', padding: '1px 6px' }}
                                  title={isShared ? 'Kho chung do quản trị viên quản lý' : 'Kho tự soạn của tôi'}
                                >
                                  <Icon name={isShared ? 'shield' : 'profile'} size={10} />
                                  {isShared ? 'Kho chung' : 'Kho của tôi'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* 2. Loại */}
                        <td>
                          <span
                            className={`pill ${
                              m.type === 'Bài giảng'
                                ? 'is-lecture'
                                : m.type === 'Đề thi thử THPT'
                                  ? 'is-exam'
                                  : 'is-exercise'
                            }`}
                          >
                            {m.type === 'Bài giảng'
                              ? 'Bài giảng'
                              : m.type === 'Đề thi thử THPT'
                                ? 'Đề thi'
                                : 'Bài tập'}
                          </span>
                        </td>

                        {/* 3. Cập nhật */}
                        <td className="muted small" style={{ whiteSpace: 'nowrap' }}>
                          {m.updatedAt || '—'}
                        </td>

                        {/* 4. Thao tác (Chỉ còn nút Giao, bỏ nút Chi tiết vì bấm hàng đã mở Drawer) */}
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap', paddingRight: '18px' }}>
                          <button
                            type="button"
                            className="btn-primary btn-xs"
                            onClick={(e) => {
                              e.stopPropagation()
                              setAssignModalItem(m)
                            }}
                            title="Giao bài"
                          >
                            Giao
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  </Fragment>)
                )}
              </tbody>
            </table>
          </div>}
          {picking && pickedItems.length > 0 && (
            <div className="kho-pick-bar" role="region" aria-label="Bài đã chọn">
              <strong>Đã chọn {pickedItems.length}</strong>
              <button type="button" className="btn-secondary btn-sm" disabled={mutationBusy} onClick={() => setKhoDialog({
                type: 'move-items', count: pickedItems.length, chapterId: topicId, folders: topicMine ? folders : [],
                onMove: async (to) => finishItems('chuyển', await source.moveItems(pickedItems.map(itemRef), to)),
              })}>Chuyển tới…</button>
              <button type="button" className="btn-secondary btn-sm kho-danger-text" disabled={mutationBusy} onClick={deletePicked}>
                <Icon name="trash" size={13} /> Xóa
              </button>
              <button type="button" className="btn-secondary btn-sm" disabled={mutationBusy} onClick={() => setPicked([])}>Bỏ chọn</button>
            </div>
          )}
        </section>

        {/* SLIDE-OVER DRAWER XEM CHI TIẾT TÀI LIỆU (THEO OPTION 1 GRILL-ME) */}
        {drawerOpen && activeItem && (
          <div className="lib-drawer-backdrop" onClick={() => setDrawerOpen(false)}>
            <aside
              className="panel preview-col lib-preview-col lib-preview-drawer"
              onClick={(e) => e.stopPropagation()}
            >
              {small ? <>
                <div className="kho-detail-head">
                  <button type="button" className="icon-btn" aria-label="Quay lại danh sách" autoFocus onClick={() => setDrawerOpen(false)}>
                    <Icon name="chevronLeft" size={20} />
                  </button>
                  <h2>Chi tiết</h2>
                </div>
                <div className="kho-info">
                  <p>{kindLine(activeItem)}</p>
                  <h3>{activeItem.title}</h3>
                  {tagsOf(activeItem)}
                  {activeItem.summary && <p>{activeItem.summary}</p>}
                  <dl>
                    <div><dt>Nằm ở</dt>{[courses.find((c) => c.id === activeItem.courseId && !isLooseCourse(c.id))?.title, ...placesOf(activeItem)]
                      .filter(Boolean).map((text) => <dd key={text}>{text}</dd>)}</div>
                    <div><dt>Nguồn</dt><dd>{isSharedItem(activeItem) ? 'Kho chung, quản trị viên quản lý' : 'Kho của tôi'}</dd></div>
                    <div><dt>Phiên bản</dt><dd>Bản {activeItem.version || 1}{activeItem.updatedAt && ` · ${real ? 'ngày tạo' : 'cập nhật'} ${activeItem.updatedAt}`}</dd></div>
                  </dl>
                </div>
              </> : <>
              <div className="lib-drawer-header">
                <div className="row-gap" style={{ gap: '6px', alignItems: 'center' }}>
                  <Icon name="library" size={16} />
                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Chi tiết học liệu</h4>
                </div>
                <button
                  type="button"
                  className="icon-btn icon-btn-sm"
                  onClick={() => setDrawerOpen(false)}
                  title="Đóng bảng chi tiết (Esc)"
                >
                  <Icon name="close" size={14} />
                </button>
              </div>

              <div className="preview-thumb lib-thumb">
                <Icon
                  name={
                    activeItem.type === 'Bài giảng'
                      ? 'video'
                      : activeItem.type === 'Đề thi thử THPT'
                        ? 'check'
                        : 'fileDoc'
                  }
                  size={32}
                />
                <small>
                  {activeItem.grade} · {activeItem.subject}
                </small>
              </div>

              <h3 className="lib-preview-title">{activeItem.title}</h3>

              <div className="row-gap" style={{ marginBottom: '8px', gap: '6px' }}>
                <span className="pill is-ok">{activeItem.type}</span>
                <span className="version-pill">Bản {activeItem.version || 1}</span>
                {activeItem.hasNewerVersion && (
                  <span className="badge-new-ver" title="Đã có phiên bản mới hơn">
                    Có bản mới ⚡
                  </span>
                )}
                {activeItem.hasOlderRecipients && <span className="badge-new-ver">Có học sinh vẫn dùng bản cũ</span>}
                {activeItem.hidden && <span className="pill">Ẩn với học sinh</span>}
                {hiddenHere(activeItem) && <span className="pill">Đang ẩn trong khóa này</span>}
              </div>

              {/* HỘP THÔNG BÁO NGUỒN VÀ QUYỀN HẠN SƯ PHẠM */}
              {activeItem.ownerId === null || activeItem.source === 'Kho chung chuẩn hóa' ? (
                <div className="lib-notice is-shared">
                  <div className="lib-notice-head">
                    <Icon name="shield" size={15} />
                    <span>Kho chung chuẩn hóa</span>
                  </div>
                  <p>
                    Quản trị viên quản lý nội dung Kho chung.
                  </p>
                </div>
              ) : (
                <div className="lib-notice is-self">
                  <div className="lib-notice-head">
                    <Icon name="edit" size={15} />
                    <span>Kho của tôi (Tự biên soạn)</span>
                  </div>
                  <p>
                    {real ? 'Bạn có thể sửa và xóa học liệu do mình soạn trong Kho.' : 'Bạn có thể sửa nội dung trong Kho của tôi.'}
                  </p>
                </div>
              )}

              {activeItem.summary && <p className="small muted lib-preview-desc">{activeItem.summary}</p>}

              <div className="preview-meta lib-preview-meta">
                <div>
                  <small>{real ? 'Ngày tạo' : 'Cập nhật'}</small>
                  <strong>{activeItem.updatedAt || '—'}</strong>
                </div>
                <div>
                  <small>Quy mô</small>
                  <strong>{getMaterialScale(activeItem, real).text}</strong>
                </div>
              </div>

              </>}

              {/* NÚT THAO TÁC CỘT 3 */}
              <div className="lib-drawer-actions">
                {!small && assignButton}

                {activeItem.type !== 'Bài giảng' && onTrackAssignment && (
                  <button type="button" className="btn-secondary btn-sm" onClick={() => {
                    setDrawerOpen(false)
                    onTrackAssignment(activeItem.id)
                  }}>Danh sách học sinh</button>
                )}

                {activeItem.type === 'Bài giảng'
                  ? small ? readButton : <div className="lib-lesson-view-actions">{presentButton}{readButton}</div>
                  : !small && readButton}

                {/* Nếu là Kho chung: cho phép nhân bản về Kho của tôi */}
                {activeItem.type !== 'Bài giảng' && !activeItem.hasNewerVersion && (
                  <button type="button" className="btn-secondary btn-sm" disabled={mutationBusy} onClick={() => void copyAssignment(activeItem.id)}>
                    <Icon name="plus" size={14} /> Tạo bản sao
                  </button>
                )}

                {!real && activeItem.type === 'Bài giảng' && (activeItem.ownerId === null || activeItem.source === 'Kho chung chuẩn hóa') && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      handleCloneToSelf(activeItem)
                      setDrawerOpen(false)
                    }}
                    title="Nhân bản sang Kho của tôi để chỉnh sửa"
                  >
                    <Icon name="plus" size={14} /> Sao chép về Kho của tôi
                  </button>
                )}

                {myCourse && activeItem.ownerId === null && !activeItem.hasNewerVersion && filtered.includes(activeItem) && (
                  <button type="button" className="btn-secondary btn-sm" disabled={mutationBusy} title={`Chỉ áp dụng trong khóa “${myCourse.title}”`}
                    onClick={() => toggleHiddenHere(activeItem)}>
                    <Icon name="eye" size={14} /> {hiddenHere(activeItem) ? 'Hiện lại trong khóa này' : 'Ẩn trong khóa này'}
                  </button>
                )}

                {myCourse && !activeItem.hidden && !hiddenHere(activeItem) && filtered.includes(activeItem) && (
                  <button type="button" className="btn-secondary btn-sm" aria-haspopup="dialog" disabled={mutationBusy}
                    onClick={() => openNotify(activeItem.title, [activeItem], myCourse.id)}>
                    <Icon name="bell" size={14} /> Báo học sinh
                  </button>
                )}

                {real && <LibraryItemActions item={activeItem} staff={staff} busy={mutationBusy} long={small}
                  onEdit={() => openEditor(materialKind(activeItem), `Sửa ${activeItem.title}`, { id: activeItem.id })}
                  onChange={(action) => void changeMaterial(activeItem, action)} />}
                {mutationError && <p role="alert">{mutationError}</p>}

                {/* Nếu là Kho của tôi: cho phép Sửa & Xóa trên dữ liệu mẫu */}
                {!real && activeItem.ownerId !== null && activeItem.source !== 'Kho chung chuẩn hóa' && (
                  <div className="row-gap" style={{ gap: '8px' }}>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      style={{ flex: 1 }}
                      onClick={() => {
                        setDrawerOpen(false)
                        if (blockWrite()) return
                        if (activeItem.type !== 'Bài giảng') return openEditor('assignment', '', { id: activeItem.id })
                        setEditModalItem(activeItem)
                        setEditTitle(activeItem.title)
                        setEditSummary(activeItem.summary)
                      }}
                    >
                      <Icon name="edit" size={13} /> Sửa
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm is-delete"
                      style={small ? undefined : { color: '#ef4444', borderColor: '#fca5a5' }}
                      disabled={mutationBusy}
                      onClick={() => void changeMaterial(activeItem, 'delete')}
                      title="Xóa tài liệu khỏi kho"
                    >
                      <Icon name="trash" size={13} /> Xóa
                    </button>
                  </div>
                )}
              </div>
              {small && <div className="kho-foot">{activeItem.type === 'Bài giảng' ? presentButton : readButton}{assignButton}</div>}
            </aside>
          </div>
        )}
      </div>

      {readItem && <LibraryReader key={`${readItem.id}:${readerRevision}`} source={source} id={readItem.id} kind={readItem.kind}
        onClose={() => setReadItem(null)} onFixed={onContentChanged}
        onPresent={readItem.kind === 'lesson' ? (title, trigger) => startPresenting(readItem.id, title || activeItem?.title || '', trigger, true) : undefined}
        onEdit={real ? (title) => openEditor(readItem.kind, `Sửa ${title}`, { id: readItem.id }) : undefined} />}
      {presenting && <LessonPresenter key={presenting.id} source={source} lessonId={presenting.id} lessonTitle={presenting.title}
        userId={staff.id} onExit={finishPresenting}
        onOpenReader={() => {
          const target = presenting
          setPresenting(null)
          setPresentRevision((n) => n + 1)
          if (!target.fromReader) {
            setReadItem({ id: target.id, kind: 'lesson' })
          } else {
            requestAnimationFrame(() => {
              const trigger = presentTriggerRef.current
              if (trigger?.isConnected) trigger.focus({ preventScroll: true })
            })
          }
        }} />}
      {editor && <LibraryEditorDialog {...editor} onClose={closeEditor} onSaved={editorSaved} onImportSaved={importSaved} />}
      {authoring && <AssignmentEditorScreen key={authoring.id ?? (authoring.isExam ? 'new-exam' : 'new-homework')} {...authoring} source={source} staff={staff} real={real} chapters={chapters} courses={courses}
        lessons={items.filter((m) => m.type === 'Bài giảng' && !m.hasNewerVersion)}
        onClose={() => {
          setAuthoring(null)
          if (fixedInEditor.current) { fixedInEditor.current = false; setReaderRevision((n) => n + 1) }
        }} onSaved={authoringSaved} onDraftCopied={(id) => {
          setSelectedId(id); setDrawerOpen(false); setAuthoring({ id, unassigned: true })
          onToast('Đã lưu nháp thành bản sao trong Kho của tôi.')
          void refreshLibrary()
        }} onCopy={() => copyAssignment(authoring.id!)}
        onFixed={() => { fixedInEditor.current = Boolean(readItem); onContentChanged?.() }}
        onOldEditor={real && authoring.id && items.find((m) => m.id === authoring.id)?.ownerId === null
          ? () => setEditor({ title: 'Các bản của bài', url: libraryEditorUrl('assignment', { id: authoring.id }) })
          : undefined} />}
      {savedNotice && <ReportDialog label="Đã lưu bài" onClose={() => setSavedNotice(null)}>
        <div className="modal-card rep-confirm">
          <h2>{savedNotice.published ? 'Đã phát hành bản mới' : 'Đã lưu, chưa giao cho em nào'}</h2>
          <p>“{savedNotice.title}”{savedNotice.published ? ': học sinh đang có bản cũ vẫn giữ bản cũ.' : ''}</p>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={() => setSavedNotice(null)}>Để sau</button>
            <button type="button" autoFocus className="btn-primary" onClick={() => {
              const { id, title } = savedNotice
              setSavedNotice(null)
              setReadItem(null)
              setDrawerOpen(false)
              setAssignModalItem({ id, title, type: 'Bài tự luyện về nhà' } as LibraryMaterial)
            }}>Giao ngay</button>
          </div>
        </div>
      </ReportDialog>}

      {khoDialog && <KhoDialogs dialog={khoDialog} source={source} staff={staff} courses={courses} chapters={chapters}
        onClose={() => setKhoDialog(null)} onDone={async (done) => {
          await khoSaved(done)
          if (khoDialog.type === 'notify') onContentChanged?.()
        }} onFailed={() => void refreshLibrary()} />}
      <KhoConfirmHost />

      {/* --- MODAL 2: NHẬP TÀI LIỆU BẰNG JSON --- */}
      {showJsonModal && (
        <div className="modal-backdrop" onClick={() => setShowJsonModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '8px' }}>
                <Icon name="upload" size={18} />
                <h2>Nhập tài liệu / Đề thi từ JSON</h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setShowJsonModal(false)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>

            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                padding: '10px 12px',
                borderRadius: '8px',
                fontSize: '12.5px',
                color: '#166534',
                marginBottom: '12px',
              }}
            >
              ⚡ <strong>Chế độ đồng bộ:</strong> Nếu mã <code>id</code> hoặc tiêu đề trùng với tài
              liệu đã có, hệ thống sẽ tự động tăng số phiên bản (Ví dụ: Bản 1 → Bản 2). Nếu chưa có,
              sẽ tạo bài mới vào chủ đề đang chọn.
            </div>

            <div className="col-gap" style={{ gap: '6px', marginBottom: '10px' }}>
              <div className="row-gap" style={{ justifyContent: 'space-between' }}>
                <label style={{ fontSize: '12.5px', fontWeight: 700 }}>Dán mã JSON cấu trúc:</label>
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  onClick={() => {
                    setJsonText(
                      JSON.stringify(
                        {
                          id: 'lib4',
                          title: 'Đề thi thử THPT Quốc gia số 02 (18–4–6)',
                          grade: 'Lớp 12',
                          subject: 'Vật lý',
                          type: 'Đề thi thử THPT',
                          version: 2,
                          questionCount: 28,
                          summary: 'Bản cập nhật ma trận chuẩn THPT 2025: 18 trắc nghiệm + 4 đúng sai + 6 trả lời ngắn.',
                        },
                        null,
                        2
                      )
                    )
                  }}
                >
                  Dán mẫu JSON cập nhật Bản 2
                </button>
              </div>
              <textarea
                rows={9}
                style={{
                  width: '100%',
                  fontFamily: 'Consolas, monospace',
                  fontSize: '12px',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                }}
                placeholder='{\n  "title": "Đề kiểm tra 1 tiết Vật lí nhiệt",\n  "type": "Đề thi thử THPT",\n  "questionCount": 28\n}'
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
              />
            </div>

            <div className="modal-actions">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setShowJsonModal(false)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={handleImportJson}
              >
                Xác nhận nhập kho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL 3: GIAO BÀI CHO LỚP --- */}
      {assignModalItem && (
        <AssignLibraryDialog
          key={assignModalItem.id}
          source={source}
          item={{ kind: assignModalItem.type === 'Bài giảng' ? 'lesson' : 'assignment', id: assignModalItem.id, title: assignModalItem.title }}
          onClose={() => setAssignModalItem(null)}
          onSaved={onAssigned}
        />
      )}
      {assignCourseModalItem && (
        <AssignLibraryDialog
          key={assignCourseModalItem.id}
          source={source}
          item={{ ...assignCourseModalItem, kind: 'course' }}
          onClose={() => setAssignCourseModalItem(null)}
          onSaved={onAssigned}
        />
      )}

      {/* --- MODAL 5: SOẠN BÀI MỚI (LƯU VÀO KHO CỦA TÔI) --- */}
      {small && showCreateModal === true && (
        <ToolSheet open onClose={() => setShowCreateModal(false)} title="Tạo bài">
          <div className="kho-acts">
            <button type="button" onClick={() => {
              if (real) return openEditor('lesson', 'Soạn bài giảng', { chapterId: createChapterId })
              setCreateType('Bài giảng')
              setShowCreateModal('form')
            }}>Bài giảng</button>
            <button type="button" onClick={() => openEditor('assignment', 'Soạn bài tập', { chapterId: createChapterId })}>Bài tập</button>
            <button type="button" onClick={() => openEditor('assignment', 'Soạn đề', { exam: true, chapterId: createChapterId })}>Đề kiểm tra</button>
            <button type="button" onClick={() => {
              if (real) return openImport()
              setShowCreateModal(false)
              setShowJsonModal(true)
            }}>Nhập bài từ file</button>
            {/* App thật chưa mở trang Soạn & trộn đề */}
            {!real && <button type="button" onClick={() => { setShowCreateModal(false); onGoBuilder() }}>Soạn &amp; trộn đề</button>}
          </div>
        </ToolSheet>
      )}
      {showCreateModal && real && !small && <LibraryCreateDialog onImport={openImport} onClose={() => setShowCreateModal(false)}
        onChoose={(kind, title, exam) => openEditor(kind, title, { exam, chapterId: createChapterId })} />}
      {showCreateModal && !real && (!small || showCreateModal === 'form') && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '8px' }}>
                <Icon name="plus" size={18} />
                <h2>Soạn tài liệu mới (Kho của tôi)</h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setShowCreateModal(false)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>

            <div className="col-gap" style={{ gap: '10px' }}>
              <div className="row-gap" style={{ gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Loại học liệu:
                  </label>
                  <select
                    value={createType}
                    onChange={(e) => setCreateType(e.target.value as LibraryMaterial['type'])}
                    style={{
                      width: '100%',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                    }}
                  >
                    <option value="Bài giảng">Bài giảng lý thuyết / Video</option>
                    <option value="Bài tự luyện về nhà">Bài tự luyện về nhà</option>
                    <option value="Đề thi thử THPT">Đề kiểm tra / Thi thử</option>
                  </select>
                </div>
                {createType === 'Bài giảng' && (
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Khóa học gắn vào:
                  </label>
                  <select
                    value={createCourseId}
                    onChange={(e) => setCreateCourseId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                    }}
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                )}
              </div>

              {createType === 'Bài giảng' && <>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Tiêu đề tài liệu:
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Chuyên đề dao động điều hòa nâng cao 2026"
                  value={createTitle}
                  onChange={(e) => setCreateTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div className="row-gap" style={{ gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Chương (Section):
                  </label>
                  <input
                    type="text"
                    value={createSection}
                    onChange={(e) => setCreateSection(e.target.value)}
                    placeholder="Chương 1: Dao động cơ"
                    style={{
                      width: '100%',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                    Chủ đề (Title - để trống nếu chưa xếp):
                  </label>
                  <input
                    type="text"
                    value={createTopic}
                    onChange={(e) => setCreateTopic(e.target.value)}
                    placeholder="Chủ đề 1: Con lắc lò xo"
                    style={{
                      width: '100%',
                      padding: '7px 9px',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: 'var(--surface)',
                      color: 'var(--ink)',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Tóm tắt nội dung (Hỗ trợ Markdown &amp; KaTeX):
                </label>
                <textarea
                  rows={4}
                  placeholder="Nêu tóm tắt mục tiêu, công thức cốt lõi như $x = A \cos(\omega t + \varphi)$..."
                  value={createContent}
                  onChange={(e) => setCreateContent(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
              </>}
            </div>

            {/* Lối tắt soạn bài tập / trộn đề hoặc nhập JSON */}
            <div
              style={{
                marginTop: '12px',
                padding: '9px 12px',
                borderRadius: '8px',
                background: 'var(--surface-sunken)',
                border: '1px dashed var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '12px',
              }}
            >
              <span className="muted">Hoặc bạn muốn:</span>
              <div className="row-gap" style={{ gap: '6px' }}>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setShowCreateModal(false)
                    onGoBuilder()
                  }}
                  title="Chuyển sang Trình soạn đề 5 loại câu hỏi &amp; trộn đề"
                >
                  <Icon name="edit" size={13} /> Soạn đề &amp; trộn đề →
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setShowCreateModal(false)
                    setShowJsonModal(true)
                  }}
                  title="Nhập tài liệu / đề thi từ file JSON"
                >
                  <Icon name="upload" size={13} /> Nhập bài từ file
                </button>
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setShowCreateModal(false)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={handleCreateSubmit}
              >
                {createType === 'Bài giảng' ? 'Lưu vào Kho của tôi' : 'Mở trình soạn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL 6: SỬA TÀI LIỆU KHO CỦA TÔI --- */}
      {editModalItem && (
        <div className="modal-backdrop" onClick={() => setEditModalItem(null)}>
          <div className="modal-card modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div className="row-gap" style={{ gap: '8px' }}>
                <Icon name="edit" size={18} />
                <h2>Chỉnh sửa tài liệu</h2>
              </div>
              <button
                type="button"
                className="icon-btn icon-btn-sm"
                onClick={() => setEditModalItem(null)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>

            <div className="col-gap" style={{ gap: '10px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Tên tài liệu:
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', fontWeight: 700, display: 'block', marginBottom: '4px' }}>
                  Tóm tắt mô tả:
                </label>
                <textarea
                  rows={3}
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface)',
                    color: 'var(--ink)',
                  }}
                />
              </div>
            </div>

            <div className="modal-actions" style={{ marginTop: '16px' }}>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setEditModalItem(null)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn-primary btn-sm"
                onClick={handleEditSubmit}
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
