import { isSafeImageDataUri } from './svg.js'

// G5-07 (Anh quyết sau G5-1): ảnh trong đề / bài giảng / câu trả lời CHỈ hiện từ kho của app:
//   - ảnh nhúng sẵn trong nội dung (data:image/png|jpeg|gif|webp|svg+xml;base64 — hình vẽ bài giảng, không tải gì từ ngoài);
//   - Storage của chính project (bucket lesson-files / submissions, link công khai hoặc có chữ ký);
//   - đường dẫn cùng trang (/images/..., ảnh tĩnh của app).
// Còn lại (http/https máy chủ khác, //máy-khác, data: không phải ảnh, javascript:, blob:...) → khung báo thay cho ảnh.
// Dùng chung cho Markdown.jsx (app) và teacher-new/utils/mathRenderer.tsx (khung giáo viên mới). Có test.
export const BLOCKED_IMAGE_TEXT = 'Ảnh ngoài chưa được phép — hãy tải ảnh lên kho'

const STORAGE_PATH = /^\/storage\/v1\/object\/(public|sign|authenticated)\/(lesson-files|submissions)\//
const SAME_PAGE = 'https://app.invalid'

/**
 * @param {unknown} src
 * @param {string | undefined} [storageBase] địa chỉ project Supabase (mặc định VITE_SUPABASE_URL)
 */
export function isAllowedImageSrc(src, storageBase = import.meta.env?.VITE_SUPABASE_URL) {
  if (typeof src !== 'string') return false
  const s = src.trim()
  // dấu \ và ký tự điều khiển: trình duyệt hiểu "/\máy-khác" thành link ngoài, "java\nscript:" thành javascript:
  if (!s || /[\\\u0000-\u001f]/.test(s)) return false
  if (/^data:/i.test(s)) return isSafeImageDataUri(s)
  let url
  try {
    url = new URL(s, SAME_PAGE)
  } catch {
    return false
  }
  if (url.origin === SAME_PAGE) return true
  if (!storageBase) return false
  try {
    return url.origin === new URL(storageBase).origin && STORAGE_PATH.test(url.pathname)
  } catch {
    return false
  }
}
