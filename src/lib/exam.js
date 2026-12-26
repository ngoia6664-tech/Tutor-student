// Đề thi chấm theo thang THPT (môn Vật lý):
//   Phần I   – trắc nghiệm nhiều phương án: 0,25 điểm / câu
//   Phần II  – đúng/sai (4 ý a, b, c, d): đúng 1 ý 0,1 · 2 ý 0,25 · 3 ý 0,5 · 4 ý 1 điểm
//   Phần III – trả lời ngắn: 0,25 điểm / câu
// Đề chuẩn 18 + 4 + 6 câu = 10 điểm. Điểm từng câu do máy chủ tính (submission_answers.points).

export const EXAM_PARTS = [
  { kind: 'mcq', roman: 'I', title: 'Trắc nghiệm nhiều phương án lựa chọn', note: '0,25 điểm / câu', standard: 18 },
  { kind: 'true_false', roman: 'II', title: 'Trắc nghiệm đúng sai', note: 'Mỗi câu 4 ý: đúng 1 ý 0,1 · 2 ý 0,25 · 3 ý 0,5 · 4 ý 1 điểm', standard: 4 },
  { kind: 'short', roman: 'III', title: 'Trắc nghiệm trả lời ngắn', note: '0,25 điểm / câu', standard: 6 },
]
const OTHER_PART = { kind: 'other', roman: '', title: 'Câu khác (giáo viên tự chấm)', note: 'Tự luận, điền khuyết: không tính vào điểm máy chấm' }

// Thời gian làm đề THPT môn Vật lý (phút), giáo viên đổi được cho từng đề
export const EXAM_MINUTES = 50

