import { convertTutorLessonV1 } from './importTutorLesson.js'

// Phân tích JSON bài giảng / bài tập soạn sẵn ở bên ngoài.
//
// Vấn đề hay gặp: công thức LaTeX viết "\frac" thay vì "\\frac" trong JSON.
// JSON.parse sẽ hiểu "\f" là ký tự form-feed, "\t" là tab, "\n" là xuống dòng...
// → công thức hỏng mà không báo lỗi. Hàm fixLatexBackslashes sửa trước khi parse.

// Lệnh LaTeX bắt đầu bằng b, f, n, r, t, u (trùng với ký tự escape hợp lệ của JSON)
const AMBIGUOUS_LATEX = new Set([
  // b
  'beta', 'bar', 'begin', 'boxed', 'bf', 'big', 'bigg', 'bigl', 'bigr', 'biggl', 'biggr', 'binom',
  'bmod', 'bot', 'bullet', 'backslash', 'because', 'breve', 'bmatrix', 'bigcup', 'bigcap', 'bigodot',
  // f
  'frac', 'forall', 'flat', 'frown', 'footnotesize',
  // n
  'nu', 'neq', 'ne', 'nabla', 'newline', 'not', 'ni', 'neg', 'nearrow', 'nleq', 'ngeq', 'nmid',
  'notin', 'nolimits', 'normalsize', 'nwarrow', 'nexists',
  // r
  'rho', 'right', 'rightarrow', 'rightleftharpoons', 'rangle', 'rm', 'rceil', 'rfloor', 'rbrace',
  'rbrack', 'rvert', 'rVert', 'ref', 'root',
  // t
  'theta', 'tau', 'times', 'text', 'textbf', 'textit', 'textrm', 'textstyle', 'to', 'tan', 'tanh',
  'tilde', 'triangle', 'triangleq', 'top', 'tfrac', 'therefore', 'tag', 'tiny', 'texttt', 'textcolor',
  // u
  'underline', 'uparrow', 'Uparrow', 'upsilon', 'underbrace', 'updownarrow', 'unlhd',
])

const JSON_ESCAPES = new Set(['"', '\\', '/', 'b', 'f', 'n', 'r', 't', 'u'])

export function fixLatexBackslashes(text) {
  let out = ''
  let fixes = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = text[i + 1]
    if (next === undefined) {
      out += '\\\\'
      fixes++
      continue
    }
    // Đã escape đúng: "\\", "\"", "\/"
    if (next === '\\' || next === '"' || next === '/') {
      out += ch + next
      i++
      continue
    }
    if (JSON_ESCAPES.has(next)) {
      const word = /^[a-zA-Z]+/.exec(text.slice(i + 1))[0]
      const isUnicode = next === 'u' && /^u[0-9a-fA-F]{4}/.test(text.slice(i + 1))
      if (!isUnicode && word.length >= 2 && AMBIGUOUS_LATEX.has(word)) {
        out += '\\\\' // \frac → \\frac
        fixes++
      } else {
        out += ch // escape JSON hợp lệ như \n, \t
      }
      continue
    }
    // Escape không hợp lệ trong JSON (\alpha, \Delta, \sqrt, \(, \{ ...) → chắc chắn là LaTeX
    out += '\\\\'
    fixes++
  }
  return { text: out, fixes }
}

