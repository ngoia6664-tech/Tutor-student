import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useAsync } from '../../lib/useAsync.js'
import { useCrumb } from '../../lib/crumbs.js'
import { supabase } from '../../lib/supabase.js'
import { fetchStudentReport, STATE_LABEL, STATE_TONE } from '../../lib/studentReport.js'
import { fetchChapters } from '../../lib/chapters.js'
import { formatDate, formatDateTime, TYPE_LABEL } from '../../lib/format.js'
import { minutesUsed, viNum } from '../../lib/exam.js'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'
import ScoreChart from '../../components/ScoreChart.jsx'
import { inChapter, NO_CHAPTER, toPoints } from '../../lib/scoreChart.js'
import { EditStudent } from './TutorStudents.jsx'
import { fetchStreak, setStreak } from '../../lib/streakBackup.js'
import { notifyDone, notifyError } from '../../lib/dialog.js'
import { errMsg } from '../../lib/errors.js'
import { groupLabel } from '../../lib/studentGroups.js'

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chưa nộp' },
  { key: 'done', label: 'Chờ chấm' },
  { key: 'checked', label: 'Đã chấm' },
]
const matchFilter = (r, f) => f === 'all' || (f === 'pending' ? r.state === 'todo' || r.state === 'overdue' : r.state === f)

