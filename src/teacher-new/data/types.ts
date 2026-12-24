/**
 * src/data/types.ts
 * Kiểu dữ liệu chính xác theo CSDL Supabase app thật (Study with Duy Anh / Multi-teacher).
 * Nguồn tham chiếu: supabase/schema.sql & D:/wt/multi-teacher/AI/CLAUDE/ANTIGRAVITY_DASHBOARD_ALIGN.md
 */

// 1. Profile: Người dùng (Học sinh, Giáo viên, Admin)
export interface Profile {
  id: string // uuid
  full_name: string
  role: 'student' | 'teacher' | 'admin'
  grade?: number // 1 - 12
  subjects: string[] // ví dụ: ['Vật lý', 'Toán học']
  created_at: string

  // Mở rộng thông tin học sinh (Chặng 4 theo schema)
  parent_name?: string
  parent_phone?: string
  avatar?: string // mã avatar đại diện 1..8
  streak?: number // số ngày học liên tục
  joined?: string
  comment?: string // nhận xét lưu nhanh của giáo viên
}

// 2. StudentGroup: Nhóm / Lớp học của giáo viên
export interface StudentGroup {
  id: string // uuid
  teacher_id: string // uuid giáo viên chủ nhiệm
  name: string // Tên lớp: "Lớp 12A1", "Lớp 8A", "Lớp 8B"
  note?: string // Ghi chú sư phạm: "Lớp nâng cao ôn thi THPT"
  sort_order: number
  join_code: string // Mã mời: "DA-12A1", "DA-8A26"
  schedule?: string // Lịch học tóm tắt: "Thứ 3 & Thứ 5 · 18:30"
  created_at: string
}

// 3. TeacherStudent: Quan hệ Học sinh ↔ Giáo viên (Một học sinh có thể học nhiều giáo viên)
export interface TeacherStudent {
  teacher_id: string
  student_id: string
  group_id?: string // Nhóm của học sinh với giáo viên đó
  joined_at: string
}

// 4. Course: Khóa học
export interface Course {
  id: string // uuid
  title: string // Tên khóa: "Chuyên đề Vật lí 12 - Luyện thi THPT Quốc Gia 2026", "Toán 12 Cơ bản & Nâng cao"
  subject?: string // "Vật lý", "Toán học"
  grade?: number // 12, 11, 10
  sort_order: number
  owner_id: string | null // null = KHO CHUNG (admin duyệt, chỉ đọc); uuid = KHO CỦA TÔI (giáo viên toàn quyền)
  created_at: string
}

// 5. CourseChapter: Chủ đề nằm trong Khóa học
export interface CourseChapter {
  course_id: string
  chapter_id: string
  sort_order: number
  session_label?: string // Nhãn buổi: "Buổi 1 · 09/11", "Buổi 2 · 12/11"
}

// 6. Chapter: Chủ đề (thuộc Chương)
// Cây phân cấp: Khóa › Chương (section) › Chủ đề (title)
export interface Chapter {
  id: string // uuid
  course_id?: string | null
  section?: string // Tên CHƯƠNG, vd: "Chương 2: Chất khí", "Chương 1: Khảo sát hàm số"
  title: string // Tên CHỦ ĐỀ, vd: "Chủ đề 4: Quá trình đẳng tích", "Cực trị của hàm số"
  grade?: number
  subject?: string
  sort_order: number
  owner_id: string | null // null = Kho chung; uuid = Kho riêng
  created_at: string
}

// 7. Lesson: Bài giảng lý thuyết
export interface Lesson {
  id: string // uuid
  chapter_id?: string | null // null = Chưa xếp chủ đề
  title: string
  content_md: string // Nội dung Markdown + KaTeX ($...$)
  file_path?: string // File PDF / tài liệu đính kèm
  video_url?: string
  owner_id: string | null
  source_id: string // id của bản 1 (dùng gom họ các phiên bản bài)
  version: number // 1, 2, 3...
  change_note?: string // Ghi chú cập nhật bản
  superseded_at?: string | null // null = Bản hiện hành; có ngày = Bản cũ đã bị thay thế
  created_at: string
}

// 8. Assignment: Bài tập / Đề kiểm tra
export interface Assignment {
  id: string // uuid
  chapter_id?: string | null
  lesson_id?: string | null
  title: string
  type: 'homework' | 'classwork'
  is_exam: boolean // true = Đề thi chấm theo thang điểm THPT
  time_limit_minutes?: number | null // Số phút làm bài (null = không giới hạn)
  due_date?: string // Hạn nộp YYYY-MM-DD
  owner_id: string | null
  source_id: string
  version: number
  change_note?: string
  superseded_at?: string | null
  created_at: string
  source_key?: string
}

// 9. Exercise: Câu hỏi trong bài tập (5 loại câu theo CSDL app thật)
export type ExerciseKind = 'essay' | 'mcq' | 'fill_blank' | 'true_false' | 'short'

export interface ExerciseOption {
  label?: string // 'A', 'B', 'C', 'D' (cho mcq)
  text?: string // nội dung đáp án (mcq)
  id?: string // 'a', 'b', 'c', 'd' (cho true_false / fill_blank)
  statement?: string // nội dung nhận định (cho true_false)
}

export interface Exercise {
  id: string // uuid
  assignment_id: string // uuid
  sort_order: number
  question_md: string // Đề bài Markdown + KaTeX ($...$)
  kind: ExerciseKind // 'essay' (tự luận) | 'mcq' (trắc nghiệm) | 'fill_blank' (điền khuyết) | 'true_false' (đúng/sai 4 ý) | 'short' (trả lời ngắn)
  options?: ExerciseOption[] // Danh sách lựa chọn / ý nhận định
  points?: number // Thang điểm câu (vd: 0.25, 1.0, 2.0)
  part?: 1 | 2 | 3 // Phần trong đề THPT (Phần I, II, III)
  image?: string // Ảnh minh họa / đồ thị (nếu có)
  image_caption?: string
  source_key?: string
}

