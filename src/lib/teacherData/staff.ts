import type { Session } from '@supabase/supabase-js'
import { hasConsent } from '../consent.js'
import { supabase } from '../supabase.js'
import { staffAccess } from './access'
import type { Me } from './index'

const CHECK_FAILED = 'Không kiểm tra được tài khoản vì lỗi mạng hoặc máy chủ. Hãy thử lại.'

/** Máy chủ trả lời rõ là không cho (401, 403, phiên bị thu hồi...). Không có mã, 408, 429, 5xx là mạng / máy chủ hỏng: chưa biết quyền. */
const refused = (status: number | undefined) => status >= 400 && status < 500 && status !== 408 && status !== 429

/** null: không có phiên hoặc không phải giáo viên / quản trị viên. Lỗi mạng, máy chủ thì ném lỗi; cả hai đều không được cho qua. */
export async function requireStaff(observedSession?: Session): Promise<Me | null> {
  if (!supabase) return null
  const current = observedSession ? null : await supabase.auth.getSession()
  const session = observedSession ?? current?.data.session
  if (current?.error && !refused(current.error.status)) throw new Error(CHECK_FAILED, { cause: current.error })
  if (current?.error || !session) return null
  const { data: profile, error, status } = await supabase.from('profiles')
    .select('id, full_name, role').eq('id', session.user.id).maybeSingle()
  if (error && !refused(status)) throw new Error(CHECK_FAILED, { cause: error })
  if (error || staffAccess(session, profile) !== 'ok') return null
  return { id: profile.id, name: profile.full_name || 'Giáo viên', role: profile.role }
}

/** ready(null, true): chưa kiểm được quyền vì mạng / máy chủ hỏng, chưa có me nên không được hiện dữ liệu; gọi hàm dừng rồi watchStaff lại để thử lại. */
export function watchStaff(clear: () => void, ready: (me: Me | null, failed?: boolean) => void) {
  const db = supabase
  if (!db) throw new Error('Thiếu cấu hình đăng nhập.')
  let userId: string | null | undefined
  let generation = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const { data: { subscription } } = db.auth.onAuthStateChange((_event, session) => {
    const nextId = session?.user.id ?? null
    if (userId === nextId) return
    userId = nextId
    const current = ++generation
    clearTimeout(timer)
    clear()
    if (!session) {
      ready(null)
      return
    }
    // Xác thực token và đọc hồ sơ sau khi SDK nhả khóa phiên.
    timer = setTimeout(async () => {
      let me: Me | null = null
      let failed = false
      try {
        const { data, error } = await db.auth.getUser(session.access_token)
        if (current !== generation) return
        if (error) failed = !refused(error.status)
        else if (data.user?.id === nextId) {
          me = await requireStaff(session)
          // Mở thẳng trang này thì không có khung ngoài (ConsentGate) hỏi đồng ý: chưa đồng ý thì về /login, từ đó vào /teacher và được hỏi
          if (me && window.top === window && !await hasConsent(me)) me = null
        }
      } catch {
        failed = true
      }
      if (current !== generation) return
      if (failed) ready(null, true)
      else ready(me)
    }, 0)
  })
  return () => {
    ++generation
    clearTimeout(timer)
    subscription.unsubscribe()
  }
}

export async function signOutStaff() {
  if (!supabase) throw new Error('Thiếu cấu hình đăng nhập.')
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}
