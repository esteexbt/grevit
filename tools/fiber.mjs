// Sets up and runs Fiber on this computer: one node for campaign money, one for clippers, and a channel between them.
// Run it with `npm run fiber`. Safe to stop and start again: it picks up where it left off. Test money only.
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const env = process.env,
  win = process.platform === 'win32',
  DIR = env.FIBER_DIR || 'nodes',
  BIN = join(DIR, 'bin')
const LOGS = env.FIBER_LOGS || DIR,
  FNN = env.FIBER_BIN || join(BIN, win ? 'fnn.exe' : 'fnn'),
  BASE = env.FIBER_CONFIG || join(BIN, 'config', 'testnet', 'config.yml')
const VERSION = 'v0.10.1',
  [FILE, SHA] = win
    ? [`fnn_${VERSION}-x86_64-windows.tar.gz`, 'd4830db4d73e398d20531a512590f1231c694e4d9d42e3fe882bfd0acb5241ac']
    : [`fnn_${VERSION}-x86_64-linux-portable.tar.gz`, 'a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7']
// On a server nobody watches these lines live, so only a real window gets the moving dots.
const dots = text => process.stdout.isTTY && process.stdout.write(text)
const CKB = 100_000_000n,
  CHANNEL = 5000n * CKB,
  KEEP = 200n * CKB
const nodes = [
  { name: 'campaign', rpc: 8227, p2p: 8228, need: 1000n * CKB },
  { name: 'clipper', rpc: 8237, p2p: 8238, need: 300n * CKB }
]
const say = (...m) => console.log(...m),
  wait = ms => new Promise(r => setTimeout(r, ms)),
  ckb = n => (Number(n / 1_000_000n) / 100).toLocaleString('en-US') + ' CKB'
const stop = why => {
  say('\n' + why)
  for (const n of nodes) n.child?.kill()
  process.exit(1)
}

async function post(url, method, params) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params })
  })
  const body = await res.json()
  if (body.error) throw Error(`${method}: ${body.error.data ?? body.error.message}`)
  return body.result
}
const rpc = (n, method, params) => post(`http://127.0.0.1:${n.rpc}`, method, params ? [params] : [])

