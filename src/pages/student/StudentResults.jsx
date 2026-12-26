import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { formatScore, matchTitle, officialScore } from '../../lib/format.js'
import { fetchStudentChapters, gradeLabel, keyOf, subjectLabel } from '../../lib/chapters.js'
import { loadRetries, MAX_RETRIES, retryScore } from '../../lib/retries.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import { teacherLabel, useTeacherNames } from '../../lib/teacherNames.js'
import FilterTree, { matchItem, selectionLabel, useTreeSelection } from '../../components/FilterTree.jsx'
import Icon from '../../components/Icon.jsx'
import CustomSelect from '../../components/CustomSelect.jsx'
import ScoreChart, { ddmm } from '../../components/ScoreChart.jsx'
import { toPoints } from '../../lib/scoreChart.js'
import SubjectMark from '../../components/SubjectMark.jsx'
import { examAnswersOpen, formatTimeVN, missingExamFallback, myHeldRecipients, myPendingExamResults, pendingExamListRows, withHeldRecipients } from '../../lib/examApi.js'

const RESULT_FIELDS =
  'status, submitted_at, score, feedback, assigned_by, assignment:assignments(id, title, type, due_date, is_exam, opens_at, chapter_id, chapter:chapters(title))'

const SCORE_FILTERS = [
  { value: 'all', label: 'Mọi mức điểm' },
  { value: 'high', label: 'Từ 8 điểm' },
  { value: 'medium', label: 'Từ 5 đến dưới 8' },
  { value: 'low', label: 'Dưới 5, cần ôn lại' },
  { value: 'pending', label: 'Chờ chấm' },
]
const SORTS = [
  { value: 'recent', label: 'Mới nộp trước' },
  { value: 'score_desc', label: 'Điểm cao trước' },
  { value: 'score_asc', label: 'Điểm thấp trước' },
]

