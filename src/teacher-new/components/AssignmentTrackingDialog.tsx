import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { defaultPublishAt, EXAM_STATE_LABEL, examStateLabel } from '../../lib/exam.js'
import { formatDateTime } from '../../lib/format.js'
import type { AssignmentTrackingData, AssignmentTrackingRow, ExamTrackingSchedule, TeacherData, TrackingStatus } from '../../lib/teacherData'
import { formatTrackingDueDate, isSubmittedLate } from '../utils/trackingUtils'
import ExamActionDialog, { examActionError, ExamRetakeDialog } from './ExamActionDialog'

type RosterStatus = TrackingStatus | 'working' | 'reopened'
type RosterAction = 'extend' | 'reopen'
const STATUS_ORDER: RosterStatus[] = ['overdue', 'reopened', 'working', 'todo', 'done', 'checked']
const STATE_LABEL = { overdue: 'Quá hạn', todo: 'Chưa làm', working: 'Đang làm', reopened: 'Được mở lại', done: 'Đã nộp', checked: 'Đã chấm' }
const STATE_DETAIL: Record<string, string> = {
  upcoming: 'Chưa đến giờ mở đề', not_started: 'Đã hết giờ bắt đầu', grace: 'Đang gửi bài',
  closing: 'Đang chốt bài', timeout: 'Tự nộp do hết giờ', blank_timeout: 'Nộp trắng do hết giờ',
  blank_submitted: 'Em tự nộp bài khi chưa làm câu nào.',
}
const STATUS_TONE = { overdue: 'is-bad', todo: '', done: 'is-warn', checked: 'is-ok' }
const UNGROUPED_FILTER = '__ungrouped__'

export function latestActiveExtension(rows: AssignmentTrackingRow[]) {
  return rows.reduce((latest, row) => {
    const state = rosterStatus(row)
    return state !== 'done' && state !== 'checked' && row.extendedUntil
      ? Math.max(latest, Date.parse(row.extendedUntil) || 0) : latest
  }, 0)
}

function rosterStatus(row: AssignmentTrackingRow): RosterStatus {
  if (row.status === 'done' || row.status === 'checked') return row.status
  if (!row.started && (row.attemptNo ?? 0) > 0) return 'reopened'
  if (row.examState === 'closing' || row.examState === 'not_started' || (!row.examState && row.status === 'overdue')) return 'overdue'
  return row.started ? 'working' : 'todo'
}

