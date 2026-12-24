import { useEffect, useId, useRef, useState } from 'react'
import { LIBRARY_EDITOR_CLOSE, LIBRARY_EDITOR_LEAVE, LIBRARY_EDITOR_OPEN, LIBRARY_EDITOR_SAVED, LIBRARY_IMPORT_SAVE, LIBRARY_IMPORT_SAVED, LIBRARY_IMPORT_SHOW, libraryEditorState } from '../../lib/libraryEditorFrame'
import type { LibraryKind } from '../../lib/teacherData'
import { readImportStatus, type ImportCommand, type ImportStatus } from '../utils/importBar'
import '../styles/library-editor.css'
import '../styles/kho-2412.css'

const CREATE_OPTIONS = [
  { kind: 'lesson', label: 'Bài giảng', title: 'Soạn bài giảng' },
  { kind: 'assignment', label: 'Bài tập', title: 'Soạn bài tập' },
  { kind: 'assignment', label: 'Đề kiểm tra / Thi thử', title: 'Soạn đề', exam: true },
] as const

export function LibraryCreateDialog({ onChoose, onImport, onClose }: {
  onImport: () => void
  onChoose: (kind: LibraryKind, title: string, exam?: boolean) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    return () => modal?.close()
  }, [])

  return <dialog ref={dialog} className="library-editor-confirm" aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); dialog.current?.close(); onClose() }}>
    <h2 id={heading}>Soạn tài liệu mới</h2>
    <div className="library-create-options">
      {CREATE_OPTIONS.map((choice, index) => <button key={choice.label} type="button" className="btn-secondary btn-sm" autoFocus={index === 0}
        onClick={() => {
          dialog.current?.close()
          onChoose(choice.kind, choice.title, 'exam' in choice && choice.exam)
        }}>{choice.label}</button>)}
    </div>
    <div className="library-create-import">
      <button type="button" className="btn-secondary btn-sm" onClick={() => { dialog.current?.close(); onImport() }}>Nhập bài từ file</button>
    </div>
    <button type="button" className="btn-secondary btn-sm" onClick={() => { dialog.current?.close(); onClose() }}>Hủy</button>
  </dialog>
}

