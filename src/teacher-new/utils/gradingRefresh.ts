import type { GradingSubmission } from '../../lib/teacherData'

/** Giữ chi tiết cùng lượt; các bài đã ghi sau lúc bắt đầu đọc lấy bản vừa ghi. */
export function mergeGradingQueue(previous: GradingSubmission[], rows: GradingSubmission[], changed: Set<string>) {
  const merged = rows.flatMap((row) => {
    const old = previous.find((q) => q.id === row.id)
    if (!old) return changed.has(row.id) ? [] : [row]
    if (changed.has(row.id)) return old
    if (old.attemptNumber !== row.attemptNumber || old.status !== row.status) return row
    return { ...old, ...row, loaded: old.loaded, questions: old.questions, images: old.images,
      loadError: old.loadError }
  })
  return [...merged, ...previous.filter((q) => changed.has(q.id) && !rows.some((r) => r.id === q.id))]
}
