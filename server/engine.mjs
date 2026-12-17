// The part that runs by itself: reads view counts, pays, locks, and does the final check.
import { randomBytes, createHash } from 'node:crypto'
import { newId } from './store.mjs'
import * as rules from './rules.mjs'
import { readYouTube, whyNot, videoId, replays } from './views.mjs'
const CENT = 10_000, MAX_LOCKS = 110, HOUR = 3600_000
export class Problem extends Error {} // something the person can fix; safe to show them

export function createEngine({ store: db, money, config: c, clock = Date.now, youtube = ids => readYouTube(c.youtubeKey, ids), check = null, log = console.error }) {
  const spent = campaign => db.get('SELECT COALESCE(SUM(now_owed+locked_owed),0) s FROM clips WHERE campaign=?', campaign).s
  const clipOf = id => db.get('SELECT * FROM clips WHERE id=?', id)
  const campaignOf = id => db.get('SELECT * FROM campaigns WHERE id=?', id)
  const cleanClips = owner => db.get(`SELECT COUNT(*) n FROM clips k WHERE owner=? AND status='finished' AND kind='youtube' AND peak>0
    AND (SELECT COALESCE(SUM(amount),0) FROM payments WHERE clip=k.id AND state='returned') * 10 <= k.now_owed+k.locked_owed`, owner).n
  const addPayment = (clip, kind, amount, releaseAt = null) => {
    const pre = randomBytes(32)
    db.run('INSERT INTO payments(id,clip,kind,amount,preimage,hash,state,created,release_at) VALUES(?,?,?,?,?,?,?,?,?)', newId(), clip, kind, amount,
      '0x' + pre.toString('hex'), '0x' + createHash('sha256').update(pre).digest('hex'), 'sending', clock(), releaseAt)
  }
  // Money promised to open campaigns that has not left the campaign wallet yet.
  function promised() {
    const all = db.get(`SELECT COALESCE(SUM(budget),0) s FROM campaigns k WHERE status='open' OR EXISTS(SELECT 1 FROM clips WHERE campaign=k.id AND status IN ('held','pending','earning'))`).s
    const moved = db.get(`SELECT COALESCE(SUM(p.amount),0) s FROM payments p JOIN clips l ON l.id=p.clip JOIN campaigns k ON k.id=l.campaign
      WHERE p.state IN ('paid','locked','releasing') AND (k.status='open' OR EXISTS(SELECT 1 FROM clips WHERE campaign=k.id AND status IN ('held','pending','earning')))`).s
    return all - moved
  }
  async function createCampaign(owner, { title, brief, source, rate, total, spots, host = '', sample = 0 }) {
    const budget = rules.forClippers(total, c.feePercent), most = rules.mostSpots(budget); spots ??= most
    if (!Number.isInteger(spots) || spots < 1 || spots > most) throw new Problem(`That budget is enough for ${most === 1 ? 'one person' : `1 to ${most} people`}.`)
    if (await money.available() < promised() + budget) throw new Problem('The test wallet can’t cover that budget right now. Try a smaller one.')
    const id = newId()
    db.run('INSERT INTO campaigns(id,owner,title,brief,source,rate,total,budget,created,host,sample,spots,share) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)', id, owner, title, brief, source, rate, total, budget, clock(), host, sample, spots, Math.floor(budget / spots))
    return id
  }
  // Nobody new can join. People who already have a spot keep it.
  function closeCampaign(owner, id) {
    const k = campaignOf(id); if (!k || k.owner !== owner) throw new Problem('That campaign isn’t yours.')
    db.run("UPDATE campaigns SET status='closed' WHERE id=?", id)
  }
  const codeFor = owner => 'grevit-' + createHash('sha256').update('code' + owner).digest('hex').slice(0, 8)
  const taken = id => db.get("SELECT COUNT(*) n FROM clips WHERE campaign=? AND status IN ('held','pending','earning','finished')", id).n
  const spotsLeft = k => Math.max(0, k.spots - taken(k.id))
  const capFor = (owner, k) => Math.min(k.share, rules.clipCap(cleanClips(owner), c.clipCaps))
  const mySpot = (owner, id) => db.get("SELECT * FROM clips WHERE campaign=? AND owner=? AND status IN ('held','pending','earning','finished') ORDER BY created DESC LIMIT 1", id, owner)
  // Taking a spot sets aside that person's part of the budget, so nobody else's views can use it up.
  function join(owner, campaignId) {
    const k = campaignOf(campaignId); if (!k || k.status !== 'open') throw new Problem('This campaign is closed.')
    if (k.owner === owner) throw new Problem('This is your own campaign.')
    const mine = mySpot(owner, k.id); if (mine?.status === 'held') return mine.id
    if (mine) throw new Problem('You already have a video in this campaign.')
    if (!spotsLeft(k)) throw new Problem('Every spot is taken. Try another campaign.')
    if (db.get("SELECT COUNT(*) n FROM clips WHERE owner=? AND status='held'", owner).n >= 3) throw new Problem('You’re holding three spots already. Post one of those videos first.')
    const id = newId()
    db.run("INSERT INTO clips(id,campaign,owner,kind,title,status,cap,created) VALUES(?,?,?,'youtube',?,'held',?,?)", id, k.id, owner, k.title, capFor(owner, k), clock())
    return id
  }
  function leave(owner, id) { db.run("UPDATE clips SET status='expired' WHERE id=? AND owner=? AND status='held'", id, owner) }
  function held(owner, id) {
    const clip = clipOf(id); if (!clip || clip.owner !== owner) throw new Problem('That spot isn’t yours.')
    if (clip.status === 'expired') throw new Problem('This spot ran out after 24 hours. Take a new one if there’s still room.')
    if (clip.status !== 'held') throw new Problem('This spot already has its video.')
    return clip
  }
  const start = (id, checked) => db.run("UPDATE clips SET status='earning', checked=?, started=?, ends=? WHERE id=?", checked, clock(), clock() + c.earnFor, id)
  // Someone posted the video themselves and pasted the link.
  async function submitLink(owner, id, link) {
    held(owner, id); const video = videoId(link); if (!video) throw new Problem('That doesn’t look like a YouTube link.')
    if (!c.youtubeKey) throw new Problem('YouTube isn’t connected on this server yet. You can still try a sample campaign.')
    if (db.get('SELECT 1 FROM clips WHERE video=?', video)) throw new Problem('That video was already submitted.')
    const found = (await youtube([video]).catch(e => { throw new Problem(e.plain ?? 'YouTube didn’t answer. Try again in a minute.') })).get(video), why = whyNot(found, codeFor(owner)); if (why) throw new Problem(why)
    held(owner, id)
    // Views it already had don't count, so nobody can submit an old viral video and collect.
    db.run("UPDATE clips SET status='pending', video=?, title=?, channel=?, baseline=?, tries=?, created=? WHERE id=?", video, found.title, found.channel, found.views, check ? 12 : 0, clock(), id)
  }
  // Grevit posted the video, so it already knows whose it is and what is in it.
  function posted(owner, id, { video, title, channel, answer, note = '' }) {
    held(owner, id); db.run("UPDATE clips SET status='pending', video=?, title=?, channel=?, note=?, checked=?, tries=?, created=? WHERE id=?", video, title, channel, note, answer === 'no' ? -1 : 0, answer === 'later' && check ? 12 : 0, clock(), id)
    if (answer === 'yes') start(id, 1)
  }
  async function submitClip(owner, campaignId, link) { const id = join(owner, campaignId); await submitLink(owner, id, link); return id }
  function decide(owner, id, yes) {
    const clip = clipOf(id), k = clip && campaignOf(clip.campaign)
    if (!k || k.owner !== owner) throw new Problem('Only the campaign owner can do that.')
    if (clip.status !== 'pending') throw new Problem('You already decided on this video. An approved video can’t be rejected later.')
    if (!yes) db.run("UPDATE clips SET status='declined' WHERE id=?", id)
    else if (clip.kind === 'youtube') start(id, 0)
    else db.run("UPDATE clips SET status='earning', started=?, ends=? WHERE id=?", clock(), replayEnd(clip.kind, clock()), id)
  }
  // On the first day a host can stop a video that only the automatic check has seen. What it earned so far stays with its maker.
  const canStop = clip => clip.kind === 'youtube' && clip.status === 'earning' && !!clip.checked && clock() < Math.min(clip.started + c.stopFor, clip.ends)
  function stop(owner, id) {
    const clip = clipOf(id), k = clip && campaignOf(clip.campaign)
    if (!k || k.owner !== owner) throw new Problem('Only the campaign owner can do that.')
    if (!canStop(clip)) throw new Problem('This video can’t be stopped anymore.')
    db.run('UPDATE clips SET ends=? WHERE id=?', clock(), id)
  }
  // A video used up its part and people are still watching, so the host adds more. Only new views use it.
  async function addMoney(owner, id, total) {
    const clip = clipOf(id), k = clip && campaignOf(clip.campaign), extra = rules.forClippers(total, c.feePercent)
    if (!k || k.owner !== owner) throw new Problem('Only the campaign owner can do that.')
    if (clip.status !== 'earning' || clock() >= clip.ends) throw new Problem('This video has finished earning.')
    if (await money.available() < promised() + extra) throw new Problem('The test wallet can’t cover that right now. Try less.')
    db.together(() => { db.run('UPDATE campaigns SET total=total+?, budget=budget+? WHERE id=?', total, extra, k.id); db.run('UPDATE clips SET cap=cap+?, full=0 WHERE id=?', extra, id) })
  }
  // Spots nobody used open up again, and nobody waits forever for an answer.
  function tidy() {
    const t = clock()
    db.run("UPDATE clips SET status='expired' WHERE status='held' AND created<?", t - c.holdFor)
    for (const clip of db.all("SELECT * FROM clips WHERE kind='youtube' AND status='pending' AND tries=0 AND created<?", t - c.answerFor)) clip.checked < 0 ? db.run("UPDATE clips SET status='declined' WHERE id=?", clip.id) : start(clip.id, 0)
  }
  // Pasted links are checked one at a time, in the background. If the checker can't be reached after twelve tries, the host decides.
  let looking = false
  async function checkLinks() {
    if (!check || looking) return
    const clip = db.get("SELECT * FROM clips WHERE status='pending' AND tries>0 AND check_at<=? ORDER BY created LIMIT 1", clock()); if (!clip) return
    looking = true
    try {
      const r = await check({ link: 'https://www.youtube.com/watch?v=' + clip.video, campaign: campaignOf(clip.campaign) })
      if (clipOf(clip.id).status !== 'pending') return
      db.run('UPDATE clips SET tries=0, note=?, checked=? WHERE id=?', r.answer === 'yes' ? '' : r.why, r.answer === 'no' ? -1 : 0, clip.id); if (r.answer === 'yes') start(clip.id, 1)
    } catch (e) { log('check:', e.message); db.run('UPDATE clips SET tries=tries-1, check_at=?, note=? WHERE id=?', clock() + 60_000, clip.tries === 1 ? 'Gemini stayed busy, so this one needs you.' : '', clip.id) } finally { looking = false }
  }
  const replayEnd = (kind, t) => t + (replays[kind].counts.length - 1) * c.replay.every
  // A sample clip: made-up views at high speed, but it goes through the same approval, payments and checks as a real one.
  function addSample(owner, campaignId, kind, { channel = 'You', status = 'pending' } = {}) {
    const k = campaignOf(campaignId), r = replays[kind]; if (!r) throw new Problem('Pick a sample clip.')
    if (!k || k.status !== 'open') throw new Problem('This campaign is closed.')
    if (db.get("SELECT COUNT(*) n FROM clips WHERE kind!='youtube' AND status IN ('earning','pending') AND campaign=? AND owner=?", campaignId, owner).n) throw new Problem('You already have a sample clip running here.')
    if (db.get("SELECT COUNT(*) n FROM clips WHERE kind!='youtube' AND status='earning'").n >= 18) throw new Problem('Many samples are running right now. Try again in a minute.')
    if (!spotsLeft(k)) throw new Problem('Every spot is taken. A new sample campaign will open in a few seconds.')
    const id = newId(), t = clock(), on = status === 'earning'
    db.run('INSERT INTO clips(id,campaign,owner,kind,title,channel,status,cap,created,started,ends) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
      id, k.id, owner, kind, k.title, channel, status, capFor(owner, k), t, on ? t : null, on ? replayEnd(kind, t) : null)
    return id
  }
  // A ready-made campaign for someone who wants to see the host side.
  async function sampleCampaign(owner) {
    const old = db.get("SELECT id FROM campaigns WHERE owner=? AND sample=1 AND status='open'", owner); if (old) return old.id
    const id = await createCampaign(owner, { title: 'Try my lemon cake', brief: 'Take a bite on camera and say what you really think.\nShow the box. 15 to 40 seconds.', source: '', rate: 1_000_000, total: 32_400_000, spots: 3, host: 'You', sample: 1 })
    addSample('sample:amaka' + id, id, 'honest', { channel: 'Amaka eats', status: 'earning' })
    addSample('sample:boost' + id, id, 'fake', { channel: 'viralboost99', status: 'earning' })
    addSample('sample:dre' + id, id, 'steady', { channel: 'Dre tries it' })
    return id
  }

  // A new view count for one clip.
  function count(clip, publicViews) {
    const t = clock(), k = campaignOf(clip.campaign), gained = Math.max(0, publicViews - clip.baseline)
    const room = Math.min(k.budget - spent(k.id), clip.cap - clip.now_owed - clip.locked_owed)
    const e = rules.newEarnings(clip.peak, gained, k.rate, c.instantPer1000, room), every = clip.kind === 'youtube' ? c.youtubeEvery : c.replay.every
    db.run('UPDATE clips SET views=?, peak=?, now_owed=now_owed+?, locked_owed=locked_owed+?, drip=drip+?, to_lock=to_lock+?, drip_until=?, drip_at=MAX(drip_at,?), missing=0, full=? WHERE id=?',
      gained, e.peak, e.addNow, e.addLocked, e.addNow, e.addLocked, e.addNow ? t + every : clip.drip_until, e.addNow && !clip.drip ? t : 0, e.full ? 1 : clip.full, clip.id)
  }
  let nextYouTube = 0
  async function readCounts() {
    const t = clock()
    // Sample campaigns have no person behind them, so they approve sample clips after a short wait.
    for (const clip of db.all("SELECT l.* FROM clips l JOIN campaigns k ON k.id=l.campaign WHERE k.owner='house' AND l.status='pending' AND l.kind!='youtube' AND l.created<?", t - 5000)) decide('house', clip.id, true)
    for (const clip of db.all("SELECT * FROM clips WHERE kind!='youtube' AND status='earning'")) {
      const list = replays[clip.kind].counts, step = Math.max(0, Math.min(list.length - 1, Math.floor((t - clip.started) / c.replay.every))) // a clip approved a moment ago can start just after `t`
      if (list[step] !== clip.views) count(clip, list[step])
    }
    if (!c.youtubeKey || t < nextYouTube) return
    const live = db.all("SELECT * FROM clips WHERE kind='youtube' AND status='earning'")
    // Stay well inside YouTube's free daily allowance of 10,000 requests.
    nextYouTube = t + Math.max(c.youtubeEvery, Math.ceil(live.length / 50) * 10_000)
    for (let i = 0; i < live.length; i += 50) {
      const part = live.slice(i, i + 50), found = await youtube(part.map(x => x.video))
      for (const clip of part) {
        const v = found.get(clip.video)
        if (v?.public && v.views !== null) { if (clock() < clip.ends || v.views - clip.baseline < clip.views) count(clip, v.views) }
        else if (clock() < clip.started + 15 * 60_000) continue // a new video can take a few minutes to show up
        else if (clip.missing >= 2) db.run('UPDATE clips SET views=0, missing=missing+1, ends=MIN(ends,?) WHERE id=?', clock(), clip.id) // gone three times in a row
        else db.run('UPDATE clips SET missing=missing+1 WHERE id=?', clip.id)
      }
    }
  }
  function planPayments(clip) {
    const t = clock(), over = t >= clip.ends
    if (clip.drip > 0) {
      const left = clip.drip_until - t, passed = t - clip.drip_at
      const amount = left <= 0 ? clip.drip : Math.floor(clip.drip * passed / (left + passed))
      if (amount >= CENT || (left <= 0 && amount > 0)) db.together(() => {
        db.run('UPDATE clips SET drip=drip-?, drip_at=? WHERE id=?', amount, t, clip.id); addPayment(clip.id, 'now', amount) })
    }
    if (clip.to_lock > 0) {
      const held = db.get("SELECT COALESCE(SUM(amount),0) s, MAX(created) last FROM payments WHERE clip=? AND kind='locked' AND state IN ('sending','locked')", clip.id)
      const busy = db.get("SELECT COUNT(*) n FROM payments WHERE kind='locked' AND state IN ('sending','locked')").n
      const due = clip.to_lock >= rules.lockSize(held.s) || over || t - (held.last ?? clip.started) > 6 * HOUR
      if (due && busy < MAX_LOCKS) db.together(() => {
        db.run('UPDATE clips SET to_lock=to_lock-? WHERE id=?', clip.to_lock, clip.id)
        addPayment(clip.id, 'locked', clip.to_lock, t + (clip.kind === 'youtube' ? c.lockFor : c.replay.lockFor)) })
    }
    for (const p of db.all("SELECT * FROM payments WHERE clip=? AND state='locked' AND release_at<=? ORDER BY release_at", clip.id, t)) db.together(() => {
      const now = clipOf(clip.id), real = Math.min(now.peak, rules.realViews(replays[clip.kind]?.report ?? null, now.views))
      const already = now.now_owed + db.get("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE clip=? AND ((kind='locked' AND state IN ('releasing','paid')) OR kind='rest')", clip.id).s
      const d = rules.finalCheck({ amount: p.amount, real, rate: campaignOf(clip.campaign).rate, alreadyPaid: already })
      if (d.back === 0) db.run("UPDATE payments SET state='releasing' WHERE id=?", p.id)
      else { db.run("UPDATE payments SET state='returning' WHERE id=?", p.id); db.run('UPDATE clips SET locked_owed=locked_owed-? WHERE id=?', d.back, clip.id); if (d.pay) addPayment(clip.id, 'rest', d.pay) }
    })
    const now = clipOf(clip.id)
    if (over && !now.drip && !now.to_lock && !db.get("SELECT 1 FROM payments WHERE clip=? AND state NOT IN ('paid','returned')", clip.id)) db.run("UPDATE clips SET status='finished' WHERE id=?", clip.id)
  }
  // Every step is written down before it is attempted, so a crash or a lost connection just means trying the same step again.
  async function move(p) {
    if (p.state === 'sending') { p.kind === 'locked' ? await money.lock(p) : await money.pay(p); db.run('UPDATE payments SET state=?, done=? WHERE id=?', p.kind === 'locked' ? 'locked' : 'paid', clock(), p.id) }
    if (p.state === 'releasing') { await money.release(p); db.run("UPDATE payments SET state='paid', done=? WHERE id=?", clock(), p.id) }
    if (p.state === 'returning') { await money.giveBack(p); db.run("UPDATE payments SET state='returned', done=? WHERE id=?", clock(), p.id) }
  }
  const paidTo = clip => db.get("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE clip=? AND state='paid'", clip).s
  const lockedFor = clip => db.get("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE clip=? AND state IN ('locked','releasing')", clip).s
  function remember(clip) {
    const now = clipOf(clip.id), last = db.get('SELECT * FROM points WHERE clip=? ORDER BY t DESC LIMIT 1', clip.id), paid = paidTo(clip.id), locked = lockedFor(clip.id)
    if (!last || last.views !== now.views || last.paid !== paid || last.locked !== locked) db.run('INSERT INTO points VALUES(?,?,?,?,?)', clip.id, clock(), now.views, paid, locked)
  }
  let running = false, problem = null
  async function tick() {
    if (running) return; running = true
    try {
      tidy(); checkLinks()
      await readCounts().catch(e => log('views:', e.message))
      const live = db.all("SELECT * FROM clips WHERE status='earning'")
      for (const clip of live) planPayments(clip)
      const results = await Promise.allSettled(live.map(async clip => {
        for (const p of db.all("SELECT * FROM payments WHERE clip=? AND state IN ('sending','releasing','returning') ORDER BY rowid LIMIT 4", clip.id)) await move(p)
        remember(clip) }))
      const bad = results.find(r => r.status === 'rejected'); problem = bad ? 'Payments are paused. They will continue from the same place.' : null
      if (bad) log('money:', bad.reason.message)
    } finally { running = false }
  }
  const balance = owner => db.get("SELECT COALESCE(SUM(p.amount),0) s FROM payments p JOIN clips l ON l.id=p.clip WHERE l.owner=? AND p.state='paid'", owner).s
    - db.get("SELECT COALESCE(SUM(amount),0) s FROM withdrawals WHERE owner=? AND state!='failed'", owner).s
  const leaving = new Set()
  // Money can go to a Fiber invoice, or straight to a wallet ID (its public key).
  async function readTarget(text) {
    const t = text.trim(), id = t.replace(/^0x/i, '').toLowerCase()
    if (/^0[23][0-9a-f]{64}$/.test(id)) return { wallet: id, amount: null }
    if (/^ck[tb]1/i.test(t)) throw new Problem('That’s a CKB address, and those can’t receive less than 61 CKB at a time. Use a Fiber invoice or wallet ID.')
    try { return { invoice: t, ...await money.readInvoice(t) } } catch (e) { throw new Problem(e.message.startsWith('parse_invoice') ? 'That isn’t a Fiber invoice or wallet ID.' : e.message) }
  }
  async function withdraw(owner, text, chosen) {
    if (leaving.has(owner)) throw new Problem('A withdrawal is already on its way.')
    leaving.add(owner)
    try {
      const to = await readTarget(text), amount = to.amount ?? chosen
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new Problem('Choose how much to withdraw.')
      if (chosen && chosen !== amount) throw new Problem('That invoice asks for a different amount.')
      if (amount > balance(owner)) throw new Problem('That’s more than you have.')
      if (to.invoice && db.get('SELECT 1 FROM withdrawals WHERE invoice=?', to.invoice)) throw new Problem('That invoice was already used.')
      if (to.wallet && !await money.canReach(to.wallet, amount)) throw new Problem('Grevit can’t reach that wallet right now. Check the ID, or use an invoice.')
      const id = newId(); db.run("INSERT INTO withdrawals VALUES(?,?,?,?,'sending',?)", id, owner, amount, to.invoice ?? `wallet:${to.wallet}:${id}`, clock())
      const ok = await money.withdraw({ id, ...to, amount }).catch(() => null) // null: not known yet, so the money stays reserved
      if (ok !== null) db.run('UPDATE withdrawals SET state=? WHERE id=?', ok ? 'paid' : 'failed', id)
      if (ok === false) throw new Problem('The payment didn’t go through. Your money is still here.')
      return { amount, sent: !!ok, ...(typeof ok === 'string' && { hash: ok }) } // the hash is proof of payment on the Fiber Network
    } finally { leaving.delete(owner) }
  }
  // Finish withdrawals that were interrupted.
  async function resumeWithdrawals() {
    for (const w of db.all("SELECT * FROM withdrawals WHERE state='sending'")) if (!leaving.has(w.owner)) try {
      const wallet = w.invoice.match(/^wallet:([0-9a-f]+):/)?.[1], ok = await money.withdraw({ id: w.id, amount: w.amount, ...(wallet ? { wallet } : { invoice: w.invoice, hash: (await money.readInvoice(w.invoice)).hash }) })
      db.run('UPDATE withdrawals SET state=? WHERE id=?', ok ? 'paid' : 'failed', w.id) } catch (e) { log('withdrawal:', e.message) }
  }
  return { tick, createCampaign, closeCampaign, join, leave, held, submitLink, posted, submitClip, decide, stop, canStop, addMoney, spotsLeft, capFor, mySpot, addSample, sampleCampaign, withdraw, readTarget, resumeWithdrawals, balance, spent, promised, paidTo, lockedFor, codeFor, cleanClips, problem: () => problem }
}