// 10. AnswerKey: Đáp án câu hỏi (tách riêng bảo mật)
export interface AnswerKey {
  exercise_id: string
  answer_md: string // Lời giải chi tiết
  method_md?: string // Phương pháp giải
  correct?: any // Đáp án đúng chuẩn máy chấm:
                // mcq: "B"
                // true_false: { a: true, b: false, c: true, d: false }
                // short: "1,89"
                // fill_blank: { a: "đẳng tích", b: "nhiệt độ tuyệt đối" }
}

// 11. AssignmentRecipient: Giao bài cho học sinh
export type AssignmentStatus = 'todo' | 'done' | 'checked'

export interface AssignmentRecipient {
  assignment_id: string
  student_id: string
  source_id: string
  assigned_by?: string // teacher_id
  status: AssignmentStatus // 'todo' (chưa làm/đang làm) | 'done' (đã nộp, chờ chấm) | 'checked' (đã chấm xong)
  submission_path?: string
  started_at?: string
  submitted_at?: string
  score?: number // Điểm tổng kết (thang 10,00)
  feedback?: string // Nhận xét sư phạm của giáo viên
  retries_left?: number // Số lượt làm lại còn lại
  group_id?: string // Nhóm được giao
}

// 12. SubmissionAnswer: Câu trả lời thực tế của học sinh
export interface SubmissionAnswer {
  assignment_id: string
  student_id: string
  exercise_id: string
  answer: any // Câu trả lời của học sinh
  is_correct: boolean | null // true/false (máy chấm) | null (tự luận cần giáo viên chấm)
  points?: number // Điểm đạt được cho câu này
  submission_image?: string // Ảnh chụp bài làm tự luận
}

// 13. VersionChoice: Lựa chọn của giáo viên khi bài Kho chung có bản mới
export interface VersionChoice {
  teacher_id: string
  kind: 'lesson' | 'assignment'
  source_id: string
  version: number
  choice: 'update' | 'keep' // 'update' = chuyển học sinh chưa làm sang bản mới | 'keep' = giữ bản cũ
  decided_at: string
}

// 14. QuestionReport: Báo lỗi câu hỏi từ học sinh
export interface QuestionReport {
  id: string
  exercise_id: string
  student_id: string
  note: string
  status: 'open' | 'fixed' | 'dismissed'
  created_at: string
  resolved_at?: string
}

// 15. Feedback: Góp ý của người dùng
export interface Feedback {
  id: string
  user_id: string
  kind: 'idea' | 'bug' | 'praise' | 'other'
  rating?: number
  message: string
  page?: string
  seen: boolean
  created_at: string
}

// 16. Phân hệ Lịch dạy và Bảng tin (gắn theo nhóm group_id)
export interface ScheduleSlot {
  id: string
  group_id: string // ID nhóm lớp thực tế
  className: string
  day: string // 'Thứ 2' .. 'Chủ nhật'
  date: string
  time: string
  topic: string
  chapter_id?: string // Trỏ tới Chủ đề trong cây tài liệu
  room: string
  status: 'Đã dạy' | 'Hôm nay' | 'Sắp tới'
  weekOffset?: number
}

export interface Announcement {
  id: string
  group_id?: string // null = Tất cả các lớp; uuid = Gửi riêng lớp
  targetClass: string
  title: string
  content: string
  category: 'general' | 'exam' | 'homework' | 'resource'
  isPinned: boolean
  createdAt: string
  viewedCount: number
  totalCount: number
  attachments?: Array<{ name: string; size: string; url?: string }>
}

// --- VIEW MODELS & ADAPTER TYPES (Tương thích giao diện hiện tại) ---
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
  note?: string
}

export interface StudentAssignment {
  title: string
  kind: string
  due: string
  score: number | null
  status: string
}

export interface Student {
  id: string
  name: string
  className: string
  grade: string
  phone: string
  parentPhone?: string
  parentName?: string
  avatar: number
  joined: string
  average: number
  completion: number
  streak: number
  active: boolean
  deltaMonth: number
  comment: string
  assignments: StudentAssignment[]
  otherTeachers?: string[] // Danh sách giáo viên khác cùng dạy (chỉ tên)
}

export interface BankQuestion {
  id: string
  code: string
  subject: 'phys' | 'math'
  chapter: string
  lesson: string
  part: 1 | 2 | 3
  type: ExerciseKind
  level: 'nb' | 'th' | 'vd' | 'vdc'
  prompt: string
  options?: string[]
  tfItems?: Array<{ label: string; text: string; correct: boolean }>
  correctAnswer: string
  solution: string
  source?: string
  score: number
  image?: string
  imageCaption?: string
}

export interface GradingQuestionItem {
  no: number
  part: 1 | 2 | 3
  type: string
  prompt: string
  studentAnswer: string
  correctAnswer: string
  maxScore: number
  score: number
  isAutoGraded: boolean
  isCorrect?: boolean | null
  explanation?: string
  submissionImage?: string
}

export interface GradingSubmission {
  id: string
  studentId: string
  studentName: string
  className: string
  examId: string
  examTitle: string
  submittedAt: string
  status: 'pending' | 'graded'
  score: number | null
  maxScore: number
  durationMinutes: number
  teacherComment?: string
  isThptExam?: boolean
  selectedBadges?: string[]
  questions: GradingQuestionItem[]
  retryCount?: number
  isOldVersion?: boolean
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
  ownerId?: string | null
  contentMd?: string
}
