// Chuyển file định dạng "tutor-lesson/v1" (lý thuyết + trắc nghiệm + điền khuyết + tự luận)
// thành: 1 bài giảng + tối đa 2 bài tập (làm trên lớp / về nhà, theo trường "assignment").

import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkMath from 'remark-math'
import remarkGfm from 'remark-gfm'
import { IMAGE_TOKEN, imageTokenIndex } from '../components/markdownContent.js'
import { isSafeImageDataUri } from './svg.js'

// Dấu phân trang bài giảng (trùng với PAGE_BREAK trong components/LessonView.jsx)
const PAGE_BREAK = '<!-- trang -->'

const TYPE_TITLE ={ classwork: 'Bài tập trên lớp', homework: 'Bài tập về nhà' }

const str = (v) => (typeof v === 'string' ? v.trim() : v === undefined || v === null ? '' : String(v))
const arr = (v) => (Array.isArray(v) ? v : [])
const bullets = (list) => arr(list).map(str).filter(Boolean).map((x) => `- ${x}`).join('\n')
// File đã tự đánh số ("1. Tên mục") thì bỏ số đó, kẻo thành "1. 1. Tên mục"
const unnumber = (x) => x.replace(/^\d{1,2}[.)]\s+/, '')
const numbered = (list) => arr(list).map(str).filter(Boolean).map((x, i) => `${i + 1}. ${unnumber(x)}`).join('\n')
const join = (parts) => parts.filter((p) => p && p.trim()).join('\n\n')

// "11", 11, "Lớp 11" → 11; không rõ → null
function toGrade(v) {
  const n = parseInt(String(v ?? '').replace(/[^0-9]/g, ''), 10)
  return n >= 1 && n <= 12 ? n : null
}

function normalizeType(v) {
  return v === 'classwork' || v === 'homework' ? v : 'homework'
}

// ----- Bài giảng -----
const IMG_DATA = /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i

