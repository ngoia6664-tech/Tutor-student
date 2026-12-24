// Nhóm học sinh (thuần, không gọi CSDL): tên nhóm tự do, mỗi giáo viên có nhóm riêng ở bảng student_groups (kèm mã mời).

/** Tên hiển thị: tên một chữ cái cũ (A–E) → "Nhóm A"; tên tự đặt giữ nguyên. */
export function groupLabel(name) {
  return /^[A-Za-z]$/.test(name) ? `Nhóm ${name}` : name
}

/**
 * Gom học sinh theo nhóm. Nhóm = dòng student_groups (kể cả rỗng) + tên nhóm có trong học sinh (group_name lấy từ teacher_students).
 * Sắp: sort_order tăng dần (nhóm chưa có dòng đứng cuối) rồi theo tên.
 * @param {{ group_name?: string | null }[]} students
 * @param {{ id?: string, name: string, note?: string | null, sort_order?: number | null, join_code?: string | null }[]} rows
 * @returns {{ groups: { id: string | null, name: string, note: string, joinCode: string, students: any[] }[], ungrouped: any[] }}
 */
export function buildGroups(students, rows) {
  const map = new Map()
  for (const r of rows || []) map.set(r.name, { id: r.id ?? null, joinCode: r.join_code || '', name: r.name, note: r.note || '', order: r.sort_order ?? 0, students: [] })
  const ungrouped = []
  for (const s of students || []) {
    if (!s.group_name) {
      ungrouped.push(s)
      continue
    }
    if (!map.has(s.group_name)) map.set(s.group_name, { id: null, joinCode: '', name: s.group_name, note: '', order: Infinity, students: [] })
    map.get(s.group_name).students.push(s)
  }
  const groups = [...map.values()]
    .sort((a, b) => (a.order === b.order ? 0 : a.order < b.order ? -1 : 1) || a.name.localeCompare(b.name, 'vi'))
    .map(({ id, joinCode, name, note, students: list }) => ({ id, joinCode, name, note, students: list }))
  return { groups, ungrouped }
}

/**
 * Tóm tắt một nhóm cho khối nhóm: điểm TB của các em đã có điểm, tổng bài chờ chấm, tổng bài quá hạn.
 * @param {{ id: string }[]} list
 * @param {Record<string, { avg?: number | null, done?: number, overdue?: number }>} stats
 */
export function summarizeGroup(list, stats) {
  let sum = 0
  let n = 0
  let pending = 0
  let overdue = 0
  for (const s of list) {
    const st = stats[s.id]
    if (!st) continue
    if (typeof st.avg === 'number') {
      sum += st.avg
      n++
    }
    pending += st.done || 0
    overdue += st.overdue || 0
  }
  return { avg: n ? sum / n : null, pending, overdue }
}
