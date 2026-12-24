// Cây Kho Lớp › Môn › Khóa › Chương › Chủ đề. Số trong cây và danh sách đi qua cùng materialsIn().
import type { Chapter, Course, LibraryMaterial } from '../../lib/teacherData'
import { materialsInNode } from '../../lib/teacherData/libraryTree'

export type SourceFilter = 'all' | 'shared' | 'self'

export type TreeSelection =
  | { type: 'all' }
  | { type: 'imported'; ids: string[] }
  | { type: 'recent' }
  | { type: 'updates' }
  | { type: 'orphan' }
  /** Không có subject: cả lớp; subject '': khóa chưa ghi môn */
  | { type: 'grade'; grade: number | null; subject?: string }
  | { type: 'course'; courseId: string }
  | { type: 'section'; courseId: string; section: string }
  | { type: 'topic'; courseId: string; chapterId: string }

export interface TreeNode {
  key: string
  label: string
  /** Đoạn đường dẫn của dòng này (dòng gộp lớp + môn có hai đoạn) */
  crumbs: string[]
  selection: TreeSelection
  children: TreeNode[]
}

export const RECENT_LIMIT = 20

export function materialTime(item: LibraryMaterial) {
  const value = item.createdAt || item.updatedAt
  if (['Hôm nay', 'Vừa xong', 'Vừa sửa'].includes(value)) return new Date().setHours(0, 0, 0, 0)
  const parts = value?.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  const time = parts ? new Date(+parts[3], +parts[2] - 1, +parts[1]).getTime() : Date.parse(value)
  return Number.isFinite(time) ? time : 0
}

/** "Bài tập" gồm cả bài về nhà lẫn bài làm trên lớp, để tổng các nút lọc bằng "Tất cả" */
const typeGroup = (type: LibraryMaterial['type']) => type === 'Bài kiểm tra 15 phút / 1 tiết' ? 'Bài tự luyện về nhà' : type

/** Lọc nguồn và loại: áp TRƯỚC mọi nút trong cây */
export function filterMaterials(items: LibraryMaterial[], source: SourceFilter, type = 'all') {
  return items.filter((m) => {
    const shared = m.ownerId === null || m.source === 'Kho chung chuẩn hóa'
    return (source === 'all' || shared === (source === 'shared')) && (type === 'all' || typeGroup(m.type) === type)
  })
}

export function materialsIn(base: LibraryMaterial[], courses: Course[], chapters: Chapter[], selection: TreeSelection) {
  switch (selection.type) {
    case 'all': return base
    case 'imported': return base.filter((m) => selection.ids.includes(m.id))
    case 'recent': return [...base].sort((a, b) => materialTime(b) - materialTime(a)).slice(0, RECENT_LIMIT)
    case 'updates': return base.filter((m) => m.hasNewerVersion)
    case 'orphan': return base.filter((m) => !m.chapterId || m.chapterId === 'orphan' || m.section === 'Chưa xếp chủ đề')
    case 'grade': {
      const ids = new Set(courses.filter((c) => (c.grade ?? null) === selection.grade
        && (selection.subject === undefined || (c.subject ?? '') === selection.subject)).map((c) => c.id))
      const topics = new Set(chapters.filter((ch) => ids.has(ch.course_id!)).map((ch) => ch.id))
      return base.filter((m) => m.chapterId && topics.has(m.chapterId))
    }
    default: return materialsInNode(base, chapters, selection)
  }
}

function node(selection: TreeSelection, label: string, children: TreeNode[] = [], crumbs = [label]): TreeNode {
  return { key: JSON.stringify(selection), label, crumbs, selection, children }
}

/** Nhóm theo khóa, xếp nhóm thiếu (null hoặc '') xuống cuối */
function groups<K extends string | number | null>(courses: Course[], keyOf: (c: Course) => K) {
  const map = new Map<K, Course[]>()
  for (const c of courses) map.set(keyOf(c), [...(map.get(keyOf(c)) ?? []), c])
  return [...map].sort(([a], [b]) => Number(a === null || a === '') - Number(b === null || b === '')
    || (typeof a === 'number' ? a - (b as number) : String(a).localeCompare(String(b), 'vi')))
}

export function buildTree(courses: Course[], chapters: Chapter[]): TreeNode[] {
  const courseNode = (c: Course) => {
    const own = chapters.filter((ch) => ch.course_id === c.id && ch.section)
    return node({ type: 'course', courseId: c.id }, c.title, [...new Set(own.map((ch) => ch.section!))].map((section) =>
      node({ type: 'section', courseId: c.id, section }, section, own.filter((ch) => ch.section === section)
        .map((ch) => node({ type: 'topic', courseId: c.id, chapterId: ch.id }, ch.title)))))
  }
  const courseNodes = (list: Course[]) => [...list]
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title, 'vi')).map(courseNode)

  return groups(courses, (c) => c.grade ?? null).map(([grade, inGrade]) => {
    const label = grade === null ? 'Chưa rõ lớp' : `Lớp ${grade}`
    const subjects = groups(inGrade, (c) => c.subject ?? '')
    if (subjects.length === 1) {
      const [subject, list] = subjects[0]
      return node({ type: 'grade', grade }, subject ? `${label} · ${subject}` : label, courseNodes(list),
        subject ? [label, subject] : [label])
    }
    return node({ type: 'grade', grade }, label, subjects.map(([subject, list]) =>
      node({ type: 'grade', grade, subject }, subject || 'Chưa rõ môn', courseNodes(list))))
  })
}

/** Các nút từ gốc tới nút này; null khi nút không còn trong cây */
export function nodePath(tree: TreeNode[], key: string): TreeNode[] | null {
  for (const item of tree) {
    if (item.key === key) return [item]
    const rest = nodePath(item.children, key)
    if (rest) return [item, ...rest]
  }
  return null
}

/** Đường dẫn đủ cấp tới nút đang chọn */
export const treePath = (tree: TreeNode[], key: string) => nodePath(tree, key)?.flatMap((n) => n.crumbs) ?? null

/** Cây vừa đọc lại mà mục đang chọn không còn: chủ đề đã sang khóa khác thì đi theo, còn lại về cấp trên gần nhất */
export function survivingSelection(before: TreeNode[], after: TreeNode[], selection: TreeSelection, chapters: Chapter[]): TreeSelection {
  if (!['grade', 'course', 'section', 'topic'].includes(selection.type)) return selection
  const key = JSON.stringify(selection)
  if (nodePath(after, key)) return selection
  if (selection.type === 'topic') {
    const row = chapters.find((ch) => ch.id === selection.chapterId)
    const moved: TreeSelection | null = row ? { ...selection, courseId: row.course_id! } : null
    if (moved && nodePath(after, JSON.stringify(moved))) return moved
  }
  const parents = nodePath(before, key)?.slice(0, -1).reverse() ?? []
  return parents.find((n) => nodePath(after, n.key))?.selection ?? { type: 'all' }
}
