import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { OUTFITS } from '../../lib/outfits.js'
import { priceOf, rewardMessage } from '../../lib/pandaShop.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { usePandaShop } from '../../contexts/PandaShopContext.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'
import Loading from '../../components/Loading.jsx'
import { timeAgo } from '../../components/NotificationBell.jsx'
import OutfitPanda from '../../components/panda/OutfitPanda.jsx'
import { ShieldRow } from '../../components/shop/StreakShield.jsx'
import { DailyDialog, NEXT } from '../../components/StreakFlame.jsx'
import StreakWeek from '../../components/StreakWeek.jsx'
import labArt from '../../assets/hs-phong-khoa-hoc.svg'
import spaceArt from '../../assets/hs-kinh-thien-van.svg'

const number = new Intl.NumberFormat('vi-VN')

/** Lý do một khoản thưởng: phần trong ngoặc của rewardMessage, câu đầy đủ của nó viết cho lúc vừa nhận @param {any} r */
const reason = (r) => {
  const why = r.meta?.badge ? `Huy hiệu "${r.meta.badge}"` : rewardMessage([r]).text.match(/\((.+?)\)/)?.[1] || 'Thưởng'
  return why[0].toUpperCase() + why.slice(1)
}

// Của em: chuỗi, khiên, Xu, Sao, ba chỗ khám phá, lớp và tài khoản
export default function StudentMe() {
  const { profile } = useAuth()
  const { data, loading, error, reload } = usePandaShop() || {}
  const [daily, setDaily] = useState(false)
  const s = data?.streak
  const owned = data?.ownedOutfitIds || []
  const canBuy = data ? OUTFITS.filter((o) => o.enabled && !owned.includes(o.id) && priceOf(o, data) <= data.coins).length : 0
  const wearing = OUTFITS.find((o) => o.id === data?.equippedOutfitId) || OUTFITS[0]
  const sides = ['artist', 'wizard'].map((id) => OUTFITS.find((o) => o.id === id)).filter((o) => !!o)
  // Bốn mốc quanh chuỗi hiện tại, từ mốc vừa qua (màu lửa, StreakFlame); mốc 1 ngày thì bỏ
  const tiers = NEXT.filter((t) => t.min > 1)
  const passed = s ? tiers.filter((t) => t.min <= s.current).length : 0
  const marks = tiers.slice(Math.min(Math.max(0, passed - 1), tiers.length - 4)).slice(0, 4)

  return (
    <div className="hs-trang">
      <h1 className="sr-only">Của em</h1>
      <ErrorBox message={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && s && (
        <div className="hs-hai hs-em">
          <section className="hs-xanh hs-chuoi" aria-label="Chuỗi Ôn tập">
            <h2>Chuỗi <b>{number.format(s.current)}</b> ngày</h2>
            <p className="small">{s.done_today ? 'Hôm nay đã giữ chuỗi' : 'Hôm nay chưa ôn'} · dài nhất {number.format(s.longest)} ngày</p>
            <StreakWeek streak={s} />
            <ul className="hs-moc" aria-label="Các mốc chuỗi">
              {marks.map((t) => (
                <li key={t.id} className={s.current >= t.min ? 'is-on' : ''}>
                  <b>{t.min}<span className="sr-only"> ngày</span></b><small>{s.current >= t.min ? 'Đã đạt' : t.name}</small>
                </li>
              ))}
            </ul>
            {data.dailyAvailable && !s.done_today && <button type="button" className="hs-vang" onClick={() => setDaily(true)}>Ôn tập giữ chuỗi</button>}
            <div className="hs-khien"><ShieldRow /></div>
          </section>
          <section className="hs-the hs-vi">
            <dl>
              <div><dt>Xu</dt><dd>{number.format(data.coins)}</dd></div>
              <div><dt>Sao</dt><dd>{number.format(data.stars)}</dd></div>
            </dl>
            <h2>Thưởng gần đây</h2>
            <RewardList studentId={profile.id} />
          </section>
        </div>
      )}

      <section className="hs-kham">
        <h2 className="hs-ngoai">Khám phá</h2>
        <div>
          <Link to="/student/shop" className="hs-kp">
            <span className="hs-kp-hinh is-gau" aria-hidden="true">{[sides[0], wearing, sides[1]].map((o, i) => o && <OutfitPanda key={i} outfit={o} />)}</span>
            <b>Tiệm Gấu</b>
            <small>{canBuy ? `Xu của em đủ đổi ${canBuy} bộ đồ` : 'Đổi Xu lấy đồ mới cho gấu, thử trước khi đổi'}</small>
          </Link>
          <button type="button" className="hs-kp" onClick={() => window.dispatchEvent(new Event('open-lab'))}>
            <span className="hs-kp-hinh"><img src={labArt} alt="" /></span>
            <b>Phòng Khoa học</b>
            <small>Căn phòng 3D, bấm đồ vật để xem gần</small>
          </button>
          <button type="button" className="hs-kp" onClick={() => window.dispatchEvent(new Event('open-space'))}>
            <span className="hs-kp-hinh"><img src={spaceArt} alt="" /></span>
            <b>Kính thiên văn</b>
            <small>Ngắm Hệ Mặt Trời, dùng Sao để mở nơi mới</small>
          </button>
        </div>
      </section>

      <nav className="hs-lk" aria-label="Lớp và tài khoản">
        <Link to="/join"><Icon name="plus" size={16} /> Vào lớp bằng mã mời</Link>
        <Link to="/student/me/tai-khoan"><Icon name="user" size={16} /> Tài khoản và Google</Link>
      </nav>
      {daily && <DailyDialog onClose={() => setDaily(false)} />}
    </div>
  )
}

/** Các khoản Xu, Sao nhận gần đây (sổ thưởng trên máy chủ, em chỉ đọc được sổ của mình)
 * @param {{ studentId: string }} props */
function RewardList({ studentId }) {
  const { data, loading, error, reload } = useAsync(async () => unwrap(await supabase.from('economy_ledger')
    .select('id, resource, amount, source, meta, created_at')
    .eq('student_id', studentId).in('resource', ['coin', 'star']).gt('amount', 0).order('id', { ascending: false }).limit(5)), [studentId])
  if (error) return <ErrorBox message={error} onRetry={reload} />
  if (loading) return <p className="muted">Đang tải…</p>
  if (!data?.length) return <p className="muted">Chưa có khoản nào. Nộp bài hoặc Ôn tập mỗi ngày để nhận Xu.</p>
  return (
    <ul>
      {data.map((r) => (
        <li key={r.id}><span>{reason(r)}<small>{timeAgo(r.created_at)}</small></span><b>+{number.format(r.amount)} {r.resource === 'star' ? 'Sao' : 'Xu'}</b></li>
      ))}
    </ul>
  )
}
