import { useRef, useState, type ReactNode } from 'react'
import ExerciseBody, { KIND_LABEL } from '../../components/ExerciseBody.jsx'
import Markdown from '../../components/Markdown.jsx'
import type { SharedVersionNotice, TeacherData, VersionComparison, VersionEntry, VersionQuestion } from '../../lib/teacherData'
import type { VersionChoice } from '../../lib/teacherData/reviewExtras'
import { useAsync } from '../../lib/useAsync.js'
import { lessonBlocks, pairUp, questionDiff, type Pair } from '../utils/sharedVersion'
import Icon from './Icon'
import ReportDialog from './ReportDialog'
import '../styles/library-reader.css'
import '../styles/reports.css'
import '../styles/versions.css'

type Row = { key: string; diff: string[]; cells: [ReactNode, ReactNode] }

export function compareRows(data: VersionComparison): Row[] {
  const rows = <T,>(pairs: Pair<T>[], diff: (a: T, b: T) => string[], cell: (item: T, no?: number) => ReactNode) => pairs.map(([a, b], i): Row => ({
    key: String(i),
    diff: !a ? ['Mới thêm'] : !b ? ['Đã bỏ'] : diff(a, b),
    cells: [a && cell(a), b && cell(b, i + 1)],
  }))
  if (data.kind === 'lesson') {
    return data.old ? rows(pairUp(lessonBlocks(data.old), lessonBlocks(data.new)),
      (a, b) => (a === b ? [] : ['Nội dung']), (text) => <Markdown>{text}</Markdown>) : []
  }
  // Chỉ bản mới có số câu: câu đã bỏ xếp cuối nên không còn biết số câu ở bản cũ
  return rows(data.pairs, questionDiff, (ex: VersionQuestion, no) => <>
    <h3>{no && `Câu ${no} `}<span>{KIND_LABEL[ex.kind]}</span></h3>
    <ExerciseBody ex={ex} mode="preview" correct={ex.correct} name={`so-sanh-${ex.id}`} />
    {ex.answer_md && <div className="library-reader-solution"><h4>Đáp án</h4><Markdown>{ex.answer_md}</Markdown></div>}
  </>)
}

export default function VersionCompareDialog({ notice, source, onChoose, onClose }: {
  notice: SharedVersionNotice
  source: Pick<TeacherData, 'compareVersions'>
  onChoose: (choice: VersionChoice) => void
  onClose: () => void
}) {
  const [onlyDiff, setOnlyDiff] = useState(true)
  const [oldId, setOldId] = useState<string>()
  const { data, error, reload } = useAsync(() => source.compareVersions(notice.kind, notice.sourceId, oldId),
    [notice.kind, notice.sourceId, oldId]) as { data: VersionComparison | null; error: string | null; reload: () => void }
  // Giữ ô chọn bản đứng yên trong lúc tải bản khác
  const versions = useRef<VersionEntry[]>([])
  if (data) versions.current = data.versions
  const older = versions.current.filter((v) => !v.current)
  const rows = data ? compareRows(data) : []
  const changed = rows.filter((r) => r.diff.length)
  const lesson = notice.kind === 'lesson'
  const unit = lesson ? 'mục' : 'câu'
  const labels = [data?.oldId, data?.newId].map((id) => `Bản ${versions.current.find((v) => v.id === id)?.version}`)
  const titles = data?.kind === 'lesson' && data.old ? [data.old.title, data.new.title] : []

  return (
    <ReportDialog label={`So sánh hai bản: ${notice.title}`} className="library-reader ver-compare" onClose={onClose}>
      <header className="library-reader-bar">
        <span className="library-reader-bar-title" title={notice.title}>{notice.title}</span>
        <div className="library-reader-bar-actions">
          <button type="button" className="icon-btn" aria-label="Đóng" onClick={onClose}><Icon name="close" /></button>
        </div>
      </header>
      <div className="library-reader-body">
        {older.length > 1 && <label className="ver-old">So với
          <select value={oldId ?? older.at(-1)!.id} onChange={(e) => setOldId(e.target.value)}>
            {older.map((v) => <option key={v.id} value={v.id}>Bản {v.version}{v.changeNote ? `: ${v.changeNote}` : ''}</option>)}
          </select></label>}
        {error ? <p role="alert">{error} <button type="button" className="btn-secondary btn-sm" onClick={reload}>Thử lại</button></p>
          : !data ? <p role="status">Đang tải hai bản…</p>
          : !data.oldId ? <p role="status">Bài này mới có một bản.</p>
          : <>
            <div className="ver-compare-top">
              <span>{changed.length ? `${changed.length} ${unit} khác nhau` : lesson ? 'Chữ trong hai bản giống nhau' : 'Đề bài, phương án và đáp án hai bản giống nhau'} / {rows.length} {unit}</span>
              <label><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} /> Chỉ chỗ khác</label>
            </div>
            {titles[0] !== titles[1] && <p>Tên bài đổi từ “{titles[0]}” thành “{titles[1]}”.</p>}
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
      {data?.oldId !== null && <footer className="ver-compare-foot">
        <button type="button" className="btn-secondary" onClick={() => onChoose('keep')}>Giữ bản cũ</button>
        <button type="button" className="btn-primary" onClick={() => onChoose('update')}>Cập nhật</button>
      </footer>}
    </ReportDialog>
  )
}