// Bỏ khung ```json ... ``` nếu dán nguyên câu trả lời của chatbot, giữ số dòng bị cắt ở đầu để báo đúng dòng khi lỗi
/** @param {string} raw */
function stripFences(raw) {
  const leading = raw.match(/^\s*/)?.[0] || ''
  const leadingLines = (leading.match(/\n/g) || []).length
  const trimmed = raw.trim()
  const m = /^(```[a-zA-Z]*\s*\n)([\s\S]*?)\n?```\s*$/.exec(trimmed)
  if (m) return { text: m[2], lineOffset: leadingLines + (m[1].match(/\n/g) || []).length }
  return { text: trimmed, lineOffset: leadingLines }
}

// Tìm dòng đầu tiên sai cú pháp khi thông báo của trình duyệt không ghi sẵn số dòng / vị trí
/** @param {string} text @returns {number | null} */
function findJsonErrorLine(text) {
  let i = 0
  let line = 1
  const len = text.length
  const fail = () => {
    throw { line }
  }
  const skipWs = () => {
    while (i < len) {
      const ch = text[i]
      if (ch === ' ' || ch === '\t' || ch === '\r') i++
      else if (ch === '\n') {
        i++
        line++
      } else break
    }
  }
  const readString = () => {
    if (text[i] !== '"') fail()
    i++
    while (i < len) {
      const code = text.charCodeAt(i)
      if (code === 34) {
        i++
        return
      }
      if (code === 92) {
        i++
        if (i >= len) fail()
        const esc = text[i]
        if ('"\\/bfnrt'.includes(esc)) i++
        else if (esc === 'u' && /^[0-9a-fA-F]{4}/.test(text.slice(i + 1, i + 5))) i += 5
        else fail()
        continue
      }
      if (code < 0x20) fail()
      i++
    }
    fail()
  }
  const readNumber = () => {
    const m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i))
    if (!m) fail()
    i += m[0].length
  }
  /** @param {number} depth */
  const readValue = (depth) => {
    if (depth > 512) throw { overflow: true }
    skipWs()
    if (i >= len) fail()
    const ch = text[i]
    if (ch === '{') {
      i++
      skipWs()
      if (text[i] === '}') {
        i++
        return
      }
      while (true) {
        skipWs()
        readString()
        skipWs()
        if (text[i] !== ':') fail()
        i++
        readValue(depth + 1)
        skipWs()
        if (text[i] === ',') {
          i++
          continue
        }
        if (text[i] === '}') {
          i++
          return
        }
        fail()
      }
    }
    if (ch === '[') {
      i++
      skipWs()
      if (text[i] === ']') {
        i++
        return
      }
      while (true) {
        readValue(depth + 1)
        skipWs()
        if (text[i] === ',') {
          i++
          continue
        }
        if (text[i] === ']') {
          i++
          return
        }
        fail()
      }
    }
    if (ch === '"') return readString()
    if (ch === 't' && text.startsWith('true', i)) {
      i += 4
      return
    }
    if (ch === 'f' && text.startsWith('false', i)) {
      i += 5
      return
    }
    if (ch === 'n' && text.startsWith('null', i)) {
      i += 4
      return
    }
    if (ch === '-' || (ch >= '0' && ch <= '9')) return readNumber()
    fail()
  }
  try {
    readValue(0)
    skipWs()
    if (i < len) fail()
    return null
  } catch (err) {
    const found = /** @type {any} */ (err)?.line
    return typeof found === 'number' ? found : null
  }
}

// Đổi (dòng, cột 1-based) sang vị trí ký tự (0-based) trong chuỗi
/** @param {string} text @param {number} line @param {number} col */
function offsetOfLineCol(text, line, col) {
  let cur = 1
  let idx = 0
  while (cur < line && idx < text.length) {
    const nl = text.indexOf('\n', idx)
    if (nl === -1) return text.length
    idx = nl + 1
    cur++
  }
  return idx + Math.max(0, col - 1)
}

/** Chuyển lỗi JSON.parse sang câu tiếng Việt kèm số dòng nếu biết.
 * @param {unknown} err @param {string} text @param {number} [lineOffset] */
