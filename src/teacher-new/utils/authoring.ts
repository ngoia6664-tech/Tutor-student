// Tính điểm bằng số nguyên phần trăm điểm; bản nạp chưa sửa giữ nguyên độ chính xác.
import { fillScores, parseMaxScores, type AssignmentEditLock, type AssignmentEditorData } from '../../lib/teacherData'
import { validateQuestionEdit } from '../../lib/teacherData/reportEditing'
import { checkAssignmentTiming } from '../../lib/teacherData/assigning'
import { KINDS, labelsOf, type EditorState, type EditorQuestion, type Kind } from './assignmentDraftEdit'

export const ORDER = Object.keys(KINDS) as Kind[]
export const WEIGHTS: Record<Kind, number> = { mcq: 1, true_false: 4, short: 2, fill_blank: 2, essay: 6 }
export const grouped = (qs: EditorQuestion[]) => ORDER.flatMap((kind) => qs.filter((q) => q.kind === kind))
export const canGroup = (original: AssignmentEditorData, lock: AssignmentEditLock | null) =>
  !original.lockReason && !original.maxScoreLock && lock?.workedCount === 0 && !lock.locked && lock.canFixQuestion === true

export type ScorePlan = { levels: Partial<Record<Kind, string>>; own: Record<string, string> }
export type ScoreEditOrigin = { kind: 'section'; section: Kind } | { kind: 'question'; key: string } | null

export const fmtCents = (cents: number) => String(Math.round(cents) / 100).replace('.', ',')

/** Đọc chuỗi điểm thành số nguyên phần trăm điểm (> 0, tối đa 2 số lẻ). Trống → null, sai dạng hoặc <= 0 → NaN. */
export function parseCents(raw: string): number | null {
  const s = raw.trim()
  if (!s) return null
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(s)) return NaN
  const cents = Math.round(Number(s.replace(',', '.')) * 100)
  return cents > 0 ? cents : NaN
}

export function inferPlan(qs: EditorQuestion[]): ScorePlan {
  const levels: ScorePlan['levels'] = {}, own: ScorePlan['own'] = {}
  for (const kind of ORDER) {
    const rows = qs.filter((q) => q.kind === kind)
    const counts = new Map<string, number>()
    rows.forEach((q) => { counts.set(q.score, (counts.get(q.score) ?? 0) + 1) })
    const ranked = [...counts].sort((a, b) => b[1] - a[1])
    // Hòa số lần thì không thể biết mức phần đã đặt: giữ riêng từng câu.
    const common = ranked[0] && ranked[0][1] !== ranked[1]?.[1] ? ranked[0][0] : ''
    levels[kind] = common
    rows.forEach((q) => { if (q.score !== common) own[q.key] = q.score })
  }
  return { levels, own }
}

export interface SectionScoreStat {
  kind: Kind
  totalCents: number
  regularCount: number
  ownCount: number
  ownCents: number
  regularSampleCents: number
  approx: boolean
  manual: boolean
}

export interface ScoreAnalysis {
  values: number[]
  fixed: number
  auto: number[]
  totalCents: number
  custom: boolean
  valid: boolean
  warning: string | null
  sectionErrors: Partial<Record<Kind, string>>
  questionErrors: Record<string, string>
  sections: Partial<Record<Kind, SectionScoreStat>>
  texts: string[]
}

/**
 * Phân tích & tự chia điểm bằng số nguyên phần trăm điểm (tổng 1000 = 10,00).
 * Báo lỗi đúng tại ô thừa / thiếu / sai dạng thay vì lặp ở mọi phần.
 */
