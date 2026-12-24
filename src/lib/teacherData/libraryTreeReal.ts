// Sửa cây Kho, bản thật (Supabase). Chỉ supabase.ts nạp; luật chung và kiểu ở libraryTree.ts.
import { supabase, unwrap } from '../supabase.js'
import { fetchChapters, findChapter, sectionText } from '../chapters.js'
import { deleteItems as bulkDelete, moveToChapter, moveToFolder } from '../bulk.js'
import { errMsg, requireRows } from '../errors.js'
import { subjectName } from './index'
import {
  batches, cleanSection, DUP_CHAPTER, DUP_COURSE, fail, fits, KINDS, MISSING_ITEM, named, NO_SECTION, NOT_MY_CHAPTER, NOT_MY_COURSE,
  NOT_MY_FOLDER, NOTIFY_ORDER, OLD_VERSION, realCourse, sameSubject, SHARED_ITEM, TABLE, unique,
  type ChapterChange, type ItemsResult, type LibraryFolder, type LibraryItemRef, type LibraryTreeActions,
} from './libraryTree'

async function readIn<T>(ids: string[], read: (some: string[]) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  return (await Promise.all(batches(ids).map(async (some) => unwrap(await read(some)) as T[]))).flat()
}
/** PostgREST cắt ở 1000 dòng: đọc theo trang tới hết */
export async function readPages<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = []
  const size = 500
  for (let offset = 0; ; offset += size) {
    const batch = unwrap(await page(offset, offset + size - 1)) as T[]
    rows.push(...batch)
    if (batch.length < size) return rows
  }
}
// Màn hình chỉ thấy tên chương đã gọn (sectionText): gửi lại đúng tên đó thì giữ nguyên chữ đang lưu
const sameSection = (stored: string | null, given: string | null) => sectionText(stored) === (given ?? NO_SECTION)
const duplicate = (error: unknown, message: string) => {
  const e = error as { code?: string; message?: string }
  return e?.code === '23505' || /duplicate key/i.test(e?.message ?? '') ? new Error(message) : error
}

type ChapterState = { id: string; owner_id: string | null; grade: number | null; subject: string | null; section: string | null; course_id: string | null; sort_order: number }
type CourseState = { id: string; grade: number | null; subject: string | null; owner_id: string | null }
type ItemState = { id: string; title: string; owner_id: string | null; superseded_at: string | null; chapter_id: string | null }