export function formatJsonParseError(err, text, lineOffset = 0) {
  const msg = String(/** @type {any} */ (err)?.message || '')
  const posMatch = /\bat position\s+(\d+)\b/i.exec(msg)
  const lineMatch = /\bline\s+(\d+)\b/i.exec(msg)
  const colMatch = /\bcolumn\s+(\d+)\b/i.exec(msg)
  /** @type {number | null} */
  let line = null
  if (lineMatch) {
    line = Number(lineMatch[1]) + lineOffset
  } else if (posMatch) {
    const pos = Math.min(Number(posMatch[1]), text.length)
    line = (text.slice(0, pos).match(/\n/g) || []).length + 1 + lineOffset
  } else {
    const scanned = findJsonErrorLine(text)
    if (scanned !== null) line = scanned + lineOffset
  }

  /** @type {number | null} */
  let pos = null
  if (posMatch) pos = Number(posMatch[1])
  else if (lineMatch && colMatch) pos = offsetOfLineCol(text, Number(lineMatch[1]), Number(colMatch[1]))
  const atEnd = pos !== null && pos >= text.trimEnd().length

  let reason = 'Sai cú pháp (kiểm tra dấu phẩy, dấu ngoặc kép " và dấu ngoặc nhọn { })'
  if (/Unterminated string/i.test(msg)) {
    reason = 'Chuỗi chữ chưa đóng dấu ngoặc kép "'
  } else if (/Unexpected end of JSON|Unexpected EOF|unexpected end of data/i.test(msg) || atEnd) {
    reason = 'Nội dung bị cắt giữa chừng (thiếu dấu đóng } hoặc ] hoặc dấu ngoặc kép ")'
  } else if (/Bad control character|control character in string/i.test(msg)) {
    reason = 'Có xuống dòng trực tiếp trong chuỗi chữ (hãy viết \\n thay cho xuống dòng)'
  } else if (/Bad Unicode escape|bad unicode/i.test(msg)) {
    reason = 'Mã ký tự \\u viết sai trong chuỗi chữ'
  } else if (/Bad escaped character|bad escape/i.test(msg)) {
    reason = 'Dấu gạch chéo \\ viết sai trong chuỗi chữ (công thức LaTeX cần viết \\\\)'
  } else if (/Expected ',' or '}'/i.test(msg)) {
    reason = 'Thiếu dấu phẩy , hoặc dấu đóng } sau giá trị'
  } else if (/Expected ',' or ']'/i.test(msg)) {
    reason = 'Thiếu dấu phẩy , hoặc dấu đóng ] trong danh sách'
  } else if (/Expected ':'/i.test(msg)) {
    reason = 'Thiếu dấu hai chấm : sau tên mục'
  } else if (/Expected double-quoted property name|Expected property name or '}'|Single quotes/i.test(msg)) {
    reason = 'Thiếu dấu ngoặc kép " ở tên mục, hoặc thừa dấu phẩy trước dấu }'
  } else if (/Unexpected non-whitespace character after JSON|unexpected non-whitespace/i.test(msg)) {
    reason = 'Có ký tự thừa sau khi dữ liệu đã kết thúc'
  } else if (/No number after minus|Unterminated fractional|Exponent part is missing|bad number/i.test(msg)) {
    reason = 'Số viết sai định dạng'
  } else if (/Unexpected token\s+['"]?[}\]]['"]?/i.test(msg)) {
    reason = 'Thừa dấu phẩy hoặc thiếu giá trị trước dấu đóng'
  } else if (/Unexpected token\s+['"]?,['"]?/i.test(msg)) {
    reason = 'Thừa dấu phẩy , hoặc thiếu giá trị trước dấu phẩy'
  }

  return line !== null ? `JSON không hợp lệ (dòng ${line}): ${reason}.` : `JSON không hợp lệ: ${reason}.`
}

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim() !== ''
}

function optString(v, field, errors) {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') {
    errors.push(`"${field}" phải là chuỗi văn bản.`)
    return ''
  }
  return v
}

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

