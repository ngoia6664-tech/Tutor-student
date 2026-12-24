export type QuickSearchType = 'Lớp' | 'Học sinh' | 'Kho tài liệu'

export interface QuickSearchItem {
  type: QuickSearchType
  id: string
  label: string
  meta: string
}

export interface QuickSearchSources {
  students?: ReadonlyArray<{ id: string; name: string; className?: string }>
  classes?: ReadonlyArray<{ id: string; name: string; studentCount?: number }>
  materials?: ReadonlyArray<{ id: string; title: string; type?: string; subject?: string }>
}

/** Bỏ dấu tiếng Việt, đổi đ/Đ thành d và đưa về chữ thường để tìm không cần gõ dấu. */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
}

function matchAndRank<T>(
  list: ReadonlyArray<T> | undefined,
  getName: (item: T) => string,
  normalizedQuery: string,
  words: string[],
  limit: number,
  toItem: (item: T) => QuickSearchItem,
): QuickSearchItem[] {
  if (!list?.length) return []
  const matched: { item: T; rank: number }[] = []
  for (const item of list) {
    const norm = plain(getName(item))
    if (!words.every((w) => norm.includes(w))) continue
    const rank = norm.startsWith(normalizedQuery) ? 0 : norm.startsWith(words[0]) ? 1 : 2
    matched.push({ item, rank })
  }
  matched.sort((a, b) => a.rank - b.rank)
  return matched.slice(0, limit).map(({ item }) => toItem(item))
}

/** Tên lớp để hiện: tên đã có chữ "Lớp" thì không ghép thêm; máy chủ ghi "Chưa xếp nhóm" */
export function classText(className?: string): string {
  if (!className) return ''
  if (/^chưa xếp/i.test(className)) return 'Chưa xếp lớp'
  if (/^lớp(\s|$)/i.test(className)) return className
  return `Lớp ${className}`
}

export function quickSearch(query: string, sources: QuickSearchSources): QuickSearchItem[] {
  const normalizedQuery = plain(query).trim().replace(/\s+/g, ' ')
  if (!normalizedQuery) return []
  const words = normalizedQuery.split(' ')

  const classes = matchAndRank(
    sources.classes,
    (c) => c.name,
    normalizedQuery,
    words,
    3,
    (c) => ({
      type: 'Lớp',
      id: c.id,
      label: c.name,
      meta: c.studentCount != null ? `${c.studentCount} HS` : '',
    }),
  )

  const students = matchAndRank(
    sources.students,
    (s) => s.name,
    normalizedQuery,
    words,
    5,
    (s) => ({
      type: 'Học sinh',
      id: s.id,
      label: s.name,
      meta: classText(s.className),
    }),
  )

  const materials = matchAndRank(
    sources.materials,
    (m) => m.title,
    normalizedQuery,
    words,
    5,
    (m) => ({
      type: 'Kho tài liệu',
      id: m.id,
      label: m.title,
      meta: [m.subject && m.subject !== 'Chưa rõ môn' ? m.subject : '', m.type ?? ''].filter(Boolean).join(' · '),
    }),
  )

  return [...classes, ...students, ...materials]
}
