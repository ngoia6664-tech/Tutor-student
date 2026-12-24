import type { LibraryExercise, QuestionEdit, ReportedQuestion } from './index'

export const NO_OPEN_REPORTS = 'Không có báo lỗi đang mở nào được cập nhật. Hãy tải lại danh sách.'
export const STALE_QUESTION = 'Câu này vừa được sửa ở nơi khác. Tải lại rồi sửa tiếp.'

export function sameReportedExercise(a: LibraryExercise, b: LibraryExercise) {
  const snapshot = ({ id, kind, question_md, options, correct, answer_md, method_md }: LibraryExercise) =>
    JSON.stringify([id, kind, question_md, options ?? null, correct ?? null, answer_md ?? '', method_md ?? ''],
      (_, value) => value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
        : value)
  return snapshot(a) === snapshot(b)
}

export function validateQuestionEdit(question: Pick<ReportedQuestion, 'exercise' | 'questionNo'>, edit: QuestionEdit): QuestionEdit {
  const { kind } = question.exercise
  const label = `Câu ${question.questionNo}`
  if ('kind' in edit && edit.kind !== kind) throw new Error(`${label}: không được đổi loại câu hỏi.`)
  const { question_md, options = question.exercise.options, correct = question.exercise.correct,
    answer_md = question.exercise.answer_md, method_md = question.exercise.method_md } = edit
  if (!question_md?.trim()) throw new Error(`${label} chưa có đề bài.`)
  const choices = options ?? []
  if (kind === 'mcq') {
    if (choices.length < 2 || choices.some((o) => !o.text?.trim()))
      throw new Error(`${label}: điền đủ nội dung các phương án (ít nhất 2), hoặc xóa phương án trống.`)
    if (typeof correct !== 'string' || !correct || !choices.some((o) => o.label === correct))
      throw new Error(`${label}: hãy chọn phương án đúng.`)
  }
  if (kind === 'fill_blank' || kind === 'true_false') {
    const answers = typeof correct === 'object' ? correct : null
    if (kind === 'fill_blank') {
      if (!choices.length) throw new Error(`${label}: cần ít nhất 1 chỗ trống.`)
      if (choices.some((o) => {
        const answer = answers?.[o.id]
        return !o.id || !o.statement?.trim() || typeof answer !== 'string' || !answer.trim()
      })) throw new Error(`${label}: mỗi ý cần có nội dung và đáp án.`)
    } else {
      if (!choices.length || choices.length > 4) throw new Error(`${label}: cần từ 1 đến 4 ý.`)
      if (choices.some((o) => !o.statement?.trim())) throw new Error(`${label}: điền đủ nội dung các ý.`)
      if (choices.some((o) => !o.id || typeof answers?.[o.id] !== 'boolean'))
        throw new Error(`${label}: chọn Đúng hoặc Sai cho từng ý.`)
    }
  }
  if (kind === 'short' && (typeof correct !== 'string' || !correct.trim()))
    throw new Error(`${label}: nhập đáp án trả lời ngắn.`)
  return { question_md, options: kind === 'essay' || kind === 'short' ? null : options,
    correct: kind === 'essay' ? null : correct, answer_md, method_md }
}
