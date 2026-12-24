// Phiên bản bài Kho chung (2.4): /teacher/versions = bài có bản mới cần chọn (my_version_updates);
// /teacher/versions/:kind/:sourceId = hai bản cạnh nhau + ghi chú, giáo viên chọn Cập nhật / Giữ bản cũ (apply_version).
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { errMsg } from '../../lib/errors.js'
import { pairExercises } from '../../lib/versionPairs'
import { askConfirm, notifyDone, notifyError } from '../../lib/dialog.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import { fetchVersionInfo } from '../../components/VersionBanner.jsx'
import Markdown from '../../components/Markdown.jsx'
import Loading from '../../components/Loading.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Icon from '../../components/Icon.jsx'

type Kind = 'lesson' | 'assignment'
type Update = { kind: Kind; source_id: string; title: string; current_version: number; movable: number; in_progress: number; done: number }
type Exercise = { id: string; sort_order: number; kind: string; question_md: string; options: any; source_key: string | null; answer_keys: any }

export default function VersionCompare() {
  const { kind, sourceId } = useParams()
  return kind && sourceId ? <Compare kind={kind as Kind} sourceId={sourceId} /> : <UpdateList />
}

function UpdateList() {
  const { data, loading, error, reload } = useAsync(async () => unwrap(await supabase.rpc('my_version_updates')) as Update[], [])
  if (loading) return <Loading />
  if (error) return <ErrorBox message={error} onRetry={reload} />
  return (
    <section>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="library" /></span>Bản mới của bài Kho chung
        </h1>
      </div>
      {!data?.length ? (
        <p className="muted">Không có bài nào cần chọn bản.</p>
      ) : (
        data.map((u) => (
          <div key={u.kind + u.source_id} className="list-item">
            <div className="list-item-title">
              <Link to={`/teacher/versions/${u.kind}/${u.source_id}`}>{u.title}</Link>
            </div>
            <div className="row small">
              <span className="badge badge-primary">{u.kind === 'lesson' ? 'Bài giảng' : 'Bài tập'} · bản {u.current_version}</span>
              <span>{u.movable} em chuyển được</span>
              {u.in_progress > 0 && <span className="muted">{u.in_progress} em đang làm dở</span>}
              {u.done > 0 && <span className="muted">{u.done} em đã nộp bản cũ</span>}
            </div>
          </div>
        ))
      )}
    </section>
  )
}

const keyOf = (e: Exercise) => (Array.isArray(e.answer_keys) ? e.answer_keys[0] : e.answer_keys) || {}
const same = (a: Exercise | null, b: Exercise | null) =>
  !!a && !!b && JSON.stringify([a.kind, a.question_md, a.options, keyOf(a).correct, keyOf(a).answer_md]) === JSON.stringify([b.kind, b.question_md, b.options, keyOf(b).correct, keyOf(b).answer_md])

