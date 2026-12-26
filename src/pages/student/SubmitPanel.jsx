import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase, unwrap, SUBMISSION_BUCKET } from '../../lib/supabase.js'
import { submitForAttempt } from '../../lib/submissions.js'
import { errMsg } from '../../lib/errors.js'
import { isMissingSubmissionImages } from '../../lib/examApi.js'
import { hasCurrentAnswerContent } from '../../lib/exam.js'
import { compressImage } from '../../lib/files.js'
import ErrorBox from '../../components/ErrorBox.jsx'
import { isAnswered } from '../../components/ExerciseBody.jsx'
import Icon from '../../components/Icon.jsx'
import { askConfirm } from '../../lib/dialog.js'
import { economyChanged } from '../../lib/pandaShop.js'
import { MAX_RETRIES } from '../../lib/retries.js'

const MAX_IMAGES = 15
const SUBMIT_CONNECTION_NOTICE = 'Chưa xác nhận được bài đã tới máy chủ. Đừng đóng trang; khi có mạng hãy bấm Nộp lại. Chỉ coi là đã nộp khi thấy “Đã nộp lúc…”.'

function extFor(type) {
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/heic' || type === 'image/heif') return 'heic'
  return 'jpg'
}

// Ảnh bài làm (không bắt buộc) + nút Nộp bài
// labels: nhãn câu để nhắc câu chưa làm (đề thi: "I.3", "II.1"...)
// autoSubmit: đề tính giờ đã hết giờ → thử nộp đúng một lần, không hỏi lại (không nộp được thì học sinh bấm nút)
// draftPending: đang hỏi học sinh chọn bản nháp → chặn nộp (onShowDraft: cuộn tới hộp chọn).
// readOnly: bài đang mở ở tab khác → chặn nộp (onTakeOver: "Dùng ở tab này").
// sendDraft(shown, send): phiên nháp so bài chụp lúc bấm với bài đang hiện rồi gọi send(phiên bản nháp); ném lỗi = không nộp.
// onBusy(true/false): trang khóa ô trả lời suốt lúc tải ảnh và gửi, để bài gửi đi đúng là bài đang hiện.
// retry: đang làm lại bài đã nộp → không đính kèm ảnh, nộp qua submit_retry; onSubmitted nhận kết quả trả về
export default function SubmitPanel({ assignmentId, studentId, attempt, exercises, answers, labels, onSubmitted, sendDraft, autoSubmit = false, verifyingDeadline = false, draftPending = false, readOnly = false, lockPending = false, onBusy = null, onShowDraft = null, onTakeOver = null, takeOverBusy = false, onReload = null, startGated = false, retry = false, commonExam = false, slot = null }) {
  const [items, setItems] = useState([]) // [{ file, url }]
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState(null)
  const cameraRef = useRef(null)
  const galleryRef = useRef(null)
  const reloadBtnRef = useRef(null)
  const itemsRef = useRef(items)
  itemsRef.current = items
  // Ảnh đã tải lên ở lần bấm trước (lần đó dừng vì nháp hoặc mạng): file → promise đường dẫn; không tải lại, kẻo giáo viên thấy ảnh trùng
  const uploaded = useRef(new Map())
  // Chỉ dọn các ảnh em đã bỏ, theo đúng đường dẫn của lần tải này.
  const dropped = useRef([])
  const batch = useRef(null)

  // Giải phóng bộ nhớ ảnh xem trước khi rời trang
  useEffect(() => () => itemsRef.current.forEach((it) => URL.revokeObjectURL(it.url)), [])

  // Ảnh chỉ nằm trong bộ nhớ trang: đóng / tải lại là mất, nên để trình duyệt hỏi lại
  const hasPhotos = items.length > 0
  useEffect(() => {
    if (!hasPhotos || typeof window === 'undefined') return
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [hasPhotos])

  // Hết giờ: tự nộp đúng một lần. Khi đang bị chặn bởi readOnly / lockPending (chưa gửi yêu cầu nào) thì giữ chờ,
  // chỉ đánh dấu autoDone khi thật sự bắt đầu gửi (Codex 10A Cao #5). Riêng draftPending: giữ quy ước DRAFT-REDESIGN
  // (học sinh chọn xong bản nháp sẽ tự bấm "Nộp bài"). Nhánh này còn chờ quyết định ở EXAM-UI-5.
  const submitRef = useRef(null)
  const autoDone = useRef(false)
  const draftPendingAtDeadline = useRef(false)
  const submitting = useRef(false)
  const blockedRef = useRef(false)
  blockedRef.current = draftPending || readOnly || lockPending
  useEffect(() => {
    if (verifyingDeadline) {
      if (draftPending) draftPendingAtDeadline.current = true
      return
    }
    if (!autoSubmit) {
      draftPendingAtDeadline.current = false
      return
    }
    if (autoDone.current) return
    if (draftPending || draftPendingAtDeadline.current) {
      autoDone.current = true
      return
    }
    if (readOnly || lockPending) return
    submitRef.current?.(true)
  }, [autoSubmit, verifyingDeadline, draftPending, readOnly, lockPending])

  const unanswered = exercises.filter((ex) => !isAnswered(ex, answers[ex.id]))
  const hasEssay = exercises.some((ex) => ex.kind === 'essay')
  // Lỗi nộp đè (bài đã nộp ở tab / thiết bị khác): hiện nút "Tải lại trang" và đưa focus bàn phím vào nút
  const showReload = typeof error === 'string' && error.includes('đã được nộp ở nơi khác')
  const showSubmitRetry = error === SUBMIT_CONNECTION_NOTICE
  useEffect(() => {
    if (showReload) reloadBtnRef.current?.focus?.()
  }, [showReload])

  function addFiles(fileList) {
    setError(null)
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/') || f.type === '')
    if (!files.length) return
    const room = MAX_IMAGES - itemsRef.current.length
    if (files.length > room) setError(`Tối đa ${MAX_IMAGES} ảnh cho một bài.`)
    const added = files.slice(0, Math.max(0, room)).map((file) => ({ file, url: URL.createObjectURL(file) }))
    setItems((prev) => [...prev, ...added])
  }

  function removeAt(index) {
    const { file, url } = items[index]
    URL.revokeObjectURL(url)
    if (uploaded.current.has(file)) dropped.current.push(uploaded.current.get(file))
    uploaded.current.delete(file)
    setItems((prev) => prev.filter((_, i) => i !== index))
  }

  async function submit(force = false) {
    if (submitting.current || blockedRef.current) return
    // Câu tự luận chưa gõ nhưng có ảnh thì coi như đã làm
    const missing = unanswered.filter((ex) => !(ex.kind === 'essay' && items.length))
    if (!force) {
      const common = commonExam && !retry
      const isBlank = common
        ? !items.length && !exercises.some((ex) => hasCurrentAnswerContent(ex, answers[ex.id]))
        : exercises.length > 0 && missing.length === exercises.length
      const ok = await askConfirm(
        isBlank
          ? {
              title: 'Em chưa trả lời câu nào',
              say: common ? undefined : retry
                ? `Bài đang trống hoàn toàn. Nộp bây giờ vẫn tính là một lần luyện lại trong ${MAX_RETRIES} lần của bài này.`
                : 'Bài đang trống hoàn toàn. Sau khi nộp, em không sửa được nữa.',
              message: common
                ? 'Bài của em đang trống. Nộp bây giờ em sẽ được 0 điểm. Em chắc chắn nộp?'
                : retry
                  ? 'Điểm chính thức của bài không thay đổi, nhưng em sẽ mất một lần luyện lại.'
                  : 'Hãy bấm "Làm tiếp" để hoàn thành bài trước khi nộp.',
              emoji: '⚠️',
              confirmText: 'Vẫn nộp bài trắng',
              cancelText: 'Làm tiếp',
              danger: true,
            }
          : {
              title: retry ? 'Nộp lần làm lại này?' : 'Nộp bài?',
              say: missing.length
                ? `Ơ, còn ${missing.length} câu chưa làm kìa (câu ${missing.map((ex) => labels?.[ex.id] || exercises.indexOf(ex) + 1).join(', ')}). Bạn vẫn muốn nộp chứ?`
                : 'Bạn đã làm đủ các câu rồi. Kiểm tra lại lần cuối rồi nộp nhé!',
              message: retry
                ? 'Điểm chính thức vẫn giữ theo lần nộp đầu.'
                : common
                  ? 'Sau khi nộp sẽ không sửa được. Đáp án mở sau giờ công bố.'
                  : 'Sau khi nộp sẽ không sửa được, và đáp án sẽ hiện ra.',
              scene: 'submit',
              confirmText: 'Nộp bài',
              cancelText: 'Làm tiếp',
            }
      )
      if (!ok) return
    }

    if (submitting.current || blockedRef.current) return
    if (force) autoDone.current = true
    // Bài gửi đi = bài chụp lúc bấm nộp (answers của lần hiển thị này); ô bị khóa tới khi xong
    const shown = answers
    const payload = Object.fromEntries(exercises.filter((ex) => shown[ex.id]).map((ex) => [ex.id, shown[ex.id]]))
    submitting.current = true
    setBusy(true)
    onBusy?.(true)
    setError(null)
    try {
      if (!retry && dropped.current.length) {
        const removed = await Promise.allSettled(dropped.current)
        const paths = removed.flatMap((r) => r.status === 'fulfilled' ? [r.value] : [])
        if (paths.length) {
          try {
            unwrap(await supabase.storage.from(SUBMISSION_BUCKET).remove(paths))
          } catch {
            throw new Error('Chưa bỏ được ảnh em đã tải lên. Kiểm tra mạng rồi bấm "Nộp bài" lại nhé.')
          }
        }
        dropped.current = []
      }
      if (!retry && items.length && !batch.current) batch.current = { folder: `${attempt}-${crypto.randomUUID()}`, next: 0 }
      // 2) Tải ảnh (nếu có) lên Storage, đã thu nhỏ. Nén lần lượt (đỡ tốn RAM điện thoại),
      //    ảnh nén xong là tải lên luôn trong lúc nén ảnh sau. Một ảnh lỗi là không nộp (không nộp thiếu ảnh).
      const jobs = []
      for (let i = 0; !retry && i < items.length; i++) {
        const it = items[i]
        if (!uploaded.current.has(it.file)) {
          setProgress(`Đang tải ảnh ${i + 1}/${items.length}...`)
          const file = await compressImage(it.file)
          const type = file.type || 'image/jpeg'
          const { folder } = batch.current
          const number = String(++batch.current.next).padStart(6, '0')
          const path = `${studentId}/${assignmentId}/${folder}/${number}.${extFor(type)}`
          const job = supabase.storage.from(SUBMISSION_BUCKET).upload(path, file, { contentType: type, upsert: false }).then(unwrap)
            .then(() => path, (cause) => Promise.reject(new Error(`Ảnh ${i + 1} chưa tải lên được nên bài CHƯA được nộp. Kiểm tra mạng rồi bấm "Nộp bài" lại.`, { cause })))
          uploaded.current.set(it.file, job)
          job.catch(() => uploaded.current.delete(it.file)) // lần bấm sau tải lại ảnh này
        }
        jobs.push(uploaded.current.get(it.file)) // giữ promise ngay, kể cả khi ảnh lỗi bị gỡ khỏi Map trước lúc chờ
      }
      await Promise.all(jobs)
      // 3) Gửi câu trả lời kèm phiên bản nháp; máy chủ lưu, chấm trắc nghiệm và đánh dấu đã nộp
      setProgress('Đang nộp bài...')
      const row = await sendDraft(shown, (version) => submitForAttempt(retry ? 'submit_retry' : 'submit_assignment', assignmentId,
        studentId, payload, attempt, () => setProgress('Đang kiểm tra bài đã nộp…'),
        !retry && startGated && !Object.keys(payload).length ? exercises.length : null, version,
        !retry && items.length ? { folder: batch.current.folder, count: items.length } : null))
      // Máy chủ đã xét thưởng điểm cao / mốc số bài (bài chấm máy) → cụm Xu/Sao đọc lại
      if (!retry) economyChanged()
      onSubmitted(row, payload)
    } catch (e) {
      if (isMissingSubmissionImages(e?.cause)) {
        // Máy chủ đã từ chối vì thiếu ảnh; lần bấm sau tải lại ở thư mục mới.
        batch.current = null
        uploaded.current.clear()
      }
      const message = errMsg(e)
      const connectionUnconfirmed = /^(Chưa xác nhận được bài đã nộp|Không kết nối được máy chủ)/.test(message)
        || (e?.cause && errMsg(e.cause).startsWith('Không kết nối được máy chủ'))
      setError(commonExam && connectionUnconfirmed ? SUBMIT_CONNECTION_NOTICE : message)
    } finally {
      submitting.current = false
      setBusy(false)
      onBusy?.(false)
      setProgress('')
    }
  }

  submitRef.current = submit

  // Nút Nộp duy nhất: nằm ở thanh trên / thanh đáy khi trang đưa chỗ (slot); lỗi hiện ở thẻ này nên cuộn tới
  const cardRef = useRef(null)
  useEffect(() => {
    if (error && slot) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [error, slot])
  const button = (
    <button type="button" id="submit-now" className={slot ? 'btn btn-primary btn-moment' : 'btn btn-primary btn-moment btn-block btn-big btn-breathe'} aria-describedby={showSubmitRetry ? 'submit-connection-notice' : undefined} disabled={busy || draftPending || readOnly || lockPending} onClick={() => submit(autoSubmit)}>
      <Icon name="send" />
      {busy ? 'Đang nộp...' : showSubmitRetry ? 'Nộp lại' : 'Nộp bài'}
    </button>
  )

  return (
    <div className="card submit-card" ref={cardRef}>
      <h2>{retry ? 'Nộp lần làm lại' : slot ? 'Ảnh bài làm và nộp bài' : 'Nộp bài'}</h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        {unanswered.length
          ? `Đã trả lời ${exercises.length - unanswered.length}/${exercises.length} câu.`
          : `Đã trả lời đủ ${exercises.length} câu.`}{' '}
        {retry ? 'Lần làm lại không đính kèm ảnh; câu tự luận hãy gõ trực tiếp rồi tự so với đáp án.' : hasEssay ? 'Câu tự luận có thể gõ trực tiếp hoặc chụp ảnh bài làm.' : 'Có thể đính kèm ảnh nháp nếu muốn.'}
      </p>

      {/* capture="environment": mở thẳng camera sau trên điện thoại */}
      <input
        ref={cameraRef}
        className="hidden-input"
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={galleryRef}
        className="hidden-input"
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          addFiles(e.target.files)
          e.target.value = ''
        }}
      />

      {!retry && (
        <div className="row" style={{ marginBottom: '0.75rem' }}>
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => cameraRef.current?.click()}>
            <Icon name="camera" />
            Chụp ảnh
          </button>
          <button type="button" className="btn btn-small" disabled={busy} onClick={() => galleryRef.current?.click()}>
            <Icon name="image" />
            Chọn ảnh
          </button>
          <span className="muted small">Không bắt buộc</span>
        </div>
      )}

      {items.length > 0 && (
        <div className="thumbs" style={{ marginBottom: '0.75rem' }}>
          {items.map((it, i) => (
            <div key={it.url} className="thumb">
              <img src={it.url} alt={`Ảnh ${i + 1}`} />
              {!busy && (
                <button type="button" className="thumb-remove" aria-label={`Bỏ ảnh ${i + 1}`} onClick={() => removeAt(i)}>
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {items.length > 0 && <p className="muted small">Ảnh chưa gửi: rời trang này (kể cả bấm Quay lại) sẽ mất, em phải chọn lại.</p>}

      <ErrorBox message={showSubmitRetry ? null : error}>
        {showReload && (
          <button
            ref={reloadBtnRef}
            type="button"
            className="btn btn-small exam-alert-action"
            onClick={() => (onReload ? onReload() : window.location.reload())}
          >
            <Icon name="refresh" />
            Tải lại trang
          </button>
        )}
      </ErrorBox>
      {progress && <div className="alert alert-info">{progress}</div>}
      {(readOnly || draftPending) && (
        <div className="alert alert-warn" role="status">
          ⚠️ Chưa nộp được: {readOnly ? 'bài này đang mở ở tab khác.' : 'em đang có nhiều bản bài làm khác nhau. Hãy chọn một bản ở đầu trang trước.'}{' '}
          {readOnly ? (
            <button type="button" className="btn btn-small exam-alert-action" disabled={takeOverBusy} onClick={onTakeOver}>
              {takeOverBusy ? 'Đang kiểm tra...' : 'Dùng ở tab này'}
            </button>
          ) : (
            onShowDraft && <button type="button" className="btn btn-small exam-alert-action" onClick={onShowDraft}>Xem bản cần chọn</button>
          )}
        </div>
      )}

      {/* Hết giờ thì bấm là nộp luôn, không hỏi "Làm tiếp" (máy chủ chỉ nhận thêm ít giây) */}
      {showSubmitRetry && <div id="submit-connection-notice" className="alert alert-error" role="alert">{SUBMIT_CONNECTION_NOTICE}</div>}
      {slot ? createPortal(button, slot) : button}
    </div>
  )
}
