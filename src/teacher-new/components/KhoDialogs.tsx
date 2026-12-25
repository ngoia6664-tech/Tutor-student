// Hộp thoại sửa cây Kho: khóa, chủ đề, chương, chủ đề lấy từ Kho, thư mục, nhập mục lục, chuyển nhiều bài
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { isLooseCourse, LOOSE_MINE, type Chapter, type Course, type CourseLink, type ItemsResult, type LibraryFolder, type LibraryMaterial, type Me, type TeacherData } from '../../lib/teacherData'
import { NO_SECTION } from '../../lib/teacherData/libraryTree'
import { askConfirm, registerDialogHost } from '../../lib/dialog.js'
import { errMsg } from '../../lib/errors.js'
import { useAsync } from '../../lib/useAsync.js'
import { coursesFor, GRADES, isMine, itemRef, LOSE_ACCESS, notifyTargets, readOutline, type NotifyRow, type OutlineItem, type Place } from '../utils/khoTree'
import type { TreeSelection } from '../utils/libraryNav'
import { plain } from '../utils/quickSearch'
import Icon from './Icon'
import ReportDialog from './ReportDialog'

type MoveTarget = { chapterId: string | null } | { folderId: string | null }

export type KhoDialog =
  | { type: 'course'; course?: Course; place: Place }
  | { type: 'chapter'; chapter?: Chapter; place: Place }
  | { type: 'section'; ids: string[]; courseId: string; section: string; others: number }
  | { type: 'move-chapters'; rows: Chapter[]; what: string; section?: string }
  | { type: 'links'; course: Course }
  | { type: 'folder'; chapterId: string; folder?: LibraryFolder; onSaved?: TreeSelection }
  | { type: 'outline'; place: Place }
  | { type: 'move-items'; count: number; chapterId: string | null; folders: LibraryFolder[]; onMove: (to: MoveTarget) => Promise<void> }
  /** all: tích sẵn mọi bài (báo cả chủ đề, cả chương) */
  | { type: 'notify'; title: string; items: LibraryMaterial[]; all?: boolean }
  | { type: 'result'; title: string; failed: ItemsResult['failed'] }

export type KhoDone = {
  message: string
  /** Mở nhánh và chọn mục vừa tạo hoặc vừa đổi tên */
  reveal?: TreeSelection
}

type Shared = {
  source: TeacherData
  staff: Me
  courses: Course[]
  chapters: Chapter[]
  onClose: () => void
  /** Đã lưu: đóng hộp, đọc lại Kho, báo */
  onDone: (done: KhoDone) => Promise<void>
  /** Lưu lỗi có thể đã ghi một phần: đọc lại Kho, hộp vẫn mở */
  onFailed: () => void
}

/** Nhận askConfirm / confirmDelete của lib/dialog.js để hộp hỏi hiện trong app, không dùng hộp của trình duyệt */
export function KhoConfirmHost() {
  const [ask, setAsk] = useState<{ title: string; message?: string; confirmText?: string; cancelText?: string; danger?: boolean; resolve: (ok: boolean) => void } | null>(null)
  const open = useRef<typeof ask>(null)
  useEffect(() => {
    const off = registerDialogHost((next) => { open.current = next; setAsk(next) })
    return () => { off(); open.current?.resolve?.(false) }
  }, [])
  if (!ask) return null
  const answer = (ok: boolean) => { open.current = null; setAsk(null); ask.resolve?.(ok) }
  return <ReportDialog label={ask.title} onClose={() => answer(false)}>
    <div className="modal-card rep-confirm kho-confirm">
      <h2>{ask.title}</h2>
      {ask.message && <p>{ask.message}</p>}
      <div className="modal-actions">
        <button type="button" className="btn-secondary" onClick={() => answer(false)}>{ask.cancelText ?? 'Hủy'}</button>
        <button type="button" className={`btn-primary ${ask.danger ? 'kho-danger' : ''}`} onClick={() => answer(true)}>{ask.confirmText ?? 'Đồng ý'}</button>
      </div>
    </div>
  </ReportDialog>
}

