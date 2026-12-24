import { supabase, unwrap, SUBMISSION_BUCKET } from './supabase.js'
import { loadRetries } from './retries.js'
import { loadAnswerNotes } from './answerNotes.js'
import { SUBMISSIONS_CHANGED } from './submissions.js'

// Xóa ảnh bài nộp trong một thư mục <student_id>/<assignment_id>
export async function removeSubmissionFiles(folder) {
  if (!folder) return
  const files = unwrap(await supabase.storage.from(SUBMISSION_BUCKET).list(folder, { limit: 1000 }))
  const paths = (files || []).filter((f) => f.id).map((f) => `${folder}/${f.name}`)
  if (paths.length) unwrap(await supabase.storage.from(SUBMISSION_BUCKET).remove(paths))
}

// Thư mục ảnh bài nộp chưa dọn được (lỗi mạng / Storage): lần xóa bài sau chạy lại. Chỉ trên máy này.
const CLEANUP_KEY = 'submission-cleanup'
const pendingCleanup = {
  /** @returns {string[]} */
  read() {
    try {
      const v = JSON.parse(localStorage.getItem(CLEANUP_KEY) || '[]')
      return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
    } catch {
      return []
    }
  },
  /** @param {string[]} folders */
  write(folders) {
    try {
      if (folders.length) localStorage.setItem(CLEANUP_KEY, JSON.stringify(folders))
      else localStorage.removeItem(CLEANUP_KEY)
    } catch {
      /* không có localStorage: bỏ qua, chỉ mất lần chạy lại */
    }
  },
}

/**
 * Lõi xóa bài (G5-08), thứ tự an toàn: lấy thư mục ảnh TRƯỚC → xóa bài → CHỈ khi xóa bài thành công mới dọn ảnh.
 * Xóa bài lỗi / bị máy chủ chặn (bài đã có em làm, G5-01/02) → ném lỗi, không đụng ảnh nào. Dọn ảnh lỗi → ghi hàng chờ,
 * lần sau dọn lại (xóa thư mục đã trống không sao: chạy lại bao nhiêu lần cũng được). deps tách ra để test giả lập.
 * @param {string} id
 * @param {{ listFolders: (id: string) => Promise<string[]>, deleteRow: (id: string) => Promise<void>,
 *   removeFolder: (folder: string) => Promise<void>, pending: { read: () => string[], write: (f: string[]) => void } }} deps
 * @returns {Promise<{ failed: string[] }>}
 */
export async function deleteAssignmentWith(id, { listFolders, deleteRow, removeFolder, pending }) {
  const folders = await listFolders(id)
  await deleteRow(id)
  const todo = [...new Set([...pending.read(), ...folders])]
  const results = await Promise.allSettled(todo.map((f) => removeFolder(f)))
  const failed = todo.filter((_, i) => results[i].status === 'rejected')
  pending.write(failed)
  if (failed.length) console.warn('Chưa dọn được ảnh bài nộp, sẽ thử lại lần xóa sau:', failed)
  return { failed }
}

// Xóa bài tập + ảnh bài nộp của mọi học sinh (câu hỏi, đáp án xóa theo cascade)
/** @param {string} id @param {{ currentOnly?: boolean }} [options] */
export async function deleteAssignment(id, { currentOnly = false } = {}) {
  const result = await deleteAssignmentWith(id, {
    listFolders: async (aid) => unwrap(await supabase.from('assignment_recipients').select('submission_path').eq('assignment_id', aid))
      .map((/** @type {{ submission_path: string | null }} */ r) => r.submission_path).filter(Boolean),
    deleteRow: async (aid) => {
      // RLS chặn (bài Kho chung / của người khác) thì xóa 0 dòng → dừng, ảnh bài nộp còn nguyên
      const query = supabase.from('assignments').delete().eq('id', aid)
      if (currentOnly) query.is('superseded_at', null)
      const rows = unwrap(await query.select('id'))
      if (!rows?.length) throw new Error('Không xóa được: bài tập thuộc Kho chung hoặc đã bị xóa.')
    },
    removeFolder: removeSubmissionFiles,
    pending: pendingCleanup,
  })
  window.dispatchEvent(new Event(SUBMISSIONS_CHANGED)) // bài nộp chờ chấm biến mất: chuông + cột phải tải lại
  return result
}

