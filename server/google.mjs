// The trip to Google and back, shared by signing in (accounts.mjs) and posting to YouTube (post.mjs).
import { randomBytes } from 'node:crypto'
const LOGIN = process.env.GOOGLE_LOGIN_URL || 'https://accounts.google.com/o/oauth2/v2/auth',
  TOKEN = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token'

export function makeGoogle({ googleId: id, googleSecret: secret }) {
  if (!id || !secret) return null
  const asking = new Map()
  return {
    // Step 1: the address to send someone to. `trip` is remembered until they return, with a one-time code so nobody else can finish it.
    begin(scope, home, trip) {
      const state = randomBytes(16).toString('hex')
      for (const [k, v] of asking) if (v.until < Date.now()) asking.delete(k)
      asking.set(state, { ...trip, home, until: Date.now() + 10 * 60_000 })
      return (
        LOGIN +
        '?' +
        new URLSearchParams({
          client_id: id,
          redirect_uri: home + '/youtube/done',
          response_type: 'code',
          scope,
          state,
          prompt: 'select_account'
        })
      )
    },
    // Step 2: they are back. Returns the trip they started, once, or nothing if it wasn't started here.
    returned(query) {
      const state = query.get('state'),
        trip = asking.get(state)
      asking.delete(state)
      return trip ? { ...trip, late: trip.until < Date.now() } : null
    },
    // Step 3: Google's code is swapped for what was asked for. Returns nothing if Google says no.
    async swap(query, home) {
      const res = await fetch(TOKEN, {
        method: 'POST',
        signal: AbortSignal.timeout(20_000),
        body: new URLSearchParams({
          code: query.get('code'),
          client_id: id,
          client_secret: secret,
          redirect_uri: home + '/youtube/done',
          grant_type: 'authorization_code'
        })
      })
      const answer = await res.json().catch(() => ({}))
      return res.ok ? answer : null
    }
  }
}
