// @ts-nocheck — nợ kiểu: xóa dòng này rồi chạy npm run typecheck để sửa
import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { errMsg } from '../../lib/errors.js'
import { formatDate, formatDateTime, formatScore } from '../../lib/format.js'
import { autoSummary, deleteAssignment, fetchAssignmentFull, removeSubmissionFiles } from '../../lib/assignments.js'
import ExerciseBody, { KIND_LABEL } from '../../components/ExerciseBody.jsx'
import { loadSubmissionImages, SUBMISSIONS_CHANGED } from '../../lib/submissions.js'
import { studentLabel } from '../../lib/students.js'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Markdown from '../../components/Markdown.jsx'
import ImageGallery from '../../components/ImageGallery.jsx'
import { DueBadge, SharedBadge, StatusBadge, TypeBadge } from '../../components/Badges.jsx'
import { OldVersionStrip } from '../../components/VersionBanner.jsx'
import { canEditOwned } from '../../lib/chapters.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import Icon from '../../components/Icon.jsx'
import { askConfirm, confirmDelete, notifyDeleted, notifyDone } from '../../lib/dialog.js'
import AnswerKey from '../../components/AnswerKey.jsx'
import ResultProgress from '../../components/ResultProgress.jsx'
import { NOTE_LABEL } from '../../lib/answerNotes.js'
import { gradeAccessNote } from '../../lib/teacherData/gradeAccess'
import { suggestedScore } from '../../lib/teacherData/grading'
import { PartHeading, PointsBadge } from '../../components/ExamParts.jsx'
import { examStructure, examSummary, groupExercises, laterExamPublishAt, minutesUsed, questionLabels, viNum } from '../../lib/exam.js'
import { retryScore } from '../../lib/retries.js'
import ContextPanel from '../../components/ContextPanel.jsx'
import ListLink, { RESTORE } from '../../components/ListLink.jsx'
import { useCrumb } from '../../lib/crumbs.js'
import { listUrl, useRemembered } from '../../lib/navMemory.js'
import {
  examAnswersOpen,
  examErrorMessage,
  examExtend,
  examRoster,
  examSaveGrade,
  examStateLabel,
  formatTimeVN,
  missingExamFallback,
  readExamSettings,
  readHeldFeedback,
  setExamSchedule,
  trimExamReason,
} from '../../lib/examApi.js'

const STATUS_ORDER = { done: 0, todo: 1, checked: 2 }

