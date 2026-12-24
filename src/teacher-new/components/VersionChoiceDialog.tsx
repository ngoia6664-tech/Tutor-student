import { useState } from 'react'
import { errMsg } from '../../lib/errors.js'
import type { SharedVersionNotice } from '../../lib/teacherData'
import type { VersionChoice } from '../../lib/teacherData/reviewExtras'
import { choiceEffect, oldVersionLabel } from '../utils/sharedVersion'
import ReportDialog from './ReportDialog'
import '../styles/reports.css'
import '../styles/versions.css'

export type ChooseVersion = (notice: SharedVersionNotice, choice: VersionChoice) => Promise<void>

/** Hỏi lại trước khi chọn bản. choice: đã bấm sẵn một lựa chọn ở danh sách; không có thì hiện cả hai. */
export default function VersionChoiceDialog({ notice, choice, onChoose, onClose, onDone = onClose }: {
  notice: SharedVersionNotice
  choice?: VersionChoice
  onChoose: ChooseVersion
  onClose: () => void
  /** Đã lưu xong */
  onDone?: () => void
}) {
  const [saving, setSaving] = useState<VersionChoice | null>(null)
  const [error, setError] = useState('')
  const choices: VersionChoice[] = choice ? [choice] : ['keep', 'update']
  const title = choice === 'update' ? `Cập nhật lên Bản ${notice.newVersion}?` : choice === 'keep' ? 'Giữ bản cũ?' : 'Kho chung có bản mới'

  async function save(picked: VersionChoice) {
    if (saving) return
    setSaving(picked)
    setError('')
    try {
      await onChoose(notice, picked)
      onDone()
    } catch (e) {
      setError(errMsg(e))
      setSaving(null)
    }
  }

  return (
    <ReportDialog label={title} onClose={() => { if (!saving) onClose() }}>
      <div className="modal-card rep-confirm ver-choice">
        <h2>{title}</h2>
        <p><strong>{notice.title}</strong><br /><span className="muted">{oldVersionLabel(notice)} → Bản {notice.newVersion}</span></p>
        {!choice && notice.changeNote && <p>Có gì mới: {notice.changeNote}</p>}
        {choices.map((c) => (
          <p key={c}>{!choice && <strong>{c === 'update' ? 'Cập nhật: ' : 'Giữ bản cũ: '}</strong>}{choiceEffect(notice, c)}</p>
        ))}
        {error && <p className="rep-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary" disabled={!!saving} onClick={onClose}>Hủy</button>
          {choices.map((c) => (
            <button key={c} type="button" className={c === 'update' || choice ? 'btn-primary' : 'btn-secondary'} disabled={!!saving} onClick={() => void save(c)}>
              {saving === c ? 'Đang lưu…' : c === 'update' ? 'Cập nhật' : 'Giữ bản cũ'}
            </button>
          ))}
        </div>
      </div>
    </ReportDialog>
  )
}
