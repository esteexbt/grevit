import { google } from '/icons.js'
import { esc, icon, num, still, usd } from '/kit.js'
import { hover, plot } from '/chart.js'
import { connect, kindOf, openFund, openSheet, sheet } from '/wallet.js'
import { choosePhoto } from '/photo.js'
import { ask, note, noteLater, noteWaiting } from '/say.js'
import { art } from '/art.js'
import { reels, play } from '/reels.js'
import { studio } from '/studio.js'
const $ = s => document.querySelector(s),
  main = $('#main'),
  side = $('#side')
const remember = v => {
  try {
    v ? localStorage.setItem('side', v) : 0
    return localStorage.getItem('side')
  } catch {
    return null
  }
}
// A page that asks for the same thing again sends the tag of what it already has. If nothing changed, the server sends nothing.
const last = new Map()
async function api(path, data) {
  let res
  try {
    res = await fetch(
      '/api/' + path,
      data
        ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }
        : { headers: last.has(path) ? { 'if-none-match': last.get(path).tag } : {} }
    )
  } catch {
    throw Error('Can’t reach the server. Check that it’s still running.')
  }
  if (res.status === 304) return last.get(path).out
  const out = await res.json()
  if (!res.ok) throw Error(out.error)
  if (!data) last.set(path, { tag: res.headers.get('etag'), out })
  return out
}
let me = null,
  visit = 0,
  timer,
  role = remember() ?? 'clip',
  sort = 'new',
  only = 'all',
  hidden = false
try {
  hidden = localStorage.getItem('hide') === '1'
} catch {}
const go = h => {
  back = false
  location.hash = h
}

// ---- small pieces ----
const yt = url => String(url ?? '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/))([\w-]{11})/)?.[1]
const blank = new Set(),
  photo = id =>
    blank.has(id) ? art(id, 20, 32) : `<img alt="" data-id="p${esc(id)}" src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg">` // blank: no picture on YouTube yet
const cover = (k, w, h) => (yt(k.source) && !k.sample ? photo(yt(k.source)) : art(k.host + k.title, w, h))
const thumb = k => `<span class="thumb">${cover(k, 12, 12)}</span>`
const clipArt = (c, w, h) => (c.video ? photo(c.video) : art(c.title + c.channel, w, h))
const words = {
  held: ['Add your video', 'ask'],
  expired: ['Ran out', ''],
  pending: ['Waiting for approval', 'ask'],
  declined: ['Not accepted', ''],
  earning: ['Earning', 'on'],
  finished: ['Finished', '']
}
const tag = c =>
  `<span class="tag ${words[c.status][1]}">${c.checking ? 'Being checked' : c.ending ? 'Finishing' : words[c.status][0]}</span>`
const page = c => `#/${c.status === 'held' ? 'make' : 'clip'}/${c.id}`
// One small block per spot. Filled means taken.
const seats = k =>
  `<div class="seats" style="--n:${Math.min(k.spots, 40)}" aria-hidden="true">${Array.from({ length: Math.min(k.spots, 40) }, (_, i) => `<i ${i < ((k.spots - k.spotsLeft) / k.spots) * Math.min(k.spots, 40) ? 'class="on"' : ''}></i>`).join('')}</div>`
const spots = n => (n === 1 ? '1 spot left' : n ? `${num(n)} spots left` : 'Full')
const bar = (...parts) => {
  const all = Math.max(
    1,
    parts.reduce((a, p) => a + p[0], 0)
  )
  return `<div class="bar" aria-hidden="true">${parts
    .filter(p => p[0] > 0)
    .map(([n, c]) => `<i class="${c}" style="width:${(n / all) * 100}%"></i>`)
    .join('')}</div>`
}
const budget = k => bar([k.paid, 'solid'], [k.budget - k.left - k.paid, 'stripe'], [k.left, 'rest'])
const key = (yours, locked, back, who = 'you') =>
  `<div class="key num"><div><i class="solid"></i><span><b>${usd(yours)}</b> ${who === 'you' ? 'yours' : 'paid'}</span></div><div><i class="stripe"></i><span><b>${usd(locked)}</b> locked for ${who}</span></div>${back ? `<div><i class="grey"></i><span><b>${usd(back)}</b> returned</span></div>` : ''}</div>`
const fill = c => {
  const top = Math.max(c.cap, c.paid + c.locked, 1)
  return `<a class="clip" href="${page(c)}">${clipArt(c, 26, 40)}<i class="stripe" style="height:${((c.paid + c.locked) / top) * 62}%"></i><i class="solid" style="height:${(c.paid / top) * 62}%"></i><div><b class="num" data-n="${c.views}" data-id="v${c.id}">${num(c.views)}</b><small>views on ${esc(c.title)}</small></div></a>`
}
// Runs of small payments for the same clip become one line, with the count.
const runs = (list, most) =>
  list
    .reduce((out, p) => {
      const last = out.at(-1)
      if (last && last.state === p.state && last.kind === p.kind && last.title === p.title && last.channel === p.channel) {
        last.amount += p.amount
        last.count++
      } else out.push({ ...p, count: 1 })
      return out
    }, [])
    .slice(0, most)
const feed = (list, host, most = 8) =>
  list.length
    ? `<ul class="feed">${runs(list, most)
        .map(p => {
          const [word, i, ok] =
            p.state === 'returned'
              ? ['Returned', 'undo-2']
              : p.state === 'locked'
                ? ['Locked', 'lock']
                : p.kind === 'locked'
                  ? ['Released', 'lock-open', 1]
                  : ['Paid', 'check', 1]
          return `<li><span class="${ok ? 'ok' : ''}" style="display:flex">${icon(i)}</span><span>${word}${p.title ? ` <span class="quiet">${esc(host ? p.channel : p.title)}</span>` : ''}${p.count > 1 ? ` <span class="quiet">in ${p.count} payments</span>` : ''}</span><span class="num" ${p.hash ? `title="${p.count > 1 ? 'Latest Fiber payment' : 'Fiber payment'} ${esc(p.hash)}"` : ''}>${p.state === 'returned' && !host ? '−' : ''}${usd(p.amount)}</span></li>`
        })
        .join('')}</ul>`
    : '<p class="quiet pad">Nothing yet. The first cent lands after about 50 views.</p>'
const clipRows = (clips, host) =>
  `<table><thead><tr><th>Video</th><th class="hide">Status</th><th class="r">Views</th><th class="r">${host ? 'Paid' : 'Yours'}</th><th class="r hide">${host ? 'Returned' : 'Locked'}</th></tr></thead><tbody>${clips.map(c => `<tr data-go="${page(c)}"><td><a class="who" href="${page(c)}"><span class="thumb tall">${clipArt(c, 10, 14)}</span><div><b>${esc(c.title)}</b><small>${esc(host ? c.channel : c.campaignTitle)}</small></div></a></td><td class="hide">${tag(c)}</td><td class="r num">${num(c.views)}</td><td class="r num">${usd(c.paid)}</td><td class="r num hide">${usd(host ? c.returned : c.locked)}</td></tr>`).join('')}</tbody></table>`
const tile = (k, off) =>
  `<${off ? 'div' : `a href="#/campaign/${k.id}"`} class="card tile"><div class="cover">${cover(k, 64, 24)}${k.sample ? '<span class="tag">Sample</span>' : ''}</div><div class="in2"><span class="quiet small">${esc(k.host)}</span><h3>${esc(k.title)}</h3><div class="ends num"><span><b>${usd(k.rate)}</b> <span class="quiet">per 1,000 views</span></span><span class="quiet">${spots(k.spotsLeft)}</span></div>${seats(k)}</div></${off ? 'div' : 'a'}>`
const canSpend = () => me.free + Math.max(0, me.balance) // free test money pays first, then the wallet
const signIn = text => `<a class="btn" href="#/signin">${text}</a>`,
  needed = () => !me.user
// Each waiting video says who made it, what was asked, and why it needs a person.
const fact = (name, text) => (text ? `<dt>${name}</dt><dd>${esc(text)}</dd>` : '')
// What a video that isn't approved yet is waiting for.
const waiting = c =>
  `<section class="card state"><span class="mark">${c.checking ? '<i class="turn"></i>' : icon('clock')}</span><div><b>${c.checking ? 'Checking your video' : 'Waiting for approval'}</b><p class="quiet">${c.checking ? 'Grevit is comparing it with what the host asked for. This usually takes under a minute.' : c.hosting ? 'Watch the video, then decide if it does what you asked.' : `${esc(c.host)} has until ${new Date(c.answerBy).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })} to answer. Views already count.`}</p>${c.note && !c.checking ? `<p class="saw"><span class="quiet">Automatic check</span>${esc(c.note)}</p>` : ''}</div>${c.hosting && !c.checking ? `<div class="btns"><button class="btn plain" data-no="${c.id}">Decline</button><button class="btn" data-yes="${c.id}">Approve</button></div>` : ''}</section>`
const queue = (clips, briefs) =>
  `<ul class="asks">${clips.map(c => `<li>${c.video ? `<a class="peek" href="https://www.youtube.com/watch?v=${esc(c.video)}" target="_blank" rel="noopener noreferrer" aria-label="Watch ${esc(c.title)}">${clipArt(c, 12, 18)}${icon('play')}</a>` : `<span class="peek">${clipArt(c, 12, 18)}</span>`}<div class="about2"><b>${esc(c.title)}</b><dl>${fact('Made by', c.channel)}${c.title === c.campaignTitle ? '' : fact('Campaign', c.campaignTitle)}${briefs ? fact('You asked for', briefs.get(c.campaign)) : ''}${fact('Why it’s here', c.note)}</dl></div><div class="btns"><button class="btn plain" data-no="${c.id}">Decline</button><button class="btn" data-yes="${c.id}">Approve</button></div></li>`).join('')}</ul>`
const block = (title, body, more = '') => `<section class="card"><div class="head"><h2>${title}</h2>${more}</div>${body}</section>`
const empty = (title, text, buttons = '') =>
  `<div class="card empty"><div class="strip">${art(title, 120, 12)}</div><b>${title}</b>${text}${buttons ? `<div class="btns">${buttons}</div>` : ''}<p class="error" role="alert" hidden></p></div>`
