import type { Chapter, Course, LibraryMaterial } from './index'
import { isLooseCourse, LOOSE_MINE, LOOSE_SHARED, subjectName } from './index'

type LibraryNode = {
  courseId: string
  section?: string
  chapterId?: string
}

/** Một chủ đề có thể thuộc nhiều khóa qua course_chapters. Học liệu đi theo ID chủ đề. */
export function materialsInNode(materials: LibraryMaterial[], chapters: Chapter[], node: LibraryNode) {
  const ids = new Set(chapters.filter((ch) => ch.course_id === node.courseId
    && (node.section === undefined || ch.section === node.section)
    && (node.chapterId === undefined || ch.id === node.chapterId)).map((ch) => ch.id))
  return materials.filter((item) => item.chapterId && ids.has(item.chapterId))
}

// ----- Sửa cây Kho (KHO-CAY): kiểu, luật chung, bản mock. Bản thật ở libraryTreeReal.ts -----
// Tệp này mock.ts và màn hình nạp: KHÔNG import gì kéo theo Supabase (supabase.js, chapters.js, bulk.js).

export type LibraryItemRef = { kind: 'lesson' | 'assignment'; id: string }
export type ItemsResult = { done: number; failed: { id: string; title: string; reason: string }[] }
export type LibraryFolder = { id: string; name: string }
export type CourseLink = { chapterId: string; title: string; order: number; label: string | null }
export type OutlineRow = { title: string; section?: string | null; grade: number; subject?: string | null }
export type ChapterInput = {
  id?: string; title: string; grade: number | null; subject: string | null; courseId: string | null; section: string | null; order: number
}
export type ChapterChange = { grade?: number | null; subject?: string | null; courseId?: string | null; section?: string | null }

/** Chỉ tài khoản giáo viên, chỉ đồ của mình. Lỗi có thể là object thường: hiện bằng errMsg. Xong thì gọi lại library(). */
export interface LibraryTreeActions {
  /** Có id thì CHỈ đổi tên (lớp, môn bỏ qua) */
  saveCourse(course: { id?: string; title: string; grade?: number | null; subject?: string | null }): Promise<string>
  /** Chủ đề trong khóa về ngoài khóa; học sinh có khóa mất bài CHƯA làm */
  deleteCourse(id: string): Promise<void>
  /** Khóa khác lớp hoặc môn → chủ đề về ngoài khóa. courseId là khóa chỉ LẤY chủ đề này vào: giữ nguyên khóa gốc và thứ tự gốc. */
  saveChapter(chapter: ChapterInput): Promise<string>
  /** Đổi lớp / môn mà không gửi courseId: khóa đổi theo, nên phải gửi đủ chủ đề của khóa đó */
  updateChapters(ids: string[], change: ChapterChange): Promise<void>
  /** Bài bên trong về "Chưa xếp chủ đề"; học sinh có khóa mất các bài CHƯA làm đó */
  deleteChapters(ids: string[]): Promise<void>
  /** Bỏ qua chủ đề đã có (cùng tên, lớp, môn) và dòng thiếu lớp */
  importOutline(rows: OutlineRow[]): Promise<{ added: number }>
  courseLinks(courseId: string): Promise<CourseLink[]>
  /** Gửi CẢ danh sách theo đúng thứ tự: chủ đề vắng mặt bị gỡ */
  setCourseLinks(courseId: string, links: { chapterId: string; label: string | null }[]): Promise<void>
  folders(chapterId: string): Promise<LibraryFolder[]>
  saveFolder(folder: { id?: string; chapterId: string; name: string }): Promise<string>
  /** Bài về "Chưa xếp thư mục" */
  deleteFolder(id: string): Promise<void>
  moveItems(items: LibraryItemRef[], to: { chapterId: string | null } | { folderId: string | null }): Promise<ItemsResult>
  deleteItems(items: LibraryItemRef[]): Promise<ItemsResult>
  /** Chỉ ẩn được bài Kho chung; bài của mình dùng changeLibraryItem */
  setHiddenInCourse(courseId: string, item: LibraryItemRef, hidden: boolean): Promise<void>
  /** notified: số học sinh vừa được báo; 0 = không còn ai để báo (đã báo, đã làm bài tập đó, hoặc không có bài qua khóa) */
  notifyCourseItems(items: LibraryItemRef[], studentIds: string[]): Promise<{ notified: number }>
  /** Mỗi bài gửi vào một dòng: em của mình có bài đó qua khóa mà chưa được báo ([] = không còn ai để báo).
   *  Bài tập: bỏ em đã nộp / đã chấm. Bài giảng không có dấu đã học nên giữ nguyên. */
  courseNotifyOptions(items: LibraryItemRef[]): Promise<{ item: LibraryItemRef; studentIds: string[] }[]>
  /** Số em đã nộp (kể cả đã chấm) mỗi bài, bài không ai nộp là 0.
   *  CHỈ đếm em mình đang dạy: máy chủ không cho đọc bài của em giáo viên khác hay em đã thôi dạy. */
  submittedCounts(assignmentIds: string[]): Promise<Record<string, number>>
}

