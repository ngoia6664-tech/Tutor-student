// Điểm vào của trang riêng /teacher-new.html (nhúng bằng iframe ở /preview/teacher): tương đương main.tsx của bản mẫu.
// Cả dữ liệu mẫu và thật đều phải qua cửa đăng nhập giáo viên/quản trị viên.
import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import TeacherNewApp from './TeacherNewApp'
import { StartupError, StartupWait } from './components/StartupScreens'
import { loginUrl } from './utils/tabRoute'
import { readDataMode } from '../lib/teacherData'
import { isAppProject, perfLevel } from '../lib/teacherData/access'
import { getSettings, performanceMode } from '../lib/settings.js'

const params = new URLSearchParams(location.search)
const mode = readDataMode(location.search)

// Kính mờ chế độ A: máy yếu / chế độ Tối ưu của app → nền đặc (styles/data-mode.css)
document.documentElement.dataset.perf = perfLevel({
  cores: navigator.hardwareConcurrency,
  memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  appMode: performanceMode(getSettings()),
  force: params.get('perf'),
})

/** Về /login của app, kèm chỗ đang mở; đang trong iframe thì chuyển cả trang cha (cùng nguồn). */
function toLogin() {
  try {
    const page = window.top ?? window
    page.location.replace(loginUrl(page.location))
  } catch {
    location.replace('/login')
  }
}

async function start() {
  const root = createRoot(document.getElementById('root')!)
  const checking = <StartupWait text="Đang kiểm tra đăng nhập..." onRetry={() => location.reload()} />
  const failedLogin = <StartupError message="Không kiểm tra được đăng nhập. Kiểm tra mạng rồi thử lại." onRetry={() => location.reload()} />
  root.render(checking)
  try {
    const { watchStaff, signOutStaff } = await import('../lib/teacherData/staff')
    let stop: (() => void) | undefined
    const connect = () => {
      if (stop) return
      try {
        stop = watchStaff(
          () => flushSync(() => root.render(checking)),
          (me, failed?: boolean) => {
            if (failed) {
              root.render(failedLogin)
              return
            }
            if (!me) return toLogin()
            if (mode === 'real' && !isAppProject(import.meta.env.VITE_SUPABASE_URL)) {
              root.render(<div className="data-state is-error">
                <div>
                  <p>Máy chủ này không dùng được dữ liệu thật trong giao diện mới.</p>
                  <button type="button" onClick={() => location.replace(location.pathname + '?data=mock')}>Về dữ liệu mẫu</button>
                </div>
              </div>)
              return
            }
            root.render(<StrictMode><TeacherNewApp mode={mode} staff={mode === 'real' ? me : undefined} onSignOut={signOutStaff} /></StrictMode>)
          },
        )
      } catch {
        root.render(failedLogin)
      }
    }
    window.addEventListener('pagehide', () => {
      stop?.()
      stop = undefined
      flushSync(() => root.render(null))
    })
    window.addEventListener('pageshow', connect)
    connect()
  } catch {
    root.render(failedLogin)
  }
}

start()
