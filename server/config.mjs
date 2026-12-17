import { existsSync } from 'node:fs'
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net'
setDefaultAutoSelectFamilyAttemptTimeout(5000) // Node gives up on a connection after a quarter of a second, which is too soon on a slow network
if (existsSync('.env')) process.loadEnvFile('.env')
const env = process.env,
  practice = process.argv.includes('--practice')
export const USD = 1_000_000 // money is counted in millionths of a dollar, always whole numbers
const HOUR = 3600_000
const publicUrl = (env.PUBLIC_URL || (env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + env.RAILWAY_PUBLIC_DOMAIN : '')).trim().replace(/\/+$/, '')
export const config = {
  port: Number(env.PORT || 3000),
  // The address people use once Grevit is online, like https://grevit.example.com. Empty means this computer only.
  publicUrl,
  gift: 100 * USD,
  giftAgain: 24 * HOUR, // free test money for hosts: how much, and how long until someone who used it up can get more
  filmMost: (publicUrl ? 95 : 1024) * 1024 ** 2, // the biggest video someone can add. Online, Cloudflare stops anything over 100 MB
  filmSpace: publicUrl ? 800 * 1024 ** 2 : Infinity, // how much disk all waiting videos may use together
  filmFolder: env.FILMS_DIR || '', // empty means next to the records
  youtubeKey: env.YOUTUBE_API_KEY || '',
  // Posting to YouTube from inside Grevit. Without these two, people post by themselves and paste the link.
  googleId: env.GOOGLE_CLIENT_ID || '',
  googleSecret: env.GOOGLE_CLIENT_SECRET || '',
  // The automatic check. Without a key, the host looks at every video.
  geminiKey: env.GEMINI_API_KEY || '', // Fastest first. The next one steps in whenever one is busy or slow.
  geminiModels: (env.GEMINI_MODEL || 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash,gemini-3.8-flash')
    .split(',')
    .map(m => m.trim())
    .filter(Boolean),
  campaignNode: practice ? '' : env.CAMPAIGN_NODE || '',
  clipperNode: practice ? '' : env.CLIPPER_NODE || '',
  currency: env.FIBER_CURRENCY || 'Fibt',
  ckbPerDollar: Number(env.CKB_PER_DOLLAR || 1),
  dataFile: env.DATA_FILE || (env.CAMPAIGN_NODE && !practice ? 'data/fiber.db' : 'data/app.db'),
  // Practice and Fiber keep separate records, so practice earnings can never be taken out as real coins.
  instantPer1000: 0.2 * USD, // paid straight away; kept below what fake views cost
  feePercent: 8, // added to what clippers are paid, charged to the campaign
  leastShare: 2 * USD, // the smallest part of a budget one person can get
  clipCaps: [10 * USD, 50 * USD, 250 * USD], // most one clip can earn: 1st, 2nd, then every later clean clip
  holdFor: 24 * HOUR, // how long a spot waits for its video
  answerFor: 48 * HOUR, // how long a host has to answer before the answer is yes
  stopFor: 24 * HOUR, // how long a host can stop a video that only the automatic check has seen
  earnFor: 7 * 24 * HOUR, // how long an approved clip keeps earning
  lockFor: 72 * HOUR, // how long the locked part waits for the final check
  youtubeEvery: 60_000,
  replay: { every: 2500, lockFor: 22_000 }
}
