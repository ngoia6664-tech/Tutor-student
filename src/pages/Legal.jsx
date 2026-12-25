import { Link } from 'react-router-dom'
import Markdown from '../components/Markdown.jsx'
import ThemeToggle from '../components/ThemeToggle.jsx'
import { POLICY_VERSION } from '../lib/consent.js'
import PRIVACY from '../lib/legal/chinh-sach.md?raw'
import TERMS from '../lib/legal/dieu-khoan.md?raw'

// Trang công khai /chinh-sach và /dieu-khoan: xem được khi chưa đăng nhập
/** @param {{ terms?: boolean }} props */
export default function Legal({ terms = false }) {
  return (
    <div className="page legal">
      <nav className="row" aria-label="Chính sách và điều khoản">
        <a className="btn btn-ghost" href="/home.html">Trang chủ</a>
        {terms
          ? <Link className="btn btn-ghost" to="/chinh-sach">Chính sách quyền riêng tư</Link>
          : <Link className="btn btn-ghost" to="/dieu-khoan">Điều khoản sử dụng</Link>}
        <ThemeToggle />
      </nav>
      <main className="card">
        <Markdown>{(terms ? TERMS : PRIVACY).replace('{{PHIEN_BAN}}', POLICY_VERSION.split('-').reverse().join('/'))}</Markdown>
      </main>
    </div>
  )
}
