import Icon from './Icon.jsx'
import { EXAM_MINUTES, maxPoints, viNum } from '../lib/exam.js'

// Tiêu đề một phần của đề thi: "PHẦN I. Trắc nghiệm nhiều phương án lựa chọn" + cách tính điểm
export function PartHeading({ part, count }) {
  if (!part) return null
  return (
    <div className="exam-part-head" id={`part-${part.kind}`}>
      <div className="exam-part-title">
        {part.roman ? `PHẦN ${part.roman}. ` : ''}
        {part.title}
        {count ? <span className="muted"> ({count} câu)</span> : null}
      </div>
      <div className="muted small">{part.note}</div>
    </div>
  )
}

// Nhãn điểm một câu trong đề thi, vd. "0,5 / 1 đ"
export function PointsBadge({ ex, answer }) {
  const max = maxPoints(ex)
  if (!max) return null
  if (!answer || answer.points === null || answer.points === undefined) return <span className="badge badge-muted">0 / {viNum(max)} đ</span>
  const got = Number(answer.points)
  const tone = got >= max ? 'badge-ok' : got > 0 ? 'badge-warn' : 'badge-danger'
  return (
    <span className={`badge ${tone}`}>
      {viNum(got)} / {viNum(max)} đ
    </span>
  )
}

// Tính giờ làm đề: bật/tắt + số phút (chuẩn THPT 50 phút)
export function ExamTimer({ timed, minutes, onSet }) {
  return (
    <div className="exam-timer-set">
      <label className="exam-switch">
        <input type="checkbox" checked={timed} onChange={(e) => onSet('timed', e.target.checked)} />
        <Icon name="clock" />
        <span>Tính giờ làm bài</span>
      </label>
      {timed && (
        <label className="exam-minutes">
          <input
            type="number"
            min="1"
            max="600"
            inputMode="numeric"
            value={minutes}
            onChange={(e) => onSet('time_limit', e.target.value)}
            aria-label="Số phút làm bài"
          />
          <span>phút</span>
          {String(minutes) !== String(EXAM_MINUTES) && (
            <button type="button" className="btn btn-small btn-ghost" onClick={() => onSet('time_limit', String(EXAM_MINUTES))}>
              Về {EXAM_MINUTES} phút
            </button>
          )}
        </label>
      )}
      <span className="muted small" style={{ flexBasis: '100%' }}>
        {timed
          ? 'Học sinh bấm "Bắt đầu làm bài" thì đồng hồ chạy; hết giờ bài tự nộp.'
          : 'Không tính giờ: học sinh làm thoải mái đến hạn nộp.'}
      </span>
    </div>
  )
}

