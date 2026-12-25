// Cổng dữ liệu DUY NHẤT của giao diện giáo viên mới (src/teacher-new): mọi trang đã nối lấy dữ liệu qua đây, không import mockData.
// Hai cài đặt cùng một giao diện: 'mock' (dữ liệu mẫu, mặc định) và 'real' (Supabase: project THỬ hoặc app thật).
// Chọn bằng ?data=real | ?data=mock, mặc định 'mock' mỗi khi URL không có cờ.
// Ghi: lưu chấm và giao học liệu qua quyền hiện có của máy chủ. Bản mock không gọi Supabase.
import type { AssignKind, AssignOptions, AssignResult, AssignSelection, QuestionMaxScores } from './assigning'
import type { AssignmentDraft, AssignmentEditorData } from './assignmentDraft'
import type { UnassignPreview, UnassignResult, UnassignSelection } from './unassigning'
import type { LibraryTreeActions } from './libraryTree'
import type { ReviewExtras, StudyingTopic } from './reviewExtras'
import type { QuestionResult } from '../questionResult.js'
import { loadRealTeacherModule } from './access'
export type { FeedbackItem, StudyingTopic, VersionChoice, VersionComparison, VersionEntry, VersionLesson, VersionQuestion, VersionResult } from './reviewExtras'
export type { ChapterChange, ChapterInput, CourseLink, ItemsResult, LibraryFolder, LibraryItemRef, OutlineRow } from './libraryTree'
export type { AssignKind, AssignOptions, AssignSelection, QuestionMaxScore, QuestionMaxScores, RecipientState } from './assigning'
export type { AssignmentDraft, AssignmentEditorData, DraftQuestion } from './assignmentDraft'
export { fillByKind, fillScores, parseMaxScores, questionTotal } from '../exam.js'
import type {
  ClassGroup,
  Course,
  Chapter,
  GradingQuestionItem,
  GradingSubmission as QueueItem,
  LibraryMaterial as BaseMaterial,
  QuestionReport,
  Feedback,
  Student as BaseStudent,
} from '../../teacher-new/data/mockData'

export type {
  ClassGroup,
  Course,
  Chapter,
  QuestionReport,
  Feedback,
  StudentAssignmentItem,
  ActivityItem,
} from '../../teacher-new/data/mockData'

/** Một bài đã chấm (thang 10) trên đường tiến bộ của học sinh */
export interface ScorePoint {
  assignmentId: string
  title: string
  kind: string
  submittedAt: string
  score: number
}
export interface LatestFeedback {
  /** Cùng mã với mục trong gradingQueue() */
  submissionId: string
  title: string
  /** Đã bỏ huy hiệu [..] */
  text: string
  score: number | null
  submittedAt: string
}
// Hai trường để ? vì màn hình tự dựng học sinh mẫu: undefined = không có dữ liệu để tính; [] / null = tính được mà chưa có
export type Student = BaseStudent & {
  /** Cũ trước mới sau theo giờ nộp */
  scoreHistory?: ScorePoint[]
  latestFeedback?: LatestFeedback | null
  /** Chủ đề đang học; null: chưa đánh dấu hoặc giáo viên không đọc được chủ đề đó */
  studyingTopic?: StudyingTopic | null
}
/** createdAt: chuỗi ISO. hiddenInCourses: id các khóa đang ẩn riêng bài này (cờ hidden là ẩn chung mọi khóa).
 *  Để ? vì màn hình tự dựng học liệu mẫu */
export type LibraryMaterial = BaseMaterial & { createdAt?: string; folderId?: string | null; hiddenInCourses?: string[] }

/** "Vật lí" và "Vật lý" là một môn: đọc ra thống nhất "Vật lý", môn khác giữ nguyên */
export const subjectName = <T extends string | null | undefined>(subject: T) =>
  /^vật l[íý]$/i.test(subject?.normalize('NFC').trim() ?? '') ? 'Vật lý' : subject

/** Lời phê bỏ huy hiệu, cùng quy tắc parseFeedbackAndBadges (teacher-new/pages/GradingPage.tsx) */
export const feedbackText = (raw: string | null | undefined) =>
  (raw ?? '').replace(/\[(Xuất sắc|Đạt yêu cầu|Cần rèn thêm)\]/gi, '').trim()

