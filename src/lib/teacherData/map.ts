// Hàm THUẦN đổi dòng Supabase → kiểu giao diện mẫu (src/teacher-new/data). Không gọi mạng; có test ở tests/teacherData.test.js.
// Quy ước chế độ thật: số chưa có nguồn = NaN (giao diện hiện "—" hoặc khóa "Đang phát triển"), KHÔNG bịa số.
import { recState, STATE_LABEL } from '../studentReport.js'
import { summarizeGroup } from '../studentGroups.js'
import { daysUntil } from '../format.js'
import { NO_COURSE, NO_SECTION, sectionText } from '../chapters.js'
import { feedbackText, LOOSE_MINE, LOOSE_SHARED, subjectName } from './index'
import { isCommonExam, submissionId, type QueueRow } from './grading'
import { gradeAccessNote, type GradeAccess } from './gradeAccess'
import type {
  AssignmentTrackingData,
  TrackingStatus,
  ClassGroup,
  Course,
  Chapter,
  Gradebook,
  GradebookAssignment,
  GradebookCell,
  HomeworkProgress,
  LibraryMaterial,
  SharedVersionNotice,
  Student,
  StudentAssignmentItem,
} from './index'

export const UNGROUPED = 'Chưa xếp nhóm'
const round1 = (n: number) => Math.round(n * 10) / 10

/** Ngày dd/mm/yyyy (giờ máy) từ chuỗi ngày / thời điểm; trống → '' */
export function vnDate(d: string | null | undefined): string {
  if (!d) return ''
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T00:00:00`) : new Date(d)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/** "Thứ Bảy, 21/11/2026" */
export function todayLabel(now = new Date()): string {
  const wd = now.toLocaleDateString('vi-VN', { weekday: 'long' })
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${vnDate(now.toISOString())}`
}

/** Tên lớp trong mẫu: nhóm "Lớp 8A" → "8A" (trang mẫu ghép lại "Lớp " khi hiển thị). */
export const classKey = (groupName: string | null | undefined) => (groupName ? groupName.replace(/^Lớp /, '') : UNGROUPED)

type Kind = StudentAssignmentItem['kind']
/** Loại bài theo cột thật: đề thi (is_exam) / làm trên lớp (classwork) / về nhà (homework) → nhãn 3 loại của mẫu */
export function assignmentKind(a: { type?: string | null; is_exam?: boolean | null }): Kind {
  if (a.is_exam) return 'Đề thi thử THPT'
  return a.type === 'classwork' ? 'Bài kiểm tra 15 phút / 1 tiết' : 'Bài tự luyện về nhà'
}

export interface RosterRow {
  group_id: string | null
  joined_at: string | null
  student: {
    id: string; full_name: string | null; grade: number | null; subjects?: string[] | null
    /** RLS không cho đọc chủ đề thì null */
    study?: { id: string; title: string; section: string | null } | null
  } | null
  group: { name: string } | null
}
export interface GroupRow {
  id: string
  name: string
  note: string | null
  sort_order: number | null
  join_code: string | null
}
export interface RecRow {
  student_id: string
  from_course?: boolean
  started_at?: string | null
  attempt_no?: number | null
  grade_access?: GradeAccess | null
  status: string // 'todo' | 'done' | 'checked'
  score: number | string | null
  submitted_at?: string | null
  feedback?: string | null
  assignment: {
    id: string
    title: string
    type?: string | null
    is_exam?: boolean | null
    due_date?: string | null
    chapter?: { subject?: string | null } | null
    exam_settings?: NonNullable<QueueRow['assignment']>['exam_settings']
  } | null
}
export interface StreakRow {
  student_id: string
  current_streak: number | null
}

type Stat = { total: number; todo: number; overdue: number; done: number; checked: number; scores: number[]; avg: number | null }

