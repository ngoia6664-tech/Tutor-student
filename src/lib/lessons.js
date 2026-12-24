import { supabase, unwrap, LESSON_BUCKET } from './supabase.js'
import { safeFileName } from './files.js'

function randomFolder() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

// Tải file đính kèm lên Storage, trả về đường dẫn <uid>/<thư mục ngẫu nhiên>/<tên file>
// (CSDL chỉ cho ghi + gắn file trong thư mục <uid> của chính mình: policy lesson_files_staff_write, trigger content_owner)
export async function uploadLessonFile(file) {
  const uid = (await supabase.auth.getSession()).data.session?.user?.id
  if (!uid) throw new Error('Phiên đăng nhập đã hết, hãy đăng nhập lại rồi tải file.')
  const path = `${uid}/${randomFolder()}/${safeFileName(file.name)}`
  unwrap(
    await supabase.storage.from(LESSON_BUCKET).upload(path, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false,
    })
  )
  return path
}

export async function removeLessonFile(path) {
  if (!path) return
  unwrap(await supabase.storage.from(LESSON_BUCKET).remove([path]))
}

// Link tải tạm thời (bucket riêng tư) – RLS chỉ cho học sinh được giao bài
export async function lessonFileUrl(path) {
  const data = unwrap(await supabase.storage.from(LESSON_BUCKET).createSignedUrl(path, 3600))
  return data.signedUrl
}

export async function deleteLesson(lesson, { currentOnly = false } = {}) {
  // RLS chặn (bài Kho chung / của người khác) thì không báo lỗi mà xóa 0 dòng → tự báo, và không đụng tới file
  const query = supabase.from('lessons').delete().eq('id', lesson.id)
  if (currentOnly) query.is('superseded_at', null)
  const rows = unwrap(await query.select(currentOnly ? 'id, file_path' : 'id'))
  if (!rows?.length) throw new Error('Không xóa được: bài giảng thuộc Kho chung hoặc đã bị xóa.')
  const path = currentOnly ? rows[0].file_path : lesson.file_path
  if (path) {
    try {
      // Bản cũ có thể dùng chung file với bản hiện hành.
      if (currentOnly && unwrap(await supabase.from('lessons').select('id').eq('file_path', path).limit(1)).length) return
      await removeLessonFile(path)
    } catch (e) {
      console.warn('Không xóa được file bài giảng', e)
    }
  }
}
