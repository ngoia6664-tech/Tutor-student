import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { compareDue, dueInfo, formatDate, officialScore, STATUS_LABEL, TYPE_LABEL } from '../../lib/format.js'
import { courseLabel, fromKey, gradeFromKey, gradeLabel, keyOf, sectionText, sortChapters, studentGrade, studentLibraryUrlFor, subjectLabel, uniqueChapters, withLinked } from '../../lib/chapters.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { useNotifications } from '../../contexts/NotificationsContext.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import { teacherLabel, useTeacherNames } from '../../lib/teacherNames.js'
import Icon from '../../components/Icon.jsx'
import SubjectMark from '../../components/SubjectMark.jsx'
import StudyTree, { treeAt } from '../../components/StudyTree.jsx'
import { NONE } from '../../components/FilterTree.jsx'
import { findStudyChapter, useStudyChapterId } from '../../lib/studyNow.js'
import StudyNowButton from '../../components/StudyNowButton.jsx'
import { groupByFolder } from '../../lib/folders.js'
import { formatTimeVN, missingExamFallback, myHeldRecipients, myPendingExamResults, pendingExamListRows, studentExamListLabels, withHeldRecipients } from '../../lib/examApi.js'

const OTHER = 'khac' // mục "Các bài khác": bài chưa xếp chủ đề hoặc thuộc chủ đề của lớp khác
const OTHER_NAME = 'Các bài khác'
const OTHER_HINT = 'Bài giảng, bài tập chưa thuộc chủ đề nào trong Thư viện của bạn.'
/** @param {string} [id] */
const url = (id) => (id ? `/student/library/${id}` : '/student/library')

// Bài tập: chưa làm lên trước (hạn gần trước), rồi tới bài đã nộp
const byTodo = (a, b) =>
  (a.status === 'todo' ? 0 : 1) - (b.status === 'todo' ? 0 : 1) || compareDue(a.assignment.due_date, b.assignment.due_date)