/** Khung chung: đang lưu thì khóa hết, lỗi hiện cạnh nút và giữ chữ đang gõ, có thay đổi mà đóng thì hỏi */
function FormDialog({ title, saveLabel = 'Lưu', disabled, dirty, wide, onClose, onSave, onFailed, children }: {
  title: string; /** null: không có việc gì để làm, chỉ còn nút Đóng */ saveLabel?: string | null; disabled?: boolean; dirty?: boolean; wide?: boolean
  onClose: () => void; onSave: () => Promise<void>; onFailed: () => void; children: ReactNode
}) {
  const running = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (running.current || disabled) return
    running.current = true
    setSaving(true)
    setError('')
    try {
      await onSave()
    } catch (err) {
      setError(errMsg(err))
      onFailed()
    } finally {
      running.current = false
      setSaving(false)
    }
  }
  async function close() {
    if (running.current) return
    if (dirty && !(await askConfirm({ title: 'Bỏ thay đổi chưa lưu?', confirmText: 'Bỏ thay đổi', cancelText: 'Ở lại', danger: true }))) return
    onClose()
  }
  return <ReportDialog label={title} onClose={() => void close()}>
    <form className={`modal-card kho-form ${wide ? 'is-wide' : ''}`} onSubmit={(e) => void submit(e)}>
      <h2>{title}</h2>
      <fieldset disabled={saving}>{children}</fieldset>
      {error && <p className="rep-error" role="alert">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn-secondary" disabled={saving} onClick={() => void close()}>{saveLabel === null ? 'Đóng' : 'Hủy'}</button>
        {saveLabel !== null && <button type="submit" className="btn-primary" disabled={saving || disabled}>{saving ? 'Đang lưu…' : saveLabel}</button>}
      </div>
    </form>
  </ReportDialog>
}

