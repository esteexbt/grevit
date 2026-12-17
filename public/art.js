// Pixel covers, drawn once as tiny images so the browser never has to redraw them. Every campaign and clip gets its own picture, worked out from its name, so it is always the same one. `own` is a hue, or four colours from dark to light.
const hues = [222, 186, 46, 300, 158, 250, 206, 95, 336],
  order = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
  made = new Map()
const seedOf = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
const pick = s => {
  let h = seedOf(s)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) % hues.length
}
export function art(name, w = 64, h = 24, own) {
  const id = name + w + 'x' + h + (Array.isArray(own) ? own : '')
  if (made.has(id)) return made.get(id)
  let r = seedOf(name)
  const next = () => (r = (Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 2 ** 32
  const hue = own ?? hues[pick(name)],
    cx = 0.2 + next() * 0.6,
    cy = 0.15 + next() * 0.7,
    a = 3 + next() * 5,
    b = 2 + next() * 4,
    turn = next() * 6,
    box = document.createElement('canvas'),
    pen = box.getContext('2d')
  box.width = w
  box.height = h
  const mix = Array.isArray(own)
  pen.fillStyle = mix ? own[0] : `hsl(${hue} 22% 18%)`
  pen.fillRect(0, 0, w, h)
  const ink = mix
    ? own.slice(1)
    : [
        [30, 29],
        [40, 43],
        [58, 62]
      ].map(([s, l], i) => `hsl(${hue + i * 7} ${s}% ${l}%)`)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h,
        d = Math.hypot(((u - cx) * w) / h, v - cy),
        wave = 0.5 + 0.28 * Math.sin(a * u + b * v + turn) + 0.3 * Math.cos(d * a - turn) - 0.18 * d,
        dither = (order[(y % 4) * 4 + (x % 4)] + 0.5) / 16
      const n = Math.min(3, Math.floor(Math.max(0, Math.min(0.999, wave)) * 3 + dither))
      if (n) {
        pen.fillStyle = ink[n - 1]
        pen.fillRect(x, y, 1, 1)
      }
    }
  const out = `<img class="art" alt="" src="${box.toDataURL()}">`
  made.set(id, out)
  return out
}
