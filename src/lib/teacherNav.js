// Điều hướng của khung giáo viên mới (TeacherShell): 6 mục thanh bên, trang nào thuộc mục nào, bấm mục thì đi đâu, tên dải "đường đi".
// Logic thuần (không React) để test. Bộ nhớ "chỗ đang làm" của từng mục nằm ở lib/navMemory.js (rememberPlace / placeUrl).
import { listUrl, placeUrl, tabOf } from './navMemory.js'

/**
 * Mục thanh bên. `to` = trang gốc của mục (đích khi chưa có chỗ nhớ); `icon` = tên trong components/Icon.jsx.
 * Tổng quan và Sổ điểm chưa có trang riêng: trang tạm (pages/tutor/TeacherOverview.jsx, TeacherGradebook.jsx) dẫn tới trang cũ tương ứng.
 */
/** @type {{ id: string, label: string, icon: import('../components/Icon.jsx').IconName, to: string }[]} */
export const TEACHER_NAV = [
  { id: 'overview', label: 'Tổng quan', icon: 'home', to: '/teacher/overview' },
  { id: 'students', label: 'Lớp & Học sinh', icon: 'users', to: '/teacher/students' },
  { id: 'library', label: 'Kho tài liệu', icon: 'library', to: '/teacher/library' },
  { id: 'assign', label: 'Giao bài', icon: 'send', to: '/teacher/assignments/new' },
  { id: 'grading', label: 'Chấm bài', icon: 'grade', to: '/teacher/assignments' },
  { id: 'gradebook', label: 'Sổ điểm', icon: 'table', to: '/teacher/gradebook' },
]

/** Mục phụ (cuối thanh bên): trang có sẵn không thuộc 6 mục chính, vẫn vào được 1 lần bấm. */
/** @type {{ to: string, label: string, icon: import('../components/Icon.jsx').IconName }[]} */
export const TEACHER_TOOLS = [
  { to: '/teacher/import', label: 'Nhập bài', icon: 'import' },
  { to: '/teacher/versions', label: 'Bài có bản mới', icon: 'refresh' },
  { to: '/teacher/reports', label: 'Báo lỗi đề', icon: 'flag' },
  { to: '/teacher/feedback', label: 'Góp ý', icon: 'chat' },
  { to: '/teacher/help', label: 'Hỏi đáp', icon: 'help' },
  { to: '/teacher/shop', label: 'Cửa hàng gấu', icon: 'shop' },
]

/** Trang → mục thanh bên (null: trang của mục phụ / không thuộc mục nào). Thứ tự luật quan trọng: `new` / `edit` thuộc Giao bài, không thuộc Chấm bài.
 * @param {string} pathname @returns {string | null} */
export function sectionOf(pathname) {
  const p = pathname.replace(/\/+$/, '') || '/'
  if (p === '/teacher/overview') return 'overview'
  if (tabOf(p) === '/teacher/students' || p.startsWith('/teacher/students/')) return 'students'
  if (/^\/teacher\/(library|lessons|chapters)(\/|$)/.test(p) || p === '/teacher/import' || p.startsWith('/teacher/versions')) return 'library'
  if (p === '/teacher/assignments/new' || /^\/teacher\/assignments\/[^/]+\/edit$/.test(p)) return 'assign'
  if (p === '/teacher/assignments' || p.startsWith('/teacher/assignments/')) return 'grading'
  if (p === '/teacher/gradebook') return 'gradebook'
  return null
}

/** Mục phụ đang mở (để sáng đúng mục dưới thanh bên) @param {string} pathname */
export const toolOf = (pathname) => TEACHER_TOOLS.find((t) => pathname === t.to || pathname.startsWith(`${t.to}/`))?.to ?? null

/**
 * Bấm một mục thanh bên thì đi đâu:
 * - Đang ở trong mục đó: về TRANG DANH SÁCH của nó (đúng bộ lọc / chủ đề lần trước), như bấm "về đầu mục".
 * - Đang ở mục khác: về ĐÚNG CHỖ đang làm dở của mục đó (học sinh / bài / bộ lọc), chưa có thì trang gốc.
 * Trả về URL; nơi gọi kèm state { restore: true } để ScrollMemory khôi phục vị trí cuộn.
 * @param {{ id: string, to: string }} item @param {string} currentPath
 */
export function targetFor(item, currentPath) {
  const root = listUrl(item.to)
  if (sectionOf(currentPath) === item.id) return root
  return placeUrl(item.id) || root
}

// Tên dự phòng cho dải đường đi khi trang chưa báo tên riêng (lib/crumbs.js)
/** @type {[RegExp, string][]} */
const FALLBACK = [
  [/^\/teacher\/students\/[^/]+$/, 'Hồ sơ học sinh'],
  [/^\/teacher\/library\/.+/, 'Chủ đề'],
  [/^\/teacher\/assignments\/new$/, 'Soạn bài tập'],
  [/^\/teacher\/assignments\/[^/]+\/edit$/, 'Sửa bài tập'],
  [/^\/teacher\/assignments\/[^/]+$/, 'Theo dõi bài'],
  [/^\/teacher\/lessons\/new$/, 'Soạn bài giảng'],
  [/^\/teacher\/lessons\/[^/]+\/edit$/, 'Sửa bài giảng'],
  [/^\/teacher\/lessons\/[^/]+$/, 'Bài giảng'],
  [/^\/teacher\/versions\/.+/, 'So sánh hai bản'],
]

/**
 * Dải đường đi: [{ label, to? }…]. Phần đầu = mục thanh bên (có `to`: bấm để về danh sách); phần cuối = trang hiện tại (không link).
 * `pageLabel` = tên trang tự báo (tên học sinh, tên bài), không có thì dùng tên dự phòng; trang gốc của mục thì chỉ có một phần.
 * @param {string} pathname @param {string} [pageLabel] @returns {{ label: string, to?: string }[]}
 */
export function crumbsOf(pathname, pageLabel) {
  const p = pathname.replace(/\/+$/, '') || '/'
  const section = TEACHER_NAV.find((n) => n.id === sectionOf(p))
  const tool = TEACHER_TOOLS.find((t) => t.to === toolOf(p))
  const head = section ?? tool
  if (!head) return [{ label: 'Giáo viên' }]
  const isRoot = p === head.to || tabOf(p) === head.to // trang gốc hoặc trang danh sách của mục
  if (isRoot) return [{ label: head.label }]
  const last = pageLabel || FALLBACK.find(([re]) => re.test(p))?.[1] || head.label
  return [{ label: head.label, to: head.to }, { label: last }]
}