// Thư viện (học sinh), chỉ gồm bài được giao, đi từng tầng: khóa › chương › chủ đề › bài
export default function StudentLibrary() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const lopParam = id ? undefined : params.get('lop') ?? undefined // lớp khác lớp mình (khóa của lớp khác)
  const mon = id ? undefined : params.get('mon') ?? undefined
  const kh = mon !== undefined ? params.get('kh') ?? undefined : undefined // khóa ('-' = bài không thuộc khóa)
  const cd = mon !== undefined ? params.get('cd') ?? undefined : undefined
  const { profile } = useAuth()
  const myGrade = profile.grade ?? null
  const myLop = keyOf(myGrade)
  const sUrl = studentLibraryUrlFor(myLop)

  const { data, loading, error, reload } = useAsync(async () => {
    const [lessonRows, visibleRows, chapters, folders, courses, links, pending, held] = await Promise.all([
      supabase
        .from('lesson_recipients')
        .select('assigned_at, assigned_by, lesson:lessons(id, title, created_at, chapter_id, folder_id, file_path, video_url)')
        .eq('student_id', profile.id)
        .then(unwrap),
      supabase
        .from('assignment_recipients')
        .select('status, score, submitted_at, assigned_at, assigned_by, assignment:assignments(id, title, type, due_date, opens_at, chapter_id, folder_id)')
        .eq('student_id', profile.id)
        .then(unwrap),
      // RLS: học sinh chỉ đọc được các chủ đề có bài được giao cho mình
      supabase.from('chapters').select('id, title, section, grade, subject, sort_order, course_id').then(unwrap),
      // Thư mục giáo viên tạo trong chủ đề (RLS: chỉ của các chủ đề mình thấy)
      supabase.from('chapter_folders').select('id, name, chapter_id').order('created_at').then(unwrap),
      // RLS: chỉ khóa được giao cho mình
      supabase.from('courses').select('id, title, sort_order, grade, subject').then(unwrap),
      // Khóa riêng của giáo viên trỏ tới chủ đề có sẵn + nhãn buổi (RLS: chỉ liên kết của khóa được giao cho mình)
      supabase.from('course_chapters').select('course_id, chapter_id, sort_order, session_label').then(unwrap),
      myPendingExamResults().catch(missingExamFallback([])),
      myHeldRecipients(),
    ])
    const assignmentRows = withHeldRecipients(visibleRows, held)
    const lessons = lessonRows.filter((r) => r.lesson).map((r) => ({ ...r.lesson, assigned_at: r.assigned_at, assigned_by: r.assigned_by })).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
    const examLabels = await studentExamListLabels(assignmentRows)
    const assignments = [...assignmentRows.filter((r) => r.assignment).map((r) => ({ ...r, examLabel: examLabels.get(r.assignment.id) })),
      ...pendingExamListRows(assignmentRows, pending)]
    // Chủ đề hiện thêm trong từng khóa riêng trỏ tới nó (withLinked); khóa gốc của chủ đề không được giao cho mình
    // thì chỉ hiện ở khóa riêng (không lặp lại ngoài khóa)
    const assigned = new Set(courses.map((k) => k.id))
    const linked = new Set(links.map((x) => x.chapter_id))
    const placed = withLinked(chapters, links, courses).filter((c) => c.linked || assigned.has(c.course_id) || !linked.has(c.id))
    // Chủ đề của khóa mình được giao luôn tính, kể cả khóa của lớp khác; khóa gắn lớp + môn của chủ đề để cây gom đúng chỗ
    const mine = sortChapters(placed.filter((c) => myGrade === null || c.grade === null || c.grade === myGrade || c.course_id)).map((c) => ({
      ...c,
      grade: studentGrade(c, myGrade),
    }))
    const myCourses = courses
      .map((k) => {
        const c = mine.find((x) => x.course_id === k.id)
        return { ...k, grade: c?.grade ?? myGrade, subject: c?.subject ?? null }
      })
      .filter((k) => k.subject !== null)
    return { lessons, assignments, chapters: mine, folders, courses: myCourses }
  }, [profile.id, myGrade])

  const chapters = data?.chapters || []
  const inTree = new Set(chapters.map((c) => c.id))
  const view = id && !inTree.has(id) ? OTHER : id
  const itemsOf = (chapterId) => {
    const match = (cid) => (chapterId === OTHER ? !cid || !inTree.has(cid) : cid === chapterId)
    return {
      lessons: (data?.lessons || []).filter((l) => match(l.chapter_id)),
      assignments: (data?.assignments || []).filter((r) => match(r.assignment.chapter_id)).sort(byTodo),
    }
  }
  const other = itemsOf(OTHER)
  const hasOther = other.lessons.length + other.assignments.length > 0

  const courses = data?.courses || []
  const courseById = new Map(courses.map((k) => [k.id, k]))
  const counted = chapters.map((c) => {
    const it = itemsOf(c.id)
    return { ...c, course: c.course || courseById.get(c.course_id), lessons: it.lessons.length, assignments: it.assignments.length, todo: it.assignments.filter((r) => r.status === 'todo').length }
  })
  // Có bài của nhiều lớp (khóa lớp khác): ghi thêm lớp ở đường dẫn và thẻ khóa
  const multi = new Set(counted.map((c) => keyOf(c.grade))).size > 1
  // Tiến độ một khóa: số bài tập đã nộp / tổng số bài tập đang có trong khóa
  const courseProgress = (courseId) => {
    const inCourse = counted.filter((c) => c.course_id === courseId)
    const ids = new Set(inCourse.map((c) => c.id))
    const list = (data?.assignments || []).filter((r) => ids.has(r.assignment.chapter_id))
    return {
      done: list.filter((r) => r.status !== 'todo').length,
      total: list.length,
      sections: new Set(inCourse.map((c) => keyOf(c.section))).size,
      lessons: inCourse.reduce((n, c) => n + c.lessons, 0),
    }
  }
  const current = view && view !== OTHER ? chapters.find((c) => c.id === view) : null
  const studyId = useStudyChapterId()
  const now = findStudyChapter(chapters, studyId)

  // Địa chỉ không ghi lớp mà môn chỉ có ở lớp khác (link cũ): lấy lớp có môn đó
  const lop = lopParam ?? (mon === undefined ? undefined : counted.some((c) => keyOf(c.grade) === myLop && keyOf(c.subject) === mon) ? myLop : keyOf(counted.find((c) => keyOf(c.subject) === mon)?.grade))
  const sel = current ? { ch: current.id } : view ? { ch: NONE } : { lop, mon, kh, cd }
  // sUrl bỏ lớp của chính em khỏi địa chỉ; riêng tầng Lớp phải ghi rõ, không thì thành trang đầu
  const lopUrl = (k) => `${url()}?lop=${encodeURIComponent(k)}`
  const treeUrl = (s) => (s.ch ? url(s.ch === NONE ? OTHER : s.ch) : s.mon !== undefined ? sUrl(s.lop, s.mon, s.kh, s.cd) : s.lop !== undefined ? lopUrl(s.lop) : url())
  const at = treeAt(counted, sel)
  const path = current ? { lop: keyOf(current.grade), mon: keyOf(current.subject), kh: keyOf(current.course_id), cd: keyOf(current.section) } : sel
  const course = path.kh !== undefined ? courseById.get(path.kh) || null : null
  const inGroup = uniqueChapters(counted.filter((c) =>
    (lop === undefined || keyOf(c.grade) === lop) && (mon === undefined || keyOf(c.subject) === mon) && (kh === undefined || keyOf(c.course_id) === kh) && (cd === undefined || keyOf(c.section) === cd)))

  // Đường dẫn: Thư viện › (Lớp) › Khóa, hoặc Môn nếu bài không thuộc khóa › Chương
  const trail = [['Thư viện', url()]]
  if (path.mon !== undefined) {
    if (multi) trail.push([gradeLabel(gradeFromKey(path.lop)), lopUrl(path.lop)])
    trail.push(course ? [courseLabel(course), sUrl(path.lop, path.mon, path.kh)] : [subjectLabel(fromKey(path.mon)), sUrl(path.lop, path.mon)])
    if (path.cd !== undefined) trail.push([sectionText(fromKey(path.cd)), sUrl(path.lop, path.mon, course ? path.kh : undefined, path.cd)])
    if (!current) trail.pop()
  }

  const title = cd !== undefined ? sectionText(fromKey(cd)) : course ? courseLabel(course) : mon !== undefined ? subjectLabel(fromKey(mon)) : lop !== undefined ? `Khóa học ${gradeLabel(gradeFromKey(lop))}` : 'Khóa học của em'
  // Tầng khóa: mọi khóa của lớp / môn đang chọn, kèm chương nằm ngoài khóa
  const shelf = kh === undefined && cd === undefined && !at.course
  const shownCourses = shelf ? courses.filter((k) => inGroup.some((c) => c.course_id === k.id) || counted.some((c) => c.course_id === k.id && (lop === undefined || keyOf(c.grade) === lop) && (mon === undefined || keyOf(c.subject) === mon))) : []
  const looseSections = shelf ? looseOf(inGroup) : []

  return (
    <div className="hs-trang hs-hoc">
      <h1 className="sr-only">Thư viện</h1>
      <div className="hs-hoc-luoi">
        <StudyTree chapters={counted} counts={new Map(counted.map((c) => [c.id, c.lessons + c.assignments]))} none={other.lessons.length + other.assignments.length} noneLabel={OTHER_NAME}
          sel={sel} url={treeUrl} pending={!data} result="Xem mục này" now={now} hideNow />
        <section className="hs-hoc-chinh">
          {loading && <div className="hs-the hs-cho" aria-busy="true" role="status" aria-label="Đang tải" />}
          <ErrorBox message={error} onRetry={reload} />
          {data && !error && <>
            {(view || mon !== undefined) && (
              <nav className="hs-duong-dan" aria-label="Đường dẫn">
                {trail.map(([label, to]) => <span key={to}><Link to={to}>{label}</Link><Icon name="right" size={14} /></span>)}
              </nav>
            )}
            {view ? (
              <ChapterView
                chapter={current}
                items={itemsOf(view)}
                folders={(data.folders || []).filter((f) => f.chapter_id === current?.id)}
                sessions={chapters.filter((c) => c.id === view && c.session_label)}
              />
            ) : <>
              {mon === undefined && now && (
                <div className="hs-the hs-hoc-den">
                  <SubjectMark subject={now.subject} />
                  <span className="hs-giua"><small className="hs-nhac">Em đang học đến</small><b>{now.title}</b><small>{[subjectLabel(now.subject), now.section && sectionText(now.section)].filter(Boolean).join(' · ')}</small></span>
                  <Link to={url(now.id)} className="hs-vang">Học tiếp <Icon name="right" size={18} /></Link>
                </div>
              )}
              {mon === undefined && !now && chapters.length > 0 && <p className="hs-ghi">Mở một chủ đề rồi bấm "Đánh dấu đang học" để lần sau vào học tiếp nhanh hơn.</p>}
              <div className="hs-dau-muc">
                <h2>{title}</h2>
                <span>{shelf ? shownCourses.length > 0 && `${shownCourses.length} khóa` : cd === undefined ? `${at.sections.length} chương` : `${inGroup.length} chủ đề`}</span>
              </div>
              {(course || at.course?.course) && cd === undefined && <Progress {...courseProgress((course || at.course.course).id)} />}

              {inGroup.length === 0 && !(shelf && (shownCourses.length || (mon === undefined && hasOther))) && (
                <div className="hs-the hs-trong">
                  {course ? 'Khóa chưa có bài nào mở cho em. Thầy cô sẽ mở dần theo buổi học nhé.' : mon !== undefined ? 'Không có chủ đề nào ở mục này.' : 'Chưa có bài nào được giao cho em.'}
                  {mon !== undefined && <> <Link to={url()}>Về Thư viện</Link></>}
                </div>
              )}
              <div className="hs-luoi-the">
                {shownCourses.map((k) => <CourseCard key={k.id} course={k} stats={courseProgress(k.id)} to={sUrl(keyOf(k.grade), keyOf(k.subject), k.id)} />)}
                {cd === undefined && (shelf ? looseSections : at.sections).map((x) => {
                  const c = x.chapters[0]
                  return <Tile key={`${keyOf(c.grade)}${keyOf(c.subject)}${x.key}`} to={sUrl(keyOf(c.grade), keyOf(c.subject), shelf ? '-' : at.course?.key, x.key)}
                    subject={c.subject} kind={shelf ? [subjectLabel(c.subject), multi && gradeLabel(c.grade)].filter(Boolean).join(' · ') : 'Chương'} title={sectionText(x.section)} now={x.chapters.some((t) => t.id === now?.id)}
                    facts={[`${x.chapters.length} chủ đề`]} todo={x.chapters.reduce((n, t) => n + t.todo, 0)} />
                })}
                {cd !== undefined && inGroup.map((c) => (
                  <Tile key={c.id} to={url(c.id)} subject={c.subject} kind="Chủ đề" title={c.title} now={c.id === now?.id} facts={[c.lessons && `${c.lessons} bài giảng`, c.assignments && `${c.assignments} bài tập`]} todo={c.todo} />
                ))}
                {mon === undefined && hasOther && (
                  <Tile to={url(OTHER)} kind="Chưa xếp chủ đề" title={OTHER_NAME} facts={[other.lessons.length && `${other.lessons.length} bài giảng`, other.assignments.length && `${other.assignments.length} bài tập`]} todo={other.assignments.filter((r) => r.status === 'todo').length} />
                )}
              </div>
              {mon === undefined && lop === undefined && <Fresh lessons={data.lessons} assignments={data.assignments} subjectOf={(cid) => chapters.find((c) => c.id === cid)?.subject} />}
            </>}
          </>}
        </section>
      </div>
    </div>
  )
}

