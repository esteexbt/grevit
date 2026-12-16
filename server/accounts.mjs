// Who is who. Anyone can look around without an account: the browser gets a random key in a cookie, and that is a guest.
// An account ties that key to a person, so the same wallet and campaigns open on any device. Two ways in: email and password, or Google.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
const LOGIN = process.env.GOOGLE_LOGIN_URL || 'https://accounts.google.com/o/oauth2/v2/auth', TOKEN = process.env.GOOGLE_TOKEN_URL || 'https://oauth2.googleapis.com/token'
const key = () => randomBytes(16).toString('hex'), stretch = promisify(scrypt)
// Passwords are never stored. What is kept is slow to work out from a password, and impossible to turn back into one.
export async function lockPassword(password, salt = randomBytes(16)) { return salt.toString('hex') + ':' + (await stretch(password.normalize('NFKC'), salt, 64)).toString('hex') }
export async function samePassword(password, kept) {
  const [salt, want] = (kept || '00:' + '00'.repeat(64)).split(':'), got = await stretch(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 64)
  return timingSafeEqual(got, Buffer.from(want, 'hex')) && !!kept // the same work is done when there is no such account, so timing gives nothing away
}
// Google sends this straight to our server over a secure connection, so it only has to be read and checked.
export function readIdToken(token, clientId, now = Date.now()) {
  try { const t = JSON.parse(Buffer.from(token.split('.')[1], 'base64url')); if (t.aud !== clientId || !/^(https:\/\/)?accounts\.google\.com$/.test(t.iss) || t.exp * 1000 < now || !t.sub || !t.email || t.email_verified === false) return null
    return { sub: String(t.sub), email: String(t.email).toLowerCase(), name: String(t.given_name || t.name || 'You').trim().slice(0, 40) } } catch { return null }
}

