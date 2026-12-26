// @ts-nocheck — nợ kiểu: xóa dòng này rồi chạy npm run typecheck để sửa
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { supabase } from '../lib/supabase.js'
import { countOpenReports } from '../lib/reports.js'
import { MASCOT_EVENT } from '../lib/celebrate.js'
import { LOCK_MESSAGE, useStudying } from '../lib/studyLock.js'
import { prefersReducedMotion, useSettings } from '../lib/settings.js'
import { mascotSound } from '../lib/spaceSound.js'
import FormulaText, { plainText } from './FormulaText.jsx'
import { BackPanda, BallPanda, Bamboo, FrontPanda, SleepingPanda } from './PandaArt.jsx'
import { useEquippedOutfit } from '../contexts/PandaShopContext.jsx'
import { LOOKS } from './panda/outfitLooks.jsx'
import { INTERACTIONS, PandaActLayer, actClass, stageOverflow, useHold, usePandaAct } from './panda/PandaAct.jsx'

// Giáo sư Gấu Trúc: linh vật góc dưới phải.
// mood: idle ngồi · climb leo tre (quay lưng, ôm cây) · walk đi bộ ục ịch · roll lăn tròn → dizzy chóng mặt
//       · teach giảng bài (bảng đen mini) · talk nói · cheer ăn mừng · sleep cuộn tròn ngủ
//       · wait ngồi đọc sách đợi (khi học sinh đang làm bài: không đi dạo / leo / lăn / ngủ).
// - Bấm vào: giảng một mẹo trên bảng đen; lần đầu ưu tiên nhắc bài (học sinh: quá hạn / sắp hết hạn; giáo viên: câu bị báo lỗi).
//   Bấm dồn dập (≥ 3 lần / 4 giây) thì trêu lại, nhắc làm bài, quá 7 lần thì giận: mood 'sulk' nằm cuộn giả ngủ vài giây.
// - Nghe sự kiện 'mascot' (lib/celebrate.js) để nói / nhảy lên ăn mừng.
// - Mặc bộ đang chọn ở Panda Fashion Shop ở MỌI tư thế (ngồi, leo, lăn, ngủ...) + viền sáng theo bộ (styles/panda-skin.css).
// - Bộ từ Hiếm ⭐⭐ có hoạt cảnh riêng (components/panda/PandaAct.jsx): GIỮ chuột / ngón tay trên gấu kể cả khi đang leo / đi / lăn → mood 'act',
//   gấu diễn rồi về idle. Bấm thường vẫn là nhắc bài / giảng mẹo. Không bao giờ tự phát.
// - Rảnh thì cứ ~10 giây làm một trò (leo tre hay gặp nhất); 30 giây không thao tác thì ngủ.
// - Tự ẩn khi đang làm đề có tính giờ (styles/mascot.css). "Cất gấu" thu gấu lại thành nút nhỏ, nhớ trên máy này.
const HIDE_KEY = 'mascot-hidden'
const SLEEP_AFTER = 30_000
const ACTIVITY_EVERY = 10_000
// Trò khi rảnh: tỉ lệ chọn + thời lượng (khớp animation trong mascot.css)
const ACTIVITIES = [
  { mood: 'climb', weight: 5, ms: 9_000 },
  { mood: 'walk', weight: 3, ms: 10_000 },
  { mood: 'roll', weight: 2, ms: 6_500, then: { mood: 'dizzy', ms: 2_200 } }, // lăn xong thì chóng mặt
]

// Mẹo học chung cho mọi môn
const TIPS = [
  'Đọc kỹ đề: "đúng" hay "không đúng"? Một chữ đổi cả đáp án!',
  'Gạch chân điều đề cho và điều đề hỏi trước khi làm nhé.',
  'Gặp câu khó thì đánh dấu, làm câu khác trước rồi quay lại.',
  'Làm xong nhớ đọc lại một lượt, sửa lỗi nhỏ là giữ được điểm đó.',
  'Thử kể lại bài vừa học bằng lời của em. Kể được là đã hiểu!',
  'Ôn câu sai là cách tiến bộ nhanh nhất đó!',
  'Học một chút mỗi ngày tốt hơn học dồn một lần.',
  'Chỗ nào chưa hiểu, ghi ra giấy để hỏi thầy cô nha.',
]

