import { useEffect, useRef, useState, type FormEvent } from 'react'
import { errMsg } from '../../lib/errors.js'
import { formatTimeVN } from '../../lib/format.js'
import { laterExamPublishAt, trimExamReason } from '../../lib/exam.js'
import type { AssignmentTrackingRow, ExamTrackingSchedule, TeacherData } from '../../lib/teacherData'

type ExtensionPreview = { exam: ExamTrackingSchedule; deadline?: string | null; latestActiveExtension?: number }

export function examActionError(error: unknown) {
  return errMsg(error).replace(/([Cc])ho nộp lại/g, '$1ho làm lại')
}

function newDeadline({ exam, deadline }: ExtensionPreview, minutes: number, now: number) {
  return Math.max(Date.parse(deadline ?? exam.closesAt), now) + minutes * 60_000
}

export function publishChange(preview: ExtensionPreview, minutes: number, now: number) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) return ''
  const { exam, latestActiveExtension = 0 } = preview
  const proposed = laterExamPublishAt(exam.closesAt, exam.publishAt, latestActiveExtension, newDeadline(preview, minutes, now))
  if (proposed === null || (exam.effectivePublishAt && proposed <= Date.parse(exam.effectivePublishAt))) return ''
  return formatTimeVN(proposed)
}

export default function ExamActionDialog({ kind, student, common, unsaved, extension, extensionNeeded, onReopen, onConfirm, onClose }: {
  kind: 'extend' | 'reopen' | 'retake'
  student: string
  common?: boolean
  unsaved?: boolean
  extension?: ExtensionPreview
  extensionNeeded?: (now: number) => boolean
  onReopen?: () => Promise<void>
  onConfirm: (minutes: number, reason: string, firstExtensionAt?: number) => Promise<void>
  onClose: (reopened?: boolean, complete?: boolean) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const inFlight = useRef(false)
  const firstExtensionAt = useRef<number | undefined>(undefined)
  const [minutes, setMinutes] = useState(kind === 'retake' ? '15' : '10')
  const [reason, setReason] = useState(kind === 'retake' ? 'Cho làm lại' : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [partial, setPartial] = useState(false)
  const extending = kind === 'extend'
  const retake = kind === 'retake'
  const now = Date.now()
  const needsMinutes = extending || (retake && (partial || extensionNeeded?.(now)))
  const publishTime = extension && needsMinutes ? publishChange(extension, Number(minutes), now) : ''

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (inFlight.current || uncertain) return
    const mins = Number(minutes)
    const explanation = trimExamReason(reason)
    if (needsMinutes && (!Number.isInteger(mins) || mins < 1 || mins > 600)) {
      setError('Số phút gia hạn phải từ 1 đến 600.')
      return
    }
    if (needsMinutes && (explanation.length < 3 || explanation.length > 500)) {
      setError('Hãy ghi lý do gia hạn từ 3 đến 500 ký tự.')
      return
    }
    inFlight.current = true
    setBusy(true)
    setError('')
    let reopened = partial
    try {
      if (retake) {
        if (!partial) {
          await onReopen?.()
          reopened = true
        }
        if (partial || extensionNeeded?.(Date.now())) {
          const previous = firstExtensionAt.current
          firstExtensionAt.current ??= Date.now()
          await onConfirm(mins, explanation, previous)
        }
        onClose(true, true)
      } else {
        await onConfirm(mins, explanation)
        onClose()
      }
    } catch (e) {
      const message = examActionError(e)
      const network = /không kết nối|fetch failed|timeout|timed out|aborted/i.test(message) || e instanceof TypeError
      const unconfirmed = extending && network
      setUncertain(unconfirmed)
      setPartial(reopened)
      if (reopened) {
        setError(`${network ? 'Đã mở lại, chưa xác nhận đã gia hạn.' : 'Đã mở lại, chưa gia hạn được.'} ${message}`)
      } else {
        setError(unconfirmed ? `${message} Hãy đóng hộp thoại và tải lại danh sách để kiểm tra hạn mới trước khi gia hạn lại.` : message)
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="panel tracking-dialog exam-action-dialog" aria-labelledby="exam-action-title"
      onCancel={(e) => { e.preventDefault(); if (!inFlight.current) onClose(partial, false) }}>
      <h2 id="exam-action-title">{extending ? `Gia hạn cho ${student}?` : `Cho ${student} làm lại?`}</h2>
      {extending ? (
        <p>Gia hạn có thể lùi giờ công bố của cả lớp.</p>
      ) : retake ? (
        <p>Điểm hiện tại sẽ bị xóa nếu đã có. Hệ thống giữ câu trả lời đã gõ hoặc chọn để em sửa, gỡ ảnh cũ và giữ kín nhận xét chung đến giờ công bố đáp án.</p>
      ) : (
        <p>Nếu đã có điểm, điểm hiện tại sẽ bị xóa. Câu trả lời đã gõ hoặc chọn được giữ để em sửa, còn ảnh cũ sẽ
          được gỡ khỏi bài nộp.{common === false
            ? ' Nhận xét chung và lời phê từng câu được giữ để em đọc khi sửa bài.'
            : ' Với Kiểm tra chung, nhận xét chung được cất đến giờ công bố đáp án.'}</p>
      )}
      {publishTime && !partial && <p>{retake ? 'Giờ công bố của lớp có thể lùi tới' : 'Giờ công bố của lớp sẽ lùi tới'} {publishTime} (dự kiến).</p>}
      {unsaved && !partial && <p>Nhận xét đang nhập sẽ được lưu cùng thao tác này. Điểm chưa lưu sẽ bị bỏ.</p>}
      <form onSubmit={submit}>
        {needsMinutes && (
          <fieldset className="exam-action-fields" disabled={busy || partial}>
            <label className="field">{retake ? 'Số phút gia hạn (1–600)' : 'Số phút (1–600)'}
              <input type="number" value={minutes} min={1} max={600} required onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <label className="field">Lý do gia hạn
              <textarea rows={2} value={reason} minLength={3} maxLength={500} required onChange={(e) => setReason(e.target.value)} />
            </label>
          </fieldset>
        )}
        {error && <p className="pill is-warn" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary btn-sm" autoFocus disabled={busy} onClick={() => onClose(partial, false)}>{partial ? 'Đóng' : 'Hủy'}</button>
          <button type="submit" className="btn-primary btn-sm" disabled={busy || uncertain}>{busy ? 'Đang lưu…' : partial ? 'Thử lại gia hạn' : extending ? 'Xác nhận gia hạn' : 'Cho làm lại'}</button>
        </div>
      </form>
    </dialog>
  )
}

export function ExamRetakeDialog({ source, id, submissionId, exam, row, latestActiveExtension, feedback, unsaved, onClose }: {
  source: Pick<TeacherData, 'assignmentTracking' | 'reopenSubmission' | 'extendExam'>
  id: string
  submissionId?: string
  exam: ExamTrackingSchedule
  row: AssignmentTrackingRow
  latestActiveExtension?: number
  feedback?: string
  unsaved?: boolean
  onClose: (reopened?: boolean, complete?: boolean) => void
}) {
  const closedAt = Date.parse(exam.closesAt)
  const deadline = new Date(Math.max(closedAt, Date.parse(row.extendedUntil ?? exam.closesAt))).toISOString()
  const extension = { exam, deadline, latestActiveExtension }
  return <ExamActionDialog kind="retake" student={row.name} unsaved={unsaved} extension={extension} onClose={onClose}
    extensionNeeded={(now) => now >= closedAt || now >= Date.parse(row.deadline ?? exam.closesAt)}
    onReopen={async () => {
      if (!row.canGrade || !row.canReopen || exam.answersOpen || row.attemptNo == null) throw new Error('Không thể mở lại lượt này. Hãy tải lại danh sách.')
      await source.reopenSubmission(submissionId ?? `${id}:${row.studentId}`, row.attemptNo, feedback, row.status)
    }}
    onConfirm={async (minutes, reason, firstExtensionAt) => {
      if (firstExtensionAt !== undefined) {
        const data = await source.assignmentTracking(id)
        const current = data?.rows.find((item) => item.studentId === row.studentId)
        if (!current?.canGrade || current.status !== 'todo' || current.attemptNo !== row.attemptNo || data?.exam?.answersOpen) {
          throw new Error('Lượt làm bài hoặc quyền chấm đã thay đổi. Hãy tải lại danh sách để xem hạn hiện tại.')
        }
        if ((current.extensionCount ?? 0) > (row.extensionCount ?? 0)) {
          if (Date.parse(current.extendedUntil ?? current.deadline ?? '') >= newDeadline(extension, minutes, firstExtensionAt)) return
          throw new Error('Hạn của em vừa thay đổi. Hãy tải lại danh sách để kiểm tra giờ đã lưu.')
        }
      }
      await source.extendExam(id, row.studentId, minutes, reason)
    }} />
}
