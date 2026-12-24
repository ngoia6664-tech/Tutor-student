// Tương tác chung của trang chủ (home.html): theme, menu, scrollytelling, FAQ, lá thu, zoom ảnh, Hero motion.

/** Bộ sinh số giả ngẫu nhiên có hạt giống để vị trí lá thu ổn định giữa các lần tải. */
function rng(seed) {
  return function () {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Chuyển đổi Sáng / Tối và nạp ảnh theo theme đang chọn. */
function initTheme() {
  const themeToggle = document.getElementById('themeToggle')
  const iconSun = document.getElementById('iconSun')
  const iconMoon = document.getElementById('iconMoon')
  const syncTheme = /** @type {{ __syncThemeMedia?: (t: string) => void }} */ (window).__syncThemeMedia

  function applyTheme(theme, save) {
    document.documentElement.setAttribute('data-theme', theme)
    const isDark = theme === 'dark'
    if (iconSun) iconSun.style.display = isDark ? 'block' : 'none'
    if (iconMoon) iconMoon.style.display = isDark ? 'none' : 'block'
    syncTheme?.(theme)
    if (save) {
      try {
        localStorage.setItem('theme', theme)
        localStorage.setItem('home-theme', theme)
      } catch {}
    }
  }

  applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false)

  themeToggle?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'light'
    applyTheme(current === 'dark' ? 'light' : 'dark', true)
  })
}

/** Menu mobile + tô sáng mục điều hướng theo section đang cuộn tới. */
function initNav() {
  const mobileMenuBtn = document.getElementById('mobileMenuBtn')
  const mainNav = document.getElementById('mainNav')

  mobileMenuBtn?.addEventListener('click', () => {
    const open = mainNav?.classList.toggle('is-open') ?? false
    mobileMenuBtn.setAttribute('aria-expanded', String(open))
  })

  document.querySelectorAll('.nav-link, .nav-mobile-link').forEach((link) => {
    link.addEventListener('click', () => {
      mainNav?.classList.remove('is-open')
      mobileMenuBtn?.setAttribute('aria-expanded', 'false')
    })
  })

  const sectionIds = ['trang-chu', 'cau-chuyen', 'tinh-nang', 'hanh-trinh', 'hinh-thuc-hoc', 'hoi-dap']
  const navLinks = document.querySelectorAll('.nav-link[data-nav]')
  const navObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        const id = entry.target.id
        navLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('data-nav') === id))
      })
    },
    { rootMargin: '-28% 0px -55% 0px' }
  )

  sectionIds.forEach((id) => {
    const el = document.getElementById(id)
    if (el) navObserver.observe(el)
  })
}

/** Sticky Scrollytelling trong mục Khám phá tính năng + bản sao xem trước cho điện thoại. */
function initScrollytelling() {
  const featureSteps = document.querySelectorAll('.feature-step[data-step]')
  const stageTabs = document.querySelectorAll('.stage-tab[data-tab]')
  const stagePanes = document.querySelectorAll('.stage-pane[data-pane]')
  const stepsList = /** @type {HTMLElement | null} */ (document.querySelector('.scrolly-steps'))

  function activateFeatureStep(idx) {
    featureSteps.forEach((s, i) => s.classList.toggle('is-active', i === idx))
    stageTabs.forEach((t, i) => {
      t.classList.toggle('is-active', i === idx)
      t.setAttribute('aria-selected', String(i === idx))
    })
    stagePanes.forEach((p, i) => p.classList.toggle('is-active', i === idx))
    if (stepsList) stepsList.style.setProperty('--progress', String((idx + 1) / featureSteps.length))
  }

  // Điện thoại: chép màn minh họa vào dưới từng tính năng (bản gốc vẫn nằm ở khung sticky của desktop)
  stagePanes.forEach((pane, i) => {
    const step = featureSteps[i]
    if (!step) return
    const copy = /** @type {HTMLElement} */ (pane.cloneNode(true))
    copy.className = 'step-preview reveal-item'
    copy.removeAttribute('data-pane')
    copy.setAttribute('aria-hidden', 'true')
    step.appendChild(copy)
  })

  function syncStepToScroll() {
    const mid = window.innerHeight * 0.5
    let idx = 0
    featureSteps.forEach((s, i) => {
      if (s.getBoundingClientRect().top <= mid) idx = i
    })
    activateFeatureStep(idx)
  }

  const scrollyObserver = new IntersectionObserver(syncStepToScroll, { rootMargin: '-45% 0px -50% 0px' })
  featureSteps.forEach((step) => {
    scrollyObserver.observe(step)
    step.addEventListener('click', () => activateFeatureStep(Number(step.getAttribute('data-step'))))
    step.addEventListener('keydown', (e) => {
      const ke = /** @type {KeyboardEvent} */ (e)
      if (ke.key === 'Enter' || ke.key === ' ') {
        ke.preventDefault()
        activateFeatureStep(Number(step.getAttribute('data-step')))
      }
    })
  })

  stageTabs.forEach((tab) => {
    tab.addEventListener('click', () => activateFeatureStep(Number(tab.getAttribute('data-tab'))))
  })
}

