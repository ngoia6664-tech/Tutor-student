export type GradeAccess = { canGrade: boolean; assigners: string[] }

export function gradeAccessNote(access: GradeAccess | null | undefined, denied = false): string {
  const names = access?.assigners.join(', ')
  if (denied) return names
    ? `Bài này do ${names} giao nên chỉ ${names} hoặc admin chấm.`
    : 'Bạn không có quyền chấm bài này. Hãy liên hệ người phụ trách hoặc quản trị viên.'
  return names ? `Do ${names} chấm` : 'Chỉ đọc · do người phụ trách chấm'
}
