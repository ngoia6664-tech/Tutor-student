// Hàm thuần cho màn soạn bài tập / đề thi (components/AssignmentEditorScreen.tsx). Kiểm và gửi lưu vẫn ở lib/teacherData.
import { groupExercises, questionLabels } from '../../lib/exam.js'
import type { AssignmentDraft, DraftQuestion, QuestionEdit } from '../../lib/teacherData'
import { validateQuestionEdit } from '../../lib/teacherData/reportEditing'

export type Kind = DraftQuestion['kind']
type Answer = Pick<QuestionEdit, 'options' | 'correct' | 'answer_md'>
/** score: chữ trong ô mức điểm. stash: đáp án của loại câu đã đổi đi, đổi lại thì còn nguyên. */
export type EditorQuestion = DraftQuestion & { key: string; score: string; stash?: Partial<Record<Kind, Answer>> }
export type EditorState = Omit<AssignmentDraft, 'questions'> & { questions: EditorQuestion[] }

export const KINDS: Record<Kind, string> = { mcq: 'Trắc nghiệm', true_false: 'Đúng/Sai', short: 'Trả lời ngắn', fill_blank: 'Điền khuyết', essay: 'Tự luận' }

let keys = 0
const newKey = () => `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${++keys}`
const letter = (i: number, upper = false) => String.fromCharCode((upper ? 65 : 97) + i)

function blankAnswer(kind: Kind): Answer {
  if (kind === 'mcq') return { options: [0, 1, 2, 3].map((i) => ({ label: letter(i, true), text: '' })), correct: null, answer_md: '' }
  if (kind === 'true_false') return { options: [0, 1, 2, 3].map((i) => ({ id: letter(i), statement: '' })), correct: {}, answer_md: '' }
  if (kind === 'fill_blank') return { options: [{ id: 'a', statement: '' }], correct: {}, answer_md: '' }
  return { options: null, correct: kind === 'short' ? '' : null, answer_md: '' }
}

export const blankQuestion = (kind: Kind): EditorQuestion =>
  ({ key: newKey(), id: null, kind, question_md: '', ...blankAnswer(kind), method_md: '', maxScore: null, score: '' })

const scoreText = (n: number | null) => n == null ? '' : String(n).replace('.', ',')

export function toState(draft: AssignmentDraft): EditorState {
  const copy = structuredClone(draft)
  return { ...copy, questions: copy.questions.map((q) => ({ ...q, key: newKey(), score: scoreText(q.maxScore) })) }
}

export function toDraft(state: EditorState): AssignmentDraft {
  return {
    ...state,
    // Ô điểm không đụng tới thì giữ đúng giá trị đã nạp (bài bị khóa so từng câu khi lưu)
    questions: state.questions.map(({ key: _, score, stash: __, ...q }) =>
      ({ ...q, maxScore: score === scoreText(q.maxScore) ? q.maxScore : score.trim() ? Number(score.trim().replace(',', '.')) : null })),
  }
}

export function switchKind(q: EditorQuestion, kind: Kind): EditorQuestion {
  const { options, correct, answer_md } = q
  return { ...q, ...(q.stash?.[kind] ?? blankAnswer(kind)), kind, stash: { ...q.stash, [q.kind]: { options, correct, answer_md } } }
}

/** Đánh lại A, B, C / a, b, c sau khi thêm bớt, đáp án đi theo đúng dòng của nó. */
function relabel(kind: Kind, q: QuestionEdit, options: NonNullable<QuestionEdit['options']>): QuestionEdit {
  if (kind === 'mcq') {
    const at = options.findIndex((o) => o.label === q.correct)
    return { ...q, options: options.map((o, i) => ({ ...o, label: letter(i, true) })), correct: at < 0 ? null : letter(at, true) }
  }
  const old: Record<string, unknown> = q.correct && typeof q.correct === 'object' ? q.correct : {}
  const correct = Object.fromEntries(options.flatMap((o, i) => o.id && o.id in old ? [[letter(i), old[o.id]]] : []))
  return { ...q, options: options.map((o, i) => ({ ...o, id: letter(i) })), correct: correct as QuestionEdit['correct'] }
}

export const addChoice = (kind: Kind, q: QuestionEdit) =>
  relabel(kind, q, [...(q.options ?? []), kind === 'mcq' ? { label: '', text: '' } : { id: '', statement: '' }])

export const removeChoice = (kind: Kind, q: QuestionEdit, index: number) =>
  relabel(kind, q, (q.options ?? []).filter((_, i) => i !== index))

/** Câu nhân đôi là câu mới (id null). keepScore false khi mức điểm đang khóa. */
export const duplicateQuestion = (q: EditorQuestion, keepScore: boolean): EditorQuestion =>
  ({ ...structuredClone(q), key: newKey(), id: null, maxScore: null, score: keepScore ? q.score : '' })

const asExercises = (questions: EditorQuestion[]) => questions.map((q) => ({ id: q.key, kind: q.kind, q }))

/** Nhóm theo phần như đề thật (đề thi: I, II, III, câu khác; bài thường: một nhóm). */
export const questionGroups = (questions: EditorQuestion[], isExam: boolean) =>
  groupExercises(asExercises(questions), isExam).map((g: { part: { roman: string; title: string } | null; items: { ex: { q: EditorQuestion }; no: number }[] }) =>
    ({ part: g.part, items: g.items.map(({ ex, no }) => ({ q: ex.q, no })) }))

export const labelsOf = (questions: EditorQuestion[], isExam: boolean): Record<string, string> => questionLabels(asExercises(questions), isExam)

/** Câu nào còn thiếu gì, theo đúng luật lúc lưu (validateQuestionEdit). */
export function questionErrors(questions: EditorQuestion[], isExam: boolean): Record<string, string> {
  const labels = labelsOf(questions, isExam)
  return Object.fromEntries(questions.flatMap((q) => {
    try {
      validateQuestionEdit({ exercise: q, questionNo: labels[q.key] }, q)
      return []
    } catch (e) {
      return [[q.key, (e as Error).message]]
    }
  }))
}
