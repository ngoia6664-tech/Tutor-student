// Bản nháp câu trả lời của học sinh, lưu trên máy (localStorage) để lỡ tắt trình duyệt không mất bài,
// và bản sao trên máy chủ (assignment_drafts) để đổi thiết bị vẫn còn (phiên nháp: lib/useDraftSync.js).
// Dùng ở trang làm bài (StudentAssignment) và cột phải Bài cần làm (StudentHome: "Đang làm dở").
// Thiết kế: AI/CLAUDE/sql_g5_fix/THIET_KE_NHAP.md. Không so giờ giữa các máy; chỉ so nội dung và
// phiên bản máy chủ (updated_at) mà bản trên máy dựa vào.
import { supabase } from './supabase.js'

// Khóa cũ (không "g5:") do giao diện trước G5 ghi; ":unassigned" do G5-FIX-4/5 ghi. Chỉ đọc và dọn.
/** @param {string} assignmentId @param {string} studentId @param {boolean} [retry] @param {boolean} [legacy] */
export const draftKey = (assignmentId, studentId, retry = false, legacy = false) =>
  `${legacy ? '' : 'g5:'}${retry ? 'draft-retry' : 'draft-answers'}:${studentId}:${assignmentId}`

/** Mọi khóa có thể chứa nháp của một bài, khóa đang dùng đứng đầu */
export const draftSlots = (assignmentId, studentId, retry = false) => {
  const key = draftKey(assignmentId, studentId, retry)
  return [key, draftKey(assignmentId, studentId, retry, true), `${key}:unassigned`]
}

/** @param {string} key @param {boolean} [includeLegacy] @returns {Record<string, any> | null} */
export function readDraft(key, includeLegacy = true) {
  try {
    const legacy = includeLegacy && key.startsWith('g5:') ? localStorage.getItem(key.slice(3)) : null
    return JSON.parse(localStorage.getItem(key) || legacy || 'null')
  } catch {
    return null
  }
}

/**
 * Ghi nháp: nội dung, giờ sửa (phiên bản trên máy), mã lượt, và phiên bản máy chủ mà bản này dựa vào (base).
 * @param {string} key @param {Record<string, any> | null} value @param {number} [attempt] @param {number} [copiedAt] @param {string | null} [base]
 */
export function writeDraft(key, value, attempt, copiedAt, base) {
  const at = copiedAt ?? Math.max(Date.now(), readDraftAttempt(key) === (attempt ?? null) ? readDraftTime(key) + 1 : 0)
  try {
    // Bản trống chỉ được giữ khi nó thay một bản máy chủ (base): học sinh chọn "Bài trống" lúc mất mạng
    if (value && (draftCount(value) || base)) {
      localStorage.setItem(key, JSON.stringify(value))
      localStorage.setItem(`${key}:t`, String(at))
      if (attempt != null) localStorage.setItem(`${key}:attempt`, String(attempt))
      else localStorage.removeItem(`${key}:attempt`)
      if (base) localStorage.setItem(`${key}:base`, base)
      else localStorage.removeItem(`${key}:base`)
    } else {
      for (const suffix of ['', ':t', ':attempt', ':base']) localStorage.removeItem(key + suffix)
    }
  } catch {
    // Trình duyệt chặn lưu trữ: nơi gọi tự kiểm bằng readDraft và báo học sinh
  }
  return at
}

