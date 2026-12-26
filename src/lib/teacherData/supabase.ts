// Cài đặt 'real' của cổng teacherData: đọc Supabase bằng phiên người đang đăng nhập, RLS tự lọc (teaches(), teacher_reads_*, kho).
// Ghi chấm bài và giao học liệu bằng phiên giáo viên; quyền ghi do RLS/RPC hiện có quyết định.
// Truy vấn giống các hàm sẵn có trong src/lib (ghi rõ ở từng chỗ) + map.ts / grading.ts đổi kiểu.
import { supabase, unwrap } from '../supabase.js'
import { canEditOwned, fetchChapters, fetchCourses, sectionText } from '../chapters.js'
import { fetchStreaks } from '../streakBackup.js'
import { deleteAssignment, fetchAssignmentFull, toExercisePayload } from '../assignments.js'
import { deleteLesson } from '../lessons.js'
import { setLibraryItemHidden } from '../bulk.js'
import { loadSubmissionImages } from '../submissions.js'
import { examAnswersOpen, examEffectivePublishAt, examExtend, examRoster, examSaveGrade, isMissingExamRpc, missingExamFallback, readHeldFeedback, setExamSchedule, toExamError } from '../examApi.js'
import { addRecipients, fetchRecipients, setRecipients } from '../recipients.js'
import { createGroup, deleteGroup, fetchGroupRows, fetchStudents, moveStudent, newGroupCode, removeStudentFromClass, renameGroup, updateGroupNote } from '../students.js'
import { errMsg, requireRows } from '../errors.js'
import { googleEmail, googleEnabled, isEmbeddedBrowser, linkGoogle, loginLink, readGoogleReturn } from '../googleAuth.js'
import { maxScores, questionLabels } from '../exam.js'
import { REPORTS_CHANGED } from '../reports.js'
import { isAppProject, isUnassignEnabled } from './access'
import { batches } from './libraryTree'
import { readPages, realLibraryTree } from './libraryTreeReal'
import { requireStaff } from './staff'
import { noteChanges, reviewExtras } from './reviewExtras'
import { checkAssignmentTiming, checkAssignSelection, checkExamPublish, checkExamSchedule, EXAM_SCORES_LOCK, myAssignmentRows, questionMaxScores, recipientStates, sameExamSchedule, type AssignmentClaim, type RecipientStateRow } from './assigning'
import { blankDraft, checkAssignmentDraft, STALE_ASSIGNMENT, type AssignmentEditorData } from './assignmentDraft'
import { previewUnassign, runUnassign, type UnassignRow, type UnassignSelection } from './unassigning'
import { checkScore, parseSubmissionId, suggestedScore, blankSubmissions, maybeBlank, submissionId, toGradingQuestions, toGradingQueue, type QueueRow, type ReviewState } from './grading'
import { gradeAccessNote, type GradeAccess } from './gradeAccess'
import { NO_OPEN_REPORTS, sameReportedExercise, STALE_QUESTION, validateQuestionEdit } from './reportEditing'
import {
  UNGROUPED,
  classKey,
  overviewAssignmentStats,
  rosterAssignmentRows,
  todayLabel,
  toAssignmentTracking,
  toGradebook,
  toLibrary,
  toRoster,
  toVersionNotices,
  type ChapterRow,
  type CourseRow,
  type GroupRow,
  type ItemRow,
  type LinkRow,
  type RecRow,
  type RosterRow,
  type StreakRow,
  type VersionUpdateRow,
} from './map'
import { cleanClassName, settledValue, subjectName, type AssignmentEditLock, type AssignmentTrackingData, type GoogleLink, type LibraryExercise, type LibraryKind, type Me, type QuestionEdit, type QuestionReport, type RealTeacherData, type ReportedQuestion } from './index'

const sb = () => {
  if (!supabase) throw new Error('Thiếu cấu hình Supabase (.env).')
  if (!isAppProject(import.meta.env.VITE_SUPABASE_URL)) throw new Error('Máy chủ này không dùng được dữ liệu thật trong giao diện mới.')
  return supabase
}

export { requireStaff } from './staff'

async function myId(): Promise<string> {
  const { data } = await sb().auth.getSession()
  const id = data.session?.user.id
  if (!id) throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại.')
  return id
}

async function requireTeacher() {
  const teacher = await requireStaff()
  if (teacher?.role !== 'teacher') throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để thực hiện thao tác này.')
  return teacher
}

async function assignmentSettings(id: string) {
  const row = unwrap(await sb().from('assignments')
    .select('id, source_id, owner_id, due_date, is_exam, time_limit_minutes, opens_at').eq('id', id).is('superseded_at', null).maybeSingle())
  if (!row) throw new Error('Không tìm thấy bài tập hoặc bạn không có quyền đọc bài này.')
  return row
}

async function readMaxScores(id: string) {
  const read = (fields: string) => sb().from('exercises').select(fields).eq('assignment_id', id).order('sort_order')
    .overrideTypes<{ id: string; kind: string; max_score?: number | null }[], { merge: false }>()
  const result = await read('id, kind, max_score')
  return unwrap(result.error?.code === '42703' ? await read('id, kind') : result) // 42703: máy chủ chưa có cột max_score
}

const NO_REVIEWS = 'Máy chủ chưa có chỗ lưu dấu đã xem nên chưa lưu gì.'

/** Gọi hàm ghi của SQL GOP-Y-2; lỗi thành câu tiếng Việt, giữ mã */
async function writeSeen(name: string, args: Record<string, unknown>) {
  const { error } = await sb().rpc(name, args)
  if (isMissingExamRpc(error)) throw new Error(NO_REVIEWS)
  if (error) throw toExamError(error)
}

const NO_SCORE_COLUMN = 'Máy chủ chưa có chỗ lưu điểm từng câu. Bài đang chia đều 10 điểm.'

async function examSettings(id: string) {
  return unwrap(await sb().from('exam_settings').select('closes_at, answers_publish_at').eq('assignment_id', id).maybeSingle())
}

async function examSchedule(id: string) {
  const db = sb()
  const [assignment, settings] = await Promise.all([
    db.from('assignments').select('title, due_date, owner_id, opens_at').eq('id', id).maybeSingle().then(unwrap),
    examSettings(id),
  ])
  return { assignment, settings }
}

function canEditSchedule(staff: Me, ownerId: string | null) {
  return ownerId === null ? staff.role === 'admin' : ownerId === staff.id
}

function staleGradingStatus() {
  return Object.assign(new Error('Bài này vừa được chấm hoặc cho nộp lại ở nơi khác, hãy tải lại trang chấm.'), { code: 'P5035' })
}

type ExamRosterRow = {
  student_id: string
  state: string
  started_at: string | null
  deadline: string | null
  extended_until: string | null
  submitted_at: string | null
  extension_count: number
  can_extend: boolean
  held_feedback: boolean
}