export function analyzeScores(qs: EditorQuestion[], plan: ScorePlan, lastEdit: ScoreEditOrigin = null): ScoreAnalysis {
  const rawTexts = qs.map((q) => plan.own[q.key]?.trim() || plan.levels[q.kind]?.trim() || '')
  const custom = rawTexts.some(Boolean)
  const values = qs.map(() => 0)
  const auto: number[] = []
  const badIndices: number[] = []
  let fixed = 0

  const sectionErrors: Partial<Record<Kind, string>> = {}
  const questionErrors: Record<string, string> = {}

  qs.forEach((q, i) => {
    const ownRaw = (plan.own[q.key] ?? '').trim()
    const levelRaw = (plan.levels[q.kind] ?? '').trim()
    const raw = ownRaw || levelRaw
    if (!raw) {
      auto.push(i)
      return
    }
    const cents = parseCents(raw)
    if (cents === null || !Number.isFinite(cents)) {
      badIndices.push(i)
      const msg = 'Nhập số lớn hơn 0, tối đa 2 chữ số sau dấu phẩy.'
      if (ownRaw) questionErrors[q.key] = msg
      else sectionErrors[q.kind] = msg
      return
    }
    if (cents > 1000) {
      badIndices.push(i)
      const msg = 'Điểm mỗi câu không quá 10.'
      if (ownRaw) questionErrors[q.key] = msg
      else sectionErrors[q.kind] = msg
    }
    values[i] = cents
    fixed += cents
  })

  // Chia phần còn lại (integer cents) khớp fillScores: phần dư rải +0,01 cho các câu tự chia cuối.
  const rest = Math.max(0, 1000 - fixed)
  if (auto.length > 0) {
    let rem = rest
    let left = auto.length
    for (const i of auto) {
      const share = Math.floor(rem / left--)
      rem -= share
      values[i] = share
    }
  }

  const totalCents = values.reduce((a, b) => a + b, 0)
  const overForAuto = auto.length > 0 && fixed + auto.length > 1000

  let warning: string | null = null
  if (badIndices.length > 0) {
    warning = totalCents > 1000 ? `Thừa ${fmtCents(totalCents - 1000)} điểm` : 'Điểm chưa hợp lệ'
  } else if (totalCents > 1000) {
    warning = `Thừa ${fmtCents(totalCents - 1000)} điểm`
  } else if (totalCents < 1000) {
    warning = `Còn thiếu ${fmtCents(1000 - totalCents)} điểm`
  } else if (overForAuto) {
    warning = 'Nhiều quá, các câu tự chia không còn điểm.'
  }

  // Gắn cảnh báo thừa / thiếu / hết điểm tự chia vào đúng ô vừa sửa (hoặc ô có đặt điểm đầu tiên).
  if (warning && badIndices.length === 0) {
    const fieldMsg = overForAuto
      ? `Nhiều quá, các câu tự chia không còn điểm (đã đặt ${fmtCents(fixed)}/10).`
      : totalCents > 1000
        ? `Thừa ${fmtCents(totalCents - 1000)} điểm (tổng ${fmtCents(totalCents)}/10).`
        : `Còn thiếu ${fmtCents(1000 - totalCents)} điểm (tổng ${fmtCents(totalCents)}/10).`
    if (lastEdit?.kind === 'question' && (plan.own[lastEdit.key] ?? '').trim()) {
      questionErrors[lastEdit.key] = fieldMsg
    } else if (lastEdit?.kind === 'section' && (plan.levels[lastEdit.section] ?? '').trim()) {
      sectionErrors[lastEdit.section] = fieldMsg
    } else {
      const firstSection = ORDER.find((k) => (plan.levels[k] ?? '').trim() && qs.some((q) => q.kind === k))
      const firstOwn = qs.find((q) => (plan.own[q.key] ?? '').trim())
      if (firstSection) sectionErrors[firstSection] = fieldMsg
      else if (firstOwn) questionErrors[firstOwn.key] = fieldMsg
    }
  }

  const sections: Partial<Record<Kind, SectionScoreStat>> = {}
  for (const kind of ORDER) {
    const ids = qs.map((q, i) => (q.kind === kind ? i : -1)).filter((i) => i >= 0)
    if (!ids.length) continue
    const regularIds = ids.filter((i) => !(plan.own[qs[i].key] ?? '').trim())
    const ownIds = ids.filter((i) => Boolean((plan.own[qs[i].key] ?? '').trim()))
    const regVals = regularIds.map((i) => values[i])
    sections[kind] = {
      kind,
      totalCents: ids.reduce((a, i) => a + values[i], 0),
      regularCount: regularIds.length,
      ownCount: ownIds.length,
      ownCents: ownIds.reduce((a, i) => a + values[i], 0),
      regularSampleCents: regVals.length ? Math.round(regVals.reduce((a, b) => a + b, 0) / regVals.length) : 0,
      approx: new Set(regVals).size > 1,
      manual: Boolean((plan.levels[kind] ?? '').trim()),
    }
  }

  const valid = !warning && (!custom || (values.every((v) => v > 0 && v <= 1000) && totalCents === 1000))
  const texts = !custom
    ? qs.map(() => '')
    : valid
      ? values.map(fmtCents)
      : rawTexts

  return { values, fixed, auto, totalCents, custom, valid, warning, sectionErrors, questionErrors, sections, texts }
}

