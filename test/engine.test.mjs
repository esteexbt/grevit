import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../server/store.mjs'
import { createEngine } from '../server/engine.mjs'
import { practiceMoney } from '../server/money.mjs'
import { config } from '../server/config.mjs'
const D = 1e6
function world({ failEvery = 0, available = 1e4 * D, crawl = 0 } = {}) {
  let t = 1e12,
    calls = 0
  const seen = new Map(),
    logs = [],
    videos = new Map(),
    store = openStore(':memory:')
  const flaky = fn => async p => {
    if (failEvery && ++calls % failEvery === 0) {
      if (calls % 2) fn(p)
      throw Error('node went away')
    }
    fn(p)
  }
  // Like the real node: doing the same step twice for one hash changes nothing.
  const set = (p, s) => {
    if (seen.get(p.hash)?.s !== s) seen.set(p.hash, { s, a: p.amount })
  }
  const money = {
    ...practiceMoney(),
    available: async () => available,
    pay: flaky(p => set(p, 'paid')),
    lock: flaky(p => {
      if (!seen.has(p.hash)) set(p, 'locked')
    }),
    release: flaky(p => set(p, 'paid')),
    giveBack: flaky(p => set(p, 'returned'))
  }
  const engine = createEngine({
    store,
    money,
    clock: () => (t += crawl),
    log: (...m) => logs.push(m.join(' ')),
    config: { ...config, youtubeKey: 'k' },
    youtube: async ids =>
      new Map(
        ids
          .filter(i => videos.has(i))
          .map(i => [
            i,
            {
              public: true,
              seconds: 30,
              paidLabel: true,
              title: 'x',
              channel: 'y',
              description: engine.codeFor('clipper'),
              views: videos.get(i)
            }
          ])
      )
  })
  const sum = s => [...seen.values()].filter(x => x.s === s).reduce((a, x) => a + x.a, 0)
  return {
    store,
    engine,
    money,
    videos,
    sum,
    logs,
    run: async (ms, step = 500) => {
      for (let i = 0; i < ms; i += step) {
        t += step
        await engine.tick()
      }
    }
  }
}
const house = w => w.engine.createCampaign('boss', { title: 'h', brief: '', source: 'https://x.y', rate: D, total: 108 * D, spots: 10 })
const go = { status: 'earning' }
// Takes a spot and pastes a link, the way a person does it in two steps.
const submit = async (w, owner, campaign, link) => {
  const id = w.engine.join(owner, campaign)
  await w.engine.submitLink(owner, id, link)
  return id
}
test('honest replay is paid in full, fake replay is not', async () => {
  const w = world()
  const k = await house(w)
  const a = w.engine.addSample('a', k, 'honest', go),
    b = w.engine.addSample('b', k, 'fake', go)
  await w.run(90_000)
  assert.equal(w.store.get('SELECT status s FROM clips WHERE id=?', a).s, 'finished')
  assert.equal(w.store.get('SELECT status s FROM clips WHERE id=?', b).s, 'finished')
  assert.equal(w.engine.moved(a).paid, 9.4 * D)
  assert.equal(w.engine.moved(b).paid, 1.88 * D)
  assert.ok(w.engine.moved(b).paid < 9.4 * 0.232 * D)
})
test('a node that keeps failing never causes a double or lost payment', async () => {
  for (const failEvery of [2, 3, 5, 7]) {
    const w = world({ failEvery })
    const k = await house(w)
    const a = w.engine.addSample('a', k, 'honest', go)
    await w.run(400_000)
    assert.equal(w.engine.moved(a).paid, 9.4 * D, 'every ' + failEvery)
    assert.equal(w.sum('paid'), 9.4 * D)
    assert.equal(w.sum('locked'), 0)
  }
})
async function real(w, start = 50_000) {
  w.videos.set('abcdefghijk', start)
  const k = await w.engine.createCampaign('boss', { title: 't', brief: '', source: 'https://x.y', rate: D, total: 108 * D, spots: 10 })
  const id = await submit(w, 'clipper', k, 'https://youtu.be/abcdefghijk')
  return { k, id }
}
test('views from before the submission earn nothing, and approval cannot be undone', async () => {
  const w = world(),
    { id } = await real(w)
  w.engine.decide('boss', id, true)
  assert.throws(() => w.engine.decide('boss', id, false), /already decided/)
  await w.run(300_000, 5000)
  assert.equal(w.engine.moved(id).paid, 0)
  w.videos.set('abcdefghijk', 52_000)
  await w.run(300_000, 5000)
  assert.equal(w.engine.moved(id).paid, 0.4 * D)
})
test('same video twice, wrong owner, unapproved clip', async () => {
  const w = world(),
    { k, id } = await real(w)
  await assert.rejects(submit(w, 'other', k, 'https://youtu.be/abcdefghijk'), /already submitted/)
  await assert.rejects(submit(w, 'clipper', k, 'https://youtu.be/abcdefghijk'), /already have a video/)
  assert.throws(() => w.engine.decide('stranger', id, true), /Only the campaign owner/)
  w.videos.set('abcdefghijk', 90_000)
  await w.run(120_000, 5000)
  assert.equal(w.engine.moved(id).paid, 0)
})
test('a removed video loses its locked money, and YouTube trimming views trims the pay', async () => {
  for (const [end, want] of [
    [null, 0.4],
    [51_000, 1]
  ]) {
    const w = world(),
      { id } = await real(w)
    w.engine.decide('boss', id, true)
    w.videos.set('abcdefghijk', 52_000)
    await w.run(600_000, 5000)
    end ? w.videos.set('abcdefghijk', end) : w.videos.delete('abcdefghijk')
    await w.run(11 * 86400_000, 600_000)
    assert.equal(w.engine.moved(id).paid, want * D)
    assert.equal(w.store.get('SELECT status s FROM clips WHERE id=?', id).s, 'finished')
  }
})
test('a new clipper is limited to $10, and a campaign needs real money behind it', async () => {
  const w = world(),
    { id } = await real(w)
  w.engine.decide('boss', id, true)
  w.videos.set('abcdefghijk', 900_000)
  await w.run(11 * 86400_000, 600_000)
  assert.equal(w.engine.moved(id).paid, 10 * D)
  assert.equal(w.engine.cleanClips('clipper'), 1)
  await assert.rejects(
    world({ available: 5 * D }).engine.createCampaign('b', { title: 't', brief: '', source: '', rate: D, total: 108 * D, spots: 10 }),
    /can’t cover/
  )
})
test('a host tries the sample campaign: fake views are returned, the waiting clip earns only after a yes', async () => {
  const w = world(),
    k = await w.engine.sampleCampaign('me'),
    by = s => w.store.get('SELECT * FROM clips WHERE campaign=? AND kind=?', k, s)
  assert.equal(await w.engine.sampleCampaign('me'), k)
  await w.run(90_000)
  assert.equal(w.engine.moved(by('honest').id).paid, 9.4 * D)
  assert.equal(w.engine.moved(by('fake').id).paid, 1.88 * D)
  assert.equal(w.engine.moved(by('steady').id).paid, 0)
  assert.throws(() => w.engine.decide('someone', by('steady').id, true), /Only the campaign owner/)
  w.engine.decide('me', by('steady').id, true)
  await w.run(90_000)
  assert.equal(w.engine.moved(by('steady').id).paid, 5 * D)
})

