import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { MemoryRouter } from 'react-router-dom'
import ExerciseBody, { KIND_LABEL } from '../../components/ExerciseBody.jsx'
import { PartHeading } from '../../components/ExamParts.jsx'
import LessonView from '../../components/LessonView.jsx'
import Markdown from '../../components/Markdown.jsx'
import { groupExercises, questionLabels } from '../../lib/exam.js'
import type { AssignmentEditLock, LibraryDetail, LibraryExercise, LibraryKind, TeacherData } from '../../lib/teacherData'
import { useAsync } from '../../lib/useAsync.js'
import FixQuestionDialog from './FixQuestionDialog'
import Icon from './Icon'
import '../styles/library-reader.css'

export default function LibraryReader({ source, kind, id, onClose, onEdit, onFixed, onPresent }: {
  source: Pick<TeacherData, 'libraryDetail' | 'editLock' | 'fixQuestion'>
  kind: LibraryKind
  id: string
  onClose: () => void
  onEdit?: (title: string) => void
  /** Vừa sửa một câu: nơi gọi tải lại dữ liệu của mình */
  onFixed?: () => void
  /** Mở màn chiếu bài giảng (chỉ hiện với bài giảng) */
  onPresent?: (title: string, trigger: HTMLButtonElement) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const { data, loading, error, reload } = useAsync(() => source.libraryDetail(kind, id), [kind, id]) as {
    data: LibraryDetail | null
    loading: boolean
    error: string | null
    reload: () => void
  }

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const detail = loading || error ? null : data

  const [lock, setLock] = useState<AssignmentEditLock | null>(null)
  const [fixing, setFixing] = useState<{ exercise: LibraryExercise; no: string } | null>(null)
  const [notice, setNotice] = useState('')
  const scrollTo = useRef('')
  const fixable = detail?.kind === 'assignment' && detail.canEdit && !detail.oldVersion
  useEffect(() => {
    if (!fixable) return
    let live = true
    // Lỗi thì trang xem vẫn dùng bình thường, chỉ không có nút sửa câu
    source.editLock(id).then((value) => { if (live) setLock(value) }, () => {})
    return () => { live = false }
  }, [source, id, fixable, data])
  useEffect(() => {
    if (!scrollTo.current) return
    dialog.current?.querySelector(`[data-exercise="${CSS.escape(scrollTo.current)}"]`)?.scrollIntoView({ block: 'start' })
    scrollTo.current = ''
  }, [data])

  return (<>
    <dialog ref={dialog} className="library-reader" data-pending-content={!detail || undefined} aria-labelledby={heading}
      onClose={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <header className="library-reader-bar">
        <button type="button" className="btn-secondary btn-sm" autoFocus onClick={() => dialog.current?.close()}>
          <Icon name="chevronLeft" size={16} /> Quay lại Kho
        </button>
        <span id={heading} className="library-reader-bar-title" title={detail?.title || undefined}>
          {detail?.title || 'Nội dung học liệu'}
        </span>
        <div className="library-reader-bar-actions">
          {detail?.kind === 'lesson' && onPresent && (
            <button type="button" className="btn-primary btn-sm" aria-haspopup="dialog" onClick={(e) => onPresent(detail.title, e.currentTarget)}>
              <Icon name="present" size={15} /> Chiếu
            </button>
          )}
          {detail?.canEdit && !detail.oldVersion && onEdit && (
            <button type="button" className="btn-secondary btn-sm" aria-haspopup="dialog" onClick={() => onEdit(detail.title)}>Sửa</button>
          )}
        </div>
      </header>
      {notice && <p className="library-reader-notice" role="status">{notice}</p>}
      <div className="library-reader-body">
        {loading ? <p role="status">Đang tải nội dung…</p>
          : error ? (
            <div>
              <p role="alert">Không tải được nội dung. Vui lòng thử lại.</p>
              <button type="button" className="btn-secondary btn-sm" onClick={reload}>Thử lại</button>
            </div>
          ) : !detail ? <p role="status">Bạn không có quyền xem nội dung này hoặc bài đã bị xóa.</p>
          : <>
            <p className="library-reader-version">
              {detail.oldVersion ? <>Bản cũ · Bản {detail.version}. Đã có bản mới hơn.</> : <>Bản {detail.version}</>}
            </p>
            {detail.kind === 'lesson'
              ? <MemoryRouter><LessonView lesson={detail} /></MemoryRouter>
              : <AssignmentContent detail={detail} lock={fixable ? lock : null}
                onFix={(exercise) => { setNotice(''); setFixing({ exercise, no: questionLabels(detail.exercises, detail.isExam)[exercise.id] }) }} />}
          </>}
      </div>
    </dialog>
    {fixing && detail?.kind === 'assignment' && <FixQuestionDialog source={source} assignmentId={id} title={detail.title} isExam={detail.isExam}
      no={fixing.no} exercise={fixing.exercise} workedCount={lock?.workedCount ?? 0} onClose={() => setFixing(null)}
      onSaved={(message, exerciseId) => {
        setNotice(message)
        scrollTo.current = exerciseId
        reload()
        onFixed?.()
      }} />}
  </>)
}

function AssignmentContent({ detail, lock, onFix }: {
  detail: Extract<LibraryDetail, { kind: 'assignment' }>
  lock: AssignmentEditLock | null
  onFix: (exercise: LibraryExercise) => void
}) {
  const groups = groupExercises(detail.exercises, detail.isExam)
  return (
    <article>
      <h2 className="library-reader-title">{detail.title}</h2>
      {!detail.exercises.length ? <p>Bài tập chưa có câu hỏi.</p> : (
        <>
          <p className="library-reader-answer-notice">Đáp án và lời giải · Chỉ giáo viên thấy</p>
          {lock?.locked && <div className="library-reader-lock" role="status">
            <p>{lock.reason}</p>
            {!lock.canFixQuestion && <p>{lock.fixReason}</p>}
          </div>}
          {groups.map(({ part, items }) => (
            <Fragment key={part?.kind ?? 'all'}>
              <PartHeading part={part} count={items.length} />
              {items.map(({ ex, no }) => (
                <section key={ex.id} className="library-reader-question" data-exercise={ex.id}>
                  <div className="library-reader-qhead">
                    <h3>Câu {no} <span>{KIND_LABEL[ex.kind]}</span></h3>
                    {lock?.canFixQuestion && <button type="button" className="btn-secondary btn-sm" aria-haspopup="dialog" onClick={() => onFix(ex)}>Sửa lỗi câu này</button>}
                  </div>
                  <ExerciseBody ex={ex} mode="preview" correct={ex.correct} name={`library-${ex.id}`} />
                  {ex.answer_md && <div className="library-reader-solution"><h4>Đáp án</h4><Markdown>{ex.answer_md}</Markdown></div>}
                  {ex.method_md && <div className="library-reader-solution"><h4>Lời giải</h4><Markdown>{ex.method_md}</Markdown></div>}
                </section>
              ))}
            </Fragment>
          ))}
        </>
      )}
    </article>
  )
}
