// Cài đặt 'mock' của cổng teacherData: dữ liệu mẫu (src/teacher-new/data/mockData.ts) + số liệu Trang chủ trước nằm cứng trong OverviewPage.
import {
  INITIAL_CLASSES,
  INITIAL_GRADING_QUEUE,
  INITIAL_LIBRARY,
  INITIAL_STUDENTS,
  MOCK_PROFILES,
  MOCK_CHAPTERS,
  MOCK_COURSES,
  MOCK_FEEDBACK,
} from '../../teacher-new/data/mockData'
import { defaultPublishAt, laterExamPublishAt, maxScores, parseMaxScores, questionLabels, questionTotal } from '../exam.js'
import { countResults, questionResult } from '../questionResult.js'
import { checkAssignmentTiming, checkExamPublish, checkExamSchedule, EXAM_SCORES_LOCK, questionMaxScores, recipientStates, sameExamSchedule, type AssignOptions } from './assigning'
import { blankDraft, checkAssignmentDraft, STALE_ASSIGNMENT, type AssignmentDraft, type AssignmentEditorData } from './assignmentDraft'
import { mockLibraryTree } from './libraryTree'
import { sampleExam, sampleLesson } from './librarySamples'
import { mockReviewExtras, mockStudyingTopic, sampleNewLesson } from './reviewExtrasMock'
import { NO_OPEN_REPORTS, sameReportedExercise, STALE_QUESTION, validateQuestionEdit } from './reportEditing'
import { cleanClassName, feedbackText, subjectName, type AssignmentTrackingData, type AssignmentTrackingRow, type GradingQuestion, type HomeworkProgress, type LibraryExercise, type LibraryMaterial, type OverviewData, type ReportedQuestion, type ScorePoint, type SharedVersionNotice, type TeacherData, type TeachingSlot } from './index'

// assignmentId = bản hiện hành trong Kho mẫu; còn thông báo thì bài đó ghi "Có học sinh vẫn dùng bản cũ" như bản thật
const VERSION_NOTICES: SharedVersionNotice[] = [
  {
    assignmentId: 'lib4',
    kind: 'assignment',
    sourceId: 'src-assign-phys-02',
    title: 'Đề thi thử THPT Quốc gia số 02 (18–4–6)',
    subject: 'Vật lí 12',
    currentVersion: 1,
    newVersion: 2,
    changeNote: 'Sửa đáp án câu 1, thêm câu điền khuyết, bỏ một câu trả lời ngắn',
    decision: 'pending',
  },
  {
    assignmentId: 'lib10',
    kind: 'lesson',
    sourceId: 'src-lesson-math-cuctri',
    title: 'Cực trị của hàm số bậc ba & Bài toán tham số m',
    subject: 'Toán 12',
    currentVersion: 1,
    newVersion: 2,
    changeNote: 'Thêm Quy tắc 2 và ví dụ tìm tham số m',
    decision: 'pending',
  },
]

const HOMEWORK: HomeworkProgress[] = [
  { id: 'hw-1', className: 'Lớp 8A', assignment: 'BTVN: Phương trình bậc hai & Định lý Vi-ét', dueDate: '18/11/2026', daysLeft: 0, submitted: 36, total: 40, pct: 90, missingCount: 4, isOverdue: false },
  { id: 'hw-2', className: 'Lớp 12A1', assignment: 'Đề thi thử THPT Quốc gia số 02 (18-4-6)', dueDate: '20/11/2026', daysLeft: 2, submitted: 42, total: 44, pct: 95, missingCount: 2, isOverdue: false },
  { id: 'hw-3', className: 'Lớp 8B', assignment: 'BTVN: Áp suất chất lỏng & Tham số m', dueDate: '16/11/2026', daysLeft: -2, submitted: 32, total: 38, pct: 84, missingCount: 6, isOverdue: true },
]

const SLOTS: TeachingSlot[] = [
  { id: 'slot-next', time: '09:15 – 10:00', className: 'Lớp 8B', studentsCount: 38, room: 'Phòng P102', topic: 'Vật lí 8: Áp suất. Áp suất chất lỏng', status: 'upcoming', badge: '⚡ Sắp tới (còn 20p)', badgeClass: 'pill is-mint', actionLabel: 'Bài giảng', actionTab: 'library' },
  { id: 'slot-afternoon', time: '13:30 – 14:15', className: 'Lớp 12A1', studentsCount: 44, room: 'Phòng P301', topic: 'Giao thoa ánh sáng & Luyện đề 18–4–6', status: 'afternoon', badge: '13:30 · Ca chiều', badgeClass: 'pill', actionLabel: 'Đề luyện', actionTab: 'exam-builder' },
  { id: 'slot-past', time: '07:30 – 08:15', className: 'Lớp 8A', studentsCount: 40, room: 'Phòng P201', topic: 'Phương trình bậc hai & Định lý Vi-ét', status: 'done', badge: '✓ Đã dạy', badgeClass: 'pill is-done', actionLabel: 'Sổ điểm', actionTab: 'students' },
]

// Lời giải mẫu, mỗi loại câu một mục; câu không có ở đây là giáo viên chưa nhập
const METHODS: Record<string, string> = {
  'sub1-3': 'Đổi đơn vị: $18\\ \\text{km/h} = 5\\ \\text{m/s}$.\n\nĐộng năng: $W_đ = \\dfrac{1}{2}mv^2 = \\dfrac{1}{2} \\cdot 2 \\cdot 5^2 = 25\\ \\text{J}$.',
  'sub1-4': 'Chuyển vế: $2x = 6 \\Rightarrow x = 3$. Chọn **B**.',
  'sub1-5': 'Hệ số góc $a = -2 < 0$ nên hàm số nghịch biến. Đồ thị cắt trục tung tại $(0; 4)$ và trục hoành tại $(2; 0)$.',
  'sub1-6': 'Hệ số góc: $a = \\dfrac{y_B - y_A}{x_B - x_A} = \\dfrac{0 - 4}{2 - 0} = -2$.',
  'sub2-4': 'Phương trình có nghiệm kép khi $\\Delta\' = 1 - m = 0$, suy ra $m = 1$.',
}

