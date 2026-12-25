import { useEffect, useRef, useState } from 'react'
import { errMsg } from '../../lib/errors.js'
import { defaultPublishAt } from '../../lib/exam.js'
import { formatDateTime } from '../../lib/format.js'
import { useFocusTrap } from '../../lib/useFocusTrap.js'
import ModalBackdrop from './ModalBackdrop'
import { parseMaxScores, type AssignKind, type AssignOptions, type QuestionMaxScores, type RecipientState, type TeacherData } from '../../lib/teacherData'
import { checkExamPublish, checkExamSchedule, sameExamSchedule } from '../../lib/teacherData/assigning'
import type { AssignResult } from '../../lib/teacherData/assigning'
import type { UnassignPreview, UnassignResult, UnassignSelection } from '../../lib/teacherData/unassigning'
import { DevLock } from './DataMode'
import Icon from './Icon'
import MaxScoreSection, { maxScoreTexts } from './MaxScoreSection'
import UnassignLibrarySummary, { unassignSummary } from './UnassignLibrarySummary'

export const EMPTY_GROUP_WARNING = 'Lớp chưa có học sinh — chọn lớp khác hoặc thêm học sinh trước'

export function assignResultMessage(saved: AssignResult, title: string) {
  return `“${title}”: giao mới ${saved.addedCount} em; ${saved.recipientCount - saved.addedCount} em đã nhận từ trước.`
    + (saved.keptGraderCount ? ` ${saved.keptGraderCount} em đã làm bài nên người chấm giữ nguyên.` : '')
}

/** Em đã có bài này không phải do mình giao trực tiếp (mình giao thì đã ghi "Đã nhận"). short: cạnh tên; full: kèm ai chấm */
function heldNote(state?: RecipientState) {
  if (!state || state.source === 'none' || state.source === 'mine') return null
  const from = { other: 'từ giáo viên khác', course: 'qua khóa học', unknown: 'từ trước (không còn ghi ai giao)' }[state.source]
  const done = state.worked === null ? 'không rõ đã làm chưa' : state.worked ? 'đã làm' : 'chưa làm'
  const grader = state.source !== 'other' || state.worked === false ? ''
    : state.worked ? ', người chấm cũ giữ nguyên' : ', nếu đã làm thì người chấm cũ giữ nguyên'
  const short = `đã có bài ${from}: ${done}`
  return { short, full: short + grader }
}

