// Ghép câu hai bản của một bài, dùng chung trang cũ (VersionCompare.tsx) và teacherData.compareVersions. Không kéo Supabase.

/** Ghép theo source_key (có mã), không thì theo thứ tự; câu chỉ có ở bản cũ đứng cuối */
export function pairExercises<T extends { id: string; source_key: string | null }>(oldList: T[], newList: T[]) {
  const used = new Set<string>()
  const pairs: [T | null, T | null][] = newList.map((n, i) => {
    const o = (n.source_key && oldList.find((e) => e.source_key === n.source_key)) || (!n.source_key ? oldList[i] : null) || null
    if (o) used.add(o.id)
    return [o, n]
  })
  for (const o of oldList) if (!used.has(o.id)) pairs.push([o, null])
  return pairs
}
