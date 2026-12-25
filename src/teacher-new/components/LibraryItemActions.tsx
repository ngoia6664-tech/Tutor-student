import { canEditOwned } from '../../lib/chapters.js'
import { askConfirm, confirmDelete } from '../../lib/dialog.js'
import type { LibraryChange, LibraryKind, LibraryMaterial, Me, RealTeacherData } from '../../lib/teacherData'
import Icon from './Icon'

export const materialKind = (item: LibraryMaterial): LibraryKind => item.type === 'Bài giảng' ? 'lesson' : 'assignment'

/** note: câu thêm vào lời hỏi xóa bài tập (số em đã nộp) */
export async function confirmLibraryChange(source: Pick<RealTeacherData, 'changeLibraryItem'>, item: LibraryMaterial, action: LibraryChange, note = '') {
  const kind = materialKind(item)
  const isLesson = kind === 'lesson'
  const confirmed = action === 'delete'
    ? await confirmDelete(isLesson ? 'bài giảng' : 'bài tập', item.title, isLesson
      ? 'Bài giảng và lượt giao sẽ bị xóa vĩnh viễn. Tệp đính kèm cũng bị xóa nếu không còn phiên bản nào dùng. Bài tập liên kết vẫn được giữ.'
      : `Mất vĩnh viễn câu hỏi, bài nộp và điểm. ${note}`.trim())
    : await askConfirm({
      title: `${action === 'hide' ? 'Ẩn' : 'Hiện'} “${item.title}”?`,
      message: action === 'hide'
        ? isLesson
          ? 'Bài giảng sẽ ẩn trong mọi khóa có bài này. Lượt giao trực tiếp được giữ.'
          : 'Bài tập sẽ ẩn trong mọi khóa có bài này với học sinh chưa làm. Lượt giao trực tiếp và bài đã làm được giữ.'
        : 'Học sinh đủ điều kiện nhận bài qua khóa sẽ thấy bài trong khóa.',
    })
  if (confirmed) await source.changeLibraryItem(kind, item.id, action)
  return confirmed
}

export default function LibraryItemActions({ item, staff, busy, long, onEdit, onChange }: {
  item: LibraryMaterial
  staff: Me
  busy?: boolean
  /** Màn nhỏ: mỗi nút một dòng, đủ chỗ ghi rõ ẩn với ai */
  long?: boolean
  onEdit: () => void
  onChange: (action: LibraryChange) => void
}) {
  if (item.hasNewerVersion || item.ownerId === undefined || !canEditOwned({ owner_id: item.ownerId }, staff)) return null
  return (
    <div className="row-gap" style={{ flexWrap: 'wrap', gap: '8px' }}>
      <button type="button" className="btn-secondary btn-sm" aria-haspopup="dialog" disabled={busy} onClick={onEdit}>
        <Icon name="edit" size={13} /> Sửa
      </button>
      <button type="button" className="btn-secondary btn-sm is-delete" disabled={busy} onClick={() => onChange('delete')}>
        <Icon name="trash" size={13} /> Xóa
      </button>
      <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => onChange(item.hidden ? 'show' : 'hide')}>
        {item.hidden ? 'Hiện' : 'Ẩn'}{long && ' với học sinh'}
      </button>
    </div>
  )
}
