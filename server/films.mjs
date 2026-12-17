// What happens to a film after it is handed over: save it, check it, post it, delete it.
// The page asks how far it is. Steps: saved, checking, no, connect, posting, done, stuck.
import { createWriteStream, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
const KEEP = 60 * 60_000
const TYPES = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp' }

const sizeText = n => (n >= 1024 ** 3 ? Math.round(n / 1024 ** 3) + ' GB' : Math.round(n / 1024 ** 2) + ' MB')
export function makeFilms({ most, space = Infinity, folder, engine, store, check, poster, Problem, log = console.error }) {
  mkdirSync(folder, { recursive: true })
  for (const f of readdirSync(folder)) rmSync(join(folder, f), { force: true }) // left over from a restart
  const films = new Map(),
    abouts = new Map(),
    pictures = new Map(),
    picture = id => join(folder, id + '.jpg')
  const drop = id => {
    const f = films.get(id)
    if (f) {
      films.delete(id)
      rmSync(f.file, { force: true })
    }
  }
  setInterval(() => {
    for (const [id, f] of films) if (!f.busy && Date.now() - f.at > KEEP) drop(id)
    for (const [id, a] of abouts)
      if (!films.has(id) && Date.now() - a.at > KEEP) {
        abouts.delete(id)
        rmSync(picture(id), { force: true })
      }
  }, 60_000).unref()
  const campaign = id => store.get('SELECT k.* FROM campaigns k JOIN clips l ON l.campaign=k.id WHERE l.id=?', id)

  // Title, description and the rest. Sent before the video, and checked here because the page can't be trusted.
  function describe(me, id, b) {
    engine.held(me, id)
    if (films.get(id)?.busy) throw new Problem('This video is already being posted.')
    const text = (v, max, name) => {
      const s = String(v ?? '').trim()
      if (s.length > max) throw new Problem(`Keep the ${name} under ${max} characters.`)
      return s
    }
    const title = text(b.title, 100, 'title'),
      tags = [
        ...new Set(
          text(b.tags, 480, 'tags')
            .split(',')
            .map(t => t.replace(/[<>#]/g, '').trim())
            .filter(t => t.length > 1)
        )
      ]
    if (!title) throw new Problem('Add a title.')
    while (tags.reduce((a, t) => a + t.length + 1 + (t.includes(' ') ? 2 : 0), 0) > 500) tags.pop() // YouTube's own way of counting
    const category = Number(b.category)
    if (!Number.isInteger(category) || category < 1 || category > 44) throw new Problem('Choose a category.')
    if (!b.thumbnail) rmSync(picture(id), { force: true })
    abouts.set(id, {
      title,
      description: text(b.description, 4000, 'description'),
      tags,
      category,
      kids: b.kids === true,
      picture: false,
      at: Date.now()
    })
  }
  async function keepPicture(me, id, req) {
    engine.held(me, id)
    const about = abouts.get(id)
    if (!about) throw new Problem('Add a title first.')
    const parts = []
    let size = 0
    for await (const p of req) {
      if ((size += p.length) > 2 * 1024 * 1024) throw new Problem('That picture is too big. Keep it under 2 MB.')
      parts.push(p)
    }
    const all = Buffer.concat(parts)
    if (all.readUInt16BE?.(0) !== 0xffd8) throw new Problem('That picture couldn’t be read.')
    writeFileSync(picture(id), all)
    about.picture = true
  }
  // Three tries, spread out, because a Short may ignore a thumbnail that comes before it is fully processed.
  function sendPicture(id, video, token) {
    const keep = join(folder, id + '-posted.jpg')
    try {
      renameSync(picture(id), keep)
    } catch {
      return
    }
    pictures.set(id, 'Your thumbnail is on its way. It can take a few minutes to show.')
    const waits = [15_000, 120_000, 300_000],
      next = i =>
        setTimeout(async () => {
          try {
            await poster.picture(token, video, keep)
            if (i === waits.length - 1) pictures.delete(id)
          } catch (e) {
            log('picture:', e.message)
            if (e.plain || i === waits.length - 1) {
              pictures.set(id, e.plain ?? 'Your thumbnail didn’t go through. You can add it on YouTube.')
              return rmSync(keep, { force: true })
            }
          }
          i + 1 < waits.length ? next(i + 1) : rmSync(keep, { force: true })
        }, waits[i]).unref()
    next(0)
  }
  async function save(me, id, req) {
    engine.held(me, id)
    const about = abouts.get(id)
    if (!about) throw new Problem('Add a title first.')
    if (films.get(id)?.busy) throw new Problem('This video is already being posted.')
    const type = String(req.headers['content-type']).split(';')[0],
      end = TYPES[type]
    if (!end) throw new Problem('Use an MP4, MOV or WebM video.')
    if (Number(req.headers['content-length']) > most) throw new Problem('That video is too big. Keep it under ' + sizeText(most) + '.')
    if ([...films.values()].reduce((a, f) => a + (f.size ?? most), 0) + (Number(req.headers['content-length']) || most) > space)
      throw new Problem('A lot of videos are being posted right now. Try again in a few minutes.')
    drop(id)
    const f = {
      me,
      size: Number(req.headers['content-length']) || most,
      file: join(folder, id + '.' + end),
      type,
      step: 'saved',
      at: Date.now(),
      busy: true
    }
    films.set(id, f)
    let size = 0
    try {
      await pipeline(
        req,
        async function* (parts) {
          for await (const p of parts) {
            if ((size += p.length) > most) throw new Problem('That video is too big. Keep it under ' + sizeText(most) + '.')
            yield p
          }
        },
        createWriteStream(f.file)
      )
      if (size < 1000) throw new Problem('That video came through empty. Try again.')
    } catch (e) {
      drop(id)
      throw e
    }
    f.busy = false
    look(id)
  }
  async function look(id) {
    const f = films.get(id)
    if (check) {
      f.step = 'checking'
      f.busy = true
      try {
        const r = await check({ file: f.file, type: f.type, campaign: campaign(id) })
        f.answer = r.answer
        f.why = r.answer === 'yes' ? '' : r.why
      } catch (e) {
        log('check:', e.message)
        f.answer = 'later'
        f.why = ''
      } // it gets checked again once it is on YouTube
      f.busy = false
      if (f.answer === 'no') {
        f.step = 'no'
        return
      }
    }
    post(id)
  }
  async function post(id) {
    const f = films.get(id)
    if (!f || f.busy) return
    if (!poster.connected(f.me)) {
      f.step = 'connect'
      return
    }
    f.step = 'posting'
    f.busy = true
    try {
      engine.held(f.me, id)
      const out = await poster.post(f.me, {
        file: f.file,
        type: f.type,
        ...abouts.get(id),
        campaign: campaign(id),
        code: engine.codeFor(f.me)
      })
      engine.posted(f.me, id, { ...out, answer: f.answer, note: f.why ?? '' })
      f.step = 'done'
      f.busy = false
      drop(id)
      if (abouts.get(id).picture) sendPicture(id, out.video, out.token)
      abouts.delete(id)
    } catch (e) {
      f.busy = false
      f.step = e.signIn ? 'connect' : 'stuck'
      f.why = e.plain ?? (e instanceof Problem ? e.message : 'Something went wrong while posting. Try again.')
      if (!e.plain && !(e instanceof Problem)) log('post:', e.message)
    }
  }
  return {
    save,
    describe,
    keepPicture,
    drop,
    pictureNews: id => pictures.get(id) ?? '',
    // `go` continues a film that is waiting for a sign-in, a second try, or the host's eyes instead of the automatic check.
    go(me, id) {
      const f = films.get(id)
      if (!f || f.me !== me) throw new Problem('That video isn’t here anymore. Add it again.')
      post(id)
    },
    state(id) {
      const f = films.get(id)
      return f
        ? {
            step: f.step,
            why: f.why ?? '',
            about: (({ tags, title, description, category, kids }) => ({ title, description, category, kids, tags: tags.join(', ') }))(
              abouts.get(id)
            )
          }
        : null
    }
  }
}
