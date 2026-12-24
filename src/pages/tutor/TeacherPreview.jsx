// @ts-check
// /teacher dùng dữ liệu thật; /preview/teacher cho chọn chế độ bằng ?data=.
// Bản mẫu chạy trong iframe tới trang riêng /teacher-new.html (entry Vite thứ ba, như home.html): CSS của mẫu dùng tên lớp / biến
// chung và CSS gốc của app (index.css, SpaceBackdrop...) cũng đè lên mẫu, nên hai bên phải ở hai tài liệu HTML khác nhau.
// Về giao diện cũ: menu Tài khoản trong giao diện mới.
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { readDataMode } from '../../lib/teacherData'
import { LIBRARY_EDITOR_LEAVE, LIBRARY_EDITOR_OPEN, TEACHER_TAB, TEACHER_TAB_CHANGE, TEACHER_TAB_PATHS } from '../../lib/libraryEditorFrame'

export default function TeacherPreview({ realOnly = false } = {}) {
  const [params, setParams] = useSearchParams()
  const frame = useRef(/** @type {HTMLIFrameElement | null} */ (null))
  const [editorOpen, setEditorOpen] = useState(false)
  const mode = realOnly ? 'real' : readDataMode(params.toString())
  const src = `/teacher-new.html?data=${mode}`

  const navigate = useNavigate()
  const tab = useLocation().pathname.replace(/\/$/, '')
  const frameTab = useRef(tab) // tab iframe đang mở: địa chỉ đổi do chính iframe báo thì không gửi ngược lại

  useEffect(() => {
    /** @param {MessageEvent} event */
    function fromFrame(event) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const { type, open, path, replace } = event.data || {}
      if (type === LIBRARY_EDITOR_OPEN && typeof open === 'boolean') setEditorOpen(open)
      // /preview/teacher không đổi địa chỉ
      else if (realOnly && type === TEACHER_TAB_CHANGE && TEACHER_TAB_PATHS.includes(path)) {
        frameTab.current = path
        if (path !== location.pathname) navigate(path, { replace: replace === true })
      }
    }
    window.addEventListener('message', fromFrame)
    return () => window.removeEventListener('message', fromFrame)
  }, [realOnly, navigate])

  useEffect(() => {
    if (!realOnly || tab === frameTab.current) return
    frameTab.current = tab
    frame.current?.contentWindow?.postMessage({ type: TEACHER_TAB, path: tab }, location.origin)
  }, [realOnly, tab])
  /** @param {() => void} action */
  function leavePreview(action) {
    const allowed = frame.current?.contentWindow?.dispatchEvent(new CustomEvent(LIBRARY_EDITOR_LEAVE, { cancelable: true, detail: action }))
    if (allowed !== false) action()
  }
  return (
    <>
      <iframe
        ref={frame}
        title={realOnly ? 'Giao diện giáo viên mới' : 'Giao diện giáo viên mới (bản mẫu)'}
        src={src}
        style={{ position: 'fixed', inset: 0, zIndex: 99999, width: '100%', height: '100%', border: 0, background: '#fff' }}
      />
      {!realOnly && !editorOpen && <div
        style={{
          position: 'fixed', left: 12, bottom: 12, zIndex: 100000, padding: '5px 8px',
          border: '1px solid #c2e0e4', borderRadius: 999, background: '#fff', color: '#302218',
          font: '600 12px system-ui, sans-serif', boxShadow: '0 2px 8px rgba(0,0,0,.15)',
        }}
      >
        <select aria-label="Chế độ dữ liệu" value={mode} onChange={(e) => {
          const selected = e.currentTarget.value
          e.currentTarget.value = mode
          leavePreview(() => setParams((previous) => {
            const next = new URLSearchParams(previous)
            next.set('data', selected)
            return next
          }))
        }}>
          <option value="mock">Dữ liệu mẫu</option>
          <option value="real">Dữ liệu thật</option>
        </select>
      </div>}
    </>
  )
}