// Bảng theo dõi một bài tập: trạng thái từng học sinh, ảnh bài nộp, chấm điểm
export default function AssignmentTracking() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const [actionError, setActionError] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Vào từ trang một học sinh / thông báo (?hs=<id>): mở thẳng bài làm của bạn đó thay vì bạn đầu danh sách
  const [params] = useSearchParams()
  const fromStudent = params.get('hs')
  // student_id đang chấm; null = học sinh đầu danh sách. Nhớ trong phiên: đổi tab rồi quay lại vẫn đúng em đang chấm dở (C2-1)
  const [picked, setPicked] = useRemembered(`grade-pick:${id}`, fromStudent, (v) => v === null || typeof v === 'string')
  useEffect(() => {
    if (fromStudent) setPicked(fromStudent)
  }, [id, fromStudent])
  const cardRef = useRef(null)

  const { data, loading, error, reload } = useAsync(async () => {
    const [full, access, examSettings] = await Promise.all([
      fetchAssignmentFull(id),
      supabase.from('assignment_recipients').select('student_id, grade_access').eq('assignment_id', id).then(unwrap),
      readExamSettings(id).catch(missingExamFallback(null)),
    ])
    const gradeAccessByStudent = new Map(access.map((row) => [row.student_id, row.grade_access]))
    let rosterRows = []
    let answersOpen = null
    const heldFeedbackByStudent = {}
    if (examSettings) {
      const [rosterRes, heldRes] = await Promise.all([
        examRoster(id).catch(missingExamFallback([])),
        readHeldFeedback(id).catch(missingExamFallback([])),
      ])
      rosterRows = rosterRes || []
      if (heldRes.length) answersOpen = await examAnswersOpen(id).catch(missingExamFallback(null))
      for (const row of heldRes || []) {
        ;(heldFeedbackByStudent[row.student_id] ??= []).push(row)
      }
    }
    return { ...full, gradeAccessByStudent, examSettings, examRoster: rosterRows, heldFeedbackByStudent, answersOpen }
  }, [id])
  useCrumb(data?.assignment?.title) // tên bài cho dải đường đi của khung giáo viên mới

  // Khi tải lại sau lúc chấm, giữ dữ liệu cũ trên màn hình thay vì hiện loading
  if (loading && !data) return <Loading />
  if (error)
    return (
      <div>
        <ErrorBox message={error} onRetry={reload} />
        <ListLink to="/teacher/assignments">← Về danh sách bài tập</ListLink>
      </div>
    )

  const { assignment: a, exercises, recipients } = data
  const editable = canEditOwned(a, profile) // bài Kho chung: giáo viên chấm + giao được, không sửa / xóa
  // Bài chờ chấm lên đầu
  const sorted = [...recipients].sort(
    (x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status] || (x.student?.full_name || '').localeCompare(y.student?.full_name || '')
  )
  const counts = { todo: 0, done: 0, checked: 0 }
  recipients.forEach((r) => (counts[r.status] += 1))
  const current = sorted.find((r) => r.student_id === picked) || sorted[0]
  const backStudent = fromStudent && recipients.find((r) => r.student_id === fromStudent)

  function pick(r) {
    if (r.student_id === current?.student_id) return
    setPicked(r.student_id)
    // Đang ở giữa bài làm dài của bạn trước: đưa về đầu thẻ chấm của bạn mới
    requestAnimationFrame(() => cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  async function handleDelete() {
    if (!(await confirmDelete('bài tập', a.title, 'Toàn bộ câu hỏi, đáp án, bài nộp và điểm sẽ mất.'))) return
    setDeleting(true)
    setActionError(null)
    try {
      await deleteAssignment(a.id)
      navigate(listUrl('/teacher/assignments'), { replace: true, state: RESTORE })
      notifyDeleted('bài tập')
    } catch (e) {
      setActionError(errMsg(e))
      setDeleting(false)
    }
  }

  return (
    <div>
      {backStudent ? (
        <Link to={`/teacher/students/${fromStudent}`} className="small">
          ← Về {backStudent.student?.full_name || 'học sinh'}
        </Link>
      ) : (
        <ListLink to="/teacher/assignments" className="small">
          ← Danh sách bài tập
        </ListLink>
      )}
      <div className="card" style={{ marginTop: '0.5rem' }}>
        <h1>{a.title}</h1>
        <OldVersionStrip item={a} kind="assignment" />
        <div className="row" style={{ marginBottom: '0.5rem' }}>
          {a.is_exam && <span className="badge badge-new">Đề thi · thang THPT</span>}
          {a.is_exam && (
            <span className="badge">
              <Icon name="clock" /> {a.time_limit_minutes ? `${a.time_limit_minutes} phút` : 'Không tính giờ'}
            </span>
          )}
          <TypeBadge type={a.type} />
          <DueBadge date={a.due_date} />
          <span className="muted small">Hạn: {formatDate(a.due_date)}</span>
        </div>
        <div className="row small" style={{ marginBottom: '0.75rem' }}>
          <span className="badge badge-warn">{counts.todo} chưa nộp</span>
          <span className="badge badge-primary">{counts.done} chờ chấm</span>
          <span className="badge badge-ok">{counts.checked} đã chấm</span>
        </div>
        <div className="row">
          {editable ? (
            <>
              <Link className="btn btn-small" to={`/teacher/assignments/${a.id}/edit`}>
                <Icon name="edit" />
                Sửa bài
              </Link>
              <button type="button" className="btn btn-small btn-danger" onClick={handleDelete} disabled={deleting}>
                <Icon name="trash" />
                {deleting ? 'Đang xóa...' : 'Xóa bài'}
              </button>
            </>
          ) : (
            <SharedBadge />
          )}
        </div>
        <ErrorBox message={actionError} />
      </div>

      {/* Lịch & bảng trạng thái Kiểm tra chung (EP7) */}
      {data.examSettings && (
        <ExamRosterPanel
          assignment={a}
          examSettings={data.examSettings}
          roster={data.examRoster || []}
          recipients={recipients}
          editable={editable}
          onChanged={reload}
        />
      )}

      {/* Đáp án đặt trên khung chấm: kéo xuống đáy trang là gặp ngay ô cho điểm */}
      {a.is_exam && <ExamStructureNote exercises={exercises} />}
      <AnswerKey exercises={exercises} isExam={!!a.is_exam} />

      {recipients.length === 0 ? (
        <div className="empty">
          Bài này chưa giao cho ai.{' '}
          {editable ? <Link to={`/teacher/assignments/${a.id}/edit`}>Chọn học sinh</Link> : <>Bấm <b>Giao</b> ở trang Chấm bài để chọn học sinh.</>}
        </div>
      ) : (
        <>
          <StudentListPanel list={sorted} currentId={current.student_id} onPick={pick} />
          <div ref={cardRef} className="grade-card">
            <GradeCard
              key={current.student_id}
              rec={current}
              access={data.gradeAccessByStudent.get(current.student_id)}
              allowReopen={profile?.role === 'teacher'}
              exercises={exercises}
              isExam={!!a.is_exam}
              limit={a.is_exam ? a.time_limit_minutes : null}
              answers={data.answersByStudent[current.student_id] || {}}
              retries={data.retriesByStudent[current.student_id] || []}
              notes={data.notesByStudent[current.student_id] || {}}
              heldFeedback={data.heldFeedbackByStudent?.[current.student_id] || []}
              answersOpen={data.answersOpen}
              closesAt={data.examSettings?.closes_at}
              onChanged={() => {
                // Chấm xong danh sách sắp xếp lại: giữ nguyên học sinh đang xem
                setPicked(current.student_id)
                reload()
              }}
            />
          </div>
        </>
      )}
    </div>
  )
}

// ----- Cột phải: danh sách học sinh của bài (thay Sổ chấm bài nổi cạnh gấu) -----
const STATUS_TEXT = { todo: 'chưa nộp', done: 'chờ chấm', checked: 'đã chấm' }

// Mỗi dòng = chấm màu trạng thái + tên + điểm (nếu đã chấm); bấm tên là chuyển sang bài bạn đó.
function StudentListPanel({ list, currentId, onPick }) {
  const listRef = useRef(null)
  const waiting = list.filter((r) => r.status === 'done').length

  // Bạn đang chấm luôn nằm giữa danh sách (chỉ cuộn trong thẻ, không kéo cả trang)
  useEffect(() => {
    const box = listRef.current
    const row = box?.querySelector('.gd-row.active')
    if (row) box.scrollTop = row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2
  }, [currentId])

  return (
    <ContextPanel title="Học sinh của bài" icon="users">
      <p className="small ctx-note">{waiting ? `${waiting} chờ chấm` : 'Hết bài chờ chấm'} · {list.length} học sinh</p>
      <ul ref={listRef} className="gd-list">
        {list.map((r) => {
          const active = r.student_id === currentId
          return (
            <li key={r.student_id}>
              <button
                type="button"
                className={active ? 'gd-row active' : 'gd-row'}
                aria-current={active || undefined}
                title={`${studentLabel(r.student)} · ${STATUS_TEXT[r.status]}`}
                onClick={() => onPick(r)}
              >
                <span className={`gd-dot is-${r.status}`} aria-hidden="true" />
                <span className="gd-name">{r.student?.full_name || '(đã xóa)'}</span>
                <span className="sr-only">, {STATUS_TEXT[r.status]}</span>
                {r.status === 'checked' && r.score != null && <span className="gd-score">{formatScore(r.score)}</span>}
              </button>
            </li>
          )
        })}
      </ul>
    </ContextPanel>
  )
}

// Bài làm học sinh gõ / chọn trong app, kèm kết quả máy chấm từng câu.
// Đề thi: chia phần, hiện điểm từng câu. Đáp án + phương pháp giải đặt ngay dưới bài làm để so (như học sinh thấy sau khi nộp),
// ẩn / hiện được bằng nút ở đầu. Đã nộp: thanh câu sai dính đầu trang (bấm để nhảy), mỗi câu có ô lời phê "Giáo viên chấm:".
// memo + onNote ổn định: gõ điểm / nhận xét không vẽ lại cả bài làm.
const AnswerSheet = memo(function AnswerSheet({ exercises, answers, studentId, isExam, submitted, notes, onNote }) {
  const [showKey, setShowKey] = useState(true)
  const labels = useMemo(() => questionLabels(exercises, isExam), [exercises, isExam])
  const groups = useMemo(() => groupExercises(exercises, isExam), [exercises, isExam])
  return (
    <div className="answer-sheet">
      {submitted && <ResultProgress exercises={exercises} answers={answers} labels={labels} notes={notes} idPrefix="g-" panel />}
      <div className="row" style={{ marginBottom: '0.5rem' }}>
        <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowKey((v) => !v)} aria-pressed={showKey}>
          <Icon name="eye" />
          {showKey ? 'Ẩn đáp án' : 'Hiện đáp án'}
        </button>
      </div>
      {groups.map((g) => (
        <Fragment key={g.part?.kind || 'all'}>
          {isExam && <PartHeading part={g.part} count={g.items.length} />}
          {g.items.map(({ ex, no }) => (
            <SheetQuestion
              key={ex.id}
              ex={ex}
              no={no}
              a={answers[ex.id]}
              studentId={studentId}
              isExam={isExam}
              showKey={showKey}
              note={notes[ex.id] || ''}
              onNote={onNote}
            />
          ))}
        </Fragment>
      ))}
    </div>
  )
})