// Mẹo cho giáo viên (bấm gấu sau lần nhắc việc đầu). Không có mục Góp ý: góp ý sẽ chuyển sang admin
const TUTOR_TIPS = [
  'Chấm xong nhớ bấm Lưu chấm để học sinh thấy điểm ngay nhé.',
  'Lời phê ngắn từng câu giúp học sinh biết sửa đúng chỗ đó.',
  'Cần cho học sinh sửa lại? Bấm Cho nộp lại, lời phê vẫn được giữ.',
  'Câu bị báo lỗi nằm ở mục Báo lỗi đề, xử lý xong thì đánh dấu nhé.',
  'Sửa nhiều hoặc Xóa nhiều ở Thư viện giúp dọn nhiều bài cùng lúc.',
  'Giao bài cho cả nhóm: chọn nhóm học sinh trước rồi giao, khỏi tick từng em.',
  'Đề có tính giờ: đặt thời gian khi soạn, học sinh sẽ thấy đồng hồ khi làm bài.',
]

// Bị chọc dồn dập: đếm số lần bấm trong POKE_WINDOW. 1–2 lần phản hồi bình thường, 3–4 lần trêu lại,
// 5–6 lần nhắc làm bài, từ 7 lần thì giận: nằm cuộn giả ngủ SULK_MS (bấm trong lúc đó không phản ứng)
const POKE_WINDOW = 4_000
const SULK_MS = 6_000
const TEASE = ['Bạn thích bấm tôi lắm à? 👀', 'Ơ kìa, chọc hoài vậy? 👀', 'Bấm nhẹ thôi, tôi nhột đó 😆']
const NAG = ['Bài tập vẫn còn kia kìa…', 'Chọc tôi không ra điểm đâu, làm bài đi nào…', 'Thôi mà, bài tập đang đợi bạn kìa…']
const TUTOR_NAG = ['Bài chờ chấm vẫn đợi thầy/cô kìa…', 'Chọc tôi không chấm được bài đâu, vào chấm nào…', 'Thôi mà, học sinh đang đợi điểm đó…']
const SULK = 'Hừm, giận rồi! Tôi đi ngủ đây, đừng chọc nữa 😤 Zzz…'

// Điện thoại (khớp @media trong mascot.css / layout.css)
export const PHONE = '(max-width: 600px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)'
const REWARD_MS = 3_500

// Lời tự bật (sự kiện 'mascot') trên điện thoại ở trang làm bài không được che đề:
// 0 = không hiện; thưởng = hiện ngắn; undefined = như thường (kể cả lời thu lại thưởng: dài, cần đọc hết)
export function autoBubbleMs(text, path, phone) {
  if (!phone || !/^\/student\/assignments\/[^/]+/.test(path)) return undefined
  if (/thu lại \d/.test(text)) return undefined
  return /\+\d+ (Xu|Sao)|Huy hiệu "|Khiên đã đỡ/.test(text) ? REWARD_MS : 0
}

const pick = (list) => list[Math.floor(Math.random() * list.length)]

function pickActivity() {
  let r = Math.random() * ACTIVITIES.reduce((n, a) => n + a.weight, 0)
  return ACTIVITIES.find((a) => (r -= a.weight) < 0) || ACTIVITIES[0]
}

function readHidden() {
  try {
    return localStorage.getItem(HIDE_KEY) === '1'
  } catch {
    return false
  }
}

function writeHidden(v) {
  try {
    localStorage.setItem(HIDE_KEY, v ? '1' : '0')
  } catch {
    // không lưu được thì chỉ ẩn trong lần mở này
  }
}