export function AssignmentTrackingList({ data, initialGroup = '', myProgress = false, onAction, refreshing, schedule }: {
  data: AssignmentTrackingData
  initialGroup?: string
  myProgress?: boolean
  onAction?: (action: RosterAction, row: AssignmentTrackingRow) => void
  refreshing?: boolean
  schedule?: ReactNode
}) {
  const [group, setGroup] = useState(initialGroup)
  const [status, setStatus] = useState<RosterStatus | ''>('')
  const [onlyMine, setOnlyMine] = useState(myProgress)
  const groups = new Map(data.rows.map((row) => [row.groupId ?? UNGROUPED_FILTER, row.groupName]))
  const scoped = data.rows.filter((row) => (!onlyMine || row.inMyProgress) && (!group || group === (row.groupId ?? UNGROUPED_FILTER)))
  const counts = { todo: 0, overdue: 0, working: 0, reopened: 0, done: 0, checked: 0 }
  let otherPending = 0
  for (const row of scoped) {
    const state = rosterStatus(row)
    counts[state]++
    if (state === 'done' && !row.canGrade) otherPending++
  }
  const visible = scoped.filter((row) => !status || rosterStatus(row) === status)
    .sort((a, b) => STATUS_ORDER.indexOf(rosterStatus(a)) - STATUS_ORDER.indexOf(rosterStatus(b)) || a.name.localeCompare(b.name, 'vi'))

  const selectedGroupLabel = group ? (groups.get(group) ?? 'Tất cả lớp') : 'Tất cả lớp'
  const selectedStatusLabel = status ? STATE_LABEL[status] : 'Tất cả trạng thái'

  return (
    <>
      <p className="tracking-title"><strong>{data.title}</strong></p>
      <p className="muted small">{data.exam
        ? `Kiểm tra chung · Đóng chung ${formatDateTime(data.exam.closesAt)}`
        : `Hạn nộp ${formatTrackingDueDate(data.dueDate)}`}</p>
      {schedule}
      <div className="tracking-filters">
        <label>Lớp
          <select value={group} title={selectedGroupLabel} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Tất cả lớp</option>
            {[...groups].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label>Trạng thái
          <select value={status} title={selectedStatusLabel} onChange={(e) => setStatus(e.target.value as RosterStatus | '')}>
            <option value="">Tất cả trạng thái</option>
            {STATUS_ORDER.map((key) => <option key={key} value={key}>{STATE_LABEL[key]}</option>)}
          </select>
        </label>
      </div>
      {data.rows.some((row) => !row.inMyProgress) && (
        <label className="tracking-scope small">
          <input type="checkbox" checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Chỉ lượt tôi giao hoặc qua khóa tôi giao
        </label>
      )}
      <div className="tracking-counts small" aria-live="polite">
        {STATUS_ORDER.map((key) => <span key={key}>{STATE_LABEL[key]} <strong>{counts[key]}</strong></span>)}
      </div>
      {otherPending > 0 && <p className="muted small">
        {counts.done - otherPending}/{counts.done} bài chờ bạn chấm. {otherPending} bài do giáo viên khác phụ trách.
      </p>}
      <ul className="tracking-rows" aria-label="Trạng thái theo học sinh" tabIndex={0}>
        {visible.map((row) => {
          const state = rosterStatus(row)
          const submitted = state === 'done' || state === 'checked'
          const late = !data.exam && submitted && isSubmittedLate(row.submittedAt, data.dueDate)
          const examState = row.examState === 'blank_submitted' && !submitted ? undefined : row.examState
          const label = examState && (examState === 'blank_submitted' || !Object.hasOwn(EXAM_STATE_LABEL, examState))
            ? examStateLabel(examState) : STATE_LABEL[state]
          const detail = examState && Object.hasOwn(STATE_DETAIL, examState) ? STATE_DETAIL[examState] : null
          return (
          <li key={row.studentId}>
            <div>
              <strong>{row.name}</strong>
              <div className="muted small">{row.groupName} · {row.fromCourse ? 'Qua khóa học' : 'Giao trực tiếp'}
                {row.assigners.length ? ` · Người giao: ${row.assigners.join(', ')}` : ' · Người giao: —'}
              </div>
            </div>
            <div>
              <div className="row-gap" style={{ gap: '6px', flexWrap: 'wrap' }}>
                <span className={`pill ${STATUS_TONE[submitted ? state : row.status]}`}>
                  {label}
                </span>
                {late && <span className="pill is-bad">Nộp trễ</span>}
              </div>
              {detail && <div className="muted small">{detail}</div>}
              {row.attemptNo != null && <div className="muted small">Lượt {submitted ? row.attemptNo : row.attemptNo + 1}</div>}
              {row.startedAt && <div className="muted small">Bắt đầu {formatDateTime(row.startedAt)}</div>}
              {row.deadline && <div className="muted small">Hạn làm {formatDateTime(row.deadline)}
                {!!row.extensionCount && ` · Đã gia hạn ${row.extensionCount} lần`}</div>}
              {submitted && <div className="muted small">Nộp {formatDateTime(row.submittedAt) || '—'}</div>}
              {state === 'done' && <div className="muted small">Chờ chấm</div>}
              {state === 'checked' && <div className="small">Điểm {row.score ?? '—'}</div>}
              {row.heldFeedback && !data.exam?.answersOpen && <div className="muted small">Đang có nhận xét cất</div>}
              {!row.canGrade && <div className="muted small">Chỉ xem</div>}
              {onAction && <div className="tracking-row-actions">
                {row.canGrade && row.canExtend && !submitted && <button className="btn-secondary btn-sm" type="button" disabled={refreshing}
                  onClick={() => onAction('extend', row)}>Gia hạn</button>}
                {row.canGrade && row.canReopen && submitted && row.attemptNo != null && <button className="btn-secondary btn-sm" type="button" disabled={refreshing}
                  onClick={() => onAction('reopen', row)}>Cho làm lại</button>}
              </div>}
            </div>
          </li>
          )
        })}
      </ul>
      {visible.length === 0 && <p className="muted small">{data.rows.length === 0 ? 'Bài này chưa giao cho em nào' : 'Không có học sinh khớp bộ lọc.'}</p>}
      <div className="tracking-reminder small">
        <button className="btn-secondary btn-sm" type="button" disabled aria-describedby="tracking-reminder-note">Nhắc nộp (demo)</button>
        <span id="tracking-reminder-note" className="muted">Tính năng demo — chuông Báo học sinh chưa nối</span>
      </div>
    </>
  )
}

function toLocalInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function ExamPublishForm({ exam, onSave, refreshing, defaultTime, estimated }: {
  exam: ExamTrackingSchedule
  onSave: (publishAt: string) => Promise<void>
  refreshing?: boolean
  defaultTime?: Date | null
  estimated?: boolean
}) {
  const saved = toLocalInput(exam.publishAt)
  const [edited, setEdited] = useState<string | null>(null)
  const input = edited ?? saved
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const effective = exam.effectivePublishAt ?? exam.publishAt
  const delayed = !!exam.effectivePublishAt && !!exam.publishAt && Date.parse(exam.effectivePublishAt) > Date.parse(exam.publishAt)
  const shown = effective ? new Date(effective) : defaultTime
  const timeLabel = shown?.toLocaleString('vi-VN', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
  })
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (inFlight.current || refreshing || !exam.canEdit || exam.answersOpen || !input || input === saved) return
    const date = new Date(input)
    if (!Number.isFinite(date.getTime())) return setError('Giờ công bố đáp án không hợp lệ.')
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      await onSave(date.toISOString())
      setEdited(null)
    } catch (e) {
      setError(examActionError(e))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <details className="exam-publish">
      <summary>Giờ công bố đáp án{timeLabel && ` · ${timeLabel} (${delayed ? 'đã lùi do gia hạn' : exam.publishAt ? 'đã đặt' : estimated ? 'mặc định theo danh sách' : 'mặc định'})`}
        {!timeLabel && ' · Chưa xác định được giờ mặc định'}{exam.answersOpen && ' · Đã công bố'}</summary>
      {exam.opensAt && <p className="muted small">Mở đề {formatDateTime(exam.opensAt)}</p>}
      {estimated && <p className="muted small">Giờ hiệu lực do máy chủ tính theo cả họ đề và các lượt được gia hạn. Danh sách này chỉ có các lượt bạn được xem.</p>}
      {!exam.answersOpen && <p className="muted small">Gia hạn có thể lùi giờ công bố thực tế.</p>}
      {exam.canEdit && !exam.answersOpen && <form className="tracking-filters" onSubmit={submit}>
        <label>Giờ công bố (giờ trên thiết bị)
          <input type="datetime-local" required value={input} disabled={busy || refreshing} onChange={(e) => setEdited(e.target.value)} />
        </label>
        <button className="btn-primary btn-sm" type="submit" disabled={busy || refreshing || !input || input === saved}>
          {busy ? 'Đang lưu…' : 'Lưu giờ công bố'}
        </button>
      </form>}
      {!exam.canEdit && !exam.answersOpen && <p className="muted small">Bạn có quyền xem lịch của bài này.</p>}
      {error && <p className="pill is-warn" role="alert">{error}</p>}
    </details>
  )
}

