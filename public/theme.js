// Runs before the page draws, so the theme and sidebar width are right from the first moment.
;(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const read = () => {
    try {
      return localStorage.getItem('theme') || 'device'
    } catch {
      return 'device'
    }
  }
  let choice = read()
  const apply = () => {
    document.documentElement.dataset.theme = choice === 'device' ? (dark.matches ? 'dark' : 'light') : choice
  }
  window.theme = {
    get: () => choice,
    set(v) {
      choice = v
      try {
        localStorage.setItem('theme', v)
      } catch {}
      apply()
    }
  }
  dark.addEventListener('change', apply)
  addEventListener('storage', () => {
    choice = read()
    apply()
  })
  apply()
})()
// The sidebar: drag its edge to any width, or pull it in until only the icons are left.
window.sidebar = {
  slim: 50,
  least: 176,
  most: 360,
  usual: 212,
  width: 212,
  set(w, save = true) {
    w = w < 120 ? this.slim : Math.round(Math.min(this.most, Math.max(this.least, w)))
    const root = document.documentElement,
      snapped = (w === this.slim) !== root.hasAttribute('data-slim')
    this.width = w
    root.style.setProperty('--side-w', w + 'px')
    root.toggleAttribute('data-slim', w === this.slim)
    if (save)
      try {
        localStorage.setItem('sidebar', w)
        if (w !== this.slim) localStorage.setItem('sidebar-open', w)
      } catch {}
    return snapped
  },
  read(key) {
    try {
      return Number(localStorage.getItem(key)) || this.usual
    } catch {
      return this.usual
    }
  },
  toggle() {
    this.set(this.width === this.slim ? this.read('sidebar-open') : this.slim)
  }
}
sidebar.set(sidebar.read('sidebar'), false)
