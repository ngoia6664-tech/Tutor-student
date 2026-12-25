import { useId, useState } from 'react'
import type { Student } from '../../lib/teacherData'
import { progressSummary, smoothPath, sortHistory, viDate, viScore, type ScoreEntry } from '../utils/studentProgress'
import AnimatedNumber from './AnimatedNumber'
import { DevLockBox } from './DataMode'
import Icon from './Icon'
import '../styles/student-progress.css'

const TICKS = [0, 2, 4, 6, 8, 10]
const yOf = (score: number) => (1 - Math.max(0, Math.min(10, score)) / 10) * 100
const top = (score: number) => `${yOf(score)}%`
const scoreDecimals = (score: number) => {
  const rounded = Math.round(score * 100) / 100
  if (rounded % 1 === 0) return 0
  return Math.round(rounded * 10) === rounded * 10 ? 1 : 2
}

/** Vẽ theo phần trăm nên chữ giữ đúng cỡ ở mọi bề ngang, không cần đo khung. */
function ScoreLine({ entries }: { entries: ScoreEntry[] }) {
  const [active, setActive] = useState<number | null>(null)
  const uid = useId()
  const strokeId = `${uid}-stroke`
  const areaId = `${uid}-area`

  const x = (i: number) => ((i + 0.5) / entries.length) * 100
  const points: [number, number][] = entries.map((e, i) => [x(i), yOf(e.score)])
  const curveD = smoothPath(points)
  const areaD = curveD
    ? `${curveD} L ${Number(points[points.length - 1][0].toFixed(2))} 100 L ${Number(points[0][0].toFixed(2))} 100 Z`
    : ''

  const step = Math.ceil(entries.length / 10)
  const labels = entries.map((e, i) => ({ i, text: viDate(e.submittedAt, false) }))
    .filter(({ i }) => (entries.length - 1 - i) % step === 0)
  const lastIdx = entries.length - 1
  const lastEntry = entries[lastIdx]
  const prevEntry = lastIdx > 0 ? entries[lastIdx - 1] : undefined
  const currentBelow = Boolean(lastEntry && prevEntry && prevEntry.score > lastEntry.score && lastEntry.score > 3)
  const focusIdx = active === null ? lastIdx : active
  const focusEntry = entries[focusIdx]
  const point = active === null ? undefined : entries[active]

  return <div className={`sp-chart ${entries.length > 30 ? 'is-dense' : ''}`} onKeyDown={(e) => { if (e.key === 'Escape') setActive(null) }}>
    <div className="sp-plot">
      {TICKS.map((t) => <div key={t} className="sp-grid" style={{ top: top(t) }} aria-hidden="true"><span>{t}</span></div>)}
      {curveD && (
        <svg className="sp-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id={strokeId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0">
              <stop offset="0%" stopColor="color-mix(in srgb, var(--chart-line) 65%, var(--surface))" />
              <stop offset="100%" stopColor="var(--chart-line)" />
            </linearGradient>
            <linearGradient id={areaId} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0%" stopColor="var(--chart-line)" stopOpacity="0.25" />
              <stop offset="45%" stopColor="var(--chart-line)" stopOpacity="0.10" />
              <stop offset="100%" stopColor="var(--chart-line)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path className="sp-area" d={areaD} fill={`url(#${areaId})`} />
          <path
            className="sp-curve"
            d={curveD}
            fill="none"
            stroke={`url(#${strokeId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {focusEntry && (
        <div
          className="sp-guide"
          aria-hidden="true"
          style={{ left: `${x(focusIdx)}%`, top: top(focusEntry.score) }}
        />
      )}
      <ol aria-label="Điểm các bài đã chấm, theo ngày nộp" style={{ ['--sp-n' as string]: entries.length }}>
        {entries.map((e, i) => {
          const delay = entries.length > 1 ? (i / (entries.length - 1)) * 0.95 : 0
          return <li key={`${e.assignmentId}-${i}`}>
            <button
              type="button"
              className={`sp-dot ${focusIdx === i ? 'is-active' : ''}`}
              style={{ left: `${x(i)}%`, top: top(e.score), ['--sp-delay' as string]: `${delay.toFixed(3)}s` }}
              aria-label={`${e.title}: ${viScore(e.score)} điểm, nộp ${viDate(e.submittedAt)}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
            />
          </li>
        })}
      </ol>
      {lastEntry && (
        <div
          className={`sp-current ${currentBelow ? 'is-below' : ''} ${active !== null ? 'is-hidden' : ''}`}
          aria-hidden="true"
          style={{ left: `${x(lastIdx)}%`, top: top(lastEntry.score), ['--sp-x' as string]: `${-x(lastIdx)}%` }}
        >
          <span className="sp-current-pill">
            Hiện tại:{' '}
            <AnimatedNumber
              value={lastEntry.score}
              decimals={scoreDecimals(lastEntry.score)}
              maxDecimals={2}
              suffix=" đ"
              delay={1050}
              duration={550}
            />
          </span>
        </div>
      )}
      {point && <div className={`sp-tip ${point.score > 6 ? 'is-below' : ''}`} aria-hidden="true"
        style={{ left: `${x(active!)}%`, top: top(point.score), ['--sp-x' as string]: `${-x(active!)}%` }}>
        <strong>{point.title}</strong>
        <span>{viScore(point.score)} điểm · {viDate(point.submittedAt)}</span>
      </div>}
    </div>
    <div className="sp-dates" aria-hidden="true">
      {labels.map(({ i, text }) => <span key={i} style={{ left: `${x(i)}%` }}>{text}</span>)}
    </div>
  </div>
}

