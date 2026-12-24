// Biên niên sử Study: mở sách khi cuộn tới, chia trang theo khổ sách và lật trang 3D CSS.

const ART = {
  pendulum: '<path d="M40 12h90"/><path d="M48 12l-6-6M60 12l-6-6M72 12l-6-6M84 12l-6-6M96 12l-6-6M108 12l-6-6M120 12l-6-6"/><path d="M85 12v92" stroke-dasharray="2 4"/><path d="M85 12l26 78"/><circle cx="113" cy="96" r="8" fill="currentColor" fill-opacity=".14"/><path d="M57 96q28 18 56 0" stroke-dasharray="3 4"/><path d="M85 36a22 22 0 0 0 7-1"/><path d="M150 60c10-34 20-34 30 0s20 34 30 0 15-30 22-18"/><path d="M148 60h86" stroke-dasharray="2 4"/>',
  papers: '<g transform="rotate(-10 70 60)"><rect x="40" y="22" width="60" height="78" rx="2"/><path d="M50 38h40M50 48h34M50 58h38M50 68h26"/></g><g transform="rotate(8 150 62)"><rect x="120" y="20" width="60" height="78" rx="2"/><path d="M130 36h40M130 46h30M130 56h38"/></g><path d="M196 34c0-10 18-10 18 0 0 8-9 8-9 16M205 60v2"/><path d="M95 108c20 6 40 6 60 0" stroke-dasharray="2 4"/>',
  quill: '<path d="M60 104C80 70 110 40 150 16c-8 26-30 54-62 72"/><path d="M60 104l14-10M88 88c-6-4-10-8-12-14M110 66c-6-3-10-7-11-12M130 44c-5-3-8-6-9-10"/><path d="M170 50l-16 14 16 14M200 50l16 14-16 14M190 46l-12 38"/>',
  shelf: '<path d="M30 100h180M30 56h180M30 12v88M210 12v88"/><rect x="40" y="22" width="10" height="34"/><rect x="52" y="28" width="8" height="28"/><rect x="62" y="20" width="12" height="36"/><path d="M80 56l10-32 8 2-10 32"/><rect x="104" y="26" width="9" height="30"/><rect x="115" y="22" width="11" height="34"/><circle cx="170" cy="36" r="12"/><path d="M158 36h24M170 24c-5 6-5 18 0 24M170 48v8"/><rect x="40" y="66" width="12" height="34"/><rect x="54" y="70" width="9" height="30"/><rect x="66" y="64" width="10" height="36"/><rect x="140" y="74" width="44" height="26" rx="2"/><path d="M140 84h44"/>',
  mistake: '<rect x="60" y="14" width="80" height="94" rx="2"/><path d="M72 32h50M72 46h40M72 60h52M72 74h36M72 88h44"/><circle cx="160" cy="50" r="18"/><path d="M151 41l18 18M169 41l-18 18"/><path d="M152 84l8 8 16-18"/>',
  openbook: '<path d="M40 96c26-12 52-12 80 2 28-14 54-14 80-2V44c-26-12-52-12-80 2-28-14-54-14-80-2z"/><path d="M120 46v52"/><path d="M58 58h44M58 68h40M58 78h44M138 58h44M138 68h36"/><path d="M120 6l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="currentColor" fill-opacity=".2"/><path d="M152 20l2 4 4 .5-3 3 .7 4-3.7-2-3.7 2 .7-4-3-3 4-.5z"/>',
}

const artSvg = (k) =>
  `<svg viewBox="0 0 240 120" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ART[k] || ''}</svg>`
const RULE =
  '<svg class="ch-rule" viewBox="0 0 120 12" fill="none" stroke="currentColor" aria-hidden="true"><path d="M2 6h44M74 6h44"/><path d="M60 1.5l4.5 4.5-4.5 4.5-4.5-4.5z" fill="currentColor"/><circle cx="50" cy="6" r="1.2" fill="currentColor"/><circle cx="70" cy="6" r="1.2" fill="currentColor"/></svg>'