// Bài đã nộp: điểm và nhận xét (nếu giáo viên đã chấm). Lọc nhanh theo môn; mục lục gập ở dưới biểu đồ lọc tới từng chủ đề.
// Điểm TB chỉ tính điểm chính thức (lần nộp đầu); điểm các lần tự làm lại hiện nhỏ, nhạt bên dưới.
export default function StudentResults() {
  const { profile } = useAuth()
  const sel = useTreeSelection()
  const names = useTeacherNames()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [filterScore, setFilterScore] = useState('all') // 'all' | 'high' | 'medium' | 'low' | 'pending'
  const [sortBy, setSortBy] = useState('recent') // 'recent' | 'score_desc' | 'score_asc'

  const { data, loading, error, reload } = useAsync(async () => {
    const fetchRows = (fields) => supabase.from('assignment_recipients').select(fields)
      .eq('student_id', profile.id).in('status', ['done', 'checked']).order('submitted_at', { ascending: false })
    const [visible, chapters, retries, pending, held] = await Promise.all([
      fetchRows(`${RESULT_FIELDS}, retry_retired_through`).then(async (result) =>
        result.error?.code === '42703' ? unwrap(await fetchRows(RESULT_FIELDS)) : unwrap(result)),
      fetchStudentChapters(profile.grade ?? null),
      loadRetries({ student_id: profile.id }, { distinguishUnavailable: true }),
      myPendingExamResults().catch(missingExamFallback([])),
      myHeldRecipients(),
    ])
    const rows = withHeldRecipients(visible, held)
    const retriesOf = {}
    for (const r of retries ?? []) (retriesOf[r.assignment_id] ??= []).push(r)
    // Không có điểm máy: xu hướng điểm của học sinh chỉ tính bài giáo viên đã lưu chấm
    const list = await Promise.all([...rows, ...pendingExamListRows(rows, pending)]
      .filter((r) => r.assignment)
      .map(async (r) => {
        // Kiểm tra chung luôn có giờ mở đề. Máy chủ xác nhận đã công bố hay chưa.
        // null = hỏi máy chủ lỗi, chưa biết đã công bố chưa: coi như chưa, giấu điểm và nhận xét, không hỏng cả trang
        const retriesOpen = !r.pendingExamTime && (!r.assignment.opens_at
          || await examAnswersOpen(r.assignment.id).catch(missingExamFallback(true)).catch(() => null))
        if (!retriesOpen) return {
          ...r, chapter_id: r.assignment.chapter_id, officialScore: null, retries: [], retriesOpen: false,
          ...(retriesOpen === null && { unknownPublish: true, score: null, feedback: null }),
        }
        const attempts = retriesOf[r.assignment.id] ?? []
        const used = Math.max(r.retry_retired_through ?? 0, attempts.at(-1)?.attempt_no ?? 0)
        return {
          ...r,
          officialScore: officialScore(r),
          chapter_id: r.assignment.chapter_id,
          retries: attempts,
          retriesOpen,
          retryLeft: retries === null ? null : Math.max(0, MAX_RETRIES - used),
        }
      }))
    return { list, chapters }
  }, [profile.id, profile.grade])

  const chapters = data?.chapters || []
  const chapterById = new Map(chapters.map((c) => [c.id, c]))
  const baseRows = (data?.list || []).filter((r) => matchItem(r, chapterById, sel))
  const where = selectionLabel(sel, chapterById, 'Bài khác')
  // Các môn đã có bài nộp; một môn học ở nhiều lớp thì tách theo lớp (cây lọc cũng tách như vậy)
  const subjects = [...new Map((data?.list || []).flatMap((r) => {
    const c = chapterById.get(r.chapter_id)
    return c ? [[`lop=${encodeURIComponent(keyOf(c.grade))}&mon=${encodeURIComponent(keyOf(c.subject))}`, c]] : []
  })).entries()]

  // Lọc và sắp xếp
  const rows = useMemo(() => {
    let list = baseRows

    // Tìm kiếm tên bài tập hoặc chương (dùng deferredQuery)
    const q = deferredQuery.trim()
    if (q) {
      list = list.filter(
        (r) =>
          matchTitle(r.assignment.title, q) ||
          (r.assignment.chapter && matchTitle(r.assignment.chapter.title, q))
      )
    }

    // Lọc theo phổ điểm / trạng thái
    if (filterScore === 'high') {
      list = list.filter((r) => r.officialScore !== null && r.officialScore >= 8)
    } else if (filterScore === 'medium') {
      list = list.filter((r) => r.officialScore !== null && r.officialScore >= 5 && r.officialScore < 8)
    } else if (filterScore === 'low') {
      list = list.filter((r) => r.officialScore !== null && r.officialScore < 5)
    } else if (filterScore === 'pending') {
      list = list.filter((r) => r.status === 'done')
    }

    // Sắp xếp
    return [...list].sort((a, b) => {
      if (sortBy !== 'recent') {
        if (a.officialScore === null) return b.officialScore === null ? 0 : 1
        if (b.officialScore === null) return -1
        return sortBy === 'score_asc' ? a.officialScore - b.officialScore : b.officialScore - a.officialScore
      }
      // mặc định recent
      return (b.submitted_at || '').localeCompare(a.submitted_at || '')
    })
  }, [baseRows, deferredQuery, filterScore, sortBy])

  const scored = rows.filter((r) => r.officialScore !== null)

  const points = toPoints(scored, { linkOf: (aid) => `/student/assignments/${aid}`, chapterOf: (r) => r.assignment.chapter?.title })
  const isFiltering = query.trim().length > 0 || filterScore !== 'all' || sortBy !== 'recent'

  return (
    <div className="hs-kq">
      <div className="hs-kq-dau">
        <h1 className="sr-only">Kết quả</h1>
        {subjects.length > 1 && (
          <nav className="hs-loc" aria-label="Lọc theo môn">
            <Link to="/student/results" className={sel.lop === undefined && !sel.ch ? 'is-on' : ''}>Tất cả</Link>
            {subjects.map(([q, c]) => {
              const on = sel.lop === keyOf(c.grade) && sel.mon === keyOf(c.subject)
              const twice = subjects.some(([, o]) => o !== c && o.subject === c.subject)
              return <Link key={q} to={`/student/results?${q}`} className={on ? 'is-on' : ''} aria-current={on ? 'true' : undefined}>{subjectLabel(c.subject)}{twice ? ` · ${gradeLabel(c.grade)}` : ''}</Link>
            })}
          </nav>
        )}
      </div>
      <div className="hs-kq-trai">
        {data && data.list.length > 0 && (
          <section className="hs-the hs-kq-bd">
            <ScoreChart points={points} quiet={!!where || isFiltering} />
            <div className="hs-on-sai"><span>Câu làm sai được gom sẵn</span><Link to="/student/mistakes" className="btn">Ôn câu sai</Link></div>
          </section>
        )}
        <FilterTree title="Kết quả" icon="results" chapters={chapters} items={data?.list || []} hideEmpty noneLabel="Bài khác" storageKey="results-tree-open" />
      </div>
      <section className="hs-kq-phai">
        <h2 className="sr-only">Bài đã nộp{where && `: ${where}`}</h2>
        {data && (baseRows.length > 1 || isFiltering) && (
          <div className="hs-tim-hang">
            <div className="hs-tim">
              <Icon name="search" size={16} />
              <input type="search" placeholder="Tìm bài đã nộp" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Tìm bài đã nộp" />
            </div>
            <CustomSelect value={filterScore} onChange={setFilterScore} options={SCORE_FILTERS} ariaLabel="Lọc theo điểm" />
            <CustomSelect value={sortBy} onChange={setSortBy} options={SORTS} ariaLabel="Sắp xếp kết quả" />
            {isFiltering && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setQuery('')
                  setFilterScore('all')
                  setSortBy('recent')
                }}
              >
                <Icon name="close" size={14} /> Xóa lọc
              </button>
            )}
          </div>
        )}

        {loading && <Loading />}
        <ErrorBox message={error} onRetry={reload} />

        {!loading && !error && rows.length === 0 && (
          <p className="hs-the hs-trong">
            {isFiltering
              ? 'Không tìm thấy bài nộp nào phù hợp với bộ lọc.'
              : where
                ? 'Mục này chưa có bài đã nộp.'
                : 'Em chưa nộp bài nào. Nộp xong, điểm và lời nhận xét của thầy cô hiện ở đây.'}
          </p>
        )}

        {!loading && !error && rows.length > 0 && (
          <ul className="hs-the hs-ds hs-kq-ds">
            {rows.map((r) => <li key={r.assignment.id}><ResultRow r={r} subject={chapterById.get(r.chapter_id)?.subject} teacher={teacherLabel(r.assigned_by, names)} /></li>)}
          </ul>
        )}
      </section>
    </div>
  )
}