export function makeAccounts({ store: db, googleId: id, googleSecret: secret, Problem = Error }) {
  db.run('CREATE TABLE IF NOT EXISTS people(owner TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, google TEXT UNIQUE, password TEXT, created INTEGER NOT NULL)')
  db.run('CREATE TABLE IF NOT EXISTS tickets(cookie TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES people(owner), created INTEGER NOT NULL)')
  db.run('CREATE TABLE IF NOT EXISTS photos(owner TEXT PRIMARY KEY REFERENCES people(owner), id TEXT NOT NULL, image BLOB NOT NULL)')
  if (db.get("SELECT 1 FROM sqlite_master WHERE name='accounts'")) { // made by an earlier version
    db.run('INSERT OR IGNORE INTO people SELECT owner,lower(email),name,google,NULL,created FROM accounts'); db.run('INSERT OR IGNORE INTO tickets SELECT cookie,owner,created FROM sessions WHERE owner IN (SELECT owner FROM people)') }
  const asking = new Map(), wrong = new Map(), find = email => db.get('SELECT * FROM people WHERE email=?', email)
  const userOf = owner => { const p = db.get('SELECT name,email,google,password FROM people WHERE owner=?', owner); return p ? { name: p.name, email: p.email, google: !!p.google, password: !!p.password, photo: db.get('SELECT id FROM photos WHERE owner=?', owner)?.id ?? '' } : null }
  // The cookie of someone signed in is only a ticket, so signing out really ends it.
  function whoIs(cookie) {
    if (!cookie) return null; const t = db.get('SELECT owner FROM tickets WHERE cookie=?', cookie); if (t) return t.owner
    return userOf(cookie) ? null : cookie
  }
  // Opens an account in this browser and brings along what was done here as a guest. Returns the new cookie.
  function open(guest, person) {
    const cookie = key(), isGuest = guest && !userOf(guest)
    db.together(() => {
      let owner = person.owner
      if (!owner) { owner = isGuest ? guest : key(); db.run('INSERT INTO people VALUES(?,?,?,?,?,?)', owner, person.email, person.name, person.google ?? null, person.password ?? null, Date.now()) }
      else if (isGuest) for (const t of ['campaigns', 'clips', 'withdrawals']) db.run(`UPDATE ${t} SET owner=? WHERE owner=?`, owner, guest)
      db.run('INSERT INTO tickets VALUES(?,?,?)', cookie, owner, Date.now())
    }); return cookie
  }
  const readEmail = v => { const e = String(v ?? '').trim().toLowerCase(); if (e.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) throw new Problem('That email doesn’t look right.'); return e }
  const readPassword = v => { const p = String(v ?? ''); if (p.length < 8) throw new Problem('Use at least 8 characters for your password.'); if (p.length > 200) throw new Problem('That password is too long.'); return p }
  async function create(guest, b) {
    const email = readEmail(b.email), password = readPassword(b.password), name = String(b.name ?? '').trim().slice(0, 40); if (!name) throw new Problem('Add your name.')
    const kept = await lockPassword(password), old = find(email); if (old) throw new Problem(old.password ? 'You already have an account with that email. Sign in instead.' : 'That email signs in with Google. Use the Google button.')
    return open(guest, { email, name, password: kept })
  }
  async function enter(guest, b) {
    const email = readEmail(b.email), now = Date.now(), past = (wrong.get(email) ?? []).filter(t => now - t < 15 * 60_000); if (past.length >= 8) throw new Problem('Too many tries. Wait 15 minutes, or continue with Google.')
    const p = find(email); if (!await samePassword(String(b.password ?? '').slice(0, 200), p?.password)) { wrong.set(email, [...past, now]); if (wrong.size > 5000) wrong.clear(); throw new Problem('That email and password don’t match.') }
    wrong.delete(email); return open(guest, p)
  }
  // Google proves who owns an email. If a password account already uses it, that account becomes theirs and the old password stops working,
  // because nobody ever proved that whoever set it owned the email. This is also the way back in for a forgotten password.
  function enterGoogle(guest, g) {
    let p = db.get('SELECT * FROM people WHERE google=?', g.sub)
    if (!p && (p = find(g.email))) db.together(() => { db.run('UPDATE people SET google=?, password=NULL WHERE owner=?', g.sub, p.owner); db.run('DELETE FROM tickets WHERE owner=?', p.owner) })
    return open(guest, p ?? { email: g.email, name: g.name, google: g.sub })
  }
  // From Settings: adds Google to the account that is already open, unless that Google belongs to another account.
  const attach = (owner, g) => { if (!db.get('SELECT 1 FROM people WHERE google=?', g.sub)) db.run('UPDATE people SET google=? WHERE owner=?', g.sub, owner) }
  async function setPassword(owner, b) {
    const p = db.get('SELECT * FROM people WHERE owner=?', owner); if (!p) throw new Problem('Sign in first.')
    if (p.password && !await samePassword(String(b.now ?? ''), p.password)) throw new Problem('Your current password isn’t right.')
    db.run('UPDATE people SET password=? WHERE owner=?', await lockPassword(readPassword(b.next)), owner)
  }
  return {
    google: !!(id && secret), whoIs, userOf, create, enter, enterGoogle, setPassword,
    leave: cookie => db.run('DELETE FROM tickets WHERE cookie=?', cookie ?? ''),
    rename: (owner, name) => db.run('UPDATE people SET name=? WHERE owner=?', name, owner),
    // Profile pictures arrive already cropped, as a small JPEG.
    async keepPhoto(owner, req) {
      if (!userOf(owner)) throw new Problem('Sign in first.'); const parts = []; let size = 0
      for await (const p of req) { if ((size += p.length) > 400 * 1024) throw new Problem('That picture is too big.'); parts.push(p) }
      const image = Buffer.concat(parts); if (image.length < 4 || image.readUIntBE(0, 3) !== 0xffd8ff) throw new Problem('That picture couldn’t be read. Try another one.')
      db.run('INSERT INTO photos VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET id=excluded.id, image=excluded.image', owner, key(), image)
    },
    dropPhoto: owner => db.run('DELETE FROM photos WHERE owner=?', owner),
    photo: owner => db.get('SELECT image FROM photos WHERE owner=?', owner)?.image ?? null,
    begin(cookie, back, home, link = false) {
      const state = key(); for (const [k, v] of asking) if (v.until < Date.now()) asking.delete(k)
      asking.set(state, { cookie, back, home, link, until: Date.now() + 10 * 60_000 })
      return LOGIN + '?' + new URLSearchParams({ client_id: id, redirect_uri: home + '/youtube/done', response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' })
    },
    // Returns nothing if this visit isn't the end of a sign-in, so the YouTube step can have a look at it.
    async finish(cookie, query) {
      const ask = asking.get(query.get('state')); if (!ask) return null; asking.delete(query.get('state')); const out = { back: ask.back }
      if (ask.cookie !== cookie || ask.until < Date.now() || !query.get('code')) return { back: 'signin' }
      const res = await fetch(TOKEN, { method: 'POST', signal: AbortSignal.timeout(20000), body: new URLSearchParams({ code: query.get('code'), client_id: id, client_secret: secret, redirect_uri: ask.home + '/youtube/done', grant_type: 'authorization_code' }) })
      const t = await res.json().catch(() => ({})), person = res.ok && t.id_token ? readIdToken(t.id_token, id) : null; if (!person) return { back: 'signin' }
      const me = whoIs(cookie); if (ask.link && userOf(me)) { attach(me, person); return out }
      out.cookie = enterGoogle(whoIs(cookie), person); return out
    }
  }
}