const ago = t => {
  const m = Math.floor((Date.now() - t) / 60e3)
  return m < 1
    ? 'Just now'
    : m < 60
      ? `${m} min ago`
      : m < 1440
        ? `${Math.floor(m / 60)} h ago`
        : new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' })
}
const until = t => {
  const s = Math.round((t - Date.now()) / 1e3)
  return s < 3
    ? 'Any moment now'
    : s < 90
      ? `In ${s} seconds`
      : s < 5400
        ? `In ${Math.round(s / 60)} minutes`
        : s < 129600
          ? `In ${Math.round(s / 3600)} hours`
          : new Date(t).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })
}
const steps = () =>
  `<div class="card"><div class="head"><h2>How it works</h2><a href="#/docs/how">Read more</a></div><div class="steps"><div><span></span><b>Take a spot</b><p>Your part of the budget is held for 24 hours.</p></div><div><span class="wait"></span><b>Add your video</b><p>Make it your way. It’s checked, then posted to your YouTube.</p></div><div><span class="solid"></span><b>20¢ per 1,000 views, right away</b><p>Small payments land while people watch.</p></div><div><span class="stripe"></span><b>The rest after 3 days</b><p>It’s locked for you, then released if the views are real.</p></div></div></div>`
// Posting it yourself. `words` is the whole description, ready to copy, with the code that proves the video is yours.
const paste = (c, words = '') => {
  const all = [words, c.source, `Paid promotion for ${c.host}.`, c.code].filter(Boolean).join('\n\n')
  return `<ol class="self"><li><p><b>Copy your description</b>It has <code>${esc(c.code)}</code> in it, which proves the video is yours.</p><button type="button" class="btn plain" data-copy="${esc(all)}">Copy</button></li><li><p><b>Post it on YouTube</b>Paste the description, and turn on “paid promotion”.</p><a class="btn plain" href="https://www.youtube.com/upload" target="_blank" rel="noopener noreferrer">Open YouTube</a></li><li><p><b>Paste the link here</b>We’ll check it and count the views from there.</p></li></ol><form data-form="link"><input class="in3" name="link" type="url" aria-label="Link to your video" placeholder="https://youtube.com/…" required><button class="btn">Submit video</button><p class="error" role="alert" hidden></p></form>`
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]')
  if (!b) return
  try {
    await navigator.clipboard.writeText(b.dataset.copy)
    b.textContent = 'Copied'
  } catch {
    b.textContent = 'Try again'
  }
  setTimeout(() => {
    b.textContent = 'Copy'
  }, 1800)
})
const link = (to, text, cls = '') => `<a class="btn ${cls}" href="#/${to}">${text}</a>`,
  seg = (name, now, list) =>
    `<fieldset class="seg" aria-label="${name}">${list.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${now === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>`

main.addEventListener(
  'error',
  e => {
    const id = e.target.dataset?.id
    if (id?.startsWith('p') && !blank.has(id.slice(1))) {
      blank.add(id.slice(1))
      setTimeout(() => blank.delete(id.slice(1)), 60_000)
      if (!closing) show()
    }
  },
  true
)

// ---- numbers that roll to their new value ----
const shown = new Map()
let turning = false
function roll() {
  let moving = false
  for (const el of main.querySelectorAll('[data-n]')) {
    const to = +el.dataset.n,
      id = el.dataset.id,
      from = shown.get(id) ?? to,
      gap = to - from,
      next = still.matches || Math.abs(gap) < (el.dataset.usd ? 3000 : 1) ? to : from + gap * 0.1
    if (next !== to) moving = true
    shown.set(id, next)
    const text = el.dataset.usd ? usd(next) : num(next)
    if (el.firstChild.data !== text) el.firstChild.data = text
  }
  turning = moving
  if (moving) requestAnimationFrame(roll)
}
const spin = () => {
  if (!turning) {
    turning = true
    requestAnimationFrame(roll)
  }
}
const rolling = (id, n, money) =>
  `<span data-id="${id}" data-n="${n}" ${money ? 'data-usd="1"' : ''}>${money ? usd(shown.get(id) ?? n) : num(shown.get(id) ?? n)}</span>`
const add = (list, k) => list.reduce((a, c) => a + c[k], 0)

// ---- screens. `load` fetches, `draw` returns HTML; live screens redraw by themselves ----
const tryHost = '<button class="btn plain" data-sample-host>Load a sample campaign</button>'
const phone = (cls, name, a, b, text) =>
  `<div class="phone ${cls}">${art(name, 20, 32)}<i class="stripe" style="height:${a}%"></i><i class="solid" style="height:${b}%"></i><span class="num">${text}</span></div>`
const slip = (cls, name, t) =>
  `<div class="slip ${cls}"><span class="thumb tall">${art(name, 10, 14)}</span>${name}<span class="tag ${t === 'Live' ? 'on' : 'ask'}">${t}</span></div>`
let query = '' // what is typed in the campaign search
const finder = (cls = '') =>
  `<form class="find ${cls}" role="search" data-busy>${icon('search')}<input type="search" aria-label="Search campaigns" placeholder="Search campaigns" maxlength="60" autocomplete="off" enterkeyhint="search" value="${esc(query)}"><button type="button" class="fold" data-clear aria-label="Clear the search">${icon('x')}</button></form>`
const found = list => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter(k => {
    const text = `${k.title} ${k.host} ${k.brief}`.toLowerCase()
    return words.every(w => text.includes(w))
  })
}
const sorted = list => (sort === 'new' ? list : [...list].sort((a, b) => b[sort] - a[sort]))
let joining = false // which half of the sign-in page is showing
const wasAt = () => {
  try {
    const b = sessionStorage.getItem('back') ?? ''
    return /^[a-z]+(\/[a-z0-9]{1,20})?$/.test(b) && b !== 'signin' && b !== 'start' ? b : 'home'
  } catch {
    return 'home'
  }
}
let docs = null // loaded the first time someone opens the docs
const docFind = (cls = '') =>
  `<form class="find ${cls}" role="search" data-docs data-busy>${icon('search')}<input type="search" aria-label="Search the docs" placeholder="Search the docs" maxlength="60" autocomplete="off" enterkeyhint="search" value="${esc(docs?.query ?? '')}"><button type="button" class="fold" data-clear aria-label="Clear the search">${icon('x')}</button><kbd>Ctrl K</kbd></form>`