async function unassignReader(selection: UnassignSelection, teacherId: string) {
  const { kind, id, studentIds } = selection
  const db = sb()
  const itemTable = kind === 'course' ? 'courses' : 'assignments'
  async function visibleItem() {
    const item = unwrap(await db.from(itemTable).select(kind === 'course' ? 'id' : 'id, source_id').eq('id', id).maybeSingle())
    if (!item) throw new Error('Không còn quyền đọc học liệu này.')
    return item
  }
  const item = await visibleItem()
  let sourceIds = [item.source_id ?? id]
  if (kind === 'course') {
    const [owned, linked] = await Promise.all([
      readPages((from, to) => db.from('chapters').select('id').eq('course_id', id).order('id').range(from, to)),
      readPages((from, to) => db.from('course_chapters').select('chapter_id').eq('course_id', id).order('chapter_id').range(from, to)),
    ])
    const chapters = [...new Set([...owned.map((row) => row.id), ...linked.map((row) => row.chapter_id)])]
    const assignments = await Promise.all(batches(chapters).map((ids) => readPages((from, to) => db.from('assignments')
      .select('source_id').in('chapter_id', ids).is('superseded_at', null).order('id').range(from, to))))
    sourceIds = [...new Set(assignments.flat().map((row) => row.source_id))]
  }

  async function confirmScope() {
    if ((await requireTeacher()).id !== teacherId) throw new Error('Phiên giáo viên đã thay đổi.')
    const rosterIds = (await Promise.all(batches(studentIds).map(async (ids) => unwrap(await db.from('teacher_students')
      .select('student_id').eq('teacher_id', teacherId).in('student_id', ids))))).flat()
    if (rosterIds.length !== studentIds.length) throw new Error('Danh sách học sinh của bạn đã thay đổi.')
    await visibleItem()
  }

  return async () => {
    const [assignmentRows, courseRows] = await Promise.all([
      Promise.all(batches(studentIds).flatMap((students) => batches(sourceIds).map((sources) => readPages((from, to) => db.from('assignment_recipients')
        .select('assignment_id, source_id, student_id, assigned_by, from_course, status, started_at, submitted_at, submission_path, score, feedback')
        .in('student_id', students).in('source_id', sources).order('assignment_id').order('student_id').range(from, to))))),
      kind === 'course' ? Promise.all(batches(studentIds).map(async (ids) => unwrap(await db.from('course_recipients')
        .select('student_id, assigned_by').eq('course_id', id).in('student_id', ids)))) : [],
    ])
    await confirmScope()
    const assignments: UnassignRow[] = assignmentRows.flat().map((row) => ({
      materialId: row.assignment_id, sourceId: row.source_id, studentId: row.student_id, assignedBy: row.assigned_by,
      fromCourse: row.from_course, status: row.status, startedAt: row.started_at, submittedAt: row.submitted_at,
      hasEvidence: row.submission_path !== null || row.score !== null || row.feedback !== null,
    }))
    return kind === 'assignment' ? { recipients: assignments, assignments: [] } : {
      recipients: courseRows.flat().map((row) => ({ materialId: id, sourceId: id, studentId: row.student_id, assignedBy: row.assigned_by })),
      assignments,
    }
  }
}

function checkedUnassign(selection: UnassignSelection) {
  if (selection.kind !== 'assignment' && selection.kind !== 'course') throw new Error('Loại học liệu không hợp lệ.')
  return { ...selection, id: selection.id.toLowerCase(), studentIds: checkAssignSelection(selection.kind, selection.id, selection.studentIds) }
}

async function loadAssignmentRows(uid: string) {
  const db = sb()
  const [[courses, links, hidden], rows] = await Promise.all([
    // Khóa mình giao rồi chủ đề, mục ẩn của khóa: chạy riêng, không chờ danh sách lượt giao.
    (async () => {
      const courses = await readPages((from, to) => db.from('course_recipients').select('course_id, student_id')
        .contains('assigned_by', [uid]).order('course_id').order('student_id').range(from, to))
      const courseIds = [...new Set(courses.map((r) => r.course_id))]
      const [links, hidden] = courseIds.length ? await Promise.all([
        readPages((from, to) => db.from('course_chapters').select('course_id, chapter_id')
          .in('course_id', courseIds).order('course_id').order('chapter_id').range(from, to)),
        readPages((from, to) => db.from('course_hidden_items').select('course_id, assignment_id')
          .in('course_id', courseIds).not('assignment_id', 'is', null).order('course_id').order('assignment_id').range(from, to)),
      ]) : [[], []]
      return [courses, links, hidden] as const
    })(),
    // Dùng chung các dòng cho Kết quả học tập, Chờ chấm, Tiến độ nộp và Sổ điểm.
    // Một lượt gọi (supabase/schema.sql, TOI-UU): đọc bảng theo trang thì mỗi dòng chạy lại RLS và grade_access.
    db.rpc('teacher_recipient_rows').then(unwrap),
  ])
  const recs = rows as (RecRow & QueueRow & AssignmentClaim)[]
  return { recs, progress: myAssignmentRows(recs, uid, courses, links, hidden) }
}

async function loadRosterRows({ id: uid, role }: Me) {
  const db = sb()
  const [rows, groups, recs, streaks] = await Promise.all([
    // Như fetchStudents (src/lib/students.js) + joined_at
    readPages((from, to) => db.from('teacher_students')
      .select('group_id, joined_at, student:profiles!student_id(id, full_name, grade, subjects, study:chapters!study_chapter_id(id, title, section)), group:student_groups(name)')
      .eq('teacher_id', uid).order('student_id').range(from, to)),
    // Như fetchGroupRows, lọc thêm teacher_id: admin đọc được nhóm của mọi giáo viên (RLS) nhưng không dạy nhóm nào
    readPages((from, to) => db.from('student_groups').select('id, name, note, sort_order, join_code')
      .eq('teacher_id', uid).order('id').range(from, to)),
    loadAssignmentRows(uid),
    fetchStreaks(),
  ])
  const members = rows as unknown as RosterRow[]
  const readable = role === 'admin' ? recs.recs.filter((row) => row.assignment) : rosterAssignmentRows(recs.recs, members)
  return { rows: members, groups: groups as GroupRow[], recs: readable, progress: rosterAssignmentRows(recs.progress, members), streaks: streaks as StreakRow[] }
}

const REPORT_EXERCISE_FIELDS = 'id, sort_order, kind, question_md, options, answer_keys(answer_md, method_md, correct)'
const STALE_SESSION = 'Phiên giáo viên đã thay đổi.'

type ReportAssignment = {
  id: string
  owner_id: string | null
  superseded_at: string | null
}
type ReportExerciseRow = Pick<LibraryExercise, 'id' | 'question_md' | 'options'> & {
  kind: LibraryExercise['kind'] | null
  answer_keys: Pick<LibraryExercise, 'answer_md' | 'method_md' | 'correct'> | Pick<LibraryExercise, 'answer_md' | 'method_md' | 'correct'>[] | null
}
type ReportWithExercise = Omit<QuestionReport, 'resolved_at'> & {
  resolved_at: string | null
  student: { full_name: string | null } | null
  exercise: ReportExerciseRow & {
    sort_order: number
    assignment: ReportAssignment & {
      title: string
      is_exam: boolean
      exam_settings: { assignment_id: string } | null
      chapter: { subject: string | null; grade: number | null; section: string | null; title: string; course: { title: string } | null } | null
    }
  }
}

function reportExercise(row: ReportExerciseRow): LibraryExercise {
  const key = Array.isArray(row.answer_keys) ? row.answer_keys[0] : row.answer_keys
  return {
    id: row.id, kind: row.kind || 'essay', question_md: row.question_md,
    options: row.options ?? null, correct: key?.correct ?? null,
    answer_md: key?.answer_md ?? '', method_md: key?.method_md ?? '',
  }
}

async function editLock(id: string): Promise<AssignmentEditLock> {
  const row = await sb().rpc('assignment_edit_lock', { p_assignment_id: id }).then(unwrap).then(undefined, missingExamFallback(null))
  if (!row) return { locked: false, reason: null, canFixQuestion: false, fixReason: 'Máy chủ chưa có phần sửa lỗi từng câu.', workedCount: 0 }
  return { locked: row.locked, reason: row.reason, canFixQuestion: row.can_fix_question, fixReason: row.fix_reason, workedCount: row.worked_count }
}

async function fixExercise(assignmentId: string, original: LibraryExercise, edit: Partial<QuestionEdit>) {
  const { question_md, options, correct, answer_md, method_md } = edit // khóa không gửi (undefined) thì máy chủ giữ nguyên
  const row = unwrap(await sb().rpc('fix_assignment_question', {
    p_assignment_id: assignmentId, p_exercise_id: original.id,
    p_old: {
      question_md: original.question_md, options: original.options ?? null, correct: original.correct ?? null,
      answer_md: original.answer_md ?? '', method_md: original.method_md ?? '',
    },
    p_new: { question_md, options, correct, answer_md, method_md },
  }))
  return { affectedCount: row.affected_count as number }
}

