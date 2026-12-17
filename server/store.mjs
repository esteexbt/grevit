import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes } from 'node:crypto'
export const newId = () => randomBytes(8).toString('hex')
export function openStore(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS campaigns(id TEXT PRIMARY KEY, owner TEXT NOT NULL, title TEXT NOT NULL, brief TEXT NOT NULL, source TEXT NOT NULL,
    rate INTEGER NOT NULL, total INTEGER NOT NULL, budget INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', created INTEGER NOT NULL, host TEXT NOT NULL DEFAULT '', sample INTEGER NOT NULL DEFAULT 0,
    spots INTEGER NOT NULL DEFAULT 0, share INTEGER NOT NULL DEFAULT 0); -- how many people can join, and the most one of them can earn
  CREATE TABLE IF NOT EXISTS clips(id TEXT PRIMARY KEY, campaign TEXT NOT NULL REFERENCES campaigns(id), owner TEXT NOT NULL, kind TEXT NOT NULL,
    video TEXT UNIQUE, title TEXT NOT NULL, channel TEXT NOT NULL DEFAULT '', status TEXT NOT NULL, cap INTEGER NOT NULL,
    baseline INTEGER NOT NULL DEFAULT 0, views INTEGER NOT NULL DEFAULT 0, peak INTEGER NOT NULL DEFAULT 0,
    now_owed INTEGER NOT NULL DEFAULT 0, locked_owed INTEGER NOT NULL DEFAULT 0, drip INTEGER NOT NULL DEFAULT 0, drip_until INTEGER NOT NULL DEFAULT 0, drip_at INTEGER NOT NULL DEFAULT 0,
    to_lock INTEGER NOT NULL DEFAULT 0, missing INTEGER NOT NULL DEFAULT 0, full INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, started INTEGER, ends INTEGER,
    checked INTEGER NOT NULL DEFAULT 0, -- 1: the automatic check said yes, so the host can still stop it on the first day
    note TEXT NOT NULL DEFAULT '', -- why the automatic check left it to the host
    tries INTEGER NOT NULL DEFAULT 0, check_at INTEGER NOT NULL DEFAULT 0); -- automatic checks still allowed for a pasted link
  CREATE INDEX IF NOT EXISTS clips_owner ON clips(owner, status);
  CREATE INDEX IF NOT EXISTS clips_campaign ON clips(campaign, status);
  CREATE INDEX IF NOT EXISTS clips_status ON clips(status);
  CREATE INDEX IF NOT EXISTS campaigns_owner ON campaigns(owner);
  CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY, clip TEXT NOT NULL REFERENCES clips(id), kind TEXT NOT NULL, amount INTEGER NOT NULL,
    preimage TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, state TEXT NOT NULL, created INTEGER NOT NULL, release_at INTEGER, done INTEGER);
  CREATE INDEX IF NOT EXISTS payments_clip ON payments(clip, state);
  CREATE TABLE IF NOT EXISTS withdrawals(id TEXT PRIMARY KEY, owner TEXT NOT NULL, amount INTEGER NOT NULL, invoice TEXT NOT NULL UNIQUE, state TEXT NOT NULL, created INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS withdrawals_owner ON withdrawals(owner);
  CREATE TABLE IF NOT EXISTS deposits(id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, invoice TEXT, hash TEXT UNIQUE, state TEXT NOT NULL, created INTEGER NOT NULL, done INTEGER);
  CREATE INDEX IF NOT EXISTS deposits_owner ON deposits(owner, state);
  CREATE TABLE IF NOT EXISTS points(clip TEXT NOT NULL, t INTEGER NOT NULL, views INTEGER NOT NULL, paid INTEGER NOT NULL, locked INTEGER NOT NULL);
  CREATE INDEX IF NOT EXISTS points_clip ON points(clip, t);`)
  // Columns added later, so an older database keeps working.
  const add = (table, name, kind) => {
    const isNew = !db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .some(c => c.name === name)
    if (isNew) db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${kind}`)
    return isNew
  }
  add('campaigns', 'free', 'INTEGER NOT NULL DEFAULT 0') // how much of `total` came from free test money; the rest came from the host's wallet
  // 1: the host paid for this campaign. Samples, and campaigns that closed before wallets paid for them, stay 0.
  if (add('campaigns', 'funded', 'INTEGER NOT NULL DEFAULT 0'))
    db.exec(`UPDATE campaigns SET funded=1, free=total WHERE status='open' AND sample=0 AND owner!='house';
    INSERT INTO deposits(id,owner,kind,amount,state,created,done) SELECT lower(hex(randomblob(8))), owner, 'gift', MAX(100000000, SUM(total)), 'paid', MIN(created), MIN(created) FROM campaigns WHERE funded=1 GROUP BY owner`)
  const cache = new Map(),
    q = sql => {
      if (!cache.has(sql)) cache.set(sql, db.prepare(sql))
      return cache.get(sql)
    }
  return {
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    run: (sql, ...a) => q(sql).run(...a),
    together(fn) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const r = fn()
        db.exec('COMMIT')
        return r
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    close: () => db.close()
  }
}
