import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { dueInfo } from '../../lib/format.js'
import { mascotSay } from '../../lib/celebrate.js'
import { subjectLabel } from '../../lib/chapters.js'
import { myHeldRecipients, withHeldRecipients } from '../../lib/examApi.js'
import { fetchMyTeacherNames } from '../../lib/teacherNames.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { usePandaShop } from '../../contexts/PandaShopContext.jsx'
import Icon from '../../components/Icon.jsx'
import StreakWeek, { streakWeek, todayVN } from '../../components/StreakWeek.jsx'
import { DailyDialog, NEXT } from '../../components/StreakFlame.jsx'
import SubjectMark, { SubjectIcon } from '../../components/SubjectMark.jsx'
import { todoUrl } from '../../components/StudentNav.jsx'
import { draftMap, draftTimes, loadTodo } from './loadTodo.js'

const SHOWN = 4 // số bài chưa làm hiện ở "Việc hôm nay"; còn lại xem ở Bài cần làm
const NEXT_SHOWN = 3 // số bài ở "Sắp tới"

/** Việc nên làm trước nhất: bài dở vừa làm gần nhất, rồi bài gần hạn nhất đang mở
 * @param {any[]} list @param {Map<string, number>} drafts @param {Map<string, string>} labels @param {Map<string, number>} [times] */
export function pickFirst(list, drafts, labels, times = new Map()) {
  const open = list.filter((r) => labels.get(r.assignment.id) !== 'Chưa mở')
  const recent = (r) => times.get(r.assignment.id) || 0
  return open.filter((r) => drafts.has(r.assignment.id)).sort((a, b) => recent(b) - recent(a))[0]
    || open.find((r) => r.assignment.due_date && !dueInfo(r.assignment.due_date).text.startsWith('Quá hạn'))
    || open[0] || null
}

/** Tách bài còn lại: việc hôm nay (đang dở, quá hạn, hạn trong 3 ngày) và sắp tới (hạn xa, không hạn, đề chưa mở)
 * @param {any[]} list @param {any} first bài đã nằm ở thẻ xanh @param {Map<string, number>} drafts @param {Map<string, string>} labels */
export function splitToday(list, first, drafts, labels) {
  const rest = list.filter((r) => r !== first)
  /** @param {any} r */
  const isToday = ({ assignment: a }) => labels.get(a.id) !== 'Chưa mở' && (drafts.has(a.id) || ['danger', 'warn'].includes(dueInfo(a.due_date).tone))
  return { today: rest.filter(isToday), later: rest.filter((r) => !isToday(r)) }
}

/** Gấu chào khi mở Trang chủ, mỗi lần mở app một lần @param {string} name @param {number | null} left số việc còn lại; null = chưa tải xong */
function useGreeting(name, left) {
  useEffect(() => {
    if (left === null) return
    try {
      if (sessionStorage.getItem('hs-chao')) return
    } catch {
      // không đọc được thì vẫn chào
    }
    // Gấu tải lười: đợi một chút để kịp lắng nghe; đánh dấu khi nói thật vì StrictMode hủy hẹn giờ đầu
    const t = setTimeout(() => {
      try {
        sessionStorage.setItem('hs-chao', '1')
      } catch {
        // bỏ qua
      }
      mascotSay(`Chào ${name}!\n${left ? `Còn ${left} việc nhé.` : 'Hôm nay xong hết rồi.'}`)
    }, 1200)
    return () => clearTimeout(t)
  }, [name, left])
}

