// The charts. Money is drawn as two stacked layers, views as one. Pointing at one shows the numbers at that moment.
import { num, usd } from '/kit.js'
const main = document.querySelector('#main')
let plotted = []
const nice = top => {
  const raw = top / 4.2,
    p = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(m => m >= raw)
}
export function plot(points, kind) {
  if (points.length < 3)
    return `<div class="noplot">${kind === 'money' ? 'Earnings will draw here as views come in.' : 'Views will draw here once a video is live.'}</div>`
  plotted = points
  const t0 = points[0].t,
    span = Math.max(points.at(-1).t - t0, 1),
    all = p => (kind === 'money' ? p.paid + p.locked : p.views),
    unit = kind === 'money' ? 1e6 : 1,
    hi = Math.max(...points.map(all), kind === 'money' ? 3e4 : 10) * 1.08,
    step = nice(hi / unit) * unit
  // Always the same number of points, so each update can glide into the next one.
  let at = 0
  const even = Array.from({ length: 97 }, (_, i) => {
    const t = t0 + (span * i) / 96
    while (at < points.length - 1 && points[at + 1].t <= t) at++
    const a = points[at],
      b = points[at + 1] ?? a,
      f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0,
      mix = k => a[k] + (b[k] - a[k]) * f
    return { x: i / 0.96, views: mix('views'), paid: mix('paid'), locked: mix('locked') }
  })
  const y = v => 100 - (v / hi) * 100,
    shape = f => `clip-path:polygon(0% 100%,${even.map(p => `${p.x.toFixed(2)}% ${y(f(p)).toFixed(2)}%`).join(',')},100% 100%)`,
    line = f => {
      const d = even.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${y(f(p)).toFixed(2)}`).join('')
      return `<path d="${d}" style="d:path('${d}')" fill="none" stroke="var(--yours)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`
    }
  const time = t =>
      new Date(t).toLocaleString([], span > 86400e3 ? { month: 'short', day: 'numeric' } : { hour: 'numeric', minute: '2-digit' }),
    marks = [1, 2, 3, 4].map(n => n * step).filter(v => v < hi * 0.97)
  return `<div class="plot" data-plot="${kind}"><div class="area num" role="img" aria-label="${kind === 'money' ? `Earnings over time, now ${usd(all(points.at(-1)))}` : `Views over time, now ${num(points.at(-1).views)}`}">${marks.map(v => `<hr style="top:${y(v)}%">`).join('')}<div class="stripe" style="${shape(all)}${kind === 'money' ? '' : ';background:var(--tint)'}"></div>${kind === 'money' ? `<div class="solid" style="${shape(p => p.paid)}"></div>` : ''}<svg viewBox="0 0 100 100" preserveAspectRatio="none">${line(all)}</svg>${marks.map(v => `<small style="top:${y(v)}%">${kind === 'money' ? '$' + (v / 1e6).toFixed(step % 1e6 ? 2 : 0) : num(v)}</small>`).join('')}</div><div class="ax num"><span>${time(t0)}</span><span>${time(points.at(-1).t)}</span></div></div>`
}
let mouse = null
export function hover() {
  document.querySelectorAll('.tip,.hair').forEach(n => n.remove())
  const box = document.querySelector('.plot')
  if (!mouse || !box || !plotted.length) return
  const r = box.getBoundingClientRect(),
    f = (mouse.x - r.left) / r.width
  if (f < 0 || f > 1 || mouse.y < r.top || mouse.y > r.top + box.querySelector('.area').offsetHeight) return
  const t = plotted[0].t + f * (plotted.at(-1).t - plotted[0].t),
    p = plotted.findLast(q => q.t <= t) ?? plotted[0],
    px = f * r.width,
    tip = Object.assign(document.createElement('div'), { className: 'tip num' }),
    hair = Object.assign(document.createElement('div'), { className: 'hair' })
  tip.innerHTML =
    box.dataset.plot === 'money'
      ? `${usd(p.paid)} yours<br>${usd(p.locked)} locked<br>${num(p.views)} views`
      : `${num(p.views)} views<br>${usd(p.paid)} paid`
  hair.style.left = px + 'px'
  box.append(hair, tip)
  tip.style.left = Math.min(Math.max(px + 12, 0), r.width - tip.offsetWidth) + 'px'
}
main.addEventListener('pointermove', e => {
  mouse = { x: e.clientX, y: e.clientY }
  hover()
})
main.addEventListener('pointerleave', () => {
  mouse = null
  hover()
})
