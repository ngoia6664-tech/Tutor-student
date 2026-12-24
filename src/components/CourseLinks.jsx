import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../lib/supabase.js'
import { errMsg } from '../lib/errors.js'
import { askConfirm, notifyError } from '../lib/dialog.js'
import { canEditOwned, chapterGroupLabel, chapterUrl } from '../lib/chapters.js'
import { useAuth } from '../contexts/AuthContext.jsx'
import TreePicker, { chapterNodes } from './TreePicker.jsx'
import { SharedBadge } from './Badges.jsx'
import Icon from './Icon.jsx'

// Chủ đề khóa TRỎ tới (bảng course_chapters): giáo viên dựng khóa riêng từ chủ đề Kho chung / kho mình mà không chép.
// Thêm bằng ô chọn cây, xếp thứ tự ↑ ↓, đặt nhãn buổi (học sinh có khóa thấy), gỡ khỏi khóa. Chỉ hiện ở trang khóa sửa được.
// Máy chủ tự thêm / bỏ dòng giao bài của học sinh có khóa (trigger course_on_link_change).
/**
 * @param {{
 *   course: { id: string, title: string },
 *   links: { chapter_id: string, sort_order: number, session_label: string | null }[],
 *   chapters: any[],
 *   courses: any[],
 *   onChanged: () => void,
 * }} props
 * links: liên kết của khóa này · chapters: chủ đề thật đọc được (Kho chung + kho mình) · courses: để ô chọn hiện tên khóa
 */
export default function CourseLinks({ course, links, chapters, courses, onChanged }) {
  const { profile } = useAuth()
  const [busy, setBusy] = useState(false)
  const byId = useMemo(() => new Map(chapters.map((c) => [c.id, c])), [chapters])
  const rows = useMemo(
    () => links.filter((l) => byId.has(l.chapter_id)).sort((a, b) => a.sort_order - b.sort_order || byId.get(a.chapter_id).title.localeCompare(byId.get(b.chapter_id).title, 'vi')),
    [links, byId],
  )
  // Ô chọn: chủ đề chưa nằm trong khóa này (qua course_id hoặc liên kết)
  const nodes = useMemo(() => {
    const used = new Set(links.map((l) => l.chapter_id))
    const free = chapters.filter((c) => c.course_id !== course.id && !used.has(c.id))
    return chapterNodes(free.map((c) => ({ ...c, course: courses.find((k) => k.id === c.course_id) || null })))
  }, [chapters, courses, links, course.id])

  const link = (chapterId) => ({ course_id: course.id, chapter_id: chapterId })
  /** @param {string} what tiêu đề báo lỗi @param {() => Promise<unknown>} job */
  async function run(what, job) {
    setBusy(true)
    try {
      await job()
      onChanged()
    } catch (e) {
      notifyError(what, errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  const add = (chapterId) =>
    chapterId &&
    run('Không thêm được chủ đề vào khóa', async () =>
      unwrap(await supabase.from('course_chapters').insert({ ...link(chapterId), sort_order: rows.length ? rows[rows.length - 1].sort_order + 1 : 0 })),
    )

  // Đổi chỗ với dòng kế bên rồi đánh số lại 0..n (chỉ ghi dòng đổi số)
  const move = (i, step) =>
    run('Không đổi được thứ tự', async () => {
      const next = [...rows]
      ;[next[i], next[i + step]] = [next[i + step], next[i]]
      const results = await Promise.all(
        next.map((l, n) => (l.sort_order === n ? null : supabase.from('course_chapters').update({ sort_order: n }).match(link(l.chapter_id)))),
      )
      results.forEach((r) => r && unwrap(r))
    })

  function saveLabel(l, text) {
    const label = text.trim() || null
    if (label === (l.session_label || null)) return
    run('Không lưu được nhãn buổi', async () => unwrap(await supabase.from('course_chapters').update({ session_label: label }).match(link(l.chapter_id))))
  }

  async function remove(l) {
    const ok = await askConfirm({
      title: `Gỡ chủ đề "${byId.get(l.chapter_id).title}" khỏi khóa?`,
      message:
        'Chủ đề và các bài bên trong không bị xóa, chỉ không còn nằm trong khóa này. Học sinh có khóa sẽ không còn thấy các bài chưa làm (bài đã làm, đã nộp vẫn giữ).',
      say: 'Gỡ khỏi khóa thôi, chủ đề vẫn còn nguyên trong kho nha.',
      confirmText: 'Gỡ khỏi khóa',
      danger: true,
    })
    if (ok) run('Không gỡ được chủ đề', async () => unwrap(await supabase.from('course_chapters').delete().match(link(l.chapter_id))))
  }

  return (
    <section className="course-links">
      <h2 className="section-title">Chủ đề lấy từ kho có sẵn ({rows.length})</h2>
      <p className="muted small">
        Khóa trỏ tới chủ đề của Kho chung hoặc của bạn mà không chép: bài trong chủ đề đổi thì khóa đổi theo. <b>Nhãn buổi</b> (vd. "Buổi 3 · 12/11") hiện
        cho học sinh có khóa.
      </p>
      <TreePicker
        label="Thêm chủ đề vào khóa"
        nodes={nodes}
        value=""
        onChange={add}
        disabled={busy}
        placeholder="Chọn chủ đề có sẵn…"
        searchPlaceholder="Tìm chủ đề, chương…"
      />
      {rows.length > 0 && (
        <div className="list">
          {rows.map((l, i) => {
            const c = byId.get(l.chapter_id)
            return (
              <div key={l.chapter_id} className="list-item course-link">
                <span className="course-link-order">
                  <button type="button" className="btn btn-small btn-ghost" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Đưa "${c.title}" lên trên`} title="Lên">
                    <Icon name="up" />
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-ghost"
                    disabled={busy || i === rows.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={`Đưa "${c.title}" xuống dưới`}
                    title="Xuống"
                  >
                    <Icon name="down" />
                  </button>
                </span>
                <div className="course-link-body">
                  <div className="list-item-title">
                    <Link to={chapterUrl(c.id)} style={{ color: 'inherit' }}>
                      {c.title}
                    </Link>{' '}
                    {!canEditOwned(c, profile) && <SharedBadge />}
                  </div>
                  <div className="muted small">{chapterGroupLabel(c)}</div>
                </div>
                <input
                  key={l.session_label || ''} // nhãn đổi trên máy chủ (tải lại) thì ô nhận giá trị mới
                  type="text"
                  className="course-link-label"
                  defaultValue={l.session_label || ''}
                  maxLength={60}
                  placeholder="Nhãn buổi, vd. Buổi 3 · 12/11"
                  aria-label={`Nhãn buổi của chủ đề ${c.title}`}
                  onBlur={(e) => saveLabel(l, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => remove(l)}>
                  <Icon name="close" />
                  Gỡ
                </button>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