// Dữ liệu một câu gửi lên hàm save_assignment
export function toExercisePayload(ex) {
  const kind = ex.kind || 'essay'
  return {
    id: ex.id || null,
    source_key: ex.source_key || null,
    kind,
    question_md: ex.question_md,
    options: kind === 'essay' || kind === 'short' ? null : ex.options,
    correct: kind === 'essay' ? null : ex.correct,
    answer_md: ex.answer_md || '',
    method_md: ex.method_md || '',
    // Không có khóa = máy chủ giữ điểm đang có; null = chia đều (save_assignment)
    ...(ex.max_score !== undefined && { max_score: ex.max_score }),
  }
}

/**
 * Tìm bài đã có ứng với bài trong file JSON (cùng source_key; bài cũ chưa có mã thì cùng tiêu đề + chủ đề).
 * Trả về null nếu chưa có; không thì bài + câu (kèm đáp án) + học sinh đang nhận, để gọi planSync và lưu tại chỗ.
 * Chỉ tìm trong kho người nhập sửa được (giáo viên: kho riêng; admin: Kho chung), để không ghép nhầm sang bài kho khác.
 * @param {{ source_key?: string, title: string }} draft
 * @param {string | null} chapterId
 * @param {{ id: string, role: string }} profile
 */
export async function findExistingAssignment(draft, chapterId, profile) {
  const mine = () => {
    const q = supabase.from('assignments').select('*').is('superseded_at', null) // chỉ bản hiện hành (2.4)
    return profile.role === 'admin' ? q.is('owner_id', null) : q.eq('owner_id', profile.id)
  }
  let row = null
  if (draft.source_key) {
    row = (unwrap(await mine().eq('source_key', draft.source_key).limit(1)) || [])[0] || null
  }
  if (!row) {
    // Bài cũ chưa có mã: cùng tiêu đề, ưu tiên cùng chủ đề; khác chủ đề thì chỉ nhận khi chỉ có đúng một bài trùng tiêu đề
    const same = unwrap(await mine().eq('title', draft.title).is('source_key', null)) || []
    row = same.find((a) => chapterId && a.chapter_id === chapterId) || (same.length === 1 ? same[0] : null)
  }
  if (!row) return null
  const [exercises, recipients] = await Promise.all([
    supabase.from('exercises').select('*, answer_keys(correct)').eq('assignment_id', row.id).order('sort_order').order('id').then(unwrap),
    supabase.from('assignment_recipients').select('student_id, from_course, assigned_by').eq('assignment_id', row.id).then(unwrap),
  ])
  return {
    assignment: row,
    exercises: exercises.map((e) => ({
      id: e.id,
      kind: e.kind || 'essay',
      options: e.options || null,
      source_key: e.source_key,
      max_score: e.max_score ?? null,
      correct: firstKey(e.answer_keys)?.correct ?? null,
    })),
    // Chỉ học sinh chính mình giao (như AssignmentEditor): save_assignment chỉ giữ / bỏ phần giao của người lưu
    studentIds: recipients.filter((r) => !r.from_course && r.assigned_by?.includes(profile.id)).map((r) => r.student_id),
  }
}

