import { isLooseCourse, type Chapter, type Course, type LibraryFolder, type Me, type TeacherData } from '../../lib/teacherData'
import { NO_SECTION } from '../../lib/teacherData/libraryTree'
import { askConfirm } from '../../lib/dialog.js'
import { homeRows, isMine, LOSE_ACCESS, placeOf } from '../utils/khoTree'
import type { TreeNode, TreeSelection } from '../utils/libraryNav'
import type { KhoDialog, KhoDone } from './KhoDialogs'
import KhoMenu, { type KhoMenuItem } from './KhoMenu'

export type KhoActions = {
  source: TeacherData
  staff: Me
  courses: Course[]
  chapters: Chapter[]
  open: (dialog: KhoDialog) => void
  /** Khóa thao tác khác, báo lỗi, xong thì đọc lại Kho; trả null là người dùng thôi */
  run: (job: () => Promise<KhoDone | null>) => Promise<void>
  onAssignCourse: (course: Course) => void
  onNotify: (selection: TreeSelection, title: string) => void
}

const confirmDelete = (title: string, message: string) => askConfirm({ title, message, confirmText: 'Xóa', danger: true })

/** Nút ⋯ của một dòng trong cây. Khóa Kho chung chỉ còn "Giao khóa"; dòng ảo và dòng không có việc gì thì không có nút. */
export default function KhoNodeMenu({ node, source, staff, courses, chapters, open, run, onAssignCourse, onNotify }: KhoActions & { node: TreeNode }) {
  const { selection } = node
  const place = placeOf(selection, courses, chapters, staff)
  const items: KhoMenuItem[] = []

  if (selection.type === 'course') {
    const course = courses.find((c) => c.id === selection.courseId)
    if (!course || isLooseCourse(course.id)) return null
    const mine = isMine(course, staff)
    if (mine) items.push(
      { label: 'Đổi tên', icon: 'edit', onSelect: () => open({ type: 'course', course, place }) },
      { label: 'Thêm chủ đề', icon: 'plus', onSelect: () => open({ type: 'chapter', place }) },
      { label: 'Sắp xếp chủ đề', icon: 'sliders', onSelect: () => open({ type: 'links', course }) },
    )
    items.push({ label: 'Giao khóa', icon: 'send', onSelect: () => onAssignCourse(course) })
    if (mine) items.push({ label: 'Báo học sinh', icon: 'bell', onSelect: () => onNotify(selection, course.title) })
    if (mine) items.push({ label: 'Xóa', icon: 'trash', danger: true, onSelect: () => void run(async () => {
      if (!(await confirmDelete(`Xóa khóa “${course.title}”?`, `${LOSE_ACCESS} Chủ đề trong khóa vẫn còn, nằm ngoài khóa.`))) return null
      await source.deleteCourse(course.id)
      return { message: `Đã xóa khóa “${course.title}”.` }
    }) })
  }

  if (selection.type === 'section') {
    const { courseId, section } = selection
    const inside = chapters.filter((c) => c.course_id === courseId && c.section === section)
    const mine = inside.filter((c) => isMine(c, staff))
    if (section === NO_SECTION) return null
    // Chương toàn chủ đề lấy từ khóa khác: không sửa được nhưng vẫn báo được
    if (!isLooseCourse(courseId) && isMine(courses.find((c) => c.id === courseId), staff)) {
      items.push({ label: 'Báo cả chương', icon: 'bell', onSelect: () => onNotify(selection, section) })
    }
    // Chủ đề chỉ được lấy vào khóa này: không đổi, không xóa theo chương
    const withHome = (job: (rows: Chapter[]) => Promise<KhoDone | null>) => void run(async () => {
      const rows = await homeRows(source, chapters, mine)
      if (!rows.length) throw new Error('Các chủ đề ở đây được lấy từ khóa khác. Hãy sửa ở khóa gốc, hoặc gỡ bằng “Sắp xếp chủ đề”.')
      return job(rows)
    })
    if (mine.length) items.push(
      { label: 'Đổi tên', icon: 'edit', onSelect: () => withHome(async (rows) => {
        open({ type: 'section', ids: rows.map((r) => r.id), courseId, section, others: inside.length - rows.length })
        return null
      }) },
      { label: 'Chuyển sang khóa khác', icon: 'library', onSelect: () => withHome(async (rows) => {
        open({ type: 'move-chapters', rows, what: `chương “${section}”`, section })
        return null
      }) },
      { label: 'Xóa', icon: 'trash', danger: true, onSelect: () => withHome(async (rows) => {
        if (!(await confirmDelete(`Xóa chương “${section}” và ${rows.length} chủ đề?`, `Bài bên trong về “Chưa xếp chủ đề”, không mất. ${LOSE_ACCESS}`))) return null
        await source.deleteChapters(rows.map((r) => r.id))
        return { message: `Đã xóa chương “${section}”.` }
      }) },
    )
  }

  if (selection.type === 'topic') {
    const { chapterId } = selection
    const rows = chapters.filter((c) => c.id === chapterId)
    const title = rows[0]?.title ?? node.label
    // Chủ đề lấy vào khóa của mình: không sửa được nhưng vẫn báo được
    if (isMine(courses.find((c) => c.id === selection.courseId), staff)) {
      items.push({ label: 'Báo cả chủ đề', icon: 'bell', onSelect: () => onNotify(selection, title) })
    }
    const withHome = (job: (row: Chapter) => void) => void run(async () => {
      const [row] = await homeRows(source, chapters, rows)
      if (!row) throw new Error('Không tìm thấy khóa gốc của chủ đề. Hãy tải lại Kho.')
      job(row)
      return null
    })
    if (isMine(rows[0], staff)) items.push(
      { label: 'Sửa', icon: 'edit', onSelect: () => withHome((chapter) => open({ type: 'chapter', chapter, place: {
        grade: chapter.grade ?? null, subject: chapter.subject ?? '', courseId: isLooseCourse(chapter.course_id!) ? '' : chapter.course_id!,
        section: chapter.section && chapter.section !== NO_SECTION ? chapter.section : '',
      } })) },
      { label: 'Chuyển sang khóa khác', icon: 'library', onSelect: () => withHome((row) => open({ type: 'move-chapters', rows: [row], what: `chủ đề “${title}”` })) },
      { label: 'Thêm thư mục', icon: 'plus', onSelect: () => open({ type: 'folder', chapterId, onSaved: selection }) },
      { label: 'Xóa', icon: 'trash', danger: true, onSelect: () => void run(async () => {
        const others = rows.length > 1 ? ` Chủ đề cũng mất khỏi cả ${rows.length} khóa đang có nó.` : ''
        if (!(await confirmDelete(`Xóa chủ đề “${title}”?`, `Bài bên trong về “Chưa xếp chủ đề”, không mất. ${LOSE_ACCESS}${others}`))) return null
        await source.deleteChapters([chapterId])
        return { message: `Đã xóa chủ đề “${title}”.` }
      }) },
    )
  }

  if (!items.length) return null
  return <KhoMenu className="kho-more" label={`Thao tác với ${node.label}`} title={node.label} items={items}>⋯</KhoMenu>
}

export function KhoFolderMenu({ folder, chapterId, source, open, run }: Pick<KhoActions, 'source' | 'open' | 'run'> & { folder: LibraryFolder; chapterId: string }) {
  return <KhoMenu className="kho-more" label={`Thao tác với thư mục ${folder.name}`} title={folder.name} items={[
    { label: 'Đổi tên', icon: 'edit', onSelect: () => open({ type: 'folder', chapterId, folder }) },
    { label: 'Xóa', icon: 'trash', danger: true, onSelect: () => void run(async () => {
      if (!(await confirmDelete(`Xóa thư mục “${folder.name}”?`, 'Bài bên trong về “Chưa xếp thư mục”.'))) return null
      await source.deleteFolder(folder.id)
      return { message: `Đã xóa thư mục “${folder.name}”.` }
    }) },
  ]}>⋯</KhoMenu>
}
