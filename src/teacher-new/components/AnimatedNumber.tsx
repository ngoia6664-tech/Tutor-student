import { useEffect, useState } from 'react'

function isReducedMotion() {
  if (typeof window === 'undefined') return true
  return (
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) ||
    document.documentElement.dataset.motion === 'reduced'
  )
}

export default function AnimatedNumber({
  value,
  decimals = 0,
  maxDecimals,
  prefix = '',
  suffix = '',
  duration = 750,
  delay = 0,
  keyTrigger,
}: {
  value: number
  decimals?: number
  maxDecimals?: number
  prefix?: string
  suffix?: string
  duration?: number
  delay?: number
  keyTrigger?: string | number
}) {
  const [shown, setShown] = useState(() => (isReducedMotion() ? value : 0))

  useEffect(() => {
    if (isReducedMotion()) {
      setShown(value)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const elapsed = now - t0 - delay
      if (elapsed <= 0) {
        raf = requestAnimationFrame(tick)
        return
      }
      const p = Math.min(1, elapsed / duration)
      // Ease-out cubic: chuyển động chạy số mượt mà từ 0 đến giá trị đích
      const ease = 1 - Math.pow(1 - p, 3)
      setShown(p >= 1 ? value : value * ease)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    setShown(0)
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, delay, keyTrigger])

  return (
    <span>
      {prefix}
      {shown.toLocaleString('vi-VN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: maxDecimals ?? decimals,
      })}
      {suffix}
    </span>
  )
}