// Lời nhắc quan trọng nhất lúc này, hoặc null
async function reminder(profile) {
  if (profile.role !== 'student') {
    // Báo lỗi + bài chờ chấm (status 'done'): có cả hai thì nói chung một dòng. Góp ý không nhắc (sẽ chuyển sang admin)
    const [reports, pending] = await Promise.all([
      countOpenReports(),
      supabase.from('assignment_recipients').select('student_id', { count: 'exact', head: true }).eq('status', 'done').then((r) => r.count || 0),
    ])
    if (reports && pending) return `Có ${pending} bài chờ chấm và ${reports} câu báo lỗi đang chờ thầy/cô.`
    if (pending) return `Có ${pending} bài học sinh vừa nộp đang chờ thầy/cô chấm.`
    if (reports) return `Có ${reports} câu bị học sinh báo lỗi đang chờ thầy/cô xem.`
    return null
  }
  const { data } = await supabase
    .from('assignment_recipients')
    .select('assignment:assignments(due_date)')
    .eq('student_id', profile.id)
    .eq('status', 'todo')
  const today = new Date().toISOString().slice(0, 10)
  const soon = new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10)
  const due = (data || []).map((r) => r.assignment?.due_date).filter(Boolean)
  const overdue = due.filter((d) => d < today).length
  const dueSoon = due.filter((d) => d >= today && d <= soon).length
  if (overdue) return `Bạn còn ${overdue} bài quá hạn, làm ngay nhé!`
  if (dueSoon) return `Có ${dueSoon} bài sắp hết hạn trong 2 ngày tới đó!`
  if (data?.length) return `Bạn còn ${data.length} bài chưa làm. Cố lên!`
  return null
}

// Tắt "Linh vật Panda" (Cài đặt): không vẽ gì và không chạy gì (timer, lắng nghe sự kiện gỡ hết theo component).
// Khác "Cất gấu" vẫn để nút nhỏ gọi lại.
export default function Mascot() {
  return useSettings().mascot ? <MascotBody /> : null
}

