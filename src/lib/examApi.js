// Lớp gọi dữ liệu cho gói SQL Kiểm tra chung (EP7) — khớp chữ ký schema.sql nhánh task/EXAM-POLICY-7.
import { supabase } from './supabase.js'
import { errMsg } from './errors.js'
import { trimExamReason } from './exam.js'
export { EXAM_STATE_LABEL, examStateLabel, trimExamReason } from './exam.js'
export { formatTimeVN } from './format.js'

// Bảng dịch mã lỗi EP7 sang tiếng Việt thân thiện (không in lỗi thô PostgreSQL)
export const EXAM_ERROR_MESSAGES = {
  P5002: 'Đã hết giờ làm bài. Máy chủ giữ phần bài em lưu được trước giờ đóng.',
  P5010: 'Đã quá thời gian làm bài, không thể nộp thêm. Hãy nhờ thầy cô gia hạn hoặc mở lại nếu cần.',
  P5011: 'Đã quá giờ đóng, em hãy nhờ thầy cô gia hạn nếu cần.',
  P5012: 'Hết giờ rồi. Máy chủ giữ bản bài em đã lưu trước giờ đóng.',
  P5013: 'Chưa đến giờ công bố đáp án nên em chưa luyện lại bài kiểm tra này được.',
  P5014: 'Hết giờ rồi. Lượt này máy chủ đã chốt nộp trắng do hết giờ.',
  P5020: 'Bạn không có quyền thực hiện thao tác này với học sinh hoặc bài kiểm tra này.',
  P5021: 'Chỉ gia hạn được cho bài Kiểm tra chung.',
  P5022: 'Hãy ghi lý do gia hạn (ít nhất 3 ký tự, tối đa 500 ký tự).',
  P5023: 'Số phút gia hạn phải từ 1 đến 600.',
  P5030: 'Bạn không có quyền đặt lịch cho bài này.',
  P5031: 'Giờ mở, giờ đóng hoặc giờ công bố đáp án không hợp lệ (giờ công bố tối thiểu sau hạn đóng cuối 60 giây).',
  P5032: 'Đã có em làm bài: chỉ được dời giờ đóng muộn hơn, không đổi giờ mở.',
  P5033: 'Đã công bố đáp án, không gia hạn, dời giờ đóng hay cho nộp lại được.',
  P5034: 'Học sinh đang làm bài hoặc chưa bắt đầu, chưa chấm được.',
  P5035: 'Lượt này đã đổi, hãy tải lại trang chấm.',
  P5037: 'Phiên đăng nhập đã đổi hoặc hết hạn. Em đăng nhập lại đúng tài khoản rồi nộp bài nhé.',
  P5040: 'Bài này không được giao cho em.',
  P5041: 'Chỉ giáo viên xem được bảng trạng thái bài kiểm tra.',
  P5050: 'Máy chủ chưa chốt được bài của em này nên chưa gia hạn được. Hãy thử lại sau ít phút.',
}

/** @param {any} err */
export function isMissingExamRpc(err) {
  const code = err?.code
  return ['PGRST202', 'PGRST205', '42883', '42P01'].includes(code)
}

export function isMissingSubmissionImages(err) {
  return err?.code === 'P5036' && /máy chủ mới nhận \d+\/\d+ ảnh/i.test(err.message)
}

/** @template T @param {T} fallback */
export function missingExamFallback(fallback) {
  return (/** @type {any} */ error) => {
    if (isMissingExamRpc(error)) return fallback
    throw error
  }
}

/**
 * Chuyển lỗi từ RPC / bảng Kiểm tra chung sang câu tiếng Việt thân thiện.
 * @param {any} err
 * @returns {string}
 */
export function examErrorMessage(err) {
  if (!err) return 'Lỗi không xác định'
  const code = err?.code
  if (['P5012', 'P5031', 'P5032', 'P5033', 'P5034'].includes(code) && err.message) return err.message
  if (code === 'P5036') {
    if (/đã được nộp ở nơi khác/i.test(err.message)) {
      return 'Bài này đã được nộp ở nơi khác. Em tải lại trang để xem bài đã nộp.'
    }
    if (isMissingSubmissionImages(err)) return 'Ảnh chưa lên đủ, em bấm nộp lại nhé.'
    return 'Ảnh gửi kèm không khớp với lượt này. Em tải lại trang rồi nộp bài nhé.'
  }
  if (code && Object.hasOwn(EXAM_ERROR_MESSAGES, code)) {
    return EXAM_ERROR_MESSAGES[code]
  }
  return errMsg(err)
}

