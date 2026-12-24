import { supabase, unwrap } from './supabase.js'

// Góp ý của người dùng (bảng feedback). Học sinh gửi, giáo viên xem ở trang "Góp ý".
export const FEEDBACK_CHANGED = 'feedback-changed'

export const KINDS = [
  { id: 'idea', label: 'Ý tưởng', emoji: '💡' },
  { id: 'bug', label: 'Báo lỗi', emoji: '🐞' },
  { id: 'praise', label: 'Lời khen', emoji: '💖' },
  { id: 'other', label: 'Khác', emoji: '💬' },
]
export const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k]))

// Mức hài lòng 1–5
export const RATINGS = [
  { value: 1, emoji: '😞', label: 'Chưa ổn' },
  { value: 2, emoji: '😕', label: 'Tạm' },
  { value: 3, emoji: '🙂', label: 'Được' },
  { value: 4, emoji: '😄', label: 'Thích' },
  { value: 5, emoji: '🤩', label: 'Rất thích' },
]

export async function sendFeedback({ kind, rating, message, page }) {
  unwrap(await supabase.from('feedback').insert({ kind, rating: rating || null, message: message.trim(), page: page || null }))
}

export async function fetchFeedback() {
  return unwrap(
    await supabase
      .from('feedback')
      .select('id, kind, rating, message, page, seen, created_at, user:profiles(id, full_name, grade)')
      .order('created_at', { ascending: false })
  )
}

// Trả dòng đã đổi / đã xóa: RLS chặn thì rỗng mà không báo lỗi, nơi gọi tự kiểm
export async function markFeedbackSeen(ids, seen = true) {
  const rows = []
  // chia nhỏ: danh sách mã dài làm URL quá dài
  for (let i = 0; i < ids.length; i += 50) rows.push(...unwrap(await supabase.from('feedback').update({ seen }).in('id', ids.slice(i, i + 50)).select('id')))
  return rows
}

export async function deleteFeedback(id) {
  return unwrap(await supabase.from('feedback').delete().eq('id', id).select('id'))
}

// Số góp ý giáo viên chưa xem. Lỗi (vd. chưa chạy lại schema.sql) → 0
export async function countUnseenFeedback() {
  const { count, error } = await supabase.from('feedback').select('id', { count: 'exact', head: true }).eq('seen', false)
  return error ? 0 : count || 0
}
