import { useState } from 'react'
import Markdown from '../../components/Markdown.jsx'
import type { QuestionResult } from '../../lib/questionResult.js'
import { questionLabel, resultOf, type Question, type ScoreEdits } from '../utils/gradingScores'

const GROUPS: [QuestionResult, string][] = [['wrong', 'Câu sai'], ['partial', 'Đúng một phần'], ['blank', 'Bỏ trống'], ['review', 'Cần xem']]

/** Các câu chưa trọn điểm, gom theo kết quả; bấm số là tới câu. Đúng hết thì không hiện. */
export function ResultGroups({ questions, edits, hasPhotos, selectedNo, onPick }: {
  questions: Question[]
  edits: ScoreEdits
  hasPhotos: boolean
  selectedNo?: number
  onPick: (q: Question) => void
}) {
  const groups = GROUPS.map(([result, label]) => ({ result, label, rows: questions.filter((q) => resultOf(q, edits, hasPhotos) === result) }))
    .filter((g) => g.rows.length)
  if (!groups.length) return null
  return (
    <div className="result-groups" role="group" aria-label="Câu cần để ý">
      {groups.map(({ result, label, rows }) => (
        <div key={result} className={`result-group is-${result}`}>
          <span>{label}</span>
          {rows.map((q) => (
            <button key={q.no} type="button" aria-label={`${label}: ${questionLabel(q)}`} title={questionLabel(q)}
              aria-current={selectedNo === q.no ? 'true' : undefined} onClick={() => onPick(q)}>
              {q.part ? `${q.part.roman || 'Khác'}.${q.partNo ?? q.no}` : q.no}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Lời giải một câu. fold: gập lại, mở mới dựng (đề dài khỏi dựng hàng chục khối công thức). */
export function Solution({ text, fold }: { text?: string; fold?: boolean }) {
  const [open, setOpen] = useState(false)
  if (!text?.trim()) return <p className="q-solution-none">Chưa nhập lời giải</p>
  if (!fold) return <section className="q-solution"><small className="q-box-caption">Lời giải</small><Markdown>{text}</Markdown></section>
  return (
    <details className="q-solution" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Lời giải</summary>
      {open && <Markdown>{text}</Markdown>}
    </details>
  )
}