function officialScore(row: RecRow): number | null {
  if (row.status !== 'checked' || row.score == null || String(row.score).trim() === '') return null
  const score = Number(row.score)
  return Number.isFinite(score) ? score : null
}

/** Chỉ giữ học sinh trong danh sách mình dạy và bài đọc được qua RLS. */
export function rosterAssignmentRows<T extends RecRow>(recs: T[], rows: RosterRow[]): T[] {
  const ids = new Set(rows.map((r) => r.student?.id))
  return recs.filter((r) => r.assignment && ids.has(r.student_id))
}

/** Đếm theo học sinh giống fetchStudentStats (src/lib/studentReport.js): trạng thái theo recState, TB = điểm đã chấm. */
export function statsByStudent(recs: RecRow[]): Record<string, Stat> {
  const stats: Record<string, Stat> = {}
  for (const r of recs) {
    const s = (stats[r.student_id] ??= { total: 0, todo: 0, overdue: 0, done: 0, checked: 0, scores: [], avg: null })
    s.total++
    s[recState(r, r.assignment?.due_date) as 'todo' | 'overdue' | 'done' | 'checked']++
    const score = officialScore(r)
    if (score !== null) s.scores.push(score)
  }
  for (const s of Object.values(stats)) s.avg = s.scores.length ? round1(s.scores.reduce((a, b) => a + b, 0) / s.scores.length) : null
  return stats
}

export function toAssignmentTracking(
  id: string, members: RosterRow[], groups: GroupRow[], recs: RecRow[], progress: RecRow[],
): AssignmentTrackingData | null {
  const rows = rosterAssignmentRows(recs, members).filter((row) => row.assignment?.id === id)
  const assignment = rows[0]?.assignment
  if (!assignment) return null
  const roster = new Map(members.map((member) => [member.student?.id, member]))
  const groupNames = new Map(groups.map((group) => [group.id, group.name]))
  const myStudents = new Set(progress.filter((row) => row.assignment?.id === id).map((row) => row.student_id))
  return {
    title: assignment.title,
    dueDate: vnDate(assignment.due_date),
    rows: rows.map((row) => {
      const member = roster.get(row.student_id)!
      return {
        studentId: row.student_id,
        name: member.student?.full_name || '—',
        groupId: member.group_id,
        groupName: groupNames.get(member.group_id) ?? UNGROUPED,
        status: recState(row, assignment.due_date) as TrackingStatus,
        started: Boolean(row.started_at),
        startedAt: row.started_at ?? null,
        attemptNo: row.attempt_no ?? undefined,
        submittedAt: row.submitted_at ?? null,
        score: officialScore(row),
        assigners: row.grade_access?.assigners ?? [],
        fromCourse: Boolean(row.from_course),
        canGrade: row.grade_access?.canGrade === true,
        inMyProgress: myStudents.has(row.student_id),
      }
    }),
  }
}

