import { splitLesson } from '../../components/LessonView.jsx'

export const FONT_STEPS = [0.85, 1, 1.15, 1.3] as const
export const DEFAULT_FONT_STEP = 1

export const PRESENTER_PROGRESS_PREFIX = 'teacher-new:chieu:'
export const PRESENTER_FONT_KEY = 'teacher-new:chieu:co-chu'
export const PRESENTER_MODE_KEY = 'teacher-new:chieu:kieu-xem'

/** Màn cỡ điện thoại, cùng ngưỡng với LessonView.jsx (bên đó không export). */
export const PHONE = '(max-width: 600px), (max-height: 500px) and (pointer: coarse)'

/** 'man': Từng màn, 'cuon': Kéo xuống. */
export type PresenterMode = 'man' | 'cuon'

export interface LessonAnchor {
  section: number
  block: number
  /** Kiểu Kéo xuống: đã đọc qua bao nhiêu phần của khối (0 đến 1). */
  offset?: number
}

/** Vị trí một khối trong vùng cuộn; tiêu đề mục là dòng có heading. */
export interface FlowBlock extends LessonAnchor {
  top: number
  height: number
  heading?: boolean
}

export interface LessonProgress extends LessonAnchor {
  sectionNumber?: number
  sectionTotal?: number
  isIntro?: boolean
  screen?: number
  screenTotal?: number
}

export interface PaginatedPage {
  section: number
  title: string
  block: number
  endBlock: number
  html: string
  scroll: boolean
  screen: number
  screenTotal: number
}

export interface PaginatedSection {
  id: number
  title: string
  intro: boolean
  number: number | null
  start: number
  end: number
  screens: number
}

export interface PaginatedLesson {
  pages: PaginatedPage[]
  sections: PaginatedSection[]
  sectionCount: number
}

export interface PresenterOverlayState {
  hasImage: boolean
  hasToc: boolean
}

export type EscapeAction = 'close-image' | 'close-toc' | 'exit'

type KeyboardLockNav = Navigator & {
  keyboard?: {
    lock?: (keys?: string[]) => Promise<void>
    unlock?: () => void
  }
}

export function presenterProgressKey(lessonId: string, userId?: string | null): string {
  const uid = typeof userId === 'string' ? userId.trim() : ''
  return uid ? `${PRESENTER_PROGRESS_PREFIX}${uid}:${lessonId}` : `${PRESENTER_PROGRESS_PREFIX}${lessonId}`
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function readLessonProgress(
  lessonId: string,
  userId?: string | null,
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): LessonProgress | null {
  if (!lessonId || !storage) return null
  try {
    const raw = storage.getItem(presenterProgressKey(lessonId, userId))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const rec = parsed as Record<string, unknown>
    const section = typeof rec.section === 'number' && Number.isFinite(rec.section) ? Math.trunc(rec.section) : null
    const block = typeof rec.block === 'number' && Number.isFinite(rec.block) ? Math.trunc(rec.block) : null
    if (section === null || block === null) return null
    return {
      section,
      block,
      offset: typeof rec.offset === 'number' && Number.isFinite(rec.offset) ? rec.offset : undefined,
      sectionNumber: typeof rec.sectionNumber === 'number' && Number.isFinite(rec.sectionNumber)
        ? Math.trunc(rec.sectionNumber)
        : undefined,
      sectionTotal: typeof rec.sectionTotal === 'number' && Number.isFinite(rec.sectionTotal)
        ? Math.trunc(rec.sectionTotal)
        : undefined,
      isIntro: typeof rec.isIntro === 'boolean' ? rec.isIntro : undefined,
      screen: typeof rec.screen === 'number' && Number.isFinite(rec.screen) ? Math.trunc(rec.screen) : undefined,
      screenTotal: typeof rec.screenTotal === 'number' && Number.isFinite(rec.screenTotal)
        ? Math.trunc(rec.screenTotal)
        : undefined,
    }
  } catch {
    return null
  }
}

export function writeLessonProgress(
  lessonId: string,
  progress: LessonProgress,
  userId?: string | null,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): boolean {
  if (!lessonId || !storage) return false
  try {
    storage.setItem(presenterProgressKey(lessonId, userId), JSON.stringify(progress))
    return true
  } catch {
    /* Chế độ riêng tư hoặc đầy bộ nhớ vẫn chiếu bình thường. */
    return false
  }
}

export function readPresenterFontStep(
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): number {
  if (!storage) return DEFAULT_FONT_STEP
  try {
    const raw = storage.getItem(PRESENTER_FONT_KEY)
    if (raw === null) return DEFAULT_FONT_STEP
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'number' || !Number.isFinite(parsed)) return DEFAULT_FONT_STEP
    return Math.max(0, Math.min(FONT_STEPS.length - 1, Math.trunc(parsed)))
  } catch {
    return DEFAULT_FONT_STEP
  }
}

