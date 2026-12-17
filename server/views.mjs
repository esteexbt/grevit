// Where view counts come from: YouTube, or a sample clip that plays a made-up clip at high speed.
export function videoId(text) {
  let u
  try {
    u = new URL(text.trim())
  } catch {
    return null
  }
  const host = u.hostname.replace(/^(www|m)\./, '')
  const id =
    host === 'youtu.be'
      ? u.pathname.slice(1)
      : host === 'youtube.com'
        ? (u.pathname.match(/^\/shorts\/([^/]+)/)?.[1] ?? u.searchParams.get('v'))
        : null
  return /^[\w-]{11}$/.test(id ?? '') ? id : null
}
const seconds = iso => {
  const m = iso?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)
  return m ? +(m[1] ?? 0) * 3600 + +(m[2] ?? 0) * 60 + +(m[3] ?? 0) : Infinity
}
// Turns YouTube's refusals into something a person can act on.
function refusal(status, body) {
  const text = JSON.stringify(body ?? ''),
    e = Error('YouTube answered ' + status)
  e.plain = /API_KEY_INVALID|keyInvalid|API key not valid/i.test(text)
    ? 'YouTube doesn’t recognise the key in .env. Copy it again, save the file, then restart the app.'
    : /accessNotConfigured|SERVICE_DISABLED/i.test(text)
      ? 'YouTube Data API v3 is switched off for this key. Enable it in Google Cloud, wait a few minutes, then restart the app.'
      : /quotaExceeded|RATE_LIMIT/i.test(text)
        ? 'Today’s free YouTube limit is used up. It resets at midnight Pacific time.'
        : /API_KEY_(SERVICE|HTTP|IP)|blocked/i.test(text)
          ? 'This key isn’t allowed to read YouTube. Check its restrictions in Google Cloud.'
          : null
  return e
}
// Up to 50 videos per request. Returns a Map; a video that is missing from it was removed or made private.
export async function readYouTube(key, ids) {
  const url = new URL(process.env.YOUTUBE_URL || 'https://www.googleapis.com/youtube/v3/videos')
  url.search = new URLSearchParams({
    part: 'snippet,statistics,status,contentDetails,paidProductPlacementDetails',
    id: ids.join(','),
    key,
    maxResults: 50
  })
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw refusal(res.status, await res.json().catch(() => null))
  return new Map(
    (await res.json()).items.map(v => [
      v.id,
      {
        title: v.snippet.title,
        channel: v.snippet.channelTitle,
        description: v.snippet.description,
        views: v.statistics.viewCount === undefined ? null : Number(v.statistics.viewCount),
        public: v.status.privacyStatus === 'public',
        seconds: seconds(v.contentDetails.duration),
        paidLabel: !!v.paidProductPlacementDetails?.hasPaidProductPlacement
      }
    ])
  )
}
export function whyNot(v, code) {
  if (!v || !v.public) return 'YouTube can’t find that video. Make sure it is public.'
  if (v.views === null) return 'The view count is hidden on that video. Turn it on, then try again.'
  if (v.seconds > 900) return 'That video is longer than 15 minutes.'
  if (!v.description.includes(code)) return `Add ${code} to the video’s description, then try again. It proves the video is yours.`
  if (!v.paidLabel) return 'Turn on “paid promotion” for the video in YouTube, then try again. Viewers have to be told.'
  return null
}
// Replays. The view counts jump and stall on purpose, the way YouTube's do.
export const replays = {
  honest: {
    counts: [0, 120, 340, 340, 1150, 2600, 2600, 4300, 5900, 5900, 7400, 8600, 9200, 9400],
    report: [
      { source: 'SHORTS', engagedViews: 8700 },
      { source: 'YT_CHANNEL', engagedViews: 420 },
      { source: 'EXT_URL', engagedViews: 280 }
    ]
  },
  steady: {
    counts: [0, 200, 500, 900, 900, 1500, 2100, 2800, 2800, 3600, 4300, 5000],
    report: [
      { source: 'SHORTS', engagedViews: 4500 },
      { source: 'YT_SEARCH', engagedViews: 300 },
      { source: 'EXT_URL', engagedViews: 200 }
    ]
  },
  fake: {
    counts: [0, 60, 2500, 5000, 7500, 9400, 9400, 9400],
    report: [
      { source: 'EXT_URL', engagedViews: 9340 },
      { source: 'SHORTS', engagedViews: 60 }
    ]
  }
}
