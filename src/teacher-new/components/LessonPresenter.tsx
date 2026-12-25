import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import type { LibraryDetail, TeacherData } from '../../lib/teacherData'
import { useTheme } from '../../lib/theme.js'
import { useAsync } from '../../lib/useAsync.js'
import {
  FONT_STEPS,
  PHONE,
  anchorAtLine,
  exitPresenterFullscreen,
  hasPresentableText,
  lineOfAnchor,
  pageAtAnchor,
  readLessonProgress,
  readPresenterFontStep,
  readPresenterMode,
  requestPresenterFullscreen,
  resolveEscapeAction,
  stepPageIndex,
  stripLeadingNumber,
  writeLessonProgress,
  writePresenterFontStep,
  writePresenterMode,
  type FlowBlock,
  type LessonAnchor,
  type PaginatedLesson,
  type PresenterMode,
} from '../utils/lessonPresenter'
import { paginateLesson } from '../utils/paginateLesson'
import '../styles/lesson-presenter.css'

// Kiểu Kéo xuống: khoảng trống phía trên khi nhảy tới một mục, bằng padding-top của .lp-flow.
const FLOW_TOP = 20

/** Vị trí các khối so với đầu vùng cuộn, theo thứ tự đọc; `first` là mục đầu tiên có trong vùng. */
function flowBlocks(el: HTMLElement, first = 0): FlowBlock[] {
  const base = el.getBoundingClientRect().top - el.scrollTop
  return [...el.children].flatMap((wrap, i) =>
    [wrap, ...[...wrap.querySelectorAll('[data-block]')].filter((n) => !n.querySelector('[data-block]'))].map((node) => {
      const { top, height } = node.getBoundingClientRect()
      const heading = node === wrap
      return { section: first + i, block: heading ? 0 : Number((node as HTMLElement).dataset.block), top: top - base, height, heading }
    }),
  )
}

function reducedMotion() {
  return document.documentElement.dataset.motion === 'reduced' || matchMedia('(prefers-reduced-motion: reduce)').matches
}

export interface LessonPresenterProps {
  source: Pick<TeacherData, 'libraryDetail'>
  lessonId: string
  /** Tên dự phòng trong lúc đang nạp chi tiết bài giảng. */
  lessonTitle?: string
  /** Mã người dùng để tách khóa nhớ vị trí chiếu trong localStorage. */
  userId?: string | null
  onExit: () => void
  /** Mở hộp "Xem nội dung" khi bài không có chữ nhưng có file đính kèm / video. */
  onOpenReader?: () => void
}