/** Một bài đã nộp @param {{ r: any, subject?: string | null, teacher: string | null }} props */
function ResultRow({ r, subject, teacher }) {
  const a = r.assignment
  const note = r.status === 'checked' && r.feedback
  return (
    <Link to={`/student/assignments/${a.id}`} className="hs-dong">
      <SubjectMark subject={subject} />
      <span className="hs-giua">
        <b>{a.title}</b>
        <small><b>{subjectLabel(subject)}</b>{[a.chapter?.title, a.is_exam && 'Đề thi', r.submitted_at && `nộp ${ddmm(r.submitted_at)}`, !note && teacher].filter(Boolean).map((t) => ` · ${t}`)}</small>
        {r.pendingExamTime && <small>Điểm mở lúc {formatTimeVN(r.pendingExamTime)}</small>}
        {note && <span className="hs-phe"><b>{(r.assigned_by?.length === 1 && teacher) || 'Nhận xét'}:</b> {r.feedback.length > 160 ? r.feedback.slice(0, 160) + '…' : r.feedback}</span>}
        {r.retries.length > 0 && <small>Làm lại: {r.retries.map((t) => `lần ${t.attempt_no} ${retryScore(t, false)}`).join(' · ')}</small>}
        {r.retriesOpen && (
          <small>
            {r.retryLeft === null ? 'Chưa xem được số lượt luyện lại.'
              : r.retryLeft === 0 ? 'Hết lượt luyện lại. Em vẫn có thể xem lại bài hoặc vào Ôn tập.'
                : `Còn ${r.retryLeft} lượt luyện lại · Không tốn Xu`}
          </small>
        )}
      </span>
      {r.officialScore !== null ? <span className="hs-nhan is-diem"><span aria-hidden="true">{formatScore(r.officialScore).replace('.', ',')}</span><span className="sr-only">{formatScore(r.officialScore).replace('.', ',')} điểm</span></span>
        : r.pendingExamTime ? <span className="hs-nhan is-warn">Chờ công bố</span>
          : r.unknownPublish ? <span className="hs-nhan">Chưa xem được điểm, hãy tải lại trang</span>
            : <span className="hs-nhan">{r.status === 'done' ? 'Chờ chấm' : 'Chưa có điểm'}</span>}
    </Link>
  )
}
