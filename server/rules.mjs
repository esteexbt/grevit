// The payout rules. No network and no database in here, so every rule can be tested alone.
export const owed = (views, per1000) => Math.floor((views * per1000) / 1000)

export function splitRate(rate, instantPer1000) {
  const now = Math.min(instantPer1000, rate)
  return { now, locked: rate - now }
}

// A new public view count arrived. Only views above the highest count so far earn anything,
// so a count that drops and climbs back is never paid twice. `room` is the most that may still be promised.
export function newEarnings(peak, views, rate, instantPer1000, room) {
  const top = Math.max(peak, views),
    part = splitRate(rate, instantPer1000)
  const now = owed(top, part.now) - owed(peak, part.now),
    locked = owed(top, part.locked) - owed(peak, part.locked)
  // When it doesn't all fit, the two parts shrink together. Otherwise a burst of fake views could take a whole share before any check.
  const space = Math.max(0, room),
    fits = now + locked <= space,
    addNow = fits ? now : Math.floor((space * now) / (now + locked)),
    addLocked = fits ? locked : space - addNow
  return { peak: top, addNow, addLocked, full: addNow + addLocked < now + locked }
}

// Where a view came from. People scrolling Shorts, searching or opening a channel are hard to fake cheaply.
// Outside links can be real (a WhatsApp share) but are also what cheap view sellers use.
const TRUSTED = new Set([
  'SHORTS',
  'SUBSCRIBER',
  'YT_SEARCH',
  'YT_CHANNEL',
  'YT_OTHER_PAGE',
  'RELATED_VIDEO',
  'NOTIFICATION',
  'PLAYLIST',
  'HASHTAGS',
  'SOUND_PAGE'
])
export function realViews(report, publicViews) {
  if (!report) return publicViews // channel not connected: we only know what survived YouTube's own clean-up
  let trusted = 0,
    outside = 0
  for (const row of report) TRUSTED.has(row.source) ? (trusted += row.engagedViews) : (outside += row.engagedViews)
  return Math.min(publicViews, trusted + Math.min(outside, Math.floor(trusted / 4)))
}

// A locked payment has waited long enough. Decide how much of it was really earned.
export function finalCheck({ amount, real, rate, alreadyPaid }) {
  const left = Math.max(0, owed(real, rate) - alreadyPaid),
    pay = Math.min(amount, left)
  return { pay, back: amount - pay }
}

// A Fiber channel can only hold a limited number of locked payments at once,
// so each new lock is at least a quarter of what is already locked.
export const lockSize = lockedSoFar => Math.max(250_000, Math.floor(lockedSoFar / 4))
export const clipCap = (cleanClips, caps) => caps[Math.min(cleanClips, caps.length - 1)]
// The fee sits on top of what clippers get: $100 at 8% leaves $92.59 for clippers and $7.41 in fees.
export const forClippers = (total, feePercent) => Math.floor((total * 100) / (100 + feePercent))

// Every person who joins gets an equal part of the budget, and it is never less than `leastShare`.
export const mostSpots = (budget, leastShare) => Math.max(1, Math.floor(budget / leastShare))
