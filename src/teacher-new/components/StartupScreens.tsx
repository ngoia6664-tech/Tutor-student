import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'

export function OldUiLink() {
  return <a href="/teacher/students" target="_top">Giao diện cũ</a>
}

type RetryProps = { onRetry: () => void }

export function StartupError({ message, onRetry }: RetryProps & { message: string }) {
  return <div className="data-state is-error" role="alert">
    <div>
      <p>{message}</p>
      <div className="data-state-actions">
        <button type="button" onClick={onRetry}>Thử lại</button>
        <OldUiLink />
      </div>
    </div>
  </div>
}

export function StartupWait({ text, onRetry }: RetryProps & { text: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000)
    return () => clearTimeout(timer)
  }, [])

  return <div className="data-state" role="status">
    <div>
      <p>{text}</p>
      {slow && <>
        <p>Mạng đang chậm hoặc bị ngắt.</p>
        <div className="data-state-actions">
          <button type="button" onClick={onRetry}>Thử lại</button>
          <OldUiLink />
        </div>
      </>}
    </div>
  </div>
}

export class CrashGuard extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info)
  }

  render() {
    if (this.state.error) return <StartupError
      message={`Trang gặp lỗi: ${this.state.error.message}`}
      onRetry={() => location.reload()} />
    return this.props.children
  }
}
