import { supabase, unwrap } from './supabase.js'
import { requireRows } from './errors.js'

import { groupLabel } from './studentGroups.js'

// RLS chặn thì sửa / xóa trả 0 dòng mà không báo lỗi: select rồi requireRows
const NO_GROUP = 'Không tìm thấy nhóm của bạn hoặc bạn không có quyền sửa.'
const NO_STUDENT = 'Học sinh này không còn trong danh sách của bạn hoặc bạn không có quyền sửa.'

async function myId() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id
}

// Nhóm của giáo viên đang đăng nhập (RLS: chỉ nhóm của mình), kèm mã mời
export async function fetchGroupRows() {
  return unwrap(await supabase.from('student_groups').select('id, name, note, sort_order, join_code'))
}

// Tạo nhóm mới; trả về dòng nhóm (có id + join_code do CSDL sinh)
export async function createGroup(name, note) {
  const result = await supabase.from('student_groups').insert({ name, note: note || null }).select('id, name, note, sort_order, join_code').single()
  // cùng câu với RPC rename_student_group
  if (result.error?.message?.includes('student_groups_teacher_name_key')) throw new Error(`Bạn đã có nhóm tên "${name}"`)
  return unwrap(result)
}

export async function updateGroupNote(id, note) {
  requireRows(unwrap(await supabase.from('student_groups').update({ note: note || null }).eq('id', id).select('id')), NO_GROUP)
}

// Đổi tên nhóm (RPC kiểm tên trùng trong cùng giáo viên)
export async function renameGroup(id, newName) {
  unwrap(await supabase.rpc('rename_student_group', { p_group: id, p_name: newName }))
}

// Xóa nhóm: các em trong nhóm thành "chưa xếp nhóm" (group_id set null), vẫn ở trong lớp
export async function deleteGroup(id) {
  requireRows(unwrap(await supabase.from('student_groups').delete().eq('id', id).select('id')), NO_GROUP)
}

// Đổi mã mời: mã cũ hết dùng; trả về mã mới
export async function newGroupCode(id) {
  return unwrap(await supabase.rpc('new_group_code', { p_group: id }))
}

// Xếp học sinh vào nhóm (groupId = null: bỏ khỏi nhóm nhưng còn trong lớp)
export async function moveStudent(studentId, groupId) {
  requireRows(unwrap(await supabase.from('teacher_students').update({ group_id: groupId }).eq('teacher_id', await myId()).eq('student_id', studentId).select('student_id')), NO_STUDENT)
}

// Bỏ học sinh khỏi lớp của mình (không xóa tài khoản)
export async function removeStudentFromClass(studentId) {
  requireRows(unwrap(await supabase.from('teacher_students').delete().eq('teacher_id', await myId()).eq('student_id', studentId).select('student_id')), NO_STUDENT)
}

// Lớp của một mã, để em xác nhận trước khi vào: {group_id, group_name, teacher_id, teacher_name}
// + firstTime: em chưa có giáo viên nào · joined: đang ở lớp này · moving: đang ở nhóm khác của giáo viên này
export async function previewGroup(code) {
  const [group, mine] = await Promise.all([
    supabase.rpc('join_group_preview', { p_code: code }).then(unwrap),
    supabase.from('teacher_students').select('teacher_id, group_id').eq('student_id', await myId()).then(unwrap),
  ])
  const current = mine.find((r) => r.teacher_id === group.teacher_id)?.group_id
  return { ...group, firstTime: !mine.length, joined: current === group.group_id, moving: !!current && current !== group.group_id }
}

// Vào lớp: trả về {group_id, group_name, teacher_id, teacher_name}. Máy chủ chỉ nhận fullName khi em chưa có giáo viên nào.
export async function joinGroup(code, fullName) {
  return unwrap(await supabase.rpc('join_group_with_name', { p_code: code, p_full_name: fullName }))
}

// Học sinh của giáo viên này, kèm nhóm (group_name suy từ teacher_students.group_id; các nơi khác vẫn đọc s.group_name)
export async function fetchStudents() {
  const rows = unwrap(
    await supabase
      .from('teacher_students')
      .select('group_id, student:profiles!student_id(id, full_name, grade, subjects), group:student_groups(name)')
      .eq('teacher_id', await myId())
  )
  return rows
    .filter((r) => r.student)
    .map((r) => ({ ...r.student, group_id: r.group_id, group_name: r.group?.name ?? null }))
    .sort((a, b) => (a.group_name ? 0 : 1) - (b.group_name ? 0 : 1) || (a.group_name || '').localeCompare(b.group_name || '', 'vi') || (a.full_name || '').localeCompare(b.full_name || '', 'vi'))
}

export function studentLabel(s) {
  if (!s) return '(học sinh đã bị xóa)'
  const parts = [s.full_name || '(chưa đặt tên)']
  if (s.group_name) parts.push(groupLabel(s.group_name))
  if (s.grade) parts.push(`Lớp ${s.grade}`)
  return parts.join(' · ')
}

// Mã tạm cho phần tử trong danh sách (key của React)
let counter = 0
export function tempKey() {
  counter += 1
  return `k${Date.now().toString(36)}${counter}`
}
