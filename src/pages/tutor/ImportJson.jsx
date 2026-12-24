// @ts-nocheck — nợ kiểu: xóa dòng này rồi chạy npm run typecheck để sửa
import { memo, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { canEditOwned, chapterGroupLabel, chapterUrl, fetchChapters, findChapter, UNSORTED } from '../../lib/chapters.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { markRecent } from '../../lib/recentChapters.js'
import ChapterSelect from '../../components/ChapterSelect.jsx'
import { LessonBody, LessonHead } from '../../components/LessonView.jsx'
import { errMsg } from '../../lib/errors.js'
import { askConfirm } from '../../lib/dialog.js'
import { parseImport, SAMPLE_ASSIGNMENT, SAMPLE_LESSON } from '../../lib/importJson.js'
import { SAMPLE_TUTOR_LESSON } from '../../lib/importTutorLesson.js'
import { formatDate, TYPE_LABEL } from '../../lib/format.js'
import { findExistingAssignment, retireSourceKey, saveSourceKeys, toExercisePayload } from '../../lib/assignments.js'
import { missingExamFallback } from '../../lib/examApi.js'
import { LIBRARY_IMPORT_SAVE, LIBRARY_IMPORT_SHOW, LIBRARY_IMPORT_STATUS, libraryImportSaved } from '../../lib/libraryEditorFrame'
import { planSync } from '../../lib/syncByKey.js'
import ExerciseBody, { KIND_LABEL } from '../../components/ExerciseBody.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Markdown from '../../components/Markdown.jsx'
import VideoEmbed from '../../components/VideoEmbed.jsx'
import StudentPicker from '../../components/StudentPicker.jsx'
import Icon from '../../components/Icon.jsx'
import { ExamTimer } from '../../components/ExamParts.jsx'
import { EXAM_MINUTES, hasCustomMaxScores } from '../../lib/exam.js'
import LessonSelect from '../../components/LessonSelect.jsx'
import ListLink from '../../components/ListLink.jsx'

// Chủ đề liên kết lần dán trước (lưu trên máy này)
const LAST_CHAPTER_KEY = 'import.lastChapterId'
function readLastChapter() {
  try {
    return localStorage.getItem(LAST_CHAPTER_KEY)
  } catch {
    return null
  }
}
function writeLastChapter(id) {
  try {
    localStorage.setItem(LAST_CHAPTER_KEY, id)
  } catch {
    /* trình duyệt chặn lưu: bỏ qua */
  }
}

// Số phút làm bài gửi lên máy chủ: chỉ đề thi có bật tính giờ (số phút sai thì dùng 50)
function timeLimitOf(o) {
  if (!o?.is_exam || !o.timed) return null
  const n = parseInt(o.time_limit, 10)
  return n >= 1 && n <= 600 ? n : EXAM_MINUTES
}

const normTitle = (s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ')
// Sắp tên file theo số tự nhiên: dang2 đứng trước dang10
const byName = (a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true })
// Khóa chủ đề của một file, để nhận ra các file cùng chủ đề trong một lần nhập
function chapterKey(s) {
  if (!s.chapterChoice) return ''
  return s.chapterChoice === 'new' ? `new:${normTitle(s.result?.chapter?.course)}|${normTitle(s.result?.chapter?.title)}` : s.chapterChoice
}
const lessonDraftOf = (s) => s?.result?.drafts.find((d) => d.kind === 'lesson')

function scrollToNode(node) {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  node?.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}

// Tóm tắt sau lượt lưu: chỉ báo "tất cả" khi không còn file hỏng, phần chưa tích hay phần bỏ qua
function saveSummaryText(savedCount, skippedCount, uncheckedCount, failedCount) {
  if (failedCount === 0 && skippedCount === 0 && uncheckedCount === 0) return 'Đã lưu xong tất cả các phần!'
  const partReasons = []
  if (skippedCount > 0) partReasons.push(`${skippedCount} phần đã bỏ qua vì đề đã khóa`)
  if (uncheckedCount > 0) partReasons.push(`${uncheckedCount} phần chưa tích chọn`)
  const left = []
  if (partReasons.length === 1) left.push(partReasons[0])
  else if (partReasons.length > 1) left.push(`${skippedCount + uncheckedCount} phần chưa lưu (${partReasons.join(', ')})`)
  if (failedCount > 0) left.push(`${failedCount} file bị lỗi`)
  return `Đã lưu ${savedCount} phần. Còn ${left.join(' và ')}.`
}

// Dán JSON hoặc chọn một / nhiều file .json → kiểm tra → xem trước → chọn học sinh → lưu. Mở từ Kho mới: chỉ lưu vào Kho, không giao.
// Mỗi file (hoặc một lần dán) là một "nguồn": có chủ đề + bài giảng liên kết riêng; mỗi phần trong nguồn có hạn nộp,
// đề thi và danh sách học sinh riêng (mặc định theo danh sách chung).
export default function ImportJson() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const embedded = useOutletContext() === true // mở trong khung của Kho mới
  const fileRef = useRef(null)
  const previewRef = useRef(null)
  const nextId = useRef(0)
  const [text, setText] = useState('')
  const [batch, setBatch] = useState(false) // đang nhập nhiều file cùng lúc
  const [includeNotes, setIncludeNotes] = useState(true)
  const [touched, setTouched] = useState([]) // id các chủ đề vừa lưu vào (UNSORTED = chưa xếp chủ đề), để link thẳng tới đó
  const [sources, setSources] = useState([]) // [{ id, name, text, result, error, chapterChoice, fromLast, linkLessonId }]
  const [opts, setOpts] = useState({}) // "idNguồn-sốPhần" → { include, due_date, is_exam, timed, time_limit, studentIds (null = danh sách chung) }
  const [studentIds, setStudentIds] = useState([])
  const [saved, setSaved] = useState({}) // khóa phần → id đã lưu (để thử lại không bị lưu trùng)
  const [scoreReset, setScoreReset] = useState({}) // khóa phần → true khi máy chủ đã đưa mức điểm về chia đều sau khi lưu
  const [scrollPreviewTick, setScrollPreviewTick] = useState(0)
  const [saving, setSaving] = useState(false)
  const [runKeys, setRunKeys] = useState([]) // các phần của lượt lưu gần nhất (để đếm số đã xong)
  const [failedKeys, setFailedKeys] = useState([]) // phần đang ghi dở khi lượt lưu gần nhất lỗi
  const busy = useRef(false)
  const [error, setError] = useState(null)
  const [saveError, setSaveError] = useState(null)
  const [allChapter, setAllChapter] = useState('')
  const [allDue, setAllDue] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  // Danh sách bài giảng, bài tập (để báo trùng tên) + chủ đề có sẵn (tải lại sau mỗi lần lưu để chủ đề mới xuất hiện)
  const lists = useAsync(async () => {
    const [lessons, chapters, assignments] = await Promise.all([
      supabase.from('lessons').select('id, title, chapter_id, owner_id').is('superseded_at', null).order('created_at', { ascending: false }).then(unwrap),
      fetchChapters(),
      supabase.from('assignments').select('id, title, source_key, owner_id').is('superseded_at', null).then(unwrap),
    ])
    // Báo trùng / cập nhật tại chỗ chỉ xét bài trong kho mình (bài Kho chung / kho khác không sửa được); gắn bài giảng thì được chọn cả Kho chung
    const own = (/** @type {any[]} */ rows) => rows.filter((x) => canEditOwned(x, profile))
    return { lessons, ownLessons: own(lessons), chapters, assignments: own(assignments) }
  }, [reloadKey])
  const lessonsList = { ...lists, data: lists.data?.lessons }
  // Chỉ chủ đề trong kho mình: bài nhập không xếp được vào chủ đề Kho chung (CSDL chặn); tên trùng chủ đề chung → ensure_chapter tạo chủ đề riêng
  const chapters = (lists.data?.chapters || []).filter((c) => canEditOwned(c, profile))
  const existingTitles = new Set([...(lists.data?.ownLessons || []), ...(lists.data?.assignments || [])].map((x) => normTitle(x.title)))

  function reset(newText) {
    setText(newText)
    setBatch(false)
    setSources([])
    setError(null)
    setSaveError(null)
    setSaved({})
    setScoreReset({})
  }

  // Đọc một nguồn + chọn sẵn chủ đề: trùng tên thì dùng; không thì lấy chủ đề đã liên kết lần trước; không có nữa mới đề xuất tạo mới
  function prepare(src, withNotes) {
    const s = { id: src.id, name: src.name, text: src.text, result: null, error: null, chapterChoice: '', fromLast: false, linkLessonId: '' }
    try {
      s.result = parseImport(s.text, { includeNotes: withNotes })
    } catch (e) {
      s.error = e.message
      return s
    }
    // Có "course": CSDL tự tìm / tạo chủ đề trong khóa đó (ensure_chapter), nên luôn chọn "tạo mới"
    if (s.result.chapter?.course && s.result.chapter.title) {
      s.chapterChoice = 'new'
      return s
    }
    const match = s.result.chapter ? findChapter(chapters, s.result.chapter) : null
    const last = chapters.find((c) => c.id === readLastChapter())
    const choiceId = match?.id || last?.id || null
    s.chapterChoice = choiceId || (s.result.chapter?.title ? 'new' : '')
    s.fromLast = !match && !!last
    return s
  }

  // File chỉ có bài tập: gợi ý bài giảng cùng chủ đề trong lần nhập này, rồi tới bài giảng có sẵn (ưu tiên cùng "Dạng")
  function suggestLesson(s, all) {
    const drafts = s.result?.drafts || []
    if (!drafts.some((d) => d.kind === 'assignment') || drafts.some((d) => d.kind === 'lesson')) return ''
    const dang = s.result.dang
    const sameDang = (title) => dang != null && new RegExp(`Dạng\\s*${dang}(?!\\d)`, 'i').test(title)
    const key = chapterKey(s)
    if (!key) return ''
    const inBatch = all.filter((o) => o.id !== s.id && lessonDraftOf(o) && chapterKey(o) === key)
    const pick = inBatch.find((o) => sameDang(lessonDraftOf(o).title)) || inBatch[0]
    if (pick) return `batch:${pick.id}`
    if (s.chapterChoice === 'new') return ''
    const inChapter = (lists.data?.lessons || []).filter((l) => l.chapter_id === s.chapterChoice)
    return (inChapter.find((l) => sameDang(l.title)) || inChapter[0])?.id || ''
  }

  // Bài tập trong file đã có trong app: 'key' = cùng mã nguồn (chắc chắn), 'title' = chỉ trùng tiêu đề (bài cũ chưa có mã)
  const matchKind = (d) => {
    if (d.kind !== 'assignment') return null
    const list = lists.data?.assignments || []
    if (d.source_key && list.some((a) => a.source_key === d.source_key)) return 'key'
    return list.some((a) => normTitle(a.title) === normTitle(d.title)) ? 'title' : null
  }
  // Khớp chắc chắn theo mã nguồn (source_key): khi lưu tại chỗ, máy chủ giữ chủ đề, bài giảng liên kết, hạn nộp, đề thi cũ
  const willUpdate = (d) => matchKind(d) === 'key'
  const sourceWillUpdate = (s) => {
    const drafts = s?.result?.drafts || []
    const unsavedDrafts = drafts.filter((_, i) => !saved[`${s.id}-${i}`])
    return unsavedDrafts.length > 0 && unsavedDrafts.every((d) => willUpdate(d))
  }
  const defaultOpts = (d) => ({
    include: matchKind(d) === 'key' || !existingTitles.has(normTitle(d.title)),
    due_date: d.due_date || '',
    is_exam: !!d.is_exam,
    timed: d.time_limit_minutes !== null,
    time_limit: String(d.time_limit_minutes || EXAM_MINUTES),
    studentIds: null,
  })
  const optsOf = (s) => Object.fromEntries((s.result?.drafts || []).map((d, i) => [`${s.id}-${i}`, defaultOpts(d)]))

  function load(list) {
    list.forEach((s) => (s.linkLessonId = suggestLesson(s, list)))
    setSources(list)
    setOpts(Object.assign({}, ...list.map(optsOf)))
    setSaved({})
    setScoreReset({})
    setError(null)
    setSaveError(null)
    setFailedKeys([])
  }

  function check(withNotes = includeNotes, { scroll = false } = {}) {
    const s = prepare({ id: nextId.current++, name: null, text }, withNotes)
    if (s.error) {
      setSources([])
      return setError(s.error)
    }
    load([s])
    if (scroll) setScrollPreviewTick((n) => n + 1)
  }

  async function pasteFromClipboard() {
    setError(null)
    try {
      reset(await navigator.clipboard.readText())
    } catch {
      setError('Trình duyệt không cho đọc clipboard. Hãy bấm vào ô bên dưới và dán bằng Ctrl+V (hoặc giữ ngón tay → Dán).')
    }
  }

  // Một file → đưa vào ô dán như cũ; nhiều file → kiểm tra luôn từng file
  async function loadFiles(files) {
    if (!files.length) return
    try {
      const list = await Promise.all(files.map(async (f) => ({ id: nextId.current++, name: f.name, text: await f.text() })))
      if (list.length === 1) return reset(list[0].text)
      list.sort(byName)
      setText('')
      setBatch(true)
      load(list.map((f) => prepare(f, includeNotes)))
    } catch (err) {
      setError(`Không đọc được file: ${errMsg(err)}`)
    }
  }

  function pickFile(e) {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    loadFiles(files)
  }

  function dropFiles(e) {
    e.preventDefault()
    const files = [...(e.dataTransfer?.files || [])].filter((f) => /\.(json|txt)$/i.test(f.name) || /json|text/.test(f.type))
    if (files.length) loadFiles(files)
  }

  const setOpt = (key, k, v) => setOpts((o) => ({ ...o, [key]: { ...o[key], [k]: v } }))
  const setSource = (id, patch) => setSources((list) => list.map((s) => (s.id === id ? { ...s, ...patch } : s)))

  // Sửa JSON của một file lỗi rồi kiểm tra lại riêng file đó
  function recheck(id) {
    const s = prepare(sources.find((x) => x.id === id), includeNotes)
    const all = sources.map((x) => (x.id === id ? s : x))
    s.linkLessonId = suggestLesson(s, all)
    setSources(all)
    setOpts((o) => ({ ...o, ...optsOf(s) }))
  }

  function removeSource(id) {
    setSources((list) =>
      list.filter((s) => s.id !== id).map((s) => (s.linkLessonId === `batch:${id}` ? { ...s, linkLessonId: '' } : s))
    )
  }

  // Đặt cùng một chủ đề cho mọi file, rồi gợi ý lại bài giảng liên kết theo chủ đề mới
  function applyChapterToAll() {
    const next = sources.map((s) => (s.result ? { ...s, chapterChoice: allChapter, fromLast: false } : s))
    next.forEach((s) => (s.linkLessonId = suggestLesson(s, next)))
    setSources(next)
  }

  function applyDueToAll() {
    setOpts((o) => {
      const n = { ...o }
      for (const r of rows) if (r.d.kind === 'assignment' && !saved[r.key]) n[r.key] = { ...n[r.key], due_date: allDue }
      return n
    })
  }

  // Mở trang soạn cho một phần (để sửa, gắn file, video...)
  function openEditor(draft, key) {
    const o = opts[key]
    const target = draft.kind === 'lesson' ? '/teacher/lessons/new' : '/teacher/assignments/new'
    navigate(target, { state: { draft: { ...draft, due_date: o?.due_date || '', is_exam: !!o?.is_exam, time_limit_minutes: timeLimitOf(o) } } })
  }

  const rows = sources.flatMap((s) => (s.result?.drafts || []).map((d, i) => ({ s, d, key: `${s.id}-${i}` })))
  const receiversOf = (key) => (embedded ? [] : opts[key]?.studentIds ?? studentIds) // phần mới; cập nhật bài đã có thì giữ người nhận cũ

  // keys (lệnh từ khung Kho): chỉ lưu các phần này; không có thì mọi phần đang tích
  async function saveAll(keys) {
    if (busy.current) return // hai lần bấm / hai lệnh liền nhau trước khi trang kịp vẽ lại
    busy.current = true
    try {
      await saveParts(keys)
    } finally {
      busy.current = false
    }
  }

  async function saveParts(keys) {
    const chosen = rows.filter((r) => opts[r.key]?.include && !saved[r.key] && (!keys || keys.includes(r.key)))
    if (!chosen.length) return keys ? undefined : setSaveError('Chưa chọn phần nào để lưu.')
    const noOne = chosen.filter((r) => !receiversOf(r.key).length).length
    if (
      noOne && !embedded &&
      !(await askConfirm({
        title: 'Chưa chọn học sinh',
        message: noOne === chosen.length ? 'Chưa chọn học sinh nào. Vẫn lưu?' : `${noOne} phần chưa có học sinh nhận. Vẫn lưu?`,
        confirmText: 'Vẫn lưu',
      }))
    )
      return

    setSaving(true)
    setSaveError(null)
    setRunKeys(chosen.map((r) => r.key))
    setFailedKeys([])
    let current = []
    const done = { ...saved }
    let lastChapter = null
    const chapterOf = {}
    try {
      // Chủ đề của từng file: tạo mới (nếu chọn) hoặc chủ đề tự khớp (để bổ sung lớp/môn nếu chủ đề cũ còn thiếu)
      const made = {} // nhiều file cùng chủ đề mới chỉ tạo một lần
      for (const s of new Set(chosen.map((r) => r.s))) {
        current = chosen.filter((r) => r.s === s).map((r) => r.key)
        let id = s.chapterChoice && s.chapterChoice !== 'new' ? s.chapterChoice : null
        const c = s.result.chapter
        const autoMatch = c ? findChapter(chapters, c) : null
        if (c?.title && (s.chapterChoice === 'new' || (autoMatch && s.chapterChoice === autoMatch.id))) {
          const k = chapterKey(s)
          if (!made[k]) {
            made[k] = unwrap(await supabase.rpc('ensure_chapter', { p_title: c.title, p_section: c.section || null, p_grade: c.grade ?? null, p_subject: c.subject || null, p_course: c.course || null }))
          }
          id = made[k]
          setSource(s.id, { chapterChoice: id })
        }
        chapterOf[s.id] = id
        if (id) lastChapter = id
      }
      // Lưu bài giảng trước để bài tập liên kết được với bài giảng (cùng file, hoặc file bài giảng cùng lần nhập)
      const lessonOf = {}
      for (const r of rows) if (r.d.kind === 'lesson' && done[r.key]) lessonOf[r.s.id] = done[r.key]
      for (const { s, d, key } of chosen.filter((r) => r.d.kind === 'lesson')) {
        current = [key]
        done[key] = unwrap(
          await supabase.rpc('save_lesson', {
            p: { title: d.title, content_md: d.content_md, video_url: d.video_url || null, file_path: null, chapter_id: chapterOf[s.id], student_ids: receiversOf(key) },
          })
        )
        lessonOf[s.id] = done[key]
        setSaved({ ...done })
      }
      for (const { s, d, key } of chosen.filter((r) => r.d.kind === 'assignment')) {
        current = [key]
        const o = opts[key]
        const link = s.linkLessonId || ''
        const lessonId = lessonOf[s.id] || (link.startsWith('batch:') ? lessonOf[link.slice(6)] : link) || null
        let savedExercises = d.exercises
        let payload = {
          title: d.title,
          type: d.type,
          is_exam: !!o.is_exam,
          time_limit_minutes: timeLimitOf(o),
          due_date: o.due_date || null,
          lesson_id: lessonId,
          chapter_id: chapterOf[s.id],
          exercises: d.exercises.map(toExercisePayload),
          student_ids: receiversOf(key),
          source_key: d.source_key || null,
        }
        // Bài đã có (cùng mã trong file): sửa tại chỗ, giữ nguyên người nhận + bài làm của học sinh
        let old = await findExistingAssignment(d, chapterOf[s.id] || null, profile)
        // Bài cũ chưa có mã mà khác số câu: nhiều khả năng chỉ trùng tên chung chung ("Bài tập lý thuyết"), không ghép để khỏi xóa nhầm câu
        if (old && !old.assignment.source_key && old.exercises.length !== d.exercises.length) old = null
        // Đã có em bắt đầu làm: máy chủ không cho sửa đề. Máy chủ chưa có hàm khóa thì cập nhật như cũ
        const lock = old && (await supabase.rpc('assignment_edit_lock', { p_assignment_id: old.assignment.id }).then(unwrap).then(undefined, missingExamFallback(null)))
        const hadCustomScores = !!(old && !lock?.locked && hasCustomMaxScores(old.exercises, !!old.assignment.is_exam))
        if (lock?.locked) {
          if (
            !(await askConfirm({
              title: `Không cập nhật được "${old.assignment.title}"`,
              message: [
                lock.reason,
                'Lưu thành bài mới: bài cũ được thêm "(bản cũ)" vào tên, học sinh đang giữ bài đó cũng thấy tên này; bài làm và điểm giữ nguyên. '
                  + (embedded ? 'Bài mới chỉ lưu vào Kho, chưa giao cho em nào' : 'Bài mới giao cho học sinh đang chọn ở trang này')
                  + ', lần sau nhập lại file sẽ cập nhật bài mới.',
                'Bỏ qua: không lưu phần này, các phần khác vẫn lưu tiếp. Nếu file không có gì mới, hãy chọn Bỏ qua.',
              ].join('\n\n'),
              confirmText: 'Lưu thành bài mới',
              cancelText: 'Bỏ qua phần này',
            }))
          ) {
            setOpts((all) => ({ ...all, [key]: { ...all[key], include: false, skipped: true } }))
            continue
          }
          // Các ô chủ đề, bài giảng liên kết, hạn nộp, đề thi đang bị ẩn cho phần khớp mã (G13): giữ cấu hình bài cũ cho bản mới, riêng hạn nộp để trống
          if (willUpdate(d)) {
            const a = old.assignment
            payload = {
              ...payload,
              is_exam: !!a.is_exam,
              time_limit_minutes: a.time_limit_minutes ?? null,
              chapter_id: a.chapter_id ?? null,
              lesson_id: a.lesson_id ?? null,
              due_date: null,
            }
          }
        } else if (old) {
          const plan = planSync(d, old.exercises)
          const legacy = !old.assignment.source_key
          if (
            (plan.conflicts.length || legacy) &&
            !(await askConfirm({
              title: `Cập nhật bài đã có "${old.assignment.title}"?`,
              message: [
                legacy ? 'Bài này chưa có mã nguồn; app ghép theo tiêu đề và thứ tự câu.' : '',
                plan.conflicts.length ? `Điểm của học sinh có thể đổi:\n- ${plan.conflicts.join('\n- ')}` : 'Chỉ đổi chữ; bài làm của học sinh được giữ.',
              ].filter(Boolean).join('\n\n'),
              confirmText: 'Cập nhật',
            }))
          )
            continue
          const a = old.assignment
          savedExercises = plan.exercises
          payload = {
            id: a.id,
            title: a.title,
            type: a.type,
            is_exam: a.is_exam,
            time_limit_minutes: a.time_limit_minutes,
            due_date: a.due_date,
            lesson_id: a.lesson_id,
            chapter_id: a.chapter_id,
            exercises: plan.exercises.map(toExercisePayload),
            student_ids: old.studentIds,
            source_key: d.source_key || null,
            change_note: 'Nhập lại từ file', // bài Kho chung đang giao: lưu = phát hành bản mới (2.4)
          }
        }
        done[key] = unwrap(await supabase.rpc('save_assignment', { p: payload }))
        if (hadCustomScores) {
          const { data: afterExercises, error: afterErr } = await supabase
            .from('exercises')
            .select('*')
            .eq('assignment_id', done[key])
            .order('sort_order')
          if (!afterErr && !hasCustomMaxScores(afterExercises || [], !!old.assignment.is_exam)) {
            setScoreReset((prev) => ({ ...prev, [key]: true }))
          }
        }
        if (lock?.locked) {
          setSaved({ ...done }) // đổi tên, mã bài cũ lỗi thì bấm lưu lại không tạo thêm một bài nữa
          await retireSourceKey(old.assignment)
        }
        await saveSourceKeys(done[key], { ...d, exercises: savedExercises })
        setSaved({ ...done })
      }
    } catch (e) {
      setFailedKeys(current)
      setSaveError(`${errMsg(e)}. Những phần đã lưu được đánh dấu ✅; bấm lưu lại sẽ chỉ lưu phần còn thiếu.`)
    } finally {
      // Nhớ chủ đề vừa liên kết cho lần dán sau
      if (lastChapter) writeLastChapter(lastChapter)
      // Chủ đề vừa thay đổi (kể cả phần đã lưu trước khi lỗi): link thẳng vào đó + nhãn "Mới" trong Thư viện
      const ids = [...new Set(chosen.filter((r) => done[r.key]).map((r) => chapterOf[r.s.id] || UNSORTED))]
      markRecent(ids.filter((x) => x !== UNSORTED))
      setTouched((t) => [...new Set([...t, ...ids])])
      setSaving(false)
      setReloadKey((k) => k + 1)
      // Báo cả khi lỗi: phần đã lưu, chủ đề mới tạo hoặc lượt ghi mất phản hồi đều phải hiện trong Kho
      if (embedded) libraryImportSaved(chosen.map((r) => done[r.key]).filter(Boolean))
    }
  }

  const savedCount = rows.filter((r) => saved[r.key]).length
  const unsaved = rows.filter((r) => !saved[r.key])
  const chosenRows = unsaved.filter((r) => opts[r.key]?.include)
  const pending = chosenRows.length
  const skippedRows = unsaved.filter((r) => !opts[r.key]?.include && opts[r.key]?.skipped)
  const uncheckedRows = unsaved.filter((r) => !opts[r.key]?.include && !opts[r.key]?.skipped)
  const failed = sources.filter((s) => s.error).length
  // Lượt lưu hiện tại đã xong (có phần đã lưu và không còn phần nào đang tích chờ lưu)
  const finishedSaving = savedCount > 0 && pending === 0
  // Chỉ báo "tất cả" khi không còn file hỏng, phần chưa tích hay phần bỏ qua
  const allCompletelySaved = finishedSaving && failed === 0 && skippedRows.length === 0 && uncheckedRows.length === 0
  const dirty = finishedSaving ? failed > 0 : !!(text.trim() || sources.length)

  // Phần trùng tên mặc định bỏ chọn; nút "Chọn tất cả" tick hết các phần chưa lưu
  const selectAll = () =>
    setOpts((o) =>
      Object.fromEntries([...Object.entries(o), ...unsaved.map((r) => [r.key, { ...o[r.key], include: true, skipped: false }])])
    )
  const totalExercises = chosenRows.reduce((sum, r) => sum + (r.d.kind === 'assignment' ? (r.d.exercises?.length || 0) : 0), 0)
  const totalLessons = chosenRows.filter((r) => r.d.kind === 'lesson').length
  const totalReceivers = new Set(chosenRows.flatMap((r) => receiversOf(r.key))).size
  const receiversLabel = totalReceivers > 0 ? `${totalReceivers} học sinh nhận` : 'Chưa chọn học sinh'
  const skipReasons = []
  if (skippedRows.length > 0) skipReasons.push(`${skippedRows.length} phần đã bỏ qua vì đề đã khóa`)
  if (uncheckedRows.length > 0) {
    const hasDup = uncheckedRows.some((r) => existingTitles.has(normTitle(r.d.title)))
    skipReasons.push(
      hasDup ? `${uncheckedRows.length} phần chưa tích chọn (có phần trùng tên bài đã có)` : `${uncheckedRows.length} phần chưa tích chọn`
    )
  }
  const dockSkipLabel = skipReasons.join(' · ')

  // Trong Kho: nút Lưu nằm ở thanh đầu khung, nên báo trạng thái ra ngoài (lúc mở và mỗi khi đổi) và nhận lệnh
  const status = JSON.stringify({
    type: LIBRARY_IMPORT_STATUS,
    selected: pending,
    total: rows.length,
    saving,
    done: saving ? runKeys.filter((k) => saved[k]).length : 0,
    failed: rows.filter((r) => failedKeys.includes(r.key) && !saved[r.key]).map((r) => ({ key: r.key, title: r.d.title })),
    savedCount,
  })
  useEffect(() => {
    if (embedded) window.parent.postMessage(JSON.parse(status), window.location.origin)
  }, [embedded, status])

  // Gắn lại sau mỗi lần vẽ để lệnh luôn thấy lựa chọn mới nhất
  useEffect(() => {
    if (!embedded) return
    function onCommand(event) {
      if (event.origin !== window.location.origin || event.source !== window.parent) return
      const { type, keys, key } = event.data || {}
      if (type === LIBRARY_IMPORT_SAVE && (keys === undefined || (Array.isArray(keys) && keys.every((k) => typeof k === 'string')))) {
        return saveAll(keys)
      }
      if (type === LIBRARY_IMPORT_SHOW && rows.some((r) => r.key === key)) scrollToNode(document.querySelector(`[data-import-part="${key}"]`))
    }
    window.addEventListener('message', onCommand)
    return () => window.removeEventListener('message', onCommand)
  })

  useEffect(() => {
    if (scrollPreviewTick) scrollToNode(previewRef.current)
  }, [scrollPreviewTick])

  const sourceDone = (s) => {
    const drafts = s.result?.drafts || []
    return drafts.some((_, i) => saved[`${s.id}-${i}`]) && drafts.every((_, i) => saved[`${s.id}-${i}`] || !opts[`${s.id}-${i}`]?.include)
  }
  const hasNewSource = sources.some((s) => s.result && !sourceDone(s) && !sourceWillUpdate(s))
  const hasNewAssignment = rows.some((r) => r.d.kind === 'assignment' && !saved[r.key] && !willUpdate(r.d))

  function chapterLabel(s) {
    if (!s.chapterChoice) return 'Chưa xếp chủ đề'
    if (s.chapterChoice === 'new') return `Tạo chủ đề mới: ${s.result.chapter?.title}`
    return chapters.find((c) => c.id === s.chapterChoice)?.title || 'Chủ đề đã chọn'
  }
  function linkLabel(s) {
    const link = s.linkLessonId
    if (link.startsWith('batch:')) return `🔗 ${lessonDraftOf(sources.find((o) => `batch:${o.id}` === link))?.title || ''}`
    if (link) return `🔗 ${(lists.data?.lessons || []).find((l) => l.id === link)?.title || 'Bài giảng có sẵn'}`
    return '🔗 Chưa gắn bài giảng'
  }

  // Cảnh báo + ghi chú cần giáo viên kiểm tra của một nguồn
  function renderNotes(s) {
    return (
      <>
        {s.result.warnings.map((w) => (
          <div key={w} className="alert alert-info">
            ⚠️ {w}
          </div>
        ))}
        {s.result.flags.length > 0 && (
          <div className="alert alert-info">
            <strong>Cần giáo viên kiểm tra ({s.result.flags.length}) – không hiện cho học sinh:</strong>
            <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem' }}>
              {s.result.flags.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
      </>
    )
  }

  // Chủ đề + bài giảng liên kết của một nguồn
  function renderSettings(s) {
    const drafts = s.result.drafts
    const needLink = drafts.some((d) => d.kind === 'assignment') && !drafts.some((d) => d.kind === 'lesson')
    if (sourceWillUpdate(s)) {
      return (
        <p className="small muted" style={{ margin: '0 0 0.5rem' }}>
          Chủ đề{needLink ? ', bài giảng liên kết' : ''}: <strong>Giữ như bài đang có.</strong>
        </p>
      )
    }
    const batchLesson = s.linkLessonId.startsWith('batch:') ? lessonDraftOf(sources.find((o) => `batch:${o.id}` === s.linkLessonId)) : null
    return (
      <>
        <ChapterSelect
          chapters={chapters}
          value={s.chapterChoice}
          onChange={(v) => setSource(s.id, { chapterChoice: v, fromLast: false })}
          label="Xếp vào chủ đề"
          showLibraryLink={!embedded}
          extraTop={
            s.result.chapter?.title && (s.result.chapter.course || !findChapter(chapters, s.result.chapter))
              ? [
                  {
                    value: 'new',
                    label: s.result.chapter.course
                      ? `+ Chủ đề ${s.result.chapter.title} trong khóa ${s.result.chapter.course} (có sẵn thì dùng lại)`
                      : `+ Tạo chủ đề mới: ${s.result.chapter.title}${chapterGroupLabel(s.result.chapter) !== 'Khác' ? ` (${chapterGroupLabel(s.result.chapter)})` : ''}`,
                  },
                ]
              : []
          }
          hint={s.fromLast && s.chapterChoice !== 'new' ? 'Đã chọn sẵn chủ đề bạn liên kết ở lần dán trước.' : null}
        />
        {needLink &&
          (batchLesson ? (
            <p className="small" style={{ margin: '0 0 0.75rem' }}>
              🔗 Bài tập sẽ liên kết với bài giảng <strong>{batchLesson.title}</strong> trong lần nhập này.{' '}
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setSource(s.id, { linkLessonId: '' })}>
                Đổi
              </button>
            </p>
          ) : (
            <LessonSelect
              label="Liên kết bài tập với bài giảng có sẵn (không bắt buộc)"
              lessons={lessonsList.data}
              chapters={chapters}
              value={s.linkLessonId}
              onChange={(v) => setSource(s.id, { linkLessonId: v })}
              focusChapterId={s.chapterChoice !== 'new' ? s.chapterChoice : ''}
              disabled={lessonsList.loading}
              hint={lessonsList.error ? `Không tải được danh sách bài giảng: ${lessonsList.error}` : null}
            />
          ))}
      </>
    )
  }

  // Một phần (bài giảng / bài tập) trong bản xem trước
  function renderDraft({ s, d, key }) {
    const o = opts[key] || {}
    const own = o.studentIds
    const updating = !saved[key] && willUpdate(d)
    return (
      <>
        <div className="row row-between" style={{ marginBottom: '0.5rem' }}>
          <label className="check" style={{ padding: 0 }}>
            <input
              type="checkbox"
              checked={o.include ?? true}
              disabled={!!saved[key]}
              onChange={(e) =>
                setOpts((all) => ({
                  ...all,
                  [key]: { ...all[key], include: e.target.checked, ...(e.target.checked ? { skipped: false } : {}) },
                }))
              }
            />
            <strong>
              {d.kind === 'lesson' ? '📘' : '✏️'} {d.title}
            </strong>
          </label>
          {embedded ? (
            saved[key] && <span className="badge badge-ok">✅ Đã lưu</span>
          ) : saved[key] ? (
            <Link className="badge badge-ok" to={d.kind === 'lesson' ? `/teacher/lessons/${saved[key]}` : `/teacher/assignments/${saved[key]}`}>
              ✅ Đã lưu – mở
            </Link>
          ) : (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => openEditor(d, key)}>
              <Icon name="edit" />
              Sửa trong trang soạn
            </button>
          )}
        </div>
        <div className="row" style={{ marginBottom: '0.5rem' }}>
          <span className="badge badge-primary">{d.kind === 'lesson' ? 'Bài giảng' : 'Bài tập'}</span>
          {d.kind === 'assignment' && (
            <>
              <span className="badge">{TYPE_LABEL[d.type]}</span>
              <span className="badge">{d.exercises.length} câu</span>
              {!saved[key] && matchKind(d) && (
                <span className="badge badge-warn" title="Lưu sẽ sửa bài đã có tại chỗ, giữ bài làm của học sinh (có hỏi xác nhận)">
                  {matchKind(d) === 'key' ? '♻️ Sẽ cập nhật bài đã có (cùng mã)' : '♻️ Trùng tiêu đề bài đã có – tích chọn để cập nhật tại chỗ'}
                </span>
              )}
              {d.flaggedCount > 0 && <span className="badge badge-warn">{d.flaggedCount} câu có ghi chú cần xem</span>}
            </>
          )}
          {!saved[key] && !o.include && o.skipped && <span className="badge badge-warn">🔒 Đã bỏ qua: đề đã khóa</span>}
          {!saved[key] && existingTitles.has(normTitle(d.title)) && <span className="badge badge-warn">Trùng tên bài đã có</span>}
        </div>
        {embedded && !saved[key] && failedKeys.includes(key) && <ErrorBox message={saveError} />}
        {saved[key] && scoreReset[key] && (
          <div className="alert alert-warn" role="status" style={{ margin: '0.5rem 0' }}>
            Mức điểm đã về chia đều vì số câu thay đổi. Hãy đặt lại trước khi giao.
          </div>
        )}
        {!saved[key] && !embedded && rows.length > 1 && (
          <div style={{ marginBottom: '0.5rem' }}>
            <div className="row">
              <span className={own ? 'small' : 'small muted'}>
                👥 {own ? `Giao riêng: ${own.length} học sinh` : `Theo danh sách chung (${studentIds.length})`}
              </span>
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setOpt(key, 'studentIds', own ? null : [...studentIds])}>
                {own ? 'Dùng danh sách chung' : 'Giao riêng'}
              </button>
            </div>
            {own && <StudentPicker value={own} onChange={(v) => setOpt(key, 'studentIds', v)} />}
          </div>
        )}
        {d.kind === 'assignment' && !saved[key] &&
          (updating ? (
            <p className="small muted" style={{ margin: '0 0 0.5rem' }}>
              {sourceWillUpdate(s) ? 'Hạn nộp, Đề thi' : 'Chủ đề, bài giảng liên kết, Hạn nộp, Đề thi'}: <strong>Giữ như bài đang có.</strong>
            </p>
          ) : (
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <label className="field" style={{ maxWidth: 260 }}>
                <span>Hạn nộp</span>
                <input type="date" value={o.due_date || ''} onChange={(e) => setOpt(key, 'due_date', e.target.value)} />
              </label>
              <label className="exam-switch" style={{ marginBottom: '0.9rem' }}>
                <input type="checkbox" checked={!!o.is_exam} onChange={(e) => setOpt(key, 'is_exam', e.target.checked)} />
                <span>
                  <strong>Đề thi</strong> (chấm theo thang THPT)
                </span>
              </label>
              {o.is_exam && <ExamTimer timed={!!o.timed} minutes={o.time_limit} onSet={(k, v) => setOpt(key, k, v)} />}
              {d.looksLikeExam && !o.is_exam && (
                <span className="muted small" style={{ flexBasis: '100%', marginTop: '-0.5rem' }}>
                  Bài có cả câu đúng/sai và trả lời ngắn, giống cấu trúc đề thi THPT. Tích ô Đề thi nếu muốn chấm theo thang THPT.
                </span>
              )}
            </div>
          ))}
        <details open={rows.length === 1}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Xem nội dung</summary>
          <div style={{ marginTop: '0.75rem' }}>
            {d.kind === 'lesson' ? <LessonPreview draft={d} /> : <AssignmentPreview draft={d} dueDate={o.due_date} updating={updating} />}
          </div>
        </details>
      </>
    )
  }

  const single = !batch && sources[0]?.result ? sources[0] : null

  return (
    <div inert={embedded && saving ? true : undefined}
      data-library-editor-state={embedded ? (saving ? 'saving' : dirty ? 'dirty' : 'clean') : undefined}>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="import" /></span>Nhập bài
        </h1>
      </div>

      <div className="card" onDragOver={(e) => e.preventDefault()} onDrop={dropFiles}>
        <p className="muted small" style={{ marginTop: 0 }}>
          Nhận 2 định dạng: dạng ngắn <code>{'{"kind":"lesson"|"assignment", ...}'}</code> và dạng đầy đủ{' '}
          <code>{'{"schema":"tutor-lesson/v1", "lesson":{...}}'}</code> (lý thuyết + điền khuyết + trắc nghiệm + tự luận). Dạng đầy đủ được tách thành 1 bài
          giảng và các bài tập trên lớp / về nhà. Trong JSON, dấu <code>\</code> của LaTeX phải viết thành <code>\\</code>. Có thể chọn (hoặc kéo thả)
          nhiều file một lúc.
        </p>
        <input ref={fileRef} type="file" multiple accept=".json,application/json,text/plain" className="hidden-input" onChange={pickFile} />
        <div className="row" style={{ marginBottom: '0.5rem' }}>
          <button type="button" className="btn btn-small" onClick={() => fileRef.current?.click()}>
            <Icon name="folder" />
            Chọn file .json
          </button>
          <button type="button" className="btn btn-small" onClick={pasteFromClipboard}>
            <Icon name="clipboard" />
            Dán từ clipboard
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => reset(SAMPLE_TUTOR_LESSON)}>
            <Icon name="file" />
            Mẫu đầy đủ
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => reset(SAMPLE_LESSON)}>
            <Icon name="file" />
            Mẫu bài giảng
          </button>
          <button type="button" className="btn btn-small btn-ghost" onClick={() => reset(SAMPLE_ASSIGNMENT)}>
            <Icon name="file" />
            Mẫu bài tập
          </button>
          <a className="btn btn-small btn-ghost" href="/mau-nhap-json.json" download="mau-nhap-json.json">
            <Icon name="file" />
            Tải file mẫu
          </a>
        </div>
        <details className="small" style={{ marginBottom: '0.5rem' }}>
          <summary>Các khóa JSON xếp chỗ (trong "lesson" của dạng đầy đủ)</summary>
          <table>
            <tbody>
              <tr><td><code>grade</code></td><td>Lớp (vd. "11")</td></tr>
              <tr><td><code>subject</code></td><td>Môn (vd. "Vật lý")</td></tr>
              <tr><td><code>course</code></td><td>Khóa (tùy chọn): chưa có thì tự tạo, chủ đề nằm trong khóa này</td></tr>
              <tr><td><code>chapter</code></td><td>Chương (vd. "Chuyên đề 2: Sóng")</td></tr>
              <tr><td><code>topic</code></td><td>Chủ đề — tên bài giảng / bài tập được xếp vào</td></tr>
            </tbody>
          </table>
        </details>
        {batch ? (
          <div className="row row-between" style={{ marginBottom: '0.5rem' }}>
            <span className="small">
              <strong>Đã chọn {sources.length} file</strong>
              {failed > 0 && <span className="import-failed"> · {failed} file lỗi</span>}
            </span>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => reset('')} disabled={saving}>
              Bỏ hết, quay lại ô dán
            </button>
          </div>
        ) : (
          <textarea
            className="code"
            rows={12}
            value={text}
            onChange={(e) => reset(e.target.value)}
            placeholder='{"schema":"tutor-lesson/v1","lesson":{...}}  hoặc  {"kind":"assignment",...}'
            spellCheck={false}
          />
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={includeNotes}
            onChange={(e) => {
              setIncludeNotes(e.target.checked)
              if (batch) load(sources.map((s) => prepare(s, e.target.checked)))
              else if (sources.length) check(e.target.checked)
            }}
          />
          <span className="small">Đưa trường "note" của từng câu vào lời giải cho học sinh xem (dạng đầy đủ)</span>
        </label>
        <div style={{ marginTop: '0.5rem' }}>
          <ErrorBox message={error} />
          {!batch && (
            <button type="button" className="btn btn-primary" onClick={() => check(includeNotes, { scroll: true })} disabled={!text.trim()}>
              <Icon name="search" />
              Kiểm tra & xem trước
            </button>
          )}
        </div>
      </div>

      {sources.length > 0 && (
        <>
          {single && renderNotes(single)}
          {!finishedSaving && sources.map((s) => {
            const warnings = s.result?.imageTokenWarnings
            if (!warnings?.length) return null
            return (
              <details key={s.id} className="alert alert-info" open>
                <summary>{s.name ? `${s.name} — ` : ''}{warnings.length} lỗi đặt ảnh</summary>
                <ul style={{ margin: '0.4rem 0', paddingLeft: '1.2rem', overflowWrap: 'anywhere' }}>
                  {warnings.map(({ location, token, reason }, index) => (
                    <li key={index}>{location} · <code>{token}</code> · {reason}</li>
                  ))}
                </ul>
                Bài vẫn lưu được. Hãy kiểm tra lại vị trí ảnh trong bản xem trước.
              </details>
            )
          })}

          {!finishedSaving && rows.length > 0 && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>{batch ? 'Áp dụng chung' : embedded ? 'Lưu vào Kho' : 'Học sinh nhận'}</h2>
              <p className="muted small" style={{ marginTop: 0 }}>
                {embedded
                  ? 'Bài mới chỉ lưu vào Kho, chưa giao cho em nào. Bài đã có được cập nhật thì học sinh đang nhận giữ nguyên.'
                  : 'Danh sách học sinh áp dụng cho mọi phần được tick bên dưới, trừ phần bấm "Giao riêng".'}
                {single?.result.drafts.some((d) => d.kind === 'lesson') ? ' Bài tập sẽ được liên kết với bài giảng trong cùng file.' : ''}
              </p>
              {!embedded && <StudentPicker value={studentIds} onChange={setStudentIds} />}
              {pending === 0 && (
                <p className="alert alert-info">
                  {skippedRows.length > 0 && uncheckedRows.length === 0
                    ? `Chưa lưu phần nào. ${skippedRows.length} phần đã bỏ qua vì đề đã khóa.`
                    : skippedRows.length > 0
                      ? `Chưa chọn phần nào để lưu. Có ${skippedRows.length} phần đã bỏ qua vì đề đã khóa và ${uncheckedRows.length} phần chưa tích chọn.`
                      : uncheckedRows.some((r) => existingTitles.has(normTitle(r.d.title)))
                        ? `Chưa chọn phần nào để lưu. Các phần trùng tên bài đã có được tự bỏ chọn; hãy tick phần muốn nhập trong bản xem trước bên dưới, hoặc bấm "Chọn tất cả" ở ${embedded ? 'đầu phần Xem trước' : 'thanh dưới cùng'}. Nội dung mới chưa được lưu.`
                        : `Chưa chọn phần nào để lưu. Hãy tick phần muốn nhập trong bản xem trước bên dưới, hoặc bấm "Chọn tất cả" ở ${embedded ? 'đầu phần Xem trước' : 'thanh dưới cùng'}. Nội dung mới chưa được lưu.`}
                </p>
              )}
              {single && <div style={{ marginTop: '1rem' }}>{renderSettings(single)}</div>}
              {batch && (
                <div style={{ marginTop: '1rem' }}>
                  {!hasNewSource && !hasNewAssignment ? (
                    <p className="small muted" style={{ margin: 0 }}>
                      Chủ đề, bài giảng liên kết, Hạn nộp, Đề thi: <strong>Giữ như bài đang có.</strong>
                    </p>
                  ) : (
                    <>
                      {hasNewSource && (
                        <>
                          <ChapterSelect chapters={chapters} value={allChapter} onChange={setAllChapter} label="Đặt cùng một chủ đề cho mọi file (không bắt buộc)" showLibraryLink={!embedded} />
                          <div className="row" style={{ marginTop: '-0.25rem', marginBottom: '0.75rem' }}>
                            <button type="button" className="btn btn-small" onClick={applyChapterToAll}>
                              Áp chủ đề này cho mọi file
                            </button>
                            <span className="muted small">Mặc định mỗi file tự khớp chủ đề ghi trong file.</span>
                          </div>
                        </>
                      )}
                      {hasNewAssignment && (
                        <div className="row" style={{ alignItems: 'flex-end' }}>
                          <label className="field" style={{ maxWidth: 260 }}>
                            <span>Hạn nộp chung</span>
                            <input type="date" value={allDue} onChange={(e) => setAllDue(e.target.value)} />
                          </label>
                          <button type="button" className="btn btn-small" style={{ marginBottom: '0.9rem' }} onClick={applyDueToAll}>
                            Áp cho mọi bài tập
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <div ref={previewRef} style={{ scrollMarginTop: '1rem' }}>
          <div className="row row-between" style={{ alignItems: 'center', marginBottom: '0.85rem' }}>
            <h2 style={{ margin: 0 }}>{batch ? `Xem trước (${sources.length} file · ${rows.length} phần)` : `Xem trước (${rows.length} phần)`}</h2>
            {embedded && !finishedSaving && pending < unsaved.length && (
              <button type="button" className="btn btn-small" onClick={selectAll} disabled={saving}>
                <Icon name="check" />
                <span>Chọn tất cả</span>
              </button>
            )}
            {!embedded && !finishedSaving && pending > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-small"
                onClick={() => saveAll()}
                disabled={saving}
                title="Lưu ngay không cần cuộn"
              >
                <Icon name="save" />
                <span>{saving ? 'Đang lưu...' : `Lưu ${pending} phần`}</span>
              </button>
            )}
          </div>
          {embedded && !finishedSaving && dockSkipLabel && (
            <p className="small" style={{ color: 'var(--warn)', marginTop: 0 }}>{dockSkipLabel}</p>
          )}
          {single &&
            rows.map((r) => (
              <div key={r.key} className="card" data-import-part={r.key}>
                {renderDraft(r)}
              </div>
            ))}
          {batch &&
            sources.map((s) => {
              const anySaved = (s.result?.drafts || []).some((_, i) => saved[`${s.id}-${i}`])
              return (
                <div key={s.id} className="card import-file">
                  <div className="row row-between import-file-head">
                    <span className="small muted">📄 {s.name}</span>
                    {!anySaved && (
                      <button type="button" className="btn btn-small btn-ghost" onClick={() => removeSource(s.id)} disabled={saving} title="Bỏ file này">
                        ✕
                      </button>
                    )}
                  </div>
                  {s.error ? (
                    <>
                      <ErrorBox message={s.error} />
                      <details>
                        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Xem / sửa JSON</summary>
                        <textarea className="code" rows={10} value={s.text} onChange={(e) => setSource(s.id, { text: e.target.value })} spellCheck={false} />
                        <button type="button" className="btn btn-small btn-primary" onClick={() => recheck(s.id)}>
                          <Icon name="search" />
                          Kiểm tra lại
                        </button>
                      </details>
                    </>
                  ) : (
                    <>
                      {renderNotes(s)}
                      {!sourceDone(s) &&
                        (sourceWillUpdate(s) ? (
                          <p className="small muted import-file-settings">
                            📂 Chủ đề{s.result.drafts.some((d) => d.kind === 'assignment') && !lessonDraftOf(s) ? ', bài giảng liên kết' : ''}:{' '}
                            <strong>Giữ như bài đang có.</strong>
                          </p>
                        ) : (
                          <details className="import-file-settings">
                            <summary>
                              📂 {chapterLabel(s)}
                              {s.result.drafts.some((d) => d.kind === 'assignment') && !lessonDraftOf(s) ? ` · ${linkLabel(s)}` : ''}
                            </summary>
                            <div style={{ marginTop: '0.75rem' }}>{renderSettings(s)}</div>
                          </details>
                        ))}
                      {rows
                        .filter((r) => r.s.id === s.id)
                        .map((r) => (
                          <div key={r.key} className="import-part" data-import-part={r.key}>
                            {renderDraft(r)}
                          </div>
                        ))}
                    </>
                  )}
                </div>
              )
            })}
          {saveError && (
            <div style={{ marginTop: '1rem' }}>
              <ErrorBox message={saveError} />
            </div>
          )}
          {/* Dính đáy trong khối xem trước nên không bao giờ đè lên thẻ chọn chủ đề ở trên */}
          {!embedded && rows.length > 0 && !finishedSaving && (
            <div className="import-dock" role="region" aria-label="Thao tác lưu nhanh">
              {saveError && (
                <div className="import-dock-error">
                  <Icon name="warn" />
                  <span>{saveError}</span>
                </div>
              )}
              <div className="import-dock-main">
                <div className="import-dock-info">
                  <div className="import-dock-title">
                    {pending > 0 ? (
                      <span>
                        Đã chọn <strong>{pending}</strong>/{rows.length} phần
                      </span>
                    ) : (
                      <span className="muted">Chưa chọn phần nào</span>
                    )}
                  </div>
                  <div className="import-dock-sub">
                    {pending > 0 ? (
                      <>
                        {totalExercises > 0 && <span>{totalExercises} câu</span>}
                        {totalExercises > 0 && totalLessons > 0 && <span> · </span>}
                        {totalLessons > 0 && <span>{totalLessons} bài giảng</span>}
                        <span> · </span><span className={totalReceivers > 0 ? '' : 'import-no-receivers'}>{receiversLabel}</span>
                      </>
                    ) : uncheckedRows.length > 0 ? (
                      <span>Tick chọn phần muốn lưu ở bên trên</span>
                    ) : null}
                    {dockSkipLabel && <span className="import-dock-skip">{dockSkipLabel}</span>}
                  </div>
                </div>
                <div className="import-dock-actions">
                  {pending < unsaved.length && (
                    <button type="button" className="btn" onClick={selectAll} disabled={saving}>
                      <Icon name="check" />
                      <span>Chọn tất cả</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary btn-big import-dock-save-btn"
                    onClick={() => saveAll()}
                    disabled={saving || pending === 0}
                  >
                    <Icon name="save" />
                    <span>{saving ? 'Đang lưu...' : `Lưu ${pending} phần`}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>

          {finishedSaving && (
            <div
              className={`card alert ${allCompletelySaved ? 'alert-ok' : failed > 0 ? 'alert-warn' : 'alert-info'}`}
              style={{ marginTop: '1.25rem', padding: '1.15rem' }}
            >
              <div style={{ fontWeight: 600, fontSize: '1.05rem', marginBottom: '0.35rem' }}>
                {allCompletelySaved ? '🎉 ' : ''}
                {saveSummaryText(savedCount, skippedRows.length, uncheckedRows.length, failed)}
              </div>
              {embedded ? (
                <div>Bấm "Quay lại Kho" để xem bài vừa nhập, hoặc nhập tiếp file khác.</div>
              ) : (
                <div>
                  Xem:{' '}
                  {touched.map((cid) => (
                    <span key={cid}>
                      <Link to={chapterUrl(cid)} style={{ fontWeight: 600 }}>
                        {cid === UNSORTED ? 'Chưa xếp chủ đề' : chapters.find((c) => c.id === cid)?.title || 'chủ đề vừa lưu'}
                      </Link>
                      {' · '}
                    </span>
                  ))}
                  <ListLink to="/teacher/assignments">Đi tới Chấm bài</ListLink>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}


// Xem trước đúng như học sinh sẽ thấy: dòng thông tin, tiêu đề, mỗi mục một thẻ.
// memo: đổi giờ thi / hạn nộp / chọn học sinh không vẽ lại bản xem trước (Markdown + công thức rất nặng)
const LessonPreview = memo(function LessonPreview({ draft }) {
  return (
    <div className="lesson">
      <LessonHead title={draft.title} content={draft.content_md} />
      <LessonBody content={draft.content_md} />
      {draft.video_url && (
        <div style={{ marginTop: '1rem' }}>
          <VideoEmbed url={draft.video_url} />
        </div>
      )}
    </div>
  )
})

const AssignmentPreview = memo(function AssignmentPreview({ draft, dueDate, updating }) {
  return (
    <div>
      <p className="muted small" style={{ marginTop: 0 }}>
        Hạn: {updating ? 'Giữ như bài đang có' : formatDate(dueDate)}
      </p>
      {draft.exercises.map((ex, i) => (
        <div key={i} className="question">
          <div className="question-label">
            Câu {i + 1} <span className="badge">{KIND_LABEL[ex.kind || 'essay']}</span>
          </div>
          <ExerciseBody ex={{ kind: 'essay', ...ex }} mode="preview" correct={ex.correct} name={`p-${i}`} />
          {ex.answer_md && (ex.kind || 'essay') === 'essay' && (
            <div className="answer-box">
              <div className="box-label">Đáp án</div>
              <Markdown>{ex.answer_md}</Markdown>
            </div>
          )}
          {ex.method_md && (
            <div className="method-box">
              <div className="box-label">Phương pháp giải</div>
              <Markdown>{ex.method_md}</Markdown>
            </div>
          )}
        </div>
      ))}
    </div>
  )
})
