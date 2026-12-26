import { useEffect, useRef, useSyncExternalStore } from 'react'
import { useSettings } from '../lib/settings.js'

// Cảnh theo mùa sau đầu trang của học sinh. Hết mùa, hoặc em tắt trong Cài đặt, thì về nền tre (StudentNav.jsx).
// Lưu riêng vì lib/settings.js chỉ giữ các khóa nó biết
const KEY = 'hs-canh-mua'
const listeners = new Set()
const read = () => {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}
let on = read()

/** @param {boolean} v */
export function setSeasonOn(v) {
  on = v
  try {
    localStorage.setItem(KEY, v ? '1' : '0')
  } catch {
    // không lưu được: chỉ nhớ trong lần mở này
  }
  listeners.forEach((fn) => fn())
}
/** @param {() => void} fn */
const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const useSeasonOn = () => useSyncExternalStore(subscribe, () => on, () => on)

/** Mùa đông: 1/12 đến hết 31/1 hằng năm, theo giờ Việt Nam @param {Date} [now] */
export const isWinter = (now = new Date()) => [12, 1].includes(Number(now.toLocaleDateString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', month: 'numeric' })))

export default function WinterScene() {
  return (
    <div className="hs-canh" aria-hidden="true">
      <div className="hs-dong-anh" />
      {/* animatedBackground: "Tối ưu" trong Cài đặt tắt mục này */}
      {useSettings().animatedBackground && <Snow />}
    </div>
  )
}

/** Tuyết thưa sau các thẻ. Đứng yên khi máy bật giảm chuyển động, thẻ trình duyệt ẩn, hoặc đang mở Kính thiên văn */
function Snow() {
  const canvas = useRef(/** @type {HTMLCanvasElement | null} */ (null))
  useEffect(() => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')
    const root = document.documentElement
    let W = 0
    let H = 0
    let raf = 0
    /** @type {{ x: number, y: number, r: number, flake: boolean, vy: number, vx: number, sway: number, phase: number, spin: number, alpha: number }[]} */
    let flakes = []
    /** @param {number} y */
    const make = (y) => {
      const flake = Math.random() < 0.32
      const r = flake ? 3 + Math.random() * 2.4 : 1.5 + Math.random() * 1.8
      return { x: Math.random() * W, y, r, flake, vy: 0.36 + r / 9, vx: (Math.random() - 0.5) * 0.24, sway: 0.25 + Math.random() * 0.45, phase: Math.random() * 6.3, spin: Math.random() * 6.3, alpha: 0.4 + Math.random() * 0.26 }
    }
    function draw() {
      raf = 0
      ctx.clearRect(0, 0, W, H)
      if (still.matches || document.hidden) return
      raf = requestAnimationFrame(draw)
      if (root.classList.contains('space-exploring')) return
      const dark = root.dataset.theme === 'dark'
      ctx.strokeStyle = dark ? '#e9f4fa' : '#9ab4bf'
      ctx.fillStyle = dark ? '#e5f2f8' : '#b2c8d1'
      for (const f of flakes) {
        f.phase += 0.011
        f.y += f.vy
        f.x += f.vx + Math.sin(f.phase) * f.sway
        f.spin += 0.004
        if (f.y > H + 14) Object.assign(f, make(-14))
        ctx.globalAlpha = f.alpha
        ctx.beginPath()
        if (f.flake) {
          for (let i = 0; i < 6; i++) {
            const a = f.spin + (i * Math.PI) / 3
            ctx.moveTo(f.x, f.y)
            ctx.lineTo(f.x + Math.cos(a) * f.r, f.y + Math.sin(a) * f.r)
          }
          ctx.stroke()
        } else {
          ctx.arc(f.x, f.y, f.r, 0, 6.3)
          ctx.fill()
        }
      }
    }
    const start = () => {
      if (!raf) raf = requestAnimationFrame(draw)
    }
    function resize() {
      const d = Math.min(window.devicePixelRatio || 1, 2)
      W = window.innerWidth
      H = window.innerHeight
      c.width = Math.round(W * d)
      c.height = Math.round(H * d)
      ctx.setTransform(d, 0, 0, d, 0, 0)
      const n = W <= 820 ? 13 : 26
      if (flakes.length !== n) flakes = Array.from({ length: n }, () => make(Math.random() * H))
      start()
    }
    resize()
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', start)
    still.addEventListener('change', start)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', start)
      still.removeEventListener('change', start)
    }
  }, [])
  return <canvas ref={canvas} className="hs-tuyet" />
}
