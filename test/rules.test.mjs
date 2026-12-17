import test from 'node:test'
import assert from 'node:assert/strict'
import * as r from '../server/rules.mjs'
import { videoId, whyNot, replays, readYouTube } from '../server/views.mjs'
const D = 1e6,
  now = 0.2 * D
test('1,000 views at $1: 20 cents now, 80 cents locked', () => {
  const e = r.newEarnings(0, 1000, D, now, 99 * D)
  assert.equal(e.addNow, 0.2 * D)
  assert.equal(e.addLocked, 0.8 * D)
})
test('a count that drops and recovers pays nothing extra', () => {
  const e = r.newEarnings(5000, 3000, D, now, 99 * D)
  assert.equal(e.peak, 5000)
  assert.equal(r.newEarnings(e.peak, 5000, D, now, 99 * D).addNow, 0)
})
test('never promises more than there is room for', () => {
  const e = r.newEarnings(0, 1e6, D, now, 3 * D)
  assert.equal(e.addNow + e.addLocked, 3 * D)
  assert.ok(e.full)
})
test('the part paid now stays below 23 cents per 1,000 at any rate', () => {
  for (const rate of [0.1, 0.5, 1, 3, 10]) assert.ok(r.splitRate(rate * D, now).now <= 0.2 * D)
})
test('outside views count only next to real ones', () => {
  assert.equal(r.realViews(replays.fake.report, 9400), 75)
  assert.equal(r.realViews(replays.honest.report, 9400), 9400)
})
test('final check pays what is real and returns the rest', () => {
  assert.deepEqual(r.finalCheck({ amount: 8 * D, real: 6000, rate: D, alreadyPaid: 2 * D }), { pay: 4 * D, back: 4 * D })
})
test('locks stay few, even for a big clip', () => {
  let locked = 0,
    n = 0
  while (locked < 1000 * D) {
    locked += r.lockSize(locked)
    n++
  }
  assert.ok(n < 50, String(n))
})
test('fee comes on top', () => {
  const b = r.forClippers(108 * D, 8)
  assert.equal(b, 100 * D)
})
test('YouTube links', () => {
  for (const u of [
    'https://youtube.com/shorts/abcdefghijk?si=x',
    'https://youtu.be/abcdefghijk',
    'https://www.youtube.com/watch?v=abcdefghijk'
  ])
    assert.equal(videoId(u), 'abcdefghijk')
  for (const u of ['https://evil.com/shorts/abcdefghijk', 'hello', 'https://youtube.com/shorts/<script>']) assert.equal(videoId(u), null)
})
test('a clip must be public, short, yours and labelled', () => {
  const v = { public: true, views: 1, seconds: 30, description: 'x pv-1', paidLabel: true }
  assert.equal(whyNot(v, 'pv-1'), null)
  for (const bad of [{ public: false }, { views: null }, { seconds: 901 }, { description: '' }, { paidLabel: false }])
    assert.ok(whyNot({ ...v, ...bad }, 'pv-1'))
})
test('YouTube refusals are explained, and a good answer is read correctly', async () => {
  const real = globalThis.fetch,
    say = (status, body) => {
      globalThis.fetch = async () => new Response(JSON.stringify(body), { status })
    },
    plain = () =>
      readYouTube('k', ['a']).then(
        () => null,
        e => e.plain
      )
  try {
    say(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } })
    assert.match(await plain(), /doesn’t recognise the key/)
    say(403, { error: { errors: [{ reason: 'accessNotConfigured' }] } })
    assert.match(await plain(), /switched off/)
    say(403, { error: { errors: [{ reason: 'quotaExceeded' }] } })
    assert.match(await plain(), /limit is used up/)
    say(200, {
      items: [
        {
          id: 'a',
          snippet: { title: 't', channelTitle: 'c', description: 'clip-1' },
          statistics: { viewCount: '1234' },
          status: { privacyStatus: 'public' },
          contentDetails: { duration: 'PT1M5S' },
          paidProductPlacementDetails: { hasPaidProductPlacement: true }
        }
      ]
    })
    assert.deepEqual((await readYouTube('k', ['a'])).get('a'), {
      title: 't',
      channel: 'c',
      description: 'clip-1',
      views: 1234,
      public: true,
      seconds: 65,
      paidLabel: true
    })
  } finally {
    globalThis.fetch = real
  }
})
test('a burst of views past the limit still locks most of the money', () => {
  const e = r.newEarnings(0, 1e6, D, now, 2.31 * D)
  assert.ok(e.addNow <= 0.2 * 2.31 * D)
  assert.equal(e.addNow + e.addLocked, 2.31 * D)
  assert.equal(r.newEarnings(1e6, 2e6, D, now, 0).addNow, 0)
})
