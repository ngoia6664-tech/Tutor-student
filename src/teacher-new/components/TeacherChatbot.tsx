import { useEffect, useRef, useState } from 'react'
import { renderMathMarkdown } from '../utils/mathRenderer'
import { streamLumi, LUMI_NOT_CONNECTED } from '../utils/lumiClient'
import LumiMascot from './LumiMascot'
import type { LumiState } from './LumiMascot'
import Icon from './Icon'
import './TeacherChatbot.css'

interface Message { role: 'user' | 'model'; text: string; notice?: string }
export default function TeacherChatbot() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [state, setState] = useState<LumiState>('idle')
  const [busy, setBusy] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const launcher = useRef<HTMLButtonElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const status = state === 'think' ? 'Đang suy nghĩ…' : state === 'analysis' ? 'Đang soạn câu trả lời…' : state === 'talk' ? 'Đang trả lời…' : ''

  function close() { setOpen(false); launcher.current?.focus() }
  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.stopPropagation(); close() } }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [open])
  useEffect(() => { body.current?.scrollTo({ top: body.current.scrollHeight }) }, [messages, status, open])
  useEffect(() => () => { controller.current?.abort(); if (timer.current) clearInterval(timer.current) }, [])

  function stop() {
    controller.current?.abort()
    controller.current = null
    if (timer.current) clearInterval(timer.current)
    setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, notice: 'Đã dừng trả lời.' } : m))
    setBusy(false); setState('idle')
  }

  async function send() {
    const text = input.trim()
    if (!text || busy) return
    const history = [...messages.filter(m => m.text && !m.notice), { role: 'user' as const, text }]
    const abort = new AbortController()
    controller.current = abort
    setInput(''); setBusy(true); setState('think')
    setMessages([...messages, { role: 'user', text }, { role: 'model', text: '' }])
    const started = performance.now()
    let answer = '', shown = 0, done = false, finishedAt = 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced'
    const update = (patch: Partial<Message>) => setMessages(prev => prev.map((m, i) => i === prev.length - 1 ? { ...m, ...patch } : m))
    timer.current = setInterval(() => {
      if (abort.signal.aborted) return
      const now = performance.now()
      if (now - started < 650) return
      if (now - started < 1300 || !answer) { setState('analysis'); return }
      setState('talk')
      // Catch up within a few seconds of the last network chunk, even for long replies.
      const step = Math.max(reduced ? 24 : 2, Math.ceil((answer.length - shown) / 22))
      shown = Math.min(answer.length, shown + step)
      if (done && now - finishedAt > 2200) shown = answer.length
      update({ text: answer.slice(0, shown) })
      if (done && shown === answer.length) {
        if (timer.current) clearInterval(timer.current)
        controller.current = null; setBusy(false); setState('success')
      }
    }, reduced ? 100 : 32)
    try {
      await streamLumi(history.map(m => ({ role: m.role, text: m.text })), text => { answer += text }, abort.signal)
      if (abort.signal.aborted) return
      if (!answer.trim()) throw new Error('blocked')
      done = true; finishedAt = performance.now()
    } catch (error) {
      if (abort.signal.aborted) return
      abort.abort()
      if (timer.current) clearInterval(timer.current)
      const code = error instanceof Error ? error.message : ''
      const notice = code === 'not-connected' ? LUMI_NOT_CONNECTED + '. Thầy/cô chờ bản sau nhé.'
        : code === 'key' ? 'Máy chủ Lumi chưa có khóa Gemini.'
        : code === 'invalid-key' ? 'Khóa Gemini không hợp lệ hoặc chưa được cấp quyền.'
        : code === 'quota' ? 'Gemini đã hết hạn mức. Thầy/cô thử lại sau nhé.'
        : code === 'blocked' ? 'Lumi chưa thể trả lời nội dung này. Thầy/cô thử diễn đạt lại nhé.'
        : 'Không kết nối được Gemini. Thầy/cô kiểm tra mạng rồi thử lại nhé.'
      update({ notice }); controller.current = null; setBusy(false); setState('error')
    }
  }

  return <div className="lumi-dock">
    {open && <section id="lumi-chat" className="lumi-panel" role="dialog" aria-label="Trò chuyện với Lumi">
      <header className="lumi-header">
        <LumiMascot state={state === 'idle' ? 'wave' : state} />
        <div><strong>Lumi</strong><small>Trợ lý Vật lý của thầy/cô</small></div>
        <button type="button" className="icon-btn" onClick={close} aria-label="Đóng Lumi"><Icon name="close" size={18} /></button>
      </header>
      <div ref={body} className="lumi-history" role="log" aria-label="Lịch sử trò chuyện" aria-live="off">
        <div className="lumi-message">Em là Lumi, trợ lý Vật lý của thầy/cô. Hôm nay em có thể giúp gì ạ?</div>
        {messages.map((m, i) => <div key={i} className={'lumi-message ' + (m.role === 'user' ? 'lumi-user' : '')}>
          {/* Text only: never load model-supplied images. React escapes text; only KaTeX generates HTML. */}
          {renderMathMarkdown(m.text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1'))}
          {m.notice && <p className="lumi-notice">{m.notice}</p>}
          {i === messages.length - 1 && status && <small className="lumi-status" role="status">{status}</small>}
        </div>)}
      </div>
      <p className="lumi-privacy">Lumi chưa nối máy chủ nên chưa trả lời được. Khi nối, chỉ nội dung trò chuyện được gửi đi; Lumi có thể nhầm, thầy/cô kiểm tra lại nhé.</p>
      <form className="lumi-compose" onSubmit={event => { event.preventDefault(); void send() }}>
        <textarea ref={inputRef} aria-label="Tin nhắn cho Lumi" placeholder="Hỏi Lumi về Vật lý…" rows={2} maxLength={16000} value={input} onChange={event => setInput(event.target.value)} onKeyDown={event => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send() }
        }} />
        {busy ? <button type="button" className="lumi-send" onClick={stop} aria-label="Dừng trả lời">Dừng</button>
          : <button type="submit" className="lumi-send" disabled={!input.trim()} aria-label="Gửi tin nhắn"><Icon name="send" size={18} /></button>}
      </form>
      <small className="lumi-hint">Enter để gửi · Shift+Enter xuống dòng</small>
    </section>}
    <button ref={launcher} type="button" className="lumi-launcher" onClick={() => open ? close() : setOpen(true)} aria-label="Mở Lumi" title="Lumi" aria-expanded={open} aria-controls="lumi-chat">
      <LumiMascot state={state} />
    </button>
  </div>
}
