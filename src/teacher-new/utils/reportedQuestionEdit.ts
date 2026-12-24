import type { LibraryExercise, QuestionEdit } from '../../lib/teacherData'

const normalize = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[\s.,;:!]+$/, '')
const shortValues = (v: unknown) => [...new Set(String(v ?? '').split(';').map((s) => {
  const compact = s.replace(/\s+/g, '').toLowerCase().replace(/,/g, '.').replace(/−/g, '-')
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(compact) ? String(Number(compact)) : normalize(compact)
}).filter(Boolean))].sort()

/** So cùng nghĩa với máy chấm practice.js; thứ tự key / cách viết số không đổi đáp án. */
export function answerChanged(original: LibraryExercise, edit: QuestionEdit): boolean {
  const meaning = (correct: LibraryExercise['correct']) => {
    if (original.kind === 'essay') return null // Tự luận do giáo viên chấm.
    if (original.kind === 'short') return shortValues(correct)
    if (original.kind === 'mcq') return String(correct ?? '').toUpperCase()
    if (correct == null || typeof correct !== 'object') return correct
    return Object.keys(correct).sort().map((key) => [key, original.kind === 'fill_blank' ? normalize(correct[key]) : String(correct[key])])
  }
  return JSON.stringify(meaning(original.correct)) !== JSON.stringify(meaning(edit.correct))
}

export function questionEdit(ex: LibraryExercise): QuestionEdit {
  return { question_md: ex.question_md, options: ex.options, correct: ex.correct, answer_md: ex.answer_md, method_md: ex.method_md }
}

/** Tạo answer_md theo trang soạn cũ, chỉ khi ô đáp án / phương án thực sự thay đổi. */
export function editWithAnswer(original: LibraryExercise, edit: QuestionEdit): QuestionEdit {
  const correctUnchanged = JSON.stringify(original.correct) === JSON.stringify(edit.correct)
  const selectedText = (options: LibraryExercise['options']) => options?.find((o) => o.label === edit.correct)?.text
  if (original.kind === 'essay' || (correctUnchanged && (original.kind !== 'mcq' || selectedText(original.options) === selectedText(edit.options)))) return edit
  let answer_md = edit.answer_md
  const correct = edit.correct
  if (original.kind === 'mcq') {
    const right = edit.options?.find((o) => o.label === correct)
    answer_md = right ? `**${right.label}.** ${right.text ?? ''}` : ''
  } else if (original.kind === 'short') answer_md = String(correct ?? '').split(/\s*;\s*/).join(' hoặc ')
  else if (correct && typeof correct === 'object') answer_md = edit.options?.map((o) => `**${o.id})** ${original.kind === 'true_false' ? correct[o.id!] === true || correct[o.id!] === 'true' ? 'Đúng' : 'Sai' : correct[o.id!] ?? ''}`).join(original.kind === 'true_false' ? ' · ' : '\n\n') ?? ''
  return { ...edit, answer_md }
}
