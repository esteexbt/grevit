// Starts the real server in practice mode and talks to it like a browser does.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const PORT = 20_000 + Math.floor(Math.random() * 20_000)
const AT = `http://127.0.0.1:${PORT}`
const folder = mkdtempSync(join(tmpdir(), 'grevit-test-'))
let app

test.before(async () => {
  const env = { ...process.env, PORT, DATA_FILE: join(folder, 'test.db'), PUBLIC_URL: '', YOUTUBE_API_KEY: '', GEMINI_API_KEY: '' }
  app = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server/index.mjs', '--practice'], {
    env,
    stdio: ['ignore', 'pipe', 'inherit']
  })
  await new Promise((ready, fail) => {
    app.stdout.on('data', text => String(text).includes('Open http') && ready())
    app.on('exit', () => fail(Error('the server stopped')))
  })
})
test.after(async () => {
  app.removeAllListeners('exit')
  const closed = new Promise(r => app.once('close', r))
  app.kill()
  await closed
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

const visit = async (path, { cookie = '', ...options } = {}) => {
  const res = await fetch(AT + path, { redirect: 'manual', ...options, headers: { cookie, ...options.headers } })
  return { res, cookie: res.headers.get('set-cookie')?.split(';')[0] ?? cookie }
}
const send = (path, body, cookie, headers = {}) =>
  visit(path, { method: 'POST', body: JSON.stringify(body), cookie, headers: { 'content-type': 'application/json', ...headers } })

test('every page of numbers holds real numbers, for a guest and for someone with money', async () => {
  let { cookie } = await visit('/api/me')
  const check = async () => {
    for (const path of ['me', 'clipper', 'host', 'wallet']) {
      const all = await (await visit('/api/' + path, { cookie })).res.json()
      for (const key of ['balance', 'free', 'waiting', 'hosting', 'clipCount'])
        assert.ok(Number.isFinite(all[key]), `${path}: ${key} is ${all[key]}`)
    }
  }
  await check()
  ;({ cookie } = await send('/api/create', { name: 'Ada', email: 'ada@x.co', password: 'long enough' }, cookie))
  await send('/api/gift', {}, cookie)
  await check()
  assert.equal((await (await visit('/api/me', { cookie })).res.json()).free, 100e6)
})

test('an answer that has not changed is not sent again', async () => {
  const { res, cookie } = await visit('/api/me')
  const tag = (await visit('/api/me', { cookie })).res.headers.get('etag')
  assert.ok(res.ok && tag)
  for (const had of [tag, 'W/' + tag]) assert.equal((await visit('/api/me', { cookie, headers: { 'if-none-match': had } })).res.status, 304)
  assert.equal((await visit('/app.js', { headers: { 'if-none-match': 'something else' } })).res.status, 200)
})

test('another website cannot act for someone, and files outside the public folder stay private', async () => {
  const { cookie } = await visit('/api/me')
  for (const path of ['/api/leave', '/signout'])
    assert.equal((await send(path, {}, cookie, { origin: 'https://evil.test' })).res.status, 403)
  for (const path of ['/../package.json', '/..%2f.env', '/api/nothing']) assert.equal((await visit(path)).res.status, 404)
  assert.equal((await visit('/docs/test')).res.headers.get('location'), '/#/docs/test')
})
