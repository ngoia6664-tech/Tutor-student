import { supabase, unwrap } from './supabase.js'

// Lời phê từng câu của giáo viên ("Giáo viên chấm:"), bảng answer_comments.
// Bảng chưa có (chưa chạy lại schema.sql) thì coi như chưa có lời phê, không làm hỏng trang.

export const NOTE_LABEL = 'Giáo viên chấm:'

// Trả về { student_id: { exercise_id: note } } (giáo viên: cả bài; học sinh: truyền studentId)
export async function loadAnswerNotes(assignmentId, studentId) {
  let q = supabase.from('answer_comments').select('student_id, exercise_id, note').eq('assignment_id', assignmentId)
  if (studentId) q = q.eq('student_id', studentId)
  const { data, error } = await q
  if (error) return {}
  const out = {}
  // Học sinh có thể nhận lời phê của nhiều giáo viên cho cùng một câu: nối lại. Giáo viên chỉ nhận dòng của mình (RLS).
  for (const r of data) {
    const m = (out[r.student_id] ??= {})
    m[r.exercise_id] = m[r.exercise_id] ? `${m[r.exercise_id]}

${r.note}` : r.note
  }
  return out
}

// Ghi lời phê của một học sinh: câu có chữ → upsert, câu xóa trắng → xóa dòng. Không đổi thì không gửi gì.
export async function saveAnswerNotes(assignmentId, studentId, notes, prev = {}) {
  const ids = new Set([...Object.keys(notes), ...Object.keys(prev)])
  const authorId = (await supabase.auth.getSession()).data.session?.user.id
  const upserts = []
  const removed = []
  for (const id of ids) {
    const v = (notes[id] || '').trim()
    if (v === (prev[id] || '').trim()) continue
    if (v) upserts.push({ assignment_id: assignmentId, student_id: studentId, exercise_id: id, author_id: authorId, note: v, updated_at: new Date().toISOString() })
    else removed.push(id)
  }
  await Promise.all([
    upserts.length && supabase.from('answer_comments').upsert(upserts, { onConflict: 'exercise_id,student_id,author_id' }).then(unwrap),
    removed.length &&
      supabase.from('answer_comments').delete().eq('student_id', studentId).eq('author_id', authorId).in('exercise_id', removed).select('exercise_id')
        .then(unwrap)
        // RLS chặn thì xóa ra ít dòng hơn mà không báo lỗi
        .then((rows) => {
          if (rows.length < removed.length) throw new Error('Chưa xóa được hết lời phê: bạn không còn quyền sửa. Hãy tải lại trang chấm.')
        }),
  ])
}
