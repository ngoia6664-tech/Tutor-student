// Bản mới của bài Kho chung: câu chữ dùng chung cho Trang chủ và tab Phiên bản bài, và ghép hai bản để so sánh.
import type { LibraryDetail, LibraryExercise, SharedVersionNotice } from '../../lib/teacherData'
import type { VersionChoice, VersionResult } from '../../lib/teacherData/reviewExtras'

/** Máy chủ không cho biết số bản cũ; bản mới là 2 thì bản cũ chỉ có thể là 1 */
export const oldVersionNo = (n: SharedVersionNotice) => n.currentVersion ?? (n.newVersion === 2 ? 1 : undefined)
export const oldVersionLabel = (n: SharedVersionNotice) => (oldVersionNo(n) ? `Bản ${oldVersionNo(n)}` : 'Bản cũ')

/** sourceId là mã của bản 1, nên chỉ chắc đúng bản các em đang dùng khi bản cũ duy nhất là bản 1.
 *  Dữ liệu mẫu không có nội dung bản cũ. */
export const canCompare = (mode: 'mock' | 'real', n: SharedVersionNotice) => mode === 'real' && n.newVersion === 2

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

export interface Side<T> { item: T; no: number }
export type Pair<T> = [old: Side<T> | null, next: Side<T> | null]

/** Phần giống hệt ghép trước (dù đổi chỗ); phần còn lại ghép với phần cũ đứng ngay sau cặp liền trước, để thêm một câu ở giữa không làm lệch các câu sau. */
export function pairUp<T>(olds: T[], news: T[], keyOf: (item: T) => string, alike: (a: T, b: T) => boolean): Pair<T>[] {
  const taken = new Set<number>()
  const match = news.map((item) => {
    const i = olds.findIndex((old, idx) => !taken.has(idx) && keyOf(old) === keyOf(item))
    if (i >= 0) taken.add(i)
    return i
  })
  let last = -1
  news.forEach((item, i) => {
    if (match[i] < 0 && last + 1 < olds.length && !taken.has(last + 1) && alike(olds[last + 1], item)) {
      match[i] = last + 1
      taken.add(last + 1)
    }
    if (match[i] >= 0) last = match[i]
  })
  const side = (list: T[], i: number): Side<T> => ({ item: list[i], no: i + 1 })
  return [
    ...news.map((_, i): Pair<T> => [match[i] < 0 ? null : side(olds, match[i]), side(news, i)]),
    ...olds.flatMap((_, i): Pair<T>[] => (taken.has(i) ? [] : [[side(olds, i), null]])),
  ]
}

const json = (value: unknown) => JSON.stringify(value ?? null)
/** Những phần khác nhau của một câu; rỗng = giống hệt */
export function questionDiff(a: LibraryExercise, b: LibraryExercise): string[] {
  return [
    (a.kind !== b.kind || a.question_md !== b.question_md) && 'Đề bài',
    json(a.options) !== json(b.options) && 'Phương án',
    (json(a.correct) !== json(b.correct) || (a.answer_md || '') !== (b.answer_md || '')) && 'Đáp án',
    (a.method_md || '') !== (b.method_md || '') && 'Lời giải',
  ].filter(Boolean) as string[]
}

/** Bài giảng cắt theo từng mục "## " để chỉ ra đúng mục đã sửa */
export function lessonBlocks(d: Extract<LibraryDetail, { kind: 'lesson' }>): string[] {
  return [
    ...(d.content_md || '').split(/^(?=## )/m).map((s) => s.trim()).filter(Boolean),
    ...(d.file_path ? [`Tệp đính kèm: \`${d.file_path.split('/').pop()}\``] : []),
    ...(d.video_url ? [`Video: \`${d.video_url}\``] : []),
  ]
}
