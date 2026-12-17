// Runs the app and Fiber side by side on a server, and starts either one again if it stops.
import { spawn } from 'node:child_process'
// Wallets on storage that gets wiped would be lost with everything in them, so wait until the lasting storage is there.
if (process.env.RAILWAY_ENVIRONMENT_ID && !process.env.RAILWAY_VOLUME_MOUNT_PATH) {
  console.log('Waiting for storage. Add a volume at /data, then deploy again.')
  await new Promise(r => {
    process.once('SIGTERM', r)
    setInterval(() => {}, 60_000)
  })
  process.exit(0)
}
let leaving = false
const running = new Set()
function keep(...args) {
  const p = spawn(process.execPath, args, { stdio: 'inherit' })
  running.add(p)
  p.on('exit', () => {
    running.delete(p)
    if (!leaving) return setTimeout(() => leaving || keep(...args), 5000)
    if (!running.size) process.exit(0)
  })
}
for (const sign of ['SIGTERM', 'SIGINT'])
  process.on(sign, () => {
    leaving = true
    for (const p of running) p.kill('SIGTERM')
    setTimeout(() => process.exit(0), 18_000)
  })
keep('tools/fiber.mjs')
keep('--disable-warning=ExperimentalWarning', 'server/index.mjs')
