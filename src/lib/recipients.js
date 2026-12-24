import { supabase, unwrap } from './supabase.js'

// Giao nhanh bài giảng / bài tập cho học sinh ngay từ danh sách (không qua trang Sửa).
// Hai giáo viên giao cùng bài cho một học sinh vẫn là MỘT dòng giao; cột assigned_by ghi ai đã giao.
// course: giao cả khóa; máy chủ tự tạo / bỏ dòng giao từng bài trong khóa (from_course, xem schema.sql mục "Khóa học")
const TABLES = {
  lesson: { table: 'lesson_recipients', key: 'lesson_id' },
  assignment: { table: 'assignment_recipients', key: 'assignment_id' },
  course: { table: 'course_recipients', key: 'course_id' },
}

// Người nhận hiện tại của một bài mà CHÍNH MÌNH giao (assigned_by có mình): [{ student_id, status? }]
// Học sinh nhận bài qua khóa do khóa quản; học sinh chỉ giáo viên khác giao thì chọn thêm = mình cũng giao (vẫn một dòng)
export async function fetchRecipients(kind, id) {
  const { table, key } = TABLES[kind]
  const { data } = await supabase.auth.getSession()
  const cols = kind === 'assignment' ? 'student_id, status, started_at, submitted_at' : 'student_id'
  let q = /** @type {any} */ (supabase.from(table)).select(cols).eq(key, id).contains('assigned_by', [data.session?.user.id])
  if (kind !== 'course') q = q.eq('from_course', false)
  return unwrap(await q)
}

// Giao (on) / bỏ giao phần của mình qua RPC assign_items: bỏ giao chỉ xóa dòng khi không còn giáo viên nào giao
// và học sinh chưa làm; bài đã làm giữ nguyên bài nộp + điểm (schema.sql mục "Ai giao bài")
async function assignItems(kind, ids, studentIds, on) {
  unwrap(await supabase.rpc('assign_items', { p_kind: kind, p_items: ids, p_students: studentIds, p_assign: on }))
}

// Đặt lại đúng danh sách học sinh mình giao cho một bài: bỏ người không còn chọn, thêm người mới
export async function setRecipients(kind, id, studentIds, current) {
  const want = new Set(studentIds)
  const removed = current.filter((r) => !want.has(r.student_id)).map((r) => r.student_id)
  const have = new Set(current.map((r) => r.student_id))
  const added = studentIds.filter((sid) => !have.has(sid))
  if (removed.length) await assignItems(kind, [id], removed, false)
  if (added.length) await assignItems(kind, [id], added, true)
  return { added: added.length, removed: removed.length }
}

// Giao thêm nhiều bài cho nhiều học sinh một lần (học sinh đã có bài thì giữ nguyên, chỉ ghi thêm mình là người giao)
// Học sinh đang có bài qua khóa (tự học, không chuông) thì chuyển thành bài giao riêng: có chuông, vào "Bài cần làm", vào hàng chấm
export async function addRecipients(items, studentIds) {
  for (const kind of Object.keys(TABLES)) {
    const ids = items.filter((it) => it.kind === kind).map((it) => it.id)
    if (ids.length && studentIds.length) await assignItems(kind, ids, studentIds, true)
  }
}
