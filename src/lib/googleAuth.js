// Đăng nhập và liên kết Google (trang Đăng nhập, Cài đặt, teacherData). Không giữ bí mật nào của Google ở đây.
import { supabase } from './supabase.js'

// Máy dùng chung: luôn cho chọn tài khoản, không tự vào tài khoản Google đang mở
const CHOOSE_ACCOUNT = { prompt: 'select_account' }
// 'google' do linkGoogle gắn vào địa chỉ quay về, các tham số còn lại do Supabase gắn
const RETURN_PARAMS = ['google', 'code', 'error', 'error_code', 'error_description', 'sb']

/** Trình duyệt nằm trong Zalo, Facebook, Messenger, Instagram, Android WebView: Google từ chối đăng nhập ở đây. */
export const isEmbeddedBrowser = (ua = navigator.userAgent) =>
  /zalo|FBAN|FBAV|FB_IAB|MessengerForiOS|Orca-Android|Instagram|; wv\)/i.test(ua)

/** Địa chỉ trang Đăng nhập kèm chỗ cần quay lại; Login lọc `next` bằng BACK_PATH cả lúc đi lẫn lúc về. @param {string | null} [next] */
export const loginLink = (next) => `${window.location.origin}/login${next ? `?next=${encodeURIComponent(next)}` : ''}`

function refuseEmbedded() {
  if (isEmbeddedBrowser()) throw new Error('Google không cho đăng nhập trong ứng dụng này. Hãy mở trang bằng Chrome hoặc Safari.')
}

export const GOOGLE_UNKNOWN = 'Chưa kiểm được đăng nhập Google. Hãy tải lại trang.'

/** Máy chủ đã bật Google chưa. null: không hỏi được (mất mạng, máy chủ lỗi, quá 8 giây), hiện GOOGLE_UNKNOWN. @returns {Promise<boolean | null>} */
export async function googleEnabled() {
  try {
    const res = await fetch(new URL('/auth/v1/settings', import.meta.env.VITE_SUPABASE_URL), {
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      signal: AbortSignal.timeout(8000),
    })
    return res.ok ? (await res.json()).external?.google === true : null
  } catch {
    return null
  }
}

/** Chuyển sang Google để đăng nhập. @param {string | null} [next] đường dẫn cần quay lại */
export async function signInWithGoogle(next) {
  refuseEmbedded()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: loginLink(next), queryParams: CHOOSE_ACCOUNT },
  })
  if (error) throw error
}

/** Email Google đã liên kết với tài khoản đang đăng nhập; null: chưa liên kết. */
export async function googleEmail() {
  const { data, error } = await supabase.auth.getUserIdentities()
  if (error) throw error
  const google = data.identities.find((i) => i.provider === 'google')
  return google ? google.identity_data?.email || 'Google' : null
}

/** Chuyển sang Google để liên kết vào tài khoản đang đăng nhập, xong quay lại đúng trang đang mở. */
export async function linkGoogle() {
  refuseEmbedded()
  // Giao diện giáo viên nằm trong iframe mà Google không mở được trong iframe: đi và về bằng trang ngoài
  const page = window.top
  const back = new URL(page.location.href)
  for (const key of RETURN_PARAMS) back.searchParams.delete(key)
  back.searchParams.set('google', '1')
  back.hash = ''
  const { data, error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo: back.href, queryParams: CHOOSE_ACCOUNT, skipBrowserRedirect: true },
  })
  if (error?.code === 'manual_linking_disabled') throw new Error('Máy chủ chưa bật liên kết Google. Hãy báo quản trị viên.')
  if (error) throw error
  page.location.assign(data.url)
}

// Chữ trên URL ai cũng sửa được: chỉ dùng mã để chọn câu, không hiện nguyên văn
function returnError(error, code) {
  if (code === 'identity_already_exists')
    return 'Google này đã thuộc một tài khoản khác trong app nên không liên kết được. Hãy chọn Google khác hoặc báo giáo viên.'
  if (error === 'access_denied')
    return 'Bạn đã hủy, hoặc tài khoản Google này không được phép vào app. Hãy thử lại hoặc báo giáo viên.'
  return 'Chưa kết nối được với Google. Hãy thử lại.'
}

/**
 * Kết quả vừa quay về từ Google, null nếu không phải. Gọi khi đã biết phiên đăng nhập: lúc đó còn `code` nghĩa là đổi mã lỗi.
 * linking: về từ linkGoogle. path: địa chỉ đã bỏ các tham số của Google.
 * @param {string} href
 */
export function readGoogleReturn(href) {
  const url = new URL(href)
  const hash = new URLSearchParams(url.hash.slice(1))
  const get = (key) => url.searchParams.get(key) ?? hash.get(key)
  const linking = url.searchParams.has('google')
  const failed = ['code', 'error', 'error_code', 'error_description'].some((key) => get(key) !== null)
  if (!linking && !failed) return null
  const error = failed ? returnError(get('error'), get('error_code')) : null
  for (const key of RETURN_PARAMS) url.searchParams.delete(key)
  return { linking, error, path: url.pathname + url.search }
}