export const NO_SECTION = 'Chưa có chương'
export const NO_COURSE = 'Chương ngoài khóa'
export const NOT_MY_COURSE = 'Không tìm thấy khóa trong kho của bạn. Khóa Kho chung không sửa được.'
export const NOT_MY_CHAPTER = 'Không tìm thấy chủ đề trong kho của bạn. Chủ đề Kho chung không sửa được.'
export const NOT_MY_FOLDER = 'Không tìm thấy thư mục trong kho của bạn.'
export const DUP_COURSE = 'Đã có khóa trùng tên trong cùng lớp và môn.'
export const DUP_CHAPTER = 'Đã có chủ đề trùng tên trong cùng lớp, môn và khóa.'
export const SHARED_ITEM = 'Bài trong Kho chung chỉ xem và giao được.'
export const OLD_VERSION = 'Đây là bản cũ của bài. Hãy tải lại Kho và chọn bản hiện hành.'
export const MISSING_ITEM = 'Bài đã bị xóa hoặc bạn không đọc được.'
export const TABLE = { lesson: 'lessons', assignment: 'assignments' } as const
export const KINDS = ['lesson', 'assignment'] as const
// Bài tập trước: nếu máy chủ từ chối thì chưa em nào bị báo dở dang
export const NOTIFY_ORDER = ['assignment', 'lesson'] as const

export function fail(message: string): never {
  throw new Error(message)
}
/** Danh sách id dài làm URL quá dài: chia 50 */
export function batches<T>(list: T[]) {
  return Array.from({ length: Math.ceil(list.length / 50) }, (_, index) => list.slice(index * 50, index * 50 + 50))
}
export const unique = (ids: string[]) => [...new Set(ids)]
export const named = (value: string, what: string) => value.trim() || fail(`Hãy nhập tên ${what}.`)
export const realCourse = (id: string | null | undefined) => (!id || isLooseCourse(id) ? null : id)
export const sameSubject = (a?: string | null, b?: string | null) =>
  (subjectName(a)?.trim() ?? '').toLowerCase() === (subjectName(b)?.trim() ?? '').toLowerCase()
export const fits = (course: { grade: number | null; subject: string | null }, grade: number | null, subject: string | null) =>
  (course.grade ?? null) === (grade ?? null) && sameSubject(course.subject, subject)
export const cleanSection = (value: string | null | undefined) => {
  const text = value?.trim()
  return !text || text === NO_SECTION ? null : text
}
// ----- Dữ liệu mẫu -----

export type MockTree = {
  me: string
  courses: Course[]
  chapters: Chapter[]
  materials: LibraryMaterial[]
  /** Người nhận theo khóa: khóa `course:<id>` */
  recipients: Map<string, Set<string>>
  hasStudent: (id: string) => boolean
  /** Id em đã nộp hoặc đã chấm bài tập đó */
  submitted: (assignmentId: string) => string[]
}