const docAt = () => location.hash.split('/')
const screens = {
  docs: {
    draw: () => docs.draw(docAt()[2], docFind),
    after: () => {
      docs.after(main, docAt()[3])
      if (!docs.query) document.title = (docs.name(docAt()[2]) ?? 'Docs') + ' | Grevit'
    }
  },
  start: {
    load: () => 'clipper',
    draw: d =>
      `<div class="start"><h1>Get paid <span>while people watch</span></h1><div class="pick"><a class="card tile" href="#/explore" data-side="clip"><div class="scene" aria-hidden="true">${phone('two', 'Goal of the week', 46, 20, '2,100')}${phone('three', 'Chef reacts', 30, 8, '640')}${phone('one', 'Boss fight', 64, 30, '9,400')}</div><div class="in2"><h3>Make a video</h3><span class="quiet">Make it your way, post it, and earn as the views come in.</span></div></a><a class="card tile" href="#/host" data-side="host"><div class="scene" aria-hidden="true">${slip('s1', 'Amaka eats', 'Live')}${slip('s2', 'Dre tries it', 'Live')}${slip('s3', 'Chidi reacts', 'Editing')}</div><div class="in2"><h3>Host a campaign</h3><span class="quiet">Say what you want people to talk about. Pay only for real views.</span></div></a></div>${
        d.campaigns.length
          ? `<div class="loose"><h2>Open campaigns</h2><a href="#/explore" data-side="clip">See all</a></div><div class="tiles">${d.campaigns
              .slice(0, 4)
              .map(k => tile(k))
              .join('')}</div>`
          : ''
      }<p class="quiet small foot1"><a href="#/docs">Docs</a><a href="/privacy">Privacy policy</a></p></div>`
  },
  home: {
    side: 'clip',
    live: 1200,
    load: () => 'clipper',
    draw: d => {
      const paid = add(d.clips, 'paid'),
        locked = add(d.clips, 'locked'),
        star = d.clips.find(c => c.status === 'earning') ?? d.clips.find(c => c.status !== 'declined' && c.status !== 'held')
      return `<div class="top"><h1>Home</h1>${link('explore', 'Find a campaign', 'mob')}</div>${
        star
          ? `<div class="grid a"><section class="card pad"><div class="sum"><div><p class="quiet small">Earned</p><p class="big num">${rolling('total', paid + locked, true)}</p></div>${key(paid, locked, add(d.clips, 'returned'))}</div>${plot(d.history, 'money')}</section>${fill(star)}</div>
      <div class="grid b">${block('Your videos', clipRows(d.clips.slice(0, 5)), '<a href="#/clips">See all</a>')}${block('Latest payments', feed(d.feed, false, 5), '<a href="#/wallet">Open wallet</a>')}</div>`
          : d.clips.some(c => c.status === 'held')
            ? `<div class="card">${clipRows(d.clips)}</div>`
            : empty(
                'You haven’t made a video yet',
                'Pick a campaign, add your video, and this page becomes your earnings.',
                link('explore', 'Find a campaign')
              )
      }
      <div class="loose"><h2>Open campaigns</h2><a href="#/explore">See all</a></div><div class="tiles">${d.campaigns
        .slice(0, 4)
        .map(k => tile(k))
        .join('')}</div>`
    }
  },
  explore: {
    side: 'clip',
    load: () => 'clipper',
    draw: d => {
      const list = found(d.campaigns),
        n = list.length
      return `<div class="top"><h1>Campaigns</h1>${
        d.campaigns.length > 1
          ? seg('sort', sort, [
              ['new', 'Newest'],
              ['rate', 'Best paid'],
              ['spotsLeft', 'Most spots']
            ])
          : ''
      }</div>${finder('mob')}${
        n
          ? `<p class="sub num">${query ? `${n} ${n === 1 ? 'match' : 'matches'} for “${esc(query.trim())}”` : `${n} open, with ${num(add(list, 'spotsLeft'))} spots left.`}</p><div class="tiles">${sorted(
              list
            )
              .map(k => tile(k))
              .join('')}</div>${query ? '' : `<div class="apart">${steps()}</div>`}`
          : query && d.campaigns.length
            ? empty(
                `Nothing matches “${esc(query.trim())}”`,
                'Try another word, or look through every campaign.',
                '<button class="btn" data-clear>Show all campaigns</button>'
              )
            : empty('No open campaigns right now', 'Check back soon, or host one yourself.', link('new', 'Host a campaign'))
      }`
    }
  },
  clips: {
    side: 'clip',
    live: 2000,
    load: () => 'clipper',
    draw: d =>
      `<div class="top"><h1>Your videos</h1>${link('explore', 'Find a campaign', 'mob')}</div>${
        d.clips.length
          ? `<div class="card stats num"><div><b>${d.clips.length}</b><span>Videos</span></div><div><b>${rolling('cv', add(d.clips, 'views'))}</b><span>Views</span></div><div><b>${rolling('cp', add(d.clips, 'paid'), true)}</b><span>Yours</span></div><div><b>${rolling('cl', add(d.clips, 'locked'), true)}</b><span>Locked for you</span></div></div><div class="card">${clipRows(d.clips)}</div><div class="loose"><h2>Open campaigns</h2><a href="#/explore">See all</a></div><div class="tiles">${d.campaigns
              .slice(0, 4)
              .map(k => tile(k))
              .join('')}</div>`
          : empty('No videos yet', 'Videos you make show up here with their views and earnings.', link('explore', 'Find a campaign'))
      }`
  },
  wallet: {
    live: 3000,
    load: () => 'wallet',
    draw: d => {
      const money = n => (hidden ? '••••' : usd(n)),
        kinds = {
          all: () => true,
          paid: p => p.state === 'paid',
          locked: p => p.state === 'locked',
          out: p => p.state === 'out',
          in: p => p.state === 'in'
        },
        list = runs(d.feed.filter(kinds[only]), 8)
      if (sheet.open && ['practice', 'linking', 'ready'].includes(sheet.dataset.kind) && sheet.dataset.kind !== kindOf(d)) openSheet()
      return `<div class="top"><h1>Wallet</h1></div>${needed() ? `<div class="card pad row" style="margin-bottom:12px"><p>This wallet lives only in this browser. Sign in so you can’t lose it.</p>${signIn('Sign in')}</div>` : ''}<section class="purse">${art('grevit wallet', 176, 24, 358)}<div class="held1"><div><p><span>Your money</span><strong class="num">${hidden ? '••••' : rolling('purse', d.balance, true)}</strong></p><p class="tiny num">${d.real ? `${hidden ? '••••' : (d.balance / 1e6).toFixed(2)} test CKB on the ${esc(d.network)}` : 'Practice money'}</p></div>${d.free ? `<div><p><span>Free test money</span><strong class="num">${hidden ? '••••' : rolling('free', d.free, true)}</strong></p><p class="tiny">For campaigns only</p></div>` : ''}</div>
      <div class="btns"><button class="fold" data-hide aria-pressed="${hidden}" aria-label="Hide amounts" title="${hidden ? 'Show amounts' : 'Hide amounts'}">${icon(hidden ? 'eye-off' : 'eye')}</button><button class="btn ghost" data-fund>${icon('plus')}Add money</button><button class="btn" data-withdraw>${icon('send')}Withdraw</button></div></section>
      <div class="card stats ${d.tied ? 'four' : 'three'} num"><div><b>${money(d.earned + d.locked)}</b><span>Total earned</span></div>${d.tied ? `<div><b>${money(d.tied)}</b><span>In your campaigns</span></div>` : ''}<div><b>${money(d.locked)}</b><span><i class="dot stripe"></i>Locked</span></div><div><b>${money(d.out)}</b><span><i class="dot grey"></i>Withdrawn</span></div></div>
      <div class="grid b"><section class="card"><div class="head"><h2>Activity</h2>${seg('only', only, [
        ['all', 'All'],
        ['paid', 'Paid'],
        ['locked', 'Locked'],
        ['in', 'Added'],
        ['out', 'Withdrawn']
      ])}</div>${
        list.length
          ? `<ul class="feed">${list
              .map(p => {
                const [word, i, ok] =
                  p.state === 'in'
                    ? ['Added', 'plus', 1]
                    : p.state === 'out'
                      ? ['Withdrawn', 'send']
                      : p.state === 'returned'
                        ? ['Returned', 'undo-2']
                        : p.state === 'locked'
                          ? ['Locked', 'lock']
                          : p.kind === 'locked'
                            ? ['Released', 'lock-open', 1]
                            : ['Paid', 'check', 1]
                return `<li ${p.hash ? `title="Fiber payment ${esc(p.hash)}"` : ''}><span class="${ok ? 'ok' : ''} mark">${icon(i)}</span><span class="two"><b>${word}${p.count > 1 ? ` <span class="quiet">in ${p.count} payments</span>` : ''}</b><small>${p.title ? esc(p.title) : p.kind === 'gift' ? 'Free test money' : p.state === 'in' ? 'From a Fiber wallet' : 'To your Fiber wallet'}</small></span><span class="two r num"><b>${p.state === 'out' || p.state === 'returned' ? '−' : ok ? '+' : ''}${money(p.amount)}</b><small>${ago(p.t)}</small></span></li>`
              })
              .join('')}</ul>`
          : `<p class="quiet pad">${only === 'out' ? 'You haven’t withdrawn anything yet.' : only === 'in' ? 'You haven’t added any money yet.' : 'Nothing here yet.'}</p>`
      }</section>
      <div class="grid">${block(
        'Unlocking next',
        d.next.length
          ? `<ul class="feed">${d.next
              .slice(0, 4)
              .map(
                n =>
                  `<li><span class="thumb tall">${clipArt(n, 10, 14)}</span><span class="two"><b>${esc(n.title)}</b><small>${until(n.at)}</small></span><span class="num">${money(n.amount)}</span></li>`
              )
              .join('')}</ul>`
          : '<p class="quiet pad">Nothing is locked right now. Most of what a video earns waits here for 3 days while its views are checked.</p>'
      )}${block(
        'Where it came from',
        d.clips.length
          ? `<ul class="feed">${d.clips
              .slice(0, 6)
              .map(
                c =>
                  `<li><a class="from" href="#/clip/${c.id}"><span class="thumb tall">${clipArt(c, 10, 14)}</span><span class="two"><b>${esc(c.title)}</b><small>${esc(c.campaign)}</small></span><span class="num">${money(c.paid + c.locked)}</span></a><div style="width:${((c.paid + c.locked) / (d.clips[0].paid + d.clips[0].locked || 1)) * 100}%">${bar([c.paid, 'solid'], [c.locked, 'stripe'])}</div></li>`
              )
              .join('')}</ul>`
          : '<p class="quiet pad">Each video you earn from shows up here.</p>',
        '<a href="#/clips">See all</a>'
      )}</div></div>`
    }
  },
  host: {
    side: 'host',
    live: 1200,
    load: () => 'host',
    draw: d => {
      const views = add(d.clips, 'views'),
        paid = add(d.clips, 'paid'),
        wait = d.clips.filter(c => c.status === 'pending' && !c.checking)
      return `<div class="top"><h1>Overview</h1>${link('new', 'New campaign', 'mob')}</div>${
        d.campaigns.length
          ? `<div class="card stats num"><div><b>${rolling('hv', views)}</b><span>Views delivered</span></div><div><b>${rolling('hp', paid, true)}</b><span>Paid to creators</span></div><div><b>${views ? usd((paid / views) * 1000) : '$0.00'}</b><span>Cost per 1,000 views</span></div><div><b>${rolling('hr', add(d.clips, 'returned'), true)}</b><span>Returned from fake views</span></div></div>
      <div class="grid b"><div class="grid"><section class="card pad"><h2>Views</h2>${plot(d.history, 'views')}</section>${block('Videos', d.clips.length ? clipRows(d.clips.slice(0, 6), true) : '<p class="quiet pad">No videos yet. Share your campaign so people can find it.</p>')}</div>
      <div class="grid">${wait.length ? block('Waiting for you', queue(wait.slice(0, 3)) + '<p class="error pad" role="alert" hidden></p>', '<a href="#/review">Review all</a>') : ''}${block(
        'Your campaigns',
        `<table><tbody>${d.campaigns
          .slice(0, 4)
          .map(
            k =>
              `<tr data-go="#/campaign/${k.id}"><td><a class="who" href="#/campaign/${k.id}">${thumb(k)}<div><b>${esc(k.title)}</b><small class="num">${usd(k.left)} of ${usd(k.budget)} left</small></div></a></td><td style="width:34%">${budget(k)}</td></tr>`
          )
          .join('')}</tbody></table>`,
        '<a href="#/hosting">See all</a>'
      )}${block('Where the money went', feed(d.feed, true))}</div></div>`
          : empty(
              'Host your first campaign',
              'Set a budget, say what people should make, and pay only for views that check out.',
              link('new', 'New campaign') + tryHost
            )
      }`
    }
  },
  hosting: {
    side: 'host',
    live: 2500,
    load: () => 'host',
    draw: d =>
      `<div class="top"><h1>Your campaigns</h1>${link('new', 'New campaign', 'mob')}</div>${d.campaigns.length ? `<div class="card stats num"><div><b>${usd(add(d.campaigns, 'left'))}</b><span>Left to spend</span></div><div><b>${usd(add(d.campaigns, 'paid'))}</b><span>Paid to creators</span></div><div><b>${num(add(d.campaigns, 'views'))}</b><span>Views</span></div><div><b>${add(d.campaigns, 'clips')}</b><span>Videos</span></div></div><div class="card"><table><thead><tr><th>Campaign</th><th class="r hide">Videos</th><th class="r hide">Views</th><th>Budget</th></tr></thead><tbody>${d.campaigns.map(k => `<tr data-go="#/campaign/${k.id}"><td><a class="who" href="#/campaign/${k.id}">${thumb(k)}<div><b>${esc(k.title)}</b><small>${usd(k.rate)} per 1,000 views${k.open ? '' : ', closed'}</small></div></a></td><td class="r num hide">${k.clips}</td><td class="r num hide">${num(k.views)}</td><td class="num" style="width:34%">${budget(k)}<span class="quiet small">${usd(k.left)} of ${usd(k.budget)} left</span></td></tr>`).join('')}</tbody></table></div>` : empty('No campaigns yet', 'Start one, or load a sample to see how it runs.', link('new', 'New campaign') + tryHost)}`
  },
  review: {
    side: 'host',
    live: 3000,
    load: () => 'host',
    draw: d => {
      const wait = d.clips.filter(c => c.status === 'pending' && !c.checking),
        done = d.clips.filter(c => c.status !== 'pending')
      return `<div class="top"><h1>Review</h1></div>${wait.length ? `<p class="sub">Watch each video. If it does what you asked, approve it and it starts earning.</p><div class="card">${queue(wait, new Map(d.campaigns.map(k => [k.id, k.brief])))}<p class="error pad" role="alert" hidden></p></div>` : empty('Nothing to review', me.checks ? 'Videos are checked automatically. Only the unclear ones land here.' : 'New videos land here the moment someone posts one.')}${done.length ? `<div class="loose"><h2>Already live</h2></div><div class="card">${clipRows(done, true)}</div>` : ''}`
    }
  },
  new: {
    side: 'host',
    draw: () =>
      needed()
        ? `<a class="back" href="#/hosting">${icon('arrow-left')}Campaigns</a>${empty('Sign in to host', 'Your campaigns and budget stay with your account, on any device.', signIn('Sign in or create an account'))}`
        : `<a class="back" href="#/hosting">${icon('arrow-left')}Campaigns</a><div class="top"><h1>New campaign</h1></div><div class="grid c" data-busy><form class="card pad" data-form="campaign"><label class="f" for="title">What should people talk about?</label><input class="in3" id="title" name="title" maxlength="70" placeholder="My new single, “Run It Back”" required><label class="f" for="brief">What should they do in the video?</label><textarea id="brief" name="brief" maxlength="600" placeholder="Dance, sing along or just react to the chorus. 15 to 40 seconds." required></textarea><p class="hint">Videos are checked against this, so be clear.</p><div class="pair"><div><label class="f" for="host">Your name or brand</label><input class="in3" id="host" name="host" maxlength="40" required></div><div><label class="f" for="source">Link <span class="quiet">(optional)</span></label><input class="in3" id="source" name="source" type="url" placeholder="https://"></div></div>
      <div class="pair trio"><div><label class="f" for="total">Budget</label><div class="money"><input class="in3" id="total" name="total" type="number" min="5" max="500" step="1" value="20" required></div></div><div><label class="f" for="rate">Per 1,000 views</label><div class="money"><input class="in3" id="rate" name="rate" type="number" min="0.25" max="10" step="0.05" value="1.00" required></div></div><div><label class="f" for="spots">People</label><input class="in3" id="spots" name="spots" type="number" min="1" step="1" required></div></div><p class="hint spend"><span id="spend"></span> <button type="button" class="text" data-fund>Add money</button></p><button class="btn">Start campaign</button><p class="error" role="alert" hidden></p></form><div class="stick"><p class="quiet small" style="margin-bottom:8px">What people will see</p><div id="look"></div><div class="card" id="sum" style="margin-top:12px"></div></div></div>`,
    after() {
      const f = main.querySelector('form')
      if (!f) return
      let own = false
      if (me.user && !f.host.value) f.host.value = me.user.name
      const say = e => {
        if (e?.target === f.spots) own = f.spots.value !== ''
        if (e) f.querySelector('.error').hidden = true
        const short = (+f.total.value || 0) * 1e6 - canSpend()
        $('#spend').innerHTML =
          short > 0
            ? `You have <b class="num">${usd(canSpend())}</b>, so you need <b class="num">${usd(short)}</b> more.`
            : `You have <b class="num">${usd(canSpend())}</b> to spend${me.balance <= 0 && me.free ? ', all of it free test money' : ''}.`
        f.querySelector('.spend').classList.toggle('over', short > 0)
        const { fee, least } = me.pays,
          t = +f.total.value || 0,
          b = (t * 100) / (100 + fee),
          rate = +f.rate.value || 0,
          most = Math.max(1, Math.floor((b * 1e6) / least))
        f.spots.max = most
        if (!own) f.spots.value = most
        const n = Math.min(Math.max(1, Math.floor(+f.spots.value) || 1), most),
          each = b / n
        $('#look').innerHTML = tile(
          {
            host: f.host.value || 'Your name',
            title: f.title.value || 'Your title',
            source: f.source.value,
            rate: rate * 1e6,
            spots: n,
            spotsLeft: n
          },
          true
        )
        $('#sum').innerHTML =
          `<div class="line num" style="border:0"><span>Each person can earn</span><span>up to $${each.toFixed(2)}</span></div><div class="line num"><span>Views this buys</span><span>${rate ? num(Math.floor((b / rate) * 1000)) : 0}</span></div><div class="line num"><span>Our ${fee}% fee, only on what’s paid</span><span>$${(t - b).toFixed(2)}</span></div>`
      }
      f.addEventListener('input', say)
      say()
    }
  },
  // Signing in has the whole page to itself.
  signin: {
    bare: true,
    draw: () => `<div class="gate"><div class="door"><a class="word" href="#/start">${logo}</a><div class="form1"><h1>${joining ? 'Create your account' : 'Welcome back'}</h1><p class="quiet">${joining ? 'Keep your wallet and campaigns on every device.' : 'Sign in to open your wallet and campaigns.'}</p>
      <form data-form="${joining ? 'create' : 'enter'}">${joining ? '<label class="f" for="nm">Your name</label><input class="in3" id="nm" name="name" maxlength="40" autocomplete="name" required>' : ''}<label class="f" for="em">Email</label><input class="in3" id="em" name="email" type="email" autocomplete="username" required><label class="f" for="pw">Password</label><div class="to"><input class="in3" id="pw" name="password" type="password" minlength="${joining ? 8 : 1}" autocomplete="${joining ? 'new' : 'current'}-password" ${joining ? 'placeholder="At least 8 characters"' : ''} required><button type="button" class="fold" data-see aria-label="Show password">${icon('eye')}</button></div><button class="btn">${joining ? 'Create account' : 'Sign in'}</button><p class="error" role="alert" hidden></p></form>
      ${me.google ? `<p class="or"><span>or</span></p><a class="btn plain" href="/google?back=${encodeURIComponent(wasAt())}">${google}Continue with Google</a>` : ''}<p class="quiet small swap">${joining ? 'Already have an account?' : 'New here?'} <button data-swap>${joining ? 'Sign in' : 'Create an account'}</button></p>${!joining && me.google ? '<p class="quiet small swap">Forgot your password? Continue with Google using the same email, then set a new one in Settings.</p>' : ''}</div><p class="quiet small ends2"><a href="#/start">Look around first</a><a href="/privacy">Privacy policy</a></p></div><div class="side2" aria-hidden="true">${art('grevit reels', 90, 112, ['#92281f', '#a22d24', '#b2352b', '#c24237'])}${reels()}<p>Get paid while people watch</p></div></div>`,
    after() {
      const box = main.querySelector('.reels')
      if (box) play(box)
    }
  },
  settings: {
    draw: () => {
      const page = settingsPage()
      return `<div class="top"><h1>${settingsPages[page][0]}</h1></div>${settingsPages[page][2]()}`
    }
  },
  campaign: {
    live: 1500,
    load: id => 'campaign?id=' + encodeURIComponent(id),
    draw: k => {
      const wait = k.list.filter(c => c.status === 'pending' && !c.checking && k.mine),
        rest = k.list.filter(c => !wait.includes(c)),
        views = Math.floor((k.cap / k.rate) * 1000)
      const promise = `<p class="quiet small">You can earn up to</p><p class="big num" style="margin:2px 0 12px">${usd(k.cap)}</p>${seats(k)}<p class="quiet small num" style="margin:7px 0 14px">${k.spotsLeft ? `${spots(k.spotsLeft)} of ${num(k.spots)}` : 'Every spot is taken'}</p>`
      const join = k.mine
        ? `<div class="card pad wide"><h2>Budget</h2><p class="big num" style="margin-top:6px">${usd(k.left)}</p><p class="quiet small num" style="margin-bottom:12px">left of ${usd(k.budget)} for creators</p>${budget(k)}<div style="margin:12px 0">${key(k.paid, Math.max(0, k.budget - k.left - k.paid), 0, 'creators')}</div><p class="quiet small num" style="margin:0 0 14px">${spots(k.spotsLeft)} of ${num(k.spots)}, up to ${usd(k.share)} each</p>${k.open ? '<button class="btn plain" data-close>Close campaign</button>' : '<p class="hint">Closed. People who already have a spot can still use it.</p>'}<p class="error" role="alert" hidden></p></div>`
        : k.house
          ? `<div class="card pad wide">${promise}${k.open && k.spotsLeft ? '<div class="btns"><button class="btn" data-sample="honest">Try a good video</button><button class="btn plain" data-sample="fake">Try one with fake views</button></div>' : ''}<p class="hint">This is a sample. The views are made up and run fast, but the payments follow the real rules.</p><p class="error" role="alert" hidden></p></div>`
          : `<div class="card pad wide">${k.spot ? promise + `<a class="btn" href="${page(k.list.find(c => c.id === k.spot) ?? { status: 'held', id: k.spot })}">Open your video</a>` : !k.open ? 'This campaign is closed.' : promise + (k.spotsLeft ? `${needed() ? signIn('Sign in to take a spot') : '<button class="btn" data-join>Take a spot</button>'}<p class="hint">That’s about ${num(views)} views. The money is held for you for 24 hours while you make it.</p>` : '<a class="btn plain" href="#/explore">Find another campaign</a>')}<p class="error" role="alert" hidden></p></div>`
      return `<a class="back" href="#/${k.mine ? 'hosting' : 'explore'}">${icon('arrow-left')}Campaigns</a><div class="grid c"><div class="grid"><section class="card"><div class="cover hero">${cover(k, 120, 22)}${k.sample ? '<span class="tag">Sample</span>' : ''}</div><div class="pad"><p class="quiet small">${esc(k.host)}</p><h1 style="margin:2px 0 8px;overflow-wrap:anywhere">${esc(k.title)}</h1><p style="white-space:pre-line;max-width:44em;overflow-wrap:anywhere">${esc(k.brief)}</p>${k.source && !k.sample ? `<p style="margin-top:12px"><a class="btn plain" href="${esc(k.source)}" target="_blank" rel="noopener noreferrer nofollow">See what it’s about${icon('arrow-up-right')}</a></p>` : ''}</div><div class="facts num"><div><b>${usd(k.rate)}</b><span>per 1,000 views</span></div><div><b>${num(k.clips)}</b><span>${k.clips === 1 ? 'video' : 'videos'}</span></div><div><b>${num(k.views)}</b><span>views so far</span></div></div></section>
      ${wait.length ? block('Waiting for you', queue(wait) + '<p class="error pad" role="alert" hidden></p>') : ''}${rest.length ? block('Videos', clipRows(rest, k.mine)) : k.mine && !wait.length ? block('Videos', '<p class="quiet pad">No videos yet. Share this page so people can find it.</p>') : ''}${k.mine ? '' : steps()}</div><div class="first">${join}</div></div>`
    }
  },
  make: {
    side: 'clip',
    uncached: true,
    load: id => 'clip?id=' + encodeURIComponent(id),
    draw: c =>
      `<a class="back" href="#/campaign/${c.campaign}">${icon('arrow-left')}${esc(c.campaignTitle)}</a>${c.canPost ? '<div id="studio" data-busy></div>' : `<div class="make edit1"><section class="card pad"><h2 style="margin-bottom:10px">Post it on YouTube, then come back</h2>${paste(c)}</section><section class="card"><div class="pad"><p class="quiet small">${esc(c.host)} asked for</p><p class="wish">${esc(c.brief)}</p></div><div class="line num"><span>Held for you</span><span><b>${usd(c.cap)}</b></span></div><div class="pad"><button class="text" data-leave>Give up this spot</button></div></section></div>`}`,
    after(c) {
      if (c.status !== 'held') return go('#/clip/' + c.id)
      const box = $('#studio')
      if (box)
        closing = studio({
          biggest: me.filmMost,
          early: me.pays.now,
          box,
          clip: c,
          api,
          art,
          paste: words => paste(c, words),
          done: () => {
            kept.clear()
            go('#/clip/' + c.id)
            note('Your video is on YouTube')
          }
        })
    }
  },
  clip: {
    live: 600,
    load: id => 'clip?id=' + encodeURIComponent(id),
    draw: c => {
      const sample = c.kind !== 'youtube',
        who = c.mine ? 'you' : 'the creator',
        note =
          c.status === 'pending'
            ? 'Earning starts once the video is approved.'
            : c.status === 'declined'
              ? c.note || 'The host said this isn’t what they asked for.'
              : c.kind === 'fake' && c.status === 'finished'
                ? `Almost every view came from outside YouTube, so the locked money went back. These views would cost at least $2.18 to buy, and they earned ${usd(c.paid)}.`
                : c.status === 'finished'
                  ? 'The views checked out, so the locked money was released.'
                  : c.full && c.mine && !sample
                    ? 'You’ve earned everything that was held for you here. If the host adds more, new views will earn again.'
                    : sample
                      ? `Sample video. The views are made up${c.real ? ', the payments are real ones made with test money' : ' and no payments are being sent'}. The 3-day wait takes 22 seconds here.`
                      : c.nextRelease
                        ? `Next release: ${new Date(c.nextRelease).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.`
                        : 'The first cent lands after about 50 views.'
      const more =
        c.hosting && c.full && c.status === 'earning' && !c.ending && !sample
          ? `<section class="card pad row"><div><h2>People are still watching</h2><p class="quiet small">This video used up its part. Add money and it earns again from new views.</p></div><div class="btns">${[5, 10, 20].map(n => `<button class="btn plain" data-add="${n}">Add $${n}</button>`).join('')}</div><p class="error" role="alert" hidden></p></section>`
          : ''
      return `<a class="back" href="#/campaign/${c.campaign}">${icon('arrow-left')}${esc(c.campaignTitle)}</a><div class="top"><div class="named"><h1>${esc(c.title)}</h1>${c.status === 'pending' ? '' : tag(c)}</div><div class="btns">${c.video ? `<a class="btn plain" href="https://www.youtube.com/watch?v=${esc(c.video)}" target="_blank" rel="noopener noreferrer">${icon('play')}Watch</a>` : ''}${c.mine && c.video ? `<a class="btn" href="${editAt(c.video)}" target="_blank" rel="noopener noreferrer" title="Choose the Google account you posted with">${icon('pencil')}Edit on YouTube</a>` : ''}${c.canStop ? '<button class="btn plain" data-stop>Stop paying</button>' : ''}</div></div>${c.status === 'pending' ? waiting(c) : ''}<div class="grid a"><section class="card pad"><div class="sum"><div><p class="quiet small">${c.hosting && !c.mine ? `${esc(c.channel)} has earned` : 'Earned'}</p><p class="big num">${rolling('c' + c.id, c.paid + c.locked, true)}</p></div>${key(c.paid, c.locked, c.returned, who)}</div>${plot(c.history, 'money')}<p class="quiet small" style="margin-top:12px">${esc(note)}</p>${c.picture ? `<p class="quiet small" style="margin-top:4px">${esc(c.picture)}</p>` : ''}</section>${fill(c)}</div><div class="grid" style="margin-top:12px">${more}${block('Latest payments', feed(c.feed))}</div>`
    }
  }
}
let closing = null // how to stop what the video screen is doing when leaving it
// Changes only what is different, so hovers, focus, typing and movement carry on through live updates.
const same = e => e.id || e.getAttribute('href') || e.dataset.id || ''
function sync(a, b) {
  const from = [...a.childNodes],
    to = [...b.childNodes]
  to.forEach((y, i) => {
    const x = from[i]
    if (!x) a.append(y)
    else if (x.nodeName !== y.nodeName || (x.nodeType === 1 && same(x) !== same(y))) x.replaceWith(y)
    else if (x.nodeType === 3) {
      if (x.data !== y.data) x.data = y.data
    } else if (x.nodeType === 1 && !x.isEqualNode(y) && !('busy' in x.dataset) && !(x.classList.contains('error') && !x.hidden)) {
      for (const { name } of [...x.attributes]) if (!y.hasAttribute(name)) x.removeAttribute(name)
      for (const { name, value } of y.attributes) if (x.getAttribute(name) !== value) x.setAttribute(name, value)
      if (x.type === 'radio') x.checked = y.hasAttribute('checked')
      sync(x, y)
    }
  })
  from.slice(to.length).forEach(x => x.remove())
}
function patch(el, html) {
  const t = document.createElement('template')
  t.innerHTML = html
  sync(el, t.content)
}

