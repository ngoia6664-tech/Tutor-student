import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { recentIds } from '../lib/recentChapters.js'
import { Link, useNavigate } from 'react-router-dom'
import { chapterUrl } from '../lib/chapters.js'
import { splitTitle, subjectKind } from '../lib/chapterArt.js'
import { useRemembered } from '../lib/navMemory.js'
import ChapterArt from './ChapterArt.jsx'
import Icon from './Icon.jsx'
import { SharedBadge } from './Badges.jsx'

// Chủ đề của một chương dạng băng chuyền (Thư viện giáo viên + học sinh): chủ đề đang chọn to ở giữa, hai bên nhỏ và mờ.
// Vuốt / mũi tên / phím ← → để lướt; "Tất cả chủ đề" mở lưới để nhảy thẳng, khỏi lướt từng chủ đề.
// Bấm chủ đề bên cạnh: máy tính mở luôn, điện thoại chỉ đưa ra giữa (tránh mở nhầm khi đang vuốt).
// Vị trí nhớ trong phiên theo chương: mở chủ đề rồi quay lại vẫn đứng đúng chủ đề đó.

// Thẻ đang chọn nghiêng theo chuột, lớp ánh kim loại (foil) trượt theo: chỉ ghi biến CSS (--tx/--ty từ -1 đến 1, --gx/--gy %),
// phần vẽ ở library.css. Chỉ chuột thật; bật "giảm chuyển động" thì không nghiêng.
/** @param {import('react').PointerEvent<HTMLElement>} e */
function tilt(e) {
  if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const x = (e.clientX - r.left) / r.width
  const y = (e.clientY - r.top) / r.height
  el.dataset.tilt = ''
  el.style.setProperty('--tx', ((x - 0.5) * 2).toFixed(3))
  el.style.setProperty('--ty', ((y - 0.5) * 2).toFixed(3))
  el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
  el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
}
/** @param {import('react').PointerEvent<HTMLElement>} e */
function untilt(e) {
  const el = e.currentTarget
  delete el.dataset.tilt
  for (const k of ['--tx', '--ty', '--gx', '--gy']) el.style.removeProperty(k)
}

const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches
/** @returns {ScrollBehavior} */
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
const hiddenOf = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && x.hidden).length : 0)
const hiddenCount = (c) => hiddenOf(c.lessons) + hiddenOf(c.assignments)

/**
 * @param {{
 *   chapters: { id: string, title: string, subject?: string | null, lessons?: unknown, assignments?: unknown, owner_id?: string | null, session_label?: string | null }[],
 *   memoKey: string,
 *   count: (v: unknown) => number,
 *   onEdit?: (c: any) => void,
 *   onDelete?: (c: any) => void,
 *   canEdit?: (c: any) => boolean,
 *   toUrl?: (id: string) => string,
 *   actions?: (c: any) => import('react').ReactNode,
 * }} props
 * toUrl: link mở chủ đề (mặc định chapterUrl của giáo viên); actions: nút thay cho Sửa / Xóa (học sinh)
 * canEdit: false → thẻ hiện nhãn "Kho chung" thay cho Sửa / Xóa (chủ đề của mình được khóa trỏ tới: không nhãn, sửa ở chính chủ đề)
 * session_label: nhãn buổi của chủ đề trong khóa riêng ("Buổi 3 · 12/11"), hiện dưới tên
 */