export function writePresenterFontStep(
  step: number,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): boolean {
  if (!storage) return false
  const clamped = Math.max(0, Math.min(FONT_STEPS.length - 1, Math.trunc(step)))
  try {
    storage.setItem(PRESENTER_FONT_KEY, JSON.stringify(clamped))
    return true
  } catch {
    return false
  }
}

/** Kiểu xem đã chọn trên máy này; chưa chọn thì điện thoại kéo xuống, còn lại từng màn. */
export function readPresenterMode(
  phone: boolean,
  storage: Pick<Storage, 'getItem'> | null = defaultStorage(),
): PresenterMode {
  try {
    const saved = storage?.getItem(PRESENTER_MODE_KEY)
    if (saved === 'man' || saved === 'cuon') return saved
  } catch {
    /* Không đọc được thì dùng mặc định. */
  }
  return phone ? 'cuon' : 'man'
}

export function writePresenterMode(
  mode: PresenterMode,
  storage: Pick<Storage, 'setItem'> | null = defaultStorage(),
): void {
  try {
    storage?.setItem(PRESENTER_MODE_KEY, mode)
  } catch {
    /* Không lưu được thì chỉ đổi lần này. */
  }
}

/** Kiểu Kéo xuống: khối đang nằm ở vạch đọc (mép trên vùng cuộn). */
export function anchorAtLine(blocks: readonly FlowBlock[], line: number): LessonAnchor {
  const at = blocks.findLast((b) => b.top <= line + 1) ?? blocks[0]
  if (!at) return { section: 0, block: 0 }
  if (at.heading) return { section: at.section, block: 0 }
  return {
    section: at.section,
    block: at.block,
    offset: at.height > 0 ? Math.max(0, Math.min(1, (line - at.top) / at.height)) : 0,
  }
}

/** Ngược lại của anchorAtLine; vị trí không còn thì về khối gần nhất phía trước. */
export function lineOfAnchor(blocks: readonly FlowBlock[], anchor: LessonAnchor): number {
  const at = blocks.findLast(
    (b) =>
      b.section < anchor.section ||
      (b.section === anchor.section && (b.heading || (b.block <= anchor.block && (b.block > 0 || anchor.offset !== undefined)))),
  )
  if (!at) return 0
  return at.top + (at.section === anchor.section && at.block === anchor.block ? (anchor.offset ?? 0) * at.height : 0)
}

export function stripLeadingNumber(title: string): string {
  return (title || '').replace(/^\d+\s*[.)]\s+/, '').trim()
}

export function resumeLabel(progress: LessonProgress | null | undefined): string {
  if (!progress) return ''
  const screen = typeof progress.screen === 'number' && Number.isFinite(progress.screen) && progress.screen > 0
    ? Math.trunc(progress.screen)
    : 1
  const showScreen = (progress.screenTotal ?? 1) > 1
  if (progress.isIntro) {
    return showScreen ? `tiếp tục Mở đầu, màn ${screen}` : 'tiếp tục Mở đầu'
  }
  const secNum = typeof progress.sectionNumber === 'number' && progress.sectionNumber > 0
    ? Math.trunc(progress.sectionNumber)
    : Math.max(1, (Number.isFinite(progress.section) ? Math.trunc(progress.section) : 0) + 1)
  return showScreen ? `tiếp tục mục ${secNum}, màn ${screen}` : `tiếp tục mục ${secNum}`
}