/** Khởi tạo sách Biên niên sử Study nếu có phần tử #chronicle trên trang. */
function initChronicleBook() {
  const root = document.getElementById('chronicle')
  if (!root) return

  const view = document.getElementById('chapterView')
  const tocView = /** @type {HTMLElement | null} */ (document.getElementById('tocView'))
  const sheet = document.getElementById('tocSheet')
  const sheetView = /** @type {HTMLElement | null} */ (document.getElementById('tocSheetView'))
  const leaf = document.getElementById('bookLeaf')
  const leafFront = leaf?.querySelector('.leaf-front .page-inner')
  const leafBack = leaf?.querySelector('.leaf-back .page-inner')
  const btnPrev = /** @type {HTMLButtonElement | null} */ (document.getElementById('bookPrev'))
  const btnNext = /** @type {HTMLButtonElement | null} */ (document.getElementById('bookNext'))
  const btnToc = /** @type {HTMLButtonElement | null} */ (document.getElementById('bookToc'))
  const count = document.getElementById('bookCount')
  const coverFront = document.getElementById('coverFront')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  if (!view || !tocView || !sheet || !sheetView || !leaf || !leafFront || !leafBack || !btnPrev || !btnNext || !btnToc || !count || !coverFront) return

  const chapters = [...document.querySelectorAll('#chapterLibrary article')].map((el) => {
    const a = /** @type {HTMLElement} */ (el)
    return {
      num: a.dataset.num || '',
      title: a.dataset.title || '',
      paras: [...a.children].filter((e) => e.tagName !== 'HR').map((e) => e.outerHTML),
    }
  })

  /** @type {{ ci: number, part: number, parts: number, paras: string[] }[]} */
  let pages = []
  let total = 0
  const TOC_ROWS = 9
  const pad = (n) => String(n).padStart(2, '0')
  const folio = (i) => 3 + i * 2
  const label = (p) => (p.parts > 1 ? `${pad(+chapters[p.ci].num)}.${p.part + 1}` : pad(+chapters[p.ci].num))
  const firstPage = (ci) => pages.findIndex((p) => p.ci === ci)

  function pageHTML(ci, part, paras, _tag, no) {
    const c = chapters[ci]
    const body = paras.join('').replace(/<span class="ch-art" data-art="(\w+)"><\/span>/g, (_m, k) => `<span class="ch-art">${artSvg(k)}</span>`)
    const head =
      part === 0
        ? `<p class="ch-kicker">Chương ${c.num}</p><h3 class="ch-title">${c.title}</h3>${RULE}`
        : `<p class="ch-kicker">Chương ${c.num} · Phần ${part + 1}</p><p class="ch-running">${c.title}</p>`
    return head + `<div class="ch-body">${body}</div><div class="ch-foot"><span class="ch-folio">✦ ${no}</span></div>`
  }

  const chapterHTML = (i) => {
    const p = pages[i]
    return pageHTML(p.ci, p.part, p.paras, label(p), folio(i))
  }

  // Chia trang: dồn từng đoạn văn vào một trang đo ẩn (cùng khổ, cùng cỡ chữ) cho đến khi tràn.
  function paginate() {
    /** @type {{ ci: number, part: number, parts: number, paras: string[] }[]} */
    const out = []
    const meas = document.createElement('div')
    meas.className = 'page page-right page-paper'
    meas.style.visibility = 'hidden'
    meas.setAttribute('aria-hidden', 'true')
    const inner = document.createElement('div')
    inner.className = 'page-inner'
    meas.appendChild(inner)
    document.getElementById('book')?.appendChild(meas)

    const fits = (ci, part, paras) => {
      inner.innerHTML = pageHTML(ci, part, paras, '0.0', 99)
      return inner.scrollHeight <= inner.clientHeight + 1
    }

    chapters.forEach((c, ci) => {
      const parts = []
      let acc = []
      c.paras.forEach((para) => {
        const next = [...acc, para]
        if (acc.length && !fits(ci, parts.length, next)) {
          parts.push(acc)
          acc = [para]
        } else {
          acc = next
        }
      })
      if (acc.length) parts.push(acc)
      parts.forEach((paras, part) => out.push({ ci, part, parts: parts.length, paras }))
    })
    meas.remove()
    return out
  }

  function tocHTML(active, tp, all = false) {
    const ci = pages[active] ? pages[active].ci : 0
    const nPages = all ? 1 : Math.ceil(chapters.length / TOC_ROWS)
    if (tp == null) tp = all ? 0 : Math.floor(ci / TOC_ROWS)
    tp = Math.max(0, Math.min(nPages - 1, tp))
    const from = all ? 0 : tp * TOC_ROWS
    const list = all ? chapters : chapters.slice(from, from + TOC_ROWS)
    const rows = list
      .map((c, k) => {
        const i = from + k
        return (
          `<li><button type="button" class="toc-item" data-go="${firstPage(i)}"${i === ci ? ' aria-current="true"' : ''}>` +
          `<span class="toc-num">${c.num}</span><span class="toc-title">${c.title}</span>` +
          `<span class="toc-dots" aria-hidden="true"></span><span class="toc-page-no">${folio(firstPage(i))}</span></button></li>`
        )
      })
      .join('')
    const rel = ci - from
    const pager =
      nPages > 1
        ? `<p class="toc-pager"><button type="button" class="toc-pg" data-tocp="-1" aria-label="Trang mục lục trước"${tp === 0 ? ' disabled' : ''}>‹</button>` +
          `<span>Mục lục ${tp + 1}/${nPages}</span><button type="button" class="toc-pg" data-tocp="1" aria-label="Trang mục lục sau"${tp === nPages - 1 ? ' disabled' : ''}>›</button></p>`
        : '<p class="toc-foot">— ✦ —</p>'
    return (
      '<p class="toc-kicker">Mục lục</p><h3 class="toc-heading">Biên niên sử Study</h3>' +
      '<p class="toc-intro">Từ một chỗ để nộp bài Vật lí đến một căn phòng có kính thiên văn.</p>' +
      `<div class="toc-wrap${rel < 0 || rel >= list.length ? ' no-marker' : ''}" style="--active:${rel}"><span class="toc-marker" aria-hidden="true"></span><ol class="toc-list" start="${from + 1}">${rows}</ol></div>` +
      pager
    )
  }

  function setTocActive(container, i, all = false) {
    const ci = pages[i].ci
    const tp = all ? 0 : Math.floor(ci / TOC_ROWS)
    if (container.dataset.tp !== String(tp) || !container.querySelector('.toc-wrap')) {
      container.innerHTML = tocHTML(i, tp, all)
      container.dataset.tp = String(tp)
      return
    }
    const wrap = /** @type {HTMLElement | null} */ (container.querySelector('.toc-wrap'))
    wrap?.classList.remove('no-marker')
    wrap?.style.setProperty('--active', String(ci - tp * TOC_ROWS))
    container.querySelectorAll('.toc-item').forEach((b, k) => {
      if (tp * TOC_ROWS + k === ci) b.setAttribute('aria-current', 'true')
      else b.removeAttribute('aria-current')
    })
  }

  let cur = 0
  let busy = false
  let pending = null

  function updateUI(i) {
    count.innerHTML = `<b>${label(pages[i])}</b> / ${chapters[chapters.length - 1].num}`
    btnPrev.disabled = i === 0
    btnNext.disabled = i === total - 1
    setTocActive(tocView, i)
    setTocActive(sheetView, i, true)
    const read = total > 1 ? i / (total - 1) : 0
    root.style.setProperty('--stack-r', (3 + (1 - read) * 13).toFixed(1) + 'px')
    root.style.setProperty('--stack-l', (3 + read * 13).toFixed(1) + 'px')
  }

  const narrow = () => root.clientWidth <= 760

  function swapPlain(i, fwd = true) {
    if (reduce.matches) {
      view.innerHTML = chapterHTML(i)
      return
    }
    const outCls = fwd ? 'swap-out' : 'swap-out-back'
    const inCls = fwd ? 'swap-in' : 'swap-in-back'
    view.classList.remove('swap-in', 'swap-in-back')
    view.classList.add(outCls)
    setTimeout(() => {
      if (cur !== i) return
      view.innerHTML = chapterHTML(i)
      view.classList.remove('swap-out', 'swap-out-back')
      view.classList.add(inCls)
    }, 180)
  }

  function go(target) {
    target = Math.max(0, Math.min(total - 1, target))
    if (busy) {
      pending = target
      return
    }
    if (target === cur) return
    const from = cur
    cur = target
    const fwd = target > from
    if (narrow() || reduce.matches || !root.classList.contains('is-open')) {
      swapPlain(target, fwd)
      updateUI(target)
      return
    }
    busy = true
    leafBack.innerHTML = tocView.innerHTML
    if (fwd) {
      leafFront.innerHTML = chapterHTML(from)
      view.innerHTML = chapterHTML(target)
    } else {
      leafFront.innerHTML = chapterHTML(target)
    }
    leaf.className = 'leaf is-on ' + (fwd ? 'go-fwd' : 'go-back')
    root.classList.add('is-turning')
    const done = (e) => {
      if (e.target !== leaf || !e.animationName.startsWith('leafTurn')) return
      leaf.removeEventListener('animationend', done)
      if (!fwd) view.innerHTML = chapterHTML(target)
      leaf.className = 'leaf'
      root.classList.remove('is-turning')
      updateUI(target)
      busy = false
      if (pending !== null) {
        const p = pending
        pending = null
        go(p)
      }
    }
    leaf.addEventListener('animationend', done)
  }

  function openSheet(open) {
    sheet.classList.toggle('is-open', open)
    btnToc.setAttribute('aria-expanded', String(open))
    if (open) {
      const target = /** @type {HTMLElement | null} */ (
        sheetView.querySelector('[aria-current="true"]') || sheetView.querySelector('.toc-item')
      )
      target?.focus()
    } else {
      btnToc.focus()
    }
  }

  root.addEventListener('click', (e) => {
    const t = e.target instanceof Element ? e.target : null
    const pg = /** @type {HTMLElement | null} */ (t?.closest('[data-tocp]') || null)
    if (pg) {
      const box = /** @type {HTMLElement | null} */ (pg.closest('.page-inner'))
      if (!box) return
      const tp = Number(box.dataset.tp || 0) + Number(pg.dataset.tocp)
      box.innerHTML = tocHTML(cur, tp)
      box.dataset.tp = String(Math.max(0, Math.min(Math.ceil(chapters.length / TOC_ROWS) - 1, tp)))
      const again = /** @type {HTMLElement | null} */ (
        box.querySelector(`[data-tocp="${pg.dataset.tocp}"]:not(:disabled)`) || box.querySelector('[data-tocp]:not(:disabled)')
      )
      again?.focus()
      return
    }
    const item = /** @type {HTMLElement | null} */ (t?.closest('[data-go]') || null)
    if (item && !leaf.contains(item)) {
      const inSheet = sheet.contains(item)
      go(Number(item.dataset.go))
      if (inSheet) openSheet(false)
    }
  })

  btnPrev.addEventListener('click', () => go((pending ?? cur) - 1))
  btnNext.addEventListener('click', () => go((pending ?? cur) + 1))
  btnToc.addEventListener('click', () => openSheet(!sheet.classList.contains('is-open')))
  document.getElementById('tocClose')?.addEventListener('click', () => openSheet(false))
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sheet.classList.contains('is-open')) {
      openSheet(false)
      return
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go((pending ?? cur) + 1)
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go((pending ?? cur) - 1)
    }
  })

  // Cử chỉ vuốt chuyển trang trên màn hình cảm ứng
  let touchStartX = 0
  let touchStartY = 0
  let touchStartTime = 0
  const bookEl = document.getElementById('book')
  if (bookEl) {
    bookEl.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return
        touchStartX = e.touches[0].clientX
        touchStartY = e.touches[0].clientY
        touchStartTime = Date.now()
      },
      { passive: true }
    )
    bookEl.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches.length !== 1) return
        const dx = e.changedTouches[0].clientX - touchStartX
        const dy = e.changedTouches[0].clientY - touchStartY
        const dt = Date.now() - touchStartTime
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 500) {
          go((pending ?? cur) + (dx < 0 ? 1 : -1))
        }
      },
      { passive: true }
    )
  }

  function rebuild() {
    if (busy) {
      setTimeout(rebuild, 300)
      return
    }
    const ci = pages[cur] ? pages[cur].ci : 0
    const part = pages[cur] ? pages[cur].part : 0
    pages = paginate()
    total = pages.length
    const first = firstPage(ci)
    cur = first + Math.min(part, pages[first].parts - 1)
    pending = null
    view.innerHTML = chapterHTML(cur)
    tocView.dataset.tp = ''
    sheetView.dataset.tp = ''
    updateUI(cur)
  }

  rebuild()
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(rebuild)
  let lastW = root.clientWidth
  let rT = 0
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      if (Math.abs(root.clientWidth - lastW) < 2) return
      lastW = root.clientWidth
      clearTimeout(rT)
      rT = setTimeout(rebuild, 200)
    }).observe(root)
  }

  // Bụi lơ lửng trong vùng sáng đèn
  const dust = document.getElementById('deskDust')
  if (dust) {
    for (let i = 0; i < 10; i++) {
      const d = document.createElement('span')
      d.style.left = (30 + Math.random() * 40).toFixed(1) + '%'
      d.style.top = (15 + Math.random() * 55).toFixed(1) + '%'
      d.style.setProperty('--d', (9 + Math.random() * 8).toFixed(1) + 's')
      d.style.setProperty('--w', (-Math.random() * 10).toFixed(1) + 's')
      d.style.setProperty('--x', (Math.random() * 40 - 20).toFixed(0) + 'px')
      dust.appendChild(d)
    }
  }

  function openBook(instant) {
    root.classList.add('is-lit')
    const finish = () => {
      root.classList.add('is-open')
      coverFront.setAttribute('aria-hidden', 'true')
      setTimeout(() => root.classList.add('is-ready'), instant ? 0 : 1700)
    }
    if (instant) finish()
    else setTimeout(finish, 300)
  }

  if (reduce.matches || !('IntersectionObserver' in window)) {
    openBook(true)
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          io.disconnect()
          openBook(false)
        }
      },
      { threshold: 0.45 }
    )
    io.observe(root)
  }
}

initChronicleBook()
