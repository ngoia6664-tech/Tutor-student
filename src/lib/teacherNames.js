import { useEffect, useState } from 'react'
import { supabase, unwrap } from './supabase.js'

// Tên giáo viên đang dạy học sinh đăng nhập (RLS: học sinh chỉ đọc hồ sơ mình + giáo viên của mình) → Map id → tên.
// Dùng cho nhãn "GV <tên>" theo cột assigned_by của dòng giao bài (mục "Ai giao bài" trong schema.sql).
// Nhớ theo phiên: mọi danh sách dùng chung một lần tải.
let cached = { uid: null, promise: null }

/** @returns {Promise<Map<string, string>>} */
export async function fetchMyTeacherNames() {
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id ?? null
  if (cached.uid !== uid || !cached.promise) {
    const promise = Promise.resolve(supabase.from('profiles').select('id, full_name').neq('role', 'student'))
      .then(unwrap)
      .then((rows) => new Map(rows.map((r) => [r.id, r.full_name || 'giáo viên'])))
    promise.catch(() => cached.promise === promise && (cached = { uid: null, promise: null })) // lỗi mạng: lần sau tải lại
    cached = { uid, promise }
  }
  return cached.promise
}

/** @returns {Map<string, string>} rỗng khi chưa tải xong / lỗi (nhãn chỉ là phụ, không báo lỗi) */
export function useTeacherNames() {
  const [names, setNames] = useState(() => new Map())
  useEffect(() => {
    let alive = true
    fetchMyTeacherNames().then((m) => alive && setNames(m), () => {})
    return () => {
      alive = false
    }
  }, [])
  return names
}

/**
 * "GV A, GV B" theo assigned_by; bỏ người không còn dạy (không đọc được tên)
 * @param {string[] | null | undefined} ids
 * @param {Map<string, string>} names
 */
export function teacherLabel(ids, names) {
  return (ids || [])
    .map((id) => names.get(id))
    .filter(Boolean)
    .map((n) => `GV ${n}`)
    .join(', ')
}