/** Hỏi đáp + hiện dần khi cuộn + rải lá thu Hero + tạm dừng nền khi bị che. */
function initAtmosphereAndFaq() {
  document.querySelectorAll('.faq-item').forEach((item) => {
    const btn = item.querySelector('.faq-trigger')
    btn?.addEventListener('click', () => {
      const isOpen = item.classList.toggle('is-open')
      btn.setAttribute('aria-expanded', String(isOpen))
    })
  })

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        revealObserver.unobserve(entry.target)
      })
    },
    { threshold: 0.12 }
  )
  document.querySelectorAll('.reveal-item').forEach((el) => revealObserver.observe(el))

  const atticLeavesBox = document.getElementById('appAtticAutumnLeaves')
  if (atticLeavesBox) {
    const LEAF_COLORS = ['#d97706', '#eab308', '#c2410c', '#65a30d', '#b45309']
    const randLeaf = rng(2026)
    for (let i = 0; i < 9; i++) {
      const size = Math.round(14 + randLeaf() * 9)
      const color = LEAF_COLORS[i % LEAF_COLORS.length]
      const leaf = document.createElement('span')
      leaf.className = 'attic-leaf'
      leaf.style.width = size + 'px'
      leaf.style.height = size + 'px'
      leaf.style.left = (15 + randLeaf() * 75).toFixed(1) + '%'
      leaf.style.top = (-8 + randLeaf() * 25).toFixed(1) + '%'
      leaf.style.setProperty('--dur', (10 + randLeaf() * 7).toFixed(1) + 's')
      leaf.style.setProperty('--delay', `-${(randLeaf() * 15).toFixed(1)}s`)
      leaf.style.setProperty('--sway', (2.5 + randLeaf() * 1.8).toFixed(2) + 's')
      leaf.innerHTML = `
        <svg class="attic-leaf-svg" viewBox="0 0 24 24" fill="none">
          <path d="M20.5 3.5C14.5 3.2 7.5 6.8 5.2 13.5C4.3 16.1 4.8 18.8 6.5 20.5C8.2 22.2 10.9 22.7 13.5 21.8C20.2 19.5 20.8 9.5 20.5 3.5Z" fill="${color}" fill-opacity="0.85"/>
          <path d="M3.5 20.5C7.5 16.5 12.5 11.5 19.2 4.8" stroke="#78350f" stroke-width="1.3" stroke-linecap="round" stroke-opacity="0.65"/>
        </svg>
      `
      atticLeavesBox.appendChild(leaf)
    }
  }

  // Dừng hiệu ứng nền khi không section nào để lộ căn phòng (Hero, Câu chuyện, đóng cảnh, footer)
  const bg = document.getElementById('appAtticBackdrop')
  if (bg && 'IntersectionObserver' in window) {
    const scenes = ['trang-chu', 'cau-chuyen', 'cap-nhat']
      .map((id) => document.getElementById(id))
      .concat(/** @type {HTMLElement | null} */ (document.querySelector('.site-footer')))
      .filter(Boolean)
    const shown = new Set()
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? shown.add(e.target) : shown.delete(e.target)))
      bg.classList.toggle('is-covered', shown.size === 0)
    })
    scenes.forEach((el) => el && io.observe(el))
  }
}

/** Hộp thoại phóng to ảnh chụp ứng dụng và ảnh trong Biên niên sử. */
function initShotZoom() {
  const dlg = /** @type {HTMLDialogElement | null} */ (document.getElementById('shotZoom'))
  if (!dlg || !dlg.showModal) return
  const big = /** @type {HTMLImageElement | null} */ (dlg.querySelector('img'))
  const SEL = '.memory-frame, .app-proof-shot, .ch-fig img'

  document.querySelectorAll(SEL).forEach((el) => {
    if (el.closest('[aria-hidden="true"]')) return
    const btn = /** @type {HTMLElement} */ (el)
    btn.setAttribute('role', 'button')
    btn.tabIndex = 0
    btn.setAttribute('aria-label', 'Phóng to ảnh')
  })

  document.querySelectorAll('.memory-frame, .app-proof-shot').forEach((el) => {
    const t = document.createElement('span')
    t.className = 'shot-hint'
    t.setAttribute('aria-hidden', 'true')
    t.textContent = 'Bấm vào để xem ảnh'
    el.appendChild(t)
  })

  const open = (box) => {
    const img = /** @type {HTMLImageElement | null} */ (
      box.tagName === 'IMG'
        ? box
        : [...box.querySelectorAll('img')].find((i) => i.offsetParent && !i.classList.contains('app-proof-panda'))
    )
    if (!img || !big) return
    big.src = img.currentSrc || img.src
    big.alt = img.alt
    dlg.showModal()
  }

  document.addEventListener('click', (e) => {
    const box = e.target instanceof Element ? e.target.closest(SEL) : null
    if (box) {
      e.stopPropagation()
      open(box)
    }
  })

  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.matches(SEL)) {
      e.preventDefault()
      open(e.target)
    }
  })

  dlg.addEventListener('click', () => dlg.close())
}

/** Khởi chạy chuỗi chuyển động Hero + tương tác nghiêng 3D trên Desk Mat Frame. */
function initHeroMotion() {
  const prefersReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (prefersReduce) {
    document.body.classList.remove('is-loading')
    document.body.classList.add('motion-ready')
    return
  }

  document.body.classList.add('is-loading')
  setTimeout(() => {
    document.body.classList.replace('is-loading', 'motion-ready')
  }, 1900)

  const stage = document.querySelector('.hero-stage')
  const mat = /** @type {HTMLElement | null} */ (document.querySelector('.desk-mat-frame'))
  if (stage && mat) {
    stage.addEventListener('mousemove', (e) => {
      const me = /** @type {MouseEvent} */ (e)
      const rect = stage.getBoundingClientRect()
      const x = (me.clientX - rect.left) / rect.width - 0.5
      const y = (me.clientY - rect.top) / rect.height - 0.5
      mat.style.transform = `perspective(1000px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg) translateY(-2px)`
    })
    stage.addEventListener('mouseleave', () => {
      mat.style.transform = 'perspective(1000px) rotateY(0deg) rotateX(0deg) translateY(0)'
    })
  }
}

initTheme()
initNav()
initScrollytelling()
initAtmosphereAndFaq()
initShotZoom()
initHeroMotion()
