// Phần hiển thị của màn Làm bài / Xem lại của học sinh (StudentAssignment.jsx): tiến độ, tài liệu, menu ⋯ của câu.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { setMark } from '../../lib/marks.js'
import { errMsg } from '../../lib/errors.js'
import { notifyError } from '../../lib/dialog.js'
import { maxScroll, onScroll, scrollY, viewTop } from '../../lib/scroller.js'
import { useSettings } from '../../lib/settings.js'
import { isAnswered } from '../../components/ExerciseBody.jsx'
import MarkHard from '../../components/MarkHard.jsx'
import HardNote from '../../components/HardNote.jsx'
import ReportQuestion from '../../components/ReportQuestion.jsx'
import Icon from '../../components/Icon.jsx'

const NARROW = '(max-width: 1023px)'
/** Màn hẹp: nút Nộp nằm ở thanh đáy thay vì thanh trên. Dùng useState/useEffect vì test cũ gọi trang như hàm thường. */
export function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const m = window.matchMedia?.(NARROW)
    if (!m) return
    const change = () => setNarrow(m.matches)
    change()
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [])
  return narrow
}

// Giữ tập câu khó đã tải khớp với nút vừa bấm, để chuyển giữa làm lại / xem kết quả không hiện trạng thái cũ
function syncMark(marks, exerciseId, on) {
  if (on) marks.set(exerciseId, marks.get(exerciseId) ?? '')
  else marks.delete(exerciseId)
}

/** Sao "Câu khó" và nút ⋯ (ghi chú, báo lỗi) ở đầu một câu */
export function CauThem({ data, exerciseId, studentId, no }) {
  const [marked, setMarked] = useState(() => data.marks.has(exerciseId))
  const [note, setNote] = useState(() => data.marks.get(exerciseId) || '')
  const [rev, setRev] = useState(0) // MarkHard giữ trạng thái riêng: chỉ dựng lại khi đánh dấu từ nút Ghi chú
  const change = (on) => {
    syncMark(data.marks, exerciseId, on)
    setMarked(on)
    if (!on) setNote('')
  }
  // Ghi chú đi cùng câu khó: chưa đánh dấu thì đánh dấu trước
  async function markForNote() {
    try {
      await setMark(exerciseId, studentId, true)
      change(true)
      setRev((n) => n + 1)
    } catch (e) {
      notifyError('Không lưu được câu khó', errMsg(e))
    }
  }
  const report = data.reports[exerciseId]
  return (
    <>
      <MarkHard key={rev} exerciseId={exerciseId} studentId={studentId} marked={marked} hasNote={!!note} onChange={change} />
      <details className="cau-them" open={!!(report || note) || undefined}>
        <summary aria-label={`Ghi chú, báo lỗi câu ${no}`} title="Ghi chú, báo lỗi"><Icon name="more" size={18} /></summary>
        <div className="cau-them-ruot">
          {marked
            ? <HardNote exerciseId={exerciseId} studentId={studentId} note={note} onSaved={(text) => { data.marks.set(exerciseId, text); setNote(text) }} />
            : <button type="button" className="btn btn-small btn-ghost" onClick={markForNote} title="Câu này sẽ vào mục Câu khó kèm ghi chú"><Icon name="edit" size={15} />Ghi chú</button>}
          <ReportQuestion exerciseId={exerciseId} report={report} />
        </div>
      </details>
    </>
  )
}