function localInputTime(timestamp?: string | null) {
  if (!timestamp) return ''
  const date = new Date(timestamp)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function scheduleTime(input: string, previous?: string | null) {
  if (previous && input === localInputTime(previous)) return previous
  const date = new Date(input)
  return Number.isFinite(date.getTime()) ? date.toISOString() : ''
}

export function getAssignSelectionState<T extends { id: string; groupId?: string | null }>(
  target: string,
  students: T[],
  picked: string[],
) {
  const individuals = target === 'students'
  const selected = students.filter((s) => (individuals ? picked.includes(s.id) : Boolean(target && s.groupId === target)))
  const isEmptyGroupSelected = Boolean(target && !individuals && selected.length === 0)
  return {
    individuals,
    selected,
    isEmptyGroupSelected,
    emptyGroupWarning: isEmptyGroupSelected ? EMPTY_GROUP_WARNING : null,
    submitDisabled: !selected.length,
  }
}

export default function AssignLibraryDialog({ source, item, onClose, onSaved }: {
  source: TeacherData
  item: { kind: AssignKind; id: string; title: string; grade?: number }
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [options, setOptions] = useState<AssignOptions | null>(null)
  const [target, setTarget] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [dueDate, setDueDate] = useState('')
  const [timeLimit, setTimeLimit] = useState('')
  const [common, setCommon] = useState(false)
  const [opensLocal, setOpensLocal] = useState('')
  const [closesLocal, setClosesLocal] = useState('')
  // null = giáo viên chưa sửa ô giờ công bố: giữ giờ cũ, hoặc mặc định giờ đóng + 30 phút
  const [publishEdit, setPublishEdit] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState('')
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeIds, setRemoveIds] = useState<string[]>([])
  const [review, setReview] = useState<{ selection: UnassignSelection; preview: UnassignPreview } | null>(null)
  const [removed, setRemoved] = useState<UnassignResult | null>(null)
  const [confirmAttempted, setConfirmAttempted] = useState(false)
  const [maxScores, setMaxScores] = useState<QuestionMaxScores | null>(null)
  const [maxScoresError, setMaxScoresError] = useState('')
  const [scoreTexts, setScoreTexts] = useState<string[]>([])
  const [savedScoreTexts, setSavedScoreTexts] = useState<string[]>([])
  const reviewFocus = useRef<HTMLButtonElement>(null)
  const inFlight = useRef(false)
  const panel = useFocusTrap(close)
  const course = item.kind === 'course'

  useEffect(() => {
    let active = true
    source.assignOptions(item.kind, item.id).then((data) => {
      if (!active) return
      setOptions(data)
      setDueDate(data.timing?.dueDate || '')
      setTimeLimit(data.timing?.timeLimit || '')
      setCommon(Boolean(data.examSchedule))
      setOpensLocal(localInputTime(data.examSchedule?.opensAt))
      setClosesLocal(localInputTime(data.examSchedule?.closesAt))
    }).catch((e) => {
      if (active) setError(`Chưa tải được danh sách người nhận: ${errMsg(e)}`)
    })
    return () => { active = false }
  }, [source, item.kind, item.id])

  useEffect(() => {
    if (removing && !saving) reviewFocus.current?.focus()
  }, [removing, review, saving])

  // Tải riêng: lỗi mức điểm không được chặn việc giao bài
  useEffect(() => {
    if (item.kind !== 'assignment') return
    let active = true
    source.questionMaxScores(item.id).then((data) => {
      if (!active) return
      const texts = maxScoreTexts(data)
      setMaxScores(data)
      setScoreTexts(texts)
      setSavedScoreTexts(texts)
    }).catch((e) => {
      if (active) setMaxScoresError(errMsg(e))
    })
    return () => { active = false }
  }, [source, item.kind, item.id])

  function close() {
    if (!inFlight.current) onClose()
  }

  const students = options?.students || []
  const { individuals, selected, isEmptyGroupSelected, emptyGroupWarning, submitDisabled } = getAssignSelectionState(target, students, picked)
  const groupName = options?.groups.find((g) => g.id === target)?.name
  const selectedTargetLabel = !target
    ? 'Chọn lớp hoặc học sinh'
    : individuals
      ? 'Chọn từng học sinh'
      : `${groupName || ''} (${selected.length} học sinh)`
  const current = new Set(options?.recipients || [])
  const alreadyReceived = selected.filter((s) => current.has(s.id)).length
  const assignedStudents = students.filter((student) => current.has(student.id))
  const heldNotes = new Map(options?.recipientStates?.map((state) => [state.studentId, heldNote(state)]))
  const heldGroups = new Map<string, string[]>()
  for (const s of selected) {
    const note = heldNotes.get(s.id)?.full
    if (note) heldGroups.set(note, [...(heldGroups.get(note) ?? []), s.name])
  }
  const unassignKind = source.mode === 'real' && item.kind !== 'lesson'
  const differentGrades = course && item.grade ? selected.filter((s) => !current.has(s.id) && s.grade && s.grade !== item.grade) : []
  const timing = options?.timing
  const changedTiming = timing?.editable && (dueDate !== timing.dueDate || timeLimit !== timing.timeLimit)
  const previousSchedule = options?.examSchedule ?? null
  const editableSchedule = item.kind === 'assignment' && Boolean(timing?.editable)
  // Lịch đã lưu có thể thiếu giờ mở (null): chưa đụng ô này thì giữ nguyên, đừng coi là đã sửa
  const opensAt = previousSchedule && opensLocal === localInputTime(previousSchedule.opensAt)
    ? previousSchedule.opensAt : scheduleTime(opensLocal)
  const closesAt = scheduleTime(closesLocal, previousSchedule?.closesAt)
  const timesChanged = common && editableSchedule && !sameExamSchedule({ opensAt, closesAt }, previousSchedule)
  const oldPublish = previousSchedule?.publishAt ?? null
  const publishDefault = oldPublish ?? (timesChanged ? defaultPublishAt(closesAt)?.toISOString() ?? null : null)
  const publishValue = publishEdit ?? localInputTime(publishDefault)
  const publishAt = publishEdit === null ? publishDefault : scheduleTime(publishEdit, oldPublish)
  const publishChanged = Boolean(publishAt) && Date.parse(publishAt) !== Date.parse(oldPublish ?? '')
  // Không gửi publishAt khi không đổi: máy chủ giữ giờ công bố cũ
  const schedule = common && editableSchedule
    ? { opensAt, closesAt, ...(publishChanged ? { publishAt } : {}), previous: previousSchedule } : undefined
  const changedSchedule = Boolean(schedule && (timesChanged || publishChanged))
  const updating = Boolean(changedTiming || changedSchedule)
  const scoresChanged = Boolean(maxScores && !maxScores.lockReason && scoreTexts.some((t, i) => t.trim() !== savedScoreTexts[i]))
  const nothingNew = selected.length > 0 && alreadyReceived === selected.length && !updating
  const nothingToAssign = nothingNew && !scoresChanged
  const scoresOnly = nothingNew && scoresChanged
  const noChangeReason = nothingToAssign ? 'Mọi em được chọn đã nhận bài. Hãy chọn em chưa nhận hoặc thay đổi hạn nộp, thời gian làm hay lịch để cập nhật.' : null
  const missingRecipient = selected.length ? null
    : !target ? 'Chưa chọn học sinh. Chọn lớp hoặc từng em ở ô “Giao cho”.'
    : individuals ? 'Chưa chọn học sinh. Đánh dấu ít nhất một em.'
    : 'Lớp này chưa có học sinh nên chưa giao được.'
  // Máy chủ đòi đủ giờ mở khi ghi lịch, kể cả chỉ đổi giờ công bố
  const needsTimes = timesChanged || (Boolean(schedule) && publishChanged && !opensLocal)
  // Báo ngay khi nhập, cùng luật với lúc bấm
  let scheduleError = ''
  if (needsTimes) {
    try {
      checkExamSchedule(opensAt, closesAt)
    } catch (e) {
      scheduleError = (e as Error).message
    }
  }
  const opensError = scheduleError && !opensLocal ? 'Hãy nhập Giờ mở đề.' : ''
  const closesError = !scheduleError ? '' : !closesLocal ? 'Hãy nhập Giờ đóng.' : opensLocal ? scheduleError : ''
  let publishError = ''
  if (schedule && publishEdit === '') publishError = 'Hãy nhập Giờ công bố đáp án.'
  else if (schedule && publishAt && closesAt) {
    try {
      checkExamPublish(closesAt, publishAt)
    } catch (e) {
      publishError = (e as Error).message + (publishEdit === null && oldPublish ? ' Đang giữ giờ công bố cũ, hãy chọn giờ mới.' : '')
    }
  }

  async function handleUnassign(confirm: boolean) {
    if (source.mode !== 'real' || !source.unassignEnabled || item.kind === 'lesson' || inFlight.current || !removeIds.length) return
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      if (!confirm) {
        const selection: UnassignSelection = { kind: item.kind, id: item.id, studentIds: removeIds }
        setReview({ selection, preview: await source.unassignPreview(selection) })
      } else if (review && !confirmAttempted) {
        setConfirmAttempted(true)
        const outcome = await source.unassignRecipients(review.selection, review.preview)
        setRemoved(outcome)
        onSaved(unassignSummary(review.selection.kind, outcome))
      }
    } catch (e) {
      setError(`Chưa bỏ giao được: ${errMsg(e)}`)
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (inFlight.current || result || !options || !selected.length || nothingToAssign) return
    inFlight.current = true
    setSaving(true)
    setError('')
    let scoresSaved = false
    try {
      if (needsTimes) checkExamSchedule(opensAt, closesAt)
      if (publishError) throw new Error(publishError)
      // Lưu mức điểm TRƯỚC khi giao; lỗi thì dừng, chữ đang gõ còn nguyên
      if (scoresChanged) {
        const parsed = parseMaxScores(scoreTexts)
        if (parsed.error) throw new Error(parsed.error)
        await source.saveQuestionMaxScores(item.id,
          parsed.scores && Object.fromEntries(maxScores.questions.map((q, i) => [q.exerciseId, parsed.scores[i]])))
        scoresSaved = true
        setSavedScoreTexts(scoreTexts)
      }
      if (scoresOnly) {
        onSaved(`“${item.title}”: đã lưu mức điểm từng câu.`)
        onClose()
        return
      }
      const saved = await source.assignRecipients({
        kind: item.kind,
        id: item.id,
        studentIds: selected.map((s) => s.id),
        groupId: individuals ? undefined : target,
        timing: changedTiming ? { dueDate, timeLimit, previous: timing } : undefined,
        ...(schedule ? { examSchedule: schedule } : {}),
      })
      const message = assignResultMessage(saved, item.title) + (scoresSaved ? ' Đã lưu mức điểm từng câu.' : '')
      if (saved.settingsError) {
        setResult(message)
        setError(`Chưa lưu được hạn nộp hoặc thời lượng: ${saved.settingsError} Mở lại hộp thoại để kiểm tra và thử lại.`)
        onSaved(message)
      } else {
        onSaved(message + (changedSchedule ? ' Đã cập nhật lịch Kiểm tra chung.' : '') + (changedTiming ? ' Đã cập nhật hạn nộp và thời gian làm.' : ''))
        onClose()
      }
    } catch (e) {
      const message = errMsg(e)
      const failed = updating ? 'Chưa cập nhật được' : 'Chưa giao được'
      setError((scoresSaved ? 'Đã lưu mức điểm từng câu. ' : scoresChanged ? 'Chưa lưu mức điểm từng câu. ' : '')
        + (message.startsWith('Lịch đã lưu,') ? message : `${scoresOnly && !scoresSaved ? 'Chưa giao thêm gì' : failed}: ${message}`))
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  return (
    <ModalBackdrop label={course ? 'Giao khóa' : 'Giao bài'} onClose={close} onClick={close}>
      <div className="modal-card modal-sm assign-library-dialog" role="dialog" aria-modal="true" aria-labelledby="assign-library-title" tabIndex={-1} ref={panel} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="row-gap">
            <Icon name={course ? 'cap' : 'send'} size={18} />
            <h2 id="assign-library-title">{removing ? course ? 'Bỏ giao khóa' : 'Bỏ giao bài tập' : course ? 'Giao khóa' : 'Giao bài cho học sinh'}</h2>
          </div>
          <button type="button" className="icon-btn icon-btn-sm" aria-label="Đóng" disabled={saving} onClick={close}>
            <Icon name="close" size={15} />
          </button>
        </div>
        {removing && (
          <p className="muted small" style={{ margin: '0 0 8px' }}>
            Bài đã làm, bài nộp và điểm được giữ lại.
          </p>
        )}
        <p><strong>{item.title}</strong></p>
        {!options && error && <p role="alert" className="pill is-warn">{error}</p>}
        {result && <p role="status">{result}</p>}
        {!options && !error && <p role="status">Đang tải danh sách người nhận...</p>}
        {review && (
          <>
            <UnassignLibrarySummary kind={review.selection.kind} names={new Map(assignedStudents.map((student) => [student.id, student.name]))}
              preview={review.preview} result={removed ?? undefined} />
            <div className="modal-actions">
              <button ref={reviewFocus} type="button" className="btn-secondary btn-sm" disabled={saving} onClick={() => {
                if (confirmAttempted) close()
                else setReview(null)
              }}>{confirmAttempted ? 'Đóng' : 'Hủy'}</button>
              {!confirmAttempted && <button type="button" className="btn-primary btn-sm" disabled={saving}
                onClick={() => void handleUnassign(true)}>Xác nhận bỏ giao</button>}
            </div>
          </>
        )}
        {options && removing && !review && (
          <>
            <p>Chọn học sinh muốn bỏ phần bạn đã giao.</p>
            <fieldset className="unassign-students" disabled={saving}>
              <legend>Đã giao trực tiếp</legend>
              {assignedStudents.map((student) => (
                <label className="row-gap" key={student.id}>
                  <input type="checkbox" checked={removeIds.includes(student.id)} onChange={(e) => {
                    setRemoveIds((ids) => e.target.checked ? [...ids, student.id] : ids.filter((id) => id !== student.id))
                  }} />
                  <span>{student.name}</span>
                </label>
              ))}
            </fieldset>
            <div className="modal-actions">
              <button ref={reviewFocus} type="button" className="btn-secondary btn-sm" disabled={saving} onClick={() => {
                setRemoving(false)
                setRemoveIds([])
                setError('')
              }}>Quay lại</button>
              <button type="button" className="btn-primary btn-sm" disabled={saving || !removeIds.length}
                onClick={() => void handleUnassign(false)}>{saving ? 'Đang kiểm tra...' : 'Xem trước khi bỏ giao'}</button>
            </div>
          </>
        )}
        {options && !removing && (
          <form onSubmit={submit}>
            <fieldset className="col-gap" disabled={saving || !!result} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              {current.size > 0 && (
                <details>
                  <summary>Đã giao trực tiếp cho {current.size} học sinh</summary>
                  <p className="small">{students.filter((s) => current.has(s.id)).map((s) => s.name).join(', ')}</p>
                </details>
              )}
              {unassignKind && assignedStudents.length > 0 && (
                <div>
                  {source.unassignEnabled ? <button type="button" className="btn-secondary btn-sm" onClick={() => {
                    setError('')
                    setRemoving(true)
                  }}>{course ? 'Bỏ giao khóa' : 'Bỏ giao bài tập'}</button> : <small className="muted">Tạm khóa bỏ giao để bảo vệ bài làm của học sinh.</small>}
                </div>
              )}
              <label className="field">
                <span>Giao cho</span>
                <select required value={target} title={selectedTargetLabel} onChange={(e) => setTarget(e.target.value)}>
                  <option value="">Chọn lớp hoặc học sinh</option>
                  <option value="students">Chọn từng học sinh</option>
                  {options.groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.name} ({students.filter((s) => s.groupId === g.id).length} học sinh)</option>
                  ))}
                </select>
              </label>
              {emptyGroupWarning && (
                <p id="assign-empty-group-note" className="pill is-warn" role="status">
                  {emptyGroupWarning}
                </p>
              )}
              {individuals && (
                <div className="col-gap">
                  {!students.length && <p>Chưa có học sinh thuộc lớp của bạn.</p>}
                  {students.map((s) => (
                    <label className="row-gap assign-pick" key={s.id}>
                      <input type="checkbox" checked={picked.includes(s.id)} onChange={(e) => {
                        setPicked((ids) => e.target.checked ? [...ids, s.id] : ids.filter((id) => id !== s.id))
                      }} />
                      <span>{s.name} · {options.groups.find((g) => g.id === s.groupId)?.name || 'Chưa xếp nhóm'}{current.has(s.id) && ' · Đã nhận'}{heldNotes.get(s.id) && ` · ${heldNotes.get(s.id).short}`}</span>
                    </label>
                  ))}
                </div>
              )}
              {target && (
                <details>
                  <summary>{selected.length} học sinh được chọn · {selected.filter((s) => !current.has(s.id)).length} {item.kind === 'assignment' ? 'chưa do bạn giao' : 'nhận mới'}</summary>
                  <p>{selected.map((s) => s.name).join(', ') || 'Lớp này chưa có học sinh.'}</p>
                </details>
              )}
              {[...heldGroups].map(([note, names]) => (
                <p className="assign-recipient-note assign-held-note" role="status" key={note}>
                  <strong>{names.length} em {note}.</strong> {names.join(', ')}
                </p>
              ))}
              {alreadyReceived > 0 && <p className="assign-recipient-note" role="status">{alreadyReceived} em đã nhận từ trước, sẽ không giao thêm.</p>}
              {noChangeReason && <p id="assign-no-change-note" className="assign-recipient-note" role="status">{noChangeReason}</p>}
              {differentGrades.length > 0 && (
                <p className="pill is-warn">Khóa dành cho khối {item.grade}. Khác khối: {differentGrades.map((s) => `${s.name} (khối ${s.grade})`).join(', ')}.</p>
              )}
              {timing && (
                <>
                  <div className="row-gap assign-timing">
                    <label className="field">
                      <span>Hạn nộp</span>
                      <input type="date" value={dueDate} disabled={!timing.editable} aria-describedby="assign-timing-note" onChange={(e) => setDueDate(e.target.value)} />
                    </label>
                    {timing.isExam && (
                      <label className="field">
                        <span>Thời gian làm (phút)</span>
                        <input type="number" min="1" max="600" step="1" value={timeLimit} disabled={!timing.editable} aria-describedby="assign-timing-note" onChange={(e) => setTimeLimit(e.target.value)} />
                      </label>
                    )}
                  </div>
                  <p id="assign-timing-note" className="muted small assign-timing-note">{timing.editable ? 'Cài đặt dùng chung cho tất cả học sinh nhận bài. Để trống nếu không đặt giới hạn.' : 'Bài ở Kho chung: chỉ quản trị viên đặt được hạn nộp và thời gian làm.'}</p>
                  {(editableSchedule || previousSchedule) && (
                    <label className="row-gap">
                      <input type="checkbox" checked={common} disabled={!editableSchedule || Boolean(previousSchedule)} onChange={(e) => setCommon(e.target.checked)} />
                      <span>Kiểm tra chung (mọi em cùng giờ mở và giờ đóng)</span>
                    </label>
                  )}
                  {common && (
                    <>
                      <label className="field">
                        <span>Giờ mở đề</span>
                        <input type="datetime-local" value={opensLocal} disabled={!editableSchedule} aria-invalid={Boolean(opensError)} onChange={(e) => setOpensLocal(e.target.value)} />
                      </label>
                      {opensError && <small className="assign-field-error" role="alert">{opensError}</small>}
                      <label className="field">
                        <span>Giờ đóng</span>
                        <input type="datetime-local" value={closesLocal} disabled={!editableSchedule} aria-invalid={Boolean(closesError)} onChange={(e) => setClosesLocal(e.target.value)} />
                      </label>
                      {closesError && <small className="assign-field-error" role="alert">{closesError}</small>}
                      <label className="field">
                        <span>Giờ công bố điểm và đáp án</span>
                        <input type="datetime-local" value={publishValue} disabled={!editableSchedule} aria-invalid={Boolean(publishError)} onChange={(e) => setPublishEdit(e.target.value)} />
                      </label>
                      {publishError && <small className="assign-field-error" role="alert">{publishError}</small>}
                      {!publishValue && publishEdit === null && <small className="muted">{previousSchedule ? 'Bài này chưa đặt giờ công bố.' : 'Mặc định: sau Giờ đóng 30 phút.'}</small>}
                      {opensAt && closesAt && Date.parse(closesAt) > Date.parse(opensAt) && (
                        <small className="muted">
                          Mở lúc {formatDateTime(opensAt)}. Đóng lúc {formatDateTime(closesAt)}.
                          {timeLimit && ` Mỗi em có ${timeLimit} phút, trong khung giờ mở đề.`}
                          {publishAt && !publishError && ` Điểm và đáp án dự kiến mở lúc ${formatDateTime(publishAt)}.`}
                        </small>
                      )}
                      <small className="assign-timing-note">Lịch áp dụng cho mọi học sinh nhận bài này.</small>
                    </>
                  )}
                  <div className="assign-private-note"><small>Lời dặn riêng <DevLock /></small></div>
                </>
              )}
              {item.kind === 'assignment' && (
                <MaxScoreSection data={maxScores} loadError={maxScoresError} texts={scoreTexts} onChange={setScoreTexts} />
              )}
              {course && (
                <>
                  <small className="muted">Học sinh nhận các bài đang mở trong khóa. Các bài do khóa tạo không báo riêng.</small>
                  <small>Lộ trình theo tuần <DevLock /></small>
                </>
              )}
            </fieldset>
            <div className="modal-actions">
              {error && <p role="alert" className="assign-action-error">{error}</p>}
              {missingRecipient && !result && <small id="assign-missing-note" className="assign-missing-note" role="status">{missingRecipient}</small>}
              <button type="button" className="btn-secondary btn-sm" disabled={saving} onClick={close}>{result ? 'Đóng' : 'Hủy bỏ'}</button>
              {!result && (
                <button
                  type="submit"
                  className="btn-primary btn-sm"
                  disabled={saving || submitDisabled || nothingToAssign}
                  aria-describedby={isEmptyGroupSelected ? 'assign-empty-group-note' : missingRecipient ? 'assign-missing-note' : nothingToAssign ? 'assign-no-change-note' : undefined}
                  title={emptyGroupWarning ?? noChangeReason ?? undefined}
                >
                  {saving ? scoresOnly ? 'Đang lưu...' : updating ? 'Đang cập nhật...' : 'Đang giao...' : scoresOnly ? 'Lưu mức điểm' : updating && alreadyReceived > 0 ? 'Xác nhận cập nhật' : differentGrades.length > 0 ? 'Vẫn giao khóa' : course ? 'Xác nhận giao cả khóa' : 'Xác nhận giao bài'}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </ModalBackdrop>
  )
}