test('a clip approved in the middle of a count starts cleanly, even when the clock moves on', async () => {
  const w = world({ crawl: 1 }),
    k = await w.engine.createCampaign('house', { title: 'h', brief: '', source: 'https://x.y', rate: D, total: 108 * D, spots: 10 }),
    id = w.engine.addSample('a', k, 'honest')
  await w.run(120_000)
  assert.deepEqual(w.logs, [])
  assert.equal(w.engine.moved(id).paid, 9.4 * D)
})
test('a withdrawal: chosen amount to a wallet, fixed amount for an invoice, never twice after a crash', async () => {
  const w = world(),
    k = await house(w)
  w.engine.addSample('a', k, 'honest', go)
  await w.run(90_000)
  const me = '02' + 'ab'.repeat(32),
    sent = []
  let crash = false,
    reach = true
  Object.assign(w.money, {
    canReach: async () => reach,
    readInvoice: async t => {
      if (!t.startsWith('fib')) throw Error('parse_invoice: bad')
      return { amount: t === 'fibopen' ? null : 3 * D, hash: 'h' + t }
    },
    withdraw: async p => {
      if (crash) throw Error('lost')
      sent.push(p)
      return true
    }
  })
  assert.deepEqual(await w.engine.withdraw('a', me, 2.5 * D), { amount: 2.5 * D, sent: true })
  assert.equal(sent[0].wallet, me)
  assert.equal(w.engine.balance('a'), 6.9 * D)
  await w.engine.withdraw('a', 'fib3')
  assert.equal(w.engine.balance('a'), 3.9 * D)
  await assert.rejects(w.engine.withdraw('a', 'fib3'), /already used/)
  await assert.rejects(w.engine.withdraw('a', 'fibx', 1 * D), /different amount/)
  await w.engine.withdraw('a', 'fibopen', 0.4 * D)
  assert.equal(sent.at(-1).amount, 0.4 * D)
  await assert.rejects(w.engine.withdraw('a', me, 50 * D), /more than you have/)
  await assert.rejects(w.engine.withdraw('a', me), /how much/)
  await assert.rejects(w.engine.withdraw('a', me, -1), /how much/)
  await assert.rejects(w.engine.withdraw('a', 'junk', D), /isn’t a Fiber/)
  await assert.rejects(w.engine.withdraw('a', 'ckt1abc', D), /61 CKB/)
  reach = false
  await assert.rejects(w.engine.withdraw('a', me, D), /can’t reach/)
  reach = true
  assert.equal(w.engine.balance('a'), 3.5 * D)
  crash = true
  assert.equal((await w.engine.withdraw('a', me, D)).sent, false)
  assert.equal(w.engine.balance('a'), 2.5 * D)
  crash = false
  const id = w.store.get("SELECT id FROM withdrawals WHERE state='sending'").id
  await w.engine.resumeWithdrawals()
  assert.equal(sent.at(-1).id, id)
  assert.equal(sent.at(-1).wallet, me)
  assert.equal(w.engine.balance('a'), 2.5 * D)
})
const small = (w, o = {}) => w.engine.createCampaign('boss', { title: 't', brief: 'b', source: '', rate: D, total: 5 * D, ...o }),
  state = (w, id) => w.store.get('SELECT * FROM clips WHERE id=?', id)
