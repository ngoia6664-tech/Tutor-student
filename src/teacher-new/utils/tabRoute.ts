import { useEffect, useRef } from 'react'
import { TEACHER_TAB, TEACHER_TAB_CHANGE, TEACHER_TAB_PATHS } from '../../lib/libraryEditorFrame'

/** Đường dẫn của từng tab trên trang ngoài */
export const TAB_PATHS: Record<string, string> = {
  overview: '/teacher',
  students: '/teacher/lop-hoc',
  library: '/teacher/kho',
  'exam-builder': '/teacher/soan-de',
  grading: '/teacher/cham-bai',
  reports: '/teacher/bao-loi',
  versions: '/teacher/phien-ban',
  schedule: '/teacher/lich-day',
  community: '/teacher/bang-tin',
}

/** undefined: đường dẫn không thuộc tab nào */
export const tabOfPath = (path: unknown) =>
  Object.keys(TAB_PATHS).find((id) => typeof path === 'string' && TAB_PATHS[id] === path.replace(/\/$/, ''))

/** Đăng nhập lại xong thì về đúng tab đang mở */
export function loginUrl({ pathname, search }: Pick<Location, 'pathname' | 'search'>) {
  return TEACHER_TAB_PATHS.includes(pathname) ? `/login?next=${encodeURIComponent(pathname + search)}` : '/login'
}

/** undefined: không nằm trong /teacher (trang xem mẫu, /preview/teacher), địa chỉ không đổi theo tab */
export function readTab() {
  if (window.parent === window) return undefined
  try {
    return tabOfPath(window.parent.location.pathname)
  } catch {
    return undefined
  }
}

/**
 * Báo trang ngoài đổi địa chỉ theo tab, và đổi tab khi trang ngoài báo có Back / Forward.
 * tab null: đang ở chế độ quản trị, không có đường dẫn riêng.
 * leave: chạy việc rời tab, hỏi trước nếu còn dở; chọn ở lại thì không gọi.
 */
export function useTabRoute({ tab, leave, open }: {
  tab: string | null
  leave: (go: () => void) => void
  open: (tab: string) => void
}) {
  const latest = useRef({ tab, leave, open })
  useEffect(() => { latest.current = { tab, leave, open } })

  function report(id: string, replace = false) {
    if (window.parent !== window) window.parent.postMessage({ type: TEACHER_TAB_CHANGE, path: TAB_PATHS[id], replace }, location.origin)
  }

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== TEACHER_TAB) return
      const target = tabOfPath(event.data.path)
      const { tab: current, leave: ask, open: go } = latest.current
      if (!target || target === current) return
      let left = false
      ask(() => { left = true; go(target) })
      // Còn việc dở: trong lúc hỏi, địa chỉ trở lại tab đang đứng
      if (!left && current) report(current)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const placed = useRef(false)
  useEffect(() => {
    if (!tab) return
    report(tab, !placed.current)
    placed.current = true
  }, [tab])
}