/** Chương nằm ngoài khóa, tách riêng theo lớp và môn @param {any[]} list */
function looseOf(list) {
  const out = new Map()
  for (const c of list) {
    if (c.course_id) continue
    const k = `${keyOf(c.grade)}|${keyOf(c.subject)}|${keyOf(c.section)}`
    if (!out.has(k)) out.set(k, { key: keyOf(c.section), section: c.section, chapters: [] })
    out.get(k).chapters.push(c)
  }
  return [...out.values()]
}

// Bài tập đã nộp / tổng số bài tập đang mở
function Progress({ done, total }) {
  if (!total) return null
  return (
    <span className="hs-tien-do">
      <span className="hs-thanh"><i style={{ width: `${Math.round((done / total) * 100)}%` }} /></span>
      <small>Đã nộp {done}/{total} bài</small>
    </span>
  )
}

/** Một ô trong lưới: khóa, chương hoặc chủ đề @param {any} props */
function Tile({ to, subject, kind, title, facts, todo, now, children }) {
  return (
    <Link to={to} className="hs-the hs-o">
      {subject === undefined ? <span className="hs-mon" aria-hidden="true"><Icon name="folder" size={20} /></span> : <SubjectMark subject={subject} />}
      <span className="hs-giua">
        <small>{now ? <span className="hs-nhac"><i className="hs-dang-hoc" /> Đang học</span> : kind}</small>
        <b>{title}</b>
      </span>
      <small className="hs-o-so">{facts.filter(Boolean).join(' · ')}{todo > 0 && <span className="hs-nhan is-warn">{todo} bài chưa làm</span>}</small>
      {children}
    </Link>
  )
}