export function realLibraryTree({ requireTeacher, invalidate }: {
  requireTeacher: () => Promise<{ id: string }>
  invalidate: () => void
}): LibraryTreeActions {
  // supabase.ts đã kiểm cấu hình và project trước khi dùng cổng này
  const db = () => supabase!

  async function write<T>(job: (uid: string) => Promise<T>): Promise<T> {
    const { id } = await requireTeacher() // RLS cho admin sửa Kho chung; ở đây chỉ sửa kho của mình
    try {
      return await job(id)
    } finally {
      invalidate() // lỗi giữa chừng cũng có thể đã ghi một phần
    }
  }
  async function ownCourse(uid: string, id: string) {
    const course = realCourse(id)
      ? unwrap(await db().from('courses').select('id, grade, subject, owner_id').eq('id', id).maybeSingle()) as CourseState | null
      : null
    if (course?.owner_id !== uid) fail(NOT_MY_COURSE)
    return course
  }
  async function ownChapters(uid: string, ids: string[]) {
    if (!ids.length) fail('Chưa chọn chủ đề nào.')
    const rows = await readIn<ChapterState>(ids, (some) => db().from('chapters')
      .select('id, owner_id, grade, subject, section, course_id, sort_order').in('id', some))
    if (rows.length !== ids.length || rows.some((row) => row.owner_id !== uid)) fail(`${NOT_MY_CHAPTER} Chưa đổi gì.`)
    return rows
  }
  // Tách bài được phép chuyển / xóa (của mình, bản hiện hành) khỏi bài bị từ chối kèm lý do
  async function ownItems(uid: string, items: LibraryItemRef[]) {
    const ok: (LibraryItemRef & { title: string; chapter_id: string | null })[] = []
    const failed: ItemsResult['failed'] = []
    for (const kind of KINDS) {
      const ids = unique(items.filter((item) => item.kind === kind).map((item) => item.id))
      const rows = await readIn<ItemState>(ids, (some) => db().from(TABLE[kind]).select('id, title, owner_id, superseded_at, chapter_id').in('id', some))
      const found = new Map(rows.map((row) => [row.id, row]))
      for (const id of ids) {
        const row = found.get(id)
        const reason = !row ? MISSING_ITEM : row.owner_id !== uid ? SHARED_ITEM : row.superseded_at ? OLD_VERSION : null
        if (reason) failed.push({ id, title: row?.title ?? '', reason })
        else ok.push({ kind, id, title: row!.title, chapter_id: row!.chapter_id })
      }
    }
    return { ok, failed }
  }
  const failures = (list: { item: { id?: string; title?: string }; error: unknown }[]) =>
    list.map(({ item, error }) => ({ id: item.id!, title: item.title ?? '', reason: errMsg(error) }))

  return {
    async saveCourse({ id, title, grade, subject }) {
      const name = named(title, 'khóa')
      return write(async (uid) => {
        try {
          if (id) {
            if (!realCourse(id)) fail(NOT_MY_COURSE)
            requireRows(unwrap(await db().from('courses').update({ title: name }).eq('id', id).eq('owner_id', uid).select('id')), NOT_MY_COURSE)
            return id
          }
          const row = unwrap(await db().from('courses')
            .insert({ title: name, grade: grade ?? null, subject: subject?.trim() || null }).select('id').single())
          return row!.id as string
        } catch (e) {
          throw duplicate(e, DUP_COURSE)
        }
      })
    },
    deleteCourse: (id) => write(async (uid) => {
      if (!realCourse(id)) fail(NOT_MY_COURSE)
      try {
        requireRows(unwrap(await db().from('courses').delete().eq('id', id).eq('owner_id', uid).select('id')), NOT_MY_COURSE)
      } catch (e) {
        throw duplicate(e, 'Chưa xóa được khóa: một chủ đề trong khóa trùng tên với chủ đề ngoài khóa cùng lớp và môn. Hãy đổi tên một trong hai rồi xóa lại.')
      }
    }),
    async saveChapter(input) {
      const title = named(input.title, 'chủ đề')
      return write(async (uid) => {
        const { id, grade } = input
        let courseId = realCourse(input.courseId)
        let subject = input.subject?.trim() || null
        let section = cleanSection(input.section)
        let order = input.order
        if (id) {
          const [old] = await ownChapters(uid, [id])
          // Cây hiện chủ đề cả ở khóa chỉ lấy nó vào: sửa từ dòng đó không được dời chủ đề khỏi khóa gốc
          if (courseId && courseId !== old.course_id
            && (unwrap(await db().from('course_chapters').select('chapter_id').eq('course_id', courseId).eq('chapter_id', id)) as unknown[]).length) {
            courseId = old.course_id
            order = old.sort_order
          }
          if (sameSection(old.section, section)) section = old.section
          if (sameSubject(old.subject, subject)) subject = old.subject
        }
        if (courseId) {
          const course = await ownCourse(uid, courseId)
          if (fits(course, grade, subject)) subject = course.subject
          else courseId = null
        }
        const row = { title, grade: grade ?? null, subject, course_id: courseId, section, sort_order: Number(order) || 0 }
        try {
          if (!id) return unwrap(await db().from('chapters').insert(row).select('id').single())!.id as string
          requireRows(unwrap(await db().from('chapters').update(row).eq('id', id).eq('owner_id', uid).select('id')), NOT_MY_CHAPTER)
          return id
        } catch (e) {
          throw duplicate(e, DUP_CHAPTER)
        }
      })
    },
    updateChapters: (ids, change) => write(async (uid) => {
      const list = unique(ids)
      const rows = await ownChapters(uid, list)
      const patch: ChapterChange & { course_id?: string | null } = {}
      const { grade, subject } = change
      if (grade !== undefined && rows.some((row) => row.grade !== grade)) patch.grade = grade
      if (subject !== undefined && rows.some((row) => !sameSubject(row.subject, subject))) patch.subject = subject?.trim() || null
      if (change.section !== undefined) {
        const section = cleanSection(change.section)
        if (rows.some((row) => !sameSection(row.section, section))) patch.section = section
      }
      if (change.courseId !== undefined) {
        patch.course_id = realCourse(change.courseId)
        if (patch.course_id) {
          const course = await ownCourse(uid, patch.course_id)
          if (rows.every((row) => fits(course, grade !== undefined ? grade : row.grade, subject !== undefined ? subject : row.subject))) {
            if ('subject' in patch) patch.subject = course.subject
          } else {
            // Chỉ chuyển khóa mà khác lớp / môn: từ chối, không để máy chủ tự đổi lớp của chủ đề
            if (grade === undefined && subject === undefined) fail('Khóa đích khác lớp hoặc môn với chủ đề đã chọn. Chưa chuyển chủ đề nào.')
            patch.course_id = null
          }
        }
      } else if ('grade' in patch || 'subject' in patch) {
        // Như "Sửa lớp / môn" cũ: khóa đổi theo chủ đề, nên chọn thiếu thì các chủ đề còn lại bị lệch khóa
        const courses = unique(rows.flatMap((row) => row.course_id ?? []))
        const inside = await readIn<{ id: string }>(courses, (some) => db().from('chapters').select('id').in('course_id', some))
        if (inside.some((row) => !list.includes(row.id))) {
          fail('Khóa của chủ đề đã chọn còn chủ đề khác. Hãy đổi cả khóa một lần, hoặc đưa chủ đề ra ngoài khóa. Chưa đổi gì.')
        }
      }
      if (!Object.keys(patch).length) return
      let done = 0
      try {
        for (const some of batches(list)) {
          done += (unwrap(await db().from('chapters').update(patch).in('id', some).eq('owner_id', uid).select('id')) as unknown[]).length
        }
      } catch (e) {
        throw duplicate(e, `${DUP_CHAPTER}${done ? ` Đã đổi ${done} chủ đề trước khi lỗi.` : ''}`)
      }
      if (done !== list.length) fail(`Chỉ đổi được ${done}/${list.length} chủ đề. Hãy tải lại Kho.`)
    }),
    deleteChapters: (ids) => write(async (uid) => {
      const list = unique(ids)
      await ownChapters(uid, list)
      let done = 0
      for (const some of batches(list)) {
        done += (unwrap(await db().from('chapters').delete().in('id', some).eq('owner_id', uid).select('id')) as unknown[]).length
      }
      if (done !== list.length) fail(`Chỉ xóa được ${done}/${list.length} chủ đề. Hãy tải lại Kho.`)
    }),
    importOutline: (rows) => write(async () => {
      // Gồm cả Kho chung, như bản cũ: tên đã có ở đó thì không tạo thêm
      const known: { id: string; title: string; grade: number | null; subject: string | null }[] =
        (await fetchChapters()).map((ch) => ({ ...ch, subject: subjectName(ch.subject as string | null) }))
      let added = 0
      try {
        for (const row of rows) {
          const title = row.title.trim()
          const subject = row.subject?.trim() || null
          const item = { title, grade: row.grade, subject: subjectName(subject) }
          if (!title || !row.grade || findChapter(known, item)) continue
          const id = unwrap(await db().rpc('ensure_chapter', {
            p_title: title, p_section: cleanSection(row.section), p_grade: row.grade, p_subject: subject,
          })) as string
          if (!known.some((ch) => ch.id === id)) added++
          known.push({ id, ...item })
        }
      } catch (e) {
        throw new Error(`${errMsg(e)}${added ? ` (đã tạo được ${added} chủ đề trước khi lỗi)` : ''}`)
      }
      return { added }
    }),
    async courseLinks(courseId) {
      if (!realCourse(courseId)) return []
      const rows = unwrap(await db().from('course_chapters')
        .select('chapter_id, sort_order, session_label, chapter:chapters(title)').eq('course_id', courseId)) as unknown as
        { chapter_id: string; sort_order: number; session_label: string | null; chapter: { title: string } | null }[]
      return rows.filter((row) => row.chapter)
        .sort((a, b) => a.sort_order - b.sort_order || a.chapter!.title.localeCompare(b.chapter!.title, 'vi'))
        .map((row) => ({ chapterId: row.chapter_id, title: row.chapter!.title, order: row.sort_order, label: row.session_label }))
    },
    setCourseLinks: (courseId, links) => write(async (uid) => {
      await ownCourse(uid, courseId)
      const ids = links.map((link) => link.chapterId)
      if (unique(ids).length !== ids.length) fail('Một chủ đề xuất hiện hai lần trong danh sách.')
      const labels = links.map((link) => link.label?.trim() || null)
      if (labels.some((label) => label && label.length > 80)) fail('Nhãn buổi dài quá 80 ký tự.')
      const old = unwrap(await db().from('course_chapters').select('chapter_id, sort_order, session_label').eq('course_id', courseId)) as
        { chapter_id: string; sort_order: number; session_label: string | null }[]
      const before = new Map(old.map((row) => [row.chapter_id, row]))
      const added = ids.filter((id) => !before.has(id))
      const found = await readIn<{ id: string; title: string; course_id: string | null }>(added, (some) => db().from('chapters')
        .select('id, title, course_id').in('id', some))
      if (found.length !== added.length) fail('Có chủ đề không còn đọc được. Hãy tải lại Kho. Chưa đổi gì.')
      const home = found.find((ch) => ch.course_id === courseId)
      if (home) fail(`Chủ đề "${home.title}" đã thuộc khóa này, không cần lấy vào. Chưa đổi gì.`)
      const changed = ids.flatMap((chapter_id, sort_order) => {
        const row = before.get(chapter_id)
        const session_label = labels[sort_order]
        return row && row.sort_order === sort_order && row.session_label === session_label
          ? [] : [{ course_id: courseId, chapter_id, sort_order, session_label }]
      })
      const gone = old.map((row) => row.chapter_id).filter((id) => !ids.includes(id))
      // Thêm + sửa trong một lệnh (được cả hoặc không gì), gỡ sau cùng: lỗi giữa chừng không làm học sinh mất bài
      if (changed.length) {
        try {
          requireRows(unwrap(await db().from('course_chapters').upsert(changed, { onConflict: 'course_id,chapter_id' }).select('chapter_id')),
            'Máy chủ không nhận thay đổi.')
        } catch (e) {
          throw new Error(`Chưa lưu được chủ đề của khóa, chưa đổi gì. ${errMsg(e)}`)
        }
      }
      let removed = 0
      try {
        for (const some of batches(gone)) {
          removed += (unwrap(await db().from('course_chapters').delete().eq('course_id', courseId).in('chapter_id', some).select('chapter_id')) as unknown[]).length
        }
        if (removed !== gone.length) fail(`Máy chủ chỉ gỡ ${removed}/${gone.length} chủ đề.`)
      } catch (e) {
        throw new Error(`Đã thêm và xếp thứ tự xong nhưng chưa gỡ hết chủ đề. Hãy tải lại Kho. ${errMsg(e)}`)
      }
    }),
    async folders(chapterId) {
      return unwrap(await db().from('chapter_folders').select('id, name').eq('chapter_id', chapterId).order('created_at')) as LibraryFolder[]
    },
    async saveFolder({ id, chapterId, name }) {
      const text = named(name, 'thư mục')
      return write(async (uid) => {
        if (!id) return unwrap(await db().from('chapter_folders').insert({ chapter_id: chapterId, name: text }).select('id').single())!.id as string
        requireRows(unwrap(await db().from('chapter_folders').update({ name: text }).eq('id', id).eq('owner_id', uid).select('id')), NOT_MY_FOLDER)
        return id
      })
    },
    deleteFolder: (id) => write(async (uid) => {
      requireRows(unwrap(await db().from('chapter_folders').delete().eq('id', id).eq('owner_id', uid).select('id')), NOT_MY_FOLDER)
    }),
    moveItems: (items, to) => write(async (uid) => {
      const toFolder = 'folderId' in to
      const target = 'folderId' in to ? to.folderId : to.chapterId
      if (target === undefined) fail('Chưa chọn nơi chuyển đến.')
      let { ok, failed } = await ownItems(uid, items)
      if (toFolder && target) {
        const folder = unwrap(await db().from('chapter_folders').select('chapter_id, owner_id').eq('id', target).maybeSingle())
        if (folder?.owner_id !== uid) fail(NOT_MY_FOLDER)
        // Máy chủ âm thầm đưa bài khác chủ đề về "Chưa xếp thư mục": chặn trước để không báo xong giả
        failed = [...failed, ...ok.filter((item) => item.chapter_id !== folder.chapter_id)
          .map(({ id, title }) => ({ id, title, reason: 'Thư mục thuộc chủ đề khác. Hãy chuyển bài sang chủ đề đó trước.' }))]
        ok = ok.filter((item) => item.chapter_id === folder.chapter_id)
      }
      if (!toFolder && target) await ownChapters(uid, [target])
      let done = 0
      for (const some of batches(ok)) {
        const result = await (toFolder ? moveToFolder(some, target) : moveToChapter(some, target))
        done += result.moved
        failed.push(...failures(result.failed))
      }
      return { done, failed }
    }),
    deleteItems: (items) => write(async (uid) => {
      const { ok, failed } = await ownItems(uid, items)
      const result = await bulkDelete(ok, { currentOnly: true })
      return { done: result.done, failed: [...failed, ...failures(result.failed)] }
    }),
    setHiddenInCourse: (courseId, item, hidden) => write(async (uid) => {
      await ownCourse(uid, courseId)
      const row = unwrap(await db().from(TABLE[item.kind]).select('owner_id, superseded_at, hidden').eq('id', item.id).maybeSingle())
      if (!row) fail(MISSING_ITEM)
      if (row.superseded_at) fail(OLD_VERSION)
      if (hidden && row.owner_id) fail('Chỉ ẩn riêng trong khóa được bài Kho chung. Bài của bạn: dùng nút Ẩn / Hiện của bài.')
      if (!hidden && row.hidden) fail('Bài đang bị ẩn chung nên học sinh chưa xem được, hiện riêng trong khóa không có tác dụng.')
      const key = { course_id: courseId, [`${item.kind}_id`]: item.id }
      if (!hidden) {
        requireRows(unwrap(await db().from('course_hidden_items').delete().match(key).select('course_id')), 'Bài này không đang ẩn trong khóa. Hãy tải lại Kho.')
        return
      }
      const { error } = await db().from('course_hidden_items').insert(key)
      if (error && error.code !== '23505') throw error // 23505: đã ẩn sẵn
    }),
    notifyCourseItems: (items, studentIds) => write(async (uid) => {
      const students = unique(studentIds)
      if (!items.length || !students.length) fail('Chọn ít nhất một bài và một học sinh.')
      const mine = await readIn(students, (some) => db().from('teacher_students').select('student_id').eq('teacher_id', uid).in('student_id', some))
      if (mine.length !== students.length) fail('Danh sách học sinh của bạn đã thay đổi. Hãy tải lại rồi chọn lại.')
      const told = new Set<string>()
      try {
        for (const kind of NOTIFY_ORDER) {
          for (const some of batches(unique(items.filter((item) => item.kind === kind).map((item) => item.id)))) {
            for (const group of batches(students)) {
              // Chỉ dòng qua khóa còn im lặng: bấm lại không reo lần hai. Bài tập đã nộp / đã chấm thì không reo (bài giảng không có cờ học xong).
              let update = db().from(`${kind}_recipients`).update({ quiet: false, assigned_at: new Date().toISOString() })
                .in(`${kind}_id`, some).in('student_id', group).eq('from_course', true).eq('quiet', true)
              if (kind === 'assignment') update = update.eq('status', 'todo')
              const rows = unwrap(await update.select('student_id')) as { student_id: string }[]
              for (const row of rows) told.add(row.student_id)
            }
          }
        }
      } catch (e) {
        // shortcut: máy chủ chưa dán SQL 9 (9_BAO_BAI_TAP) thì trigger chặn "Báo" bài tập; dán ở mọi nơi rồi thì bỏ câu riêng này
        const why = errMsg(e).includes('Chỉ được cập nhật điểm')
          ? 'Máy chủ chưa cho "Báo" bài tập trong khóa. Muốn em làm ngay thì dùng "Giao bài".' : errMsg(e)
        throw new Error(`Chưa báo xong (đã báo được ${told.size} học sinh). ${why}`)
      }
      return { notified: told.size }
    }),
    async courseNotifyOptions(items) {
      await requireTeacher()
      const waiting = new Map<string, string[]>()
      for (const kind of KINDS) {
        const key = `${kind}_id`
        // RLS chỉ trả em mình đang dạy. grade_access: em học chung mà bài đến từ khóa người khác giao thì máy chủ không cho mình báo.
        const fields = kind === 'assignment' ? `${key}, student_id, grade_access` : `${key}, student_id`
        for (const some of batches(unique(items.filter((item) => item.kind === kind).map((item) => item.id)))) {
          const rows = await readPages<Record<string, string> & { grade_access?: { canGrade: boolean } }>((from, to) => {
            let query = db().from(`${kind}_recipients`).select(fields).in(key, some).eq('from_course', true).eq('quiet', true)
            if (kind === 'assignment') query = query.eq('status', 'todo')
            return query.order(key).order('student_id').range(from, to) as unknown as PromiseLike<{ data: never[]; error: unknown }>
          })
          for (const row of rows) {
            if (row.grade_access?.canGrade === false) continue
            const item = `${kind}:${row[key]}`
            if (!waiting.has(item)) waiting.set(item, [])
            waiting.get(item)!.push(row.student_id)
          }
        }
      }
      return items.map((item) => ({ item, studentIds: waiting.get(`${item.kind}:${item.id}`) ?? [] }))
    },
    async submittedCounts(assignmentIds) {
      await requireTeacher()
      const ids = unique(assignmentIds)
      const counts: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]))
      for (const some of batches(ids)) {
        const rows = await readPages<{ assignment_id: string }>((from, to) => db().from('assignment_recipients')
          .select('assignment_id').in('assignment_id', some).in('status', ['done', 'checked'])
          .order('assignment_id').order('student_id').range(from, to))
        for (const row of rows) counts[row.assignment_id]++
      }
      return counts
    },
  }
}
