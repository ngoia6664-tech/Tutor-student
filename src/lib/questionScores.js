import { supabase, unwrap } from './supabase.js'
import { exactScore, maxScores } from './exam.js'

/**
 * Điểm thầy cô cho từng câu của lượt đang có điểm: { [exerciseId]: { score, maxScore } }, CHƯA làm tròn (nơi hiện tự làm tròn).
 * null = không có để hiện: chưa chấm, thầy cô chỉ cho điểm tổng, thiếu câu, hoặc không đọc được. Đừng thay bằng điểm máy chấm.
 * @param {{ assignment_id: string, student_id: string, status: string, score: number | null, attempt_no: number | null }} rec
 * @param {{ id: string, kind: string }[]} exercises đủ mọi câu của bài
 * @param {boolean} isExam
 * @returns {Promise<Record<string, { score: number, maxScore: number }> | null>}
 */
export async function loadMyQuestionScores(rec, exercises, isExam) {
  if (rec.status !== 'checked' || rec.score === null) return null
  // Đọc max_score ở đây, không ở truy vấn đề bài: máy chủ thiếu cột hay thiếu bảng thì chỉ mất phần này, bài vẫn mở được
  const rows = await supabase.from('answer_scores').select('exercise_id, score, exercise:exercises(max_score)')
    .eq('assignment_id', rec.assignment_id).eq('student_id', rec.student_id).eq('attempt_no', rec.attempt_no ?? 0)
    .then(unwrap).then(undefined, () => null)
  const byId = new Map(rows?.map((row) => [row.exercise_id, row]))
  if (!byId.size || exercises.some((ex) => !byId.get(ex.id)?.exercise)) return null
  const max = maxScores(exercises.map((ex) => ({ ...ex, max_score: byId.get(ex.id).exercise.max_score })), isExam)
  return Object.fromEntries(exercises.map((ex, i) => [ex.id, { score: exactScore(byId.get(ex.id).score, max[i]), maxScore: max[i] }]))
}