/** @param {string} key @returns {string | null} null = không có / trình duyệt chặn đọc */
function readItem(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
/** Lúc ghi bản nháp trên máy (ms); 0 = không có @param {string} key */
export const readDraftTime = (key) => Number(readItem(`${key}:t`)) || 0
/** @param {string} key */
export const readDraftAttempt = (key) => Number(readItem(`${key}:attempt`)) || null

/** Bản nháp ở một khóa (null nếu trống) @param {string} key */
export function readSlot(key) {
  const answers = readDraft(key, false)
  const base = readItem(`${key}:base`) // không đọc được thì coi như chưa biết bản máy chủ
  if (!draftCount(answers) && !(answers && base)) return null
  return { key, answers, at: readDraftTime(key), attempt: readDraftAttempt(key), base }
}

// JSONB có thể đổi thứ tự khóa trong phản hồi, nên so giá trị của từng khóa.
export function sameAnswers(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length
    && keys.every((key) => Object.hasOwn(right, key) && sameAnswers(left[key], right[key]))
}

// Đăng xuất: chỉ dọn bản trên máy có NỘI DUNG trùng bản trên máy chủ của CÙNG LƯỢT (không so giờ).
// Bản lượt 2 trùng nội dung nháp lượt 1 còn trên máy chủ thì giữ (N12). Bản chưa rõ lượt: nội dung đã nằm trên máy chủ.
/** @param {string} studentId @param {{assignment_id: string, retry: boolean, answers: any, updated_at?: string, draft_attempt?: number | null}[]} rows */
export function clearSyncedDrafts(studentId, rows) {
  for (const row of rows) {
    for (const key of draftSlots(row.assignment_id, studentId, row.retry)) {
      const slot = readSlot(key)
      if (slot && sameAnswers(slot.answers, row.answers) && (slot.attempt == null || slot.attempt === (row.draft_attempt ?? 1))) writeDraft(key, null)
    }
  }
}

// Phản hồi có thể đến muộn, sau khi máy khác đã thay bản: chỉ dọn dòng mà lần đọc lại vẫn thấy đúng phiên bản đó.
// Với mã mới, dòng chỉ bị thay bởi máy đã thấy đúng bản đó; khe còn lại là tab mã cũ (THIET_KE_NHAP.md mục 4). Lỗi thì giữ.
/** @param {string} studentId */
export async function clearSyncedDraftsOnSignOut(studentId) {
  const read = () => supabase.from('assignment_drafts').select('*').eq('student_id', studentId)
    .abortSignal(AbortSignal.timeout(2000)).then(({ data, error }) => (error ? Promise.reject(error) : data))
  try {
    const first = await read()
    const again = await read()
    clearSyncedDrafts(studentId, again.filter((row) => first.some((r) => r.assignment_id === row.assignment_id
      && r.retry === row.retry && r.updated_at === row.updated_at)))
  } catch {
    // Không có xác nhận máy chủ thì giữ nháp trên máy.
  }
}

// ---- Bản nháp trên máy chủ (bảng assignment_drafts), để đổi thiết bị vẫn còn ----
// raw = updated_at nguyên văn máy chủ trả, dùng làm điều kiện ghi (so bằng, không so lớn nhỏ giữa các máy).
// Mạng treo không được giữ hàng đợi nháp (và lần kiểm trước khi nộp) quá lâu
const TIMEOUT_MS = 8000

/**
 * Kiểm tra phiên xác thực hiện tại vẫn là của đúng học sinh đã tạo tác vụ (Codex 10A Cao #1).
 * Nếu đã đăng xuất hoặc đổi sang tài khoản khác thì hủy tác vụ ngay, không gửi yêu cầu lên máy chủ.
 * @param {string | null | undefined} expectedStudentId
 */
export async function verifyActiveStudent(expectedStudentId) {
  if (!expectedStudentId || typeof supabase?.auth?.getSession !== 'function') return
  const res = await supabase.auth.getSession()
  const activeId = res?.data?.session?.user?.id
  if (activeId && activeId !== expectedStudentId) {
    throw new Error('Phiên đăng nhập đã đổi tài khoản, thao tác cũ đã bị hủy.')
  }
  return activeId
}

/** @param {string} assignmentId @param {boolean} retry @param {string | null} [studentId] */
export async function fetchServerDraft(assignmentId, retry, studentId = null) {
  await verifyActiveStudent(studentId)
  let q = supabase
    .from('assignment_drafts')
    .select('*')
    .eq('assignment_id', assignmentId)
    .eq('retry', retry)
  if (studentId) q = q.eq('student_id', studentId)
  const { data, error } = await q
    .abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    .maybeSingle()
  if (error) throw error
  return data ? { answers: data.answers || {}, raw: data.updated_at, attempt: data.draft_attempt ?? null } : null
}

/** Số câu đã làm của mọi bản nháp (bài thường) trên máy chủ: Map assignment_id → số câu. Lỗi thì trả Map rỗng. */
export async function fetchServerDraftCounts() {
  const { data, error } = await supabase.from('assignment_drafts').select('assignment_id, answers').eq('retry', false)
  return new Map(error ? [] : data.map((r) => [r.assignment_id, draftCount(r.answers)]))
}

const CONFLICT = new Set(['23505', 'P5001'])

/**
 * Ghi có điều kiện: chỉ ghi khi máy chủ vẫn đang giữ đúng bản `base` (null = chưa có dòng).
 * Trả updated_at mới; null = máy chủ đã có bản khác (cần đọc lại); lỗi khác thì ném.
 * @param {string} assignmentId @param {boolean} retry @param {Record<string, any>} answers @param {number} at @param {number} attempt @param {string | null} [base] @param {string | null} [studentId]
 */
export async function pushServerDraft(assignmentId, retry, answers, at, attempt, base, studentId = null) {
  await verifyActiveStudent(studentId)
  const draft = {
    assignment_id: assignmentId,
    retry,
    answers,
    updated_at: new Date(at).toISOString(),
    ...(studentId ? { student_id: studentId } : {}),
  }
  const send = (row) => {
    if (base) {
      let q = supabase.from('assignment_drafts').update(row).eq('assignment_id', assignmentId).eq('retry', retry)
      if (studentId) q = q.eq('student_id', studentId)
      return q.eq('updated_at', base).select('answers, updated_at').abortSignal(AbortSignal.timeout(TIMEOUT_MS))
    }
    return supabase.from('assignment_drafts').insert(row).select('answers, updated_at').abortSignal(AbortSignal.timeout(TIMEOUT_MS))
  }
  let { data, error } = await send({ ...draft, draft_attempt: attempt })
  if (error?.code === 'PGRST204') ({ data, error } = await send(draft)) // máy chủ chưa có cột draft_attempt
  if (CONFLICT.has(error?.code)) return null
  if (error) throw error
  const row = data?.[0]
  return row && sameAnswers(answers, row.answers) ? row.updated_at : null
}

/** Số câu đã trả lời trong bản nháp (bỏ câu trống); 0 = chưa làm câu nào @param {Record<string, any> | null} draft */
export function draftCount(draft) {
  if (!draft) return 0
  return Object.values(draft).filter((v) => v != null && v !== '' && !(typeof v === 'object' && !Object.keys(v).length)).length
}