// A plain circle with the person's initials.
const initials = name => {
  const w = name.trim().split(/\s+/)
  return (w.length > 1 ? [...w[0]][0] + [...w.at(-1)][0] : [...w[0]].slice(0, 2).join('')).toUpperCase()
}
// The person's own picture if there is one, or their initials.
const portrait = () =>
  me.user?.photo ? `<img src="/photo?v=${me.user.photo}" alt="">` : me.user ? esc(initials(me.user.name)) : icon('user')
const face = () => `<span class="face who2">${portrait()}</span>`
// ---- Settings. It has its own side panel. The pages use the same banner, number strip and cards as the rest of the app. ----
const opt = (mark, title, about, right = '') =>
  `<div class="opt"><span class="mark">${mark}</span><div><b>${title}</b><p class="quiet">${about}</p></div>${right}</div>`
const state = (on, yes, no) => `<span class="tag ${on ? 'on' : ''}">${on ? yes : no}</span>`
const settingsPages = {
  profile: [
    'Profile',
    'user',
    () => `<section class="purse cover">${art('you' + (me.user?.email ?? 'guest'), 176, 24)}<div class="id">${me.user ? `<button class="who3" data-photo aria-label="Change your picture" title="Change your picture">${portrait()}<i>${icon('camera')}</i></button>` : `<span class="who3">${portrait()}</span>`}<p><strong>${me.user ? esc(me.user.name) : 'Guest'}</strong><span>${me.user ? esc(me.user.email) : 'Saved in this browser only'}</span></p></div>${me.user ? '' : '<div class="btns"><a class="btn" href="#/signin">Sign in</a></div>'}</section>
    <div class="card stats num"><div><b>${usd(me.balance)}</b><span>In your wallet</span></div><div><b>${num(me.clipCount)}</b><span>Your videos</span></div><div><b>${num(me.hosting)}</b><span>Your campaigns</span></div><div><b>${num(me.waiting)}</b><span>Waiting for your review</span></div></div>
    ${
      me.user
        ? `<div class="grid b">${block('Your details', `<div class="opt pic">${face()}<div><b>Picture</b><p class="quiet">${me.user.photo ? 'Shown next to your name.' : 'Add a photo in place of your initials.'}</p></div>${me.user.photo ? '<button class="text" data-photo-off>Remove</button>' : ''}<button class="btn plain" data-photo>${me.user.photo ? 'Change' : 'Upload'}</button></div><form class="pad" data-form="name"><label class="f" for="me">Name</label><input class="in3" id="me" name="name" maxlength="40" value="${esc(me.user.name)}" autocomplete="name" required><p class="hint">Filled in for you when you host a campaign.</p><label class="f" for="mail">Email</label><input class="in3" id="mail" value="${esc(me.user.email)}" readonly><button class="btn">Save changes</button><p class="error" role="alert" hidden></p></form>`)}${block('Signing in', `${me.google || me.user.google ? opt(google, 'Google', 'One click, no password', state(me.user.google, 'Connected', 'Not connected')) : ''}${opt(icon('key-round'), 'Password', 'With your email', state(me.user.password, 'Added', 'Not added'))}`, '<a href="#/settings/security">Change</a>')}</div>`
        : `<section class="card">${opt(icon('lock'), 'Keep what you’ve made', 'Clearing this browser would delete your wallet, videos and campaigns. An account keeps them and opens them on any device.', signIn('Create an account'))}</section>`
    }`
  ],
  security: [
    'Security',
    'shield',
    () => `<div class="grid b"><div class="grid">${block('Ways to sign in', `${me.google || me.user.google ? opt(google, 'Google', me.user.google ? 'You can sign in with one click.' : 'Sign in with one click next time.', me.user.google ? state(true, 'Connected') : '<a class="btn plain" href="/google?back=settings/security&link=1">Connect</a>') : ''}<details class="more"><summary>${opt(icon('key-round'), 'Password', me.user.password ? `Works with ${esc(me.user.email)}.` : 'Add one to sign in with your email too.', `<span class="btn plain">${me.user.password ? 'Change' : 'Add password'}</span>`)}</summary><form data-form="password"><input type="hidden" name="username" autocomplete="username" value="${esc(me.user.email)}">${me.user.password ? '<label class="f" for="now">Current password</label><input class="in3" id="now" name="now" type="password" autocomplete="current-password" required>' : ''}<label class="f" for="next">New password</label><input class="in3" id="next" name="next" type="password" minlength="8" autocomplete="new-password" placeholder="At least 8 characters" required><button class="btn">Save password</button><p class="error" role="alert" hidden></p></form></details>`)}${block('This browser', opt(icon('monitor'), 'Signed in now', `As ${esc(me.user.email)}`, `<button class="btn plain" data-out>${icon('log-out')}Log out</button>`))}</div>
    ${block('How your account is protected', `<ul class="safe">${['Your password is stored scrambled. Nobody can read it, not even us.', 'After 8 wrong passwords, signing in pauses for 15 minutes.', 'We only take your name and email from Google.', 'For YouTube, we can only add videos. We can’t see your history or messages.'].map(t => `<li>${icon('shield-check')}<span>${t}</span></li>`).join('')}</ul>`)}</div>`
  ],
  appearance: [
    'Appearance',
    'palette',
    () => {
      const now = theme.get(),
        look = { light: ['light'], dark: ['dark'], device: ['light', 'dark'] },
        slim = document.documentElement.hasAttribute('data-slim')
      return `<div class="grid">${block(
        'Theme',
        `<fieldset class="looks pad" aria-label="Theme">${Object.entries(looks)
          .map(
            ([v, [l, i]]) =>
              `<label><input type="radio" name="theme" value="${v}" ${now === v ? 'checked' : ''}><span class="mini" aria-hidden="true">${look[v].map(t => `<span data-theme="${t}"><u><i></i><i></i><i></i></u><s><i></i><i></i><i></i></s></span>`).join('')}</span><span class="name">${icon(i)}${l}${v === 'device' ? '<small>Follows your device</small>' : ''}</span></label>`
          )
          .join('')}</fieldset>`
      )}<section class="card hide">${opt(
        icon('panel-left'),
        'Side panel',
        'Show the names, or only the icons.',
        seg('panel', slim ? 'slim' : 'open', [
          ['open', 'Names'],
          ['slim', 'Icons']
        ])
      )}</section></div>`
    }
  ],
  connections: [
    'Connections',
    'plug',
    () => {
      const one = (i, title, about, on, why, yes = 'Connected', no = 'Not connected') =>
        `<section class="card join2"><div><span class="mark">${icon(i)}</span>${state(on, yes, no)}</div><b>${title}</b><p class="quiet">${on ? about : why || about}</p></section>`
      return `<div class="grid two2">${one('zap', 'Fiber', `Sends the money while people watch. Running on the ${esc(me.network)}.`, me.real && me.online, me.real ? (me.live ? 'Paused for a moment. Payments continue by themselves.' : 'Not running. Start it with npm run fiber.') : 'Practice mode. No payments are sent.')}${one('eye', 'YouTube views', 'Counts the views that people are paid for.', me.youtube, esc(me.youtubeWhy ?? ''))}${one('upload', 'Posting to YouTube', 'Puts each video on the creator’s own channel.', me.canPost, 'People paste a link to their video instead.', 'On', 'Off')}${one('shield-check', 'Automatic check', 'Compares each video with what the host asked for.', me.checks, esc(me.checksWhy ?? '') || 'Hosts review every video themselves.', 'On', 'Off')}</div>`
    }
  ]
}
const settingsPage = () => {
  const id = location.hash.split('/')[2]
  return Object.hasOwn(settingsPages, id ?? '') && (id !== 'security' || me.user) ? id : 'profile'
}
// The page to go back to from Settings. Kept through a reload, since signing in with Google leaves the site and returns.
let left = null
try {
  left = sessionStorage.getItem('left')
} catch {}
const leave = h => {
  if (h !== left) {
    left = h
    try {
      sessionStorage.setItem('left', h)
    } catch {}
  }
}
function drawSide(name) {
  const inside = name === 'settings' || name === 'docs',
    was = side.dataset.mode
  side.dataset.mode = inside ? name : 'app'
  if (!inside && name !== 'signin') leave(location.hash || '#/' + name)
  if (was !== side.dataset.mode) side.querySelector('.find')?.remove() // the app and the docs each have their own search
  drawPanel(name, inside)
  if (was && was !== side.dataset.mode && !still.matches)
    for (const e of side.children)
      if (!e.matches('.who1, .brand'))
        e.animate(
          [
            { opacity: 0, transform: `translateX(${inside ? 10 : -10}px)` },
            { opacity: 1, transform: 'none' }
          ],
          { duration: 180, easing: 'cubic-bezier(.25,.8,.3,1)' }
        )
}
// The Grevit logo, squares and name drawn as one piece so their balance never changes. Size it by height only.
const logo = `<svg class="logo" viewBox="0 0 383 92" role="img" aria-label="Grevit"><path class="squares" d="M6 78h8v8h-8zM33 75h14v14h-14zM66 72h20v20h-20zM3 45h14v14h-14zM30 42h20v20h-20zM63 39h26v26h-26zM0 6h20v20h-20zM27 3h26v26h-26zM60 0h32v32h-32z"/><path d="M156.22 82.46Q146.69 82.46 139.36 77.9Q132.04 73.34 127.88 65.11Q123.71 56.88 123.71 45.95Q123.71 35.02 127.88 26.84Q132.04 18.66 139.56 14.1Q147.09 9.54 157.02 9.54Q168.05 9.54 176.08 15.05Q184.1 20.57 187.61 30.2L175.98 34.51Q173.67 28.29 168.8 24.83Q163.94 21.37 157.02 21.37Q150.6 21.37 145.88 24.38Q141.17 27.39 138.66 32.86Q136.15 38.33 136.15 45.95Q136.15 53.57 138.66 59.09Q141.17 64.61 145.88 67.62Q150.6 70.63 157.02 70.63Q160.23 70.63 163.69 69.67Q167.15 68.72 170.06 66.46Q172.97 64.21 174.77 60.14Q176.58 56.08 176.58 49.76V45.65L179.39 54.28H159.32V43.14H187.61V80.96H176.68L174.97 69.32L177.08 70.93Q175.17 74.84 172.07 77.4Q168.96 79.96 164.89 81.21Q160.83 82.46 156.22 82.46ZM196.14 80.96V31.5H208.08V44.95L206.17 45.15Q206.47 40.83 208.83 37.52Q211.19 34.21 214.6 32.36Q218.01 30.5 221.52 30.5Q223.93 30.5 226.19 31.15Q228.44 31.81 230.85 33.31L225.03 44.04Q223.93 43.34 222.22 42.89Q220.52 42.44 218.81 42.44Q216.81 42.44 214.85 43.19Q212.89 43.94 211.39 45.5Q209.88 47.05 208.98 49.56Q208.58 50.97 208.33 53.17Q208.08 55.38 208.08 59.49V80.96ZM254.42 81.96Q248.1 81.96 243.49 79.86Q238.88 77.75 235.97 74.19Q233.06 70.63 231.65 66.06Q230.25 61.5 230.25 56.48Q230.25 51.67 231.6 47.05Q232.96 42.44 235.77 38.73Q238.57 35.02 243.04 32.76Q247.5 30.5 253.62 30.5Q259.44 30.5 263.7 32.46Q267.97 34.41 270.78 37.87Q273.58 41.34 274.99 45.9Q276.39 50.46 276.39 55.58Q276.39 56.28 276.34 57.54Q276.29 58.79 276.09 60.19H242.09Q242.59 65.71 246.1 68.62Q249.61 71.53 255.03 71.53Q258.94 71.53 262.45 70.18Q265.96 68.82 268.77 66.21L274.99 74.24Q271.68 76.95 268.57 78.65Q265.46 80.36 262.1 81.16Q258.74 81.96 254.42 81.96ZM264.66 54.18Q264.86 53.37 264.96 52.57Q265.06 51.77 265.06 51.07Q265.06 48.96 264.31 47Q263.55 45.05 262.1 43.59Q260.64 42.14 258.59 41.34Q256.53 40.53 253.92 40.53Q250.11 40.53 247.55 42.09Q244.99 43.64 243.64 46.15Q242.29 48.66 241.99 51.37H268.67ZM297.46 80.96 277.2 31.5H290.34L302.27 65.41L314.51 31.5H327.35L307.29 80.96ZM331.77 80.96V31.5H343.6V80.96ZM331.37 23.68V11.04H344.21V23.68ZM371.19 81.96Q367.28 81.96 363.92 80.46Q360.56 78.95 358.6 75.59Q356.65 72.23 356.65 66.72V19.77L368.68 13.25V63.4Q368.68 67.72 369.89 69.93Q371.09 72.13 374.4 72.13Q375.4 72.13 376.71 71.93Q378.01 71.73 379.52 71.33V80.46Q377.51 81.26 375.4 81.61Q373.3 81.96 371.19 81.96ZM347.42 40.83V31.5H379.52V40.83Z"/></svg>`
const brand = () =>
  `<div class="brand"><a class="word" href="#/start">${logo}</a><button class="fold" data-fold aria-label="Fold or open the sidebar" title="Fold or open the sidebar">${icon('panel-left')}</button></div>`
