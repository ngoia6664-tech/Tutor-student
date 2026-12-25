import { useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext.jsx'
import { hasConsent, saveConsent } from '../lib/consent.js'
import { errMsg } from '../lib/errors.js'
import { useAsync } from '../lib/useAsync.js'
import ErrorBox from './ErrorBox.jsx'
import Icon from './Icon.jsx'
import Loading from './Loading.jsx'

// Người đã qua bước này trong lần mở app hiện tại: đổi trang không hỏi máy chủ lại
let passed = ''

/**
 * Chặn mọi trang bên trong tới khi người đang đăng nhập đồng ý đúng phiên bản chính sách.
 * Địa chỉ trang không đổi nên đồng ý xong là vào đúng chỗ đang định vào.
 * @param {{ children: import('react').ReactNode }} props
 */
export default function ConsentGate({ children }) {
  const { session, profile } = useAuth()
  const [, setPassed] = useState(passed)
  const who = session && profile ? `${profile.id} ${profile.role}` : ''
  // Chưa đăng nhập, hoặc hồ sơ đang tải lại: trang bên trong tự xử lý. Đã qua rồi thì không bao giờ gỡ trang đang mở (bài đang làm dở).
  if (!who || who === passed) return children
  return <ConsentStep key={who} onPass={() => { passed = who; setPassed(who) }} />
}

const EMPTY = { data: false, terms: false, secret: false }

/** @param {{ onPass: () => void }} props */
function ConsentStep({ onPass }) {
  const { profile, user, signOut } = useAuth()
  const { data: agreed, loading, error, reload } = useAsync(() => hasConsent(profile), [])
  const [is16, setIs16] = useState(/** @type {boolean | null} */ (null))
  const [guardian, setGuardian] = useState({ name: '', relation: '', contact: '' })
  const [ticks, setTicks] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(/** @type {string | null} */ (null))
  const student = profile.role === 'student'

  useEffect(() => {
    if (agreed) onPass()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agreed])

  if (loading || agreed) return <Loading full text="Đang kiểm tra xác nhận đồng ý..." />

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setFailed(null)
    try {
      await saveConsent(profile.role, { is16, ...guardian })
      onPass()
    } catch (err) {
      setFailed(errMsg(err))
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    setFailed(null)
    const { error: stuck } = await signOut()
    if (!stuck) return
    setFailed(errMsg(stuck))
    setBusy(false)
  }

  /** Đổi tuổi là đổi người đồng ý: bỏ các ô đã tích @param {boolean} value */
  function pickAge(value) {
    setIs16(value)
    setTicks(EMPTY)
  }
  const field = (key) => ({
    required: true, disabled: busy, value: guardian[key],
    onChange: (e) => setGuardian((g) => ({ ...g, [key]: e.target.value })),
  })
  const tick = (key, label) => (
    <label className="check">
      <input type="checkbox" required disabled={busy} checked={ticks[key]} onChange={(e) => setTicks((t) => ({ ...t, [key]: e.target.checked }))} />
      <span>{label}</span>
    </label>
  )
  const logout = (
    <button type="button" className="btn btn-ghost" disabled={busy} onClick={leave}>
      <Icon name="logout" />
      Đăng xuất
    </button>
  )

  if (error) {
    return (
      <main className="page narrow consent">
        <div className="card">
          <ErrorBox message={error} onRetry={reload}>{logout}</ErrorBox>
          <ErrorBox message={failed} />
        </div>
      </main>
    )
  }

  return (
    <main className="page narrow consent">
      <form className="card" onSubmit={submit}>
        <h1>{student ? 'Trước khi vào học' : 'Trước khi vào Danlora'}</h1>
        <p className="muted small">Tài khoản: <b>{profile.full_name || 'chưa có tên'}</b> ({user.email})</p>

        {student && (
          <fieldset>
            <legend>Em đã đủ 16 tuổi chưa?</legend>
            <label className="check">
              <input type="radio" name="is16" required disabled={busy} checked={is16 === true} onChange={() => pickAge(true)} />
              <span>Em đã đủ 16 tuổi</span>
            </label>
            <label className="check">
              <input type="radio" name="is16" required disabled={busy} checked={is16 === false} onChange={() => pickAge(false)} />
              <span>Em chưa đủ 16 tuổi</span>
            </label>
          </fieldset>
        )}
        {is16 === false && (
          <p className="alert alert-info" role="status">
            <b>Em đưa máy cho cha mẹ hoặc người giám hộ</b> đọc và điền tiếp phần dưới nhé. Chưa có người lớn ở đây thì em đăng xuất, lúc khác mở lại.
          </p>
        )}

        {(!student || is16 !== null) && (
          <>
            <h2>Tóm tắt</h2>
            <ul>
              {student
                ? <li><b>Lưu gì:</b> tên, email, lớp; câu trả lời, ảnh bài làm, điểm, lời phê, tiến độ học{is16 === false && '; tên và liên hệ của phụ huynh'}.</li>
                : <li><b>Lưu gì:</b> tên, email; bài giảng, đề bài, điểm và lời phê thầy cô tạo ra.</li>}
              <li><b>Để làm gì:</b> đăng nhập, giao bài, chấm bài, báo kết quả. Không bán dữ liệu, không quảng cáo.</li>
              <li><b>Ai xem:</b> {student
                ? 'học sinh, giáo viên đang dạy và người vận hành Danlora. Bạn học không xem được bài làm của nhau.'
                : 'thầy cô, học sinh được giao bài và người vận hành Danlora.'}</li>
              <li><b>Lưu ở đâu:</b> dịch vụ nước ngoài (Supabase, Vercel, Google), nên dữ liệu có thể nằm ngoài Việt Nam.</li>
              <li><b>Đổi ý:</b> rút lại đồng ý lúc nào cũng được, gửi thư tới danlora.app@gmail.com. Rút lại thì ngừng dùng Danlora.</li>
            </ul>
            <p>
              Đọc đủ: <a href="/chinh-sach" target="_blank" rel="noopener">Chính sách quyền riêng tư</a>
              {' · '}
              <a href="/dieu-khoan" target="_blank" rel="noopener">Điều khoản sử dụng</a>
            </p>

            {is16 === false && (
              <fieldset>
                <legend>Cha mẹ hoặc người giám hộ</legend>
                <label className="field">
                  <span>Họ và tên</span>
                  <input type="text" maxLength={80} autoComplete="off" {...field('name')} />
                </label>
                <label className="field">
                  <span>Quan hệ với học sinh</span>
                  <select {...field('relation')}>
                    <option value="">Chọn...</option>
                    <option>Cha</option>
                    <option>Mẹ</option>
                    <option>Người giám hộ</option>
                  </select>
                </label>
                <label className="field">
                  <span>Số điện thoại hoặc email</span>
                  <input type="text" maxLength={254} autoComplete="off" autoCapitalize="none" aria-describedby="consent-contact" {...field('contact')} />
                  <small id="consent-contact" className="muted">Giáo viên không thấy. Chỉ người vận hành và tài khoản học sinh này đọc được.</small>
                </label>
              </fieldset>
            )}

            {tick('data', is16 === false
              ? 'Tôi là cha, mẹ hoặc người giám hộ, đồng ý cho Danlora lưu và xử lý dữ liệu của học sinh này và liên hệ của tôi như trên, kể cả lưu ngoài Việt Nam.'
              : 'Tôi đồng ý cho Danlora lưu và xử lý dữ liệu của tôi như trên, kể cả lưu ngoài Việt Nam.')}
            {tick('terms', is16 === false
              ? 'Tôi đã đọc và đồng ý với Điều khoản sử dụng, thay mặt học sinh này.'
              : 'Tôi đã đọc và đồng ý với Điều khoản sử dụng.')}
            {!student && tick('secret', 'Tôi cam kết giữ kín dữ liệu học sinh: chỉ dùng để dạy, chấm và trao đổi với gia đình, không đăng hay chia sẻ cho người khác.')}
          </>
        )}

        <ErrorBox message={failed} />
        <div className="row">
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Đang xử lý...' : 'Đồng ý và tiếp tục'}</button>
          {logout}
        </div>
      </form>
    </main>
  )
}