// Trang chủ của học sinh: một việc nên làm trước, việc hôm nay, tuần này
export default function StudentToday() {
  const { profile } = useAuth()
  const { search } = useLocation()
  const shop = usePandaShop()?.data
  const [daily, setDaily] = useState(false)
  const { data, loading, error, reload } = useAsync(async () => {
    const start = new Date(`${todayVN()}T00:00:00+07:00`)
    const [todo, done, held, teachers] = await Promise.all([
      loadTodo(profile),
      supabase.from('assignment_recipients').select('submitted_at, assignment:assignments(id, title, chapter_id)')
        .eq('student_id', profile.id).in('status', ['done', 'checked']).gte('submitted_at', start.toISOString()).then(unwrap),
      myHeldRecipients(),
      fetchMyTeacherNames(),
    ])
    return { ...todo, isNew: !teachers.size && !todo.list.length, done: withHeldRecipients(done, held).filter((r) => r.assignment && new Date(r.submitted_at) >= start) }
  }, [profile.id, profile.grade])

  const chapterById = new Map((data?.chapters || []).map((c) => [c.id, c]))
  /** @param {any} a */
  const subjectOf = (a) => chapterById.get(a.chapter_id)?.subject ?? null
  const drafts = draftMap(data, profile.id)
  const first = data ? pickFirst(data.list, drafts, data.examLabels, draftTimes(data, profile.id)) : null
  const dailyDone = !!shop?.streak?.done_today
  const hasDaily = dailyDone || !!shop?.dailyAvailable
  const { today, later } = splitToday(data?.list || [], first, drafts, data?.examLabels || new Map())
  const rows = today.slice(0, SHOWN)
  const doneCount = (data?.done.length || 0) + (dailyDone ? 1 : 0)
  const total = doneCount + today.length + (first ? 1 : 0) + (hasDaily && !dailyDone ? 1 : 0)
  useGreeting(profile.full_name?.trim().split(/\s+/).at(-1) || 'em', data && !data.isNew ? total - doneCount : null)

  // Link cũ của Bài cần làm (/student?lop=…&ch=…) vẫn mở đúng danh sách đang lọc
  if (/[?&](lop|mon|kh|cd|ch)=/.test(search)) return <Navigate to={`/student/todo${search}`} replace />
  if (error) return (
    <div className="hs-trang">
      <h1 className="sr-only">Trang chủ</h1>
      <section className="hs-the hs-loi" role="alert">
        <h2>Chưa tải được bài hôm nay</h2>
        <p>Mạng đang chập chờn. Bài em đã làm vẫn còn nguyên.</p>
        <button type="button" className="btn btn-primary" onClick={reload}><Icon name="refresh" /> Thử lại</button>
        <p className="small">Chi tiết: {error}</p>
      </section>
    </div>
  )
  return (
    <div className="hs-trang">
      <h1 className="sr-only">Trang chủ</h1>
      {loading && !data ? (
        <div className="hs-hai" aria-busy="true" role="status" aria-label="Đang tải">
          <div className="hs-the hs-cho" /><div className="hs-the hs-viec hs-cho" /><div className="hs-the hs-cho" />
        </div>
      ) : (
        <div className="hs-hai">
          <Hero first={first} drafts={drafts} subject={first && subjectOf(first.assignment)} isNew={!!data?.isNew} canReview={hasDaily && !dailyDone} onReview={() => setDaily(true)} />
          <section className="hs-the hs-viec">
            <div className="hs-viec-dau">
              <h2>Việc hôm nay</h2>
              {total > 0 && <p><span className="sr-only">Đã xong </span><b>{doneCount}</b>/{total} việc</p>}
              {total > 0 && <span className="hs-thanh" aria-hidden="true"><i style={{ width: `${(100 * doneCount) / total}%` }} /></span>}
            </div>
            {!hasDaily && !rows.length && !data?.done.length ? (
              <p className="hs-trong">{first ? 'Chỉ còn bài ở thẻ xanh là xong.' : later.length ? 'Hôm nay chưa có việc gấp.' : 'Hôm nay chưa có việc nào. Bài thầy cô giao sẽ hiện ở đây.'}</p>
            ) : (
              <ul className="hs-ds">
                {hasDaily && (
                  <li>
                    <button type="button" className={dailyDone ? 'hs-dong is-xong-dong' : 'hs-dong'} onClick={() => setDaily(true)}>
                      <span className={dailyDone ? 'hs-mon is-xong' : 'hs-mon is-on'} aria-hidden="true"><Icon name={dailyDone ? 'check' : 'gift'} size={20} /></span>
                      <span className="hs-giua"><b>Ôn 5 câu để giữ chuỗi</b><small>Ôn tập mỗi ngày</small></span>
                      <span className={dailyDone ? 'hs-nhan is-xong' : 'hs-nhan is-warn'}>{dailyDone ? 'Xong' : 'Có thưởng Xu'}</span>
                    </button>
                  </li>
                )}
                {rows.map(({ assignment: a }) => {
                  const due = dueInfo(a.due_date)
                  const exam = data?.examLabels.get(a.id)
                  const draft = drafts.get(a.id)
                  return (
                    <li key={a.id}>
                      <Link to={`/student/assignments/${a.id}`} className="hs-dong">
                        <SubjectMark subject={subjectOf(a)} />
                        <span className="hs-giua"><b>{a.title}</b><small><b>{subjectLabel(subjectOf(a))}</b>{a.is_exam ? ' · Đề thi' : ''}{draft ? ` · đang dở, đã trả lời ${draft} câu` : ''}</small></span>
                        <span className={`hs-nhan is-${exam ? 'ok' : due.tone}`}>{exam || due.text}</span>
                      </Link>
                    </li>
                  )
                })}
                {data?.done.map(({ assignment: a }) => (
                  <li key={a.id}>
                    <Link to={`/student/assignments/${a.id}`} className="hs-dong is-xong-dong">
                      <span className="hs-mon is-xong" aria-hidden="true"><Icon name="check" size={20} /></span>
                      <span className="hs-giua"><b>{a.title}</b><small><b>{subjectLabel(subjectOf(a))}</b> · đã nộp hôm nay</small></span>
                      <span className="hs-nhan is-xong">Xong</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {later.length > 0 && (
              <div className="hs-sap">
                <h3>Sắp tới</h3>
                <ul>
                  {later.slice(0, NEXT_SHOWN).map(({ assignment: a }) => (
                    <li key={a.id}><Link to={`/student/assignments/${a.id}`}><span>{a.title}</span><small>{data?.examLabels.get(a.id) || dueInfo(a.due_date).text}</small></Link></li>
                  ))}
                </ul>
              </div>
            )}
            {data && data.list.length > rows.length + (first ? 1 : 0) && <Link to={todoUrl()} className="hs-chan">Xem cả {data.list.length} bài <Icon name="right" size={16} /></Link>}
          </section>
          {shop?.streak && <Week streak={shop.streak} />}
        </div>
      )}
      {daily && <DailyDialog onClose={() => setDaily(false)} />}
    </div>
  )
}

/** @param {{ streak: any }} props */
function Week({ streak }) {
  const next = NEXT.find((t) => t.min > Math.max(1, streak.current)) // mốc 1 ngày có ngay sau lần ôn đầu, không đáng nhắc
  return (
    <section className="hs-the hs-tuan-the">
      <div className="hs-tuan-dau">
        <h2>Tuần này</h2>
        <small>Đã ôn {streakWeek(streak, todayVN()).filter((d) => d.on).length}/7 ngày</small>
      </div>
      <StreakWeek streak={streak} />
      <Link to="/student/me" className="hs-chan">
        <Icon name="gift" size={18} />
        <span>{next ? <>Còn <b>{next.min - streak.current}</b> ngày tới mốc {next.min} ngày, {next.name}</> : 'Em đã qua mọi mốc chuỗi'}</span>
        <Icon name="right" size={16} />
      </Link>
    </section>
  )
}

/** @param {{ first: any, drafts: Map<string, number>, subject: string | null, isNew: boolean, canReview: boolean, onReview: () => void }} props */
function Hero({ first, drafts, subject, isNew, canReview, onReview }) {
  if (isNew) return <JoinHero />
  if (!first) return (
    <section className="hs-xanh hs-hero">
      <span className="hs-huy">Hôm nay</span>
      <h2>{canReview ? 'Hết bài rồi, còn Ôn tập là xong' : 'Hôm nay xong hết rồi'}</h2>
      <p>{canReview ? 'Vài câu ngắn để nhớ lâu hơn và giữ chuỗi.' : 'Em có thể nghỉ, hoặc đọc thêm một bài trong Thư viện.'}</p>
      {canReview
        ? <button type="button" className="hs-vang" onClick={onReview}>Ôn tập giữ chuỗi <Icon name="right" size={22} /></button>
        : <Link to="/student/library" className="hs-vang">Mở Thư viện <Icon name="right" size={22} /></Link>}
    </section>
  )
  const a = first.assignment
  const n = drafts.get(a.id)
  const due = dueInfo(a.due_date)
  return (
    <section className="hs-xanh hs-hero">
      <span className="hs-huy">{n ? 'Đang làm dở' : due.text.startsWith('Quá hạn') ? 'Bài quá hạn, vẫn nộp được' : a.due_date ? 'Bài gần hạn nhất' : 'Bài nên làm'}</span>
      <h2>{a.title}</h2>
      <p className="hs-chip-hang">
        <span><SubjectIcon subject={subject} size={15} />{subjectLabel(subject)}</span>
        {n && <span>Đã trả lời {n} câu</span>}
        {a.due_date && <span><Icon name="clock" size={15} />{due.text}</span>}
      </p>
      <Link to={`/student/assignments/${a.id}`} className="hs-vang">{n ? 'Làm tiếp' : 'Làm bài'} <Icon name="right" size={22} /></Link>
    </section>
  )
}

function JoinHero() {
  const [code, setCode] = useState('')
  const navigate = useNavigate()
  return (
    <section className="hs-xanh hs-hero">
      <span className="hs-huy">Bắt đầu</span>
      <h2>Em vào lớp của mình nhé</h2>
      <p>Nhập mã thầy cô đưa. Vào lớp rồi, bài thầy cô giao sẽ hiện ở đây.</p>
      <form className="hs-ma" onSubmit={(e) => {
        e.preventDefault()
        if (code.trim()) navigate(`/join/${encodeURIComponent(code.trim().toUpperCase())}`)
      }}>
        <input type="text" value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} placeholder="Mã lớp" aria-label="Mã lớp" autoCapitalize="characters" autoComplete="off" />
        <button type="submit" className="hs-vang" disabled={!code.trim()}>Vào lớp</button>
      </form>
    </section>
  )
}