export function ProgressPanel({ history, real }: { history?: ScoreEntry[]; real: boolean }) {
  const [all, setAll] = useState(false)
  const sorted = sortHistory(history ?? [])
  const locked = real && history === undefined
  return <section className="panel sp-panel sp-progress">
    <div className="panel-head sp-head">
      <h3><Icon name="chart" size={17} /> Tiến bộ học tập (Thang điểm 10)</h3>
      {sorted.length > 10 && <div className="segmented-subtabs" role="group" aria-label="Số bài trên biểu đồ">
        <button type="button" className={`segmented-btn ${all ? '' : 'is-active'}`} aria-pressed={!all} onClick={() => setAll(false)}>10 bài gần nhất</button>
        <button type="button" className={`segmented-btn ${all ? 'is-active' : ''}`} aria-pressed={all} onClick={() => setAll(true)}>Tất cả ({sorted.length})</button>
      </div>}
    </div>
    {locked ? <DevLockBox note="Chưa có biểu đồ điểm theo thời gian trong giao diện này." /> : <>
      <p className="sp-summary">{progressSummary(sorted)}</p>
      {sorted.length > 0 && <ScoreLine key={String(all)} entries={all ? sorted : sorted.slice(-10)} />}
    </>}
  </section>
}

export function FeedbackPanel({ feedback, real, onOpen }: {
  feedback?: Student['latestFeedback']
  real: boolean
  onOpen?: (submissionId: string) => void
}) {
  return <section className="panel sp-panel">
    <div className="panel-head sp-head"><h3><Icon name="assign" size={17} /> Nhận xét gần nhất</h3></div>
    {real && feedback === undefined ? <DevLockBox note="Chưa lưu được nhận xét riêng trong giao diện này." />
      : !feedback ? <p className="sp-empty">Chưa có nhận xét</p>
        : <div className="sp-note">
          {/* Nhãn huy hiệu do màn Chấm bài gắn vào cuối lời phê: không phải lời nhận xét */}
          <p>{feedback.text.replace(/\s*\[(Xuất sắc|Đạt yêu cầu|Cần rèn thêm)\]/gi, '')}</p>
          <div className="sp-note-foot">
            <span><strong>{feedback.title}</strong>
              {feedback.score != null && <> · Điểm: <strong>{viScore(feedback.score)}/10</strong></>}
              {' '}· Nộp ngày {viDate(feedback.submittedAt)}</span>
            {onOpen && <button type="button" className="btn-primary btn-sm" onClick={() => onOpen(feedback.submissionId)}>Mở bài này</button>}
          </div>
        </div>}
  </section>
}
