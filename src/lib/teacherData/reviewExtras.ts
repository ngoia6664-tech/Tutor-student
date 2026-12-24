// Đợt B (BAN-MOI): bản mới của Kho chung, lời phê từng câu, góp ý, chủ đề đang học. Nối vào index.ts / supabase.ts; bản mẫu: reviewExtrasMock.ts.
import { supabase, unwrap } from '../supabase.js'
import { saveAnswerNotes } from '../answerNotes.js'
import { deleteFeedback, fetchFeedback, markFeedbackSeen } from '../feedback.js'
import { toExamError } from '../examApi.js'
import { requireRows } from '../errors.js'
import { pairExercises } from '../versionPairs'
import { parseSubmissionId } from './grading'
import type { LibraryExercise, LibraryKind } from './index'

export type VersionChoice = 'update' | 'keep'
/** blockedByKeep: em chuyển được mà vẫn ở bản cũ (giáo viên khác chọn giữ; hoặc Kiểm tra chung mà bản mới chưa có lịch còn mở) */
export interface VersionResult { moved: number; inProgress: number; blockedByKeep: number }
export interface VersionEntry { id: string; version: number; changeNote: string | null; createdAt: string; current: boolean }
export interface VersionLesson { title: string; content_md: string }
export type VersionQuestion = Pick<LibraryExercise, 'id' | 'kind' | 'question_md' | 'options' | 'correct' | 'answer_md'> & { source_key: string | null }
export type VersionComparison = {
  /** Cũ nhất trước; bản hiện hành có current */
  versions: VersionEntry[]
  /** Số em mình dạy: đã ở bản mới, chuyển được, đang làm dở, đã nộp bản cũ */
  counts: { current: number; movable: number; inProgress: number; done: number }
  /** null: bài mới có một bản, chưa có gì để so */
  oldId: string | null
  newId: string
} & (
  | { kind: 'lesson'; old: VersionLesson | null; new: VersionLesson }
  /** pairs: [câu bản cũ, câu bản mới]; null một bên = câu mới thêm / đã bỏ. Chưa có bản cũ thì rỗng. */
  | { kind: 'assignment'; pairs: [VersionQuestion | null, VersionQuestion | null][] }
)
export interface FeedbackItem {
  id: string
  kind: 'idea' | 'bug' | 'praise' | 'other'
  rating: number | null
  message: string
  page: string | null
  seen: boolean
  createdAt: string
  studentName: string
}
export interface StudyingTopic { chapterId: string; title: string; section: string | null }

export const LEGACY_NOTE = 'Câu này có lời phê cũ (ghi trước khi có nhiều giáo viên) nên chưa sửa hay xóa được ở đây.'

export interface ReviewExtras {
  /** kind, sourceId lấy từ SharedVersionNotice. Xong thì đọc lại versionNotices() và library(). */
  applyVersion(kind: LibraryKind, sourceId: string, choice: VersionChoice): Promise<VersionResult>
  /** Hai bản của bài Kho chung để vẽ cạnh nhau. oldId bỏ trống: bản cũ gần nhất. */
  compareVersions(kind: LibraryKind, sourceId: string, oldId?: string): Promise<VersionComparison>
  /** Khóa là exerciseId; chỉ gửi câu muốn đổi cũng được (câu không gửi giữ nguyên); chuỗi rỗng là xóa. Xong thì gọi lại gradingDetail.
   *  Học sinh đọc được lời phê ngay khi em đã nộp, Kiểm tra chung cũng vậy (trước giờ công bố). Em đang trong giờ / vắng: máy chủ từ chối. */
  saveQuestionNotes(submissionId: string, notes: Record<string, string>): Promise<void>
  /** Mới nhất trước */
  feedbackList(): Promise<FeedbackItem[]>
  markFeedbackSeen(ids: string[], seen: boolean): Promise<void>
  deleteFeedback(id: string): Promise<void>
}

export const NO_OLD_VERSION = 'Không tìm thấy bản cũ cần so sánh. Hãy tải lại.'
type NoteRow = { exercise_id: string; author_id: string | null; note: string }
type VersionInfo = {
  current_id: string
  versions: { id: string; version: number; change_note: string | null; created_at: string; current: boolean }[]
  counts: { current: number; movable: number; in_progress: number; done: number }
}
type Key = { correct?: VersionQuestion['correct']; answer_md?: string | null }
type ExerciseRow = Omit<VersionQuestion, 'correct' | 'answer_md'> & { assignment_id: string; answer_keys: Key | Key[] | null }

