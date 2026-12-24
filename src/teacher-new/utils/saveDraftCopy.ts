import type { TeacherData } from '../../lib/teacherData'
import { checkAssignmentDraft } from '../../lib/teacherData/assignmentDraft'
import { toDraft, type EditorState } from './assignmentDraftEdit'
import { writeLocalDraft } from './authoring'

/** Chỉ ghi một bài hoàn chỉnh; nháp chỉ xóa sau khi máy chủ xác nhận. */
export async function saveDraftCopy(source: TeacherData, state: EditorState, chapterId: string | null, storage: Storage, key: string, lessons: { id: string }[] = []) {
  const original = await source.assignmentEditor(null)
  const draft = { ...toDraft(state), id: null, title: `${state.title.trim()} (bản sao)`, dueDate: '',
    chapterId, lessonId: lessons.some((l) => l.id === state.lessonId) ? state.lessonId : null, changeNote: '', questions: toDraft(state).questions.map((q) => ({ ...q, id: null })) }
  if (!state.title.trim()) throw new Error('Hãy nhập tên bài. Nháp vẫn còn.')
  checkAssignmentDraft(draft, original)
  const id = await source.saveAssignment(original, draft)
  writeLocalDraft(storage, key, null)
  return id
}