export default function AssignmentTrackingDialog({ source, id, initialGroup, myProgress, onClose, onChanged }: {
  source: TeacherData
  id: string
  initialGroup?: string
  myProgress?: boolean
  onClose: () => void
  onChanged: (message: string, reopened?: { studentId: string; attemptNo: number }) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<AssignmentTrackingData | null>()
  const [error, setError] = useState('')
  const [refreshing, setRefreshing] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const [action, setAction] = useState<{ kind: RosterAction; row: AssignmentTrackingRow } | null>(null)
  const exam = data?.exam

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => { node.close() }
  }, [])

  useEffect(() => {
    let active = true
    source.assignmentTracking(id).then(
      (result) => { if (active) setData(result) },
      (e) => { if (active) setError(examActionError(e)) },
    ).finally(
      () => { if (active) setRefreshing(false) },
    )
    return () => { active = false }
  }, [source, id, attempt])

  function reload() {
    setError('')
    setRefreshing(true)
    setAttempt((n) => n + 1)
  }

  function changed(message: string, reopened?: { studentId: string; attemptNo: number }) {
    setNotice(message)
    reload()
    onChanged(message, reopened)
  }

  return (
    <>
      <dialog ref={dialog} className="panel tracking-dialog" aria-labelledby="tracking-heading"
        onCancel={(e) => { e.preventDefault(); onClose() }}>
        <div className="tracking-head">
          <h2 id="tracking-heading">Danh sách học sinh</h2>
          <div className="tracking-row-actions">
            <button type="button" className="btn-secondary btn-sm" onClick={reload} disabled={refreshing}>{error ? 'Thử lại' : 'Tải lại'}</button>
            <button type="button" className="btn-secondary btn-sm" onClick={onClose}>Đóng</button>
          </div>
        </div>
        {notice && <p className="small" role="status">{notice}</p>}
        {error ? <p role="alert">Chưa tải được danh sách học sinh. {error}</p>
          : data === undefined ? <p role="status">Đang tải danh sách…</p>
          : data === null ? <p className="muted">Không tìm thấy bài hoặc bạn không có quyền xem.</p>
          : <AssignmentTrackingList data={data} initialGroup={initialGroup} myProgress={myProgress} refreshing={refreshing}
              onAction={(kind, row) => setAction({ kind, row })}
              schedule={exam && <ExamPublishForm exam={exam} refreshing={refreshing} estimated={source.mode === 'real'}
                defaultTime={exam.answersOpen ? null : defaultPublishAt(exam.closesAt, [latestActiveExtension(data.rows)])}
                onSave={async (publishAt) => {
                  await source.setExamPublishTime(id, publishAt, exam.publishAt)
                  changed('Đã lưu giờ công bố đáp án.')
                }} />} />}
      </dialog>
      {action?.kind === 'reopen' && exam ? <ExamRetakeDialog source={source} id={id} exam={exam} row={action.row}
        latestActiveExtension={latestActiveExtension(data.rows)} onClose={(reopened, complete) => {
          setAction(null)
          const { name, studentId, attemptNo } = action.row
          if (reopened && attemptNo != null) changed(complete ? `Đã cho ${name} làm lại.`
            : `Đã mở lại bài cho ${name}. Hãy kiểm tra hạn làm bài trong danh sách.`, { studentId, attemptNo })
        }} /> : action && <ExamActionDialog kind={action.kind} student={action.row.name} common={Boolean(exam)}
        extension={exam && { exam, deadline: action.row.deadline, latestActiveExtension: latestActiveExtension(data.rows) }}
        onClose={() => setAction(null)}
        onConfirm={async (minutes, reason) => {
          const { studentId, attemptNo, name } = action.row
          if (!action.row.canGrade) throw new Error('Bạn không có quyền chấm bài của học sinh này.')
          if (action.kind === 'extend') {
            await source.extendExam(id, studentId, minutes, reason)
            changed(`Đã gia hạn cho ${name}.`)
          } else {
            if (attemptNo == null) throw new Error('Thiếu mã lượt làm bài. Hãy tải lại danh sách.')
            await source.reopenSubmission(`${id}:${studentId}`, attemptNo, undefined, action.row.status)
            changed(`Đã cho ${name} làm lại.`, { studentId, attemptNo })
          }
        }} />}
    </>
  )
}