// Hình minh họa → ảnh Markdown có chú thích: ![chú thích](src "chú thích")
function diagramMd(d, where, warnings) {
  const src = str(d?.src).replace(/\s+/g, '')
  if (!IMG_DATA.test(src) && !/^https:\/\//i.test(src)) {
    warnings.push(`${where}: bỏ qua một hình vì "src" không phải ảnh base64 (png, jpg, gif, webp, svg) hoặc link https.`)
    return ''
  }
  const caption = str(d.caption).replace(/["\n\]]/g, ' ')
  return caption ? `![${caption}](${src} "${caption}")` : `![](${src})`
}

// File có phần lý thuyết thật không (file "bài tập trên lớp" thường để sections rỗng)
function hasTheory(lesson) {
  const t = lesson.theory || {}
  return arr(t.sections).length > 0 || arr(t.summary_1_min).length > 0
}

// Dòng thông tin đầu bài: Vật lý · Lớp 11 · Chuyên đề 2: Sóng · Ngày 1 - Bài giảng Dạng 1
function metaLine(lesson) {
  return [str(lesson.subject), lesson.grade ? `Lớp ${str(lesson.grade)}` : '', str(lesson.chapter), str(lesson.part)].filter(Boolean).join(' · ')
}

// Kế hoạch bài: chuỗi → khung trích dẫn; danh sách (file mới) → "Nội dung bài học" đánh số
function planMd(theory, lesson) {
  const minutes = lesson.estimated_minutes ? `Thời lượng khoảng ${lesson.estimated_minutes} phút.` : ''
  if (Array.isArray(theory.plan)) {
    const list = numbered(theory.plan)
    return list ? `> **Nội dung bài học**${minutes ? ` · ${minutes}` : ''}\n>\n${list.replace(/^/gm, '> ')}` : minutes ? `> ${minutes}` : ''
  }
  const plan = str(theory.plan) || minutes
  return plan ? `> ${plan}` : ''
}

// Bài giảng: mỗi mục là một "## tiêu đề" → hiển thị thành một thẻ riêng (xem LessonView).
// Mục có "page" → gom các mục cùng trang, mỗi trang mở đầu bằng dấu PAGE_BREAK; tóm tắt và phương pháp là các trang cuối.
function buildLessonMd(lesson, warnings) {
  const theory = lesson.theory || {}
  const meta = metaLine(lesson)
  const list = arr(theory.sections)
  const paged = list.some((s) => Number.isFinite(Number(s?.page)) && s?.page !== null && s?.page !== '')

  const sectionMd = (s, i) =>
    join([
      `## ${str(s.title) || 'Mục ' + (i + 1)}`,
      s.intro ? `> **Đặt vấn đề:** ${str(s.intro)}` : '',
      str(s.explain),
      ...arr(s.paragraphs).map(str),
      ...arr(s.diagrams).map((d) => diagramMd(d, `Mục "${str(s.title)}"`, warnings)),
      s.analogy ? `### Hình dung dễ hiểu\n\n${str(s.analogy)}` : '',
      arr(s.key_points).length ? `### Ý chính\n\n${bullets(s.key_points)}` : '',
      arr(s.formulas).length ? `### Công thức\n\n${bullets(s.formulas)}` : '',
      s.example_from_source ? `### Ví dụ\n\n${str(s.example_from_source)}` : '',
      s.comparison ? `### Ghi nhớ\n\n${str(s.comparison)}` : '',
      arr(s.common_mistakes).length ? `### Lỗi hay gặp\n\n${bullets(s.common_mistakes)}` : '',
    ])

  // Gom theo trang (giữ thứ tự trong file khi cùng trang); mục thiếu "page" đi theo trang của mục ngay trước
  let lastPage = 1
  const groups = new Map()
  list.forEach((s, i) => {
    const n = Number(s?.page)
    const p = paged && s?.page !== null && s?.page !== '' && Number.isFinite(n) ? n : lastPage
    lastPage = p
    if (!groups.has(p)) groups.set(p, [])
    groups.get(p).push(sectionMd(s, i))
  })
  const sections = paged
    ? [...groups.keys()].sort((a, b) => a - b).map((p) => join([PAGE_BREAK, ...groups.get(p)]))
    : list.map(sectionMd)
  const pageBreak = paged ? PAGE_BREAK : ''

  const methods = arr(lesson.exercises?.problem_types)
    .filter((pt) => arr(pt.method).length)
    .map((pt) => join([`### ${str(pt.title) || str(pt.id)}`, numbered(pt.method)]))

  return join([
    meta ? `_${meta}_` : '',
    planMd(theory, lesson),
    ...sections,
    arr(theory.summary_1_min).length ? join([pageBreak, `## Tóm tắt 1 phút\n\n${bullets(theory.summary_1_min)}`]) : '',
    methods.length ? join([pageBreak, `## Phương pháp giải các dạng bài\n\n${methods.join('\n\n')}`]) : '',
  ])
}

// Hình của câu hỏi ("images": [{ src, caption }]) → ảnh Markdown, bỏ hình trùng src
const imageSrc = (d) => str(d?.src).replace(/\s+/g, '')

function imagesMd(list, where, warnings, seen = new Set(), safeMarkdown = false) {
  return arr(list)
    .filter((d) => {
      const key = imageSrc(d)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .map((d) => {
      if (!safeMarkdown) return diagramMd(d, where, warnings)
      const md = tokenImageMd(d)
      if (!md) warnings.push(`${where}: bỏ qua một hình vì "src" không phải ảnh base64 hợp lệ hoặc link https hợp lệ.`)
      return md
    })
    .filter(Boolean)
    .join('\n\n')
}

const markdownParser = unified().use(remarkParse).use(remarkMath).use(remarkGfm, { singleTilde: false }).freeze()
const tokenExcluded = new Set(['link', 'linkReference', 'image', 'imageReference', 'definition', 'code', 'inlineCode', 'math', 'inlineMath', 'html'])

function tokenImageMd(image) {
  const src = imageSrc(image)
  let url = src
  if (!isSafeImageDataUri(src)) {
    if (!/^https:\/\//i.test(src)) return ''
    try {
      url = new URL(src).href.replace(/[<>|\\]/g, (ch) => encodeURIComponent(ch))
    } catch {
      return ''
    }
  }
  const caption = str(image?.caption).replace(/[\r\n]/g, ' ').replace(/[&<>\[\]\\"|*_~\x60]/g, (ch) => `&#${ch.charCodeAt(0)};`)
  const destination = url.replace(/&/g, '&amp;')
  return caption ? `![${caption}](<${destination}> "${caption}")` : `![](<${destination}>)`
}

function imageScope(list, where, tokenWarnings) {
  const pictures = arr(list)
  const used = new Set()
  let active = false

  function place(value, location = where) {
    const md = str(value)
    if (!md.includes('{{img:')) return md
    const edits = []
    function walk(node) {
      if (tokenExcluded.has(node.type)) return
      if (node.type !== 'text') {
        node.children?.forEach(walk)
        return
      }
      // Dùng vị trí nguồn để giữ nguyên dấu thoát và bố cục Markdown quanh token.
      const { start, end } = node.position
      for (const match of md.slice(start.offset, end.offset).matchAll(IMAGE_TOKEN)) {
        active = true
        const index = imageTokenIndex(match[1])
        const picture = pictures[index]
        const src = imageSrc(picture)
        let replacement = ''
        let reason = ''
        if (index < 0) reason = 'Chỉ số phải là số nguyên không âm.'
        else if (!pictures.length) reason = 'Danh sách ảnh ở đây đang rỗng.'
        else if (index >= pictures.length) reason = `Chỉ số ngoài phạm vi (0–${pictures.length - 1}).`
        else if (!used.has(src)) {
          replacement = tokenImageMd(picture)
          if (replacement) used.add(src)
          else reason = 'Ảnh được trỏ tới có nguồn không hợp lệ.'
        }
        if (reason) tokenWarnings.push({ location, token: match[0], reason })
        edits.push({ offset: start.offset + match.index, length: match[0].length, replacement })
      }
    }
    walk(markdownParser.parse(md))
    let cursor = 0
    const parts = edits.map(({ offset, length, replacement }) => {
      const part = md.slice(cursor, offset) + replacement
      cursor = offset + length
      return part
    })
    return parts.join('') + md.slice(cursor)
  }

  return { place, used, get active() { return active } }
}

// ----- Câu hỏi -----
// Loại câu đã hiện ở nhãn "Trắc nghiệm / Điền khuyết / Tự luận", nên đề chỉ ghi mức độ
function levelLine(level) {
  const l = str(level)
  return l ? `_Mức độ: ${l}_` : ''
}

function noteBlock(note, includeNotes) {
  return includeNotes && str(note) ? `**Lưu ý:** ${str(note)}` : ''
}

// Điền khuyết: mỗi ý (a, b, c...) là một ô để học sinh gõ đáp án
function fromFillBlank(fb, includeNotes, warnings, tokenWarnings) {
  const where = `Câu ${str(fb.id)}`
  const scope = imageScope(fb.images, where, tokenWarnings)
  // Dữ liệu điền khuyết cũ chỉ hiển thị lời nhắc mặc định và nội dung từng ô.
  const stem = str(fb.stem).includes('{{img:') ? scope.place(fb.stem) : ''
  const items = arr(fb.items).map((it, i) => {
    const id = str(it.id) || String.fromCharCode(97 + i)
    return { id, statement: scope.place(it.statement, `${where} ý ${id}`), answer: str(it.answer) }
  })
  const note = scope.place(includeNotes ? fb.note : '')
  return {
    type: normalizeType(fb.assignment),
    flagged: !!str(fb.note),
    exercise: {
      source_key: str(fb.id),
      kind: 'fill_blank',
      question_md: join([levelLine(fb.level), 'Điền vào chỗ trống:', stem, imagesMd(fb.images, where, warnings, scope.used, scope.active)]),
      options: items.map(({ id, statement }) => ({ id, statement })),
      correct: Object.fromEntries(items.map(({ id, answer }) => [id, answer])),
      answer_md: items.map((it) => `**${it.id})** ${it.answer}`).join('\n\n'),
      method_md: join([noteBlock(note, includeNotes), fb.source ? `_Nguồn: ${str(fb.source)}_` : '']),
    },
  }
}

// Trắc nghiệm: phương án hiện thành nút chọn; lý do đúng/sai chỉ nằm ở lời giải
function fromMcq(q, includeNotes, warnings, tokenWarnings) {
  const where = `Câu ${str(q.id)}`
  const scope = imageScope(q.images, where, tokenWarnings)
  const stem = scope.place(q.stem)
  const hadStemToken = scope.active
  const options = arr(q.options).map((o, i) => {
    const label = str(o.label) || String.fromCharCode(65 + i)
    return { label, text: scope.place(o.text, `${where} phương án ${label}`), reason: str(o.reason) }
  })
  const correct = options.find((o) => o.label === str(q.answer))
  const head = levelLine(q.level)
  const method_md = join([
    q.core ? `**Cốt lõi:** ${scope.place(q.core, `${where} phần cốt lõi`)}` : '',
    options.some((o) => o.reason) ? `**Phân tích từng phương án:**\n\n${options.map((o) => `- **${o.label}.** ${scope.place(o.reason, `${where} lý do ${o.label}`)}`).join('\n')}` : '',
    noteBlock(scope.place(includeNotes ? q.note : ''), includeNotes),
    q.source ? `_Nguồn: ${str(q.source)}_` : '',
  ])
  const pics = imagesMd(q.images, where, warnings, scope.used, scope.active)

  // Không xác định được phương án đúng → giữ dạng tự luận để giáo viên tự chấm
  if (options.length < 2 || !correct) {
    return {
      type: normalizeType(q.assignment),
      flagged: true,
      invalid: true,
      exercise: {
        source_key: str(q.id),
        kind: 'essay',
        question_md: join([head, stem, pics, options.map((o) => `- **${o.label}.** ${o.text}`).join('\n')]),
        answer_md: str(q.answer),
        method_md,
      },
    }
  }
  return {
    type: normalizeType(q.assignment),
    flagged: !!str(q.note),
    hadStemToken,
    exercise: {
      source_key: str(q.id),
      kind: 'mcq',
      question_md: join([head, stem, pics]),
      options: options.map(({ label, text }) => ({ label, text })),
      correct: correct.label,
      answer_md: `**${correct.label}.** ${correct.text}`,
      method_md,
    },
  }
}

// ----- Đúng / sai (kiểu THPT) -----
// File gốc ghi mỗi ý thành một câu "trắc nghiệm" 2 phương án Đúng / Sai, id kết thúc bằng a–d
// (vd. "dd-d1lt-1a"), nguồn ghi "Đúng/Sai câu 1", đề ghi "...\n\nCâu 1a. <nội dung ý>".
const lc = (v) => str(v).toLowerCase()
function isTfItem(q) {
  const texts = arr(q.options).map((o) => lc(o.text))
  return texts.length === 2 && texts.includes('đúng') && texts.includes('sai')
}
const TF_LEAD = /(^|\n)\s*Câu\s*\d+\s*([a-d])\s*[.):]\s*/i
function tfLetter(q) {
  return (str(q.id).match(/\d([a-d])$/i) || str(q.stem).match(TF_LEAD)?.slice(1) || [])[1]?.toLowerCase() || null
}
function tfGroupKey(q) {
  const m = str(q.source).match(/Đúng\s*\/\s*Sai\s*câu\s*(\d+)/i)
  return m ? `${str(q.source).slice(0, m.index)}#${m[1]}` : str(q.id).replace(/[a-d]$/i, '')
}
// Đề của một ý: phần chung (dẫn) + nội dung ý
function splitTfStem(stem) {
  const t = str(stem)
  const m = t.match(TF_LEAD)
  if (!m) return { lead: '', statement: t }
  return { lead: t.slice(0, m.index).trim(), statement: t.slice(m.index + m[0].length).trim() }
}

function fromTfGroup(items, includeNotes, warnings, tokenWarnings) {
  const rows = items.map((q, i) => {
    const pick = arr(q.options).find((o) => str(o.label) === str(q.answer))
    const { lead, statement } = splitTfStem(q.stem)
    const where = `Câu ${str(q.id)}`
    const scope = imageScope(q.images, where, tokenWarnings)
    return { q, id: tfLetter(q) || String.fromCharCode(97 + i), lead, statement: scope.place(statement), value: pick ? lc(pick.text) === 'đúng' : null, scope }
  })
  const first = items[0]
  const where = `Câu ${str(first.id)}`
  const leadRow = rows.find((r) => r.lead)
  // File cũ lặp ảnh đề dẫn trong images của các ý. Danh sách riêng giúp đặt token
  // trong đề dẫn mà không suy đoán ảnh nào là ảnh chung.
  const leadImages = items.find((q) => Array.isArray(q.lead_images))?.lead_images
  const leadScope = imageScope(leadImages, `Câu ${tfGroupKey(first)} (đề dẫn)`, tokenWarnings)
  const lead = leadScope.place(leadRow?.lead)
  const method_md = join([
    rows.some((r) => str(r.q.core)) ? rows.map((r) => `- **${r.id})** ${r.value ? 'Đúng' : 'Sai'}: ${r.scope.place(r.q.core)}`).join('\n') : '',
    includeNotes ? rows.filter((r) => str(r.q.note)).map((r) => `**Lưu ý ${r.id}):** ${r.scope.place(r.q.note)}`).join('\n\n') : '',
    first.source ? `_Nguồn: ${str(first.source).replace(/\s*câu\s*\d+\s*$/i, '')}_` : '',
  ])
  const scopes = [leadScope, ...rows.map((r) => r.scope)]
  const used = new Set(scopes.flatMap((scope) => [...scope.used]))
  const pics = imagesMd([...arr(leadImages), ...items.flatMap((q) => arr(q.images))], where, warnings, used, !!leadImages || scopes.some((s) => s.active))
  return {
    type: normalizeType(first.assignment),
    flagged: items.some((q) => str(q.note)),
    exercise: {
      source_key: tfGroupKey(first),
      kind: 'true_false',
      question_md: join([levelLine(first.level), lead || 'Chọn Đúng hoặc Sai cho mỗi ý sau:', pics]),
      options: rows.map((r) => ({ id: r.id, statement: r.statement })),
      correct: Object.fromEntries(rows.map((r) => [r.id, r.value])),
      answer_md: rows.map((r) => `**${r.id})** ${r.value ? 'Đúng' : 'Sai'}`).join(' · '),
      method_md,
    },
  }
}

// Trắc nghiệm: gom các ý Đúng/Sai liên tiếp cùng câu (tối đa 4 ý) thành 1 câu đúng/sai, còn lại giữ trắc nghiệm
function convertMcqList(list, includeNotes, warnings, tokenWarnings) {
  const out = []
  for (let i = 0; i < list.length; ) {
    const q = list[i]
    if (!isTfItem(q)) {
      out.push(fromMcq(q, includeNotes, warnings, tokenWarnings))
      i++
      continue
    }
    const key = tfGroupKey(q)
    const group = [q]
    while (i + group.length < list.length && group.length < 4 && isTfItem(list[i + group.length]) && tfGroupKey(list[i + group.length]) === key) {
      group.push(list[i + group.length])
    }
    const ok = group.every((g) => arr(g.options).some((o) => str(o.label) === str(g.answer)))
    if (ok) out.push(fromTfGroup(group, includeNotes, warnings, tokenWarnings))
    else group.forEach((g) => out.push(fromMcq(g, includeNotes, warnings, tokenWarnings)))
    i += group.length
  }
  return out
}

// "Trắc nghiệm trả lời ngắn": đáp án là một số / cụm ngắn → máy chấm được
const isShortProblem = (p, typeTitle) => /trả\s*lời\s*ngắn/i.test(`${typeTitle} ${str(p.source)}`) && /^[^\n]{1,40}$/.test(str(p.answer))

function fromProblem(p, typeTitle, includeNotes, warnings, tokenWarnings) {
  const where = `Bài ${str(p.id)}`
  const scope = imageScope(p.images, where, tokenWarnings)
  const short = isShortProblem(p, typeTitle)
  const statement = scope.place(p.statement)
  const hadStemToken = scope.active
  const answer = short ? str(p.answer) : scope.place(p.answer, `${where} đáp án`)
  // Đánh số từng bước trước khi thay token để bước chỉ chứa token vẫn giữ số cũ.
  const solution = arr(p.solution).map(str).filter(Boolean)
  const method_md = join([
    arr(p.solution).length ? `**Lời giải:**\n\n${solution.map((step, i) => `${i + 1}. ${scope.place(unnumber(step), `${where} lời giải bước ${i + 1}`)}`).join('\n')}` : '',
    noteBlock(scope.place(includeNotes ? p.note : ''), includeNotes),
    p.source ? `_Nguồn: ${str(p.source)}_` : '',
  ])
  const pics = imagesMd(p.images, where, warnings, scope.used, scope.active)
  return {
    type: normalizeType(p.assignment),
    flagged: !!str(p.note),
    hadStemToken,
    exercise: {
      source_key: str(p.id),
      kind: short ? 'short' : 'essay',
      question_md: join([!short && typeTitle ? `_${typeTitle}_` : '', statement, pics]),
      ...(short ? { correct: answer } : {}),
      answer_md: answer,
      method_md,
    },
  }
}

// Trả về { drafts, warnings, flags } và imageTokenWarnings nếu có lỗi token.
export function convertTutorLessonV1(obj, { includeNotes = true } = {}) {
  const lesson = obj.lesson
  if (!lesson || typeof lesson !== 'object') throw new Error('File "tutor-lesson/v1" thiếu đối tượng "lesson".')

  const topic = str(lesson.topic) || str(lesson.title) || str(lesson.id)
  if (!topic) throw new Error('Thiếu "lesson.topic" (tên bài).')

  const warnings = []
  const imageTokenWarnings = []
  const drafts = []

  // Tên chủ đề (topic) đã hiện ở nhóm/nhãn chủ đề, nên tên bài chỉ cần "part"
  // (vd. "Ngày 1 - Bài giảng Dạng 1"); không có part thì dùng topic
  const part = str(lesson.part)
  const baseTitle = part || topic

  if (hasTheory(lesson)) {
    drafts.push({ kind: 'lesson', title: baseTitle, content_md: buildLessonMd(lesson, warnings), video_url: str(lesson.video_url) })
  } else {
    warnings.push('File không có phần lý thuyết ("theory.sections" rỗng) nên chỉ tạo bài tập. Bạn có thể liên kết bài tập với một bài giảng đã có ở bên dưới.')
  }

  // Gom câu hỏi theo loại bài: điền khuyết → trắc nghiệm → tự luận
  const ex = lesson.exercises || {}
  const converted = [
    ...arr(ex.fill_blank).map((fb) => fromFillBlank(fb, includeNotes, warnings, imageTokenWarnings)),
    ...convertMcqList(arr(ex.mcq), includeNotes, warnings, imageTokenWarnings),
    ...arr(ex.problem_types).flatMap((pt) => arr(pt.problems).map((p) => fromProblem(p, str(pt.title), includeNotes, warnings, imageTokenWarnings))),
  ].filter((c) => c.exercise.question_md.trim() || c.hadStemToken)
  const invalid = converted.filter((c) => c.invalid).length
  if (invalid) warnings.push(`${invalid} câu trắc nghiệm không xác định được phương án đúng, đã chuyển thành câu tự luận.`)

  const types = ['classwork', 'homework'].filter((type) => converted.some((c) => c.type === type))
  for (const type of types) {
    const list = converted.filter((c) => c.type === type)
    const exs = list.map((c) => c.exercise)
    drafts.push({
      kind: 'assignment',
      // Mã bài trong file: lần nhập sau cùng mã thì cập nhật tại chỗ, không mất bài làm học sinh
      source_key: str(lesson.id) ? `${str(lesson.id)}|${type}` : '',
      looksLikeExam: exs.some((e) => e.kind === 'true_false') && exs.some((e) => e.kind === 'short'),
      // Chỉ có một loại bài và "part" đã nói rõ (vd. "Bài tập trên lớp") thì không thêm hậu tố
      title: types.length === 1 && part ? baseTitle : `${baseTitle} – ${TYPE_TITLE[type]}`,
      type,
      due_date: '',
      exercises: list.map((c) => c.exercise),
      flaggedCount: list.filter((c) => c.flagged).length,
    })
  }
  if (!converted.length && !drafts.length) warnings.push('File không có câu hỏi nào ("exercises"), nên không tạo bài tập.')
  if (!drafts.length) throw new Error('File không có nội dung để nhập.')

  return {
    drafts,
    warnings,
    ...(imageTokenWarnings.length ? { imageTokenWarnings } : {}),
    flags: arr(lesson.review_flags).map(str).filter(Boolean),
    // Chủ đề = topic (vd. Chủ đề 4), chương = chapter (vd. Chuyên đề 2: Sóng), kèm lớp + môn; course = tên khóa (tùy chọn)
    chapter: { title: topic, section: str(lesson.chapter), grade: toGrade(lesson.grade), subject: str(lesson.subject), course: str(lesson.course) },
    dang: lesson.dang ?? null,
  }
}

export const SAMPLE_TUTOR_LESSON = JSON.stringify(
  {
    schema: 'tutor-lesson/v1',
    lesson: {
      subject: 'Vật lý',
      grade: '11',
      chapter: 'Chuyên đề 2: Sóng',
      topic: 'Chủ đề 4: Giao thoa sóng cơ',
      theory: {
        sections: [
          {
            title: 'Vị trí cực đại và cực tiểu',
            explain: 'Đại lượng quyết định là hiệu đường đi d₂ − d₁.',
            formulas: ['Cực đại: d₂ − d₁ = kλ', 'Cực tiểu: d₂ − d₁ = (k + 1/2)λ'],
          },
        ],
        summary_1_min: ['λ = v/f.'],
      },
      exercises: {
        mcq: [
          {
            assignment: 'classwork',
            level: 'nhận biết',
            stem: 'Khoảng cách giữa hai cực đại liên tiếp trên đường nối hai nguồn bằng',
            options: [
              { label: 'A', text: 'λ', reason: 'Sai.' },
              { label: 'B', text: 'λ/2', reason: 'Đúng.' },
            ],
            answer: 'B',
            core: 'Cực đại liền kề cách nhau λ/2.',
          },
        ],
        problem_types: [
          {
            title: 'Dạng 1: Điều kiện cực đại – cực tiểu',
            method: ['Tính λ = v/f.'],
            problems: [
              {
                assignment: 'homework',
                statement: 'v = 20 cm/s, f = 40 Hz. Tính khoảng cách giữa hai cực đại liền kề.',
                solution: ['λ = 0,5 cm.', 'λ/2 = 0,25 cm.'],
                answer: '0,25 cm',
              },
            ],
          },
        ],
      },
      review_flags: [],
    },
  },
  null,
  2
)
