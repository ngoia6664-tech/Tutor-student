export interface GradingDraft {
  /** null = đi theo tổng các câu */
  totalInput: string | null
  /** Chỉ các ô đã đụng tới, theo mã câu */
  questionScores: Record<string, string>
  /** Ô lời phê đang mở, theo mã câu; nháp cũ không có */
  questionNotes?: Record<string, string>
  feedback: string
  selectedBadges: string[]
  isEditingGraded: boolean
  dirty: boolean
  attemptNo?: number
}

export type GradingDraftMap = Record<string, GradingDraft>

export type LeaveConfirmChoice = 'save' | 'stay' | 'discard'

/** Mặc định an toàn của hộp xác nhận rời bài chưa lưu là "Ở lại". */
export const DEFAULT_LEAVE_CHOICE: LeaveConfirmChoice = 'stay'

/** Lưu bản nháp theo từng lượt (bài × em); TeacherNewApp chép cả bảng vào sessionStorage để F5 không mất. */
export function saveGradingDraft(
  drafts: GradingDraftMap,
  submissionId: string,
  draft: GradingDraft,
): GradingDraftMap {
  if (!submissionId) return drafts
  return { ...drafts, [submissionId]: draft }
}

/** Đọc bản nháp đã lưu trong bộ nhớ cho một lượt (nếu có). */
export function getGradingDraft(drafts: GradingDraftMap, submissionId: string): GradingDraft | undefined {
  if (!submissionId) return undefined
  return drafts[submissionId]
}

/** Bản nháp chỉ được áp lại đúng lượt làm đã gõ nó. */
export function draftForAttempt(drafts: GradingDraftMap, submission?: { id: string; attemptNumber?: number }) {
  const draft = getGradingDraft(drafts, submission?.id ?? '')
  return draft && (draft.attemptNo ?? 0) === (submission!.attemptNumber ?? 0) ? draft : undefined
}

/** Xóa bản nháp của một lượt sau khi đã lưu hoặc người dùng chọn bỏ thay đổi. */
export function clearGradingDraft(drafts: GradingDraftMap, submissionId: string): GradingDraftMap {
  if (!submissionId || !(submissionId in drafts)) return drafts
  const next = { ...drafts }
  delete next[submissionId]
  return next
}

/** Kiểm tra còn lượt nào đang có thay đổi chưa lưu trong bộ nhớ không. */
export function hasDirtyGradingDraft(drafts: GradingDraftMap): boolean {
  return Object.values(drafts).some((d) => d.dirty)
}

/** Chỉ hiện hộp xác nhận khi sắp rời lượt đang có thay đổi chưa lưu sang lượt khác. */
export function shouldConfirmSwitchStudent(
  dirty: boolean,
  currentId: string | undefined,
  targetId: string,
): boolean {
  return Boolean(dirty && currentId && targetId && targetId !== currentId)
}

/** Chỉ hiện hộp xác nhận khi đổi bộ lọc / chip lớp / tab lúc lượt hiện tại chưa lưu. */
export function shouldConfirmLeaveCurrent(dirty: boolean): boolean {
  return Boolean(dirty)
}

// ----- sessionStorage: giữ qua F5, theo chế độ dữ liệu + tài khoản -----
const STORE_PREFIX = 'teacher-new:'
export const storeKey = (what: 'drafts' | 'view', mode: string, userId: string) => `${STORE_PREFIX}${what}:${mode}:${userId}`

/** Hỏng hay bị chặn thì trả undefined, không làm sập trang. */
export function readStored(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

export function writeStored(key: string, value: object) {
  try {
    if (Object.keys(value).length) sessionStorage.setItem(key, JSON.stringify(value))
    else sessionStorage.removeItem(key)
  } catch {
    // Hết chỗ hoặc trình duyệt chặn: nháp vẫn còn trong bộ nhớ trang
  }
}

/** Đăng xuất: bỏ mọi thứ đã giữ (sessionStorage và nháp soạn bài ở localStorage). */
export function clearStored() {
  try {
    Object.keys(sessionStorage).filter((key) => key.startsWith(STORE_PREFIX)).forEach((key) => sessionStorage.removeItem(key))
  } catch {
    // trình duyệt chặn thì cũng chưa ghi được gì
  }
  try {
    Object.keys(localStorage).filter((key) => key.startsWith(`${STORE_PREFIX}authoring:`)).forEach((key) => localStorage.removeItem(key))
  } catch {
    // trình duyệt chặn thì cũng chưa ghi được gì
  }
}

const isText = (v: unknown) => typeof v === 'string'
const isTextMap = (v: unknown) => !!v && typeof v === 'object' && Object.values(v).every(isText)
function isDraft(v: unknown): v is GradingDraft {
  const d = v as GradingDraft
  return !!d && typeof d === 'object' && (d.totalInput === null || isText(d.totalInput)) && isText(d.feedback) &&
    typeof d.dirty === 'boolean' && typeof d.isEditingGraded === 'boolean' &&
    Array.isArray(d.selectedBadges) && d.selectedBadges.every(isText) &&
    isTextMap(d.questionScores) && (d.questionNotes === undefined || isTextMap(d.questionNotes))
}

export function readStoredDrafts(key: string): GradingDraftMap {
  const stored = readStored(key)
  if (!stored || typeof stored !== 'object') return {}
  return Object.fromEntries(Object.entries(stored).filter(([, draft]) => isDraft(draft))) as GradingDraftMap
}