/** @param {any} err @returns {Error & { code?: string }} */
export function toExamError(err) {
  /** @type {Error & { code?: string }} */
  const out = new Error(examErrorMessage(err))
  if (err?.code) out.code = err.code
  return out
}

export { defaultPublishAt } from './exam.js'

/**
 * Học sinh đọc trạng thái và hạn cứng của chính mình (chốt khi chạm trên máy chủ).
 * @param {string} assignmentId
 * @param {any} [client]
 * @param {AbortSignal} [signal]
 */
export async function myExamStatus(assignmentId, client = supabase, signal) {
  const query = client.rpc('my_exam_status', { p_assignment_id: assignmentId })
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw toExamError(error)
  return data
}

/** @param {{ status: string, assignment?: { id: string, opens_at?: string | null } | null }[]} rows */
export async function studentExamListLabels(rows) {
  const upcomingOrActive = rows.filter((row) => row.status === 'todo' && row.assignment?.opens_at)
  const labels = await Promise.all(upcomingOrActive.map(async ({ assignment: a }) => {
    const status = await myExamStatus(a.id).catch(() => null)
    const label = !status?.common ? null
      : status.state === 'upcoming' ? 'Chưa mở'
        : ['open', 'in_progress'].includes(status.state) ? 'Đang mở' : 'Đã đóng'
    return /** @type {const} */ ([a.id, label])
  }))
  return new Map(labels)
}

/** Giờ công bố thật của Kiểm tra chung (đã gồm gia hạn) cho giáo viên. @param {string} assignmentId @param {any} [client] @returns {Promise<string | null>} */
export async function examEffectivePublishAt(assignmentId, client = supabase) {
  const { data, error } = await client.rpc('exam_effective_publish_at', { p_assignment_id: assignmentId })
  if (error) throw toExamError(error)
  return data ?? null
}

/** @param {string} assignmentId @param {any} [client] */
export async function examAnswersOpen(assignmentId, client = supabase) {
  const { data, error } = await client.rpc('exam_answers_open', { p_assignment_id: assignmentId })
  if (error) throw toExamError(error)
  return data === true
}

/**
 * Học sinh đọc lại câu trả lời của chính mình (chạy được cả trước giờ công bố đáp án).
 * @param {string} assignmentId
 * @param {any} [client]
 */
export async function mySubmissionAnswers(assignmentId, client = supabase) {
  const { data, error } = await client.rpc('my_submission_answers', { p_assignment_id: assignmentId })
  if (error) throw toExamError(error)
  return data || []
}

/**
 * Giáo viên đọc bảng trạng thái từng học sinh của bài Kiểm tra chung.
 * @param {string} assignmentId
 * @param {any} [client]
 */
export async function examRoster(assignmentId, client = supabase) {
  const { data, error } = await client.rpc('exam_roster', { p_assignment_id: assignmentId })
  if (error) throw toExamError(error)
  return data || []
}

export async function myPendingExamResults(client = supabase) {
  const { data, error } = await client.rpc('my_pending_exam_results')
  if (error) throw toExamError(error)
  return data || []
}

/** Lượt thi của em đã chấm trước giờ công bố (RLS giấu dòng thật), máy chủ trả như bài chưa chấm. Máy chủ chưa dán SQL thì rỗng. */
export async function myHeldRecipients(client = supabase) {
  const { data, error } = await client.rpc('my_held_recipients')
  if (error && !isMissingExamRpc(error)) throw toExamError(error)
  return data ?? []
}

/** Ghép lượt đang giấu vào danh sách. Dòng đọc được qua RLS được ưu tiên. */
export function withHeldRecipients(rows, held) {
  const visible = new Set(rows.map((row) => row.assignment?.id))
  return [...rows, ...held.filter((row) => row.assignment && !visible.has(row.assignment_id))]
}

// Chỉ đưa các trường công khai của RPC vào danh sách; dòng RPC không có điểm và nhận xét.
export function pendingExamListRows(rows, pending) {
  const visible = new Set(rows.map((row) => row.assignment?.id))
  return pending.filter((row) => !visible.has(row.assignment_id)).map((row) => ({
    status: 'pending_exam',
    submitted_at: row.submitted_at,
    pendingExamTime: row.answers_publish_at,
    assignment: { id: row.assignment_id, title: row.title, chapter_id: row.chapter_id },
  }))
}

/**
 * Giáo viên gia hạn thêm phút cho một học sinh (lý do bắt buộc 3..500 ký tự, số phút 1..600).
 * @param {string} assignmentId
 * @param {string} studentId
 * @param {number} minutes
 * @param {string} reason
 * @param {any} [client]
 */