test('a small budget has few spots, and one huge video can’t touch anyone else’s part', async () => {
  const w = world(),
    k = await small(w)
  await assert.rejects(small(w, { spots: 3 }), /1 to 2 people/)
  await assert.rejects(small(w, { spots: 0 }), /people/)
  await assert.rejects(small(w, { spots: NaN }), /people/)
  const a = w.engine.join('a', k),
    b = w.engine.join('b', k)
  assert.throws(() => w.engine.join('c', k), /Every spot/)
  assert.throws(() => w.engine.join('boss', k), /your own/)
  assert.equal(w.engine.join('a', k), a)
  for (const [o, id, v] of [
    ['a', a, 'a'.repeat(11)],
    ['b', b, 'b'.repeat(11)]
  ]) {
    w.videos.set(v, 0)
    w.engine.posted(o, id, { video: v, title: 'x', channel: 'y', answer: 'yes' })
  }
  w.videos.set('a'.repeat(11), 100_000_000)
  await w.run(120_000, 5000)
  w.videos.set('b'.repeat(11), 2000)
  await w.run(11 * 86400_000, 600_000)
  const share = Math.floor(Math.floor((5 * D) / 1.08) / 2)
  assert.equal(w.engine.moved(a).paid, share)
  assert.equal(w.engine.moved(b).paid, 2 * D)
  assert.ok(w.sum('paid') <= (5 * D) / 1.08)
})
test('an unused spot opens up again after 24 hours, and a used one can’t be taken twice', async () => {
  const w = world(),
    k = await small(w, { spots: 1 }),
    a = w.engine.join('a', k)
  await w.run(23 * 3600_000, 600_000)
  assert.equal(w.engine.join('a', k), a)
  assert.throws(() => w.engine.join('b', k), /Every spot/)
  await w.run(2 * 3600_000, 600_000)
  assert.equal(state(w, a).status, 'expired')
  await assert.rejects(w.engine.submitLink('a', a, 'https://youtu.be/abcdefghijk'), /ran out/)
  const b = w.engine.join('b', k)
  w.engine.leave('b', b)
  w.engine.join('a', k)
})
test('a closed campaign still honours the spots it gave out', async () => {
  const w = world(),
    k = await small(w),
    a = w.engine.join('a', k)
  w.engine.closeCampaign('boss', k)
  assert.ok(w.engine.promised() > 4 * D)
  assert.throws(() => w.engine.join('b', k), /closed/)
  w.engine.posted('a', a, { video: 'v', title: 'x', channel: 'y', answer: 'yes' })
  assert.equal(state(w, a).status, 'earning')
})
test('the automatic check: yes starts it, no waits for the host, silence is settled after 48 hours', async () => {
  const w = world(),
    k = await small(w, { total: 20 * D }),
    put = (who, answer) => {
      const id = w.engine.join(who, k)
      w.engine.posted(who, id, { video: 'v' + who, title: 'x', channel: 'y', answer, note: 'n' })
      w.videos.set('v' + who, 0)
      return id
    }
  const y = put('a', 'yes'),
    n = put('b', 'no'),
    u = put('c', 'unsure'),
    h = put('d', 'no')
  assert.deepEqual(
    [y, n, u].map(i => state(w, i).status),
    ['earning', 'pending', 'pending']
  )
  w.engine.decide('boss', h, true)
  assert.equal(w.engine.canStop(state(w, h)), false)
  assert.throws(() => w.engine.stop('a', y), /Only the campaign owner/)
  w.videos.set('va', 1000)
  await w.run(60_000, 5000)
  w.engine.stop('boss', y)
  w.videos.set('va', 2000)
  await w.run(49 * 3600_000, 600_000)
  assert.deepEqual(
    [n, u].map(i => state(w, i).status),
    ['declined', 'earning']
  )
  await w.run(4 * 86400_000, 600_000)
  assert.equal(w.engine.moved(y).paid, 1 * D)
  assert.equal(state(w, y).status, 'finished')
})
test('adding money pays only for new views', async () => {
  const w = world(),
    k = await small(w, { spots: 1 }),
    a = w.engine.join('a', k)
  w.engine.posted('a', a, { video: 'v', title: 'x', channel: 'y', answer: 'yes' })
  w.videos.set('v', 50_000)
  await w.run(120_000, 5000)
  assert.equal(state(w, a).full, 1)
  const before = state(w, a),
    owed = c => c.now_owed + c.locked_owed
  await assert.rejects(w.engine.addMoney('a', a, 5 * D), /Only/)
  await w.engine.addMoney('boss', a, 10.8 * D)
  await w.run(120_000, 5000)
  assert.equal(owed(state(w, a)), owed(before))
  w.videos.set('v', 53_000)
  await w.run(120_000, 5000)
  assert.equal(owed(state(w, a)), owed(before) + 3 * D)
})
test('when the check is down, the video is checked again by itself and then starts earning', async () => {
  const t = { now: 1e12 },
    store = openStore(':memory:')
  let busy = 3
  const e = createEngine({
    store,
    money: practiceMoney(),
    clock: () => t.now,
    log: () => {},
    config: { ...config, youtubeKey: '' },
    check: async () => {
      if (busy-- > 0) throw Error('busy')
      return { answer: 'yes', why: '' }
    }
  })
  const k = await e.createCampaign('boss', { title: 't', brief: 'b', source: '', rate: D, total: 5 * D }),
    id = e.join('a', k)
  e.posted('a', id, { video: 'v', title: 'x', channel: 'y', answer: 'later' })
  assert.equal(store.get('SELECT tries n FROM clips WHERE id=?', id).n, 12)
  for (let i = 0; i < 12; i++) {
    t.now += 61_000
    await e.tick()
    await new Promise(setImmediate)
  }
  assert.equal(store.get('SELECT status s FROM clips WHERE id=?', id).s, 'earning')
})
const spend = (w, total, o = {}) =>
  w.engine.createCampaign('boss', { title: 't', brief: 'b', source: '', rate: D, total: total * D, pay: true, ...o })