// Khóa giả gom chủ đề không thuộc khóa nào (chapters.course_id null), tách theo kho; không tính vào số khóa học
export const LOOSE_SHARED = 'chua-khoa:kho-chung'
export const LOOSE_MINE = 'chua-khoa:kho-rieng'
export const isLooseCourse = (id: string) => id === LOOSE_SHARED || id === LOOSE_MINE

export type DataMode = 'mock' | 'real'
export function readDataMode(search: string): DataMode {
  return new URLSearchParams(search).get('data') === 'real' ? 'real' : 'mock'
}

// ----- View-model của Trang chủ (trước nằm cứng trong OverviewPage) -----
export interface HomeworkProgress {
  id: string
  className: string
  assignment: string
  dueDate: string
  daysLeft: number
  submitted: number
  total: number
  pct: number
  missingCount: number
  isOverdue: boolean
}

export interface TeachingSlot {
  id: string
  time: string
  className: string
  studentsCount: number
  room: string
  topic: string
  status: string
  badge: string
  badgeClass: string
  actionLabel: string
  actionTab: string
}

export interface SharedVersionNotice {
  assignmentId: string
  /** Để gọi applyVersion(kind, sourceId, …) */
  kind: LibraryKind
  sourceId: string
  title: string
  subject: string
  currentVersion?: number
  newVersion: number
  changeNote: string
  decision: 'pending' | 'upgraded' | 'kept_old'
}

export interface OverviewData {
  todayLabel: string
  loadedAt?: string
  /** null = chưa có dữ liệu (Lịch dạy chưa có bảng) → khóa "Đang phát triển" */
  slotsToday: TeachingSlot[] | null
  slotsFooter: string
  /** null = khối tương ứng tải lỗi */
  pendingCount: number | null
  /** overview() không đọc báo lỗi (luôn null): màn hình lấy từ reportedQuestions() */
  questionReports: QuestionReport[] | null
  /** id học sinh → tên, để hiện tên người báo lỗi */
  reporterNames: Record<string, string>
  /** overview() không đọc bản mới (luôn null): màn hình lấy từ versionNotices() */
  versionNotices: SharedVersionNotice[] | null
  homework: HomeworkProgress[]
  homeworkFooter: string
}

export interface Roster {
  students: Student[]
  classes: ClassGroup[]
}

export interface GradebookAssignment {
  id: string
  short: string
  title: string
  kind: string
  date: string
}

export interface GradebookCell {
  score: number | null
  status: 'Đã chấm' | 'Chờ chấm' | 'Chưa nộp' | 'Quá hạn'
  gradeNote?: string
}

export interface Gradebook {
  students: Student[]
  columns: GradebookAssignment[]
  cells: Partial<Record<string, Partial<Record<string, GradebookCell>>>>
}

export type TrackingStatus = 'todo' | 'overdue' | 'done' | 'checked'

export interface AssignmentTrackingRow {
  studentId: string
  name: string
  groupId: string | null
  groupName: string
  status: TrackingStatus
  started: boolean
  submittedAt: string | null
  score: number | null
  assigners: string[]
  fromCourse: boolean
  canGrade: boolean
  inMyProgress: boolean
  attemptNo?: number
  examState?: string
  startedAt?: string | null
  deadline?: string | null
  extendedUntil?: string | null
  extensionCount?: number
  heldFeedback?: boolean
  canExtend?: boolean
  canReopen?: boolean
}

export interface ExamTrackingSchedule {
  opensAt: string | null
  closesAt: string
  /** Giờ giáo viên đã đặt (null = mặc định). Chỉ để sửa và so khi lưu (expectedPublishAt), không phải giờ mở thật. */
  publishAt: string | null
  /** Giờ công bố thật do máy chủ tính, đã gồm gia hạn: đúng giờ học sinh thấy, dùng để HIỆN. null = máy chủ chưa dán SQL SUA-2312. */
  effectivePublishAt?: string | null
  answersOpen: boolean
  canEdit: boolean
}

export interface AssignmentTrackingData {
  title: string
  dueDate: string
  rows: AssignmentTrackingRow[]
  exam?: ExamTrackingSchedule
}

export const NEEDS_SUPPORT_THRESHOLD = 5
export const needsSupport = (student: Pick<Student, 'average'>) =>
  Number.isFinite(student.average) && student.average < NEEDS_SUPPORT_THRESHOLD

export const GRADEBOOK_PAGE_SIZE = 12

