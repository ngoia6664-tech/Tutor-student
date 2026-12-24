import { useState, type ReactNode } from 'react'
import ExerciseBody, { KIND_LABEL } from '../../components/ExerciseBody.jsx'
import Markdown from '../../components/Markdown.jsx'
import type { LibraryDetail, LibraryExercise, SharedVersionNotice, TeacherData } from '../../lib/teacherData'
import type { VersionChoice } from '../../lib/teacherData/reviewExtras'
import { useAsync } from '../../lib/useAsync.js'
import { lessonBlocks, oldVersionLabel, pairUp, questionDiff, type Pair, type Side } from '../utils/sharedVersion'
import Icon from './Icon'
import ReportDialog from './ReportDialog'
import '../styles/library-reader.css'
import '../styles/reports.css'
import '../styles/versions.css'

type Row = { key: string; diff: string[]; cells: [ReactNode, ReactNode] }

export function compareRows(older: LibraryDetail, newer: LibraryDetail): Row[] {
  const rows = <T,>(pairs: Pair<T>[], diff: (a: T, b: T) => string[], cell: (side: Side<T>, which: string) => ReactNode) => pairs.map(([a, b], i): Row => ({
    key: String(i),
    diff: !a ? ['Mới thêm'] : !b ? ['Đã bỏ'] : diff(a.item, b.item),
    cells: [a && cell(a, 'cu'), b && cell(b, 'moi')],
  }))
  if (older.kind === 'lesson' && newer.kind === 'lesson') {
    return rows(pairUp(lessonBlocks(older), lessonBlocks(newer), (s) => s, () => true),
      (a, b) => (a === b ? [] : ['Nội dung']), ({ item }) => <Markdown>{item}</Markdown>)
  }
  if (older.kind !== 'assignment' || newer.kind !== 'assignment') return []
  return rows(pairUp(older.exercises, newer.exercises, (e) => `${e.kind} ${e.question_md}`, (a, b) => a.kind === b.kind), questionDiff,
    ({ item: ex, no }: Side<LibraryExercise>, which) => <>
      <h3>Câu {no} <span>{KIND_LABEL[ex.kind]}</span></h3>
      <ExerciseBody ex={ex} mode="preview" correct={ex.correct} name={`${which}-${ex.id}`} />
      {ex.answer_md && <div className="library-reader-solution"><h4>Đáp án</h4><Markdown>{ex.answer_md}</Markdown></div>}
      {ex.method_md && <div className="library-reader-solution"><h4>Lời giải</h4><Markdown>{ex.method_md}</Markdown></div>}
    </>)
}

export default function VersionCompareDialog({ notice, source, onChoose, onClose }: {
  notice: SharedVersionNotice
  source: Pick<TeacherData, 'libraryDetail'>
  onChoose: (choice: VersionChoice) => void
  onClose: () => void
}) {
  const [onlyDiff, setOnlyDiff] = useState(true)
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([notice.sourceId, notice.assignmentId].map((id) => source.libraryDetail(notice.kind, id))),
    [notice.kind, notice.sourceId, notice.assignmentId],
  ) as { data: (LibraryDetail | null)[] | null; loading: boolean; error: string | null; reload: () => void }
  const [older, newer] = data ?? []
  const rows = older && newer ? compareRows(older, newer) : []
  const changed = rows.filter((r) => r.diff.length)
  const unit = notice.kind === 'lesson' ? 'mục' : 'câu'
  const labels = [oldVersionLabel(notice), `Bản ${notice.newVersion}`]

  return (
    <ReportDialog label={`So sánh hai bản: ${notice.title}`} className="library-reader ver-compare" onClose={onClose}>
      <header className="library-reader-bar">
        <span className="library-reader-bar-title" title={notice.title}>{notice.title}</span>
        <div className="library-reader-bar-actions">
          <button type="button" className="icon-btn" aria-label="Đóng" onClick={onClose}><Icon name="close" /></button>
        </div>
      </header>
      <div className="library-reader-body">
        {loading ? <p role="status">Đang tải hai bản…</p>
          : error ? <p role="alert">{error} <button type="button" className="btn-secondary btn-sm" onClick={reload}>Thử lại</button></p>
          : !older || !newer ? <p role="status">Không đọc được nội dung {older ? 'bản mới' : 'bản cũ'}. Bài có thể đã bị xóa.</p>
          : <>
            <div className="ver-compare-top">
              <span>{changed.length ? `${changed.length} ${unit} khác nhau` : 'Nội dung hai bản giống nhau'} / {rows.length} {unit}</span>
              <label><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Chỉ chỗ khác</label>
            </div>
            {older.title !== newer.title && <p>Tên bài đổi từ “{older.title}” thành “{newer.title}”.</p>}
            {(onlyDiff ? changed : rows).map((row) => (
              <section key={row.key} className={`ver-row ${row.diff.length ? 'is-changed' : ''}`}>
                {row.diff.length > 0 && <p className="ver-row-tag">{/^(Mới|Đã)/.test(row.diff[0]) ? row.diff[0] : `Khác: ${row.diff.join(', ')}`}</p>}
                {row.cells.map((cell, i) => (
                  <div key={labels[i]} className="ver-cell">
                    <small>{labels[i]}</small>
                    {cell || <p className="muted">Không có {unit} này.</p>}
                  </div>
                ))}
              </section>
            ))}
          </>}
      </div>
      <footer className="ver-compare-foot">
        <button type="button" className="btn-secondary" onClick={() => onChoose('keep')}>Giữ bản cũ</button>
        <button type="button" className="btn-primary" onClick={() => onChoose('update')}>Cập nhật</button>
      </footer>
    </ReportDialog>
  )
}