// Kết quả máy chấm ghi sẵn trong bài mẫu (gradingSamples.ts)
const GIVEN_RESULTS = new Map<string, GradingQuestion['result'] | undefined>(INITIAL_GRADING_QUEUE.flatMap((entry) => entry.questions.map((q) => [`${entry.id}-${q.no}`, q.result] as const)))

/** Bài mẫu không ghi sẵn kết quả thì chỉ có chữ và isCorrect; câu sai mà vẫn có điểm là đúng một phần. */
const sampleResult = (q: Pick<GradingQuestion, 'exerciseId' | 'studentAnswer' | 'correctAnswer' | 'isCorrect' | 'maxScore' | 'autoScore'>, teacherScore: number | null) => {
  const given = GIVEN_RESULTS.get(q.exerciseId)
  if (given && teacherScore === null) return given
  const score = teacherScore ?? (q.isCorrect === false ? q.autoScore : null)
  return questionResult({ kind: 'short' }, { answer: { text: given === 'blank' ? '' : q.studentAnswer }, is_correct: q.isCorrect }, q.correctAnswer, score === null ? null : { score, maxScore: q.maxScore }, false)
}

const reviewCountOf = (questions: GradingQuestion[]) => countResults(questions.map((q) => q.result)).review

// Vài bài cũ cho một em để vẽ được đường tiến bộ (có điểm 0); các em còn lại chỉ có bài đã chấm trong hàng đợi, hoặc chưa có gì
const EARLIER_SCORES: Record<string, ScorePoint[]> = {
  HS0001: [0, 6.5, 7, 8.25, 8].map((score, i) => ({
    assignmentId: `mau-cu-${i + 1}`, title: `Bài tự luyện số ${i + 1}`, kind: 'Bài tự luyện về nhà',
    submittedAt: `2025-12-${String(i * 5 + 3).padStart(2, '0')}T20:00:00+07:00`, score,
  })),
}