function GradeField({ value, onChange, empty = 'Chưa rõ lớp' }: { value: number | null; onChange: (value: number | null) => void; empty?: string }) {
  return <label className="field"><span>Lớp</span>
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{empty}</option>
      {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
    </select>
  </label>
}

function SuggestField({ label, value, onChange, options, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; options: (string | undefined)[]; placeholder: string
}) {
  const id = `kho-goi-y-${label}`
  return <label className="field"><span>{label}</span>
    <input type="text" list={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    <datalist id={id}>{[...new Set(options)].filter(Boolean).map((o) => <option key={o} value={o} />)}</datalist>
  </label>
}

const subjectsOf = ({ courses, chapters }: Shared) => [...courses, ...chapters].map((row) => row.subject)

function NameDialog({ title, label, initial, max, placeholder, note, save, ...shared }: Shared & {
  title: string; label: string; initial: string; max?: number; placeholder?: string; note?: string; save: (name: string) => Promise<KhoDone>
}) {
  const [name, setName] = useState(initial)
  return <FormDialog title={title} disabled={!name.trim() || name.trim() === initial} onClose={shared.onClose} onFailed={shared.onFailed}
    onSave={async () => shared.onDone(await save(name.trim()))}>
    <label className="field"><span>{label}</span>
      <input type="text" value={name} maxLength={max} placeholder={placeholder} onChange={(e) => setName(e.target.value)} />
    </label>
    {note && <p className="muted small">{note}</p>}
  </FormDialog>
}

function NewCourseDialog({ place, ...shared }: Shared & { place: Place }) {
  const [form, setForm] = useState({ title: '', grade: place.grade, subject: place.subject })
  return <FormDialog title="Thêm khóa" disabled={!form.title.trim()} onClose={shared.onClose} onFailed={shared.onFailed} onSave={async () => {
    const id = await shared.source.saveCourse(form)
    await shared.onDone({ message: `Đã thêm khóa “${form.title.trim()}”.`, reveal: { type: 'course', courseId: id } })
  }}>
    <label className="field"><span>Tên khóa</span>
      <input type="text" value={form.title} maxLength={80} placeholder="Ví dụ: Khóa cơ bản" onChange={(e) => setForm({ ...form, title: e.target.value })} />
    </label>
    <div className="kho-form-row">
      <GradeField value={form.grade} onChange={(grade) => setForm({ ...form, grade })} />
      <SuggestField label="Môn" value={form.subject} options={subjectsOf(shared)} placeholder="Ví dụ: Toán" onChange={(subject) => setForm({ ...form, subject })} />
    </div>
  </FormDialog>
}

function ChapterDialog({ chapter, place, ...shared }: Shared & { chapter?: Chapter; place: Place }) {
  const { source, staff, courses, chapters } = shared
  const [form, setForm] = useState({ title: chapter?.title ?? '', ...place })
  const [typedOrder, setTypedOrder] = useState(chapter ? String(chapter.sort_order) : null)
  const options = coursesFor(courses, staff, [form])
  const courseId = options.some((c) => c.id === form.courseId) ? form.courseId : ''
  const siblings = chapters.filter((c) => c.course_id === (courseId || LOOSE_MINE) && c.section === (form.section.trim() || NO_SECTION))
  const order = typedOrder ?? String(Math.max(0, ...siblings.map((c) => c.sort_order)) + 1)
  const home = chapter && !isLooseCourse(chapter.course_id!) ? courses.find((c) => c.id === chapter.course_id) : undefined
  const leaving = home && courseId !== home.id
  return <FormDialog title={chapter ? 'Sửa chủ đề' : 'Thêm chủ đề'} disabled={!form.title.trim()} onClose={shared.onClose} onFailed={shared.onFailed}
    onSave={async () => {
      if (leaving && !(await askConfirm({
        title: `Đưa chủ đề ra khỏi khóa “${home.title}”?`, message: LOSE_ACCESS, confirmText: 'Lưu', danger: true,
      }))) return
      const id = await source.saveChapter({ id: chapter?.id, title: form.title, grade: form.grade, subject: form.subject || null,
        courseId: courseId || null, section: form.section || null, order: Number(order) || 0 })
      await shared.onDone({ message: `Đã lưu chủ đề “${form.title.trim()}”.`,
        reveal: chapter ? undefined : { type: 'topic', courseId: courseId || LOOSE_MINE, chapterId: id } })
    }}>
    <label className="field"><span>Tên chủ đề</span>
      <input type="text" value={form.title} maxLength={200} placeholder="Ví dụ: Hàm số bậc nhất" onChange={(e) => setForm({ ...form, title: e.target.value })} />
    </label>
    <div className="kho-form-row">
      <GradeField value={form.grade} onChange={(grade) => setForm({ ...form, grade })} />
      <SuggestField label="Môn" value={form.subject} options={subjectsOf(shared)} placeholder="Ví dụ: Toán" onChange={(subject) => setForm({ ...form, subject })} />
    </div>
    <label className="field"><span>Khóa</span>
      <select value={courseId} onChange={(e) => setForm({ ...form, courseId: e.target.value })}>
        <option value="">Ngoài khóa</option>
        {options.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
      </select>
      <small className="muted">{leaving ? `Chủ đề sẽ ra khỏi khóa “${home.title}”.` : 'Chỉ hiện khóa của bạn cùng lớp và môn.'}</small>
    </label>
    <div className="kho-form-row is-order">
      <SuggestField label="Chương" value={form.section} placeholder="Ví dụ: Chương 2: Hàm số"
        options={chapters.filter((c) => c.course_id === (courseId || LOOSE_MINE) && c.section !== NO_SECTION).map((c) => c.section)}
        onChange={(section) => setForm({ ...form, section })} />
      <label className="field"><span>Thứ tự</span>
        <input type="number" value={order} onChange={(e) => setTypedOrder(e.target.value)} />
      </label>
    </div>
  </FormDialog>
}

function MoveChaptersDialog({ rows, what, section, ...shared }: Shared & { rows: Chapter[]; what: string; section?: string }) {
  const from = rows[0].course_id!
  const loose = isLooseCourse(from)
  const options = coursesFor(shared.courses, shared.staff, rows).filter((c) => c.id !== from)
  const [target, setTarget] = useState<string>()
  const chosen = target ?? options[0]?.id ?? ''
  const none = !options.length && loose
  return <FormDialog title={`Chuyển ${what}`} saveLabel="Chuyển" disabled={none} onClose={shared.onClose} onFailed={shared.onFailed} onSave={async () => {
    if (!loose && !(await askConfirm({ title: `Chuyển ${what} khỏi khóa hiện tại?`, message: LOSE_ACCESS, confirmText: 'Chuyển', danger: true }))) return
    await shared.source.updateChapters(rows.map((r) => r.id), { courseId: chosen || null })
    await shared.onDone({ message: `Đã chuyển ${what}.`, reveal: section ? { type: 'section', courseId: chosen || LOOSE_MINE, section } : undefined })
  }}>
    {none ? <p>Chưa có khóa nào của bạn cùng lớp và môn. Hãy thêm khóa trước.</p> : <label className="field"><span>Chuyển tới</span>
      <select value={chosen} onChange={(e) => setTarget(e.target.value)}>
        {options.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        {!loose && <option value="">Ngoài khóa</option>}
      </select>
      <small className="muted">Chỉ hiện khóa của bạn cùng lớp và môn.</small>
    </label>}
  </FormDialog>
}

const whereOf = (ch: Chapter) => [ch.grade && `Lớp ${ch.grade}`, ch.subject, ch.section, !ch.owner_id && 'Kho chung'].filter(Boolean).join(' · ')
const LIST_LIMIT = 30

/** Ô tìm (không cần gõ dấu) + danh sách chủ đề để bấm chọn */
function ChapterPicker({ chapters, selected, onPick }: { chapters: Chapter[]; selected?: string; onPick: (ch: Chapter) => void }) {
  const [query, setQuery] = useState('')
  const words = plain(query).split(/\s+/).filter(Boolean)
  const found = chapters.filter((ch) => words.every((w) => plain(`${ch.title} ${whereOf(ch)}`).includes(w)))
  return <div className="kho-picker">
    <input type="search" value={query} placeholder="Tìm chủ đề, chương, môn" aria-label="Tìm chủ đề" onChange={(e) => setQuery(e.target.value)} />
    <div className="kho-picker-list">
      {found.slice(0, LIST_LIMIT).map((ch) => (
        <button key={ch.id} type="button" aria-pressed={selected === undefined ? undefined : selected === ch.id} onClick={() => onPick(ch)}>
          <strong>{ch.title}</strong><small>{whereOf(ch)}</small>
        </button>
      ))}
      {!found.length && <p className="muted small">Không có chủ đề phù hợp.</p>}
      {found.length > LIST_LIMIT && <p className="muted small">Còn {found.length - LIST_LIMIT} chủ đề, gõ thêm để tìm.</p>}
    </div>
  </div>
}

const firstRows = (chapters: Chapter[]) => [...new Map(chapters.map((ch) => [ch.id, ch])).values()]

function LinksDialog({ course, ...shared }: Shared & { course: Course }) {
  const { source, chapters } = shared
  const [saved, setSaved] = useState<CourseLink[] | null>(null)
  const [rows, setRows] = useState<{ chapterId: string; title: string; label: string }[]>([])
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    let live = true
    setLoadError('')
    source.courseLinks(course.id).then((list) => {
      if (!live) return
      setSaved(list)
      setRows(list.map(({ chapterId, title, label }) => ({ chapterId, title, label: label ?? '' })))
    }, (e) => { if (live) setLoadError(errMsg(e)) })
    return () => { live = false }
  }, [source, course.id, attempt])
  const before = saved?.map((l) => [l.chapterId, l.label ?? ''])
  const dirty = Boolean(saved) && JSON.stringify(before) !== JSON.stringify(rows.map((r) => [r.chapterId, r.label.trim()]))
  const linked = new Set(saved?.map((l) => l.chapterId))
  const own = new Set(chapters.filter((ch) => ch.course_id === course.id && !linked.has(ch.id)).map((ch) => ch.id))
  const free = firstRows(chapters).filter((ch) => !own.has(ch.id) && !rows.some((r) => r.chapterId === ch.id))
  const move = (i: number, step: number) => setRows((list) => {
    const next = [...list]
    ;[next[i], next[i + step]] = [next[i + step], next[i]]
    return next
  })
  return <FormDialog wide title={`Chủ đề lấy từ Kho vào “${course.title}”`} disabled={!saved || !dirty} dirty={dirty}
    onClose={shared.onClose} onFailed={shared.onFailed} onSave={async () => {
      const gone = saved!.filter((l) => !rows.some((r) => r.chapterId === l.chapterId))
      if (gone.length && !(await askConfirm({
        title: gone.length === 1 ? `Gỡ “${gone[0].title}” khỏi khóa?` : `Gỡ ${gone.length} chủ đề khỏi khóa?`,
        message: `${LOSE_ACCESS} Chủ đề vẫn còn trong Kho.`, confirmText: 'Gỡ và lưu', danger: true,
      }))) return
      await source.setCourseLinks(course.id, rows.map((r) => ({ chapterId: r.chapterId, label: r.label.trim() || null })))
      await shared.onDone({ message: `Đã lưu chủ đề của khóa “${course.title}”.` })
    }}>
    {loadError ? <p role="alert">Không đọc được danh sách nên chưa sửa được. {loadError}{' '}
      <button type="button" className="btn-link" onClick={() => setAttempt((n) => n + 1)}>Thử lại</button></p>
      : !saved ? <p className="muted">Đang tải…</p> : <>
        <p className="muted small">Học sinh có khóa thấy các chủ đề này cùng nhãn buổi. Chủ đề của riêng khóa thì xếp ở ô “Thứ tự” khi sửa chủ đề.</p>
        <button type="button" className="btn-secondary btn-sm" aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
          <Icon name={adding ? 'chevronDown' : 'plus'} size={14} /> Lấy chủ đề có sẵn từ Kho
        </button>
        {adding && <ChapterPicker chapters={free} onPick={(ch) => setRows((list) => [...list, { chapterId: ch.id, title: ch.title, label: '' }])} />}
        {!rows.length && <p className="muted small">Khóa chưa lấy chủ đề nào từ Kho.</p>}
        <ol className="kho-links">
          {rows.map((row, i) => (
            <li key={row.chapterId}>
              <span className="kho-link-order">
                <button type="button" className="icon-btn icon-btn-sm" disabled={i === 0} aria-label={`Đưa “${row.title}” lên`} onClick={() => move(i, -1)}><Icon name="arrowUp" size={14} /></button>
                <button type="button" className="icon-btn icon-btn-sm" disabled={i === rows.length - 1} aria-label={`Đưa “${row.title}” xuống`} onClick={() => move(i, 1)}><Icon name="arrowDown" size={14} /></button>
              </span>
              <strong>{row.title}</strong>
              <input type="text" value={row.label} maxLength={80} placeholder="Nhãn, ví dụ: Buổi 3 · 12/11" aria-label={`Nhãn của “${row.title}”`}
                onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
                onChange={(e) => setRows((list) => list.map((r) => r.chapterId === row.chapterId ? { ...r, label: e.target.value } : r))} />
              <button type="button" className="btn-secondary btn-sm" aria-label={`Gỡ “${row.title}”`}
                onClick={() => setRows((list) => list.filter((r) => r.chapterId !== row.chapterId))}>Gỡ</button>
            </li>
          ))}
        </ol>
      </>}
  </FormDialog>
}

const OUTLINE_EXAMPLE = `Lớp 9 · Toán
Chương 1: Căn bậc hai
- Bài 1: Căn bậc hai số học
- Bài 2: Rút gọn biểu thức chứa căn
Chương 2: Hàm số bậc nhất
- Bài 1: Đồ thị hàm số y = ax + b

Lớp 9 · Ngữ văn
Chương 1: Truyện trung đại
- Bài 1: Chuyện người con gái Nam Xương`
const STATE_LABEL: Record<OutlineItem['state'], string> = { known: 'Đã có', new: 'Mới', 'no-grade': 'Thiếu lớp' }

function OutlineDialog({ place, ...shared }: Shared & { place: Place }) {
  const [text, setText] = useState('')
  const [grade, setGrade] = useState(place.grade)
  const [subject, setSubject] = useState(place.subject)
  const { rows, warnings, fresh } = useMemo(() => readOutline(text, { grade, subject: subject.trim() }, shared.chapters), [text, grade, subject, shared.chapters])
  return <FormDialog wide title="Nhập mục lục" dirty={Boolean(text.trim())} disabled={!fresh.length}
    saveLabel={fresh.length ? `Tạo ${fresh.length} chủ đề` : 'Tạo chủ đề'} onClose={shared.onClose} onFailed={shared.onFailed} onSave={async () => {
      const { added } = await shared.source.importOutline(fresh)
      await shared.onDone({ message: `Đã tạo ${added} chủ đề, nằm ở “Chương ngoài khóa”.`, reveal: added ? { type: 'course', courseId: LOOSE_MINE } : undefined })
    }}>
    <div className="kho-form-row">
      <GradeField value={grade} onChange={setGrade} empty="Lấy theo đoạn dán" />
      <SuggestField label="Môn" value={subject} options={subjectsOf(shared)} placeholder="Lấy theo đoạn dán" onChange={setSubject} />
    </div>
    <div className="kho-outline">
      <div className="field">
        <span className="kho-outline-head"><label htmlFor="kho-muc-luc">Dán mục lục</label>
          {!text && <button type="button" className="btn-link" onClick={() => setText(OUTLINE_EXAMPLE)}>Điền ví dụ</button>}</span>
        <textarea id="kho-muc-luc" value={text} spellCheck={false} placeholder={OUTLINE_EXAMPLE} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="field">
        <span>Xem trước</span>
        <div className="kho-outline-preview" aria-live="polite">
          {!rows.length && <p className="muted small">Dòng “Lớp 9 · Toán” chọn lớp và môn. Dòng “Chương…” là chương. Dòng có gạch đầu dòng là chủ đề.</p>}
          {rows.map((row, i) => {
            const head = `${row.grade ? `Lớp ${row.grade}` : 'Chưa rõ lớp'} · ${row.subject || 'Chưa rõ môn'}`
            const last = rows[i - 1]
            const newHead = !last || last.grade !== row.grade || last.subject !== row.subject
            return <div key={row.line}>
              {newHead && <h3>{head}</h3>}
              {(newHead || last.section !== row.section) && <h4>{row.section || NO_SECTION}</h4>}
              <p><span>{row.title}</span><span className={`pill is-${row.state}`}>{STATE_LABEL[row.state]}</span></p>
            </div>
          })}
        </div>
      </div>
    </div>
    {warnings.length > 0 && <ul className="kho-outline-warn">{warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
  </FormDialog>
}

function MoveItemsDialog({ count, chapterId, folders, onMove, ...shared }: Shared & Extract<KhoDialog, { type: 'move-items' }>) {
  const [to, setTo] = useState<MoveTarget | null>(null)
  const topics = firstRows(shared.chapters).filter((ch) => isMine(ch, shared.staff) && ch.id !== chapterId)
  const choice = (label: string, value: MoveTarget) => <button key={JSON.stringify(value)} type="button" aria-pressed={JSON.stringify(to) === JSON.stringify(value)}
    onClick={() => setTo(value)}><strong>{label}</strong></button>
  return <FormDialog title={`Chuyển ${count} bài`} saveLabel="Chuyển" disabled={!to} onClose={shared.onClose} onFailed={shared.onFailed} onSave={() => onMove(to!)}>
    {folders.length > 0 && <div className="field"><span>Thư mục trong chủ đề này</span>
      <div className="kho-picker-list is-short">{folders.map((f) => choice(f.name, { folderId: f.id }))}{choice('Chưa xếp thư mục', { folderId: null })}</div>
    </div>}
    <div className="field"><span>Chủ đề khác</span>
      <div className="kho-picker-list is-short">{choice('Chưa xếp chủ đề', { chapterId: null })}</div>
      <ChapterPicker chapters={topics} selected={to && 'chapterId' in to ? to.chapterId ?? '' : ''} onPick={(ch) => setTo({ chapterId: ch.id })} />
      <small className="muted">Sang chủ đề khác thì bài đi theo khóa của chủ đề mới.</small>
    </div>
  </FormDialog>
}

const toggled = (list: string[], ids: string[], on: boolean) => on ? [...new Set([...list, ...ids])] : list.filter((id) => !ids.includes(id))

/** Báo bài trong khóa: chỉ hiện bài còn em chưa được báo. Báo rồi không rút được nên có nhiều bài thì chỉ tích sẵn khi giáo viên bấm báo cả chủ đề, cả chương. */
function NotifyDialog({ title, items, all, ...shared }: Shared & Extract<KhoDialog, { type: 'notify' }>) {
  const { source } = shared
  const { data, loading, error, reload } = useAsync(() => Promise.all([source.courseNotifyOptions(items.map(itemRef)), source.roster()]), []) as {
    data: [NotifyRow[], Awaited<ReturnType<TeacherData['roster']>>] | null; loading: boolean; error: string | null; reload: () => void
  }
  const [picked, setPicked] = useState(all || items.length === 1 ? items.map((m) => m.id) : [])
  const [skipped, setSkipped] = useState<string[]>([])
  const rows = data?.[0].filter((r) => r.studentIds.length) ?? []
  const rowIds = rows.map((r) => r.item.id)
  const allPicked = rowIds.every((id) => picked.includes(id))
  const send = notifyTargets(rows, picked, skipped)
  const people = send.students.map((id) => data?.[1].students.find((s) => s.id === id) ?? { id, name: 'Học sinh chưa rõ tên', className: '' })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  const classes = [...new Set(people.map((s) => s.className))].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }))
  return <FormDialog title={`Báo học sinh: “${title}”`} saveLabel={rows.length ? `Báo ${send.studentIds.length} em` : null} disabled={!send.studentIds.length}
    onClose={shared.onClose} onFailed={() => { reload(); shared.onFailed() }} onSave={async () => {
      const { notified } = await source.notifyCourseItems(send.items, send.studentIds)
      if (!notified) throw new Error('Chưa báo thêm em nào: các em vừa được báo hoặc vừa làm bài rồi.')
      await shared.onDone({ message: `Đã báo ${notified} em.` })
    }}>
    {error ? <p role="alert">{error}{' '}<button type="button" className="btn-link" onClick={reload}>Thử lại</button></p>
      : loading ? <p className="muted" role="status">Đang tải…</p>
      : !items.length ? <p role="status">Chưa có bài nào để báo. Bài đang ẩn với học sinh cũng không báo được.</p>
      : !rows.length ? <p role="status">Không còn em nào để báo. Các em có khóa đã được báo hoặc đã làm bài, hoặc khóa chưa giao cho em nào.</p>
      : <>
        <p className="small">Các em thấy bài ở Bài cần làm và được chuông báo. Đã báo thì không rút lại được.</p>
        <div className="kho-notify" role="group" aria-label="Bài cần báo">
          {rows.length > 1 && <label className="is-head"><input type="checkbox" checked={allPicked}
            onChange={(e) => setPicked(e.target.checked ? rowIds : [])} /><strong>Tất cả {rows.length} bài</strong></label>}
          {rows.map((r) => <label key={r.item.id}><input type="checkbox" checked={picked.includes(r.item.id)}
            onChange={(e) => setPicked((list) => toggled(list, [r.item.id], e.target.checked))} />
            <span>{items.find((m) => m.id === r.item.id)?.title}</span><small className="muted">{r.studentIds.length} em chưa được báo</small></label>)}
        </div>
        {people.length ? <div className="kho-notify" role="group" aria-label="Báo cho">
          {classes.map((name) => {
            const group = people.filter((s) => s.className === name)
            const ids = group.map((s) => s.id)
            return <Fragment key={name}>
              <label className="is-head"><input type="checkbox" checked={ids.every((id) => !skipped.includes(id))}
                onChange={(e) => setSkipped((list) => toggled(list, ids, !e.target.checked))} /><strong>{name || 'Chưa xếp nhóm'} ({ids.length} em)</strong></label>
              {group.map((s) => <label key={s.id}><input type="checkbox" checked={!skipped.includes(s.id)}
                onChange={(e) => setSkipped((list) => toggled(list, [s.id], !e.target.checked))} /><span>{s.name}</span></label>)}
            </Fragment>
          })}
        </div> : <p className="muted small">Chọn bài để thấy các em sẽ được báo.</p>}
      </>}
  </FormDialog>
}

export default function KhoDialogs({ dialog, ...shared }: Shared & { dialog: KhoDialog }) {
  const { source } = shared
  switch (dialog.type) {
    case 'course': {
      const { course } = dialog
      return course ? <NameDialog {...shared} title="Đổi tên khóa" label="Tên khóa" initial={course.title} max={80} save={async (title) => {
        await source.saveCourse({ id: course.id, title })
        return { message: `Đã đổi tên khóa thành “${title}”.` }
      }} /> : <NewCourseDialog {...shared} place={dialog.place} />
    }
    case 'chapter': return <ChapterDialog {...shared} chapter={dialog.chapter} place={dialog.place} />
    case 'section': return <NameDialog {...shared} title="Đổi tên chương" label="Tên chương" initial={dialog.section}
      note={dialog.others ? `${dialog.others} chủ đề lấy từ Kho vẫn giữ tên chương cũ.` : undefined}
      save={async (section) => {
        await source.updateChapters(dialog.ids, { section })
        return { message: `Đã đổi tên chương thành “${section}”.`, reveal: { type: 'section', courseId: dialog.courseId, section } }
      }} />
    case 'move-chapters': return <MoveChaptersDialog {...shared} {...dialog} />
    case 'links': return <LinksDialog {...shared} course={dialog.course} />
    case 'folder': return <NameDialog {...shared} title={dialog.folder ? 'Đổi tên thư mục' : 'Thêm thư mục'} label="Tên thư mục"
      initial={dialog.folder?.name ?? ''} max={80} placeholder="Ví dụ: Lý thuyết" save={async (name) => {
        await source.saveFolder({ id: dialog.folder?.id, chapterId: dialog.chapterId, name })
        return { message: `Đã lưu thư mục “${name}”.`, reveal: dialog.onSaved }
      }} />
    case 'outline': return <OutlineDialog {...shared} place={dialog.place} />
    case 'move-items': return <MoveItemsDialog {...shared} {...dialog} />
    case 'notify': return <NotifyDialog {...shared} {...dialog} />
    case 'result': return <ReportDialog label={dialog.title} onClose={shared.onClose}>
      <div className="modal-card rep-confirm kho-confirm">
        <h2>{dialog.title}</h2>
        <ul className="kho-failed">{dialog.failed.map((f) => <li key={f.id}><strong>{f.title || 'Bài không còn trong Kho'}</strong><span>{f.reason}</span></li>)}</ul>
        <div className="modal-actions"><button type="button" className="btn-primary" onClick={shared.onClose}>Đã hiểu</button></div>
      </div>
    </ReportDialog>
  }
}
