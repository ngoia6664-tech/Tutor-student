// Số thông báo mới cạnh tab menu học sinh. Mở chuông không xóa số; chỉ mở đúng tab đó mới xóa.

/** @type {Record<string, string[]>} */
const TAB_KINDS = {
  '/student': ['assignment', 'extended', 'reopened'],
  '/student/results': ['scored', 'answers'],
}

/** @typedef {{ kind: string, at: string }} Item */

/** @param {string} userId */
const key = (userId) => `notif-tabs:${userId}`

// shortcut: mốc đã xem chỉ nằm trên máy này nên đổi máy thì số hiện lại, cần đồng bộ thì lưu lên profiles như notif_seen_at.
/** @param {string} userId @returns {Record<string, string>} { đường dẫn tab: at của thông báo mới nhất đã xem } */
function loadSeen(userId) {
  try {
    return JSON.parse(localStorage.getItem(key(userId)) || '{}') || {}
  } catch {
    return {}
  }
}

/** Số thông báo mới của từng tab; tab đang mở luôn là 0. @param {string} userId @param {Item[]} items @param {string} pathname */
export function tabCounts(userId, items, pathname) {
  const seen = loadSeen(userId)
  return Object.fromEntries(Object.entries(TAB_KINDS).map(([tab, kinds]) => [tab, tab === pathname ? 0
    : items.filter((it) => kinds.includes(it.kind) && (!seen[tab] || new Date(it.at) > new Date(seen[tab]))).length]))
}

/** Đang mở một tab: các thông báo của tab đó coi như đã xem. @param {string} userId @param {Item[]} items @param {string} pathname */
export function markTabSeen(userId, items, pathname) {
  const latest = items.filter((it) => TAB_KINDS[pathname]?.includes(it.kind)).map((it) => it.at)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0]
  if (!latest) return
  try {
    localStorage.setItem(key(userId), JSON.stringify({ ...loadSeen(userId), [pathname]: latest }))
  } catch {
    // không lưu được: rời tab thì số hiện lại
  }
}
