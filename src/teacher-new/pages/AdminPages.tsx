import { useState } from 'react'
import AnimatedNumber from '../components/AnimatedNumber'
import Icon from '../components/Icon'
import { ADMIN_MODERATION_LIST, ADMIN_WEAK_TOPICS, ADMIN_WEEK_STATS } from '../data/mockData'
import { downloadExcelCsv } from '../utils/exportTools'

const SAMPLE_CSV = `Họ và tên,Khối lớp,Tên đăng nhập / Email,Lớp
Nguyễn Bảo An,12,baoan.12a1@studyduyanh.vn,12A1
Trần Minh Đức,8,minhduc.8a@studyduyanh.vn,8A
Lê Ngọc Hà,8,ngocha.8b@studyduyanh.vn,8B`

export default function AdminPages({
  section,
  onToast,
}: {
  section: 'analytics' | 'bulk-users' | 'moderation' | 'settings'
  onToast: (msg: string) => void
}) {
  // Bulk accounts
  const [csv, setCsv] = useState(SAMPLE_CSV)
  const [created, setCreated] = useState(false)
  const parsedRows = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((l, i) => !(i === 0 && /họ.*tên|email/i.test(l)))
    .map((line, i) => {
      const [name = '', grade = '8', email = '', cls = '8A'] = line.split(/[,\t;]/).map((s) => s.trim())
      return { name, grade, email, cls, pass: `DA@${1200 + i * 37}` }
    })

  // Moderation
  const [mods, setMods] = useState(ADMIN_MODERATION_LIST)

  // Settings
  const [semester, setSemester] = useState('Học kỳ I (2026 – 2027)')
  const [rounding, setRounding] = useState('0.25')

  if (section === 'analytics') {
    const maxV = Math.max(...ADMIN_WEEK_STATS.map((d) => d.visits))
    return (
      <div className="page-block">
        <div className="toolbar">
          <div className="title-row">
            <span className="title-badge"><Icon name="chart" size={22} /></span>
            <div>
              <h1>Phân tích toàn trường</h1>
              <p className="muted">Thống kê lượt vào học hôm nay, bài tập đã nộp và chuyên đề học sinh hay sai nhất để định hướng chuyên môn.</p>
            </div>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-ico is-teal"><Icon name="users" size={24} /></span>
            <div><span>Vào học hôm nay</span><div className="kpi-val"><strong><AnimatedNumber value={118} /></strong> <small>/ 124 HS</small></div></div>
          </div>
          <div className="kpi-card">
            <span className="kpi-ico is-mint"><Icon name="check" size={24} /></span>
            <div><span>Bài tập đã nộp hôm nay</span><div className="kpi-val"><strong><AnimatedNumber value={84} /></strong> <small>bài</small></div></div>
          </div>
          <div className="kpi-card is-gold">
            <span className="kpi-ico is-amber"><Icon name="star" size={24} /></span>
            <div><span>Điểm TB toàn trung tâm</span><div className="kpi-val"><strong><AnimatedNumber value={8.1} decimals={1} /></strong> <small>/ 10</small></div></div>
          </div>
          <div className="kpi-card is-lime">
            <span className="kpi-ico is-green"><Icon name="leaf" size={24} /></span>
            <div><span>Chuyên đề sai nhiều nhất</span><div className="kpi-val"><strong>48%</strong> <small>Đúng/Sai 4 ý</small></div></div>
          </div>
        </div>

        <div className="split-grid">
          <section className="panel">
            <div className="panel-head"><h3>Lượt học & Nộp bài 7 ngày qua</h3></div>
            <div className="admin-bars">
              {ADMIN_WEEK_STATS.map((d) => (
                <div key={d.day} className="admin-bar-col">
                  <div className="admin-bar-pair">
                    <span className="bar-a" style={{ height: `${Math.round((d.visits / maxV) * 140)}px` }} title={`${d.visits} lượt học`} />
                    <span className="bar-b" style={{ height: `${Math.round((d.subs / maxV) * 140)}px` }} title={`${d.subs} bài nộp`} />
                  </div>
                  <strong>{d.day}</strong>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Chuyên đề học sinh làm sai nhiều nhất</h3></div>
            <div className="stack-col">
              {ADMIN_WEAK_TOPICS.map((w) => (
                <div key={w.topic} className="weak-box">
                  <div className="panel-head">
                    <strong>{w.topic} ({w.grade})</strong>
                    <span className="pill is-bad">Sai {w.wrongPct}%</span>
                  </div>
                  <div className="track"><div className="fill" style={{ width: `${w.wrongPct}%` }} /></div>
                  <small className="muted">Đề xuất: {w.advice}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    )
  }

  if (section === 'bulk-users') {
    return (
      <div className="page-block">
        <div className="toolbar">
          <div className="title-row">
            <span className="title-badge"><Icon name="upload" size={22} /></span>
            <div>
              <h1>Tạo tài khoản hàng loạt từ Excel / Bảng tính</h1>
              <p className="muted">Tải lên hoặc dán danh sách học sinh, hệ thống tự sinh tài khoản và xuất file bàn giao cho giáo viên.</p>
            </div>
          </div>
        </div>

        <div className="split-grid">
          <section className="panel">
            <div className="panel-head"><h3>1. Nhập danh sách Excel / Bảng tính</h3></div>
            <textarea rows={7} className="full-textarea" value={csv} onChange={(e) => { setCsv(e.target.value); setCreated(false) }} />
            <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="btn-primary" onClick={() => { setCreated(true); onToast(`Đã sinh ${parsedRows.length} tài khoản học sinh hàng loạt.`) }}>
                <Icon name="plus" size={16} /> Sinh {parsedRows.length} tài khoản
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  downloadExcelCsv(
                    'Danh-sach-ban-giao-tai-khoan',
                    ['Họ tên', 'Khối', 'Lớp', 'Tên đăng nhập', 'Mật khẩu tạm'],
                    parsedRows.map((r) => [r.name, r.grade, r.cls, r.email, r.pass])
                  )
                  onToast('Đã tải file Excel bàn giao danh sách tài khoản cho giáo viên.')
                }}
              >
                <Icon name="download" size={16} /> Xuất file bàn giao (Excel)
              </button>
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>2. Xem trước danh sách bàn giao ({parsedRows.length})</h3></div>
            <table className="clean-table">
              <thead><tr><th>Họ tên</th><th>Lớp</th><th>Tên đăng nhập</th><th>Mật khẩu</th><th>Trạng thái</th></tr></thead>
              <tbody>
                {parsedRows.map((r, i) => (
                  <tr key={i}>
                    <td><strong>{r.name}</strong></td>
                    <td>{r.cls}</td>
                    <td>{r.email}</td>
                    <td><code>{r.pass}</code></td>
                    <td><span className={`pill ${created ? 'is-ok' : ''}`}>{created ? 'Đã tạo' : 'Sẵn sàng'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    )
  }

  if (section === 'moderation') {
    return (
      <div className="page-block">
        <div className="toolbar">
          <div className="title-row">
            <span className="title-badge"><Icon name="check" size={22} /></span>
            <div>
              <h1>Duyệt bài giảng & Đề thi vào Kho chung</h1>
              <p className="muted">Kiểm duyệt học liệu do giáo viên đề xuất để đưa vào tài nguyên dùng chung toàn trường.</p>
            </div>
          </div>
        </div>
        <div className="stack-col">
          {mods.map((m) => (
            <section key={m.id} className="panel">
              <div className="panel-head">
                <div>
                  <div className="row-gap">
                    <span className="pill">{m.kind}</span>
                    <span className="pill">{m.grade} · {m.questions} câu</span>
                    <span className={`pill ${m.status === 'approved' ? 'is-ok' : m.status === 'rejected' ? 'is-bad' : 'is-warn'}`}>
                      {m.status === 'approved' ? 'Đã duyệt lên Kho chung' : m.status === 'rejected' ? 'Yêu cầu chỉnh sửa' : 'Chờ kiểm duyệt'}
                    </span>
                  </div>
                  <h3>{m.title}</h3>
                  <small className="muted">Đề xuất bởi {m.author} · {m.submittedAt}</small>
                </div>
                <div className="row-gap">
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      setMods((prev) => prev.map((x) => (x.id === m.id ? { ...x, status: 'approved' } : x)))
                      onToast(`Đã duyệt "${m.title}" vào Kho chung chuẩn hóa!`)
                    }}
                  >
                    Duyệt vào Kho chung
                  </button>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setMods((prev) => prev.map((x) => (x.id === m.id ? { ...x, status: 'rejected' } : x)))
                      onToast(`Đã trả lại "${m.title}" để giáo viên bổ sung thêm.`)
                    }}
                  >
                    Trả lại góp ý
                  </button>
                </div>
              </div>
              <p>{m.note}</p>
            </section>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="page-block">
      <div className="toolbar">
        <div className="title-row">
          <span className="title-badge"><Icon name="sliders" size={22} /></span>
          <div>
            <h1>Cấu hình năm học & Thang điểm Bộ GD&ĐT</h1>
            <p className="muted">Thiết lập Học kỳ I / II và thang điểm chuẩn đổi mới (Đúng/Sai 4 ý, Trả lời ngắn, Trắc nghiệm nhiều lựa chọn).</p>
          </div>
        </div>
      </div>
      <div className="split-grid">
        <section className="panel">
          <h3>Năm học & Làm tròn điểm</h3>
          <label className="field">
            <span>Học kỳ hiện hành</span>
            <select value={semester} onChange={(e) => setSemester(e.target.value)}>
              <option>Học kỳ I (2026 – 2027)</option>
              <option>Học kỳ II (2026 – 2027)</option>
            </select>
          </label>
          <label className="field">
            <span>Bước làm tròn điểm</span>
            <select value={rounding} onChange={(e) => setRounding(e.target.value)}>
              <option value="0.25">0,25 điểm (Kiểm tra định kỳ)</option>
              <option value="0.1">0,1 điểm (Thi thử THPT)</option>
            </select>
          </label>
          <button type="button" className="btn-primary" onClick={() => onToast(`Đã lưu cấu hình ${semester} (làm tròn ${rounding}).`)}>
            <Icon name="save" size={16} /> Lưu cấu hình
          </button>
        </section>

        <section className="panel">
          <h3>Chuẩn đề đổi mới Bộ GD&ĐT (18 – 4 – 6)</h3>
          <div className="stack-col">
            <div className="q-box"><strong>Phần I · Trắc nghiệm nhiều lựa chọn (18 câu)</strong><p className="small muted">0,25 điểm / câu đúng · Tối đa 4,50 điểm.</p></div>
            <div className="q-box"><strong>Phần II · Đúng / Sai 4 ý (4 câu)</strong><p className="small muted">Đúng 1 ý: 0,10đ · 2 ý: 0,25đ · 3 ý: 0,50đ · 4 ý: 1,00đ.</p></div>
            <div className="q-box"><strong>Phần III · Trả lời ngắn (6 câu)</strong><p className="small muted">0,25 điểm / câu trả lời chính xác · Tối đa 1,50 điểm.</p></div>
          </div>
        </section>
      </div>
    </div>
  )
}
