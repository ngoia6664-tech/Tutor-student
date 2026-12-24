import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router-dom'

// Tên riêng của trang đang mở (tên học sinh, tên bài) cho dải "đường đi" của khung giáo viên mới (TeacherShell).
// Trang chi tiết gọi useCrumb(tên) khi đã có dữ liệu; chưa có / không gọi thì dải dùng tên dự phòng (lib/teacherNav.js).
// Chỉ lưu tên của trang đang mở (mất khi rời trang), không phải dữ liệu mới: tên lấy từ chỗ trang đã tải sẵn.

/** @type {Record<string, string>} */
let labels = {}
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

/** @param {string} path @param {string | undefined} label */
export function setCrumb(path, label) {
  if (label) labels = { ...labels, [path]: label }
  else if (path in labels) {
    labels = { ...labels }
    delete labels[path]
  } else return
  emit()
}
/** @param {string} path */
export const getCrumb = (path) => labels[path]

/** Trang chi tiết báo tên của mình lên đầu trang. @param {string | undefined | null} label */
export function useCrumb(label) {
  const { pathname } = useLocation()
  useEffect(() => {
    setCrumb(pathname, label || undefined)
    return () => setCrumb(pathname, undefined)
  }, [pathname, label])
}

/** Khung đọc tên trang đang mở. @param {string} path */
export function useCrumbLabel(path) {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => getCrumb(path),
    () => undefined
  )
}
