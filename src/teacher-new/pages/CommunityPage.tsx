import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import { INITIAL_ANNOUNCEMENTS } from '../data/mockData'

const POST_CATEGORIES = [
  { value: 'Thông báo chung', label: '📢 Thông báo chung' },
  { value: 'Lịch kiểm tra', label: '📅 Lịch kiểm tra' },
  { value: 'Nhắc bài tập', label: '✍️ Nhắc bài tập' },
  { value: 'Tài liệu ôn tập', label: '📚 Tài liệu ôn tập' },
]

const CLASS_OPTIONS = [
  { value: 'Tất cả các lớp', label: 'Tất cả các lớp', groupId: 'all' },
  { value: 'Lớp 12A1', label: 'Lớp 12A1 (44 em)', groupId: 'c-12a1' },
  { value: 'Lớp 8A', label: 'Lớp 8A (42 em)', groupId: 'c-8a' },
  { value: 'Lớp 8B', label: 'Lớp 8B (18 em)', groupId: 'c-8b' },
]

export default function CommunityPage({ onToast }: { onToast: (msg: string) => void }) {
  const [posts, setPosts] = useState(INITIAL_ANNOUNCEMENTS)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Thông báo chung')
  const [targetClass, setTargetClass] = useState('Tất cả các lớp')
  const [body, setBody] = useState('')
  const [isPinned, setIsPinned] = useState(false)
  const [attachment, setAttachment] = useState('')
  const [activeTab, setActiveTab] = useState<'write' | 'preview'>('write')
  const [filterClass, setFilterClass] = useState('all')

  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setHeaderSlot(document.getElementById('page-header-slot')), [])

  function publishPost(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    const matchedClass = CLASS_OPTIONS.find((c) => c.value === targetClass)
    const newPost = {
      id: `a-${Date.now()}`,
      pinned: isPinned,
      category,
      targetClass,
      title: title.trim(),
      body: body.trim(),
      attachment: attachment.trim(),
      createdAt: 'Vừa xong',
      seen: 0,
      total: targetClass === 'Tất cả các lớp' ? 86 : matchedClass?.value === 'Lớp 12A1' ? 44 : matchedClass?.value === 'Lớp 8B' ? 18 : 42,
    }
    setPosts([newPost, ...posts])
    setTitle('')
    setBody('')
    setAttachment('')
    setIsPinned(false)
    setActiveTab('write')
    onToast(`Đã đăng thông báo và gửi chuông thông báo tới học sinh ${targetClass}.`)
  }

  function togglePin(id: string) {
    const next = !posts.find((p) => p.id === id)?.pinned
    setPosts((prev) => prev.map((p) => (p.id === id ? { ...p, pinned: next } : p)))
    onToast(next ? `Đã ghim thông báo lên đầu bảng tin.` : `Đã bỏ ghim thông báo.`)
  }

  function deletePost(id: string) {
    setPosts((prev) => prev.filter((p) => p.id !== id))
    onToast(`Đã xóa thông báo.`)
  }

  const filteredPosts = posts
    .filter((p) => (filterClass === 'all' ? true : p.targetClass === filterClass || p.targetClass === 'Tất cả các lớp'))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))

  return (
    <div className="page-block">
      {headerSlot && createPortal(
        <>
          <h1 className="page-header-title">Bảng tin</h1>
          <CustomSelect
            value={filterClass}
            onChange={setFilterClass}
            className="filter-class-select"
            ariaLabel="Lọc theo lớp"
            options={[
              { value: 'all', label: 'Tất cả lớp' },
              { value: 'Lớp 12A1', label: 'Lớp 12A1' },
              { value: 'Lớp 8A', label: 'Lớp 8A' },
              { value: 'Lớp 8B', label: 'Lớp 8B' },
            ]}
          />
        </>,
        headerSlot,
      )}

      <div className="split-grid">
        {/* Form soạn thông báo (AL-08: Markdown + Đính kèm + Ghim + Gắn nhóm) */}
        <form className="panel" onSubmit={publishPost}>
          <div className="panel-head">
            <h3>Soạn thông báo gửi lớp</h3>
            <div className="subtabs-row lib-subtabs">
              <button
                type="button"
                className={`subtab-pill ${activeTab === 'write' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('write')}
              >
                Soạn thảo
              </button>
              <button
                type="button"
                className={`subtab-pill ${activeTab === 'preview' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('preview')}
              >
                Xem trước
              </button>
            </div>
          </div>

          <label className="field">
            <span>Tiêu đề thông báo *</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Mở đề thi thử THPT số 02 vào tối Thứ Năm"
            />
          </label>

          <div className="field-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="field">
              <span>Phân loại</span>
              <CustomSelect value={category} onChange={setCategory} options={POST_CATEGORIES} />
            </div>
            <div className="field">
              <span>Nhóm lớp nhận thông báo *</span>
              <CustomSelect
                value={targetClass}
                onChange={setTargetClass}
                options={CLASS_OPTIONS.map((c) => ({ value: c.value, label: c.label }))}
              />
            </div>
          </div>

          {activeTab === 'write' ? (
            <label className="field">
              <span>Nội dung dặn dò (Hỗ trợ định dạng Markdown) *</span>
              <textarea
                required
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Ví dụ:&#10;- Các em chuẩn bị giấy nháp và máy tính cầm tay.&#10;- **Đúng 20:00** đề thi sẽ tự động mở trên app.&#10;- Tải tài liệu đính kèm bên dưới để xem lại công thức."
              />
            </label>
          ) : (
            <div className="field">
              <span>Xem trước hiển thị học sinh</span>
              <div
                style={{
                  minHeight: '120px',
                  padding: '12px 14px',
                  background: 'var(--surface-sunken)',
                  border: '1px solid var(--border)',
                  borderRadius: '8px',
                  fontSize: '13.5px',
                  lineHeight: 1.6,
                }}
              >
                {body.trim() ? (
                  <div style={{ whiteSpace: 'pre-wrap' }}>{body}</div>
                ) : (
                  <span className="muted">Chưa nhập nội dung để xem trước...</span>
                )}
              </div>
            </div>
          )}

          {/* Tệp đính kèm (AL-08) */}
          <div className="field">
            <span>Tệp đính kèm tài liệu (tùy chọn)</span>
            <div className="row-gap" style={{ gap: '8px' }}>
              <input
                value={attachment}
                onChange={(e) => setAttachment(e.target.value)}
                placeholder="Ví dụ: De-cuong-on-tap-HK1.pdf hoặc link tài liệu"
                style={{ flex: 1 }}
              />
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setAttachment('De-cuong-on-tap-HK1.pdf')}
                title="Chọn tệp mẫu đính kèm"
              >
                📎 Mẫu PDF
              </button>
            </div>
          </div>

          <div className="row-gap" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
            <label className="row-gap" style={{ gap: '6px', cursor: 'pointer', fontSize: '13px', userSelect: 'none' }}>
              <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
              <span className="font-bold">📌 Ghim lên đầu bảng tin</span>
            </label>

            <button type="submit" className="btn-primary motion-press">
              <Icon name="send" size={16} /> Đăng tin & Gửi chuông
            </button>
          </div>
        </form>

        {/* Danh sách thông báo đã đăng (AL-08) */}
        <div className="stack-col">
          {filteredPosts.length === 0 ? (
            <div className="panel" style={{ padding: '32px', textAlign: 'center' }}>
              <p className="muted">Chưa có thông báo nào cho lớp này.</p>
            </div>
          ) : (
            filteredPosts.map((p) => {
              const catClass =
                p.category === 'Lịch kiểm tra'
                  ? 'is-ok'
                  : p.category === 'Nhắc bài tập'
                  ? 'is-warn'
                  : 'is-teal'

              const pctSeen = p.total > 0 ? Math.round((p.seen / p.total) * 100) : 0

              return (
                <article key={p.id} className="panel announcement-card">
                  <div className="panel-head">
                    <div className="row-gap" style={{ gap: '6px' }}>
                      {p.pinned && <span className="pill is-warn">📌 Đã ghim</span>}
                      <span className={`pill ${catClass}`}>{p.category}</span>
                      <span className="pill">{p.targetClass}</span>
                    </div>

                    <div className="row-gap" style={{ gap: '8px' }}>
                      <button
                        type="button"
                        className="icon-btn icon-btn-xs"
                        onClick={() => togglePin(p.id)}
                        title={p.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                        aria-label={p.pinned ? 'Bỏ ghim' : 'Ghim lên đầu'}
                      >
                        <span style={{ fontSize: '13px' }}>{p.pinned ? '📍' : '📌'}</span>
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-xs"
                        onClick={() => deletePost(p.id)}
                        title="Xóa thông báo"
                        aria-label="Xóa thông báo"
                      >
                        <Icon name="trash" size={13} />
                      </button>
                    </div>
                  </div>

                  <h3 style={{ margin: '4px 0 6px', fontSize: '15.5px' }}>{p.title}</h3>
                  <div style={{ margin: 0, color: 'var(--ink-secondary, #475569)', lineHeight: 1.5, fontSize: '13.5px', whiteSpace: 'pre-wrap' }}>
                    {p.body}
                  </div>

                  {/* Tệp đính kèm (AL-08) */}
                  {p.attachment && (
                    <div style={{ marginTop: '10px' }}>
                      <span
                        className="pill is-neutral"
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        onClick={() => onToast(`Đã mở tệp đính kèm: ${p.attachment}`)}
                        title="Bấm để tải tệp"
                      >
                        <Icon name="download" size={13} /> 📎 {p.attachment}
                      </span>
                    </div>
                  )}

                  {/* Thanh thống kê số học sinh đã xem / sĩ số (AL-08) */}
                  <div
                    style={{
                      marginTop: '12px',
                      paddingTop: '10px',
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '12px',
                      color: 'var(--text-subtle)',
                    }}
                  >
                    <span>{p.createdAt}</span>
                    <div className="row-gap" style={{ gap: '8px', alignItems: 'center' }}>
                      <span>
                        👁️ <strong>{p.seen}/{p.total}</strong> em đã xem ({pctSeen}%)
                      </span>
                      <div
                        style={{
                          width: '60px',
                          height: '6px',
                          background: 'var(--surface-sunken)',
                          borderRadius: '3px',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${pctSeen}%`,
                            height: '100%',
                            background: pctSeen >= 80 ? 'var(--green, #22c55e)' : 'var(--amber, #f59e0b)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </article>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