export function mockLibraryTree(state: MockTree): LibraryTreeActions & { view(): { materials: LibraryMaterial[]; courses: Course[]; chapters: Chapter[] } } {
  let next = 0
  const newId = (what: string) => `mau-${what}-${++next}`
  const links = new Map<string, { chapterId: string; label: string | null }[]>()
  let folders: (LibraryFolder & { chapterId: string })[] = []
  const told = new Set<string>()

  // Em có bài qua khóa mà chưa được báo, trừ em đã làm bài tập đó
  function waiting({ kind, id }: LibraryItemRef) {
    const courseId = state.materials.find((m) => m.id === id)?.courseId
    const done = new Set(kind === 'assignment' ? state.submitted(id) : [])
    return [...state.recipients.get(`course:${courseId}`) ?? []]
      .filter((student) => !done.has(student) && !told.has(`${kind}:${id}:${student}`))
  }
  const ownCourse = (id: string) => state.courses.find((c) => c.id === id && c.owner_id === state.me) ?? fail(NOT_MY_COURSE)
  const ownChapter = (id: string) => state.chapters.find((c) => c.id === id && c.owner_id === state.me) ?? fail(NOT_MY_CHAPTER)
  const ownFolder = (id: string) => folders.find((f) => f.id === id && state.chapters.some((c) => c.id === f.chapterId && c.owner_id === state.me))
    ?? fail(NOT_MY_FOLDER)
  function checkCourseName(course: Course) {
    if (state.courses.some((c) => c.id !== course.id && c.owner_id === course.owner_id && c.grade === course.grade
      && sameSubject(c.subject, course.subject) && c.title.toLowerCase() === course.title.toLowerCase())) fail(DUP_COURSE)
  }
  function checkChapterNames(list: Chapter[]) {
    const keys = list.map((c) => [c.owner_id, c.grade ?? 0, (subjectName(c.subject) ?? '').toLowerCase(), c.course_id ?? '', c.title.toLowerCase()].join('|'))
    if (new Set(keys).size !== keys.length) fail(DUP_CHAPTER)
  }
  // Học liệu mẫu chép sẵn tên chủ đề, khóa: cập nhật theo chủ đề mới
  function placed(item: LibraryMaterial, chapterId: string | null): LibraryMaterial {
    const ch = state.chapters.find((c) => c.id === chapterId)
    return {
      ...item, chapterId: ch?.id ?? null, courseId: ch ? ch.course_id ?? (ch.owner_id ? LOOSE_MINE : LOOSE_SHARED) : null,
      grade: ch?.grade ? `Lớp ${ch.grade}` : 'Chưa rõ lớp', subject: ch?.subject ?? 'Chưa rõ môn',
      chapter: ch?.section ?? 'Chưa xếp chủ đề', section: ch?.section ?? 'Chưa xếp chủ đề', topic: ch?.title,
      folderId: item.chapterId === chapterId ? item.folderId ?? null : null,
    }
  }
  function setChapters(list: Chapter[], touched: Set<string>) {
    state.chapters = list
    state.materials = state.materials.map((m) => m.chapterId && touched.has(m.chapterId) ? placed(m, m.chapterId) : m)
  }
  function patchChapters(ids: string[], change: (c: Chapter) => Chapter) {
    const touched = new Set(ids)
    const list = state.chapters.map((c) => touched.has(c.id) ? change(c) : c)
    checkChapterNames(list)
    setChapters(list, touched)
  }
  function checkItems(items: LibraryItemRef[]) {
    const ok: LibraryMaterial[] = []
    const failed: ItemsResult['failed'] = []
    for (const { kind, id } of items) {
      const item = state.materials.find((m) => m.id === id && (m.type === 'Bài giảng') === (kind === 'lesson'))
      if (!item) failed.push({ id, title: '', reason: MISSING_ITEM })
      else if (item.ownerId !== state.me) failed.push({ id, title: item.title, reason: SHARED_ITEM })
      else ok.push(item)
    }
    return { ok, failed }
  }

  const api: LibraryTreeActions = {
    async saveCourse({ id, title, grade, subject }) {
      const name = named(title, 'khóa')
      const course: Course = id ? { ...ownCourse(id), title: name } : {
        id: newId('khoa'), title: name, grade: grade ?? undefined, subject: subjectName(subject?.trim()) || undefined,
        sort_order: 0, owner_id: state.me, created_at: new Date().toISOString(),
      }
      checkCourseName(course)
      state.courses = id ? state.courses.map((c) => c.id === id ? course : c) : [...state.courses, course]
      return course.id
    },
    async deleteCourse(id) {
      ownCourse(id)
      const inside = state.chapters.filter((c) => c.course_id === id).map((c) => c.id)
      patchChapters(inside, (c) => ({ ...c, course_id: null }))
      state.courses = state.courses.filter((c) => c.id !== id)
      links.delete(id)
    },
    async saveChapter(input) {
      const title = named(input.title, 'chủ đề')
      const old = input.id ? ownChapter(input.id) : null
      let courseId = realCourse(input.courseId)
      let order = input.order
      if (old && courseId && courseId !== old.course_id && links.get(courseId)?.some((l) => l.chapterId === old.id)) {
        courseId = old.course_id ?? null
        order = old.sort_order
      }
      const grade = input.grade ?? null
      const subject = subjectName(input.subject?.trim()) || null
      if (courseId) {
        const course = ownCourse(courseId)
        if (!fits({ grade: course.grade ?? null, subject: course.subject ?? null }, grade, subject)) courseId = null
      }
      const chapter: Chapter = {
        ...old, id: old?.id ?? newId('chu-de'), title, grade: grade ?? undefined, subject: subject ?? undefined, course_id: courseId,
        section: cleanSection(input.section) ?? NO_SECTION, sort_order: Number(order) || 0, owner_id: state.me,
        created_at: old?.created_at ?? new Date().toISOString(),
      }
      if (old) patchChapters([old.id], () => chapter)
      else {
        checkChapterNames([...state.chapters, chapter])
        state.chapters = [...state.chapters, chapter]
      }
      return chapter.id
    },
    async updateChapters(ids, change) {
      const rows = unique(ids).map(ownChapter)
      if (!rows.length) fail('Chưa chọn chủ đề nào.')
      const { grade, subject, section } = change
      const moving = change.courseId !== undefined
      let courseId = realCourse(change.courseId)
      let course: Course | null = null
      if (courseId) {
        course = ownCourse(courseId)
        const target = { grade: course.grade ?? null, subject: course.subject ?? null }
        if (!rows.every((r) => fits(target, grade !== undefined ? grade : r.grade ?? null, subject !== undefined ? subject : r.subject ?? null))) {
          if (grade === undefined && subject === undefined) fail('Khóa đích khác lớp hoặc môn với chủ đề đã chọn. Chưa chuyển chủ đề nào.')
          courseId = null
          course = null
        }
      }
      const relabel = rows.some((r) => (grade !== undefined && (r.grade ?? null) !== grade) || (subject !== undefined && !sameSubject(r.subject, subject)))
      const followers = new Set(!moving && relabel ? rows.flatMap((r) => r.course_id ?? []) : [])
      if (state.chapters.some((c) => c.course_id && followers.has(c.course_id) && !ids.includes(c.id))) {
        fail('Khóa của chủ đề đã chọn còn chủ đề khác. Hãy đổi cả khóa một lần, hoặc đưa chủ đề ra ngoài khóa. Chưa đổi gì.')
      }
      const apply = <T extends { grade?: number; subject?: string }>(row: T): T => ({
        ...row,
        ...(grade !== undefined && { grade: grade ?? undefined }),
        ...(subject !== undefined && { subject: subjectName(subject?.trim()) || undefined }),
      })
      patchChapters(ids, (c) => ({
        ...apply(c),
        ...(section !== undefined && { section: cleanSection(section) ?? NO_SECTION }),
        ...(moving && { course_id: courseId }),
        ...(course && { grade: course.grade, subject: course.subject }),
      }))
      state.courses = state.courses.map((c) => followers.has(c.id) ? apply(c) : c)
    },
    async deleteChapters(ids) {
      const list = unique(ids).map(ownChapter)
      if (!list.length) fail('Chưa chọn chủ đề nào.')
      const gone = new Set(list.map((c) => c.id))
      state.chapters = state.chapters.filter((c) => !gone.has(c.id))
      state.materials = state.materials.map((m) => m.chapterId && gone.has(m.chapterId) ? placed(m, null) : m)
      folders = folders.filter((f) => !gone.has(f.chapterId))
      for (const [id, rows] of links) links.set(id, rows.filter((l) => !gone.has(l.chapterId)))
    },
    async importOutline(rows) {
      let added = 0
      for (const row of rows) {
        const title = row.title.trim()
        const subject = subjectName(row.subject?.trim()) || null
        const known = state.chapters.some((c) => c.title.toLowerCase() === title.toLowerCase()
          && (c.grade == null || c.grade === row.grade) && (!c.subject || !subject || sameSubject(c.subject, subject)))
        if (!title || !row.grade || known) continue
        state.chapters = [...state.chapters, {
          id: newId('chu-de'), title, grade: row.grade, subject: subject ?? undefined, section: cleanSection(row.section) ?? NO_SECTION,
          course_id: null, sort_order: state.chapters.length, owner_id: state.me, created_at: new Date().toISOString(),
        }]
        added++
      }
      return { added }
    },
    async courseLinks(courseId) {
      return (links.get(courseId) ?? []).map(({ chapterId, label }, order) => ({
        chapterId, label, order, title: state.chapters.find((c) => c.id === chapterId)!.title,
      }))
    },
    async setCourseLinks(courseId, list) {
      ownCourse(courseId)
      if (unique(list.map((l) => l.chapterId)).length !== list.length) fail('Một chủ đề xuất hiện hai lần trong danh sách.')
      for (const { chapterId, label } of list) {
        if ((label?.trim().length ?? 0) > 80) fail('Nhãn buổi dài quá 80 ký tự.')
        const ch = state.chapters.find((c) => c.id === chapterId && (!c.owner_id || c.owner_id === state.me))
          ?? fail('Có chủ đề không còn đọc được. Hãy tải lại Kho. Chưa đổi gì.')
        if (ch.course_id === courseId && !links.get(courseId)?.some((l) => l.chapterId === chapterId)) {
          fail(`Chủ đề "${ch.title}" đã thuộc khóa này, không cần lấy vào. Chưa đổi gì.`)
        }
      }
      links.set(courseId, list.map(({ chapterId, label }) => ({ chapterId, label: label?.trim() || null })))
    },
    async folders(chapterId) {
      return folders.filter((f) => f.chapterId === chapterId).map(({ id, name }) => ({ id, name }))
    },
    async saveFolder({ id, chapterId, name }) {
      const text = named(name, 'thư mục')
      if (id) {
        ownFolder(id)
        folders = folders.map((f) => f.id === id ? { ...f, name: text } : f)
        return id
      }
      ownChapter(chapterId)
      const folder = { id: newId('thu-muc'), name: text, chapterId }
      folders = [...folders, folder]
      return folder.id
    },
    async deleteFolder(id) {
      ownFolder(id)
      folders = folders.filter((f) => f.id !== id)
      state.materials = state.materials.map((m) => m.folderId === id ? { ...m, folderId: null } : m)
    },
    async moveItems(items, to) {
      const toFolder = 'folderId' in to
      const target = 'folderId' in to ? to.folderId : to.chapterId
      if (target === undefined) fail('Chưa chọn nơi chuyển đến.')
      let { ok, failed } = checkItems(items)
      if (toFolder && target) {
        const folder = ownFolder(target)
        failed = [...failed, ...ok.filter((m) => m.chapterId !== folder.chapterId)
          .map(({ id, title }) => ({ id, title, reason: 'Thư mục thuộc chủ đề khác. Hãy chuyển bài sang chủ đề đó trước.' }))]
        ok = ok.filter((m) => m.chapterId === folder.chapterId)
      } else if (target) ownChapter(target)
      const ids = new Set(ok.map((m) => m.id))
      state.materials = state.materials.map((m) => !ids.has(m.id) ? m : toFolder ? { ...m, folderId: target } : placed(m, target))
      return { done: ids.size, failed }
    },
    async deleteItems(items) {
      const { ok, failed } = checkItems(items)
      const ids = new Set(ok.map((m) => m.id))
      state.materials = state.materials.filter((m) => !ids.has(m.id))
      return { done: ids.size, failed }
    },
    async setHiddenInCourse(courseId, item, hidden) {
      ownCourse(courseId)
      const found = state.materials.find((m) => m.id === item.id) ?? fail(MISSING_ITEM)
      if (hidden && found.ownerId) fail('Chỉ ẩn riêng trong khóa được bài Kho chung. Bài của bạn: dùng nút Ẩn / Hiện của bài.')
      const now = found.hiddenInCourses ?? []
      if (!hidden && !now.includes(courseId)) fail('Bài này không đang ẩn trong khóa. Hãy tải lại Kho.')
      const hiddenInCourses = hidden ? unique([...now, courseId]) : now.filter((id) => id !== courseId)
      state.materials = state.materials.map((m) => m.id === item.id ? { ...m, hiddenInCourses } : m)
    },
    async notifyCourseItems(items, studentIds) {
      if (!items.length || !studentIds.length) fail('Chọn ít nhất một bài và một học sinh.')
      if (!studentIds.every(state.hasStudent)) fail('Danh sách học sinh của bạn đã thay đổi. Hãy tải lại rồi chọn lại.')
      const notified = new Set<string>()
      for (const item of items) {
        for (const student of waiting(item).filter((id) => studentIds.includes(id))) {
          told.add(`${item.kind}:${item.id}:${student}`)
          notified.add(student)
        }
      }
      return { notified: notified.size }
    },
    async courseNotifyOptions(items) {
      return items.map((item) => ({ item, studentIds: waiting(item) }))
    },
    async submittedCounts(assignmentIds) {
      return Object.fromEntries(assignmentIds.map((id) => [id, state.submitted(id).length]))
    },
  }

  return {
    ...api,
    // Như toLibrary: chủ đề ngoài khóa gom vào khóa giả, chủ đề được lấy vào khóa hiện thêm một dòng ở khóa đó
    view() {
      const chapters: Chapter[] = state.chapters.map((c) => ({ ...c, course_id: c.course_id ?? (c.owner_id ? LOOSE_MINE : LOOSE_SHARED) }))
      for (const [courseId, rows] of links) {
        rows.forEach(({ chapterId }, sort_order) => {
          const ch = state.chapters.find((c) => c.id === chapterId)
          if (ch && ch.course_id !== courseId) chapters.push({ ...ch, course_id: courseId, sort_order })
        })
      }
      const loose = ([[LOOSE_SHARED, null], [LOOSE_MINE, state.me]] as const)
        .filter(([id]) => chapters.some((c) => c.course_id === id))
        .map(([id, owner_id]): Course => ({ id, title: owner_id ? NO_COURSE : `${NO_COURSE} · Kho chung`, sort_order: 9999, owner_id, created_at: '' }))
      return { materials: state.materials, courses: [...state.courses, ...loose], chapters }
    },
  }
}