async function reportEditLock(assignment: ReportAssignment, staff: Me, askLock: boolean) {
  const oldVersion = 'Bài này là bản cũ. Hãy mở bản mới nhất trong Kho để sửa.'
  if (assignment.superseded_at) return oldVersion
  if (!canEditOwned(assignment, staff)) return 'Bạn không có quyền sửa bài này. Chỉ quản trị viên sửa được bài trong Kho chung.'
  if (assignment.owner_id === null) {
    const version = unwrap(await sb().rpc('version_info', { p_kind: 'assignment', p_id: assignment.id }))
    if (version?.superseded) return oldVersion
    if (version?.will_version) return 'Bài đang được giao và cần phát hành bản mới. Hãy mở trình soạn trong Kho.'
    if (version?.will_version !== false) throw new Error('Chưa xác định được quyền sửa phiên bản của bài này. Hãy tải lại danh sách.')
  }
  if (!askLock) return null
  const lock = await editLock(assignment.id)
  return lock.locked && !lock.canFixQuestion ? lock.fixReason : null
}

async function loadReportedQuestions(staff: Me): Promise<ReportedQuestion[]> {
  const db = sb()
  const rows = await readPages((from, to) => db.from('question_reports')
    .select(`id, exercise_id, student_id, note, status, created_at, resolved_at, student:profiles(full_name),
      exercise:exercises!inner(${REPORT_EXERCISE_FIELDS},
        assignment:assignments!inner(id, title, owner_id, superseded_at, is_exam, exam_settings(assignment_id),
          chapter:chapters(subject, grade, section, title, course:courses!chapters_course_id_fkey(title))))`)
    .order('created_at', { ascending: false }).order('id').range(from, to)
    .overrideTypes<ReportWithExercise[], { merge: false }>())
  const assignments = new Map(rows.map(({ exercise }) => [exercise.assignment.id, exercise.assignment]))
  const idBatches = batches([...assignments.keys()])
  const [exercises, submitted, locks] = await Promise.all([
    Promise.all(idBatches.map((ids) => readPages((from, to) => db.from('exercises').select('id, kind, assignment_id')
      .in('assignment_id', ids).order('assignment_id').order('sort_order').order('id').range(from, to)))),
    Promise.all(idBatches.map((ids) => readPages((from, to) => db.from('assignment_recipients').select('assignment_id, student_id')
      .in('assignment_id', ids).in('status', ['done', 'checked']).order('assignment_id').order('student_id').range(from, to)))),
    // Chỉ bài có lịch Kiểm tra chung mới có lúc không sửa được câu nào; bài khác khỏi hỏi máy chủ từng bài.
    Promise.all([...assignments.values()].map((assignment) => reportEditLock(assignment, staff, Boolean(assignment.exam_settings)))),
  ])
  const meta = new Map([...assignments.values()].map((assignment, index) => [assignment.id, {
    labels: questionLabels(exercises.flat().filter((e) => e.assignment_id === assignment.id)
      .map((e) => ({ ...e, kind: e.kind || 'essay' })), !!assignment.is_exam),
    submittedCount: submitted.flat().filter((r) => r.assignment_id === assignment.id).length, lockReason: locks[index],
  }]))
  if (await myId() !== staff.id) throw new Error(STALE_SESSION)
  const questions = new Map<string, ReportedQuestion>()
  for (const row of rows) {
    const e = row.exercise
    const assignment = e.assignment
    const { labels, submittedCount, lockReason } = meta.get(assignment.id)!
    let question = questions.get(e.id)
    if (!question) {
      question = {
        assignmentId: assignment.id, assignmentTitle: assignment.title, isExam: !!assignment.is_exam,
        subject: subjectName(assignment.chapter?.subject ?? null), grade: assignment.chapter?.grade ?? null,
        courseTitle: assignment.chapter?.course?.title ?? null,
        section: assignment.chapter?.section ? sectionText(assignment.chapter.section) : null,
        topic: assignment.chapter?.title ?? null,
        questionNo: labels[e.id] ?? String(e.sort_order), exercise: reportExercise(e),
        canEdit: lockReason === null, lockReason, submittedCount, reports: [],
      }
      questions.set(e.id, question)
    }
    question.reports.push({
      id: row.id, studentId: row.student_id, studentName: row.student?.full_name || '(chưa đặt tên)',
      note: row.note, status: row.status,
      createdAt: row.created_at, resolvedAt: row.resolved_at,
    })
  }
  return [...questions.values()]
}

async function saveReportedExercise(staff: Me, original: ReportedQuestion, edit: QuestionEdit) {
  const id = original.assignmentId
  const db = sb()
  const assignment = unwrap(await db.from('assignments')
    .select('id, owner_id, superseded_at, title, type, is_exam, time_limit_minutes, due_date, lesson_id, chapter_id')
    .eq('id', id).maybeSingle())
  if (!assignment) throw new Error('Không tìm thấy bài tập hoặc bạn không có quyền đọc bài này.')
  const lockReason = await reportEditLock(assignment, staff, true)
  if (lockReason) throw new Error(lockReason)
  const [rows, recipients] = await Promise.all([
    readPages((from, to) => db.from('exercises').select(`${REPORT_EXERCISE_FIELDS}, source_key`)
      .eq('assignment_id', id).order('sort_order').order('id').range(from, to)),
    readPages((from, to) => db.from('assignment_recipients').select('student_id, assigned_by, from_course')
      .eq('assignment_id', id).order('student_id').range(from, to)),
  ])
  const exercises = rows.map((row) => ({ ...reportExercise(row), source_key: row.source_key }))
  const current = exercises.find((exercise) => exercise.id === original.exercise.id)
  if (!current || !sameReportedExercise(current, original.exercise)) throw new Error(STALE_QUESTION)
  const next = validateQuestionEdit({ exercise: current, questionNo: original.questionNo }, edit)
  if ((await editLock(id)).locked) {
    if (await myId() !== staff.id) throw new Error(STALE_SESSION)
    await fixExercise(id, current, next)
    return
  }
  const { title, type, is_exam, time_limit_minutes, due_date, lesson_id, chapter_id } = assignment
  const student_ids = recipients.filter((r) => !r.from_course && r.assigned_by?.includes(staff.id)).map((r) => r.student_id)
  if (await myId() !== staff.id) throw new Error(STALE_SESSION)
  const savedId = unwrap(await db.rpc('save_assignment', { p: {
    id, title, type, is_exam, time_limit_minutes, due_date, lesson_id, chapter_id,
    exercises: exercises.map((exercise) => toExercisePayload(exercise.id === current.id ? { ...exercise, ...next } : exercise)),
    student_ids, change_note: null,
  } }))
  if (savedId !== id) throw new Error('Máy chủ chưa xác nhận lưu đúng bài. Hãy tải lại danh sách.')
}

async function readAssignment(id: string) {
  const row = unwrap(await sb().from('assignments')
    .select('*, chapter:chapters(owner_id), lesson:lessons(superseded_at), exercises(*, answer_keys(correct, answer_md, method_md))')
    .eq('id', id).order('sort_order', { referencedTable: 'exercises' }).order('id', { referencedTable: 'exercises' }).maybeSingle()
    .overrideTypes<{
      id: string; title: string; type: 'homework' | 'classwork'; is_exam: boolean; time_limit_minutes: number | null; due_date: string | null
      shuffle?: boolean
      lesson_id: string | null; chapter_id: string | null; owner_id: string | null; superseded_at: string | null
      chapter: { owner_id: string | null } | null; lesson: { superseded_at: string | null } | null
      exercises: (ReportExerciseRow & { max_score?: number | null })[]
    }, { merge: false }>())
  if (!row) throw new Error('Không tìm thấy bài tập hoặc bạn không có quyền đọc bài này.')
  return row
}

