// The three videos on the sign-in page: people talking to their camera, drawn square by square like every other picture in Grevit.
import { icon, still } from '/kit.js'
const W = 54,
  H = 96,
  order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
function easel() {
  const box = document.createElement('canvas'),
    pen = box.getContext('2d')
  box.width = W
  box.height = H
  const dot = (x, y, c) => {
    pen.fillStyle = c
    pen.fillRect(x, y, 1, 1)
  }
  // `tones` run from dark to light. `at` says how light a square is, from 0 to 1, and the pattern mixes the two nearest tones.
  const tone = (x, y, tones, v) =>
    dot(
      x,
      y,
      tones[
        Math.max(
          0,
          Math.min(
            tones.length - 1,
            Math.floor(Math.max(0, Math.min(0.999, v)) * (tones.length - 1) + (order[(y % 4) * 4 + (x % 4)] + 0.5) / 16)
          )
        )
      ]
    )
  const fill = (tones, at, inside = () => true) => {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (inside(x, y)) tone(x, y, tones, at(x, y))
  }
  const oval = (cx, cy, rx, ry, tones, lx = -0.45, ly = -0.5) =>
    fill(
      tones,
      (x, y) => 0.62 - 0.5 * Math.hypot((x - cx) / rx - lx, (y - cy) / ry - ly) + 0.25,
      (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
    )
  const rect = (x, y, w, h, c) => {
    pen.fillStyle = c
    pen.fillRect(x, y, w, h)
  }
  const limb = (x1, y1, x2, y2, r, tones) =>
    fill(
      tones,
      (x, y) => 0.75 - (x - Math.min(x1, x2)) / 60,
      (x, y) => {
        const dx = x2 - x1,
          dy = y2 - y1,
          k = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)))
        return Math.hypot(x - x1 - k * dx, y - y1 - k * dy) <= r
      }
    )
  return { box, dot, fill, oval, rect, limb }
}
function bust(e, { skin, top, cx = 27, cy = 42 }) {
  e.fill(
    top,
    (x, y) => 0.95 - Math.abs(x - cx + 6) / 34 - (y - 56) / 90,
    (x, y) => y >= 58 && Math.abs(x - cx) <= 10 + Math.sqrt(Math.max(0, y - 58)) * 3.1
  )
  e.fill(
    skin,
    () => 0.22,
    (x, y) => Math.abs(x - cx) <= 4 && y > cy + 8 && y < 60
  )
  e.oval(cx, 59, 6, 3, skin)
  e.oval(cx - 10, cy + 1, 2, 3, skin)
  e.oval(cx + 10, cy + 1, 2, 3, skin)
  e.oval(cx, cy, 10, 13, skin)
}
function face(e, { cx = 27, cy = 42, ink = '#23130f', mouth = 'smile', lip = '#8e2f2b' }) {
  for (const s of [-1, 1]) {
    const x = cx + s * 4
    e.rect(x - 1, cy - 1, 3, 2, '#fff')
    e.rect(x, cy - 1, 1, 2, ink)
    e.rect(x - 1, cy - 4, 3, 1, ink)
  }
  e.rect(cx, cy + 3, 1, 1, lip)
  if (mouth === 'smile') {
    e.rect(cx - 4, cy + 5, 9, 1, '#4a1414')
    e.rect(cx - 3, cy + 5, 7, 1, '#fff')
    e.rect(cx - 3, cy + 6, 7, 1, '#fff')
    e.rect(cx - 2, cy + 7, 5, 1, '#b8453f')
    e.rect(cx - 1, cy + 8, 3, 1, lip)
  }
  if (mouth === 'wow') {
    e.rect(cx - 2, cy + 5, 5, 4, '#4a1414')
    e.rect(cx - 1, cy + 5, 3, 1, '#fff')
    e.rect(cx - 1, cy + 8, 3, 1, lip)
  }
}
const scenes = {
  sauce() {
    const e = easel(),
      skin = ['#5a2f1d', '#8a4f31', '#b06f48', '#cf9266']
    e.fill(['#7a5a1c', '#b0852b', '#d9ac45', '#f0cf74'], (x, y) => 0.95 - Math.hypot(x - 8, y - 12) / 85)
    e.rect(0, 27, 15, 2, '#5d3f17')
    for (const [x, h, c] of [
      [1, 7, '#3d7a55'],
      [5, 9, '#c9503d'],
      [10, 6, '#efe3c4']
    ]) {
      e.rect(x, 27 - h, 4, h, c)
      e.rect(x + 1, 26 - h, 2, 1, '#5d3f17')
    }
    e.oval(27, 33, 19, 18, ['#1b100d', '#2c1a14', '#4a2d21'])
    bust(e, { skin, top: ['#14514f', '#1f7a74', '#38a79c', '#79d0c3'] })
    e.fill(
      ['#1b100d', '#2c1a14', '#4a2d21'],
      x => 0.7 - x / 90,
      (x, y) => ((x - 27) / 11) ** 2 + ((y - 33) / 7) ** 2 <= 1 && y < 35 + Math.abs(x - 27) * 0.35
    )
    for (const x of [15, 38]) {
      e.rect(x, 47, 2, 3, '#f0cf74')
      e.dot(x, 49, '#b0852b')
    }
    face(e, {})
    e.limb(47, 92, 45, 70, 4, skin)
    e.rect(43, 40, 4, 5, '#f4efe4')
    e.rect(42, 45, 6, 3, '#a31d16')
    e.rect(41, 48, 9, 22, '#d92c24')
    e.rect(41, 48, 2, 22, '#ff7267')
    e.rect(48, 48, 2, 22, '#a31d16')
    e.rect(41, 53, 9, 10, '#fff4de')
    e.rect(44, 55, 3, 5, '#d92c24')
    e.rect(45, 54, 1, 1, '#3d7a55')
    e.oval(45, 69, 6, 5, skin)
    for (const y of [67, 70]) e.rect(41, y, 7, 1, '#8a4f31')
    return e.box
  },
  game() {
    const e = easel(),
      skin = ['#8d5a3f', '#c08562', '#e3b08c', '#f6d3b5']
    e.fill(['#1d1238', '#33206a', '#5a35a0', '#8f57d6'], (x, y) => 0.95 - Math.hypot(x - 50, y - 20) / 62)
    e.rect(5, 12, 13, 2, '#5be0e6')
    e.rect(5, 17, 9, 2, '#e65bc4')
    e.rect(40, 8, 2, 16, '#e65bc4')
    e.rect(44, 8, 2, 16, '#5be0e6')
    bust(e, { skin, top: ['#20242c', '#343b47', '#4d5767', '#717d90'] })
    e.fill(
      ['#3b2113', '#5f371e', '#8c5730'],
      x => 0.9 - x / 70,
      (x, y) => ((x - 27) / 11.5) ** 2 + ((y - 33) / 8) ** 2 <= 1 && y < 33 + (x % 5 < 2 ? 3 : 1)
    )
    face(e, { mouth: 'wow' })
    e.fill(
      ['#14161c', '#2a2f3a'],
      () => 0.5,
      (x, y) => {
        const d = Math.hypot((x - 27) / 13, (y - 40) / 17)
        return d > 0.88 && d < 1.06 && y < 38
      }
    )
    for (const x of [12, 37]) {
      e.rect(x, 37, 5, 10, '#14161c')
      e.rect(x + 1, 39, 3, 6, '#e6352b')
    }
    e.limb(8, 92, 17, 83, 4, ['#20242c', '#343b47', '#4d5767'])
    e.limb(46, 92, 37, 83, 4, ['#20242c', '#343b47', '#4d5767'])
    e.oval(20, 80, 7, 7, ['#b9bec8', '#dfe2e8', '#fff'])
    e.oval(34, 80, 7, 7, ['#b9bec8', '#dfe2e8', '#fff'])
    e.rect(19, 74, 17, 9, '#eceef2')
    e.rect(18, 76, 2, 6, '#2a2f3a')
    e.rect(16, 78, 6, 2, '#2a2f3a')
    e.rect(33, 78, 2, 2, '#e6352b')
    e.rect(36, 76, 2, 2, '#33a06f')
    e.oval(15, 83, 4, 4, skin)
    e.oval(39, 83, 4, 4, skin)
    return e.box
  },
  song() {
    const e = easel(),
      skin = ['#6b3b25', '#9c5f3d', '#c58a5f', '#e0ad82'],
      hair = ['#15100f', '#2a1c19', '#46302a']
    e.fill(['#0d3340', '#14586a', '#2a8aa0', '#7cd0dc'], (x, y) => {
      const a = Math.abs(x - 12 - y * 0.32) < 4 + y * 0.07,
        b = Math.abs(x - 46 + y * 0.3) < 3 + y * 0.06
      return 0.55 - y / 200 + (a || b ? 0.3 : -0.1)
    })
    for (const [x, y] of [
      [6, 8],
      [20, 5],
      [35, 9],
      [48, 6]
    ]) {
      e.rect(x, y, 2, 2, '#fff3c9')
    }
    e.fill(
      hair,
      x => 0.8 - x / 80,
      (x, y) => Math.abs(x - 27) < 14 - Math.max(0, 33 - y) ** 2 / 9 && y > 22 && y < 70
    )
    bust(e, { skin, top: ['#8e1d5d', '#c83585', '#ee6db0', '#ffb0d8'] })
    e.fill(
      hair,
      x => 0.8 - x / 70,
      (x, y) => ((x - 27) / 12) ** 2 + ((y - 34) / 9) ** 2 <= 1 && y < 32 + Math.abs(x - 22) * 0.75
    )
    e.fill(
      hair,
      () => 0.35,
      (x, y) => (Math.abs(x - 14) < 3 || Math.abs(x - 40) < 3) && y > 36 && y < 70
    )
    face(e, { mouth: 'wow', lip: '#c23a5c' })
    e.limb(12, 94, 20, 70, 4, skin)
    e.limb(19, 72, 24, 55, 1.6, ['#2a2f3a', '#59606e'])
    e.oval(25, 53, 4, 4, ['#59606e', '#9aa2b0', '#e2e6ec'])
    e.oval(20, 69, 5, 4.4, skin)
    return e.box
  }
}
const made = {},
  scene = name => (made[name] ??= `<img class="art" alt="" src="${scenes[name]().toDataURL()}">`)
