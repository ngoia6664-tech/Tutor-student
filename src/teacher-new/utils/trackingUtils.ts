export const NO_DUE_DATE_LABEL = 'Không đặt hạn'

/** Trả về nhãn hạn nộp cho hộp "Ai chưa nộp": hạn trống hiện "Không đặt hạn". */
export function formatTrackingDueDate(dueDate: string | null | undefined): string {
  const clean = dueDate?.trim()
  if (!clean || clean === '—') return NO_DUE_DATE_LABEL
  return clean
}

/** Đổi chuỗi ngày (dd/mm/yyyy hoặc yyyy-mm-dd) sang khóa yyyy-mm-dd theo ngày địa phương. */
export function parseLocalDateKey(dateStr: string | null | undefined): string | null {
  const clean = dateStr?.trim()
  if (!clean) return null

  const vn = clean.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (vn) {
    const day = Number(vn[1])
    const month = Number(vn[2])
    const year = Number(vn[3])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    }
    return null
  }

  const iso = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return clean

  return null
}

/** Lấy khóa ngày địa phương yyyy-mm-dd của thiết bị từ timestamp nộp bài. */
export function toLocalDateKey(timestamp: string | null | undefined): string | null {
  const clean = timestamp?.trim()
  if (!clean) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean
  const d = new Date(clean)
  if (Number.isNaN(d.getTime())) return null
  return `${String(d.getFullYear()).padStart(4, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** So sánh ngày nộp theo giờ địa phương với hạn nộp: hết 23:59 ngày hạn vẫn đúng hạn, sang ngày sau là trễ. */
export function isSubmittedLate(
  submittedAt: string | null | undefined,
  dueDate: string | null | undefined,
): boolean {
  const dueKey = parseLocalDateKey(dueDate)
  if (!dueKey) return false
  const subKey = toLocalDateKey(submittedAt)
  if (!subKey) return false
  return subKey > dueKey
}