function CourseCard({ course, stats, to }) {
  return (
    <Tile to={to} subject={course.subject} kind={`${subjectLabel(course.subject)}${course.grade ? ` · ${gradeLabel(course.grade)}` : ''}`} title={course.title}
      facts={[`${stats.sections} chương`, stats.lessons && `${stats.lessons} bài giảng`, stats.total ? `${stats.total} bài tập` : 'Chưa có bài tập nào được mở']}>
      <Progress done={stats.done} total={stats.total} />
    </Tile>
  )
}

// Bài mới được giao gần đây nhất, theo giờ giao
function Fresh({ lessons, assignments, subjectOf }) {
  const list = [...lessons.map((l) => ({ at: l.assigned_at, l })), ...assignments.map((r) => ({ at: r.assigned_at, r }))].filter((x) => x.at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 4)
  if (!list.length) return null
  return (
    <section className="hs-nhom">
      <h2>Mới được giao</h2>
      <ul className="hs-the hs-ds">{list.map(({ l, r }) => (l ? <LessonRow key={l.id} l={l} /> : <AssignmentRow key={r.assignment.id} r={r} subject={subjectOf(r.assignment.chapter_id)} />))}</ul>
    </section>
  )
}

function LessonRow({ l }) {
  const { isNew } = useNotifications()
  const gv = teacherLabel(l.assigned_by, useTeacherNames())
  return (
    <li>
      <Link to={`/student/lessons/${l.id}`} className="hs-dong">
        <span className="hs-mon" aria-hidden="true"><Icon name="lesson" size={20} /></span>
        <span className="hs-giua">
          <b>{l.title}{isNew(l.assigned_at) && <span className="hs-moi">Mới</span>}</b>
          <small>{['Bài giảng', gv, l.video_url && 'Có video', l.file_path && 'Có file', formatDate(l.created_at)].filter(Boolean).join(' · ')}</small>
        </span>
        <span className="hs-nhan">Đọc bài</span>
      </Link>
    </li>
  )
}

