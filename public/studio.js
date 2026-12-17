// The one screen where a video is added: drop it in, fill in what YouTube asks for, post it.
// It keeps its own state, because a half-sent video must survive everything else on the page.
import { esc, icon, num, usd } from '/kit.js'
const LONGEST = 15 * 60
const KINDS = [
  [22, 'People and blogs'],
  [24, 'Entertainment'],
  [10, 'Music'],
  [23, 'Comedy'],
  [26, 'Howto and style'],
  [20, 'Gaming'],
  [17, 'Sports'],
  [28, 'Science and technology'],
  [27, 'Education'],
  [19, 'Travel and events'],
  [25, 'News and politics'],
  [1, 'Film and animation'],
  [2, 'Autos and vehicles'],
  [15, 'Pets and animals']
]

export function studio({ biggest, early, box, clip, api, art, paste, done }) {
  let film = null,
    stills = [],
    still = null,
    asking,
    sending = null,
    gone = false,
    locked = false
  const about = { title: clip.campaignTitle.slice(0, 100), description: '', tags: '', category: 22, kids: false, ...clip.film?.about }
  const touch = matchMedia('(pointer: coarse)').matches,
    $ = s => box.querySelector(s),
    name = clip.host + clip.campaignTitle
  const says = text => {
    const e = $('#oops')
    if (e) {
      e.textContent = text ?? ''
      e.hidden = !text
    }
  }
  const forget = () => {
    if (film) URL.revokeObjectURL(film.url)
    for (const s of stills) URL.revokeObjectURL(s.url)
    film = null
    stills = []
    still = null
  }
  const request = `<section class="card ask1"><div class="pad"><p class="quiet small">${esc(clip.host)} asked for</p><p class="wish">${esc(clip.brief)}</p></div><div class="line num"><span>Held for you</span><span><b>${usd(clip.cap)}</b></span></div><div class="line num"><span>Post before</span><span>${new Date(clip.heldUntil).toLocaleString([], { weekday: 'long', hour: 'numeric', minute: '2-digit' })}</span></div></section>`

  // ---- 1. add a video ----
  const most = Math.ceil((clip.cap / clip.rate) * 1000)
  function choose(problem) {
    forget()
    locked = false
    box.innerHTML = `<div class="make pick1">${request}
      <section class="drop"><div class="wall" aria-hidden="true">${art(name, 96, 56)}</div><div class="inner"><div class="shapes" aria-hidden="true"><span class="tall">${art(name, 18, 32)}</span><span class="wide">${art(name + 'wide', 48, 27)}</span><i>${icon('upload')}</i></div><h2>${touch ? 'Add your video' : 'Drop your video here'}</h2><p class="quiet">Upright or sideways, up to 15 minutes</p><div class="btns"><button class="btn" data-pick>Choose a video</button>${touch ? `<button class="btn plain" data-film>${icon('video')}Film one</button>` : ''}</div><p class="error" id="oops" role="alert" hidden></p></div></section>
      <div class="grid side1"><section class="card pad"><label class="f" for="views" style="margin:0">What your views pay</label><p class="big num" id="pay"></p><p class="quiet small num" id="per"></p><input type="range" id="views" min="0" max="${most}" step="any" value="${Math.round(most * 0.6)}"><div class="bar" id="parts"><i class="solid"></i><i class="stripe"></i></div><div class="key num" id="split"></div></section><details class="card"><summary>Already posted it? Paste the link</summary><div class="pad">${paste()}</div></details><p><button class="text" data-leave>Give up this spot</button></p></div><input type="file" id="file" accept="video/*" hidden></div>`
    says(problem)
    slide()
  }
  function slide() {
    const r = $('#views'),
      end = +r.value > most * 0.995,
      n = end ? most : Math.round(r.value / 10) * 10,
      sum = end ? clip.cap : Math.min((n * clip.rate) / 1000, clip.cap),
      now = sum * Math.min(1, early / clip.rate)
    r.style.setProperty('--at', n / r.max)
    $('#pay').textContent = usd(sum)
    $('#per').textContent = `for ${num(n)} views`
    $('#parts').children[0].style.width = sum ? (now / sum) * 100 + '%' : 0
    $('#parts').children[1].style.width = sum ? (1 - now / sum) * 100 + '%' : 0
    $('#split').innerHTML =
      `<div><i class="solid"></i><span><b>${usd(now)}</b> right away</span></div><div><i class="stripe"></i><span><b>${usd(sum - now)}</b> after 3 days</span></div>`
  }

  // ---- 2. what YouTube needs to know, with a look at the result beside it ----
  async function pick(file) {
    if (!file || locked) return
    if (file.size > biggest)
      return says(`That video is too big. Keep it under ${biggest >= 1024 ** 3 ? '1 GB' : Math.round(biggest / 1024 ** 2) + ' MB'}.`)
    if (!/^video\/(mp4|quicktime|webm|3gpp)$/.test(file.type)) return says('Use an MP4, MOV or WebM video.')
    const url = URL.createObjectURL(file),
      v = Object.assign(document.createElement('video'), { preload: 'auto', muted: true, playsInline: true, src: url })
    const ok = await new Promise(r => {
      v.onloadeddata = () => r(true)
      v.onerror = () => r(false)
      setTimeout(() => r(v.readyState > 1), 8000)
    })
    if (gone) return URL.revokeObjectURL(url)
    if (ok && Number.isFinite(v.duration) && v.duration > LONGEST) {
      URL.revokeObjectURL(url)
      return says('That video is longer than 15 minutes.')
    }
    if ($('form.about')) read()
    forget()
    film = { blob: file, url, wide: ok && v.videoWidth > v.videoHeight, seen: ok }
    edit()
    if (ok) grab(v)
  }
  // Five stills from the video, to choose a thumbnail from.
  async function grab(v) {
    const mine = film,
      scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)),
      c = Object.assign(document.createElement('canvas'), { width: v.videoWidth * scale, height: v.videoHeight * scale }),
      end = Number.isFinite(v.duration) ? v.duration : 0
    for (const at of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      if (end) {
        await new Promise(r => {
          v.onseeked = r
          v.currentTime = end * at
          setTimeout(r, 4000)
        })
      }
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9))
      if (gone || film !== mine) return
      if (blob) {
        stills.push({ blob, url: URL.createObjectURL(blob) })
        strip()
      }
      if (!end) break
    }
    v.removeAttribute('src')
    v.load()
  }
  // Any picture becomes a JPEG that YouTube accepts (under 2 MB).
  async function ownPicture(file) {
    try {
      const b = await createImageBitmap(file),
        s = Math.min(1, 1920 / Math.max(b.width, b.height)),
        c = Object.assign(document.createElement('canvas'), { width: b.width * s, height: b.height * s })
      c.getContext('2d').drawImage(b, 0, 0, c.width, c.height)
      let blob
      for (const q of [0.92, 0.8, 0.6]) {
        blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q))
        if (blob.size < 2e6) break
      }
      const own = { blob, url: URL.createObjectURL(blob), own: true }
      stills = [...stills.filter(x => !x.own), own]
      still = own
      strip()
    } catch {
      says('That picture couldn’t be opened. Use a JPG or PNG.')
    }
  }
  function strip() {
    const s = $('#stills')
    if (!s) return
    s.innerHTML = `<button type="button" data-still="-1" aria-pressed="${!still}"><span>Let YouTube<br>choose</span></button>${stills.map((x, i) => `<button type="button" data-still="${i}" aria-pressed="${still === x}" aria-label="${x.own ? 'Your picture' : 'Still ' + (i + 1)}"><img alt="" src="${x.url}"></button>`).join('')}${stills.some(x => x.own) ? '' : `<button type="button" data-own aria-label="Use your own picture">${icon('plus')}<span>Your own</span></button>`}`
    const over = $('#still')
    if (over) {
      over.hidden = !still
      if (still) over.firstChild.src = still.url
    }
  }
  function edit() {
    const lines = [clip.source, `Paid promotion for ${clip.host}.`, clip.code].filter(Boolean)
    box.innerHTML = `<div class="make edit1"><form class="card pad about"><fieldset><label class="f" for="name">Title <span class="quiet num" id="left"></span></label><input class="in3" id="name" maxlength="100" value="${esc(about.title)}" required>
      <label class="f" for="words">Description</label><textarea id="words" class="tall3" maxlength="4000" placeholder="Say what it’s about. Hashtags work here too.">${esc(about.description)}</textarea><p class="hint">Added at the end for you: ${lines.map(l => `<span class="added">${esc(l)}</span>`).join(' ')}</p>
      <p class="f label">Thumbnail</p><div id="stills" class="stills ${film?.wide ? 'wide' : ''}"></div>
      <details class="opts" ${about.tags || about.kids || about.category !== 22 ? 'open' : ''}><summary>More options</summary><label class="f" for="tags">Tags</label><input class="in3" id="tags" maxlength="480" placeholder="music, dance, new song" value="${esc(about.tags)}"><label class="f" for="cat">Category</label><select class="in3" id="cat">${KINDS.map(([v, l]) => `<option value="${v}" ${v === about.category ? 'selected' : ''}>${l}</option>`).join('')}</select><label class="check"><input type="checkbox" id="kids" ${about.kids ? 'checked' : ''}><span>This video is made for kids</span></label></details></fieldset></form>
      <div class="view1"><div class="frame ${film?.wide ? 'wide' : ''}">${film ? `<video src="${film.url}" controls playsinline loop></video><button type="button" id="still" hidden aria-label="Play"><img alt="">${icon('play')}</button>` : ''}<span class="promo">Includes paid promotion</span><div id="over"></div></div><div class="meta"><span class="face" aria-hidden="true">${art('you' + clip.id, 8, 8)}</span><div><b id="shown"></b><small>Your channel</small></div></div><div id="acts"></div><p class="error" id="oops" role="alert" hidden></p></div><input type="file" id="file" accept="video/*" hidden><input type="file" id="pic" accept="image/*" hidden></div>`
    strip()
    typed()
    ready()
    $('#words').dispatchEvent(new Event('input', { bubbles: true }))
  }
  const typed = () => {
    const n = $('#name')
    $('#shown').textContent = n.value.trim() || 'Your title'
    $('#left').textContent = n.value.length > 70 ? `${100 - n.value.length} left` : ''
  }
  const read = () =>
    Object.assign(about, {
      title: $('#name').value.trim(),
      description: $('#words').value.trim(),
      tags: $('#tags').value.trim(),
      category: +$('#cat').value,
      kids: $('#kids').checked
    })
  const acts = (buttons, hint = '') => {
    $('#acts').innerHTML = `${buttons ? `<div class="btns">${buttons}</div>` : ''}${hint ? `<p class="hint">${hint}</p>` : ''}`
  }
  const hold = on => {
    locked = on
    $('form.about fieldset').disabled = on
  }
  const change = '<button class="btn plain" data-change>Change video</button>'
  const ready = () => {
    hold(false)
    $('#over').innerHTML = ''
    acts(change + '<button class="btn" data-post>Post to YouTube</button>', 'It goes public on your channel.')
  }

  // ---- 3. posting ----
  function work(text, part) {
    if (!locked) {
      hold(true)
      $('video')?.pause()
      acts('', 'Keep this page open.')
    }
    const at = part ?? 0.28,
      word = part == null ? '' : Math.round(part * 100) + '%'
    if (!$('.ring'))
      $('#over').innerHTML = `<div class="work"><div class="ring" style="--p:0"><b class="num"></b></div><span role="status"></span></div>`
    const r = $('.ring'),
      s = $('.work span')
    r.classList.toggle('spin', part == null)
    r.style.setProperty('--p', at)
    r.firstChild.textContent = word
    if (s.textContent !== text) s.textContent = text
  }
  function stopAt(heading, text, buttons, more = '') {
    hold(true)
    $('#over').innerHTML = `<div class="work"><b class="say">${heading}</b><span>${text}</span></div>`
    acts(buttons)
    $('#acts').insertAdjacentHTML('beforeend', more)
  }
  // Google warns people about apps it hasn't reviewed, so nobody is sent there without knowing, and there is another way.
  function ways() {
    stopAt(
      'Your video is ready',
      'Choose how to post it.',
      '',
      `<section class="card pad way"><b>Let Grevit post it</b><p class="quiet small">Google will show a warning first, because it hasn’t reviewed Grevit yet. Press <b>Advanced</b>, then <b>Go to ${esc(location.host)}</b>. We can only upload. We can’t see or delete anything. <a href="/#/docs/post/why-google-shows-a-warning" target="_blank">Read why</a></p><a class="btn" href="/youtube?id=${clip.id}">Connect YouTube</a></section>
      <section class="card pad way"><b>Post it yourself</b><p class="quiet small">No Google permission needed. Post it on YouTube like you always do, then paste the link.</p><button class="btn plain" data-self>Post it myself</button></section><p><button class="text" data-change>Change video</button></p>`
    )
  }
  function self() {
    $('#acts').innerHTML =
      `<section class="card pad way"><b>Post it yourself</b>${paste(about.description)}</section><p><button class="text" data-ways>Go back</button></p>`
    $('#acts').scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  async function post() {
    read()
    says()
    if (!about.title) {
      $('#name').focus()
      return says('Add a title.')
    }
    work('Getting ready')
    try {
      await api('film-about', { id: clip.id, ...about, thumbnail: !!still })
      if (still) {
        const r = await fetch('/api/film-thumb?id=' + clip.id, {
          method: 'PUT',
          headers: { 'content-type': 'image/jpeg' },
          body: still.blob
        })
        if (!r.ok) throw Error((await r.json()).error)
      }
    } catch (e) {
      if (gone) return
      ready()
      return says(e.message)
    }
    const x = (sending = new XMLHttpRequest()),
      fail = text => {
        sending = null
        if (gone) return
        ready()
        says(text)
      }
    x.open('PUT', '/api/film?id=' + clip.id)
    x.setRequestHeader('content-type', film.blob.type)
    x.upload.onprogress = e => e.lengthComputable && !gone && work('Sending your video', e.loaded / e.total)
    x.onload = () => {
      let out = {}
      try {
        out = JSON.parse(x.responseText)
      } catch {}
      if (x.status !== 200) return fail(out.error ?? 'That didn’t go through. Try again.')
      sending = null
      follow()
    }
    x.onerror = () => fail('The connection dropped. Try again.')
    x.send(film.blob)
  }
  // The server does the rest. Ask how far it is until there is something for the person to do.
  async function follow() {
    clearTimeout(asking)
    if (gone) return
    let d
    try {
      d = await api('clip?id=' + clip.id)
    } catch {
      asking = setTimeout(follow, 1500)
      return
    }
    if (gone) return
    if (d.status !== 'held') return done()
    const f = d.film
    if (!f) return choose('That video isn’t here anymore. Add it again.')
    if (f.step === 'no')
      return stopAt(
        'This doesn’t match yet',
        esc(f.why),
        '<button class="btn plain" data-go-on>Ask the host</button><button class="btn" data-change>Change video</button>'
      )
    if (f.step === 'connect') return ways()
    if (f.step === 'stuck') return stopAt('It isn’t posted yet', esc(f.why), change + '<button class="btn" data-go-on>Try again</button>')
    work(f.step === 'posting' ? 'Posting to YouTube' : 'Checking it against the request')
    asking = setTimeout(follow, 900)
  }

  const open = (id, camera) => {
    const f = $(id)
    camera ? f.setAttribute('capture', 'environment') : f.removeAttribute('capture')
    f.click()
  }
  box.addEventListener('click', async e => {
    const hit = s => e.target.closest(s)
    if (hit('[data-film]')) open('#file', true)
    if (hit('[data-pick]')) open('#file')
    if (hit('[data-change]')) {
      locked = false
      open('#file')
    }
    if (hit('[data-own]')) open('#pic')
    if (hit('[data-post]')) post()
    if (hit('[data-self]')) self()
    if (hit('[data-ways]')) ways()
    const s = hit('[data-still]')
    if (s) {
      const x = stills[s.dataset.still] ?? null
      if (x?.own && x === still) open('#pic')
      else {
        still = x
        strip()
      }
    } // a second press on your own picture swaps it
    if (hit('#still')) {
      $('#still').hidden = true
      $('video').play()
    }
    const go = hit('[data-go-on]')
    if (go) {
      go.disabled = true
      try {
        await api('film-go', { id: clip.id })
        follow()
      } catch (x) {
        go.disabled = false
        says(x.message)
      }
    }
  })
  box.addEventListener('change', e => {
    if (e.target.type !== 'file') return
    const f = e.target.files[0]
    e.target.value = ''
    if (!f) return
    e.target.id === 'pic' ? ownPicture(f) : pick(f)
  })
  box.addEventListener('input', e => {
    if (e.target.id === 'views') slide()
    if (e.target.id === 'name') typed()
  })
  box.addEventListener('submit', e => {
    if (e.target.matches('.about')) {
      e.preventDefault()
      e.stopPropagation()
      if (!locked) post()
    }
  })
  const drag = e => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault()
    $('.drop')?.classList.toggle('over', e.type === 'dragover')
    if (e.type === 'drop' && !locked) pick(e.dataTransfer.files[0])
  }
  for (const type of ['dragover', 'dragleave', 'drop']) addEventListener(type, drag) // anywhere on the page, so a near miss doesn't open the video instead
  clip.film ? (edit(), work('One moment'), follow()) : choose()
  return () => {
    gone = true
    clearTimeout(asking)
    for (const type of ['dragover', 'dragleave', 'drop']) removeEventListener(type, drag)
    sending?.abort()
    forget()
  }
}