export default function LibraryEditorDialog({ url, title, onClose, onSaved, onImportSaved }: {
  url: string
  title: string
  onClose: () => void
  onSaved: (id: string) => void
  onImportSaved: (ids: string[]) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const confirmLeave = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const leave = useRef<(() => void) | null>(null)
  const heading = useId()
  const warning = useId()
  const [busyWarning, setBusyWarning] = useState(false)
  // null: trang trong khung chưa báo gì (trang nhập cũ, soạn bài giảng) thì thanh không có nút Lưu
  const [importStatus, setImportStatus] = useState<ImportStatus | null>(null)
  // Lượt lưu dừng giữa chừng mà không rõ phần nào lỗi
  const [stopped, setStopped] = useState(false)
  const wasSaving = useRef(false)
  const statusDoc = useRef<Document | null | undefined>(null)
  // Số phần của lượt đang lưu: mẫu số của "Đang lưu 2/5"
  const runTotal = useRef<number | null>(null)

  const send = (command: ImportCommand) => frame.current?.contentWindow?.postMessage(command, location.origin)

  // Lưu lại cũng gửi cả lượt: phần sau chỗ lỗi chưa chạy, và bài tập phải đi cùng bài giảng trong file
  function saveImport() {
    runTotal.current = importStatus!.selected
    send({ type: LIBRARY_IMPORT_SAVE })
  }

  const editorState = () => libraryEditorState(frame.current?.contentDocument)

  function returnToLibrary() {
    dialog.current?.close()
    onClose()
  }

  function requestClose(action: () => void) {
    const state = editorState()
    setBusyWarning(state === 'saving')
    if (state === 'saving') {
      return
    }
    if (state === 'dirty') {
      if (confirmLeave.current?.open) return
      leave.current = action
      confirmLeave.current?.showModal()
    } else {
      action()
    }
  }

  useEffect(() => {
    const modal = dialog.current
    modal?.showModal()
    const notifyPreview = (open: boolean) => {
      if (window.parent !== window) window.parent.postMessage({ type: LIBRARY_EDITOR_OPEN, open }, window.location.origin)
    }
    notifyPreview(true)
    return () => {
      modal?.close()
      notifyPreview(false)
    }
  }, [])

  useEffect(() => {
    function onEditorMessage(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== frame.current?.contentWindow) return
      const status = readImportStatus(event.data)
      if (status) {
        if (!status.saving) runTotal.current = null
        else runTotal.current ??= status.selected + status.done
        if (status.saving || !status.selected) setStopped(false)
        else if (wasSaving.current) setStopped(true)
        wasSaving.current = status.saving
        statusDoc.current = frame.current?.contentDocument
        setImportStatus(status)
      } else if (event.data?.type === LIBRARY_IMPORT_SAVED && Array.isArray(event.data.ids) && event.data.ids.every((id: unknown) => typeof id === 'string')) {
        onImportSaved(event.data.ids)
      } else if (event.data?.type === LIBRARY_EDITOR_CLOSE) {
        requestClose(returnToLibrary)
      } else if (event.data?.type === LIBRARY_EDITOR_SAVED && typeof event.data.id === 'string' && event.data.id) {
        dialog.current?.close()
        onSaved(event.data.id)
      }
    }
    function leaving(event: CustomEvent<() => void>) {
      event.preventDefault()
      requestClose(event.detail)
    }
    function unload(event: BeforeUnloadEvent) {
      if (['dirty', 'saving'].includes(editorState())) {
        event.preventDefault()
        event.returnValue = true
      }
    }
    window.addEventListener('message', onEditorMessage)
    window.addEventListener(LIBRARY_EDITOR_LEAVE, leaving)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('message', onEditorMessage)
      window.removeEventListener(LIBRARY_EDITOR_LEAVE, leaving)
      window.removeEventListener('beforeunload', unload)
    }
  }, [onClose, onSaved, onImportSaved])

  return (
    <>
      <dialog ref={dialog} className="library-editor" aria-labelledby={heading}
        onCancel={(event) => { event.preventDefault(); requestClose(returnToLibrary) }}>
        <header className="library-editor-bar">
          <h2 id={heading}>{title}</h2>
          <div className="kho-bar-actions">
            {importStatus && <>
              <span className="kho-import-count">Đã chọn {importStatus.selected}/{importStatus.total}</span>
              <button type="button" className="btn-primary btn-sm" disabled={importStatus.saving || !importStatus.selected}
                onClick={saveImport}>
                {importStatus.saving ? `Đang lưu ${importStatus.done}/${Math.max(runTotal.current ?? 0, importStatus.done)}…`
                  : importStatus.selected ? `Lưu ${importStatus.selected} phần`
                  : importStatus.savedCount ? `Đã lưu ${importStatus.savedCount} phần` : 'Chưa chọn phần nào'}
              </button>
            </>}
            <button type="button" autoFocus className="btn-secondary btn-sm" onClick={() => requestClose(returnToLibrary)}>Quay lại Kho</button>
          </div>
        </header>
        {importStatus && importStatus.failed.length > 0 && (
          <div className="kho-import-failed" role="alert">
            <p>Chưa lưu được: {importStatus.failed.map((f) => f.title).join('; ')}.{importStatus.selected > 0 && ` Còn ${importStatus.selected} phần chưa lưu.`}</p>
            <button type="button" className="btn-secondary btn-sm"
              onClick={() => send({ type: LIBRARY_IMPORT_SHOW, key: importStatus.failed[0].key })}>Xem</button>
            <button type="button" className="btn-primary btn-sm" disabled={importStatus.saving || !importStatus.selected}
              onClick={saveImport}>
              Lưu lại {importStatus.selected === 1 ? 'phần này' : `${importStatus.selected} phần`}
            </button>
          </div>
        )}
        {stopped && importStatus?.failed.length === 0 && (
          <div className="kho-import-failed" role="alert"><p>Còn {importStatus.selected} phần chưa lưu. Lý do ghi trong trang bên dưới.</p></div>
        )}
        {busyWarning && <p className="library-editor-status" role="status">Đang lưu bài. Vui lòng chờ hoặc trả lời hộp xác nhận trong trình soạn.</p>}
        <iframe ref={frame} title={title} src={url} onLoad={() => {
          const doc = frame.current?.contentDocument
          if (doc?.documentElement) doc.documentElement.dataset.theme = document.documentElement.dataset.theme
          // Tải lại trang: bỏ trạng thái của trang trước (trang mới có thể đã báo trước khi load xong)
          if (statusDoc.current !== doc) {
            runTotal.current = null
            wasSaving.current = false
            setStopped(false)
            setImportStatus(null)
          }
        }} />
      </dialog>
      <dialog ref={confirmLeave} className="library-editor-confirm" aria-labelledby={warning}
        onClose={() => { leave.current = null }}>
        <h2 id={warning}>Bỏ thay đổi chưa lưu?</h2>
        <p>Phần chưa lưu sẽ mất.</p>
        <div className="row-gap">
          <button type="button" autoFocus className="btn-secondary btn-sm" onClick={() => confirmLeave.current?.close()}>Ở lại</button>
          <button type="button" className="btn-primary btn-sm" onClick={() => {
            const action = leave.current
            confirmLeave.current?.close()
            action?.()
          }}>Bỏ thay đổi</button>
        </div>
      </dialog>
    </>
  )
}
