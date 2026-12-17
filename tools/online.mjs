// Puts Grevit on Railway, or updates the one that is already there. Run it with `npm run online`.
// It sends the app and the keys from .env. Wallets and records on this computer stay here, and the server makes its own.
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
if (existsSync('.env')) process.loadEnvFile('.env')
const env = process.env,
  say = (...m) => console.log(...m),
  wait = ms => new Promise(r => setTimeout(r, ms)),
  stop = why => {
    say('\n' + why)
    process.exit(1)
  }
// Railway's own tool does the work. It is downloaded once, with a progress bar, and a broken download carries on where it stopped.
const win = process.platform === 'win32',
  VERSION = '5.90.0',
  HOME = join('node_modules', '.railway'),
  TOOL = join(HOME, win ? 'railway.exe' : 'railway')
const run = (cmd, args) =>
  new Promise(r =>
    spawn(cmd, args, { stdio: 'inherit' })
      .on('error', () => r(-1))
      .on('close', r)
  )
async function getTool() {
  if (existsSync(TOOL)) return
  const file = `railway-v${VERSION}-${win ? 'x86_64-pc-windows-gnu' : 'x86_64-unknown-linux-musl'}.tar.gz`,
    part = join(HOME, file + '.part'),
    full = join(HOME, file)
  mkdirSync(HOME, { recursive: true })
  say('Downloading Railway’s tool. This happens once.')
  for (let tries = 1; ; tries++) {
    const code = await run(win ? 'curl.exe' : 'curl', [
      '-fL',
      '-C',
      '-',
      '--connect-timeout',
      '30',
      '--speed-limit',
      '500',
      '--speed-time',
      '40',
      '--progress-bar',
      '-o',
      part,
      `https://github.com/railwayapp/cli/releases/download/v${VERSION}/${file}`
    ])
    if (!code) break
    if (code === -1) stop('This computer has no curl program. Send a screenshot of this.')
    if (tries === 12) stop('The internet keeps dropping. Run npm run online again: it carries on from where it stopped.')
    say('The connection dropped. Carrying on from there…')
    await wait(3000)
  }
  renameSync(part, full)
  if (
    (await run(win ? join(env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xzf', full, '-C', HOME])) ||
    !existsSync(TOOL)
  ) {
    rmSync(full, { force: true })
    stop('The download was damaged. Run npm run online again.')
  }
  rmSync(full, { force: true })
}
// `read` gives back what it printed, and `input` is handed to it without showing on screen. Quiet steps never wait longer than two minutes.
class Slow extends Error {}
const railway = (args, { read = false, input } = {}) =>
  new Promise((done, fail) => {
    const p = spawn(TOOL, args, {
      stdio: [input === undefined ? (read ? 'ignore' : 'inherit') : 'pipe', read ? 'pipe' : 'inherit', read ? 'pipe' : 'inherit']
    })
    let out = ''
    const late =
      read &&
      setTimeout(() => {
        p.kill()
        fail(new Slow('Railway isn’t answering. Check your internet, then run npm run online again.'))
      }, 120_000)
    if (read) {
      p.stdout.on('data', d => {
        out += d
      })
      p.stderr.on('data', d => {
        out += d
      })
    }
    if (input !== undefined) {
      p.stdin.on('error', () => {})
      p.stdin.end(input)
    }
    p.on('error', fail).on('close', c => {
      clearTimeout(late)
      c ? fail(Error(out.trim() || 'Railway stopped. The lines above say why.')) : done(out)
    })
  })
const works = args =>
    railway(args, { read: true }).then(
      out => out,
      e => {
        if (e instanceof Slow) throw e
        return null
      }
    ),
  APP = ['--service', 'grevit']
try {
  await getTool()
  if (process.argv[2] === 'logs') {
    await railway(['logs', '-n', '120', ...APP])
    process.exit(0)
  } // only looks, changes nothing
  say('Checking your Railway sign-in…')
  if ((await works(['whoami'])) === null) {
    say('Sign in to Railway in the browser window that opens.')
    await railway(['login'])
  }
  if ((await works(['status'])) === null) {
    say('\nMaking the project')
    await railway(['init', '--name', 'grevit'])
  }
  if ((await works(['variable', 'list', ...APP, '--json'])) === null) await railway(['add', ...APP, '--variables', 'PORT=8080'])
  await works(['service', 'grevit'])
  say('Saving your YouTube, Google and Gemini keys in Railway’s private settings. Your .env file and wallets stay on this computer.')
  for (const k of ['YOUTUBE_API_KEY', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GEMINI_API_KEY'])
    if (env[k]) await railway(['variable', 'set', k, '--stdin', '--skip-deploys', ...APP], { read: true, input: env[k] })
  await railway(['variable', 'set', 'RAILWAY_DEPLOYMENT_DRAINING_SECONDS=20', '--skip-deploys', ...APP], { read: true }) // time for Fiber to close its records properly
  if (!/\/data\b/.test((await works(['volume', 'list', '--json'])) ?? '')) {
    say('Adding storage that stays')
    await railway(['volume', 'add', '--mount-path', '/data'], { read: true })
  }
  const find = text => text?.match(/[a-z0-9-]+\.up\.railway\.app/i)?.[0]
  const address =
    find(await works(['domain', 'list', ...APP, '--json'])) ?? find(await railway(['domain', '--port', '8080', ...APP], { read: true }))
  if (!address) stop('Railway didn’t give a web address. Run npm run online again.')
  // Grevit's own address comes from package.json. It is only used once it really answers, so a half-connected domain can't take the app down.
  const ask = at =>
    fetch(`https://${at}/healthz`, { signal: AbortSignal.timeout(8000) })
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null)
  const own = new URL(JSON.parse(readFileSync('package.json', 'utf8')).homepage).host,
    mine = !!(await ask(own))?.ok,
    home = mine ? own : address
  await railway(['variable', 'set', `PUBLIC_URL=https://${home}`, '--skip-deploys', ...APP], { read: true })
  say(mine ? `${own} is connected, so Grevit will use it.` : `${own} isn’t connected yet, so Grevit stays on ${address}.`)
  say('Sending Grevit. The first build takes a few minutes.\n')
  // Only these files are sent, from a copy that holds nothing else. Keys, wallets and records can't come along by accident.
  const parcel = mkdtempSync(join(tmpdir(), 'grevit-'))
  try {
    for (const f of ['server', 'public', 'tools', 'package.json', 'Dockerfile', 'railway.json'])
      cpSync(f, join(parcel, f), { recursive: true })
    await railway(['up', parcel, '--path-as-root', '--ci', ...APP])
  } finally {
    rmSync(parcel, { recursive: true, force: true })
  }

  say('\nWaiting for it to answer…')
  let up = null
  for (let i = 0; i < 60 && !up; i++) {
    up = await ask(home)
    if (!up) await wait(4000)
  }
  if (!up) stop(`It isn’t answering yet. Open your project on railway.com and send a screenshot of its Deploy Logs.`)
  say(
    `\nGrevit is online:  https://${home}\nAllow this address in Google Cloud, under your OAuth client’s redirect addresses:\nhttps://${home}/youtube/done\n`
  )
  if (!up.fiber) {
    // the wallets there need coins, or are still starting
    say('Fiber is starting there. Follow the steps when they appear. You can close this window at any time, and nothing stops.\n')
    const seen = new Set()
    while (!(await ask(home))?.fiber) {
      for (const line of ((await works(['logs', '-n', '80', ...APP])) ?? '').split(/\r?\n/))
        if (line.trim() && !seen.has(line)) {
          seen.add(line)
          say(line)
        }
      await wait(10_000)
    }
  }
  say('Fiber is running and can pay. All done.\n')
  process.exit(0)
} catch (e) {
  stop(e.message)
}