export function hasPresentableText(contentMd?: string | null): boolean {
  const trimmed = (contentMd ?? '').trim()
  if (!trimmed) return false
  const { eyebrow, intro, sections, pages } = splitLesson(trimmed)
  return Boolean(
    eyebrow ||
    intro ||
    sections.some((s) => s.title.trim() || s.body.trim()) ||
    pages.some((p) => p.lead.trim() || p.sections.length > 0),
  )
}

/** Tìm màn khớp vị trí đã lưu; nếu nội dung bài đã đổi khiến vị trí vượt khoảng thì kẹp vào khoảng hợp lệ. */
export function pageAtAnchor(
  pages: readonly Pick<PaginatedPage, 'section' | 'block' | 'endBlock'>[],
  anchor: LessonAnchor | null | undefined,
): number {
  if (!pages.length || !anchor) return 0
  const sec = Number.isFinite(anchor.section) ? Math.trunc(anchor.section) : 0
  const blk = Number.isFinite(anchor.block) ? Math.trunc(anchor.block) : 0
  if (sec < 0) return 0

  const exact = pages.findIndex((p) => p.section === sec && p.block <= blk && p.endBlock >= blk)
  if (exact >= 0) return exact

  let firstInSec = -1
  let lastInSec = -1
  let nearestInSec = -1
  let maxSection = -Infinity

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]
    if (p.section > maxSection) maxSection = p.section
    if (p.section === sec) {
      if (firstInSec < 0) firstInSec = i
      lastInSec = i
      if (p.block <= blk) nearestInSec = i
    }
  }

  if (firstInSec >= 0) {
    if (blk <= pages[firstInSec].block) return firstInSec
    if (blk >= pages[lastInSec].endBlock) return lastInSec
    return nearestInSec >= 0 ? nearestInSec : firstInSec
  }

  if (sec > maxSection) return pages.length - 1
  return 0
}

/** Xác định lớp cần đóng khi bấm Esc: hình phóng to -> danh sách mục -> thoát màn chiếu. */
export function resolveEscapeAction(state: PresenterOverlayState): EscapeAction {
  if (state.hasImage) return 'close-image'
  if (state.hasToc) return 'close-toc'
  return 'exit'
}

export function stepPageIndex(currentIndex: number, totalPages: number, delta: number): number {
  if (totalPages <= 0) return 0
  return Math.max(0, Math.min(totalPages - 1, currentIndex + delta))
}

/** Gọi ngay trong thao tác bấm để giữ quyền xin fullscreen; từ chối trong iframe vẫn bỏ qua im lặng. */
export function requestPresenterFullscreen(): void {
  try {
    if (typeof document === 'undefined' || document.fullscreenElement) return
    const req = document.documentElement?.requestFullscreen?.()
    if (req && typeof req.then === 'function') {
      req.then(() => {
        try {
          void (navigator as KeyboardLockNav).keyboard?.lock?.(['Escape'])?.catch?.(() => {})
        } catch {
          /* Trình duyệt không hỗ trợ keyboard.lock */
        }
      }).catch(() => {
        /* Iframe hoặc trình duyệt từ chối: vẫn phủ kín khung */
      })
    }
  } catch {
    /* Môi trường không hỗ trợ Fullscreen API */
  }
}

export function exitPresenterFullscreen(): void {
  try {
    if (typeof navigator !== 'undefined') {
      ;(navigator as KeyboardLockNav).keyboard?.unlock?.()
    }
  } catch {
    /* Bỏ qua */
  }
  try {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.()?.catch?.(() => {})
    }
  } catch {
    /* Bỏ qua */
  }
}
