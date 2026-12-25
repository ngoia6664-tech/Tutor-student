import { groupExercises } from './exam.js'

/** @param {string} seed */
function seededRandom(seed) {
  let state = 2166136261
  for (const char of seed) state = Math.imul(state ^ char.codePointAt(0), 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let bits = Math.imul(state ^ (state >>> 15), state | 1)
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61)
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296
  }
}

function permute(items, random) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    const item = result[i]
    result[i] = result[j]
    result[j] = item
  }
  return result
}

const plain = (text) => (text || '').normalize('NFC').replace(/[*_`]/g, '')
const labelRef = /(?:phương án|đáp án|lựa chọn|chọn|mục)\s*[:(\[«“"']?\s*[a-z](?![\p{L}\p{N}])/iu
const combinedOption = /(?:^|[^\p{L}])[A-Z]\s*(?:(?:,|\/|\+|và|hoặc|lẫn|hay)\s*[A-Z](?![\p{L}\p{N}])|(?:đều\s+)?(?:đúng|sai)(?![\p{L}]))/u
const summaryOption = /tất cả|(?:không|chẳng)\s+(?:có\s+)?(?:đáp án|phương án|lựa chọn|ý|câu)\s+nào|(?:đáp án|phương án|lựa chọn|câu)(?:\s+nào)?\s+(?:ở\s+)?(?:trên|dưới)|cả\s+(?:hai|ba|bốn|\d+)(?:\s|$)/iu
const numberedRef = /(?:^|[^\p{L}])câu\s+(\d+(?:\s*(?:[,–—-]|đến|tới|và|hoặc)\s*(?:câu\s+)?\d+)*)/giu
const relativeRef = /câu(?:\s+hỏi)?\s+(?:ở\s+)?(trên|trước|dưới|sau|tiếp theo|này)/giu
const sharedData = /(?:dùng|sử dụng|dựa vào|dựa trên)\s+(?:(?:các|chung)\s+)?(?:dữ kiện|dữ liệu|thông tin|đoạn văn|hình vẽ|bảng số liệu).*?(?:cho|trả lời)\s+(?:các\s+)?câu|(?:dữ kiện|dữ liệu|thông tin)\s+chung/iu

/** @param {{ id: string, kind: string, question_md?: string, options?: any[] | null }[]} exercises
 * @param {string} assignmentId @param {string} studentId @param {boolean} [isExam] */
export function shuffleExercises(exercises, assignmentId, studentId, isExam = false) {
  // shortcut: thứ tự và nhãn gốc vẫn đọc được trong dữ liệu mạng.
  const seed = JSON.stringify([assignmentId, studentId])
  const order = groupExercises(exercises, isExam).flatMap(({ items }) => items)
  const pinned = new Set()
  for (const [index, { ex }] of order.entries()) {
    const text = [ex.question_md, ...(ex.kind === 'mcq' ? [] : (ex.options || []).map((o) => o.statement))]
      .map(plain).join(' ').replace(/\s+/g, ' ')
    const refs = [...text.matchAll(numberedRef)]
    const relative = [...text.matchAll(relativeRef)]
    if (refs.length || relative.length || sharedData.test(text)) pinned.add(ex.id)
    for (const [, list] of refs) {
      const links = [...list.matchAll(/([,–—-]|đến|tới|và|hoặc)?\s*(?:câu\s+)?(\d+)/giu)]
      let previous = 0
      for (const [, link, number] of links) {
        const n = Number(number)
        const from = /^(?:[–—-]|đến|tới)$/iu.test(link) ? previous : n
        const [first, last] = [Math.min(from, n), Math.max(from, n)]
        for (const [i, target] of order.entries()) {
          if ((target.no >= first && target.no <= last) || (i + 1 >= first && i + 1 <= last)) pinned.add(target.ex.id)
        }
        for (let i = first - 1; i < Math.min(last, exercises.length); i++) {
          if (exercises[i]) pinned.add(exercises[i].id)
        }
        previous = n
      }
    }
    for (const [, direction] of relative) {
      const offset = /^(?:trên|trước)$/iu.test(direction) ? -1 : /^này$/iu.test(direction) ? 0 : 1
      if (order[index + offset]) pinned.add(order[index + offset].ex.id)
    }
    // Dữ kiện chung chưa ghi câu nào: giữ thứ tự vì không biết đoạn áp dụng kết thúc ở đâu.
    if (sharedData.test(text) && !refs.length) for (const item of order) pinned.add(item.ex.id)
  }

  const result = exercises.map((ex) => {
    if (ex.kind !== 'mcq' || !ex.options?.length || labelRef.test(plain(ex.question_md)) || combinedOption.test(plain(ex.question_md))
      || ex.options.some((o) => o.fixed === true || labelRef.test(plain(o.text)) || combinedOption.test(plain(o.text)) || summaryOption.test(plain(o.text)))) return ex
    const options = permute(ex.options, seededRandom(JSON.stringify([seed, ex.id])))
      .map((o, i) => ({ ...o, displayLabel: String.fromCharCode(65 + i) }))
    return { ...ex, options }
  })

  const random = seededRandom(seed)
  for (let start = 0; start < result.length;) {
    let end = start + 1
    while (end < result.length && result[end].kind === result[start].kind) end++
    const slots = []
    for (let i = start; i < end; i++) if (!pinned.has(result[i].id)) slots.push(i)
    const shuffled = permute(slots.map((i) => result[i]), random)
    slots.forEach((i, j) => { result[i] = shuffled[j] })
    start = end
  }
  return result
}