export default function ChapterCarousel({ chapters, memoKey, count, onEdit, onDelete, canEdit, toUrl = chapterUrl, actions }) {
  const navigate = useNavigate()
  const recent = useMemo(() => recentIds(), [chapters]) // nhãn "Mới" chỉ cho giáo viên (học sinh có `actions`)
  const trackRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const frame = useRef(0)
  const [saved, setSaved] = useRemembered(`ccar:${memoKey}`, 0, (/** @type {unknown} */ v) => Number.isInteger(v))
  const index = Math.max(0, Math.min(saved, chapters.length - 1))
  const [gridOpen, setGridOpen] = useState(false)

  // Chỉ cuộn; chủ đề ở giữa do onScroll tính (số đếm chạy theo khi lướt qua)
  /** @param {number} i @param {ScrollBehavior} [behavior] */
  const go = (i, behavior = smooth()) => {
    const track = trackRef.current
    const card = track?.children[i]
    if (!track || !(card instanceof HTMLElement)) return
    track.scrollTo({ left: card.offsetLeft - (track.clientWidth - card.offsetWidth) / 2, behavior })
  }

  const onScroll = () => {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      const track = trackRef.current
      if (!track) return
      const mid = track.scrollLeft + track.clientWidth / 2
      let best = 0
      let dist = Infinity
      Array.from(track.children).forEach((el, i) => {
        if (!(el instanceof HTMLElement)) return
        const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid)
        if (d < dist) [dist, best] = [d, i]
      })
      setSaved(best)
    })
  }

  // Mở trang: đứng ngay chủ đề nhớ lần trước, không trượt
  useLayoutEffect(() => {
    go(index, 'auto')
  }, [])
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  /** @param {import('react').KeyboardEvent} e */
  const onKey = (e) => {
    if (e.key === 'ArrowLeft' && index > 0) go(index - 1)
    else if (e.key === 'ArrowRight' && index < chapters.length - 1) go(index + 1)
    else return
    e.preventDefault()
  }

  return (
    <div className="ccar">
      <div
        className="ccar-track"
        ref={trackRef}
        onScroll={onScroll}
        onKeyDown={onKey}
        tabIndex={0}
        aria-label="Các chủ đề. Dùng phím mũi tên trái, phải để chuyển chủ đề"
      >
        {chapters.map((c, i) => {
          const { num, name } = splitTitle(c.title, i)
          const center = i === index
          return (
            <article
              key={c.id}
              className={`ccar-card is-${subjectKind(c.subject)}${center ? ' is-center' : ''}`}
              aria-current={center ? 'true' : undefined}
              onPointerMove={center ? tilt : undefined}
              onPointerLeave={center ? untilt : undefined}
            >
              <div className="ccar-face">
                <ChapterArt subject={c.subject} num={num} />
                <Link className="ccar-title" to={toUrl(c.id)} tabIndex={center ? undefined : -1}>
                  {name}
                </Link>
                {c.session_label && <span className="ccar-session">{c.session_label}</span>}
                {!actions && recent.has(c.id) && <span className="ccar-new">Mới</span>}
                <div className="ccar-stats">
                  <span>
                    <Icon name="lesson" size={17} />
                    <b>{count(c.lessons)}</b> bài giảng
                  </span>
                  <span>
                    <Icon name="assignment" size={17} />
                    <b>{count(c.assignments)}</b> bài tập
                  </span>
                  {!actions && hiddenCount(c) > 0 && (
                    <span className="ccar-hidden-pill" title={`${hiddenCount(c)} bài trong chủ đề này đang ẩn với học sinh được giao khóa`}>
                      <Icon name="lock" size={14} />
                      <b>{hiddenCount(c)}</b> đang ẩn
                    </span>
                  )}
                </div>
                <div className="row ccar-actions" inert={!center}>
                  <Link className="btn btn-small btn-primary" to={toUrl(c.id)}>
                    <Icon name="open" />
                    Mở
                  </Link>
                  {actions ? (
                    actions(c)
                  ) : canEdit && !canEdit(c) ? (
                    !c.owner_id && <SharedBadge />
                  ) : (
                    <>
                      <button type="button" className="btn btn-small" onClick={() => onEdit?.(c)}>
                        <Icon name="edit" />
                        Sửa
                      </button>
                      <button type="button" className="btn btn-small btn-danger" onClick={() => onDelete?.(c)}>
                        <Icon name="trash" />
                        Xóa
                      </button>
                    </>
                  )}
                </div>
              </div>
              {!center && (
                <button
                  type="button"
                  className="ccar-hit"
                  tabIndex={-1}
                  aria-label={`Chủ đề ${num}: ${name}`}
                  onClick={() => (finePointer() ? navigate(toUrl(c.id)) : go(i))}
                />
              )}
            </article>
          )
        })}
      </div>

      <div className="ccar-nav">
        <button type="button" className="btn btn-small ccar-arrow" disabled={index <= 0} onClick={() => go(index - 1)} aria-label="Chủ đề trước">
          <Icon name="left" />
        </button>
        <span className="ccar-count" aria-live="polite">
          <b>{index + 1}</b> / {chapters.length}
        </span>
        <button
          type="button"
          className="btn btn-small ccar-arrow"
          disabled={index >= chapters.length - 1}
          onClick={() => go(index + 1)}
          aria-label="Chủ đề sau"
        >
          <Icon name="right" />
        </button>
        <button type="button" className="btn btn-small ccar-all" aria-expanded={gridOpen} onClick={() => setGridOpen((o) => !o)}>
          <Icon name="grid" />
          Tất cả chủ đề
        </button>
      </div>

      {gridOpen && (
        <div className="ccar-grid">
          {chapters.map((c, i) => {
            const { num, name } = splitTitle(c.title, i)
            return (
              <button
                key={c.id}
                type="button"
                className={i === index ? 'ccar-cell is-current' : 'ccar-cell'}
                onClick={() => {
                  go(i)
                  setGridOpen(false)
                }}
              >
                <b>{num}</b>
                <span>{name}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