export function scorePlan(qs: EditorQuestion[], plan: ScorePlan) {
  const texts = qs.map((q) => plan.own[q.key]?.trim() || plan.levels[q.kind]?.trim() || '')
  const custom = texts.some(Boolean)
  const result = fillScores(texts)
  return { ...result, custom, texts: custom && result.scores ? result.scores.map((v) => String(v)) : texts }
}

/** Chia đều tổng điểm cho các phần, rồi chia đều trong từng phần (số nguyên phần trăm điểm). */
function splitSectionsCents(qs: EditorQuestion[], total: number): number[] {
  const values = qs.map(() => 0)
  const kinds = ORDER.filter((k) => qs.some((q) => q.kind === k))
  if (!kinds.length) return values
  const base = Math.floor(total / kinds.length)
  const extra = total - base * kinds.length
  kinds.forEach((k, j) => {
    const ids = qs.map((q, i) => (q.kind === k ? i : -1)).filter((i) => i >= 0)
    const budget = base + (j >= kinds.length - extra ? 1 : 0)
    const each = Math.floor(budget / ids.length)
    const rem = budget - each * ids.length
    ids.forEach((i, n) => { values[i] = each + (n >= ids.length - rem ? 1 : 0) })
  })
  return values
}

/** DP tìm mức điểm tròn (bội 0,05, đơn điệu theo trọng số, ưu tiên 0,25 / 0,5 / 1,00) tổng đúng 10,00. */
function roundWeightedCents(qs: EditorQuestion[]): Partial<Record<Kind, number>> | null {
  const kinds = ORDER.filter((k) => qs.some((q) => q.kind === k))
    .sort((a, b) => WEIGHTS[a] - WEIGHTS[b] || ORDER.indexOf(a) - ORDER.indexOf(b))
  if (!kinds.length) return null
  const counts = kinds.map((k) => qs.filter((q) => q.kind === k).length)
  const weightSum = qs.reduce((a, q) => a + WEIGHTS[q.kind], 0)
  const size = 201 * 201
  const history: Int16Array[] = []
  let prev = new Float64Array(size).fill(Infinity)
  prev[0] = 0
  for (let t = 0; t < kinds.length; t++) {
    const next = new Float64Array(size).fill(Infinity)
    const back = new Int16Array(size).fill(-1)
    const n = counts[t]
    const ideal = (1000 * WEIGHTS[kinds[t]]) / weightSum
    const max = Math.floor(200 / n)
    for (let spent = 0; spent <= 200; spent++) {
      let best = Infinity
      let last = -1
      for (let v = 0; v <= max; v++) {
        const cost = prev[spent * 201 + v]
        if (cost < best) { best = cost; last = v }
        if (v < 1 || spent + n * v > 200 || !Number.isFinite(best)) continue
        const at = (spent + n * v) * 201 + v
        const penalty = n * Math.pow(v * 5 - ideal, 2) + (v === 5 || v === 10 || v === 20 ? 0 : 0.001)
        next[at] = best + penalty
        back[at] = last
      }
    }
    history.push(back)
    prev = next
  }
  let last = -1
  let best = Infinity
  for (let v = 1; v <= 200; v++) {
    if (prev[200 * 201 + v] < best) { best = prev[200 * 201 + v]; last = v }
  }
  if (last < 0) return null
  const rates: Partial<Record<Kind, number>> = {}
  let spent = 200
  for (let t = kinds.length - 1; t >= 0; t--) {
    rates[kinds[t]] = last * 5
    const previous = history[t][spent * 201 + last]
    spent -= counts[t] * last
    last = previous
  }
  return rates
}

