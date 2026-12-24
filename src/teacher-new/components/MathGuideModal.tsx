import { useState } from 'react'
import Icon from './Icon'
import { renderMathMarkdown } from '../utils/mathRenderer'

interface MathGuideModalProps {
  isOpen: boolean
  onClose: () => void
  onInsertSnippet: (snippet: string) => void
}

interface CheatSheetItem {
  category: string
  name: string
  displayTex: string
  codeSnippet: string
  description: string
}

const CHEAT_SHEET_ITEMS: CheatSheetItem[] = [
  // VẬT LÍ: KHÍ LÍ TƯỞNG & NHIỆT
  {
    category: 'Vật lí - Chất khí',
    name: 'Phương trình trạng thái khí',
    displayTex: '$\\frac{p_1 V_1}{T_1} = \\frac{p_2 V_2}{T_2}$',
    codeSnippet: '$\\frac{p_1 V_1}{T_1} = \\frac{p_2 V_2}{T_2}$',
    description: 'Định luật tổng quát biến đổi trạng thái khí',
  },
  {
    category: 'Vật lí - Chất khí',
    name: 'Định luật Boyle (Đẳng nhiệt)',
    displayTex: '$p_1 V_1 = p_2 V_2 = \\text{const}$',
    codeSnippet: '$p_1 V_1 = p_2 V_2$',
    description: 'Quá trình biến đổi khi nhiệt độ T không đổi',
  },
  {
    category: 'Vật lí - Chất khí',
    name: 'Định luật Charles (Đẳng áp)',
    displayTex: '$\\frac{V_1}{T_1} = \\frac{V_2}{T_2}$',
    codeSnippet: '$\\frac{V_1}{T_1} = \\frac{V_2}{T_2}$',
    description: 'Quá trình biến đổi khi áp suất p không đổi',
  },
  {
    category: 'Vật lí - Chất khí',
    name: 'Công của khối khí (Đồ thị p - V)',
    displayTex: '$A = \\frac{(p_1 + p_2)(V_2 - V_1)}{2}$',
    codeSnippet: '$A = \\frac{(p_1 + p_2)(V_2 - V_1)}{2}$',
    description: 'Tính công bằng diện tích hình thang dưới đường biến đổi',
  },
  {
    category: 'Vật lí - Chất khí',
    name: 'Phương trình Clapeyron - Mendeleev',
    displayTex: '$p V = n R T = \\frac{m}{M} R T$',
    codeSnippet: '$pV = nRT = \\frac{m}{M}RT$',
    description: 'Quan hệ áp suất, thể tích, số mol và nhiệt độ K',
  },

  // VẬT LÍ: DAO ĐỘNG & SÓNG
  {
    category: 'Vật lí - Sóng & Dao động',
    name: 'Phương trình dao động điều hòa',
    displayTex: '$x = A \\cos(\\omega t + \\varphi)$',
    codeSnippet: '$x = A \\cos(\\omega t + \\varphi)$',
    description: 'Li độ theo biên độ A, tần số góc ω và pha ban đầu φ',
  },
  {
    category: 'Vật lí - Sóng & Dao động',
    name: 'Hệ thức độc lập thời gian',
    displayTex: '$A^2 = x^2 + \\frac{v^2}{\\omega^2}$',
    codeSnippet: '$A^2 = x^2 + \\frac{v^2}{\\omega^2}$',
    description: 'Quan hệ giữa biên độ A, li độ x và vận tốc v',
  },
  {
    category: 'Vật lí - Sóng & Dao động',
    name: 'Bước sóng và vận tốc truyền sóng',
    displayTex: '$\\lambda = \\frac{v}{f} = v \\cdot T$',
    codeSnippet: '$\\lambda = \\frac{v}{f}$',
    description: 'Quan hệ bước sóng λ, tốc độ truyền v và tần số f',
  },

  // TOÁN HỌC: ĐẠO HÀM & TÍCH PHÂN
  {
    category: 'Toán học - Giải tích',
    name: 'Đạo hàm phân thức bậc 1 / bậc 1',
    displayTex: '$y = \\frac{ax + b}{cx + d} \\implies y\' = \\frac{ad - bc}{(cx + d)^2}$',
    codeSnippet: 'y\' = \\frac{ad - bc}{(cx + d)^2}',
    description: 'Công thức tính nhanh đạo hàm hàm phân thức',
  },
  {
    category: 'Toán học - Giải tích',
    name: 'Giới hạn tiệm cận (lim)',
    displayTex: '$\\lim_{x \\to +\\infty} f(x) = y_0$',
    codeSnippet: '$\\lim_{x \\to +\\infty} f(x)$',
    description: 'Ký hiệu giới hạn tìm tiệm cận ngang / đứng',
  },
  {
    category: 'Toán học - Giải tích',
    name: 'Tích phân xác định',
    displayTex: '$\\int_{a}^{b} f(x)\\,dx = F(b) - F(a)$',
    codeSnippet: '$\\int_{a}^{b} f(x)\\,dx$',
    description: 'Công thức Newton - Leibniz',
  },
]