test('a host needs money first: free test money pays before the wallet, and what nobody earned comes back', async () => {
  const w = world(),
    f = () => w.engine.funds('boss').free,
    b = () => w.engine.balance('boss')
  let in1 = 'Open'
  await assert.rejects(spend(w, 20), /Add money/)
  w.engine.takeGift('boss')
  assert.throws(() => w.engine.takeGift('boss'), /already got/)
  assert.equal(f(), 100 * D)
  assert.equal(b(), 0)
  Object.assign(w.money, {
    outside: async () => ({ canLeave: true, room: 60 * D }),
    askFor: async p => 'fib' + p.amount,
    arrived: async () => in1
  })
  await assert.rejects(w.engine.deposit('boss', 61 * D), /up to \$60/)
  const d = await w.engine.deposit('boss', 50 * D)
  assert.equal((await w.engine.deposit('boss', 50 * D)).id, d.id)
  await w.engine.watchDeposits()
  assert.equal(b(), 0)
  in1 = 'Paid'
  await w.engine.watchDeposits()
  await w.engine.watchDeposits()
  assert.equal(b(), 50 * D)
  assert.equal(w.engine.depositOf('boss', d.id).state, 'paid')
  assert.throws(() => w.engine.depositOf('other', d.id), /doesn’t exist/)
  await assert.rejects(w.engine.withdraw('boss', d.invoice, D), /adding money/)
  const k = await spend(w, 108, { spots: 10 })
  assert.equal(f(), 0)
  assert.equal(b(), 42 * D)
  await assert.rejects(spend(w, 43), /You have \$42.00/)
  assert.throws(() => w.engine.takeGift('boss'), /already got/) // used up, but not a day later yet
  w.engine.addSample('a', k, 'honest', go)
  await w.run(90_000)
  assert.equal(b(), 42 * D)
  assert.equal(w.engine.closeCampaign('boss', k).back, 108 * D - 9.4 * 1.08 * D)
  assert.equal(b(), 50 * D)
  assert.equal(f(), 100 * D - 9.4 * 1.08 * D)
})
test('two campaigns started at the same moment can’t spend the same money', async () => {
  const w = world()
  w.engine.takeGift('boss')
  const r = await Promise.allSettled([spend(w, 80), spend(w, 80)])
  assert.deepEqual(
    r.map(x => x.status),
    ['fulfilled', 'rejected']
  )
  assert.equal(w.engine.funds('boss').free, 20 * D)
})
test('money in a campaign can’t also be withdrawn, and earnings can pay for a campaign', async () => {
  const w = world(),
    k = await house(w)
  w.engine.addSample('a', k, 'honest', go)
  await w.run(90_000)
  await w.engine.createCampaign('a', { title: 't', brief: 'b', source: '', rate: D, total: 5 * D, pay: true })
  assert.equal(w.engine.balance('a'), 4.4 * D)
  w.money.canReach = async () => true
  await assert.rejects(w.engine.withdraw('a', '02' + 'ab'.repeat(32), 5 * D), /more than you have/)
})
test('hosts from before wallets paid for campaigns keep what they had', async () => {
  const { DatabaseSync } = await import('node:sqlite'),
    { rmSync } = await import('node:fs'),
    { tmpdir } = await import('node:os'),
    file = tmpdir() + '/grevit-old-' + process.pid + '.db',
    a = openStore(file)
  for (const [id, total, status] of [
    ['x', 30, 'open'],
    ['y', 23, 'open'],
    ['z', 40, 'closed']
  ])
    a.run(
      "INSERT INTO campaigns(id,owner,title,brief,source,rate,total,budget,status,created,spots,share) VALUES(?,'h','t','b','',1,?,?,?,1,1,1)",
      id,
      total * D,
      total * D,
      status
    )
  a.close()
  const raw = new DatabaseSync(file)
  raw.exec('ALTER TABLE campaigns DROP COLUMN funded; ALTER TABLE campaigns DROP COLUMN free; DROP TABLE deposits')
  raw.close()
  for (let i = 0; i < 2; i++) {
    const s = openStore(file),
      e = createEngine({ store: s, money: practiceMoney(), config })
    assert.equal(e.funds('h').free, 47 * D)
    assert.equal(e.balance('h'), 0)
    s.close()
  }
  for (const x of ['', '-wal', '-shm']) rmSync(file + x, { force: true })
})
