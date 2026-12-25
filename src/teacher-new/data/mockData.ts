export * from './types'
import { GRADING_SAMPLES } from './gradingSamples'
import type { QuestionResult } from '../../lib/questionResult.js'
import type {
  Profile,
  StudentGroup,
  TeacherStudent,
  Course,
  Chapter,
  Lesson,
  Assignment,
  QuestionReport,
  Feedback,
  VersionChoice,
} from './types'

export interface ActivityItem {
  type: 'check' | 'star' | 'book'
  text: string
  date: string
}

export interface StudentAssignmentItem {
  gradeNote?: string
  title: string
  subject: string
  kind: 'Bài kiểm tra 15 phút / 1 tiết' | 'Bài tự luyện về nhà' | 'Đề thi thử THPT'
  due: string
  status: 'Đã chấm' | 'Chờ chấm' | 'Chưa nộp' | 'Quá hạn'
  score?: number
}

export interface Student {
  id: string
  name: string
  className: string
  groupId?: string | null
  avatar: number
  active?: boolean
  birthday?: string
  parent?: string
  phone?: string
  joined: string
  completion: number
  average: number
  streak: number
  deltaMonth: number
  progress30: number[]
  progress7: number[]
  comment: string
  commentDate: string
  badges: string[]
  activities: ActivityItem[]
  assignments: StudentAssignmentItem[]
  scores: Record<string, number | null>
  otherTeachers?: string[]
  currentTopic?: string
  groups?: string[]
  grade?: string // chế độ dữ liệu thật: "Khối 11" từ profiles.grade
}

export interface ClassGroup {
  id: string
  name: string
  grade: string
  schedule: string
  inviteCode: string
  studentCount: number
  avgScore: number
  completionRate: number
  pendingCount: number
  overdueCount?: number
  note?: string
}

export interface LibraryMaterial {
  id: string
  title: string
  grade: string
  subject: string
  chapter: string
  type: 'Bài giảng' | 'Bài kiểm tra 15 phút / 1 tiết' | 'Bài tự luyện về nhà' | 'Đề thi thử THPT'
  source: 'Kho chung chuẩn hóa' | 'Bài tự soạn'
  questionCount?: number
  updatedAt: string
  summary: string
  courseId?: string | null
  chapterId?: string | null
  section?: string
  topic?: string
  version?: number
  hasNewerVersion?: boolean
  hasOlderRecipients?: boolean
  hidden?: boolean
  ownerId?: string | null
  contentMd?: string
}

export interface GradingAnswerItem {
  id: string
  text: string
  student: string
  correct: string
  isCorrect: boolean | null
}

export interface GradingQuestionItem {
  part?: { roman: string; title: string } | null
  partNo?: number
  no: number
  type: string
  prompt: string
  studentAnswer: string
  correctAnswer: string
  maxScore: number
  score: number
  isCorrect: boolean | null
  teacherNote: string
  imageUrl?: string
  options?: string[]
  items?: GradingAnswerItem[] | null
  // Bài mẫu không ghi cũng được; teacherData luôn trả đủ (GradingQuestion)
  methodMd?: string
  result?: QuestionResult
}

export interface GradingSubmission {
  commonExam?: boolean
  canReopen?: boolean
  id: string
  studentId: string
  studentName: string
  className: string
  /** G5-06: ID nhóm / ID bài để lọc (dữ liệu thật); mẫu chưa có thì lọc theo tên */
  classId?: string
  examId?: string
  avatar: number
  examTitle: string
  kind: 'Bài kiểm tra 15 phút / 1 tiết' | 'Bài tự luyện về nhà' | 'Đề thi thử THPT'
  submittedAt: string
  durationMinutes: number
  status: 'pending' | 'graded'
  score: number | null
  autoSuggested: number
  feedback: string
  questions: GradingQuestionItem[]
  attemptNumber?: number
  isOldVersion?: boolean
  assignmentVersion?: number
  currentVersion?: number
  retriesLeft?: number
  assignedBy?: string
  imageUrl?: string
  // Chế độ dữ liệu thật (C3-2): đề thi THPT, thư mục ảnh nộp kèm, đã tải chi tiết chưa, link ảnh tạm, lỗi tải
  isThpt?: boolean
  submissionPath?: string | null
  loaded?: boolean
  images?: string[]
  loadError?: string
  heldFeedback?: string
  answersOpen?: boolean | null
  // Bài mẫu không ghi cũng được; dữ liệu thật thiếu ba trường này khi máy chủ chưa dán SQL GOP-Y-2
  /** Máy tự chấm, giáo viên chưa lưu điểm */
  autoGraded?: boolean
  /** Giáo viên đã xem lúc nào; null = chưa xem */
  reviewedAt?: string | null
  /** Số câu cần giáo viên xem */
  reviewCount?: number
}

export const MATRIX_EXAMS = [
  { id: 'm1', short: '15p Chương 1', title: 'Kiểm tra 15 phút: Căn bậc hai', kind: '15 phút', weight: 1, date: '02/01' },
  { id: 'm2', short: 'BTVN Tuần 1', title: 'Bài tự luyện: Biến đổi đơn giản', kind: 'Tự luyện', weight: 1, date: '05/01' },
  { id: 'm3', short: '15p Chương 2', title: 'Kiểm tra 15 phút: Hàm số & Đồ thị', kind: '15 phút', weight: 1, date: '12/01' },
  { id: 'm4', short: 'BTVN Tuần 3', title: 'Bài tự luyện về nhà: Phương trình bậc hai', kind: 'Tự luyện', weight: 1, date: '18/01' },
  { id: 'm5', short: '1 tiết Chương 3', title: 'Kiểm tra 1 tiết: Hệ phương trình & Ứng dụng', kind: '1 tiết', weight: 2, date: '25/01' },
  { id: 'm6', short: 'Thi thử số 01', title: 'Đề thi thử tổng hợp học kỳ I', kind: 'Thi thử', weight: 3, date: '29/01' },
  { id: 'm7', short: 'BTVN Tuần 4', title: 'Bài tự luyện: Định lý Vi-ét', kind: 'Tự luyện', weight: 1, date: '02/02' },
  { id: 'm8', short: '15p Chương 4', title: 'Kiểm tra 15 phút: Giao thoa sóng', kind: '15 phút', weight: 1, date: '06/02' },
]

export const QUICK_FEEDBACK_TEMPLATES = [
  'Trình bày tốt, lập luận rõ ràng.',
  'Chú ý đổi đơn vị m/s trước khi thế số.',
  'Xem lại công thức động năng và bảo toàn cơ năng.',
  'Cần ghi đủ điều kiện xác định trước khi giải phương trình.',
  'Tiến bộ vượt bậc trong tuần này, tiếp tục phát huy!',
]

export const INITIAL_STUDENTS: Student[] = [
  {
    id: 'HS0001',
    name: 'Nguyễn Minh Khang',
    className: '8A',
    avatar: 0,
    active: true,
    birthday: '14/05/2012',
    parent: 'Chị Nguyễn Lan Anh',
    phone: '0912 348 109',
    joined: '05/09/2025',
    completion: 96,
    average: 9.2,
    streak: 14,
    deltaMonth: 18,
    progress30: [60, 62, 61, 66, 69, 72, 69, 76, 75, 81, 80, 86, 92],
    progress7: [80, 84, 86, 89, 92],
    comment: 'Khang học rất chủ động, hoàn thành bài đúng hạn và có sự tiến bộ rõ rệt ở phần giải bài tập nâng cao.',
    commentDate: '28/01',
    badges: ['Học sinh xuất sắc', 'Chuỗi học 14 ngày', 'Hoàn thành bài tập', 'Tiến bộ vượt bậc'],
    activities: [
      { type: 'check', text: 'Hoàn thành bài tập “Phương trình bậc hai”', date: 'Hôm qua' },
      { type: 'star', text: 'Đạt 9,5 điểm bài kiểm tra chương 3', date: '25/01' },
      { type: 'book', text: 'Đã xem bài giảng “Hàm số và đồ thị”', date: '24/01' },
    ],
    assignments: [
      { title: 'Phương trình bậc hai nâng cao', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '27/01', status: 'Đã chấm', score: 9.25 },
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Đã chấm', score: 9.5 },
      { title: 'Đề thi thử tổng hợp học kỳ I', subject: 'Vật lí', kind: 'Đề thi thử THPT', due: '29/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Bài tập Định lý Vi-ét & Ứng dụng', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '22/01', status: 'Đã chấm', score: 9.5 },
      { title: 'Kiểm tra 15 phút: Áp suất chất lỏng', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '19/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Bài tự luyện: Công và Công suất', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '15/01', status: 'Đã chấm', score: 9.25 },
      { title: 'Kiểm tra 15 phút: Hàm số bậc nhất', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '12/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Bài tập Biến đổi căn thức bậc hai', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '05/01', status: 'Đã chấm', score: 9.0 },
    ],
    scores: { m1: 9.25, m2: 9.0, m3: 9.5, m4: 9.0 },
  },
  {
    id: 'HS0002',
    name: 'Trần Gia Hân',
    className: '8A',
    avatar: 1,
    active: true,
    birthday: '22/08/2012',
    parent: 'Anh Trần Quốc Minh',
    phone: '0983 412 560',
    joined: '05/09/2025',
    completion: 91,
    average: 8.7,
    streak: 11,
    deltaMonth: 12,
    progress30: [64, 65, 68, 70, 72, 74, 77, 79, 81, 82, 84, 85, 87],
    progress7: [81, 83, 85, 86, 87],
    comment: 'Gia Hân nắm chắc phần lý thuyết, cần chú ý kiểm tra lại dấu ở bước rút gọn cuối.',
    commentDate: '27/01',
    badges: ['Chuỗi học 11 ngày', 'Hoàn thành bài tập', 'Chuyên cần'],
    activities: [
      { type: 'check', text: 'Nộp bài “Hệ phương trình bậc nhất”', date: 'Hôm qua' },
      { type: 'star', text: 'Đạt 8,75 điểm bài kiểm tra 1 tiết', date: '25/01' },
      { type: 'book', text: 'Hoàn thành bài giảng “Định lý Vi-ét”', date: '22/01' },
    ],
    assignments: [
      { title: 'Phương trình bậc hai nâng cao', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '27/01', status: 'Đã chấm', score: 8.75 },
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Chờ chấm' },
      { title: 'Bài tập Định lý Vi-ét', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '21/01', status: 'Đã chấm', score: 8.5 },
      { title: 'Kiểm tra 15 phút: Áp suất', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '18/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Bài tự luyện: Cơ năng', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '12/01', status: 'Đã chấm', score: 8.5 },
    ],
    scores: { m1: 8.5, m2: 9.0, m3: 8.75, m4: 8.6 },
  },
  {
    id: 'HS0003',
    name: 'Lê Hoàng Nam',
    className: '8A',
    avatar: 2,
    active: true,
    birthday: '03/11/2012',
    parent: 'Chị Lê Thị Hương',
    phone: '0904 881 223',
    joined: '10/09/2025',
    completion: 78,
    average: 6.4,
    streak: 4,
    deltaMonth: 5,
    progress30: [55, 56, 58, 57, 60, 59, 61, 63, 62, 65, 64, 66, 68],
    progress7: [62, 64, 65, 67, 68],
    comment: 'Hoàng Nam có cố gắng nộp bài đúng hạn, cần luyện thêm dạng bài đọc đồ thị và đổi đơn vị.',
    commentDate: '26/01',
    badges: ['Đúng hạn', 'Tiến bộ'],
    activities: [
      { type: 'check', text: 'Nộp bài tự luyện “Phương trình bậc hai”', date: '26/01' },
      { type: 'book', text: 'Đã xem bài giảng “Hàm số bậc nhất”', date: '23/01' },
    ],
    assignments: [
      { title: 'Phương trình bậc hai nâng cao', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '27/01', status: 'Chờ chấm' },
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Đã chấm', score: 6.5 },
      { title: 'Bài tập Đồ thị hàm số', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '20/01', status: 'Đã chấm', score: 6.25 },
      { title: 'Kiểm tra 15 phút: Lực đẩy Ác-si-mét', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '16/01', status: 'Đã chấm', score: 6.75 },
      { title: 'Bài tự luyện: Vận tốc trung bình', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '10/01', status: 'Đã chấm', score: 6.0 },
    ],
    scores: { m1: 6.75, m2: 6.5, m3: 6.25, m4: 6.1 },
  },
  {
    id: 'HS0004',
    name: 'Phạm Khánh Linh',
    className: '8B',
    avatar: 3,
    active: true,
    birthday: '19/02/2012',
    parent: 'Chị Phạm Thanh Mai',
    phone: '0977 109 842',
    joined: '05/09/2025',
    completion: 94,
    average: 9.0,
    streak: 16,
    deltaMonth: 15,
    progress30: [70, 72, 74, 76, 78, 80, 82, 84, 86, 87, 89, 90, 91],
    progress7: [86, 88, 89, 90, 91],
    comment: 'Khánh Linh giữ phong độ rất ổn định, bài tự luận trình bày mạch lạc và chuẩn xác.',
    commentDate: '28/01',
    badges: ['Học sinh xuất sắc', 'Chuỗi học 16 ngày', 'Hoàn thành bài tập'],
    activities: [
      { type: 'star', text: 'Đạt 9,25 điểm đề thi thử học kỳ I', date: 'Hôm qua' },
      { type: 'check', text: 'Hoàn thành toàn bộ bài tập tuần 3', date: '25/01' },
    ],
    assignments: [
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Đã chấm', score: 9.25 },
      { title: 'Đề thi thử tổng hợp học kỳ I', subject: 'Vật lí', kind: 'Đề thi thử THPT', due: '29/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Bài tập Hệ phương trình tham số', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '21/01', status: 'Đã chấm', score: 8.75 },
      { title: 'Kiểm tra 15 phút: Công cơ học', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '16/01', status: 'Đã chấm', score: 9.25 },
    ],
    scores: { m1: 9.0, m2: 9.25, m3: 9.0, m4: 9.1 },
  },
  {
    id: 'HS0005',
    name: 'Vũ Đức Anh',
    className: '8B',
    avatar: 4,
    active: false,
    birthday: '08/09/2012',
    parent: 'Anh Vũ Hoàng Long',
    phone: '0936 552 174',
    joined: '18/09/2025',
    completion: 52,
    average: 4.4,
    streak: 1,
    deltaMonth: -4,
    progress30: [58, 56, 55, 53, 52, 50, 49, 48, 47, 46, 45, 44, 44],
    progress7: [47, 46, 45, 44, 44],
    comment: 'Cần phối hợp với gia đình nhắc Đức Anh hoàn thành bài tự luyện về nhà và tham gia kèm riêng thứ Sáu.',
    commentDate: '27/01',
    badges: ['Cần hỗ trợ'],
    activities: [
      { type: 'book', text: 'Đã mở bài giảng “Phương trình quy về bậc nhất”', date: '24/01' },
    ],
    assignments: [
      { title: 'Phương trình bậc hai nâng cao', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '27/01', status: 'Chưa nộp' },
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Đã chấm', score: 4.25 },
      { title: 'Bài tập Đường thẳng song song', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '19/01', status: 'Đã chấm', score: 4.5 },
      { title: 'Kiểm tra 15 phút: Áp suất khí quyển', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '14/01', status: 'Chưa nộp' },
    ],
    scores: { m1: 4.75, m2: null, m3: 4.25, m4: 4.1 },
  },
  {
    id: 'HS0006',
    name: 'Đặng Thảo My',
    className: '8B',
    avatar: 5,
    active: true,
    birthday: '30/06/2012',
    parent: 'Chị Đặng Thu Hà',
    phone: '0945 210 998',
    joined: '05/09/2025',
    completion: 86,
    average: 8.2,
    streak: 9,
    deltaMonth: 11,
    progress30: [62, 64, 66, 68, 70, 72, 75, 76, 78, 79, 80, 81, 82],
    progress7: [78, 79, 80, 81, 82],
    comment: 'Thảo My tiến bộ đều ở các bài kiểm tra 15 phút, tốc độ giải trắc nghiệm nhanh hơn tháng trước.',
    commentDate: '28/01',
    badges: ['Chuỗi học 9 ngày', 'Tiến bộ vượt bậc'],
    activities: [
      { type: 'check', text: 'Hoàn thành bài kiểm tra 15 phút chương 2', date: '26/01' },
      { type: 'star', text: 'Đạt 8,5 điểm bài tập tuần 3', date: '24/01' },
    ],
    assignments: [
      { title: 'Kiểm tra 1 tiết chương 3', subject: 'Toán', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '25/01', status: 'Đã chấm', score: 8.25 },
      { title: 'Bài tập Hệ phương trình cơ bản', subject: 'Toán', kind: 'Bài tự luyện về nhà', due: '20/01', status: 'Đã chấm', score: 8.5 },
      { title: 'Kiểm tra 15 phút: Điện năng', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '15/01', status: 'Đã chấm', score: 8.0 },
      { title: 'Bài tự luyện: Công suất điện', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '10/01', status: 'Đã chấm', score: 8.25 },
    ],
    scores: { m1: 8.0, m2: 8.5, m3: 8.25, m4: 8.1 },
  },
  {
    id: 'HS0007',
    name: 'Bùi Quốc Bảo',
    className: '12A1',
    avatar: 0,
    active: false,
    birthday: '11/03/2008',
    parent: 'Anh Bùi Văn Hùng',
    phone: '0961 739 405',
    joined: '02/09/2025',
    completion: 61,
    average: 4.8,
    streak: 2,
    deltaMonth: -3,
    progress30: [56, 54, 53, 52, 51, 50, 49, 49, 48, 48, 47, 48, 48],
    progress7: [49, 48, 48, 48, 48],
    comment: 'Bảo hay mất điểm ở phần Đúng/Sai 4 ý Vật lí, cần ôn lại phần lý thuyết dao động điều hòa.',
    commentDate: '27/01',
    badges: ['Cần hỗ trợ'],
    activities: [{ type: 'check', text: 'Đã nộp Đề thi thử số 01', date: '25/01' }],
    assignments: [
      { title: 'Đề thi thử THPT Quốc gia số 01', subject: 'Vật lí', kind: 'Đề thi thử THPT', due: '29/01', status: 'Chờ chấm' },
      { title: 'Bài tự luyện: Con lắc đơn', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '23/01', status: 'Đã chấm', score: 4.75 },
      { title: 'Kiểm tra 15 phút: Sóng dừng', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '18/01', status: 'Đã chấm', score: 5.0 },
      { title: 'Bài tập Giao thoa sóng cơ', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '12/01', status: 'Chưa nộp' },
    ],
    scores: { m1: 5.0, m2: 5.25, m3: 4.5, m4: 4.6 },
  },
  {
    id: 'HS0008',
    name: 'Hoàng Ngọc Diệp',
    className: '12A1',
    avatar: 1,
    active: true,
    birthday: '25/12/2008',
    parent: 'Chị Hoàng Bích Ngọc',
    phone: '0918 604 331',
    joined: '02/09/2025',
    completion: 93,
    average: 9.1,
    streak: 15,
    deltaMonth: 14,
    progress30: [72, 74, 76, 78, 80, 82, 83, 85, 87, 88, 89, 90, 91],
    progress7: [88, 89, 90, 90, 91],
    comment: 'Ngọc Diệp xử lý tốt các bài toán vận dụng cao dùng vòng tròn lượng giác.',
    commentDate: '28/01',
    badges: ['Học sinh xuất sắc', 'Chuỗi học 15 ngày'],
    activities: [{ type: 'star', text: 'Đạt 9,25 điểm Đề thi thử số 01', date: 'Hôm qua' }],
    assignments: [
      { title: 'Đề thi thử THPT Quốc gia số 01', subject: 'Vật lí', kind: 'Đề thi thử THPT', due: '29/01', status: 'Đã chấm', score: 9.25 },
      { title: 'Bài tập Tổng hợp dao động', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '23/01', status: 'Đã chấm', score: 9.0 },
      { title: 'Kiểm tra 15 phút: Dòng điện xoay chiều', subject: 'Vật lí', kind: 'Bài kiểm tra 15 phút / 1 tiết', due: '17/01', status: 'Đã chấm', score: 9.25 },
      { title: 'Bài tự luyện: Cảm ứng điện từ', subject: 'Vật lí', kind: 'Bài tự luyện về nhà', due: '11/01', status: 'Đã chấm', score: 9.0 },
    ],
    scores: { m1: 9.0, m2: 9.0, m3: 9.25, m4: 9.1 },
  },
]