function AssignmentRow({ r, subject }) {
  const { isNew } = useNotifications()
  const gv = teacherLabel(r.assigned_by, useTeacherNames())
  const a = r.assignment
  const score = officialScore(r)
  const todo = r.status === 'todo'
  const due = dueInfo(a.due_date)
  const [tone, text] = r.pendingExamTime ? ['', `Điểm mở lúc ${formatTimeVN(r.pendingExamTime)}`]
    : r.examLabel ? ['ok', r.examLabel]
    : todo ? [due.tone, due.text]
    : score !== null ? ['diem', `${score.toLocaleString('vi-VN')} điểm`]
    : r.status === 'checked' ? ['', 'Chưa có điểm'] : ['xong', STATUS_LABEL[r.status] || r.status]
  return (
    <li>
      <Link to={`/student/assignments/${a.id}`} className="hs-dong">
        <SubjectMark subject={subject} />
        <span className="hs-giua">
          <b>{a.title}{isNew(r.assigned_at) && <span className="hs-moi">Mới</span>}</b>
          <small>{[r.pendingExamTime ? 'Kiểm tra chung' : TYPE_LABEL[a.type] || a.type, gv, todo && !r.examLabel ? `Chưa làm${a.due_date ? `, hạn ${formatDate(a.due_date)}` : ''}` : score !== null && STATUS_LABEL[r.status]].filter(Boolean).join(' · ')}</small>
        </span>
        <span className={`hs-nhan is-${tone}`}>{text}</span>
      </Link>
    </li>
  )
}

