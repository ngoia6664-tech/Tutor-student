import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { errMsg } from '../lib/errors.js'
import { setMusicChoice } from '../lib/spaceSound.js'
import { clearNav } from '../lib/navMemory.js'
import { clearSyncedDraftsOnSignOut } from '../lib/drafts.js'

const AuthContext = createContext(null)

// Lưu hồ sơ lần trước trên máy: mở app hiện giao diện ngay, không đợi tải profiles
// (vẫn tải lại ở nền để cập nhật; quyền thật do RLS trên máy chủ quyết định)
const PROFILE_KEY = 'profile-cache'
function readCachedProfile() {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_KEY))
    return p?.id && ['student', 'teacher', 'admin'].includes(p.role) ? { userId: p.id, profile: p, error: null } : null
  } catch {
    return null
  }
}
function writeCachedProfile(profile) {
  try {
    if (profile) localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
    else localStorage.removeItem(PROFILE_KEY)
  } catch {
    // bỏ qua
  }
}

export function AuthProvider({ children }) {
  // undefined = chưa biết (đang khởi động), null = chưa đăng nhập
  const [session, setSession] = useState(undefined)
  // Gắn profile với userId để tránh hiển thị nhầm profile của phiên cũ
  const [profileState, setProfileState] = useState(() => readCachedProfile() || { userId: null, profile: null, error: null })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      if (!s) {
        writeCachedProfile(null)
        clearNav()
      }
      setSession(s ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id ?? null

  // Tải hồ sơ (role, nhóm...) mỗi khi người dùng thay đổi
  useEffect(() => {
    if (!userId) return
    let active = true
    supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        let message = null
        if (error) message = errMsg(error)
        else if (!data)
          message =
            'Tài khoản này chưa có hồ sơ trong bảng profiles. Hãy chạy lại supabase/schema.sql (phần tạo hồ sơ cho tài khoản có sẵn) – xem README.'
        else if (!['student', 'teacher', 'admin'].includes(data.role)) message = `Vai trò không hợp lệ: ${data.role}`
        // Lỗi mạng mà đang có hồ sơ đã lưu của đúng người này: giữ hồ sơ cũ, không chặn app
        if (error) return setProfileState((s) => (s.userId === userId && s.profile ? s : { userId, profile: null, error: message }))
        writeCachedProfile(message ? null : data)
        setProfileState({ userId, profile: message ? null : data, error: message })
      })
    return () => {
      active = false
    }
  }, [userId, reloadKey])

  const profileReady = !userId || profileState.userId === userId
  const value = {
    session,
    user: session?.user ?? null,
    profile: userId && profileReady ? profileState.profile : null,
    profileError: userId && profileReady ? profileState.error : null,
    loading: session === undefined || !profileReady,
    reloadProfile: () => {
      setProfileState({ userId: null, profile: null, error: null })
      setReloadKey((k) => k + 1)
    },
    signOut: async () => {
      // Phiên mới thì hỏi lại "Bật nhạc nền không?" khi mở kính viễn vọng
      setMusicChoice(null)
      if (userId) await clearSyncedDraftsOnSignOut(userId)
      return supabase.auth.signOut()
    },
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider')
  return ctx
}
