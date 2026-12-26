import { formatDate } from '../lib/format.js'

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']

/** @param {string} iso @param {number} n */
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
/** Ngày hôm nay theo giờ Việt Nam, cùng cách tính ngày của máy chủ */
export const todayVN = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

/**
 * Bảy ngày của tuần này, ngày nào nằm trong chuỗi Ôn tập đang có. Máy chủ chỉ trả độ dài chuỗi và ngày cuối
 * nên ngày ôn trước khi chuỗi đứt không hiện được.
 * @param {{ current?: number, last_completed_date?: string | null, last_shield_date?: string | null } | null | undefined} streak
 * @param {string} today yyyy-mm-dd
 */
export function streakWeek(streak, today) {
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
  const done = new Set()
  let d = streak?.last_completed_date
  for (let left = streak?.current || 0; d && left > 0 && d >= monday; d = addDays(d, -1)) {
    if (d === streak?.last_shield_date) continue // khiên đỡ ngày này: không tính là một ngày ôn
    done.add(d)
    left--
  }
  return DAYS.map((label, i) => {
    const date = addDays(monday, i)
    return { label, date, on: done.has(date), shield: date === streak?.last_shield_date, today: date === today }
  })
}

/** @param {{ streak: any }} props */
export default function StreakWeek({ streak }) {
  return (
    <ol className="hs-tuan" aria-label="Ôn tập trong tuần này">
      {streakWeek(streak, todayVN()).map((d) => (
        <li key={d.date} className={`${d.on ? 'is-on' : ''}${d.today ? ' is-nay' : ''}`} title={`${formatDate(d.date)}${d.on ? ': đã ôn' : d.shield ? ': khiên giữ chuỗi' : ''}`}>
          <i aria-hidden="true">{d.shield && !d.on ? '🛡️' : ''}</i>
          <span>{d.today ? 'Nay' : d.label}<span className="sr-only">{d.on ? ', đã ôn' : d.shield ? ', khiên giữ chuỗi' : ''}</span></span>
        </li>
      ))}
    </ol>
  )
}
