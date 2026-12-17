import { createServer } from 'node:http'
import { appendFile, readFile } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { dirname, extname, join, normalize } from 'node:path'
import { config, USD } from './config.mjs'
import { openStore } from './store.mjs'
import { fiberMoney, practiceMoney } from './money.mjs'
import { readYouTube } from './views.mjs'
import { createEngine, Problem } from './engine.mjs'
import { makeChecker } from './check.mjs'
import { makePoster } from './post.mjs'
import { makeAccounts } from './accounts.mjs'
import { makeFilms } from './films.mjs'

const store = openStore(config.dataFile)
const money = config.campaignNode && config.clipperNode ? fiberMoney(config) : practiceMoney()
const check = makeChecker(config),
  poster = makePoster(config)
// Problems are printed, and also kept in data/problems.log so they can be looked at later. Keys never go in there.
const log = (...words) => {
  console.error(...words)
  appendFile(join(dirname(config.dataFile), 'problems.log'), `${new Date().toISOString()} ${words.join(' ').slice(0, 900)}\n`).catch(
    () => {}
  )
}
const engine = createEngine({ store, money, config, check, log })
const accounts = makeAccounts({ store, ...config, Problem })
const films =
  poster &&
  makeFilms({
    most: config.filmMost,
    space: config.filmSpace,
    folder: config.filmFolder || join(dirname(config.dataFile), 'films'),
    engine,
    store,
    check,
    poster,
    Problem,
    log
  })
const PUBLIC = join(import.meta.dirname, '..', 'public')
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain',
  '.zip': 'application/zip'
}
const HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
}

const clean = (v, max, name) => {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) throw new Problem(`Add ${name}.`)
  if (s.length > max) throw new Problem(`Keep ${name} under ${max} characters.`)
  return s
}
const dollars = (v, min, max, name) => {
  const n = Number(v)
  if (!(n >= min && n <= max)) throw new Problem(`${name} must be between $${min} and $${max}.`)
  return Math.round(n * 100) * (USD / 100)
}
const NAME = 'Grevit'
// A saved key isn't proof that it works, so ask YouTube about one public video (its very first) before saying "Connected".
const youtube = { ok: false, why: config.youtubeKey ? 'Checking the key…' : '' }
async function checkYouTube() {
  if (!config.youtubeKey) return
  try {
    const v = (await readYouTube(config.youtubeKey, ['jNQXAC9IVRw'])).get('jNQXAC9IVRw')
    if (!(v?.views > 0)) throw Error('no view count')
    Object.assign(youtube, { ok: true, why: '' })
    console.log(`YouTube is connected. Test read: "${v.title}" has ${v.views.toLocaleString('en-US')} views.`)
  } catch (e) {
    const why = e.plain ?? 'YouTube didn’t answer. Trying again every minute.'
    if (why !== youtube.why) console.log('YouTube: ' + why)
    youtube.why = why
    setTimeout(checkYouTube, 60_000).unref()
  }
}
checkYouTube()
const gemini = { ok: !!check, why: '' }
async function checkGemini() {
  const bad = await check.test()
  gemini.ok = !bad
  if (bad && bad.plain !== gemini.why) log('Gemini:', bad.plain, '|', bad.full)
  if (!bad && gemini.why !== '-') console.log('Gemini is connected.')
  gemini.why = bad?.plain ?? '-'
  if (bad) setTimeout(checkGemini, 60_000).unref()
}
if (check) checkGemini()
const sum = (sql, ...a) => store.get(sql, ...a).s
const showCampaign = (k, me) => {
  const st = store.get(
    "SELECT COUNT(*) n, COALESCE(SUM(status='pending'),0) waiting, COALESCE(SUM(views),0) views FROM clips WHERE campaign=? AND status NOT IN ('held','expired','declined')",
    k.id
  )
  return {
    id: k.id,
    title: k.title,
    host: k.owner === me ? 'You' : k.host,
    brief: k.brief,
    source: k.source,
    rate: k.rate,
    budget: k.budget,
    total: k.total,
    left: Math.max(0, k.budget - engine.spent(k.id)),
    spots: k.spots,
    spotsLeft: engine.spotsLeft(k),
    share: k.share,
    open: k.status === 'open',
    mine: k.owner === me,
    sample: !!k.sample,
    clips: st.n,
    waiting: st.waiting,
    views: st.views,
    paid: sum("SELECT COALESCE(SUM(p.amount),0) s FROM payments p JOIN clips l ON l.id=p.clip WHERE l.campaign=? AND p.state='paid'", k.id)
  }
}
const showClip = (c, me, sums = engine.moved(c.id)) => ({
  id: c.id,
  campaign: c.campaign,
  campaignTitle: store.get('SELECT title FROM campaigns WHERE id=?', c.campaign).title,
  kind: c.kind,
  video: c.video,
  title: c.title,
  channel: c.channel,
  status: c.status,
  views: c.views,
  cap: c.cap,
  full: !!c.full,
  ending: c.status === 'earning' && c.ends <= Date.now(),
  heldUntil: c.status === 'held' ? c.created + config.holdFor : null,
  note: c.note,
  checking: c.status === 'pending' && c.tries > 0,
  mine: c.owner === me,
  paid: sums.paid,
  locked: sums.locked + c.to_lock,
  returned: sums.returned
})
// Adds the history of several clips into one line for the dashboard.
function history(clips) {
  if (!clips.length) return []
  const rows = clips
      .flatMap(c => store.all('SELECT clip,t,views,paid,locked FROM points WHERE clip=? ORDER BY t', c.id))
      .sort((a, b) => a.t - b.t),
    now = new Map(),
    total = { views: 0, paid: 0, locked: 0 },
    out = []
  for (const r of rows) {
    const old = now.get(r.clip) ?? { views: 0, paid: 0, locked: 0 }
    for (const key of ['views', 'paid', 'locked']) total[key] += r[key] - old[key]
    now.set(r.clip, r)
    out.push({ t: r.t, ...total })
  }
  const skip = Math.ceil(out.length / 240)
  return out.filter((_, i) => i % skip === 0 || i === out.length - 1)
}
const feed = (where, me) =>
  store.all(
    `SELECT p.kind,p.amount,p.state,COALESCE(p.done,p.created) t,l.title,l.id,l.channel FROM payments p JOIN clips l ON l.id=p.clip JOIN campaigns k ON k.id=l.campaign WHERE ${where}=? AND p.state IN ('paid','locked','returned') ORDER BY t DESC, p.rowid DESC LIMIT 80`,
    me
  )
