import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { formatDate, formatDateTime, formatScore } from '../../lib/format.js'
import { loadSubmissionImages } from '../../lib/submissions.js'
import { autoSummary } from '../../lib/assignments.js'
import { shuffleExercises } from '../../lib/shuffle.js'
import { clockText, groupExercises, hasCurrentAnswerContent, minutesUsed, questionLabels } from '../../lib/exam.js'
import { loadMarks } from '../../lib/marks.js'
import { loadMyReports } from '../../lib/reports.js'
import { loadRetries, MAX_RETRIES, retryScore } from '../../lib/retries.js'
import { errMsg } from '../../lib/errors.js'
import Icon from '../../components/Icon.jsx'
import { useAuth } from '../../contexts/AuthContext.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Markdown from '../../components/Markdown.jsx'
import ImageGallery from '../../components/ImageGallery.jsx'
import ExerciseBody, { isAnswered, KIND_LABEL } from '../../components/ExerciseBody.jsx'
import { askConfirm, notifyDone } from '../../lib/dialog.js'
import { UNLOCK_PRAISE, useStudyLock } from '../../lib/studyLock.js'
import { setStudyChapter, useStudyChapterId } from '../../lib/studyNow.js'
import { DueBadge, StatusBadge, TypeBadge } from '../../components/Badges.jsx'
import { PartHeading } from '../../components/ExamParts.jsx'
import SubmitPanel from './SubmitPanel.jsx'
import { CauThem, TaiLieu, TienDoBai, useNarrow } from './LamBai.jsx'
import { scrollToY } from '../../lib/scroller.js'
import ResultProgress from '../../components/ResultProgress.jsx'
import { loadAnswerNotes, NOTE_LABEL } from '../../lib/answerNotes.js'
import { blankMatches, countResults, questionResult } from '../../lib/questionResult.js'
import { loadMyQuestionScores } from '../../lib/questionScores.js'
import ListLink from '../../components/ListLink.jsx'
import { todoUrl } from '../../components/StudentNav.jsx'
// Bản nháp câu trả lời (trên máy + máy chủ); trang Bài cần làm đọc lại để hiện "Đang làm dở"
import { useDraftSync } from '../../lib/useDraftSync.js'
import { EXAM_STATE_LABEL, examErrorMessage, examStateLabel, formatTimeVN, isMissingExamRpc, myExamStatus, myHeldRecipients, mySubmissionAnswers, readHeldFeedback } from '../../lib/examApi.js'

/**
 * Đồng hồ đếm lùi đơn điệu: dùng performance.now() kể từ mốc giờ máy chủ (now) tới hạn (deadline),
 * miễn nhiễm với việc đổi giờ hệ điều hành giữa buổi (Codex 10A Cao #4).
 * @param {{ serverNow: string | number | Date, deadline: string | number | Date, perfNow?: () => number }} params
 */
// eslint-disable-next-line react-refresh/only-export-components
export function createMonotonicClock({ serverNow, deadline, perfNow = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) }) {
  const serverMs = new Date(serverNow).getTime()
  const deadlineMs = new Date(deadline).getTime()
  const anchorPerf = perfNow()
  const initialRemainingMs = deadlineMs - serverMs
  return {
    deadlineMs,
    serverMs,
    remainingSeconds() {
      const elapsedMs = Math.max(0, perfNow() - anchorPerf)
      return (initialRemainingMs - elapsedMs) / 1000
    },
  }
}

// Hỏi lại trạng thái bài trên máy chủ tối đa 1 lần mỗi 15 giây khi tab lấy lại tiêu điểm
// eslint-disable-next-line react-refresh/only-export-components
export const STATUS_REFRESH_MS = 15_000

/**
 * Bộ kiểm tra bài đã nộp ở nơi khác chưa: giới hạn tần suất (15 giây) cho lần hỏi thụ động
 * khi tab quay lại tiêu điểm, cho phép `force: true` trước khi "Dùng ở tab này", và gộp các lời gọi chồng nhau.
 * @param {() => Promise<boolean>} fetchIsSubmitted
 * @param {() => void} onDetected
 * @param {{ now?: () => number, cooldownMs?: number }} [opts]
 */
// eslint-disable-next-line react-refresh/only-export-components
export function createStatusRefresh(fetchIsSubmitted, onDetected, opts = {}) {
  const now = opts.now || Date.now
  const cooldownMs = opts.cooldownMs ?? STATUS_REFRESH_MS
  let lastAt = -Infinity
  /** @type {Promise<boolean> | null} */
  let pending = null

  /** @param {{ force?: boolean }} [options] */
  function check({ force = false } = {}) {
    if (pending) return pending
    const t = now()
    if (!force && t - lastAt < cooldownMs) return Promise.resolve(false)
    lastAt = t
    const run = Promise.resolve()
      .then(fetchIsSubmitted)
      .then((done) => {
        if (done) onDetected()
        return !!done
      })
      .catch(() => false)
      .finally(() => {
        if (pending === run) pending = null
      })
    pending = run
    return run
  }

  return { check }
}

// Dùng chung cùng truy vấn trạng thái bài cho lần tải đầu và kiểm tra lại khi quay lại tab / trước "Dùng ở tab này"
function loadRecipientStatus(assignmentId, studentId) {
  return supabase
    .from('assignment_recipients')
    .select('*')
    .eq('assignment_id', assignmentId)
    .eq('student_id', studentId)
    .maybeSingle()
    .then(unwrap)
}

// Bài giảng được giao riêng, có thể không giao cho em: chỉ hiện link khi mở được. Lỗi mạng thì giữ link.
// eslint-disable-next-line react-refresh/only-export-components
export async function readableLesson(lessonId) {
  try {
    if (unwrap(await supabase.from('lessons').select('id').eq('id', lessonId).maybeSingle())) return lessonId
    return unwrap(await supabase.rpc('my_item_version', { p_kind: 'lesson', p_id: lessonId }))
  } catch {
    return lessonId
  }
}