/** "Đã làm x/y" và ô số mọi câu; đề thi chia theo phần */
export function TienDo({ groups, answers, current, onJump }) {
  const items = groups.flatMap((g) => g.items)
  const done = items.filter(({ ex }) => isAnswered(ex, answers[ex.id])).length
  return (
    <div className="lam-tien-do">
      <p className="lam-dem">Đã làm <strong>{done}</strong>/{items.length} câu</p>
      <div className="lam-thanh" aria-hidden="true"><i style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} /></div>
      {groups.map((g) => (
        <div key={g.part?.kind || 'all'}>
          {g.part && <p className="muted small">{g.part.roman ? `Phần ${g.part.roman}` : 'Câu khác'}</p>}
          <div className="lam-o-luoi">
            {g.items.map(({ ex, no }) => {
              const ok = isAnswered(ex, answers[ex.id])
              const on = ex.id === current
              return (
                <button key={ex.id} type="button" className={`lam-o${ok ? ' is-done' : ''}${on ? ' is-current' : ''}`} onClick={() => onJump(ex.id)}
                  aria-current={on ? 'location' : undefined} aria-label={`Câu ${no}${g.part?.roman ? ` phần ${g.part.roman}` : ''}, ${ok ? 'đã làm' : 'chưa làm'}`}>
                  {no}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      <p className="muted small lam-chu-thich"><span><i className="is-done" />Đã làm</span><span><i />Chưa làm</span><span><i className="is-current" />Đang xem</span></p>
    </div>
  )
}

const jumpTo = (id) => document.getElementById(`q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

/** Câu đang ở đầu màn hình */
function useCurrent(ids) {
  const [current, setCurrent] = useState(ids[0])
  const key = ids.join()
  useEffect(() => {
    const check = () => {
      const line = viewTop() + 160
      let found = ids[0]
      for (const id of ids) {
        const el = document.getElementById(`q-${id}`)
        if (el && el.getBoundingClientRect().top <= line) found = id
      }
      setCurrent(maxScroll() > 0 && scrollY() >= maxScroll() - 4 ? ids.at(-1) : found)
    }
    check()
    return onScroll(check)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return [current, setCurrent]
}

/** Cột tiến độ (máy tính) và thanh đáy ‹ Câu i/n › kèm chỗ cho nút Nộp và gấu (điện thoại, iPad) */
export function TienDoBai({ groups, answers, narrow, slotRef, timed }) {
  const items = groups.flatMap((g) => g.items)
  const ids = items.map(({ ex }) => ex.id)
  const [current, setCurrent] = useCurrent(ids)
  const sheet = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const mascot = useSettings().mascot
  // Xoay ngang: thanh đáy bị ẩn nhưng hộp còn modal thì khóa cả trang
  useEffect(() => sheet.current?.close(), [narrow])
  const at = Math.max(0, ids.indexOf(current))
  const go = (id) => {
    sheet.current?.close()
    setCurrent(id)
    jumpTo(id)
  }
  return (
    <>
      <aside className="lam-ben card" aria-label="Tiến độ">
        <TienDo groups={groups} answers={answers} current={current} onJump={go} />
      </aside>
      {typeof document !== 'undefined' && document.body && createPortal(
        <div className="hs-dock hs-lam-day">
          <nav aria-label="Chuyển câu">
            <button type="button" className="lam-mui" disabled={at <= 0} onClick={() => go(ids[at - 1])} aria-label="Câu trước"><Icon name="left" /></button>
            <button type="button" className="lam-cau-so" onClick={() => sheet.current?.showModal()} aria-haspopup="dialog">
              {ids.length ? `Câu ${at + 1}/${ids.length}` : 'Chưa có câu'}
            </button>
            <button type="button" className="lam-mui" disabled={at >= ids.length - 1} onClick={() => go(ids[at + 1])} aria-label="Câu sau"><Icon name="right" /></button>
            {narrow && <span className="lam-nop" ref={slotRef} />}
          </nav>
          {mascot && !timed && <span className="hs-o-gau" aria-hidden="true" />}
          <dialog ref={sheet} className="lam-hop" aria-label="Các câu trong bài" onClick={(e) => e.target === sheet.current && sheet.current.close()}>
            <div className="lam-hop-ruot">
              <TienDo groups={groups} answers={answers} current={current} onJump={go} />
              <button type="button" className="btn btn-block" onClick={() => sheet.current?.close()}>Đóng</button>
            </div>
          </dialog>
        </div>,
        document.body,
      )}
    </>
  )
}

/** "Tài liệu": bài giảng liên quan và bài khác cùng chủ đề (đề thi thì không có) */
export function TaiLieu({ assignment, studentId, lesson }) {
  const sheet = useRef(/** @type {HTMLDialogElement | null} */ (null))
  const [rows, setRows] = useState(/** @type {any[] | null | false} */ (null)) // false = đọc lỗi
  function open() {
    sheet.current?.showModal()
    if (rows || !assignment.chapter_id) return
    setRows(null)
    Promise.resolve(supabase.from('assignment_recipients').select('status, assignment:assignments(id, title, chapter_id)').eq('student_id', studentId))
      .then(unwrap)
      .then((list) => setRows(list.filter((r) => r.assignment && r.assignment.chapter_id === assignment.chapter_id && r.assignment.id !== assignment.id)), () => setRows(false))
  }
  return (
    <>
      <button type="button" className="btn btn-small lam-tl" onClick={open} aria-haspopup="dialog"><Icon name="lesson" size={16} /><span>Tài liệu</span></button>
      <dialog ref={sheet} className="lam-hop" aria-label="Tài liệu" onClick={(e) => e.target === sheet.current && sheet.current.close()}>
        <div className="lam-hop-ruot">
          <h2>Tài liệu</h2>
          {lesson}
          {assignment.chapter_id && (
            <>
              <h3>Bài cùng chủ đề</h3>
              {rows === null && <p className="muted small" role="status">Đang tải...</p>}
              {rows === false && <p className="muted small">Chưa tải được. <button type="button" className="btn btn-small" onClick={open}>Thử lại</button></p>}
              {rows && !rows.length && <p className="muted small">Chưa có bài nào khác.</p>}
              {rows && rows.length > 0 && (
                <ul className="lam-tl-ds">
                  {rows.map((r) => (
                    <li key={r.assignment.id}>
                      <Link to={`/student/assignments/${r.assignment.id}`} onClick={() => sheet.current?.close()}>
                        {r.assignment.title}<span className="muted small">{r.status === 'todo' ? 'chưa nộp' : 'đã nộp'}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          <button type="button" className="btn btn-block" onClick={() => sheet.current?.close()}>Đóng</button>
        </div>
      </dialog>
    </>
  )
}
