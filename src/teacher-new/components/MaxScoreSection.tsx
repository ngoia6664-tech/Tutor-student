import { useState } from 'react'
import { viNum } from '../../lib/exam.js'
import { fillByKind, fillScores, parseMaxScores, type QuestionMaxScores } from '../../lib/teacherData'
import { fmtPoints } from '../utils/gradingScores'

const KIND_LABEL: Record<string, string> = { mcq: 'Trắc nghiệm', true_false: 'Đúng / Sai', short: 'Trả lời ngắn', fill_blank: 'Điền khuyết', essay: 'Tự luận' }

/** Chữ ban đầu của các ô: đang chia đều thì để trống; chỉ xem thì hiện đúng mức đang dùng. */
export const maxScoreTexts = (data: QuestionMaxScores) =>
  data.questions.map((q) => (data.lockReason ? fmtPoints(q.maxScore) : data.custom ? viNum(q.maxScore) : ''))

// Enter trong ô điểm không được gửi form giao bài
const holdEnter = (e: React.KeyboardEvent) => { if (e.key === 'Enter') e.preventDefault() }

export default function MaxScoreSection({ data, loadError, texts, onChange }: {
  data: QuestionMaxScores | null
  loadError: string
  texts: string[]
  onChange: (texts: string[]) => void
}) {
  const [toolError, setToolError] = useState('')
  const [byKind, setByKind] = useState(false)
  const [levels, setLevels] = useState<Record<string, string>>({})
  const locked = Boolean(data?.lockReason)
  const blank = texts.every((t) => !t.trim())
  const { total, error } = parseMaxScores(texts)
  const diff = Math.round((10 - total) * 100) / 100

  // Công cụ lỗi: hiện lý do, không đổi ô nào
  function apply(result: ReturnType<typeof fillScores>) {
    setToolError(result.error ?? '')
    if (result.scores) onChange(result.scores.map(viNum))
  }

  return (
    <>
      <details className="assign-scores">
        <summary>Điểm từng câu{data ? locked ? ' (chỉ xem)' : blank ? ' (đang chia đều)' : ' (đặt riêng)' : ''}</summary>
        {loadError && <p className="pill is-warn" role="status">Chưa tải được mức điểm: {loadError} Vẫn giao bài được, mức điểm giữ như cũ.</p>}
        {!data && !loadError && <p className="muted small" role="status">Đang tải mức điểm...</p>}
        {data && (
          <>
            {locked && <p className="small" role="status">{data.lockReason}</p>}
            {!locked && (
              <div className="assign-score-tools">
                <button type="button" className="btn-secondary btn-sm" onClick={() => apply(fillScores(texts.map(() => '')))}>Chia đều</button>
                <button type="button" className="btn-secondary btn-sm" onClick={() => apply(fillScores(texts))}>Chia phần còn lại</button>
                <button type="button" className="btn-secondary btn-sm" aria-expanded={byKind} onClick={() => setByKind((open) => !open)}>Đặt theo loại câu</button>
              </div>
            )}
            {!locked && byKind && (
              <div className="assign-score-kinds">
                {[...new Set(data.questions.map((q) => q.kind))].map((kind) => (
                  <label className="assign-score-row" key={kind}>
                    <span>Mỗi câu {KIND_LABEL[kind] || kind}</span>
                    <input type="text" inputMode="decimal" autoComplete="off" value={levels[kind] ?? ''} onKeyDown={holdEnter}
                      onChange={(e) => { const value = e.target.value; setLevels((old) => ({ ...old, [kind]: value })) }} />
                  </label>
                ))}
                <small className="muted">Loại để trống chia đều phần còn lại.</small>
                <button type="button" className="btn-secondary btn-sm" onClick={() => apply(fillByKind(data.questions.map((q) => q.kind), levels))}>Áp dụng</button>
              </div>
            )}
            {toolError && <p className="pill is-warn" role="alert">{toolError}</p>}
            <div className="assign-score-list">
              {data.questions.map((q, i) => (
                <label className="assign-score-row" key={q.exerciseId}>
                  <span>Câu {q.no} <span className="muted">{KIND_LABEL[q.kind] || q.kind}</span></span>
                  <input type="text" inputMode="decimal" autoComplete="off" aria-label={`Điểm tối đa câu ${q.no}`} disabled={locked}
                    value={texts[i] ?? ''} onKeyDown={holdEnter}
                    onChange={(e) => { setToolError(''); onChange(texts.map((t, j) => (j === i ? e.target.value : t))) }} />
                </label>
              ))}
            </div>
            {!locked && (
              <p className="assign-score-total" role="status">
                {blank ? 'Đang chia đều 10 điểm.' : `Tổng ${viNum(total)}/10${diff > 0 ? `, còn thiếu ${viNum(diff)}` : diff < 0 ? `, đang thừa ${viNum(-diff)}` : ''}`}
                {!blank && error && !error.startsWith('Tổng') && <span className="assign-field-error"> {error}</span>}
              </p>
            )}
          </>
        )}
      </details>
      {data && !locked && <small className="muted">Khi có em bắt đầu làm bài thì không đổi được mức điểm nữa.</small>}
    </>
  )
}
