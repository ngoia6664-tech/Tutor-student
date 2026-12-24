import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import Markdown from '../../components/Markdown.jsx'
import type { LibraryExercise, ReportedQuestion, ReportStatus } from '../../lib/teacherData'
import Icon from '../components/Icon'
import ReportEditDialog from '../components/ReportEditDialog'
import { useDataMode } from '../components/DataMode'
import { questionKey, reportLocation, reportQuestionLabel, reportShortLocation, reportsInTab } from '../utils/reportedQuestions'
import type { ReportsState } from '../utils/useReportedQuestions'
import '../styles/reports.css'

const KIND_LABEL: Record<LibraryExercise['kind'], string> = { mcq: 'Trắc nghiệm', true_false: 'Đúng / Sai', short: 'Trả lời ngắn', fill_blank: 'Điền khuyết', essay: 'Tự luận' }
const date = (value: string) => new Date(value).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
export type ReportsLeaveGuard = MutableRefObject<((proceed: () => void) => void) | null>

export function ReportExercise({ exercise, preview = false, showAnswers = true }: { exercise: LibraryExercise; preview?: boolean; showAnswers?: boolean }) {
  const { kind, options, correct } = exercise
  const record = correct && typeof correct === 'object' ? correct : {}
  return <div className="rep-exercise">
    <Markdown images={exercise.images}>{exercise.question_md}</Markdown>
    {options?.length ? <div className={kind === 'mcq' ? 'rep-options' : 'rep-statements'}>
      {options.map((o, i) => <div key={o.id ?? o.label ?? i} className={`rep-option ${showAnswers && kind === 'mcq' && correct === o.label ? 'is-correct' : ''}`}>
        <strong>{showAnswers && kind === 'mcq' && correct === o.label ? '✓ ' : ''}{o.label ?? o.id}.</strong>
        <div><Markdown>{kind === 'mcq' ? o.text : o.statement}</Markdown>
          {showAnswers && kind !== 'mcq' && <div className="rep-answer">Đáp án: {kind === 'true_false' ? record[o.id!] === true || record[o.id!] === 'true' ? 'Đúng' : record[o.id!] === false || record[o.id!] === 'false' ? 'Sai' : 'Chưa có' : String(record[o.id!] ?? 'Chưa có')}</div>}
        </div>
      </div>)}
    </div> : showAnswers && kind === 'short' && <div className="rep-option is-correct"><strong>Đáp án:</strong><Markdown>{String(correct ?? '')}</Markdown></div>}
    {showAnswers && (exercise.answer_md || exercise.method_md) && (preview ? <div className="rep-solution">
      {exercise.answer_md && <><strong>Đáp án</strong><Markdown>{exercise.answer_md}</Markdown></>}
      {exercise.method_md && <><strong>Lời giải</strong><Markdown>{exercise.method_md}</Markdown></>}
    </div> : <details className="rep-solution"><summary>Đáp án / Lời giải</summary>
      {exercise.answer_md && <Markdown>{exercise.answer_md}</Markdown>}
      {exercise.method_md && <Markdown>{exercise.method_md}</Markdown>}
    </details>)}
  </div>
}