const account = () =>
  `<div class="who1"><button class="nav" data-menu aria-haspopup="true" popovertarget="menu" title="${me.user ? esc(me.user.name) : 'Menu'}">${face()}<span>${me.user ? esc(me.user.name) : 'Guest'}</span>${icon('chevron-down')}</button></div>`
function drawPanel(name, inside) {
  if (name === 'docs') {
    const at = docAt()[2],
      same = side.dataset.at === (at ?? '')
    side.dataset.at = at ?? ''
    if (!same) side.removeAttribute('data-open')
    patch(
      side,
      `${brand()}<div class="two1"><a class="btn leave" href="${left ?? (role === 'host' ? '#/host' : '#/home')}" title="Back to app">${icon('arrow-left')}<span>Back to app</span></a><button class="btn plain" data-pages aria-expanded="${side.hasAttribute('data-open')}">${icon('menu')}<span>All pages</span></button></div>${docFind()}<nav aria-label="Docs"><a class="nav" href="#/docs" ${at ? '' : 'aria-current="page"'} title="Docs home">${icon('house')}<span>Docs home</span></a>${docs.side(at)}</nav>${account()}`
    )
    if (!same) side.querySelector('nav [aria-current]')?.scrollIntoView({ block: 'nearest' })
    return
  }
  if (inside) {
    const at = settingsPage(),
      n = id =>
        `<a class="nav" href="#/settings/${id}" ${id === at ? 'aria-current="page"' : ''} title="${settingsPages[id][0]}">${icon(settingsPages[id][1])}<span>${settingsPages[id][0]}</span></a>`
    return patch(
      side,
      `${brand()}<a class="btn leave" href="${left ?? (role === 'host' ? '#/host' : '#/home')}" title="Back to app">${icon('arrow-left')}<span>Back to app</span></a><nav aria-label="Settings"><p class="sect">Account</p>${n('profile')}${me.user ? n('security') : ''}<p class="sect">App</p>${n('appearance')}${n('connections')}</nav>${account()}`
    )
  }
  const n = (hash, i, label, extra = '', cls = '') =>
      `<a class="nav ${cls}" href="#/${hash}" ${hash === name ? 'aria-current="page"' : ''} title="${label}">${icon(i)}<span>${label}</span>${extra}</a>`,
    count = c => (c ? `<em class="num">${c}</em>` : '<em></em>')
  patch(
    side,
    `${brand()}<div class="sides ${role === 'host' ? 'host' : ''}"><a href="#/home" data-side="clip" ${role === 'clip' ? 'aria-current="true"' : ''} title="Switch between Create and Host">${icon('arrow-left-right')}<span>Create</span></a><a href="#/host" data-side="host" ${role === 'host' ? 'aria-current="true"' : ''} title="Switch between Create and Host">${icon('arrow-left-right')}<span>Host</span></a></div>${role === 'host' ? link('new', icon('plus') + '<span>New campaign</span>', 'plain') : finder()}<nav aria-label="Main">${role === 'host' ? n('host', 'layout-dashboard', 'Overview') + n('hosting', 'megaphone', 'Campaigns', count(me.hosting)) + n('review', 'inbox', 'Review', me.waiting ? `<em class="hot num">${me.waiting}</em>` : '') + n('wallet', 'wallet', 'Wallet', `<em class="num">${usd(canSpend())}</em>`) : n('home', 'house', 'Home') + n('explore', 'compass', 'Campaigns') + n('clips', 'clapperboard', 'Your videos', count(me.clipCount)) + n('wallet', 'wallet', 'Wallet', `<em class="num">${usd(me.balance)}</em>`)}</nav>${account()}`
  )
}
// The account menu at the bottom of the sidebar. The browser closes it on a click outside or on Escape.
const menu = $('#menu'),
  setTheme = v => {
    const go = () => {
      theme.set(v)
      if (menu.matches(':popover-open')) drawMenu()
      if (main.dataset.name === 'settings') show()
    }
    document.startViewTransition && !still.matches ? document.startViewTransition(go) : go()
  }
