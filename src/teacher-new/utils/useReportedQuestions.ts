import { useCallback, useRef, useState } from 'react'
import { type TeacherData, type QuestionEdit, type ReportedQuestion, type ReportStatus } from '../../lib/teacherData'

/** Không tự tải: khung app gọi reload đúng lượt (utils/loadOrder.ts). loading = chưa có hoặc đang đọc. */
export function useReportedQuestions(source: TeacherData) {
  const [data, setData] = useState<ReportedQuestion[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const request = useRef(0)
  const reload = useCallback(async (saved = false) => {
    const version = ++request.current
    setLoading(true); setError('')
    try {
      const rows = await source.reportedQuestions()
      if (version === request.current) setData(rows)
    } catch (e) {
      if (version === request.current) setError((saved ? 'Đã lưu thành công, nhưng chưa tải lại được danh sách. ' : 'Chưa tải lại được Báo lỗi đề. ') + (e instanceof Error ? e.message : 'Hãy thử lại.'))
    } finally { if (version === request.current) setLoading(false) }
  }, [source])
  async function save(original: ReportedQuestion, edit: QuestionEdit) {
    await source.saveReportedQuestion(original, edit)
    await reload(true)
  }
  async function resolve(ids: string[], status: ReportStatus) {
    if (status === 'open') await source.reopenReports(ids)
    else await source.resolveReports(ids, status)
    await reload(true)
  }
  return { data, loading, error, reload, save, resolve }
}
export type ReportsState = ReturnType<typeof useReportedQuestions>