export default function MathGuideModal({ isOpen, onClose, onInsertSnippet }: MathGuideModalProps) {
  const [tab, setTab] = useState<'rules' | 'cheatsheet' | 'image'>('rules')
  const [filterCategory, setFilterCategory] = useState<string>('all')

  if (!isOpen) return null

  const filteredItems = CHEAT_SHEET_ITEMS.filter(
    (it) => filterCategory === 'all' || it.category === filterCategory
  )

  return (
    <div
      className="modal-backdrop"
      style={{ zIndex: 10000, background: 'rgba(0,0,0,0.72)' }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="modal-card"
        style={{
          maxWidth: '820px',
          width: '94vw',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
        }}
      >
        {/* HEADER */}
        <div
          className="modal-head"
          style={{
            padding: '16px 20px',
            background: 'var(--surface)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div className="row-gap" style={{ gap: '10px', alignItems: 'center' }}>
            <span
              className="kpi-ico"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: 'rgba(13, 148, 136, 0.12)',
                color: 'var(--mint, #0d9488)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="help" size={20} />
            </span>
            <div>
              <h2 style={{ fontSize: '17px', margin: 0, color: 'var(--text)' }}>
                Bảng hướng dẫn &amp; Mẫu công thức Toán / Lí
              </h2>
              <p className="muted" style={{ margin: '2px 0 0', fontSize: '12.5px' }}>
                Dành cho giáo viên: Mẹo gõ nhanh và chèn 1-chạm không cần nhớ cú pháp code
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>

        {/* TABS ĐIỀU HƯỚNG */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            padding: '10px 20px',
            background: 'var(--surface-sunken)',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            className={`pill ${tab === 'rules' ? 'is-active' : 'is-neutral'}`}
            style={{
              cursor: 'pointer',
              fontWeight: 700,
              padding: '6px 14px',
              background: tab === 'rules' ? 'var(--green)' : 'var(--surface)',
              color: tab === 'rules' ? 'var(--on-green)' : 'var(--text)',
              border: '1px solid var(--border)',
            }}
            onClick={() => setTab('rules')}
          >
            💡 3 Quy tắc vàng gõ nhanh
          </button>
          <button
            type="button"
            className={`pill ${tab === 'cheatsheet' ? 'is-active' : 'is-neutral'}`}
            style={{
              cursor: 'pointer',
              fontWeight: 700,
              padding: '6px 14px',
              background: tab === 'cheatsheet' ? 'var(--green)' : 'var(--surface)',
              color: tab === 'cheatsheet' ? 'var(--on-green)' : 'var(--text)',
              border: '1px solid var(--border)',
            }}
            onClick={() => setTab('cheatsheet')}
          >
            📋 Bảng tra cứu &amp; Chèn 1-chạm ({CHEAT_SHEET_ITEMS.length} mẫu)
          </button>
          <button
            type="button"
            className={`pill ${tab === 'image' ? 'is-active' : 'is-neutral'}`}
            style={{
              cursor: 'pointer',
              fontWeight: 700,
              padding: '6px 14px',
              background: tab === 'image' ? 'var(--green)' : 'var(--surface)',
              color: tab === 'image' ? 'var(--on-green)' : 'var(--text)',
              border: '1px solid var(--border)',
            }}
            onClick={() => setTab('image')}
          >
            🖼️ Hướng dẫn chèn ảnh đồ thị
          </button>
        </div>

        {/* BODY NỘI DUNG CUỘN */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px' }}>
          {/* TAB 1: 3 QUY TẮC VÀNG */}
          {tab === 'rules' && (
            <div className="col-gap" style={{ gap: '16px' }}>
              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                }}
              >
                <div className="row-gap" style={{ gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <span
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      background: 'var(--green)',
                      color: 'var(--on-green)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '12px',
                    }}
                  >
                    1
                  </span>
                  <strong style={{ fontSize: '14px', color: 'var(--text)' }}>
                    Bọc công thức trong cặp dấu đô-la <code>$...$</code>
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: 'var(--text)' }}>
                  Bất kỳ đại lượng nào muốn in nghiêng đẹp chuẩn quốc tế (như $p_1, V_2, m, T, x$), thầy cô chỉ cần đặt giữa 2 dấu đô-la.
                </p>
                <div
                  style={{
                    marginTop: '8px',
                    padding: '8px 12px',
                    borderRadius: '6px',
                    background: 'var(--surface-sunken)',
                    fontSize: '12.5px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <div>
                    <span className="muted">Thầy cô gõ:</span> <code>$p_1 = 2\text&#123; atm&#125;$</code>
                  </div>
                  <span>➔</span>
                  <div>
                    <span className="muted">Hiển thị:</span> {renderMathMarkdown('$p_1 = 2\\text{ atm}$')}
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                }}
              >
                <div className="row-gap" style={{ gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <span
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      background: 'var(--green)',
                      color: 'var(--on-green)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '12px',
                    }}
                  >
                    2
                  </span>
                  <strong style={{ fontSize: '14px', color: 'var(--text)' }}>
                    Dùng nút bấm trên thanh công cụ thay vì tự gõ mã
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: 'var(--text)' }}>
                  - Muốn gõ phân số: Bấm nút <code>[ a/b ]</code>.<br />
                  - Muốn gõ số mũ: Bấm nút <code>[ x² ]</code>.<br />
                  - Muốn gõ chỉ số chân: Bấm nút <code>[ x₁ ]</code>.<br />
                  - Muốn gõ đơn vị (lít, kJ, atm, m/s²): Bấm menu <code>[ 🏷️ Đơn vị ▾ ]</code>.<br />
                  Hệ thống sẽ tự động chèn đúng cú pháp vào vị trí con trỏ.
                </p>
              </div>

              <div
                style={{
                  padding: '14px 18px',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                }}
              >
                <div className="row-gap" style={{ gap: '8px', alignItems: 'center', marginBottom: '8px' }}>
                  <span
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      background: 'var(--green)',
                      color: 'var(--on-green)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '12px',
                    }}
                  >
                    3
                  </span>
                  <strong style={{ fontSize: '14px', color: 'var(--text)' }}>
                    Xem trước tức thời (KaTeX Live Preview)
                  </strong>
                </div>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: 'var(--text)' }}>
                  Ngay dưới ô gõ văn bản luôn có khung <strong>⚡ XEM TRƯỚC (KATEX LIVE)</strong>. Thầy cô gõ đến đâu, công thức sẽ hiển thị thành phẩm sắc nét ngay lập tức đến đó để đối chiếu mà không sợ bị lỗi khi lưu.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: BẢNG TRA CỨU & CHÈN 1-CHẠM */}
          {tab === 'cheatsheet' && (
            <div>
              {/* Bộ lọc phân loại */}
              <div
                style={{
                  display: 'flex',
                  gap: '6px',
                  marginBottom: '14px',
                  flexWrap: 'wrap',
                }}
              >
                {['all', 'Vật lí - Chất khí', 'Vật lí - Sóng & Dao động', 'Toán học - Giải tích'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      fontSize: '12px',
                      border: '1px solid var(--border)',
                      background: filterCategory === cat ? 'var(--mint, #0d9488)' : 'var(--surface)',
                      color: filterCategory === cat ? '#ffffff' : 'var(--text)',
                      cursor: 'pointer',
                      fontWeight: 600,
                    }}
                    onClick={() => setFilterCategory(cat)}
                  >
                    {cat === 'all' ? 'Tất cả chủ đề' : cat}
                  </button>
                ))}
              </div>

              {/* Bảng công thức */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {filteredItems.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '10px 14px',
                      borderRadius: '8px',
                      background: 'var(--surface)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="row-gap" style={{ gap: '6px', alignItems: 'center', marginBottom: '2px' }}>
                        <span className="pill is-teal" style={{ fontSize: '10.5px' }}>
                          {item.category}
                        </span>
                        <strong style={{ fontSize: '13px', color: 'var(--text)' }}>{item.name}</strong>
                      </div>
                      <div style={{ fontSize: '14px', margin: '4px 0', color: 'var(--ink)' }}>
                        {renderMathMarkdown(item.displayTex)}
                      </div>
                      <div className="small muted" style={{ fontSize: '11.5px' }}>
                        {item.description}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      style={{
                        padding: '6px 12px',
                        fontSize: '12px',
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                      }}
                      onClick={() => {
                        onInsertSnippet(item.codeSnippet)
                        onClose()
                      }}
                      title="Bấm để dán công thức này ngay vào vị trí soạn thảo"
                    >
                      + Chèn vào đề ➔
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: HƯỚNG DẪN CHÈN ẢNH ĐỒ THỊ */}
          {tab === 'image' && (
            <div className="col-gap" style={{ gap: '14px' }}>
              <div
                style={{
                  padding: '16px',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <h3 style={{ fontSize: '15px', margin: '0 0 8px', color: 'var(--text)' }}>
                  Cách chèn ảnh minh họa / đồ thị vào câu hỏi
                </h3>
                <p style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: 'var(--text)' }}>
                  Hệ thống hỗ trợ 2 cách chèn ảnh cực kỳ đơn giản:
                </p>
                <ol style={{ margin: '8px 0 0', paddingLeft: '20px', fontSize: '13px', lineHeight: 1.8 }}>
                  <li>
                    <strong>Cách 1 (Khuyên dùng):</strong> Sử dụng mục <em>"Ảnh đồ thị minh họa"</em> ở dưới khung soạn đề trong modal để dán đường dẫn ảnh hoặc ảnh từ file JSON.
                  </li>
                  <li>
                    <strong>Cách 2 (Soạn trực tiếp trong bài):</strong> Viết cú pháp Markdown:
                    <br />
                    <code>![Tên chú thích đồ thị](link-ảnh)</code>
                  </li>
                </ol>

                <div style={{ marginTop: '14px' }}>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      onInsertSnippet('![Đồ thị biến đổi trạng thái](https://via.placeholder.com/400x250 "Đồ thị p-V")')
                      onClose()
                    }}
                  >
                    + Chèn khung ảnh mẫu vào đề bài
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div
          style={{
            padding: '12px 20px',
            background: 'var(--surface)',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span className="small muted">
            💡 Mẹo: Bôi đen một cụm chữ rồi bấm nút công thức trên thanh Toolbar để bọc nhanh.
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={onClose}>
            Đóng bảng hướng dẫn
          </button>
        </div>
      </div>
    </div>
  )
}
