import type { ScorePoint } from '../../lib/teacherData'

export type ScoreEntry = ScorePoint

export const viScore = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
const time = (iso: string) => Date.parse(iso) || 0
/** dd/mm/yyyy; year = false chỉ lấy dd/mm (trình duyệt ghép bằng dấu '-' nên tự cắt). */
export function viDate(iso: string, year = true) {
  if (!time(iso)) return 'chưa rõ ngày'
  const full = new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })
  return year ? full : full.slice(0, 5)
}

/** Bài có điểm, xếp theo ngày nộp (không tin thứ tự nhận về). */
export const sortHistory = (history: ScoreEntry[]) =>
  history.filter((e) => Number.isFinite(e.score)).sort((a, b) => time(a.submittedAt) - time(b.submittedAt))

/** Đường cong mềm nội suy đơn điệu (Fritsch-Carlson) qua các điểm [x, y], không vọt quá đoạn nối hai điểm. */
export function smoothPath(points: ReadonlyArray<readonly [number, number]>): string {
  const n = points.length
  if (n < 2) return ''

  const dx: number[] = new Array(n - 1)
  const delta: number[] = new Array(n - 1)
  for (let i = 0; i < n - 1; i++) {
    const step = points[i + 1][0] - points[i][0]
    dx[i] = step
    delta[i] = step === 0 ? 0 : (points[i + 1][1] - points[i][1]) / step
  }

  const m: number[] = new Array(n)
  m[0] = delta[0]
  m[n - 1] = delta[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (delta[i - 1] * delta[i] <= 0) {
      m[i] = 0
    } else {
      const w1 = 2 * dx[i] + dx[i - 1]
      const w2 = dx[i] + 2 * dx[i - 1]
      m[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i])
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      m[i] = 0
      m[i + 1] = 0
      continue
    }
    let alpha = m[i] / delta[i]
    let beta = m[i + 1] / delta[i]
    if (alpha < 0) {
      m[i] = 0
      alpha = 0
    }
    if (beta < 0) {
      m[i + 1] = 0
      beta = 0
    }
    const sq = alpha * alpha + beta * beta
    if (sq > 9) {
      const tau = 3 / Math.sqrt(sq)
      m[i] = tau * alpha * delta[i]
      m[i + 1] = tau * beta * delta[i]
    }
  }

  const fmt = (value: number) => Number(value.toFixed(2))
  let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const p1 = points[i]
    const p2 = points[i + 1]
    const lo = Math.min(p1[1], p2[1])
    const hi = Math.max(p1[1], p2[1])
    const clampY = (y: number) => Math.max(lo, Math.min(hi, y))
    const cp1x = p1[0] + dx[i] / 3
    const cp1y = clampY(p1[1] + (m[i] * dx[i]) / 3)
    const cp2x = p2[0] - dx[i] / 3
    const cp2y = clampY(p2[1] - (m[i + 1] * dx[i]) / 3)
    d += ` C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2[0])} ${fmt(p2[1])}`
  }
  return d
}

export function progressSummary(history: ScoreEntry[]): string {
  const scores = sortHistory(history).map((e) => e.score)
  if (!scores.length) return 'Chưa có bài nào được chấm'
  const recent = scores.slice(-5)
  const before = scores.slice(-10, -5)
  if (!before.length) return 'Cần thêm bài để thấy tiến bộ'
  const mean = (list: number[]) => list.reduce((sum, v) => sum + v, 0) / list.length
  const one = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
  const diff = Math.round((mean(recent) - mean(before)) * 10) / 10
  const compare = diff > 0 ? `cao hơn ${one(diff)} điểm so với ${before.length} bài trước đó`
    : diff < 0 ? `thấp hơn ${one(-diff)} điểm so với ${before.length} bài trước đó`
      : `bằng ${before.length} bài trước đó`
  return `Trung bình ${recent.length} bài gần nhất ${one(mean(recent))}, ${compare}`
}
