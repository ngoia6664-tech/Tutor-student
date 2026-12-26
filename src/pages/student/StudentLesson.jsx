import { Link, Navigate, useParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import ErrorBox from '../../components/ErrorBox.jsx'
import LessonView from '../../components/LessonView.jsx'
import StudyNowButton from '../../components/StudyNowButton.jsx'
import { listUrl } from '../../lib/navMemory.js'
import Icon from '../../components/Icon.jsx'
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

  if (loading) return <div className="hs-trang hs-doc"><div className="hs-the hs-cho" aria-busy="true" role="status" aria-label="Đang tải" /></div>
  if (error)
    return (
      <div className="hs-trang hs-doc">
        <ErrorBox message={error} onRetry={reload} />
        <Link to={listUrl('/student/library')} state={RESTORE} className="btn hs-lui">← Thư viện</Link>
      </div>
    )
  if (data.moved) return <Navigate to={`/student/lessons/${data.moved}`} replace />

  // Về chủ đề của bài trong Thư viện; bài chưa xếp chủ đề nằm ở mục "Các bài khác"
  const back = { to: `/student/library/${data.lesson.chapter_id || 'khac'}`, label: '← Thư viện' }

  return (
    <div className="hs-trang hs-doc">
      <div className="hs-doc-dau">
        <Link to={back.to} state={RESTORE} className="btn hs-lui">{back.label}</Link>
        {data.lesson.chapter_id && <StudyNowButton chapterId={data.lesson.chapter_id} />}
      </div>
      <LessonView lesson={data.lesson} />
      {data.assignments.length > 0 && (
        <section className="hs-nhom">
          <h2>Bài tập của bài này <span>{data.assignments.length}</span></h2>
          <ul className="hs-the hs-ds">
            {data.assignments.map((a) => (
              <li key={a.id}>
                <Link to={`/student/assignments/${a.id}`} className="hs-dong">
                  <Icon name="edit" size={20} /><span className="hs-giua"><b>{a.title}</b></span><Icon name="right" size={18} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