// ---- 1. the program ----
async function download() {
  if (existsSync(FNN)) return
  if (!win && !(process.platform === 'linux' && process.arch === 'x64'))
    stop('This setup covers Windows and Linux on normal (x64) computers. On others, put the fnn program in ' + BIN)
  mkdirSync(BIN, { recursive: true })
  const to = join(BIN, FILE)
  for (let tries = 1; ; tries++)
    try {
      const res = await fetch(`https://github.com/nervosnetwork/fiber/releases/download/${VERSION}/${FILE}`)
      if (!res.ok) throw Error('GitHub answered ' + res.status)
      const all = Number(res.headers.get('content-length')),
        parts = []
      let got = 0
      for await (const part of res.body) {
        parts.push(part)
        got += part.length
        dots(`\rDownloading Fiber: ${(got / 1e6).toFixed(0)} of ${(all / 1e6).toFixed(0)} MB `)
      }
      say()
      const data = Buffer.concat(parts)
      if (createHash('sha256').update(data).digest('hex') !== SHA) throw Error('the file is not the one we expect')
      writeFileSync(to, data)
      break
    } catch (e) {
      say(`\nThe download stopped (${e.message}).`)
      if (tries === 5) stop('Check your internet, then run npm run fiber again.')
      say('Trying again…')
      await wait(3000)
    }
  // Windows' own tar; the one that comes with Git can't read Windows paths.
  const code = await new Promise(r =>
    spawn(win ? join(env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xzf', FILE], { cwd: BIN, stdio: 'inherit' })
      .on('close', r)
      .on('error', () => r(1))
  )
  if (code || !existsSync(FNN))
    stop('The download couldn’t be unpacked. If your antivirus removed fnn.exe, allow it, then run npm run fiber again.')
}

// ---- 2. the two nodes ----
function prepare(n) {
  n.dir = join(DIR, n.name)
  if (existsSync(join(n.dir, 'config.yml'))) return
  mkdirSync(join(n.dir, 'ckb'), { recursive: true })
  const text = readFileSync(BASE, 'utf8')
    .replace(/listening_addr: "?\/ip4\/[\d.]+\/tcp\/\d+"?/, `listening_addr: "/ip4/127.0.0.1/tcp/${n.p2p}"`)
    .replace('announce_listening_addr: true', 'announce_listening_addr: false')
    .replace(/listening_addr: "?127\.0\.0\.1:\d+"?/, `listening_addr: "127.0.0.1:${n.rpc}"`)
  if (!text.includes(`:${n.rpc}`) || !text.includes(`/tcp/${n.p2p}`)) stop('Fiber’s settings file looks different from what we expect.')
  if (!existsSync(join(n.dir, 'ckb', 'key'))) writeFileSync(join(n.dir, 'ckb', 'key'), randomBytes(32).toString('hex'), { mode: 0o600 })
  if (env.FIBER_CHAIN_FILE) copyFileSync(env.FIBER_CHAIN_FILE, join(n.dir, basename(env.FIBER_CHAIN_FILE)))
  writeFileSync(join(n.dir, 'config.yml'), text)
}
function password() {
  const f = join(DIR, 'password')
  if (!existsSync(f)) writeFileSync(f, randomBytes(24).toString('hex'), { mode: 0o600 })
  return readFileSync(f, 'utf8').trim()
}
const info = n => rpc(n, 'node_info').catch(() => null)
async function start(n, tries = 1) {
  if ((n.info = await info(n))) return
  const log = openSync(join(LOGS, n.name + '.log'), env.ON_SERVER ? 'w' : 'a')
  n.child = spawn(FNN, ['-c', join(n.dir, 'config.yml'), '-d', n.dir], {
    env: { ...env, FIBER_SECRET_KEY_PASSWORD: password(), RUST_LOG: env.ON_SERVER ? 'warn' : 'info' },
    stdio: ['ignore', log, log],
    windowsHide: true
  })
  closeSync(log)
  let gone = null
  n.child
    .on('error', e => {
      gone = e.message
    })
    .on('exit', c => {
      gone ??= 'code ' + c
      if (n.info && !leaving && n.child.exitCode !== undefined)
        say(`\nThe ${n.name} node stopped (${gone}). Press Ctrl + C, then run npm run fiber again.`)
    })
  for (let i = 0; i < 90; i++) {
    if ((n.info = await info(n))) return
    if (gone) break
    await wait(1000)
  }
  n.child.kill()
  const why =
    readFileSync(join(LOGS, n.name + '.log'), 'utf8')
      .match(/^Error: .*$/gm)
      ?.at(-1) ?? ''
  if (tries < 4 && /ckb|contracts|connect|resolve/i.test(why)) {
    say(`Couldn’t reach the CKB testnet. Trying again (${tries} of 3)…`)
    await wait(6000)
    return start(n, tries + 1)
  }
  if (why) say('\n' + why.slice(0, 300))
  stop(
    `The ${n.name} node didn’t start${gone ? ` (${gone})` : ''}. Send the last lines of ${join(LOGS, n.name + '.log')} so it can be checked.`
  )
}

// ---- 3. test coins ----
// A CKB address is the node's lock script written in bech32m.
export function address({ code_hash, hash_type, args }) {
  const bytes = [
      0,
      ...Buffer.from(code_hash.slice(2), 'hex'),
      { data: 0, type: 1, data1: 2, data2: 4 }[hash_type.toLowerCase()],
      ...Buffer.from(args.slice(2), 'hex')
    ],
    words = []
  let acc = 0,
    bits = 0
  for (const b of bytes) {
    acc = ((acc << 8) | b) & 0xfff
    bits += 8
    while (bits >= 5) {
      bits -= 5
      words.push((acc >> bits) & 31)
    }
  }
  if (bits) words.push((acc << (5 - bits)) & 31)
  const sum = v =>
    v.reduce((c, x) => {
      const top = c >>> 25
      c = (((c & 0x1ffffff) << 5) ^ x) >>> 0
      ;[0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3].forEach((g, i) => {
        if ((top >> i) & 1) c = (c ^ g) >>> 0
      })
      return c
    }, 1)
  const hrp = [3, 3, 3, 0, 3, 11, 20],
    end = (sum([...hrp, ...words, 0, 0, 0, 0, 0, 0]) ^ 0x2bc830a3) >>> 0
  return 'ckt1' + [...words, ...[25, 20, 15, 10, 5, 0].map(s => (end >>> s) & 31)].map(w => 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'[w]).join('')
}
const chainUrl = () => env.CKB_RPC || readFileSync(BASE, 'utf8').match(/rpc_url: "?([^"\s]+)/)[1]
const coins = async n => {
  const { code_hash, hash_type, args } = n.info.default_funding_lock_script
  return BigInt(
    (await post(chainUrl(), 'get_cells_capacity', [{ script: { code_hash, hash_type, args }, script_type: 'lock' }]))?.capacity ?? 0
  )
}
async function fund(n, step) {
  let have = await coins(n).catch(() => 0n)
  if (have >= n.need) return have
  const at = address(n.info.default_funding_lock_script)
  if (win) {
    const c = spawn('clip', { stdio: ['pipe', 'ignore', 'ignore'] })
    c.on('error', () => {})
    c.stdin.on('error', () => {})
    c.stdin.end(at)
  }
  say(
    `\n${step} of 2. Get free test coins for the ${n.name} wallet\n\n   a. Open  https://faucet.nervos.org\n   b. Paste this address${win ? ' (it’s already copied)' : ''}:\n\n      ${at}\n\n   c. Leave the amount at 10000 and press Claim. Then come back here and wait.\n`
  )
  for (let i = 0; have < n.need; i++) {
    dots(`\rWaiting for the coins${'.'.repeat(i % 4).padEnd(3)} `)
    await wait(4000)
    have = await coins(n).catch(() => have)
  }
  say(`\rArrived: ${ckb(have)}.           `)
  return have
}

// ---- 4. the channel ----
const channel = async () => (await rpc(nodes[0], 'list_channels', { pubkey: nodes[1].info.pubkey })).channels
const ready = c => c.enabled && /^channel_?ready$/i.test(c.state.state_name)
const meet = () =>
  rpc(nodes[0], 'connect_peer', { address: `/ip4/127.0.0.1/tcp/${nodes[1].p2p}/p2p/${peerId(nodes[1].info.pubkey)}`, save: true }).catch(
    () => {}
  )
function peerId(pubkey) {
  let n = BigInt(
      '0x1220' +
        createHash('sha256')
          .update(Buffer.from(pubkey.replace(/^0x/, ''), 'hex'))
          .digest('hex')
    ),
    s = ''
  while (n) {
    s = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[n % 58n] + s
    n /= 58n
  }
  return s
}
async function open() {
  await meet()
  await wait(1500)
  if (!(await channel()).length) {
    const have = [await fund(nodes[0], 1), await fund(nodes[1], 2)][0],
      amount = have - KEEP < CHANNEL ? have - KEEP : CHANNEL
    say(`\nOpening the payment channel with ${ckb(amount)}. This is written to the CKB testnet, so give it a few minutes.`)
    for (let tries = 1; ; tries++)
      try {
        await meet()
        await wait(1500)
        await rpc(nodes[0], 'open_channel', { pubkey: nodes[1].info.pubkey, funding_amount: '0x' + amount.toString(16), public: true })
        break
      } catch (e) {
        if (tries === 5) stop('The channel couldn’t open: ' + e.message)
        await wait(4000)
      }
  }
  for (let i = 0, quiet = 0; ; i++) {
    const list = await channel().catch(() => []),
      c = list.find(ready)
    if (c) {
      dots('\r' + ' '.repeat(50) + '\r')
      return c
    }
    if (!list.length && ++quiet > 10) {
      const failed = (await rpc(nodes[0], 'list_channels', { only_pending: true }).catch(() => null))?.channels?.at(-1)
      stop('The channel didn’t open. ' + (failed ? JSON.stringify(failed.failure_detail ?? failed.state) : 'Run npm run fiber again.'))
    }
    if (i % 8 === 7) await meet()
    dots(`\rWaiting for the channel${'.'.repeat(i % 4).padEnd(3)} `)
    await wait(3000)
  }
}

// ---- 5. tell the app ----
function connectApp() {
  const want = {
      CAMPAIGN_NODE: `http://127.0.0.1:${nodes[0].rpc}`,
      CLIPPER_NODE: `http://127.0.0.1:${nodes[1].rpc}`,
      FIBER_CURRENCY: env.FIBER_CURRENCY || 'Fibt'
    },
    file = env.ENV_FILE || '.env'
  let text = existsSync(file) ? readFileSync(file, 'utf8') : existsSync('.env.example') ? readFileSync('.env.example', 'utf8') : ''
  for (const [k, v] of Object.entries(want)) {
    const line = new RegExp(`^${k}=.*$`, 'm')
    text = line.test(text) ? text.replace(line, `${k}=${v}`) : text.replace(/\n*$/, '\n') + `${k}=${v}\n`
  }
  writeFileSync(file, text)
}

// ---- 6. the wider network ----
// Payments to clippers work without this. It lets a clipper send their money on to any other Fiber wallet.
const RELAYS = env.FIBER_RELAYS?.split(',') ?? [
  '02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71',
  '0291a6576bd5a94bd74b27080a48340875338fff9f6d6361fe6b8db8d0d1912fcc'
]
async function reachOut() {
  const n = nodes[1],
    link = async () => (await rpc(n, 'list_channels', {})).channels.filter(c => RELAYS.includes(c.pubkey)),
    hello = k => rpc(n, 'connect_peer', { pubkey: k })
  let list = await link()
  if (list.some(ready)) return true
  if (list.length) {
    await hello(list[0].pubkey).catch(() => {})
    return false
  }
  if ((await coins(n)) < 1200n * CKB) throw Error('the clipper wallet needs 1,200 CKB for this')
  let why
  for (const k of RELAYS)
    try {
      await hello(k).catch(() => {})
      await wait(4000)
      await rpc(n, 'open_channel', { pubkey: k, funding_amount: '0x' + (1000n * CKB).toString(16), public: true })
      say('Linking the clipper wallet to the wider Fiber network. This takes a few minutes, and you can use the app meanwhile.')
      await wait(8000)
      if ((await link()).length) return false
      why = 'the relay didn’t answer'
    } catch (e) {
      why = e.message
    }
  throw Error(why)
}

let leaving = false
for (const sign of ['SIGINT', 'SIGTERM'])
  process.on(sign, async () => {
    if (leaving) return
    leaving = true
    say('\nStopping Fiber…')
    const on = nodes.map(n => n.child).filter(c => c && c.exitCode === null && c.signalCode === null)
    await Promise.race([
      Promise.all(
        on.map(
          c =>
            new Promise(r => {
              c.once('exit', r)
              c.kill('SIGINT')
            })
        )
      ),
      wait(12_000)
    ])
    process.exit(0)
  })
await download()
if (process.argv.includes('--download')) process.exit(0)
mkdirSync(DIR, { recursive: true })
say('Starting the two Fiber nodes…')
for (const n of nodes) {
  prepare(n)
  await start(n)
}
const c = await open()
connectApp()
say(
  `Fiber is running on ${env.FIBER_CURRENCY === 'Fibd' ? 'the local test chain' : 'the CKB testnet'}. ${ckb(BigInt(c.local_balance))} ready to pay out.${env.ON_SERVER ? '' : '\n\nKeep this window open. In a second window, run:  npm run dev\n'}`
)
let linked = false,
  misses = 0
while (true) {
  if (!linked && misses < 20 && !leaving)
    try {
      if ((linked = await reachOut())) say('Linked. Money can now be sent to any Fiber wallet.')
    } catch (e) {
      if (++misses % 5 === 0) say(`Not linked to the wider network yet (${e.message}). Paying clippers still works.`)
    }
  await wait(15_000)
  if (!leaving && !(await channel().catch(() => [])).some(ready)) await meet()
}
