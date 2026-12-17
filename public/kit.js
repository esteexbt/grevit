// Small things every page uses.
import { icons } from '/icons.js'
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${icons[n]}</svg>`
export const usd = n => '$' + (n / 1e6).toFixed(2),
  num = n => Math.round(n).toLocaleString('en-US') // money is counted in millionths of a dollar
export const still = matchMedia('(prefers-reduced-motion: reduce)') // this person asked for less movement