/** Câu thật sự đổi so với chữ gradingDetail đang hiện (next đã cắt khoảng trắng). Đụng lời phê cũ không người viết thì ném lỗi. */
export async function noteChanges(assignmentId: string, studentId: string, notes: Record<string, string>) {
  const rows = unwrap(await supabase!.from('answer_comments').select('exercise_id, author_id, note')
    .eq('assignment_id', assignmentId).eq('student_id', studentId)) as NoteRow[]
  // shown ghép như loadAnswerNotes: câu không đổi thì không ghi, khỏi chép lời phê cũ thành của mình
  const shown: Record<string, string> = {}
  for (const r of rows) shown[r.exercise_id] = shown[r.exercise_id] ? `${shown[r.exercise_id]}\n\n${r.note}` : r.note
  const ids = Object.keys(notes).filter((key) => notes[key].trim() !== (shown[key] ?? '').trim())
  if (rows.some((r) => r.author_id === null && ids.includes(r.exercise_id))) throw new Error(LEGACY_NOTE)
  return {
    next: Object.fromEntries(ids.map((key) => [key, notes[key].trim()])),
    prev: Object.fromEntries(ids.map((key) => [key, shown[key] ?? ''])),
  }
}

export function reviewExtras({ requireTeacher, changed }: { requireTeacher: () => Promise<unknown>; changed: () => void }): ReviewExtras {
  const db = () => supabase! // supabase.ts đã kiểm cấu hình khi tạo cổng dữ liệu
  return {
    async applyVersion(kind, sourceId, choice) {
      await requireTeacher()
      try {
        const r = unwrap(await db().rpc('apply_version', { p_kind: kind, p_source: sourceId, p_choice: choice }))
        if (!r) throw new Error('Máy chủ chưa xác nhận lựa chọn bản. Hãy tải lại danh sách.')
        return { moved: r.moved, inProgress: r.in_progress, blockedByKeep: r.blocked_by_keep }
      } finally {
        changed()
      }
    },
    async compareVersions(kind, sourceId, oldId) {
      await requireTeacher()
      const info = unwrap(await db().rpc('version_info', { p_kind: kind, p_id: sourceId })) as VersionInfo
      const older = info.versions.filter((v) => !v.current)
      if (oldId && !older.some((v) => v.id === oldId)) throw new Error(NO_OLD_VERSION)
      const left = oldId || older.at(-1)?.id || null
      const right = info.current_id
      const { in_progress, ...counts } = info.counts
      const head = {
        versions: info.versions.map(({ id, version, change_note, created_at, current }) => (
          { id, version, changeNote: change_note, createdAt: created_at, current }
        )),
        counts: { ...counts, inProgress: in_progress },
        oldId: left,
        newId: right,
      }
      const ids = left ? [left, right] : [right]
      if (kind === 'lesson') {
        const rows = unwrap(await db().from('lessons').select('id, title, content_md').in('id', ids)) as (VersionLesson & { id: string })[]
        const of = (id: string) => {
          const row = rows.find((r) => r.id === id)
          if (!row) throw new Error('Không đọc được nội dung bản bài giảng này. Hãy tải lại.')
          return { title: row.title, content_md: row.content_md }
        }
        return { ...head, kind, old: left ? of(left) : null, new: of(right) }
      }
      const rows = left ? unwrap(await db().from('exercises')
        .select('id, assignment_id, kind, question_md, options, source_key, answer_keys(answer_md, correct)')
        .in('assignment_id', ids).order('sort_order').order('id')) as unknown as ExerciseRow[] : []
      const of = (id: string) => rows.filter((row) => row.assignment_id === id)
        .map(({ id, kind, question_md, options, source_key, answer_keys }): VersionQuestion => {
          const key = Array.isArray(answer_keys) ? answer_keys[0] : answer_keys
          return { id, kind: kind || 'essay', question_md, options, source_key, correct: key?.correct ?? null, answer_md: key?.answer_md ?? null }
        })
      return { ...head, kind, pairs: left ? pairExercises(of(left), of(right)) : [] }
    },
    async saveQuestionNotes(id, notes) {
      await requireTeacher()
      const { assignmentId, studentId } = parseSubmissionId(id)
      const { next, prev } = await noteChanges(assignmentId, studentId, notes)
      if (!Object.keys(next).length) return
      try {
        await saveAnswerNotes(assignmentId, studentId, next, prev)
      } catch (e) {
        throw toExamError(e)
      } finally {
        changed()
      }
    },
    async feedbackList() {
      await requireTeacher()
      // shortcut: máy chủ trả tối đa 1000 dòng một lượt (như trang Góp ý cũ); nhiều hơn thì đọc theo trang.
      const rows = await fetchFeedback() as unknown as (Omit<FeedbackItem, 'createdAt' | 'studentName'> & { created_at: string; user: { full_name: string | null } | null })[]
      return rows.map(({ id, kind, rating, message, page, seen, created_at, user }) => (
        { id, kind, rating, message, page, seen, createdAt: created_at, studentName: user?.full_name || 'Học sinh' }
      ))
    },
    async markFeedbackSeen(ids, seen) {
      await requireTeacher()
      const unique = [...new Set(ids)]
      const done = await markFeedbackSeen(unique, seen)
      if (done.length < unique.length) throw new Error(`Chỉ đánh dấu được ${done.length}/${unique.length} góp ý. Hãy tải lại danh sách.`)
    },
    async deleteFeedback(id) {
      await requireTeacher()
      requireRows(await deleteFeedback(id), 'Góp ý này không còn hoặc bạn không có quyền xóa.')
    },
  }
}