// Một chủ đề: bài giảng + bài tập (bài chưa làm lên trước).
// sessions: dòng của chủ đề trong các khóa riêng có nhãn buổi giáo viên đặt ("Buổi 3 · 12/11")
function ChapterView({ chapter, items, folders, sessions = [] }) {
  const { lessons, assignments } = items
  const grouped = groupByFolder(folders, lessons, assignments, (x) => (x.assignment || x).folder_id).filter((g) => g.lessons.length + g.assignments.length > 0)
  const groups = grouped.some((g) => g.folder) ? grouped : null
  const rows = (ls, as) => <ul className="hs-the hs-ds">{ls.map((l) => <LessonRow key={l.id} l={l} />)}{as.map((r) => <AssignmentRow key={r.assignment.id} r={r} subject={chapter?.subject} />)}</ul>

  return (
    <>
      <div className="hs-the hs-hoc-den">
        {chapter && <SubjectMark subject={chapter.subject} />}
        <span className="hs-giua">
          <h2>{chapter ? chapter.title : OTHER_NAME}</h2>
          <small>{chapter ? [subjectLabel(chapter.subject), chapter.grade && gradeLabel(chapter.grade), chapter.section && sectionText(chapter.section)].filter(Boolean).join(' · ') : OTHER_HINT}</small>
          {sessions.length > 0 && <small className="hs-buoi">{sessions.map((c) => <span key={c.course_id} title={`Khóa ${c.course?.title || ''}`}><Icon name="calendar" size={14} /> {c.session_label}</span>)}</small>}
        </span>
        {chapter && <StudyNowButton chapterId={chapter.id} />}
        <Progress done={assignments.filter((r) => r.status !== 'todo').length} total={assignments.length} />
      </div>
      {groups ? groups.map(({ folder, lessons: ls, assignments: as }) => (
        <details key={folder?.id || 'loose'} open className="hs-dong-lai">
          <summary><Icon name="folder" size={17} /> {folder ? folder.name : OTHER_NAME} ({ls.length + as.length})</summary>
          {rows(ls, as)}
        </details>
      )) : <>
        <section className="hs-nhom"><h2>Bài giảng <span>{lessons.length}</span></h2>{lessons.length ? rows(lessons, []) : <div className="hs-the hs-trong">Chưa có bài giảng.</div>}</section>
        <section className="hs-nhom"><h2>Bài tập <span>{assignments.length}</span></h2>{assignments.length ? rows([], assignments) : <div className="hs-the hs-trong">Chưa có bài tập.</div>}</section>
      </>}
    </>
  )
}