export default function ReportsPage({ reports, onToast, targetKey, leaveGuardRef }: {
  reports: ReportsState; onToast: (msg: string) => void; targetKey?: string; leaveGuardRef: ReportsLeaveGuard
}) {
  const { real } = useDataMode()
  const data = reports.data ?? []
  const [tab, setTab] = useState<'open' | 'done'>('open')
  const [subject, setSubject] = useState('all')
  const [selectedId, setSelectedId] = useState(targetKey ?? '')
  const [editing, setEditing] = useState<ReportedQuestion | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState('')
  const detailRef = useRef<HTMLElement>(null)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  const appliedTarget = useRef<string | undefined>(undefined)
  useEffect(() => setHeaderSlot(document.getElementById('reports-header-slot')), [])
  useEffect(() => {
    if (!targetKey || appliedTarget.current === targetKey) return
    const q = data.find((q) => questionKey(q) === targetKey)
    if (q) { appliedTarget.current = targetKey; setSelectedId(targetKey); setSubject('all'); setTab(reportsInTab(q, 'open').length ? 'open' : 'done') }
  }, [targetKey, data])
  const waitingCount = data.filter((q) => reportsInTab(q, 'open').length).length
  const inTab = data.filter((q) => reportsInTab(q, tab).length)
  const list = inTab.filter((q) => subject === 'all' || JSON.stringify(q.subject) === subject)
  const selection = useRef<{ item: ReportedQuestion; tab: string; subject: string } | null>(null)
  const found = list.find((q) => questionKey(q) === selectedId)
  const kept = selection.current
  const item = found ?? (kept && questionKey(kept.item) === selectedId && kept.tab === tab && kept.subject === subject ? kept.item : list[0])
  if (item) selection.current = { item, tab, subject }
  const shownReports = item ? reportsInTab(item, tab) : []
  useEffect(() => { if (item) setSelectedId(questionKey(item)) }, [item])
  const guard = (action: () => void) => { if (!busyRef.current) { setError(''); if (leaveGuardRef.current) leaveGuardRef.current(action); else action() } }
  async function move(status: ReportStatus) {
    if (!item || busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    try {
      await reports.resolve(shownReports.map((r) => r.id), status)
      selection.current = null; setSelectedId('')
      onToast(`${status === 'open' ? 'Đã đưa về Chờ xem' : status === 'fixed' ? 'Đã đánh dấu đã sửa' : 'Đã ghi nhận câu không lỗi'}: ${reportQuestionLabel(item.questionNo)}.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa lưu được trạng thái. Hãy thử lại.') }
    finally { busyRef.current = false; setBusy(false) }
  }
  return <div className="page-block reports-viewport">
    {headerSlot && createPortal(<>
      <h1 className="reports-header-title">Báo lỗi đề</h1>
      <button type="button" className="btn-secondary btn-sm" disabled={reports.loading} onClick={() => void reports.reload()}>{reports.loading ? "Đang tải…" : "Làm mới"}</button>
      <div className="subtabs-row lib-subtabs">{(['open', 'done'] as const).map((k) => <button key={k} type="button" className={`subtab-pill ${tab === k ? 'is-active' : ''}`} aria-pressed={tab === k} disabled={busy} onClick={() => guard(() => setTab(k))}>
        {k === 'open' ? `Chờ xem ${reports.data ? waitingCount : '—'}` : 'Đã xử lý'}
      </button>)}</div>
    </>, headerSlot)}
    <section className="panel rep-list-col" aria-label="Câu bị báo lỗi">
      {reports.error && <p role="alert">{reports.error}</p>}
      <select aria-label="Lọc theo môn" value={subject} disabled={busy} onChange={(e) => { const value = e.target.value; guard(() => setSubject(value)) }}>
        <option value="all">Tất cả các môn</option>
        {[...new Set(data.map((q) => q.subject))].map((s) => <option key={JSON.stringify(s)} value={JSON.stringify(s)}>{s ?? 'Chưa rõ môn'}</option>)}
      </select>
      <div className="rep-list-scroll">
        {reports.loading && <p role="status">Đang tải báo lỗi đề…</p>}
        {list.map((q) => <button key={questionKey(q)} type="button" disabled={busy} className={`rep-row ${q === item ? 'is-active' : ''}`} aria-current={q === item} onClick={() => guard(() => {
          setSelectedId(questionKey(q)); if (window.matchMedia('(max-width: 640px)').matches) detailRef.current?.scrollIntoView()
        })}>
          <span className="rep-row-top"><strong>{reportQuestionLabel(q.questionNo)}</strong><span className={`pill ${tab === 'open' ? 'report-card-alert-badge' : 'is-ok'}`}>{tab === 'open' ? `${reportsInTab(q, tab).length} báo lỗi` : reportsInTab(q, tab).some((r) => r.status === 'fixed') ? 'Đã sửa' : 'Không lỗi'}</span></span>
          <small>{q.assignmentTitle}</small>
          {reportShortLocation(q) && <small className="rep-where-short">{reportShortLocation(q)}</small>}
        </button>)}
      </div>
      {!real && <small className="rep-mock-note">Bản thử: dữ liệu mẫu, lưu trong phiên này.</small>}
    </section>
    <section className="panel rep-detail-col" ref={detailRef} aria-label="Chi tiết câu bị báo lỗi">
      {reports.loading && !reports.data ? <div className="rep-empty" role="status">Đang tải báo lỗi đề…</div> : reports.error && !item ? <div className="rep-empty"><p role="alert">{reports.error}</p><button type="button" className="btn-secondary" onClick={() => void reports.reload()}>Thử lại</button></div> : !item ? <div className="rep-empty"><strong>{tab === 'open' ? 'Không còn câu nào chờ xem' : 'Chưa có câu nào đã xử lý'}.</strong>
        <button type="button" className="btn-secondary btn-sm" onClick={() => subject === 'all' ? setTab(tab === 'open' ? 'done' : 'open') : setSubject('all')}>{subject !== 'all' ? 'Xem tất cả các môn' : tab === 'open' ? 'Xem câu đã xử lý' : 'Về Chờ xem'}</button>
      </div> : <>
        <header className="rep-detail-head"><strong>{reportQuestionLabel(item.questionNo)}</strong><span>{!reportLocation(item) && `${item.assignmentTitle} · ${item.subject ?? 'Chưa rõ môn'} · `}{KIND_LABEL[item.exercise.kind]}</span>
          {reportLocation(item) && <p className="rep-where"><span className="rep-where-label">Vị trí: </span>{reportLocation(item)}</p>}
        </header>
        {!found && selectedId && !reports.loading && !reports.error && <p role="status">Câu đang xem không còn trong danh sách mới.</p>}
        <div className="rep-detail-scroll" key={questionKey(item)}>
          <div className={`rep-complaints ${tab === 'open' ? 'is-open' : ''}`}><h2>{shownReports.length} báo lỗi</h2>{shownReports.map((r) => <blockquote key={r.id}><Markdown>{r.note}</Markdown><small>{r.studentName} · {date(r.createdAt)}{r.resolvedAt && ` · ${r.status === 'fixed' ? 'Đã sửa' : 'Không lỗi'} ${date(r.resolvedAt)}`}</small></blockquote>)}</div>
          <ReportExercise exercise={item.exercise} />
        </div>
        {!item.canEdit && <p className="rep-lock" role="note">{item.lockReason || 'Bạn không có quyền sửa câu này.'}</p>}
        {error && <p className="rep-error" role="alert">{error}</p>}
        <footer className="rep-footer"><button type="button" className="btn-secondary" disabled={!item.canEdit || busy} title={item.lockReason ?? undefined} onClick={() => setEditing(item)}><Icon name="edit" size={14} /> Sửa câu</button><span className="rep-footer-gap" />
          {tab === 'open' ? <><button type="button" className="btn-secondary" disabled={busy} onClick={() => void move('dismissed')}>Câu không lỗi</button><button type="button" className="btn-primary" disabled={busy} onClick={() => void move('fixed')}><Icon name="check" size={14} /> {busy ? 'Đang lưu…' : 'Đã sửa'}</button></> : <button type="button" className="btn-primary" disabled={busy} onClick={() => void move('open')}>{busy ? 'Đang lưu…' : 'Mở lại'}</button>}
        </footer>
      </>}
    </section>
    {editing && <ReportEditDialog item={editing} real={real} onSave={reports.save} onClose={() => setEditing(null)} onToast={onToast} leaveGuardRef={leaveGuardRef} />}
  </div>
}