export function gradebookColumnPage(columns: GradebookAssignment[], page: number) {
  const pageCount = Math.max(1, Math.ceil(columns.length / GRADEBOOK_PAGE_SIZE))
  const index = Math.max(0, Math.min(page, pageCount - 1))
  const start = index * GRADEBOOK_PAGE_SIZE
  return { columns: columns.slice(start, start + GRADEBOOK_PAGE_SIZE), index, pageCount }
}

export interface LibraryData {
  materials: LibraryMaterial[]
  courses: Course[]
  chapters: Chapter[]
  versionUpdatesUnavailable?: boolean
}

export type LibraryKind = 'lesson' | 'assignment'
export type LibraryChange = 'delete' | 'hide' | 'show'

export interface LibraryExercise {
  id: string
  kind: 'mcq' | 'true_false' | 'short' | 'fill_blank' | 'essay'
  question_md: string
  options?: { label?: string; text?: string; id?: string; statement?: string; fixed?: boolean }[] | null
  images?: { src?: string; alt?: string; caption?: string }[]
  correct?: string | Record<string, boolean | string> | null
  answer_md?: string | null
  method_md?: string | null
  /** Điểm tối đa của câu, chưa làm tròn (libraryDetail của bài tập) */
  maxScore?: number
}

export interface GradingSubmission extends QueueItem {
  /** Giờ nộp gốc của máy chủ (ISO), để so và xếp; submittedAt chỉ để hiện. null: không có giờ nộp */
  submittedAtIso: string | null
  /** Hạn nộp dd/mm/yyyy, '' = không có hạn */
  dueDate: string
  /** Nộp sau ngày hạn, cùng luật hộp Danh sách học sinh. Kiểm tra chung luôn false (hạn cứng). */
  isLate: boolean
  /** Kiểm tra chung nộp trắng (tự nộp hoặc hết giờ), máy đã tự ghi 0 điểm nên nằm ở "Đã chấm" */
  isBlank: boolean
  // Ba trường dưới undefined = máy chủ chưa dán SQL GOP-Y-2 hoặc lần này đọc dấu quá giờ (đừng hiểu là 0 hay chưa xem): ẩn mục "Máy đã chấm" và nút "Đã xem".
  /** Máy tự chấm (bài tự học, Kiểm tra chung nộp trắng), giáo viên chưa lưu điểm. Bài nộp trước khi dán SQL: luôn false */
  autoGraded?: boolean
  /** Dấu "Đã xem" của lượt này, dùng chung mọi giáo viên chấm được bài. ISO; null = chưa xem. Bài nộp trước khi dán SQL: lấy giờ nộp */
  reviewedAt?: string | null
  /** Số câu có result 'review', máy chủ đếm */
  reviewCount?: number
}

/** Bài học sinh mới nộp, cho chuông */
export interface NewSubmissions {
  /** Cần chấm, máy chủ nhận sau lần xem trước. Không phải tổng số bài cần chấm */
  pendingCount: number
  /** Máy đã chấm, nhận sau lần xem trước và chưa ai bấm "Đã xem" */
  autoCount: number
  /** Đưa nguyên chuỗi này vào markSubmissionsSeen, đừng dùng submittedAtIso: bài chốt hết giờ có giờ nộp sớm hơn lúc tới máy chủ */
  seenUpTo: string
  /** Mới nhất trước, tối đa 20 bài (hai số đếm ở trên thì đủ). id như gradingQueue() */
  items: { id: string; attemptNo: number; studentName: string; className: string; examTitle: string; submittedAtIso: string; autoGraded: boolean }[]
}

