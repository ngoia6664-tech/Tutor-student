import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { errMsg } from '../../lib/errors.js'
import { LIBRARY_EDITOR_LEAVE, LIBRARY_EDITOR_OPEN } from '../../lib/libraryEditorFrame'
import type { QuestionEdit, ReportedQuestion } from '../../lib/teacherData'
import { validateQuestionEdit } from '../../lib/teacherData/reportEditing'
import { answerChanged, editWithAnswer, questionEdit } from '../utils/reportedQuestionEdit'
import { ReportExercise, type ReportsLeaveGuard } from '../pages/ReportsPage'
import { reportQuestionLabel } from '../utils/reportedQuestions'
import Icon from './Icon'
import QuestionFields from './QuestionFields'
import ReportDialog from './ReportDialog'

export default function ReportEditDialog({ item, real, text, onSave, onClose, onToast, leaveGuardRef }: {
  item: ReportedQuestion; real: boolean
  /** Chữ riêng khi dùng ngoài Báo lỗi đề */
  text?: { title: string; note: string; regrade: string }
  /** Trả chuỗi thì dùng làm thông báo sau khi lưu */
  onSave: (q: ReportedQuestion, edit: QuestionEdit) => Promise<string | void>
  onClose: () => void; onToast: (message: string) => void; leaveGuardRef: ReportsLeaveGuard
}) {
  const original = item.exercise
  const title = text?.title ?? `Sửa ${reportQuestionLabel(item.questionNo).replace(/^Câu/, 'câu')}`
  const [draft, setDraft] = useState(() => structuredClone(questionEdit(original)))
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<{ kind: 'leave' | 'regrade'; action: () => void } | null>(null)
  const payload = editWithAnswer(original, draft)
  const dirty = JSON.stringify(questionEdit(original)) !== JSON.stringify(payload)
  const requestLeave = useCallback((action: () => void) => {
    if (busyRef.current) return
    if (dirty) setConfirm({ kind: 'leave', action: () => { onClose(); action() } })
    else { onClose(); action() }
  }, [dirty, onClose])
  useEffect(() => {
    leaveGuardRef.current = requestLeave
    const leave = (event: Event) => {
      event.preventDefault()
      const action = (event as CustomEvent<() => void>).detail
      requestLeave(typeof action === 'function' ? action : () => {})
    }
    const unload = (event: BeforeUnloadEvent) => { if (dirty || busyRef.current) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener(LIBRARY_EDITOR_LEAVE, leave)
    window.addEventListener('beforeunload', unload)
    return () => { leaveGuardRef.current = null; window.removeEventListener(LIBRARY_EDITOR_LEAVE, leave); window.removeEventListener('beforeunload', unload) }
  }, [dirty, leaveGuardRef, requestLeave])
  useEffect(() => {
    window.parent.postMessage({ type: LIBRARY_EDITOR_OPEN, open: true }, window.location.origin)
    return () => window.parent.postMessage({ type: LIBRARY_EDITOR_OPEN, open: false }, window.location.origin)
  }, [])
  async function save() {
    if (busyRef.current) return
    busyRef.current = true; setBusy(true); setError(''); setConfirm(null)
    try {
      const saved = await onSave(item, validateQuestionEdit(item, payload))
      onClose(); onToast(saved || `Đã lưu ${reportQuestionLabel(item.questionNo).replace(/^Câu/, 'câu')}${real ? '' : ' trong phiên mẫu'}. Trạng thái báo lỗi giữ nguyên.`)
    } catch (e) { setError(errMsg(e)); busyRef.current = false; setBusy(false) }
  }
  function submit(event: FormEvent) {
    // Form đóng ảnh nằm trong portal; sự kiện vẫn nổi về form sửa câu của React.
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    if (busyRef.current || confirm) return
    if (item.submittedCount > 0 && answerChanged(original, payload)) setConfirm({ kind: 'regrade', action: () => void save() })
    else void save()
  }
  return <ReportDialog label={title} onClose={() => requestLeave(() => {})}>
    <form className="modal-card rep-edit" onSubmit={submit} aria-busy={busy}>
      <div className="rep-edit-head"><h2>{title}</h2><span className="muted">{item.assignmentTitle}</span><button type="button" className="icon-btn" aria-label="Đóng" disabled={busy} onClick={() => requestLeave(() => {})}><Icon name="close" /></button></div>
      <QuestionFields kind={original.kind} value={draft} onChange={(change) => { setError(''); setDraft(change) }} disabled={busy} allowImages={!real} onError={setError} autoFocus
        aside={<div className="rep-edit-preview"><small className="muted">Xem trước</small><ReportExercise exercise={{ ...original, ...payload }} preview /></div>} />
      {error && <p className="rep-error" role="alert">{error}</p>}
      <div className="rep-edit-actions"><small className="muted">{text?.note ?? (real ? 'Lưu nội dung; chưa đánh dấu đã sửa.' : 'Bản thử: lưu trong phiên này.')}</small><button type="button" className="btn-secondary" disabled={busy} onClick={() => requestLeave(() => {})}>Hủy</button><button type="submit" className="btn-primary" disabled={busy}><Icon name="check" size={15} />{busy ? 'Đang lưu…' : 'Lưu'}</button></div>
    </form>
    {confirm && <ReportDialog label={confirm.kind === 'leave' ? 'Bỏ thay đổi?' : 'Xác nhận chấm lại'} onClose={() => setConfirm(null)}><div className="modal-card rep-confirm"><h2>{confirm.kind === 'leave' ? 'Bỏ thay đổi đang sửa?' : 'Lưu đáp án và chấm lại?'}</h2><p>{confirm.kind === 'leave' ? 'Nội dung chưa lưu sẽ mất khi rời hộp sửa.' : text?.regrade ?? `${item.submittedCount} em đã nộp. Câu này sẽ được chấm lại, điểm tổng đã lưu không tự đổi; hãy xem lại ở Chấm bài.`}</p><div className="modal-actions"><button type="button" autoFocus className="btn-secondary" onClick={() => setConfirm(null)}>{confirm.kind === 'leave' ? 'Tiếp tục sửa' : 'Quay lại'}</button><button type="button" className="btn-primary" onClick={() => { const action = confirm.action; setConfirm(null); action() }}>{confirm.kind === 'leave' ? 'Bỏ thay đổi' : 'Lưu và chấm lại'}</button></div></div></ReportDialog>}
  </ReportDialog>
}