const reel = (cls, name, who, says, views) =>
  `<div class="reel ${cls}"><div class="film">${scene(name)}<span class="seen num">${icon('eye')}<b>${views.toLocaleString('en-US')}</b></span>${cls === 'now' ? `<span class="acts">${icon('heart')}${icon('message-circle')}${icon('forward')}</span>` : ''}<p><b>${who}</b>${says}</p><i class="far"><i></i></i></div><span class="got num"><b>$${(views / 1000).toFixed(2)}</b> earned</span></div>`
export const reels = () =>
  `<div class="reels" data-busy>${reel('was', 'game', 'Jack', 'Beat the boss', 2100)}${reel('next', 'song', 'Lily', 'My new song', 640)}${reel('now', 'sauce', 'Sarah', 'Trying this pepper sauce', 9400)}</div>`
// All three play once, after they have come in: the views climb, and the money climbs with them.
export function play(box) {
  if (still.matches) return
  const all = [
    ['was', 2100, 7000],
    ['next', 640, 6000],
    ['now', 9400, 8500]
  ].map(([c, top, long]) => {
    const r = box.querySelector('.' + c)
    return { top, long, views: r.querySelector('.seen b'), got: r.querySelector('.got b'), far: r.querySelector('.far i') }
  })
  const draw = past => {
    for (const r of all) {
      const t = Math.max(0, Math.min(1, past / r.long)),
        n = Math.round(r.top * t * t * (3 - 2 * t))
      r.views.textContent = n.toLocaleString('en-US')
      r.got.textContent = '$' + (n / 1000).toFixed(2)
      r.far.style.width = t * 100 + '%'
    }
  }
  const from = performance.now() + 1000
  draw(0)
  requestAnimationFrame(function step(now) {
    if (!box.isConnected) return
    draw(now - from)
    if (now - from < 8500) requestAnimationFrame(step)
  })
}