// Real spots and real campaigns need a person behind them, or one person could take every spot from many browsers.
const canPost = () => {
  if (!films) throw new Problem('Posting isn’t set up on this server.')
}
const needsPerson = (me, why) => {
  if (!accounts.userOf(me)) throw new Problem(why)
}
// `pays` holds the payout numbers the pages calculate with, so they can't drift away from the server's.
const pays = { now: config.instantPer1000, fee: config.feePercent, least: config.leastShare }
const base = (me, f = engine.funds(me)) => ({
  name: NAME,
  pays,
  free: f.free,
  giftReady: engine.giftReady(me, f),
  gift: config.gift,
  exit,
  live: !!config.publicUrl,
  user: accounts.userOf(me),
  google: accounts.google,
  network: money.network,
  real: money.real,
  youtube: youtube.ok,
  youtubeWhy: youtube.why,
  canPost: !!films,
  filmMost: config.filmMost,
  checks: gemini.ok,
  checksWhy: gemini.ok ? '' : gemini.why,
  online,
  problem: online
    ? engine.problem()
    : config.publicUrl
      ? 'Payments are paused for a moment. Nothing is lost, and they continue by themselves.'
      : 'Fiber isn’t running, so payments are waiting. Open another window in this folder and run: npm run fiber',
  balance: engine.balance(me, f),
  waiting: sum(
    "SELECT COUNT(*) s FROM clips l JOIN campaigns k ON k.id=l.campaign WHERE k.owner=? AND l.status='pending' AND l.tries=0",
    me
  ),
  hosting: sum('SELECT COUNT(*) s FROM campaigns WHERE owner=?', me),
  clipCount: sum("SELECT COUNT(*) s FROM clips WHERE owner=? AND status!='expired'", me)
})

