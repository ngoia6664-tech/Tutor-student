// Mỗi bài (học sinh, bài, nháp chính thức / luyện) chỉ MỘT tab được sửa, ghi nháp và nộp (THIET_KE_NHAP.md).
// navigator.locks: tab đóng, treo hay bị tắt thì khóa tự nhả. "Dùng ở tab này" = steal: tab đang giữ mất quyền ngay.
// onChange(true) = tab này được sửa; onChange(false) = tab khác đang sửa hoặc vừa chiếm quyền.
/** @param {string} name @param {(mine: boolean) => void} onChange */
export function openTabLock(name, onChange) {
  const locks = globalThis.navigator?.locks
  let owner = null
  let closed = false
  let release = () => {}
  const set = (mine) => {
    if (!closed && mine !== owner) onChange((owner = mine))
  }
  function lock(steal, retries) {
    locks.request(`g5:tab:${name}`, steal ? { steal: true } : { ifAvailable: true }, (held) => {
      if (!held || closed) {
        // shortcut: StrictMode (chỉ lúc dev) mở lại ngay khi khóa cũ của chính tab này chưa kịp nhả, nên hỏi lại một lần sau 100 ms
        if (!held && !closed) retries ? setTimeout(() => lock(false, 0), 100) : set(false)
        return null
      }
      set(true)
      return new Promise((resolve) => { release = () => resolve(null) })
    }).catch(() => set(false)) // tab khác vừa bấm "Dùng ở tab này"
  }
  // Dự phòng cho trình duyệt không có navigator.locks (Codex 10A Cao #2): giữ khóa thuê ngắn trong localStorage
  const fallbackKey = `g5:tab-fallback:${name}`
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  const LEASE_MS = 15_000
  /** @type {ReturnType<typeof setInterval> | null} */
  let beat = null

  function readLease() {
    try {
      const raw = globalThis.localStorage?.getItem(fallbackKey)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }
  function writeLease() {
    try {
      globalThis.localStorage?.setItem(fallbackKey, JSON.stringify({ token, exp: Date.now() + LEASE_MS }))
    } catch {
      // Bỏ qua khi trình duyệt chặn localStorage
    }
  }
  function fallbackAcquire(steal) {
    const cur = readLease()
    const busy = cur && cur.token !== token && cur.exp > Date.now()
    if (busy && !steal) {
      set(false)
      return
    }
    writeLease()
    set(true)
    if (beat) clearInterval(beat)
    beat = setInterval(() => {
      if (closed) return
      const nowLease = readLease()
      if (nowLease && nowLease.token !== token && nowLease.exp > Date.now()) {
        if (beat) clearInterval(beat)
        beat = null
        set(false)
        return
      }
      writeLease()
    }, 5_000)
  }

  if (locks) lock(false, 1)
  else fallbackAcquire(false)
  return {
    take: () => (locks ? lock(true, 0) : fallbackAcquire(true)),
    close: () => {
      closed = true
      if (beat) clearInterval(beat)
      beat = null
      if (!locks) {
        try {
          const cur = readLease()
          if (cur?.token === token) globalThis.localStorage?.removeItem(fallbackKey)
        } catch {
          // Bỏ qua
        }
      }
      release()
    },
  }
}