/** Danh sách học sinh + nhóm của giáo viên đang đăng nhập (dòng đã qua RLS). */
export function toRoster(rows: RosterRow[], groups: GroupRow[], recs: RecRow[], streaks: StreakRow[]): { students: Student[]; classes: ClassGroup[] } {
  const stats = statsByStudent(recs)
  const streakOf = new Map(streaks.map((s) => [s.student_id, s.current_streak]))
  const recsOf = new Map<string, RecRow[]>()
  for (const r of recs) {
    const list = recsOf.get(r.student_id)
    if (list) list.push(r)
    else recsOf.set(r.student_id, [r])
  }

  const students: Student[] = rows
    .filter((r) => r.student)
    .map((r, i) => {
      const p = r.student!
      const st = stats[p.id]
      const className = classKey(r.group?.name)
      const streak = streakOf.get(p.id)
      const assignments: StudentAssignmentItem[] = (recsOf.get(p.id) || [])
        .filter((x) => x.assignment)
        .sort((a, b) => (b.assignment!.due_date || '').localeCompare(a.assignment!.due_date || ''))
        .map((x) => ({
          title: x.assignment!.title,
          subject: subjectName(x.assignment!.chapter?.subject) || '—',
          kind: assignmentKind(x.assignment!),
          due: vnDate(x.assignment!.due_date) || 'Không có hạn',
          status: STATE_LABEL[recState(x, x.assignment!.due_date)] as StudentAssignmentItem['status'],
          ...(x.grade_access && !x.grade_access.canGrade ? { gradeNote: gradeAccessNote(x.grade_access) } : {}),
          score: officialScore(x) ?? undefined,
        }))
      const graded = (recsOf.get(p.id) || [])
        .filter((x) => x.assignment && x.status === 'checked' && x.submitted_at)
        .sort((a, b) => Date.parse(a.submitted_at!) - Date.parse(b.submitted_at!))
      const scoreHistory = graded.flatMap((x) => {
        const score = officialScore(x)
        return score === null ? [] : [{
          assignmentId: x.assignment!.id, title: x.assignment!.title, kind: assignmentKind(x.assignment!), submittedAt: x.submitted_at!, score,
        }]
      })
      // canGrade false = bài giáo viên khác giao: lời phê không phải của mình và không mở được ở Chấm bài.
      // shortcut: bỏ mọi lời phê bài Kiểm tra chung vì lượt giao không có giờ công bố, nên sau công bố cũng chưa hiện; muốn hiện thì teacher_recipient_rows trả thêm giờ công bố.
      const noted = [...graded].reverse().find((x) => x.grade_access?.canGrade !== false && !isCommonExam(x) && feedbackText(x.feedback))
      return {
        id: p.id,
        name: p.full_name || '(chưa đặt tên)',
        className,
        groupId: r.group_id,
        avatar: i % 6,
        joined: vnDate(r.joined_at),
        completion: st?.total ? Math.round(((st.done + st.checked) / st.total) * 100) : NaN,
        average: st?.avg ?? NaN,
        streak: typeof streak === 'number' ? streak : NaN,
        deltaMonth: NaN,
        progress30: [],
        progress7: [],
        comment: '',
        commentDate: '',
        badges: [],
        activities: [],
        assignments,
        scoreHistory,
        studyingTopic: p.study ? { chapterId: p.study.id, title: p.study.title, section: p.study.section ? sectionText(p.study.section) : null } : null,
        latestFeedback: noted ? {
          submissionId: submissionId(noted.assignment!.id, p.id), title: noted.assignment!.title,
          text: feedbackText(noted.feedback), score: officialScore(noted), submittedAt: noted.submitted_at!,
        } : null,
        scores: {},
        groups: [className],
        grade: p.grade ? `Khối ${p.grade}` : undefined,
      }
    })
    .sort((a, b) => a.className.localeCompare(b.className, 'vi') || a.name.localeCompare(b.name, 'vi'))

  const classes: ClassGroup[] = [...groups]
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name, 'vi'))
    .map((g) => {
      const list = students.filter((s) => s.groupId === g.id)
      const sum = summarizeGroup(list, stats)
      const total = list.reduce((n, s) => n + (stats[s.id]?.total || 0), 0)
      const finished = list.reduce((n, s) => n + (stats[s.id]?.done || 0) + (stats[s.id]?.checked || 0), 0)
      return {
        id: g.id,
        name: g.name,
        grade: '',
        schedule: '', // chưa có cột student_groups.schedule
        inviteCode: g.join_code || '',
        studentCount: list.length,
        avgScore: sum.avg === null ? NaN : round1(sum.avg),
        completionRate: total ? Math.round((finished / total) * 100) : NaN,
        pendingCount: list.reduce((total, student) => total + (recsOf.get(student.id) ?? [])
          .filter((r) => r.status === 'done' && r.grade_access?.canGrade !== false).length, 0),
        overdueCount: sum.overdue,
        note: g.note || undefined,
      }
    })
  return { students, classes }
}