export const INITIAL_CLASSES: ClassGroup[] = [
  { id: 'c1', name: 'Lớp 8A', grade: 'Khối 8', schedule: 'Thứ 3 & Thứ 5 · 18:30', inviteCode: 'DA-8A26', studentCount: 38, avgScore: 8.4, completionRate: 92, pendingCount: 4, overdueCount: 1, note: 'Lớp bồi dưỡng Toán & Vật lí 8' },
  { id: 'c2', name: 'Lớp 8B', grade: 'Khối 8', schedule: 'Thứ 4 & Thứ 6 · 18:30', inviteCode: 'DA-8B26', studentCount: 42, avgScore: 7.9, completionRate: 85, pendingCount: 6, overdueCount: 3, note: 'Lớp củng cố kiến thức nền tảng' },
  { id: 'c3', name: 'Lớp 12A1', grade: 'Khối 12 · Luyện thi THPT', schedule: 'Thứ 2 & Thứ 7 · 19:30', inviteCode: 'DA-12A1', studentCount: 44, avgScore: 8.6, completionRate: 91, pendingCount: 5, overdueCount: 2, note: 'Lớp chuyên sâu luyện đề THPT 2026' },
  { id: 'c4', name: 'Lớp 11A2', grade: 'Khối 11 · Cơ bản', schedule: 'Thứ 7 · 14:00', inviteCode: 'DA-11A2', studentCount: 0, avgScore: 0, completionRate: 0, pendingCount: 0, overdueCount: 0, note: 'Nhóm mới tạo, sẵn sàng mời học sinh tham gia' },
]

export const INITIAL_LIBRARY: LibraryMaterial[] = [
  {
    id: 'lib1',
    title: 'Hàm số bậc nhất & Đồ thị tọa độ',
    grade: 'Lớp 8',
    subject: 'Toán',
    chapter: 'Chương 2: Hàm số',
    type: 'Bài giảng',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-math-8',
    chapterId: 'chap-math8-hs',
    section: 'Chương 2: Hàm số bậc nhất',
    topic: 'Chủ đề 1: Hàm số bậc nhất & Đồ thị tọa độ',
    version: 3,
    hasNewerVersion: false,
    ownerId: null,
    updatedAt: '20/01/2026',
    summary: 'Bài giảng mẫu có 2 trang, bảng giá trị và đồ thị minh họa.',
  },
  {
    id: 'lib2',
    title: 'Kiểm tra 15 phút: Phương trình bậc hai & Định lý Vi-ét',
    grade: 'Lớp 8',
    subject: 'Toán',
    chapter: 'Chương 3: Phương trình',
    type: 'Bài kiểm tra 15 phút / 1 tiết',
    source: 'Bài tự soạn',
    courseId: 'course-math-8',
    chapterId: 'chap-math8-pt',
    section: 'Chương 3: Phương trình bậc nhất một ẩn',
    topic: 'Chủ đề 2: Phương trình bậc hai & Định lý Vi-ét',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    questionCount: 12,
    updatedAt: '26/01/2026',
    summary: 'Gồm 8 câu trắc nghiệm nhiều lựa chọn và 4 câu tự luận tính biệt thức.',
  },
  {
    id: 'lib3',
    title: 'Dao động điều hòa & Con lắc lò xo treo thẳng đứng',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chương 1: Dao động cơ',
    type: 'Bài giảng',
    source: 'Bài tự soạn',
    courseId: 'course-phys-my',
    chapterId: 'chap-my-conlac',
    section: 'Chuyên đề Dao động cơ nâng cao',
    topic: 'Chủ đề 1: Con lắc lò xo treo thẳng đứng & Đồ thị',
    version: 2,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    updatedAt: '18/01/2026',
    summary: 'Phân tích pha ban đầu bằng vòng tròn lượng giác và công thức tính chu kỳ.',
  },
  {
    id: 'lib4',
    title: 'Đề thi thử THPT Quốc gia số 02 (18–4–6)',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Tổng hợp Học kỳ I',
    type: 'Đề thi thử THPT',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-dangtich',
    section: 'Chương 2: Khí lý tưởng',
    topic: 'Chủ đề 4: Quá trình đẳng tích & Định luật Sác-lơ',
    version: 1,
    hasNewerVersion: true, // Có bản 2 mới hơn
    ownerId: null,
    questionCount: 5,
    updatedAt: '27/01/2026',
    summary: 'Trích đoạn mẫu gồm 5 loại câu hỏi để xem đáp án và lời giải.',
  },
  {
    id: 'lib5',
    title: 'Bài tự luyện về nhà: Mô hình động học phân tử chất khí',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chương 1: Vật lí nhiệt',
    type: 'Bài tự luyện về nhà',
    source: 'Bài tự soạn',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-nhiethoc',
    section: 'Chương 1: Vật lí nhiệt',
    topic: 'Chủ đề 1: Mô hình động học phân tử chất khí',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    questionCount: 15,
    updatedAt: '28/01/2026',
    summary: 'Bộ bài tập phân tầng từ nhận biết cấu trúc phân tử đến định luật áp suất khí.',
  },
  {
    id: 'lib6',
    title: 'Giao thoa ánh sáng & Luyện đề 18-4-6',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chuyên đề Sóng ánh sáng',
    type: 'Bài giảng',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-my',
    chapterId: 'chap-my-giaothoa',
    section: 'Chuyên đề Dao động cơ nâng cao',
    topic: 'Chủ đề 2: Giao thoa ánh sáng & Luyện đề 18-4-6',
    version: 2,
    hasNewerVersion: false,
    ownerId: null,
    updatedAt: '25/01/2026',
    summary: 'Hệ thống công thức vị trí vân sáng, vân tối và khoảng vân giao thoa Y-âng.',
  },
  {
    id: 'lib7',
    title: 'Cân bằng hóa học & Chuyển dịch Le Chatelier',
    grade: 'Lớp 11',
    subject: 'Hóa học',
    chapter: 'Chương 1: Cân bằng hóa học',
    type: 'Bài giảng',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-chem-11',
    chapterId: 'chap-chem-canbang',
    section: 'Chương 1: Cân bằng hóa học',
    topic: 'Chủ đề 1: Khái niệm cân bằng & Chuyển dịch Le Chatelier',
    version: 1,
    hasNewerVersion: false,
    ownerId: null,
    updatedAt: '24/01/2026',
    summary: 'Ví dụ minh họa ảnh hưởng của nhiệt độ, áp suất và nồng độ chất phản ứng.',
  },
  {
    id: 'lib8',
    title: 'Kiểm tra 15 phút: Cân bằng hóa học thực tiễn',
    grade: 'Lớp 11',
    subject: 'Hóa học',
    chapter: 'Chương 1: Cân bằng hóa học',
    type: 'Bài kiểm tra 15 phút / 1 tiết',
    source: 'Bài tự soạn',
    courseId: 'course-chem-11',
    chapterId: 'chap-chem-canbang',
    section: 'Chương 1: Cân bằng hóa học',
    topic: 'Chủ đề 1: Khái niệm cân bằng & Chuyển dịch Le Chatelier',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    questionCount: 14,
    updatedAt: '22/01/2026',
    summary: '14 câu hỏi trắc nghiệm và câu hỏi mở áp dụng nguyên lý Le Chatelier trong công nghiệp.',
  },
  {
    id: 'lib9',
    title: 'Quá trình đẳng nhiệt & Định luật Bôi-lơ - Ma-ri-ốt',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chương 2: Khí lý tưởng',
    type: 'Bài tự luyện về nhà',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-dangnhiet',
    section: 'Chương 2: Khí lý tưởng',
    topic: 'Chủ đề 3: Quá trình đẳng nhiệt & Định luật Bôi-lơ',
    version: 2,
    hasNewerVersion: false,
    ownerId: null,
    questionCount: 20,
    updatedAt: '29/01/2026',
    summary: 'Tuyển tập 20 bài toán đồ thị đường đẳng nhiệt trong các hệ tọa độ p-V, p-T, V-T.',
  },
  {
    id: 'lib10',
    title: 'Cực trị của hàm số bậc ba & Bài toán tham số m',
    grade: 'Lớp 12',
    subject: 'Toán',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    type: 'Bài giảng',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-math-12',
    chapterId: 'chap-math-cuctri',
    section: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Chủ đề 2: Cực trị của hàm số',
    version: 2,
    hasNewerVersion: false,
    ownerId: null,
    updatedAt: '30/01/2026',
    summary: 'Quy tắc 1 và Quy tắc 2 tìm cực trị hàm số. Điều kiện tam thức bậc hai có hai nghiệm phân biệt.',
  },
  {
    id: 'lib11',
    title: 'Bài tự luyện: Lực từ & Cảm ứng từ trong khung dây',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chương 3: Từ trường',
    type: 'Bài tự luyện về nhà',
    source: 'Bài tự soạn',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-tutuong',
    section: 'Chương 3: Từ trường & Cảm ứng điện từ',
    topic: 'Chủ đề 5: Lực từ & Cảm ứng từ',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    questionCount: 12,
    updatedAt: '21/01/2026',
    summary: 'Bài tập áp dụng định luật Am-pe và quy tắc bàn tay trái xác định lực từ tác dụng lên dây dẫn.',
  },
  {
    id: 'lib12',
    title: 'Đề kiểm tra 1 tiết: Nội năng & Định luật I Nhiệt động lực học',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chương 1: Vật lí nhiệt',
    type: 'Bài kiểm tra 15 phút / 1 tiết',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-nhiethoc',
    section: 'Chương 1: Vật lí nhiệt',
    topic: 'Chủ đề 2: Nội năng & Định luật I Nhiệt động lực học',
    version: 2,
    hasNewerVersion: false,
    ownerId: null,
    questionCount: 16,
    updatedAt: '19/01/2026',
    summary: 'Kết hợp tính công chất khí sinh ra trong quá trình đẳng áp và nhiệt lượng truyền vào.',
  },
  {
    id: 'lib13',
    title: 'Tóm tắt công thức nhiệt động lực học nhanh',
    grade: 'Lớp 12',
    subject: 'Vật lí',
    chapter: 'Chưa xếp chủ đề',
    type: 'Bài giảng',
    source: 'Bài tự soạn',
    courseId: 'course-phys-my',
    chapterId: null, // CHƯA XẾP CHỦ ĐỀ
    section: 'Chưa xếp chủ đề',
    topic: 'Chưa xếp chủ đề',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    updatedAt: '12/02/2026',
    summary: 'Tổng hợp công thức biến thiên nội năng Delta U = A + Q, lưu ý quy ước dấu công và nhiệt lượng.',
  },
  {
    id: 'lib14',
    title: 'Phiếu bài tập nhanh: Lực Lorentz và chuyển động hạt mang điện',
    grade: 'Lớp 11',
    subject: 'Vật lí',
    chapter: 'Chưa xếp chủ đề',
    type: 'Bài tự luyện về nhà',
    source: 'Bài tự soạn',
    courseId: null, // Chưa xếp khóa
    chapterId: null, // CHƯA XẾP CHỦ ĐỀ
    section: 'Chưa xếp chủ đề',
    topic: 'Chưa xếp chủ đề',
    version: 1,
    hasNewerVersion: false,
    ownerId: 'teacher-duyanh',
    questionCount: 10,
    updatedAt: '15/02/2026',
    summary: '10 câu trắc nghiệm áp dụng quy tắc bàn tay trái xác định chiều lực Lorentz.',
  },
]