/** Một câu trên trang Chấm bài. Điểm là số chưa làm tròn: làm tròn khi hiện, cộng bằng questionTotal. */
export interface GradingQuestion extends GradingQuestionItem {
  exerciseId: string
  /** Phần của đề thi như học sinh thấy; roman '' = câu khác (giáo viên tự chấm). null: bài thường, hiện `no` như cũ */
  part: { roman: string; title: string } | null
  /** Số câu học sinh thấy: đánh lại từ 1 trong từng phần. `no` là số thứ tự duy nhất cả bài, chỉ làm khóa giao diện. */
  partNo: number
  /** Lời giải (Markdown, có LaTeX và hình). '' = giáo viên chưa nhập */
  methodMd: string
  /** Đúng, đúng một phần, sai, bỏ trống cả câu, cần xem (máy không kết luận được). Theo điểm đã lưu, không theo ô đang gõ. */
  result: QuestionResult
  /** Điểm máy đề xuất. null: máy không chấm câu này */
  autoScore: number | null
  /** Điểm giáo viên đã lưu. null: chưa có điểm từng câu (kể cả bài đã chấm trước đây hoặc chấm bằng ô Tổng điểm) */
  teacherScore: number | null
  /** Bài chưa có điểm và câu này cần giáo viên xem: tự luận, hoặc điền khuyết máy không chắc */
  needsReview: boolean
  /** Đúng/Sai và Điền khuyết: hiện từng ý (id, text hỗ trợ LaTeX, bài làm, đáp án, isCorrect; ô điền khuyết: true = khớp, null = chưa khớp, không có false); null thì hiện studentAnswer/correctAnswer như cũ */
  items: { id: string; text: string; student: string; correct: string; isCorrect: boolean | null }[] | null
}

export type GradingDetail = Partial<Omit<GradingSubmission, 'questions'>> & {
  questions?: GradingQuestion[]
  /** false: khóa ô điểm từng câu, chỉ chấm bằng ô Tổng điểm (máy chủ chưa dán SQL, hoặc đề thi không có câu theo thang THPT) */
  canSaveQuestionScores?: boolean
}

export type ReportStatus = 'open' | 'fixed' | 'dismissed'
export interface ReportedQuestion {
  assignmentId: string
  assignmentTitle: string
  isExam: boolean
  subject: string | null
  grade: number | null
  /** Vị trí bài: khóa, chương (chapters.section), chủ đề (chapters.title); không có thì null. Để ? vì hộp Sửa lỗi câu tự dựng mục này, không có vị trí. */
  courseTitle?: string | null
  section?: string | null
  topic?: string | null
  questionNo: string
  exercise: LibraryExercise
  canEdit: boolean
  lockReason: string | null
  submittedCount: number
  reports: { id: string; studentId: string; studentName: string; note: string; status: ReportStatus; createdAt: string; resolvedAt: string | null }[]
}

export type QuestionEdit = Pick<LibraryExercise, 'question_md' | 'options' | 'correct' | 'answer_md' | 'method_md'>

/** locked: đề đã khóa vì có em bắt đầu làm (reason để hiện). canFixQuestion: vẫn sửa lỗi được từng câu bằng fixQuestion (fixReason: vì sao không). */
export interface AssignmentEditLock {
  locked: boolean
  reason: string | null
  canFixQuestion: boolean
  fixReason: string | null
  workedCount: number
}

export type LibraryDetail = {
  title: string
  version: number
  oldVersion: boolean
  canEdit: boolean
} & (
  | { kind: 'lesson'; content_md: string; created_at?: string; file_path?: string | null; video_url?: string | null }
  | { kind: 'assignment'; isExam: boolean; exercises: LibraryExercise[] }
)

export interface Inbox {
  /** inbox() không đọc báo lỗi (luôn null): dùng reportedQuestions() */
  openReports: QuestionReport[] | null
  feedback: Feedback[] | null
}

/** Tên lớp đã cắt khoảng trắng; trống thì lỗi ngay, chưa gọi máy chủ */
export function cleanClassName(name: string) {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Tên nhóm không được trống.')
  return trimmed
}

export function settledValue<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === 'fulfilled' ? result.value : null
}

/** Người đang dùng (chế độ thật: hồ sơ thật; mock: tên mẫu) */
export interface Me {
  id: string
  name: string
  role: 'teacher' | 'admin'
}

/** Liên kết Google của người đang dùng */
export interface GoogleLink {
  /** false: máy chủ chưa bật Google, ẩn cả khối. null: không hỏi được, hiện "Chưa kiểm được đăng nhập Google. Hãy tải lại trang." và chưa cho liên kết */
  enabled: boolean | null
  /** Email đăng nhập của tài khoản đang dùng: hiện cùng tên ở me() ngay trên nút, để máy chung không liên kết nhầm người */
  account: string | null
  /** Email Google đã liên kết. null: chưa liên kết khi enabled là true, chưa biết khi enabled là null */
  email: string | null
  /** Đang ở trình duyệt trong Zalo, Facebook...: Google từ chối. Thay nút bằng hướng dẫn mở link này ở Chrome / Safari. null: dùng nút được. */
  openOutside: string | null
  /** Vừa quay về sau linkGoogle(): mở lại khối này để báo. error null là không có lỗi, luôn null khi đã có email. Giữ nguyên đến khi tải lại trang; null: không phải vừa quay về. */
  returned: { error: string | null } | null
}