export function toGradebook(groupId: string, rows: RosterRow[], groups: GroupRow[], recs: RecRow[]): Gradebook {
  if (!groups.some((group) => group.id === groupId)) {
    throw new Error('Không tìm thấy nhóm hoặc bạn không có quyền xem sổ điểm nhóm này.')
  }
  const members = rows.filter((row) => row.group_id === groupId)
  const groupRecs = rosterAssignmentRows(recs, members)
  const { students } = toRoster(members, [], groupRecs, [])
  const assignments = new Map<string, NonNullable<RecRow['assignment']>>()
  const cells: Gradebook['cells'] = {}
  for (const row of groupRecs) {
    const assignment = row.assignment!
    assignments.set(assignment.id, assignment)
    const studentCells = (cells[row.student_id] ??= {})
    studentCells[assignment.id] = {
      score: officialScore(row),
      status: STATE_LABEL[recState(row, assignment.due_date)] as GradebookCell['status'],
      ...(row.grade_access && !row.grade_access.canGrade ? { gradeNote: gradeAccessNote(row.grade_access) } : {}),
    }
  }
  const columns = [...assignments.values()]
    .sort((a, b) => (b.due_date || '').localeCompare(a.due_date || '') || a.title.localeCompare(b.title, 'vi') || a.id.localeCompare(b.id))
    .map((assignment): GradebookAssignment => ({
      id: assignment.id,
      short: assignment.title.length > 28 ? `${assignment.title.slice(0, 27)}…` : assignment.title,
      title: assignment.title,
      kind: assignmentKind(assignment),
      date: vnDate(assignment.due_date),
    }))
  return { students, columns, cells }
}

export function overviewAssignmentStats(recs: RecRow[], classOf: Record<string, string>, gradeable = recs) {
  return {
    homework: homeworkProgress(recs, classOf),
    pendingCount: gradeable.filter((row) => recState(row, row.assignment?.due_date) === 'done').length,
  }
}

/** Tiến độ nộp các bài có hạn từ 7 ngày trước tới 3 ngày tới (AL-07), theo bài; lớp = nhóm của các em nhận bài. */
export function homeworkProgress(recs: RecRow[], classOf: Record<string, string>, limit = 3): { items: HomeworkProgress[]; footer: string } {
  const byAsg = new Map<string, { a: NonNullable<RecRow['assignment']>; rs: RecRow[] }>()
  for (const r of recs) {
    if (!r.assignment?.due_date) continue
    const n = daysUntil(r.assignment.due_date)
    if (n === null || n < -7 || n > 3) continue
    const e = byAsg.get(r.assignment.id) ?? { a: r.assignment, rs: [] }
    e.rs.push(r)
    byAsg.set(r.assignment.id, e)
  }
  const all = [...byAsg.values()].map(({ a, rs }) => {
    const submitted = rs.filter((r) => {
      const status = recState(r, a.due_date)
      return status === 'done' || status === 'checked'
    }).length
    const days = daysUntil(a.due_date) as number
    const classes = [...new Set(rs.map((r) => classOf[r.student_id]).filter(Boolean))]
    return {
      id: a.id,
      className: classes.length ? classes.join(', ') : UNGROUPED,
      assignment: a.title,
      dueDate: vnDate(a.due_date),
      daysLeft: days,
      submitted,
      total: rs.length,
      pct: Math.round((submitted / rs.length) * 100),
      missingCount: rs.length - submitted,
      isOverdue: days < 0 && submitted < rs.length,
    }
  })
  all.sort((x, y) => Number(y.isOverdue) - Number(x.isOverdue) || x.daysLeft - y.daysLeft)
  const soon = all.filter((h) => h.daysLeft >= 0).length
  const avg = all.length ? Math.round(all.reduce((n, h) => n + h.pct, 0) / all.length) : null
  const footer = all.length ? `Tỷ lệ nộp bài trung bình: ${avg}% · ${soon} bài sắp đến hạn` : 'Không có bài nào hạn trong 7 ngày qua / 3 ngày tới'
  return { items: all.slice(0, limit), footer }
}