// Ghi mã nguồn (source_key) sau khi save_assignment lưu xong; câu thứ i của file ↔ câu thứ i theo sort_order
export async function saveSourceKeys(assignmentId, draft) {
  if (!draft.source_key) return
  unwrap(await supabase.from('assignments').update({ source_key: draft.source_key }).eq('id', assignmentId))
  const rows = unwrap(await supabase.from('exercises').select('id').eq('assignment_id', assignmentId).order('sort_order').order('id'))
  await Promise.all(
    rows.map((r, i) => (draft.exercises[i]?.source_key ? supabase.from('exercises').update({ source_key: draft.exercises[i].source_key }).eq('id', r.id).then(unwrap) : null))
  )
}

// Đề đã khóa nên nội dung file được lưu thành bài mới: bài cũ thêm "(bản cũ)" vào tên và nhận mã riêng, để lần nhập sau (ghép theo mã hoặc theo tiêu đề) chỉ thấy bài mới
export async function retireSourceKey({ id, title, source_key }) {
  unwrap(await supabase.from('assignments').update({
    title: title.endsWith(' (bản cũ)') ? title : `${title} (bản cũ)`,
    source_key: `${source_key || ''}|cu-${id}`,
  }).eq('id', id))
}

// answer_keys là quan hệ 1-1 nên PostgREST có thể trả về object hoặc mảng
function firstKey(k) {
  return Array.isArray(k) ? k[0] : k
}

// Tải bài tập đầy đủ (kể cả đáp án và câu trả lời) cho trang sửa / theo dõi của giáo viên
export async function fetchAssignmentFull(id) {
  const [assignment, exercises, recipients, answers, retries, notesByStudent] = await Promise.all([
    supabase.from('assignments').select('*').eq('id', id).maybeSingle().then(unwrap),
    supabase
      .from('exercises')
      .select('*, answer_keys(answer_md, method_md, correct)') // *: máy chủ chưa có cột max_score vẫn đọc được
      .eq('assignment_id', id)
      .order('sort_order')
      .then(unwrap),
    supabase.from('assignment_recipients').select('*, student:profiles(id, full_name, grade)').eq('assignment_id', id).then(unwrap),
    supabase.from('submission_answers').select('student_id, exercise_id, answer, is_correct, points').eq('assignment_id', id).then(unwrap),
    loadRetries({ assignment_id: id }),
    loadAnswerNotes(id),
  ])
  if (!assignment) throw new Error('Không tìm thấy bài tập (có thể đã bị xóa).')
  // Các lần học sinh tự làm lại (không phải điểm chính thức): { student_id: [lần 1, lần 2, ...] }
  const retriesByStudent = {}
  for (const r of retries) (retriesByStudent[r.student_id] ??= []).push(r)
  // Gom câu trả lời theo học sinh: { student_id: { exercise_id: {answer, is_correct} } }
  const answersByStudent = {}
  for (const a of answers) {
    answersByStudent[a.student_id] ??= {}
    answersByStudent[a.student_id][a.exercise_id] = a
  }
  return {
    assignment,
    exercises: exercises.map((e) => {
      const k = firstKey(e.answer_keys)
      return {
        id: e.id,
        kind: e.kind || 'essay',
        question_md: e.question_md,
        options: e.options || null,
        correct: k?.correct ?? null,
        answer_md: k?.answer_md || '',
        method_md: k?.method_md || '',
        max_score: e.max_score,
      }
    }),
    recipients,
    answersByStudent,
    retriesByStudent,
    notesByStudent,
  }
}

// Loại câu máy chấm được
export const AUTO_KINDS = ['mcq', 'fill_blank', 'true_false', 'short']

// Thống kê chấm tự động (bài thường): số câu máy chấm được và số câu đúng hoàn toàn
export function autoSummary(exercises, answers = {}) {
  const auto = exercises.filter((e) => AUTO_KINDS.includes(e.kind))
  const mcq = exercises.filter((e) => e.kind === 'mcq')
  const correct = auto.filter((e) => answers[e.id]?.is_correct === true).length
  return { autoTotal: auto.length, mcqTotal: mcq.length, correct, allAuto: auto.length === exercises.length && exercises.length > 0 }
}
