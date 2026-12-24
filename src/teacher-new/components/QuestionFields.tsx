import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { packImages, unpackImages } from '../../lib/svg.js'
import type { LibraryExercise, QuestionEdit } from '../../lib/teacherData'
import { addChoice, removeChoice } from '../utils/assignmentDraftEdit'
import Icon from './Icon'
import MathToolbar from './MathToolbar'
import MathGuideModal from './MathGuideModal'
import ReportDialog from './ReportDialog'

type Input = HTMLInputElement | HTMLTextAreaElement

/** Thanh ký hiệu + các ô của một câu (5 loại), dùng chung Báo lỗi đề và trình soạn. Đổi câu thì đặt key mới để nạp lại ảnh đã gọn. */
export default function QuestionFields({ kind, value, onChange, disabled, allowImages, onError, autoFocus, structural, aside, errors = {} }: {
  kind: LibraryExercise['kind']; value: QuestionEdit; onChange: (change: (q: QuestionEdit) => QuestionEdit) => void
  disabled: boolean; allowImages: boolean; onError: (message: string) => void; autoFocus?: boolean
  /** Trình soạn: thêm / xóa được phương án, ý, chỗ trống */
  structural?: boolean
  errors?: Record<string, string>
  aside?: ReactNode
}) {
  const [packed, setPacked] = useState(() => packImages(value.question_md))
  const [active, setActive] = useState('question_md')
  const [guide, setGuide] = useState(false)
  const inputs = useRef(new Map<string, Input>())
  const selections = useRef(new Map<string, [number, number]>())
  const pending = useRef<(() => void) | null>(null)
  const pendingGuide = useRef(false)

  function write(field: string, text: string) {
    onChange((d) => {
      if (field.startsWith('option:')) return { ...d, options: d.options?.map((o, i) => i === Number(field.slice(7)) ? { ...o, [kind === 'mcq' ? 'text' : 'statement']: text } : o) }
      if (field.startsWith('blank:')) return { ...d, correct: { ...(typeof d.correct === 'object' ? d.correct : {}), [field.slice(6)]: text } }
      return { ...d, [field]: text }
    })
  }
  function writeQuestion(text: string) {
    setPacked((p) => ({ ...p, text }))
    write('question_md', unpackImages(text, packed.images))
  }
  function replaceQuestion(text: string) {
    setPacked(packImages(text))
    write('question_md', text)
  }
  const remember = (field: string, el: Input) => selections.current.set(field, [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length])
  const bind = (field: string) => ({
    ref: (el: Input | null) => { if (el) inputs.current.set(field, el); else inputs.current.delete(field) },
    onFocus: (e: { currentTarget: Input }) => { setActive(field); remember(field, e.currentTarget) },
    onSelect: (e: { currentTarget: Input }) => remember(field, e.currentTarget),
    onBlur: (e: { currentTarget: Input }) => remember(field, e.currentTarget),
    onChange: (e: { currentTarget: Input }) => { remember(field, e.currentTarget); if (field === 'question_md') writeQuestion(e.currentTarget.value); else write(field, e.currentTarget.value) },
    disabled,
    'data-field': field,
    'aria-invalid': Boolean(errors[field]),
    'aria-describedby': errors[field] ? `qf-error-${field}` : undefined,
  })
  function insert(snippet: string, offset?: number) {
    if (disabled) return
    const el = inputs.current.get(active)
    if (!el) return
    const [start, end] = selections.current.get(active) ?? [el.value.length, el.value.length]
    const selected = el.value.slice(start, end)
    let text = snippet
    if (selected && snippet === '\\frac{a}{b}') text = `\\frac{${selected}}{b}`
    else if (snippet === '$...$') text = `$${selected}$`
    else if (selected && snippet.startsWith('^{')) text = `^{${selected}}`
    else if (selected && snippet.startsWith('_{')) text = `_{${selected}}`
    const next = el.value.slice(0, start) + text + el.value.slice(end)
    if (active === 'question_md') writeQuestion(next)
    else write(active, next)
    const pos = start + (snippet === '$...$' ? selected ? text.length : 1 : Math.min(offset ?? text.length, text.length))
    const focus = () => { el.focus(); el.setSelectionRange(pos, pos); remember(active, el) }
    // Bảng hướng dẫn là dialog lồng: đợi đóng rồi mới đưa focus về ô.
    pending.current = focus
    pendingGuide.current = guide
  }
  useLayoutEffect(() => { if (!pendingGuide.current && pending.current) { pending.current(); pending.current = null } }, [value])
  useEffect(() => { if (!guide && pending.current) { pending.current(); pending.current = null } }, [guide])

  const correct = value.correct && typeof value.correct === 'object' ? value.correct : {}
  const choices = value.options ?? []
  const desc = active.startsWith('option:') ? `${kind === 'mcq' ? 'Phương án' : 'Nội dung ý'} ${choices[Number(active.slice(7))]?.label ?? choices[Number(active.slice(7))]?.id}`
    : active.startsWith('blank:') ? `Đáp án chỗ trống ${active.slice(6)}` : ({ question_md: 'Nội dung đề bài', correct: 'Đáp án đúng', answer_md: 'Đáp án tự luận', method_md: 'Lời giải' }[active] ?? 'Ô đang soạn')
  const removeButton = (i: number, label: string, min: number) => structural && (
    <button type="button" className="icon-btn icon-btn-sm" aria-label={label} title={label} disabled={choices.length <= min}
      onClick={() => { setActive('question_md'); onChange((d) => removeChoice(kind, d, i)) }}><Icon name="trash" size={14} /></button>
  )
  const addButton = (label: string, max: number) => structural && choices.length < max && (
    <button type="button" className="btn-secondary btn-sm qf-add" onClick={() => onChange((d) => addChoice(kind, d))}><Icon name="plus" size={14} /> {label}</button>
  )

  const errorText = (field: string) => errors[field] && <small id={`qf-error-${field}`} className="aed-field-error">{errors[field]}</small>
  return <>
    <div className="rep-toolbar" inert={disabled || undefined}><MathToolbar onInsert={insert} onOpenGuide={() => setGuide(true)} activeFieldDesc={desc} /></div>
    <div className="rep-edit-body">
      <div className="rep-edit-fields">
        <label>Nội dung đề bài<textarea aria-label="Nội dung đề bài" required rows={4} {...bind('question_md')} value={packed.text} autoFocus={autoFocus} />{errorText('question_md')}</label>
        {allowImages && <div className="rep-edit-image"><label className="btn-secondary btn-sm">{value.question_md.includes('![') ? 'Thay ảnh' : 'Thêm ảnh'}<input type="file" accept="image/*" className="rep-file" disabled={disabled} onChange={(e) => {
          const file = e.target.files?.[0]; e.target.value = ''
          if (!file || disabled) return
          if (!file.type.startsWith('image/')) return onError('Tệp này không phải ảnh.')
          if (file.size > 5 * 1024 * 1024) return onError('Vui lòng chọn ảnh nhỏ hơn 5 MB.')
          const reader = new FileReader()
          reader.onerror = () => onError('Không đọc được ảnh. Hãy thử lại.')
          reader.onload = () => replaceQuestion(value.question_md.replace(/!\[[^\]]*\]\([^)]*\)/g, '') + `\n\n![Hình của câu hỏi](${reader.result})`)
          reader.readAsDataURL(file)
        }} /></label>{value.question_md.includes('![') && <button type="button" className="btn-secondary btn-sm" disabled={disabled} onClick={() => replaceQuestion(value.question_md.replace(/!\[[^\]]*\]\([^)]*\)/g, ''))}>Bỏ ảnh</button>}</div>}
        {kind === 'mcq' && <fieldset disabled={disabled}><legend>Phương án (chấm tròn là đáp án đúng)</legend>{choices.map((o, i) => <div className="rep-edit-option" key={o.label} data-field="correct" aria-invalid={Boolean(errors.correct)}><label><input type="radio" name="rep-correct" aria-label={`Đáp án ${o.label}`} checked={value.correct === o.label} onChange={() => write('correct', o.label!)} />{o.label}.</label><textarea rows={2} required aria-label={`Phương án ${o.label}`} {...bind(`option:${i}`)} value={o.text ?? ''} />{removeButton(i, `Xóa phương án ${o.label}`, 2)}{errorText(`option:${i}`)}</div>)}{addButton('Thêm phương án', 8)}{errorText('correct')}{errorText('options')}</fieldset>}
        {(kind === 'true_false' || kind === 'fill_blank') && <fieldset disabled={disabled}><legend>{kind === 'true_false' ? 'Các ý đúng / sai' : 'Các chỗ trống'}</legend>{choices.map((o, i) => <div className="rep-edit-statement" key={o.id}>
          <label>Nội dung ý {o.id}<textarea rows={2} required aria-label={`Nội dung ý ${o.id}`} {...bind(`option:${i}`)} value={o.statement ?? ''} />{errorText(`option:${i}`)}</label>
          {kind === 'true_false' ? <div className="row-gap" data-field={`blank:${o.id}`} aria-invalid={Boolean(errors[`blank:${o.id}`])}>{[true, false].map((v) => <label key={String(v)}><input type="radio" name={`tf-${o.id}`} required checked={String(correct[o.id!]) === String(v)} onChange={() => onChange((d) => ({ ...d, correct: { ...(typeof d.correct === 'object' ? d.correct : {}), [o.id!]: v } }))} />{v ? 'Đúng' : 'Sai'}</label>)}{removeButton(i, `Xóa ý ${o.id}`, 1)}</div>
            : <div className="qf-blank"><label>Đáp án chỗ trống {o.id}<input aria-label={`Đáp án chỗ trống ${o.id}`} type="text" required {...bind(`blank:${o.id}`)} value={String(correct[o.id!] ?? '')} />{errorText(`blank:${o.id}`)}</label>{removeButton(i, `Xóa ý ${o.id}`, 1)}</div>}
          {kind === 'true_false' && errorText(`blank:${o.id}`)}
        </div>)}{addButton('Thêm ý', kind === 'true_false' ? 4 : 26)}{errorText('options')}</fieldset>}
        {kind === 'short' && <label>Đáp án đúng<input aria-label="Đáp án đúng" type="text" required {...bind('correct')} value={typeof value.correct === 'string' ? value.correct : ''} />{errorText('correct')}<small className="muted">Các đáp án tương đương ngăn bằng dấu ;</small></label>}
        {kind === 'essay' && <label>Đáp án tự luận<textarea aria-label="Đáp án tự luận" rows={3} {...bind('answer_md')} value={value.answer_md ?? ''} /></label>}
        <label>Lời giải<textarea aria-label="Lời giải" rows={3} {...bind('method_md')} value={value.method_md ?? ''} /></label>
      </div>
      {aside}
    </div>
    {guide && <ReportDialog label="Bảng hướng dẫn gõ công thức" className="rep-guide-dialog" onClose={() => setGuide(false)}><MathGuideModal isOpen onClose={() => setGuide(false)} onInsertSnippet={(s) => insert(s)} /></ReportDialog>}
  </>
}