// Một câu trong bài làm. memo: gõ lời phê ở câu này không vẽ lại các câu khác (đề + đáp án có KaTeX rất nặng)
const SheetQuestion = memo(function SheetQuestion({ ex, no, a, studentId, isExam, showKey, note, onNote }) {
  return (
    <div className="question" id={`g-${ex.id}`}>
      <div className="question-label">
        Câu {no} <span className="badge">{KIND_LABEL[ex.kind]}</span>
        {isExam && a && <PointsBadge ex={ex} answer={a} />}
        {!isExam && a?.is_correct === true && <span className="badge badge-ok">Đúng</span>}
        {!isExam && a?.is_correct === false && <span className="badge badge-danger">Sai</span>}
        {ex.kind === 'fill_blank' && a && a.is_correct == null && <span className="badge badge-warn">Cần xem</span>}
        {!a && <span className="badge badge-muted">Không trả lời</span>}
      </div>
      <ExerciseBody ex={ex} mode="review" name={`s-${studentId}-${ex.id}`} value={a?.answer} correct={showKey ? ex.correct : null} />
      {showKey && ex.answer_md && (
        <div className="answer-box">
          <div className="box-label">Đáp án</div>
          <Markdown>{ex.answer_md}</Markdown>
        </div>
      )}
      {showKey && ex.method_md && (
        <div className="method-box">
          <div className="box-label">Phương pháp giải</div>
          <Markdown>{ex.method_md}</Markdown>
        </div>
      )}
      {showKey && ex.correct == null && !ex.answer_md && !ex.method_md && (
        <p className="muted small">Câu này chưa nhập đáp án.</p>
      )}
      {(onNote || note) && <label className="field teacher-note-field">
        <span>{NOTE_LABEL}</span>
        <textarea
          rows={note ? 2 : 1}
          value={note}
          readOnly={!onNote}
          onChange={onNote ? (e) => onNote(ex.id, e.target.value) : undefined}
          placeholder="Lời phê cho câu này (học sinh sẽ thấy)"
        />
      </label>}
    </div>
  )
})