interface TeacherDataBase extends ReviewExtras, LibraryTreeActions {
  me(): Promise<Me>
  /** Gọi một lần lúc mở giao diện để bắt được `returned` */
  googleLink(): Promise<GoogleLink>
  /** Bản thật rời trang sang Google rồi quay lại đúng trang này: hỏi trước nếu còn việc chưa lưu. Lỗi là câu tiếng Việt qua errMsg. Bản mock liên kết ngay. */
  linkGoogle(): Promise<void>
  overview(): Promise<OverviewData>
  /** Riêng phần "Bản mới" của Trang chủ; lỗi thì ném ra */
  versionNotices(): Promise<SharedVersionNotice[]>
  roster(): Promise<Roster>
  // Lớp và học sinh. Lỗi là câu tiếng Việt, có thể là object thường (không phải Error): hiện bằng errMsg. Xong thì gọi lại roster().
  /** code: mã mời 6 ký tự */
  createClass(name: string, note?: string): Promise<{ id: string; code: string }>
  /** Trường không gửi thì giữ nguyên; note '' là xóa ghi chú. Đổi tên lỗi thì ghi chú cũng không đổi. */
  updateClass(id: string, change: { name?: string; note?: string }): Promise<void>
  /** Các em thành "Chưa xếp nhóm", không mất em nào, bài giao hay điểm */
  deleteClass(id: string): Promise<void>
  /** Mã cũ hết dùng; trả mã mới */
  newClassCode(id: string): Promise<string>
  /** classId null: bỏ khỏi lớp, vẫn là học sinh của mình. Bài đã giao giữ nguyên, không tự giao thêm bài của lớp mới. */
  moveStudent(studentId: string, classId: string | null): Promise<void>
  /** Thôi dạy: bỏ liên kết, không xóa tài khoản. Máy chủ gỡ luôn khóa, bài giảng và bài chưa làm chỉ mình giao; thêm em lại không tự trả lại. */
  removeStudent(studentId: string): Promise<void>
  assignmentTracking(id: string): Promise<AssignmentTrackingData | null>
  extendExam(id: string, studentId: string, minutes: number, reason: string): Promise<void>
  setExamPublishTime(id: string, publishAt: string, expectedPublishAt: string | null): Promise<void>
  library(): Promise<LibraryData>
  /** null khi không đọc được dòng theo quyền hiện tại hoặc bài đã bị xóa. */
  libraryDetail(kind: LibraryKind, id: string): Promise<LibraryDetail | null>
  /** Bài đã nộp của mình, kể cả bài qua khóa mình giao. Mới nộp trước, thiếu giờ nộp xếp cuối. Câu hỏi tải khi mở. */
  gradingQueue(): Promise<GradingSubmission[]>
  /** Chi tiết một bài nộp (câu hỏi, câu trả lời, điểm máy chấm, ảnh): trả phần cần ghép vào mục trong hàng đợi */
  gradingDetail(id: string): Promise<GradingDetail>
  /** Lưu điểm tổng (thang 10) + nhận xét, đánh dấu Đã chấm. Chỉ trả về khi máy chủ xác nhận đã ghi; không có quyền → lỗi.
   *  questionScores { exerciseId: điểm }: đủ MỌI câu, score phải bằng questionTotal của chúng.
   *  Không gửi mà đổi điểm tổng → máy chủ bỏ điểm từng câu đã lưu.
   *  notes { exerciseId: lời phê }: chỉ câu được đổi, lưu cùng điểm trong một lần; câu không gửi giữ nguyên, chuỗi rỗng xóa lời phê của mình.
   *  Không gửi notes thì không đụng lời phê. Kiểm tra chung: em đã nộp đọc được lời phê ngay, TRƯỚC giờ công bố. */
  saveGrade(id: string, score: number, feedback: string, attemptNo?: number, status?: string, questionScores?: Record<string, number>, notes?: Record<string, string>): Promise<{ score: number; feedback: string }>
  reopenSubmission(id: string, attemptNo: number, feedback?: string, status?: string): Promise<void>
  /** Ghi dấu "Đã xem", mỗi lần tối đa 200 bài. attemptNo = attemptNumber đang hiện. Một bài sai quyền hoặc đã đổi lượt thì cả lần gọi không ghi gì.
   *  saveGrade tự ghi dấu, không cần gọi thêm. Xong thì gọi lại gradingQueue. */
  markReviewed(items: { id: string; attemptNo: number }[]): Promise<void>
  /** Nhẹ, gọi định kỳ được. null: máy chủ chưa dán SQL GOP-Y-2, ẩn phần này. Bài vừa nộp hiện sau khoảng 5 giây. */
  newSubmissions(): Promise<NewSubmissions | null>
  /** Dời mốc xem của riêng mình, không lùi được. upTo = seenUpTo của lần newSubmissions() đang hiện */
  markSubmissionsSeen(upTo: string): Promise<void>
  assignOptions(kind: AssignKind, id: string): Promise<AssignOptions>
  /** Điểm tối đa từng câu của bài tập + lý do khóa, cho hộp Giao bài */
  questionMaxScores(assignmentId: string): Promise<QuestionMaxScores>
  /** Đổi CHỈ điểm tối đa: { exerciseId: điểm } đủ mọi câu, cộng đúng 10; null = chia đều. Máy chủ từ chối cả lô nếu sai hoặc đã có em bắt đầu làm. */
  saveQuestionMaxScores(assignmentId: string, scores: Record<string, number> | null): Promise<void>
  assignRecipients(selection: AssignSelection): Promise<AssignResult>
  reportedQuestions(): Promise<ReportedQuestion[]>
  resolveReports(reportIds: string[], status: 'fixed' | 'dismissed'): Promise<void>
  reopenReports(reportIds: string[]): Promise<void>
  saveReportedQuestion(original: ReportedQuestion, edit: QuestionEdit): Promise<void>
  /** Máy chủ chưa dán SQL khóa đề: locked = false, canFixQuestion = false. */
  editLock(assignmentId: string): Promise<AssignmentEditLock>
  /** Sửa lỗi ĐÚNG MỘT câu, kể cả khi đề đã khóa. original = câu như đang hiện (để phát hiện sửa chồng); edit gửi phần cần đổi.
   *  Không đổi được loại, số phương án / ý, thứ tự, mức điểm. Máy chấm lại câu đó, điểm tổng giữ nguyên; affectedCount = số em có kết quả câu này đổi. */
  fixQuestion(assignmentId: string, original: LibraryExercise, edit: Partial<QuestionEdit>): Promise<{ affectedCount: number }>
  /** feedback: tối đa 5 góp ý, chưa xem trước rồi mới nhất trước */
  inbox(): Promise<Inbox>
  /** Nạp trình soạn. null: bản trống cho bài mới. Bản cũ hoặc bài không được sửa → lỗi. */
  assignmentEditor(id: string | null): Promise<AssignmentEditorData>
  /** Lưu, trả mã bài (khác mã cũ khi phát hành bản mới). original: đúng kết quả assignmentEditor; bài đã đổi từ lúc nạp → lỗi, không lưu.
   *  Danh sách em đã giao giữ nguyên; bài mới chưa giao cho ai. */
  saveAssignment(original: AssignmentEditorData, draft: AssignmentDraft): Promise<string>
  /** Chép câu, đáp án, mức điểm thành bài mới trong kho của mình, trả mã bài mới. Không chép học sinh, lịch, hạn nộp. */
  copyAssignment(id: string): Promise<string>
}

export type RealTeacherData = TeacherDataBase & {
  mode: 'real'
  changeLibraryItem(kind: LibraryKind, id: string, action: LibraryChange): Promise<void>
  unassignEnabled: boolean
  gradebook(groupId: string): Promise<Gradebook>
  unassignPreview(selection: UnassignSelection): Promise<UnassignPreview>
  unassignRecipients(selection: UnassignSelection, preview: UnassignPreview): Promise<UnassignResult>
}

export type TeacherData = (TeacherDataBase & { mode: 'mock' }) | RealTeacherData

/** Tạo cài đặt theo chế độ (tải động: bản mock không kéo Supabase, bản thật không kéo 2.600 dòng mockData). */
export async function createTeacherData(mode: DataMode): Promise<TeacherData> {
  if (mode === 'real') return (await loadRealTeacherModule()).realTeacherData()
  return (await import('./mock')).mockTeacherData()
}
