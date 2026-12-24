import ToolSheet from '../components/ToolSheet'
import AssignDialog from '../components/AssignDialog'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import CustomSelect from '../components/CustomSelect'
import Icon from '../components/Icon'
import {
  INITIAL_STUDENTS,
  QUESTION_BANK,
  MOCK_COURSES,
  MOCK_CHAPTERS,
  type BankQuestion,
  type LibraryMaterial,
} from '../data/mockData'

// Helper: Xem trước định dạng Markdown + công thức Toán/Lí bằng KaTeX & autoMath chuẩn app thật
import { renderMathMarkdown } from '../utils/mathRenderer'
export { renderMathMarkdown }

const formatScore = (n: number) => n.toLocaleString('vi-VN')

// Hàm xáo trộn mảng có hạt giống (seed) cố định để đảm bảo tính ổn định của mã đề
function shuffleArr<T>(arr: T[], seed: number): T[] {
  const c = [...arr]
  for (let i = c.length - 1; i > 0; i--) {
    const j = (i * 5 + seed * 3 + 1) % (i + 1)
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c
}

// Helper: Tìm phương án đúng gốc của câu trắc nghiệm
function getOriginalCorrectOption(q: BankQuestion): string {
  for (let i = 0; i < q.options.length; i++) {
    const opt = q.options[i]
    if (q.answer.includes(`(${opt})`) || q.answer.includes(`: ${['A', 'B', 'C', 'D'][i]}`)) {
      return opt
    }
  }
  return q.options[0]
}

// Helper: Lấy ký tự phương án (A, B, C, D) theo nội dung phương án
function getOptionLetter(options: string[], correctOptText: string): string {
  const letters = ['A', 'B', 'C', 'D']
  const idx = options.indexOf(correctOptText)
  if (idx !== -1 && idx < letters.length) {
    return letters[idx]
  }
  return 'A'
}

// Helper: Trích xuất chuỗi đáp án Đúng/Sai (ví dụ: Đ - S - Đ - Đ)
function getTfKeyString(q: BankQuestion): string {
  const letters = ['a', 'b', 'c', 'd']
  return letters
    .map((l) => {
      const regexFalse = new RegExp(`${l}\\)\\s*Sai`, 'i')
      if (regexFalse.test(q.answer)) return 'S'
      return 'Đ'
    })
    .join(' - ')
}

// Helper: Trích xuất trạng thái từng ý Đúng/Sai
function getTfItemStatus(q: BankQuestion, oIdx: number): 'Đúng' | 'Sai' {
  const letters = ['a', 'b', 'c', 'd']
  const l = letters[oIdx]
  const regexFalse = new RegExp(`${l}\\)\\s*Sai`, 'i')
  if (regexFalse.test(q.answer)) return 'Sai'
  return 'Đúng'
}

// Helper: Trích xuất đáp số ngắn
function getShortKeyString(q: BankQuestion): string {
  const match = q.answer.match(/Đáp án chuẩn:\s*([^\.]+)/i)
  if (match && match[1]) return match[1].trim()
  const match2 = q.answer.match(/Đáp án:\s*([^\.]+)/i)
  if (match2 && match2[1]) return match2[1].trim()
  return 'Xem lời giải'
}

// Mẫu chuẩn THPT lấy đúng số câu mỗi phần: [trắc nghiệm, đúng/sai, trả lời ngắn]
function pickStandard(bank: BankQuestion[], prefix: string, counts: [number, number, number]): string[] {
  const kinds = ['Trắc nghiệm nhiều lựa chọn', 'Đúng / Sai 4 ý', 'Trả lời ngắn']
  return kinds.flatMap((kind, i) =>
    bank.filter((q) => q.id.startsWith(prefix) && q.kind === kind).slice(0, counts[i]).map((q) => q.id)
  )
}
const pickPhysics = (bank: BankQuestion[]) => pickStandard(bank, 'vl12_', [18, 4, 6])
const pickMath = (bank: BankQuestion[]) => pickStandard(bank, 'toan12_', [12, 4, 6])

export type ExamType = 'normal' | 'thpt_standard'
export type SubjectType = 'physics_chem' | 'math'

export interface ShuffledQuestion extends BankQuestion {
  originalIndex: number
  correctOptText: string
  newCorrectLetter: string
  newOrderNo: number
  customScore?: number
}

export interface ExamVariant {
  code: string
  items: ShuffledQuestion[]
  part1Items: ShuffledQuestion[]
  part2Items: ShuffledQuestion[]
  part3Items: ShuffledQuestion[]
}

export default function ExamBuilderPage({
  onToast,
  onSaveExam,
  initialClass,
  initialExamTitle,
}: {
  onToast: (msg: string) => void
  onSaveExam: (exam: LibraryMaterial) => void
  initialClass?: string
  initialExamTitle?: string
}) {
  const [toolsOpen, setToolsOpen] = useState(false)
  const [bank, setBank] = useState<BankQuestion[]>(QUESTION_BANK)

  // KIỂU ĐỀ THI & MÔN HỌC (THỐNG NHẤT VỚI ANH QUA /GRILL-ME)
  const [examType, setExamType] = useState<ExamType>('thpt_standard')
  const [subjectType, setSubjectType] = useState<SubjectType>('physics_chem')
  const [scoreMode, setScoreMode] = useState<'equal' | 'custom'>('equal')
  const [customQuestionScores, setCustomQuestionScores] = useState<Record<string, number>>({})

  // Menu popup chọn mẫu đề nhanh trong Ngân hàng câu hỏi
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false)

  // Bộ lọc cây học liệu 3 cấp (Khóa › Chương › Chủ đề)
  const [selectedCourseId, setSelectedCourseId] = useState<string>('')
  const [selectedSection, setSelectedSection] = useState<string>('')
  const [selectedTopicId, setSelectedTopicId] = useState<string>('')
  const [kindFilter, setKindFilter] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState('')
  const [picked, setPicked] = useState<string[]>(() => pickPhysics(QUESTION_BANK))

  // Xem đáp án & Sửa câu trực tiếp
  const [shownAns, setShownAns] = useState<Record<string, boolean>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editStem, setEditStem] = useState('')
  const [editAnswer, setEditAnswer] = useState('')

  // Cấu hình trộn đề ("Mã đề ổn định")
  const [title, setTitle] = useState(
    initialExamTitle || 'Đề kiểm tra chuẩn THPT 2025 - Vật lí: Quá trình đẳng tích'
  )
  const [kind, setKind] = useState<LibraryMaterial['type']>('Bài kiểm tra 15 phút / 1 tiết')
  const [variantCount, setVariantCount] = useState<1 | 2 | 4>(4)
  const [shuffleOpt, setShuffleOpt] = useState(true)
  const [durationMinutes, setDurationMinutes] = useState(50)

  // Kết quả các mã đề đã trộn
  const [variants, setVariants] = useState<ExamVariant[]>([])
  const [modalOpen, setModalOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [modalTab, setModalTab] = useState<'sheet' | 'matrix' | 'roster'>('sheet')
  const [activeVar, setActiveVar] = useState(0)
  const [showKeyInModal, setShowKeyInModal] = useState(false)
  const [zoomImage, setZoomImage] = useState<{ src: string; caption?: string } | null>(null)
  const [targetClass, setTargetClass] = useState(initialClass || 'Lớp 12A1')

  // Thanh đầu trang (App) chừa chỗ #exam-header-slot cho tiêu đề
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setHeaderSlot(document.getElementById('exam-header-slot')), [])

  // Phân bổ mã đề cho học sinh trong lớp
  const classStudents = useMemo(() => {
    const rawClass = targetClass.replace('Lớp ', '')
    const list = INITIAL_STUDENTS.filter((s) => s.className === rawClass || s.className.startsWith(rawClass))
    return list.length > 0 ? list : INITIAL_STUDENTS.slice(0, 15)
  }, [targetClass])

  const [studentVariantMap, setStudentVariantMap] = useState<Record<string, string>>({})

  // Cây học liệu 3 cấp động: Khóa › Chương › Chủ đề
  const availableCourses = MOCK_COURSES

  const availableSections = useMemo(() => {
    let chs = MOCK_CHAPTERS
    if (selectedCourseId) {
      chs = chs.filter((ch) => ch.course_id === selectedCourseId)
    }
    return [...new Set(chs.map((ch) => ch.section).filter(Boolean) as string[])]
  }, [selectedCourseId])

  const availableTopics = useMemo(() => {
    let chs = MOCK_CHAPTERS
    if (selectedCourseId) {
      chs = chs.filter((ch) => ch.course_id === selectedCourseId)
    }
    if (selectedSection) {
      chs = chs.filter((ch) => ch.section === selectedSection)
    }
    return chs
  }, [selectedCourseId, selectedSection])

  const visibleBank = useMemo(() => {
    return bank.filter((q) => {
      // 1. Lọc theo Khóa học
      if (selectedCourseId) {
        if (q.courseId) {
          if (q.courseId !== selectedCourseId) return false
        } else {
          const c = MOCK_COURSES.find((item) => item.id === selectedCourseId)
          if (c && c.grade && !q.grade.includes(String(c.grade))) return false
        }
      }

      // 2. Lọc theo Chương
      if (selectedSection) {
        const matchesSection =
          q.chapter.toLowerCase().includes(selectedSection.toLowerCase().replace('chương ', '')) ||
          q.chapter === selectedSection
        const chapterObj = MOCK_CHAPTERS.find((ch) => ch.id === q.chapterId)
        const matchChapterObj = chapterObj && chapterObj.section === selectedSection
        if (!matchesSection && !matchChapterObj) return false
      }

      // 3. Lọc theo Chủ đề + Chưa xếp chủ đề
      if (selectedTopicId) {
        if (selectedTopicId === 'orphan') {
          if (q.chapterId) return false
        } else {
          const targetChap = MOCK_CHAPTERS.find((ch) => ch.id === selectedTopicId)
          if (targetChap) {
            const matchId = q.chapterId === targetChap.id
            const matchTitle = q.topic.toLowerCase().includes(targetChap.title.toLowerCase().substring(0, 10))
            if (!matchId && !matchTitle) return false
          }
        }
      }

      // 4. Lọc theo 5 loại câu
      if (kindFilter && q.kind !== kindFilter) return false

      // 5. Tìm kiếm từ khóa
      if (searchQuery) {
        const qLow = searchQuery.toLowerCase()
        const matchStem = q.stem.toLowerCase().includes(qLow)
        const matchTopic = q.topic.toLowerCase().includes(qLow)
        const matchAns = q.answer.toLowerCase().includes(qLow)
        if (!matchStem && !matchTopic && !matchAns) return false
      }

      return true
    })
  }, [bank, selectedCourseId, selectedSection, selectedTopicId, kindFilter, searchQuery])

  const selectedList = useMemo(() => bank.filter((q) => picked.includes(q.id)), [bank, picked])

  // Phân nhóm câu hỏi đã chọn (Đủ 5 loại câu)
  const part1Selected = useMemo(
    () => selectedList.filter((q) => q.kind === 'Trắc nghiệm nhiều lựa chọn'),
    [selectedList]
  )
  const part2Selected = useMemo(
    () => selectedList.filter((q) => q.kind === 'Đúng / Sai 4 ý'),
    [selectedList]
  )
  const part3Selected = useMemo(
    () =>
      selectedList.filter(
        (q) =>
          q.kind === 'Trả lời ngắn' ||
          q.kind === 'Điền khuyết' ||
          q.kind === 'Tự luận'
      ),
    [selectedList]
  )

  // Bật/tắt khóa không đảo phương án A-D cho câu trắc nghiệm (AL-03)
  function toggleLockOptions(qId: string) {
    setBank((prev) =>
      prev.map((q) => (q.id === qId ? { ...q, lockOptions: !q.lockOptions } : q))
    )
    onToast('Đã cập nhật trạng thái khóa đảo phương án A-D cho câu này.')
  }

  // TÍNH ĐIỂM DỰ KIẾN THEO KIỂU ĐỀ THI & MÔN HỌC
  const estimatedTotalScore = useMemo(() => {
    if (selectedList.length === 0) return 0

    // A. Bài thường: Tự chia đều hoặc lấy điểm custom
    if (examType === 'normal') {
      if (scoreMode === 'equal') {
        return 10.0 // Mặc định 10 điểm chia đều
      }
      const sum = selectedList.reduce((acc, q) => {
        const val = customQuestionScores[q.id]
        return acc + (val !== undefined ? val : 1.0)
      }, 0)
      return Math.round(sum * 100) / 100
    }

    // B. Đề chuẩn Bộ GD&ĐT 2025:
    if (subjectType === 'math') {
      // Môn Toán: Phần I (0.25đ/câu), Phần II (1.0đ/câu), Phần III (0.5đ/câu)
      const s1 = part1Selected.length * 0.25
      const s2 = part2Selected.length * 1.0
      const s3 = part3Selected.length * 0.5
      return Math.round((s1 + s2 + s3) * 100) / 100
    } else {
      // Môn Vật lí / Hóa học: Phần I (0.25đ/câu), Phần II (1.0đ/câu), Phần III (0.25đ/câu)
      const s1 = part1Selected.length * 0.25
      const s2 = part2Selected.length * 1.0
      const s3 = part3Selected.length * 0.25
      return Math.round((s1 + s2 + s3) * 100) / 100
    }
  }, [
    selectedList,
    examType,
    scoreMode,
    customQuestionScores,
    subjectType,
    part1Selected.length,
    part2Selected.length,
    part3Selected.length,
  ])

  function getQuestionScore(qId: string): number {
    if (examType === 'normal') {
      if (scoreMode === 'equal') {
        return selectedList.length > 0 ? Math.round((10 / selectedList.length) * 100) / 100 : 1.0
      }
      return customQuestionScores[qId] ?? 1.0
    }
    const targetQ = bank.find((q) => q.id === qId)
    if (!targetQ) return 1.0
    if (targetQ.kind === 'Trắc nghiệm nhiều lựa chọn') return 0.25
    if (targetQ.kind === 'Đúng / Sai 4 ý') return 1.0
    return subjectType === 'math' ? 0.5 : 0.25
  }

  function handleUpdateCustomScore(qId: string, val: number) {
    setCustomQuestionScores((prev) => ({
      ...prev,
      [qId]: Math.max(0, val),
    }))
  }

  function startEdit(q: BankQuestion) {
    if (editingId && editingId !== q.id) {
      onToast('Lưu ý: Bạn vừa sửa câu hỏi trước chưa bấm Lưu.')
    }
    setEditingId(q.id)
    setEditStem(q.stem)
    setEditAnswer(q.answer)
  }

  function saveQuestionEdit(id: string) {
    setBank((prev) => prev.map((q) => (q.id === id ? { ...q, stem: editStem, answer: editAnswer } : q)))
    setEditingId(null)
    onToast('Đã lưu nội dung & đáp án câu hỏi.')
  }

  // CÁC MẪU ĐỀ CHỌN NHANH TRONG POPUP MENU
  function applyTemplate(type: 'normal10' | 'mathThpt' | 'physicsThpt' | 'balanced') {
    setTemplateMenuOpen(false)
    if (type === 'normal10') {
      setExamType('normal')
      setScoreMode('equal')
      setTitle('Bài kiểm tra định kỳ: Dao động & Hàm số')
      setKind('Bài kiểm tra 15 phút / 1 tiết')
      setDurationMinutes(45)
      setSelectedCourseId('')
      setSelectedSection('')
      setSelectedTopicId('')
      setKindFilter('')
      const normalQs = bank.filter((q) => !q.id.startsWith('toan12_') && !q.id.startsWith('vl12_')).concat(bank.slice(0, 7)).slice(0, 10)
      setPicked(normalQs.map((q) => q.id))
      onToast('Đã chọn mẫu Đề kiểm tra thông thường (10 câu cơ bản · 10,00 đ chia đều).')
    } else if (type === 'mathThpt') {
      setExamType('thpt_standard')
      setSubjectType('math')
      setTitle('Đề thi thử Tốt nghiệp THPT 2025 - Môn Toán')
      setKind('Đề thi thử THPT')
      setDurationMinutes(90)
      setSelectedCourseId('course-math-12')
      setSelectedSection('')
      setSelectedTopicId('')
      setKindFilter('')
      setPicked(pickMath(bank))
      onToast('Đã chọn đủ 22 câu chuẩn Đề thi Tốt nghiệp THPT Môn Toán (12 TN + 4 Đúng/Sai + 6 TLN = 10,00 đ).')
    } else if (type === 'physicsThpt') {
      setExamType('thpt_standard')
      setSubjectType('physics_chem')
      setTitle('Đề kiểm tra chuẩn THPT 2025 - Vật lí: Quá trình đẳng tích')
      setKind('Bài kiểm tra 15 phút / 1 tiết')
      setDurationMinutes(50)
      setSelectedCourseId('course-phys-12')
      setSelectedSection('')
      setSelectedTopicId('')
      setKindFilter('')
      setPicked(pickPhysics(bank))
      onToast('Đã chọn đủ 28 câu chuẩn Đề thi THPT Môn Vật lí (18 TN + 4 Đúng/Sai + 6 TLN = 10,00 đ).')
    } else if (type === 'balanced') {
      const chapterList = [...new Set(bank.map((q) => q.chapter))]
      const pickedBalanced: string[] = []
      for (const ch of chapterList) {
        const inCh = bank.filter((q) => q.chapter === ch)
        if (inCh.length > 0) {
          pickedBalanced.push(inCh[0].id)
          if (inCh[1]) pickedBalanced.push(inCh[1].id)
        }
      }
      setPicked(pickedBalanced)
      onToast(`Đã chọn đều ${pickedBalanced.length} câu từ ${chapterList.length} chương.`)
    }
  }

  function toggleAllVisible() {
    const visibleIds = visibleBank.map((q) => q.id)
    const allPicked = visibleIds.length > 0 && visibleIds.every((id) => picked.includes(id))
    if (allPicked) {
      setPicked((prev) => prev.filter((id) => !visibleIds.includes(id)))
    } else {
      setPicked((prev) => [...new Set([...prev, ...visibleIds])])
    }
  }

  // Trộn đề theo "Mã đề ổn định"
  function generateVariants(): ExamVariant[] | null {
    if (!selectedList.length || !title.trim()) {
      onToast(selectedList.length ? 'Vui lòng nhập tên đề.' : 'Vui lòng chọn ít nhất 1 câu hỏi trước khi trộn đề.')
      return null
    }

    const nextVariants: ExamVariant[] = []
    const codes = ['101', '102', '103', '104'].slice(0, variantCount)

    codes.forEach((code, vIdx) => {
      const isM1 = vIdx === 0 // Mã 1 (101): Luôn giữ thứ tự câu gốc (AL-03)
      // 1. Nếu là Đề chuẩn Bộ GD&ĐT: Trộn theo từng phần
      if (examType === 'thpt_standard') {
        let p1 = isM1 ? [...part1Selected] : shuffleArr(part1Selected, vIdx * 7 + 1)
        let p2 = isM1 ? [...part2Selected] : shuffleArr(part2Selected, vIdx * 5 + 3)
        let p3 = isM1 ? [...part3Selected] : shuffleArr(part3Selected, vIdx * 11 + 7)

        const p1Processed: ShuffledQuestion[] = p1.map((q, qi) => {
          const correctOptText = getOriginalCorrectOption(q)
          // Tùy chọn đảo A-D chỉ cho trắc nghiệm, không đảo ở Mã 1, và khóa nếu có cờ lockOptions
          const canShuffleOptions =
            shuffleOpt && q.kind === 'Trắc nghiệm nhiều lựa chọn' && !q.lockOptions && !isM1
          const opts =
            canShuffleOptions
              ? shuffleArr(q.options, vIdx * 3 + qi + 2)
              : [...q.options]
          const newCorrectLetter = getOptionLetter(opts, correctOptText)
          return {
            ...q,
            options: opts,
            originalIndex: selectedList.findIndex((item) => item.id === q.id) + 1,
            correctOptText,
            newCorrectLetter,
            newOrderNo: qi + 1,
            customScore: getQuestionScore(q.id),
          }
        })

        const p2Processed: ShuffledQuestion[] = p2.map((q, qi) => ({
          ...q,
          options: [...q.options],
          originalIndex: selectedList.findIndex((item) => item.id === q.id) + 1,
          correctOptText: '',
          newCorrectLetter: getTfKeyString(q),
          newOrderNo: qi + 1,
          customScore: getQuestionScore(q.id),
        }))

        const p3Processed: ShuffledQuestion[] = p3.map((q, qi) => ({
          ...q,
          options: [...q.options],
          originalIndex: selectedList.findIndex((item) => item.id === q.id) + 1,
          correctOptText: '',
          newCorrectLetter: getShortKeyString(q),
          newOrderNo: qi + 1,
          customScore: getQuestionScore(q.id),
        }))

        nextVariants.push({
          code,
          items: [...p1Processed, ...p2Processed, ...p3Processed],
          part1Items: p1Processed,
          part2Items: p2Processed,
          part3Items: p3Processed,
        })
      } else {
        // 2. Nếu là Bài tập thông thường: Xáo trộn danh sách liên tục (Mã 1 giữ nguyên thứ tự)
        const shuffledList = isM1 ? [...selectedList] : shuffleArr(selectedList, vIdx * 9 + 4)
        const itemsProcessed: ShuffledQuestion[] = shuffledList.map((q, qi) => {
          const isP1 = q.kind === 'Trắc nghiệm nhiều lựa chọn'
          const correctOptText = isP1 ? getOriginalCorrectOption(q) : ''
          const canShuffleOptions =
            shuffleOpt && isP1 && !q.lockOptions && !isM1
          const opts =
            canShuffleOptions ? shuffleArr(q.options, vIdx * 3 + qi + 2) : [...q.options]
          const newCorrectLetter = isP1
            ? getOptionLetter(opts, correctOptText)
            : q.kind === 'Đúng / Sai 4 ý'
            ? getTfKeyString(q)
            : getShortKeyString(q)

          return {
            ...q,
            options: opts,
            originalIndex: selectedList.findIndex((item) => item.id === q.id) + 1,
            correctOptText,
            newCorrectLetter,
            newOrderNo: qi + 1,
            customScore: getQuestionScore(q.id),
          }
        })

        nextVariants.push({
          code,
          items: itemsProcessed,
          part1Items: [],
          part2Items: [],
          part3Items: [],
        })
      }
    })

    setVariants(nextVariants)
    setActiveVar(0)

    setStudentVariantMap({}) // mặc định phát xen kẽ theo danh sách
    return nextVariants
  }

  function assignOnline() {
    if (!generateVariants()) return
    const math = selectedList.every((q) => q.id.startsWith('toan12_') || q.id.startsWith('math'))
    onSaveExam({
      id: `exam|${title}|${variantCount}|${picked.join(',')}`,
      title: title.trim(),
      grade: selectedList[0].grade,
      subject: math ? 'Toán' : 'Vật lí',
      chapter: 'Đề tự soạn',
      type: kind,
      source: 'Bài tự soạn',
      ownerId: 'teacher-duyanh',
      version: 1,
      questionCount: selectedList.length,
      updatedAt: 'Hôm nay',
      summary: `${selectedList.length} câu · ${variantCount} mã đề, soạn tại Soạn & trộn đề.`,
      courseId: math ? null : 'course-phys-my',
      chapterId: null,
      section: 'Đề tự soạn',
      topic: `${variantCount} mã đề`,
    })
    setToolsOpen(false)
    setAssignOpen(true)
  }

  function openPrint() {
    if (!generateVariants()) return
    setModalTab('sheet')
    setToolsOpen(false)
    setModalOpen(true)
  }

  const allVisiblePicked = visibleBank.length > 0 && visibleBank.every((q) => picked.includes(q.id))

  return (
    <div className="page-block exam-builder-viewport">
      {headerSlot && createPortal(<h1 className="exam-header-title">Soạn &amp; trộn đề</h1>, headerSlot)}

      {/* 2. BỐ CỤC 2 CỘT CHIA ĐÔI CHÍNH */}
      <div className="exam-split-grid">
        {/* CỘT TRÁI: KHO HỌC LIỆU THEO CÂY 3 CẤP & MA TRẬN TIẾN ĐỘ */}
        <section className="panel exam-bank-col" aria-label="Kho học liệu chọn câu">
          <div className="exam-bank-head">
            {/* BỘ LỌC CÂY HỌC LIỆU 3 CẤP (KHÓA › CHƯƠNG › CHỦ ĐỀ) */}
            <div className="exam-filters-container">
              {/* TẦNG 1: 3 DROPDOWN CÂY HỌC LIỆU 3 CẤP */}
              <div className="tree-level-filter-bar">
                <div className="exam-filter-field">
                  <label className="filter-field-label">1. Khóa học</label>
                  <CustomSelect
                    value={selectedCourseId}
                    searchable
                    onChange={(v) => {
                      setSelectedCourseId(v)
                      setSelectedSection('')
                      setSelectedTopicId('')
                    }}
                    options={[
                      { value: '', label: 'Tất cả các khóa học' },
                      ...availableCourses.map((c) => ({
                        value: c.id,
                        label: `${c.title} (${c.owner_id ? 'Kho của tôi' : 'Kho chung'})`,
                      })),
                    ]}
                  />
                </div>

                <div className="exam-filter-field">
                  <label className="filter-field-label">2. Chương</label>
                  <CustomSelect
                    value={selectedSection}
                    searchable
                    onChange={(v) => {
                      setSelectedSection(v)
                      setSelectedTopicId('')
                    }}
                    options={[
                      { value: '', label: 'Tất cả các chương' },
                      ...availableSections.map((s) => ({ value: s, label: s })),
                    ]}
                  />
                </div>

                <div className="exam-filter-field">
                  <label className="filter-field-label">3. Chủ đề</label>
                  <CustomSelect
                    value={selectedTopicId}
                    searchable
                    onChange={setSelectedTopicId}
                    options={[
                      { value: '', label: 'Tất cả các chủ đề' },
                      ...availableTopics.map((t) => ({ value: t.id, label: t.title })),
                      { value: 'orphan', label: '📌 Chưa xếp chủ đề (Bài tự soạn lẻ)' },
                    ]}
                  />
                </div>

                <div className="exam-bank-tools">
                  <button
                    type="button"
                    className="btn-secondary btn-sm motion-press"
                    onClick={() => setTemplateMenuOpen((prev) => !prev)}
                    title="Mở danh sách các mẫu đề thi có sẵn để nạp nhanh"
                  >
                    <Icon name="star" size={13} /> Mẫu đề ▾
                  </button>

                  {/* MENU THẢ XUỐNG CHỌN MẪU ĐỀ */}
                  {templateMenuOpen && (
                    <div className="template-popover-menu motion-scale-in">
                      <button
                        type="button"
                        className="template-menu-item"
                        onClick={() => applyTemplate('normal10')}
                      >
                        <span className="menu-item-icon">📝</span>
                        <div className="menu-item-text">
                          <strong>Mẫu đề kiểm tra thông thường</strong>
                          <small>10 câu hỏi bao quát các dạng cơ bản</small>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="template-menu-item"
                        onClick={() => applyTemplate('mathThpt')}
                      >
                        <span className="menu-item-icon">📐</span>
                        <div className="menu-item-text">
                          <strong>Mẫu đề Toán chuẩn THPT</strong>
                          <small>22 câu theo form 3 phần của Bộ GD&amp;ĐT</small>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="template-menu-item"
                        onClick={() => applyTemplate('physicsThpt')}
                      >
                        <span className="menu-item-icon">⚛️</span>
                        <div className="menu-item-text">
                          <strong>Mẫu đề Vật lí chuẩn THPT</strong>
                          <small>28 câu theo form 3 phần của Bộ GD&amp;ĐT</small>
                        </div>
                      </button>
                      <div className="template-menu-divider" />
                      <button
                        type="button"
                        className="template-menu-item"
                        onClick={() => applyTemplate('balanced')}
                      >
                        <span className="menu-item-icon">🎲</span>
                        <div className="menu-item-text">
                          <strong>Chọn đều theo các chương</strong>
                          <small>Mỗi chương lấy 1–2 câu ngẫu nhiên</small>
                        </div>
                      </button>
                    </div>
                  )}

                  <button type="button" className="btn-secondary btn-sm motion-press" onClick={toggleAllVisible}>
                    {allVisiblePicked ? 'Bỏ chọn' : 'Chọn tất cả'}
                  </button>
                </div>
              </div>

              {/* TẦNG 2: TÌM KIẾM TỪ KHÓA + DẢI CHIPS LỌC 5 LOẠI CÂU */}
              <div className="exam-filters-row-bottom">
                <div className="exam-search-box">
                  <Icon name="search" size={14} className="search-icon muted" />
                  <input
                    type="text"
                    placeholder="Tìm nội dung, công thức hoặc đáp án..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setSearchQuery('')}
                    >
                      <Icon name="close" size={12} />
                    </button>
                  )}
                </div>

                <div className="exam-kind-chips-list">
                  <button
                    type="button"
                    className={`kind-chip-btn ${kindFilter === '' ? 'is-active' : ''}`}
                    onClick={() => setKindFilter('')}
                  >
                    Tất cả
                  </button>
                  <button
                    type="button"
                    className={`kind-chip-btn ${
                      kindFilter === 'Trắc nghiệm nhiều lựa chọn' ? 'is-active' : ''
                    }`}
                    onClick={() => setKindFilter('Trắc nghiệm nhiều lựa chọn')}
                  >
                    Trắc nghiệm
                  </button>
                  <button
                    type="button"
                    className={`kind-chip-btn ${kindFilter === 'Đúng / Sai 4 ý' ? 'is-active' : ''}`}
                    onClick={() => setKindFilter('Đúng / Sai 4 ý')}
                  >
                    Đúng / Sai
                  </button>
                  <button
                    type="button"
                    className={`kind-chip-btn ${kindFilter === 'Trả lời ngắn' ? 'is-active' : ''}`}
                    onClick={() => setKindFilter('Trả lời ngắn')}
                  >
                    Trả lời ngắn
                  </button>
                  <button
                    type="button"
                    className={`kind-chip-btn ${kindFilter === 'Điền khuyết' ? 'is-active' : ''}`}
                    onClick={() => setKindFilter('Điền khuyết')}
                  >
                    Điền khuyết
                  </button>
                  <button
                    type="button"
                    className={`kind-chip-btn ${kindFilter === 'Tự luận' ? 'is-active' : ''}`}
                    onClick={() => setKindFilter('Tự luận')}
                  >
                    Tự luận
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* DANH SÁCH THẺ CÂU HỎI TRỰC QUAN */}
          <div className="bank-list">
            {visibleBank.length === 0 ? (
              <div className="empty-panel" style={{ padding: '30px 10px', textAlign: 'center' }}>
                <Icon name="search" size={28} className="muted" />
                <p className="muted" style={{ margin: '8px 0 0' }}>
                  Không tìm thấy câu hỏi phù hợp với cây học liệu và bộ lọc đang chọn.
                </p>
              </div>
            ) : (
              visibleBank.map((q, qIdx) => {
                const on = picked.includes(q.id)
                const isEditing = editingId === q.id
                const ansOpen = !!shownAns[q.id]
                const isPart1 = q.kind === 'Trắc nghiệm nhiều lựa chọn'
                const isPart2 = q.kind === 'Đúng / Sai 4 ý'
                const isPart3 = q.kind === 'Trả lời ngắn'
                const isFillBlank = q.kind === 'Điền khuyết'
                const isEssay = q.kind === 'Tự luận'
                const qScore = getQuestionScore(q.id)

                return (
                  <div key={q.id} className={`bank-item-card ${on ? 'is-on' : ''}`}>
                    <div className="bank-card-top">
                      {/* CUSTOM ANIMATED CHECKBOX CHO TỪNG CÂU HỎI */}
                      <label className="bank-card-meta">
                        <div className="custom-check-box-wrapper">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() =>
                              setPicked((p) =>
                                p.includes(q.id) ? p.filter((x) => x !== q.id) : [...p, q.id]
                              )
                            }
                          />
                          <span className="custom-check-box-indicator">
                            <Icon name="check" size={11} className="check-svg" />
                          </span>
                        </div>
                        <span className="pill is-ok">{q.source}</span>
                        <span className="pill">{q.topic}</span>
                        {/* Nhãn loại câu trong 5 loại */}
                        <span
                          className={`pill ${
                            isPart1
                              ? 'is-teal'
                              : isPart2
                              ? 'is-warn'
                              : isFillBlank
                              ? 'is-blue'
                              : isEssay
                              ? 'is-amber'
                              : 'is-purple'
                          }`}
                        >
                          {examType === 'thpt_standard'
                            ? isPart1
                              ? 'Phần I: Trắc nghiệm'
                              : isPart2
                              ? 'Phần II: Đúng / Sai'
                              : isFillBlank
                              ? 'Điền khuyết'
                              : isEssay
                              ? 'Tự luận'
                              : 'Phần III: Trả lời ngắn'
                            : q.kind}
                        </span>

                        {/* Nút khóa không đảo phương án A-D cho câu trắc nghiệm (AL-03) */}
                        {isPart1 && (
                          <button
                            type="button"
                            className={`btn-lock-toggle ${q.lockOptions ? 'is-locked' : ''} motion-press`}
                            onClick={(e) => {
                              e.preventDefault()
                              toggleLockOptions(q.id)
                            }}
                            title={
                              q.lockOptions
                                ? 'Phương án A-B-C-D đang khóa cố định, không bị đảo thứ tự ở bất kỳ mã đề nào'
                                : 'Bấm để khóa cố định thứ tự phương án A-B-C-D (dành cho câu có Cả A và B)'
                            }
                          >
                            <Icon name="shield" size={12} />
                            <span>{q.lockOptions ? 'Khóa đảo A-D' : 'Đang cho đảo'}</span>
                          </button>
                        )}
                      </label>

                      <div className="bank-card-actions">
                        {/* Ô nhập điểm câu lẻ nếu ở chế độ tự nhập điểm */}
                        {examType === 'normal' && scoreMode === 'custom' && on && (
                          <div className="q-custom-score-badge">
                            <span>Điểm:</span>
                            <input
                              type="number"
                              step="0.25"
                              min={0}
                              value={customQuestionScores[q.id] ?? 1.0}
                              onChange={(e) =>
                                handleUpdateCustomScore(q.id, parseFloat(e.target.value) || 0)
                              }
                            />
                            <span>đ</span>
                          </div>
                        )}

                        <button
                          type="button"
                          className="btn-secondary btn-sm motion-press"
                          onClick={() => setShownAns((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                        >
                          <Icon name="eye" size={13} /> {ansOpen ? 'Ẩn đáp án' : 'Xem đáp án'}
                        </button>
                        {!isEditing && (
                          <button
                            type="button"
                            className="btn-secondary btn-sm motion-press"
                            onClick={() => startEdit(q)}
                          >
                            <Icon name="edit" size={13} /> Sửa
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="inline-q-edit">
                        <label className="field">
                          <span>Nội dung câu hỏi</span>
                          <textarea
                            rows={3}
                            value={editStem}
                            onChange={(e) => setEditStem(e.target.value)}
                          />
                        </label>
                        <label className="field">
                          <span>Đáp án &amp; lời giải</span>
                          <input
                            value={editAnswer}
                            onChange={(e) => setEditAnswer(e.target.value)}
                          />
                        </label>
                        <div className="row-end" style={{ gap: '8px' }}>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            onClick={() => setEditingId(null)}
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            onClick={() => saveQuestionEdit(q.id)}
                          >
                            <Icon name="save" size={13} /> Lưu câu hỏi
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bank-q-content-box">
                        <div className="bank-q-stem">
                          <strong>Câu {qIdx + 1}.</strong> {renderMathMarkdown(q.stem)}
                          <span className="small muted font-normal" style={{ marginLeft: '6px' }}>
                            ({qScore} điểm)
                          </span>
                        </div>

                        {q.image && (
                          <div className="bank-q-image-container">
                            <img
                              src={q.image}
                              alt={q.imageCaption || 'Hình minh họa câu hỏi'}
                              className="bank-q-img"
                              onClick={() => setZoomImage({ src: q.image!, caption: q.imageCaption })}
                            />
                            {q.imageCaption && (
                              <span
                                className="bank-q-img-caption"
                                onClick={() => setZoomImage({ src: q.image!, caption: q.imageCaption })}
                              >
                                🔍 {q.imageCaption} (Bấm vào ảnh để phóng to)
                              </span>
                            )}
                          </div>
                        )}

                        {/* HIỂN THỊ PHƯƠNG ÁN THEO 5 LOẠI CÂU HỎI */}
                        {isPart1 && (
                          <div className="bank-q-options-grid">
                            {q.options.map((opt, oi) => {
                              const letters = ['A', 'B', 'C', 'D']
                              const letter = letters[oi]
                              const correctOpt = getOriginalCorrectOption(q)
                              const isCorrect = ansOpen && opt === correctOpt

                              return (
                                <div
                                  key={oi}
                                  className={`bank-opt-item ${isCorrect ? 'is-correct' : ''}`}
                                >
                                  <span className="opt-letter">{letter}.</span>
                                  <span className="opt-text">{renderMathMarkdown(opt)}</span>
                                  {isCorrect && (
                                    <Icon name="check" size={13} className="opt-check-icon" />
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {isPart2 && (
                          <div className="bank-tf-options-list">
                            {q.options.map((opt, oi) => {
                              const tfStatus = getTfItemStatus(q, oi)
                              return (
                                <div key={oi} className="bank-tf-item">
                                  <span className="tf-text">{renderMathMarkdown(opt)}</span>
                                  {ansOpen && (
                                    <span
                                      className={`tf-badge ${
                                        tfStatus === 'Đúng' ? 'is-true' : 'is-false'
                                      }`}
                                    >
                                      {tfStatus}
                                    </span>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}

                        {isPart3 && (
                          <div className="bank-short-box">
                            <span className="small muted">
                              Phương thức trả lời: Điền số hoặc cụm từ ngắn
                            </span>
                            {ansOpen && (
                              <div className="short-ans-reveal">
                                <strong>Đáp số chuẩn:</strong> {renderMathMarkdown(getShortKeyString(q))}
                              </div>
                            )}
                          </div>
                        )}

                        {isFillBlank && (
                          <div className="bank-fill-blank-box">
                            <div className="fill-blank-tags">
                              <span className="small muted">Chỗ trống cần điền:</span>
                              {q.options.map((opt, oi) => (
                                <span key={oi} className="fill-blank-chip">
                                  {renderMathMarkdown(opt)}
                                </span>
                              ))}
                            </div>
                            {ansOpen && (
                              <div className="short-ans-reveal" style={{ marginTop: '6px' }}>
                                <strong>Từ khóa chuẩn:</strong> {renderMathMarkdown(q.answer)}
                              </div>
                            )}
                          </div>
                        )}

                        {isEssay && (
                          <div className="bank-essay-box">
                            <div className="essay-prompt-note">
                              <Icon name="edit" size={13} />
                              <span>Học sinh trình bày tự luận ra giấy, chụp ảnh nộp lên hệ thống</span>
                            </div>
                            {ansOpen && (
                              <div className="short-ans-reveal" style={{ marginTop: '6px' }}>
                                <strong>Hướng dẫn chấm &amp; Thang điểm:</strong> {renderMathMarkdown(q.answer)}
                              </div>
                            )}
                          </div>
                        )}

                        {/* GIẢI THÍCH CHI TIẾT KHI MỞ ĐÁP ÁN */}
                        {ansOpen && (
                          <div className="ans-reveal">
                            <Icon name="help" size={14} />
                            <div>
                              <strong>Lời giải chi tiết:</strong> {renderMathMarkdown(q.answer)}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* CỘT PHẢI: ĐỀ ĐANG SOẠN */}
        <ToolSheet open={toolsOpen} onClose={() => setToolsOpen(false)} title="Đề của anh" desktopClassName="exam-config-col">
          <section className="panel exam-draft-panel">
            <h3 className="exam-draft-heading">Đề của anh</h3>
            <label className="field">
              <span>Tên đề</span>
              <textarea rows={2} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>

            <div>
              <strong className="exam-draft-total">{selectedList.length} câu · {formatScore(estimatedTotalScore)}/10 điểm</strong>
              {examType === 'thpt_standard' && (
                <small className="muted">Phần I: {part1Selected.length} · II: {part2Selected.length} · III: {part3Selected.length}</small>
              )}
              {selectedList.length > 0 && estimatedTotalScore !== 10 && (
                <p className="exam-score-warn" role="alert">
                  <Icon name="alertCircle" size={14} /> Tổng điểm đang là {formatScore(estimatedTotalScore)}, chưa bằng 10.
                </p>
              )}
            </div>

            <div className="field">
              <span>Số mã đề</span>
              <div className="segment-pills-row">
                {([1, 2, 4] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`segment-btn ${variantCount === n ? 'is-active' : ''}`}
                    aria-pressed={variantCount === n}
                    onClick={() => setVariantCount(n)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {variantCount === 1 && <small className="muted">1 mã: giữ nguyên thứ tự câu và phương án.</small>}
            </div>

            <button type="button" className="btn-primary exam-full-cta motion-press" onClick={assignOnline}>
              <Icon name="send" size={16} /> Trộn và giao lớp
            </button>
            <button type="button" className="btn-link exam-print-link" onClick={openPrint}>
              <Icon name="printer" size={14} /> In giấy
            </button>

            <details className="exam-draft-options">
              <summary>Tuỳ chọn đề</summary>
              <label className="field">
                <span>Kiểu đề</span>
                <select
                  value={examType === 'normal' ? 'normal' : subjectType}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v === 'normal') return setExamType('normal')
                    setExamType('thpt_standard')
                    setSubjectType(v as SubjectType)
                  }}
                >
                  <option value="physics_chem">Chuẩn Bộ 2025: Vật lí / Hóa</option>
                  <option value="math">Chuẩn Bộ 2025: Toán</option>
                  <option value="normal">Kiểm tra thông thường</option>
                </select>
              </label>
              {examType === 'normal' && (
                <label className="field">
                  <span>Cách tính điểm</span>
                  <select value={scoreMode} onChange={(e) => setScoreMode(e.target.value as 'equal' | 'custom')}>
                    <option value="equal">Chia đều 10 điểm</option>
                    <option value="custom">Tự nhập điểm từng câu</option>
                  </select>
                </label>
              )}
              <label className="field">
                <span>Phân loại (trong Kho)</span>
                <select value={kind} onChange={(e) => setKind(e.target.value as LibraryMaterial['type'])}>
                  <option value="Bài kiểm tra 15 phút / 1 tiết">Kiểm tra 15 phút / 1 tiết</option>
                  <option value="Bài tự luyện về nhà">Bài tự luyện về nhà</option>
                  <option value="Đề thi thử THPT">Đề thi thử THPT</option>
                </select>
              </label>
              <label className="field">
                <span>Thời gian làm bài (phút)</span>
                <input type="number" min={0} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
              </label>
              <label className="assign-check">
                <input type="checkbox" checked={shuffleOpt} onChange={(e) => setShuffleOpt(e.target.checked)} />
                Đảo phương án A, B, C, D
              </label>
            </details>

            <p className="mock-note">Dữ liệu mẫu: chưa lưu thật.</p>
          </section>
        </ToolSheet>
      </div>
      <div className="compact-action-bar"><span><strong>{picked.length} câu</strong><small>{formatScore(estimatedTotalScore)}/10 điểm</small></span><button type="button" className="btn-primary" onClick={() => setToolsOpen(true)}>Trộn đề / Giao bài →</button></div>

      {assignOpen && (
        <AssignDialog
          title={title.trim()}
          initialClass={targetClass}
          initialMinutes={durationMinutes}
          onClose={() => {
            setAssignOpen(false)
            onToast('Chưa giao. Đề đã nằm trong Kho của tôi.')
          }}
          onConfirm={({ className, minutes, message }) => {
            setAssignOpen(false)
            setTargetClass(`Lớp ${className}`)
            setDurationMinutes(minutes)
            onToast(`${message} ${variantCount} mã đề, đề đã nằm trong Kho của tôi.`)
          }}
        />
      )}

      {/* MODAL XEM TRỌN VẸN MÃ ĐỀ & BẢNG ĐÁP ÁN MA TRẬN */}
      {modalOpen && variants.length > 0 && createPortal(
        <div
          className="modal-backdrop exam-print-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setModalOpen(false)}
        >
          <div className="modal-card modal-xl exam-preview-modal-card">
            {/* MODAL HEADER */}
            <div className="modal-head no-print">
              <div className="row-gap" style={{ gap: '10px' }}>
                <span className="title-badge compact-badge">
                  <Icon name="fileDoc" size={18} />
                </span>
                <div>
                  <h2 style={{ margin: 0, fontSize: '17px' }}>{title}</h2>
                  <p className="muted small" style={{ margin: '2px 0 0' }}>
                    {examType === 'thpt_standard'
                      ? subjectType === 'math'
                        ? 'Cấu trúc Toán THPT'
                        : 'Cấu trúc Vật lí / Hóa học THPT'
                      : 'Đề kiểm tra thông thường'}{' '}
                    · Thời gian: {durationMinutes ? `${durationMinutes} phút` : 'không giới hạn'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
              >
                <Icon name="close" size={18} />
              </button>
            </div>

            {/* 3 TAB CHUYỂN ĐỔI CHÍNH TRONG MODAL */}
            <div className="modal-subnav-bar no-print">
              <div className="subtabs-row">
                <button
                  type="button"
                  className={`subtab-pill ${modalTab === 'sheet' ? 'is-active' : ''}`}
                  onClick={() => setModalTab('sheet')}
                >
                  <Icon name="fileDoc" size={14} /> Đề in ({variants.length} mã)
                </button>
                <button
                  type="button"
                  className={`subtab-pill ${modalTab === 'matrix' ? 'is-active' : ''}`}
                  onClick={() => setModalTab('matrix')}
                >
                  <Icon name="sliders" size={14} /> Bảng đáp án
                </button>
                <button
                  type="button"
                  className={`subtab-pill ${modalTab === 'roster' ? 'is-active' : ''}`}
                  onClick={() => setModalTab('roster')}
                >
                  <Icon name="users" size={14} /> Mã đề theo học sinh
                </button>
              </div>

              <div className="row-gap" style={{ gap: '8px' }}>
                {modalTab === 'sheet' && (
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => setShowKeyInModal((v) => !v)}
                  >
                    <Icon name="eye" size={14} /> {showKeyInModal ? 'Ẩn lời giải' : 'Kèm lời giải'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={() => window.print()}
                >
                  <Icon name="printer" size={14} /> In / Xuất PDF
                </button>
              </div>
            </div>

            {/* TAB 1: ĐỀ THI IN ẤN */}
            {modalTab === 'sheet' && (
              <div className="modal-body exam-modal-scrollable">
                <div className="variant-switch-strip no-print">
                  <span className="small muted font-bold">CHỌN MÃ ĐỀ:</span>
                  <div className="row-gap" style={{ gap: '6px' }}>
                    {variants.map((v, i) => (
                      <button
                        key={v.code}
                        type="button"
                        className={`variant-code-btn ${activeVar === i ? 'is-active' : ''}`}
                        onClick={() => setActiveVar(i)}
                      >
                        Mã đề {v.code}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="exam-sheet-preview printable-report">
                  {/* HEADER ĐỀ THI CHUẨN SƯ PHẠM */}
                  <div className="exam-official-header">
                    <div className="exam-header-col-left">
                      <strong>TRUNG TÂM STUDY WITH DUY ANH</strong>
                      <span className="small">NĂM HỌC 2026 - 2027</span>
                      <div className="exam-official-line" />
                    </div>
                    <div className="exam-header-col-right">
                      <h3 className="exam-official-title">{title.toUpperCase()}</h3>
                      <span className="small muted">
                        {examType === 'thpt_standard'
                          ? subjectType === 'math'
                            ? 'Môn: Toán học'
                            : 'Môn: Vật lí'
                          : 'Bài kiểm tra kiến thức'}{' '}
                        · Thời gian: {durationMinutes ? `${durationMinutes} phút` : 'không giới hạn'}
                      </span>
                      <div className="exam-code-badge">
                        MÃ ĐỀ THI: <strong>{variants[activeVar]?.code}</strong>
                      </div>
                    </div>
                  </div>

                  {/* KHUNG THÔNG TIN THÍ SINH */}
                  <div className="exam-student-info-box">
                    <div className="student-info-row">
                      <span>Họ và tên thí sinh: ............................................................................................</span>
                      <span>Lớp: ....................</span>
                    </div>
                    <div className="student-info-row">
                      <span>Số báo danh: .....................................................</span>
                      <span>Phòng thi: .......................................................</span>
                    </div>
                  </div>

                  {/* NỘI DUNG ĐỀ THI: CHIA 3 PHẦN NẾU THPT, ĐÁNH SỐ LIÊN TỤC NẾU BÀI THƯỜNG */}
                  {variants[activeVar] && (
                    <div className="exam-sections-content">
                      {examType === 'thpt_standard' ? (
                        <>
                          {/* PHẦN I: TRẮC NGHIỆM */}
                          {variants[activeVar].part1Items.length > 0 && (
                            <div className="exam-part-block">
                              <div className="exam-part-title-bar">
                                <strong>PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN</strong>
                                <small className="muted font-normal">
                                  Thí sinh trả lời từ câu 1 đến câu {variants[activeVar].part1Items.length}.
                                  Mỗi câu hỏi chỉ chọn một phương án.
                                </small>
                              </div>
                              <div className="exam-questions-list">
                                {variants[activeVar].part1Items.map((q, idx) => (
                                  <div key={q.id} className="exam-print-q-item">
                                    <div className="print-q-stem">
                                      <strong>Câu {idx + 1}.</strong> {renderMathMarkdown(q.stem)}
                                    </div>
                                    {q.image && (
                                      <div className="print-q-image-box">
                                        <img src={q.image} alt="Hình minh họa" className="print-q-img" />
                                        {q.imageCaption && (
                                          <span className="print-q-caption">{q.imageCaption}</span>
                                        )}
                                      </div>
                                    )}
                                    <div className="print-opts-grid">
                                      {q.options.map((opt, oi) => {
                                        const l = ['A', 'B', 'C', 'D'][oi]
                                        const isKey = showKeyInModal && l === q.newCorrectLetter
                                        return (
                                          <div
                                            key={oi}
                                            className={`print-opt-col ${isKey ? 'is-key-opt' : ''}`}
                                          >
                                            <strong className="print-opt-letter">{l}.</strong>
                                            <span>{renderMathMarkdown(opt)}</span>
                                          </div>
                                        )
                                      })}
                                    </div>
                                    {showKeyInModal && (
                                      <div className="print-key-note">
                                        <strong>Đáp án: {renderMathMarkdown(q.newCorrectLetter)}</strong> · {renderMathMarkdown(q.answer)}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* PHẦN II: ĐÚNG SAI */}
                          {variants[activeVar].part2Items.length > 0 && (
                            <div className="exam-part-block">
                              <div className="exam-part-title-bar">
                                <strong>PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI</strong>
                                <small className="muted font-normal">
                                  Thí sinh trả lời từ câu 1 đến câu {variants[activeVar].part2Items.length}.
                                  Trong mỗi ý a), b), c), d) ở mỗi câu, chọn Đúng hoặc Sai.
                                </small>
                              </div>
                              <div className="exam-questions-list">
                                {variants[activeVar].part2Items.map((q, idx) => (
                                  <div key={q.id} className="exam-print-q-item">
                                    <div className="print-q-stem">
                                      <strong>Câu {idx + 1}.</strong> {renderMathMarkdown(q.stem)}
                                    </div>
                                    {q.image && (
                                      <div className="print-q-image-box">
                                        <img src={q.image} alt="Hình minh họa" className="print-q-img" />
                                        {q.imageCaption && (
                                          <span className="print-q-caption">{q.imageCaption}</span>
                                        )}
                                      </div>
                                    )}
                                    <div className="print-tf-table">
                                      {q.options.map((opt, oi) => {
                                        const tf = getTfItemStatus(q, oi)
                                        return (
                                          <div key={oi} className="print-tf-row">
                                            <span className="print-tf-text">{renderMathMarkdown(opt)}</span>
                                            <div className="print-tf-choice-cells">
                                              <span className="tf-box">Đ</span>
                                              <span className="tf-box">S</span>
                                              {showKeyInModal && (
                                                <span
                                                  className={`tf-key-pill ${
                                                    tf === 'Đúng' ? 'is-true' : 'is-false'
                                                  }`}
                                                >
                                                  Đáp án: {tf}
                                                </span>
                                              )}
                                            </div>
                                          </div>
                                        )
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* PHẦN III: TRẢ LỜI NGẮN */}
                          {variants[activeVar].part3Items.length > 0 && (
                            <div className="exam-part-block">
                              <div className="exam-part-title-bar">
                                <strong>PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN</strong>
                                <small className="muted font-normal">
                                  Thí sinh trả lời từ câu 1 đến câu {variants[activeVar].part3Items.length}.
                                  Điền đáp số vào ô trống tương ứng.
                                </small>
                              </div>
                              <div className="exam-questions-list">
                                {variants[activeVar].part3Items.map((q, idx) => (
                                  <div key={q.id} className="exam-print-q-item">
                                    <div className="print-short-row">
                                      <div className="print-q-stem" style={{ margin: 0, flex: 1 }}>
                                        <strong>Câu {idx + 1}.</strong> {renderMathMarkdown(q.stem)}
                                      </div>
                                      <div className="print-answer-blank">
                                        <span className="blank-label">ĐÁP SỐ:</span>
                                        <div className="blank-line" />
                                      </div>
                                    </div>
                                    {q.image && (
                                      <div className="print-q-image-box">
                                        <img src={q.image} alt="Hình minh họa" className="print-q-img" />
                                        {q.imageCaption && (
                                          <span className="print-q-caption">{q.imageCaption}</span>
                                        )}
                                      </div>
                                    )}
                                    {showKeyInModal && (
                                      <div className="print-key-note" style={{ marginTop: '6px' }}>
                                        <strong>Đáp số chuẩn:</strong> {renderMathMarkdown(getShortKeyString(q))} · {renderMathMarkdown(q.answer)}
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        // BÀI TẬP BÌNH THƯỜNG: ĐÁNH SỐ LIÊN TỤC TỪ CÂU 1 ĐẾN N
                        <div className="exam-part-block">
                          <div className="exam-questions-list">
                            {variants[activeVar].items.map((q, idx) => (
                              <div key={q.id} className="exam-print-q-item">
                                <div className="print-q-stem">
                                  <strong>Câu {idx + 1}.</strong> {renderMathMarkdown(q.stem)}{' '}
                                  <span className="small muted font-normal">
                                    ({q.customScore ?? 1.0} điểm)
                                  </span>
                                </div>
                                {q.image && (
                                  <div className="print-q-image-box">
                                    <img src={q.image} alt="Hình minh họa" className="print-q-img" />
                                    {q.imageCaption && (
                                      <span className="print-q-caption">{q.imageCaption}</span>
                                    )}
                                  </div>
                                )}

                                {q.kind === 'Trắc nghiệm nhiều lựa chọn' && (
                                  <div className="print-opts-grid">
                                    {q.options.map((opt, oi) => {
                                      const l = ['A', 'B', 'C', 'D'][oi]
                                      const isKey = showKeyInModal && l === q.newCorrectLetter
                                      return (
                                        <div
                                          key={oi}
                                          className={`print-opt-col ${isKey ? 'is-key-opt' : ''}`}
                                        >
                                          <strong className="print-opt-letter">{l}.</strong>
                                          <span>{renderMathMarkdown(opt)}</span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}

                                {q.kind === 'Đúng / Sai 4 ý' && (
                                  <div className="print-tf-table">
                                    {q.options.map((opt, oi) => {
                                      const tf = getTfItemStatus(q, oi)
                                      return (
                                        <div key={oi} className="print-tf-row">
                                          <span className="print-tf-text">{renderMathMarkdown(opt)}</span>
                                          <div className="print-tf-choice-cells">
                                            <span className="tf-box">Đ</span>
                                            <span className="tf-box">S</span>
                                            {showKeyInModal && (
                                              <span
                                                className={`tf-key-pill ${
                                                  tf === 'Đúng' ? 'is-true' : 'is-false'
                                                }`}
                                              >
                                                Đáp án: {tf}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      )
                                    })}
                                  </div>
                                )}

                                {q.kind === 'Trả lời ngắn' && (
                                  <div className="print-short-row">
                                    <div className="print-answer-blank">
                                      <span className="blank-label">ĐÁP SỐ:</span>
                                      <div className="blank-line" />
                                    </div>
                                  </div>
                                )}

                                {showKeyInModal && (
                                  <div className="print-key-note">
                                    <strong>Đáp án: {renderMathMarkdown(q.newCorrectLetter)}</strong> · {renderMathMarkdown(q.answer)}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="exam-official-footer">
                    <span>---------- HẾT ----------</span>
                    <small className="muted">Cán bộ coi thi không giải thích gì thêm.</small>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: BẢNG ĐÁP ÁN MA TRẬN ĐỐI CHIẾU */}
            {modalTab === 'matrix' && (
              <div className="modal-body exam-modal-scrollable">
                <div className="matrix-key-card printable-report">
                  <div className="matrix-key-head">
                    <div>
                      <h3 style={{ margin: 0 }}>Bảng đáp án ma trận đối chiếu ({variants.length} mã đề)</h3>
                      <strong className="print-only">{title}</strong>
                      <p className="small muted" style={{ margin: '3px 0 0' }}>
                        Dùng để chấm bài giấy nhanh hoặc đối chiếu câu hỏi tương đương giữa các mã đề.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm no-print"
                      onClick={() => onToast('Đã sao chép bảng ma trận đáp án vào bộ nhớ tạm.')}
                    >
                      <Icon name="edit" size={13} /> Sao chép bảng
                    </button>
                  </div>

                  <div className="matrix-key-table-wrap">
                    <table className="matrix-key-table">
                      <thead>
                        <tr>
                          <th style={{ width: '60px' }}>STT gốc</th>
                          <th>Chủ đề &amp; Nội dung câu hỏi</th>
                          <th style={{ width: '130px' }}>Phân loại</th>
                          {variants.map((v) => (
                            <th key={v.code} style={{ width: '110px', textAlign: 'center' }}>
                              MÃ ĐỀ {v.code}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {selectedList.map((origQ, qIdx) => {
                          const isP1 = origQ.kind === 'Trắc nghiệm nhiều lựa chọn'
                          const isP2 = origQ.kind === 'Đúng / Sai 4 ý'

                          return (
                            <tr key={origQ.id}>
                              <td style={{ fontWeight: 700, textAlign: 'center' }}>#{qIdx + 1}</td>
                              <td>
                                <strong style={{ color: 'var(--ink)' }}>{origQ.topic}</strong>
                                <div className="small muted matrix-stem">{renderMathMarkdown(origQ.stem)}</div>
                              </td>
                              <td>
                                <span
                                  className={`pill ${
                                    isP1 ? 'is-teal' : isP2 ? 'is-warn' : 'is-purple'
                                  }`}
                                  style={{ fontSize: '10.5px' }}
                                >
                                  {examType === 'thpt_standard'
                                    ? isP1
                                      ? 'Phần I'
                                      : isP2
                                      ? 'Phần II'
                                      : 'Phần III'
                                    : origQ.kind}
                                </span>
                              </td>
                              {variants.map((v) => {
                                const foundItem = v.items.find((item) => item.id === origQ.id)
                                if (!foundItem) return <td key={v.code}>-</td>

                                return (
                                  <td
                                    key={v.code}
                                    style={{
                                      textAlign: 'center',
                                      fontWeight: 700,
                                      background: 'rgba(13, 148, 136, 0.03)',
                                    }}
                                  >
                                    <div className="matrix-cell-key">
                                      <span className="cell-q-order">
                                        {examType === 'thpt_standard'
                                          ? `${isP1 ? 'P.I' : isP2 ? 'P.II' : 'P.III'} · Câu ${foundItem.newOrderNo}`
                                          : `Câu ${foundItem.newOrderNo}`}
                                      </span>
                                      <strong className="cell-q-ans">
                                        {renderMathMarkdown(foundItem.newCorrectLetter)}
                                      </strong>
                                    </div>
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PHÂN BỔ MÃ ĐỀ THEO DANH SÁCH LỚP */}
            {modalTab === 'roster' && (
              <div className="modal-body exam-modal-scrollable">
                <div className="roster-assign-card printable-report">
                  <div className="roster-assign-head">
                    <div>
                      <h3 style={{ margin: 0 }}>Danh sách phát mã đề — {targetClass}</h3>
                      <p className="small muted" style={{ margin: '3px 0 0' }}>
                        Mã đề được tự động phân bổ xen kẽ vòng tròn. Hai học sinh cạnh nhau không cùng mã đề.
                      </p>
                    </div>
                    <label className="no-print roster-class-pick">
                      Lớp
                      <select value={targetClass} onChange={(e) => setTargetClass(e.target.value)}>
                        {[...new Set(['Lớp 12A1', 'Lớp 8A', 'Lớp 8B', targetClass])].map((c) => (
                          <option key={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="btn-secondary btn-sm no-print"
                      onClick={() => {
                        const codes = variants.map((v) => v.code)
                        const newMap: Record<string, string> = {}
                        classStudents.forEach((st, i) => {
                          newMap[st.id] = codes[(i + 1) % codes.length]
                        })
                        setStudentVariantMap(newMap)
                        onToast('Đã đảo lại phân bổ mã đề xen kẽ cho toàn bộ lớp.')
                      }}
                    >
                      <Icon name="shuffle" size={13} /> Đảo lại mã đề cả lớp
                    </button>
                  </div>

                  <div className="roster-table-wrap">
                    <table className="roster-table">
                      <thead>
                        <tr>
                          <th style={{ width: '50px' }}>STT</th>
                          <th>Họ và tên học sinh</th>
                          <th style={{ width: '90px' }}>Lớp</th>
                          <th style={{ width: '130px' }}>Số điện thoại</th>
                          <th style={{ width: '180px', textAlign: 'center' }}>Mã đề được phát</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classStudents.map((st, i) => {
                          const assignedCode =
                            studentVariantMap[st.id] || variants[i % variants.length]?.code || '101'

                          return (
                            <tr key={st.id}>
                              <td style={{ textAlign: 'center' }}>{i + 1}</td>
                              <td>
                                <strong>{st.name}</strong>
                                <span className="small muted" style={{ display: 'block' }}>
                                  Mã HS: {st.id}
                                </span>
                              </td>
                              <td>{targetClass}</td>
                              <td>{st.phone}</td>
                              <td style={{ textAlign: 'center' }}>
                                <select
                                  value={assignedCode}
                                  onChange={(e) =>
                                    setStudentVariantMap((prev) => ({
                                      ...prev,
                                      [st.id]: e.target.value,
                                    }))
                                  }
                                  className="roster-code-select"
                                >
                                  {variants.map((v) => (
                                    <option key={v.code} value={v.code}>
                                      Mã đề {v.code}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

          </div>
        </div>,
        document.body
      )}

      {/* POPUP PHÓNG TO HÌNH ẢNH CÂU HỎI (LIGHTBOX MODAL) */}
      {zoomImage && (
        <div
          className="image-lightbox-overlay"
          onClick={() => setZoomImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="image-lightbox-card" onClick={(e) => e.stopPropagation()}>
            <div className="image-lightbox-head">
              <span className="lightbox-title">
                {zoomImage.caption || 'Hình vẽ minh họa câu hỏi'}
              </span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setZoomImage(null)}
                aria-label="Đóng"
              >
                <Icon name="close" size={16} />
              </button>
            </div>
            <div className="image-lightbox-body">
              <img src={zoomImage.src} alt="Chi tiết hình vẽ" className="lightbox-full-img" />
            </div>
            <div className="image-lightbox-footer">
              <small className="muted">
                Kiểm tra chi tiết các trục tọa độ, đồ thị và vạch chia thông số
              </small>
              <button type="button" className="btn-primary btn-sm" onClick={() => setZoomImage(null)}>
                Đóng xem ảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