const routes = {
  'GET /api/me': me => base(me),
  'GET /api/clipper': me => {
    const mine = store.all("SELECT * FROM clips WHERE owner=? AND status!='expired' ORDER BY created DESC LIMIT 100", me)
    return {
      ...base(me),
      clips: mine.map(c => showClip(c, me)),
      history: history(mine),
      feed: feed('l.owner', me),
      campaigns: store
        .all(
          "SELECT * FROM campaigns WHERE status='open' AND owner!=? AND (sample=0 OR owner='house') ORDER BY owner='house', created DESC LIMIT 60",
          me
        )
        .map(k => showCampaign(k, me))
    }
  },
  'GET /api/wallet': me => {
    const f = engine.funds(me)
    const clips = store.all(
      `SELECT l.id, l.title, l.channel, l.video, k.title campaign, SUM(CASE WHEN p.state='paid' THEN p.amount ELSE 0 END) paid, SUM(CASE WHEN p.state='locked' THEN p.amount ELSE 0 END) locked,
      MIN(CASE WHEN p.state='locked' THEN p.release_at END) at FROM payments p JOIN clips l ON l.id=p.clip JOIN campaigns k ON k.id=l.campaign WHERE l.owner=? AND p.state IN ('paid','locked') GROUP BY l.id ORDER BY MAX(COALESCE(p.done,p.created)) DESC`,
      me
    )
    const payments = store.all(
      "SELECT p.kind,p.amount,p.state,p.hash,COALESCE(p.done,p.created) t,l.title,l.channel FROM payments p JOIN clips l ON l.id=p.clip WHERE l.owner=? AND p.state IN ('paid','locked','returned') ORDER BY t DESC, p.rowid DESC LIMIT 300",
      me
    )
    const out = store.all(
      "SELECT amount,'out' state,created t FROM withdrawals WHERE owner=? AND state!='failed' ORDER BY created DESC LIMIT 50",
      me
    )
    const added = store.all(
        "SELECT kind,amount,hash,done t,'in' state FROM deposits WHERE owner=? AND state='paid' ORDER BY done DESC LIMIT 50",
        me
      ),
      total = key => clips.reduce((a, c) => a + c[key], 0)
    return {
      ...base(me, f),
      tied: f.tied,
      earned: total('paid'),
      locked: total('locked'),
      out: sum("SELECT COALESCE(SUM(amount),0) s FROM withdrawals WHERE owner=? AND state!='failed'", me),
      next: clips
        .filter(c => c.locked)
        .map(c => ({ ...c, amount: c.locked }))
        .sort((a, b) => a.at - b.at),
      clips: clips.sort((a, b) => b.paid + b.locked - a.paid - a.locked),
      feed: [...payments, ...out, ...added].sort((a, b) => b.t - a.t)
    }
  },
  'GET /api/host': me => {
    const ks = store.all('SELECT * FROM campaigns WHERE owner=? ORDER BY created DESC LIMIT 60', me),
      clips = store.all(
        "SELECT l.* FROM clips l JOIN campaigns k ON k.id=l.campaign WHERE k.owner=? AND l.status NOT IN ('held','expired','declined') ORDER BY l.created DESC LIMIT 200",
        me
      )
    return {
      ...base(me),
      campaigns: ks.map(k => showCampaign(k, me)),
      clips: clips.map(c => showClip(c, me)),
      history: history(clips),
      feed: feed('k.owner', me)
    }
  },
  'GET /api/campaign': (me, q) => {
    const k = store.get('SELECT * FROM campaigns WHERE id=?', q.get('id') ?? '')
    if (!k) throw new Problem('That campaign doesn’t exist.')
    return {
      ...showCampaign(k, me),
      house: k.owner === 'house',
      youtube: youtube.ok,
      cap: engine.capFor(me, k),
      spot: engine.mySpot(me, k.id)?.id ?? null,
      list: store
        .all(
          k.owner === me
            ? "SELECT * FROM clips WHERE campaign=? AND status NOT IN ('held','expired','declined') ORDER BY created DESC LIMIT 100"
            : "SELECT * FROM clips WHERE campaign=?1 AND status NOT IN ('held','expired') AND (owner=?2 OR (status IN ('earning','finished') AND kind='youtube')) ORDER BY created DESC LIMIT 100",
          ...(k.owner === me ? [k.id] : [k.id, me])
        )
        .map(c => showClip(c, me))
    }
  },
  'GET /api/clip': (me, q) => {
    const c = store.get('SELECT * FROM clips WHERE id=?', q.get('id') ?? '')
    if (!c) throw new Problem('That clip doesn’t exist.')
    const k = store.get('SELECT * FROM campaigns WHERE id=?', c.campaign),
      hosting = k.owner === me
    if (['held', 'expired'].includes(c.status) && c.owner !== me) throw new Problem('That video doesn’t exist.')
    return {
      ...showClip(c, me),
      rate: k.rate,
      host: k.host,
      brief: k.brief,
      source: k.source,
      hosting,
      answerBy: c.status === 'pending' ? c.created + config.answerFor : null,
      picture: c.owner === me && films ? films.pictureNews(c.id) : '',
      canStop: hosting && engine.canStop(c),
      ...(c.status === 'held' && { code: engine.codeFor(me), canPost: !!films, film: films?.state(c.id) ?? null }),
      real: money.real,
      nextRelease: store.get("SELECT MIN(release_at) t FROM payments WHERE clip=? AND state='locked'", c.id).t,
      history: history([c]),
      feed: store.all(
        "SELECT kind,amount,state,hash,COALESCE(done,created) t FROM payments WHERE clip=? AND state IN ('paid','locked','returned') ORDER BY t DESC, rowid DESC LIMIT 80",
        c.id
      )
    }
  },
  // These answer with a new cookie: from here on this browser belongs to that account.
  'POST /api/create': async (me, _, b) => ({ cookie: await accounts.create(me, b) }),
  'POST /api/enter': async (me, _, b) => ({ cookie: await accounts.enter(me, b) }),
  'POST /api/password': async (me, _, b) => {
    await accounts.setPassword(me, b)
    return {}
  },
  'POST /api/photo-off': me => {
    needsPerson(me, 'Sign in first.')
    accounts.dropPhoto(me)
    return {}
  },
  'POST /api/name': (me, _, b) => {
    needsPerson(me, 'Sign in first.')
    accounts.rename(me, clean(b.name, 40, 'your name'))
    return {}
  },
  'POST /api/campaign': async (me, _, b) => {
    needsPerson(me, 'Sign in to host a campaign.')
    const source = typeof b.source === 'string' && b.source.trim() ? clean(b.source, 300, 'the link') : ''
    if (source && (!/^https:\/\/[^\s]+$/.test(source) || !URL.canParse(source))) throw new Problem('The link has to start with https://')
    if (sum("SELECT COUNT(*) s FROM campaigns WHERE owner=? AND status='open'", me) >= 5)
      throw new Problem('Close one of your campaigns first. You can run five at a time.')
    return {
      id: await engine.createCampaign(me, {
        pay: true,
        title: clean(b.title, 70, 'a title'),
        host: clean(b.host, 40, 'your name'),
        brief: clean(b.brief, 600, 'what people should do'),
        source,
        rate: dollars(b.rate, 0.25, 10, 'The rate'),
        total: dollars(b.total, 5, 500, 'The budget'),
        spots: Number(b.spots)
      })
    }
  },
  'POST /api/sample-campaign': async me => {
    if (config.publicUrl && sum('SELECT COUNT(*) s FROM campaigns WHERE owner=? AND sample=1', me) >= 3)
      throw new Problem('You already have sample campaigns. Open one of those.')
    return { id: await engine.sampleCampaign(me) }
  },
  'POST /api/close': (me, _, b) => engine.closeCampaign(me, String(b.id)),
  'POST /api/join': (me, _, b) => {
    const k = store.get('SELECT owner FROM campaigns WHERE id=?', String(b.campaign))
    if (k?.owner === 'house') throw new Problem('This is a sample campaign. Use a sample video here.')
    needsPerson(me, 'Sign in to take a spot.')
    return { id: engine.join(me, String(b.campaign)) }
  },
  'POST /api/leave': (me, _, b) => {
    engine.leave(me, String(b.id))
    films?.drop(String(b.id))
    return {}
  },
  'POST /api/link': async (me, _, b) => {
    await engine.submitLink(me, String(b.id), clean(b.link, 200, 'a link to your video'))
    films?.drop(String(b.id))
    return {}
  },
  'POST /api/film-about': (me, _, b) => {
    canPost()
    films.describe(me, String(b.id), b)
    return {}
  },
  'POST /api/film-go': (me, _, b) => {
    canPost()
    films.go(me, String(b.id))
    return {}
  },
  'POST /api/stop': (me, _, b) => {
    engine.stop(me, String(b.id))
    return {}
  },
  'POST /api/add-money': async (me, _, b) => {
    await engine.addMoney(me, String(b.id), dollars(b.total, 5, 500, 'The amount'), true)
    return {}
  },
  'POST /api/sample-clip': (me, _, b) => {
    const k = store.get('SELECT owner FROM campaigns WHERE id=?', String(b.campaign))
    if (k?.owner !== 'house') throw new Problem('Sample clips only work in sample campaigns.')
    return { id: engine.addSample(me, String(b.campaign), b.kind === 'fake' ? 'fake' : 'honest') }
  },
  'POST /api/decide': (me, _, b) => {
    engine.decide(me, String(b.id), b.yes === true)
    return {}
  },
  // Adding money to the wallet: free test money, or an invoice to pay from any Fiber wallet.
  'POST /api/gift': me => {
    needsPerson(me, 'Sign in to get free test money.')
    return engine.takeGift(me)
  },
  'POST /api/deposit': (me, _, b) => {
    needsPerson(me, 'Sign in to add money.')
    if (!money.real) throw new Problem('Adding money over Fiber needs real Fiber nodes. This is practice mode.')
    return engine.deposit(me, dollars(b.amount, 1, 500, 'The amount'))
  },
  'GET /api/deposit': (me, q) => engine.depositOf(me, q.get('id') ?? ''),
  'POST /api/target': async (me, _, b) => {
    const t = await engine.readTarget(clean(b.to, 3000, 'a Fiber invoice or wallet ID'))
    return { amount: t.amount }
  },
  'POST /api/withdraw': (me, _, b) =>
    engine.withdraw(
      me,
      clean(b.to, 3000, 'a Fiber invoice or wallet ID'),
      Number.isFinite(b.cents) && b.cents > 0 ? (Math.round(b.cents) * USD) / 100 : null
    )
}
const hits = new Map(),
  doors = new Map()
