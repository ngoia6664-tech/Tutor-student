// Bản mới của bài Kho chung: câu chữ dùng chung cho Trang chủ và tab Phiên bản bài, và ghép hai bản để so sánh.
import type { SharedVersionNotice, VersionLesson, VersionQuestion } from '../../lib/teacherData'
import type { VersionChoice, VersionResult } from '../../lib/teacherData/reviewExtras'

/** Máy chủ không cho biết số bản cũ; bản mới là 2 thì bản cũ chỉ có thể là 1 */
export const oldVersionNo = (n: SharedVersionNotice) => n.currentVersion ?? (n.newVersion === 2 ? 1 : undefined)
export const oldVersionLabel = (n: SharedVersionNotice) => (oldVersionNo(n) ? `Bản ${oldVersionNo(n)}` : 'Bản cũ')

export function choiceEffect(n: SharedVersionNotice, choice: VersionChoice) {
  if (choice === 'update') return n.kind === 'lesson' ? 'Các em đang dùng bản cũ chuyển sang bản mới.'
    : 'Em chưa làm chuyển sang bản mới. Em đang làm hoặc đã nộp giữ bản cũ.'
  return 'Các em tiếp tục dùng bản cũ, kể cả em học chung với giáo viên khác. Bài này không hiện lại ở đây cho tới khi Kho chung có bản mới hơn, nên chọn rồi chưa đổi lại được.'
}

export function choiceResult(n: SharedVersionNotice, choice: VersionChoice, r: VersionResult) {
  if (choice === 'keep') return `Đã giữ bản cũ cho “${n.title}”. Khi Kho chung có bản mới hơn, bài sẽ hiện lại để chọn.`
  return [
    `Đã chuyển ${r.moved} em.`,
    r.inProgress > 0 && `${r.inProgress} em đang làm dở giữ bản cũ.`,
    r.blockedByKeep > 0 && `${r.blockedByKeep} em vẫn ở bản cũ.`,
  ].filter(Boolean).join(' ')
}

export type Pair<T> = [old: T | null, next: T | null]

/** Mục giống hệt ghép trước (dù đổi chỗ); mục còn lại ghép với mục cũ đứng ngay sau cặp liền trước, để thêm một mục ở giữa không làm lệch các mục sau. */
export function pairUp(olds: string[], news: string[]): Pair<string>[] {
  const taken = new Set<number>()
  const match = news.map((item) => {
    const i = olds.findIndex((old, idx) => !taken.has(idx) && old === item)
    if (i >= 0) taken.add(i)
    return i
  })
  let last = -1
  news.forEach((_, i) => {
    if (match[i] < 0 && last + 1 < olds.length && !taken.has(last + 1)) {
      match[i] = last + 1
      taken.add(last + 1)
    }
    if (match[i] >= 0) last = match[i]
  })
  return [
    ...news.map((item, i): Pair<string> => [match[i] < 0 ? null : olds[match[i]], item]),
    ...olds.flatMap((item, i): Pair<string>[] => (taken.has(i) ? [] : [[item, null]])),
  ]
}

const json = (value: unknown) => JSON.stringify(value ?? null)
/** Những phần khác nhau của một câu; rỗng = giống hệt */
export function questionDiff(a: VersionQuestion, b: VersionQuestion): string[] {
  return [
    (a.kind !== b.kind || a.question_md !== b.question_md) && 'Đề bài',
    json(a.options) !== json(b.options) && 'Phương án',
    (json(a.correct) !== json(b.correct) || (a.answer_md || '') !== (b.answer_md || '')) && 'Đáp án',
  ].filter(Boolean) as string[]
}

/** Bài giảng cắt theo từng mục "## " để chỉ ra đúng mục đã sửa */
export const lessonBlocks = (lesson: VersionLesson) => (lesson.content_md || '').split(/^(?=## )/m).map((s) => s.trim()).filter(Boolean)
