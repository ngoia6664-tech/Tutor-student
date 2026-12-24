// Hợp đồng postMessage giữa khung "Nhập bài từ file" (iframe) và thanh đầu của Kho.
import { LIBRARY_IMPORT_STATUS, type LIBRARY_IMPORT_SAVE, type LIBRARY_IMPORT_SHOW } from '../../lib/libraryEditorFrame'

export interface ImportStatus {
  /** Số phần sẽ lưu (đã tích, chưa lưu) */
  selected: number
  total: number
  saving: boolean
  /** Số phần đã xong trong lượt đang chạy */
  done: number
  failed: { key: string; title: string }[]
  /** Tổng số phần đã lưu */
  savedCount: number
}

export type ImportCommand =
  | { type: typeof LIBRARY_IMPORT_SAVE }
  | { type: typeof LIBRARY_IMPORT_SHOW; key: string }

const isCount = (value: unknown) => Number.isInteger(value) && (value as number) >= 0

/** null khi không phải thông điệp trạng thái hoặc sai dạng */
export function readImportStatus(data: any): ImportStatus | null {
  if (data?.type !== LIBRARY_IMPORT_STATUS || typeof data.saving !== 'boolean') return null
  const { selected, total, saving, done, failed, savedCount } = data
  if (![selected, total, done, savedCount].every(isCount) || !Array.isArray(failed)) return null
  if (!failed.every((f: any) => typeof f?.key === 'string' && typeof f.title === 'string')) return null
  return { selected, total, saving, done, failed, savedCount }
}
