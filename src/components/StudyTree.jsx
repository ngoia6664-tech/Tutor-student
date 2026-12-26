import { useDeferredValue, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { buildTree, courseLabel, gradeFromKey, gradeLabel, keyOf, sectionText, subjectLabel } from '../lib/chapters.js'
import { matchTitle } from '../lib/format.js'
import { useFocusTrap } from '../lib/useFocusTrap.js'
import { NONE } from './FilterTree.jsx'
import CustomSelect from './CustomSelect.jsx'
import Icon from './Icon.jsx'

/** @typedef {{ lop?: string, mon?: string, kh?: string, cd?: string, ch?: string }} Sel */

/**
 * Mục đang đứng trên cây: chủ đề đang chọn quyết định lớp, môn, khóa, chương; chỉ có một lớp, một môn hay một khóa thì khỏi chọn.
 * @param {any[]} chapters @param {Sel} sel
 */
export function treeAt(chapters, sel) {
  const ch = sel.ch && sel.ch !== NONE ? chapters.find((c) => c.id === sel.ch) : null
  const { lop, mon, kh, cd } = ch ? { lop: keyOf(ch.grade), mon: keyOf(ch.subject), kh: keyOf(ch.course_id), cd: keyOf(ch.section) } : sel
  const courses = [...new Map(chapters.filter((c) => c.course).map((c) => [c.course.id, c.course])).values()]
  const grades = buildTree(chapters, courses)
  const grade = grades.find((g) => g.key === lop) || (grades.length === 1 ? grades[0] : null)
  const subjects = (grade ? [grade] : grades).flatMap((g) => g.subjects.map((/** @type {any} */ s) => ({ ...s, lop: g.key, grade: g.grade })))
  const subject = grade && (subjects.find((s) => s.key === mon) || (subjects.length === 1 ? subjects[0] : null))
  const split = subject?.courses.some((/** @type {any} */ k) => k.course) ? subject.courses : []
  const course = split.find((/** @type {any} */ k) => k.key === kh) || (split.length === 1 ? split[0] : null)
  return { grade, subjects, subject, courses: split, course, sections: (course || subject)?.sections || [], cd }
}

/**
 * Cột chọn chủ đề của học sinh: ô chọn Lớp, Môn, Khóa ở trên, dưới là Chương › Chủ đề, mở một chương một lúc.
 * Màn hẹp thay bằng một nút mở bảng từ đáy. Trang cho biết mục đang chọn (sel) và địa chỉ của từng mục (url).
 * @param {{ chapters: any[], all?: any[], counts: Map<string, number>, none?: number, noneLabel?: string, now?: any, sel: Sel,
 *   url: (s: Sel) => string, result?: string, pending?: boolean, hideNow?: boolean }} props chapters: chủ đề hiện trên cây; all: mọi chủ đề của em (để ô Lớp luôn đủ)
 */
export default function StudyTree(props) {
  const { chapters, all = chapters, sel, noneLabel = 'Bài khác' } = props
  const [open, setOpen] = useState(false)
  const { grade, subject, course } = treeAt(all, sel)
  const at = sel.ch === NONE ? noneLabel : all.find((c) => c.id === sel.ch)?.title
    || (sel.cd !== undefined ? sectionText(sel.cd === '-' ? null : sel.cd) : sel.kh !== undefined && course ? courseLabel(course.course)
      : sel.mon !== undefined && subject ? subjectLabel(subject.subject) : sel.lop !== undefined && grade ? gradeLabel(grade.grade) : 'Tất cả môn và chủ đề')
  return (
    <>
      <aside className="hs-the hs-cay" aria-label="Chọn môn và chủ đề"><Body {...props} noneLabel={noneLabel} /></aside>
      <button type="button" className="hs-cay-nut" aria-haspopup="dialog" onClick={() => setOpen(true)} disabled={props.pending}>
        <Icon name="book" size={18} /><span>{at}</span><Icon name="right" size={18} className="hs-xuong" />
      </button>
      {open && <Sheet {...props} noneLabel={noneLabel} onClose={() => setOpen(false)} />}
    </>
  )
}

/** @param {any} props */
function Sheet({ onClose, ...props }) {
  const panel = useFocusTrap(onClose)
  const { sel, url, result } = props
  return createPortal(
    <div className="hs-bang-nen" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="hs-bang" role="dialog" aria-modal="true" aria-label="Chọn môn và chủ đề" tabIndex={-1} ref={panel}>
        <div className="hs-bang-dau"><h2>Chọn môn và chủ đề</h2><button type="button" className="hs-nut-tron" aria-label="Đóng" onClick={onClose}><Icon name="close" /></button></div>
        <Body {...props} onPick={onClose} />
        <div className="hs-bang-chan">
          {Object.values(sel).some(Boolean) && <Link to={url({})} className="btn" onClick={onClose}>Bỏ lọc</Link>}
          <button type="button" className="btn btn-primary" onClick={onClose}>{result || 'Xem bài'}</button>
        </div>
      </div>
    </div>, document.body)
}

/** @param {any} props */
function Body({ chapters, all = chapters, counts, none = 0, noneLabel, now, hideNow, sel, url, onPick }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(() => '')
  const q = useDeferredValue(query).trim()
  const { grade, subjects, subject, courses, course, sections, cd } = treeAt(chapters, sel)
  const lops = [...new Set(all.map((/** @type {any} */ c) => keyOf(c.grade)))].sort((a, b) => (gradeFromKey(a) ?? 99) - (gradeFromKey(b) ?? 99))
  const nowCd = now && sections.some((/** @type {any} */ x) => x.chapters.some((/** @type {any} */ c) => c.id === now.id)) ? keyOf(now.section) : undefined
  const [opened, setOpened] = useState(/** @type {string | null} */ (cd ?? nowCd ?? null))
  useEffect(() => setOpened(cd ?? nowCd ?? null), [cd, nowCd])
  /** @param {any[]} list */
  const sum = (list) => [...new Set(list.map((c) => c.id))].reduce((n, id) => n + (counts.get(id) || 0), 0) // chủ đề nằm ở hai khóa chỉ đếm một lần
  const lop = grade?.key ?? sel.lop
  const base = { lop, mon: subject?.key, kh: course?.key }
  const found = q ? chapters.filter((/** @type {any} */ c) => matchTitle(c.title, q) || matchTitle(sectionText(c.section), q)) : []
  /** @param {any} c @param {boolean} [far] tìm ra ở ngoài cây: ghi thêm môn, chương */
  const topic = (c, far) => (
    <li key={c.id}>
      <Link to={url({ lop: keyOf(c.grade), ch: c.id })} className={sel.ch === c.id ? 'hs-chu-de is-on' : 'hs-chu-de'} aria-current={sel.ch === c.id ? 'true' : undefined} onClick={onPick}>
        <span>{c.title}{far && <small>{subjectLabel(c.subject)}, {sectionText(c.section)}</small>}</span>
        {c.id === now?.id && <i className="hs-dang-hoc"><span className="sr-only">Đang học</span></i>}
        <Count n={counts.get(c.id)} />
      </Link>
    </li>
  )
  return (
    <>
      <div className="hs-cay-dau">
        {lops.length > 1 && (
          <CustomSelect value={lop ?? ''} onChange={(/** @type {string} */ k) => navigate(url(k ? { lop: k } : {}))} ariaLabel="Chọn lớp"
            options={[{ value: '', label: 'Mọi lớp' }, ...lops.map((k) => ({ value: k, label: gradeLabel(gradeFromKey(k)) }))]} />
        )}
        <CustomSelect value={subject ? `${subject.lop}|${subject.key}` : ''} ariaLabel="Chọn môn"
          onChange={(/** @type {string} */ k) => navigate(url(k ? { lop: k.split('|')[0], mon: k.slice(k.indexOf('|') + 1) } : lops.length > 1 ? { lop } : {}))}
          options={[{ value: '', label: 'Tất cả môn' }, ...subjects.map((s) => ({ value: `${s.lop}|${s.key}`, label: grade ? subjectLabel(s.subject) : `${subjectLabel(s.subject)}, ${gradeLabel(s.grade)}` }))]} />
        {courses.length > 1 && (
          <CustomSelect value={course?.key ?? ''} onChange={(/** @type {string} */ k) => navigate(url({ lop, mon: subject.key, kh: k || undefined }))} ariaLabel="Chọn khóa"
            className="is-rong" options={[{ value: '', label: 'Tất cả khóa' }, ...courses.map((/** @type {any} */ k) => ({ value: k.key, label: courseLabel(k.course) }))]} />
        )}
        <label className="hs-tim"><Icon name="search" size={16} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Tìm chương, chủ đề..." aria-label="Tìm chương, chủ đề" />
        </label>
      </div>
      <ul className="hs-cay-ds">
        {q ? (found.length ? found.map((/** @type {any} */ c) => topic(c, true)) : <li className="hs-trong">Không có chủ đề nào khớp.</li>) : !subject ? <>
          <li><Link to={url(grade && lops.length > 1 ? { lop } : {})} className={sel.ch ? 'hs-muc' : 'hs-muc is-on'} onClick={onPick}><span>Tất cả môn</span><Count n={sum(subjects.flatMap((s) => s.sections.flatMap((/** @type {any} */ x) => x.chapters))) + none} /></Link></li>
          {subjects.map((s) => (
            <li key={`${s.lop}${s.key}`}>
              <Link to={url({ lop: s.lop, mon: s.key })} className="hs-muc">
                <span>{subjectLabel(s.subject)}{!grade && <small>{gradeLabel(s.grade)}</small>}</span>
                <Count n={sum(s.sections.flatMap((/** @type {any} */ x) => x.chapters))} /><Icon name="right" size={16} />
              </Link>
            </li>
          ))}
        </> : <>
          <li><Link to={url(base)} className={sel.ch || sel.cd !== undefined ? 'hs-muc' : 'hs-muc is-on'} onClick={onPick}><span>Tất cả chương</span><Count n={sum(sections.flatMap((/** @type {any} */ x) => x.chapters))} /></Link></li>
          {sections.map((/** @type {any} */ x) => {
            const isOpen = opened === x.key
            return (
              <li key={x.key}>
                <div className={!sel.ch && sel.cd === x.key ? 'hs-muc is-on' : 'hs-muc'}>
                  <Link to={url({ ...base, cd: x.key })} onClick={() => setOpened(x.key)}><span>{sectionText(x.section)}</span><Count n={sum(x.chapters)} /></Link>
                  <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Thu gọn' : 'Mở'} ${sectionText(x.section)}`} onClick={() => setOpened(isOpen ? null : x.key)}><Icon name="right" size={16} /></button>
                </div>
                {isOpen && <ul>{x.chapters.map((/** @type {any} */ c) => topic(c))}</ul>}
              </li>
            )
          })}
        </>}
        {!q && none > 0 && <li><Link to={url({ ch: NONE })} className={sel.ch === NONE ? 'hs-muc is-on' : 'hs-muc'} onClick={onPick}><span>{noneLabel}</span><Count n={none} /></Link></li>}
      </ul>
      {now && !hideNow && <Link to={`/student/library/${now.id}`} className="hs-cay-chan" onClick={onPick}><i className="hs-dang-hoc" /><span><small>Em đang học đến</small><b>{now.title}</b></span><Icon name="right" size={16} /></Link>}
    </>
  )
}

/** @param {{ n?: number }} props */
const Count = ({ n }) => (n ? <em>{n}</em> : null)
