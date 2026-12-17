// Signing in with Google and posting a video to the person's own YouTube channel.
// Grevit only asks to upload. The sign-in is kept in memory for about an hour and never written down.
import { openAsBlob } from 'node:fs'
import { makeGoogle } from './google.mjs'
const UPLOAD = process.env.YOUTUBE_UPLOAD_URL || 'https://www.googleapis.com/upload/youtube/v3/videos'
const PICTURE = process.env.YOUTUBE_PICTURE_URL || 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set'
const SCOPE = 'https://www.googleapis.com/auth/youtube.upload'
const problem = (plain, signIn = false) => Object.assign(Error(plain), { plain, signIn })

// YouTube refuses < and > in titles and descriptions.
const safe = (s, max) => s.replace(/[<>]/g, '').slice(0, max)
export const details = ({ title, description = '', tags = [], category = 22, kids = false, campaign, code }) => ({
  snippet: {
    title: safe(title, 100),
    categoryId: String(category),
    ...(tags.length && { tags }),
    description: safe([description, campaign.source, `Paid promotion for ${campaign.host}.`, code].filter(Boolean).join('\n\n'), 5000)
  },
  status: { privacyStatus: 'public', selfDeclaredMadeForKids: kids },
  paidProductPlacementDetails: { hasPaidProductPlacement: true } // viewers have to be told
})

export function makePoster(keys) {
  const google = makeGoogle(keys)
  if (!google) return null
  const people = new Map()
  const connected = me => (people.get(me)?.until ?? 0) > Date.now()
  return {
    connected,
    begin: (me, back, home) => google.begin(SCOPE, home, { me, back }),
    // Returns the page they came from, or nothing if this person didn't start this sign-in.
    async finish(me, query) {
      const trip = google.returned(query)
      if (!trip || trip.me !== me || trip.late) return null
      const t = query.get('code') ? await google.swap(query, trip.home) : null
      if (t?.access_token && String(t.scope ?? SCOPE).includes(SCOPE))
        people.set(me, { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 })
      return trip.back
    },
    async post(me, { file, type, ...about }) {
      if (!connected(me)) throw problem('Connect YouTube to post it.', true)
      const blob = await openAsBlob(file),
        auth = { authorization: 'Bearer ' + people.get(me).token }
      const begin = await fetch(UPLOAD + '?uploadType=resumable&part=snippet,status,paidProductPlacementDetails', {
        method: 'POST',
        signal: AbortSignal.timeout(20000),
        headers: {
          ...auth,
          'content-type': 'application/json; charset=UTF-8',
          'x-upload-content-type': type,
          'x-upload-content-length': String(blob.size)
        },
        body: JSON.stringify(details(about))
      })
      if (!begin.ok) {
        const text = await begin.text()
        if (begin.status === 401) {
          people.delete(me)
          throw problem('Your YouTube sign-in ran out. Connect it again to post.', true)
        }
        throw problem(
          /youtubeSignupRequired/.test(text)
            ? 'That Google account has no YouTube channel yet. Create one on YouTube, then try again.'
            : /quota|rateLimit|uploadLimit/i.test(text)
              ? 'YouTube won’t take more videos from Grevit today. Post it yourself and paste the link.'
              : 'YouTube didn’t accept the video. Try again, or post it yourself and paste the link.'
        )
      }
      const res = await fetch(begin.headers.get('location'), {
          method: 'PUT',
          signal: AbortSignal.timeout(10 * 60_000),
          headers: { ...auth, 'content-type': type },
          body: blob
        }),
        v = await res.json().catch(() => ({}))
      if (!res.ok || !v.id) throw problem('The upload to YouTube stopped halfway. Try again.')
      const token = people.get(me)?.token
      return { token, video: v.id, title: v.snippet?.title ?? about.title, channel: v.snippet?.channelTitle ?? 'Your channel' }
    },
    // YouTube can drop a thumbnail that arrives while a Short is still being processed, so the caller sends it more than once.
    async picture(token, video, file) {
      const res = await fetch(`${PICTURE}?uploadType=media&videoId=${video}`, {
        method: 'POST',
        signal: AbortSignal.timeout(60_000),
        headers: { authorization: 'Bearer ' + token, 'content-type': 'image/jpeg' },
        body: await openAsBlob(file)
      })
      if (res.status === 403)
        throw problem(
          'YouTube didn’t take your thumbnail. It only allows them on channels with a confirmed phone number: youtube.com/verify'
        )
      if (!res.ok) throw Error(`thumbnail: YouTube answered ${res.status}`)
    }
  }
}