const looks = { light: ['Light', 'sun'], dark: ['Dark', 'moon'], device: ['System', 'monitor'] }
let themes = false // is the Theme list open?
function drawMenu() {
  const now = theme.get()
  patch(
    menu,
    `${me.user ? `<p class="mail">${esc(me.user.email)}</p>` : ''}<a class="item" href="#/settings">${icon('settings')}<span>Settings</span></a><div class="has"><button class="item" data-themes aria-expanded="${themes}">${icon('palette')}<span>Theme</span><em>${looks[now][0]}</em>${icon('chevron-right')}</button><div class="fly" ${themes ? '' : 'hidden'}>${Object.entries(
      looks
    )
      .map(([v, [l, i]]) => `<button class="item" data-look="${v}" aria-pressed="${now === v}">${icon(i)}<span>${l}</span></button>`)
      .join(
        ''
      )}</div></div><a class="item" href="#/docs">${icon('book-open')}<span>Docs</span></a><hr>${me.user ? `<button class="item" data-out>${icon('log-out')}<span>Log out</span></button>` : `<a class="item" href="#/signin">${icon('log-in')}<span>Sign in</span></a>`}`
  )
}
const openThemes = on => {
  if (on !== themes) {
    themes = on
    drawMenu()
  }
}
menu.addEventListener('beforetoggle', e => {
  if (e.newState === 'open') {
    themes = false
    drawMenu()
  }
})
menu.addEventListener('click', e => {
  const look = e.target.closest('[data-look]')
  if (look) setTheme(look.dataset.look)
  else if (e.target.closest('[data-themes]')) openThemes(innerWidth > 760 && e.pointerType === 'mouse' ? true : !themes)
  else if (e.target.closest('a')) menu.hidePopover()
})
menu.addEventListener('pointerover', e => {
  if (e.pointerType === 'mouse' && innerWidth > 760 && e.target.closest('.item, .mail')) openThemes(!!e.target.closest('.has'))
})
// Pages open at once with what was last seen, then catch up with the server.
const kept = new Map(),
  get = async path => {
    const d = await api(path)
    kept.set(path, d)
    return d
  }
