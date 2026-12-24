import { useEffect, useState } from 'react'
import '../styles/waiting.css'

/** Thanh xám giữ chỗ cho một dòng đang tải */
export function WaitRows({ rows = 1, tall = false }: { rows?: number; tall?: boolean }) {
  return Array.from({ length: rows }, (_, i) => <span key={i} className={`wait-row ${tall ? 'is-tall' : ''}`} aria-hidden="true" />)
}

export function WaitNote({ text = 'Đang tải…' }: { text?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(timer)
  }, [])
  return <span className={`wait-note ${slow ? 'is-slow' : ''}`} role="status">{slow ? 'Máy chủ đang bận, vẫn đang tải' : text}</span>
}

/** Khung chờ của cả tab: cột danh sách bên trái, nội dung bên phải */
export function PageWait({ title }: { title: string }) {
  return <div className="page-block wait-page">
    <section className="panel"><WaitNote text={`Đang tải ${title}…`} /><WaitRows rows={6} /></section>
    <section className="panel"><WaitRows rows={3} tall /></section>
  </div>
}
