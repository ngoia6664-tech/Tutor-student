// Hàm THUẦN cho trình soạn bài tập / đề thi: kiểm bản nháp rồi đổi sang dữ liệu gửi save_assignment. Không gọi mạng.
// Luật từng loại câu dùng chung với trang Báo lỗi đề (validateQuestionEdit); mức điểm và thời gian làm dùng chung với hộp Giao bài.
import { parseMaxScores, questionLabels } from '../exam.js'
import { checkAssignmentTiming } from './assigning'
import { sameReportedExercise, validateQuestionEdit } from './reportEditing'
import type { LibraryExercise, QuestionEdit } from './index'

export interface DraftQuestion extends QuestionEdit {
  /** null: câu mới hoặc câu nhân đôi. Câu đang có phải giữ nguyên id, mất id là mất câu trả lời của học sinh. */
  id: string | null
  kind: LibraryExercise['kind']
  /** Điểm đặt riêng, tối đa 2 số lẻ. null ở mọi câu: chia đều. Đề thi bỏ qua (thang THPT). */
  maxScore: number | null
}

export interface AssignmentDraft {
  id: string | null
  title: string
  type: 'homework' | 'classwork'
  isExam: boolean
  shuffle: boolean
  /** Số phút, '' = không giới hạn. Bài thường bỏ qua. */
  timeLimit: string
  /** 'yyyy-mm-dd', '' = không có hạn */
  dueDate: string
  lessonId: string | null
  chapterId: string | null
  questions: DraftQuestion[]
  /** Bắt buộc khi needsChangeNote */
  changeNote: string
}

/** Kết quả nạp. Giữ nguyên đối tượng này để gửi lại lúc lưu; sửa trên bản sao của draft. */
export interface AssignmentEditorData {
  draft: AssignmentDraft
  /** Bài Kho chung đang được giao: lưu là phát hành bản mới, cần ghi chú */
  needsChangeNote: boolean
  /** Khác null: khóa phần câu hỏi, công tắc đề thi và trộn đề; tiêu đề, chủ đề, hạn nộp vẫn lưu được */
  lockReason: string | null
  /** Khác null: ô mức điểm chỉ xem */
  maxScoreLock: string | null
}

export const STALE_ASSIGNMENT = 'Bài này vừa được sửa ở nơi khác. Hãy mở lại bài rồi sửa tiếp.'

export const blankDraft = (): AssignmentDraft => ({
  id: null, title: '', type: 'homework', isExam: false, shuffle: false, timeLimit: '', dueDate: '', lessonId: null, chapterId: null, questions: [], changeNote: '',
})

/** Như fromFormExercise của AssignmentEditor: đánh lại ký hiệu A, B, C / a, b, c và viết answer_md theo đáp án. */
function editedQuestion(question: DraftQuestion, no: string): DraftQuestion {
  const { kind } = question
  const edit = validateQuestionEdit({ exercise: question, questionNo: no }, question)
  const choices = edit.options ?? []
  const keys = choices.map((o) => kind === 'mcq' ? o.label : o.id)
  if (new Set(keys).size !== keys.length) throw new Error(`Câu ${no}: có hai phương án hoặc hai ý trùng ký hiệu.`)
  const key = (i: number) => String.fromCharCode((kind === 'mcq' ? 65 : 97) + i)
  if (kind === 'mcq') {
    const options = choices.map((o, i) => ({ label: key(i), text: o.text.trim(), ...(o.fixed === true && { fixed: true }) }))
    const right = options[keys.indexOf(edit.correct as string)]
    return { ...question, ...edit, options, correct: right.label, answer_md: `**${right.label}.** ${right.text}` }
  }
  if (kind === 'fill_blank' || kind === 'true_false') {
    const answers = keys.map((k) => {
      const answer = edit.correct[k]
      return typeof answer === 'string' ? answer.trim() : answer
    })
    return {
      ...question, ...edit,
      options: choices.map((o, i) => ({ id: key(i), statement: o.statement.trim() })),
      correct: Object.fromEntries(answers.map((answer, i) => [key(i), answer])),
      answer_md: answers.map((answer, i) => `**${key(i)})** ${kind === 'fill_blank' ? answer : answer ? 'Đúng' : 'Sai'}`)
        .join(kind === 'fill_blank' ? '\n\n' : ' · '),
    }
  }
  if (kind === 'short') {
    const correct = String(edit.correct).trim()
    return { ...question, ...edit, correct, answer_md: correct.split(/\s*;\s*/).join(' hoặc ') }
  }
  return { ...question, ...edit }
}

/**
 * Kiểm bản nháp so với bản đang lưu; sai thì ném lỗi tiếng Việt. Câu không đổi giữ nguyên văn (bài bị khóa vẫn lưu được tiêu đề, hạn nộp).
 * max_score vắng mặt = máy chủ giữ mức đang có.
 */
export function checkAssignmentDraft(draft: AssignmentDraft, saved: AssignmentEditorData) {
  const { isExam, questions } = draft
  const shuffle = draft.shuffle ?? saved.draft.shuffle ?? false
  if (!draft.title.trim()) throw new Error('Hãy nhập tiêu đề bài tập.')
  if (!questions.length) throw new Error('Bài tập cần ít nhất 1 câu hỏi.')
  const ids = questions.flatMap((q) => q.id ? [q.id] : [])
  if (new Set(ids).size !== ids.length) throw new Error('Có hai câu trùng mã. Câu nhân đôi phải là câu mới.')
  const timing = checkAssignmentTiming({ dueDate: draft.dueDate, timeLimit: isExam ? draft.timeLimit : '' }, isExam)
  if (saved.needsChangeNote && !draft.changeNote.trim()) throw new Error('Hãy ghi chú thay đổi của bản mới.')

  const old = new Map(saved.draft.questions.map((q) => [q.id, q]))
  const unchanged = (q: DraftQuestion) => Boolean(q.id && old.has(q.id) && sameReportedExercise(old.get(q.id), q))
  const sameLevel = (q: DraftQuestion) => q.maxScore === (old.get(q.id)?.maxScore ?? null)
  if (saved.lockReason && (isExam !== saved.draft.isExam || shuffle !== (saved.draft.shuffle ?? false) || questions.length !== old.size
    || questions.some((q, i) => q.id !== saved.draft.questions[i].id || !unchanged(q) || !sameLevel(q)))) throw new Error(saved.lockReason)
  const setLevels = !isExam && !saved.lockReason && !saved.maxScoreLock
  if (!isExam && saved.maxScoreLock && !questions.every(sameLevel)) throw new Error(saved.maxScoreLock)
  const levels = setLevels ? parseMaxScores(questions.map((q) => q.maxScore == null ? '' : String(q.maxScore))) : null

  const labels: Record<string, string> = questionLabels(questions.map((q, i) => ({ id: String(i), kind: q.kind })), isExam)
  const exercises = questions.map((q, i) => {
    const checked = saved.lockReason ? q : editedQuestion(q, labels[i])
    const { maxScore: _, ...exercise } = unchanged(q) ? old.get(q.id) : checked
    return { ...exercise, ...(setLevels && { max_score: levels.scores ? levels.scores[i] : null }) }
  })
  if (levels?.error) throw new Error(levels.error)
  return {
    id: draft.id, title: draft.title.trim(), type: draft.type, is_exam: isExam, shuffle, ...timing,
    lesson_id: draft.lessonId || null, chapter_id: draft.chapterId || null, exercises,
    change_note: saved.needsChangeNote ? draft.changeNote.trim() : null,
  }
}
