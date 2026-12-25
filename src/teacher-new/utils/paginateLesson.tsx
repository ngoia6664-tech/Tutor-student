import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import Markdown from '../../components/Markdown.jsx'
import { splitLesson } from '../../components/LessonView.jsx'
import {
  pageAtAnchor,
  type PaginatedLesson,
  type PaginatedPage,
  type PaginatedSection,
} from './lessonPresenter'

export { pageAtAnchor }
export type { PaginatedLesson, PaginatedPage, PaginatedSection }

export type PhanType =
  | 'hinh-dung'
  | 'y-chinh'
  | 'cong-thuc'
  | 'vi-du'
  | 'ghi-nho'
  | 'loi'
  | 'khac'

const PHAN_TYPES = new Map<string, PhanType>([
  ['hình dung dễ hiểu', 'hinh-dung'],
  ['ý chính', 'y-chinh'],
  ['công thức', 'cong-thuc'],
  ['ví dụ', 'vi-du'],
  ['ghi nhớ', 'ghi-nho'],
  ['lỗi hay gặp', 'loi'],
])

/** Phân loại tiêu đề phần (###) thành 7 nhóm hiển thị của cách B. */
export function classifyPhan(title?: string | null): PhanType {
  const key = (title || '').normalize('NFC').trim().replace(/[\s\u00A0]+/g, ' ').toLowerCase()
  return PHAN_TYPES.get(key) ?? 'khac'
}

interface PhanInfo {
  id: number
  type: PhanType
  headingNode: HTMLElement
  title: string
}

interface PhanGroup {
  phan: PhanInfo
  atoms: Atom[]
}

interface RawSection {
  id: number
  title: string
  intro: boolean
  number: number | null
  heading: HTMLElement | null
  blocks: HTMLElement[]
  start: number
  end: number
  screens: number
}

interface Atom {
  node: HTMLElement
  block: number
  table?: boolean
  tableId?: number
  list?: boolean
  listId?: number
  heading?: boolean
  keepWithNext?: boolean
  image?: boolean
  wideImage?: boolean
  textPara?: boolean
  phan: PhanInfo | null
  isPhanHeading?: boolean
}

type ZoomStyle = CSSStyleDeclaration & { zoom: string }

const EMPTY_RESULT: PaginatedLesson = { pages: [], sections: [], sectionCount: 0 }

/** Tách nội dung bài giảng thành danh sách chunks Markdown giống bản mẫu đã duyệt. */
export function buildLessonChunks(contentMd: string): { chunks: string[]; hasIntro: boolean } {
  const lesson = splitLesson(contentMd)
  const chunks: string[] = []
  const intro = [lesson.eyebrow ? `_${lesson.eyebrow}_` : '', lesson.intro].filter(Boolean).join('\n\n')
  if (intro) chunks.push(intro)
  for (const page of lesson.pages) {
    if (lesson.marked) {
      chunks.push([page.lead, ...page.sections.map((s) => `## ${s.title}\n\n${s.body}`)].filter(Boolean).join('\n\n'))
    } else {
      for (const s of page.sections) chunks.push(`## ${s.title}\n\n${s.body}`)
    }
  }
  if (!chunks.length) chunks.push(contentMd || 'Bài giảng chưa có nội dung.')
  return { chunks, hasIntro: Boolean(intro) }
}

/**
 * Chia bài giảng thành các màn vừa khung chiếu (kiểu Từng màn, cách B "Hai cột").
 * Vùng đo gắn trực tiếp vào `container` (`.lp-root`) để kế thừa đúng font, cỡ chữ và biến màu với vùng hiển thị.
 * `flow` (kiểu Kéo xuống): mỗi mục là một "trang" cao tùy ý, không chia màn; số thứ tự khối giữ như khi chia màn.
 */
