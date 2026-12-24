import { useRef, type MutableRefObject } from 'react'
import type { LibraryExercise, TeacherData } from '../../lib/teacherData'
import { useDataMode } from './DataMode'
import ReportEditDialog from './ReportEditDialog'
import type { ReportsLeaveGuard } from '../pages/ReportsPage'

/** "Sửa lỗi câu này" (trang xem đề và trình soạn khi đề khóa): hộp sửa của Báo lỗi đề, lưu bằng fixQuestion. */
export default function FixQuestionDialog({ source, assignmentId, title, isExam, no, exercise, workedCount, leaveGuardRef, onSaved, onClose }: {
  source: Pick<TeacherData, 'fixQuestion'>
  assignmentId: string
  title: string
  isExam: boolean
  no: string
  /** Câu lấy từ libraryDetail, chưa sửa */
  exercise: LibraryExercise
  workedCount: number
  leaveGuardRef?: ReportsLeaveGuard
  onSaved: (message: string, exerciseId: string) => void
  onClose: () => void
}) {
  const { real } = useDataMode()
  const ownGuard: MutableRefObject<((proceed: () => void) => void) | null> = useRef(null)
  return <ReportEditDialog real={real} onClose={onClose} leaveGuardRef={leaveGuardRef ?? ownGuard}
    item={{ assignmentId, assignmentTitle: title, isExam, subject: null, grade: null, questionNo: no, exercise, canEdit: true, lockReason: null, submittedCount: workedCount, reports: [] }}
    text={{
      title: `Sửa lỗi câu ${no}`,
      note: real ? 'Lưu là đổi nội dung câu này; điểm tổng giữ nguyên.' : 'Bản thử: lưu trong phiên này.',
      regrade: `${workedCount} em đã làm. Câu này sẽ được chấm lại, điểm tổng đã lưu không tự đổi; hãy xem lại ở Chấm bài.`,
    }}
    onSave={async (item, edit) => {
      const { affectedCount } = await source.fixQuestion(assignmentId, item.exercise, edit)
      return affectedCount
        ? `${affectedCount} em đổi kết quả câu này. Điểm tổng không tự đổi, hãy xem lại ở Chấm bài.`
        : 'Đã lưu, không em nào đổi kết quả.'
    }}
    onToast={(message) => onSaved(message, exercise.id)} />
}
