// Signing in with Google and posting a video to the person's own YouTube channel.
// Grevit only asks to upload. The sign-in is kept in memory for about an hour and never written down.
import { openAsBlob } from 'node:fs'
import { randomBytes } from 'node:crypto'
const LOGIN = process.env.GOOGLE_LOGIN_URL || 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token', UPLOAD = process.env.YOUTUBE_UPLOAD_URL || 'https://www.googleapis.com/upload/youtube/v3/videos'
const PICTURE = process.env.YOUTUBE_PICTURE_URL || 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set'
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload'
const problem = (plain, signIn = false) => Object.assign(Error(plain), { plain, signIn })

// YouTube refuses < and > in titles and descriptions.
const safe = (s, max) => s.replace(/[<>]/g, '').slice(0, max)
export const details = ({ title, description = '', tags = [], category = 22, kids = false, campaign, code }) => ({
  snippet: { title: safe(title, 100), categoryId: String(category), ...(tags.length && { tags }), description: safe([description, campaign.source, `Paid promotion for ${campaign.host}.`, code].filter(Boolean).join('\n\n'), 5000) },
  status: { privacyStatus: 'public', selfDeclaredMadeForKids: kids },
  paidProductPlacementDetails: { hasPaidProductPlacement: true } // viewers have to be told
})

export function makePoster({ googleId: id, googleSecret: secret }) {
  if (!id || !secret) return null
  const people = new Map(), asking = new Map()
  const connected = me => (people.get(me)?.until ?? 0) > Date.now()
  return {
    connected,
    // Step 1: send the person to Google, with a one-time code so nobody else can finish this sign-in.
    begin(me, back, home) {
      const state = randomBytes(16).toString('hex'); for (const [k, v] of asking) if (v.until < Date.now()) asking.delete(k)
      asking.set(state, { me, back, home, until: Date.now() + 10 * 60_000 })
      return LOGIN + '?' + new URLSearchParams({ client_id: id, redirect_uri: home + '/youtube/done', response_type: 'code', scope: SCOPE, state, prompt: 'select_account' })
    },
    // Step 2: Google sends them back with a code, which is swapped for permission to upload.
    async finish(me, query) {
      const ask = asking.get(query.get('state')); asking.delete(query.get('state')); if (!ask || ask.me !== me || ask.until < Date.now()) return null
      if (!query.get('code')) return ask.back
      const res = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(15000), body: new URLSearchParams({ code: query.get('code'), client_id: id, client_secret: secret, redirect_uri: ask.home + '/youtube/done', grant_type: 'authorization_code' }) })
      const t = await res.json().catch(() => ({})); if (res.ok && t.access_token && String(t.scope ?? SCOPE).includes(SCOPE)) people.set(me, { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 })
      return ask.back
    },
    async post(me, { file, type, ...about }) {
      if (!connected(me)) throw problem('Connect YouTube to post it.', true)
      const blob = await openAsBlob(file), auth = { authorization: 'Bearer ' + people.get(me).token }
      const begin = await fetch(UPLOAD + '?uploadType=resumable&part=snippet,status,paidProductPlacementDetails', { method: 'POST', signal: AbortSignal.timeout(20000), headers: { ...auth, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': type, 'x-upload-content-length': String(blob.size) }, body: JSON.stringify(details(about)) })
      if (!begin.ok) {
        const text = await begin.text(); if (begin.status === 401) { people.delete(me); throw problem('Your YouTube sign-in ran out. Connect it again to post.', true) }
        throw problem(/youtubeSignupRequired/.test(text) ? 'That Google account has no YouTube channel yet. Create one on YouTube, then try again.' : /quota|rateLimit|uploadLimit/i.test(text) ? 'YouTube won’t take more videos from Grevit today. Post it yourself and paste the link.' : 'YouTube didn’t accept the video. Try again, or post it yourself and paste the link.')
      }
      const res = await fetch(begin.headers.get('location'), { method: 'PUT', signal: AbortSignal.timeout(10 * 60_000), headers: { ...auth, 'content-type': type }, body: blob }), v = await res.json().catch(() => ({}))
      if (!res.ok || !v.id) throw problem('The upload to YouTube stopped halfway. Try again.')
      const token = people.get(me)?.token
      return { token, video: v.id, title: v.snippet?.title ?? about.title, channel: v.snippet?.channelTitle ?? 'Your channel', public: v.status?.privacyStatus !== 'private' }
    },
    // YouTube can drop a thumbnail that arrives while a Short is still being processed, so the caller sends it more than once.
    async picture(token, video, file) {
      const res = await fetch(`${PICTURE}?uploadType=media&videoId=${video}`, { method: 'POST', signal: AbortSignal.timeout(60_000), headers: { authorization: 'Bearer ' + token, 'content-type': 'image/jpeg' }, body: await openAsBlob(file) })
      if (res.status === 403) throw problem('YouTube didn’t take your thumbnail. It only allows them on channels with a confirmed phone number: youtube.com/verify')
      if (!res.ok) throw Error(`thumbnail: YouTube answered ${res.status}`)
    }
  }
}