export const INITIAL_GRADING_QUEUE: GradingSubmission[] = [
  {
    id: 'sub1',
    studentId: 'HS0002',
    studentName: 'Trần Gia Hân',
    className: '8A',
    avatar: 1,
    examTitle: 'Kiểm tra 1 tiết chương 3',
    kind: 'Bài kiểm tra 15 phút / 1 tiết',
    submittedAt: '15/01 20:18',
    durationMinutes: 38,
    status: 'pending',
    score: null,
    autoSuggested: 8.75,
    attemptNumber: 1,
    isOldVersion: false,
    assignmentVersion: 1,
    currentVersion: 1,
    retriesLeft: 1,
    assignedBy: 'teacher-duyanh',
    feedback: 'Bài làm rõ ràng, lập luận đúng và trình bày sạch sẽ. Câu 3 còn sai sót nhỏ ở bước tính, em cần chú ý hơn.',
    // Ảnh giả "trang viết tay" của cả bài, giống cách app thật gắn ảnh
    images: [1, 2].map((page) => `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 300 400"><rect width="300" height="400" fill="#fffdf5"/><g font-size="18" fill="#1e3a8a"><text x="24" y="60">Ảnh mẫu · trang ${page}</text><text x="24" y="110">v = 18 km/h = 5 m/s</text><text x="24" y="150">Wđ = 1/2 · 2 · 5² = 25 J</text></g></svg>`
    )}`),
    questions: [
      {
        no: 1,
        type: 'Tự luận ngắn',
        prompt: 'Phát biểu định luật II Newton và viết công thức biểu diễn. Nêu ý nghĩa các đại lượng trong công thức.',
        studentAnswer: 'Gia tốc của một vật cùng hướng với lực tác dụng lên vật, tỉ lệ thuận với độ lớn của lực và tỉ lệ nghịch với khối lượng của vật. Công thức: a = F / m.',
        correctAnswer: 'Gia tốc cùng hướng với lực tổng hợp tác dụng lên vật, có độ lớn tỉ lệ thuận với lực tổng hợp và tỉ lệ nghịch với khối lượng: a⃗ = F⃗ / m.',
        maxScore: 2.0,
        score: 2.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 2,
        type: 'Tính toán',
        prompt: 'Một vật có khối lượng 2,0 kg chịu tác dụng của một lực không đổi có độ lớn 6,0 N theo phương nằm ngang. Tính gia tốc của vật.',
        studentAnswer: 'Áp dụng định luật II Newton: a = F / m = 6,0 / 2,0 = 3,0 (m/s²). Vậy gia tốc của vật là 3,0 m/s².',
        correctAnswer: 'a = F / m = 6,0 / 2,0 = 3,0 (m/s²). Gia tốc của vật là 3,0 m/s².',
        maxScore: 2.0,
        score: 2.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 3,
        type: 'Tự luận trình bày',
        prompt: 'Một vật có khối lượng 2 kg chuyển động với vận tốc 18 km/h. Tính động năng của vật.',
        studentAnswer: 'Đổi v = 5 m/s. Động năng Wđ = 1/2 . 2 . 5 = 5 J (quên bình phương vận tốc). (Xem ảnh bài giải viết tay chi tiết)',
        correctAnswer: 'Đổi 18 km/h = 5 m/s; Wđ = 1/2 · m · v² = 1/2 · 2 · 5² = 25 J.',
        maxScore: 1.5,
        score: 1.0,
        isCorrect: null,
        teacherNote: 'Nhắc quên bình phương v',
        imageUrl: 'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&auto=format&fit=crop&q=80',
      },
      {
        no: 4,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Nghiệm của phương trình 2x - 6 = 0 là bao nhiêu?',
        studentAnswer: 'B. x = 3',
        correctAnswer: 'B. x = 3',
        maxScore: 1.5,
        score: 1.5,
        isCorrect: true,
        teacherNote: '',
        options: ['A. x = 2', 'B. x = 3', 'C. x = -3', 'D. x = 6'],
      },
      {
        no: 5,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Xét tính đúng sai của hàm số y = -2x + 4 trên mặt phẳng tọa độ.',
        studentAnswer: 'Đ - Đ - S - Đ',
        correctAnswer: 'Đ - Đ - S - Đ',
        maxScore: 1.5,
        score: 1.25,
        isCorrect: null,
        teacherNote: '',
      },
      {
        no: 6,
        type: 'Trả lời ngắn',
        prompt: 'Tìm hệ số góc của đường thẳng đi qua hai điểm A(0; 4) và B(2; 0).',
        studentAnswer: 'a = -2',
        correctAnswer: 'a = (0 - 4)/(2 - 0) = -2',
        maxScore: 1.5,
        score: 1.0,
        isCorrect: null,
        teacherNote: '',
      },
    ],
  },
  {
    id: 'sub2',
    studentId: 'HS0003',
    studentName: 'Lê Hoàng Nam',
    className: '8A',
    avatar: 2,
    examTitle: 'Phương trình bậc hai nâng cao',
    kind: 'Bài tự luyện về nhà',
    submittedAt: '15/01 20:34',
    durationMinutes: 27,
    status: 'pending',
    attemptNumber: 2,
    isOldVersion: true, // Học sinh làm bản cũ!
    assignmentVersion: 1,
    currentVersion: 2,
    retriesLeft: 0,
    assignedBy: 'teacher-duyanh',
    score: null,
    autoSuggested: 6.5,
    feedback: '',
    questions: [
      {
        no: 1,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Biệt thức Δ của phương trình x² - 4x + 3 = 0 bằng:',
        studentAnswer: 'B. Δ = 4',
        correctAnswer: 'B. Δ = (-4)² - 4·1·3 = 4',
        maxScore: 2.5,
        score: 2.5,
        isCorrect: true,
        teacherNote: '',
        options: ['A. Δ = 2', 'B. Δ = 4', 'C. Δ = -4', 'D. Δ = 16'],
      },
      {
        no: 2,
        type: 'Tự luận trình bày',
        prompt: 'Một ô tô chạy với vận tốc 36 km/h, khối lượng 1 tấn. Tính động năng xe.',
        studentAnswer: 'Wđ = 1/2 · 1000 · 36² = 648 000 J (Có đính kèm bài giải viết tay chụp ảnh)',
        correctAnswer: 'Đổi 36 km/h = 10 m/s → Wđ = 1/2 · 1000 · 10² = 50 000 J',
        maxScore: 2.5,
        score: 1.0,
        isCorrect: false,
        teacherNote: 'Sai đơn vị km/h chưa đổi sang m/s',
        imageUrl: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&auto=format&fit=crop&q=80',
      },
      {
        no: 3,
        type: 'Trả lời ngắn',
        prompt: 'Tổng hai nghiệm của phương trình x² - 7x + 10 = 0 là:',
        studentAnswer: '7',
        correctAnswer: 'x₁ + x₂ = 7',
        maxScore: 2.5,
        score: 2.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 4,
        type: 'Điền khuyết',
        prompt: 'Điền vào chỗ trống: Để phương trình x² - 2x + m = 0 có nghiệm kép thì biệt thức Δ\' phải bằng ___ và khi đó m = ___.',
        studentAnswer: '0 và 1',
        correctAnswer: '0 và 1',
        maxScore: 2.5,
        score: 2.5,
        isCorrect: true,
        teacherNote: '',
      },
    ],
  },
  {
    id: 'sub3',
    studentId: 'HS0007',
    studentName: 'Bùi Quốc Bảo',
    className: '12A1',
    avatar: 0,
    examTitle: 'Đề thi thử THPT Quốc gia số 01',
    kind: 'Đề thi thử THPT',
    submittedAt: '15/01 20:49',
    durationMinutes: 50,
    status: 'pending',
    score: null,
    autoSuggested: 4.75,
    feedback: '',
    questions: [
      {
        no: 1,
        type: 'Trả lời ngắn',
        prompt: 'Chu kỳ dao động con lắc lò xo có m = 100 g, k = 100 N/m (lấy π² = 10)?',
        studentAnswer: '0,62 s',
        correctAnswer: 'T = 2π√(m/k) = 0,2 s',
        maxScore: 2.5,
        score: 0.5,
        isCorrect: false,
        teacherNote: '',
      },
      {
        no: 2,
        type: 'Tự luận trình bày',
        prompt: 'Giải thích điều kiện cộng hưởng cơ.',
        studentAnswer: 'Khi tần số ngoại lực bằng tần số riêng của hệ.',
        correctAnswer: 'Tần số góc ngoại lực bằng tần số riêng của hệ (ω = ω₀).',
        maxScore: 2.5,
        score: 2.0,
        isCorrect: null,
        teacherNote: '',
      },
      {
        no: 3,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Biên độ dao động cưỡng bức không phụ thuộc vào đại lượng nào?',
        studentAnswer: 'Pha ban đầu của ngoại lực',
        correctAnswer: 'Pha ban đầu của ngoại lực',
        maxScore: 2.5,
        score: 1.25,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 4,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Xác định bước sóng và tốc độ truyền sóng trên dây đàn hồi.',
        studentAnswer: 'Đ - S - Đ - S',
        correctAnswer: 'Đ - Đ - Đ - S',
        maxScore: 2.5,
        score: 1.0,
        isCorrect: null,
        teacherNote: '',
      },
    ],
  },
  {
    id: 'sub4',
    studentId: 'HS0001',
    studentName: 'Nguyễn Minh Khang',
    className: '8A',
    avatar: 0,
    examTitle: 'Kiểm tra 1 tiết chương 3',
    kind: 'Bài kiểm tra 15 phút / 1 tiết',
    submittedAt: '15/01 19:55',
    durationMinutes: 35,
    status: 'graded',
    score: 9.5,
    autoSuggested: 9.5,
    feedback: 'Bài làm xuất sắc, trình bày khoa học và tính toán chuẩn xác. [Xuất sắc] [Đạt yêu cầu]',
    questions: [
      { no: 1, type: 'Tự luận ngắn', prompt: 'Phát biểu định luật II Newton.', studentAnswer: 'Đầy đủ và chuẩn công thức a⃗ = F⃗/m.', correctAnswer: 'a⃗ = F⃗ / m', maxScore: 2.5, score: 2.5, isCorrect: true, teacherNote: '' },
      { no: 2, type: 'Tính toán', prompt: 'Tính gia tốc vật 2 kg chịu lực 6 N.', studentAnswer: 'a = 3,0 m/s²', correctAnswer: 'a = 3,0 m/s²', maxScore: 2.5, score: 2.5, isCorrect: true, teacherNote: '' },
      { no: 3, type: 'Tự luận trình bày', prompt: 'Tính động năng vật 2 kg vận tốc 18 km/h.', studentAnswer: 'v = 5 m/s ⇒ Wđ = 25 J', correctAnswer: 'Wđ = 25 J', maxScore: 2.5, score: 2.5, isCorrect: true, teacherNote: '' },
      { no: 4, type: 'Đúng / Sai 4 ý', prompt: 'Xét hàm số y = -2x + 4.', studentAnswer: 'Đ - Đ - S - Đ', correctAnswer: 'Đ - Đ - S - Đ', maxScore: 2.5, score: 2.0, isCorrect: true, teacherNote: '' },
    ],
  },
  {
    id: 'sub5',
    studentId: 'HS0004',
    studentName: 'Phạm Khánh Linh',
    className: '8B',
    avatar: 3,
    examTitle: 'Kiểm tra 1 tiết chương 3',
    kind: 'Bài kiểm tra 15 phút / 1 tiết',
    submittedAt: '15/01 20:10',
    durationMinutes: 40,
    status: 'graded',
    score: 9.0,
    autoSuggested: 9.0,
    feedback: 'Rất tốt! Chỉ chú ý ghi đơn vị ngay sau kết quả trung gian. [Đạt yêu cầu]',
    questions: [
      { no: 1, type: 'Tự luận ngắn', prompt: 'Phát biểu định luật II Newton.', studentAnswer: 'Gia tốc cùng hướng lực tổng hợp, a = F/m.', correctAnswer: 'a⃗ = F⃗ / m', maxScore: 2.5, score: 2.25, isCorrect: true, teacherNote: '' },
      { no: 2, type: 'Tính toán', prompt: 'Tính gia tốc vật 2 kg chịu lực 6 N.', studentAnswer: 'a = 3,0 m/s²', correctAnswer: 'a = 3,0 m/s²', maxScore: 2.5, score: 2.5, isCorrect: true, teacherNote: '' },
      { no: 3, type: 'Tự luận trình bày', prompt: 'Tính động năng vật 2 kg vận tốc 18 km/h.', studentAnswer: 'Wđ = 25 J', correctAnswer: 'Wđ = 25 J', maxScore: 2.5, score: 2.25, isCorrect: true, teacherNote: '' },
      { no: 4, type: 'Đúng / Sai 4 ý', prompt: 'Xét hàm số y = -2x + 4.', studentAnswer: 'Đ - Đ - S - Đ', correctAnswer: 'Đ - Đ - S - Đ', maxScore: 2.5, score: 2.0, isCorrect: true, teacherNote: '' },
    ],
  },
  {
    id: 'sub6',
    studentId: 'HS0008',
    studentName: 'Lê Hoàng Nam',
    className: '12A1',
    avatar: 2,
    examTitle: 'Đề thi thử THPT Quốc gia số 01',
    kind: 'Đề thi thử THPT',
    submittedAt: '15/01 21:15',
    durationMinutes: 48,
    status: 'graded',
    score: 8.75,
    autoSuggested: 8.75,
    feedback: 'Bài làm rất tốt, tư duy sắc sảo ở phần trả lời ngắn. Phần Đúng/Sai cần cẩn thận hơn ở ý d. [Xuất sắc] [Đạt yêu cầu]',
    questions: [
      {
        no: 1,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Một con lắc lò xo dao động điều hòa với chu kỳ T. Khi tăng khối lượng của vật lên 4 lần thì chu kỳ dao động của con lắc thay đổi thế nào?',
        studentAnswer: 'A. Tăng 2 lần',
        correctAnswer: 'A. Tăng 2 lần',
        maxScore: 1.0,
        score: 1.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 2,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Sóng cơ truyền trong môi trường đàn hồi với bước sóng λ. Khoảng cách giữa hai điểm gần nhau nhất trên cùng một phương truyền sóng dao động ngược pha là:',
        studentAnswer: 'C. λ / 2',
        correctAnswer: 'C. λ / 2',
        maxScore: 1.0,
        score: 1.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 3,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Hiện tượng cộng hưởng cơ xảy ra khi:',
        studentAnswer: 'B. Tần số của lực cưỡng bức bằng tần số dao động riêng của hệ',
        correctAnswer: 'B. Tần số của lực cưỡng bức bằng tần số dao động riêng của hệ',
        maxScore: 1.0,
        score: 1.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 4,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Một vật dao động điều hòa theo phương trình x = 5cos(4πt - π/3) (cm). Xét tính đúng/sai của các phát biểu sau: a) Biên độ dao động là 5 cm. b) Pha ban đầu là -π/3 rad. c) Tần số dao động là 2 Hz. d) Vận tốc cực đại của vật là 20 cm/s.',
        studentAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Đúng',
        correctAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Sai (v_max = 20π cm/s)',
        maxScore: 2.0,
        score: 1.5,
        isCorrect: null,
        teacherNote: '',
      },
      {
        no: 5,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Một sóng hình sin truyền dọc theo trục Ox với phương trình u = 4cos(20πt - πx) (mm, x tính bằng cm). Xét: a) Biên độ sóng là 4 mm. b) Chu kỳ sóng là 0,1 s. c) Bước sóng λ = 2 cm. d) Tốc độ truyền sóng là 20 cm/s.',
        studentAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Đúng',
        correctAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Đúng',
        maxScore: 2.0,
        score: 2.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 6,
        type: 'Trả lời ngắn',
        prompt: 'Một con lắc đơn có chiều dài l = 1 m dao động điều hòa tại nơi có g = π² m/s². Tính chu kỳ dao động của con lắc (tính theo giây).',
        studentAnswer: '2 s',
        correctAnswer: 'T = 2π√(l/g) = 2,0 s',
        maxScore: 1.5,
        score: 1.5,
        isCorrect: true,
        teacherNote: 'Đúng đáp số và đơn vị',
      },
      {
        no: 7,
        type: 'Trả lời ngắn',
        prompt: 'Một vật m = 200 g dao động điều hòa với phương trình x = 4cos(10t) (cm). Tính cơ năng dao động của vật theo đơn vị mJ.',
        studentAnswer: '16 mJ',
        correctAnswer: 'W = 1/2 m ω² A² = 0,5 * 0,2 * 100 * 0,0016 = 16 mJ',
        maxScore: 1.5,
        score: 1.5,
        isCorrect: true,
        teacherNote: 'Rất chuẩn xác',
      },
    ],
  },
  {
    id: 'sub7',
    studentId: 'HS0009',
    studentName: 'Trần Ngọc Ánh',
    className: '12A1',
    avatar: 4,
    examTitle: 'Đề thi thử THPT Quốc gia số 01',
    kind: 'Đề thi thử THPT',
    submittedAt: '15/01 21:02',
    durationMinutes: 45,
    status: 'graded',
    score: 7.25,
    autoSuggested: 7.25,
    feedback: 'Nắm chắc kiến thức trắc nghiệm cơ bản. Cần rèn luyện thêm kỹ năng đổi đơn vị và làm quen dạng câu hỏi Đúng/Sai 4 ý. [Cần rèn thêm]',
    questions: [
      {
        no: 1,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Một con lắc lò xo dao động điều hòa với chu kỳ T. Khi tăng khối lượng của vật lên 4 lần thì chu kỳ dao động của con lắc thay đổi thế nào?',
        studentAnswer: 'A. Tăng 2 lần',
        correctAnswer: 'A. Tăng 2 lần',
        maxScore: 1.0,
        score: 1.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 2,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Sóng cơ truyền trong môi trường đàn hồi với bước sóng λ. Khoảng cách giữa hai điểm gần nhau nhất trên cùng một phương truyền sóng dao động ngược pha là:',
        studentAnswer: 'C. λ / 2',
        correctAnswer: 'C. λ / 2',
        maxScore: 1.0,
        score: 1.0,
        isCorrect: true,
        teacherNote: '',
      },
      {
        no: 3,
        type: 'Trắc nghiệm nhiều lựa chọn',
        prompt: 'Hiện tượng cộng hưởng cơ xảy ra khi:',
        studentAnswer: 'A. Biên độ ngoại lực cực đại',
        correctAnswer: 'B. Tần số của lực cưỡng bức bằng tần số dao động riêng của hệ',
        maxScore: 1.0,
        score: 0.0,
        isCorrect: false,
        teacherNote: '',
      },
      {
        no: 4,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Một vật dao động điều hòa theo phương trình x = 5cos(4πt - π/3) (cm). Xét tính đúng/sai của các phát biểu sau: a) Biên độ là 5 cm. b) Pha ban đầu là -π/3 rad. c) Tần số là 2 Hz. d) Vận tốc cực đại là 20 cm/s.',
        studentAnswer: 'a) Đúng - b) Đúng - c) Sai - d) Sai',
        correctAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Sai (v_max = 20π cm/s)',
        maxScore: 2.0,
        score: 1.5,
        isCorrect: null,
        teacherNote: '',
      },
      {
        no: 5,
        type: 'Đúng / Sai 4 ý',
        prompt: 'Một sóng hình sin truyền dọc trục Ox: u = 4cos(20πt - πx) (mm, x tính bằng cm). Xét: a) Biên độ 4 mm. b) Chu kỳ 0,1 s. c) Bước sóng 2 cm. d) Tốc độ 20 cm/s.',
        studentAnswer: 'a) Đúng - b) Đúng - c) Sai - d) Đúng',
        correctAnswer: 'a) Đúng - b) Đúng - c) Đúng - d) Đúng',
        maxScore: 2.0,
        score: 1.5,
        isCorrect: null,
        teacherNote: '',
      },
      {
        no: 6,
        type: 'Trả lời ngắn',
        prompt: 'Một con lắc đơn có chiều dài l = 1 m dao động điều hòa tại nơi có g = π² m/s². Tính chu kỳ dao động của con lắc (giây).',
        studentAnswer: '2 s',
        correctAnswer: 'T = 2,0 s',
        maxScore: 1.5,
        score: 1.5,
        isCorrect: true,
        teacherNote: 'Đúng',
      },
      {
        no: 7,
        type: 'Trả lời ngắn',
        prompt: 'Một vật m = 200 g dao động điều hòa: x = 4cos(10t) (cm). Tính cơ năng dao động theo đơn vị mJ.',
        studentAnswer: '0,016 J',
        correctAnswer: '16 mJ',
        maxScore: 1.5,
        score: 0.75,
        isCorrect: null,
        teacherNote: 'Quên đổi sang đơn vị mJ theo yêu cầu đề bài',
      },
    ],
  },
  ...GRADING_SAMPLES,
]

export interface BankQuestion {
  id: string
  grade: string
  chapter: string
  topic: string
  kind: 'Trắc nghiệm nhiều lựa chọn' | 'Đúng / Sai 4 ý' | 'Trả lời ngắn' | 'Điền khuyết' | 'Tự luận'
  source: 'Kho chung chuẩn hóa' | 'Bài tự soạn'
  stem: string
  options: string[]
  answer: string
  image?: string
  imageCaption?: string
  lockOptions?: boolean
  courseId?: string
  chapterId?: string
  part?: 1 | 2 | 3
  points?: number
}

export const QUESTION_BANK: BankQuestion[] = [
  {
    id: 'vl12_tn_1',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Khi làm nóng một lượng khí có thể tích không đổi thì',
    options: [
      'áp suất khí không đổi.',
      'số phân tử trong một đơn vị thể tích không đổi.',
      'số phân tử trong một đơn vị thể tích tăng tỉ lệ thuận với nhiệt độ.',
      'số phân tử trong một đơn vị thể tích giảm tỉ lệ nghịch với nhiệt độ.'
    ],
    answer: 'Đáp án đúng: B (số phân tử trong một đơn vị thể tích không đổi.). Đun nóng đẳng tích: p tăng, mật độ phân tử không đổi.',
  },
  {
    id: 'vl12_tn_2',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Đồ thị nào dưới đây biểu diễn quá trình đẳng tích của một lượng khí nhất định?',
    options: [
      'Hình 2',
      'Hình 1',
      'Hình 4',
      'Hình 3'
    ],
    answer: 'Đáp án đúng: A (Hình 2). Đường đẳng tích trong (p, T) là đường thẳng qua O.',
    image: 'data:image/png;base64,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',
    imageCaption: 'Bốn đồ thị biểu diễn biến đổi trạng thái (Hình 1, 2, 3, 4)',
  },
  {
    id: 'vl12_tn_3',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Quá trình biến đổi trạng thái của một lượng khí nhất định khi thể tích không đổi gọi là',
    options: [
      'quá trình đẳng tích.',
      'quá trình đẳng nhiệt.',
      'quá trình đẳng áp.',
      'quá trình đoạn nhiệt.'
    ],
    answer: 'Đáp án đúng: A (quá trình đẳng tích.). Đẳng tích: thể tích không đổi.',
  },
  {
    id: 'vl12_tn_4',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong các hệ thức sau đây, hệ thức nào phù hợp với quá trình đẳng tích?',
    options: [
      '$\\frac{p}{t}$ = hằng số.',
      '$\\frac{p_{1}}{p_{2}} = \\frac{T_{2}}{T_{1}}$.',
      'p.V = hằng số.',
      'p ~ T.'
    ],
    answer: 'Đáp án đúng: D (p ~ T.). Đẳng tích: $\\frac{p}{T}$ = hằng số, tức p ~ T (T tính bằng K).',
  },
  {
    id: 'vl12_tn_5',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Quá trình nào sau đây là quá trình đẳng tích?',
    options: [
      'Nhúng quả bóng bàn bị xẹp vào nước nóng thì nó phồng lên như cũ.',
      'Thổi không khí vào một quả bóng bay.',
      'Đun nóng khí trong một xi lanh có pittông kín.',
      'Đun nóng khí trong một xi lanh hở.'
    ],
    answer: 'Đáp án đúng: C (Đun nóng khí trong một xi lanh có pittông kín.). Đẳng tích cần V không đổi và lượng khí không đổi.',
  },
  {
    id: 'vl12_tn_6',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Khi đun nóng đẳng tích một khối khí thêm $1^{\\circ}\\mathrm{C}$ thì áp suất khối khí tăng thêm $\\frac{1}{360}$ áp suất ban đầu. Nhiệt độ ban đầu của khối khí bằng',
    options: [
      '$75^{\\circ}\\mathrm{C}$.',
      '$90^{\\circ}\\mathrm{C}$.',
      '$87^{\\circ}\\mathrm{C}$.',
      '$100^{\\circ}\\mathrm{C}$.'
    ],
    answer: 'Đáp án đúng: C ($87^{\\circ}\\mathrm{C}$.). $\\frac{\\Delta p}{p} = \\frac{\\Delta T}{T}$ nên $T = 360\\ \\mathrm{K} = 87^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tn_7',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một khối khí có thể tích không đổi, áp suất bằng 3 atm ở $27^{\\circ}\\mathrm{C}$. Tăng nhiệt độ của khối khí thêm $100^{\\circ}\\mathrm{C}$ thì áp suất của nó',
    options: [
      'giảm 1 atm.',
      'giảm 2 atm.',
      'tăng 2 atm.',
      'tăng 1 atm.'
    ],
    answer: 'Đáp án đúng: D (tăng 1 atm.). $p_{2} = \\frac{p_{1}T_{2}}{T_{1}} = 4\\ \\mathrm{atm}$ nên $\\Delta p = 1\\ \\mathrm{atm}$.',
  },
  {
    id: 'vl12_tn_8',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một khối khí chứa trong một bình thủy tinh kín, dung tích không đổi. Khi bình đặt ở nhiệt độ $T_{0}$ thì áp suất của khí trong bình là $p_{0}$. Áp suất p của khí trong bình ở nhiệt độ T được tính bởi biểu thức',
    options: [
      '$p = p_{0}(T - T_{0})$.',
      '$p = \\frac{p_{0}(T + T_{0})}{2}$.',
      '$p = \\frac{p_{0}\\cdot T}{T_{0}}$.',
      '$p = \\frac{p_{0}\\cdot T_{0}}{T}$.'
    ],
    answer: 'Đáp án đúng: C ($p = \\frac{p_{0}\\cdot T}{T_{0}}$.). $\\frac{p}{T} = \\frac{p_{0}}{T_{0}}$ nên $p = \\frac{p_{0}\\cdot T}{T_{0}}$.',
  },
  {
    id: 'vl12_tn_9',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình hình trụ đặt thẳng đứng, được đậy kín bằng một nắp có trọng lượng 20 N và đường kính 20 cm. Trong bình chứa khí ở nhiệt độ $100^{\\circ}\\mathrm{C}$ dưới áp suất bằng áp suất khí quyển 10⁵ N/m². Khi nhiệt độ trong bình giảm xuống còn $20^{\\circ}\\mathrm{C}$, nếu muốn mở nắp bình cần một lực tối thiểu bằng',
    options: [
      '575 N.',
      '402 N.',
      '694 N.',
      '590 N.'
    ],
    answer: 'Đáp án đúng: C (694 N.). $F \\ge P + S(p_{0} - p)$, với $p = \\frac{p_{0}\\cdot T}{T_{0}}$.',
  },
  {
    id: 'vl12_tn_10',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Bên trong bóng đèn dây tóc có chứa khí trơ. Nhiệt độ của khí trong đèn khi đèn tắt bằng $25^{\\circ}\\mathrm{C}$, khi đèn sáng bằng $323^{\\circ}\\mathrm{C}$. Tỉ số áp suất khí trơ trong bóng đèn khi sáng và khi tắt bằng',
    options: [
      '2',
      '5',
      '3,5',
      '4,5'
    ],
    answer: 'Đáp án đúng: A (2). $\\frac{p_{2}}{p_{1}} = \\frac{T_{2}}{T_{1}} = \\frac{596}{298} = 2$.',
  },
  {
    id: 'vl12_tn_11',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong điều kiện thể tích không đổi, một lượng khí có nhiệt độ ban đầu là $27^{\\circ}\\mathrm{C}$, áp suất $p_{0}$ cần đun nóng chất khí lên bao nhiêu độ để áp suất của nó tăng lên 2 lần.',
    options: [
      '$327^{\\circ}\\mathrm{C}$.',
      '$230^{\\circ}\\mathrm{C}$.',
      '$120^{\\circ}\\mathrm{C}$.',
      '$500^{\\circ}\\mathrm{C}$.'
    ],
    answer: 'Đáp án đúng: A ($327^{\\circ}\\mathrm{C}$.). p tăng 2 lần ⇒ T tăng 2 lần: $600\\ \\mathrm{K} = 327^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tn_12',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Van an toàn của một nồi áp suất sẽ mở khi áp suất của hơi trong nồi bằng 9 atm. Ở $20^{\\circ}\\mathrm{C}$, hơi trong nồi có áp suất 1,5 atm. Van an toàn sẽ mở nhiệt độ của hơi trong nồi bằng',
    options: [
      '$2500^{\\circ}\\mathrm{C}$.',
      '$1250^{\\circ}\\mathrm{C}$.',
      '$1485^{\\circ}\\mathrm{C}$.',
      '$1800^{\\circ}\\mathrm{C}$.'
    ],
    answer: 'Đáp án đúng: C ($1485^{\\circ}\\mathrm{C}$.). p tăng 6 lần ⇒ T tăng 6 lần: $1758\\ \\mathrm{K} = 1485^{\\circ}\\mathrm{C}$.',
    image: 'data:image/jpeg;base64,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',
    imageCaption: 'Sơ đồ nguyên lý van an toàn nồi áp suất',
  },
  {
    id: 'vl12_tn_13',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trên đồ thị p – V vẽ hai đường đẳng tích của cùng một lượng khí xác định. Khẳng định nào dưới đây là đúng?',
    options: [
      '$V_{1} > V_{2}$.',
      '$V_{1} < V_{2}$.',
      '$V_{1} = V_{2}$.',
      '$V_{1} \\ge V_{2}$.'
    ],
    answer: 'Đáp án đúng: B ($V_{1} < V_{2}$.). Đường dốc hơn ứng với V nhỏ hơn.',
    image: 'data:image/png;base64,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',
    imageCaption: 'Đồ thị p - V với 2 đường đẳng tích V₁ và V₂',
  },
  {
    id: 'vl12_tn_14',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong một bình kín chứa khí ở nhiệt độ $27^{\\circ}\\mathrm{C}$ và áp suất 2 atm, khi đun nóng đẳng tích khí trong bình lên đến $87^{\\circ}\\mathrm{C}$ thì áp suất khí lúc đó bằng',
    options: [
      '1,5 atm.',
      '14 atm.',
      '2,4 atm.',
      '0,5 atm.'
    ],
    answer: 'Đáp án đúng: C (2,4 atm.). $p_{2} = \\frac{p_{1}T_{2}}{T_{1}} = \\frac{2\\cdot 360}{300} = 2{,}4\\ \\mathrm{atm}$.',
  },
  {
    id: 'vl12_tn_15',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Đun nóng đẳng tích một lượng khí tăng thên 80 K thì áp suất tăng thêm 25% so với áp suất ban đầu. Tìm nhiệt độ ban đầu của khối khí.',
    options: [
      '730 K.',
      '320 K.',
      '120 K.',
      '500 K.'
    ],
    answer: 'Đáp án đúng: B (320 K.). $\\frac{\\Delta T}{T} = \\frac{\\Delta p}{p} = 0{,}25$ nên T = 320 K.',
  },
  {
    id: 'vl12_tn_16',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình đầy không khí ở điều kiện tiêu chuẩn ($0^{\\circ}\\mathrm{C}$; 1,013.10⁵ Pa) được đậy bằng một vật có khối lượng 2 kg. Tiết diện của miệng bình 10 cm². Tìm nhiệt độ lớn nhất của không khí trong bình để không khí không đẩy được nắp bình lên và thoát ra ngoài. Biết áp suất khí quyển là $p_{0} = 10^{5}$ Pa.',
    options: [
      '$323{,}4^{\\circ}\\mathrm{C}$.',
      '$121{,}3^{\\circ}\\mathrm{C}$.',
      '$115^{\\circ}\\mathrm{C}$.',
      '$50{,}4^{\\circ}\\mathrm{C}$.'
    ],
    answer: 'Đáp án đúng: D ($50{,}4^{\\circ}\\mathrm{C}$.). $p \\le p_{0} + \\frac{mg}{S} = 1{,}2\\cdot 10^{5}\\ \\mathrm{Pa}$ ⇒ $T \\le 323{,}4\\ \\mathrm{K} = 50{,}4^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tn_17',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Ở $7^{\\circ}\\mathrm{C}$, áp suất của một khối khí bằng 0,897 atm. Khi thể tích khí không đổi, để áp suất khối khí này tăng đến 1,75 atm thì nhiệt độ của khối khí này bằng',
    options: [
      '$300^{\\circ}\\mathrm{C}$.',
      '$273^{\\circ}\\mathrm{C}$',
      '$155^{\\circ}\\mathrm{C}$.',
      '175 K.'
    ],
    answer: 'Đáp án đúng: B ($273^{\\circ}\\mathrm{C}$). $T_{2} = \\frac{T_{1}\\cdot p_{2}}{p_{1}} \\approx 546\\ \\mathrm{K} \\approx 273^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tn_18',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một lốp xe máy được bơm căng không khí ở nhiệt độ $20^{\\circ}\\mathrm{C}$ và áp suất 2 atm. Khi để ngoài nắng, ở nhiệt độ $42^{\\circ}\\mathrm{C}$, thì áp suất khí trong lốp xe bằng bao nhiêu? Coi thể tích không đổi.',
    options: [
      '4,8 atm.',
      '2,2 atm.',
      '2,15 atm.',
      '1,25 atm.'
    ],
    answer: 'Đáp án đúng: C (2,15 atm.). $p_{2} = \\frac{2\\cdot 315}{293} \\approx 2{,}15\\ \\mathrm{atm}$.',
  },
  {
    id: 'vl12_ds_1',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Định luật Charles & Đẳng tích',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Lốp xe máy được bơm ở nhiệt độ $27^{\\circ}\\mathrm{C}$ tới áp suất 2 Bar. Khi đi ngoài trời nắng, nhiệt độ của lốp xe bằng $50^{\\circ}\\mathrm{C}$. Bỏ qua sự dãn nở của lốp xe theo nhiệt độ, coi khí trong lốp xe không bị thoát ra ngoài.',
    options: [
      'a) Quá trình biến đổi của khối khí trong lốp xe là quá trình đẳng tích.',
      'b) Tích của áp suất và thể tích khí trong lốp xe không đổi.',
      'c) Mật độ phân tử khí trong lốp xe gi khi nhiệt độ tăng.',
      'd) Ở $50^{\\circ}\\mathrm{C}$, áp suất của khí trong lốp xe đó bằng 3 Bar.'
    ],
    answer: 'Đáp án: a) Đúng, b) Sai, c) Sai, d) Sai.',
    image: 'data:image/jpeg;base64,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',
    imageCaption: 'Áp suất và nhiệt độ không khí bên trong lốp xe máy',
  },
  {
    id: 'vl12_ds_2',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Định luật Charles & Đẳng tích',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình thủy tinh chứa không khí ở áp suất 10⁵ Pa, nhiệt độ $27^{\\circ}\\mathrm{C}$. Miệng bình hình tròn, tiết diện 30 cm², hướng lên trên và được đậy kín bằng nắp có khối lượng 9 kg. Áp suất khí quyển bằng 10⁵ Pa, lấy g = 10 m/s². Người ta nung nóng khí trong bình bằng một bếp điện như hình :',
    options: [
      'a) Quá trình biến đổi của khối khí trong bình là quá trình đẳng tích.',
      'b) Tỉ số giữa áp suất và nhiệt độ của khí trong bình tăng khi nhiệt độ tăng.',
      'c) Nếu nhiệt độ của khí trong bình là $57^{\\circ}\\mathrm{C}$ thì áp suất khí bằng 1,1.10⁵ Pa.',
      'd) Để nắp bình không bị đẩy lên, nhiệt độ cao nhất của khí trong bình chỉ có thể đạt $117^{\\circ}\\mathrm{C}$.'
    ],
    answer: 'Đáp án: a) Đúng, b) Sai, c) Đúng, d) Đúng.',
  },
  {
    id: 'vl12_ds_3',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Định luật Charles & Đẳng tích',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình bằng thủy tinh chịu nhiệt có nắp kín chứa 0,5 mol khí ở điều kiện chuẩn ($25^{\\circ}\\mathrm{C}$, 1 Bar), được nung nóng đến nhiệt độ $125^{\\circ}\\mathrm{C}$. Biết 1 mol khí ở điều kiện chuẩn có thể tích bằng 24,79 lít.',
    options: [
      'a) Thể tích của khí trong bình bằng 13,5lít.',
      'b) Khi nhiệt độ tăng, áp suất trong bình tăng .',
      'c) Tốc độ chuyển động nhiệt của các phân tử khí giảm trong quá trình nung nóng.',
      'd) Khi nhiệt độ của khí trong bình là $125^{\\circ}\\mathrm{C}$ thì áp suất của nó bằng 1,5 Bar.'
    ],
    answer: 'Đáp án: a) Sai, b) Đúng, c) Sai, d) Sai.',
  },
  {
    id: 'vl12_ds_4',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Định luật Charles & Đẳng tích',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một khối khí xác định biến đổi từ trạng thái (1) sang trạng thái (2) được biểu diễn trên hệ tọa độ p – T như hình vẽ. Ở trạng thái (1), khi nhiệt độ bằng $27^{\\circ}\\mathrm{C}$, khối khí có áp suất bằng 0,8.10⁵ Pa và thể tích bằng 2,4 lít; áp suất của khối khí đó ở trạng thái (2) bằng 1,2.10⁵ Pa.',
    options: [
      'a) Thể tích của khối khí ở trạng thái (2) bằng 3,6 lít.',
      'b) Nhiệt độ của khối khí ở trạng thái (2) bằng $150^{\\circ}\\mathrm{C}$.',
      'c) Khối khí có áp suất bằng 10⁵ Pa ở nhiệt độ $102^{\\circ}\\mathrm{C}$.',
      'd) Khi nhiệt độ của khí trong bình là $117^{\\circ}\\mathrm{C}$ thì áp suất của nó xấp xỉ bằng 1,5.10⁵ Pa.'
    ],
    answer: 'Đáp án: a) Sai, b) Sai, c) Đúng, d) Sai.',
    image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAcQAAAFRCAMAAADdKi3dAAAAkFBMVEX////v7+/s7Ozg4ODf39/d3d3R0dHQ0NDPz8/Dw8PCwsK/v7+1tbWzs7Ovr6+oqKinp6efn5+YmJiVlZWPj4+JiYl/f396enp2dnZwcHBra2tpaWliYmJgYGBXV1dQUFBKSkpHR0dGRkZAQEA+Pj40NDQwMDApKSkjIyMiIiIgICAYGBgREREQEBAICAgAAADDC0sjAAAPuElEQVR42u2dbZuqOBKGgZEBRsdFF3RcVh3W0XUd6Pz/f7eEN3mJbbCJJPF5vpxo90Vr7pOkqlJJGQYEQRAkq0JC5RmGEyWEHHz0iIKyFhk7YpUwCYnQJSrKz9AZEUnimOIkW/SIgvIoORLSUZkPRxtdoiZEUq6FBwxFdSFWK6Gdtc/oEjUhetWLM10gIbUhRtkLB32iNsSw+QKSUC4gqq/TEhBVV0BSLogWukpamSkhGw7DJkFXyatNBiudPXcxDugqea2alEZmjmyIfsPZX6Cv5LVqil0KlwkxLttbBGxk1rLcaroxIZJ13vSzFRGuvrxWzaWESFZMiOS6DcNsQTyDodxWTaGUBTHcxhQkNvZl1iytIZL9d9YpJK/2pKEZIKps1RQ6AaKKVs2pBZEsAVE9BW2GHdsGEJUYiLlVc8qH4y6nGHQhwiqVXQW4eQ5xfiTdECpNjrpiKMqteT4Qd0XcbT4j7RDq4lpMsSE6SmadyrFXQCy9DRf9op57sTEqiOaNHUKFJLZq8qDpzawhGit2CBWSV5vaM6wgGhdmCBWSVrP7VnAN0SWFpQMpotyMSd0WROPICqFCssqtrJoWRJO5mwHJbJpSq6YFsVgoL+geRWzTzJ9Il0YXYm7bBOgeVebT02Vp9CEa+9sGnaOgWhAhQIQAEQJEQIQAEQJECBABERABEQJECBAhQARECBAhQIQAERAhQIQAEQJEQIQAEQJECBABEQJECBAhQARECBAhQIQAERAhRXTBnW6ACAEiBIgQIAIiBIgQIEKACIgQIEKACAEiIEKACAEiBIiACAEiBIgQIAIiBIgQIEKACIgQIL5ZzjZOHtWU9wiJowUgSi47JuQahV4JLYyv2fc6b53yp2GUvb4uAFHqYZgQsq54bnOAOUayrX9lkf2KD4jyyro2ANFvdLDpeDy3KDrZKw8QpVWYrXlGA+KhHJPZ4CN2/YMoG5+AKK0yWIsmROuOrZ5lM6a6DkUtIC4a3CjEqGr62Q8aBuu58SNAlEzbR/Ok14aY/d4VECXVwxHWgei3lkhAlEptVG2Dp7kKepouijpApAaL/2iIXju/uAZEKfVwgNEfLLiGLCDKCpGGAKLuvLsFRCnlP4DYN1pJMygAiDIpZEPM2J6t3hoJiPJC7L/rEJI4nfdiQFQKopP0GQKiWhAtFkNAVAqidWYuk4CoEsSY7f4DotQQra5zwYzMAKI6Lsai4eQ7HiCq6OzbScNBTBI4+yqoG3Y7EOLcAcdtiIidKgExe3nwSq0TQFRDnR2mPFXxrgZEC1tR8qo1wBbkIURsCkusc52kWNqqTUUtq7XjiwCiNIo4E6BCJErJqwVnAlSs556wPsnDHAYLtWscQJRVfPNkqKerr9OBmqdDkZ7McABRXtGjbU/ceO+Ko22yO/yZ0ZIcwgdeoB1uaQqqngfbcNwbECGhtloRX3KibKk4+ICooq1Gj6cTqw5ARYCooug2qRGRJI4T8n3qOiBKKxqu3+arvJUPR7u00SjTeN2HWIzYI31jVbSXtJ3XqiU32pwVb29oe1O0Z7R9y5sn2pwXb69oe1+08z9RNPe0GRTtef2Xi4eXfz+g7V3RNmk7vX+sZeNjHfNmSptm8fau8fC1ThArp+hQDcXMCI88L2pPr/pB1KZCstdYCemW6bnozHVp9njaTqebjPvN1AdiTepcDokyvOi0YhtaQTSP9WjVDWLUCd5rC3F+u8/hukHspGU6rRCiRhADuoRuPgNiSBJLQ4i//ZcaO0vjIyBaSesYuy4Q/8iN5MxgPh61hXgfe3Hb9dcDovlX7miYhk7qGjb3VPaoE4TTAqKZFFOpoS/EZkLfuhtIvdVuu7pyb+VUqh9Ev+HsV6ug3wuGawAxt0o1m0oriFVOUOMiEK93nYT6EH+lEb50Vb9erXSCWEaC/fslEnZSMLQdfSCu6ee/zJqhDK0gkus2DLMF8VwxO5c0o1gXiOZ/elapXhDDbUxB3jf213QTI5Of6ALxl2t7KtUPYje1y0pYZ0xUhrj4olNpxz/SG6J3PygUagFxSa3Sfdcq1RsiW8pCNOnucRr03gdEhabSE2MqzcfnEhAV0b/yvA39HPwuRF9fiIVVGhh6iyZH8Z08UBGin1ulc70RLq49I1QniMXWoWlAykI0d+m3U+npBIjSMzw+2TrUx8XQFuLvt2dTKSDKPgzzZKjg2+UQEOXWbylHFgYgKmCVPvusgCiz8oS2zVPP4nYDRGWtUviJMtNz56tgd/nSMqFNc4imu8zYnS7pfRd0hyCNKhDnwabFLr2d/iaYSpWCWB33TS+n/S6Yu2YRzSc33s84mwHi5NPovmJX6pd8HJJfeR8AF0NCB59aNF+E/6gTIMrp4F/+HnCZAiDKZqIWJ9Z8cjEAUVGI/0iL3OATWQGiohBzq/TiGnOSmoCoJEQzt0ppbvC+uAKJU5sNIEozlX5VCW2zlCDcpiJE809S5wZvyBGYFIRYWKVFbrB5I3NgUg/i71+N3ODlEP8CEGUZhv8mzdzgQf4FDBs55P6vlRs8zL+AiyGHVUraxyyOZODIAsTJp9Ji2+m+dTjcvwDEqafSpHvMYrh/AYjT6p9f3dzgF/wLQJx0Ko36WRgv+BeAOOVUemXkBu/I4PuhkJ4x8VTayw02EaxRCOJvCRLaVIcYEOQGqw7xL+QGqw7R3I85leJAzSRm6bj3BsPFmGAYjn1vMCC+Xb/c+pddAqJaENdfnXuDAbElzpq0k0KMBVilWkHkrEk7IUTWvcE/l2aXEXHVpJ0Oont5cNkl1BC7Ji3VIvEmh8i+NxhiQOzVpM1kHxqXoU4E8dG9wRADYq8mbWYRJoQFsVH5d9WozXvqVf7Nc152jbLCr1X+bU6lzjab8cOH3yKOFh8NsVeT1o6vfigFxPreYDszUq9R2LyedXGtqz7YYZQZQFdujPO5vhCrmrT+1qI/mHI6zWOl97QLJ+mWVadUW8Y0NbT9z3T2H1bCnBaie8v8intXW9cOoMIKa0+uDved5oD4noGYXmaNrg7vpcnKmZR1a3J0r1oGiBJANGZms6sT0iyPm82kSRT3IdrcQ1F3iJYcEFtdvWjVys0+WWTlRlbXVj0/jDl9EMRmTdrJIK7qK4Xq8s3b1jxpxV4Bogcx+73rx0Ns1qSdCCJ18HvuPXOEMSD6rZDTd/9RVtpB9BtrymJaiO6JXdqJ4eUz3uSvuaOfsx+zZq1JIM5TVrTbZpbSYUC0Sdeb/ByI/Zq0k0FkXqLPHmCs4clZrEVLiL2atJNNp3PWyjUI4vZDIfZq0krmYvhDIMY8T97v9bVOG3KygRk774No7o4PIYbcEM+cEHV2MZodVCh+E0TzSFL3O4gGF8QYEB9KOMT5jZXdDYgqQdylzOxuQBwTYr6ja4qEyCztBIgvRGwmg2iwN9qr8s2A+ERcNWmFQ/xeYWsTYwyIWomzJq04iOYx4IPoAeIPJQwitUqfP3d8Zx8Qx1OQcp05ROxUXog0oe3bgzLViQkmRIs16gDx7SPx8uSgTGVDMneYaHplY9OlBsu1FfWJ5xMFQTRnnF3dGWBeGB5KiyzehuFApxcQ36q6q5tpI4ZRH8Qr1TC2mb4IIIqB6HKdVqu7OuJMgAo/NFFqEoirzCod0tULzgSomHdPGBB/vBTuOM8c3m+bSbgMFqs8SgKIwiG6l+FnDvnmyZDb1ddsZ//9EGcvHN+mB2qeDkU74R2I8BN/PhRfeBI92vbEjfeu/EfbAHES0eOIySF84AXa4fbMsRsDiCNAnA+7F699PzCOe8sAkVqlg+pXiLMhgwAQX2N4HGqVioMIF+PVqXTwdaWAKBvEJfOYBSCqNZ0uTQMQP8/FAESJIAYvBrnEVTkExOFWqXS1YudzQBRslX60YsJQOC1EzoQ2qAXxHMf03yT75yoBxCPqkQyGWOR/Vdl86+khmj+YSj+xfDOF6BtNiPSdiSHKaUNeLhJDTIw2RG9CiOZ+KS1EiV2MuLp36Z4cfZ0MIs3CMAHxBYiLLsRoKoir9OeX6H92xGbsw0GDIXIntAGixBBvY1yiD4iTQjRmY9QjEVe+WYX6idNDhJSG6O5RFEh1iPOUHAFAaYjUKj1h3lUa4vCEtonMD9cFxId9Q27LUb8GXIwJptOlaQAiXAxAnBDi/ASIqkPcpGQDiEpDpAltm/GnW3HlmwGxP5Uql9CmwqmoN0MMkNCmwXS6RJBmdNFrXxLrjRCh8RnS+s7k4LwDYrAT+EU+Mdm+VH3zmSccIr3sUmBHi7Mhd7vP+3/xACJNaBNZiBBH28RDDFJyEWqVAqJ4iCfRxywAUTxEU3RNV0B8p58IiApCNHdvibKJK98sLURT3EmwDkT3RG5qu/6mpB/fpaXVVu+ASKs3f64bLlT73MG/LEVDREKbQO3KOM1+JhhimgbobVHT/KUKt+2EQjTmb9s6/MBLns19RfG2EglRBxcjTaXF6NaDceRwWAnR3M80gSi1nxjchMypBcT57c3HLD7W2d/UtxCtRob4x9uvFfrciI1bL43juRtp8cDgzcviJ4fdlvWcOtYalkN8f0KbuNtmVIidBmTUpXFDoEnF625Yfl6SMN56gCihuNyNdZLf6ZdQjg4gSqjnixktUJhfZERrtic+IMqmk8vD8FzmqVrnfv06QJxYacBXx77m5hDecqCQ0CjqqnIyUp5UJitbCaPWsET1s8k1vwyYSbsDsTgEcEYvTjsMd0MjNtkqmDRfJ5wVfCFhCNMBi2Exm3bPUMUTz6fC7qMX+ORRZ9I64sYfq/a6XySc+JsJu49e4JNHjH0fhy2GD5itxz7eOLyrxdxHL/DJE86kNcR1d2hODNE3ml091n30Ap88FsPTELeioUP3FNz0EAXdRy/wySNp88JMWi8UkkEUdB+9wCePpN2rG8EU4kIuiILuoxf45LGsmsGLYSNCE8oEsZa4zyHLN+wvipvNSxv5IQviFhCVEjWzo2/NVUCUXl43Vhr1N6MAUXZRg6h56003lioXxEXiCXiyHdKshnitLMRDO1Zqy7IksiDah1GudmGEiyPPizrrimrzadxeEm1JIdJUIBEQSyMgHPPyn7c7Zo0PT7eIJXGdul1tx1c/FAOxyGVwJNzT4JWdVIHhIsdGli3hblf7W4tOGyLWxPp9ZSEaTlLluHnne86UlIaNUIiO0okpdr7Tlm+wJfL8X3w7xHDcyynfPxi3lOP1sJboW7wbYmYOLAxIbYixJK4VIL4OMVLXSwTEygcFQ+Uh+mCoPERPHs9KKzHvox8FYv/JdlIwtB30+6gMmffRjwGR8eRzGbGKYnT8iHpwH/0IEBlPXtNNjEx+AohviEmcWUeZfyoa9C8F6+YNlk6hkceLJ/HJDEgr/R8F1kOQwJjqlwAAAABJRU5ErkJggg==',
    imageCaption: 'Đồ thị biểu diễn quá trình đun nóng đẳng tích (1) → (2)',
  },
  {
    id: 'vl12_tl_1',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình được nạp khí ở $33^{\\circ}\\mathrm{C}$ dưới áp suất 300 Pa. Sau đó bình được chuyển đến một nơi có nhiệt độ $37^{\\circ}\\mathrm{C}$, coi thể tích của bình không thay đổi. Áp suất của khí trong bình tăng bao nhiêu Pa?',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 4. Lời giải: Đẳng tích: $T_{1} = 273 + 33 = 306\\ \\mathrm{K}$; $T_{2} = 273 + 37 = 310\\ \\mathrm{K}$. $p_{2} = \\frac{p_{1}\\cdot T_{2}}{T_{1}} = \\frac{300\\cdot 310}{306} \\approx 304\\ \\mathrm{Pa} (303{,}9\\ \\mathrm{Pa})$. $\\Delta p = p_{2} - p_{1} \\approx 304 - 300 = 4\\ \\mathrm{Pa}$ (chính xác 3,9 Pa, làm tròn 4).',
  },
  {
    id: 'vl12_tl_2',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Cho một bình kín. Khi áp suất tăng 4 lần thì nhiệt độ trong bình tăng thêm 900 K, thể tích không đổi. Hỏi nhiệt độ ban đầu của khí trong bình là bao nhiêu $^{\\circ}\\mathrm{C}$?',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 27. Lời giải: Đẳng tích: $\\frac{p_{2}}{p_{1}} = \\frac{T_{2}}{T_{1}} = 4$ nên $T_{2} = 4T_{1}$. $T_{2} = T_{1} + 900$ nên $4T_{1} = T_{1} + 900$, suy ra $T_{1} = 300\\ \\mathrm{K}$. $t_{1} = 300 - 273 = 27^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tl_3',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một săm xe máy được bơm không khí ở $20^{\\circ}\\mathrm{C}$ tới áp suất 2 atm. Săm chỉ có thể chịu được áp suất tối đa bằng 2,5 atm. Bỏ qua sự nở nhiệt của săm. Nhiệt độ của không khí trong săm có thể có giá trị lớn nhất bằng bao nhiêu $^{\\circ}\\mathrm{C}$ để săm không bị nổ?',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 93. Lời giải: Đẳng tích: $T_{1} = 273 + 20 = 293\\ \\mathrm{K}$, $p_{1} = 2\\ \\mathrm{atm}$, $p_{2} \\le 2{,}5\\ \\mathrm{atm}$. $T_{2} = \\frac{T_{1}\\cdot p_{2}}{p_{1}} = \\frac{293\\cdot 2{,}5}{2} = 366{,}25\\ \\mathrm{K}$. $t_{2} = 366{,}25 - 273 = 93{,}25^{\\circ}\\mathrm{C}$ nên nhiệt độ lớn nhất khoảng $93^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'vl12_tl_4',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một học sinh tiến hành thí nghiệm khảo sát sự phụ thuộc của áp suất p theo nhiệt độ tuyệt đối T theo sơ đồ như hình bên. Trong đó, bình thủy tinh hình cầu có nút kín, trong có chứa khí được nối thông với áp kế qua một ống nhỏ. Bình thủy tinh được nhúng trong một bình nước, nhiệt độ của nước được đo bởi một nhiệt kế. Đun nóng từ từ nước trong bình rồi ghi lại giá trị nhiệt độ t được chỉ bởi nhiệt kế và áp suất p được chỉ bởi áp kế thu được kết quả ở bảng sau:\n\n| $t\\ (^{\\circ}\\mathrm{C})$ | 28 | 58 | 75 |\n|---|---|---|---|\n| $T\\ (\\mathrm{K})$ | | | |\n| $p\\ (\\times 10^{5}\\ \\mathrm{Pa})$ | 1,00 | 1,10 | 1,15 |\n| $\\frac{p}{T}\\ (\\mathrm{Pa/K})$ | | | |\n\nTỉ số $\\frac{p}{T}$ có giá trị trung bình xấp xỉ (làm tròn đến phần nguyên) bằng bao nhiêu $\\mathrm{Pa/K}$?',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 332. Lời giải: Đổi T = t + 273: 301 K; 331 K; 348 K. $\\frac{p}{T}$ lần lượt: $\\frac{1{,}00\\cdot 10^{5}}{301} = 332{,}23$; $\\frac{1{,}10\\cdot 10^{5}}{331} = 332{,}33$; $\\frac{1{,}15\\cdot 10^{5}}{348} = 330{,}46 (\\mathrm{Pa/K})$. Giá trị trung bình: $(332{,}23 + 332{,}33 + 330{,}46)/3 \\approx 331{,}67 \\approx 332\\ \\mathrm{Pa/K}$.',
  },
  {
    id: 'vl12_tl_5',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một bình chứa 14 g khí Nitrogen ở nhiệt độ $27^{\\circ}\\mathrm{C}$ và áp suất 1 atm. Sau khi nung nóng, áp suất trong bình chứa khí tăng lên tới 5 atm. Biết nhiệt dung riêng đẳng tích của Nitrogen bằng $742\\ \\mathrm{J/(kg.K)}$. Coi sự nở vì nhiệt của bình là không đáng kể. Độ tăng nội năng của khối khí trong quá trình nói trên bằng bao nhiêu kJ? (làm tròn đến một chữ số sau dấu phẩy thập phân).',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 12,5. Lời giải: Đẳng tích: $\\frac{p_{2}}{p_{1}} = \\frac{T_{2}}{T_{1}}$ nên $T_{2} = \\frac{300\\cdot 5}{1} = 1500\\ \\mathrm{K}$, $\\Delta T = 1200\\ \\mathrm{K}$. $Q = m\\cdot c_{V}\\cdot \\Delta T = 0{,}014\\cdot 742\\cdot 1200 \\approx 12 465{,}6\\ \\mathrm{J}$. V không đổi nên A = 0; $\\Delta U = A + Q = Q \\approx 12 465{,}6\\ \\mathrm{J} \\approx 12{,}5$ kJ.',
  },
  {
    id: 'vl12_tl_6',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Bài toán đẳng tích & Áp suất',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một xi lanh có pit-tông kín, bên trong có 20 cm³ không khí ở $27^{\\circ}\\mathrm{C}$, áp suất 1 atm. Người ta truyền nhiệt cho khối khí theo hai giai đoạn: ban đầu, thả pit-tông tự do để khối khí giãn đẳng áp đến thể tích 30 cm³; sau đó cố định pit-tông đến khi áp suất của khí trong xi lanh bằng 1,2 atm thì dừng lại. Nhiệt độ cuối cùng của khối khí trong xi lanh bằng bao nhiêu $^{\\circ}\\mathrm{C}$?',
    options: [
      'Nhập giá trị số (nguyên hoặc thập phân)'
    ],
    answer: 'Đáp án chuẩn: 267. Lời giải: Trạng thái 1: $p_{1} = 1\\ \\mathrm{atm}$, $V_{1} = 20\\ \\mathrm{cm^{3}}$, $T_{1} = 300\\ \\mathrm{K}$. Trạng thái 2: $p_{2} = 1\\ \\mathrm{atm}$, $V_{2} = 30\\ \\mathrm{cm^{3}}$, $T_{2}$. Giai đoạn 1 đẳng áp: $\\frac{T_{2}}{T_{1}} = \\frac{V_{2}}{V_{1}}$ nên $T_{2} = \\frac{300\\cdot 30}{20} = 450\\ \\mathrm{K}$. Trạng thái 3: $p_{3} = 1{,}2\\ \\mathrm{atm}$, $V_{3} = 30\\ \\mathrm{cm^{3}}$, $T_{3}$. Giai đoạn 2 (từ trạng thái 2 sang 3) là đẳng tích: $\\frac{T_{3}}{T_{2}} = \\frac{p_{3}}{p_{2}}$ nên $T_{3} = 450\\cdot 1{,}2 = 540\\ \\mathrm{K}$. $t_{3} = 540 - 273 = 267^{\\circ}\\mathrm{C}$.',
  },
  {
    id: 'toan12_tn_1',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Tính đơn điệu của hàm số',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Cho hàm số y = f(x) có bảng xét dấu đạo hàm f\'(x) đổi dấu từ dương sang âm khi qua điểm x = 2. Khẳng định nào sau đây đúng?',
    options: [
      'Hàm số đạt cực đại tại x = 2',
      'Hàm số đạt cực tiểu tại x = 2',
      'Hàm số đồng biến trên R',
      'Hàm số nghịch biến trên R'
    ],
    answer: 'Đáp án đúng: A (Hàm số đạt cực đại tại x = 2). Đạo hàm đổi dấu từ (+) sang (-) khi qua x = 2 nên x = 2 là điểm cực đại.',
    image: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 140" width="450" height="140" style="background:%23ffffff;font-family:sans-serif;font-size:13px">  <rect width="100%" height="100%" fill="%23f9fafb" rx="6" stroke="%23e5e7eb"/>  <line x1="60" y1="10" x2="60" y2="130" stroke="%2394a3b8" stroke-width="1.5"/>  <line x1="10" y1="45" x2="440" y2="45" stroke="%23cbd5e1" stroke-width="1"/>  <line x1="10" y1="80" x2="440" y2="80" stroke="%23cbd5e1" stroke-width="1"/>  <text x="30" y="32" font-weight="bold" fill="%231e293b" text-anchor="middle">x</text>  <text x="30" y="67" font-weight="bold" fill="%231e293b" text-anchor="middle">f\'(x)</text>  <text x="30" y="112" font-weight="bold" fill="%231e293b" text-anchor="middle">f(x)</text>  <text x="85" y="32" fill="%23475569">-∞</text>  <text x="180" y="32" fill="%230f766e" font-weight="bold">0</text>  <text x="300" y="32" fill="%230f766e" font-weight="bold">2</text>  <text x="410" y="32" fill="%23475569">+∞</text>  <text x="135" y="67" fill="%23dc2626" font-weight="bold">+</text>  <text x="180" y="67" fill="%23475569">0</text>  <text x="240" y="67" fill="%232563eb" font-weight="bold">-</text>  <text x="300" y="67" fill="%23475569">0</text>  <text x="360" y="67" fill="%23dc2626" font-weight="bold">+</text>  <!-- Mũi tên f(x) -->  <path d="M 85 120 L 175 92" fill="none" stroke="%230f766e" stroke-width="2" marker-end="url(%23arr)"/>  <path d="M 185 92 L 295 125" fill="none" stroke="%230f766e" stroke-width="2"/>  <path d="M 305 125 L 415 92" fill="none" stroke="%230f766e" stroke-width="2"/>  <text x="180" y="90" font-weight="bold" fill="%230f766e" text-anchor="middle">5</text>  <text x="300" y="132" font-weight="bold" fill="%230f766e" text-anchor="middle">1</text></svg>',
    imageCaption: 'Bảng biến thiên của hàm số f(x)',
  },
  {
    id: 'toan12_tn_2',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Giá trị lớn nhất và nhỏ nhất',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Giá trị nhỏ nhất của hàm số f(x) = x³ - 3x + 2 trên đoạn [0; 2] bằng bao nhiêu?',
    options: [
      '0',
      '2',
      '4',
      '-2'
    ],
    answer: 'Đáp án đúng: A (0). Ta có f\'(x) = 3x² - 3 = 0 ⇔ x = 1 ∈ [0; 2]. f(0) = 2, f(1) = 0, f(2) = 4 ⇒ min = 0.',
  },
  {
    id: 'toan12_tn_3',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Đường tiệm cận của đồ thị hàm số',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Đường tiệm cận ngang của đồ thị hàm số y = (2x - 1) / (x + 3) là đường thẳng:',
    options: [
      'y = 2',
      'x = -3',
      'y = -1/3',
      'x = 2'
    ],
    answer: 'Đáp án đúng: A (y = 2). lim (x→±∞) y = 2 nên đường tiệm cận ngang là y = 2.',
    image: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 200" width="280" height="200" style="background:%23ffffff;font-family:sans-serif;font-size:11px">  <rect width="100%" height="100%" fill="%23f9fafb" rx="6" stroke="%23e5e7eb"/>  <!-- Trục toạ độ -->  <line x1="20" y1="120" x2="260" y2="120" stroke="%2364748b" stroke-width="1.5"/>  <polygon points="260,117 267,120 260,123" fill="%2364748b"/>  <text x="260" y="112" fill="%2364748b" font-weight="bold">x</text>  <line x1="140" y1="185" x2="140" y2="15" stroke="%2364748b" stroke-width="1.5"/>  <polygon points="137,15 140,8 143,15" fill="%2364748b"/>  <text x="148" y="18" fill="%2364748b" font-weight="bold">y</text>  <text x="128" y="134" fill="%2364748b">O</text>  <!-- Điểm cực trị -->  <circle cx="100" cy="60" r="3" fill="%23dc2626"/>  <circle cx="180" cy="140" r="3" fill="%232563eb"/>  <line x1="100" y1="60" x2="100" y2="120" stroke="%23cbd5e1" stroke-dasharray="2,2"/>  <line x1="100" y1="60" x2="140" y2="60" stroke="%23cbd5e1" stroke-dasharray="2,2"/>  <text x="94" y="133" fill="%23475569">-1</text>  <text x="146" y="64" fill="%23475569">2</text>  <!-- Đường cong bậc 3 -->  <path d="M 50 180 C 80 50 100 50 140 100 C 170 140 190 150 230 20" fill="none" stroke="%230f766e" stroke-width="2.5"/></svg>',
    imageCaption: 'Đồ thị hàm số y = f(x)',
  },
  {
    id: 'toan12_tn_4',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Tọa độ vectơ trong không gian',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, cho hai vectơ a = (1; 2; -1) và b = (2; 0; 3). Tọa độ của vectơ u = 2a + b là:',
    options: [
      '(4; 4; 1)',
      '(4; 2; 2)',
      '(3; 2; 2)',
      '(0; 4; -5)'
    ],
    answer: 'Đáp án đúng: A ((4; 4; 1)). 2a = (2; 4; -2) ⇒ 2a + b = (2+2; 4+0; -2+3) = (4; 4; 1).',
  },
  {
    id: 'toan12_tn_5',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Phương trình mặt cầu',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, mặt cầu (S): (x - 1)² + (y + 2)² + (z - 3)² = 16 có bán kính bằng:',
    options: [
      '4',
      '16',
      '8',
      '2'
    ],
    answer: 'Đáp án đúng: A (4). Bán kính R = √16 = 4.',
  },
  {
    id: 'toan12_tn_6',
    grade: 'Lớp 12',
    chapter: 'Chương 3: Nguyên hàm & Tích phân',
    topic: 'Nguyên hàm cơ bản',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Họ nguyên hàm của hàm số f(x) = e^(2x) là:',
    options: [
      '(1/2)e^(2x) + C',
      '2e^(2x) + C',
      'e^(2x) + C',
      '(1/2)e^x + C'
    ],
    answer: 'Đáp án đúng: A ((1/2)e^(2x) + C). ∫e^(ax+b)dx = (1/a)e^(ax+b) + C.',
  },
  {
    id: 'toan12_tn_7',
    grade: 'Lớp 12',
    chapter: 'Chương 3: Nguyên hàm & Tích phân',
    topic: 'Tích phân xác định',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Tích phân I = ∫[0 đến 1] (2x + 1) dx có giá trị bằng:',
    options: [
      '2',
      '1',
      '3',
      '0'
    ],
    answer: 'Đáp án đúng: A (2). I = [x² + x] từ 0 đến 1 = 1 + 1 = 2.',
  },
  {
    id: 'toan12_tn_8',
    grade: 'Lớp 12',
    chapter: 'Chương 4: Xác suất có điều kiện',
    topic: 'Xác suất cổ điển & Quy tắc nhân',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Gieo một con xúc xắc cân đối và đồng chất 2 lần. Xác suất để tổng số chấm xuất hiện bằng 7 là:',
    options: [
      '1/6',
      '1/12',
      '7/36',
      '5/36'
    ],
    answer: 'Đáp án đúng: A (1/6). Các cặp có tổng bằng 7 là (1,6),(2,5),(3,4),(4,3),(5,2),(6,1) có 6 kết quả thuận lợi ⇒ P = 6/36 = 1/6.',
  },
  {
    id: 'toan12_tn_9',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Góc giữa hai vectơ',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, cho vectơ u = (1; 0; 1) và v = (0; 1; 1). Cosin góc giữa u và v bằng:',
    options: [
      '1/2',
      '√2/2',
      '√3/2',
      '0'
    ],
    answer: 'Đáp án đúng: A (1/2). u.v = 1, |u| = √2, |v| = √2 ⇒ cos(u,v) = 1/(√2.√2) = 1/2.',
  },
  {
    id: 'toan12_tn_10',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Khảo sát hàm số bậc ba',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Đồ thị hàm số y = -x³ + 3x² - 2 có điểm uốn là:',
    options: [
      '(1; 0)',
      '(0; -2)',
      '(2; 2)',
      '(-1; 2)'
    ],
    answer: 'Đáp án đúng: A ((1; 0)). y\' = -3x² + 6x, y\'\' = -6x + 6 = 0 ⇔ x = 1 ⇒ y = 0.',
  },
  {
    id: 'toan12_tn_11',
    grade: 'Lớp 12',
    chapter: 'Chương 3: Nguyên hàm & Tích phân',
    topic: 'Diện tích hình phẳng',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Diện tích hình phẳng giới hạn bởi đồ thị hàm số y = x² và đường thẳng y = 2x là:',
    options: [
      '4/3',
      '2/3',
      '2',
      '4'
    ],
    answer: 'Đáp án đúng: A (4/3). x² = 2x ⇔ x = 0 hoặc x = 2. S = ∫[0 đến 2] (2x - x²)dx = [x² - x³/3] từ 0 đến 2 = 4 - 8/3 = 4/3.',
  },
  {
    id: 'toan12_tn_12',
    grade: 'Lớp 12',
    chapter: 'Chương 4: Xác suất có điều kiện',
    topic: 'Công thức Bayes',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Cho hai biến cố A và B độc lập với P(A) = 0,4 và P(B) = 0,5. Xác suất P(A ∩ B) bằng:',
    options: [
      '0,20',
      '0,90',
      '0,10',
      '0,50'
    ],
    answer: 'Đáp án đúng: A (0,20). Do A và B độc lập nên P(A ∩ B) = P(A).P(B) = 0,4 × 0,5 = 0,20.',
  },
  {
    id: 'toan12_ds_1',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Khảo sát hàm phân thức hữu tỉ',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Cho hàm số y = (x² - 2x + 2) / (x - 1) có đồ thị (C).',
    options: [
      'a) Tập xác định của hàm số là D = R \\ {1}',
      'b) Đồ thị (C) có tiệm cận đứng là đường thẳng x = 1',
      'c) Đồ thị (C) có tiệm cận xiên là đường thẳng y = x - 1',
      'd) Hàm số có 2 điểm cực trị nằm về hai phía của trục tung'
    ],
    answer: 'Đáp án: a) Đúng (Mẫu khác 0 ⇒ x ≠ 1), b) Đúng (lim x→1 y = ∞), c) Đúng (y = x - 1 + 1/(x-1)), d) Sai (x cực trị là 0 và 2, nằm cùng phía bên phải trục tung).',
  },
  {
    id: 'toan12_ds_2',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Phương trình mặt phẳng & đường thẳng',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, cho mặt phẳng (P): 2x - y + 2z - 6 = 0 và điểm A(1; 2; 3).',
    options: [
      'a) Vectơ n = (2; -1; 2) là một vectơ pháp tuyến của (P)',
      'b) Điểm A(1; 2; 3) thuộc mặt phẳng (P)',
      'c) Khoảng cách từ điểm O(0; 0; 0) đến mặt phẳng (P) bằng 2',
      'd) Mặt phẳng (Q) song song với (P) và đi qua A có phương trình 2x - y + 2z - 6 = 0'
    ],
    answer: 'Đáp án: a) Đúng (Hệ số x, y, z là 2, -1, 2), b) Đúng (2(1) - 2 + 2(3) - 6 = 0), c) Đúng (d(O,P) = |-6|/√(2²+(-1)²+2²) = 6/3 = 2), d) Sai (Điểm A thuộc (P) nên mặt phẳng qua A trùng với (P), không thể song song).',
  },
  {
    id: 'toan12_ds_3',
    grade: 'Lớp 12',
    chapter: 'Chương 3: Nguyên hàm & Tích phân',
    topic: 'Ứng dụng tích phân tính thể tích',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Cho hình phẳng (H) giới hạn bởi đường cong y = √x, trục hoành và đường thẳng x = 4.',
    options: [
      'a) Diện tích hình phẳng (H) bằng 16/3',
      'b) Khi quay (H) quanh trục Ox tạo thành khối tròn xoay có thể tích V = 8π',
      'c) Nếu quay quanh trục Oy, thể tích khối tròn xoay bằng 128π/5',
      'd) Đường thẳng x = k (0 < k < 4) chia đôi diện tích (H) khi k = 2'
    ],
    answer: 'Đáp án: a) Đúng (S = ∫[0 đến 4] √x dx = [2/3 x^(3/2)] từ 0 đến 4 = 16/3), b) Đúng (V = π ∫[0 đến 4] x dx = π [x²/2] từ 0 đến 4 = 8π), c) Đúng (V_y = π ∫[0 đến 2] (4² - y⁴)dy = 128π/5), d) Sai (k^(3/2) = 1/2 . 4^(3/2) = 4 ⇒ k = 4^(2/3) ≈ 2.52).',
  },
  {
    id: 'toan12_ds_4',
    grade: 'Lớp 12',
    chapter: 'Chương 4: Xác suất có điều kiện',
    topic: 'Xác suất toàn phần & thực tế',
    kind: 'Đúng / Sai 4 ý',
    source: 'Kho chung chuẩn hóa',
    stem: 'Một phân xưởng có hai máy cùng sản xuất một loại chi tiết. Máy I sản xuất 60% sản lượng, tỷ lệ phế phẩm là 2%. Máy II sản xuất 40% sản lượng, tỷ lệ phế phẩm là 3%. Chọn ngẫu nhiên một chi tiết.',
    options: [
      'a) Xác suất chi tiết chọn được do máy I sản xuất là 0,6',
      'b) Xác suất chi tiết chọn được là phế phẩm bằng 0,024',
      'c) Nếu chi tiết chọn được là phế phẩm, xác suất nó do máy I sản xuất bằng 0,5',
      'd) Tỷ lệ chính phẩm chung của toàn phân xưởng đạt 97,6%'
    ],
    answer: 'Đáp án: a) Đúng (P(M1) = 0,6), b) Đúng (P(A) = 0,6 × 0,02 + 0,4 × 0,03 = 0,012 + 0,012 = 0,024), c) Đúng (P(M1|A) = 0,012 / 0,024 = 0,5), d) Đúng (1 - 0,024 = 0,976 = 97,6%).',
  },
  {
    id: 'toan12_tl_1',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Bài toán tối ưu thực tế',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Người ta muốn rào một mảnh đất hình chữ nhật có một cạnh giáp bờ sông (không cần rào cạnh này). Chiều dài hàng rào sẵn có là 100 m. Diện tích lớn nhất của mảnh đất rào được bằng bao nhiêu mét vuông?',
    options: [
      'Nhập giá trị nguyên'
    ],
    answer: 'Đáp án chuẩn: 1250 (Nếu gọi cạnh vuông góc với sông là x thì cạnh song song là 100 - 2x. Diện tích S(x) = x(100 - 2x) = -2x² + 100x đạt max tại x = 25 ⇒ S_max = 25 × 50 = 1250 m²).',
  },
  {
    id: 'toan12_tl_2',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Khoảng cách giữa hai điểm trong Oxyz',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, cho điểm M(2; 3; -1) và mặt phẳng (P): x + 2y - 2z + 5 = 0. Khoảng cách từ M đến mặt phẳng (P) bằng bao nhiêu?',
    options: [
      'Nhập số nguyên hoặc thập phân'
    ],
    answer: 'Đáp án chuẩn: 5 (d(M,P) = |2 + 2(3) - 2(-1) + 5| / √(1² + 2² + (-2)²) = |2 + 6 + 2 + 5| / 3 = 15 / 3 = 5).',
  },
  {
    id: 'toan12_tl_3',
    grade: 'Lớp 12',
    chapter: 'Chương 3: Nguyên hàm & Tích phân',
    topic: 'Tích phân từng phần',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Biết tích phân I = ∫[0 đến 1] x.e^x dx = a.e + b (với a, b là các số nguyên). Tính giá trị của biểu thức S = a + b.',
    options: [
      'Nhập số nguyên'
    ],
    answer: 'Đáp án chuẩn: 1 (Đặt u = x, dv = e^x dx ⇒ I = [x.e^x] từ 0 đến 1 - ∫e^x dx = e - (e - 1) = 1 ⇒ a = 0, b = 1 hoặc dạng tổng quát: I = 1 ⇒ S = 1).',
  },
  {
    id: 'toan12_tl_4',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Ứng dụng đạo hàm',
    topic: 'Số điểm cực trị của hàm số',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Tìm số điểm cực trị của hàm số y = x⁴ - 8x² + 5.',
    options: [
      'Nhập số nguyên'
    ],
    answer: 'Đáp án chuẩn: 3 (y\' = 4x³ - 16x = 4x(x² - 4) = 0 ⇔ x = 0, x = ±2. Đạo hàm đổi dấu 3 lần qua 3 nghiệm phân biệt nên có 3 cực trị).',
  },
  {
    id: 'toan12_tl_5',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Vectơ & Tọa độ Oxyz',
    topic: 'Bán kính mặt cầu ngoại tiếp',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Trong không gian Oxyz, cho tứ diện OABC với A(3; 0; 0), B(0; 4; 0), C(0; 0; 12). Bán kính mặt cầu ngoại tiếp tứ diện OABC bằng bao nhiêu?',
    options: [
      'Nhập số thập phân'
    ],
    answer: 'Đáp án chuẩn: 6,5 (Do OA, OB, OC đôi một vuông góc nên R = √(OA² + OB² + OC²) / 2 = √(3² + 4² + 12²) / 2 = √169 / 2 = 13 / 2 = 6,5).',
  },
  {
    id: 'toan12_tl_6',
    grade: 'Lớp 12',
    chapter: 'Chương 4: Xác suất có điều kiện',
    topic: 'Bài toán xác suất thi đỗ',
    kind: 'Trả lời ngắn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Hai bạn An và Bình độc lập tham gia một kỳ thi. Xác suất thi đỗ của An là 0,8 và của Bình là 0,7. Xác suất để có đúng một bạn thi đỗ bằng bao nhiêu?',
    options: [
      'Nhập số thập phân'
    ],
    answer: 'Đáp án chuẩn: 0,38 (P = P(An đỗ).P(Bình trượt) + P(An trượt).P(Bình đỗ) = 0,8 × 0,3 + 0,2 × 0,7 = 0,24 + 0,14 = 0,38).',
  },
  {
    id: 'q4',
    grade: 'Lớp 8',
    chapter: 'Chương 2: Hàm số',
    topic: 'Hàm số & Đồ thị',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    stem: 'Đồ thị hàm số y = 2x - 4 cắt trục tung tại điểm có tung độ bằng:',
    options: [
      '-4',
      '2',
      '4',
      '-2'
    ],
    answer: 'Đáp án đúng: A (-4). Thay x = 0 ⇒ y = -4.',
  },
  {
    id: 'q5',
    grade: 'Lớp 8',
    chapter: 'Chương 3: Phương trình',
    topic: 'Phương trình bậc hai',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Bài tự soạn',
    stem: 'Nghiệm của phương trình x² - 5x + 6 = 0 là:',
    options: [
      'x = 2 hoặc x = 3',
      'x = -2 hoặc x = -3',
      'x = 1 hoặc x = 6',
      'Vô nghiệm'
    ],
    answer: 'Đáp án đúng: A (x = 2; x = 3 vì 2 + 3 = 5 và 2 × 3 = 6).',
  },
  {
    id: 'q8',
    grade: 'Lớp 8',
    chapter: 'Chương 3: Phương trình',
    topic: 'Phương trình bậc hai',
    kind: 'Trả lời ngắn',
    source: 'Bài tự soạn',
    stem: 'Tìm giá trị tham số m để phương trình x² - 6x + m = 0 có nghiệm kép.',
    options: [
      'Nhập giá trị của m'
    ],
    answer: 'Đáp án chuẩn: m = 9 (Δ\' = 9 - m = 0 ⇒ m = 9).',
  },
  {
    id: 'vl12_tn_lock',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Trắc nghiệm nhiều lựa chọn',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-dangtich',
    lockOptions: true,
    part: 1,
    points: 0.25,
    stem: 'Khi nói về định luật Sác-lơ cho một lượng khí lí tưởng xác định, nhận định nào sau đây là chính xác?',
    options: [
      'Áp suất tỉ lệ thuận với nhiệt độ tuyệt đối $T$ khi thể tích $V$ không đổi.',
      'Đường đẳng tích kéo dài đi qua gốc tọa độ trong hệ tọa độ $(p, T)$.',
      'Cả A và B đều đúng.',
      'Cả A và B đều sai.'
    ],
    answer: 'Đáp án đúng: C (Cả A và B đều đúng. Câu này khóa không đảo phương án để bảo toàn tính logic).',
  },
  {
    id: 'vl12_dk_1',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Điền khuyết',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-dangtich',
    part: 3,
    points: 0.5,
    stem: 'Trong quá trình đẳng tích của một lượng khí xác định, áp suất $p$ tỉ lệ thuận với [1]. Khi nhiệt độ tuyệt đối tăng gấp đôi thì áp suất của khối khí [2].',
    options: [
      '[1] nhiệt độ tuyệt đối T',
      '[2] tăng gấp 2 lần'
    ],
    answer: 'Đáp án chuẩn: [1] nhiệt độ tuyệt đối; [2] tăng gấp 2 lần (hệ thức $\\frac{p_1}{T_1} = \\frac{p_2}{T_2}$).',
  },
  {
    id: 'vl12_essay_1',
    grade: 'Lớp 12',
    chapter: 'Chương 2: Khí lí tưởng',
    topic: 'Quá trình đẳng tích',
    kind: 'Tự luận',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-phys-12',
    chapterId: 'chap-phys-dangtich',
    part: 3,
    points: 1.0,
    stem: 'Một khối khí lí tưởng có thể tích không đổi chứa trong bình kín ở nhiệt độ $27^\\circ\\text{C}$ và áp suất ban đầu $p_1 = 1{,}5\\text{ atm}$. Nung nóng khí đến $127^\\circ\\text{C}$.\na) Tính áp suất $p_2$ của khối khí sau khi nung nóng.\nb) Vẽ đường biến thiên trạng thái trong hệ tọa độ $(p, T)$.',
    options: [
      'Học sinh trình bày tự luận ra giấy, chụp ảnh nộp bài'
    ],
    answer: 'Lời giải chi tiết: Ta có $T_1 = 27 + 273 = 300\\text{ K}$, $T_2 = 127 + 273 = 400\\text{ K}$. Quá trình đẳng tích: $\\frac{p_1}{T_1} = \\frac{p_2}{T_2} \\implies p_2 = 1{,}5 \\cdot \\frac{400}{300} = 2{,}0\\text{ atm}$.',
  },
  {
    id: 'math12_dk_1',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Khảo sát hàm số',
    topic: 'Cực trị của hàm số',
    kind: 'Điền khuyết',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-math-12',
    chapterId: 'chap-math-cuctri',
    part: 3,
    points: 0.5,
    stem: 'Cho hàm số $y = f(x)$ liên tục trên khoảng $(a, b)$. Điểm $x_0$ được gọi là điểm cực đại nếu đạo hàm $f\'(x)$ đổi dấu từ [1] sang [2] khi $x$ đi qua $x_0$.',
    options: [
      '[1] dương',
      '[2] âm'
    ],
    answer: 'Đáp án chuẩn: [1] dương; [2] âm (dấu đạo hàm đi từ + sang -).',
  },
  {
    id: 'math12_tl_1',
    grade: 'Lớp 12',
    chapter: 'Chương 1: Khảo sát hàm số',
    topic: 'Cực trị của hàm số',
    kind: 'Tự luận',
    source: 'Kho chung chuẩn hóa',
    courseId: 'course-math-12',
    chapterId: 'chap-math-cuctri',
    part: 3,
    points: 1.0,
    stem: 'Cho hàm số $y = x^3 - 3mx^2 + 4m^3$. Tìm tất cả các giá trị của tham số $m$ để đồ thị hàm số có hai điểm cực trị $A$ và $B$ sao cho tam giác $OAB$ có diện tích bằng $4$.',
    options: [
      'Học sinh trình bày tự luận các bước và biện luận tham số m'
    ],
    answer: 'Lời giải chi tiết: $y\' = 3x(x - 2m) = 0 \\implies x_1 = 0, x_2 = 2m$. Điều kiện có 2 cực trị: $m \\neq 0$. Toạ độ $A(0, 4m^3), B(2m, 0)$. Diện tích tam giác $S_{OAB} = \\frac{1}{2} |4m^3| \\cdot |2m| = 4m^4 = 4 \\implies m = \\pm 1$.',
  },
]

export const INITIAL_ANNOUNCEMENTS = [
  { id: 'a1', pinned: true, category: 'Lịch kiểm tra', targetClass: 'Lớp 12A1', title: 'Mở đề Thi thử THPT số 02 vào tối Thứ Năm (20:00 – 21:00)', body: 'Các em chuẩn bị giấy nháp và máy tính cầm tay. Đúng 20:00 đề tự mở và 21:00 hệ thống tự thu bài.', attachment: 'De-cuong-on-tap-HK1.pdf', createdAt: 'Hôm nay · 07:45', seen: 39, total: 44 },
  { id: 'a2', pinned: false, category: 'Nhắc bài tập', targetClass: 'Lớp 8B', title: 'Nhắc hoàn thành Bài tự luyện về nhà trước Chủ nhật', body: 'Các em lưu ý xem lại video hướng dẫn đổi đơn vị km/h sang m/s trước khi nộp bài.', attachment: '', createdAt: 'Hôm qua · 19:30', seen: 35, total: 42 },
]

// Trợ giảng đã xóa bỏ hoàn toàn khỏi hệ thống theo AL-08 (không còn vai trò trợ giảng)

export const ADMIN_MODERATION_LIST = [
  { id: 'mod1', title: 'Đề thi thử THPT Vật lí 2026 — Chuẩn 18-4-6 (Sóng ánh sáng)', author: 'Thầy Phạm Đức Huy', kind: 'Đề thi thử THPT', grade: 'Khối 12', questions: 28, submittedAt: 'Hôm nay · 07:10', status: 'pending' as 'pending' | 'approved' | 'rejected', note: 'Đã đủ đáp án chi tiết 4 ý cho toàn bộ Phần II và lời giải tự luận rút gọn.' },
  { id: 'mod2', title: 'Bài giảng tương tác: Hàm số bậc nhất & Đồ thị', author: 'Cô Lê Thu Hà', kind: 'Bài giảng', grade: 'Khối 8', questions: 10, submittedAt: 'Hôm qua · 19:40', status: 'pending' as 'pending' | 'approved' | 'rejected', note: 'Minh họa trực quan 3 bước vẽ đường thẳng y = ax + b.' },
]

export const ADMIN_WEEK_STATS = [
  { day: 'T2', visits: 112, subs: 68 },
  { day: 'T3', visits: 118, subs: 74 },
  { day: 'T4', visits: 109, subs: 62 },
  { day: 'T5', visits: 121, subs: 89 },
  { day: 'T6', visits: 115, subs: 79 },
  { day: 'T7', visits: 124, subs: 96 },
  { day: 'CN', visits: 119, subs: 84 },
]

export interface ScheduleSlot {
  id: string
  day: string
  date: string
  weekOffset: number
  time: string
  className: string
  topic: string
  room: string
  status: 'Đã dạy' | 'Hôm nay' | 'Sắp tới'
}

export const SCHEDULE_WEEKS = [
  { offset: -1, label: 'Tuần 02 – 08 tháng 11, 2026', rangeText: 'Tuần từ Thứ 2, 02/11/2026 đến Chủ nhật, 08/11/2026' },
  { offset: 0, label: 'Tuần 09 – 15 tháng 11, 2026', rangeText: 'Tuần từ Thứ 2, 09/11/2026 đến Chủ nhật, 15/11/2026' },
  { offset: 1, label: 'Tuần 16 – 22 tháng 11, 2026', rangeText: 'Tuần từ Thứ 2, 16/11/2026 đến Chủ nhật, 22/11/2026' },
]

export const TEACHING_SCHEDULE: ScheduleSlot[] = [
  // Tuần hiện tại (offset 0)
  { id: 'sc1', day: 'Thứ 2', date: '09/11/2026', weekOffset: 0, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Giao thoa ánh sáng & Luyện đề 18–4–6', room: 'Phòng P201', status: 'Đã dạy' },
  { id: 'sc2', day: 'Thứ 3', date: '10/11/2026', weekOffset: 0, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Phương trình bậc hai & Định lý Vi-ét', room: 'Phòng P102', status: 'Hôm nay' },
  { id: 'sc3', day: 'Thứ 4', date: '11/11/2026', weekOffset: 0, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'Hệ phương trình chứa tham số m', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc3-conflict', day: 'Thứ 4', date: '11/11/2026', weekOffset: 0, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Ôn tập & Luyện đề thực chiến 18-4-6', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc4', day: 'Thứ 5', date: '12/11/2026', weekOffset: 0, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Kiểm tra 1 tiết Chương 3 + Chữa đề', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc5', day: 'Thứ 6', date: '13/11/2026', weekOffset: 0, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'Phụ đạo nhóm học sinh cần kèm riêng', room: 'Phòng P104', status: 'Sắp tới' },
  { id: 'sc6', day: 'Thứ 7', date: '14/11/2026', weekOffset: 0, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Thi thử THPT số 02 (20:00 tự mở đề)', room: 'Trực tuyến', status: 'Sắp tới' },
  { id: 'sc7', day: 'Chủ nhật', date: '15/11/2026', weekOffset: 0, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Chữa đề thi thử THPT & Tổng kết tuần', room: 'Trực tuyến', status: 'Sắp tới' },
  // Tuần trước (offset -1)
  { id: 'sc-1', day: 'Thứ 2', date: '02/11/2026', weekOffset: -1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Sóng dừng & Giao thoa sóng cơ', room: 'Phòng P201', status: 'Đã dạy' },
  { id: 'sc-2', day: 'Thứ 3', date: '03/11/2026', weekOffset: -1, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Áp suất. Áp suất chất lỏng', room: 'Phòng P102', status: 'Đã dạy' },
  { id: 'sc-3', day: 'Thứ 4', date: '04/11/2026', weekOffset: -1, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'Công và công suất cơ học', room: 'Phòng P102', status: 'Đã dạy' },
  { id: 'sc-4', day: 'Thứ 5', date: '05/11/2026', weekOffset: -1, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Luyện tập Hàm số & Đồ thị', room: 'Phòng P102', status: 'Đã dạy' },
  { id: 'sc-5', day: 'Thứ 6', date: '06/11/2026', weekOffset: -1, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'Ôn tập chương Áp suất', room: 'Phòng P104', status: 'Đã dạy' },
  { id: 'sc-6', day: 'Thứ 7', date: '07/11/2026', weekOffset: -1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Chữa đề thi thử THPT số 01', room: 'Phòng P201', status: 'Đã dạy' },
  { id: 'sc-7', day: 'Chủ nhật', date: '08/11/2026', weekOffset: -1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Phụ đạo chuyên đề Khó THPT', room: 'Trực tuyến', status: 'Đã dạy' },
  // Tuần tới (offset 1)
  { id: 'sc1-1', day: 'Thứ 2', date: '16/11/2026', weekOffset: 1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Dòng điện xoay chiều & Mạch RLC', room: 'Phòng P201', status: 'Sắp tới' },
  { id: 'sc1-2', day: 'Thứ 3', date: '17/11/2026', weekOffset: 1, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Điện năng và công suất điện', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc1-3', day: 'Thứ 4', date: '18/11/2026', weekOffset: 1, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'An toàn điện trong đời sống', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc1-4', day: 'Thứ 5', date: '19/11/2026', weekOffset: 1, time: '18:30 – 20:00', className: 'Lớp 8A', topic: 'Tổng kết chuyên đề Phương trình', room: 'Phòng P102', status: 'Sắp tới' },
  { id: 'sc1-5', day: 'Thứ 6', date: '20/11/2026', weekOffset: 1, time: '18:30 – 20:00', className: 'Lớp 8B', topic: 'Luyện tập bài toán thực tế', room: 'Phòng P104', status: 'Sắp tới' },
  { id: 'sc1-6', day: 'Thứ 7', date: '21/11/2026', weekOffset: 1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Tổng ôn Học kỳ I (Đề chuẩn 18–4–6)', room: 'Phòng P201', status: 'Sắp tới' },
  { id: 'sc1-7', day: 'Chủ nhật', date: '22/11/2026', weekOffset: 1, time: '19:30 – 21:00', className: 'Lớp 12A1', topic: 'Thi thử học kỳ 1 trực tuyến', room: 'Trực tuyến', status: 'Sắp tới' },
]

export const ADMIN_WEAK_TOPICS = [
  { topic: 'Câu Đúng/Sai 4 ý — Giao thoa sóng cơ', grade: 'Khối 12', wrongPct: 48, advice: 'Bổ sung buổi luyện phương pháp đếm cực đại cùng pha/ngược pha.' },
  { topic: 'Đổi đơn vị km/h → m/s trong bài toán Động năng', grade: 'Khối 8', wrongPct: 37, advice: 'Chèn nhắc nhở đổi đơn vị chuẩn ngay đầu đề bài tự luyện.' },
  { topic: 'Hệ phương trình chứa tham số m', grade: 'Khối 8', wrongPct: 31, advice: 'Tổ chức thêm 15 phút chữa mẫu trực tiếp đầu giờ học.' },
]

// ==========================================================================
// DỮ LIỆU MOCK CHUẨN HÓA THEO CƠ SỞ DỮ LIỆU APP THẬT (AL-01)
// ==========================================================================

// 1. Profiles: Người dùng (Học sinh, Giáo viên)
export const MOCK_PROFILES: Profile[] = [
  {
    id: 'teacher-duyanh',
    full_name: 'Thầy Duy Anh',
    role: 'teacher',
    grade: 12,
    subjects: ['Vật lý', 'Toán học'],
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'teacher-maiphuong',
    full_name: 'Cô Mai Phương',
    role: 'teacher',
    grade: 8,
    subjects: ['Toán học'],
    created_at: '2025-08-15T08:00:00Z',
  },
  {
    id: 'HS0001',
    full_name: 'Nguyễn Minh Khang',
    role: 'student',
    grade: 8,
    subjects: ['Toán học', 'Vật lý'],
    parent_name: 'Nguyễn Văn Minh',
    parent_phone: '0912 345 678',
    avatar: '0',
    streak: 14,
    joined: '05/09/2025',
    comment: 'Khang học rất chủ động, hoàn thành bài đúng hạn và có sự tiến bộ rõ rệt ở phần giải bài tập nâng cao.',
    created_at: '2025-09-05T08:00:00Z',
  },
  {
    id: 'HS0002',
    full_name: 'Trần Gia Hân',
    role: 'student',
    grade: 8,
    subjects: ['Toán học'],
    parent_name: 'Trần Văn Hoàng',
    parent_phone: '0988 765 432',
    avatar: '1',
    streak: 9,
    joined: '12/09/2025',
    comment: 'Cần chú ý hơn khi làm các bài toán thực tế chứa tham số.',
    created_at: '2025-09-12T08:00:00Z',
  },
  {
    id: 'HS0003',
    full_name: 'Lê Hoàng Nam',
    role: 'student',
    grade: 8,
    subjects: ['Toán học'],
    parent_name: 'Lê Thanh Bình',
    parent_phone: '0903 112 233',
    avatar: '2',
    streak: 5,
    joined: '18/09/2025',
    comment: 'Cần bổ trợ thêm phần biến đổi hằng đẳng thức.',
    created_at: '2025-09-18T08:00:00Z',
  },
  {
    id: 'HS0004',
    full_name: 'Trần Ngọc Ánh',
    role: 'student',
    grade: 12,
    subjects: ['Vật lý'],
    parent_name: 'Trần Quang Đạt',
    parent_phone: '0934 556 677',
    avatar: '3',
    streak: 21,
    joined: '01/08/2025',
    comment: 'Nắm chắc kiến thức Giao thoa sóng và Nhiệt học THPT.',
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'HS0005',
    full_name: 'Bùi Quốc Bảo',
    role: 'student',
    grade: 12,
    subjects: ['Vật lý'],
    parent_name: 'Bùi Đức Trọng',
    parent_phone: '0945 889 900',
    avatar: '4',
    streak: 18,
    joined: '05/08/2025',
    comment: 'Làm bài cẩn thận, điểm số ổn định trên 8.5.',
    created_at: '2025-08-05T08:00:00Z',
  },
]

// 2. StudentGroups: Nhóm / Lớp học (gồm nhóm 0 học sinh để test AL-05)
export const MOCK_STUDENT_GROUPS: StudentGroup[] = [
  {
    id: 'grp-12A1',
    teacher_id: 'teacher-duyanh',
    name: 'Lớp 12A1',
    note: 'Chuyên đề Vật lí 12 luyện thi THPT Quốc gia chất lượng cao',
    sort_order: 1,
    join_code: 'DA-12A1',
    schedule: 'Thứ 2 & Thứ 7 · 19:30',
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'grp-8A',
    teacher_id: 'teacher-duyanh',
    name: 'Lớp 8A',
    note: 'Toán học 8 nâng cao & Bồi dưỡng phương trình',
    sort_order: 2,
    join_code: 'DA-8A26',
    schedule: 'Thứ 3 & Thứ 5 · 18:30',
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'grp-8B',
    teacher_id: 'teacher-duyanh',
    name: 'Lớp 8B',
    note: 'Toán học 8 cơ bản & Kèm riêng từng nhóm học sinh',
    sort_order: 3,
    join_code: 'DA-8B26',
    schedule: 'Thứ 4 & Thứ 6 · 18:30',
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'grp-10L',
    teacher_id: 'teacher-duyanh',
    name: 'Lớp 10 Chuyên Lý (Mới)',
    note: 'Lớp mới chuẩn bị khai giảng, sẵn sàng nhận học sinh qua mã mời',
    sort_order: 4,
    join_code: 'DA-10L26',
    schedule: 'Chủ nhật · 08:30',
    created_at: '2026-11-15T08:00:00Z',
  },
]

// 3. TeacherStudents: Quan hệ Học sinh ↔ Giáo viên (Học sinh nhiều giáo viên)
export const MOCK_TEACHER_STUDENTS: TeacherStudent[] = [
  { teacher_id: 'teacher-duyanh', student_id: 'HS0001', group_id: 'grp-8A', joined_at: '2025-09-05T08:00:00Z' },
  { teacher_id: 'teacher-maiphuong', student_id: 'HS0001', group_id: undefined, joined_at: '2025-10-01T08:00:00Z' }, // Minh Khang học cả Cô Mai Phương
  { teacher_id: 'teacher-duyanh', student_id: 'HS0002', group_id: 'grp-8A', joined_at: '2025-09-12T08:00:00Z' },
  { teacher_id: 'teacher-duyanh', student_id: 'HS0003', group_id: 'grp-8B', joined_at: '2025-09-18T08:00:00Z' },
  { teacher_id: 'teacher-duyanh', student_id: 'HS0004', group_id: 'grp-12A1', joined_at: '2025-08-01T08:00:00Z' },
  { teacher_id: 'teacher-duyanh', student_id: 'HS0005', group_id: 'grp-12A1', joined_at: '2025-08-05T08:00:00Z' },
]

// 4. Courses: Khóa học (Phân rõ Kho chung vs Kho của tôi)
export const MOCK_COURSES: Course[] = [
  {
    id: 'course-phys-12',
    title: 'Chuyên đề Vật lí 12 — Luyện thi THPT Quốc Gia Chuẩn',
    subject: 'Vật lý',
    grade: 12,
    sort_order: 1,
    owner_id: null, // Kho chung admin
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'course-math-12',
    title: 'Toán học 12 — Khảo sát hàm số & Hình học không gian',
    subject: 'Toán học',
    grade: 12,
    sort_order: 2,
    owner_id: null, // Kho chung admin
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'course-phys-my',
    title: 'Bồi dưỡng Chuyên sâu Vật lí 12 Thầy Duy Anh',
    subject: 'Vật lý',
    grade: 12,
    sort_order: 3,
    owner_id: 'teacher-duyanh', // Kho của tôi
    created_at: '2025-09-10T08:00:00Z',
  },
  {
    id: 'course-math-8',
    title: 'Toán học 8 Cơ bản & Nâng cao',
    subject: 'Toán học',
    grade: 8,
    sort_order: 4,
    owner_id: 'teacher-duyanh', // Kho của tôi
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'course-chem-11',
    title: 'Hóa học 11 — Cân bằng hóa học & Hóa hữu cơ',
    subject: 'Hóa học',
    grade: 11,
    sort_order: 5,
    owner_id: null, // Kho chung admin
    created_at: '2025-08-01T08:00:00Z',
  },
]

// 5. Chapters: Chủ đề (Cây Khóa › Chương `section` › Chủ đề `title`)
export const MOCK_CHAPTERS: Chapter[] = [
  // Khóa Vật lí 12 Kho chung
  {
    id: 'chap-phys-dangtich',
    course_id: 'course-phys-12',
    section: 'Chương 2: Chất khí',
    title: 'Chủ đề 4: Quá trình đẳng tích & Định luật Sác-lơ',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 1,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'chap-phys-dangnhiet',
    course_id: 'course-phys-12',
    section: 'Chương 2: Chất khí',
    title: 'Chủ đề 3: Quá trình đẳng nhiệt & Định luật Bôi-lơ',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 2,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'chap-phys-nhiethoc',
    course_id: 'course-phys-12',
    section: 'Chương 1: Vật lí nhiệt',
    title: 'Chủ đề 1: Mô hình động học phân tử chất khí',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 3,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  // Khóa Toán 12 Kho chung
  {
    id: 'chap-math-cuctri',
    course_id: 'course-math-12',
    section: 'Chương 1: Ứng dụng đạo hàm',
    title: 'Chủ đề 2: Cực trị của hàm số',
    grade: 12,
    subject: 'Toán học',
    sort_order: 1,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'chap-math-dondieu',
    course_id: 'course-math-12',
    section: 'Chương 1: Ứng dụng đạo hàm',
    title: 'Chủ đề 1: Tính đơn điệu của hàm số',
    grade: 12,
    subject: 'Toán học',
    sort_order: 2,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  {
    id: 'chap-phys-tutuong',
    course_id: 'course-phys-12',
    section: 'Chương 3: Từ trường & Cảm ứng điện từ',
    title: 'Chủ đề 5: Lực từ & Cảm ứng từ',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 4,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  // Khóa Hóa 11 Kho chung
  {
    id: 'chap-chem-canbang',
    course_id: 'course-chem-11',
    section: 'Chương 1: Cân bằng hóa học',
    title: 'Chủ đề 1: Khái niệm cân bằng & Chuyển dịch Le Chatelier',
    grade: 11,
    subject: 'Hóa học',
    sort_order: 1,
    owner_id: null,
    created_at: '2025-08-01T08:00:00Z',
  },
  // Khóa Vật lí chuyên sâu Thầy Duy Anh (Kho của tôi)
  {
    id: 'chap-my-conlac',
    course_id: 'course-phys-my',
    section: 'Chuyên đề Dao động cơ nâng cao',
    title: 'Chủ đề 1: Con lắc lò xo treo thẳng đứng & Đồ thị',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 1,
    owner_id: 'teacher-duyanh',
    created_at: '2025-09-10T08:00:00Z',
  },
  {
    id: 'chap-my-giaothoa',
    course_id: 'course-phys-my',
    section: 'Chuyên đề Dao động cơ nâng cao',
    title: 'Chủ đề 2: Giao thoa ánh sáng & Luyện đề 18-4-6',
    grade: 12,
    subject: 'Vật lý',
    sort_order: 2,
    owner_id: 'teacher-duyanh',
    created_at: '2025-09-10T08:00:00Z',
  },
  // Khóa Toán 8 Kho của tôi
  {
    id: 'chap-math8-hs',
    course_id: 'course-math-8',
    section: 'Chương 2: Hàm số bậc nhất',
    title: 'Chủ đề 1: Hàm số bậc nhất & Đồ thị tọa độ',
    grade: 8,
    subject: 'Toán học',
    sort_order: 1,
    owner_id: 'teacher-duyanh',
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'chap-math8-pt',
    course_id: 'course-math-8',
    section: 'Chương 3: Phương trình bậc nhất một ẩn',
    title: 'Chủ đề 2: Phương trình bậc hai & Định lý Vi-ét',
    grade: 8,
    subject: 'Toán học',
    sort_order: 2,
    owner_id: 'teacher-duyanh',
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'chap-math8-he',
    course_id: 'course-math-8',
    section: 'Chương 3: Phương trình bậc nhất một ẩn',
    title: 'Chủ đề 3: Hệ phương trình chứa tham số m',
    grade: 8,
    subject: 'Toán học',
    sort_order: 3,
    owner_id: 'teacher-duyanh',
    created_at: '2025-09-01T08:00:00Z',
  },
]

// 6. Lessons: Bài giảng (có phiên bản, có bài chưa xếp chủ đề)
export const MOCK_LESSONS: Lesson[] = [
  {
    id: 'les-dangtich-v2',
    chapter_id: 'chap-phys-dangtich',
    title: 'Lý thuyết Quá trình đẳng tích & Định luật Sác-lơ',
    content_md: 'Định luật Sác-lơ: Trong quá trình đẳng tích của một lượng khí xác định, áp suất tỉ lệ thuận với nhiệt độ tuyệt đối: $\\frac{p}{T} = \\text{hằng số}$.',
    file_path: 'dang-tich-sac-lo-v2.pdf',
    video_url: 'https://youtube.com/watch?v=sample-dangtich',
    owner_id: null,
    source_id: 'src-les-dangtich',
    version: 2,
    change_note: 'Bổ sung thí nghiệm ảo nhiệt kế khí và đồ thị đẳng tích p - T',
    superseded_at: null, // Bản hiện hành
    created_at: '2026-10-15T08:00:00Z',
  },
  {
    id: 'les-dangtich-v1',
    chapter_id: 'chap-phys-dangtich',
    title: 'Lý thuyết Quá trình đẳng tích (Bản cũ)',
    content_md: 'Trong quá trình đẳng tích, $p$ tỉ lệ thuận với $T$.',
    file_path: 'dang-tich-sac-lo-v1.pdf',
    owner_id: null,
    source_id: 'src-les-dangtich',
    version: 1,
    superseded_at: '2026-10-15T08:00:00Z', // Bản cũ đã bị thay thế
    created_at: '2025-09-01T08:00:00Z',
  },
  {
    id: 'les-cuctri-v1',
    chapter_id: 'chap-math-cuctri',
    title: 'Lý thuyết Cực trị của hàm số bậc ba & Bài toán tham số',
    content_md: 'Quy tắc 1 và Quy tắc 2 tìm cực trị hàm số. Điều kiện có hai điểm cực trị: $\\Delta > 0$.',
    file_path: 'cuc-tri-ham-so-thpt.pdf',
    owner_id: null,
    source_id: 'src-les-cuctri',
    version: 1,
    superseded_at: null,
    created_at: '2025-08-20T08:00:00Z',
  },
  {
    id: 'les-orphan-1',
    chapter_id: null, // Chưa xếp chủ đề
    title: 'Tóm tắt công thức nhiệt động lực học nhanh',
    content_md: 'Tổng hợp công thức biến thiên nội năng $\\Delta U = A + Q$.',
    owner_id: 'teacher-duyanh',
    source_id: 'src-les-orphan1',
    version: 1,
    superseded_at: null,
    created_at: '2026-11-10T08:00:00Z',
  },
]

// 7. Assignments: Bài tập & Đề thi (có phiên bản, chia loại rõ ràng)
export const MOCK_ASSIGNMENTS: Assignment[] = [
  {
    id: 'assign-thpt-phys-02',
    chapter_id: 'chap-phys-dangtich',
    title: 'Đề thi thử THPT Vật lí số 02 (Chất khí & Nhiệt học)',
    type: 'homework',
    is_exam: true,
    time_limit_minutes: 50,
    due_date: '2026-11-20',
    owner_id: null, // Kho chung
    source_id: 'src-assign-phys-02',
    version: 2,
    change_note: 'Cập nhật trọn bộ ma trận 28 câu chuẩn THPT 2025',
    superseded_at: null,
    created_at: '2026-11-01T08:00:00Z',
  },
  {
    id: 'assign-thpt-math-01',
    chapter_id: 'chap-math-cuctri',
    title: 'Đề rèn luyện thực chiến Toán 12: Khảo sát hàm số & Cực trị',
    type: 'homework',
    is_exam: true,
    time_limit_minutes: 50,
    due_date: '2026-11-22',
    owner_id: null, // Kho chung
    source_id: 'src-assign-math-01',
    version: 1,
    superseded_at: null,
    created_at: '2026-11-05T08:00:00Z',
  },
  {
    id: 'assign-tuluyen-8a',
    chapter_id: 'chap-math8-pt',
    title: 'Bài tự luyện về nhà: Phương trình bậc hai & Định lý Vi-ét',
    type: 'homework',
    is_exam: false,
    time_limit_minutes: null,
    due_date: '2026-11-18',
    owner_id: 'teacher-duyanh', // Kho của tôi
    source_id: 'src-assign-tuluyen-8a',
    version: 1,
    superseded_at: null,
    created_at: '2026-11-08T08:00:00Z',
  },
]

// 8. QuestionReports: Báo lỗi câu hỏi từ học sinh
export const MOCK_QUESTION_REPORTS: QuestionReport[] = [
  {
    id: 'rep-01',
    exercise_id: 'ex-phys-03',
    student_id: 'HS0002',
    note: 'Đồ thị câu 3 hình vẽ bị mờ trục tung và vạch chia áp suất.',
    status: 'open',
    created_at: '2026-11-16T14:30:00Z',
  },
  {
    id: 'rep-02',
    exercise_id: 'ex-math-05',
    student_id: 'HS0001',
    note: 'Đáp án câu 5 ý c dấu âm bị nhầm thành dấu dương.',
    status: 'fixed',
    created_at: '2026-11-10T10:15:00Z',
    resolved_at: '2026-11-11T09:00:00Z',
  },
]

// 9. Feedback: Góp ý chung của học sinh
export const MOCK_FEEDBACK: Feedback[] = [
  {
    id: 'fb-01',
    user_id: 'HS0001',
    kind: 'idea',
    rating: 5,
    message: 'Thầy ơi app có thể thêm tính năng bấm vào công thức để xem lời giải nhanh không ạ?',
    page: 'Làm bài thi',
    seen: false,
    created_at: '2026-11-17T20:00:00Z',
  },
  {
    id: 'fb-02',
    user_id: 'HS0004',
    kind: 'praise',
    rating: 5,
    message: 'Đề thi thử 28 câu của Thầy Duy Anh bám rất sát cấu trúc THPT 2025, em làm quen tay hơn hẳn!',
    page: 'Xem kết quả',
    seen: true,
    created_at: '2026-11-16T21:40:00Z',
  },
]

// 10. VersionChoices: Lựa chọn của giáo viên đối với bản mới
export const MOCK_VERSION_CHOICES: VersionChoice[] = [
  {
    teacher_id: 'teacher-duyanh',
    kind: 'assignment',
    source_id: 'src-assign-phys-02',
    version: 2,
    choice: 'update',
    decided_at: '2026-11-02T09:00:00Z',
  },
]