// Trang một học sinh: tổng quan, điểm từng bài, bài giảng đã giao
export default function StudentDetail() {
  const { id } = useParams()
  const isAdmin = useAuth().profile?.role === 'admin' // sửa chuỗi + hồ sơ (tên, lớp, môn): chỉ admin
  const [tab, setTab] = useState('assignments')
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(false)
  // Chủ đề đang lọc (bấm ở "Điểm theo chủ đề"): giữ trên URL ?chuong= để quay về từ Thư viện vẫn còn
  const [params, setParams] = useSearchParams()
  const chapter = params.get('chuong')
  const setChapter = (cid) => setParams(cid ? { chuong: cid } : {}, { replace: true })

  const { data, loading, error, reload } = useAsync(async () => {
    const [report, chapters, streak, study] = await Promise.all([
      fetchStudentReport(id),
      fetchChapters(),
      fetchStreak(id).catch(() => null), // chưa chạy schema.sql / lỗi mạng: ẩn khối chuỗi, không chặn trang
      // Chủ đề đang học (học sinh tự đánh dấu / bài tập đang làm). Chưa chạy lại schema.sql thì bỏ qua
      supabase.from('profiles').select('study_chapter_id, study_chapter_at').eq('id', id).maybeSingle().then(({ data }) => data),
    ])
    return { ...report, study, streak, chapterById: new Map(chapters.map((c) => [c.id, c])) }
  }, [id])
  useCrumb(data?.student?.full_name) // tên học sinh cho dải đường đi của khung giáo viên mới

  if (loading && !data) return <Loading />
  if (error)
    return (
      <div>
        <ErrorBox message={error} onRetry={reload} />
        <Link to="/teacher/students">← Về danh sách học sinh</Link>
      </div>
    )

  const { student: s, assignments, lessons, summary: sum, chapterById, study, streak } = data
  const studyChapter = study?.study_chapter_id ? chapterById.get(study.study_chapter_id) : null
  const chapterName = (cid) => chapterById.get(cid)?.title || ''
  const inCh = assignments.filter((r) => inChapter(r.assignment.chapter_id, chapter))
  const rows = inCh.filter((r) => matchFilter(r, filter))
  const countOf = (f) => inCh.filter((r) => matchFilter(r, f)).length
  const chapterLabel = chapter === NO_CHAPTER ? 'Bài khác' : chapterName(chapter) || 'Chủ đề'

  return (
    <div>
      <Link to="/teacher/students" className="small">
        ← Học sinh
      </Link>
      <div className="card student-head" style={{ marginTop: '0.5rem' }}>
        <div className="student-avatar" aria-hidden="true">
          {(s.full_name || '?').trim().charAt(0).toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0 }}>{s.full_name || '(chưa đặt tên)'}</h1>
          <div className="row" style={{ marginTop: '0.35rem' }}>
            <span className="badge">{s.group_name ? groupLabel(s.group_name) : 'Chưa có nhóm'}</span>
            <span className="badge">{s.grade ? `Lớp ${s.grade}` : 'Chưa rõ lớp'}</span>
            {s.subjects?.length > 0 && <span className="badge">{s.subjects.join(', ')}</span>}
          </div>
          <p className="small study-now-line">
            📍{' '}
            {studyChapter ? (
              <>
                Đang học: {studyChapter.section && <>{studyChapter.section} › </>}
                <Link to={`/teacher/library/${studyChapter.id}`}>
                  <b>{studyChapter.title}</b>
                </Link>
                {study.study_chapter_at && <span className="muted"> · cập nhật {formatDateTime(study.study_chapter_at)}</span>}
              </>
            ) : (
              <span className="muted">Chưa đánh dấu chủ đề đang học</span>
            )}
          </p>
        </div>
        <button type="button" className="btn btn-small" onClick={() => setEditing((v) => !v)}>
          <Icon name="edit" />
          {isAdmin ? 'Sửa' : 'Nhóm'}
        </button>
      </div>

      {editing && (
        <EditStudent
          student={s}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            reload()
          }}
        />
      )}

      <div className="stat-grid">
        <Stat label="Điểm trung bình" value={sum.avg === null ? '—' : viNum(sum.avg)} note={sum.checked ? `${sum.checked} bài đã chấm` : 'Chưa có bài chấm'} tone="primary" />
        <Stat label="Đã nộp" value={`${sum.submitted}/${sum.total}`} note={sum.submitRate === null ? 'Chưa giao bài' : `${sum.submitRate}% bài được giao`} />
        <Stat label="Chờ chấm" value={sum.done} note={sum.done ? 'Cần bạn chấm' : 'Không có'} tone={sum.done ? 'primary' : ''} />
        <Stat
          label="Chưa nộp"
          value={sum.todo + sum.overdue}
          note={sum.overdue ? `${sum.overdue} bài quá hạn` : 'Không có bài quá hạn'}
          tone={sum.overdue ? 'danger' : ''}
        />
        <Stat label="Bài giảng" value={sum.lessons} note="đã giao" />
      </div>

      {streak && isAdmin && <StreakEdit studentId={id} streak={streak} onSaved={reload} />}

      <ScoreChart
        points={toPoints(assignments, { linkOf: (aid) => `/teacher/assignments/${aid}?hs=${id}`, chapterOf: (r) => chapterName(r.assignment.chapter_id) })}
        voice="tutor"
        chapterById={chapterById}
        chapter={chapter}
        onChapter={setChapter}
        chapterLink={(cid) => `/teacher/library/${cid}`}
        backState={{ backTo: `/teacher/students/${id}${chapter ? `?chuong=${chapter}` : ''}`, backLabel: s.full_name || 'học sinh' }}
      />

      <div className="tabs" style={{ margin: '0.5rem 0 1rem' }}>
        <button type="button" className={tab === 'assignments' ? 'tab active' : 'tab'} onClick={() => setTab('assignments')}>
          <Icon name="assignment" /> Bài tập ({assignments.length})
        </button>
        <button type="button" className={tab === 'lessons' ? 'tab active' : 'tab'} onClick={() => setTab('lessons')}>
          <Icon name="lesson" /> Bài giảng ({lessons.length})
        </button>
      </div>

      {tab === 'assignments' && (
        <>
          {chapter && (
            <div className="score-chart-filter" style={{ marginBottom: '0.6rem' }}>
              <span className="score-chart-filter-chip">
                Chủ đề: <b>{chapterLabel}</b>
                <button type="button" onClick={() => setChapter(null)} aria-label="Bỏ lọc chủ đề" title="Xem tất cả">
                  ✕
                </button>
              </span>
            </div>
          )}
          <div className="chips" style={{ marginBottom: '0.8rem' }}>
            {FILTERS.map((f) => (
              <button key={f.key} type="button" className={filter === f.key ? 'chip active' : 'chip'} onClick={() => setFilter(f.key)}>
                {f.label} ({countOf(f.key)})
              </button>
            ))}
          </div>
          {assignments.length === 0 && <div className="empty">Chưa giao bài tập nào cho học sinh này.</div>}
          {assignments.length > 0 && rows.length === 0 && <div className="empty">Không có bài nào ở mục này.</div>}
          {rows.length > 0 && (
            <div className="card table-wrap">
              <table className="table table-cards">
                <thead>
                  <tr>
                    <th>Bài tập</th>
                    <th>Giao ngày</th>
                    <th>Hạn</th>
                    <th>Trạng thái</th>
                    <th>Máy chấm</th>
                    <th>Điểm</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <AssignmentRow key={r.assignment.id} r={r} studentId={id} chapter={chapterName(r.assignment.chapter_id)} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'lessons' &&
        (lessons.length === 0 ? (
          <div className="empty">Chưa giao bài giảng nào cho học sinh này.</div>
        ) : (
          <div className="list">
            {lessons.map(({ lesson: l, assigned_at }) => (
              <Link key={l.id} to={`/teacher/lessons/${l.id}`} className="list-item">
                <div className="list-item-title">{l.title}</div>
                <div className="row small muted">
                  {chapterName(l.chapter_id) && <span>{chapterName(l.chapter_id)}</span>}
                  <span>Giao {formatDateTime(assigned_at || l.created_at)}</span>
                </div>
              </Link>
            ))}
          </div>
        ))}
    </div>
  )
}

// Chuỗi 🔥 của học sinh + sửa tay (khôi phục sau khi mất chuỗi; xem lib/streakBackup.js, tạm thời)
/** @param {{ studentId: string, streak: { current: number, longest: number }, onSaved: () => void }} props */
function StreakEdit({ studentId, streak, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [saving, setSaving] = useState(false)

  const save = async (e) => {
    e.preventDefault()
    const n = Number(value)
    if (value.trim() === '' || !Number.isInteger(n) || n < 0 || n > 5000) {
      notifyError('Chuỗi không hợp lệ', 'Nhập số ngày nguyên từ 0 đến 5000.')
      return
    }
    setSaving(true)
    try {
      await setStreak(studentId, n)
      setEditing(false)
      onSaved()
      notifyDone({ title: 'Đã sửa chuỗi', message: `Chuỗi hiện tại: ${n} ngày.` })
    } catch (err) {
      notifyError('Chưa sửa được chuỗi', errMsg(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="card" style={{ margin: '0.75rem 0' }}>
      <div className="row" style={{ alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ flex: 1 }}>
          <b>🔥 Chuỗi Ôn tập: {streak.current} ngày</b>
          <div className="small muted">Dài nhất: {streak.longest} ngày</div>
        </div>
        {!editing && (
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              setValue(String(streak.current))
              setEditing(true)
            }}
          >
            <Icon name="edit" /> Sửa chuỗi
          </button>
        )}
      </div>
      {editing && (
        <form onSubmit={save} className="row" style={{ marginTop: '0.6rem', alignItems: 'center' }}>
          <input type="number" min="0" max="5000" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} aria-label="Số ngày chuỗi" style={{ width: '6rem' }} />
          <span className="small muted">ngày (tính tới hết hôm qua)</span>
          <button type="submit" className="btn btn-primary btn-small" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(false)} disabled={saving}>
            Hủy
          </button>
        </form>
      )}
    </div>
  )
}

function Stat({ label, value, note, tone = '' }) {
  return (
    <div className={`card stat ${tone ? `stat-${tone}` : ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  )
}

function AssignmentRow({ r, studentId, chapter }) {
  const a = r.assignment
  const used = a.time_limit_minutes ? minutesUsed(r.started_at, r.submitted_at, a.time_limit_minutes) : null
  return (
    <tr>
      <td>
        <Link to={`/teacher/assignments/${a.id}?hs=${studentId}`} className="student-link">
          <strong>{a.title}</strong>
        </Link>
        <div className="small muted" style={{ marginTop: '0.25rem' }}>
          {a.is_exam && (
            <span className="badge badge-new" style={{ marginRight: '0.35rem' }}>
              Đề thi
            </span>
          )}
          {[TYPE_LABEL[a.type], chapter, `${r.count} câu`].filter(Boolean).join(' · ')}
        </div>
      </td>
      <td data-label="Giao ngày" className="small">
        {formatDate(r.assigned_at || a.created_at)}
      </td>
      <td data-label="Hạn" className="small">
        {a.due_date ? formatDate(a.due_date) : '—'}
      </td>
      <td data-label="Trạng thái">
        <span className={`badge badge-${STATE_TONE[r.state]}`}>{STATE_LABEL[r.state]}</span>
        {r.submitted_at && <div className="small muted">Nộp {formatDateTime(r.submitted_at)}</div>}
        {used !== null && (
          <div className="small muted">
            Làm {used}/{a.time_limit_minutes} phút
          </div>
        )}
      </td>
      <td data-label="Máy chấm">
        {!r.machine ? (
          <span className="muted">—</span>
        ) : r.machine.kind === 'exam' ? (
          <span>{viNum(r.machine.score10)}/10</span>
        ) : (
          <span>
            {r.machine.correct}/{r.machine.total} câu đúng
          </span>
        )}
      </td>
      <td data-label="Điểm">
        {r.state === 'checked' && r.score !== null ? <span className="score">{viNum(r.score)}</span> : <span className="muted">—</span>}
        {r.feedback && <div className="small muted feedback-clip" title={r.feedback}>“{r.feedback}”</div>}
      </td>
    </tr>
  )
}
