// Kết quả từng câu dùng chung cho giáo viên (toGradingQuestions) và học sinh: cùng dữ liệu thì cùng chữ, cùng số.
// Test: tests/questionResult.test.js.
import { hasAnswerContent, maxPoints } from './exam.js'
import { gradeLocal } from './practice.js'

/** @typedef {'correct' | 'partial' | 'wrong' | 'blank' | 'review'} QuestionResult */
/** @typedef {{ answer?: any, is_correct?: boolean | null }} GradedAnswer dòng submission_answers, hoặc một câu của lần làm lại */

const entriesOf = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : [])

/** Ô điền khuyết khớp đáp án
 * @param {string} id @param {unknown} correct @param {GradedAnswer} [a] */
export const blankMatches = (id, correct, a) => gradeLocal('fill_blank', { [id]: correct }, a?.answer) === true

/**
 * Phần máy chấm đúng của một câu (0..1). Đúng/sai và điền khuyết chia đều cho số ý, ý bỏ trống = 0; loại khác đúng cả câu mới có điểm. Cùng luật course_auto_score.
 * @param {string} kind @param {unknown} correct @param {GradedAnswer} [a]
 */
export function autoShare(kind, correct, a) {
  if (a?.is_correct) return 1
  const key = kind === 'true_false' || kind === 'fill_blank' ? entriesOf(correct) : []
  const hits = key.filter(([id, value]) => (kind === 'fill_blank' ? blankMatches(id, value, a) : String(a?.answer?.tf?.[id]) === String(value)))
  return hits.length / (key.length || 1)
}

/**
 * Kết quả một câu. Học sinh: questionResult(ex, answers[ex.id], keys[ex.id]?.correct, questionScores?.[ex.id], isExam, !images || images.length > 0).
 * @param {{ kind: string }} ex
 * @param {GradedAnswer | undefined} a
 * @param {unknown} correct đáp án của câu. Thiếu (chưa công bố, chưa nhập) thì không kết luận đúng hay sai
 * @param {{ score: number, maxScore: number } | null | undefined} teacher điểm giáo viên của câu; bỏ trống khi chưa có, hoặc khi xem lần làm lại
 * @param {boolean} isExam
 * @param {boolean} [hasImages] bài có ảnh nộp kèm: câu tự luận không gõ chữ có thể nằm trong ảnh, không coi là bỏ trống. Lần làm lại không có ảnh
 * @returns {QuestionResult}
 */
export function questionResult(ex, a, correct, teacher, isExam, hasImages = false) {
  const blank = !hasAnswerContent(a?.answer) && !(hasImages && ex.kind === 'essay')
  // Câu tối đa 0 điểm (tự luận, điền khuyết trong đề thi) luôn được lưu 0: không nói lên đúng hay sai
  if (teacher?.maxScore > 0 && (!blank || teacher.score > 0)) {
    return teacher.score >= teacher.maxScore ? 'correct' : teacher.score > 0 ? 'partial' : 'wrong'
  }
  if (blank) return 'blank'
  if (correct == null || (isExam && !maxPoints(ex))) return 'review'
  const share = autoShare(ex.kind, correct, a)
  if (share === 1) return 'correct'
  if (share > 0) return 'partial'
  return a?.is_correct === false ? 'wrong' : 'review'
}

/** Số câu theo từng loại kết quả. @param {QuestionResult[]} results */
export function countResults(results) {
  const counts = { correct: 0, partial: 0, wrong: 0, blank: 0, review: 0 }
  for (const result of results) counts[result] += 1
  return counts
}
