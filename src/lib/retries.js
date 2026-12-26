import { supabase } from './supabase.js'
import { hasAnswerContent, questionTotal, viNum } from './exam.js'

// Học sinh làm lại bài đã nộp tối đa 3 lần. Điểm chính thức vẫn là lần nộp đầu.
export const MAX_RETRIES = 3

// Màn đếm lượt cần phân biệt lỗi tải với lịch sử trống. Các màn cũ vẫn nhận danh sách rỗng khi lỗi.
export async function loadRetries(filter, { distinguishUnavailable = false } = {}) {
  let q = supabase.from('assignment_retries').select('*').order('attempt_no')
  for (const [col, val] of Object.entries(filter)) q = q.eq(col, val)
  const { data, error } = await q
  return error ? (distinguishUnavailable ? null : []) : data
}

// Điểm ngắn gọn của một lần làm lại: đề thi "7,5/10", bài thường "7/10 câu đúng"
// Phía học sinh luôn truyền isExam = false: chỉ hiện số câu đúng, không hiện điểm máy
export function retryScore(r, isExam) {
  if (r.answers && !Object.values(r.answers).some((entry) => hasAnswerContent(entry?.answer))) return '0 điểm'
  const max = Number(r.max_points)
  if (isExam && max > 0) return `${viNum(questionTotal([{ score: Number(r.points), maxScore: max }], true))}/10`
  if (r.auto_total > 0) return `${r.correct}/${r.auto_total} câu đúng`
  return 'tự luận'
}