export type Suggestion = 'equal' | 'sections' | 'weighted'
export function suggestScores(qs: EditorQuestion[], mode: Suggestion): number[] {
  if (!qs.length) return []
  if (mode === 'weighted') {
    const rates = roundWeightedCents(qs)
    if (rates) return qs.map((q) => (rates[q.kind] ?? 0) / 100)
  }
  if (mode === 'sections') {
    return splitSectionsCents(qs, 1000).map((n) => n / 100)
  }
  const weights = qs.map((q) => (mode === 'weighted' ? WEIGHTS[q.kind] : 1))
  const sum = weights.reduce((a, b) => a + b, 0)
  const raw = weights.map((w) => (1000 * w) / sum)
  const values = raw.map((x) => Math.floor(x + 1e-9))
  let left = 1000 - values.reduce((a, b) => a + b, 0)
  const indices = raw.map((_, i) => i).sort((a, b) => (raw[b] - values[b]) - (raw[a] - values[a]) || b - a)
  for (const i of indices) {
    if (left <= 0) break
    values[i]++
    left--
  }
  return values.map((n) => n / 100)
}

export type Issue = { key?: string; field: string; text: string }
export function questionIssues(q: EditorQuestion, no: string): Issue[] {
  // Bộ kiểm chung quyết định: câu hợp lệ không được báo thiếu.
  let fallback = ''
  try { validateQuestionEdit({ exercise: q, questionNo: no }, q); return [] }
  catch (e) { fallback = (e as Error).message }
  const out: Issue[] = [], add = (field: string, text: string) => out.push({ key: q.key, field, text: `Câu ${no}: ${text}` })
  if (!q.question_md?.trim()) add('question_md', 'chưa có đề bài.')
  const choices = q.options ?? [], answers = q.correct && typeof q.correct === 'object' ? q.correct : {}
  if (q.kind === 'mcq') {
    if (choices.length < 2) add('options', 'cần ít nhất 2 phương án.')
    choices.forEach((o, i) => { if (!o.text?.trim()) add(`option:${i}`, `chưa có phương án ${o.label}.`) })
    if (typeof q.correct !== 'string' || !q.correct || !choices.some((o) => o.label === q.correct)) add('correct', 'hãy chọn phương án đúng.')
  }
  if (q.kind === 'true_false' || q.kind === 'fill_blank') {
    if (!choices.length || (q.kind === 'true_false' && choices.length > 4)) add('options', q.kind === 'true_false' ? 'cần từ 1 đến 4 ý.' : 'cần ít nhất 1 chỗ trống.')
    choices.forEach((o, i) => {
      if (!o.statement?.trim()) add(`option:${i}`, `chưa có nội dung ý ${o.id}.`)
      if (!o.id || (q.kind === 'true_false' ? typeof answers[o.id] !== 'boolean' : typeof answers[o.id] !== 'string' || !String(answers[o.id]).trim()))
        add(`blank:${o.id}`, q.kind === 'true_false' ? `chọn Đúng hoặc Sai cho ý ${o.id}.` : `chưa có đáp án chỗ trống ${o.id}.`)
    })
  }
  if (q.kind === 'short' && (typeof q.correct !== 'string' || !q.correct.trim())) add('correct', 'nhập đáp án trả lời ngắn.')
  if (!out.length && fallback) out.push({ key: q.key, field: 'question_md', text: fallback })
  return out
}

