// Draws the docs: turns the text in docs-pages.js into pages, and takes care of search, links to sections and the two calculators.
import { pages as list, groups } from '/docs-pages.js'
import { esc, icon, num, still, usd } from '/kit.js'
const slug = t =>
  t
    .replace(/<[^>]+>|[{}*]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
const pages = list.map(([id, group, title, icon, lead, text]) => ({ id, group, title, icon, lead, text }))
const NINE =
    'M6 78h8v8h-8zM33 75h14v14h-14zM66 72h20v20h-20zM3 45h14v14h-14zM30 42h20v20h-20zM63 39h26v26h-26zM0 6h20v20h-20zM27 3h26v26h-26zM60 0h32v32h-32z',
  FOUR = 'M2 15h3v3h-3zM0 2h7v7h-7zM9 13h7v7h-7zM9 0h11v11h-11z'
const plain = t =>
  t
    .replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ')
    .replace(/@(logo|art):[a-z0-9 ]+/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\{\{|\}\}|\*\*/g, '')
    .replace(/^([#>|?$\-]+|\d+\.) ?|\|/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function makeDocs({ logo, art, note, pays }) {
  const symbols = {
    pair: logo,
    one: logo.replace('class="logo"', 'class="logo one"'),
    nine: `<svg class="logo" viewBox="0 0 92 92" aria-hidden="true"><path class="squares" d="${NINE}"/></svg>`,
    one9: `<svg class="logo one" viewBox="0 0 92 92" aria-hidden="true"><path class="squares" d="${NINE}"/></svg>`,
    four: `<svg class="logo tiny" viewBox="0 0 20 20" aria-hidden="true"><path class="squares" d="${FOUR}"/></svg>`
  }
  const words = t =>
    t
      .replace(/\{\{(.+?)\}\}/g, (_, c) => `<code>${esc(c)}</code>`)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(
        /\[([^\]]+)\]\(([^)]+)\)/g,
        (_, w, to) => `<a href="${to}"${to.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${w}</a>`
      )
  const drawn = t =>
    t
      .replace(/@logo:(\w+)/g, (_, k) => symbols[k])
      .replace(/@art:([a-z ]+)/g, (_, s) => `<span>${art(s, 22, 22)}</span>`)
      .replace(/data-icon="([a-z-]+)"><\/(span|i)>/g, (_, n, t) => `>${icon(n)}</${t}>`)
  // One pass over the lines. Lines of the same kind that follow each other belong together.
  function draw(p) {
    const out = [],
      lines = p.text.trim().split('\n'),
      take = (i, mark) => {
        const got = []
        while (i < lines.length && mark.test(lines[i])) got.push(lines[i++].replace(mark, ''))
        return got
      }
    for (let i = 0; i < lines.length;) {
      const l = lines[i]
      let m
      if (!l.trim()) i++
      else if ((m = l.match(/^(##+) (.+)/))) {
        const id = slug(m[2]),
          t = m[1].length
        out.push(
          `<h${t} id="${id}">${words(m[2])}<a class="hash" href="#/docs/${p.id}/${id}" data-hash aria-label="Copy a link to this part" title="Copy a link to this part">${icon('link')}</a></h${t}>`
        )
        i++
      } else if (l.startsWith('<')) {
        out.push(drawn(l))
        i++
      } else if (l.startsWith('- ')) {
        const g = take(i, /^- /)
        i += g.length
        out.push(`<ul>${g.map(t => `<li>${words(t)}</li>`).join('')}</ul>`)
      } else if (/^\d+\. /.test(l)) {
        const g = take(i, /^\d+\. /)
        i += g.length
        out.push(`<ol>${g.map(t => `<li>${words(t)}</li>`).join('')}</ol>`)
      } else if (l.startsWith('> ')) {
        const g = take(i, /^> /)
        i += g.length
        out.push(`<p class="dtip">${icon('circle-alert')}<span>${words(g.join(' '))}</span></p>`)
      } else if (/^\$\$? /.test(l)) {
        const g = take(i, /^\$\$? /)
        i += g.length
        out.push(
          `<div class="dcode"><pre><code>${g.map(esc).join('\n')}</code></pre>${l.startsWith('$$') ? '' : `<button type="button" class="btn plain" data-copy="${esc(g.join('\n'))}">Copy</button>`}</div>`
        )
      } else if (l.startsWith('|')) {
        const g = take(i, /^\| ?/).map(r => r.replace(/ ?\|$/, '').split(/ ?\| ?/))
        i += g.length
        const head = g[0].some(Boolean) ? g[0] : null
        out.push(
          `<div class="dtable"><table>${head ? `<thead><tr>${head.map(c => `<th>${words(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${g
            .slice(1)
            .map(r => `<tr>${r.map(c => `<td>${words(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table></div>`
        )
      } else if (l.startsWith('? ')) {
        const g = []
        while (i < lines.length && lines[i].startsWith('? ')) {
          const q = lines[i++].slice(2),
            a = []
          while (i < lines.length && lines[i].trim()) a.push(lines[i++])
          while (i < lines.length && !lines[i].trim()) i++
          g.push(`<details id="${slug(q)}"><summary>${words(q)}</summary><p>${words(a.join(' '))}</p></details>`)
        }
        out.push(`<div class="card dask">${g.join('')}</div>`)
      } else {
        out.push(`<p>${words(l)}</p>`)
        i++
      }
    }
    return out.join('')
  }

  // ---- search. Every section and every question is one entry. ----
  const entries = pages.flatMap(p => {
    const parts = [{ page: p, title: p.title, at: '', text: p.lead }]
    let now = parts[0]
    for (const l of p.text.split('\n')) {
      const m = l.match(/^(##+|\?) (.+)/)
      if (m) parts.push((now = { page: p, title: plain(m[2]), at: slug(m[2]), text: '' }))
      else now.text += '\n' + l
    }
    return parts.map(e => ({ ...e, text: plain(e.text) }))
  })
  function find(q) {
    const want = q.toLowerCase().replace(/[’']/g, '').split(/\s+/).filter(Boolean),
      flat = t => t.toLowerCase().replace(/[’']/g, '')
    return entries
      .map(e => {
        const title = flat(e.title),
          page = flat(e.page.title),
          text = flat(e.text)
        let score = 0
        for (const w of want) {
          const s =
            (title.split(/\W+/).some(x => x.startsWith(w)) ? 8 : title.includes(w) ? 5 : 0) +
            (page.includes(w) ? 3 : 0) +
            (text.split(/[^a-z0-9$%]+/).some(x => x.startsWith(w)) ? 2 : 0)
          if (!s) return null
          score += s
        }
        return { ...e, score: score + (e.at ? 0 : 2) }
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
  }
  const lit = (t, q) => {
    const want = q
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    return want.length ? esc(t).replace(new RegExp(`(?<![a-z0-9])(${want.join('|')})(?![^&]{0,6};)`, 'gi'), '<mark>$1</mark>') : esc(t)
  }
  const around = (t, q) => {
    const at = t.toLowerCase().indexOf(q.trim().split(/\s+/)[0].toLowerCase()),
      from = at > 70 ? t.indexOf(' ', at - 60) + 1 : 0
    return (from ? '…' : '') + t.slice(from, from + 150).replace(/\s\S*$/, t.length > from + 150 ? '…' : '$&')
  }
  const results = q => {
    const r = find(q)
    return `<div class="doc solo"><h1>${r.length ? 'Results' : 'Nothing found'}</h1><p class="lead">${r.length ? `For “${esc(q.trim())}”` : `We couldn’t find “${esc(q.trim())}”. Try a shorter word, or <a href="mailto:esteexbt@gmail.com">ask us</a>.`}</p>${r.length ? `<div class="card dhits">${r.map(e => `<a href="#/docs/${e.page.id}${e.at ? '/' + e.at : ''}"><span class="mark">${icon(e.page.icon)}</span><span><small>${e.at ? esc(e.page.title) : e.page.group}</small><b>${lit(e.title, q)}</b><p>${lit(around(e.text, q), q)}</p></span></a>`).join('')}</div>` : ''}</div>`
  }

  // ---- pages ----
  const card = (to, i, title, text) =>
    `<a class="card" href="#/docs/${to}"><span class="mark">${icon(i)}</span><b>${title}</b><p>${text}</p></a>`
  const home =
    finder => `<div class="doc solo"><section class="purse dhome">${art('grevit wallet', 176, 24, 358)}<div><h1>Grevit docs</h1><p>Everything about making videos, hosting campaigns and getting paid.</p></div>${finder('mid')}</section>
    <div class="dcards">${card('first', 'rocket', 'Your first five minutes', 'Pick a side and follow the steps.')}${card('how', 'workflow', 'How it works', 'One campaign, from the first dollar to the last.')}${card('test', 'play', 'Test it in two minutes', 'See money move, with no account.')}</div>
    <div class="dall">${groups
      .map(
        g =>
          `<section><h2>${g}</h2>${pages
            .filter(p => p.group === g)
            .map(p => `<a href="#/docs/${p.id}">${icon(p.icon)}<span>${p.title}</span></a>`)
            .join('')}</section>`
      )
      .join('')}</div></div>`
  function page(id) {
    const n = pages.findIndex(p => p.id === id),
      p = pages[n],
      body = draw(p),
      heads = [...p.text.matchAll(/^(##+) (.+)/gm)].map(m => [m[1].length, plain(m[2]), slug(m[2])])
    const toc = heads
        .map(([t, w, s]) => `<a href="#/docs/${id}/${s}" data-to="${s}" ${t > 2 ? 'class="in3rd"' : ''}>${esc(w)}</a>`)
        .join(''),
      next = (q, way) =>
        q
          ? `<a class="card ${way}" href="#/docs/${q.id}"><small>${way === 'next' ? 'Next' : 'Back'}</small><b>${q.title}</b></a>`
          : '<span></span>'
    return `<div class="dpage"><article class="doc"><header><p class="crumb">${p.group}</p><button type="button" class="btn plain" data-copypage>${icon('copy')}Copy page</button></header><h1>${p.title}</h1><p class="lead">${p.lead}</p>${heads.length > 2 ? `<details class="card dtoc2"><summary>On this page</summary><nav aria-label="On this page">${toc}</nav></details>` : ''}${body}<footer><div class="dnext">${next(pages[n - 1], 'prev')}${next(pages[n + 1], 'next')}</div><p>Something wrong or missing? <a href="mailto:esteexbt@gmail.com?subject=${encodeURIComponent('Docs: ' + p.title)}">Tell us</a></p></footer></article>${heads.length ? `<nav class="dtoc" data-busy aria-label="On this page"><p>On this page</p>${toc}</nav>` : ''}</div>`
  }

  // ---- the two calculators use the same rules as the server ----
  const sums = {
    earn(get) {
      const early = pays().now / 1e6,
        views = Math.max(0, get('c-views')),
        rate = get('c-rate'),
        most = get('c-most'),
        all = (views / 1000) * rate,
        got = Math.min(all, most),
        now = all ? (got * Math.min(early, rate)) / rate : 0
      return (
        [
          ['Paid while people watch', now, 'solid'],
          ['After 3 days', got - now, 'stripe'],
          ['Total', got]
        ]
          .map(([t, v, c]) => `<div>${c ? `<i class="${c}"></i>` : ''}<span>${t}</span><b>${usd(v * 1e6)}</b></div>`)
          .join('') + (all > most ? `<p class="hint">Your part is full after ${num(Math.ceil((most / rate) * 1000))} views.</p>` : '')
      )
    },
    budget(get) {
      const { fee, least } = pays(),
        total = get('c-total'),
        rate = get('c-price'),
        forThem = (total * 100) / (100 + fee),
        most = Math.max(1, Math.floor((forThem * 1e6) / least)),
        people = Math.min(Math.max(1, Math.floor(get('c-people')) || 1), most)
      return (
        [
          ['For creators', usd(forThem * 1e6)],
          ['Our fee', usd((total - forThem) * 1e6)],
          ['Views it buys', num(Math.floor((forThem / rate) * 1000) || 0)],
          ['Most each person can earn', usd((forThem / people) * 1e6)]
        ]
          .map(([t, v]) => `<div><span>${t}</span><b>${v}</b></div>`)
          .join('') +
        (get('c-people') > most
          ? `<p class="hint">This budget is enough for up to ${most} people, so that each can earn at least $${least / 1e6}.</p>`
          : '')
      )
    }
  }
  function count(box) {
    const out = box.querySelector('.dsum'),
      get = id => +box.querySelector('#' + id).value || 0
    out.dataset.busy = ''
    out.innerHTML = sums[box.dataset.calc](get)
  }
  let spy
  function after(main, section) {
    for (const b of main.querySelectorAll('[data-calc]')) {
      count(b)
      b.oninput = () => count(b)
    }
    removeEventListener('scroll', spy)
    const links = [...main.querySelectorAll('.dtoc a')],
      heads = links.map(a => document.getElementById(a.dataset.to))
    spy = () => {
      let at = 0
      heads.forEach((h, i) => {
        if (h && h.getBoundingClientRect().top < 120) at = i
      })
      if (innerHeight + scrollY > document.documentElement.scrollHeight - 4)
        at = Math.max(
          at,
          heads.findLastIndex(h => h && h.getBoundingClientRect().top < innerHeight)
        )
      links.forEach((a, i) => a.toggleAttribute('data-now', i === at))
    }
    if (links.length) {
      addEventListener('scroll', spy, { passive: true })
      spy()
    }
    if (section) jump(section, false)
  }
  function jump(id, smooth = true) {
    const h = document.getElementById(id)
    if (!h) return
    if (h.tagName === 'DETAILS') h.open = true
    h.scrollIntoView({ behavior: smooth && !still.matches ? 'smooth' : 'instant', block: 'start' })
  }
  const at = () => location.hash.replace(/^#\/?/, '').split('/')
  document.addEventListener('click', async e => {
    const a = e.target.closest('a[href^="#/docs/"]'),
      b = e.target.closest('[data-copypage], [data-code]')
    if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      const [, to, sec] = a.getAttribute('href').slice(2).split('/'),
        [, here] = at()
      if (to === here && sec && !api.query) {
        e.preventDefault()
        history.replaceState(null, '', a.getAttribute('href'))
        jump(sec)
        if ('hash' in a.dataset)
          try {
            await navigator.clipboard.writeText(location.href)
            note('Link copied')
          } catch {}
      }
    }
    if (b) {
      const doc = b.closest('.doc'),
        text =
          b.dataset.code ??
          [
            doc.querySelector('h1').textContent,
            ...[...doc.children]
              .filter(n => !n.matches('header, h1, footer, .dtoc2'))
              .map(n => {
                const c = n.cloneNode(true)
                c.querySelectorAll('.hash, button, svg').forEach(x => x.remove())
                for (const x of c.querySelectorAll('li, tr, p, summary, b, div')) x.append('\n')
                return (
                  (/^H\d/.test(n.tagName) ? '\n' : '') +
                  c.textContent
                    .replace(/[ \t]+/g, ' ')
                    .replace(/\n{2,}/g, '\n')
                    .trim()
                )
              })
          ].join('\n')
      try {
        await navigator.clipboard.writeText(text)
        note(b.dataset.code ? `${b.dataset.code} copied` : 'Page copied')
      } catch {
        note('Your browser blocked copying', { bad: true })
      }
    }
  })
  const api = {
    query: '',
    after,
    has: id => pages.some(p => p.id === id),
    side: now =>
      groups
        .map(
          g =>
            `<p class="sect">${g}</p>${pages
              .filter(p => p.group === g)
              .map(
                p =>
                  `<a class="nav" href="#/docs/${p.id}" ${p.id === now ? 'aria-current="page"' : ''} title="${p.title}">${icon(p.icon)}<span>${p.title}</span></a>`
              )
              .join('')}`
        )
        .join(''),
    draw: (id, finder) => (api.query ? results(api.query) : api.has(id) ? page(id) : home(finder)),
    name: id => pages.find(p => p.id === id)?.title
  }
  return api
}
