import { useState, type CSSProperties } from 'react'
import Icon from './Icon'

interface MathToolbarProps {
  onInsert: (snippet: string, cursorOffset?: number) => void
  onOpenGuide: () => void
  compact?: boolean
  label?: string
  activeFieldDesc?: string
}

const COMMON_UNITS = [
  { group: 'Áp suất', items: ['atm', 'Pa', 'kPa', 'mmHg', 'bar'] },
  { group: 'Nhiệt & Năng lượng', items: ['kJ', 'J', 'cal', 'kcal'] },
  { group: 'Thể tích', items: ['lít', 'ml', 'm³', 'cm³', 'dm³'] },
  { group: 'Động học & Cơ', items: ['m/s', 'm/s²', 'N', 'kg'] },
  { group: 'Lượng chất & Hạt', items: ['mol', 'g', 'mol⁻¹'] },
  { group: 'Điện học', items: ['V', 'A', 'W', 'kW', 'Ω', 'Hz'] },
]

export default function MathToolbar({
  onInsert,
  onOpenGuide,
  compact = false,
  label,
  activeFieldDesc,
}: MathToolbarProps) {
  const [showUnitsMenu, setShowUnitsMenu] = useState(false)

  return (
    <div
      className="math-toolbar"
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '4px',
        padding: '6px 8px',
        background: 'var(--surface-sunken)',
        border: '1px solid var(--border)',
        borderRadius: '8px',
        fontSize: '12px',
        position: 'relative',
      }}
    >
      {/* Vị trí con trỏ chuột hiện tại đang trỏ vào trường nào */}
      {activeFieldDesc && (
        <span
          style={{
            fontSize: '11px',
            padding: '2px 7px',
            borderRadius: '4px',
            background: 'rgba(34, 197, 94, 0.12)',
            color: 'var(--green-dark, #166534)',
            fontWeight: 700,
            border: '1px solid rgba(34, 197, 94, 0.3)',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            marginRight: '4px',
          }}
          title="Vị trí con trỏ chuột hiện tại - Ký hiệu sẽ được chèn trực tiếp vào đây"
        >
          <span>🎯</span>
          <span>{activeFieldDesc}</span>
        </span>
      )}

      {label && !activeFieldDesc && (
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-subtle)',
            marginRight: '4px',
            textTransform: 'uppercase',
          }}
        >
          {label}
        </span>
      )}

      {/* CỤM 1: CÔNG THỨC TOÁN CƠ BẢN */}
      <div className="btn-group" style={{ display: 'flex', gap: '3px' }}>
        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('\\frac{a}{b}', 6)}
          title="Chèn phân số (\frac{tử}{mẫu})"
          style={btnStyle}
        >
          <strong style={{ fontFamily: 'serif', fontStyle: 'italic' }}>a/b</strong>
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('^{2}', 2)}
          title="Chèn số mũ (ví dụ: x², 10²³)"
          style={btnStyle}
        >
          <strong style={{ fontFamily: 'serif' }}>x²</strong>
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('_{1}', 2)}
          title="Chèn chỉ số dưới (ví dụ: p₁, V₂, T₁)"
          style={btnStyle}
        >
          <strong style={{ fontFamily: 'serif' }}>x₁</strong>
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('\\sqrt{x}', 6)}
          title="Chèn căn bậc hai (\sqrt{x})"
          style={btnStyle}
        >
          <strong style={{ fontFamily: 'serif' }}>√x</strong>
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('$...$', 1)}
          title="Bọc công thức trong cặp dấu $...$"
          style={{ ...btnStyle, fontWeight: 700, color: 'var(--green-dark)' }}
        >
          $...$
        </button>
      </div>

      <span style={{ color: 'var(--border)', margin: '0 2px' }}>|</span>

      {/* CỤM 2: KÝ HIỆU VẬT LÍ & TOÁN THÔNG DỤNG */}
      <div className="btn-group" style={{ display: 'flex', gap: '3px' }}>
        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('\\Delta ')}
          title="Ký hiệu độ biến thiên (Δ)"
          style={btnStyle}
        >
          Δ
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('^\\circ\\text{C}')}
          title="Độ C (°C)"
          style={btnStyle}
        >
          °C
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('\\rightarrow ')}
          title="Mũi tên biến đổi (→)"
          style={btnStyle}
        >
          →
        </button>

        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onInsert('\\pi ')}
          title="Số pi (π)"
          style={btnStyle}
        >
          π
        </button>

        {!compact && (
          <>
            <button
              type="button"
              className="btn-toolbar"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert('\\omega ')}
              title="Tần số góc (ω)"
              style={btnStyle}
            >
              ω
            </button>
            <button
              type="button"
              className="btn-toolbar"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert('\\lambda ')}
              title="Bước sóng (λ)"
              style={btnStyle}
            >
              λ
            </button>
            <button
              type="button"
              className="btn-toolbar"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert('\\pm ')}
              title="Cộng trừ (±)"
              style={btnStyle}
            >
              ±
            </button>
            <button
              type="button"
              className="btn-toolbar"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onInsert('\\approx ')}
              title="Xấp xỉ (≈)"
              style={btnStyle}
            >
              ≈
            </button>
          </>
        )}
      </div>

      <span style={{ color: 'var(--border)', margin: '0 2px' }}>|</span>

      {/* CỤM 3: DROPDOWN ĐƠN VỊ VẬT LÍ (1-CHẠM KHÔNG CẦN GÕ \text{}) */}
      <div style={{ position: 'relative' }}>
        <button
          type="button"
          className="btn-toolbar"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShowUnitsMenu(!showUnitsMenu)}
          style={{
            ...btnStyle,
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            background: showUnitsMenu ? 'var(--surface-hover)' : 'var(--surface)',
            color: 'var(--text)',
            fontWeight: 600,
          }}
          title="Chọn đơn vị để chèn chuẩn KaTeX tự động"
        >
          <span>🏷️ Đơn vị</span>
          <span style={{ fontSize: '10px' }}>▾</span>
        </button>

        {showUnitsMenu && (
          <div
            style={{
              position: 'absolute',
              top: '100%',
              left: 0,
              zIndex: 100,
              marginTop: '4px',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
              padding: '10px',
              width: '280px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div className="row-between" style={{ alignItems: 'center', borderBottom: '1px solid var(--border)', paddingBottom: '6px' }}>
              <strong style={{ fontSize: '11.5px', color: 'var(--text)' }}>Chèn nhanh Đơn vị (Chuẩn KaTeX)</strong>
              <button
                type="button"
                className="icon-btn"
                style={{ width: '18px', height: '18px', fontSize: '12px' }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowUnitsMenu(false)}
              >
                ✕
              </button>
            </div>

            <div style={{ maxHeight: '200px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {COMMON_UNITS.map((grp) => (
                <div key={grp.group}>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--muted)', marginBottom: '3px' }}>
                    {grp.group}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {grp.items.map((u) => (
                      <button
                        key={u}
                        type="button"
                        style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          border: '1px solid var(--border)',
                          background: 'var(--surface-sunken)',
                          fontSize: '11.5px',
                          cursor: 'pointer',
                          color: 'var(--text)',
                        }}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          onInsert(`\\text{ ${u}}`)
                          setShowUnitsMenu(false)
                        }}
                        title={`Chèn \\text{ ${u}}`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ flex: 1 }} />

      {/* CỤM 4: NÚT BẢNG HƯỚNG DẪN GÕ CÔNG THỨC */}
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onOpenGuide}
        style={{
          ...btnStyle,
          display: 'flex',
          alignItems: 'center',
          gap: '5px',
          background: 'var(--mint)',
          color: 'var(--green-dark)',
          border: '1px solid var(--green-dark)',
          fontWeight: 700,
          padding: '3px 8px',
        }}
        title="Mở Bảng hướng dẫn & Tra cứu công thức mẫu (Cheat Sheet)"
      >
        <Icon name="help" size={13} />
        <span>❓ Bảng hướng dẫn gõ</span>
      </button>

      {/* LỐI TẮT AI TƯƠNG LAI */}
      <span
        style={{
          fontSize: '10.5px',
          padding: '2px 6px',
          borderRadius: '4px',
          background: 'rgba(234, 179, 8, 0.12)',
          color: '#b45309',
          border: '1px dashed #fcd34d',
          fontWeight: 700,
        }}
        title="Tính năng AI LLM tự động chuẩn hóa đề bài và sinh lời giải (Đang phát triển theo Giải pháp 5)"
      >
        ✨ AI Chuẩn hóa (Sắp có)
      </span>
    </div>
  )
}

const btnStyle: CSSProperties = {
  padding: '3px 7px',
  borderRadius: '4px',
  border: '1px solid var(--border)',
  background: 'var(--surface)',
  color: 'var(--text)',
  cursor: 'pointer',
  fontSize: '12px',
  lineHeight: 1.2,
  transition: 'background 0.15s ease',
}
