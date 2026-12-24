// Luật THUẦN cho khung giáo viên mới (frame.tsx): ai được vào chế độ dữ liệu thật, project nào được phép, máy nào dùng nền đặc.
// Có test ở tests/teacherData.test.js.

export const TEST_PROJECT_REF = 'yckufjjkjugqcihszdkq'
export const REAL_PROJECT_REF = 'jirnmktriybueqqzcoxk'

/** Chỉ chấp nhận URL gốc HTTPS của project THỬ. KHÔNG nới: test chạy với máy chủ và nút Bỏ giao dùng hàm này để không ghi vào app thật. */
export function isTestProject(url: string | undefined | null): boolean {
  const origin = `https://${TEST_PROJECT_REF}.supabase.co`
  return url === origin || url === `${origin}/`
}

/** Máy chủ được chạy giao diện giáo viên mới: đúng URL gốc HTTPS của project THỬ hoặc app thật. */
export function isAppProject(url: string | undefined | null): boolean {
  const origin = `https://${REAL_PROJECT_REF}.supabase.co`
  return isTestProject(url) || url === origin || url === `${origin}/`
}

export function isUnassignEnabled(url: string | undefined, flag: string | undefined) {
  return isTestProject(url) && flag === '1'
}

export async function loadRealTeacherModule() {
  if (!isAppProject(import.meta.env.VITE_SUPABASE_URL)) {
    throw new Error('Máy chủ này không dùng được dữ liệu thật trong giao diện mới.')
  }
  return import('./supabase')
}

/** Cùng luật ProtectedRoute roles={['teacher','admin']}: có phiên + hồ sơ + vai trò giáo viên / admin; thiếu gì cũng về /login. */
export function staffAccess(
  session: { user: { id: string } } | null | undefined,
  profile: { id: string; role: string } | null | undefined
): 'ok' | 'login' {
  if (!session || !profile || profile.id !== session.user.id) return 'login'
  return profile.role === 'teacher' || profile.role === 'admin' ? 'ok' : 'login'
}

/**
 * Máy yếu / chế độ Tối ưu của app → 'lite' (kính mờ thanh bên + đầu trang chuyển nền đặc).
 * ?perf=lite | ?perf=full ép một chế độ (để chụp ảnh so sánh).
 */
export function perfLevel(o: { cores?: number; memory?: number; appMode?: string; force?: string | null }): 'lite' | 'full' {
  if (o.force === 'lite' || o.force === 'full') return o.force
  if (o.appMode === 'lite') return 'lite'
  if (typeof o.cores === 'number' && o.cores > 0 && o.cores <= 4) return 'lite'
  if (typeof o.memory === 'number' && o.memory > 0 && o.memory <= 4) return 'lite'
  return 'full'
}
