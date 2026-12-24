export type UnassignKind = 'assignment' | 'course'

export interface UnassignSelection {
  kind: UnassignKind
  id: string
  studentIds: string[]
}

export interface UnassignRow {
  materialId: string
  sourceId: string
  studentId: string
  assignedBy: string[]
  fromCourse?: boolean
  status?: string
  startedAt?: string | null
  submittedAt?: string | null
  hasEvidence?: boolean
}

export interface UnassignEntry {
  studentId: string
  reasons: string[]
  guarded: boolean
}

export interface UnassignPreview {
  entries: (UnassignEntry & { mayRevoke: boolean; unstartedSources: string[] })[]
}

export interface UnassignResult {
  revokedCount: number
  retained: UnassignEntry[]
  startedSincePreview: string[]
  keptAssignments: number
}

function visibleWork(row: UnassignRow) {
  if (row.status === 'checked') return 'đã chấm'
  if (row.status === 'done' || row.submittedAt) return 'đã nộp'
  if ((row.status && row.status !== 'todo') || row.startedAt) return 'đang làm'
  return null
}

function needsGuard(row: UnassignRow) {
  return !!row.hasEvidence && !visibleWork(row)
}

function reasonsFor(row: UnassignRow, teacherId: string) {
  const reasons: string[] = []
  const work = visibleWork(row)
  if (work) reasons.push(work)
  if (needsGuard(row)) reasons.push('có dấu vết bài làm cần giữ để kiểm tra')
  if (row.assignedBy.some((id) => id !== teacherId)) reasons.push('giáo viên khác cùng giao')
  if (row.fromCourse) reasons.push('bài từ khóa')
  return reasons
}

interface UnassignSnapshot {
  recipients: UnassignRow[]
  assignments: UnassignRow[]
}

export function previewUnassign(selection: UnassignSelection, teacherId: string, snapshot: UnassignSnapshot): UnassignPreview {
  return { entries: selection.studentIds.map((studentId) => {
    const recipient = snapshot.recipients.find((row) => row.studentId === studentId && row.materialId === selection.id
      && !row.fromCourse && row.assignedBy.includes(teacherId))
    if (!recipient) throw new Error('Danh sách đã thay đổi. Mở lại hộp thoại để kiểm tra phần bạn đã giao.')
    const children = snapshot.assignments.filter((row) => row.studentId === studentId)
    const guarded = needsGuard(recipient) || children.some((row) => row.fromCourse && needsGuard(row))
    const reasons = [recipient, ...children].flatMap((row) => reasonsFor(row, teacherId))
    if (selection.kind === 'assignment' && !reasons.length) reasons.push('chưa thấy bắt đầu; vẫn có thể có nháp')
    const mayRevoke = !guarded && !visibleWork(recipient) && !recipient.assignedBy.some((id) => id !== teacherId)
    const unstartedSources = [recipient, ...children].filter((row) => !visibleWork(row)).map((row) => row.sourceId)
    return { studentId, reasons: [...new Set(reasons)], guarded, mayRevoke, unstartedSources }
  }) }
}

function confirmedUnassign(kind: UnassignKind, teacherId: string, preview: UnassignPreview,
  after: UnassignSnapshot, guardedIds: string[]): UnassignResult {
  const result: UnassignResult = { revokedCount: 0, retained: [], startedSincePreview: [], keptAssignments: 0 }
  for (const entry of preview.entries) {
    const { studentId } = entry
    const remaining = after.recipients.find((row) => row.studentId === studentId)
    const children = after.assignments.filter((row) => row.studentId === studentId)
    result.keptAssignments += children.length
    const guarded = guardedIds.includes(studentId)
    if (!remaining) result.revokedCount++
    if (remaining || children.length) {
      const reasons = [ ...(remaining ? [remaining] : []), ...children ].flatMap((row) => reasonsFor(row, teacherId))
      if (children.length) reasons.push(`${children.length} bài trong khóa còn giữ`)
      if (remaining?.assignedBy.includes(teacherId) && !guarded) reasons.push('phần bạn giao vẫn còn; hãy kiểm tra lại')
      if (!reasons.length) reasons.push(kind === 'assignment' ? 'có thể có nháp hoặc câu trả lời' : 'vẫn còn quyền vào khóa')
      result.retained.push({ studentId, reasons: [...new Set(reasons)], guarded })
    }
    if ([...(remaining ? [remaining] : []), ...children].some((row) => visibleWork(row)
      && entry.unstartedSources.includes(row.sourceId))) {
      result.startedSincePreview.push(studentId)
    }
  }
  return result
}

export async function runUnassign(selection: UnassignSelection, teacherId: string, preview: UnassignPreview,
  read: () => Promise<UnassignSnapshot>, remove: (rows: { student_id: string }[]) => Promise<unknown>): Promise<UnassignResult> {
  if (selection.studentIds.length !== preview.entries.length || selection.studentIds.some((id) => !preview.entries.some((entry) => entry.studentId === id))) {
    throw new Error('Lựa chọn đã thay đổi. Hãy xem lại cảnh báo trước khi bỏ giao.')
  }
  const before = await read()
  const current = previewUnassign(selection, teacherId, before)
  const guarded = current.entries.filter((entry) => entry.guarded).map((entry) => entry.studentId)
  const eligible = current.entries.filter((entry) => !entry.guarded)
  if (eligible.length) await remove(eligible.map((entry) => ({ student_id: entry.studentId })))
  let after = before
  if (eligible.length) {
    try {
      after = await read()
    } catch {
      throw new Error('Đã gửi yêu cầu nhưng chưa xác nhận được kết quả. Hãy đóng và mở lại hộp thoại để kiểm tra trước khi thử lại.')
    }
  }
  return confirmedUnassign(selection.kind, teacherId, preview, after, guarded)
}