export async function examExtend(assignmentId, studentId, minutes, reason, client = supabase) {
  const cleanReason = trimExamReason(reason)
  if (cleanReason.length < 3 || cleanReason.length > 500) {
    throw toExamError({ code: 'P5022' })
  }
  const mins = Number(minutes)
  if (!Number.isInteger(mins) || mins < 1 || mins > 600) {
    throw toExamError({ code: 'P5023' })
  }
  const { data, error } = await client.rpc('exam_extend', {
    p_assignment_id: assignmentId,
    p_student_id: studentId,
    p_minutes: mins,
    p_reason: cleanReason,
  })
  if (error) throw toExamError(error)
  return data
}

/**
 * Giáo viên đặt hoặc bỏ lịch Kiểm tra chung.
 * @param {string} assignmentId
 * @param {string | null} opensAt
 * @param {string | null} closesAt
 * @param {string | null} [answersPublishAt]
 * @param {any} [client]
 */
export async function setExamSchedule(assignmentId, opensAt, closesAt, answersPublishAt = null, client = supabase) {
  const { data, error } = await client.rpc('set_exam_schedule', {
    p_assignment_id: assignmentId,
    p_opens_at: opensAt,
    p_closes_at: closesAt,
    p_answers_publish_at: answersPublishAt ?? null,
  })
  if (error) throw toExamError(error)
  return data
}

/**
 * Giáo viên Lưu chấm ('grade') hoặc Cho nộp lại ('reopen') nguyên tử kèm p_attempt_no bắt buộc (EP7).
 * Truyền score/feedback = null để giữ giá trị cũ; muốn xóa nhận xét thì truyền chuỗi rỗng ''.
 * @param {{
 *   assignmentId: string,
 *   studentId: string,
 *   action: 'grade' | 'reopen',
 *   attemptNo: number,
 *   score?: number | null,
 *   feedback?: string | null,
 *   notes?: Record<string, string | null> | null,
 *   status?: string | null,
 *   questionScores?: Record<string, number> | null,
 * }} params
 * @param {any} [client]
 */
export async function examSaveGrade(
  { assignmentId, studentId, action, attemptNo, score = null, feedback = null, notes = null, status = null, questionScores = null },
  client = supabase
) {
  if (!Number.isInteger(attemptNo) || attemptNo < 0) {
    throw new Error('Thiếu mã lượt làm bài (p_attempt_no) hợp lệ, hãy tải lại trang chấm.')
  }
  if (action !== 'grade' && action !== 'reopen') {
    throw new Error('Thao tác chấm bài không hợp lệ.')
  }
  if (action === 'grade' && score !== null) {
    if (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 10) {
      throw new Error('Điểm phải nằm trong khoảng từ 0 đến 10.')
    }
  }
  const { data, error } = await client.rpc('exam_save_grade', {
    p_assignment_id: assignmentId,
    p_student_id: studentId,
    p_action: action,
    p_attempt_no: attemptNo,
    p_score: score,
    p_feedback: feedback,
    p_notes: notes,
    p_status: status,
    // Chỉ gửi khi có: máy chủ chưa dán SQL điểm từng câu vẫn lưu được điểm tổng.
    ...(questionScores && { p_question_scores: questionScores }),
  })
  if (questionScores && isMissingExamRpc(error)) throw new Error('Máy chủ chưa có chỗ lưu điểm từng câu nên chưa lưu gì. Hãy lưu bằng ô Tổng điểm.')
  if (error) throw toExamError(error)
  return data
}

/**
 * Đọc nhận xét chung lượt trước đang cất trong exam_held_feedback (giáo viên đọc ngay; học sinh đọc sau giờ công bố).
 * @param {string} assignmentId
 * @param {string | null} [studentId]
 * @param {any} [client]
 */
export async function readHeldFeedback(assignmentId, studentId = null, client = supabase) {
  let query = client
    .from('exam_held_feedback')
    .select('assignment_id, student_id, attempt_no, feedback, held_at')
    .eq('assignment_id', assignmentId)
  if (studentId) query = query.eq('student_id', studentId)
  const { data, error } = await query.order('attempt_no', { ascending: false })
  if (error) throw toExamError(error)
  return data || []
}

/**
 * Đọc lịch Kiểm tra chung (exam_settings) của một bài.
 * @param {string} assignmentId
 * @param {any} [client]
 */
export async function readExamSettings(assignmentId, client = supabase) {
  const { data, error } = await client
    .from('exam_settings')
    .select('assignment_id, closes_at, answers_publish_at')
    .eq('assignment_id', assignmentId)
    .maybeSingle()
  if (error) throw toExamError(error)
  return data || null
}
