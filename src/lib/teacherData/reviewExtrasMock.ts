// Bản mẫu của reviewExtras.ts: không gọi Supabase.
import { pairExercises } from '../versionPairs'
import { sampleExam } from './librarySamples'
import type { FeedbackItem, ReviewExtras, StudyingTopic, VersionQuestion } from './reviewExtras'
import type { Chapter, Feedback } from '../../teacher-new/data/mockData'
import type { LibraryExercise, SharedVersionNotice } from './index'

const oldLesson = String.raw`## Quy tắc 1

Lập bảng biến thiên của $y'$. Nếu $y'$ đổi dấu qua $x_0$ thì hàm số đạt cực trị tại $x_0$.`
export const sampleNewLesson = String.raw`## Quy tắc 1

Lập bảng biến thiên của $y'$. Nếu $y'$ đổi dấu khi đi qua $x_0$ thì hàm số đạt cực trị tại $x_0$.

## Quy tắc 2

Nếu $y'(x_0)=0$ và $y''(x_0)>0$ thì $x_0$ là điểm cực tiểu.

**Ví dụ.** Tìm $m$ để $y=x^3-3mx$ có hai điểm cực trị. Đáp số: $m>0$.`

const asQuestion = (e: LibraryExercise, id: string): VersionQuestion => ({
  id, source_key: e.id, kind: e.kind, question_md: e.question_md.replace('{{img:0}}', ''),
  options: e.options ?? null, correct: e.correct ?? null, answer_md: e.answer_md ?? null,
})
// Đề mẫu: bản mới là đề đang mở trong Kho mẫu; bản cũ có câu 1 khác đáp án, chưa có câu điền khuyết, còn một câu đã bỏ
const newExam = () => sampleExam.map((e) => asQuestion(e, e.id))
const oldExam = (): VersionQuestion[] => [
  ...sampleExam.filter((e) => e.kind !== 'fill_blank')
    .map((e) => ({ ...asQuestion(e, `cu-${e.id}`), ...(e.kind === 'mcq' && { correct: 'B' }) })),
  { id: 'cu-bo', source_key: 'cau-da-bo', kind: 'short', question_md: 'Nhiệt nóng chảy riêng có đơn vị là gì?', options: null, correct: 'J/kg', answer_md: null },
]

/** Vài em có chủ đề đang học, cứ em thứ ba để trống */
export function mockStudyingTopic(index: number, chapters: Chapter[]): StudyingTopic | null {
  const chapter = index % 3 === 2 ? undefined : chapters[index % chapters.length]
  return chapter ? { chapterId: chapter.id, title: chapter.title, section: chapter.section ?? null } : null
}

type Entry = { id: string; questions: { exerciseId: string; teacherNote?: string }[] }

/** notices, feedback: mảng của nguồn mẫu, sửa tại chỗ để versionNotices() / inbox() đọc lại đúng */
export function mockReviewExtras({ notices, feedback, queue, nameOf }: {
  notices: SharedVersionNotice[]
  feedback: Feedback[]
  queue: () => Entry[]
  nameOf: (studentId: string) => string | undefined
}): ReviewExtras {
  const indexOf = (id: string) => {
    const i = feedback.findIndex((f) => f.id === id)
    if (i < 0) throw new Error('Góp ý này không còn hoặc bạn không có quyền sửa.')
    return i
  }
  const known = [...notices] // applyVersion gỡ thông báo, so sánh vẫn phải đọc được
  return {
    async compareVersions(kind, sourceId, oldId) {
      const notice = known.find((n) => n.kind === kind && n.sourceId === sourceId)
      if (!notice) throw new Error('Không tìm thấy bài')
      const { title, newVersion, changeNote, assignmentId: newId } = notice
      const before = `${newId}-ban-cu`
      if (oldId && oldId !== before) throw new Error('Không tìm thấy bản cũ cần so sánh. Hãy tải lại.')
      const head = {
        versions: [
          { id: before, version: newVersion - 1, changeNote: null, createdAt: '2026-11-01T08:00:00.000Z', current: false },
          { id: newId, version: newVersion, changeNote, createdAt: '2026-11-15T08:00:00.000Z', current: true },
        ],
        counts: { current: 0, movable: 2, inProgress: 1, done: 0 },
        oldId: before,
        newId,
      }
      if (kind === 'lesson') return { ...head, kind, old: { title, content_md: oldLesson }, new: { title, content_md: sampleNewLesson } }
      return { ...head, kind, pairs: pairExercises(oldExam(), newExam()) }
    },
    async applyVersion(kind, sourceId, choice) {
      const i = notices.findIndex((n) => n.kind === kind && n.sourceId === sourceId)
      if (i < 0) throw new Error('Không tìm thấy bài')
      notices.splice(i, 1)
      return { moved: choice === 'update' ? 2 : 0, inProgress: 1, blockedByKeep: 0 }
    },
    async saveQuestionNotes(id, notes) {
      const entry = queue().find((item) => item.id === id)
      if (!entry) throw new Error('Mã bài nộp không hợp lệ.')
      for (const q of entry.questions) if (notes[q.exerciseId] !== undefined) q.teacherNote = notes[q.exerciseId].trim()
    },
    async feedbackList() {
      return feedback.map((f): FeedbackItem => ({
        id: f.id, kind: f.kind, rating: f.rating ?? null, message: f.message, page: f.page ?? null, seen: f.seen,
        createdAt: f.created_at, studentName: nameOf(f.user_id) ?? 'Học sinh',
      })).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    },
    async markFeedbackSeen(ids, seen) {
      for (const i of ids.map(indexOf)) feedback[i] = { ...feedback[i], seen }
    },
    async deleteFeedback(id) {
      feedback.splice(indexOf(id), 1)
    },
  }
}
