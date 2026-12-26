import { supabase, unwrap } from '../../lib/supabase.js'
import { compareDue } from '../../lib/format.js'
import { fetchStudentChapters } from '../../lib/chapters.js'
import { draftCount, draftKey, fetchServerDraftCounts, readDraft, readDraftTime } from '../../lib/drafts.js'
import { studentExamListLabels } from '../../lib/examApi.js'

/** Bài chưa nộp của học sinh, sắp theo hạn gần nhất (Trang chủ và Bài cần làm dùng chung)
 * @param {{ id: string, grade?: number | null }} profile */
export async function loadTodo(profile) {
  const [rows, chapters, serverDrafts, draftDates] = await Promise.all([
    supabase
      .from('assignment_recipients')
      .select('status, assigned_at, assigned_by, assignment:assignments(id, title, type, due_date, is_exam, opens_at, chapter_id, chapter:chapters(title))')
      .eq('student_id', profile.id)
      .eq('status', 'todo')
      .eq('quiet', false) // bài tự học trong khóa nằm ở Thư viện, không phải bài cần làm
      .then(unwrap),
    fetchStudentChapters(profile.grade ?? null),
    fetchServerDraftCounts(),
    // Giờ lưu nháp trên máy chủ, để "Làm tiếp" mở bài vừa làm; lỗi thì chỉ dựa vào nháp trên máy
    supabase.from('assignment_drafts').select('assignment_id, updated_at').eq('retry', false).then((r) => r.data || [], () => []),
  ])
  const list = /** @type {any[]} */ (rows)
    .filter((r) => r.assignment)
    .map((r) => ({ ...r, chapter_id: r.assignment.chapter_id }))
    .sort((a, b) => compareDue(a.assignment.due_date, b.assignment.due_date))
  const examLabels = await studentExamListLabels(list)
  // Đề Kiểm tra chung đã đóng không làm được nữa: để riêng, mọi chỗ dùng `list` tự bỏ qua
  /** @param {any} r */
  const isClosed = (r) => examLabels.get(r.assignment.id) === 'Đã đóng'
  return { list: list.filter((r) => !isClosed(r)), closed: list.filter(isClosed), chapters, serverDrafts, draftDates, examLabels }
}

/** Đang làm dở: bài chưa nộp có bản nháp (trên máy này hoặc trên máy chủ, đã trả lời ít nhất 1 câu) → id bài → số câu đã trả lời
 * @param {{ list: any[], serverDrafts: Map<string, number> } | null | undefined} data @param {string} studentId */
export function draftMap(data, studentId) {
  const map = new Map()
  for (const r of data?.list || []) {
    const id = r.assignment.id
    const n = Math.max(draftCount(readDraft(draftKey(id, studentId))), data?.serverDrafts.get(id) || 0)
    if (n > 0) map.set(id, n)
  }
  return map
}

/** Lúc lưu nháp mới nhất của từng bài (ms), máy này hoặc máy chủ
 * @param {{ list: any[], draftDates?: { assignment_id: string, updated_at: string }[] } | null | undefined} data @param {string} studentId */
export function draftTimes(data, studentId) {
  const server = new Map((data?.draftDates || []).map((d) => [d.assignment_id, Date.parse(d.updated_at) || 0]))
  return new Map((data?.list || []).map(({ assignment: a }) => [a.id, Math.max(readDraftTime(draftKey(a.id, studentId)), server.get(a.id) || 0)]))
}
