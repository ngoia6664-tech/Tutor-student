import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ContextPanel from '../ContextPanel.jsx'

// Khối nhỏ ở cột phải trang chủ học sinh: nhập mã nhóm do giáo viên đưa
export default function JoinCodePanel() {
  const [code, setCode] = useState('')
  const navigate = useNavigate()
  function go(e) {
    e.preventDefault()
    const c = code.trim()
    if (c) navigate(`/join/${encodeURIComponent(c.toUpperCase())}`)
  }
  return (
    <ContextPanel title="Nhập mã nhóm" icon="users">
      <form className="join-code-form" onSubmit={go}>
        <input type="text" value={code} onChange={(e) => setCode(e.target.value)} maxLength={12} placeholder="Mã 6 ký tự" aria-label="Mã nhóm" autoCapitalize="characters" />
        <button type="submit" className="btn btn-small btn-primary" disabled={!code.trim()}>
          Vào nhóm
        </button>
      </form>
    </ContextPanel>
  )
}
