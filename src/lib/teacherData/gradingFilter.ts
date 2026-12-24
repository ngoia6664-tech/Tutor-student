// G5-06: bộ lọc trang Chấm bài (khung giáo viên mới) theo ID bài / ID nhóm. Thuần, chỉ import kiểu: khung mới import
// thẳng file này (KHÔNG qua grading.ts vì grading.ts kéo theo studentReport.js → supabase.js). Test: tests/teacherGrading.test.js.
import type { GradingSubmission } from '../../teacher-new/data/mockData'

// Dữ liệu mẫu chưa có ID thì lọc theo tên như cũ
export const examKeyOf = (q: GradingSubmission) => q.examId || q.examTitle
export const classKeyOf = (q: GradingSubmission) => q.classId || q.className

/** Lựa chọn lọc theo khóa (thứ tự xuất hiện); hai mục trùng nhãn thì thêm hậu tố ngắn từ ID để phân biệt */
export function filterOptions(queue: GradingSubmission[], keyOf: (q: GradingSubmission) => string,
  labelOf: (q: GradingSubmission) => string): { value: string; label: string }[] {
  const seen = new Map<string, string>()
  for (const q of queue) if (!seen.has(keyOf(q))) seen.set(keyOf(q), labelOf(q))
  const count = new Map<string, number>()
  for (const label of seen.values()) count.set(label, (count.get(label) || 0) + 1)
  return [...seen].map(([value, label]) => ({ value, label: (count.get(label) || 0) > 1 ? `${label} · #${value.slice(-4)}` : label }))
}
