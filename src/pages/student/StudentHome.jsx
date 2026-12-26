import { useDeferredValue, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAsync } from '../../lib/useAsync.js'
import { compareDue, daysUntil, dueInfo, matchTitle } from '../../lib/format.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useNotifications } from '../../contexts/NotificationsContext.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import { makeUrl, matchItem, selectionLabel, useTreeSelection } from '../../components/FilterTree.jsx'
import StudyTree from '../../components/StudyTree.jsx'
import SubjectMark from '../../components/SubjectMark.jsx'
import StudyNowButton from '../../components/StudyNowButton.jsx'
import { draftMap, loadTodo } from './loadTodo.js'
import { findStudyChapter, useStudyChapterId } from '../../lib/studyNow.js'
import Icon from '../../components/Icon.jsx'
import CustomSelect from '../../components/CustomSelect.jsx'
import { sectionText, subjectLabel } from '../../lib/chapters.js'
import { teacherLabel, useTeacherNames } from '../../lib/teacherNames.js'
import { useRemembered } from '../../lib/navMemory.js'

// Bài chưa nộp, sắp theo hạn gần nhất; cây bên trái lọc theo chủ đề của lớp mình
export default function StudentHome() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { isNew } = useNotifications()
  const sel = useTreeSelection()
  const studyId = useStudyChapterId()

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [quickFilter, setQuickFilter] = useState('all') // 'all' | 'soon' | 'draft' | 'overdue' | 'exam'
  const [sortBy, setSortBy] = useState('due') // 'due' | 'assigned' | 'title'
  // Nhớ qua Back / mở lại tab (navMemory)
  const [teacher, setTeacher] = useRemembered('student-home-teacher', 'all', (v) => typeof v === 'string') // 'all' | id giáo viên (chỉ hiện khi học nhiều giáo viên)
  const names = useTeacherNames()

  const { data, loading, error, reload } = useAsync(() => loadTodo(profile), [profile.id, profile.grade])

  const chapters = data?.chapters || []
  const chapterById = new Map(chapters.map((c) => [c.id, c]))
  const now = findStudyChapter(chapters, studyId)

  // Đang làm dở: bài chưa nộp có bản nháp (trên máy này hoặc trên máy chủ, đã trả lời ít nhất 1 câu), ghi rõ ở dòng bài và có chip riêng
  const inProgressMap = useMemo(() => draftMap(data, profile.id), [data?.list, data?.serverDrafts, profile.id])

  // Cây lọc + giáo viên + ô tìm kiếm (dùng deferredQuery): chung cho danh sách chính và nhóm "Đã đóng"
  function matches(r) {
    if (!matchItem(r, chapterById, sel)) return false
    if (teacher !== 'all' && !r.assigned_by?.includes(teacher)) return false
    const q = deferredQuery.trim()
    return !q || matchTitle(r.assignment.title, q) || Boolean(r.assignment.chapter && matchTitle(r.assignment.chapter.title, q))
  }
  const closedRows = (data?.closed || []).filter(matches)

  // Lọc theo cây + ô tìm kiếm + chip lọc nhanh + sắp xếp
  const filteredRows = useMemo(() => {
    if (!data?.list) return []
    let list = data.list.filter(matches)

    // Chip lọc nhanh
    if (quickFilter === 'soon') {
      list = list.filter((r) => {
        const d = daysUntil(r.assignment.due_date)
        return d !== null && d >= 0 && d <= 3
      })
    } else if (quickFilter === 'draft') {
      list = list.filter((r) => inProgressMap.has(r.assignment.id))
    } else if (quickFilter === 'overdue') {
      list = list.filter((r) => {
        const d = daysUntil(r.assignment.due_date)
        return d !== null && d < 0
      })
    } else if (quickFilter === 'exam') {
      list = list.filter((r) => r.assignment.is_exam)
    }

    // Sắp xếp
    return [...list].sort((a, b) => {
      if (sortBy === 'title') {
        return (a.assignment.title || '').localeCompare(b.assignment.title || '', 'vi')
      }
      if (sortBy === 'assigned') {
        return (b.assigned_at || '').localeCompare(a.assigned_at || '')
      }
      // mặc định due
      return compareDue(a.assignment.due_date, b.assignment.due_date)
    })
  }, [data?.list, chapterById, sel, query, quickFilter, sortBy, inProgressMap, teacher])

  const where = selectionLabel(sel, chapterById, 'Bài khác')
  const activeFilters = query.trim().length > 0 || quickFilter !== 'all' || sortBy !== 'due' || teacher !== 'all'

  // Đếm nhanh cho các chip
  const counts = useMemo(() => {
    if (!data?.list) return { total: 0, soon: 0, draft: 0, overdue: 0, exam: 0 }
    let s = 0, d = 0, o = 0, e = 0
    for (const r of data.list) {
      const days = daysUntil(r.assignment.due_date)
      if (days !== null && days >= 0 && days <= 3) s++
      if (days !== null && days < 0) o++
      if (inProgressMap.has(r.assignment.id)) d++
      if (r.assignment.is_exam) e++
    }
    return { total: data.list.length, soon: s, draft: d, overdue: o, exam: e }
  }, [data?.list, inProgressMap])

  function resetQuick() {
    setQuery('')
    setQuickFilter('all')
    setSortBy('due')
    setTeacher('all')
    if (where) navigate('/student/todo')
  }

  // Số bài theo chủ đề cho cây; chủ đề không còn bài thì ẩn
  const perChapter = new Map()
  let none = 0
  for (const { chapter_id: id } of data?.list || []) {
    if (chapterById.has(id)) perChapter.set(id, (perChapter.get(id) || 0) + 1)
    else none++
  }

  const renderRow = ({ assignment: a, assigned_at, assigned_by }) => {
    const c = chapterById.get(a.chapter_id)
    const due = dueInfo(a.due_date)
    const exam = data?.examLabels?.get(a.id)
    const draft = inProgressMap.get(a.id)
    const gv = names.size > 1 && teacherLabel(assigned_by, names)
    return (
      <li key={a.id}>
        <Link to={`/student/assignments/${a.id}`} className="hs-dong">
          <SubjectMark subject={c?.subject} />
          <span className="hs-giua">
            <b>{a.title}{isNew(assigned_at) && <span className="hs-moi">Mới</span>}</b>
            <small>
              <b>{subjectLabel(c?.subject)}</b>
              {gv && <span className="hs-an-dt"> · {gv}</span>}
              {a.is_exam ? ' · Đề thi' : a.type === 'classwork' ? ' · Trên lớp' : ''}
              {draft ? ` · Đang làm dở (${draft} câu)` : ''}
              {c && <span className="hs-an-dt"> · {c.section ? sectionText(c.section) : c.title}</span>}
            </small>
          </span>
          <span className={`hs-nhan is-${exam ? 'ok' : due.tone}`}>{exam || due.text}</span>
        </Link>
      </li>
    )
  }

  // Xếp theo hạn thì chia ba nhóm; xếp kiểu khác thì để một danh sách
  const days = (r) => daysUntil(r.assignment.due_date)
  /** @type {[string, any[], string?][]} */
  const groups = sortBy === 'due' ? [
    ['Quá hạn, em vẫn nộp được', filteredRows.filter((r) => days(r) !== null && days(r) < 0), 'is-danger'],
    ['Trong 3 ngày tới', filteredRows.filter((r) => days(r) !== null && days(r) >= 0 && days(r) <= 3)],
    ['Xa hơn', filteredRows.filter((r) => days(r) === null || days(r) > 3)],
  ] : [['Bài cần làm', filteredRows]]

  return (
    <div className="hs-trang hs-hoc">
      <h1 className="sr-only">Bài cần làm</h1>
      <div className="hs-cong-cu" inert={!data} aria-busy={!data}>
        <label className="hs-tim">
          <Icon name="search" size={16} />
          <input type="search" placeholder="Tìm tên bài tập..." value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm kiếm bài tập" disabled={!data} />
        </label>
        {names.size > 1 && (
          <CustomSelect
            value={teacher}
            onChange={setTeacher}
            options={[{ value: 'all', label: 'Mọi thầy cô' }, ...[...names].map(([id, name]) => ({ value: id, label: name }))]}
            ariaLabel="Lọc theo thầy cô giao bài"
          />
        )}
        <CustomSelect
          value={sortBy}
          onChange={setSortBy}
          options={[{ value: 'due', label: 'Hạn gần nhất' }, { value: 'assigned', label: 'Mới giao nhất' }, { value: 'title', label: 'Tên A-Z' }]}
          ariaLabel="Sắp xếp danh sách"
        />
      </div>
      <div className="hs-hoc-luoi">
        <StudyTree chapters={chapters.filter((c) => perChapter.has(c.id))} all={chapters} counts={perChapter} none={none} now={now} sel={sel} pending={!data}
          url={(s) => makeUrl('/student/todo', s)} result={`Xem ${filteredRows.length} bài`} />
        <section className="hs-hoc-chinh">
        <div className="hs-loc-hang">
          <div className="hs-loc">
            {[
              ['all', 'Tất cả', counts.total],
              ['soon', 'Sắp hạn', counts.soon],
              ['draft', 'Làm dở', counts.draft],
              ['overdue', 'Quá hạn', counts.overdue],
              ['exam', 'Đề thi', counts.exam],
            ].map(([key, label, n]) => (
              // Luôn hiện đủ nút (số 0 thì khóa) để hàng nút không co lại khi dữ liệu về
              <button key={key} type="button" className={quickFilter === key ? 'is-on' : ''} aria-pressed={quickFilter === key} onClick={() => setQuickFilter(key)} disabled={!data || (key !== 'all' && !n)}>
                {label} ({data ? n : '–'})
              </button>
            ))}
            {data && (activeFilters || where) && <button type="button" className="hs-bo-loc" onClick={resetQuick}><Icon name="close" size={14} /> Bỏ lọc</button>}
          </div>
          {chapterById.has(sel.ch) && <StudyNowButton chapterId={sel.ch} />}
        </div>
        {data && query.trim() && (
          <p className="hs-ghi" role="status">Tìm thấy {filteredRows.length} bài{closedRows.length > 0 && <>, thêm {closedRows.length} bài đã đóng ở cuối trang</>}</p>
        )}

        {loading && <div className="hs-the hs-cho" aria-busy="true" role="status" aria-label="Đang tải" />}
        <ErrorBox message={error} onRetry={reload} />

        {!loading && !error && filteredRows.length === 0 && (
          <div className="hs-the hs-trong">
            {activeFilters ? (
              query.trim() && closedRows.length ? (
                'Không có bài cần làm nào khớp. Bài tìm được nằm trong mục "Đã đóng" bên dưới.'
              ) : (
                'Không có bài nào khớp với từ khóa hoặc bộ lọc này.'
              )
            ) : where ? (
              'Mục này không còn bài cần làm.'
            ) : (
              <div>
                <p>{data?.closed.length ? 'Hiện không có bài nào cần làm.' : 'Em đã làm hết bài được giao. Tuyệt vời!'}</p>
                <p>Có mã lớp mới từ thầy cô? <Link to="/join">Nhập mã vào lớp</Link></p>
              </div>
            )}
          </div>
        )}

        {!loading && !error && groups.map(([label, rows, tone]) => rows.length > 0 && (
          <section key={label} className="hs-nhom">
            <h2 className={tone}>{label} <span>{rows.length}</span></h2>
            <ul className="hs-the hs-ds">{rows.map(renderRow)}</ul>
          </section>
        ))}

        {!loading && !error && closedRows.length > 0 && (
          // Đang tìm thì mở sẵn để thấy bài khớp
          <details open={!!query.trim()} className="hs-dong-lai">
            <summary>Đã đóng ({closedRows.length})</summary>
            <ul className="hs-the hs-ds">{closedRows.map(renderRow)}</ul>
          </details>
        )}
        {data && data.list.length > 0 && <Link to="/join" className="hs-vao-lop"><Icon name="users" size={16} /> Vào lớp mới bằng mã</Link>}
        </section>
      </div>
    </div>
  )
}