// Cấu trúc đề thi so với chuẩn 18 – 4 – 6
function ExamStructureNote({ exercises }) {
  const st = examStructure(exercises)
  return (
    <div className={st.standard ? 'alert alert-ok' : 'alert alert-info'}>
      Đề thi: {st.counts.mcq} câu trắc nghiệm · {st.counts.true_false} câu đúng/sai · {st.counts.short} câu trả lời ngắn
      {st.other ? ` · ${st.other} câu tự chấm` : ''} – tối đa {viNum(st.max)} điểm máy chấm.
      {!st.standard && ' Đề không đúng chuẩn 18 – 4 – 6 nên điểm máy chấm được quy về thang 10.'}
    </div>
  )
}

function toDatetimeLocal(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function buildChangedNotes(notes, savedNotes) {
  const out = {}
  let changed = false
  const keys = new Set([...Object.keys(savedNotes || {}), ...Object.keys(notes || {})])
  for (const key of keys) {
    const next = String(notes?.[key] ?? '').trim()
    const prev = String(savedNotes?.[key] ?? '').trim()
    if (next !== prev) {
      out[key] = next
      changed = true
    }
  }
  return changed ? out : null
}

// Bảng trạng thái Kiểm tra chung (exam_roster) + Gia hạn + Chọn giờ công bố đáp án (EP7)
// eslint-disable-next-line react-refresh/only-export-components
export function ExamRosterPanel({ assignment, examSettings, roster, recipients, editable, onChanged }) {
  const nameByStudent = useMemo(
    () => new Map((recipients || []).map((r) => [r.student_id, r.student?.full_name || '(đã xóa)'])),
    [recipients]
  )
  const configuredPublishTs = examSettings?.answers_publish_at
  const savedPublishInput = toDatetimeLocal(configuredPublishTs)
  const [editedPublishInput, setEditedPublishInput] = useState(null)
  const publishInput = editedPublishInput ?? savedPublishInput
  const [schedBusy, setSchedBusy] = useState(false)
  const [schedMsg, setSchedMsg] = useState('')
  const [schedErr, setSchedErr] = useState('')

  const [extendingId, setExtendingId] = useState(null)
  const [extMinutes, setExtMinutes] = useState('10')
  const [extReason, setExtReason] = useState('')
  const [extBusy, setExtBusy] = useState(false)
  const [extErr, setExtErr] = useState('')
  const activeIds = new Set(recipients.filter((rec) => rec.status === 'todo').map((rec) => rec.student_id))
  const extendRow = activeIds.has(extendingId) && roster.find((row) => row.student_id === extendingId)
  const extendBy = Number(extMinutes)
  const latestExtension = roster.reduce((max, row) => activeIds.has(row.student_id) && row.extended_until
    ? Math.max(max, Date.parse(row.extended_until)) : max, 0)
  const projectedPublish = extendRow && Number.isInteger(extendBy) && extendBy >= 1 && extendBy <= 600
    ? formatTimeVN(laterExamPublishAt(examSettings.closes_at, configuredPublishTs, latestExtension,
      Math.max(Date.now(), Date.parse(extendRow.deadline ?? examSettings.closes_at)) + extendBy * 60_000))
    : ''

  async function savePublishTime(e) {
    e.preventDefault()
    setSchedErr('')
    setSchedMsg('')
    const chosen = publishInput && publishInput !== savedPublishInput ? new Date(publishInput) : null
    if (chosen && Number.isNaN(chosen.getTime())) {
      setSchedErr('Giờ công bố đáp án không hợp lệ.')
      return
    }
    setSchedBusy(true)
    try {
      await setExamSchedule(assignment.id, assignment.opens_at, examSettings.closes_at, chosen?.toISOString() ?? null)
      setEditedPublishInput(null)
      setSchedMsg('Đã cập nhật giờ công bố đáp án.')
      onChanged?.()
    } catch (err) {
      setSchedErr(examErrorMessage(err))
    } finally {
      setSchedBusy(false)
    }
  }

  async function submitExtend(e) {
    e.preventDefault()
    if (!extendingId) return
    setExtErr('')
    const clean = trimExamReason(extReason)
    if (clean.length < 3) {
      setExtErr('Hãy ghi lý do gia hạn (ít nhất 3 ký tự).')
      return
    }
    const mins = Number(extMinutes)
    if (!Number.isInteger(mins) || mins < 1 || mins > 600) {
      setExtErr('Số phút gia hạn phải từ 1 đến 600.')
      return
    }
    setExtBusy(true)
    try {
      await examExtend(assignment.id, extendingId, mins, clean)
      setExtendingId(null)
      setExtReason('')
      onChanged?.()
    } catch (err) {
      setExtErr(examErrorMessage(err))
    } finally {
      setExtBusy(false)
    }
  }

  return (
    <div className="card" style={{ marginBottom: '1rem' }}>
      <h2>Kiểm tra chung · Lịch & Trạng thái học sinh</h2>
      <div className="row small" style={{ marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
        {assignment.opens_at && <span>Mở đề: <strong>{formatDateTime(assignment.opens_at)}</strong></span>}
        {examSettings?.closes_at && <span>Đóng chung: <strong>{formatDateTime(examSettings.closes_at)}</strong></span>}
        <span>{configuredPublishTs ? (
          <>Giờ công bố đã đặt: <strong>{formatDateTime(configuredPublishTs)}</strong></>
        ) : <>Giờ công bố: <strong>mặc định theo máy chủ</strong></>}</span>
      </div>

      {editable && (
        <form onSubmit={savePublishTime} className="row" style={{ marginBottom: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap', gap: '0.5rem' }}>
          <label className="field" style={{ marginBottom: 0 }}>
            <span>Giờ công bố đáp án (để trống để giữ cài đặt)</span>
            <input
              type="datetime-local"
              value={publishInput}
              onChange={(e) => setEditedPublishInput(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-small" disabled={schedBusy}>
            {schedBusy ? 'Đang lưu...' : 'Lưu giờ công bố'}
          </button>
          {schedMsg && <span className="small muted">{schedMsg}</span>}
          {schedErr && <ErrorBox message={schedErr} />}
        </form>
      )}

      {(roster || []).length > 0 && (
        <div style={{ overflowX: 'auto' }}>
          <table className="table small" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Học sinh</th>
                <th>Trạng thái</th>
                <th>Hạn làm bài</th>
                <th>Gia hạn</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((row) => (
                <tr key={row.student_id}>
                  <td>{nameByStudent.get(row.student_id) || row.student_id}</td>
                  <td>
                    <span className="badge">{examStateLabel(row.state)}</span>
                    {row.held_feedback && <span className="muted small"> Đang có nhận xét cất</span>}
                  </td>
                  <td>
                    {row.deadline ? formatDateTime(row.deadline) : '—'}
                    {row.extension_count > 0 && <span className="muted"> (+{row.extension_count} lần)</span>}
                  </td>
                  <td>
                    {row.can_extend ? (
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => {
                          setExtendingId(extendingId === row.student_id ? null : row.student_id)
                          setExtErr('')
                        }}
                      >
                        Gia hạn
                      </button>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {extendingId && (
        <form onSubmit={submitExtend} className="alert alert-info" style={{ marginTop: '0.75rem' }}>
          <p style={{ marginTop: 0 }}>
            <strong>Gia hạn cho {nameByStudent.get(extendingId) || extendingId}</strong>
          </p>
          {projectedPublish && <p>Giờ công bố của lớp sẽ lùi tới {projectedPublish} (dự kiến).</p>}
          <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <label className="field" style={{ marginBottom: 0, maxWidth: '120px' }}>
              <span>Số phút (1–600)</span>
              <input
                type="number"
                min="1"
                max="600"
                value={extMinutes}
                onChange={(e) => setExtMinutes(e.target.value)}
              />
            </label>
            <label className="field" style={{ marginBottom: 0, flex: '1 1 220px' }}>
              <span>Lý do gia hạn (ít nhất 3 ký tự)</span>
              <input
                type="text"
                value={extReason}
                onChange={(e) => setExtReason(e.target.value)}
                placeholder="Ví dụ: Mất mạng giữa giờ làm bài"
              />
            </label>
            <button type="submit" className="btn btn-primary btn-small" disabled={extBusy}>
              {extBusy ? 'Đang gia hạn...' : 'Xác nhận gia hạn'}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setExtendingId(null)}>
              Hủy
            </button>
          </div>
          <ErrorBox message={extErr} />
        </form>
      )}
    </div>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function GradeCard({ rec, access, allowReopen, exercises, isExam, limit, answers, retries, notes: savedNotes, heldFeedback = [], answersOpen = null, closesAt = null, onChanged }) {
  const canGrade = access?.canGrade === true
  const used = minutesUsed(rec.started_at, rec.submitted_at)
  const sum = autoSummary(exercises, answers)
  const exam = isExam ? examSummary(exercises, answers) : null
  const suggested = suggestedScore(exercises, answers, isExam)
  const answeredCount = Object.keys(answers).length
  // Mở thẳng bài làm khi đã nộp: chọn tên là xem được ngay
  const [showSheet, setShowSheet] = useState(rec.status !== 'todo')
  const [score, setScore] = useState(rec.score ?? '')
  const [feedback, setFeedback] = useState(rec.feedback ?? '')
  // Lời phê từng câu đang gõ; ghi cùng lúc "Lưu chấm" / "Cho nộp lại"
  const [notes, setNotes] = useState(savedNotes)
  const setNote = useCallback((id, v) => setNotes((prev) => ({ ...prev, [id]: v })), [])
  const [images, setImages] = useState(null) // null = chưa tải
  const [imgLoading, setImgLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [staleAttempt, setStaleAttempt] = useState(false)
  const [saved, setSaved] = useState(false)
  const latestHeld = heldFeedback?.[0] || null

  async function requireCurrentGradeAccess() {
    const state = unwrap(await supabase.from('assignment_recipients').select('grade_access')
      .eq('assignment_id', rec.assignment_id).eq('student_id', rec.student_id).maybeSingle())?.grade_access
    if (!state?.canGrade) throw new Error(gradeAccessNote(state, true))
  }

  async function toggleImages() {
    if (images) return setImages(null)
    setImgLoading(true)
    setError(null)
    try {
      setImages(await loadSubmissionImages(rec.submission_path))
    } catch (e) {
      setError(errMsg(e))
    } finally {
      setImgLoading(false)
    }
  }

  async function saveGrade(e) {
    e.preventDefault()
    if (!canGrade) return setError(gradeAccessNote(access, true))
    const num = score === '' ? null : Number(score)
    if (num !== null && (Number.isNaN(num) || num < 0 || num > 10)) return setError('Điểm phải nằm trong khoảng từ 0 đến 10.')
    if (
      rec.status === 'todo' &&
      !(await askConfirm({
        title: 'Học sinh chưa nộp bài',
        message: 'Vẫn chấm và đánh dấu "Đã chấm"?',
        say: 'Bạn này chưa nộp bài đâu nha. Vẫn chấm luôn chứ?',
        confirmText: 'Vẫn chấm',
      }))
    )
      return
    setBusy(true)
    setError(null)
    setStaleAttempt(false)
    setSaved(false)
    try {
      await requireCurrentGradeAccess()
      const changedNotes = buildChangedNotes(notes, savedNotes)
      await examSaveGrade({
        assignmentId: rec.assignment_id,
        studentId: rec.student_id,
        action: 'grade',
        attemptNo: rec.attempt_no ?? 0,
        status: rec.status,
        score: num,
        feedback: feedback.trim(),
        notes: changedNotes,
      })
      setSaved(true)
      window.dispatchEvent(new Event(SUBMISSIONS_CHANGED))
      onChanged()
    } catch (err) {
      if (err?.code === 'P5035') setStaleAttempt(true)
      setError(examErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  // Cho học sinh nộp lại: lưu nhận xét + lời phê từng câu (học sinh vẫn thấy khi sửa bài), xóa ảnh cũ, đưa về trạng thái chưa nộp.
  // Dùng hộp thoại của app: window.confirm bị chặn trong app cài trên điện thoại nên trước đây bấm không có tác dụng.
  async function reopen() {
    if (!canGrade) return setError(gradeAccessNote(access, true))
    if (!allowReopen) return setError('Quản trị viên chỉ được ghi điểm và nhận xét.')
    const afterClose = () => closesAt && Date.now() >= Date.parse(closesAt)
    const ok = await askConfirm({
      title: `Cho ${rec.student?.full_name || 'học sinh'} nộp lại?`,
      message:
        'Điểm hiện tại sẽ bị xóa. Câu trả lời đã gõ hoặc chọn được giữ để học sinh sửa. Ảnh cũ được gỡ khỏi bài nộp. Lần nộp tới sẽ thành bài chính thức.'
        + (closesAt ? ' Nhận xét chung được cất tới giờ công bố.' : '')
        + (afterClose() ? ' Bài đã qua giờ đóng chung. Hãy kiểm tra hạn của em ở bảng Gia hạn sau khi mở lại.' : ''),
      confirmText: 'Cho nộp lại',
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    setStaleAttempt(false)
    try {
      await requireCurrentGradeAccess()
      const changedNotes = buildChangedNotes(notes, savedNotes)
      await examSaveGrade({
        assignmentId: rec.assignment_id,
        studentId: rec.student_id,
        action: 'reopen',
        attemptNo: rec.attempt_no ?? 0,
        status: rec.status,
        score: null,
        feedback: feedback.trim(),
        notes: changedNotes,
      })
      await removeSubmissionFiles(rec.submission_path)
      notifyDone({ title: 'Đã mở lại bài', say: afterClose()
        ? 'Bài đã qua giờ đóng chung. Hãy kiểm tra hạn của em ở bảng Gia hạn và gia hạn nếu cần.'
        : 'Học sinh đã có thể sửa và nộp lại bài rồi ✍️' })
      window.dispatchEvent(new Event(SUBMISSIONS_CHANGED))
      onChanged()
    } catch (err) {
      if (err?.code === 'P5035') setStaleAttempt(true)
      setError(examErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="card" onSubmit={saveGrade}>
      <div className="row row-between" style={{ marginBottom: '0.5rem' }}>
        <strong>{rec.student ? <Link to={`/teacher/students/${rec.student_id}`} className="student-link">{studentLabel(rec.student)}</Link> : studentLabel(rec.student)}</strong>
        <StatusBadge status={rec.status} />
      </div>
      {!canGrade && <p className="muted small">{gradeAccessNote(access, true)}</p>}
      {rec.submitted_at && (
        <p className="muted small" style={{ margin: '0 0 0.5rem' }}>
          Nộp lúc {formatDateTime(rec.submitted_at)}
          {limit && used !== null && (
            <>
              {' · '}
              <Icon name="clock" /> Làm trong {minutesUsed(rec.started_at, rec.submitted_at, limit)}/{limit} phút
              {used > limit + 1 && <span className="badge badge-warn" style={{ marginLeft: '0.4rem' }}>Quá giờ {used - limit} phút</span>}
            </>
          )}
        </p>
      )}
      {rec.status === 'checked' && (
        <p className="small" style={{ margin: '0 0 0.5rem' }}>
          Điểm hiện tại: <strong>{formatScore(rec.score)}</strong>
        </p>
      )}

      {rec.status !== 'todo' && exam && exam.parts.length > 0 && (
        <div className="exam-mini">
          <span>
            Máy chấm (THPT): <strong>{viNum(suggested)}</strong>/10
          </span>
          {exam.parts.map((p) => (
            <span key={p.part.kind} className="badge">
              Phần {p.part.roman}: {viNum(p.got)}/{viNum(p.max)}
            </span>
          ))}
        </div>
      )}
      {rec.status !== 'todo' && !exam && sum.autoTotal > 0 && (
        <p className="small" style={{ margin: '0 0 0.5rem' }}>
          Máy chấm: <strong>{sum.correct}/{sum.autoTotal}</strong> câu trắc nghiệm / điền khuyết đúng
        </p>
      )}
      {retries.length > 0 && (
        <p className="retry-line" style={{ margin: '0 0 0.5rem' }} title="Học sinh tự làm lại để luyện, không tính vào điểm chính thức">
          ↻ Tự làm lại: {retries.map((r) => `lần ${r.attempt_no} ${retryScore(r, isExam)}`).join(' · ')}
        </p>
      )}

      <div className="row" style={{ marginBottom: '0.75rem' }}>
        {(answeredCount > 0 || rec.status !== 'todo') && (
          <button type="button" className="btn btn-small" onClick={() => setShowSheet((s) => !s)}>
            <Icon name="eye" />
            {showSheet ? 'Ẩn bài làm' : `Xem bài làm & đáp án (${answeredCount}/${exercises.length} câu)`}
          </button>
        )}
        {rec.submission_path && (
          <button type="button" className="btn btn-small" onClick={toggleImages} disabled={imgLoading}>
            <Icon name="image" />
            {imgLoading ? 'Đang tải ảnh...' : images ? 'Ẩn ảnh' : 'Xem ảnh nộp kèm'}
          </button>
        )}
      </div>
      {showSheet && (
        <AnswerSheet
          exercises={exercises}
          answers={answers}
          studentId={rec.student_id}
          isExam={isExam}
          submitted={rec.status !== 'todo'}
          notes={notes}
          onNote={canGrade ? setNote : undefined}
        />
      )}
      {images && (
        <div style={{ marginBottom: '0.75rem' }}>
          <ImageGallery images={images} />
        </div>
      )}

      <div className="grid-2">
        <label className="field">
          <span>Điểm (thang 10)</span>
          <input type="number" inputMode="decimal" step="0.01" min="0" max="10" value={score} readOnly={!canGrade} onChange={(e) => setScore(e.target.value)} />
        </label>
        {canGrade && rec.status !== 'todo' && suggested !== null && (exam ? exam.parts.length > 0 : sum.autoTotal > 0) && (
          <div className="field" style={{ justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-small"
              title={exam ? 'Tổng điểm theo thang THPT của phần trắc nghiệm, đúng/sai, trả lời ngắn' : 'Tổng điểm máy chấm (câu đúng/sai tính theo từng ý), chưa gồm câu tự luận'}
              onClick={() => setScore(String(suggested))}
            >
              <Icon name="zap" />
              Dùng điểm máy chấm ({viNum(suggested)})
            </button>
          </div>
        )}
      </div>
      {latestHeld && (
        <div className="alert alert-info" style={{ marginBottom: '0.75rem' }}>
          <div className="box-label">Nhận xét lượt trước{answersOpen === false && ' (đang giữ tới giờ công bố)'}</div>
          <p style={{ whiteSpace: 'pre-wrap', margin: '0.25rem 0 0' }}>{latestHeld.feedback}</p>
        </div>
      )}
      <label className="field">
        <span>Nhận xét</span>
        <textarea rows={3} value={feedback} readOnly={!canGrade} onChange={(e) => setFeedback(e.target.value)} style={{ fontFamily: 'inherit' }} />
      </label>

      <ErrorBox message={error}>
        {staleAttempt && (
          <button type="button" className="btn btn-small exam-alert-action" onClick={onChanged}>
            <Icon name="refresh" />
            Tải lại trang chấm
          </button>
        )}
      </ErrorBox>
      {saved && <div className="alert alert-ok">Đã lưu điểm, nhận xét và lời phê từng câu.</div>}
      {rec.status === 'todo' && Object.keys(answers).length > 0 && (
        <p className="muted small">↻ Đã mở lại cho học sinh nộp lại, đang chờ học sinh sửa bài.</p>
      )}

      <div className="row">
        <button type="submit" className="btn btn-primary" disabled={busy || !canGrade}>
          <Icon name="save" />
          {busy ? 'Đang lưu...' : rec.status === 'checked' ? 'Cập nhật chấm' : 'Lưu chấm'}
        </button>
        {canGrade && allowReopen && rec.status !== 'todo' && (
          <button type="button" className="btn btn-ghost" onClick={reopen} disabled={busy}>
            <Icon name="refresh" />
            Cho nộp lại
          </button>
        )}
      </div>
    </form>
  )
}