async function loadAssignmentEditor(id: string | null, staff: Me): Promise<AssignmentEditorData> {
  const db = sb()
  if (!id) {
    const { error } = await db.from('exercises').select('max_score').limit(1)
    return { draft: blankDraft(), needsChangeNote: false, lockReason: null, maxScoreLock: error?.code === '42703' ? NO_SCORE_COLUMN : null }
  }
  const row = await readAssignment(id)
  if (row.superseded_at) throw new Error('Bài này là bản cũ. Hãy mở bản mới nhất trong Kho để sửa.')
  if (!canEditOwned(row, staff)) throw new Error('Bạn không có quyền sửa bài này. Hãy tạo bản sao vào Kho của mình rồi sửa.')
  const [version, scoreLock, lock] = await Promise.all([
    row.owner_id === null ? db.rpc('version_info', { p_kind: 'assignment', p_id: id }).then(unwrap) : null,
    db.rpc('question_scores_lock', { p_assignment_id: id }).then(unwrap).then(undefined, missingExamFallback(NO_SCORE_COLUMN)),
    editLock(id),
  ])
  const publish = Boolean(version?.will_version)
  return {
    draft: {
      id, title: row.title, type: row.type, isExam: !!row.is_exam, shuffle: row.shuffle === true,
      timeLimit: row.time_limit_minutes == null ? '' : String(row.time_limit_minutes), dueDate: row.due_date || '',
      lessonId: row.lesson_id, chapterId: row.chapter_id, changeNote: '',
      questions: row.exercises.map((e) => {
        const { id: exerciseId, kind, question_md, options, correct, answer_md, method_md } = reportExercise(e)
        return { id: exerciseId, kind, question_md, options, correct, answer_md, method_md, maxScore: e.max_score ?? null }
      }),
    },
    // Phát hành bản mới không đụng bản em đang làm nên cả hai khóa không áp dụng.
    needsChangeNote: publish,
    lockReason: !publish && lock.locked ? lock.reason || 'Đã có em bắt đầu làm bài nên không sửa được câu hỏi.' : null,
    maxScoreLock: publish && scoreLock !== NO_SCORE_COLUMN ? null : scoreLock,
  }
}

async function versionUpdates(): Promise<VersionUpdateRow[]> {
  const data = unwrap(await sb().rpc('my_version_updates')) // như TutorTodoPanel / VersionCompare
  return (data as VersionUpdateRow[]) ?? []
}

