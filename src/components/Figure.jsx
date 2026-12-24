import { createContext, useContext, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BLOCKED_IMAGE_TEXT, isAllowedImageSrc } from '../lib/imagePolicy.js'
import { themedSvg } from '../lib/svg.js'
import { useTheme } from '../lib/theme.js'

export const FigureInLink = createContext(false)

/** @param {{ node?: any, src?: string, alt?: string, title?: string }} props */
export default function Figure({ src, alt, title }) {
  const theme = useTheme()
  const blocked = Boolean(src && !isAllowedImageSrc(src))
  const imageSrc = src && !blocked ? themedSvg(src, theme) : ''
  const description = alt || title || 'Hình minh họa'
  const [failedSrc, setFailedSrc] = useState('')
  const [open, setOpen] = useState(false)
  const trigger = useRef(null)
  const inLink = useContext(FigureInLink)
  const available = imageSrc && failedSrc !== imageSrc
  const preview = <img src={imageSrc} alt={description} loading="lazy" onError={() => setFailedSrc(imageSrc)} />

  return (
    <span className="figure">
      {available ? (
        inLink ? <span className="figure-preview">{preview}</span> : (
          <button type="button" ref={trigger} className="figure-preview" aria-label={`Phóng to: ${description}`} aria-haspopup="dialog"
            onClick={() => setOpen(true)}>{preview}</button>
        )
      ) : blocked ? (
        <span className="figure-unavailable img-blocked" role="note">{BLOCKED_IMAGE_TEXT}{alt ? ` (${alt})` : ''}</span>
      ) : (
        <span className={imageSrc ? 'figure-unavailable is-load-error' : 'figure-unavailable'} role="img"
          aria-label={`${description} — Không xem được ảnh`}>Không xem được ảnh</span>
      )}
      {title && <span className="figcaption">{title}</span>}
      {open && available && createPortal(
        <dialog className="figure-dialog" aria-label={description} ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal() }}
          onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }) }}>
          <form method="dialog"><button type="submit" className="btn btn-small" autoFocus>Đóng</button></form>
          <img src={imageSrc} alt={description} />
          {title && <p>{title}</p>}
        </dialog>, document.body
      )}
    </span>
  )
}