export interface VersionUpdateRow {
  kind: 'lesson' | 'assignment'
  source_id: string
  title: string
  current_id: string
  current_version: number
}

/** RPC my_version_updates cho biết có người dùng bản cũ, không trả số bản cũ. */
export function toVersionNotices(rows: VersionUpdateRow[], notes: Record<string, string | null>): SharedVersionNotice[] {
  return rows.map((r) => ({
    assignmentId: r.current_id,
    kind: r.kind,
    sourceId: r.source_id,
    title: r.title,
    subject: r.kind === 'lesson' ? 'Bài giảng' : 'Bài tập',
    newVersion: r.current_version,
    changeNote: notes[r.current_id] || '',
    decision: 'pending',
  }))
}

export interface ChapterRow {
  id: string
  title: string
  section: string | null
  grade: number | null
  subject: string | null
  sort_order: number | null
  created_at: string
  course_id: string | null
  owner_id: string | null
}
export interface CourseRow {
  id: string
  title: string
  grade: number | null
  subject: string | null
  sort_order: number | null
  owner_id: string | null
  created_at?: string
}
export interface LinkRow {
  course_id: string
  chapter_id: string
  sort_order: number | null
}
export interface ItemRow {
  id: string
  title: string
  chapter_id: string | null
  owner_id: string | null
  source_id: string
  version: number
  created_at: string
  hidden?: boolean | null
  folder_id?: string | null
  course_hidden_items?: { course_id: string }[]
  type?: string | null
  is_exam?: boolean | null
  exercises?: { count: number }[]
}


// So tên kiểu số tự nhiên tiếng Việt: "Chủ đề 2" trước "Chủ đề 10"
const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })
const LAST = '\uffff' // giá trị trống xếp cuối
function byKeys(a: (string | number)[], b: (string | number)[]) {
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const d = typeof x === 'number' ? x - (b[i] as number) : collator.compare(x, b[i] as string)
    if (d) return d
  }
  return 0
}
const chapterKeys = (ch: Chapter) => [ch.section === NO_SECTION ? LAST : ch.section, ch.sort_order, ch.title]

