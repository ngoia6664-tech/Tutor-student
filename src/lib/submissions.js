import { supabase, unwrap, SUBMISSION_BUCKET } from './supabase.js'
import { sameAnswers, verifyActiveStudent } from './drafts.js'
import { examErrorMessage, isMissingSubmissionImages, myExamStatus } from './examApi.js'

function throwSubmitError(error) {
  if (error.code === 'PGRST202') throw new Error('Máy chủ chưa cập nhật cách nộp bài mới nên bài CHƯA được nộp. Bài làm vẫn ở đây. Em tải lại trang sau ít phút hoặc báo thầy cô.')
  if (error.code === 'P5003') throw error // nháp máy chủ đã đổi: phiên nháp đọc lại cho học sinh xem
  throw new Error(examErrorMessage(error), { cause: error })
}

// Nộp qua chữ ký có phiên bản nháp (draftVersion = updated_at dòng nháp mà bài dựa vào, null = chưa có dòng); máy chủ chưa có
// chữ ký này thì báo lỗi, không rơi về chữ ký cũ. Lỗi phản hồi có thể xảy ra sau khi DB đã commit: tra lại đúng lượt và nội dung.
export async function submitForAttempt(rpc, assignmentId, studentId, answers, attempt, onChecking, questionCount = null, draftVersion = null, images = null) {
  async function send() {
    const activeId = await verifyActiveStudent(studentId)
    if (!activeId) throw new Error(examErrorMessage({ code: 'P5037' }))
    const args = { p_assignment_id: assignmentId, p_answers: answers, p_attempt_no: attempt, p_draft_updated_at: draftVersion, p_student_id: activeId }
    return supabase.rpc(rpc, rpc === 'submit_retry' ? args : {
      ...args, p_question_count: questionCount, p_image_folder: images?.folder ?? null, p_image_count: images?.count ?? null,
    }).then((r) => r, (error) => ({ error }))
  }
  let result = await send()
  if (isMissingSubmissionImages(result.error)) result = await send()
  if (['PGRST202', 'P5003', 'P5010', 'P5011', 'P5012', 'P5014', 'P5036', 'P5037'].includes(result.error?.code)) {
    throwSubmitError(result.error)
  }
  try {
    return unwrap(result)
  } catch (error) {
    onChecking()
    let receipt
    let hiddenRecipient = false
    try {
      if (rpc === 'submit_retry') {
        const row = unwrap(await supabase.from('assignment_retries').select('*')
          .eq('assignment_id', assignmentId).eq('student_id', studentId).eq('attempt_no', attempt).maybeSingle())
        if (row) receipt = { row, answers: Object.fromEntries(Object.entries(row.answers).map(([id, entry]) => [id, entry.answer])) }
      } else {
        const rec = unwrap(await supabase.from('assignment_recipients').select('status, attempt_no, submitted_at, submission_path')
          .eq('assignment_id', assignmentId).eq('student_id', studentId).maybeSingle())
        hiddenRecipient = !rec
        if (rec?.submitted_at && rec.status !== 'todo' && rec.attempt_no === attempt) {
          let rows = unwrap(await supabase.from('submission_answers').select('exercise_id, answer')
            .eq('assignment_id', assignmentId).eq('student_id', studentId))
          if (!rows?.length) {
            const rpcRows = await supabase.rpc('my_submission_answers', { p_assignment_id: assignmentId }).then((r) => (r?.error ? [] : r?.data || []), () => [])
            if (rpcRows.length) rows = rpcRows
          }
          receipt = { row: null, answers: Object.fromEntries(rows.map((r) => [r.exercise_id, r.answer])), path: rec.submission_path }
        }
      }
    } catch {
      throw new Error('Chưa xác nhận được bài đã nộp. Bài làm vẫn ở đây. Kiểm tra kết nối rồi thử lại.')
    }
    if (!receipt) {
      if (hiddenRecipient && !images) {
        const status = await myExamStatus(assignmentId).catch(() => null)
        if (status?.common && status.submitted_at && ['submitted', 'blank_submitted'].includes(status.state)) {
          // Có thể vừa tới giờ công bố sau khi đọc dòng bị ẩn. Máy chủ đối chiếu lượt, đáp án và thư mục dưới khóa.
          const replay = await send()
          if (!replay.error) return unwrap(replay)
          if (replay.error.code) throwSubmitError(replay.error)
        }
      }
      throw error
    }
    const base = `${studentId}/${assignmentId}`
    const sameFolder = images
      ? receipt.path === `${base}/${images.folder}`
      : !receipt.path || receipt.path === base || receipt.path === `${base}/${attempt}-none`
    if (sameFolder && sameAnswers(receipt.answers, answers)) return receipt.row
    throw new Error('Bài này đã được nộp ở nơi khác (tab hoặc thiết bị khác). Em tải lại trang để xem kết quả.')
  }
}

// Lấy ảnh từ submission_path, gồm cả thư mục ảnh cũ lẫn thư mục riêng của lượt nộp.
// và tạo link tạm (1 giờ) vì bucket là riêng tư.
export async function loadSubmissionImages(folder) {
  if (!folder) return []
  const files = unwrap(
    await supabase.storage.from(SUBMISSION_BUCKET).list(folder, {
      limit: 100,
      sortBy: { column: 'name', order: 'asc' },
    })
  )
  const real = (files || []).filter((f) => f.id) // bỏ các mục là thư mục con
  if (!real.length) return []
  const paths = real.map((f) => `${folder}/${f.name}`)
  const signed = unwrap(await supabase.storage.from(SUBMISSION_BUCKET).createSignedUrls(paths, 3600))
  return signed.filter((s) => s.signedUrl).map((s) => ({ path: s.path, url: s.signedUrl }))
}

// Sự kiện báo bài nộp vừa đổi trạng thái (chấm xong / cho nộp lại / xóa bài tập / bỏ người nhận): chuông + cột phải giáo viên tải lại
export const SUBMISSIONS_CHANGED = 'submissions-changed'
