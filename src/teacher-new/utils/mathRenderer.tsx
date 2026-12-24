import React from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { convertText } from './autoMath.js'
import { BLOCKED_IMAGE_TEXT, isAllowedImageSrc } from '../../lib/imagePolicy.js'

export function renderMathToString(tex: string, displayMode = false): string | undefined {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      strict: false,
      displayMode,
    })
  } catch (err) {
    console.warn('KaTeX render error:', err)
    return undefined
  }
}

type Align = 'left' | 'center' | 'right' | null

export interface MathToken {
  type: 'text' | 'math' | 'image' | 'table'
  value?: string
  tex?: string
  html?: string
  display?: boolean
  src?: string
  alt?: string
  title?: string
  header?: string[]
  align?: Align[]
  rows?: string[][]
}

// G5-04: bảng Markdown kiểu GFM (dòng tiêu đề, dòng | --- |, các dòng dữ liệu) như bộ hiển thị chung (RENDER-1).
// Khác GFM một chút cho dễ dùng: dấu | trong $...$ không tách ô ($|x|$); muốn có | trong chữ thường thì viết \|.
const SEP_CELL = /^:?-+:?$/

function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []
  let cur = ''
  let inMath = false
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '\\' && s[i + 1] === '|') {
      cur += inMath ? '\\|' : '|'
      i++
      continue
    }
    if (ch === '$') inMath = !inMath
    if (ch === '|' && !inMath) {
      cells.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  cells.push(cur.trim())
  return cells
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  return left && right ? 'center' : right ? 'right' : left ? 'left' : null
}

/** Tách chữ thành đoạn thường và bảng (theo dòng). */
function splitTables(text: string): MathToken[] {
  const lines = text.split('\n')
  const out: MathToken[] = []
  let buf: string[] = []
  const flush = () => {
    if (buf.length) out.push(...parseInline(buf.join('\n')))
    buf = []
  }
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].includes('|') && i + 1 < lines.length ? splitRow(lines[i]) : null
    const seps = header ? splitRow(lines[i + 1]) : []
    if (!header || seps.length !== header.length || !seps.every((c) => SEP_CELL.test(c))) {
      buf.push(lines[i])
      continue
    }
    flush()
    const rows: string[][] = []
    let j = i + 2
    for (; j < lines.length && lines[j].trim() !== '' && lines[j].includes('|'); j++) {
      const cells = splitRow(lines[j])
      rows.push(header.map((_, k) => cells[k] ?? ''))
    }
    out.push({ type: 'table', header, align: seps.map(alignOf), rows })
    i = j - 1
  }
  flush()
  return out
}

export function parseMathMarkdown(text: string): MathToken[] {
  if (!text) return []
  return text.includes('|') ? splitTables(text) : parseInline(text)
}

function parseInline(text: string): MathToken[] {

  // 1. Phân giải ảnh Markdown: ![alt](url "title")
  const tokens: MathToken[] = []
  const imgRegex = /!\[([^\]]*)\]\(([^)"]+)(?:\s+"([^"]*)")?\)/g
  let lastIdx = 0
  let match: RegExpExecArray | null

  while ((match = imgRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: text.slice(lastIdx, match.index) })
    }
    tokens.push({
      type: 'image',
      alt: match[1] || '',
      // ![](<url>) của bộ nhập RENDER-1B: bỏ cặp < >
      src: (match[2] || '').trim().replace(/^<(.*)>$/, '$1'),
      title: match[3] || match[1] || '',
    })
    lastIdx = match.index + match[0].length
  }
  if (lastIdx < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIdx) })
  }

  // 2. Phân giải công thức $$...$$ và $...$
  const mathProcessed: MathToken[] = []
  for (const token of tokens) {
    if (token.type === 'image') {
      mathProcessed.push(token)
      continue
    }

    const raw = token.value || ''
    const mathRegex = /(\$\$[^\$]+\$\$|\$[^\$]+\$)/g
    const parts = raw.split(mathRegex)

    for (const part of parts) {
      if (!part) continue
      if (part.startsWith('$$') && part.endsWith('$$')) {
        const tex = part.slice(2, -2).trim()
        mathProcessed.push({
          type: 'math',
          display: true,
          tex,
          html: renderMathToString(tex, true),
        })
      } else if (part.startsWith('$') && part.endsWith('$')) {
        const tex = part.slice(1, -1).trim()
        mathProcessed.push({
          type: 'math',
          display: false,
          tex,
          html: renderMathToString(tex, false),
        })
      } else {
        // 3. Với văn bản thường: cho qua autoMath để nhận diện phân số a/b, số mũ x², chỉ số N_A, căn thức...
        try {
          const converted = convertText(part)
          for (const c of converted) {
            if (c.type === 'math') {
              mathProcessed.push({
                type: 'math',
                display: false,
                tex: c.tex,
                html: renderMathToString(c.tex, false),
              })
            } else {
              mathProcessed.push({ type: 'text', value: c.value })
            }
          }
        } catch {
          mathProcessed.push({ type: 'text', value: part })
        }
      }
    }
  }

  return mathProcessed
}

