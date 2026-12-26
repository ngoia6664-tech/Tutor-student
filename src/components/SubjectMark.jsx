import Icon from './Icon.jsx'

/** Chữ cái đại diện môn: "Ngữ văn" → V, "Tiếng Anh" → A, "Hóa học" → H @param {string | null | undefined} subject */
export function subjectLetter(subject) {
  const words = (subject || '').trim().split(/\s+/)
  const word = words.at(-1)?.toLowerCase() === 'học' ? words[0] : words.at(-1)
  return word ? word[0].toUpperCase() : '•'
}

/** @type {[RegExp, import('./Icon.jsx').IconName, string][]} */
const KINDS = [
  [/toán/i, 'math', 'mon-toan'],
  [/văn|tiếng việt/i, 'pen', 'mon-van'],
  [/tiếng|ngoại ngữ/i, 'language', 'mon-anh'],
]
/** @param {string | null | undefined} subject */
const kindOf = (subject) => KINDS.find(([re]) => re.test(subject || ''))

/** Hình của môn; môn chưa có hình thì trả null @param {{ subject?: string | null, size?: number }} props */
export function SubjectIcon({ subject, size = 20 }) {
  const kind = kindOf(subject)
  return kind ? <Icon name={kind[1]} size={size} /> : null
}

/** Ô vuông đứng đầu mỗi dòng bài: hình của môn, môn chưa có hình thì chữ cái @param {{ subject?: string | null }} props */
export default function SubjectMark({ subject }) {
  const kind = kindOf(subject)
  return <span className={`hs-mon ${kind?.[2] || ''}`} aria-hidden="true">{kind ? <Icon name={kind[1]} size={20} /> : subjectLetter(subject)}</span>
}