async function show(fresh) {
  const mine = ++visit
  clearTimeout(timer)
  if (fresh) {
    closing?.()
    closing = null
  }
  let [name, id] = location.hash.replace(/^#\/?/, '').split('/')
  if (!Object.hasOwn(screens, name)) name = remember() ? (role === 'host' ? 'host' : 'home') : 'start'
  if (name !== 'explore' && query) {
    query = ''
    for (const i of document.querySelectorAll('.find input')) i.value = ''
  }
  if (name === 'docs') {
    docs ??= (await import('/docs.js')).makeDocs({ logo, art, note, pays: () => me.pays })
    if (mine !== visit) return
    if (fresh && docs.query) {
      docs.query = ''
      for (const i of document.querySelectorAll('.find input')) i.value = ''
    }
  } else document.title = 'Grevit'
  const s = screens[name],
    path = s.load?.(id)
  let drawn = !fresh && main.dataset.name === name
  const paint = d => {
    if (d && 'balance' in d) me = d
    if (name === 'campaign') {
      role = d.mine ? 'host' : 'clip'
      main.dataset.id = d.id
    } else if (name === 'clip') role = d.hosting && !d.mine ? 'host' : 'clip'
    else if (s.side) {
      role = s.side
      remember(role)
    }
    document.body.classList.toggle('bare', !!s.bare)
    drawSide(name)
    const html = `${me.problem ? `<p class="warn" role="status">${esc(me.problem)}</p>` : ''}${s.draw(d)}`
    if (drawn) patch(main, `<div class="in">${html}</div>`)
    else {
      main.innerHTML = `<div class="in new">${html}</div>`
      main.dataset.name = name
      drawn = true
      s.after?.(d)
      if (fresh) {
        scrollTo(0, back ? (places.get(location.hash) ?? 0) : 0)
        if (!document.activeElement?.closest('.find')) main.focus({ preventScroll: true })
      }
    }
    spin()
    hover()
    news(name, d)
  }
  const fail = e => {
    if (mine === visit) {
      main.innerHTML = `<div class="in"><div class="card empty" style="padding-top:30px"><b>That didn’t load</b>${esc(e.message)}<div class="btns"><a class="btn" href="#/start">Go to the start</a></div></div></div>`
      main.dataset.name = ''
    }
  }
  const turn = async () => {
    const [d, i] = await Promise.all([path ? get(path) : null, path && !path.includes('?') ? null : get('me')])
    if (mine !== visit) return
    if (i) me = i
    if (name === 'clip' && d.status === 'finished') {
      const last = await get('me')
      if (mine !== visit) return
      me = last
    } // the last look, so the wallet has the last payment in it
    if (path || !drawn || fresh) paint(d)
    if (s.live && !(name === 'clip' && d.status === 'finished'))
      timer = setTimeout(
        () =>
          document.hidden ||
          turn().catch(() => {
            if (mine === visit) timer = setTimeout(() => turn().catch(fail), 2500)
          }),
        s.live
      )
  }
  if (me && !s.uncached && (!path || kept.has(path))) paint(path ? kept.get(path) : null)
  await turn().catch(fail)
}
// Nothing is asked for while the page is out of sight. It catches up the moment someone looks again.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && screens[main.dataset.name]?.live) show()
})
// Tells people what changed while they were looking at something else.
const seen = new Map()
let queue0 = null
function news(name, d) {
  const who = me.user?.email ?? ''
  if (queue0?.who === who && me.waiting > queue0.n && !['host', 'review', 'campaign'].includes(name))
    note('A new video is waiting for your approval', { to: '#/review', label: 'Review' })
  queue0 = { who, n: me.waiting }
  if (name === 'clip' && d.mine) {
    const was = seen.get(d.id)
    seen.set(d.id, d.status)
    if (was === 'pending' && d.status === 'earning') note('Your video was approved. It’s earning now.')
    if (was === 'pending' && d.status === 'declined') note('Your video wasn’t accepted', { bad: true })
  }
}
// Signing in with Google leaves the site and comes back, so say how it went on the way in.
// Buttons that leave for Google keep turning until the next page opens.
addEventListener('click', e => {
  const a = e.target.closest?.('a.btn[href^="/"]')
  if (a && !e.ctrlKey && !e.metaKey && !e.shiftKey) a.dataset.busy = ''
})
addEventListener('pageshow', e => {
  if (e.persisted) for (const a of document.querySelectorAll('a.btn[data-busy]')) delete a.dataset.busy
})
addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="/google"]')
  if (a) noteLater(a.href.includes('link=1') ? 'google:link' : 'google:in')
})
function arrived() {
  const t = noteWaiting()
  if (!t) return
  if (t === 'google:in') {
    if (me?.user) note(`Welcome, ${me.user.name}`)
  } else if (t === 'google:link')
    note(me?.user?.google ? 'Google connected' : 'Google wasn’t connected. That account may already be used here.', {
      bad: !me?.user?.google
    })
  else note(t)
}
// Remember how far down each page was, for going back.
const places = new Map()
let back = true
// After someone changes their own details: ask who they are again, then draw the page with it.
const redraw = async () => {
  me = await api('me')
  await show()
}
addEventListener('scroll', () => places.set(location.hash, scrollY), { passive: true })
history.scrollRestoration = 'manual'
async function act(button, work) {
  const at = location.hash
  if (button) {
    button.disabled = true
    button.dataset.busy = ''
  }
  const err = () => button?.closest('form,.card')?.querySelector('.error')
  try {
    await work()
  } catch (e) {
    const el = err()
    if (el) {
      el.textContent = e.message
      el.hidden = false
    } else note(e.message, { bad: true })
  } finally {
    if (button && location.hash === at) {
      button.disabled = false
      delete button.dataset.busy
    }
  } // on the way to another page it keeps turning
}
// YouTube only opens a video for the account that posted it, so Google asks which account to use first.
const editAt = video =>
  'https://accounts.google.com/AccountChooser?' +
  esc(new URLSearchParams({ service: 'youtube', continue: `https://studio.youtube.com/video/${video}/edit` }).toString())
