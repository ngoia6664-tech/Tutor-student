import type { UnassignEntry, UnassignKind, UnassignPreview, UnassignResult } from '../../lib/teacherData/unassigning'

const workReasons = ['đang làm', 'đã nộp', 'đã chấm']

export function unassignSummary(kind: UnassignKind, result: UnassignResult) {
  const revoked = `Đã thu hồi ${kind === 'course' ? 'quyền vào khóa' : 'bài'} của ${result.revokedCount} em.`
  if (kind === 'course') return `${revoked} Còn ${result.keptAssignments} lượt bài tập và ${result.retained.length} em có nội dung hoặc quyền vào khóa được giữ lại.`
  return `${revoked} Giữ lại bài của ${result.retained.length} em.`
}

export default function UnassignLibrarySummary({ kind, names, preview, result }: {
  kind: UnassignKind
  names: Map<string, string>
  preview: UnassignPreview
  result?: UnassignResult
}) {
  const entries: UnassignEntry[] = result?.retained ?? preview.entries
  const worked = preview.entries.filter((entry) => entry.reasons.some((reason) => workReasons.includes(reason))).length
  const maybeRevoked = preview.entries.filter((entry) => entry.mayRevoke).length
  const studentName = (id: string) => names.get(id) || '(chưa đặt tên)'

  return (
    <>
      {result ? (
        <div role="status">
          <p><strong>{unassignSummary(kind, result)}</strong></p>
          {result.startedSincePreview.map((id) => <p key={id}>{studentName(id)} vừa bắt đầu làm nên bài được giữ lại.</p>)}
        </div>
      ) : (
        <>
          <p>{kind === 'course'
            ? `Có thể thu hồi quyền vào khóa của tối đa ${maybeRevoked} em. Bài đã làm trong khóa vẫn giữ.`
            : `Có thể thu hồi bài của tối đa ${maybeRevoked} em chưa thấy bắt đầu. Có thể vẫn có bản nháp; chỉ xác nhận số thu hồi sau khi lưu.`}</p>
          {worked > 0 && <p><strong>{worked} em đang làm, đã nộp hoặc đã chấm:</strong> bài làm, bài nộp và điểm được giữ nguyên.</p>}
          <p>Bỏ giao không xóa học liệu khỏi kho.</p>
        </>
      )}
      {entries.length > 0 && (
        <ul className="unassign-students" aria-label={result ? 'Học sinh có bài hoặc quyền truy cập được giữ' : 'Học sinh được chọn bỏ giao'}>
          {entries.map((entry) => (
            <li key={entry.studentId}>
              <strong>{studentName(entry.studentId)}</strong>{entry.reasons.length > 0 && ` · ${entry.reasons.join('; ')}`}
              {entry.guarded && ' · Không gửi yêu cầu thu hồi cho em này.'}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