function MascotBody() {
  const { profile } = useAuth()
  const isTutor = profile.role !== 'student'
  const [hidden, setHidden] = useState(readHidden)
  const [mood, setMoodState] = useState('idle')
  const [bubble, setBubble] = useState(null) // { kind: 'board' | 'speech', text, id }
  const moodRef = useRef('idle')
  const stageEl = useRef(null)
  const actFrom = useRef('0 0') // chỗ gấu đang đứng lúc bắt đầu diễn
  const sleepy = useRef(false)
  const timers = useRef({})
  const reminded = useRef(false)
  const pokes = useRef([]) // thời điểm các lần bấm gần đây (chống bấm dồn dập)
  const outfit = useEquippedOutfit()
  const look = LOOKS[outfit.id]
  const act = usePandaAct(outfit)
  const studying = useStudying()
  const studyingRef = useRef(studying)
  studyingRef.current = studying
  const settings = useSettings()
  const reduceMotion = prefersReducedMotion()
  // Tắt "Animation của Panda" (Cài đặt): không đi dạo / leo / lăn, chuyển động nhẹ tắt bằng CSS (styles/settings.css)
  const stillMascot = reduceMotion || !settings.mascotAnimation

  function setMood(m) {
    moodRef.current = m
    setMoodState(m)
  }

  // Hết việc: buồn ngủ rồi thì ngủ, không thì ngồi chờ
  function rest() {
    setMood(sleepy.current ? 'sleep' : 'idle')
  }

  // Tiếng hiệu ứng của gấu: im khi đang làm bài, tab ẩn hoặc đang ngắm vũ trụ (gấu bị che, explorer có tiếng riêng)
  function sound(kind) {
    if (studyingRef.current || document.hidden || document.documentElement.classList.contains('space-exploring')) return
    mascotSound(kind)
  }

  function say(text, m = 'talk', ms) {
    clearTimeout(timers.current.bubble)
    clearTimeout(timers.current.activity)
    const kind = m === 'teach' ? 'board' : 'speech'
    sound(m === 'cheer' || m === 'teach' ? m : 'talk')
    setBubble({ kind, text, id: Date.now(), brief: !!ms })
    setMood(m)
    timers.current.bubble = setTimeout(() => {
      setBubble(null)
      rest()
    }, ms || (kind === 'board' ? 9000 : m === 'cheer' ? 4500 : 6500))
  }

  // Lời từ trang khác (nộp bài, ôn đúng...)
  useEffect(() => {
    const on = (e) => {
      const ms = autoBubbleMs(e.detail.text, window.location.pathname, window.matchMedia?.(PHONE).matches)
      if (ms !== 0) say(e.detail.text, e.detail.mood, ms)
    }
    window.addEventListener(MASCOT_EVENT, on)
    return () => window.removeEventListener(MASCOT_EVENT, on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 30 giây không thao tác thì buồn ngủ; thao tác lại thì tỉnh
  useEffect(() => {
    let last = 0
    const wake = () => {
      // Cuộn bắn sự kiện liên tục: đặt lại hẹn giờ tối đa 1 lần/giây (trừ khi gấu đang ngủ thì tỉnh ngay)
      const now = Date.now()
      if (now - last < 1000 && moodRef.current !== 'sleep') return
      last = now
      clearTimeout(timers.current.sleep)
      sleepy.current = false
      if (moodRef.current === 'sleep') setMood('idle')
      timers.current.sleep = setTimeout(() => {
        if (studyingRef.current) return // đang làm bài: gấu ngồi đợi, không ngủ
        sleepy.current = true
        if (moodRef.current === 'idle') setMood('sleep')
      }, SLEEP_AFTER)
    }
    const events = ['pointerdown', 'keydown', 'scroll']
    events.forEach((ev) => window.addEventListener(ev, wake, { passive: true }))
    wake()
    const t = timers.current
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, wake))
      Object.values(t).forEach(clearTimeout)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Rảnh thì cứ ~10 giây làm một trò. Không chạy khi animation tắt / gấu đã cất;
  // bỏ lượt khi tab ẩn hoặc đang ngắm vũ trụ (app bị che, không ai nhìn)
  useEffect(() => {
    if (stillMascot || hidden) return
    const id = setInterval(() => {
      if (moodRef.current !== 'idle' || studyingRef.current) return
      if (document.hidden || document.documentElement.classList.contains('space-exploring')) return
      const a = pickActivity()
      setMood(a.mood)
      timers.current.activity = setTimeout(() => {
        if (moodRef.current !== a.mood) return
        if (!a.then) return rest()
        setMood(a.then.mood)
        timers.current.activity = setTimeout(() => moodRef.current === a.then.mood && rest(), a.then.ms)
      }, a.ms)
    }, ACTIVITY_EVERY)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stillMascot, hidden])

  // Vừa tắt animation khi gấu đang dở trò: về ngồi yên
  useEffect(() => {
    if (stillMascot && ['walk', 'climb', 'roll', 'dizzy'].includes(moodRef.current)) {
      clearTimeout(timers.current.activity)
      rest()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stillMascot])

  // Đếm lần bấm gần đây; trả về true nếu đã phản ứng kiểu "bị chọc" (không cần giảng / nhắc nữa)
  function reactToSpam() {
    if (moodRef.current === 'sulk') return true // đang giận: lờ đi
    const now = Date.now()
    const recent = (pokes.current = [...pokes.current.filter((t) => now - t < POKE_WINDOW), now])
    const n = recent.length
    if (n >= 7) {
      pokes.current = []
      clearTimeout(timers.current.activity)
      say(SULK, 'sulk')
      clearTimeout(timers.current.bubble)
      timers.current.bubble = setTimeout(() => setBubble(null), 2500)
      timers.current.sulk = setTimeout(() => {
        say('Thôi được rồi, hết giận rồi đó. Học tiếp nào! 🐼')
      }, SULK_MS)
      return true
    }
    if (n >= 5) return say(pick(isTutor ? TUTOR_NAG : NAG)), true
    if (n >= 3) return say(pick(TEASE)), true
    return false
  }

  // Đang leo / đi / lăn dở mà diễn: trượt về góc cùng nhịp bước ra sân diễn (.mascot-body translate), không nhảy phắt
  function whereNow() {
    const el = stageEl.current
    const x = new DOMMatrix(getComputedStyle(el).transform).m41
    const y = new DOMMatrix(getComputedStyle(el.querySelector('.mascot-body')).transform).m42
    return `${x}px ${y}px`
  }
  useLayoutEffect(() => {
    if (mood === 'act') stageEl.current.animate({ translate: [actFrom.current, '0 0'] }, { duration: 400, easing: 'ease' })
  }, [mood])

  // Hoạt cảnh của trang phục: chặn mọi trò khác (mood 'act'), diễn xong về idle. Máy bật giảm chuyển động: chỉ nói câu của hoạt cảnh
  function playAct() {
    if (reduceMotion) {
      say(INTERACTIONS[outfit.interaction].line)
      return true
    }
    clearTimeout(timers.current.bubble)
    clearTimeout(timers.current.activity)
    if (!act.play(rest)) return false
    actFrom.current = whereNow()
    sleepy.current = false
    setBubble(null)
    setMood('act') // tiếng của hoạt cảnh do usePandaAct phát (lib/pandaSfx.js)
    return true
  }

  // Giữ trên gấu: diễn ngay, kể cả đang dở trò (không diễn khi đang làm bài / đang diễn / đang giận / đang mừng)
  function onHold() {
    if (studyingRef.current || ['act', 'sulk', 'cheer'].includes(moodRef.current)) return
    playAct()
  }
  const hold = useHold(onHold, act.has)

  async function onPoke() {
    if (hold.consumeClick()) return // thả tay sau khi giữ: không tính là bấm
    if (moodRef.current === 'act') return // đang diễn: không chạy lại / chồng hoạt cảnh
    if (reactToSpam()) return
    if (studying) return say(LOCK_MESSAGE)
    if (mood === 'sleep') {
      sleepy.current = false
      return say('Ơ... thầy chỉ chợp mắt chút thôi. Học tiếp nào!')
    }
    // Lần bấm đầu: ưu tiên lời nhắc; sau đó giảng mẹo trên bảng
    if (!reminded.current) {
      reminded.current = true
      try {
        const r = await reminder(profile)
        if (r) return say(r)
      } catch {
        // lỗi mạng: giảng mẹo thay vì báo lỗi
      }
    }
    say(pick(isTutor ? TUTOR_TIPS : TIPS), 'teach')
  }

  function hide() {
    sound('hide')
    writeHidden(true)
    setHidden(true)
    setBubble(null)
  }

  function show() {
    writeHidden(false)
    setHidden(false)
    say(
      isTutor
        ? `Chào ${profile.full_name?.split(' ').at(-1) || 'thầy/cô'} nha! Bấm tôi để xem việc cần chấm hôm nay nhé.`
        : `Chào ${profile.full_name?.split(' ').at(-1) || 'bạn'}! Bấm vào thầy để nghe giảng nhé.`
    )
  }

  function closeBubble() {
    clearTimeout(timers.current.bubble)
    setBubble(null)
    rest()
  }

  // Hoạt cảnh bị dừng giữa chừng (đổi bộ) mà mood vẫn 'act': về idle
  useEffect(() => {
    if (!act.playing && moodRef.current === 'act') rest()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [act.playing])

  // Đang diễn: gấu bước ra khỏi góc để cả sân diễn nằm trong màn hình (panda-act.css .mascot-body.is-acting)
  const ov = act.run ? stageOverflow(outfit.stage) : null
  const actShift = ov ? { '--act-r': ov.right, '--act-b': ov.bottom } : undefined
  const glowVars = outfit.glow ? { '--glow-a': outfit.glow[0], '--glow-b': outfit.glow[1] } : undefined

  if (hidden) {
    return (
      <button
        type="button"
        className={`mascot-restore${outfit.glow ? ` has-glow glow-${outfit.tier}` : ''}`}
        style={glowVars}
        onClick={show}
        aria-label="Gọi Giáo sư Gấu Trúc"
        title="Gọi Giáo sư Gấu Trúc"
      >
        <FrontPanda look={look} />
      </button>
    )
  }

  // Đang làm bài: mọi trạng thái rảnh (kể cả đang dở trò) hiện thành ngồi đọc sách đợi
  const shown = studying && ['idle', 'sleep', 'walk', 'climb', 'roll', 'dizzy'].includes(mood) ? 'wait' : mood

  // Mọi tư thế đều mặc bộ đang chọn (look = undefined: Giáo sư Gấu Trúc gốc)
  let art
  if (shown === 'climb') art = <BackPanda look={look} />
  else if (shown === 'roll') art = <BallPanda look={look} />
  else if (shown === 'sleep' || shown === 'sulk') art = <SleepingPanda look={look} /> // giận: nằm cuộn giả ngủ
  // Đang diễn: tư thế riêng của bộ (vd. Kiếm Sĩ / Pháp Sư cầm kiếm, trượng giơ lên)
  else if (shown === 'act') art = <FrontPanda pose={outfit.pose} face={outfit.face} look={look} actFaces={!!act.run} />
  else art = <FrontPanda pose={['teach', 'cheer', 'dizzy', 'wait'].includes(shown) ? shown : 'sit'} face={outfit.face} look={look} />

  return (
    <div
      className={`mascot is-${shown}${outfit.glow ? ` has-glow glow-${outfit.tier}` : ''}`}
      style={glowVars}
    >
      {bubble?.kind === 'board' && (
        <div key={bubble.id} className="mascot-board" role="status">
          <div className="mascot-board-title">Gấu Trúc giảng bài</div>
          <p className="mascot-board-text">
            <Typed text={bubble.text} instant={stillMascot} />
          </p>
          <BubbleActions onClose={closeBubble} onHide={hide} />
        </div>
      )}
      {bubble?.kind === 'speech' && (
        <div key={bubble.id} className="mascot-speech" role="status">
          <Typed text={bubble.text} instant={stillMascot || bubble.brief} />
          <BubbleActions onClose={closeBubble} onHide={hide} />
        </div>
      )}
      <div className="mascot-stage" ref={stageEl}>
        {shown === 'climb' && <Bamboo />}
        <button
          type="button"
          className={`mascot-body${actClass(act.run, stillMascot)}${hold.holding ? ' is-holding' : ''}`}
          onClick={onPoke}
          {...hold.handlers}
          style={actShift}
          aria-label={`Giáo sư Gấu Trúc: bấm để ${isTutor ? 'xem nhắc việc và mẹo chấm bài' : 'nghe giảng'}${act.has ? ', giữ để xem hoạt cảnh' : ''}`}
        >
          <PandaActLayer run={act.run} lite={stillMascot} part="back" stage={outfit.stage} />
          {art}
          <PandaActLayer run={act.run} lite={stillMascot} stage={outfit.stage} />
          {shown === 'wait' && (
            <span className="mascot-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
          {shown === 'sulk' && (
            <span className="mascot-sulk" aria-hidden="true">
              😤
            </span>
          )}
          {(shown === 'sleep' || shown === 'sulk') && (
            <span className="mascot-z" aria-hidden="true">
              z<span>z</span>
            </span>
          )}
        </button>
      </div>
    </div>
  )
}

// Chữ hiện dần như đang viết phấn (animation gấu tắt / giảm chuyển động: hiện ngay, không chạy hẹn giờ). Công thức trong `...` được tô nổi bật
function Typed({ text, instant }) {
  const plain = plainText(text)
  const [typed, setN] = useState(instant ? plain.length : 0)
  useEffect(() => {
    if (instant) return
    const id = setInterval(() => setN((k) => (k >= plain.length ? (clearInterval(id), k) : k + 1)), 28)
    return () => clearInterval(id)
  }, [plain, instant])
  const n = instant ? plain.length : typed
  return (
    <>
      <FormulaText text={text} shown={n} />
      <span className="sr-only">{plain.slice(n)}</span>
    </>
  )
}

function BubbleActions({ onClose, onHide }) {
  return (
    <>
      <button type="button" className="mascot-x" onClick={onClose} aria-label="Đóng" title="Đóng">
        ×
      </button>
      <button type="button" className="mascot-stow" onClick={onHide}>
        Cất gấu
      </button>
    </>
  )
}
