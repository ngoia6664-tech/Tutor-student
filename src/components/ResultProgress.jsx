import { useRef, useState } from 'react'
import { isAnswered } from './ExerciseBody.jsx'
import { useStickyTop } from './AnswerProgress.jsx'
import { AUTO_KINDS } from '../lib/assignments.js'
import { countResults } from '../lib/questionResult.js'
import Icon from './Icon.jsx'
import ContextPanel from './ContextPanel.jsx'

const OPEN_KEY = 'result-progress-open'

function readOpen() {
  try {
    return localStorage.getItem(OPEN_KEY) !== '0'
  } catch {
    return true
  }
}

/**
 * Thanh kết quả khi xem bài đã nộp / chấm bài: dính dưới header như thanh "chưa làm" lúc làm bài.
 * Hiện số câu đúng / sai / bỏ trống; mở ra thì liệt kê câu sai, câu bỏ trống, câu có lời phê — bấm để nhảy tới câu.
 * - answers: { exercise_id: { answer, is_correct } }
 * - results: { exercise_id: kết quả questionResult } (học sinh): đếm và gom câu theo đây thay cho is_correct; scored = có điểm thầy cô cho từng câu
 * - labels: { exercise_id: "3" | "I.3" } · notes: { exercise_id: lời phê }
 * - idPrefix: id của khối câu là `${idPrefix}${exercise_id}`
 * - listOnly: chỉ hiện các danh sách câu (không số đếm, không thanh tiến độ)
 * - panel: màn ≥ 1360px đưa khối này sang cột phải (như QuestionGrid của học sinh), thanh dính bị shell.css ẩn đi
 */
export default function ResultProgress({ exercises, answers, results = null, scored = false, reviewLabel = '', labels, notes = {}, idPrefix = 'q-', panel = false, listOnly = false }) {
  const [open, setOpen] = useState(readOpen)
  const selfRef = useRef(null)
  const top = useStickyTop(selfRef)

  const withResult = (result) => exercises.filter((ex) => results?.[ex.id] === result)
  const wrong = results ? withResult('wrong') : exercises.filter((ex) => answers[ex.id]?.is_correct === false)
  const partial = withResult('partial')
  const missing = results ? withResult('blank') : exercises.filter((ex) => !isAnswered(ex, answers[ex.id]?.answer))
  const noted = exercises.filter((ex) => notes[ex.id])
  const right = results ? countResults(Object.values(results)).correct : exercises.filter((ex) => answers[ex.id]?.is_correct === true).length
  const machineTotal = exercises.filter((ex) => AUTO_KINDS.includes(ex.kind)).length
  const total = panel || scored ? exercises.length : machineTotal
  const pct = total ? (right / total) * 100 : 0

  function toggle() {
    setOpen((v) => {
      try {
        localStorage.setItem(OPEN_KEY, v ? '0' : '1')
      } catch {
        // Trình duyệt chặn lưu: chỉ không nhớ được lựa chọn
      }
      return !v
    })
  }

  const jump = (id) => document.getElementById(`${idPrefix}${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const label = (ex) => labels?.[ex.id] || exercises.indexOf(ex) + 1

  if (!exercises.length) return null

  const groups = [
    { key: 'wrong', title: 'Câu sai:', items: wrong, cls: 'ap-chip is-wrong' },
    { key: 'partial', title: 'Đúng một phần:', items: partial, cls: 'ap-chip' },
    { key: 'missing', title: 'Bỏ trống:', items: missing, cls: 'ap-chip' },
    { key: 'review', title: `${reviewLabel}:`, items: withResult('review'), cls: 'ap-chip' },
    { key: 'noted', title: 'Có lời phê:', items: noted, cls: 'ap-chip is-noted' },
  ].filter((g) => g.items.length)

  const stats = (
    <>
      {total > 0 ? (
        <>
          {!panel && !scored && <span className="ap-stat muted">Máy chấm</span>}
          <span className="ap-stat ap-done">
            <Icon name="check" size={15} /> Đúng <strong>{right}</strong>
          </span>
          <span className={wrong.length ? 'ap-stat ap-wrong' : 'ap-stat'}>
            Sai <strong>{wrong.length}</strong>
          </span>
          {partial.length > 0 && (
            <span className="ap-stat ap-missing">
              Đúng một phần <strong>{partial.length}</strong>
            </span>
          )}
          <span className="ap-stat muted">/ {total} câu</span>
        </>
      ) : (
        <span className="ap-stat"><Icon name="grade" size={15} /> Bài tự luận</span>
      )}
      {missing.length > 0 && (
        <span className="ap-stat ap-missing">
          Bỏ trống <strong>{missing.length}</strong>
        </span>
      )}
    </>
  )
  const track = total > 0 && (
    <div className="ap-track">
      <div className="ap-fill is-ok" style={{ width: `${pct}%` }} />
    </div>
  )
  const lists = groups.length ? (
    groups.map((g) => (
      <div key={g.key} className="ap-list">
        <span className="muted small">{g.title}</span>
        {g.items.map((ex) => (
          <button key={ex.id} type="button" className={g.cls} onClick={() => jump(ex.id)}>
            {label(ex)}
          </button>
        ))}
      </div>
    ))
  ) : (
    <p className="ap-list small" style={{ margin: 0 }}>
      {panel || scored ? '🎉 Không có câu sai nào.' : total ? 'Không có câu nào bị máy chấm sai.' : 'Giáo viên chấm phần tự luận.'}
    </p>
  )

  // Trang xem lại của học sinh: số câu đã ghi ở dải kết quả, ở đây chỉ còn danh sách bấm được
  if (listOnly) {
    return (
      <div className="card xl-can-xem">
        <h2>Câu cần xem lại</h2>
        {lists}
      </div>
    )
  }

  return (
    <>
      <div ref={selfRef} className={open ? 'answer-progress' : 'answer-progress is-closed'} style={{ top }}>
        <div className="ap-head">
          {stats}
          <button type="button" className="btn btn-small btn-ghost ap-toggle" onClick={toggle} aria-expanded={open}>
            <Icon name={open ? 'up' : 'down'} size={15} />
            {open ? 'Ẩn' : 'Hiện'}
          </button>
        </div>
        {track}
        {open && lists}
      </div>
      {panel && (
        <ContextPanel title="Kết quả bài làm" icon="grade">
          <div className="rp-panel">
            <div className="ap-head">{stats}</div>
            {track}
            {lists}
          </div>
        </ContextPanel>
      )}
    </>
  )
}