export async function paginateLesson(
  contentMd: string,
  container?: HTMLElement | null,
  signal?: AbortSignal,
  flow = false,
): Promise<PaginatedLesson> {
  const isAborted = () => Boolean(signal?.aborted || (container && !container.isConnected))

  // Chờ một microtask để thoát khỏi vòng đời React trước khi gọi flushSync cho vùng đo.
  await Promise.resolve()
  if (isAborted()) return EMPTY_RESULT

  const { chunks, hasIntro } = buildLessonChunks(contentMd)
  const mountParent = container ?? document.body

  const host = document.createElement('div')
  host.className = 'lp-pagination-source'
  host.setAttribute('aria-hidden', 'true')
  mountParent.append(host)

  const root = createRoot(host)
  const measure = document.createElement('article')
  measure.className = `lp-page-content lp-measuring${flow ? ' lp-flow' : ''}`
  measure.setAttribute('aria-hidden', 'true')
  mountParent.append(measure)

  try {
    flushSync(() => {
      root.render(
        <div>
          {chunks.map((md, i) => (
            <Markdown key={i}>{md}</Markdown>
          ))}
        </div>,
      )
    })

    if (document.fonts?.ready) await document.fonts.ready
    if (isAborted()) return EMPTY_RESULT

    await Promise.all(
      [...host.querySelectorAll<HTMLImageElement>('img')].map(async (img) => {
        img.loading = 'eager'
        if (typeof img.decode === 'function') {
          try {
            await img.decode()
          } catch {
            /* Ảnh lỗi vẫn giữ chú thích của renderer. */
          }
        }
      }),
    )
    if (isAborted()) return EMPTY_RESULT

    // KaTeX tải font khi công thức xuất hiện; đợi thêm sau khi ảnh đã hoàn tất.
    if (document.fonts?.ready) await document.fonts.ready
    if (isAborted()) return EMPTY_RESULT

    // Ẩn số tự động khi mọi mục của danh sách đánh số đã tự bắt đầu bằng đúng số thứ tự.
    for (const ol of host.querySelectorAll<HTMLOListElement>('ol')) {
      const start = Number(ol.getAttribute('start') || 1)
      const items = [...ol.children].filter((n): n is HTMLLIElement => n.tagName === 'LI')
      if (
        items.length &&
        items.every((li, i) => {
          const m = (li.textContent ?? '').trimStart().match(/^(\d+)[.)]\s+/)
          return Boolean(m && Number(m[1]) === start + i)
        })
      ) {
        ol.classList.add('lp-ol-self-numbered')
      }
      // File nhập ghi "1. 1. Tên mục": markdown thành danh sách lồng nhau, ẩn số bên ngoài.
      if (
        items.length &&
        items.every(
          (li, i) =>
            li.children.length === 1 &&
            li.firstElementChild?.matches('ol') &&
            (li.firstElementChild as HTMLOListElement).start === start + i,
        )
      ) {
        ol.classList.add('lp-ol-self-numbered')
      }
    }

    // Hình quá rộng (tỉ lệ > 2.8) giữ đủ ngang để chữ trong hình không bị thu quá nhỏ.
    for (const img of host.querySelectorAll<HTMLImageElement>('img')) {
      if (img.naturalWidth && img.naturalHeight && img.naturalWidth / img.naturalHeight > 2.8) {
        img.dataset.wideImg = 'true'
      }
    }

    const rawSections: RawSection[] = []
    let numberedCount = 0
    for (const [ci, md] of [...host.querySelectorAll<HTMLElement>(':scope > div > .md')].entries()) {
      let section: RawSection | null = null
      for (const child of [...md.children]) {
        const node = child as HTMLElement
        if (!section || node.tagName === 'H2') {
          const isH2 = node.tagName === 'H2'
          const isIntro = !isH2 && ci === 0 && hasIntro && rawSections.length === 0
          const number = isIntro ? null : ++numberedCount
          const title = isH2 ? plainTitle(node) : isIntro ? 'Mở đầu' : `Mục ${number}`
          section = {
            id: rawSections.length,
            title,
            intro: isIntro,
            number,
            heading: null,
            blocks: [],
            start: 0,
            end: 0,
            screens: 1,
          }
          rawSections.push(section)
          if (isH2) {
            section.heading = node.cloneNode(true) as HTMLElement
            continue
          }
        }
        section.blocks.push(node.cloneNode(true) as HTMLElement)
      }
    }
    if (!rawSections.length) {
      rawSections.push({
        id: 0,
        title: 'Mở đầu',
        intro: true,
        number: null,
        heading: null,
        blocks: [],
        start: 0,
        end: 0,
        screens: 1,
      })
    }

    const pages: PaginatedPage[] = []
    const viewportWidth = container?.clientWidth || window.innerWidth
    const maxHeight = measure.clientHeight
    const MIN_IMG_HEIGHT = 240
    const SAFETY = 8

    function shell(section: RawSection, continuation: boolean): HTMLDivElement {
      const wrap = document.createElement('div')
      wrap.className = 'md lp-page-flow'
      if (section.heading) {
        const h = section.heading.cloneNode(true) as HTMLElement
        h.dataset.heading = 'true'
        if (continuation) {
          h.append(' (tiếp)')
          h.dataset.repeat = 'true'
        }
        wrap.append(h)
      } else if (continuation) {
        const h = document.createElement('h2')
        h.textContent = `${section.title} (tiếp)`
        h.dataset.repeat = 'true'
        wrap.append(h)
      }
      return wrap
    }

    function fit(wrap: HTMLDivElement, allowShrink = true): boolean {
      measure.replaceChildren(wrap)
      if (maxHeight <= 0) return true
      // Chỉ thu nhỏ phần quá rộng, không làm nhỏ chữ của cả trang.
      for (const el of wrap.querySelectorAll<HTMLElement>('table, .katex-display > .katex')) {
        const style = el.style as ZoomStyle
        style.zoom = ''
        const parent = el.parentElement
        if (!parent) continue
        delete parent.dataset.wide
        const available = parent.clientWidth
        const width = Math.max(el.scrollWidth, el.getBoundingClientRect().width)
        if (available > 0 && width > available) {
          style.zoom = Math.max(0.7, available / width).toFixed(4)
        }
        if (available > 0 && parent.scrollWidth > available + 2) {
          parent.dataset.wide = 'true'
        }
      }
      if (flow) {
        // Công thức trong dòng không tự xuống dòng được thì thu vừa cột chữ, tránh mất phần bên phải.
        for (const base of wrap.querySelectorAll<HTMLElement>('.katex-html > .base')) {
          const block = base.closest<HTMLElement>('p,li,h2,h3,h4,h5,h6')
          if (!block || base.closest('.katex-display,table')) continue
          const available = block.clientWidth - 8
          const width = base.getBoundingClientRect().width
          const style = base.closest<HTMLElement>('.katex')!.style as ZoomStyle
          if (width > available) style.zoom = ((Number(style.zoom) || 1) * (available / width)).toFixed(4)
        }
        return true
      }
      const fits = () =>
        measure.scrollHeight <= maxHeight &&
        wrap.getBoundingClientRect().height <= maxHeight - SAFETY
      const imgs = [...wrap.querySelectorAll<HTMLImageElement>('.figure img')]
      for (const img of imgs) img.style.maxHeight = ''
      if (fits()) return true
      if (!allowShrink || !imgs.length) return false
      // Giảm vừa đủ chiều cao hình (tối thiểu 240px) để hình đứng cùng khối trước/sau.
      const maxRendered = Math.max(...imgs.map((img) => img.getBoundingClientRect().height))
      if (maxRendered <= MIN_IMG_HEIGHT) return false
      for (const img of imgs) img.style.maxHeight = `${MIN_IMG_HEIGHT}px`
      if (!fits()) {
        for (const img of imgs) img.style.maxHeight = ''
        return false
      }
      let lo = MIN_IMG_HEIGHT
      let hi = Math.floor(maxRendered)
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1
        for (const img of imgs) img.style.maxHeight = `${mid}px`
        if (fits()) lo = mid
        else hi = mid - 1
      }
      for (const img of imgs) img.style.maxHeight = `${lo}px`
      return fits()
    }

    for (const section of rawSections) {
      section.start = pages.length
      const atoms: Atom[] = []
      let blockId = 0
      let tableSeq = 0
      let listSeq = 0
      let phanSeq = 0
      let currentPhan: PhanInfo | null = null

      for (const node of section.blocks) {
        if (node.tagName === 'H3') {
          const title = plainTitle(node)
          currentPhan = {
            id: ++phanSeq,
            type: classifyPhan(title),
            headingNode: node.cloneNode(true) as HTMLElement,
            title,
          }
          atoms.push({
            node,
            block: blockId++,
            heading: true,
            keepWithNext: true,
            phan: currentPhan,
            isPhanHeading: true,
          })
          continue
        }
        const table = node.matches('.md-table-scroll') ? node.querySelector('table') : null
        if (table?.tBodies[0]?.rows.length) {
          const tableId = ++tableSeq
          const rows = [...table.tBodies[0].rows]
          rows.forEach((row, ri) => {
            const outer = node.cloneNode(true) as HTMLElement
            const t = outer.querySelector('table')
            t?.tBodies[0]?.replaceChildren(row.cloneNode(true))
            if (ri) t?.querySelector('thead')?.setAttribute('data-repeat', 'true')
            atoms.push({ node: outer, block: blockId++, table: true, tableId, phan: currentPhan })
          })
        } else if (node.matches('ul,ol')) {
          const listId = ++listSeq
          const start = Number(node.getAttribute('start') || 1)
          ;[...node.children].forEach((li, i) => {
            const list = node.cloneNode(false) as HTMLElement
            if (list.tagName === 'OL') (list as HTMLOListElement).start = start + i
            list.append(li.cloneNode(true))
            atoms.push({ node: list, block: blockId++, list: true, listId, phan: currentPhan })
          })
        } else {
          const heading = /^H[1-6]$/.test(node.tagName)
          const italicLead =
            section.id === 0 &&
            !section.heading &&
            blockId === 0 &&
            node.tagName === 'P' &&
            node.children.length === 1 &&
            node.children[0].tagName === 'EM' &&
            (node.textContent ?? '').trim() === (node.children[0].textContent ?? '').trim()
          const img = node.querySelector<HTMLImageElement>('img')
          const image = Boolean(img)
          const wideImage = Boolean(img?.dataset.wideImg)
          const textPara = node.tagName === 'P' && !image && (node.textContent ?? '').length < 650
          atoms.push({
            node,
            block: blockId++,
            heading,
            keepWithNext: heading || italicLead,
            image,
            wideImage,
            textPara,
            phan: currentPhan,
          })
        }
      }

      let current: Atom[] = []
      const pageHeights: number[] = []
      const pairSet = new Set<number>()

      function appendAtom(target: HTMLElement, a: Atom) {
        const n = a.node.cloneNode(true) as HTMLElement
        n.dataset.block = String(a.block)
        n.dataset.section = String(section.id)
        if (a.table) {
          const row = n.querySelector<HTMLElement>('tbody tr')
          if (row) {
            row.dataset.block = String(a.block)
            row.dataset.section = String(section.id)
          }
        } else if (a.list) {
          const li = n.querySelector<HTMLElement>('li')
          if (li) {
            li.dataset.block = String(a.block)
            li.dataset.section = String(section.id)
          }
        }
        // Gom các hàng cùng bảng hoặc mục cùng danh sách trên một trang.
        const previous = target.lastElementChild as HTMLElement | null
        if (a.table && previous?.matches('.md-table-scroll') && previous.dataset.tableId === String(a.tableId)) {
          const row = n.querySelector<HTMLElement>('tbody tr')
          if (row) {
            row.dataset.block = String(a.block)
            row.dataset.section = String(section.id)
            previous.querySelector('tbody')?.append(row)
          }
        } else if (a.list && previous?.matches('ul,ol') && previous.dataset.listId === String(a.listId)) {
          const li = n.querySelector<HTMLElement>('li')
          if (li) {
            li.dataset.block = String(a.block)
            li.dataset.section = String(section.id)
            previous.append(li)
          }
        } else {
          if (a.table) n.dataset.tableId = String(a.tableId)
          if (a.list) n.dataset.listId = String(a.listId)
          target.append(n)
        }
      }

      // Giữ thứ tự đọc của DOM; trên màn rộng đưa hình cạnh đoạn liên quan (ưu tiên đoạn trước) hoặc ghép 2 hình cạnh nhau.
      function pairMediaIn(target: HTMLElement) {
        if (viewportWidth < 1200) return
        const isTextP = (el: Element | null): el is HTMLElement =>
          Boolean(el && el.tagName === 'P' && !el.querySelector('img') && (el.textContent ?? '').length < 650)
        const isPairableImg = (el: Element | null): el is HTMLElement =>
          Boolean(
            el &&
              !el.matches('.lp-media-pair,.lp-figure-pair,.lp-phan,.lp-phan-row') &&
              el.querySelector('img') &&
              !el.querySelector('img[data-wide-img]'),
          )
        for (const n of [...target.children]) {
          if (n.parentElement !== target || !isPairableImg(n)) continue
          const previous = n.previousElementSibling
          const following = n.nextElementSibling
          if (isTextP(previous)) {
            const pair = document.createElement('div')
            pair.className = 'lp-media-pair'
            previous.before(pair)
            pair.append(previous, n)
          } else if (isTextP(following)) {
            const pair = document.createElement('div')
            pair.className = 'lp-media-pair'
            n.before(pair)
            pair.append(n, following)
          } else if (isPairableImg(following)) {
            const pair = document.createElement('div')
            pair.className = 'lp-figure-pair'
            n.before(pair)
            pair.append(n, following)
          }
        }
      }

      function buildPhan(phanItems: Atom[], allowMediaPair: boolean): HTMLElement {
        const phan = phanItems[0].phan!
        const sec = document.createElement('section')
        sec.className = 'lp-phan'
        sec.dataset.phan = phan.type
        sec.dataset.phanId = String(phan.id)
        const hasHeading = Boolean(phanItems[0].isPhanHeading)
        const heading = (
          hasHeading ? phanItems[0].node.cloneNode(true) : phan.headingNode.cloneNode(true)
        ) as HTMLElement
        heading.classList.add('lp-phan-label')
        if (hasHeading) {
          heading.dataset.block = String(phanItems[0].block)
          heading.dataset.section = String(section.id)
        } else {
          heading.append(' (tiếp)')
          heading.dataset.repeat = 'true'
        }
        sec.append(heading)
        const bodyItems = hasHeading ? phanItems.slice(1) : phanItems
        if (bodyItems.length) {
          const body = document.createElement('div')
          body.className = 'lp-phan-body'
          for (const a of bodyItems) appendAtom(body, a)
          if (allowMediaPair) pairMediaIn(body)
          sec.append(body)
        }
        return sec
      }

      function make(items: Atom[], continuation: boolean, pairs: ReadonlySet<number> = pairSet): HTMLDivElement {
        const w = shell(section, continuation)
        const runs: { pid: number | null; items: Atom[] }[] = []
        for (const a of items) {
          const pid = a.phan ? a.phan.id : null
          const prev = runs.at(-1)
          if (prev && prev.pid === pid) prev.items.push(a)
          else runs.push({ pid, items: [a] })
        }
        for (let ri = 0; ri < runs.length; ri++) {
          const run = runs[ri]
          if (run.pid === null) {
            for (const a of run.items) appendAtom(w, a)
          } else {
            const nextRun = runs[ri + 1]
            const canPair = Boolean(
              pairs.has(run.pid) &&
                nextRun &&
                nextRun.pid !== null &&
                run.items[0].isPhanHeading &&
                nextRun.items[0].isPhanHeading,
            )
            if (canPair) {
              const row = document.createElement('div')
              row.className = 'lp-phan-row'
              row.append(buildPhan(run.items, false), buildPhan(nextRun.items, false))
              w.append(row)
              ri++
            } else {
              w.append(buildPhan(run.items, true))
            }
          }
        }
        pairMediaIn(w)
        return w
      }

      function finish(items: Atom[]) {
        const wrap = make(items, pages.length > section.start)
        const fits = fit(wrap)
        const height = wrap.getBoundingClientRect().height
        pages.push({
          section: section.id,
          title: section.title,
          block: items[0]?.block ?? 0,
          endBlock: items.at(-1)?.block ?? 0,
          html: wrap.outerHTML,
          scroll: !fits,
          screen: 1,
          screenTotal: 1,
        })
        pageHeights.push(height)
      }

      function checkHalfWidth(phanItems: Atom[]): boolean {
        if (viewportWidth < 1100 || maxHeight <= 0) return false
        if (phanItems.some((a) => a.wideImage)) return false
        const testWrap = document.createElement('div')
        testWrap.className = 'md lp-page-flow'
        const row = document.createElement('div')
        row.className = 'lp-phan-row'
        const card = buildPhan(phanItems, false)
        row.append(card, document.createElement('div'))
        testWrap.append(row)
        measure.replaceChildren(testWrap)
        // Bảng / công thức / khối mã quá rộng cho nửa trang thì không ghép 2 cột.
        for (const t of card.querySelectorAll<HTMLElement>('table')) {
          const avail = t.parentElement?.clientWidth ?? 0
          if (Math.max(t.scrollWidth, t.getBoundingClientRect().width) > avail + 2) return false
        }
        for (const k of card.querySelectorAll<HTMLElement>('.katex-display')) {
          const inner = k.querySelector<HTMLElement>('.katex')
          const w = inner ? Math.max(inner.scrollWidth, inner.getBoundingClientRect().width) : k.scrollWidth
          if (w > k.clientWidth + 2) return false
        }
        for (const p of card.querySelectorAll<HTMLElement>('pre')) {
          if (p.scrollWidth > p.clientWidth + 2) return false
        }
        const body = card.querySelector<HTMLElement>('.lp-phan-body')
        if (card.scrollWidth > card.clientWidth + 2 || (body && body.scrollWidth > body.clientWidth + 2)) {
          return false
        }
        return card.getBoundingClientRect().height <= maxHeight * 0.78
      }

      function splitTallPhan(phanItems: Atom[]) {
        const startPageIdx = pages.length
        let chunk: Atom[] = []
        for (let i = 0; i < phanItems.length; i++) {
          const group: Atom[] = [phanItems[i]]
          while (group.at(-1)?.keepWithNext && i + 1 < phanItems.length) group.push(phanItems[++i])
          const cont = pages.length > section.start
          const candidate = make([...chunk, ...group], cont)
          if (chunk.length && !fit(candidate)) {
            finish(chunk)
            chunk = []
          }
          chunk.push(...group)
        }
        if (chunk.length) finish(chunk)
        // Tránh một phần dài chỉ dư 1 dòng sang màn sau: cân lại 2 màn cuối của chính phần đó.
        if (pages.length - startPageIdx >= 2) {
          const lastIdx = pages.length - 1
          const prevIdx = pages.length - 2
          const last = pages[lastIdx]
          const prev = pages[prevIdx]
          const lastH = pageHeights[lastIdx - section.start]
          const prevH = pageHeights[prevIdx - section.start]
          const lastItems = phanItems.filter((a) => a.block >= last.block)
          const prevItems = phanItems.filter((a) => a.block >= prev.block && a.block < last.block)
          if (!last.scroll && !prev.scroll && (lastItems.length <= 1 || lastH < maxHeight * 0.35)) {
            const combined = [...prevItems, ...lastItems]
            const prevCont = prevIdx > section.start
            const minK = combined[0]?.isPhanHeading ? 2 : 1
            const prevCount = prevItems.length
            let bestK = -1
            let bestDiff = Math.abs(prevH - lastH)
            for (let k = minK; k < prevCount; k++) {
              if (combined[k - 1].keepWithNext) continue
              const left = combined.slice(0, k)
              const right = combined.slice(k)
              const wLeft = make(left, prevCont)
              if (!fit(wLeft)) continue
              const hLeft = wLeft.getBoundingClientRect().height
              const wRight = make(right, true)
              if (!fit(wRight)) continue
              const hRight = wRight.getBoundingClientRect().height
              const diff = Math.abs(hLeft - hRight)
              if (hRight > lastH && (bestK < 0 || diff < bestDiff)) {
                bestDiff = diff
                bestK = k
              }
            }
            if (bestK > 0) {
              pages.splice(-2)
              pageHeights.splice(-2)
              finish(combined.slice(0, bestK))
              finish(combined.slice(bestK))
            }
          }
        }
      }

      // Tách khối trước h3 đầu tiên và các nhóm phần (###).
      const preAtoms: Atom[] = []
      const phanGroups: PhanGroup[] = []
      for (const a of atoms) {
        if (!a.phan) {
          preAtoms.push(a)
        } else {
          const lastGroup = phanGroups.at(-1)
          if (lastGroup && lastGroup.phan.id === a.phan.id) lastGroup.atoms.push(a)
          else phanGroups.push({ phan: a.phan, atoms: [a] })
        }
      }

      // Phân trang các khối trước h3 đầu tiên như thường.
      function nextPreGroupAt(startIdx: number): Atom[] {
        const g = [preAtoms[startIdx]]
        let j = startIdx
        while (g.at(-1)?.keepWithNext && j + 1 < preAtoms.length) g.push(preAtoms[++j])
        return g
      }

      for (let i = 0; !flow && i < preAtoms.length; i++) {
        const atom = preAtoms[i]
        // Tiêu đề con và dòng nghiêng đầu bài đi cùng khối kế tiếp, kể cả khi khối đó phải cuộn.
        const group: Atom[] = [atom]
        while (group.at(-1)?.keepWithNext && i + 1 < preAtoms.length) group.push(preAtoms[++i])
        // Trên màn rộng, 2 hình liên tiếp không ghép với đoạn văn trước thì đi cùng nhau.
        if (
          viewportWidth >= 1200 &&
          group.length === 1 &&
          atom.image &&
          !atom.wideImage &&
          !current.at(-1)?.textPara &&
          i + 1 < preAtoms.length &&
          preAtoms[i + 1].image &&
          !preAtoms[i + 1].wideImage
        ) {
          group.push(preAtoms[++i])
        }
        const continuation = pages.length > section.start
        const candidate = make([...current, ...group], continuation)
        if (current.length && !fit(candidate)) {
          // Nếu hình không vừa trang hiện tại, thử kéo đoạn văn ngay trước sang trang mới để ghép cạnh hình.
          const pairWithPrev =
            viewportWidth >= 1200 &&
            group.length === 1 &&
            group[0].image &&
            !group[0].wideImage &&
            current.length >= 2 &&
            current.at(-1)?.textPara &&
            !current.at(-2)?.keepWithNext
          if (pairWithPrev) {
            const prevOnly = make(current.slice(0, -1), continuation)
            fit(prevOnly)
            const prevH = prevOnly.getBoundingClientRect().height
            const aloneNext = i + 1 >= preAtoms.length || !fit(make([...group, ...nextPreGroupAt(i + 1)], true))
            if ((prevH >= maxHeight * 0.42 || aloneNext) && fit(make([current.at(-1)!, ...group], true))) {
              const carried = current.pop()!
              finish(current)
              current = [carried, ...group]
              continue
            }
          }
          finish(current)
          current = []
        }
        current.push(...group)
      }

      // Cách B: xác định các cặp phần liền nhau ngắn đủ ghép 2 cột.
      if (viewportWidth >= 1100 && phanGroups.length >= 2) {
        const halfOk = phanGroups.map((g) => checkHalfWidth(g.atoms))
        const canPairGroups = (idx: number) => {
          if (idx + 1 >= phanGroups.length || !halfOk[idx] || !halfOk[idx + 1]) return false
          const testPairs = new Set<number>([phanGroups[idx].phan.id])
          const combined = [...phanGroups[idx].atoms, ...phanGroups[idx + 1].atoms]
          return fit(make(combined, true, testPairs))
        }
        for (let gi = 0; gi < phanGroups.length; gi++) {
          // Nếu Hình dung đứng ngay trước Ý chính + Công thức ngắn, để Hình dung full hàng để Ý chính | Công thức đứng cặp.
          if (
            phanGroups[gi].phan.type === 'hinh-dung' &&
            gi + 2 < phanGroups.length &&
            phanGroups[gi + 1].phan.type === 'y-chinh' &&
            phanGroups[gi + 2].phan.type === 'cong-thuc' &&
            canPairGroups(gi + 1)
          ) {
            continue
          }
          if (canPairGroups(gi)) {
            pairSet.add(phanGroups[gi].phan.id)
            gi++
          }
        }
      }

      function placeSinglePhan(g: PhanGroup) {
        const cont = pages.length > section.start
        if (current.length && fit(make([...current, ...g.atoms], cont))) {
          current.push(...g.atoms)
          return
        }
        if (current.length) {
          finish(current)
          current = []
        }
        const freshCont = pages.length > section.start
        if (fit(make(g.atoms, freshCont))) current = [...g.atoms]
        else splitTallPhan(g.atoms)
      }

      if (flow) current = atoms
      for (let gi = 0; !flow && gi < phanGroups.length; gi++) {
        const g = phanGroups[gi]
        if (pairSet.has(g.phan.id) && gi + 1 < phanGroups.length) {
          const g2 = phanGroups[gi + 1]
          const pairAtoms = [...g.atoms, ...g2.atoms]
          const cont = pages.length > section.start
          if (current.length && fit(make([...current, ...pairAtoms], cont))) {
            current.push(...pairAtoms)
            gi++
            continue
          }
          if (current.length) {
            finish(current)
            current = []
          }
          const freshCont = pages.length > section.start
          if (fit(make(pairAtoms, freshCont))) {
            current = [...pairAtoms]
            gi++
            continue
          }
          // Hiếm gặp (vd. h2 lớn trên màn đầu làm cặp không vừa): tách về từng phần full hàng.
          pairSet.delete(g.phan.id)
        }
        placeSinglePhan(g)
      }

      if (current.length || pages.length === section.start) finish(current)

      // Trang cuối mục chỉ còn ít (< 35% chiều cao) hoặc chỉ có 1 hình lẻ: chia lại hai trang cuối cho cân
      // mà không cắt vào giữa một phần đang nguyên vẹn hoặc giữa một cặp 2 cột.
      if (pages.length - section.start > 1) {
        const lastIdx = pages.length - 1
        const prevIdx = pages.length - 2
        const last = pages[lastIdx]
        const prev = pages[prevIdx]
        const lastH = pageHeights[lastIdx - section.start]
        const prevH = pageHeights[prevIdx - section.start]
        const tail = atoms.filter((a) => a.block >= last.block)
        const prevItems = atoms.filter((a) => a.block >= prev.block && a.block < last.block)
        const loneImg = tail.length === 1 && Boolean(tail[0].image)
        if (!last.scroll && !prev.scroll && (lastH < maxHeight * 0.35 || loneImg)) {
          const combined = atoms.filter((a) => a.block >= prev.block)
          const prevCount = combined.findIndex((a) => a.block >= last.block)
          const prevCont = prevIdx > section.start
          const splitPhanId =
            prevItems.at(-1)?.phan && tail[0]?.phan && prevItems.at(-1)!.phan!.id === tail[0].phan.id
              ? tail[0].phan.id
              : null
          if (fit(make(combined, prevCont))) {
            pages.splice(-2)
            pageHeights.splice(-2)
            finish(combined)
          } else {
            let bestK = -1
            let bestDiff = Math.abs(prevH - lastH)
            for (let k = 1; k < prevCount; k++) {
              if (combined[k - 1].keepWithNext) continue
              const leftPid = combined[k - 1].phan?.id ?? null
              const rightPid = combined[k].phan?.id ?? null
              // Không cắt ngang phần đang nguyên vẹn; chỉ tách bên trong nếu 2 màn vốn đã tách phần đó.
              if (leftPid !== null && leftPid === rightPid && leftPid !== splitPhanId) continue
              if (leftPid !== null && leftPid === splitPhanId && combined[0]?.isPhanHeading && k < 2) continue
              // Không tách đôi một cặp 2 cột.
              if (leftPid !== null && pairSet.has(leftPid) && rightPid !== null && rightPid !== leftPid) continue
              const left = combined.slice(0, k)
              const right = combined.slice(k)
              const wLeft = make(left, prevCont)
              if (!fit(wLeft)) continue
              const hLeft = wLeft.getBoundingClientRect().height
              const wRight = make(right, true)
              if (!fit(wRight)) continue
              const hRight = wRight.getBoundingClientRect().height
              const diff = Math.abs(hLeft - hRight)
              const better = loneImg ? bestK < 0 || diff < bestDiff : hRight > lastH && diff < bestDiff
              if (better) {
                bestDiff = diff
                bestK = k
              }
            }
            if (bestK > 0) {
              pages.splice(-2)
              pageHeights.splice(-2)
              finish(combined.slice(0, bestK))
              finish(combined.slice(bestK))
            }
          }
        }
      }

      section.end = pages.length - 1
      section.screens = section.end - section.start + 1
      for (let pi = section.start; pi <= section.end; pi++) {
        pages[pi].screen = pi - section.start + 1
        pages[pi].screenTotal = section.screens
      }
    }

    const sections: PaginatedSection[] = rawSections.map(({ id, title, intro, number, start, end, screens }) => ({
      id,
      title,
      intro,
      number,
      start,
      end,
      screens,
    }))

    return { pages, sections, sectionCount: numberedCount }
  } finally {
    root.unmount()
    host.remove()
    measure.remove()
  }
}

// KaTeX chứa chữ hai lần (MathML + HTML): lấy mã gốc, đổi về dạng chữ thường như "p/T".
function plainTitle(node: HTMLElement): string {
  const copy = node.cloneNode(true) as HTMLElement
  for (const k of copy.querySelectorAll('.katex')) {
    const tex = k.querySelector('annotation')?.textContent ?? k.textContent ?? ''
    k.replaceWith(
      tex
        .replace(/\\d?frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
        .replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, '$1')
        .replace(/[\\{}]/g, ''),
    )
  }
  return (copy.textContent ?? '').trim()
}