/** Kho tài liệu: cây Khóa › Chương › Chủ đề (chapters.section = Chương, chapters.title = Chủ đề) + học liệu (bài giảng, bài tập bản hiện hành). */
export function toLibrary(
  chapterRows: ChapterRow[],
  courseRows: CourseRow[],
  links: LinkRow[],
  lessons: ItemRow[],
  assignments: ItemRow[],
  currentIdsWithOlderRecipients: Set<string>
): { materials: LibraryMaterial[]; courses: Course[]; chapters: Chapter[] } {
  const courses: Course[] = courseRows.map((c) => ({
    id: c.id,
    title: c.title,
    subject: subjectName(c.subject) ?? undefined,
    grade: c.grade ?? undefined,
    sort_order: c.sort_order ?? 0,
    owner_id: c.owner_id,
    created_at: c.created_at || '',
  }))
  const courseIds = new Set(courses.map((c) => c.id))
  const looseOf = (ch: ChapterRow) => (ch.owner_id ? LOOSE_MINE : LOOSE_SHARED)

  const chapters: Chapter[] = chapterRows.map((ch) => ({
    id: ch.id,
    course_id: ch.course_id && courseIds.has(ch.course_id) ? ch.course_id : looseOf(ch),
    section: ch.section ? sectionText(ch.section) : NO_SECTION,
    title: ch.title,
    grade: ch.grade ?? undefined,
    subject: subjectName(ch.subject) ?? undefined,
    sort_order: ch.sort_order ?? 0,
    owner_id: ch.owner_id,
    created_at: ch.created_at,
  }))
  const homeOf = new Map(chapters.map((ch) => [ch.id, ch]))
  // Chủ đề Kho chung được khóa riêng TRỎ tới (course_chapters): thêm một dòng trong khóa đó (như withLinked của app)
  for (const l of links) {
    const ch = homeOf.get(l.chapter_id)
    if (ch && courseIds.has(l.course_id) && !chapters.some((c) => c.id === l.chapter_id && c.course_id === l.course_id))
      chapters.push({ ...ch, course_id: l.course_id, sort_order: l.sort_order ?? 0 })
  }
  for (const [id, owner] of [[LOOSE_SHARED, null], [LOOSE_MINE, 'me']] as const)
    if (chapters.some((c) => c.course_id === id))
      courses.push({ id, title: owner ? NO_COURSE : `${NO_COURSE} · Kho chung`, sort_order: 9999, owner_id: owner, created_at: '' })
  chapters.sort((a, b) => byKeys(chapterKeys(a), chapterKeys(b)))

  const courseOf = new Map(courses.map((c) => [c.id, c]))
  const material = (it: ItemRow, lesson: boolean): LibraryMaterial => {
    const ch = it.chapter_id ? homeOf.get(it.chapter_id) : undefined
    const course = ch?.course_id ? courseOf.get(ch.course_id) : undefined
    const grade = ch?.grade ?? course?.grade
    const count = it.exercises?.[0]?.count
    const n = typeof count === 'number' ? count : undefined
    return {
      id: it.id,
      title: it.title,
      grade: grade ? `Lớp ${grade}` : 'Chưa rõ lớp',
      subject: ch?.subject || course?.subject || 'Chưa rõ môn',
      chapter: ch?.section || 'Chưa xếp chủ đề',
      type: lesson ? 'Bài giảng' : (assignmentKind(it) as LibraryMaterial['type']),
      source: it.owner_id ? 'Bài tự soạn' : 'Kho chung chuẩn hóa',
      questionCount: lesson ? undefined : n,
      updatedAt: vnDate(it.created_at),
      createdAt: it.created_at,
      summary: lesson ? '' // danh sách không tải content_md (ảnh nhúng rất nặng); mở bài mới tải
        : n === undefined ? 'Số câu: —' : n === 0 ? 'Chưa có câu hỏi.' : `Bài tập ${n} câu.`,
      courseId: ch?.course_id ?? null,
      chapterId: ch ? ch.id : null,
      section: ch ? ch.section : 'Chưa xếp chủ đề',
      topic: ch?.title,
      version: it.version,
      hasOlderRecipients: currentIdsWithOlderRecipients.has(it.id),
      hidden: it.hidden === true,
      ownerId: it.owner_id,
      folderId: it.folder_id ?? null,
      hiddenInCourses: (it.course_hidden_items ?? []).map((h) => h.course_id),
    }
  }
  // Lớp → môn → khóa → chương → thứ tự + tên chủ đề → bài giảng trước bài tập → tên bài; chưa xếp chủ đề đứng cuối
  const orderOf = (item: LibraryMaterial) => {
    const ch = homeOf.get(item.chapterId ?? '')
    const course = courseOf.get(ch?.course_id ?? '')
    return [
      ch ? 0 : 1, ch?.grade ?? course?.grade ?? 99, ch?.subject || course?.subject || LAST,
      course?.sort_order ?? 0, course?.title ?? '', course?.id ?? '',
      ...(ch ? chapterKeys(ch) : ['', 0, '']), ch?.id ?? '',
      item.type === 'Bài giảng' ? 0 : 1, item.title,
    ]
  }
  const materials = [...lessons.map((l) => material(l, true)), ...assignments.map((a) => material(a, false))]
    .sort((a, b) => byKeys(orderOf(a), orderOf(b)))
  return { materials, courses, chapters }
}