const cellStyle = (align: Align | undefined): React.CSSProperties => ({
  border: '1px solid var(--border)',
  padding: '4px 8px',
  textAlign: align ?? undefined,
  verticalAlign: 'top',
})

const ITALIC_RE = /(?<![\p{L}\p{N}_])(_(?![\s_])[^_\n]*[^\s_]_)(?![\p{L}\p{N}_])/gu

function renderItalic(text: string): React.ReactNode {
  if (!text.includes('_')) return text
  const out: React.ReactNode[] = []
  let last = 0
  let key = 0
  for (const m of text.matchAll(ITALIC_RE)) {
    const idx = m.index ?? 0
    if (idx > last) out.push(text.slice(last, idx))
    out.push(<em key={key++}>{m[1].slice(1, -1)}</em>)
    last = idx + m[0].length
  }
  if (last === 0) return text
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function renderMathMarkdown(text: string): React.ReactNode {
  if (!text) return null
  const tokens = parseMathMarkdown(text)

  return (
    <span className="math-markdown-rendered">
      {tokens.map((token, i) => {
        if (token.type === 'table') {
          // bảng rộng cuộn ngang trong khung, không tràn trang
          return (
            <span key={i} className="math-table-wrap" style={{ display: 'block', maxWidth: '100%', overflowX: 'auto', margin: '8px 0' }}>
              <table className="math-table" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr>{token.header!.map((c, k) => <th key={k} style={cellStyle(token.align![k])}>{renderMathMarkdown(c)}</th>)}</tr>
                </thead>
                <tbody>
                  {token.rows!.map((row, r) => (
                    <tr key={r}>{row.map((c, k) => <td key={k} style={cellStyle(token.align![k])}>{renderMathMarkdown(c)}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </span>
          )
        }

        if (token.type === 'image') {
          if (!isAllowedImageSrc(token.src)) {
            return (
              <span key={i} className="figure math-figure img-blocked" role="note"
                style={{ display: 'block', margin: '10px 0', padding: '10px 12px', border: '1px dashed var(--border)', borderRadius: '8px', color: 'var(--muted)', fontSize: '13px' }}>
                {BLOCKED_IMAGE_TEXT}{token.alt ? ` (${token.alt})` : ''}
              </span>
            )
          }
          return (
            <span key={i} className="figure math-figure" style={{ display: 'block', margin: '10px 0', textAlign: 'center' }}>
              <img
                src={token.src}
                alt={token.alt || token.title}
                loading="lazy"
                style={{ maxWidth: '100%', maxHeight: '380px', borderRadius: '8px', border: '1px solid var(--border)' }}
              />
              {token.title && (
                <span className="figcaption" style={{ display: 'block', fontSize: '12px', color: 'var(--muted)', marginTop: '4px', fontStyle: 'italic' }}>
                  {token.title}
                </span>
              )}
            </span>
          )
        }

        if (token.type === 'math') {
          if (token.html === undefined) return <span key={i}>{token.tex}</span>
          if (token.display) {
            return (
              <span
                key={i}
                className="math-display-block"
                style={{ display: 'block', margin: '8px 0', overflowX: 'auto', textAlign: 'center' }}
                dangerouslySetInnerHTML={{ __html: token.html }}
              />
            )
          }
          return (
            <span
              key={i}
              className="math-inline-render"
              dangerouslySetInnerHTML={{ __html: token.html }}
            />
          )
        }

        // Xử lý in đậm **...**, chữ nghiêng _..._ và xuống dòng \n
        const val = token.value || ''
        const boldParts = val.split(/(\*\*[^*]+\*\*)/g)
        return (
          <span key={i}>
            {boldParts.map((bp, j) => {
              if (bp.startsWith('**') && bp.endsWith('**')) {
                return <strong key={j}>{bp.slice(2, -2)}</strong>
              }
              if (bp.includes('\n')) {
                const lines = bp.split('\n')
                return (
                  <React.Fragment key={j}>
                    {lines.map((line, k) => (
                      <React.Fragment key={k}>
                        {renderItalic(line)}
                        {k < lines.length - 1 && <br />}
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                )
              }
              return <React.Fragment key={j}>{renderItalic(bp)}</React.Fragment>
            })}
          </span>
        )
      })}
    </span>
  )
}

export default renderMathMarkdown
