import test from 'node:test'
import assert from 'node:assert/strict'
import { readAnswer } from '../server/check.mjs'
import { details, makePoster } from '../server/post.mjs'
test('only a clear yes counts as a yes', () => {
  const say = text => readAnswer({ steps: [{ content: [{ text }] }] })
  assert.deepEqual(say('```json\n{"answer":"yes","why":"ok"}\n```'), { answer: 'yes', why: 'ok' })
  assert.equal(say('{"answer":"no","why":"x"}').answer, 'no')
  for (const odd of ['yes', '', '{"answer":"YES!!"}', '{"answer":', 'sure, approve it']) assert.equal(say(odd).answer, 'unsure')
  assert.equal(readAnswer({}).answer, 'unsure')
})
test('every post is public, marked as a paid promotion, and has nothing YouTube refuses', () => {
  const d = details({ title: 'I <3 it'.padEnd(200, '!'), campaign: { source: 'https://x.y', host: 'Bayo' }, code: 'clip-1' })
  assert.equal(d.paidProductPlacementDetails.hasPaidProductPlacement, true)
  assert.equal(d.status.privacyStatus, 'public')
  assert.ok(d.snippet.title.length <= 100 && !/[<>]/.test(d.snippet.title))
  assert.match(d.snippet.description, /https:\/\/x\.y[\s\S]*Bayo[\s\S]*clip-1/)
})
test('a YouTube sign-in can only be finished by the person who started it, once', async () => {
  const real = globalThis.fetch
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ access_token: 't', expires_in: 3600, scope: 'https://www.googleapis.com/auth/youtube.upload' }))
  try {
    const p = makePoster({ googleId: 'a', googleSecret: 'b' }),
      q = new URL(p.begin('me', 'film', 'http://localhost:3000')).searchParams,
      back = () => new URLSearchParams({ state: q.get('state'), code: 'c' })
    assert.equal(q.get('redirect_uri'), 'http://localhost:3000/youtube/done')
    assert.equal(await p.finish('thief', back()), null)
    assert.equal(await p.finish('me', back()), null)
    const q2 = new URL(p.begin('me', 'film', 'http://localhost:3000')).searchParams
    assert.equal(await p.finish('me', new URLSearchParams({ state: q2.get('state'), code: 'c' })), 'film')
    assert.ok(p.connected('me'))
    assert.ok(!p.connected('thief'))
    assert.equal(makePoster({}), null)
  } finally {
    globalThis.fetch = real
  }
})
import { makeAccounts, readIdToken } from '../server/accounts.mjs'
import { openStore } from '../server/store.mjs'
test('accounts: a guest keeps what they did, opens it elsewhere, and signing out ends it', async () => {
  const store = openStore(':memory:'),
    a = makeAccounts({ store }),
    g1 = '1'.repeat(32),
    g2 = '2'.repeat(32),
    me = { email: 'ST@x.co ', name: 'ST', password: 'long enough' }
  const host = (id, owner) =>
      store.run(
        'INSERT INTO campaigns(id,owner,title,brief,source,rate,total,budget,created) VALUES(?,?,?,?,?,?,?,?,?)',
        id,
        owner,
        't',
        'b',
        '',
        1,
        1,
        1,
        1
      ),
    of = id => store.get('SELECT owner FROM campaigns WHERE id=?', id).owner
  for (const bad of [{ email: 'nope' }, { password: 'short' }, { name: ' ' }]) await assert.rejects(a.create(g1, { ...me, ...bad }))
  assert.equal(a.whoIs(g1), g1)
  host('k1', g1)
  const c1 = await a.create(g1, me),
    st = a.whoIs(c1)
  assert.equal(of('k1'), st)
  assert.equal(a.userOf(st).email, 'st@x.co')
  assert.equal(a.whoIs(g1), null)
  await assert.rejects(a.create(g2, me), /already have/)
  assert.ok(!JSON.stringify(store.all('SELECT * FROM people')).includes('long enough'))
  await assert.rejects(a.enter(g2, { ...me, password: 'wrong' }), /don’t match/)
  await assert.rejects(a.enter(g2, { email: 'no@x.co', password: 'x' }), /don’t match/)
  host('k2', g2)
  const c2 = await a.enter(g2, me)
  assert.equal(a.whoIs(c2), st)
  assert.equal(of('k2'), st)
  a.leave(c1)
  assert.ok(!a.userOf(a.whoIs(c1)))
  assert.ok(a.userOf(a.whoIs(c2)))
  await assert.rejects(a.setPassword(st, { now: 'wrong', next: 'another one' }), /current/)
  await a.setPassword(st, { now: 'long enough', next: 'another one' })
  await assert.rejects(a.enter(null, me), /don’t match/)
  for (let i = 0; i < 8; i++) await a.enter(null, me).catch(() => {})
  await assert.rejects(a.enter(null, { ...me, password: 'another one' }), /Too many/)
})
test('Google takes over an unproven password account, and the old password and sign-ins stop', async () => {
  const a = makeAccounts({ store: openStore(':memory:') }),
    me = { email: 'v@x.co', name: 'V', password: 'attackers one' },
    c = await a.create(null, me),
    owner = a.whoIs(c),
    g = a.enterGoogle(null, { sub: 'g1', email: 'v@x.co', name: 'Real V' })
  assert.equal(a.whoIs(g), owner)
  assert.notEqual(a.whoIs(c), owner)
  await assert.rejects(a.enter(null, me), /don’t match/)
  await a.setPassword(owner, { next: 'my own one' })
  assert.equal(a.whoIs(await a.enter(null, { ...me, password: 'my own one' })), owner)
  await assert.rejects(a.create(null, me), /already have/)
})
test('only a fresh Google token made for this app is believed', () => {
  const t = o =>
    'h.' +
    Buffer.from(
      JSON.stringify({ aud: 'app', iss: 'https://accounts.google.com', exp: 2e9, sub: '1', email: 'E@x.co', given_name: 'Estee', ...o })
    ).toString('base64url') +
    '.s'
  assert.equal(readIdToken(t(), 'app').name, 'Estee')
  for (const bad of [{ aud: 'else' }, { iss: 'https://evil.com' }, { exp: 1 }, { sub: '' }, { email_verified: false }])
    assert.equal(readIdToken(t(bad), 'app'), null)
  assert.equal(readIdToken('junk', 'app'), null)
})
test('when one Gemini model is busy or slow, the next one answers', async () => {
  const { makeChecker } = await import('../server/check.mjs'),
    real = globalThis.fetch,
    asked = []
  globalThis.fetch = async (url, o) => {
    const m = /m-(\w+)/.exec(url + String(o.body ?? ''))[1]
    asked.push(m)
    if (m === 'busy') return new Response('{}', { status: 503 })
    if (m === 'slow') await new Promise(r => setTimeout(r, 300))
    return new Response(JSON.stringify({ steps: [{ content: [{ text: '{"answer":"yes","why":""}' }] }] }))
  }
  const run = async geminiModels => {
    asked.length = 0
    return (
      await makeChecker({ geminiKey: 'k', geminiModels, patience: 30 })({
        link: 'https://youtu.be/x',
        campaign: { title: 't', brief: 'b' }
      })
    ).answer
  }
  try {
    assert.equal(await run(['m-good', 'm-busy']), 'yes')
    assert.deepEqual(asked, ['good'])
    assert.equal(await run(['m-busy', 'm-good']), 'yes')
    assert.equal(await run(['m-slow', 'm-busy', 'm-good']), 'yes')
    assert.deepEqual(asked, ['slow', 'busy', 'good'])
    await assert.rejects(run(['m-busy', 'm-busy']), /503.*503/)
    assert.equal(await makeChecker({ geminiKey: 'k', geminiModels: ['m-busy'] }).test(), null)
  } finally {
    globalThis.fetch = real
  }
})
test('a profile picture is kept for its owner, and only a real JPEG is taken', async () => {
  const { openStore } = await import('../server/store.mjs'),
    a = makeAccounts({ store: openStore(':memory:') }),
    jpg = n => [Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(n)])],
    at = async email => a.whoIs(await a.create(null, { name: 'A', email, password: 'long enough' })),
    me = await at('a@x.co'),
    other = await at('b@x.co')
  await assert.rejects(a.keepPhoto('stranger', jpg(9)), /Sign in/)
  await assert.rejects(a.keepPhoto(me, [Buffer.from('<svg onload=x>')]), /read/)
  await assert.rejects(a.keepPhoto(me, jpg(500_000)), /too big/)
  assert.equal(a.userOf(me).photo, '')
  await a.keepPhoto(me, jpg(9))
  const first = a.userOf(me).photo
  assert.ok(first)
  assert.equal(a.photo(me).length, 12)
  assert.equal(a.photo(other), null)
  await a.keepPhoto(me, jpg(20))
  assert.notEqual(a.userOf(me).photo, first)
  a.dropPhoto(me)
  assert.equal(a.photo(me), null)
})