setInterval(() => hits.clear(), 60_000).unref()
setInterval(() => doors.clear(), 10 * 60_000).unref()
const REFUSED = '{"error":"Open the app and try again."}'
// Another website must not be able to act for someone who is signed in here.
const HOST = config.publicUrl && new URL(config.publicUrl).host
const stranger = req => {
  const o = req.headers.origin
  return !!o && (!URL.canParse(o) || new URL(o).host !== (HOST || req.headers.host))
}
// Links to the first Railway address, or with www in front, still work: they lead to Grevit's own address.
const oldAddress = at => !!HOST && !!at && at !== HOST && (at === 'www.' + HOST || at.endsWith('.up.railway.app'))
// Railway puts the visitor's own address in this header, whatever the visitor sends. Only used to slow down floods.
const from = req => req.headers['x-real-ip'] || 'unknown'
function slowDown(req, path) {
  if (!config.publicUrl) return
  const ip = from(req),
    n = (hits.get(ip) ?? 0) + 1
  hits.set(ip, n)
  if (n > 240) throw new Problem('That’s a lot of requests. Wait a minute, then try again.')
  if (path === '/api/create' || path === '/api/enter') {
    const d = (doors.get(ip) ?? 0) + 1
    doors.set(ip, d)
    if (d > 40) throw new Problem('Too many tries from this network. Wait 10 minutes, then try again.')
  }
}
async function body(req) {
  let s = ''
  for await (const part of req) {
    s += part
    if (s.length > 20000) throw new Problem('That’s too long.')
  }
  try {
    return Object(JSON.parse(s || '{}'))
  } catch {
    throw new Problem('That request wasn’t readable.')
  }
}
const server = createServer(async (req, res) => {
  const cookie = req.headers.cookie?.match(/(?:^|; )pv=([a-f0-9]{32})/)?.[1],
    setCookie = v => `pv=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${config.publicUrl.startsWith('https:') ? '; Secure' : ''}`
  const send = (code, data, type = 'application/json', extra = {}) => {
    res.writeHead(code, { ...HEADERS, 'content-type': type, ...extra })
    res.end(data)
  }
  // Pages ask again and again. Every answer carries a tag of what is in it, and a browser that already has the same one gets an empty "nothing changed".
  const reply = (data, type, extra) => {
    const etag = `"${createHash('sha1').update(data).digest('base64url')}"`,
      had = req.headers['if-none-match']?.replace(/^W\//, '')
    had === etag ? send(304, undefined, type, { ...extra, etag }) : send(200, data, type, { ...extra, etag })
  }
  try {
    const url = new URL(req.url, 'http://x'),
      route = routes[`${req.method} ${url.pathname}`]
    if (req.method === 'GET' && /^\/docs(\/[a-z0-9-]+){0,2}\/?$/.test(url.pathname))
      return send(302, '', 'text/plain', { location: '/#' + url.pathname.replace(/\/$/, '') }) // short links to the docs
    if (url.pathname === '/healthz')
      return send(200, JSON.stringify({ ok: true, fiber: money.real && online, out: exit, takesIn: room }), undefined, {
        'cache-control': 'no-store'
      })
    if (req.method === 'GET' && oldAddress(req.headers.host))
      return send(302, '', 'text/plain', { location: config.publicUrl + url.pathname + url.search, 'cache-control': 'no-store' })
    if (req.method !== 'GET') {
      if (stranger(req)) return send(403, REFUSED)
      slowDown(req, url.pathname)
    }
    if (route) {
      // A browser that isn't signed in gets a private key in a cookie, so people can look around first.
      let me = accounts.whoIs(cookie)
      const extra = { 'cache-control': 'no-store' }
      if (!me) {
        me = randomBytes(16).toString('hex')
        extra['set-cookie'] = setCookie(me)
      }
      if (req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/json')) return send(403, REFUSED)
        const n = (hits.get(me) ?? 0) + 1
        hits.set(me, n)
        if (n > 30) throw new Problem('That’s a lot of requests. Wait a minute, then try again.')
      }
      const { cookie: fresh, ...out } = await route(me, url.searchParams, req.method === 'POST' ? await body(req) : null)
      if (fresh) extra['set-cookie'] = setCookie(fresh)
      return req.method === 'GET' ? reply(JSON.stringify(out), undefined, extra) : send(200, JSON.stringify(out), undefined, extra)
    }
    const who = accounts.whoIs(cookie),
      home = config.publicUrl || `http://${req.headers.host}`,
      goTo = (location, extra = {}) => send(302, '', 'text/plain', { location, 'cache-control': 'no-store', ...extra })
    if (accounts.google && req.method === 'GET' && url.pathname === '/google') {
      const back = url.searchParams.get('back') ?? ''
      return goTo(
        cookie ? accounts.begin(cookie, /^[a-z]+(\/[a-z0-9]{1,20})?$/.test(back) ? back : 'home', home, url.searchParams.has('link')) : '/'
      )
    }
    if (accounts.google && req.method === 'GET' && url.pathname === '/youtube/done') {
      const end = await accounts.finish(cookie, url.searchParams).catch(e => {
        log('sign-in:', e.message)
        return { back: 'signin' }
      })
      if (end) return goTo('/#/' + end.back, end.cookie ? { 'set-cookie': setCookie(end.cookie) } : {})
    }
    if (req.method === 'POST' && url.pathname === '/signout') {
      accounts.leave(cookie)
      return send(200, '{}', undefined, { 'set-cookie': setCookie(randomBytes(16).toString('hex')) })
    }
    // People only ever see their own picture, so the address needs no name in it.
    if (who && req.method === 'GET' && url.pathname === '/photo') {
      const image = accounts.photo(who)
      return image ? send(200, image, 'image/jpeg', { 'cache-control': 'private, max-age=31536000' }) : send(404, 'Not found', 'text/plain')
    }
    if (who && req.method === 'PUT' && url.pathname === '/api/photo') {
      await accounts.keepPhoto(who, req)
      return send(200, '{}')
    }
    // The film itself arrives as the raw body, so it can be as long as a video needs.
    if (films && who && req.method === 'PUT' && ['/api/film', '/api/film-thumb'].includes(url.pathname)) {
      const id = url.searchParams.get('id') ?? ''
      url.pathname === '/api/film' ? await films.save(who, id, req) : await films.keepPicture(who, id, req)
      return send(200, '{}')
    }
    if (films && req.method === 'GET' && url.pathname === '/youtube') {
      return send(302, '', 'text/plain', {
        location: who
          ? poster.begin(who, /^[a-f0-9]{16}$/.test(url.searchParams.get('id') ?? '') ? url.searchParams.get('id') : '', home)
          : '/'
      })
    }
    if (films && req.method === 'GET' && url.pathname === '/youtube/done') {
      const id = who
        ? await poster.finish(who, url.searchParams).catch(e => {
            log('google:', e.message)
            return null
          })
        : null
      if (id && poster.connected(who))
        try {
          films.go(who, id)
        } catch {}
      return send(302, '', 'text/plain', { location: id ? '/#/make/' + id : '/#/clips' })
    }
    if (req.method !== 'GET' || url.pathname.startsWith('/api/')) return send(404, '{"error":"Not found."}')
    const path = normalize(decodeURIComponent(url.pathname)),
      file = join(PUBLIC, path === '/' || path === '\\' ? 'index.html' : /^[/\\]privacy$/.test(path) ? 'privacy.html' : path)
    if (!file.startsWith(PUBLIC)) return send(404, 'Not found', 'text/plain')
    const page = await readFile(file),
      site = config.publicUrl || 'http://localhost:' + config.port // link previews need the full address
    reply(
      file.endsWith('index.html') ? page.toString().replaceAll('%SITE%', site) : page,
      TYPES[extname(file)] ?? 'application/octet-stream',
      { 'cache-control': file.includes('fonts') ? 'max-age=31536000' : 'no-cache' }
    )
  } catch (e) {
    if (e instanceof Problem) return send(400, JSON.stringify({ error: e.message }))
    if (e.code === 'ENOENT' || e.code === 'EISDIR' || e instanceof URIError) return send(404, 'Not found', 'text/plain')
    console.error(e)
    send(500, '{"error":"Something broke on our side. Try again."}')
  }
})
// Sample campaigns, so the app is never empty. Every one is labelled as a sample on screen.
const samples = [
  [
    'Emma Lane',
    'My new single, “Run It Back”',
    'Dance, sing along or just react to the chorus.\n15 to 40 seconds, with the song playing.',
    1.5
  ],
  ['Mike’s Kitchen', 'Try our pepper sauce', 'Put it on anything and say what you really think.\nShow the bottle once.', 1],
  ['Lantern', 'The study app that nags you', 'Show how you study, and where the app helps or annoys you.\n20 to 45 seconds.', 0.75],
  ['Jack plays late', 'Guess how this boss fight ends', 'Watch the clip, then film your guess and your reaction.', 2]
]
for (const [host, title] of samples) store.run("UPDATE campaigns SET host=? WHERE owner='house' AND title=?", host, title)
store.run(
  `UPDATE campaigns SET status='closed' WHERE owner='house' AND title NOT IN (${samples.map(() => '?').join()})`,
  ...samples.map(s => s[1])
)
let online = true,
  exit = false,
  room = 0 // room: the most dollars one payment can bring in right now
async function checkUp() {
  const funds = await money.available().catch(() => -1)
  online = funds > 0
  const out = online ? await money.outside().catch(() => null) : null
  exit = !!out?.canLeave
  room = Math.floor((out?.room ?? 0) / USD)
  if (!online) return
  for (const k of store.all("SELECT * FROM campaigns WHERE owner='house' AND status='open'"))
    if (!engine.spotsLeft(k)) engine.closeCampaign('house', k.id) // full, so a fresh one opens
  for (const [host, title, brief, rate] of samples)
    if (!store.get("SELECT 1 FROM campaigns WHERE owner='house' AND status='open' AND title=?", title))
      await engine
        .createCampaign('house', { host, title, brief, rate: rate * USD, total: 108 * USD, spots: 10, source: '', sample: 1 })
        .catch(e => console.log('Sample campaign skipped:', e.message))
}
await checkUp()
if (!online) console.log('Fiber isn’t running yet. Start it in another window with: npm run fiber')
setInterval(checkUp, 10_000)
let last = 0
setInterval(() => engine.tick(), 400)
setInterval(() => {
  if (online) engine.watchDeposits()
}, 1500)
setInterval(() => {
  if (Date.now() - last > 30_000) {
    last = Date.now()
    engine.resumeWithdrawals()
  }
}, 5000)
server.requestTimeout = 15 * 60_000 // a long video on a slow connection
server.listen(config.port, () =>
  console.log(`Open http://localhost:${config.port}  (${money.network}${config.youtubeKey ? '' : ', YouTube not connected'})`)
)
