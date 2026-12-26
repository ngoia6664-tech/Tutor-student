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
  return scoresFrom(rows, exercises, isExam)
}

/** Dòng answer_scores của một bài → điểm từng câu; null = thiếu câu (hoặc không đọc được) */
function scoresFrom(rows, exercises, isExam) {
  const byId = new Map(rows?.map((row) => [row.exercise_id, row]))
  if (!byId.size || exercises.some((ex) => !byId.get(ex.id)?.exercise)) return null
  const max = maxScores(exercises.map((ex) => ({ ...ex, max_score: byId.get(ex.id).exercise.max_score })), isExam)
  return Object.fromEntries(exercises.map((ex, i) => [ex.id, { score: exactScore(byId.get(ex.id).score, max[i]), maxScore: max[i] }]))
}

/**
 * Câu thầy cô đã cho TRỌN điểm: máy chấm sai cũng không còn là câu sai. Cùng cách đọc điểm với màn Xem lại.
 * Máy chủ chỉ trả điểm khi đã công bố (RLS). Không đọc được thì trả tập rỗng: danh sách câu sai giữ như máy chấm.
 * @param {{ assignment_id: string, status: string, score: number | null, attempt_no: number | null }[]} recs lượt giao của em
 * @param {Map<string, boolean>} exams mã bài cần xét → có phải đề thi
 * @param {string} studentId
 * @returns {Promise<Set<string>>} mã câu
 */
export async function loadMyFullCreditIds(recs, exams, studentId) {
  const graded = recs.filter((r) => exams.has(r.assignment_id) && r.status === 'checked' && r.score !== null)
  const full = new Set()
  // 20 bài một lượt: mỗi câu một dòng, gộp nhiều hơn thì chạm trần 1000 dòng của máy chủ
  for (let i = 0; i < graded.length; i += 20) {
    const some = graded.slice(i, i + 20)
    const ids = some.map((r) => r.assignment_id)
    try {
      const [scores, exercises] = await Promise.all([
        supabase.from('answer_scores').select('assignment_id, attempt_no, exercise_id, score, exercise:exercises(max_score)')
          .eq('student_id', studentId).in('assignment_id', ids).then(unwrap),
        supabase.from('exercises').select('id, kind, assignment_id').in('assignment_id', ids).then(unwrap),
      ])
      for (const rec of some) {
        const rows = scores.filter((s) => s.assignment_id === rec.assignment_id && s.attempt_no === (rec.attempt_no ?? 0))
        const byEx = scoresFrom(rows, exercises.filter((e) => e.assignment_id === rec.assignment_id), exams.get(rec.assignment_id))
        for (const [id, s] of Object.entries(byEx ?? {})) if (s.maxScore > 0 && s.score >= s.maxScore) full.add(id)
      }
    } catch {
      // bỏ qua lô này
    }
  }
  return full
}