export function allIssues(s: EditorState, original: AssignmentEditorData, badDate = false, scoreWarning?: string | null): Issue[] {
  const out: Issue[] = []
  if (!s.title.trim()) out.push({ field: 'title', text: 'Hãy nhập tên bài.' })
  if (badDate) out.push({ field: 'dueDate', text: 'Hạn nộp chưa đủ ngày, tháng, năm.' })
  for (const field of ['dueDate', 'timeLimit'] as const) {
    try { checkAssignmentTiming({ dueDate: field === 'dueDate' ? s.dueDate : '', timeLimit: field === 'timeLimit' && s.isExam ? s.timeLimit : '' }, s.isExam) }
    catch (e) { if (!(field === 'dueDate' && badDate)) out.push({ field, text: (e as Error).message }) }
  }
  if (original.needsChangeNote && !s.changeNote.trim()) out.push({ field: 'changeNote', text: 'Hãy ghi chú thay đổi của bản mới.' })
  if (!original.lockReason) {
    const labels = labelsOf(s.questions, s.isExam)
    s.questions.forEach((q) => out.push(...questionIssues(q, labels[q.key])))
    if (!s.questions.length) out.push({ field: 'questions', text: 'Bài tập cần ít nhất 1 câu hỏi.' })
  }
  if (!s.isExam && !original.lockReason && !original.maxScoreLock) {
    if (scoreWarning) out.push({ field: 'score', text: scoreWarning })
    else {
      const points = parseMaxScores(s.questions.map((q) => q.score))
      if (points.error) out.push({ field: 'score', text: points.error })
    }
  }
  return out
}

export const AUTHORING_PREFIX = 'teacher-new:authoring:'
export const draftKey = (user: string, real: boolean, id: string | null, exam: boolean) => `${AUTHORING_PREFIX}${real ? 'real' : 'mock'}:${user}:${id ?? (exam ? 'new-exam' : 'new-homework')}`
export type LocalDraft = { version: 1; at: number; baseline: string; state: EditorState; plan: ScorePlan; scoreEdited: boolean }
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const textMap = (v: unknown) => obj(v) && Object.values(v).every((x) => typeof x === 'string')
export function readLocalDraft(storage: Pick<Storage, 'getItem'>, key: string): LocalDraft | null {
  try {
    const d = JSON.parse(storage.getItem(key) ?? 'null')
    if (!obj(d) || d.version !== 1 || typeof d.at !== 'number' || !Number.isFinite(d.at) || typeof d.baseline !== 'string' || typeof d.scoreEdited !== 'boolean' || !obj(d.plan) || !textMap(d.plan.levels) || !textMap(d.plan.own)) return null
    const s = d.state
    if (!obj(s) || !['title', 'timeLimit', 'dueDate', 'changeNote'].every((k) => typeof s[k] === 'string') || !['homework', 'classwork'].includes(String(s.type)) || typeof s.isExam !== 'boolean' || !['id', 'lessonId', 'chapterId'].every((k) => s[k] === null || typeof s[k] === 'string') || !Array.isArray(s.questions) || !s.questions.length) return null
    const keys = new Set<string>()
    for (const q of s.questions) {
      if (!obj(q) || typeof q.key !== 'string' || !q.key || keys.has(q.key) || !ORDER.includes(q.kind as Kind) || !(q.id === null || typeof q.id === 'string') || !(q.maxScore === null || typeof q.maxScore === 'number' && Number.isFinite(q.maxScore)) || !['score', 'question_md', 'answer_md', 'method_md'].every((k) => typeof q[k] === 'string')) return null
      if (!(q.options === null || Array.isArray(q.options) && q.options.every((o) => obj(o) && Object.values(o).every((v) => typeof v === 'string')))) return null
      if (!(q.correct === null || typeof q.correct === 'string' || obj(q.correct) && Object.values(q.correct).every((v) => typeof v === 'string' || typeof v === 'boolean'))) return null
      // Chỉ khôi phục đáp án dự phòng đã kiểm dạng.
      if (q.stash !== undefined) {
        if (!obj(q.stash) || Object.entries(q.stash).some(([kind, a]) => !ORDER.includes(kind as Kind) || !obj(a) || typeof a.answer_md !== 'string' || !(a.options === null || Array.isArray(a.options) && a.options.every((o) => obj(o) && Object.values(o).every((v) => typeof v === 'string'))) || !(a.correct === null || typeof a.correct === 'string' || obj(a.correct) && Object.values(a.correct).every((v) => typeof v === 'string' || typeof v === 'boolean')))) return null
      }
      keys.add(q.key)
    }
    return d as LocalDraft
  } catch { return null }
}
export function writeLocalDraft(storage: Pick<Storage, 'setItem' | 'removeItem'>, key: string, value: LocalDraft | null): boolean {
  try { if (value) storage.setItem(key, JSON.stringify(value)); else storage.removeItem(key); return true } catch { return false }
}
