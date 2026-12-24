import { useDeferredValue, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { formatDateTime, formatScore, matchTitle, officialScore } from '../../lib/format.js'
import { fetchStudentChapters } from '../../lib/chapters.js'
import { loadRetries, MAX_RETRIES, retryScore } from '../../lib/retries.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import { StudentAssignmentStatus, TeacherBadge, TypeBadge } from '../../components/Badges.jsx'
import { useTeacherNames } from '../../lib/teacherNames.js'
import FilterTree, { matchItem, selectionLabel, useTreeSelection } from '../../components/FilterTree.jsx'
import Icon from '../../components/Icon.jsx'
import CustomSelect from '../../components/CustomSelect.jsx'
import ScoreChart from '../../components/ScoreChart.jsx'
import { toPoints } from '../../lib/scoreChart.js'
import ResultsTrendPanel from '../../components/ResultsTrendPanel.jsx'
import { examAnswersOpen, formatTimeVN, missingExamFallback, myHeldRecipients, myPendingExamResults, pendingExamListRows, withHeldRecipients } from '../../lib/examApi.js'

const RESULT_FIELDS =
  'status, submitted_at, score, feedback, assigned_by, assignment:assignments(id, title, type, due_date, is_exam, opens_at, chapter_id, chapter:chapters(title))'

// Bài đã nộp: điểm và nhận xét (nếu giáo viên đã chấm); cây bên trái lọc theo chủ đề.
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

  // Điểm trung bình các bài đã chấm trong mục đang xem
  const scored = rows.filter((r) => r.officialScore !== null)
  const avg = scored.length ? scored.reduce((n, r) => n + r.officialScore, 0) / scored.length : null

  const points = toPoints(scored, { linkOf: (aid) => `/student/assignments/${aid}`, chapterOf: (r) => r.assignment.chapter?.title })
  const isFiltering = query.trim().length > 0 || filterScore !== 'all' || sortBy !== 'recent'

  return (
    <div className="library">
      {/* Cột phải: xu hướng + 3 bài gần đây, theo đúng mục đang chọn trên cây */}
      {data && <ResultsTrendPanel points={points} recent={rows.slice(0, 3)} />}
      <FilterTree title="Kết quả" icon="results" chapters={chapters} items={data?.list || []} hideEmpty noneLabel="Bài khác" storageKey="results-tree-open" />
      <section className="library-main library-panel">
        <div className="page-head">
          <div>
            <h1>
              <span className="title-icon"><Icon name="results" /></span>Kết quả
            </h1>
            {where && <p className="muted small page-sub">{where}</p>}
          </div>
          {avg !== null && (
            <div className="avg-score" title={`Trung bình ${scored.length} bài đã chấm`}>
              <span className="muted small">Điểm TB</span>
              <span className="score">{formatScore(Math.round(avg * 100) / 100)}</span>
            </div>
          )}
        </div>

        {/* Thanh tìm kiếm & bộ lọc kết quả */}
        {data && baseRows.length > 1 && (
          <div style={{ marginBottom: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '180px' }}>
                <input
                  type="search"
                  className="assign-search"
                  style={{ width: '100%', paddingLeft: '2.1rem' }}
                  placeholder="Tìm theo tên bài tập..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Tìm bài đã nộp"
                />
                <span style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.5, pointerEvents: 'none' }}>
                  <Icon name="search" size={15} />
                </span>
              </div>

              <CustomSelect
                value={sortBy}
                onChange={setSortBy}
                options={[
                  { value: 'recent', label: 'Mới nộp nhất', icon: 'clock' },
                  { value: 'score_desc', label: 'Điểm cao ➔ thấp', icon: 'trend' },
                  { value: 'score_asc', label: 'Điểm thấp ➔ cao', icon: 'trend' },
                ]}
                prefixLabel="Sắp xếp: "
                icon="clock"
                ariaLabel="Sắp xếp kết quả"
              />
            </div>

            <div className="chips" style={{ margin: 0, flexWrap: 'wrap', gap: '0.35rem' }}>
              <button
                type="button"
                className={`chip${filterScore === 'all' ? ' active' : ''}`}
                onClick={() => setFilterScore('all')}
              >
                Tất cả ({baseRows.length})
              </button>
              <button
                type="button"
                className={`chip${filterScore === 'high' ? ' active' : ''}`}
                onClick={() => setFilterScore('high')}
              >
                🌟 Giỏi (≥ 8.0)
              </button>
              <button
                type="button"
                className={`chip${filterScore === 'medium' ? ' active' : ''}`}
                onClick={() => setFilterScore('medium')}
              >
                👍 Đạt (5.0 - 7.9)
              </button>
              <button
                type="button"
                className={`chip${filterScore === 'low' ? ' active' : ''}`}
                onClick={() => setFilterScore('low')}
              >
                ⚠️ Cần ôn lại (&lt; 5.0)
              </button>
              <button
                type="button"
                className={`chip${filterScore === 'pending' ? ' active' : ''}`}
                onClick={() => setFilterScore('pending')}
              >
                ⏳ Chờ chấm
              </button>
              {isFiltering && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    setQuery('')
                    setFilterScore('all')
                    setSortBy('recent')
                  }}
                  style={{ padding: '0.1rem 0.4rem' }}
                >
                  <Icon name="close" size={13} /> Xóa lọc
                </button>
              )}
            </div>
          </div>
        )}

        {loading && <Loading />}
        <ErrorBox message={error} onRetry={reload} />

        {!loading && !error && rows.length === 0 && (
          <div className="empty">
            {isFiltering
              ? 'Không tìm thấy bài nộp nào phù hợp với bộ lọc.'
              : where
                ? 'Mục này chưa có bài đã nộp.'
                : 'Bạn chưa nộp bài nào.'}
          </div>
        )}

        {!loading && !error && !isFiltering && (
          <ScoreChart points={points} quiet={!!where} />
        )}

        {!loading && !error && rows.length > 0 && (
          <div className="list">
            {rows.map((r) => (
              <Link key={r.assignment.id} to={`/student/assignments/${r.assignment.id}`} className="list-item">
                <div className="row row-between">
                  <div className="list-item-title">{r.assignment.title}</div>
                  {r.officialScore !== null && <span className="score">{formatScore(r.officialScore)} điểm</span>}
                </div>
                <div className="row">
                  {r.assignment.chapter && <span className="badge badge-primary">{r.assignment.chapter.title}</span>}
                  <TeacherBadge ids={r.assigned_by} names={names} />
                  {r.pendingExamTime ? <span className="badge">Điểm mở lúc {formatTimeVN(r.pendingExamTime)}</span>
                    : r.unknownPublish ? <span className="badge badge-muted">Chưa xem được điểm, hãy tải lại trang</span> : <>
                    <TypeBadge type={r.assignment.type} />
                    <StudentAssignmentStatus status={r.status} score={r.score} />
                  </>}
                  <span className="muted small">Nộp: {formatDateTime(r.submitted_at)}</span>
                </div>
                {r.status === 'checked' && r.feedback && (
                  <p className="small" style={{ margin: '0.5rem 0 0', whiteSpace: 'pre-wrap' }}>
                    💬 {r.feedback.length > 160 ? r.feedback.slice(0, 160) + '…' : r.feedback}
                  </p>
                )}
                {r.retries.length > 0 && (
                  <p className="retry-line">↻ Làm lại: {r.retries.map((t) => `lần ${t.attempt_no} ${retryScore(t, false)}`).join(' · ')}</p>
                )}
                {r.retriesOpen && <p className="retry-line">
                  <Icon name="refresh" size={14} />{' '}
                  {r.retryLeft === null ? 'Chưa xem được số lượt luyện lại.'
                    : r.retryLeft === 0 ? 'Hết lượt luyện lại. Em vẫn có thể xem lại bài hoặc vào Ôn tập.'
                      : `Còn ${r.retryLeft} lượt luyện lại · Không tốn Xu`}
                </p>}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
