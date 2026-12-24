import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import LessonView from '../../components/LessonView.jsx'
import StudyNowButton from '../../components/StudyNowButton.jsx'
import { listUrl } from '../../lib/navMemory.js'
import { RESTORE } from '../../components/ListLink.jsx'

export default function StudentLesson() {
  const { id } = useParams()

  const { data, loading, error, reload } = useAsync(async () => {
    // RLS chỉ trả về bài giảng được giao cho học sinh này
    const [lesson, assignments] = await Promise.all([
      supabase.from('lessons').select('*').eq('id', id).maybeSingle().then(unwrap),
      supabase.from('assignments').select('id, title').eq('lesson_id', id).then(unwrap),
    ])
    if (!lesson) {
      // Giáo viên vừa chuyển em sang bản mới của bài giảng (2.4)
      const moved = unwrap(await supabase.rpc('my_item_version', { p_kind: 'lesson', p_id: id }))
      if (moved && moved !== id) return { moved, lesson: null, assignments: [] }
      throw new Error('Không tìm thấy bài giảng, hoặc bài này không được giao cho bạn.')
    }
    return { lesson, assignments, moved: null }
  }, [id])

  if (loading) return <Loading />
  if (error)
    return (
      <div>
        <ErrorBox message={error} onRetry={reload} />
        <Link to={listUrl('/student/library')} state={RESTORE}>← Thư viện</Link>
      </div>
    )
  if (data.moved) return <Navigate to={`/student/lessons/${data.moved}`} replace />

  // Về chủ đề của bài trong Thư viện; bài chưa xếp chủ đề nằm ở mục "Các bài khác"
  const back = { to: `/student/library/${data.lesson.chapter_id || 'khac'}`, label: '← Thư viện' }

  return (
    <div>
      <Link to={back.to} state={RESTORE} className="small">
        {back.label}
      </Link>
      {data.lesson.chapter_id && (
        <div className="row" style={{ marginTop: '0.5rem' }}>
          <StudyNowButton chapterId={data.lesson.chapter_id} />
        </div>
      )}
      <div style={{ marginTop: '0.5rem' }}>
        <LessonView lesson={data.lesson} />
      </div>
      {data.assignments.length > 0 && (
        <div className="card">
          <h2>Bài tập của bài này</h2>
          <div className="list">
            {data.assignments.map((a) => (
              <Link key={a.id} to={`/student/assignments/${a.id}`} className="list-item">
                ✏️ {a.title}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
