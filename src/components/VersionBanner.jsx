// Phiên bản bài Kho chung (2.4) trong trình soạn: bài đang được giao → lưu = phát hành bản mới (bắt buộc ghi chú);
// mở bản cũ → chỉ xem, link tới bản hiện hành. Dữ liệu từ RPC version_info.
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../lib/supabase.js'
import { formatDateTime } from '../lib/format.js'

/**
 * @typedef {{ id: string, version: number, change_note: string | null, created_at: string, current: boolean }} VersionRow
 * @typedef {{ source_id: string, version: number, current_id: string, superseded: boolean, will_version: boolean,
 *   versions: VersionRow[], counts: { current: number, movable: number, in_progress: number, done: number } }} VersionInfo
 */

/** @param {'lesson' | 'assignment'} kind @param {string | null | undefined} id @returns {Promise<VersionInfo | null>} */
export async function fetchVersionInfo(kind, id) {
  if (!id) return null
  return unwrap(await supabase.rpc('version_info', { p_kind: kind, p_id: id }))
}

/** Bản cũ: chỉ xem. @param {{ info: VersionInfo, editTo: string, backTo?: string }} props */
export function OldVersionNotice({ info, editTo, backTo }) {
  return (
    <div className="card">
      <h1>Bản cũ (bản {info.version})</h1>
      <p className="muted">Bài này đã có bản mới hơn. Bản cũ giữ nguyên cho học sinh đang làm, không sửa được.</p>
      <div className="row">
        <Link className="btn btn-primary" to={editTo}>
          Mở bản mới nhất
        </Link>
        {backTo && <Link className="btn" to={backTo}>
          ← Quay lại
        </Link>}
      </div>
    </div>
  )
}

/** Dải trên trình soạn + ô ghi chú khi lưu sẽ phát hành bản mới.
 * @param {{ info: VersionInfo | null, kind: 'lesson' | 'assignment', note: string, onNote: (v: string) => void, compareInNewTab?: boolean }} props */
export function VersionBanner({ info, kind, note, onNote, compareInNewTab }) {
  if (!info || (!info.will_version && info.versions.length < 2)) return null
  const next = Math.max(...info.versions.map((v) => v.version)) + 1
  return (
    <div className="card version-banner">
      {info.will_version && (
        <>
          <div className="alert alert-warn">
            Bài đang được giao cho {info.counts.current} học sinh: lưu sẽ <b>phát hành bản {next}</b>. Học sinh đang có bản cũ giữ bản cũ tới khi
            giáo viên của em chọn Cập nhật.
          </div>
          <label className="field">
            <span>Ghi chú thay đổi *</span>
            <textarea rows={2} value={note} onChange={(e) => onNote(e.target.value)} placeholder="Ví dụ: sửa đáp án câu 3, thêm hình câu 5" required />
          </label>
        </>
      )}
      {info.versions.length > 1 && (
        <details>
          <summary>Các bản ({info.versions.length})</summary>
          <ul className="version-list">
            {info.versions.map((v) => (
              <li key={v.id}>
                <b>Bản {v.version}</b> <span className="muted small">{formatDateTime(v.created_at)}</span>
                {v.change_note && <> — {v.change_note}</>}
              </li>
            ))}
          </ul>
          <Link to={`/teacher/versions/${kind}/${info.source_id}`} target={compareInNewTab ? '_blank' : undefined} rel={compareInNewTab ? 'noopener' : undefined}>So sánh các bản</Link>
        </details>
      )}
    </div>
  )
}

/** Dải trên trang theo dõi / xem bài của bản cũ: link sang trang so sánh để chọn Cập nhật / Giữ.
 * @param {{ item: { superseded_at?: string | null, version?: number, source_id?: string }, kind: 'lesson' | 'assignment' }} props */
export function OldVersionStrip({ item, kind }) {
  if (!item?.superseded_at) return null
  return (
    <div className="alert alert-warn">
      Đây là bản cũ (bản {item.version}), đã có bản mới hơn. <Link to={`/teacher/versions/${kind}/${item.source_id}`}>So sánh và chọn bản</Link>
    </div>
  )
}