// Trả về { drafts, warnings, flags } hoặc ném Error với danh sách lỗi dễ hiểu.
// drafts: danh sách bài giảng / bài tập; flags: ghi chú cần giáo viên kiểm tra (không gửi học sinh).
export function parseImport(raw, options = {}) {
  if (!raw || !raw.trim()) throw new Error('Chưa dán nội dung JSON.')
  const stripped = stripFences(raw)
  const { text, fixes } = fixLatexBackslashes(stripped.text)
  const warnings = []
  if (fixes) warnings.push(`Đã tự sửa ${fixes} dấu "\\" của công thức LaTeX (trong JSON phải viết "\\\\frac" thay vì "\\frac"). Hãy xem kỹ bản xem trước.`)

  let obj
  try {
    obj = JSON.parse(text)
  } catch (e) {
    throw new Error(formatJsonParseError(e, text, stripped.lineOffset))
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('JSON phải là một đối tượng { ... }.')

  // Định dạng đầy đủ: lý thuyết + nhiều loại câu hỏi
  if (obj.schema === 'tutor-lesson/v1') {
    const r = convertTutorLessonV1(obj, options)
    return { ...r, warnings: [...warnings, ...r.warnings] }
  }
  if (typeof obj.schema === 'string') throw new Error('Chưa hỗ trợ định dạng "' + obj.schema + '". Định dạng hỗ trợ: "tutor-lesson/v1" hoặc dạng có "kind".')

  const errors = []
  if (obj.kind !== 'lesson' && obj.kind !== 'assignment') {
    throw new Error('Thiếu hoặc sai "kind". Giá trị hợp lệ: "lesson" (bài giảng) hoặc "assignment" (bài tập).')
  }
  if (!isNonEmptyString(obj.title)) errors.push('Thiếu "title" (tiêu đề).')

  if (obj.kind === 'lesson') {
    const content_md = optString(obj.content_md, 'content_md', errors)
    if (!content_md.trim()) warnings.push('Bài giảng chưa có nội dung "content_md".')
    const video_url = optString(obj.video_url, 'video_url', errors)
    if (errors.length) throw new Error(errors.join('\n'))
    return { drafts: [{ kind: 'lesson', title: obj.title.trim(), content_md, video_url }], warnings, flags: [] }
  }

  // Bài tập
  if (obj.type !== 'classwork' && obj.type !== 'homework') {
    errors.push('"type" phải là "classwork" (làm trên lớp) hoặc "homework" (về nhà).')
  }
  let due_date = ''
  if (obj.due_date !== undefined && obj.due_date !== null && obj.due_date !== '') {
    if (typeof obj.due_date !== 'string' || !validDate(obj.due_date)) errors.push('"due_date" phải có dạng YYYY-MM-DD, ví dụ "2026-10-20".')
    else due_date = obj.due_date
  }
  if (!Array.isArray(obj.exercises) || obj.exercises.length === 0) {
    errors.push('"exercises" phải là danh sách có ít nhất 1 câu.')
  }
  const exercises = (Array.isArray(obj.exercises) ? obj.exercises : []).map((ex, i) => {
    if (!ex || typeof ex !== 'object') {
      errors.push(`Câu ${i + 1}: phải là đối tượng { "question_md": ... }.`)
      return { question_md: '', answer_md: '', method_md: '' }
    }
    if (!isNonEmptyString(ex.question_md)) errors.push(`Câu ${i + 1}: thiếu "question_md" (đề bài).`)
    const answer_md = optString(ex.answer_md, `exercises[${i}].answer_md`, errors)
    const method_md = optString(ex.method_md, `exercises[${i}].method_md`, errors)
    const question_md = typeof ex.question_md === 'string' ? ex.question_md : ''

    // Đúng/sai: "statements": [{"text":"...","answer":true}, ...] (tối đa 4 ý a–d)
    if (Array.isArray(ex.statements) && ex.statements.length) {
      const items = ex.statements.slice(0, 4).map((st, j) => ({
        id: String.fromCharCode(97 + j),
        statement: String(st?.text ?? st?.statement ?? ''),
        answer: st?.answer === true || /^(true|đúng|đ)$/i.test(String(st?.answer ?? '')),
        known: typeof st?.answer === 'boolean' || /^(true|false|đúng|sai|đ|s)$/i.test(String(st?.answer ?? '')),
      }))
      if (ex.statements.length > 4) warnings.push(`Câu ${i + 1}: câu đúng/sai chỉ lấy 4 ý đầu.`)
      if (items.some((it) => !it.known)) errors.push(`Câu ${i + 1}: mỗi ý đúng/sai cần "answer": true hoặc false.`)
      return {
        kind: 'true_false',
        question_md,
        options: items.map(({ id, statement }) => ({ id, statement })),
        correct: Object.fromEntries(items.map(({ id, answer }) => [id, answer])),
        answer_md: answer_md || items.map((it) => `**${it.id})** ${it.answer ? 'Đúng' : 'Sai'}`).join(' · '),
        method_md,
      }
    }

    // Trả lời ngắn: "short_answer": "1,89" (nhiều cách viết: "0,5; 1/2")
    if (ex.short_answer !== undefined && ex.short_answer !== null) {
      const correct = String(ex.short_answer).trim()
      if (!correct) errors.push(`Câu ${i + 1}: "short_answer" đang trống.`)
      return { kind: 'short', question_md, correct, answer_md: answer_md || correct, method_md }
    }

    // Trắc nghiệm: "options": ["...", "..."] hoặc [{"label":"A","text":"..."}], "correct": "B"
    if (Array.isArray(ex.options) && ex.options.length) {
      const options = ex.options.map((o, j) => ({
        label: typeof o === 'object' && o ? String(o.label || String.fromCharCode(65 + j)) : String.fromCharCode(65 + j),
        text: typeof o === 'object' && o ? String(o.text ?? '') : String(o),
      }))
      const correct = String(ex.correct ?? '').trim().toUpperCase()
      if (options.length < 2) errors.push(`Câu ${i + 1}: trắc nghiệm cần ít nhất 2 phương án.`)
      if (!options.some((o) => o.label === correct)) errors.push(`Câu ${i + 1}: "correct" phải là một trong ${options.map((o) => o.label).join(', ')}.`)
      const right = options.find((o) => o.label === correct)
      return {
        kind: 'mcq',
        question_md,
        options,
        correct,
        answer_md: answer_md || (right ? `**${right.label}.** ${right.text}` : ''),
        method_md,
      }
    }

    // Điền khuyết: "blanks": [{"id":"a","statement":"...","answer":"..."}]
    if (Array.isArray(ex.blanks) && ex.blanks.length) {
      const items = ex.blanks.map((b, j) => ({
        id: String(b?.id || String.fromCharCode(97 + j)),
        statement: String(b?.statement ?? ''),
        answer: String(b?.answer ?? ''),
      }))
      if (items.some((b) => !b.answer.trim())) warnings.push(`Câu ${i + 1}: có chỗ trống chưa có "answer".`)
      return {
        kind: 'fill_blank',
        question_md,
        options: items.map(({ id, statement }) => ({ id, statement })),
        correct: Object.fromEntries(items.map(({ id, answer }) => [id, answer])),
        answer_md: answer_md || items.map((b) => `**${b.id})** ${b.answer}`).join('\n\n'),
        method_md,
      }
    }

    if (!answer_md.trim() && !method_md.trim()) warnings.push(`Câu ${i + 1}: chưa có đáp án và phương pháp giải.`)
    return { kind: 'essay', question_md, answer_md, method_md }
  })
  if (errors.length) throw new Error(errors.join('\n'))

  // "time_limit_minutes": số phút làm đề (bỏ trống = 50 phút), null = không tính giờ
  const limit = obj.time_limit_minutes === null ? null : Number.isInteger(obj.time_limit_minutes) ? obj.time_limit_minutes : undefined
  return {
    drafts: [{ kind: 'assignment', title: obj.title.trim(), type: obj.type, due_date, exercises, is_exam: obj.is_exam === true, time_limit_minutes: limit }],
    warnings,
    flags: [],
  }
}

export const SAMPLE_LESSON = JSON.stringify(
  {
    kind: 'lesson',
    title: 'Dao động điều hòa',
    content_md:
      '## 1. Phương trình\n\nLi độ: $x = A\\cos(\\omega t + \\varphi)$\n\nChu kì:\n\n$$T = \\frac{2\\pi}{\\omega}$$',
  },
  null,
  2
)

export const SAMPLE_ASSIGNMENT = JSON.stringify(
  {
    kind: 'assignment',
    title: 'Bài tập dao động điều hòa',
    type: 'homework',
    due_date: '2026-10-20',
    exercises: [
      {
        question_md: 'Một vật dao động với $\\omega = 4\\pi$ rad/s. Tính chu kì $T$.',
        method_md: 'Dùng công thức $T = \\dfrac{2\\pi}{\\omega}$.',
        answer_md: '$T = 0{,}5$ s',
      },
      {
        question_md: 'Chu kì của con lắc lò xo phụ thuộc vào',
        options: ['biên độ dao động', 'khối lượng và độ cứng', 'cách kích thích', 'pha ban đầu'],
        correct: 'B',
        method_md: '$T = 2\\pi\\sqrt{\\dfrac{m}{k}}$ chỉ phụ thuộc $m$ và $k$.',
      },
      {
        question_md: 'Điền vào chỗ trống:',
        blanks: [{ id: 'a', statement: 'Đơn vị của tần số là ......', answer: 'Hz' }],
      },
    ],
  },
  null,
  2
)