export function mockTeacherData(): TeacherData {
  const bySubject = <T extends { subject?: string }>(item: T): T => ({ ...item, subject: subjectName(item.subject) })
  const labels = questionLabels(sampleExam.filter((e) => e.kind !== 'essay'), true)
  const reported: ReportedQuestion[] = sampleExam.map((exercise, index) => {
    const locked = exercise.kind === 'essay'
    const math = exercise.kind === 'true_false'
    const status = exercise.kind === 'true_false' ? 'fixed' : exercise.kind === 'fill_blank' ? 'dismissed' : 'open'
    return {
      assignmentId: locked ? 'bao-loi-kho-chung' : math ? 'bao-loi-ham-so' : 'bao-loi-nhiet-hoc',
      assignmentTitle: locked ? 'Bài tổng hợp Vật lí' : math ? 'Đề luyện Hàm số bậc nhất' : 'Đề luyện Nhiệt học',
      subject: math ? 'Toán' : 'Vật lý', grade: math ? 8 : 12, isExam: !locked, questionNo: labels[exercise.id] ?? '1',
      // bài Kho chung mẫu chưa xếp vào khóa, chương nào
      courseTitle: locked ? null : math ? 'Toán 8 cơ bản' : 'Vật lí 12 cơ bản',
      section: locked ? null : math ? 'Chương 3: Hàm số' : 'Chương 1: Vật lí nhiệt',
      topic: locked ? null : math ? 'Hàm số bậc nhất' : 'Nhiệt học',
      exercise: { options: null, correct: null, answer_md: '', method_md: '', ...structuredClone(exercise) },
      canEdit: !locked, lockReason: locked ? 'Chỉ quản trị viên sửa được bài trong Kho chung.' : null,
      submittedCount: locked ? 0 : 24,
      reports: [{
        id: `bao-loi-${index + 1}`, studentId: 'HS0001', studentName: 'Nguyễn Hoàng Minh Anh Phương Thảo',
        note: 'Thầy kiểm tra lại nội dung câu này giúp em với ạ.', status,
        createdAt: '2026-11-16T07:30:00.000Z', resolvedAt: status === 'open' ? null : '2026-11-17T08:00:00.000Z',
      }],
    }
  })
  const openReportRows = () => reported.flatMap((question) => {
    const report = question.reports.find((r) => r.status === 'open')
    return report ? [{
      id: report.id, exercise_id: question.exercise.id, student_id: report.studentId,
      note: report.note, status: report.status, created_at: report.createdAt,
    }] : []
  })
  const recipients = new Map<string, Set<string>>()
  const timings = new Map<string, { dueDate: string; timeLimit: string }>()
  const students = INITIAL_STUDENTS.map((s, i) => ({
    ...s,
    assignments: s.assignments.map(bySubject),
    studyingTopic: mockStudyingTopic(i, MOCK_CHAPTERS),
    groupId: INITIAL_CLASSES.find((g) => g.name.replace(/^Lớp /, '') === s.className)?.id ?? null,
  }))
  const studentById = new Map(students.map((student) => [student.id, student]))
  let classes = INITIAL_CLASSES.map((c) => ({ ...c }))
  const newCode = () => Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, '0')
  function findClass(id: string) {
    const found = classes.find((c) => c.id === id)
    if (!found) throw new Error('Không tìm thấy nhóm của bạn hoặc bạn không có quyền sửa.')
    return found
  }
  function findStudent(id: string) {
    const found = studentById.get(id)
    if (!found) throw new Error('Học sinh này không còn trong danh sách của bạn hoặc bạn không có quyền sửa.')
    return found
  }
  function freeName(name: string, ownId?: string) {
    if (classes.some((c) => c.id !== ownId && c.name.toLowerCase() === name.toLowerCase())) throw new Error(`Bạn đã có nhóm tên "${name}"`)
    return name
  }
  let materials: LibraryMaterial[] = INITIAL_LIBRARY.map((m) => {
    const item = { ...bySubject(m), createdAt: `${m.updatedAt.split('/').reverse().join('-')}T08:00:00+07:00` }
    const notice = VERSION_NOTICES.find((n) => n.assignmentId === m.id)
    return notice ? { ...item, version: notice.newVersion, hasNewerVersion: false } : item
  })
  const materialById = new Map(materials.map((item) => [item.id, item]))
  let courses = MOCK_COURSES.map(bySubject)
  let chapters = MOCK_CHAPTERS.map(bySubject)
  const { view, ...treeActions } = mockLibraryTree({
    me: 'teacher-duyanh',
    get courses() { return courses },
    set courses(next) { courses = next },
    get chapters() { return chapters },
    set chapters(next) { chapters = next },
    get materials() { return materials },
    set materials(next) {
      materials = next
      materialById.clear()
      for (const item of next) materialById.set(item.id, item)
    },
    recipients,
    hasStudent: (id) => studentById.has(id),
    submitted: (id) => tracking.get(id)?.rows.filter((row) => row.status === 'done' || row.status === 'checked').map((row) => row.studentId) ?? [],
  })
  const closesAt = new Date(Date.now() + 60 * 60_000).toISOString()
  const sampleSchedule = { opensAt: null, closesAt, publishAt: null, answersOpen: false, canEdit: true }
  const tracking = new Map<string, AssignmentTrackingData>()
  function assignmentTiming(id: string): AssignOptions['timing'] {
    const material = materialById.get(id)
    return {
      ...(timings.get(id) ?? { dueDate: '', timeLimit: '' }),
      editable: !material || material.ownerId === 'teacher-duyanh',
      isExam: Boolean(tracking.get(id)?.exam || material?.type === 'Đề thi thử THPT' || material?.type === 'Bài kiểm tra 15 phút / 1 tiết'),
    }
  }
  // Mẫu: bài chưa sửa dùng chung 5 câu của lib4; sửa trong trình soạn hay sửa một câu thì bài đó có bộ câu riêng
  const drafts = new Map<string, { lessonId: string | null; shuffle: boolean; exercises: LibraryExercise[] }>()
  const levels = new Map<string, Record<string, number> | null>()
  const questionsOf = (id: string): LibraryExercise[] => drafts.get(id)?.exercises ?? sampleExam
  const exercisesOf = (id: string) => questionsOf(id).map((e) => ({ ...e, max_score: levels.get(id)?.[e.id] ?? null }))
  const workedCount = (id: string) => tracking.get(id)?.rows.filter((row) => row.started || row.attemptNo || ['done', 'checked'].includes(row.status)).length ?? 0
  const lockReasonOf = (id: string) => workedCount(id) ? `Đã có ${workedCount(id)} em bắt đầu làm nên đề đã khóa.` : null
  function maxScoreLock(id: string) {
    const timing = assignmentTiming(id)!
    if (timing.isExam) return EXAM_SCORES_LOCK
    if (!timing.editable) return 'Bài trong Kho chung: chỉ quản trị viên đổi được điểm tối đa từng câu.'
    return workedCount(id) ? 'Đã có em bắt đầu làm nên không đổi được điểm tối đa từng câu.' : null
  }
  function draftOf(id: string): AssignmentDraft {
    const item = materialById.get(id)
    if (!item || item.type === 'Bài giảng') throw new Error('Không tìm thấy bài tập hoặc bạn không có quyền đọc bài này.')
    const isExam = item.type === 'Đề thi thử THPT'
    const { dueDate, timeLimit } = assignmentTiming(id)
    return {
      id, title: item.title, type: item.type === 'Bài kiểm tra 15 phút / 1 tiết' ? 'classwork' : 'homework', isExam,
      shuffle: drafts.get(id)?.shuffle ?? false,
      timeLimit: isExam ? timeLimit : '', dueDate, lessonId: drafts.get(id)?.lessonId ?? null, chapterId: item.chapterId ?? null, changeNote: '',
      questions: structuredClone(exercisesOf(id)).map(({ id: exerciseId, kind, question_md, options, correct, answer_md, method_md, max_score }) => ({
        id: exerciseId, kind, question_md, options: options ?? null, correct: correct ?? null,
        answer_md: answer_md ?? '', method_md: method_md ?? '', maxScore: max_score,
      })),
    }
  }
  function editorOf(id: string | null): AssignmentEditorData {
    if (!id) return { draft: blankDraft(), needsChangeNote: false, lockReason: null, maxScoreLock: null }
    const draft = draftOf(id)
    if (!assignmentTiming(id).editable) throw new Error('Bạn không có quyền sửa bài này. Hãy tạo bản sao vào Kho của mình rồi sửa.')
    return { draft, needsChangeNote: false, maxScoreLock: draft.isExam ? null : maxScoreLock(id), lockReason: lockReasonOf(id) }
  }
  let created = 0
  function storeDraft(p: ReturnType<typeof checkAssignmentDraft>): string {
    const id = p.id ?? `mau-bai-${++created}`
    const old = materialById.get(id)
    const chapter = chapters.find((c) => c.id === p.chapter_id)
    const place = old && (old.chapterId ?? null) === p.chapter_id ? {} : {
      grade: chapter?.grade ? `Lớp ${chapter.grade}` : 'Chưa rõ lớp', subject: subjectName(chapter?.subject) ?? 'Chưa rõ môn',
      chapter: chapter?.section ?? 'Chưa xếp chủ đề', section: chapter?.section ?? 'Chưa xếp chủ đề', topic: chapter?.title,
      chapterId: chapter?.id ?? null, courseId: chapter?.course_id ?? null,
    }
    const type = p.is_exam ? 'Đề thi thử THPT' : p.type === 'classwork' ? 'Bài kiểm tra 15 phút / 1 tiết' : 'Bài tự luyện về nhà'
    const exercises = p.exercises.map((e) => ({ ...structuredClone(e), id: e.id ?? `mau-cau-${++created}` }))
    const item: LibraryMaterial = {
      ...old, id, title: p.title, type, source: 'Bài tự soạn', ownerId: 'teacher-duyanh', version: old?.version ?? 1, questionCount: exercises.length, ...place,
      updatedAt: old?.updatedAt ?? new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }),
      createdAt: old?.createdAt ?? new Date().toISOString(),
      summary: `Bài tập ${exercises.length} câu.`,
    }
    materials = old ? materials.map((m) => m.id === id ? item : m) : [item, ...materials]
    materialById.set(id, item)
    if (exercises.some((e) => 'max_score' in e)) {
      levels.set(id, exercises.some((e) => e.max_score != null) ? Object.fromEntries(exercises.map((e) => [e.id, e.max_score!])) : null)
    }
    drafts.set(id, { lessonId: p.lesson_id, shuffle: p.shuffle, exercises: exercises.map(({ max_score: _, ...e }) => e) })
    timings.set(id, { dueDate: p.due_date ?? '', timeLimit: p.time_limit_minutes == null ? '' : String(p.time_limit_minutes) })
    const data = tracking.get(id)
    if (data) Object.assign(data, { title: p.title, dueDate: p.due_date ?? '' })
    return id
  }
  const blank = INITIAL_GRADING_QUEUE.find((entry) => entry.id === 'sub6')!
  const grading = [...INITIAL_GRADING_QUEUE, {
    ...blank, id: 'sub8', autoGraded: true, studentId: 'HS0005', studentName: studentById.get('HS0005')!.name, className: studentById.get('HS0005')!.className,
    submittedAt: '15/01 21:30', score: 0, autoSuggested: 0, feedback: '',
    questions: blank.questions.map((q) => ({ ...q, studentAnswer: '', score: 0, isCorrect: false, teacherNote: '', imageUrl: undefined })),
  }].map((entry) => ({
    ...entry,
    commonExam: entry.commonExam ?? entry.id !== 'sub2',
    dueDate: entry.id === 'sub2' ? '14/01/2026' : '', isLate: entry.id === 'sub2', isBlank: entry.id === 'sub8',
    examId: entry.examId ?? `mock-exam-${INITIAL_GRADING_QUEUE.findIndex((item) => item.examTitle === entry.examTitle)}`,
    attemptNumber: entry.attemptNumber ?? 1,
    submittedAtIso: entry.submittedAt.replace(/(\d\d)\/(\d\d) (.+)/, '2026-$2-$1T$3:00+07:00'),
    questions: entry.questions.map((q): GradingQuestion => {
      const exerciseId = `${entry.id}-${q.no}`
      const autoScore = (q.result ? q.result === 'review' : q.isCorrect === null) ? null : q.score
      const teacherScore = entry.status === 'graded' && !entry.autoGraded ? q.score : null
      return {
        ...q, part: q.part ?? null, partNo: q.partNo ?? q.no, exerciseId, autoScore, teacherScore,
        methodMd: q.methodMd ?? METHODS[exerciseId] ?? '', result: sampleResult({ ...q, exerciseId, autoScore }, teacherScore),
        needsReview: entry.status === 'pending' && autoScore === null, items: q.items ?? null,
      }
    }),
  })).map((entry) => ({
    ...entry,
    autoGraded: !!entry.autoGraded,
    reviewedAt: entry.status === 'pending' || entry.autoGraded ? entry.reviewedAt ?? null : entry.submittedAtIso,
    reviewCount: reviewCountOf(entry.questions),
  })).sort((a, b) => Date.parse(b.submittedAtIso) - Date.parse(a.submittedAtIso))
  let queue = grading
  let seenAt = '2026-01-15T20:30:00+07:00'
  // Tính lúc đọc để bài vừa chấm thử hiện ngay
  function withProgress(student: typeof students[number]) {
    const graded = queue.filter((row) => row.studentId === student.id && row.status === 'graded' && row.score !== null)
      .map((row) => ({ row, at: row.submittedAtIso }))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    const noted = [...graded].reverse().find(({ row }) => feedbackText(row.feedback))
    return {
      ...student,
      scoreHistory: [...(EARLIER_SCORES[student.id] ?? []), ...graded.map(({ row, at }) => ({
        assignmentId: row.examId, title: row.examTitle, kind: row.kind, submittedAt: at, score: row.score!,
      }))],
      latestFeedback: noted ? {
        submissionId: noted.row.id, title: noted.row.examTitle, text: feedbackText(noted.row.feedback),
        score: noted.row.score, submittedAt: noted.at,
      } : null,
    }
  }
  // Đổi lớp của một em ở mọi chỗ mẫu đang chép sẵn tên lớp
  function place(student: typeof students[number], groupId: string | null) {
    const groupName = classes.find((c) => c.id === groupId)?.name ?? 'Chưa xếp nhóm'
    const className = groupName.replace(/^Lớp /, '')
    Object.assign(student, { groupId, className, groups: [className] })
    for (const data of tracking.values()) {
      for (const row of data.rows) if (row.studentId === student.id) Object.assign(row, { groupId, groupName })
    }
    queue = queue.map((item) => item.studentId === student.id ? { ...item, className } : item)
  }
  function trackingFor(id: string, title: string, common = false) {
    let data = tracking.get(id)
    if (!data) {
      data = { title, dueDate: '', rows: [], exam: common ? { ...sampleSchedule } : undefined }
      tracking.set(id, data)
    }
    return data
  }
  function newRow(student: typeof students[number]): AssignmentTrackingRow {
    return {
      studentId: student.id, name: student.name, groupId: student.groupId, groupName: student.className,
      status: 'todo', started: false, submittedAt: null, score: null, attemptNo: 0,
      canGrade: true, fromCourse: false, inMyProgress: true, assigners: ['Thầy Duy Anh'],
    }
  }
  for (const entry of grading) {
    const student = studentById.get(entry.studentId)
    if (!student) continue
    const data = trackingFor(entry.examId, entry.examTitle, entry.commonExam)
    data.rows.push({
      ...newRow(student), status: entry.status === 'graded' ? 'checked' : 'done', score: entry.score,
      attemptNo: entry.attemptNumber, canReopen: true, canExtend: entry.commonExam, deadline: entry.commonExam ? closesAt : undefined,
      started: true, startedAt: new Date(Date.now() - entry.durationMinutes * 60_000).toISOString(),
      submittedAt: new Date().toISOString(),
    })
  }
  // Bài Kho chung giáo viên khác đã giao: một em đã làm, một em chưa
  trackingFor('lib9', materialById.get('lib9')!.title).rows.push(
    { ...newRow(students[0]), assigners: ['Cô Mai Lan'], started: true, status: 'done', attemptNo: 1, canGrade: false },
    { ...newRow(students[1]), assigners: ['Cô Mai Lan'], canGrade: false },
  )
  const homework = HOMEWORK.map((item) => {
    const members = students.filter((s) => INITIAL_CLASSES.find((g) => g.id === s.groupId)?.name === item.className)
    const submitted = Math.max(0, Math.min(members.length - 1, Math.round(members.length * item.pct / 100)))
    const rows = members.map((s, i): AssignmentTrackingRow => ({
      studentId: s.id, name: s.name, groupId: s.groupId, groupName: item.className,
      status: i < submitted ? 'done' : item.isOverdue ? 'overdue' : 'todo',
      started: false, submittedAt: null, score: null, assigners: ['Thầy Duy Anh'],
      canGrade: true, fromCourse: false, inMyProgress: true,
    }))
    const common = item.id === 'hw-2'
    tracking.set(item.id, {
      title: item.assignment, dueDate: item.dueDate, exam: common ? { ...sampleSchedule } : undefined,
      rows: rows.map((row) => ({
        ...row, canExtend: common, deadline: common ? closesAt : undefined,
        canReopen: row.status === 'done', attemptNo: row.status === 'done' ? 1 : 0,
      })),
    })
    return { ...item, submitted, total: rows.length, missingCount: rows.length - submitted,
      pct: rows.length ? Math.round(submitted / rows.length * 100) : 0 }
  }).filter((item) => item.total > 0)
  const avg = homework.length ? Math.round(homework.reduce((sum, item) => sum + item.pct, 0) / homework.length) : null
  const overview: OverviewData = {
    todayLabel: 'Thứ Hai, 18/01/2026',
    slotsToday: SLOTS,
    slotsFooter: 'Tổng cộng: 3 ca · Ca kế tiếp: 09:15 tại Phòng P102',
    pendingCount: 0,
    questionReports: null,
    reporterNames: Object.fromEntries(reported.flatMap((q) => q.reports.map((r) => [r.studentId, r.studentName]))),
    versionNotices: null,
    homework,
    homeworkFooter: avg === null ? '' : `Tỷ lệ nộp bài trung bình: ${avg}%`,
  }
  const notices = structuredClone(VERSION_NOTICES)
  const feedback = structuredClone(MOCK_FEEDBACK)
  let linkedGoogle: string | null = null
  return {
    mode: 'mock',
    ...mockReviewExtras({ notices, feedback, queue: () => queue, nameOf: (id) => studentById.get(id)?.name }),
    ...treeActions,
    me: async () => ({ id: 'teacher-duyanh', name: 'Thầy Duy Anh', role: 'teacher' }),
    googleLink: async () => ({ enabled: true, account: 'duyanh@truong.edu.vn', email: linkedGoogle, openOutside: null, returned: null }),
    linkGoogle: async () => { linkedGoogle = 'thay.duyanh@gmail.com' },
    overview: async () => ({
      ...overview, pendingCount: queue.filter((row) => row.status === 'pending').length, questionReports: openReportRows(),
    }),
    versionNotices: async () => structuredClone(notices),
    roster: async () => ({ students: students.map(withProgress), classes: classes.map((c) => ({ ...c })) }),
    createClass: async (name, note) => {
      const cls = {
        id: `mau-lop-${++created}`, name: freeName(cleanClassName(name)), grade: '', schedule: '', inviteCode: newCode(),
        studentCount: 0, avgScore: NaN, completionRate: NaN, pendingCount: 0, overdueCount: 0, note: note?.trim() || undefined,
      }
      classes.push(cls)
      return { id: cls.id, code: cls.inviteCode }
    },
    updateClass: async (id, { name, note }) => {
      const cleaned = name === undefined ? undefined : cleanClassName(name)
      const cls = findClass(id)
      if (cleaned !== undefined) {
        cls.name = freeName(cleaned, id)
        for (const student of students) if (student.groupId === id) place(student, id)
      }
      if (note !== undefined) cls.note = note.trim() || undefined
    },
    deleteClass: async (id) => {
      findClass(id)
      classes = classes.filter((c) => c.id !== id)
      for (const student of students) if (student.groupId === id) place(student, null)
    },
    newClassCode: async (id) => (findClass(id).inviteCode = newCode()),
    moveStudent: async (studentId, classId) => {
      const student = findStudent(studentId)
      const next = classId === null ? null : findClass(classId)
      const old = classes.find((c) => c.id === student.groupId)
      if (old) old.studentCount--
      if (next) next.studentCount++
      place(student, classId)
    },
    removeStudent: async (studentId) => {
      const student = findStudent(studentId)
      const old = classes.find((c) => c.id === student.groupId)
      if (old) old.studentCount--
      students.splice(students.indexOf(student), 1)
      studentById.delete(studentId)
      for (const data of tracking.values()) data.rows = data.rows.filter((row) => row.studentId !== studentId)
      for (const ids of recipients.values()) ids.delete(studentId)
      queue = queue.filter((item) => item.studentId !== studentId)
    },
    assignmentTracking: async (id) => {
      const data = tracking.get(id) ?? (materialById.has(id) ? trackingFor(id, materialById.get(id)!.title) : null)
      if (!data) return null
      const { exam } = data
      const extensions = data.rows.filter((row) => row.status === 'todo').map((row) => row.extendedUntil)
      const latest = Math.max(0, ...extensions.map((at) => (at ? Date.parse(at) : 0)))
      const effective = exam && (exam.publishAt
        ? laterExamPublishAt(exam.closesAt, exam.publishAt, 0, latest) ?? Date.parse(exam.publishAt) : defaultPublishAt(exam.closesAt, extensions)!)
      return {
        ...data, rows: data.rows.map((row) => ({ ...row })),
        exam: exam && { ...exam, effectivePublishAt: new Date(effective!).toISOString() },
      }
    },
    extendExam: async (id, studentId, minutes, reason) => {
      const data = tracking.get(id)
      const row = data?.rows.find((student) => student.studentId === studentId)
      if (!data?.exam || !row?.canExtend || !row.canGrade || data.exam.answersOpen) throw new Error('Chỉ gia hạn được cho học sinh trong bài Kiểm tra chung trước giờ công bố.')
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) throw new Error('Số phút gia hạn phải từ 1 đến 600.')
      if (reason.trim().length < 3 || reason.trim().length > 500) throw new Error('Hãy ghi lý do từ 3 đến 500 ký tự.')
      row.deadline = new Date(Math.max(Date.parse(row.deadline ?? data.exam.closesAt), Date.now()) + minutes * 60_000).toISOString()
      row.extendedUntil = row.deadline
      row.extensionCount = (row.extensionCount ?? 0) + 1
    },
    setExamPublishTime: async (id, publishAt, expectedPublishAt) => {
      const exam = tracking.get(id)?.exam
      if (!exam) throw new Error('Bài này chưa có lịch Kiểm tra chung.')
      if (exam.publishAt !== expectedPublishAt) throw new Error('Giờ công bố đã thay đổi. Hãy tải lại danh sách.')
      if (!Number.isFinite(Date.parse(publishAt))) throw new Error('Giờ công bố đáp án không hợp lệ.')
      exam.publishAt = publishAt
    },
    library: async () => {
      const data = view()
      const stale = new Set(notices.map((n) => n.assignmentId))
      return { ...data, materials: data.materials.map((m) => stale.has(m.id) ? { ...m, hasOlderRecipients: true } : m) }
    },
    async libraryDetail(kind, id) {
      const item = materialById.get(id)
      if (!item || (item.type === 'Bài giảng') !== (kind === 'lesson')) return null
      const meta = { title: item.title, version: item.version ?? 1, oldVersion: !!item.hasNewerVersion, canEdit: assignmentTiming(id)!.editable }
      if (kind === 'lesson') return { ...meta, kind, content_md: id === 'lib1' ? sampleLesson : id === 'lib10' ? sampleNewLesson : '', created_at: item.updatedAt.split('/').reverse().join('-') }
      const isExam = item.type === 'Đề thi thử THPT'
      const exercises = exercisesOf(id)
      const max = maxScores(exercises, isExam)
      return { ...meta, kind, isExam, exercises: exercises.map(({ max_score: _, ...e }, i) => ({ ...e, maxScore: max[i] })) }
    },
    gradingQueue: async () => queue,
    gradingDetail: async (id) => ({ canSaveQuestionScores: true, questions: queue.find((item) => item.id === id)?.questions ?? [] }),
    // Mô phỏng: không gửi gì đi đâu
    saveGrade: async (id, score, feedback, _attemptNo, _status, questionScores, notes) => {
      const entry = queue.find((item) => item.id === id)
      if (entry && questionScores) {
        const missing = entry.questions.find((q) => !Number.isFinite(questionScores[q.exerciseId]))
        if (missing) throw new Error(`Câu ${missing.no} chưa có điểm.`)
        const total = questionTotal(entry.questions.map((q) => ({ score: questionScores[q.exerciseId], maxScore: q.maxScore })), false)
        if (total !== score) throw new Error('Tổng điểm không khớp điểm từng câu. Hãy tải lại trang chấm.')
      }
      const row = tracking.get(entry?.examId ?? '')?.rows.find((student) => student.studentId === entry?.studentId)
      if (row) Object.assign(row, { status: 'checked', score })
      queue = queue.map((item) => {
        if (item.id !== id) return item
        const questions = item.questions.map((q) => {
          const teacherScore = questionScores ? questionScores[q.exerciseId] : score === item.score ? q.teacherScore : null
          return { ...q, teacherScore, result: sampleResult(q, teacherScore), score: teacherScore ?? q.autoScore ?? 0, needsReview: false, teacherNote: notes?.[q.exerciseId]?.trim() ?? q.teacherNote }
        })
        return { ...item, status: 'graded', score, feedback, questions, autoGraded: false, reviewedAt: new Date().toISOString(), reviewCount: reviewCountOf(questions) }
      })
      return { score, feedback }
    },
    reopenSubmission: async (id, attemptNo, feedback, status) => {
      const entry = queue.find((item) => item.id === id)
      const [assignmentId, studentId] = entry ? [entry.examId, entry.studentId] : id.split(':')
      const data = tracking.get(assignmentId)
      const row = data?.rows.find((student) => student.studentId === studentId)
      if (!row?.canReopen || !row.canGrade || data?.exam?.answersOpen || row.attemptNo !== attemptNo || (status && row.status !== status)) {
        throw new Error('Lượt này đã đổi. Hãy tải lại danh sách.')
      }
      Object.assign(row, {
        status: 'todo', score: null, started: false, startedAt: null, submittedAt: null, canReopen: false,
        deadline: row.extendedUntil ?? data?.exam?.closesAt,
        heldFeedback: Boolean(data?.exam && (feedback ?? entry?.feedback)?.trim()),
      })
      queue = queue.filter((item) => item.id !== id && !(item.examId === assignmentId && item.studentId === studentId))
    },
    markReviewed: async (items) => {
      if (items.some(({ id, attemptNo }) => queue.find((item) => item.id === id)?.attemptNumber !== attemptNo)) throw new Error('Lượt này đã đổi, hãy tải lại trang chấm.')
      const ids = new Set(items.map(({ id }) => id))
      queue = queue.map((item) => ids.has(item.id) ? { ...item, reviewedAt: item.reviewedAt ?? new Date().toISOString() } : item)
    },
    newSubmissions: async () => {
      const fresh = queue.filter((item) => Date.parse(item.submittedAtIso) > Date.parse(seenAt) && (item.status === 'pending' || (item.autoGraded && !item.reviewedAt)))
      const pendingCount = fresh.filter((item) => item.status === 'pending').length
      return {
        pendingCount, autoCount: fresh.length - pendingCount, seenUpTo: new Date().toISOString(),
        items: fresh.slice(0, 20).map(({ id, attemptNumber, studentName, className, examTitle, submittedAtIso, autoGraded }) => (
          { id, attemptNo: attemptNumber, studentName, className, examTitle, submittedAtIso, autoGraded }
        )),
      }
    },
    markSubmissionsSeen: async (upTo) => {
      if (!(Date.parse(upTo) <= Date.now())) throw new Error('Mốc đã xem không hợp lệ. Hãy tải lại trang.')
      if (Date.parse(upTo) > Date.parse(seenAt)) seenAt = upTo
    },
    assignOptions: async (kind, id) => ({
      groups: classes.map(({ id, name }) => ({ id, name })),
      students: students.map((s) => ({
        id: s.id,
        name: s.name,
        groupId: s.groupId,
        grade: MOCK_PROFILES.find((profile) => profile.id === s.id)?.grade ?? null,
      })),
      recipients: [...(recipients.get(`${kind}:${id}`) || [])],
      recipientStates: kind === 'assignment' ? recipientStates(students.map((s) => s.id), (tracking.get(id)?.rows ?? []).map((row) => ({
        student_id: row.studentId, assigned_by: row.assigners, from_course: row.fromCourse, attempt_no: row.attemptNo ?? 0,
        status: row.status === 'overdue' ? 'todo' : row.status, started_at: row.started ? row.startedAt ?? 'started' : null,
      })), 'Thầy Duy Anh', Boolean(tracking.get(id)?.exam)) : null,
      timing: kind === 'assignment' ? assignmentTiming(id) : null,
      examSchedule: kind === 'assignment' ? tracking.get(id)?.exam ?? null : null,
      questions: kind === 'assignment' ? questionMaxScores(exercisesOf(id), assignmentTiming(id)!.isExam) : null,
    }),
    questionMaxScores: async (id) => {
      const { isExam } = assignmentTiming(id)!
      return { questions: questionMaxScores(exercisesOf(id), isExam), custom: !isExam && !!levels.get(id), lockReason: maxScoreLock(id) }
    },
    saveQuestionMaxScores: async (id, scores) => {
      const lock = maxScoreLock(id)
      if (lock) throw new Error(lock)
      if (scores) {
        const { error } = parseMaxScores(exercisesOf(id).map((e) => String(scores[e.id] ?? '')))
        if (error || !Object.keys(scores).length) throw new Error(error ?? 'Câu 1 chưa có điểm.')
      }
      levels.set(id, scores)
    },
    assignRecipients: async ({ kind, id, studentIds, timing, examSchedule }) => {
      const key = `${kind}:${id}`
      const have = recipients.get(key) ?? new Set<string>()
      const before = have.size
      const selected = new Set(studentIds)
      if (!selected.size || [...selected].some((sid) => !studentById.has(sid))) throw new Error('Hãy chọn ít nhất một học sinh trong danh sách.')
      if (timing || examSchedule) {
        const currentTiming = kind === 'assignment' ? assignmentTiming(id) : null
        if (!currentTiming?.editable) throw new Error('Bạn không có quyền đặt lịch cho bài này.')
        if (timing) checkAssignmentTiming(timing, currentTiming.isExam)
        const data = trackingFor(id, materialById.get(id)?.title ?? id)
        const publishAt = examSchedule?.publishAt || null
        const newPublish = publishAt !== null && publishAt !== data.exam?.publishAt
        const sameTimes = sameExamSchedule(examSchedule, data.exam ?? null)
        if (examSchedule && (!sameTimes || newPublish)) {
          if (!sameExamSchedule(data.exam ?? null, examSchedule.previous) || (newPublish && (data.exam?.publishAt ?? null) !== (examSchedule.previous?.publishAt ?? null))) throw new Error('Lịch đã thay đổi. Hãy mở lại hộp thoại để kiểm tra.')
          if (!sameTimes) checkExamSchedule(examSchedule.opensAt, examSchedule.closesAt)
          if (publishAt) checkExamPublish(examSchedule.closesAt, publishAt)
          data.exam = {
            ...sampleSchedule, ...data.exam, opensAt: examSchedule.opensAt, closesAt: examSchedule.closesAt,
            publishAt: publishAt ?? data.exam?.publishAt ?? null,
          }
          for (const row of data.rows) {
            row.deadline = row.extendedUntil ?? data.exam.closesAt
            row.canExtend = true
          }
        }
        if (timing) {
          timings.set(id, { dueDate: timing.dueDate, timeLimit: timing.timeLimit })
          data.dueDate = timing.dueDate
        }
      }
      selected.forEach((sid) => have.add(sid))
      recipients.set(key, have)
      let keptGraderCount = 0
      const assignments = kind === 'assignment' ? [{ id, title: materialById.get(id)?.title ?? id }]
        : kind === 'course' ? INITIAL_LIBRARY.filter((item) => item.courseId === id && item.type !== 'Bài giảng' && !item.hidden) : []
      for (const assignment of assignments) {
        const data = trackingFor(assignment.id, assignment.title)
        for (const sid of selected) {
          const existing = data.rows.find((row) => row.studentId === sid)
          if (existing && kind === 'assignment') {
            if (existing.assigners.length && !existing.assigners.includes('Thầy Duy Anh')) {
              if (existing.started || existing.attemptNo) {
                keptGraderCount++
                continue
              }
              Object.assign(existing, { canGrade: true, assigners: [...existing.assigners, 'Thầy Duy Anh'] })
            }
            existing.fromCourse = false
          }
          if (!existing) data.rows.push({
            ...newRow(studentById.get(sid)!), fromCourse: kind === 'course',
            canExtend: Boolean(data.exam), deadline: data.exam?.closesAt,
          })
        }
      }
      return { recipientCount: selected.size, addedCount: have.size - before, ...(keptGraderCount && { keptGraderCount }) }
    },
    reportedQuestions: async () => structuredClone(reported),
    resolveReports: async (reportIds, status) => {
      const ids = new Set(reportIds)
      const matching = reported.flatMap((q) => q.reports).filter((r) => r.status === 'open' && ids.has(r.id))
      if (!matching.length) throw new Error(NO_OPEN_REPORTS)
      const resolvedAt = new Date().toISOString()
      for (const report of matching) Object.assign(report, { status, resolvedAt })
    },
    reopenReports: async (reportIds) => {
      const ids = new Set(reportIds)
      for (const question of reported) {
        const opened = new Set(question.reports.filter((r) => r.status === 'open').map((r) => r.studentId))
        const closed = question.reports.filter((r) => r.status !== 'open' && ids.has(r.id))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
        for (const report of closed) {
          if (opened.has(report.studentId)) continue
          Object.assign(report, { status: 'open', resolvedAt: null })
          opened.add(report.studentId)
        }
      }
    },
    saveReportedQuestion: async (original, edit) => {
      const question = reported.find((q) => q.assignmentId === original.assignmentId && q.exercise.id === original.exercise.id)
      if (!question || !sameReportedExercise(question.exercise, original.exercise)) throw new Error(STALE_QUESTION)
      if (!question.canEdit) throw new Error(question.lockReason)
      question.exercise = { ...question.exercise, ...structuredClone(validateQuestionEdit(question, edit)) }
    },
    editLock: async (id) => ({
      locked: workedCount(id) > 0, reason: lockReasonOf(id), canFixQuestion: true, fixReason: null, workedCount: workedCount(id),
    }),
    fixQuestion: async (id, original, edit) => {
      const questions = questionsOf(id)
      const exercise = questions.find((e) => e.id === original.id)
      if (!exercise || !sameReportedExercise(exercise, original)) throw new Error(STALE_QUESTION)
      const next = validateQuestionEdit({ exercise, questionNo: String(questions.indexOf(exercise) + 1) }, { question_md: exercise.question_md, ...structuredClone(edit) })
      const affectedCount = JSON.stringify(next.correct) === JSON.stringify(exercise.correct ?? null) ? 0 : workedCount(id)
      drafts.set(id, { lessonId: drafts.get(id)?.lessonId ?? null, shuffle: drafts.get(id)?.shuffle ?? false,
        exercises: questions.map((e) => e === exercise ? { ...e, ...next } : e) })
      return { affectedCount }
    },
    inbox: async () => ({
      openReports: openReportRows(),
      feedback: structuredClone(feedback)
        .sort((a, b) => Number(a.seen) - Number(b.seen) || b.created_at.localeCompare(a.created_at)).slice(0, 5),
    }),
    assignmentEditor: async (id) => editorOf(id),
    saveAssignment: async (original, draft) => {
      const current = editorOf(draft.id)
      if (JSON.stringify(current.draft) !== JSON.stringify(original.draft)) throw new Error(STALE_ASSIGNMENT)
      return storeDraft(checkAssignmentDraft(draft, current))
    },
    copyAssignment: async (id) => {
      const draft = draftOf(id)
      const { questions, ...fields } = draft
      return storeDraft({
        id: null, title: `${fields.title} (bản sao)`, type: fields.type, is_exam: fields.isExam, due_date: null, change_note: null,
        shuffle: fields.shuffle,
        time_limit_minutes: fields.timeLimit ? Number(fields.timeLimit) : null, lesson_id: fields.lessonId,
        chapter_id: chapters.find((c) => c.id === fields.chapterId)?.owner_id === 'teacher-duyanh' ? fields.chapterId : null,
        exercises: questions.map(({ maxScore, ...q }) => ({ ...q, id: null, max_score: maxScore })),
      })
    },
  }
}
