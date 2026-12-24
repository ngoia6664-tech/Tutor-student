import type { ReactNode } from 'react'
import type { GradingAnswerItem } from '../data/mockData'

export type AnswerItem = GradingAnswerItem

interface AnswerItemsProps {
  items: AnswerItem[]
  showAnswer?: boolean
  render?: (text: string) => ReactNode
}

const isBlankAnswer = (student: string) => {
  const value = student.trim()
  return value === '' || value === '—'
}

export default function AnswerItems({
  items,
  showAnswer = true,
  render = (text) => text,
}: AnswerItemsProps) {
  return (
    <ul className="answer-items" aria-label="Chi tiết từng ý">
      {items.map((item, idx) => {
        const label = `${item.id.trim() || String(idx + 1)})`
        const hasText = item.text.trim().length > 0
        const blank = isBlankAnswer(item.student)
        const verdict = showAnswer && typeof item.isCorrect === 'boolean' ? item.isCorrect : null
        const rowClass =
          verdict === true
            ? 'answer-item is-correct'
            : verdict === false
              ? 'answer-item is-wrong'
              : 'answer-item'

        return (
          <li key={`${item.id || 'item'}-${idx}`} className={rowClass}>
            <div className={hasText ? 'answer-item-statement' : 'answer-item-statement is-id-only'}>
              <span className="answer-item-id">{label}</span>
              {hasText && <span className="answer-item-text">{render(item.text)}</span>}
            </div>
            <div className="answer-item-meta">
              <span className="answer-item-field">
                <span className="answer-item-label">Em trả lời:</span>{' '}
                <span className={blank ? 'answer-item-val is-blank' : 'answer-item-val'}>
                  {blank ? 'Bỏ trống' : render(item.student)}
                </span>
              </span>
              {showAnswer && (
                <span className="answer-item-field">
                  <span className="answer-item-label">Đáp án:</span>{' '}
                  <span className="answer-item-val">{render(item.correct)}</span>
                </span>
              )}
              {verdict !== null && (
                <span className={`answer-item-badge ${verdict ? 'is-correct' : 'is-wrong'}`}>
                  {verdict ? '✓ Đúng ý này' : '✕ Sai ý này'}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