const spotId = () => location.hash.split('/')[2]
document.addEventListener('click', e => {
  if (e.target.closest('a[href^="#"]')) back = false
  const s = e.target.closest('[data-side]')
  if (s) {
    // folded, the switch is one button that goes to the other side
    if (s.closest('.sides') && document.documentElement.hasAttribute('data-slim') && innerWidth > 760) {
      e.preventDefault()
      role = role === 'host' ? 'clip' : 'host'
      remember(role)
      return go(role === 'host' ? '#/host' : '#/home')
    }
    role = s.dataset.side
    remember(role)
  }
  const b = e.target.closest('button'),
    row = e.target.closest('tr[data-go]')
  if (!b && row && !e.target.closest('a')) return go(row.dataset.go)
  if (b && 'see' in b.dataset) {
    const p = $('#pw'),
      on = p.type === 'password'
    p.type = on ? 'text' : 'password'
    b.innerHTML = icon(on ? 'eye-off' : 'eye')
    return p.focus()
  }
  if (b && 'fund' in b.dataset) return openFund()
  if (!b || b.form) return
  const d = b.dataset
  // Anything that can't be undone asks first. `sure` runs the work only after a yes.
  const sure = async (question, work) => {
    if (await ask(question)) act(b, work)
  }
  const decide = yes => async () => {
    await api('decide', { id: d.yes ?? d.no, yes })
    await show()
    note(yes ? 'Video approved. It’s earning now.' : 'Video declined')
  }
  if (d.yes) act(b, decide(true))
  if (d.no)
    sure(
      {
        title: 'Decline this video?',
        text: 'It won’t earn anything, and its spot opens up for someone else. You can’t undo this.',
        yes: 'Decline'
      },
      decide(false)
    )
  if ('swap' in d) {
    joining = !joining
    show(true)
  }
  if ('out' in d) {
    if (menu.matches(':popover-open')) menu.hidePopover()
    sure(
      {
        title: 'Log out of Grevit?',
        text: 'Your wallet, videos and campaigns stay in your account. Sign in again any time to get back to them.',
        yes: 'Log out'
      },
      async () => {
        const r = await fetch('/signout', { method: 'POST' }).catch(() => null)
        if (!r?.ok) throw Error('That didn’t go through. Try again.')
        noteLater('You’re logged out')
        location.href = '/'
      }
    )
  }
  if ('join' in d) act(b, async () => go('#/make/' + (await api('join', { campaign: main.dataset.id })).id))
  if ('leave' in d)
    sure(
      {
        title: 'Give up this spot?',
        text: 'Someone else can take it, and the money held for you goes back to the campaign.',
        yes: 'Give up spot'
      },
      async () => {
        await api('leave', { id: spotId() })
        kept.clear()
        go('#/explore')
        note('You gave up the spot')
      }
    )
  if ('stop' in d)
    sure(
      {
        title: 'Stop paying for this video?',
        text: 'It keeps what it has earned so far. New views won’t earn anything.',
        yes: 'Stop paying'
      },
      async () => {
        await api('stop', { id: spotId() })
        await show()
        note('You stopped paying for this video')
      }
    )
  if (d.add && +d.add * 1e6 > canSpend()) return openFund()
  if (d.add)
    act(b, async () => {
      await api('add-money', { id: spotId(), total: +d.add })
      await show()
      note('Money added to the campaign')
    })
  if (d.sample) act(b, async () => go('#/clip/' + (await api('sample-clip', { campaign: main.dataset.id, kind: d.sample })).id))
  if ('photo' in d)
    choosePhoto(async () => {
      await redraw()
      note('Picture saved')
    })
  if ('photoOff' in d)
    act(b, async () => {
      await api('photo-off', {})
      await redraw()
      note('Picture removed')
    })
  if ('withdraw' in d) openSheet()
  if ('hide' in d) {
    hidden = !hidden
    try {
      localStorage.setItem('hide', hidden ? '1' : '0')
    } catch {}
    show()
  }
  if ('fold' in d) {
    sidebar.toggle()
    gripSays()
    if (main.dataset.name === 'settings') show()
  }
  if ('sampleHost' in d)
    act(b, async () => {
      await api('sample-campaign', {})
      if (location.hash === '#/host') await show()
      else go('#/host')
    })
  if ('close' in d)
    sure(
      {
        title: 'Close this campaign?',
        text: 'Nobody new can join. Videos that are already in keep earning. Money nobody can earn anymore goes back to your wallet.',
        yes: 'Close campaign'
      },
      async () => {
        const { back } = await api('close', { id: main.dataset.id })
        await show()
        note(back ? `Campaign closed. ${usd(back)} is back in your wallet` : 'Campaign closed')
      }
    )
})
main.addEventListener('change', e => {
  if (e.target.name === 'theme') setTheme(e.target.value)
  if (e.target.name === 'panel') {
    sidebar.toggle()
    gripSays()
  }
  if (e.target.name === 'sort' || e.target.name === 'only') {
    const name = e.target.name
    name === 'sort' ? (sort = e.target.value) : (only = e.target.value)
    show()
  }
})
// Text boxes grow with what is typed. Browsers that can't do it from CSS get it here.
const grow = t => {
  if (!CSS.supports('field-sizing', 'content')) {
    t.style.height = 'auto'
    t.style.height = t.scrollHeight + 2 + 'px'
  }
}
main.addEventListener('input', e => {
  if (e.target.matches('textarea')) grow(e.target)
})
// ---- searching campaigns. Typing opens the Campaigns page and narrows it down. ----
let looking
const look = text => {
  query = text.trimStart()
  for (const i of document.querySelectorAll('.find input')) if (i.value !== text) i.value = text
  clearTimeout(looking)
  looking = setTimeout(() => (location.hash === '#/explore' ? show() : query && go('#/explore')), 90)
}
// The docs are searched the same way, on their own page.
let lookingDocs
const lookDocs = text => {
  docs.query = text.trimStart()
  for (const i of document.querySelectorAll('.find input')) if (i.value !== text) i.value = text
  clearTimeout(lookingDocs)
  lookingDocs = setTimeout(async () => {
    const had = document.activeElement?.closest('.dhome')
    await show()
    scrollTo(0, 0)
    docs.after(main)
    if (had) side.querySelector('.find input').focus()
  }, 70)
}
document.addEventListener('keydown', e => {
  if (!side.matches('[data-mode=docs]')) return
  const typing = e.target.matches?.('input, textarea')
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
    e.preventDefault()
    const i = side.querySelector('.find input')
    i.focus()
    i.select()
  }
  if (e.key === 'Escape' && typing && docs.query) {
    e.preventDefault()
    lookDocs('')
  }
})
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pages]')
  if (b) b.setAttribute('aria-expanded', side.toggleAttribute('data-open'))
})
document.addEventListener('input', e => {
  const f = e.target.closest('.find')
  if (f) 'docs' in f.dataset ? lookDocs(e.target.value) : look(e.target.value)
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && e.target.closest?.('.find') && query) {
    e.preventDefault()
    look('')
  }
})
document.addEventListener(
  'submit',
  e => {
    if (e.target.matches('[data-docs]')) {
      e.preventDefault()
      e.stopPropagation()
      main.querySelector('.dhits a')?.click()
    } else if (e.target.matches('.find')) {
      e.preventDefault()
      e.stopPropagation()
      if (location.hash !== '#/explore') go('#/explore')
      if (innerWidth <= 760) document.activeElement.blur()
    }
  },
  true
)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-clear]')
  if (b?.closest('[data-docs]')) {
    lookDocs('')
    return b.closest('.find').querySelector('input').focus()
  }
  if (b) {
    look('')
    b.closest('.find')?.querySelector('input').focus()
  }
})
document.addEventListener('focusin', e => {
  if (e.target.closest('aside .find') && document.documentElement.hasAttribute('data-slim') && innerWidth > 760) sidebar.toggle()
}) // folded, the search icon opens the sidebar

connect({
  get me() {
    return me
  },
  async again() {
    me = await api('me')
  },
  api,
  go,
  show,
  drawSide,
  needed,
  canSpend
})
main.addEventListener('submit', e => {
  e.preventDefault()
  const f = e.target,
    data = Object.fromEntries(new FormData(f)),
    kind = f.dataset.form
  act(f.querySelector('.btn'), async () => {
    if (kind === 'campaign' && +data.total * 1e6 > canSpend()) return openFund()
    if (kind === 'campaign') {
      go('#/campaign/' + (await api('campaign', data)).id)
      note('Your campaign is live')
    }
    if (kind === 'create' || kind === 'enter') {
      await api(kind, data)
      kept.clear()
      me = await api('me')
      go('#/' + wasAt())
      note(kind === 'create' ? `Welcome to Grevit, ${me.user.name}` : `Welcome back, ${me.user.name}`)
    }
    if (kind === 'password') {
      await api('password', data)
      me = await api('me')
      await show(true)
      note('Password saved')
    }
    if (kind === 'name') {
      await api('name', data)
      await redraw()
      note('Changes saved')
    }
    if (kind === 'link') {
      await api('link', { ...data, id: spotId() })
      kept.clear()
      go('#/clip/' + spotId())
      note('Video added')
    }
  })
})

// ---- drag the sidebar's edge. Arrow keys work too, and a double click puts it back. ----
const grip = $('#grip'),
  gripSays = () => grip.setAttribute('aria-valuenow', sidebar.width),
  body = document.body.classList
let pull = null,
  settle
const drag = () => {
  const x = pull
  pull = null
  if (x !== null && sidebar.set(x, false)) {
    body.add('snap')
    clearTimeout(settle)
    settle = setTimeout(() => body.remove('snap'), 240)
  }
}
grip.addEventListener('pointerdown', e => {
  grip.setPointerCapture(e.pointerId)
  body.add('dragging')
  e.preventDefault()
})
grip.addEventListener('pointermove', e => {
  if (body.contains('dragging')) {
    if (pull === null) requestAnimationFrame(drag)
    pull = e.clientX
  }
})
for (const type of ['pointerup', 'pointercancel'])
  grip.addEventListener(type, () => {
    drag()
    body.remove('dragging')
    sidebar.set(sidebar.width)
    gripSays()
  })
grip.addEventListener('dblclick', () => {
  sidebar.set(sidebar.usual)
  gripSays()
})
grip.addEventListener('keydown', e => {
  const step = { ArrowLeft: -16, ArrowRight: 16 }[e.key],
    w = sidebar.width
  if (step) {
    sidebar.set(w === sidebar.slim && step > 0 ? sidebar.least : w === sidebar.least && step < 0 ? 0 : w + step)
    gripSays()
  }
  if (e.key === 'Enter') {
    sidebar.toggle()
    gripSays()
  }
})
gripSays()
addEventListener('hashchange', e => {
  const from = e.oldURL.split('#/')[1] ?? ''
  if (location.hash === '#/signin' && from !== 'signin')
    try {
      sessionStorage.setItem('back', from)
      joining = false
    } catch {}
  show(true).then(() => {
    back = true
  })
})
show().then(() => {
  arrived()
  for (const p of ['clipper', 'host', 'wallet']) if (!kept.has(p)) get(p).catch(() => {})
})