function LessonLink({ lessonId }) {
  const { data } = useAsync(() => readableLesson(lessonId), [lessonId])
  if (!data) return null
  return (
    <p className="small" style={{ marginBottom: 0 }}>
      <Link to={`/student/lessons/${data}`}>📘 Xem bài giảng liên quan</Link>
    </p>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function SubmittedElsewhereNotice({ visible, message = 'Bài này đã được nộp ở tab hoặc thiết bị khác.' }) {
  if (!visible) return null
  return (
    <div className="alert alert-info" role="status">
      <Icon name="check" /> {message}
    </div>
  )
}

export default function StudentAssignment() {
  const { id } = useParams()
  const { profile } = useAuth()
  // Đang làm lại bài đã nộp (không đổi điểm chính thức)
  const [retrying, setRetrying] = useState(false)
  // Lần đang xem ở phần kết quả: 0 = lần nộp chính thức, n = lần làm lại thứ n
  const [view, setView] = useState(0)
  // Dòng báo khi tab cũ tự chuyển sang màn kết quả vì bài vừa được nộp ở tab / thiết bị khác
  const [elsewhereNote, setElsewhereNote] = useState('')
  const prevIdRef = useRef(id)
  const mountedRef = useRef(true)

  const { data, loading, error, reload } = useAsync(async () => {
    // Lượt 1: mọi thứ chỉ cần id bài (chạy song song)
    const [initialRec, assignment, exam] = await Promise.all([
      loadRecipientStatus(id, profile.id),
      supabase.from('assignments').select('*').eq('id', id).maybeSingle().then(unwrap),
      myExamStatus(id).then((status) => ({ status, error: null }), (error) => ({ status: null, error })),
    ])
    // P5040 có thể là liên kết tới bản cũ; luồng tìm bản được giao ở dưới xử lý trường hợp đó.
    if (exam.error && !isMissingExamRpc(exam.error) && (initialRec || exam.error.code !== 'P5040')) throw exam.error
    const examStatus = exam.status ?? null
    const prePublishCommon = Boolean(examStatus?.common && !examStatus.answers_open)
    // my_exam_status có thể vừa chốt bài trong lúc truy vấn song song vẫn đọc dòng todo.
    const visibleRec = prePublishCommon && examStatus.submitted_at && initialRec?.status === 'todo'
      ? await loadRecipientStatus(id, profile.id) : initialRec
    // Chấm trước giờ công bố: RLS giấu dòng thật, máy chủ trả dòng thay thế như bài chưa chấm
    const heldRec = !visibleRec && prePublishCommon ? (await myHeldRecipients()).find((row) => row.assignment_id === id) : null
    const rec = visibleRec ?? heldRec
    const loadExercises = () => {
      const query = supabase.from('exercises').select('id, sort_order, kind, question_md, options')
        .eq('assignment_id', id).order('sort_order')
      return (assignment?.shuffle ? query.order('id') : query).then(unwrap)
    }
    if (!rec) {
      // Máy chủ chưa dán SQL SUA-2312: không có dòng thay thế, my_exam_status vẫn trả mốc giờ công bố
      if (prePublishCommon) {
        const [exercises, myAnswers] = await Promise.all([loadExercises(), mySubmissionAnswers(id)])
        const answers = Object.fromEntries(myAnswers.map((row) => [row.exercise_id, row]))
        return { hiddenUntilPublish: true, assignment, examStatus, exercises, answers }
      }
      // Giáo viên vừa chuyển em sang bản mới của bài (2.4): mở bản em đang có
      const moved = unwrap(await supabase.rpc('my_item_version', { p_kind: 'assignment', p_id: id }))
      if (moved && moved !== id) return { moved }
      throw new Error('Không tìm thấy bài tập, hoặc bài này không được giao cho bạn.')
    }
    if (!assignment) {
      const moved = unwrap(await supabase.rpc('my_item_version', { p_kind: 'assignment', p_id: id }))
      if (moved && moved !== id) return { moved }
      throw new Error('Không tìm thấy bài tập, hoặc bài này không được giao cho bạn.')
    }

    const submitted = rec.status !== 'todo'
    const loadHeld = () => examStatus?.common && examStatus.answers_open
      ? readHeldFeedback(id, profile.id).then((rows) => rows[0]?.feedback)
      : undefined
    if (!submitted && !rec.started_at && (assignment.time_limit_minutes || assignment.opens_at || examStatus?.common)) {
      const [result, heldFeedback] = await Promise.all([
        supabase.rpc('assignment_question_count', { p_assignment_id: id }), loadHeld(),
      ])
      // Cho phép phát hành giao diện trước SQL. Chỉ đọc số dòng từ schema cũ.
      if (result.error?.code === 'PGRST202') {
        const old = await supabase.from('exercises').select('id', { count: 'exact', head: true }).eq('assignment_id', id)
        unwrap(old)
        return { rec, assignment, examStatus, heldFeedback, waiting: true, count: old.count }
      }
      const count = unwrap(result)
      return { rec, assignment, examStatus, heldFeedback, waiting: true, count }
    }

    const [exercises, rawAnswers, notes] = await Promise.all([
      loadExercises(),
      supabase.from('submission_answers').select('exercise_id, answer, is_correct, points')
        .eq('assignment_id', id).eq('student_id', profile.id).then(unwrap),
      heldRec ? {} : loadAnswerNotes(id, profile.id), // có lời phê là em biết đã chấm
    ])
    const myAnswers = rawAnswers.length || !prePublishCommon
      ? rawAnswers
      : (await mySubmissionAnswers(id).catch(() => [])).map((row) => ({ exercise_id: row.exercise_id, answer: row.answer, is_correct: null, points: null }))

    // Chỉ hỏi đáp án khi đã nộp và đã mở đáp án. (Dù có hỏi trước, RLS cũng trả về rỗng.)
    const ids = exercises.map((e) => e.id)
    const [keyRows, images, reports, marks, retries, heldFeedback, questionScores] = await Promise.all([
      submitted && !prePublishCommon && ids.length
        ? supabase.from('answer_keys').select('exercise_id, answer_md, method_md, correct').in('exercise_id', ids).then(unwrap)
        : [],
      // null = chưa đọc được danh sách ảnh: điểm và đáp án vẫn phải xem được
      submitted ? loadSubmissionImages(rec.submission_path).catch(() => null) : [],
      loadMyReports(ids, profile.id),
      loadMarks(ids, profile.id),
      submitted && !prePublishCommon ? loadRetries({ assignment_id: id, student_id: profile.id }) : [],
      loadHeld(),
      prePublishCommon ? null : loadMyQuestionScores(rec, exercises, !!assignment.is_exam),
    ])
    const keys = Object.fromEntries(keyRows.map((k) => [k.exercise_id, k]))
    const answers = Object.fromEntries(myAnswers.map((a) => [a.exercise_id, a]))
    const retryNo = Math.max(rec.retry_retired_through ?? 0, retries.at(-1)?.attempt_no ?? 0) + 1
    return { rec, assignment, examStatus, heldFeedback, exercises: exercises.map((e) => ({ ...e, kind: e.kind || 'essay' })), keys, images, answers, reports, marks, retries, retryNo, notes: notes[profile.id] || {}, questionScores }
  }, [id, profile.id])

  const hasRecord = Boolean(data && !data.moved && data.rec)
  const isSubmitted = hasRecord && data.rec.status !== 'todo'
  const watchingStatus = hasRecord && (!isSubmitted || retrying)
  const examStatus = data?.examStatus
  const retryNoLive = data?.retryNo ?? 1
  const attemptScope = `${id}:${profile.id}:${retrying ? `retry:${retryNoLive}` : 'official'}`
  const checkCtxRef = useRef({
    id,
    studentId: profile.id,
    retrying,
    retryNo: retryNoLive,
    reload,
    detectedRetryView: 0,
    commonExam: false,
  })
  checkCtxRef.current.id = id
  checkCtxRef.current.studentId = profile.id
  checkCtxRef.current.retrying = retrying
  checkCtxRef.current.retryNo = retryNoLive
  checkCtxRef.current.reload = reload
  checkCtxRef.current.commonExam = Boolean(examStatus?.common)

  const watcherSlotRef = useRef(/** @type {{ scope: string, watcher: ReturnType<typeof createStatusRefresh> } | null} */ (null))
  if (!watcherSlotRef.current || watcherSlotRef.current.scope !== attemptScope) {
    const watcher = createStatusRefresh(
      async () => {
        const ctx = checkCtxRef.current
        if (ctx.retrying) {
          const freshRetries = await loadRetries({ assignment_id: ctx.id, student_id: ctx.studentId })
          const hit = freshRetries.find((r) => r.attempt_no >= ctx.retryNo)
          if (hit) {
            ctx.detectedRetryView = hit.attempt_no
            return true
          }
          return false
        }
        const freshRec = await loadRecipientStatus(ctx.id, ctx.studentId)
        if (freshRec) return freshRec.status !== 'todo'
        if (!ctx.commonExam) return false
        // Bài trắng đã nộp hoặc bài chấm sớm có thể bị RLS ẩn trước giờ công bố.
        const status = await myExamStatus(ctx.id)
        return ['submitted', 'blank_submitted', 'timeout', 'blank_timeout'].includes(status?.state)
      },
      () => {
        if (!mountedRef.current) return
        const ctx = checkCtxRef.current
        setElsewhereNote('Bài này đã được nộp ở tab hoặc thiết bị khác.')
        if (ctx.retrying) {
          setRetrying(false)
          setView(ctx.detectedRetryView || ctx.retryNo)
        }
        if (typeof document !== 'undefined' && document.documentElement) {
          try {
            scrollToY(0, 'smooth')
          } catch {
            // Bỏ qua trong môi trường không hỗ trợ cuộn
          }
        }
        ctx.reload?.()
      }
    )
    watcherSlotRef.current = { scope: attemptScope, watcher }
  }
  const statusWatcher = watcherSlotRef.current.watcher

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (prevIdRef.current !== id) {
      prevIdRef.current = id
      setElsewhereNote('')
      setRetrying(false)
      setView(0)
    }
  }, [id])

  useEffect(() => {
    if (!watchingStatus) return
    const onFocus = () => {
      statusWatcher.check()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') statusWatcher.check()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [watchingStatus, statusWatcher])

  useEffect(() => {
    if (!examStatus?.common || examStatus.answers_open || !examStatus.answers_publish_at) return
    const delay = Date.parse(examStatus.answers_publish_at) - Date.parse(examStatus.now)
    if (!Number.isFinite(delay)) return
    const timer = setTimeout(reload, Math.min(2_147_483_647, Math.max(1000, delay + 1000)))
    return () => clearTimeout(timer)
  }, [examStatus, reload])

  if (loading && !data) return <Loading />
  if (error)
    return (
      <div>
        <ErrorBox message={error} onRetry={reload} />
        <ListLink to={todoUrl()}>← Về danh sách bài</ListLink>
      </div>
    )
  if (data.moved) return <Navigate to={`/student/assignments/${data.moved}`} replace />
  const examState = examStatus?.state
  const examLabel = examStatus?.common && examState && (examState === 'blank_submitted' || !Object.hasOwn(EXAM_STATE_LABEL, examState))
    ? examStateLabel(examState) : null
  if (data.hiddenUntilPublish) {
    return (
      <div>
        <ListLink to="/student/results" className="small">
          ← Quay lại
        </ListLink>
        <div className="card" style={{ marginTop: '0.5rem' }}>
          <h1>{data.assignment?.title || 'Bài kiểm tra chung'}</h1>
          {examLabel && <span className="badge">{examLabel}</span>}
          <PendingExamReceipt exercises={data.exercises} answers={data.answers} publishAt={examStatus.answers_publish_at} submittedAt={examStatus.submitted_at} />
          {data.assignment?.shuffle && <ShuffleReviewNote />}
        </div>
        <SubmittedElsewhereNotice visible={!!elsewhereNote} message={elsewhereNote} />
      </div>
    )
  }

  const { rec, assignment: a } = data
  const submitted = rec.status !== 'todo'
  const { retryNo } = data
  // Đang làm bài: thanh trên, nút Quay lại, tên bài do AnswerView vẽ (chế độ tập trung)
  const doing = !data.waiting && (!submitted || retrying)
  const meta = (
    <div className="row">
      {a.is_exam && <span className="badge badge-new">Đề thi</span>}
      <TypeBadge type={a.type} />
      {submitted && examLabel ? <span className="badge">{examLabel}</span> : <StatusBadge status={rec.status} />}
      {submitted && retrying && <span className="badge badge-warn">Đang làm lại lần {retryNo}</span>}
      {!examStatus?.common && <>
        {!submitted && <DueBadge date={a.due_date} />}
        <span className="muted small">Hạn: {formatDate(a.due_date)}</span>
      </>}
    </div>
  )

  return (
    <div className={doing ? undefined : 'hs-bai'}>
      {!doing && (
        <>
          <div className="xem-dau">
            <ListLink to={submitted ? '/student/results' : todoUrl()} className="lam-ve"><Icon name="left" size={18} /><span>Quay lại</span></ListLink>
            <div className="lam-ten">
              <h1>{a.title}</h1>
              <div className="xem-tin">
                {meta}
                {a.lesson_id && <LessonLink key={a.lesson_id} lessonId={a.lesson_id} />}
              </div>
            </div>
          </div>
        </>
      )}

      {a.superseded_at && (
        <div className="alert alert-info" role="status">
          Giáo viên vừa cập nhật bài này lên bản mới. Em đang {submitted ? 'xem' : 'làm'} bản cũ (bản {a.version}), nên {submitted ? 'bài đã được chấm' : 'bài sẽ được chấm'} theo đáp án của bản này.
        </div>
      )}

      {data.examStatus?.state === 'closing' && (
        <div className="alert alert-info" role="status">
          Máy chủ đang chốt bài của em. Em đợi một chút rồi tải lại trang.{' '}
          <button type="button" className="btn btn-small exam-alert-action" onClick={reload}>
            Tải lại
          </button>
        </div>
      )}

      {data.heldFeedback && !retrying && !view && (
        <div className="alert alert-info">
          <div className="box-label">Nhận xét lượt trước</div>
          <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{data.heldFeedback}</p>
        </div>
      )}

      {data.waiting ? (
        <StartGate key={a.id} assignment={a} count={data.count} examStatus={data.examStatus} onStart={reload} />
      ) : submitted && retrying ? (
        <>
          <div className="alert alert-info">
            Bạn đang <strong>làm lại lần {retryNo}/{MAX_RETRIES}</strong>. Kết quả lần này chỉ để luyện, không thay điểm chính thức (lần nộp đầu).{' '}
            <button type="button" className="btn btn-small btn-ghost" onClick={() => setRetrying(false)}>
              Thôi, không làm lại
            </button>
          </div>
          <AnswerView
            key={`${a.id}:retry:${retryNo}`}
            data={data}
            studentId={profile.id}
            attempt={retryNo}
            retry
            meta={meta}
            back="/student/results"
            onCheckSubmitted={() => statusWatcher.check({ force: true })}
            onSubmitted={(row) => {
              setElsewhereNote('')
              setRetrying(false)
              setView(row?.attempt_no || 0)
              reload()
            }}
          />
        </>
      ) : submitted ? (
        <>
          <SubmittedElsewhereNotice visible={!!elsewhereNote} message={elsewhereNote} />
          <ReviewView
            data={data}
            studentId={profile.id}
            view={view}
            setView={setView}
            onRetry={() => {
              setElsewhereNote('')
              setRetrying(true)
              scrollToY(0, 'smooth')
            }}
          />
        </>
      ) : (
        <AnswerView
          key={`${a.id}:official:${rec.attempt_no}`}
          data={data}
          studentId={profile.id}
          attempt={(rec.attempt_no ?? 0) + 1}
          meta={meta}
          back={todoUrl()}
          onCheckSubmitted={() => statusWatcher.check({ force: true })}
          onSubmitted={() => {
            setElsewhereNote('')
            reload()
          }}
        />
      )}
    </div>
  )
}

// Đang làm bài: chọn / gõ câu trả lời rồi nộp.
// Đề thi: chia Phần I / II / III, đánh số lại trong từng phần, có phiếu trả lời để nhảy nhanh.
// Đồng hồ làm đề: giờ bắt đầu / hạn cứng do máy chủ ghi; dùng đồng hồ đơn điệu performance.now()
// từ mốc now máy chủ nên chỉnh giờ hệ điều hành giữa buổi không làm tự nộp sớm hay bỏ lỡ hạn nộp (Codex 10A #4).
async function requestCommonExamClock(assignmentId) {
  // Chừa thời gian gửi bài trong 60 giây ân hạn khi mạng chậm.
  const st = await myExamStatus(assignmentId, undefined, AbortSignal.timeout(5000))
  return st?.now && st?.deadline ? createMonotonicClock({ serverNow: st.now, deadline: st.deadline }) : null
}

// eslint-disable-next-line react-refresh/only-export-components
export function useExamClock(assignmentId, initialStarted, limitMinutes, examStatus = null) {
  const isCommon = Boolean(examStatus?.common && examStatus?.deadline)
  const hasTimed = Boolean(limitMinutes || isCommon)
  const [mono, setMono] = useState(() =>
    isCommon && examStatus?.now && examStatus?.deadline
      ? createMonotonicClock({ serverNow: examStatus.now, deadline: examStatus.deadline })
      : null
  )
  const [, setTick] = useState(0)
  const [verifiedDeadline, setVerifiedDeadline] = useState(null)
  function acceptClock(next) {
    if (next) setMono((current) => !current || next.serverMs >= current.serverMs ? next : current)
  }

  async function syncServerClock() {
    if (isCommon) {
      acceptClock(await requestCommonExamClock(assignmentId))
      return
    }
    const r = unwrap(await supabase.rpc('start_assignment', { p_assignment_id: assignmentId }))
    if (r?.now && r?.started_at && limitMinutes) {
      const deadlineMs = new Date(r.started_at).getTime() + limitMinutes * 60000
      setMono(createMonotonicClock({ serverNow: r.now, deadline: deadlineMs }))
    }
  }

  // Đồng bộ mốc giờ máy chủ khi mở bài, có mạng lại hoặc quay lại foreground (tránh lệch khi máy ngủ / có gia hạn)
  useEffect(() => {
    if (!hasTimed || (!initialStarted && !isCommon)) return
    const sync = () => syncServerClock().catch(() => {})
    sync()
    const onVisible = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') sync()
    }
    window.addEventListener('online', sync)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', onVisible)
    const poll = isCommon ? setInterval(onVisible, 45_000) : null
    return () => {
      if (poll !== null) clearInterval(poll)
      window.removeEventListener('online', sync)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, isCommon])

  // Chưa có đồng hồ (lần đồng bộ đầu lỗi) thì hỏi lại mỗi 5 giây, kẻo hết giờ mà không tự nộp
  const noClock = hasTimed && Boolean(initialStarted || isCommon) && !mono
  useEffect(() => {
    if (!noClock) return
    const t = setInterval(() => syncServerClock().catch(() => {}), 5000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignmentId, noClock])

  const ticking = hasTimed && Boolean(mono)
  useEffect(() => {
    if (!ticking) return
    const t = setInterval(() => setTick((n) => n + 1), 1000)
    return () => clearInterval(t)
  }, [ticking])

  const remaining = hasTimed && mono ? mono.remainingSeconds() : null
  const timeUp = remaining !== null && remaining <= 0
  const expiredDeadline = isCommon && timeUp ? mono.deadlineMs : null
  useEffect(() => {
    if (expiredDeadline === null || verifiedDeadline === expiredDeadline) return
    let active = true
    requestCommonExamClock(assignmentId).then((next) => {
      if (!active) return
      acceptClock(next)
      if (!next || next.remainingSeconds() <= 0) setVerifiedDeadline(next?.deadlineMs ?? expiredDeadline)
    }, () => {
      if (active) setVerifiedDeadline(expiredDeadline)
    })
    return () => { active = false }
  }, [assignmentId, expiredDeadline, verifiedDeadline])

  const verifyingDeadline = isCommon && timeUp && verifiedDeadline !== expiredDeadline
  return { timed: hasTimed, remaining, timeUp, deadline: isCommon ? mono?.deadlineMs : null, verifyingDeadline, autoSubmit: timeUp && !verifyingDeadline }
}

// retry: làm lại bài đã nộp (không tính giờ, không ảnh, bắt đầu từ bài trống, nộp qua submit_retry)
function AnswerView({ data, studentId, onSubmitted, onCheckSubmitted = null, attempt, retry = false, meta, back }) {
  // Đang làm bài: khóa chế độ ngắm vũ trụ, gấu ngồi đợi. Nộp xong (sang ReviewView) tự mở khóa
  useStudyLock()
  const { rec, assignment: a } = data
  const exercises = useMemo(() => {
    if (!a.shuffle || retry) return data.exercises
    const shuffled = shuffleExercises(data.exercises, a.id, studentId, !!a.is_exam)
    return groupExercises(shuffled, !!a.is_exam).flatMap(({ items }) => items.map(({ ex }) => ex))
  }, [a.id, a.is_exam, a.shuffle, data.exercises, studentId, retry])
  // Mở bài chưa nộp để làm = đang học chủ đề của bài này (lưu làm chủ đề đang học, lỗi thì bỏ qua)
  const studyId = useStudyChapterId()
  useEffect(() => {
    if (a.chapter_id) setStudyChapter(studentId, a.chapter_id, studyId).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.chapter_id, studentId])
  const isExam = !!a.is_exam
  const clock = useExamClock(a.id, rec.started_at, retry ? null : a.time_limit_minutes, retry ? null : data.examStatus)
  // Bắt đầu từ nháp của lượt này; không có thì từ câu trả lời lần trước (giáo viên cho nộp lại); làm lại thì bài trống
  // owner === false: bài đang mở ở tab khác, tab này chỉ xem (tabLock.js)
  const { session: draft, owner, takeOver } = useDraftSync({
    assignmentId: a.id, studentId, retry, attempt,
    fallback: retry ? {} : Object.fromEntries(Object.entries(data.answers).map(([exId, row]) => [exId, row.answer])),
  })
  const { answers, choices } = draft
  const readOnly = owner === false
  const lockPending = owner === null
  const asking = choices.length > 0
  // Đang tải ảnh / gửi bài: khóa ô để bài gửi đi đúng là bài đang hiện
  const [sending, setSending] = useState(false)
  const narrow = useNarrow()
  const [submitSlot, setSubmitSlot] = useState(null)
  const [savedAt, setSavedAt] = useState(0)
  // Kiểm tra trạng thái máy chủ trước khi cho phép "Dùng ở tab này" để không mở form trống nếu bài đã nộp ở tab khác
  const takingOverRef = useRef(false)
  const [takeOverState, setTakeOverState] = useState('')

  async function handleTakeOver() {
    if (takingOverRef.current) return
    takingOverRef.current = true
    setTakeOverState('checking')
    let submittedNow = false
    try {
      submittedNow = !!(await onCheckSubmitted?.())
      if (submittedNow) {
        setTakeOverState('submitted')
        return
      }
      takeOver()
    } finally {
      if (!submittedNow) {
        takingOverRef.current = false
        setTakeOverState('')
      }
    }
  }

  // Giáo viên "Cho nộp lại": đã có câu trả lời lần trước mà bài về trạng thái chưa nộp → hiện nhận xét + lời phê để sửa
  // attempt_no > 0: lần trước chỉ nộp ảnh thì không có dòng câu trả lời nào
  const reopened = !retry && (Object.keys(data.answers).length > 0 || rec.attempt_no > 0)

  // Nút xác nhận đỏ, focus mặc định vào "Xem lại": bấm Enter vội không xóa mất bản nào
  async function pick(index) {
    const lost = choices.filter((c, i) => i !== index && c.count)
    const many = lost.length > 1
    const lostStart = lost.find((c) => c.from === 'start')
    const lostDrafts = lost.filter((c) => c.from !== 'start')
    const dropText = lostStart
      ? [
          lostDrafts.length
            ? `${lostDrafts.length > 1 ? 'Các bản' : 'Bản'} còn lại (${lostDrafts.map((c) => `${c.count} câu`).join(', ')}) sẽ bị xóa và không lấy lại được.`
            : '',
          `${draftName(lostStart, reopened)} (${lostStart.count} câu): Bản này sẽ không còn trong form làm bài. Bài em đã nộp trên hệ thống vẫn còn.`,
        ].filter(Boolean).join(' ')
      : `${many ? 'Các bản' : 'Bản'} còn lại (${lost.map((c) => `${c.count} câu`).join(', ')}) sẽ bị xóa và không lấy lại được.`
    if (lost.length && !(await askConfirm({
      title: `Giữ bản ${choices[index].count} câu, xóa ${many ? 'các bản' : 'bản'} kia?`,
      say: `Em giữ: ${draftName(choices[index], reopened)}. ${dropText}`,
      message: 'Nếu chưa chắc, bấm "Xem lại" rồi xem các câu khác nhau giữa các bản.',
      confirmText: many ? 'Dùng bản này, xóa các bản kia' : 'Dùng bản này, xóa bản kia',
      cancelText: 'Xem lại',
      danger: true,
    }))) return
    draft.choose(index, choices)
    // Hết giờ: chọn xong đưa em tới nút nộp ngay (chờ trang vẽ lại để nút hết khóa)
    if (clock.timeUp) setTimeout(() => document.getElementById('submit-now')?.focus())
  }

  function showDraftChoice() {
    const box = document.getElementById('draft-choice')
    box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    box?.focus({ preventScroll: true })
  }
  // Máy chủ nhận bài thêm 60 giây sau khi hết giờ (AP_THU.sql submit_assignment)
  const grace = clock.timeUp ? Math.max(0, Math.ceil(60 + clock.remaining)) : 0

  const groups = groupExercises(exercises, isExam)
  const labels = questionLabels(exercises, isExam)
  const notes = reopened ? data.notes : {}
  const notedCount = Object.keys(notes).length

  return (
    <div className="hs-lam">
      <div className="lam-dau">
        <ListLink to={back} className="lam-ve"><Icon name="left" size={18} /><span>Quay lại</span></ListLink>
        <div className="lam-ten">
          <h1>{a.title}</h1>
          <small role="status">{draft.status || (savedAt ? `Đã lưu lúc ${new Date(savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : 'Bài tự lưu khi em làm')}</small>
        </div>
        {clock.timed && clock.remaining !== null && <TimerBar remaining={clock.remaining} total={a.time_limit_minutes ? a.time_limit_minutes * 60 : null} deadline={clock.deadline}
          essay={exercises.some((ex) => ex.kind === 'essay')} />}
        {!isExam && !data.examStatus?.common && (a.lesson_id || a.chapter_id) && (
          <TaiLieu assignment={a} studentId={studentId} lesson={a.lesson_id && <LessonLink key={a.lesson_id} lessonId={a.lesson_id} />} />
        )}
        {!narrow && <span className="lam-nop" ref={setSubmitSlot} />}
      </div>
      <div className="lam-meta">{meta}</div>
      {readOnly && (
        <div className="alert alert-warn" role="status">
          <Icon name="lock" /> <strong>Bài này đang mở ở tab khác.</strong> Bấm "Dùng ở tab này" nếu em muốn làm tiếp ở đây. Bài em đã làm không bị mất.{' '}
          <button
            type="button"
            className="btn btn-small exam-alert-action"
            disabled={!!takeOverState}
            onClick={handleTakeOver}
          >
            {takeOverState === 'submitted' ? 'Đang mở kết quả...' : takeOverState === 'checking' ? 'Đang kiểm tra...' : 'Dùng ở tab này'}
          </button>
        </div>
      )}
      {asking && !readOnly && (
        <DraftChoice choices={choices} exercises={exercises} labels={labels} timeUp={clock.timeUp} reopened={reopened} onPick={pick} />
      )}
      {reopened && (
        <div className="alert alert-info">
          ↻ <strong>Giáo viên đã cho bạn nộp lại bài này.</strong> Câu trả lời lần trước vẫn giữ nguyên, hãy sửa rồi bấm "Nộp bài". Ảnh lần trước không gửi lại, nếu có thì em chụp / chọn lại.
          {notedCount > 0 && ` Có ${notedCount} câu có lời phê "${NOTE_LABEL}" ngay dưới câu.`}
          {rec.feedback && (
            <div style={{ marginTop: '0.4rem' }}>
              <div className="box-label">Nhận xét của giáo viên</div>
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{rec.feedback}</p>
            </div>
          )}
        </div>
      )}
      {clock.timed && clock.remaining === null && <p className="muted small" role="status">Đang kiểm tra đồng hồ máy chủ. Em có thể tiếp tục làm bài.</p>}
      {clock.verifyingDeadline ? (
        <p className="muted small" role="status">Đang kiểm tra lại hạn làm bài.</p>
      ) : clock.timeUp && (
        <div className="alert alert-warn">
          <strong>Hết giờ làm bài.</strong> {timeUpText(asking, grace, sending)}
        </div>
      )}
      {isExam && (
        <div className="alert alert-info">
          <strong>Đề thi chấm theo thang điểm THPT.</strong> Phần I: 0,25 điểm/câu · Phần II: mỗi câu 4 ý, đúng 1 ý 0,1 – 2 ý 0,25 – 3 ý 0,5 – cả 4 ý 1 điểm ·
          Phần III: 0,25 điểm/câu.
        </div>
      )}
      <div className="lam-luoi">
      <div className="lam-cot">
      <fieldset className="exam-fieldset" disabled={clock.timeUp || asking || sending || readOnly || lockPending}>
        <legend className="sr-only">Đề bài</legend>
        {exercises.length === 0 && <p className="muted">Bài này chưa có câu hỏi.</p>}
        {groups.map((g) => (
          <Fragment key={g.part?.kind || 'all'}>
            {isExam && <PartHeading part={g.part} count={g.items.length} />}
            {g.items.map(({ ex, no }) => (
              <div key={ex.id} className="question" id={`q-${ex.id}`}>
                <div className="question-label">
                  Câu {no} {!isExam && <span className="badge">{KIND_LABEL[ex.kind]}</span>}
                  <CauThem data={data} exerciseId={ex.id} studentId={studentId} no={no} />
                </div>
                <ExerciseBody
                  ex={ex}
                  mode="answer"
                  name={`q-${ex.id}`}
                  photoHint={!retry}
                  value={answers[ex.id]}
                  onChange={(v) => {
                    draft.edit({ ...answers, [ex.id]: v })
                    setSavedAt(Date.now())
                  }}
                />
                <TeacherNote note={notes[ex.id]} />
              </div>
            ))}
          </Fragment>
        ))}
      </fieldset>
      <SubmitPanel
        slot={submitSlot}
        assignmentId={a.id}
        studentId={studentId}
        attempt={attempt}
        exercises={exercises}
        answers={answers}
        labels={labels}
        autoSubmit={clock.autoSubmit}
        commonExam={Boolean(data.examStatus?.common)}
        verifyingDeadline={clock.verifyingDeadline}
        draftPending={asking}
        readOnly={readOnly}
        lockPending={lockPending}
        sendDraft={draft.submit}
        onBusy={setSending}
        onShowDraft={showDraftChoice}
        onTakeOver={handleTakeOver}
        takeOverBusy={!!takeOverState}
        startGated={a.time_limit_minutes != null || a.opens_at != null}
        retry={retry}
        onSubmitted={(row, payload) => {
          draft.submitted(payload)
          scrollToY(0, 'smooth')
          notifyDone({
            title: retry ? 'Nộp lần làm lại thành công!' : 'Nộp bài thành công!',
            say: retry ? 'So với lần đầu xem tiến bộ chưa nào 🚀' : UNLOCK_PRAISE,
            confetti: true,
          })
          onSubmitted(row)
        }}
      />
      </div>
      <TienDoBai groups={groups} answers={answers} narrow={narrow} slotRef={setSubmitSlot} timed={clock.timed} />
      </div>
    </div>
  )
}

// Lời báo hết giờ: không bao giờ để học sinh tưởng đã nộp khi trang chưa báo thành công.
// asking = đang có hộp chọn bản nháp (lần tự nộp đã bị bỏ); grace = số giây máy chủ còn nhận bài; sending = đang gửi.
// eslint-disable-next-line react-refresh/only-export-components
export function timeUpText(asking, grace, sending = false) {
  if (sending) return 'Trang đang gửi bài. Em đợi tới khi thấy báo "Nộp bài thành công", đừng đóng trang.'
  if (!grace) return 'Đã hết thời gian máy chủ nhận bài. Nếu chưa thấy báo "Nộp bài thành công" thì bài CHƯA được nộp; bài làm vẫn được giữ trên máy này, em báo thầy cô để được mở lại.'
  if (asking) return `Bài CHƯA được nộp. Em chọn một bản ở trên rồi bấm "Nộp bài" ngay: máy chủ chỉ nhận thêm khoảng ${grace} giây.`
  return `Bài chỉ tính là đã nộp khi trang báo "Nộp bài thành công". Nếu chưa thấy, kiểm tra mạng rồi bấm "Nộp bài" ngay: máy chủ chỉ nhận thêm khoảng ${grace} giây.`
}

// Có nhiều bản nháp khác nhau: học sinh xem số câu, giờ lưu rồi chọn một bản. Chưa chọn thì không làm tiếp, không nộp.
const DRAFT_FROM = {
  here: 'Bản lưu trên máy này',
  server: 'Bản lưu từ máy hoặc tab khác',
  old: 'Bản em gõ dở trên máy này, từ lần làm trước',
  serverOld: 'Bản gõ dở đã lưu trên mạng, từ lần làm trước',
  start: 'Bài em đã nộp lần trước',
}
function draftName(c, reopened = false) {
  if (c.from === 'start') {
    if (!c.count) return 'Bài trống (làm từ đầu)'
    return reopened ? 'Bản giáo viên đã mở lại cho em' : DRAFT_FROM.start
  }
  return DRAFT_FROM[c.from]
}
// Câu trả lời viết gọn để so các bản ("" = chưa làm)
function answerText(value, ex) {
  if (!value || typeof value !== 'object') return value ? String(value) : ''
  if (value.choice) return `chọn ${ex?.options?.find((o) => o.label === value.choice)?.displayLabel ?? value.choice}`
  if (value.text != null) return String(value.text).trim()
  if (value.blanks) return Object.entries(value.blanks).filter(([, s]) => s?.trim()).map(([id, s]) => `${id}) ${s.trim()}`).join('; ')
  if (value.tf) return Object.entries(value.tf).map(([id, b]) => `${id} ${b ? 'Đúng' : 'Sai'}`).join('; ')
  return ''
}

// Đếm số câu làm đủ (khớp thanh bên, dùng isAnswered) và số câu đang làm dở (điền khuyết / đúng-sai mới làm một phần)
function countDraftProgress(exercises, answers) {
  let done = 0
  let partial = 0
  for (const ex of exercises) {
    const v = answers?.[ex.id]
    if (isAnswered(ex, v)) done += 1
    else if (v && (
      (ex.kind === 'fill_blank' && (ex.options || []).some((b) => Boolean((v.blanks?.[b.id] || '').trim()))) ||
      (ex.kind === 'true_false' && (ex.options || []).some((o) => typeof v.tf?.[o.id] === 'boolean'))
    )) partial += 1
  }
  return { done, partial }
}

// Số câu bằng nhau, giờ hai máy có thể lệch: hiện rõ các bản khác nhau ở câu nào, bấm "So các câu khác nhau" để xem
// toàn văn câu đó ở từng bản (không cắt, kẻo hai bản khác nhau ở cuối câu trông như nhau).
// eslint-disable-next-line react-refresh/only-export-components
export function DraftChoice({ choices, exercises, labels, timeUp, reopened = false, onPick }) {
  const [compare, setCompare] = useState(false)
  const label = (ex) => labels?.[ex.id] || exercises.indexOf(ex) + 1
  const differ = exercises.filter((ex) => new Set(choices.map((c) => answerText(c.answers?.[ex.id], ex))).size > 1)
  // Chỉ hiện dòng trấn an "Bài em đã nộp rồi không bao giờ mất" khi trong danh sách thực sự có bản start đã nộp lần trước
  const hasSubmittedStart = choices.some((c) => c.from === 'start' && c.count > 0)
  return (
    <div className="alert alert-warn draft-choice" role="group" aria-label="Chọn bản bài làm" id="draft-choice" tabIndex={-1}>
      <p style={{ marginTop: 0 }}>
        ⚠️ <strong>Em đang có {choices.length} bản bài làm khác nhau.</strong> Hãy chọn bản muốn {timeUp ? 'nộp' : 'làm tiếp'}. {choices.length > 2 ? 'Các bản' : 'Bản'} còn lại sẽ bị xóa sau khi em xác nhận.
      </p>
      {hasSubmittedStart && (
        <p className="muted small" style={{ marginTop: 0 }}>
          Chọn bản nào thì bản kia mới bị xóa. Bài em đã nộp rồi không bao giờ mất.
        </p>
      )}
      {differ.length > 0 && (
        <p className="small" style={{ marginTop: 0 }}>
          Các bản khác nhau ở câu {differ.map(label).join(', ')}.{' '}
          <button type="button" className="btn btn-small btn-ghost" aria-expanded={compare} onClick={() => setCompare(!compare)}>
            {compare ? 'Ẩn so sánh' : 'So các câu khác nhau'}
          </button>
        </p>
      )}
      {choices.map((c, i) => {
        const { done, partial } = countDraftProgress(exercises, c.answers)
        return (
          <div key={i} style={{ marginBottom: '0.4rem' }}>
            <div className="row">
              <span>
                {draftName(c, reopened)}: <strong>đã làm {done}/{exercises.length} câu{partial > 0 ? ` (và ${partial} câu đang làm dở)` : ''}</strong>
                {c.at > 0 && <span className="muted small"> · lưu lúc {formatDateTime(c.at)} (giờ của máy đã lưu)</span>}
                {i === 0 && <span className="muted small"> · đang hiện bên dưới</span>}
              </span>
              <button type="button" className="btn btn-small" onClick={() => onPick(i)}>Dùng bản này</button>
            </div>
            {compare && (
              <ul className="small" style={{ margin: '0.2rem 0 0', whiteSpace: 'pre-wrap' }}>
                {differ.map((ex) => <li key={ex.id}>Câu {label(ex)}: {answerText(c.answers?.[ex.id], ex) || '(chưa làm)'}</li>)}
              </ul>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Đề tính giờ chưa bắt đầu: chưa hiện đề, bấm "Bắt đầu" thì đồng hồ chạy
function StartGate({ assignment, count, examStatus = null, onStart }) {
  const minutes = assignment.time_limit_minutes
  const [checked, setChecked] = useState(null)
  const status = checked?.initial === examStatus ? checked.status : examStatus
  const common = Boolean(status?.common)
  const upcoming = common && status.state === 'upcoming'
  const closedMissed = common && status.state === 'not_started'
  const opensAt = status?.opens_at ?? assignment.opens_at
  // Đề tính giờ thường chưa tới giờ mở: khóa nút, tới giờ thì tự mở (đếm theo giờ máy chủ nếu có)
  const waitMs = !common && opensAt ? Date.parse(opensAt) - (status?.now ? Date.parse(status.now) : Date.now()) : 0
  const [reached, setReached] = useState(false)
  useEffect(() => {
    if (!(waitMs > 0)) return
    const timer = setTimeout(() => setReached(true), Math.min(waitMs, 2_147_483_647))
    return () => clearTimeout(timer)
  }, [waitMs])
  const canStart = common ? status.state === 'open' : reached || !(waitMs > 0)
  const [, tick] = useState(0)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState(null)
  const checkAt = upcoming ? opensAt : status?.deadline
  const clock = useMemo(() => common && checkAt && status?.now
    ? createMonotonicClock({ serverNow: status.now, deadline: checkAt }) : null, [common, status, checkAt])

  useEffect(() => {
    if (!clock || (!upcoming && status.state !== 'open')) return
    let active = true
    let timer = setTimeout(checkStatus, Math.min(2_147_483_647, Math.max(1000, clock.remainingSeconds() * 1000 + 100)))
    const display = upcoming ? null : setInterval(() => tick((n) => n + 1), 1000)
    async function checkStatus() {
      const fresh = await myExamStatus(assignment.id, undefined, AbortSignal.timeout(5000)).catch(() => null)
      if (!active) return
      if (fresh?.common) {
        if (fresh.started_at || fresh.submitted_at) onStart()
        else setChecked({ initial: examStatus, status: fresh })
      } else {
        timer = setTimeout(checkStatus, 5000)
      }
    }
    return () => {
      active = false
      clearTimeout(timer)
      clearInterval(display)
    }
  }, [assignment.id, clock, examStatus, onStart, status, upcoming])

  const currentTime = clock ? clock.deadlineMs - clock.remainingSeconds() * 1000 : NaN
  const projectedStart = upcoming ? Date.parse(opensAt) : currentTime
  // SQL lấy hạn sớm hơn của thời lượng và giờ đóng, rồi áp hạn gia hạn riêng nếu có.
  const projectedDeadline = Math.max(Math.min(Date.parse(status?.closes_at), minutes ? projectedStart + minutes * 60_000 : Infinity),
    Date.parse(status?.extended_until) || -Infinity)
  const available = Math.ceil((projectedDeadline - projectedStart) / 1000)
  const minutesLeft = Math.floor(available / 60)
  const secondsLeft = available % 60
  const availableText = [minutesLeft && `${minutesLeft} phút`, secondsLeft && `${secondsLeft} giây`].filter(Boolean).join(' ')

  async function start() {
    if (!canStart || starting) return
    setStarting(true)
    setError(null)
    try {
      const result = unwrap(await supabase.rpc('start_assignment', { p_assignment_id: assignment.id }))
      if (!result.started_at) throw new Error('Lượt làm bài đã thay đổi. Hãy tải lại trang.')
      onStart()
    } catch (e) {
      setError(examErrorMessage(e))
      setStarting(false)
      if (common && (e?.code === 'P5011' || e?.message === 'Đề chưa đến giờ mở.')) onStart()
    }
  }

  return (
    <div className="card exam-start">
      <div className="exam-start-icon">
        <Icon name="clock" />
      </div>
      <h2>{minutes ? `${common ? 'Thời lượng tối đa' : 'Thời gian làm bài'}: ${minutes} phút` : 'Bắt đầu làm bài'}</h2>
      {count !== null && <p className="muted">Đề gồm {count} câu.</p>}
      {opensAt && <p className="muted">Đề mở lúc {common
        ? `${formatTimeVN(opensAt)} ngày ${new Date(opensAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit' })}`
        : formatDateTime(opensAt)}.</p>}
      {common && status.closes_at && (
        <p className="muted">Hạn đóng chung: {formatDateTime(status.closes_at)}.</p>
      )}
      {common && (upcoming || canStart) && available > 0 && Number.isFinite(projectedDeadline) && (
        <p><strong>Em làm được tới {formatTimeVN(projectedDeadline)}</strong>{upcoming ? ' nếu bắt đầu khi đề mở.' : ` nếu bắt đầu ngay. Còn ${availableText}.`}</p>
      )}
      {closedMissed ? (
        <div className="alert alert-warn" role="status">
          {examErrorMessage({ code: 'P5011' })}
        </div>
      ) : (
        <>
          <ul className="exam-start-rules">
            <li>Bấm "Bắt đầu làm bài" để mở đề{minutes ? ' và bắt đầu tính giờ' : ''}.</li>
            {minutes && <li>Đồng hồ vẫn chạy khi bạn rời trang. Hãy giữ kết nối để trang có thể gửi bài khi hết giờ.</li>}
          </ul>
          <ErrorBox message={error} />
          <button type="button" className="btn btn-primary btn-big" onClick={start} disabled={starting || !canStart}>
            <Icon name="play" />
            {starting ? 'Đang bắt đầu...' : 'Bắt đầu làm bài'}
          </button>
        </>
      )}
    </div>
  )
}

// Đồng hồ đếm ngược: thẻ đầu trang + ô nổi góc màn hình (luôn thấy khi cuộn).
// Ô nổi gắn vào body: khung trang có hiệu ứng transform làm position: fixed bám theo khung thay vì màn hình.
function TimerBar({ remaining, total, deadline, essay }) {
  const left = Math.max(0, remaining)
  const level = left <= 60 ? 'danger' : left <= 5 * 60 ? 'warn' : 'ok'
  const pct = total ? Math.min(100, (left / total) * 100) : 0
  return (
    <>
      <div className={`card exam-timer exam-timer-${level}`} role="timer" aria-live="off">
        <div className="exam-timer-row">
          <Icon name="clock" />
          <span>Thời gian còn lại</span>
          <strong className="exam-timer-num">{clockText(left)}</strong>
        </div>
        {deadline && <p className="small">Em làm được tới {formatTimeVN(deadline)}.</p>}
        {total && (
          <div className="exam-timer-track">
            <div className="exam-timer-fill" style={{ width: `${pct}%` }} />
          </div>
        )}
        {level === 'warn' && <p className="small" style={{ margin: '0.4rem 0 0' }}>Còn dưới 5 phút, hãy kiểm tra lại bài.</p>}
        {essay && level !== 'ok' && <p className="small" style={{ margin: '0.4rem 0 0' }}><strong>Chụp ảnh bài làm và bấm Nộp bài trước khi hết giờ.</strong></p>}
      </div>
      {typeof document !== 'undefined' && document.body && createPortal(
        <div className={`exam-timer-float exam-timer-${level}`} aria-hidden="true">
          <Icon name="clock" />
          {clockText(left)}
        </div>,
        document.body
      )}
    </>
  )
}

// Đề có câu máy không chấm hết (tự luận, điền khuyết) thì giờ công bố chỉ mở đáp án, điểm chờ thầy cô
// eslint-disable-next-line react-refresh/only-export-components
export const publishLabel = (exercises) => exercises.some((ex) => ex.kind === 'essay' || ex.kind === 'fill_blank') ? 'Đáp án' : 'Điểm'

function PendingExamReceipt({ exercises, answers, publishAt, submittedAt }) {
  const count = exercises.filter((ex) => hasCurrentAnswerContent(ex, answers[ex.id]?.answer)).length
  const openTime = formatTimeVN(publishAt)
  return (
    <div className="alert alert-info" role="status">
      {submittedAt && <>Đã nộp lúc {formatDateTime(submittedAt)}.{' '}</>}
      Đã ghi nhận {count}/{exercises.length} câu trả lời.{' '}
      {openTime ? `${publishLabel(exercises)} mở lúc ${openTime}.` : 'Điểm và đáp án sẽ mở sau giờ công bố.'}
    </div>
  )
}

// Đã nộp: kết quả tự chấm, đáp án, phương pháp giải, điểm của giáo viên
function ShuffleReviewNote() {
  return <p className="muted small">Đề của em đã được trộn. Phần xem lại theo thứ tự gốc của thầy cô.</p>
}

const RESULT_BADGE = { correct: ['Đúng', 'badge-ok'], partial: ['Đúng một phần', 'badge-warn'], wrong: ['Sai', 'badge-danger'], blank: ['Bỏ trống', 'badge-warn'] }

// Điền khuyết, đúng/sai chưa trọn: "khớp 3/4 ô · còn thiếu 1 ô"
function partsText(ex, mine, correct) {
  if (!['fill_blank', 'true_false'].includes(ex.kind) || !correct || typeof correct !== 'object') return ''
  const blank = ex.kind === 'fill_blank'
  const unit = blank ? 'ô' : 'ý'
  const parts = Object.entries(correct)
  const hits = parts.filter(([id, key]) => blank ? blankMatches(id, key, mine) : String(mine?.answer?.tf?.[id]) === String(key)).length
  const missing = parts.filter(([id]) => blank ? !String(mine?.answer?.blanks?.[id] ?? '').trim() : typeof mine?.answer?.tf?.[id] !== 'boolean').length
  return `${blank ? 'khớp' : 'đúng'} ${hits}/${parts.length} ${unit}${missing ? ` · còn thiếu ${missing} ${unit}` : ''}`
}

// view: 0 = lần nộp chính thức, n = lần làm lại thứ n (chỉ đổi câu trả lời / số câu đúng đang hiện)
const points = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',')

function ReviewView({ data, studentId, view, setView, onRetry }) {
  const { rec, assignment: a, exercises, keys, images, retries, examStatus } = data
  const isExam = !!a.is_exam
  const prePublishCommon = Boolean(examStatus?.common && !examStatus.answers_open)
  const attempt = view ? retries.find((r) => r.attempt_no === view) : null
  const answers = attempt ? attempt.answers || {} : data.answers
  const { autoTotal } = autoSummary(exercises)
  // Điểm thầy cô thuộc bài chính thức; lần làm lại chỉ có máy chấm và không có ảnh. images null = chưa đọc được: coi như có ảnh
  const scores = attempt ? null : data.questionScores
  const hasImages = !attempt && (!images || images.length > 0)
  const resultOf = (ex, teacher) => questionResult(ex, answers[ex.id], keys[ex.id]?.correct, teacher, isExam, hasImages)
  const results = prePublishCommon ? null : Object.fromEntries(exercises.map((ex) => [ex.id, resultOf(ex, scores?.[ex.id])]))
  const counts = results && countResults(Object.values(results))
  const reviewLabel = attempt ? 'Tự so với đáp án' : scores ? 'Không tính điểm' : rec.status === 'done' ? 'Chờ thầy cô chấm' : 'Chưa có điểm riêng'
  const groups = groupExercises(exercises, isExam)
  // Lời phê gắn với bài chính thức: xem lần làm lại thì ẩn
  const notes = attempt ? {} : data.notes

  // Đề thi: điểm từng câu cộng lại khác 10 thì điểm bài là điểm quy đổi
  const scaled = isExam && scores && Math.abs(Object.values(scores).reduce((t, s) => t + s.maxScore, 0) - 10) > 0.01
  return (
    <div className="hs-xem">
      {/* Một dải kết quả: điểm, số câu đúng, ngày nộp, Làm lại, lời nhắn. Trước giờ công bố không có khung, không có số */}
      <div className={prePublishCommon ? undefined : 'card xl-banner'}>
        {!prePublishCommon && <h2 className="sr-only">Kết quả</h2>}
        <div className="xl-dai">
          {!prePublishCommon && rec.status === 'checked' && (
            <div><span className="score">{formatScore(rec.score)}</span>{rec.score !== null && <span className="muted">/10 điểm</span>}</div>
          )}
          <div className="xl-tin">
            {/* Học sinh chỉ thấy số câu đúng, không thấy điểm máy cả bài: điểm chỉ hiện khi giáo viên đã lưu chấm */}
            {counts && !(autoTotal > 0 || scores) && <strong>Bài tự luận</strong>}
            {counts && (autoTotal > 0 || scores) && (
              <>
                <strong>Đúng {counts.correct}/{scores ? exercises.length : autoTotal} câu</strong>
                <span className="muted small">
                  {counts.partial > 0 && `${counts.partial} câu đúng một phần, `}{scores ? 'theo điểm thầy cô cho' : 'máy chấm phần trắc nghiệm và điền khuyết'}
                </span>
              </>
            )}
            {!prePublishCommon && rec.status === 'checked' && rec.submitted_at && (
              <span className="muted small">Đã nộp lúc {formatDateTime(rec.submitted_at)}.</span>
            )}
            {!prePublishCommon && rec.status === 'done' && (
              <span className="small">
                Đã nộp lúc {formatDateTime(rec.submitted_at)}. Giáo viên sẽ chấm và nhận xét sau. Đáp án đã hiện bên dưới để bạn tự kiểm tra.
              </span>
            )}
            {a.time_limit_minutes && minutesUsed(rec.started_at, rec.submitted_at) !== null && (
              <span className="muted small">
                <Icon name="clock" /> Thời gian làm bài: {Math.min(minutesUsed(rec.started_at, rec.submitted_at), a.time_limit_minutes)}/{a.time_limit_minutes} phút
              </span>
            )}
          </div>
          {!prePublishCommon && (MAX_RETRIES - data.retryNo + 1 > 0 ? (
            <button type="button" className="btn btn-small xl-lai" onClick={onRetry}>
              <Icon name="refresh" />
              Làm lại bài (còn {MAX_RETRIES - data.retryNo + 1}/{MAX_RETRIES} lần)
            </button>
          ) : (
            <p className="muted small">Bạn đã làm lại đủ {MAX_RETRIES} lần. Muốn luyện thêm, ôn câu sai / câu khó ở trang Ôn tập.</p>
          ))}
        </div>
        {attempt && (
          <p className="alert alert-info">
            Đang xem <strong>lần làm lại {attempt.attempt_no}</strong> (nộp lúc {formatDateTime(attempt.submitted_at)}). Điểm chính thức vẫn là lần nộp đầu.
          </p>
        )}
        {counts && !scores && autoTotal > 0 && <p className="muted small">Ý điền khuyết viết khác đáp án nhưng vẫn đúng nghĩa sẽ được giáo viên xem lại.</p>}
        {!prePublishCommon && rec.status === 'checked' && (
          <>
            {scaled && <p className="muted small">Điểm bài quy về thang 10.</p>}
            {!attempt && !scores && <p className="muted small">Bài này chưa có điểm từng câu.</p>}
            {rec.feedback && (
              <div className="xl-nhan">
                <div className="box-label">Nhận xét của giáo viên</div>
                <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{rec.feedback}</p>
              </div>
            )}
          </>
        )}
        {a.shuffle && <ShuffleReviewNote />}
      </div>

      <div className="xl-luoi">
      <div className="xl-ben">
      {prePublishCommon
        ? <PendingExamReceipt exercises={exercises} answers={answers} publishAt={examStatus.answers_publish_at} submittedAt={rec.submitted_at ?? examStatus.submitted_at} />
        : <ResultProgress exercises={exercises} answers={answers} results={results} listOnly scored={!!scores} reviewLabel={reviewLabel} labels={questionLabels(exercises, isExam)} notes={notes} />}
      {!prePublishCommon && retries.length > 0 && <RetryCard data={data} view={attempt ? view : 0} setView={setView} />}
      </div>
      <div className="xl-cot">
        <h2>{prePublishCommon ? 'Đề bài và bài làm' : 'Đề bài và đáp án'}</h2>
        {groups.map((g) => (
          <Fragment key={g.part?.kind || 'all'}>
            {isExam && <PartHeading part={g.part} count={g.items.length} />}
            {g.items.map(({ ex, no }) => {
              const k = prePublishCommon ? null : keys[ex.id]
              const mine = answers[ex.id]
              const result = results?.[ex.id]
              const [text, tone] = RESULT_BADGE[result] ?? [reviewLabel, 'badge-muted']
              const parts = result && !['correct', 'blank'].includes(result) ? partsText(ex, mine, k?.correct) : ''
              const machine = scores && resultOf(ex, null)
              const given = scores?.[ex.id]
              return (
                <div key={ex.id} className="question" id={`q-${ex.id}`}>
                  <div className="question-label">
                    Câu {no} {!isExam && <span className="badge">{KIND_LABEL[ex.kind]}</span>}
                    {result && <span className={`badge ${tone}`}>{text}{parts && ` · ${parts}`}</span>}
                    {given && <span className="cau-diem">{given.maxScore ? `${points(given.score)}/${points(given.maxScore)} điểm` : 'Không tính điểm'}</span>}
                    <CauThem data={data} exerciseId={ex.id} studentId={studentId} no={no} />
                  </div>
                  {machine && machine !== 'review' && machine !== result && <p className="muted small">Kết quả câu này theo điểm thầy cô cho, khác với máy chấm.</p>}
                  <ExerciseBody ex={ex} mode="review" name={`r-${ex.id}`} value={mine?.answer} correct={k?.correct ?? null} awaitingResults={prePublishCommon} credited={given?.score > 0} />
                  {ex.kind === 'essay' && k?.answer_md && (
                    <div className="answer-box">
                      <div className="box-label">Đáp án</div>
                      <Markdown>{k.answer_md}</Markdown>
                    </div>
                  )}
                  {k?.method_md && (
                    <details className="method-box" open={result !== 'correct'}>
                      <summary className="box-label">Phương pháp giải</summary>
                      <Markdown>{k.method_md}</Markdown>
                    </details>
                  )}
                  {!prePublishCommon && !k && <p className="muted small">Giáo viên chưa nhập đáp án cho câu này.</p>}
                  <TeacherNote note={notes[ex.id]} />
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
      </div>

      {!attempt && images === null && <div className="alert alert-warn" role="status">Chưa tải được ảnh bạn đã nộp. Tải lại trang để xem.</div>}
      {!attempt && images?.length > 0 && (
        <div className="card">
          <h2>Ảnh bạn đã nộp</h2>
          <ImageGallery images={images} />
        </div>
      )}
    </div>
  )
}

// Lời phê của giáo viên cho một câu ("Giáo viên chấm:")
function TeacherNote({ note }) {
  if (!note) return null
  return (
    <div className="teacher-note">
      <div className="box-label">{NOTE_LABEL}</div>
      <p>{note}</p>
    </div>
  )
}

// Lần nộp chính thức (nổi bật) + các lần làm lại (nhỏ, nhạt); bấm để xem lại từng lần. Nút làm lại nằm ở dải kết quả.
function RetryCard({ data, view, setView }) {
  const { rec, retries } = data
  return (
    <div className="card">
      <div className="row row-between">
        <h2 style={{ margin: 0 }}>Các lần làm</h2>
        <span className="muted small">Điểm chính thức: lần nộp đầu</span>
      </div>
      <div className="retry-tabs">
        <button type="button" className={view === 0 ? 'chip active retry-official' : 'chip retry-official'} onClick={() => setView(0)}>
          Chính thức{rec.status === 'checked' && rec.score !== null && <span className="score-inline">{formatScore(rec.score)} điểm</span>}
        </button>
        {retries.map((r) => (
          <button
            key={r.attempt_no}
            type="button"
            className={view === r.attempt_no ? 'chip retry-try active' : 'chip retry-try'}
            onClick={() => setView(r.attempt_no)}
            title={`Nộp lúc ${formatDateTime(r.submitted_at)}`}
          >
            Lần {r.attempt_no}: {retryScore(r, false)}
          </button>
        ))}
      </div>
    </div>
  )
}
