// Luật chung của các thao tác sửa cây Kho (menu ⋯, hộp thoại, chọn nhiều)
import { isLooseCourse, type Chapter, type Course, type LibraryFolder, type LibraryItemRef, type LibraryMaterial, type Me, type OutlineRow, type TeacherData } from '../../lib/teacherData'
import { fits, NO_SECTION, sameSubject } from '../../lib/teacherData/libraryTree'
import { parseOutline } from '../../lib/outline.js'
import type { TreeSelection } from './libraryNav'

export const LOSE_ACCESS = 'Học sinh có khóa không còn thấy bài chưa làm. Bài đã làm, đã nộp vẫn giữ.'
export const GRADES = Array.from({ length: 12 }, (_, i) => i + 1)

export const isMine = (row: { owner_id: string | null } | undefined, staff: Me) => staff.role === 'teacher' && row?.owner_id === staff.id
export const canPick = (item: LibraryMaterial, staff: Me) => staff.role === 'teacher' && item.ownerId === staff.id && !item.hasNewerVersion
export const itemRef = (item: LibraryMaterial): LibraryItemRef => ({ kind: item.type === 'Bài giảng' ? 'lesson' : 'assignment', id: item.id })

export type Place = { grade: number | null; subject: string; courseId: string; section: string }

/** Lớp, môn, khóa, chương điền sẵn theo chỗ đang đứng trong cây */
export function placeOf(selection: TreeSelection, courses: Course[], chapters: Chapter[], staff: Me): Place {
  if (selection.type === 'grade') {
    const subjects = new Set(courses.filter((c) => (c.grade ?? null) === selection.grade).map((c) => c.subject ?? ''))
    return { grade: selection.grade, subject: selection.subject ?? (subjects.size === 1 ? [...subjects][0] : ''), courseId: '', section: '' }
  }
  if (selection.type !== 'course' && selection.type !== 'section' && selection.type !== 'topic') return { grade: null, subject: '', courseId: '', section: '' }
  const course = courses.find((c) => c.id === selection.courseId)
  const inside = chapters.find((c) => c.course_id === selection.courseId && (selection.type === 'topic' ? c.id === selection.chapterId
    : selection.type === 'section' && c.section === selection.section))
  const from = course && !isLooseCourse(course.id) ? course : inside
  return {
    grade: from?.grade ?? null, subject: from?.subject ?? '',
    courseId: course && !isLooseCourse(course.id) && isMine(course, staff) ? course.id : '',
    section: inside?.section && inside.section !== NO_SECTION ? inside.section : '',
  }
}

/** Khóa của mình nhận được mọi chủ đề này (máy chủ từ chối khóa khác lớp hoặc môn) */
export const coursesFor = (courses: Course[], staff: Me, rows: { grade?: number | null; subject?: string | null }[]) =>
  courses.filter((c) => !isLooseCourse(c.id) && isMine(c, staff)
    && rows.every((r) => fits({ grade: c.grade ?? null, subject: c.subject ?? null }, r.grade ?? null, r.subject ?? null)))

/** Cây hiện chủ đề cả ở khóa chỉ LẤY nó vào. Trả các dòng ở khóa gốc: sửa, chuyển, xóa chương chỉ được đụng dòng này. */
export async function homeRows(source: Pick<TeacherData, 'courseLinks'>, chapters: Chapter[], rows: Chapter[]) {
  const linked = new Map<string, Promise<Set<string>>>()
  const linksOf = (courseId: string) => {
    if (!linked.has(courseId)) linked.set(courseId, source.courseLinks(courseId).then((list) => new Set(list.map((l) => l.chapterId))))
    return linked.get(courseId)!
  }
  const kept = await Promise.all(rows.map(async (row) => isLooseCourse(row.course_id!)
    || chapters.filter((c) => c.id === row.id).length === 1 || !(await linksOf(row.course_id!)).has(row.id)))
  return rows.filter((_, i) => kept[i])
}

/** Số em mình đang dạy đã nộp, cộng các bài tập này; null khi không đọc được */
export async function submittedCount(source: Pick<TeacherData, 'submittedCounts'>, items: LibraryMaterial[]) {
  const ids = items.filter((m) => m.type !== 'Bài giảng').map((m) => m.id)
  if (!ids.length) return 0
  try {
    return Object.values(await source.submittedCounts(ids)).reduce((total, n) => total + n, 0)
  } catch {
    return null
  }
}

export const submittedText = (count: number | null) =>
  `${count === null ? 'Không đọc được số em đã nộp.' : `${count} em bạn đang dạy đã nộp.`} Bài đã có người làm sẽ không xóa được.`

export type NotifyRow = { item: LibraryItemRef; studentIds: string[] }

/** Bài và em sẽ gửi khi Báo: em không có tên ở bài nào đang chọn thì không gửi, bài không còn em nào được chọn cũng không gửi */
export function notifyTargets(rows: NotifyRow[], pickedItems: string[], skipped: string[]) {
  const chosen = rows.filter((r) => pickedItems.includes(r.item.id))
  const students = [...new Set(chosen.flatMap((r) => r.studentIds))]
  const studentIds = students.filter((id) => !skipped.includes(id))
  return { students, studentIds, items: chosen.filter((r) => r.studentIds.some((id) => studentIds.includes(id))).map((r) => r.item) }
}

export function deleteManyText(items: LibraryMaterial[], submitted: number | null) {
  const lessons = items.filter((m) => m.type === 'Bài giảng').length
  return [
    lessons > 0 && 'Bài giảng: tệp đính kèm cũng bị xóa, bài tập liên kết vẫn giữ.',
    lessons < items.length && `Bài tập: mất câu hỏi, bài nộp và điểm. ${submittedText(submitted)}`,
  ].filter(Boolean).join('\n')
}

/** Chủ đề đã chia thư mục: từng thư mục rồi "Chưa xếp thư mục". Chưa có thư mục: một nhóm, không đầu mục. */
export function groupByFolder(items: LibraryMaterial[], folders: LibraryFolder[]): { folder: LibraryFolder | null; items: LibraryMaterial[] }[] {
  const known = new Set(folders.map((f) => f.id))
  return [...folders.map((folder) => ({ folder, items: items.filter((m) => m.folderId === folder.id) })),
    { folder: null, items: items.filter((m) => !m.folderId || !known.has(m.folderId)) }]
}

export type OutlineItem = OutlineRow & { line: number; state: 'known' | 'new' | 'no-grade' }

/** Đọc mục lục dán vào; trùng theo đúng luật của importOutline (thiếu lớp hoặc môn coi như khớp) */
export function readOutline(text: string, defaults: { grade: number | null; subject: string }, chapters: Chapter[]) {
  const { items, warnings } = parseOutline(text, defaults)
  const rows: OutlineItem[] = items.map((row) => ({
    ...row,
    state: !row.grade ? 'no-grade' : chapters.some((c) => c.title.trim().toLowerCase() === row.title.toLowerCase()
      && (c.grade == null || c.grade === row.grade) && (!c.subject || !row.subject || sameSubject(c.subject, row.subject))) ? 'known' : 'new',
  }))
  return { rows, warnings, fresh: rows.filter((r) => r.state === 'new').map(({ title, section, grade, subject }): OutlineRow => ({ title, section, grade, subject })) }
}