function ExerciseCell({ ex, other, n, isNew }: { ex: Exercise | null; other?: Exercise | null; n: number; isNew?: boolean }) {
  if (!ex) return <div className="vc-cell muted" style={{ fontStyle: 'italic', padding: '0.5rem' }}>(không có câu này ở bản {isNew ? 'mới' : 'cũ'})</div>
  const k = keyOf(ex)
  const ok = other ? keyOf(other) : null
  const qDiff = other && other.question_md !== ex.question_md
  const ansDiff = other && ok && ok.correct !== k.correct
  const expDiff = other && ok && ok.answer_md !== k.answer_md

  return (
    <div className="vc-cell">
      <div className="row row-between" style={{ alignItems: 'center', marginBottom: '0.25rem' }}>
        <b>Câu {n}</b>
        {qDiff && (
          <span className={`badge ${isNew ? 'badge-ok' : 'badge-warn'} small`} style={{ fontSize: '0.72rem' }}>
            {isNew ? 'Đề mới' : 'Đề cũ'}
          </span>
        )}
      </div>
      <div style={qDiff ? { borderLeft: `3px solid ${isNew ? '#10b981' : '#f59e0b'}`, paddingLeft: '0.5rem', marginBottom: '0.5rem' } : { marginBottom: '0.5rem' }}>
        <Markdown>{ex.question_md}</Markdown>
      </div>
      {Array.isArray(ex.options) && (
        <ul className="small" style={{ listStyle: 'none', paddingLeft: 0, display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
          {ex.options.map((o: any, idx: number) => {
            const otherOpt = Array.isArray(other?.options) ? other?.options.find((x: any) => (x.label || x.id) === (o.label || o.id)) || other?.options[idx] : null
            const optDiff = otherOpt && (otherOpt.text !== o.text || otherOpt.statement !== o.statement)
            return (
              <li
                key={o.label || o.id || idx}
                style={{
                  padding: '0.2rem 0.4rem',
                  borderRadius: '4px',
                  backgroundColor: optDiff ? (isNew ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)') : 'transparent',
                  border: optDiff ? `1px dashed ${isNew ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}` : 'none',
                }}
              >
                {o.label ? `${o.label}. ${o.text}` : `${o.id}) ${o.statement}`}
                {optDiff && (
                  <span className="small muted" style={{ marginLeft: '0.5rem', fontSize: '0.7rem' }}>
                    ({isNew ? 'đã sửa' : 'gốc'})
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {k.correct != null && (
        <div
          className="small"
          style={{
            marginTop: '0.4rem',
            padding: '0.25rem 0.5rem',
            borderRadius: '4px',
            backgroundColor: ansDiff ? (isNew ? 'rgba(16,185,129,0.18)' : 'rgba(239,68,68,0.15)') : 'transparent',
            border: ansDiff ? `1px solid ${isNew ? 'rgba(16,185,129,0.5)' : 'rgba(239,68,68,0.4)'}` : 'none',
            display: 'inline-block',
          }}
        >
          <b>Đáp án đúng:</b> {typeof k.correct === 'string' ? k.correct : JSON.stringify(k.correct)}
          {ansDiff && (
            <span style={{ fontWeight: 600, color: isNew ? '#10b981' : '#ef4444', marginLeft: '0.5rem' }}>
              ({isNew ? 'đáp án mới' : 'đáp án cũ'})
            </span>
          )}
        </div>
      )}
      {k.answer_md && (
        <div style={{ marginTop: '0.4rem', fontSize: '0.85rem' }}>
          <span className="muted small"><b>Lời giải:</b> </span>
          {expDiff && (
            <span className={`badge ${isNew ? 'badge-ok' : 'badge-warn'} small`} style={{ fontSize: '0.7rem', marginRight: '0.35rem' }}>
              {isNew ? 'lời giải mới' : 'lời giải cũ'}
            </span>
          )}
          <Markdown>{k.answer_md}</Markdown>
        </div>
      )}
    </div>
  )
}

function Compare({ kind, sourceId }: { kind: Kind; sourceId: string }) {
  const { profile } = useAuth()
  const [oldId, setOldId] = useState('')
  const [side, setSide] = useState<'old' | 'new'>('new')
  const [busy, setBusy] = useState(false)

  const info = useAsync(() => fetchVersionInfo(kind, sourceId), [kind, sourceId])
  const v = info.data
  const older = (v?.versions || []).filter((x) => !x.current)
  const left = oldId || older[older.length - 1]?.id || ''
  const right = v?.current_id || ''

  const body = useAsync(async () => {
    if (!left || !right) return null
    if (kind === 'lesson') {
      const rows = unwrap(await supabase.from('lessons').select('id, title, content_md').in('id', [left, right]))
      return { lessons: Object.fromEntries(rows.map((r: any) => [r.id, r])) }
    }
    const rows: Exercise[] = unwrap(
      await supabase
        .from('exercises')
        .select('id, assignment_id, sort_order, kind, question_md, options, source_key, answer_keys(answer_md, correct)')
        .in('assignment_id', [left, right])
        .order('sort_order')
    )
    const of = (id: string) => rows.filter((e: any) => e.assignment_id === id)
    return { pairs: pairExercises(of(left), of(right)) }
  }, [left, right, kind])

  async function choose(choice: 'update' | 'keep') {
    if (
      choice === 'update' &&
      !(await askConfirm({
        title: 'Cập nhật lên bản mới?',
        message: 'Học sinh của bạn chưa làm bài sẽ chuyển sang bản mới. Em đang làm dở hoặc đã nộp giữ bản cũ.',
        confirmText: 'Cập nhật',
      }))
    )
      return
    if (
      choice === 'keep' &&
      !(await askConfirm({
        title: 'Xác nhận giữ bản cũ cho học sinh?',
        message: 'Học sinh của bạn sẽ tiếp tục làm theo nội dung bản cũ. Lưu ý: nếu học sinh học chung với giáo viên khác thì các em đó cũng có thể bị giữ lại ở bản cũ.',
        confirmText: 'Giữ bản cũ',
      }))
    )
      return
    setBusy(true)
    try {
      const r = unwrap(await supabase.rpc('apply_version', { p_kind: kind, p_source: sourceId, p_choice: choice }))
      const extra = [
        r.in_progress ? `${r.in_progress} em đang làm dở giữ bản cũ.` : '',
        r.blocked_by_keep ? `${r.blocked_by_keep} em học chung với giáo viên khác đã chọn giữ bản cũ.` : '',
      ].filter(Boolean).join(' ')
      notifyDone({
        title: choice === 'update' ? `Đã chuyển ${r.moved} em sang bản mới` : 'Đã giữ bản cũ',
        say: extra || (choice === 'update' ? 'Các em sẽ thấy bản mới ngay 📘' : 'Học sinh làm tiếp bản cũ nhé 📗'),
        autoClose: extra ? 5000 : 2000,
      })
      info.reload()
    } catch (e) {
      notifyError('Không lưu được lựa chọn', errMsg(e))
    } finally {
      setBusy(false)
    }
  }

  if (info.loading) return <Loading />
  if (info.error) return <ErrorBox message={info.error} onRetry={info.reload} />
  if (!v) return null
  const cur = v.versions.find((x) => x.current)
  const counts = v.counts

  return (
    <section>
      <div className="page-head">
        <h1>
          <span className="title-icon"><Icon name="library" /></span>So sánh phiên bản
        </h1>
        <Link to="/teacher/versions">← Bản mới</Link>
      </div>

      <div className="card">
        <ul className="version-list">
          {v.versions.map((x) => (
            <li key={x.id}>
              <b>Bản {x.version}</b>
              {x.current && <span className="badge badge-ok">hiện hành</span>} {x.change_note && <>— {x.change_note}</>}
            </li>
          ))}
        </ul>
        <div className="row small">
          <span>{counts.current} em đã ở bản mới</span>
          <span>{counts.movable} em chuyển được</span>
          {counts.in_progress > 0 && <span className="muted">{counts.in_progress} em đang làm dở</span>}
          {counts.done > 0 && <span className="muted">{counts.done} em đã nộp bản cũ</span>}
        </div>
        {profile?.role === 'teacher' && (
          <div className="row" style={{ gap: '0.75rem', marginTop: '0.75rem' }}>
            <button type="button" className="btn btn-primary" disabled={busy || !older.length} onClick={() => choose('update')}>
              Cập nhật lên bản {cur?.version}
            </button>
            <button type="button" className="btn btn-ghost" disabled={busy || !older.length} onClick={() => choose('keep')} title="Tiếp tục cho học sinh làm theo nội dung bản cũ">
              Giữ bản cũ
            </button>
          </div>
        )}
      </div>

      {older.length > 1 && (
        <label className="field">
          <span>So với bản</span>
          <select value={left} onChange={(e) => setOldId(e.target.value)}>
            {older.map((x) => (
              <option key={x.id} value={x.id}>
                Bản {x.version}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="row vc-switch">
        <button type="button" className={side === 'old' ? 'tab active' : 'tab'} onClick={() => setSide('old')}>
          Bản cũ
        </button>
        <button type="button" className={side === 'new' ? 'tab active' : 'tab'} onClick={() => setSide('new')}>
          Bản mới
        </button>
      </div>

      {body.loading ? (
        <Loading />
      ) : body.error ? (
        <ErrorBox message={body.error} onRetry={body.reload} />
      ) : !older.length ? (
        <p className="muted">Bài này mới có một bản.</p>
      ) : (
        <div className="vc" data-side={side}>
          <div className="vc-row vc-head">
            <div className="vc-cell vc-old">Bản {older.find((x) => x.id === left)?.version}</div>
            <div className="vc-cell vc-new">Bản {cur?.version}</div>
          </div>
          {body.data?.lessons && (
            <div
              className={`vc-row ${
                body.data.lessons[left]?.content_md !== body.data.lessons[right]?.content_md ||
                body.data.lessons[left]?.title !== body.data.lessons[right]?.title
                  ? 'is-changed'
                  : ''
              }`}
            >
              {(body.data.lessons[left]?.content_md !== body.data.lessons[right]?.content_md ||
                body.data.lessons[left]?.title !== body.data.lessons[right]?.title) && (
                <span className="badge badge-warn vc-tag">Nội dung đã sửa</span>
              )}
              <div className="vc-old">
                <div className="vc-cell">
                  <h4>{body.data.lessons[left]?.title}</h4>
                  <Markdown>{body.data.lessons[left]?.content_md || ''}</Markdown>
                </div>
              </div>
              <div className="vc-new">
                <div className="vc-cell">
                  <h4>{body.data.lessons[right]?.title}</h4>
                  <Markdown>{body.data.lessons[right]?.content_md || ''}</Markdown>
                </div>
              </div>
            </div>
          )}
          {body.data?.pairs?.map(([o, n], i) => {
            const isSame = same(o, n)
            let changeSummary = 'Đã sửa'
            if (!o) changeSummary = '+ Câu mới'
            else if (!n) changeSummary = '- Đã bỏ'
            else {
              const parts = []
              if (o.question_md !== n.question_md) parts.push('đề bài')
              if (JSON.stringify(o.options) !== JSON.stringify(n.options)) parts.push('phương án')
              if (keyOf(o).correct !== keyOf(n).correct) parts.push('đáp án')
              if (keyOf(o).answer_md !== keyOf(n).answer_md) parts.push('lời giải')
              if (parts.length) changeSummary = `Sửa: ${parts.join(', ')}`
            }
            return (
              <div key={(n || o)?.id || i} className={isSame ? 'vc-row' : 'vc-row is-changed'}>
                {!isSame && (
                  <span className={`badge ${!o ? 'badge-ok' : !n ? 'badge-warn' : 'badge-warn'} vc-tag`}>
                    {changeSummary}
                  </span>
                )}
                <div className="vc-old">
                  <ExerciseCell ex={o} other={n} n={i + 1} isNew={false} />
                </div>
                <div className="vc-new">
                  <ExerciseCell ex={n} other={o} n={i + 1} isNew={true} />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