export default function LessonPresenter({
  source,
  lessonId,
  lessonTitle = '',
  userId,
  onExit,
  onOpenReader,
}: LessonPresenterProps) {
  const headingId = useId()
  const tocButtonId = useId()
  const theme = useTheme()

  const { data: detail, loading: fetching, error: fetchError, reload } = useAsync(
    () => source.libraryDetail('lesson', lessonId),
    [lessonId],
  ) as {
    data: LibraryDetail | null
    loading: boolean
    error: string | null
    reload: () => void
  }

  const lesson = !fetching && !fetchError && detail?.kind === 'lesson' ? detail : null
  const displayTitle = lesson?.title || lessonTitle || 'Chiếu bài giảng'
  const hasText = Boolean(lesson && hasPresentableText(lesson.content_md))

  const [paginated, setPaginated] = useState<PaginatedLesson | null>(null)
  const [paginating, setPaginating] = useState(false)
  const [paginateError, setPaginateError] = useState('')
  const [paginateAttempt, setPaginateAttempt] = useState(0)
  const [index, setIndex] = useState(0)
  const [fontStep, setFontStep] = useState<number>(() => readPresenterFontStep())
  // Xét cỡ màn một lần lúc mở: xoay máy không tự đổi kiểu xem.
  const [mode, setMode] = useState<PresenterMode>(() =>
    readPresenterMode(typeof window !== 'undefined' && Boolean(window.matchMedia?.(PHONE).matches)),
  )
  const flow = mode === 'cuon'
  const [flowPct, setFlowPct] = useState(0)
  const [viewport, setViewport] = useState(0)
  const [toc, setToc] = useState(false)
  const [image, setImage] = useState<{ src: string; caption: string } | null>(null)
  const [scrollState, setScrollState] = useState({ up: false, down: false })
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  )

  const dialogRef = useRef<HTMLDialogElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const tocRef = useRef<HTMLElement>(null)
  const tocBtnRef = useRef<HTMLButtonElement>(null)
  const imageRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const anchorRef = useRef<LessonAnchor>(
    readLessonProgress(lessonId, userId) ?? { section: 0, block: 0 },
  )
  const wasFullscreen = useRef(
    typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  )
  const glideRef = useRef({ top: 0, at: -Infinity })
  const exitingRef = useRef(false)
  const lastEscTime = useRef(0)
  const onExitRef = useRef(onExit)
  onExitRef.current = onExit
  const tocStateRef = useRef(toc)
  tocStateRef.current = toc
  const imageStateRef = useRef(image)
  imageStateRef.current = image

  const pages = paginated?.pages ?? []
  const page = pages[index]
  const scrolls = flow || Boolean(page?.scroll)
  // Giữ nguyên object: React 19 ghi lại innerHTML mỗi khi object đổi, kể cả khi chữ không đổi.
  const html = useMemo(
    () => ({ __html: (flow ? paginated?.pages.map((p) => p.html).join('') : paginated?.pages[index]?.html) ?? '' }),
    [flow, paginated, flow ? 0 : index],
  )
  const sectionCount = paginated?.sectionCount ?? (paginated?.sections.filter((s) => !s.intro).length || 0)
  const currentSection = paginated && page ? paginated.sections[page.section] : null
  const screenNum = page?.screen ?? 1
  const screenTotal = page?.screenTotal ?? 1
  const cleanTitle = currentSection ? stripLeadingNumber(currentSection.title) : ''
  const sectionPickerText = currentSection
    ? currentSection.intro
      ? 'Mở đầu'
      : `Mục ${currentSection.number}/${sectionCount} · ${cleanTitle}`
    : ''
  const progressSections = paginated
    ? sectionCount > 0
      ? paginated.sections.filter((s) => !s.intro)
      : paginated.sections
    : []
  const isBusy = fetching || paginating || (hasText && !paginated && !paginateError)
  const ready = !isBusy && !fetchError && Boolean(lesson) && hasText && pages.length > 0

  const handleExit = useCallback(() => {
    if (exitingRef.current) return
    exitingRef.current = true
    wasFullscreen.current = false
    exitPresenterFullscreen()
    onExitRef.current()
  }, [])

  const handleOpenReader = useCallback(() => {
    if (exitingRef.current) return
    exitingRef.current = true
    wasFullscreen.current = false
    exitPresenterFullscreen()
    if (onOpenReader) onOpenReader()
    else onExitRef.current()
  }, [onOpenReader])

  const syncScroll = useCallback(() => {
    const el = stageRef.current
    if (!scrolls || !el) {
      setScrollState((prev) => (prev.up || prev.down ? { up: false, down: false } : prev))
      return
    }
    const up = el.scrollTop > 2
    const down = el.scrollTop + el.clientHeight < el.scrollHeight - 3
    setScrollState((prev) => (prev.up === up && prev.down === down ? prev : { up, down }))
  }, [scrolls])

  const saveProgress = useCallback(() => {
    if (!paginated || !page) return
    let anchor: LessonAnchor = { section: page.section, block: page.block }
    const el = stageRef.current
    if (flow) {
      if (!el) return
      const blocks = flowBlocks(el)
      const last = blocks.findLast((b) => b.heading)
      // Cuộn hết bài thì chỗ đang xem là khối cuối, dù khối đó không lên tới mép trên.
      const bottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 3
      const line = bottom && last && el.scrollTop + FLOW_TOP > last.top + 3 ? Infinity : el.scrollTop + FLOW_TOP
      anchor = anchorAtLine(blocks, line)
      const head = blocks.find((b) => b.heading && b.section === anchor.section)
      setIndex(anchor.section)
      if (head) setFlowPct(Math.round(Math.min(1, (el.scrollTop + el.clientHeight - head.top) / head.height) * 100))
    } else if (page.scroll && el?.scrollTop) {
      // Màn có khối quá cao phải cuộn: nhớ cả chỗ đang đọc trong khối để đổi kiểu không bị lùi lại.
      const at = anchorAtLine(flowBlocks(el, page.section), el.scrollTop)
      if (at.offset !== undefined) anchor = at
    }
    anchorRef.current = anchor
    const sec = paginated.sections[anchor.section]
    writeLessonProgress(
      lessonId,
      {
        ...anchor,
        sectionNumber: sec?.intro ? 0 : (sec?.number ?? anchor.section + 1),
        sectionTotal: sectionCount,
        isIntro: Boolean(sec?.intro),
        screen: page.screen ?? 1,
        screenTotal: page.screenTotal ?? 1,
      },
      userId,
    )
  }, [paginated, page, flow, lessonId, sectionCount, userId])

  // Mở dialog ở Top Layer ngay sau khi gắn DOM để vùng đo có kích thước thật.
  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      try {
        dialog.showModal()
      } catch {
        /* Môi trường không hỗ trợ showModal vẫn hiển thị phủ kín khung. */
      }
    }
    return () => {
      if (dialog?.open) {
        try {
          dialog.close()
        } catch {
          /* Bỏ qua */
        }
      }
    }
  }, [])

  useLayoutEffect(() => {
    writePresenterFontStep(fontStep)
  }, [fontStep])

  // Sắp trang trong cùng ngữ cảnh CSS với vùng hiển thị (.lp-root).
  useEffect(() => {
    if (!lesson || !hasText) {
      setPaginated(null)
      setPaginating(false)
      setPaginateError('')
      return
    }
    const controller = new AbortController()
    setPaginating(true)
    setPaginateError('')
    paginateLesson(lesson.content_md, rootRef.current, controller.signal, flow)
      .then((result) => {
        if (controller.signal.aborted) return
        setPaginated(result)
        setIndex(pageAtAnchor(result.pages, anchorRef.current))
        setPaginating(false)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setPaginateError(err instanceof Error ? err.message : 'Không thể sắp trang.')
        setPaginating(false)
      })
    return () => {
      controller.abort()
    }
  }, [lesson, hasText, flow, fontStep, viewport, theme, paginateAttempt])

  useEffect(() => {
    const onResize = () => setViewport((x) => x + 1)
    const onFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement)
      setIsFullscreen(active)
      if (active) wasFullscreen.current = true
      else if (wasFullscreen.current) {
        wasFullscreen.current = false
        handleExit()
      }
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('fullscreenchange', onFullscreenChange)
    }
  }, [handleExit])

  // Kiểu Kéo xuống: về chỗ đang xem sau khi dựng lại bài (mở bài, đổi kiểu, đổi cỡ chữ, xoay máy).
  useLayoutEffect(() => {
    const el = stageRef.current
    if (!flow || !ready || !el) return
    const anchor = anchorRef.current
    const restore = () => {
      el.scrollTop = lineOfAnchor(flowBlocks(el), anchor) - FLOW_TOP
      saveProgress()
      syncScroll()
      return el.scrollTop
    }
    const top = restore()
    // Ảnh vừa gắn chưa có chiều cao: ảnh xong thì căn lại, trừ khi người dùng đã cuộn.
    let stale = false
    void Promise.allSettled([...el.querySelectorAll('img')].map((img) => img.decode())).then(() => {
      if (!stale && el.scrollTop === top) restore()
    })
    return () => {
      stale = true
    }
  }, [flow, ready, paginated])

  useLayoutEffect(() => {
    if (flow) return
    if (!ready || !page || !stageRef.current) {
      syncScroll()
      return
    }
    const anchor = anchorRef.current
    stageRef.current.scrollTop =
      page.scroll && anchor.offset ? lineOfAnchor(flowBlocks(stageRef.current, page.section), anchor) : 0
    saveProgress()
    syncScroll()
  }, [flow, ready, paginated, index, page, saveProgress, syncScroll])

  useEffect(() => {
    if (ready && !toc && !image) {
      stageRef.current?.focus({ preventScroll: true })
    }
  }, [ready])

  const go = useCallback(
    (nextIndex: number) => {
      if (isBusy || !pages.length) return
      const clamped = Math.max(0, Math.min(pages.length - 1, nextIndex))
      const target = pages[clamped]
      if (!target) return
      if (flow) {
        glideRef.current.at = -Infinity
        const el = stageRef.current
        if (!el) return
        el.scrollTop = lineOfAnchor(flowBlocks(el), { section: clamped, block: 0 }) - FLOW_TOP
        saveProgress()
        syncScroll()
        return
      }
      anchorRef.current = { section: target.section, block: target.block }
      setIndex(clamped)
      if (clamped === index && stageRef.current) {
        stageRef.current.scrollTop = 0
        saveProgress()
        syncScroll()
      }
    },
    [isBusy, pages, index, flow, saveProgress, syncScroll],
  )

  const jumpSection = useCallback(
    (delta: number) => {
      if (!paginated || !page || isBusy) return
      const nextId = page.section + delta
      if (nextId < 0 || nextId >= paginated.sections.length) return
      go(paginated.sections[nextId].start)
    },
    [paginated, page, isBusy, go],
  )

  // Cuộn mượt cộng dồn: bấm nhanh nhiều lần vẫn đi đủ số lần bấm.
  const glide = useCallback((delta: number) => {
    const el = stageRef.current
    if (!el) return
    const now = performance.now()
    const from = now - glideRef.current.at < 400 ? glideRef.current.top : el.scrollTop
    const top = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, from + delta))
    glideRef.current = { top, at: now }
    el.scrollTo({ top, behavior: reducedMotion() ? 'instant' : 'smooth' })
  }, [])

  const advance = useCallback(
    (back = false) => {
      if (!page || isBusy) return
      const el = stageRef.current
      if (scrolls && el) {
        const more = back ? el.scrollTop > 2 : el.scrollTop + el.clientHeight < el.scrollHeight - 3
        if (more) {
          const step = (back ? -1 : 1) * el.clientHeight * 0.82
          if (flow) glide(step)
          else el.scrollBy({ top: step, behavior: 'instant' })
          saveProgress()
          syncScroll()
          return
        }
      }
      const next = stepPageIndex(index, pages.length, back ? -1 : 1)
      if (next !== index) go(next)
    },
    [page, isBusy, index, pages.length, flow, scrolls, glide, go, saveProgress, syncScroll],
  )

  function changeMode(next: PresenterMode) {
    if (next === mode) return
    saveProgress()
    const el = stageRef.current
    if (flow && el) {
      // Khối trên cùng chỉ còn ló vài dòng thì sang màn của khối ngay dưới, là khối đang đọc.
      const at = anchorAtLine(flowBlocks(el), el.scrollTop + el.clientHeight * 0.2)
      if (at.section === anchorRef.current.section && at.block > anchorRef.current.block) anchorRef.current = at
    }
    writePresenterMode(next)
    setPaginating(true)
    setMode(next)
  }

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        wasFullscreen.current = false
        await document.exitFullscreen()
        return
      }
      requestPresenterFullscreen()
    } catch {
      /* Bỏ qua khi trình duyệt hoặc iframe từ chối fullscreen. */
    }
  }, [])

  const closeImage = useCallback(() => {
    setImage(null)
    requestAnimationFrame(() => previousFocus.current?.focus({ preventScroll: true }))
  }, [])

  const toggleToc = useCallback((next?: boolean) => {
    setToc((prev) => {
      const value = typeof next === 'boolean' ? next : !prev
      if (!value) requestAnimationFrame(() => tocBtnRef.current?.focus({ preventScroll: true }))
      return value
    })
  }, [])

  const handleEscapeLayer = useCallback(() => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    if (now - lastEscTime.current < 40) return
    lastEscTime.current = now
    const action = resolveEscapeAction({
      hasImage: Boolean(imageStateRef.current),
      hasToc: tocStateRef.current,
    })
    if (action === 'close-image') closeImage()
    else if (action === 'close-toc') toggleToc(false)
    else handleExit()
  }, [closeImage, toggleToc, handleExit])

  useEffect(() => {
    if (toc) tocRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [toc])

  useEffect(() => {
    if (image) imageRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
  }, [image])

  useLayoutEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        handleEscapeLayer()
        return
      }
      if (imageStateRef.current || tocStateRef.current) {
        if (e.key === 'Tab') {
          const container = imageStateRef.current ? imageRef.current : tocRef.current
          if (container) {
            const buttons = [...container.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
            const first = buttons[0]
            const last = buttons.at(-1)
            if (first && !buttons.includes(document.activeElement as HTMLButtonElement)) {
              e.preventDefault()
              first.focus()
            } else if (e.shiftKey && document.activeElement === first) {
              e.preventDefault()
              last?.focus()
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault()
              first?.focus()
            }
          }
        }
        if (['ArrowRight', 'ArrowLeft', 'PageDown', 'PageUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
        }
        if (imageStateRef.current && ['ArrowDown', 'ArrowUp'].includes(e.key)) {
          e.preventDefault()
        }
        return
      }
      const target = e.target as HTMLElement | null
      if (e.altKey || e.ctrlKey || e.metaKey || (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName))) return
      if ((e.key === ' ' || e.key === 'Enter') && target?.closest('button,a,[role="button"]')) return
      if (!ready) {
        if (e.key.toLowerCase() === 'f') {
          e.preventDefault()
          void toggleFullscreen()
        }
        return
      }
      if (flow && ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'End'].includes(e.key)) {
        e.preventDefault()
        const el = stageRef.current
        if (e.key === 'ArrowRight') jumpSection(1)
        else if (e.key === 'ArrowLeft') go(index - 1)
        else if (e.key === 'End') el?.scrollTo({ top: el.scrollHeight, behavior: 'instant' })
        else glide(e.key === 'ArrowDown' ? 90 : -90)
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        advance(false)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        advance(true)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        jumpSection(1)
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        jumpSection(-1)
      } else if (e.key === ' ') {
        e.preventDefault()
        advance(e.shiftKey)
      } else if (e.key === 'Home') {
        e.preventDefault()
        go(0)
      } else if (e.key === 'End') {
        e.preventDefault()
        go(pages.length - 1)
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault()
        toggleToc()
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault()
        void toggleFullscreen()
      }
    }
    document.addEventListener('keydown', handler, true)
    return () => document.removeEventListener('keydown', handler, true)
  }, [ready, flow, index, pages.length, advance, glide, jumpSection, go, toggleToc, toggleFullscreen, handleEscapeLayer])

  function handleImageClick(e: MouseEvent<HTMLElement>) {
    const button = (e.target as HTMLElement | null)?.closest<HTMLElement>('.figure-preview')
    if (!button) return
    e.preventDefault()
    previousFocus.current = button
    const img = button.querySelector<HTMLImageElement>('img')
    if (img) {
      const caption = button.closest('.figure')?.querySelector('.figcaption')?.textContent || img.alt || ''
      setImage({ src: img.src, caption })
    }
  }

  function handleContinue() {
    if (!ready) return
    const el = stageRef.current
    if ((flow ? index === pages.length - 1 : page?.scroll) && el && el.scrollTop + el.clientHeight < el.scrollHeight - 3) {
      advance(false)
      return
    }
    if (index === pages.length - 1) handleExit()
    else go(index + 1)
  }

  const atEnd = ready && index === pages.length - 1 && !scrollState.down
  const hasAttachments = Boolean(lesson && (lesson.file_path || lesson.video_url))

  const dialog = (
    <dialog
      ref={dialogRef}
      className="lp-dialog"
      aria-labelledby={headingId}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        handleEscapeLayer()
      }}
      onClose={(e) => {
        const el = e.currentTarget
        if (e.target !== el || el.open || !el.isConnected || exitingRef.current) return
        // Chrome vẫn có thể đóng dialog khi bấm Esc dồn dập dù đã preventDefault cancel.
        if (imageStateRef.current || tocStateRef.current) {
          try {
            el.showModal()
          } catch {
            /* Bỏ qua */
          }
          handleEscapeLayer()
        } else {
          handleExit()
        }
      }}
    >
      <div
        ref={rootRef}
        className="lp-root"
        data-lesson={lessonId}
        data-index={index}
        style={{ '--lp-font-step': String(FONT_STEPS[fontStep]) } as CSSProperties}
      >
        <div className={`lp-stage${flow ? ' lp-stage-flow' : ''}`}>
          {fetching ? (
            <div className="lp-loading" role="status">Đang tải bài giảng…</div>
          ) : fetchError ? (
            <div className="lp-state" role="alert">
              <p className="lp-state-title">Không tải được nội dung bài giảng.</p>
              <p className="lp-state-note">Vui lòng kiểm tra kết nối và thử lại.</p>
              <div className="lp-state-actions">
                <button type="button" className="lp-primary" onClick={reload}>Thử lại</button>
                <button type="button" onClick={handleExit}>Thoát</button>
              </div>
            </div>
          ) : !lesson ? (
            <div className="lp-state" role="status">
              <p className="lp-state-title">Bạn không có quyền xem nội dung này hoặc bài đã bị xóa.</p>
              <div className="lp-state-actions">
                <button type="button" onClick={handleExit}>Thoát</button>
              </div>
            </div>
          ) : !hasText ? (
            <div className="lp-state" role="status">
              <p className="lp-state-title">Bài này không có nội dung chữ để chiếu.</p>
              {hasAttachments && (
                <p className="lp-state-note">
                  {lesson.file_path && lesson.video_url
                    ? 'Bài có file đính kèm và video. Bạn có thể mở file hoặc xem video ở mục "Xem nội dung".'
                    : lesson.file_path
                      ? 'Bài có file đính kèm. Bạn có thể mở file ở mục "Xem nội dung".'
                      : 'Bài có video. Bạn có thể xem video ở mục "Xem nội dung".'}
                </p>
              )}
              <div className="lp-state-actions">
                {hasAttachments && onOpenReader && (
                  <button type="button" className="lp-primary" onClick={handleOpenReader}>
                    Mở Xem nội dung
                  </button>
                )}
                <button type="button" onClick={handleExit}>Thoát</button>
              </div>
            </div>
          ) : isBusy ? (
            <div className="lp-loading" role="status">Đang sắp trang…</div>
          ) : paginateError ? (
            <div className="lp-state" role="alert">
              <p className="lp-state-title">Không thể sắp trang bài giảng.</p>
              <div className="lp-state-actions">
                <button type="button" className="lp-primary" onClick={() => setPaginateAttempt((n) => n + 1)}>
                  Thử lại
                </button>
                <button type="button" onClick={handleExit}>Thoát</button>
              </div>
            </div>
          ) : (
            <>
              <article
                ref={stageRef}
                tabIndex={-1}
                aria-label="Nội dung chiếu"
                className={`lp-page-content${flow ? ' lp-flow' : ''}${scrolls ? ' lp-intentional-scroll' : ''}`}
                data-scroll={scrolls}
                onScroll={() => {
                  saveProgress()
                  syncScroll()
                }}
                onClick={handleImageClick}
                dangerouslySetInnerHTML={html}
              />
              {!flow && page?.scroll && scrollState.down && (
                <span className="lp-more-indicator">còn nữa ↓</span>
              )}
            </>
          )}
        </div>

        <footer className="lp-controls">
          <div className="lp-progress-track" aria-hidden="true">
            {progressSections.map((s) => {
              let pct = 0
              if (page) {
                if (s.id < page.section) pct = 100
                else if (s.id === page.section) pct = flow ? flowPct : (screenNum / screenTotal) * 100
              }
              return (
                <div key={s.id} className="lp-progress-segment">
                  <div className="lp-progress-fill" style={{ width: `${pct}%` }} />
                </div>
              )
            })}
          </div>

          <button type="button" className="lp-exit-btn" onClick={handleExit}>Thoát</button>

          <div className="lp-control-title">
            <strong id={headingId} title={displayTitle}>{displayTitle}</strong>
          </div>

          <div className="lp-control-nav">
            <button
              type="button"
              aria-label={flow ? 'Mục trước' : 'Màn trước'}
              disabled={!ready || (!index && !scrollState.up)}
              onClick={() => (flow ? go(index - 1) : advance(true))}
            >
              ←
            </button>
            <button
              ref={tocBtnRef}
              id={tocButtonId}
              type="button"
              className="lp-section-picker"
              aria-haspopup="dialog"
              aria-expanded={toc}
              title={sectionPickerText || displayTitle}
              disabled={!ready}
              onClick={() => toggleToc()}
            >
              <span className="lp-section-picker-label">
                {fetching ? 'Đang tải…' : isBusy ? 'Đang sắp trang…' : sectionPickerText || 'Nội dung'}
              </span>
              <span className="lp-section-picker-caret" aria-hidden="true">▾</span>
            </button>
            {ready && screenTotal > 1 && (
              <span className="lp-screen-indicator" aria-live="polite">
                màn {screenNum}/{screenTotal}
              </span>
            )}
            <button
              type="button"
              className="lp-primary lp-continue"
              disabled={!ready}
              onClick={handleContinue}
            >
              {atEnd ? 'Kết thúc' : 'Tiếp tục'} <span>→</span>
            </button>
          </div>

          <div className="lp-control-tools">
            <div className="lp-mode" role="group" aria-label="Kiểu xem">
              <button type="button" aria-pressed={!flow} disabled={!ready} onClick={() => changeMode('man')}>
                Từng màn
              </button>
              <button type="button" aria-pressed={flow} disabled={!ready} onClick={() => changeMode('cuon')}>
                Kéo xuống
              </button>
            </div>
            <div className="lp-font-controls">
              <button
                type="button"
                aria-label="Giảm cỡ chữ"
                disabled={fontStep === 0 || !ready}
                onClick={() => {
                  saveProgress()
                  setFontStep((x) => Math.max(0, x - 1))
                }}
              >
                A−
              </button>
              <button
                type="button"
                aria-label="Tăng cỡ chữ"
                disabled={fontStep === FONT_STEPS.length - 1 || !ready}
                onClick={() => {
                  saveProgress()
                  setFontStep((x) => Math.min(FONT_STEPS.length - 1, x + 1))
                }}
              >
                A+
              </button>
            </div>
            <button
              type="button"
              aria-label="Toàn màn hình"
              aria-pressed={isFullscreen}
              onClick={() => void toggleFullscreen()}
            >
              ⛶
            </button>
          </div>
        </footer>

        {toc && paginated && (
          <div className="lp-toc-backdrop" onClick={() => toggleToc(false)}>
            <aside
              ref={tocRef}
              className="lp-toc-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Danh sách mục"
              onClick={(e) => e.stopPropagation()}
            >
              <header>
                <h2>Danh sách mục</h2>
                <button type="button" aria-label="Đóng danh sách mục" onClick={() => toggleToc(false)}>
                  Đóng ×
                </button>
              </header>
              <button
                type="button"
                className="lp-toc-restart"
                onClick={() => {
                  go(0)
                  toggleToc(false)
                }}
              >
                Về đầu bài
              </button>
              <div className="lp-toc-list">
                {paginated.sections.map((s) => {
                  const isCurrent = s.id === page?.section
                  const rowLabel = s.intro
                    ? 'Mở đầu'
                    : `${s.number}/${sectionCount} · ${stripLeadingNumber(s.title)}`
                  return (
                    <button
                      key={s.id}
                      type="button"
                      aria-current={isCurrent ? 'location' : undefined}
                      onClick={() => {
                        go(s.start)
                        toggleToc(false)
                      }}
                    >
                      <span className="lp-toc-row-main">
                        <span className="lp-toc-row-title">
                          {isCurrent && <span className="lp-toc-check" aria-hidden="true">✓</span>}
                          {rowLabel}
                        </span>
                        {isCurrent && s.screens > 1 && (
                          <small className="lp-toc-current-screen">
                            đang ở màn {screenNum}/{s.screens}
                          </small>
                        )}
                      </span>
                      {!flow && <small className="lp-toc-screen-count">{s.screens} màn</small>}
                    </button>
                  )
                })}
              </div>
              <p className="lp-toc-hints">
                {flow ? '← → đổi mục · ↑ ↓ cuộn · Space đọc tiếp' : '← → đổi màn · ↑ ↓ đổi mục · Space đọc tiếp'}
                <br />
                M danh sách mục · F toàn màn hình · Esc trở lại
              </p>
            </aside>
          </div>
        )}

        {image && (
          <div
            ref={imageRef}
            className="lp-image-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Hình phóng to"
            onClick={closeImage}
          >
            <button type="button" className="lp-image-close" onClick={closeImage}>
              Đóng ×
            </button>
            <figure onClick={(e) => e.stopPropagation()}>
              <img src={image.src} alt={image.caption} />
              {image.caption && <figcaption>{image.caption}</figcaption>}
            </figure>
          </div>
        )}
      </div>
    </dialog>
  )

  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog
}
