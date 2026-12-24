import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { SharedVersionNotice, TeacherData } from '../../lib/teacherData'
import type { VersionChoice } from '../../lib/teacherData/reviewExtras'
import VersionChoiceDialog, { type ChooseVersion } from '../components/VersionChoiceDialog'
import VersionCompareDialog from '../components/VersionCompareDialog'
import { canCompare, oldVersionLabel } from '../utils/sharedVersion'

export default function VersionsPage({ notices, source, onChoose }: {
  notices: SharedVersionNotice[]
  source: Pick<TeacherData, 'mode' | 'libraryDetail'>
  onChoose: ChooseVersion
}) {
  const [asking, setAsking] = useState<{ notice: SharedVersionNotice; choice: VersionChoice } | null>(null)
  const [comparing, setComparing] = useState<SharedVersionNotice | null>(null)
  const [headerSlot, setHeaderSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setHeaderSlot(document.getElementById('page-header-slot')), [])

  return (
    <div className="page-block versions-viewport">
      {headerSlot && createPortal(<h1 className="page-header-title">Phiên bản bài</h1>, headerSlot)}
      <section className="panel ver-panel">
        {notices.length === 0 ? <p className="ver-empty">Không có bài nào cần chọn bản.</p> : <>
          <p className="muted ver-intro">Các bài Kho chung bạn đã giao vừa có bản mới. Các em vẫn dùng bản cũ cho tới khi bạn chọn.</p>
          {notices.map((n) => (
            <article key={`${n.kind}:${n.sourceId}`} className="ver-card">
              <div className="ver-card-head">
                <h3>{n.title}</h3>
                <strong className="ver-numbers">{oldVersionLabel(n)} → Bản {n.newVersion}</strong>
              </div>
              <p><span className="muted">{n.subject}</span>{n.changeNote && <> · Có gì mới: {n.changeNote}</>}</p>
              <div className="ver-actions">
                {canCompare(source.mode, n) && <button type="button" className="btn-secondary btn-sm" onClick={() => setComparing(n)}>So sánh hai bản</button>}
                <button type="button" className="btn-secondary btn-sm" onClick={() => setAsking({ notice: n, choice: 'keep' })}>Giữ bản cũ</button>
                <button type="button" className="btn-primary btn-sm" onClick={() => setAsking({ notice: n, choice: 'update' })}>Cập nhật</button>
              </div>
            </article>
          ))}
        </>}
      </section>
      {comparing && <VersionCompareDialog notice={comparing} source={source} onClose={() => setComparing(null)}
        onChoose={(choice) => setAsking({ notice: comparing, choice })} />}
      {asking && <VersionChoiceDialog {...asking} onChoose={onChoose} onClose={() => setAsking(null)}
        onDone={() => { setAsking(null); setComparing(null) }} />}
    </div>
  )
}
