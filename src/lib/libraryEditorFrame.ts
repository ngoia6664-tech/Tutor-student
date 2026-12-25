import { isAppProject } from './teacherData/access'
import type { LibraryKind } from './teacherData'

export const LIBRARY_EDITOR_SAVED = 'teacher-library-editor-saved'
export const LIBRARY_EDITOR_LEAVE = 'teacher-library-editor-leave'
export const LIBRARY_EDITOR_CLOSE = 'teacher-library-editor-close'
export const LIBRARY_EDITOR_OPEN = 'teacher-library-editor-open'
/** Trang nhập file vừa chạy xong một lượt lưu: Kho tải lại, KHÔNG đóng khung. ids = các bài đã lưu trong lượt đó, có thể rỗng. */
export const LIBRARY_IMPORT_SAVED = 'teacher-library-import-saved'
/** Nút Lưu ở thanh đầu khung: trang nhập gửi STATUS, khung gửi SAVE `{ keys? }` và SHOW `{ key }`. */
export const LIBRARY_IMPORT_STATUS = 'teacher-library-import-status'
export const LIBRARY_IMPORT_SAVE = 'teacher-library-import-save'
export const LIBRARY_IMPORT_SHOW = 'teacher-library-import-show'
/** Mỗi tab một địa chỉ: iframe gửi CHANGE `{ path, replace? }`, trang ngoài gửi TAB `{ path }` khi địa chỉ đổi (Back / Forward). */
export const TEACHER_TAB_CHANGE = 'teacher-tab-change'
export const TEACHER_TAB = 'teacher-tab'
export const TEACHER_TAB_PATHS = [
  '/teacher', '/teacher/lop-hoc', '/teacher/kho', '/teacher/soan-de', '/teacher/cham-bai',
  '/teacher/bao-loi', '/teacher/phien-ban', '/teacher/lich-day', '/teacher/bang-tin',
]

export function libraryEditorUrl(kind: LibraryKind, { id, chapterId, exam }: { id?: string; chapterId?: string; exam?: boolean } = {}) {
  const path = `/teacher/${kind === 'lesson' ? 'lessons' : 'assignments'}`
  const query = new URLSearchParams({ inLibrary: '1' })
  if (chapterId) query.set('chapter', chapterId)
  if (exam && kind === 'assignment') query.set('exam', '1')
  return `${path}/${id ? `${encodeURIComponent(id)}/edit` : 'new'}?${query}`
}

export function libraryImportUrl() {
  return '/teacher/import?inLibrary=1'
}

export function isLibraryEditorRoute(path: string, search: string) {
  return /^\/teacher\/(import|(lessons|assignments)\/(new|[^/]+\/edit))\/?$/i.test(path) &&
    new URLSearchParams(search).get('inLibrary') === '1'
}

export function isLibraryEditorFrame() {
  if (typeof window === 'undefined' || window.parent === window) return false
  try {
    return window.parent.location.pathname === '/teacher-new.html'
  } catch {
    return false
  }
}

/** Trong khung thì gắn dấu ở gốc trang (cả hộp thoại, ô chọn) để library-frame.css đổi bản tối sang than chì. */
export function markLibraryEditorFrame() {
  const embedded = isLibraryEditorFrame()
  if (embedded) document.documentElement.dataset.libraryFrame = ''
  return embedded
}

export function libraryEditorState(doc: Document | null | undefined) {
  return doc?.querySelector('[data-library-editor-state]')?.getAttribute('data-library-editor-state')
}

export function libraryEditorAllowed() {
  return isAppProject(import.meta.env.VITE_SUPABASE_URL) && new URLSearchParams(window.parent.location.search).get('data') === 'real'
}

export function libraryEditorSaved(id: string) {
  window.parent.postMessage({ type: LIBRARY_EDITOR_SAVED, id }, window.location.origin)
}

export function libraryImportSaved(ids: string[]) {
  window.parent.postMessage({ type: LIBRARY_IMPORT_SAVED, ids }, window.location.origin)
}