// Cùng tập ký tự trắng với máy chủ khi kiểm lý do gia hạn và chuẩn hóa câu trả lời.
const EXAM_SPACE = /^[\s\u00a0\u1680\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+|[\s\u00a0\u1680\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+$/g

function trimExamSpace(value) {
  return String(value ?? '').replace(EXAM_SPACE, '')
}

export { trimExamSpace as trimExamReason }

// Một phần câu trả lời cũng làm bài không còn trống, kể cả ý được chọn là Sai.
export function hasAnswerContent(answer) {
  return Boolean(answer && (trimExamSpace(answer.choice) || trimExamSpace(answer.text)
    || Object.values(answer.tf ?? {}).some((value) => typeof value === 'boolean')
    || Object.values(answer.blanks ?? {}).some(trimExamSpace)))
}

// Xét phần trả lời còn thuộc cấu trúc đề, theo exam_normalize_answers.
export function hasCurrentAnswerContent(ex, answer) {
  if (!answer || typeof answer !== 'object' || Array.isArray(answer)) return false
  const fields = Object.entries(answer)
  if (fields.length !== 1) return false
  const [[field, value]] = fields
  const nonblankText = (text) => typeof text === 'string' && Boolean(trimExamSpace(text))
  if (ex.kind === 'mcq') return field === 'choice' && nonblankText(value)
  if (ex.kind === 'essay' || ex.kind === 'short') return field === 'text' && nonblankText(value)
  const isTf = ex.kind === 'true_false'
  if (!isTf && ex.kind !== 'fill_blank') return false
  if (field !== (isTf ? 'tf' : 'blanks') || !value || typeof value !== 'object' || Array.isArray(value)) return false
  const parts = Object.entries(value)
  if (!parts.every(([, part]) => typeof part === (isTf ? 'boolean' : 'string'))) return false
  return parts.some(([id, part]) => (isTf || nonblankText(part))
    && (!Array.isArray(ex.options) || ex.options.some((option) => option?.id != null && String(option.id) === id)))
}

// Nhãn trạng thái tiếng Việt khớp exam_state() trong schema.sql.
export const EXAM_STATE_LABEL = {
  upcoming: 'Chưa đến giờ',
  open: 'Chưa bắt đầu (còn giờ)',
  in_progress: 'Đang làm',
  grace: 'Đang gửi bài',
  closing: 'Đang chốt',
  not_started: 'Vắng / Chưa bắt đầu',
  submitted: 'Đã nộp',
  blank_submitted: 'Nộp trắng (tự nộp)',
  timeout: 'Tự nộp do hết giờ',
  blank_timeout: 'Nộp trắng do hết giờ',
}

export function examStateLabel(state) {
  return Object.hasOwn(EXAM_STATE_LABEL, state) ? EXAM_STATE_LABEL[state] : EXAM_STATE_LABEL.submitted
}

/** Giờ công bố mặc định của một lịch: hạn đóng hoặc gia hạn đang còn hiệu lực, cộng 30 phút.
 * @param {string | number | Date | null | undefined} closesAt
 * @param {(string | number | Date | null | undefined)[]} [extendedUntils]
 * @returns {Date | null}
 */
export function defaultPublishAt(closesAt, extendedUntils = []) {
  if (!closesAt) return null
  let maxMs = new Date(closesAt).getTime()
  if (Number.isNaN(maxMs)) return null
  for (const ext of extendedUntils || []) {
    if (!ext) continue
    const t = new Date(ext).getTime()
    if (!Number.isNaN(t) && t > maxMs) maxMs = t
  }
  return new Date(maxMs + 30 * 60_000)
}

// Mốc dự kiến cho bài đang xem. Máy chủ còn xét lịch của các bản cùng họ đề.
export function laterExamPublishAt(closesAt, publishAt, latestActiveExtension, newDeadline) {
  const delay = (publishAt ? 1 : 30) * 60_000
  const before = Math.max(Math.max(Date.parse(closesAt), latestActiveExtension) + delay, publishAt ? Date.parse(publishAt) : 0)
  const after = newDeadline + delay
  return after > before ? after : null
}

// 125 giây → "02:05"; 3725 → "1:02:05"
export function clockText(totalSeconds) {
  if (!Number.isFinite(totalSeconds)) return 'Chưa rõ'
  const s = Math.max(0, Math.ceil(totalSeconds))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

// Thời gian làm bài thực tế (phút, làm tròn lên) từ lúc bắt đầu đến lúc nộp.
// limit: số phút của đề; tự nộp trễ vài giây không được thành phút thừa.
export function minutesUsed(startedAt, submittedAt, limit = null) {
  if (!startedAt || !submittedAt) return null
  const used = Math.max(0, Math.ceil((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 60000))
  return limit > 0 ? Math.min(used, limit) : used
}

// Điểm tối đa của một câu trong đề thi
export function maxPoints(ex) {
  if (ex.kind === 'mcq' || ex.kind === 'short') return 0.25
  if (ex.kind === 'true_false') return 1
  return 0
}

const partOf = (kind) => EXAM_PARTS.find((p) => p.kind === kind) || OTHER_PART

/**
 * Chia câu hỏi thành các phần, đánh số lại trong từng phần như đề thật.
 * Đề thi: Phần I → II → III → câu khác. Bài thường: một nhóm, giữ thứ tự soạn.
 * Trả về [{ part, items: [{ ex, no }] }]
 */
export function groupExercises(exercises, isExam) {
  if (!isExam) return [{ part: null, items: exercises.map((ex, i) => ({ ex, no: i + 1 })) }]
  const groups = [...EXAM_PARTS, OTHER_PART]
    .map((part) => ({ part, items: exercises.filter((ex) => partOf(ex.kind) === part) }))
    .filter((g) => g.items.length)
  return groups.map((g) => ({ part: g.part, items: g.items.map((ex, i) => ({ ex, no: i + 1 })) }))
}

// Nhãn câu ngắn gọn, vd. "I.3", "II.1" (đề thi) hoặc "3" (bài thường) – dùng cho phiếu trả lời, cảnh báo
export function questionLabels(exercises, isExam) {
  const map = {}
  for (const g of groupExercises(exercises, isExam)) for (const { ex, no } of g.items) map[ex.id] = g.part?.roman ? `${g.part.roman}.${no}` : String(no)
  return map
}

const round2 = (n) => Math.round(n * 100) / 100

/**
 * Tổng điểm máy chấm theo thang THPT. answers: { exercise_id: { points } }
 * Trả về { parts: [{ part, got, max, count }], got, max, score10 }
 * score10: quy về thang 10 nếu đề không đúng chuẩn 10 điểm (vd. đề rút gọn)
 */
export function examSummary(exercises, answers = {}) {
  const parts = EXAM_PARTS.map((part) => {
    const list = exercises.filter((ex) => ex.kind === part.kind)
    const got = list.reduce((n, ex) => n + Number(answers[ex.id]?.points || 0), 0)
    return { part, count: list.length, got: round2(got), max: round2(list.length * maxPoints({ kind: part.kind })) }
  }).filter((p) => p.count)
  const got = round2(parts.reduce((n, p) => n + p.got, 0))
  const max = round2(parts.reduce((n, p) => n + p.max, 0))
  return { parts, got, max, score10: max ? round2((got / max) * 10 + 1e-9) : 0 }
}

/**
 * Bài thường đã đặt mức điểm từng câu thật sự (đủ mọi câu > 0 và tổng đúng 10).
 * @param {{ max_score?: number | string | null }[]} exercises
 * @param {boolean} isExam
 * @returns {boolean}
 */
export function hasCustomMaxScores(exercises, isExam) {
  if (isExam || !exercises?.length) return false
  const own = exercises.map((ex) => Number(ex.max_score ?? 0))
  return own.every((n) => n > 0) && round2(own.reduce((sum, n) => sum + n, 0)) === 10
}

/**
 * Điểm tối đa từng câu, CHƯA làm tròn (cùng luật với exercise_max_scores trong schema.sql): đề thi theo thang THPT;
 * bài thường theo max_score khi đủ mọi câu và cộng đúng 10, còn lại chia đều 10 cho mọi câu kể cả tự luận.
 * @param {{ kind: string, max_score?: number | string | null }[]} exercises
 * @param {boolean} isExam
 * @returns {number[]}
 */
export function maxScores(exercises, isExam) {
  if (isExam) return exercises.map(maxPoints)
  return hasCustomMaxScores(exercises, false) ? exercises.map((ex) => Number(ex.max_score)) : exercises.map(() => 10 / exercises.length)
}

/** Trọn điểm đã làm tròn (gõ 3,33 cho câu 10/3, hoặc máy chủ lưu 6 số lẻ) → số chưa làm tròn: 3 câu 3,33 đúng hết là 10, không phải 9,99.
 * @param {number} score @param {number} maxScore */
export const exactScore = (score, maxScore) => (score === round2(maxScore) || Math.abs(score - maxScore) < 1e-5 ? maxScore : score)

/**
 * Tổng điểm (thang 10) từ điểm từng câu; đề thi quy về thang 10 như điểm máy. Máy chủ kiểm cùng luật khi lưu.
 * Chỉ làm tròn 0,01 ở tổng: điểm từng câu giữ nguyên (0,375 của 3/4 ý đúng).
 * @param {{ score: number, maxScore: number }[]} questions
 * @param {boolean} isExam
 */
export function questionTotal(questions, isExam) {
  const got = questions.reduce((sum, q) => sum + exactScore(q.score, q.maxScore), 0)
  const max = questions.reduce((sum, q) => sum + q.maxScore, 0)
  return round2((isExam && max ? (got / max) * 10 : got) + 1e-9) // 1e-9: sai số số thực không làm 0,625 thành 0,62
}

/** Chữ trong ô điểm → số (nhận dấu phẩy); ô trống = null.
 * @param {string[]} texts */
function readPoints(texts) {
  const points = texts.map((t) => (!t.trim() ? null : /^\d+([.,]\d{1,2})?$/.test(t.trim()) ? Number(t.trim().replace(',', '.')) : NaN))
  const bad = points.findIndex((n) => n !== null && !(n > 0 && n <= 10))
  return {
    points,
    blanks: points.filter((n) => n === null).length,
    total: round2(points.reduce((/** @type {number} */ sum, n) => sum + (n || 0), 0)),
    error: bad < 0 ? null : `Câu ${bad + 1}: điểm phải lớn hơn 0, không quá 10 và có tối đa 2 chữ số sau dấu phẩy.`,
  }
}

/**
 * Kiểm ô điểm từng câu trước khi lưu (trình soạn, hộp Giao bài). Mọi ô trống = chia đều → scores null.
 * @param {string[]} texts
 * @returns {{ scores: (number | null)[] | null, total: number, error: string | null }}
 */
export function parseMaxScores(texts) {
  const { points, blanks, total, error } = readPoints(texts)
  if (blanks === texts.length) return { scores: null, total: 10, error: null }
  return { scores: points, total, error: error || (blanks ? `Còn ${blanks} câu chưa có điểm.`
    : total !== 10 ? `Tổng điểm các câu đang là ${viNum(total)}, cần đúng 10.` : null) }
}

/**
 * "Chia phần còn lại": ô đã có số giữ nguyên, phần còn lại của 10 điểm chia đều cho các ô trống (làm tròn 0,01, phần lẻ rải mỗi ô 0,01 cho các ô trống cuối nên chỉ chênh nhau tối đa 0,01).
 * Mọi ô trống = "Chia đều". scores luôn cộng đúng 10; không chia được → scores null + lý do, đừng đổi ô nào.
 * @param {string[]} texts
 * @returns {{ scores: number[], error: null } | { scores: null, error: string }}
 */
export function fillScores(texts) {
  const { points, blanks, total, error } = readPoints(texts)
  if (error) return { scores: null, error }
  let rest = Math.round((10 - total) * 100) // tính bằng phần trăm điểm để không lệch số thực
  if (!blanks && rest) return { scores: null, error: `Tổng điểm các câu đang là ${viNum(total)}, cần đúng 10. Hãy để trống những câu muốn chia lại.` }
  if (rest < blanks) return { scores: null, error: `Các câu đã đặt chiếm ${viNum(total)} điểm, không đủ để chia cho ${blanks} câu còn lại.` }
  let left = blanks
  return { scores: points.map((n) => {
    if (n !== null) return n
    const share = Math.floor(rest / left--)
    rest -= share
    return share / 100
  }), error: null }
}

/**
 * "Đặt cùng mức cho một loại câu": mọi câu cùng loại nhận mức đã gõ, các loại không gõ chia đều phần còn lại. Bỏ số đã đặt riêng từng câu.
 * @param {string[]} kinds loại của từng câu, đúng thứ tự
 * @param {Record<string, string>} levels vd. { mcq: '0,25', true_false: '1' }
 */
export const fillByKind = (kinds, levels) => fillScores(kinds.map((kind) => levels[kind] ?? ''))

// Cấu trúc đề so với chuẩn 18 – 4 – 6 (để nhắc giáo viên khi soạn)
export function examStructure(exercises) {
  const counts = Object.fromEntries(EXAM_PARTS.map((p) => [p.kind, exercises.filter((ex) => ex.kind === p.kind).length]))
  const other = exercises.filter((ex) => !EXAM_PARTS.some((p) => p.kind === ex.kind)).length
  const standard = EXAM_PARTS.every((p) => counts[p.kind] === p.standard)
  const max = round2(EXAM_PARTS.reduce((n, p) => n + counts[p.kind] * maxPoints({ kind: p.kind }), 0))
  return { counts, other, standard, max }
}

// Số kiểu Việt Nam: 7.35 → "7,35"
export const viNum = (n) => String(round2(Number(n) || 0)).replace('.', ',')
