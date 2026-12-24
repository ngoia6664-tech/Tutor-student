import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import LumiMascot from './LumiMascot'
import './DailyWelcome.css'

type Props = {
  role: 'teacher' | 'student'
  eligible: boolean
  greeting: string
  detail: string
  summary: string
}

function localDay() {
  const date = new Date()
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export default function DailyWelcome({ role, eligible, greeting, detail, summary }: Props) {
  const [visible, setVisible] = useState(() => {
    const params = new URLSearchParams(location.search)
    if (!eligible || params.has('demo') || params.has('lesson') || params.has('lam-bai')) return false
    try {
      return params.get('chao') === '1' || localStorage.getItem(`lumi-welcome-${role}`) !== localDay()
    } catch { return true }
  })
  const [flying, setFlying] = useState(false)
  const mascot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!visible) return
    if (!eligible) { setVisible(false); return }
    try { localStorage.setItem(`lumi-welcome-${role}`, localDay()) } catch { /* Storage may be unavailable. */ }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'
    const skip = (event: Event) => {
      event.preventDefault()
      event.stopImmediatePropagation()
      setVisible(false)
    }
    window.addEventListener('click', skip, true)
    window.addEventListener('keydown', skip, true)
    // Chế độ thật không có nút Lumi để bay về: mờ dần tại chỗ rồi đóng ngay
    const flies = role !== 'teacher' || !!document.querySelector('.lumi-launcher')
    const departure = window.setTimeout(() => {
      setFlying(true)
      if (reduced || !mascot.current) return
      if (!flies) {
        mascot.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: 'forwards' })
        return
      }
      const source = mascot.current.getBoundingClientRect()
      const target = role === 'teacher' ? document.querySelector('.lumi-launcher .lumi')?.getBoundingClientRect() : null
      const x = (target ? target.x + target.width / 2 : innerWidth - 52) - (source.x + source.width / 2)
      const y = (target ? target.y + target.height / 2 : innerHeight - 52) - (source.y + source.height / 2)
      const scale = target ? target.width / source.width : .14
      mascot.current.animate([
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${scale})`, opacity: role === 'teacher' ? 1 : 0 },
      ], { duration: 650, easing: 'cubic-bezier(.65,0,.25,1)', fill: 'forwards' })
    }, reduced ? 450 : 2450)
    const end = window.setTimeout(() => setVisible(false), reduced ? 650 : flies ? 3100 : 2900)
    return () => {
      clearTimeout(departure)
      clearTimeout(end)
      window.removeEventListener('click', skip, true)
      window.removeEventListener('keydown', skip, true)
      mascot.current?.getAnimations().forEach(animation => animation.cancel())
    }
  }, [visible, eligible, role])

  if (!visible || !eligible) return null
  return createPortal(
    <div className="daily-welcome" data-role={role} data-flying={flying}>
      <div className="welcome-scrim" />
      <div className="welcome-copy" role="status" aria-live="polite" aria-atomic="true">
        <h1>{greeting}</h1>
        <p className="welcome-detail">{detail}</p>
        <p className="welcome-summary">{summary}</p>
      </div>
      <div ref={mascot} className="welcome-mascot" aria-hidden="true">
        <div className="welcome-glow" />
        <LumiMascot state={flying ? 'idle' : 'wave'} />
      </div>
    </div>, document.body,
  )
}