export function realTeacherData(): RealTeacherData {
  sb()
  const unassignEnabled = isUnassignEnabled(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_C3_5_UNASSIGN)
  let roster: { uid: string; pending: ReturnType<typeof loadRosterRows> } | null = null
  let versions: { uid: string; pending: ReturnType<typeof versionUpdates> } | undefined
  let googleReturned: GoogleLink['returned'] = null
  let staffRead: { uid: string; pending: ReturnType<typeof requireStaff> } | undefined
  /** Các phần tải cùng lúc khi mở trang dùng chung một lần đọc hồ sơ; xong là bỏ, lần sau đọc lại quyền. */
  async function sharedStaff() {
    const uid = (await sb().auth.getSession()).data.session?.user.id
    if (staffRead?.uid !== uid || !uid) {
      const pending = requireStaff().finally(() => {
        if (staffRead?.pending === pending) staffRead = undefined
      })
      staffRead = { uid, pending }
    }
    return staffRead.pending
  }
  function reportsChanged() {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(REPORTS_CHANGED))
  }
  async function reportStaff() {
    const staff = await requireStaff()
    if (!staff) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để xử lý báo lỗi đề.')
    return staff
  }
  async function editorStaff() {
    const staff = await requireStaff()
    if (!staff) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để soạn bài.')
    return staff
  }
  async function sendAssignment(staff: Me, p: Record<string, unknown>): Promise<string> {
    if (p.shuffle === true) {
      const { error } = await sb().from('assignments').select('shuffle').limit(0)
      if (error?.code === '42703') throw new Error('Máy chủ chưa hỗ trợ trộn đề. Hãy tắt trộn đề để lưu bài.')
      if (error) throw error
    }
    if (await myId() !== staff.id) throw new Error(STALE_SESSION)
    const id = unwrap(await sb().rpc('save_assignment', { p }))
    if (!id) throw new Error('Máy chủ chưa xác nhận đã lưu bài. Hãy tải lại Kho để kiểm tra.')
    return id
  }
  async function sharedVersions() {
    const uid = await myId()
    if (versions?.uid !== uid) {
      const pending: ReturnType<typeof versionUpdates> = versionUpdates().catch((e: Error) => {
        if (versions?.pending === pending) versions = undefined // lỗi thì lần sau đọc lại
        throw e
      })
      versions = { uid, pending }
    }
    return versions.pending
  }
  async function versionNotices() {
    const updates = await sharedVersions()
    const notes = async (kind: LibraryKind) => {
      const ids = updates.filter((u) => u.kind === kind).map((u) => u.current_id)
      return ids.length ? unwrap(await sb().from(`${kind}s`).select('id, change_note').in('id', ids)) : []
    }
    const [a, l] = await Promise.all([notes('assignment'), notes('lesson')])
    return toVersionNotices(updates, Object.fromEntries([...a, ...l].map((x) => [x.id, x.change_note])))
  }
  const fullCache: Record<string, Promise<Awaited<ReturnType<typeof fetchAssignmentFull>>>> = {}
  async function rosterRows(staff?: Me) {
    staff ??= await sharedStaff() ?? undefined
    if (!staff) throw new Error('Hãy đăng nhập để xem dữ liệu chấm bài.')
    const uid = staff.id
    if (roster?.uid === uid) return roster.pending
    const pending = loadRosterRows(staff).finally(() => {
      if (roster?.pending === pending) roster = null
    })
    roster = { uid, pending }
    return pending
  }

  async function classWrite<T>(write: () => Promise<T>): Promise<T> {
    await requireTeacher() // RLS cho admin sửa nhóm của mọi giáo viên; ở đây chỉ sửa lớp của mình
    try {
      return await write()
    } finally {
      roster = null
    }
  }

  return {
    mode: 'real',
    unassignEnabled,
    ...reviewExtras({
      requireTeacher,
      changed: () => {
        roster = null
        versions = undefined
        for (const key of Object.keys(fullCache)) delete fullCache[key]
      },
    }),
    ...realLibraryTree({
      requireTeacher,
      invalidate: () => {
        roster = null
        for (const id of Object.keys(fullCache)) delete fullCache[id]
      },
    }),
    async me() {
      const me = await requireStaff()
      if (!me) throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại.')
      return me
    },
    async googleLink() {
      // Địa chỉ quay về nằm ở trang ngoài, giao diện này chạy trong iframe cùng nguồn
      const page = window.top!
      const back = readGoogleReturn(page.location.href)
      if (back?.linking) {
        googleReturned = { error: back.error }
        page.history.replaceState(page.history.state, '', back.path)
      }
      const [{ data }, enabled] = await Promise.all([sb().auth.getSession(), googleEnabled()])
      const email = enabled ? await googleEmail() : null
      return {
        enabled,
        account: data.session?.user.email ?? null,
        email,
        openOutside: isEmbeddedBrowser() ? loginLink() : null,
        returned: email && googleReturned ? { error: null } : googleReturned,
      }
    },
    linkGoogle,
    async roster() {
      const r = await rosterRows()
      return toRoster(r.rows, r.groups, r.recs, r.streaks)
    },
    async assignmentTracking(id) {
      const staff = await requireStaff()
      if (!staff) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để xem tiến độ nộp bài.')
      const { assignment, settings } = await examSchedule(id)
      if (!assignment) return null
      const examRows: ExamRosterRow[] = await examRoster(id, sb())
      // exam_roster có thể chốt bài quá hạn, đọc dòng giao sau khi máy chủ xử lý xong.
      roster = null
      const [answersOpen, effectivePublishAt] = settings
        ? await Promise.all([examAnswersOpen(id, sb()), examEffectivePublishAt(id, sb()).catch(missingExamFallback(null))]) : [false, null]
      const r = await rosterRows(staff)
      if (await myId() !== staff.id) throw new Error('Phiên giáo viên đã thay đổi.')
      const data: AssignmentTrackingData = toAssignmentTracking(id, r.rows, r.groups, r.recs, r.progress)
        ?? { title: assignment.title, dueDate: assignment.due_date || '', rows: [] }
      const byStudent = new Map(examRows.map((row) => [row.student_id, row]))
      data.rows = data.rows.flatMap((row) => {
        const exam = byStudent.get(row.studentId)
        if (!exam) return []
        const reopenedAfterRoster = exam.state === 'blank_submitted' && (row.status === 'todo' || row.status === 'overdue')
        return [{
          ...row,
          ...(reopenedAfterRoster ? {} : {
            started: Boolean(exam.started_at), startedAt: exam.started_at, submittedAt: exam.submitted_at,
          }),
          examState: settings ? exam.state : undefined,
          deadline: exam.deadline,
          extendedUntil: exam.extended_until,
          extensionCount: exam.extension_count,
          heldFeedback: Boolean(exam.held_feedback && !answersOpen),
          canExtend: Boolean(settings && !answersOpen && exam.can_extend),
          canReopen: staff.role === 'teacher' && row.canGrade && !answersOpen,
        }]
      })
      if (settings) data.exam = {
        opensAt: assignment.opens_at, closesAt: settings.closes_at, publishAt: settings.answers_publish_at,
        effectivePublishAt, answersOpen, canEdit: canEditSchedule(staff, assignment.owner_id),
      }
      return data
    },
    async extendExam(id, studentId, minutes, reason) {
      if (!await requireStaff()) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để gia hạn.')
      await examExtend(id, studentId, minutes, reason, sb())
      roster = null
    },
    async setExamPublishTime(id, publishAt, expectedPublishAt) {
      const staff = await requireStaff()
      if (!staff) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để đặt giờ công bố.')
      const { assignment, settings } = await examSchedule(id)
      if (!assignment || !canEditSchedule(staff, assignment.owner_id)) throw new Error('Bạn không có quyền đặt lịch cho bài này.')
      if (!settings) throw new Error('Bài này chưa có lịch Kiểm tra chung.')
      if (settings.answers_publish_at !== expectedPublishAt) throw new Error('Giờ công bố đã thay đổi. Hãy tải lại danh sách.')
      if (!publishAt || !Number.isFinite(Date.parse(publishAt))) throw new Error('Giờ công bố đáp án không hợp lệ.')
      if (await myId() !== staff.id) throw new Error('Phiên giáo viên đã thay đổi.')
      await setExamSchedule(id, assignment.opens_at, settings.closes_at, publishAt, sb())
    },
    async gradebook(groupId) {
      const staff = await requireStaff()
      if (!staff) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên hoặc quản trị viên để xem sổ điểm.')
      const r = await rosterRows(staff)
      return toGradebook(groupId, r.rows, r.groups, r.recs)
    },
    async overview() {
      const [rosterResult] = await Promise.allSettled([rosterRows()])
      const r = settledValue(rosterResult)
      const students = r ? toRoster(r.rows, r.groups, r.recs, r.streaks).students : []
      const groupNames = new Map(r?.groups.map((group) => [group.id, group.name]))
      const classOf = Object.fromEntries(students.map((s) => [s.id, groupNames.get(s.groupId) ?? UNGROUPED]))
      const stats = r ? overviewAssignmentStats(r.progress, classOf, r.recs.filter((row) => row.grade_access?.canGrade)) : null
      return {
        todayLabel: todayLabel(),
        loadedAt: new Date().toISOString(),
        slotsToday: null, // chưa có bảng lịch dạy
        slotsFooter: '',
        pendingCount: stats?.pendingCount ?? null,
        questionReports: null,
        reporterNames: Object.fromEntries(students.map((s) => [s.id, s.name])),
        versionNotices: null,
        homework: stats?.homework.items ?? [],
        homeworkFooter: stats?.homework.footer ?? '',
      }
    },
    versionNotices,
    async library() {
      const db = sb()
      const [chapters, courses, links, lessons, assignments, updates, counts] = await Promise.all([
        fetchChapters(),
        fetchCourses(),
        db.from('course_chapters').select('course_id, chapter_id, sort_order').then(unwrap),
        db.from('lessons').select('id, title, chapter_id, owner_id, source_id, version, created_at, hidden, folder_id, course_hidden_items(course_id)').is('superseded_at', null).then(unwrap),
        db.from('assignments').select('id, title, chapter_id, owner_id, source_id, version, created_at, hidden, folder_id, type, is_exam, course_hidden_items(course_id)').is('superseded_at', null).then(unwrap),
        sharedVersions().catch(() => null), // Lỗi bản mới hiện riêng ở Trang chủ.
        // Một lượt gọi (supabase/schema.sql, DEM-CAU). Lỗi hoặc máy chủ chưa có hàm → số câu không rõ, không phải 0.
        db.rpc('teacher_question_counts').then(unwrap).then((n) => n as Record<string, number> | null, () => null),
      ])
      const items = assignments as ItemRow[]
      const library = toLibrary(
        chapters as ChapterRow[],
        courses as CourseRow[],
        links as LinkRow[],
        lessons as ItemRow[],
        items.map((a) => ({ ...a, exercises: counts?.[a.id] === undefined ? undefined : [{ count: counts[a.id] }] })),
        new Set(updates?.map((u) => u.current_id)),
      )
      return { ...library, versionUpdatesUnavailable: updates === null }
    },
    async createClass(name, note) {
      const cleaned = cleanClassName(name)
      const row = await classWrite(() => createGroup(cleaned, note?.trim()))
      return { id: row.id, code: row.join_code }
    },
    async updateClass(id, { name, note }) {
      const cleaned = name === undefined ? undefined : cleanClassName(name)
      await classWrite(async () => {
        if (cleaned !== undefined) await renameGroup(id, cleaned)
        if (note !== undefined) await updateGroupNote(id, note.trim())
      })
    },
    deleteClass: (id) => classWrite(() => deleteGroup(id)),
    newClassCode: (id) => classWrite(() => newGroupCode(id)),
    // máy chủ (trigger guard_teacher_student) từ chối lớp của giáo viên khác
    moveStudent: (studentId, classId) => classWrite(() => moveStudent(studentId, classId)),
    removeStudent: (studentId) => classWrite(() => removeStudentFromClass(studentId)),
    async changeLibraryItem(kind, id, action) {
      const db = sb()
      const staff = await requireStaff()
      if (!staff) throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại.')
      const table = kind === 'lesson' ? 'lessons' : 'assignments'
      const row = unwrap(await db.from(table).select('id, owner_id, superseded_at').eq('id', id).maybeSingle())
      if (!row || !canEditOwned(row, staff) || await myId() !== staff.id) throw new Error('Bạn không có quyền thay đổi bài này hoặc bài đã bị xóa.')
      if (row.superseded_at) throw new Error('Đây là bản cũ. Hãy mở bản hiện hành.')
      if (action === 'delete') {
        if (kind === 'lesson') await deleteLesson(row, { currentOnly: true })
        else await deleteAssignment(id, { currentOnly: true })
      } else {
        await setLibraryItemHidden(kind, id, action === 'hide', { currentOnly: true })
      }
    },
    async libraryDetail(kind, id) {
      const staff = await requireStaff()
      if (!staff) return null
      const db = sb()
      const fields = 'title, owner_id, version, superseded_at'
      // Đọc đáp án trong cùng truy vấn với bài cha, theo RLS; không tải lượt giao hay bài làm học sinh.
      const result = kind === 'lesson'
        ? await db.from('lessons').select(`${fields}, content_md, created_at, file_path, video_url`).eq('id', id).maybeSingle()
        : await db.from('assignments')
            .select(`${fields}, is_exam, exercises(*, answer_keys(correct, answer_md, method_md))`)
            .eq('id', id).order('sort_order', { referencedTable: 'exercises' }).order('id', { referencedTable: 'exercises' }).maybeSingle()
      if (result.status === 401 || result.status === 403 || result.error?.code === '42501') return null
      const row = unwrap(result)
      if (!row) return null
      const session = await db.auth.getSession()
      if (session.data.session?.user.id !== staff.id || session.error) return null

      const meta = { title: row.title, version: row.version ?? 1, oldVersion: !!row.superseded_at, canEdit: canEditOwned(row, staff) }
      if (kind === 'lesson') {
        const { content_md, created_at, file_path, video_url } = row
        return { ...meta, kind, content_md, created_at, file_path, video_url }
      }
      const max = maxScores(row.exercises, !!row.is_exam)
      return {
        ...meta, kind, isExam: !!row.is_exam,
        exercises: row.exercises.map(({ answer_keys, id, question_md, options, kind: exerciseKind }, i) => {
          const key = Array.isArray(answer_keys) ? answer_keys[0] : answer_keys
          return {
            id, question_md, options, kind: exerciseKind || 'essay', maxScore: max[i],
            correct: key?.correct ?? null, answer_md: key?.answer_md, method_md: key?.method_md,
          }
        }),
      }
    },
    async assignOptions(kind, id) {
      const teacher = await requireTeacher()
      const reading = kind === 'assignment' ? assignmentSettings(id) : null
      const [groups, students, recipients, settings, exam, exercises, family] = await Promise.all([
        fetchGroupRows(),
        fetchStudents(),
        fetchRecipients(kind, id),
        reading,
        kind === 'assignment' ? examSettings(id).catch(missingExamFallback(null)) : null,
        kind === 'assignment' ? readMaxScores(id) : null,
        // Cả họ bài (source_id) và mọi người giao, như recipient_claim_assignment. RLS chỉ trả em mình dạy.
        reading?.then(({ source_id }) => readPages<RecipientStateRow>((from, to) => sb().from('assignment_recipients')
          .select('student_id, assigned_by, from_course, status, started_at, attempt_no')
          .eq('source_id', source_id).order('student_id').range(from, to))),
      ])
      return {
        groups: groups.map(({ id, name }) => ({ id, name })),
        students: students.map((s) => ({ id: s.id, name: s.full_name || '(chưa đặt tên)', groupId: s.group_id, grade: s.grade })),
        recipients: recipients.map((r) => r.student_id),
        recipientStates: family ? recipientStates(students.map((s) => s.id), family, teacher.id, Boolean(exam)) : null,
        examSchedule: exam && { opensAt: settings?.opens_at ?? null, closesAt: exam.closes_at, publishAt: exam.answers_publish_at },
        timing: settings && {
          dueDate: settings.due_date || '',
          timeLimit: settings.time_limit_minutes == null ? '' : String(settings.time_limit_minutes),
          editable: settings.owner_id === teacher.id,
          isExam: settings.is_exam,
        },
        questions: exercises && questionMaxScores(exercises, !!settings?.is_exam),
      }
    },
    async questionMaxScores(id) {
      await requireTeacher()
      const [settings, exercises, lock] = await Promise.all([
        assignmentSettings(id),
        readMaxScores(id),
        sb().rpc('question_scores_lock', { p_assignment_id: id }).then(unwrap)
          .then(undefined, missingExamFallback(NO_SCORE_COLUMN)),
      ])
      return {
        questions: questionMaxScores(exercises, settings.is_exam),
        custom: !settings.is_exam && exercises.length > 0 && exercises.every((e) => e.max_score != null),
        lockReason: settings.is_exam ? EXAM_SCORES_LOCK : lock,
      }
    },
    async saveQuestionMaxScores(id, scores) {
      await requireTeacher()
      const { error } = await sb().rpc('set_question_scores', { p_assignment_id: id, p_scores: scores })
      if (isMissingExamRpc(error)) throw new Error('Máy chủ chưa có chỗ lưu điểm từng câu nên chưa lưu gì.')
      if (error) throw error
    },
    async unassignPreview(selection) {
      if (!unassignEnabled) throw new Error('Tạm khóa bỏ giao để bảo vệ bài làm của học sinh.')
      const teacher = await requireTeacher()
      const checked = checkedUnassign(selection)
      const read = await unassignReader(checked, teacher.id)
      return previewUnassign(checked, teacher.id, await read())
    },
    async unassignRecipients(selection, preview) {
      if (!unassignEnabled) throw new Error('Tạm khóa bỏ giao để bảo vệ bài làm của học sinh.')
      const teacher = await requireTeacher()
      const checked = checkedUnassign(selection)
      const read = await unassignReader(checked, teacher.id)
      return runUnassign(checked, teacher.id, preview, read, (rows) => setRecipients(checked.kind, checked.id, [], rows))
    },
    async assignRecipients({ kind, id, studentIds, groupId, timing, examSchedule }) {
      const teacher = await requireTeacher()
      const ids = checkAssignSelection(kind, id, studentIds)
      if (groupId) {
        const [groups, students] = await Promise.all([fetchGroupRows(), fetchStudents()])
        const members = students.filter((s) => s.group_id === groupId)
        if (!groups.some((g) => g.id === groupId) || members.length !== ids.length || members.some((s) => !ids.includes(s.id))) {
          throw new Error('Danh sách lớp đã thay đổi. Hãy mở lại hộp thoại để kiểm tra học sinh.')
        }
      }
      const settings = (timing || examSchedule) && kind === 'assignment' ? await assignmentSettings(id) : null
      if (timing && settings?.owner_id !== teacher.id) throw new Error('Bạn chỉ được đổi hạn nộp và thời lượng của bài mình sở hữu.')
      if (examSchedule && settings?.owner_id !== teacher.id) throw new Error('Bạn không có quyền đặt lịch cho bài này.')
      const patch = timing && settings ? checkAssignmentTiming(timing, settings.is_exam) : null
      const timingNeedsWrite = patch && settings && (patch.due_date !== settings.due_date || patch.time_limit_minutes !== settings.time_limit_minutes)
      if (timing && settings && (!examSchedule || timingNeedsWrite) && ((settings.due_date || '') !== timing.previous.dueDate || String(settings.time_limit_minutes ?? '') !== timing.previous.timeLimit)) {
        throw new Error('Hạn nộp hoặc thời lượng đã thay đổi. Hãy mở lại hộp thoại để kiểm tra.')
      }
      async function saveTiming() {
        if (!patch || !settings || !timingNeedsWrite) return
        // Hạn và thời lượng thuộc bài, không thuộc từng người nhận. Không ghi đè một lần sửa đồng thời.
        let query = sb().from('assignments').update(patch).eq('id', id).eq('owner_id', teacher.id).is('superseded_at', null)
        query = settings.due_date === null ? query.is('due_date', null) : query.eq('due_date', settings.due_date)
        query = settings.time_limit_minutes === null ? query.is('time_limit_minutes', null) : query.eq('time_limit_minutes', settings.time_limit_minutes)
        requireRows(unwrap(await query.select('id')), 'Bài đã thay đổi hoặc bạn không còn quyền sửa.')
        roster = null
      }
      if (examSchedule && settings) {
        const exam = await examSettings(id)
        const current = exam && { opensAt: settings.opens_at, closesAt: exam.closes_at }
        const publishAt = examSchedule.publishAt || null
        const publishTime = (value?: string | null) => value ? Date.parse(value) : null
        const savedPublish = publishTime(exam?.answers_publish_at)
        const sameTimes = sameExamSchedule(current, examSchedule)
        const newPublish = publishAt !== null && publishTime(publishAt) !== savedPublish
        if (!sameTimes || newPublish) {
          if (!sameExamSchedule(current, examSchedule.previous) || (newPublish && savedPublish !== publishTime(examSchedule.previous?.publishAt))) {
            throw new Error('Lịch đã thay đổi. Hãy mở lại hộp thoại để kiểm tra.')
          }
          if (!sameTimes) checkExamSchedule(examSchedule.opensAt, examSchedule.closesAt)
          if (publishAt) checkExamPublish(examSchedule.closesAt, publishAt)
          if (await myId() !== teacher.id) throw new Error('Phiên giáo viên đã thay đổi.')
          await setExamSchedule(id, examSchedule.opensAt, examSchedule.closesAt, publishAt, sb())
          roster = null
        }
        try {
          await saveTiming()
        } catch (e) {
          throw new Error(`Lịch đã lưu, chưa giao được vì chưa lưu được hạn nộp hoặc thời lượng. ${errMsg(e)}`)
        }
      }
      let addedCount = 0
      let keptGraderCount: number | undefined
      if (kind === 'assignment') {
        try {
          const counts: { added: number; unchanged: number; kept_grader: number } | null = unwrap(await sb().rpc(
            'assign_items_result', { p_kind: kind, p_items: [id], p_students: ids },
          ))
          roster = null
          if (!counts || counts.added + counts.unchanged !== ids.length) {
            throw new Error('Máy chủ chưa xác nhận đủ học sinh nhận. Hãy mở lại hộp thoại để kiểm tra.')
          }
          addedCount = counts.added
          keptGraderCount = counts.kept_grader
        } catch (e) {
          if (examSchedule) throw new Error(`Lịch đã lưu, chưa giao được: ${errMsg(e)}`)
          throw e
        }
      } else {
        const before = new Set((await fetchRecipients(kind, id)).map((r) => r.student_id))
        const added = ids.filter((sid) => !before.has(sid))
        if (added.length) {
          await addRecipients([{ kind, id }], added)
          roster = null
          const confirmed = new Set((await fetchRecipients(kind, id)).map((r) => r.student_id))
          if (ids.some((sid) => !confirmed.has(sid))) throw new Error('Máy chủ chưa xác nhận đủ học sinh nhận. Hãy mở lại hộp thoại để kiểm tra.')
        }
        addedCount = added.length
      }
      const result = { recipientCount: ids.length, addedCount, ...(keptGraderCount === undefined ? {} : { keptGraderCount }) }
      if (!examSchedule && timingNeedsWrite) {
        try {
          await saveTiming()
        } catch (e) {
          return { ...result, settingsError: errMsg(e) }
        }
      }
      return result
    },
    async gradingQueue() {
      const [r, reviews] = await Promise.all([
        rosterRows(),
        // Kiểm quyền trước như rosterRows: mất phiên thì báo đăng nhập lại, không báo lỗi quyền của hàm
        sharedStaff().then(() => sb().rpc('teacher_review_states')).then(unwrap)
          // Quá giờ (57014) thì vẫn mở hàng đợi, chỉ thiếu dấu; lỗi khác vẫn báo
          .then(undefined, (e) => (e?.code === '57014' ? [] : missingExamFallback([])(e))) as Promise<ReviewState[]>,
      ])
      const { students } = toRoster(r.rows, r.groups, r.recs, r.streaks)
      const rows = r.recs.filter((row) => row.grade_access?.canGrade)
      const zeros = rows.filter(maybeBlank)
      const studentIds = [...new Set(zeros.map((row) => row.student_id))]
      const answers = await Promise.all(batches([...new Set(zeros.map((row) => row.assignment_id))]).flatMap((ids) => batches(studentIds)
        .map((some) => readPages((from, to) => sb().from('submission_answers').select('assignment_id, student_id, answer')
          .in('assignment_id', ids).in('student_id', some).order('assignment_id').order('student_id').order('exercise_id').range(from, to)))))
      // teacher_recipient_rows không trả số phút của đề: đọc riêng cho đề có bài đã bấm giờ; lỗi thì chỉ mất phần chặn số phút
      const timed = [...new Set(rows.filter((row) => row.assignment?.is_exam && row.started_at && row.submitted_at).map((row) => row.assignment_id))]
      const limits = await Promise.all(batches(timed).map(async (ids) => unwrap(await sb().from('assignments').select('id, time_limit_minutes').in('id', ids))))
        .then((found) => Object.fromEntries(found.flat().map((a) => [a.id, a.time_limit_minutes])), () => ({}))
      return toGradingQueue(rows, Object.fromEntries(students.map((s) => [s.id, s.className])),
        Object.fromEntries(students.map((s) => [s.id, s.groupId])), blankSubmissions(zeros, answers.flat()), reviews, limits)
    },
    async gradingDetail(id) {
      const { assignmentId, studentId } = parseSubmissionId(id)
      // fetchAssignmentFull tải cả bài (mọi học sinh): nhớ theo bài để chuyển qua lại giữa các em không tải lại
      const full = await (fullCache[assignmentId] ??= fetchAssignmentFull(assignmentId).catch((e: Error) => {
        delete fullCache[assignmentId]
        throw e
      }))
      const rec = full.recipients.find((x: { student_id: string }) => x.student_id === studentId)
      if (!rec) throw new Error('Không thấy bài nộp này (có thể đã bị bỏ giao, hoặc bạn không còn dạy học sinh này).')
      const isExam = !!full.assignment.is_exam
      const answers = full.answersByStudent[studentId] || {}
      const [images, heldRows, scoreRows] = await Promise.all([
        rec.submission_path ? loadSubmissionImages(rec.submission_path) : [],
        readHeldFeedback(assignmentId, studentId, sb()).catch(missingExamFallback([])),
        // null: máy chủ chưa có bảng điểm từng câu
        sb().from('answer_scores').select('exercise_id, score').eq('assignment_id', assignmentId).eq('student_id', studentId)
          .eq('attempt_no', rec.attempt_no ?? 0).then(unwrap).then(undefined, missingExamFallback(null)),
      ])
      const saved = Object.fromEntries((scoreRows ?? []).map((row: { exercise_id: string; score: number }) => [row.exercise_id, row.score]))
      const graded = rec.status === 'checked' && rec.score !== null
      const questions = toGradingQuestions(full.exercises, answers, isExam, full.notesByStudent[studentId] || {}, saved, graded, images.length > 0)
      const answersOpen = heldRows.length
        ? await examAnswersOpen(assignmentId, sb()).catch(missingExamFallback(null))
        : null
      return {
        questions,
        canSaveQuestionScores: scoreRows !== null && questions.some((q) => q.maxScore > 0),
        autoSuggested: suggestedScore(full.exercises, answers, isExam) ?? NaN,
        images: images.map((x: { url: string }) => x.url),
        heldFeedback: heldRows[0]?.feedback || undefined,
        answersOpen,
        loaded: true,
      }
    },
    async saveGrade(id, score, feedback, attemptNo, status, questionScores, notes) {
      if (!await requireStaff()) throw new Error('Không lưu được: cần đăng nhập bằng tài khoản giáo viên hoặc quản trị viên.')
      const { assignmentId, studentId } = parseSubmissionId(id)
      const n = checkScore(score)
      const text = feedback.trim()
      const rec = unwrap(await sb().from('assignment_recipients').select('grade_access, status')
        .eq('assignment_id', assignmentId).eq('student_id', studentId).maybeSingle()) as { grade_access: GradeAccess | null; status: string } | null
      const access = rec?.grade_access
      if (!access?.canGrade) throw new Error(`Không lưu được. ${gradeAccessNote(access, true)}`)
      if (status && rec.status !== status) throw staleGradingStatus()
      if (rec.status !== 'done' && rec.status !== 'checked') throw new Error('Bài chưa nộp hoặc đã được cho nộp lại. Hãy tải lại trang chấm.')
      if (typeof attemptNo !== 'number') throw new Error('Thiếu mã lượt làm bài. Hãy tải lại trang chấm.')
      const changedNotes = notes && (await noteChanges(assignmentId, studentId, notes)).next
      const res = await examSaveGrade(
        {
          assignmentId,
          studentId,
          action: 'grade',
          attemptNo,
          status: status ?? rec.status,
          score: n,
          feedback: text,
          notes: changedNotes && Object.keys(changedNotes).length ? changedNotes : null,
          questionScores,
        },
        sb()
      )
      roster = null
      delete fullCache[assignmentId]
      return { score: Number(res?.score ?? n), feedback: text }
    },
    async reopenSubmission(id, attemptNo, feedback, status) {
      const teacher = await requireTeacher()
      const { assignmentId, studentId } = parseSubmissionId(id)
      const rec = unwrap(await sb().from('assignment_recipients').select('grade_access, status, attempt_no')
        .eq('assignment_id', assignmentId).eq('student_id', studentId).maybeSingle()) as
        { grade_access: GradeAccess | null; status: string; attempt_no: number | null } | null
      if (!rec?.grade_access?.canGrade) throw new Error(`Không mở lại được. ${gradeAccessNote(rec?.grade_access, true)}`)
      if (status && rec.status !== status) throw staleGradingStatus()
      if (rec.status !== 'done' && rec.status !== 'checked') throw new Error('Bài chưa nộp hoặc đã được cho nộp lại. Hãy tải lại danh sách.')
      if (rec.attempt_no !== attemptNo) throw new Error('Lượt này đã đổi. Hãy tải lại danh sách.')
      if (await myId() !== teacher.id) throw new Error('Phiên giáo viên đã thay đổi.')
      const result = await examSaveGrade({ assignmentId, studentId, action: 'reopen', attemptNo, status: status ?? rec.status, feedback: feedback?.trim() ?? null }, sb())
      if (result?.status !== 'todo') throw new Error('Máy chủ chưa xác nhận mở lại bài. Hãy tải lại danh sách.')
      delete fullCache[assignmentId]
      roster = null
    },
    async markReviewed(items) {
      if (!items.length) return
      if (!await requireStaff()) throw new Error('Hãy đăng nhập bằng tài khoản giáo viên để đánh dấu đã xem.')
      await writeSeen('mark_submissions_reviewed', { p_items: items.map(({ id, attemptNo }) => {
        const { assignmentId, studentId } = parseSubmissionId(id)
        return { assignment_id: assignmentId, student_id: studentId, attempt_no: attemptNo }
      }) })
    },
    async newSubmissions() {
      const found = await sb().rpc('new_submissions').then(unwrap).then(undefined, missingExamFallback(null))
      return found && {
        pendingCount: found.pending_count,
        autoCount: found.auto_count,
        seenUpTo: found.seen_up_to,
        items: found.items.map((row: { assignment_id: string; student_id: string; attempt_no: number; student_name: string | null; group_name: string | null; title: string; submitted_at: string; auto_graded: boolean }) => ({
          id: submissionId(row.assignment_id, row.student_id),
          attemptNo: row.attempt_no,
          studentName: row.student_name || 'Học sinh',
          className: classKey(row.group_name),
          examTitle: row.title,
          submittedAtIso: row.submitted_at,
          autoGraded: row.auto_graded,
        })),
      }
    },
    async markSubmissionsSeen(upTo) {
      await writeSeen('mark_submissions_seen', { p_up_to: upTo })
    },
    async reportedQuestions() {
      return loadReportedQuestions(await reportStaff())
    },
    async resolveReports(reportIds, status) {
      if (!reportIds.length) throw new Error(NO_OPEN_REPORTS)
      const staff = await reportStaff()
      if (await myId() !== staff.id) throw new Error(STALE_SESSION)
      const rows = unwrap(await sb().from('question_reports')
        .update({ status, resolved_at: new Date().toISOString() })
        .in('id', reportIds).eq('status', 'open').select('id'))
      requireRows(rows, NO_OPEN_REPORTS)
      reportsChanged()
    },
    async reopenReports(reportIds) {
      if (!reportIds.length) return
      const staff = await reportStaff()
      const db = sb()
      const candidates = await readPages((from, to) => db.from('question_reports')
        .select('id, exercise_id, student_id').in('id', reportIds).neq('status', 'open')
        .order('created_at', { ascending: false }).order('id').range(from, to))
      const seen = new Set<string>()
      let changed = false
      try {
        for (const row of candidates) {
          const pair = `${row.exercise_id}:${row.student_id}`
          if (seen.has(pair)) continue
          seen.add(pair)
          const open = unwrap(await db.from('question_reports').select('id')
            .eq('exercise_id', row.exercise_id).eq('student_id', row.student_id).eq('status', 'open').maybeSingle())
          if (open) continue
          if (await myId() !== staff.id) throw new Error(STALE_SESSION)
          const result = await db.from('question_reports').update({ status: 'open', resolved_at: null })
            .eq('id', row.id).neq('status', 'open').select('id')
          // Học sinh có thể báo lại giữa lúc kiểm tra và mở lại.
          if (result.error?.code === '23505' && result.error.message.includes('question_reports_open_uniq')) continue
          if (unwrap(result)?.length) changed = true
        }
      } finally {
        if (changed) reportsChanged()
      }
    },
    async saveReportedQuestion(original, edit) {
      await saveReportedExercise(await reportStaff(), original, edit)
      delete fullCache[original.assignmentId]
      roster = null
    },
    async editLock(id) {
      await reportStaff()
      return editLock(id)
    },
    async fixQuestion(id, original, edit) {
      await reportStaff()
      const result = await fixExercise(id, original, edit)
      delete fullCache[id]
      roster = null
      return result
    },
    async inbox() {
      // Chưa xem trước (false < true), rồi mới nhất trước
      const feedback = await sb().from('feedback').select('id, user_id, kind, rating, message, page, seen, created_at')
        .order('seen').order('created_at', { ascending: false }).limit(5).then(unwrap).then(undefined, () => null)
      return { openReports: null, feedback }
    },
    async assignmentEditor(id) {
      return loadAssignmentEditor(id, await editorStaff())
    },
    async saveAssignment(original, draft) {
      const staff = await editorStaff()
      const current = await loadAssignmentEditor(draft.id, staff)
      // shortcut: hai máy lưu cách nhau vài mili giây giữa lần đọc này và RPC vẫn đè nhau; cần chặn hẳn thì save_assignment phải nhận mốc bản đang sửa.
      if (JSON.stringify(current.draft) !== JSON.stringify(original.draft)) throw new Error(STALE_ASSIGNMENT)
      const { exercises, ...fields } = checkAssignmentDraft(draft, current)
      // Đọc sát lúc lưu: save_assignment bỏ giao em không có trong student_ids. Chỉ em chính mình giao, như AssignmentEditor.
      const recipients = draft.id ? await readPages((from, to) => sb().from('assignment_recipients').select('student_id, assigned_by, from_course')
        .eq('assignment_id', draft.id).order('student_id').range(from, to)) : []
      const student_ids = recipients.filter((r) => !r.from_course && r.assigned_by?.includes(staff.id)).map((r) => r.student_id)
      const savedId = await sendAssignment(staff, { ...fields, exercises: exercises.map(toExercisePayload), student_ids })
      delete fullCache[draft.id]
      roster = null
      versions = undefined
      return savedId
    },
    async copyAssignment(id) {
      const staff = await editorStaff()
      const row = await readAssignment(id)
      return sendAssignment(staff, {
        id: null, title: `${row.title} (bản sao)`, type: row.type, is_exam: !!row.is_exam, time_limit_minutes: row.time_limit_minutes, due_date: null,
        shuffle: row.shuffle === true,
        // Chủ đề kho khác và bài giảng bản cũ: máy chủ không cho gắn, để trống.
        chapter_id: canEditOwned(row.chapter, staff) ? row.chapter_id : null,
        lesson_id: row.lesson && !row.lesson.superseded_at ? row.lesson_id : null,
        exercises: row.exercises.map((e) => toExercisePayload({ ...reportExercise(e), id: null, max_score: e.max_score })),
        student_ids: [], change_note: null,
      })
    },
  }
}
