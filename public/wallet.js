// The two wallet pop-ups: taking money out, and adding money. They sit outside the page, so live updates never disturb what is being typed.
import { esc, icon, usd } from '/kit.js'
const $ = s => document.querySelector(s),
  main = $('#main')
let app = null
// `app` is what the pop-ups need from the page behind them: who is here, how to ask the server, and how to move on.
export const connect = given => {
  app = given
}
export const sheet = $('#sheet'),
  kindOf = d => (!d.real ? 'practice' : !d.exit ? 'linking' : 'ready')
let checking,
  asked = 0
const head = t =>
  `<div class="title"><h2 id="sheet-title">${t}</h2><button class="fold" data-shut aria-label="Close">${icon('x')}</button></div>`
export function openSheet() {
  const kind = kindOf(app.me)
  sheet.dataset.kind = kind
  sheet.innerHTML =
    head('Withdraw') +
    (kind === 'practice'
      ? '<div class="out"><p>This is practice money, so there’s nothing real to withdraw.</p><p class="hint">To earn real test coins, run <code>npm run fiber</code>, then restart the app.</p></div>'
      : kind === 'linking'
        ? `<div class="out"><p>Your wallet is still linking to the wider Fiber network.</p><p class="hint">${app.me.live ? '' : 'This takes a few minutes after <code>npm run fiber</code> starts. '}This window updates by itself when it’s ready.</p></div>`
        : `<form class="out" autocomplete="off"><label for="amount">Amount</label><div class="amt"><span>$</span><input id="amount" inputmode="decimal" placeholder="0.00" aria-describedby="left"><button type="button" class="btn plain" data-max>Max</button></div><p class="hint num" id="left" aria-live="polite"></p>
      <label for="to">Send to</label><div class="to"><input class="in3" id="to" placeholder="Fiber invoice or wallet ID" spellcheck="false" aria-describedby="about"><button type="button" class="fold" data-paste aria-label="Paste" title="Paste">${icon('clipboard-paste')}</button></div><p class="hint" id="about" aria-live="polite"></p>
      <button class="btn" data-go disabled>Withdraw</button></form>`)
  if (!sheet.open) sheet.showModal()
  target = { state: 'empty' }
  typed = ''
  if (kind === 'ready') {
    weigh()
    $('#amount').focus()
  }
}
// `target` is what was pasted. An invoice brings its own amount; a wallet ID leaves the choice to the person.
let target = { state: 'empty' },
  typed = ''
const tell = (id, text, bad) => {
  const n = $(id)
  n.textContent = text
  n.classList.toggle('bad', !!bad)
}
function weigh(problem) {
  const box = $('#amount'),
    fixed = target.state === 'ok' && target.amount !== null,
    go = sheet.querySelector('[data-go]')
  box.readOnly = fixed
  sheet.querySelector('[data-max]').hidden = fixed
  const value = fixed ? (target.amount / 1e6).toFixed(2) : typed
  if (box.value !== value) box.value = value
  const micro = fixed ? target.amount : Math.round((parseFloat(typed) || 0) * 100) * 1e4,
    over = micro > app.me.balance
  tell(
    '#left',
    over
      ? `${fixed ? `This invoice asks for ${usd(micro)}, but you` : 'You'} have ${usd(app.me.balance)}.`
      : micro
        ? `${fixed ? 'Set by the invoice. ' : ''}You’ll have ${usd(app.me.balance - micro)} left.`
        : `You have ${usd(app.me.balance)}.`,
    over
  )
  tell(
    '#about',
    problem ??
      (target.state === 'bad'
        ? target.why
        : target.state === 'ok'
          ? fixed
            ? 'Invoice found.'
            : 'That’s a wallet ID. Send any amount.'
          : 'An invoice fills in its own amount.'),
    problem || target.state === 'bad'
  )
  go.disabled = !(micro > 0 && !over && target.state === 'ok')
  go.textContent = micro > 0 && !over ? 'Withdraw ' + usd(micro) : 'Withdraw'
  return micro
}
async function readTarget() {
  const text = $('#to').value.trim(),
    turn = ++asked
  if (!text) {
    target = { state: 'empty' }
    return weigh()
  }
  try {
    target = { state: 'ok', ...(await app.api('target', { to: text })) }
  } catch (e) {
    target = { state: 'bad', why: e.message }
  }
  if (turn === asked && $('#to')) weigh()
}
sheet.addEventListener('input', e => {
  if (e.target.id === 'amount') {
    const v = e.target.value
      .replace(',', '.')
      .replace(/[^\d.]/g, '')
      .replace(/^(\d*\.?\d{0,2}).*$/, '$1')
    typed = v
    if (sheet.dataset.kind === 'fund') {
      e.target.value = v
      ask1()
    } else weigh()
  }
  if (e.target.id === 'to') {
    clearTimeout(checking)
    asked++
    target = { state: 'waiting' }
    weigh()
    checking = setTimeout(readTarget, 250)
  }
})
sheet.addEventListener('click', async e => {
  if (e.target === sheet || e.target.closest('[data-shut]')) return sheet.close()
  if (e.target.closest('[data-max]')) {
    typed = (Math.floor(app.me.balance / 1e4) / 100).toFixed(2)
    weigh()
    $('#to').focus()
  }
  if (e.target.closest('[data-paste]')) {
    const box = $('#to')
    try {
      box.value = (await navigator.clipboard.readText()).trim()
      readTarget()
    } catch {
      box.focus()
      weigh('Your browser blocked that. Press Ctrl + V instead.')
    }
  }
})
const short = t => (t.length > 18 ? t.slice(0, 8) + '…' + t.slice(-6) : t)
// Grevit's squares, growing out from the tick and fading towards the edges.
const burst = () => {
  let out = ''
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 20; x++) {
      const px = x * 20 + 10,
        py = y * 20 + 10,
        d = Math.hypot(px - 200, (py - 80) * 1.15),
        s = 13 * (1 - (d - 46) / 135)
      if (d < 50 || s < 1.5) continue
      out += `<rect x="${(px - s / 2).toFixed(1)}" y="${(py - s / 2).toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" opacity="${(0.16 + (0.6 * s) / 13).toFixed(2)}" style="animation-delay:${Math.round(90 + d * 2)}ms"/>`
    }
  return `<svg viewBox="0 0 400 160" aria-hidden="true">${out}</svg>`
}
sheet.addEventListener('submit', async e => {
  if (sheet.dataset.kind !== 'fund') return
  e.preventDefault()
  const go = sheet.querySelector('[data-go]')
  if (go.disabled) return
  go.disabled = true
  go.dataset.busy = ''
  try {
    showInvoice(await app.api('deposit', { amount: typed }))
  } catch (x) {
    delete go.dataset.busy
    go.disabled = false
    tell('#left', x.message, true)
  }
})
sheet.addEventListener('submit', async e => {
  if (sheet.dataset.kind === 'fund') return
  e.preventDefault()
  const micro = weigh(),
    go = sheet.querySelector('[data-go]'),
    to = $('#to').value.trim(),
    had = app.me.balance
  if (go.disabled) return
  go.disabled = true
  go.dataset.busy = ''
  try {
    const { amount, sent, hash } = await app.api('withdraw', { to, cents: Math.round(micro / 1e4) * 1e4 === micro ? micro / 1e4 : null }),
      row = (name, value, full) => `<div><dt>${name}</dt><dd class="num"${full ? ` title="${esc(full)}"` : ''}>${esc(value)}</dd></div>`
    sheet.innerHTML = `<div class="done ${sent ? 'sent' : ''}"><div class="won">${sent ? burst() : ''}<span class="big1">${icon(sent ? 'check' : 'clock')}</span></div><h2 id="sheet-title" class="num">${sent ? `${usd(amount)} sent` : `${usd(amount)} is on its way`}</h2><p class="quiet">${sent ? 'It’s in the Fiber wallet you sent it to.' : 'This is taking longer than usual. You’ll see it in Activity when it lands.'}</p>
      <dl>${row('Sent to', short(to), to)}${hash ? row('Payment ID', short(hash), hash) : ''}${row('Left in your wallet', usd(Math.max(0, had - amount)))}</dl><button class="btn" data-shut>Done</button></div>`
    sheet.querySelector('.btn').focus()
  } catch (x) {
    delete go.dataset.busy
    weigh(x.message)
  }
})
// ---- adding money. Free test money is one press; anything else is an invoice paid from a Fiber wallet. ----
let due = null,
  waitPay
const missing = () => {
  const t = main.querySelector('form[data-form=campaign]')?.total.value
  return t ? Math.max(0, Math.ceil(+t - app.canSpend() / 1e6)) : 0
} // what the campaign being written still needs
export function openFund(step) {
  if (app.needed()) {
    app.go('#/signin')
    return
  }
  clearTimeout(waitPay)
  const ways = app.me.giftReady && step !== 'fiber',
    fiber = app.me.real && app.me.exit
  sheet.dataset.kind = 'fund'
  sheet.innerHTML =
    head('Add money') +
    (ways
      ? `<div class="out ways"><section><b>Free test money</b><p>Grevit is in testing, so your first ${usd(app.me.gift).slice(0, -3)} is on us. It pays for campaigns and can’t be withdrawn.</p><button class="btn" data-gift>Get ${usd(app.me.gift).slice(0, -3)} free</button><p class="error" role="alert" hidden></p></section><section><b>From a Fiber wallet</b><p>Pay in test CKB you already have. $1 is 1 test CKB, and you can withdraw what you don’t spend.</p><button class="btn plain" data-fiber>Choose an amount</button></section></div>`
      : fiber
        ? `<form class="out" autocomplete="off" data-kind="deposit"><label for="amount">Amount</label><div class="amt"><span>$</span><input id="amount" inputmode="decimal" placeholder="0.00" aria-describedby="left"></div><p class="hint num" id="left" style="text-align:left" aria-live="polite">You’ll pay this in test CKB from your Fiber wallet. $1 is 1 test CKB.</p><button class="btn" data-go disabled>Get an invoice</button></form>`
        : `<div class="out"><p>${app.me.real ? 'Grevit is still linking to the wider Fiber network, so it can’t take in money yet. Try again in a few minutes.' : 'This is practice mode, so there’s no Fiber wallet to pay from.'}</p><p class="hint">${app.me.giftReady ? 'You can still use free test money.' : 'Your free test money comes back a day after you use it up. Closing a campaign also returns what nobody earned.'}</p></div>`)
  if (!sheet.open) sheet.showModal()
  typed = ''
  if ($('#amount')) {
    const m = missing()
    if (m) {
      $('#amount').value = typed = m.toFixed(2)
    }
    ask1()
    $('#amount').focus()
  }
}
const ask1 = () => {
  const n = parseFloat(typed) || 0,
    go = sheet.querySelector('[data-go]')
  go.disabled = n < 1 || n > 500
  go.textContent = go.disabled ? 'Get an invoice' : `Get an invoice for ${usd(n * 1e6)}`
  tell(
    '#left',
    n > 500
      ? 'Add up to $500 at a time.'
      : n && n < 1
        ? 'The smallest amount is $1.'
        : 'You’ll pay this in test CKB from your Fiber wallet. $1 is 1 test CKB.',
    n > 500 || (n && n < 1)
  )
}
const added = (amount, gift) => {
  sheet.innerHTML = `<div class="done sent"><div class="won">${burst()}<span class="big1">${icon('check')}</span></div><h2 id="sheet-title" class="num">${usd(amount)} added</h2><p class="quiet">${gift ? 'It’s ready to spend on your campaigns.' : 'It’s in your wallet now.'}</p><dl><div><dt>You can spend</dt><dd class="num">${usd(app.canSpend())}</dd></div></dl><button class="btn" data-shut>Done</button></div>`
  sheet.querySelector('.btn').focus()
}
function showInvoice(d) {
  due = d
  sheet.innerHTML =
    head(`Pay ${usd(d.amount)}`) +
    `<div class="out"><p class="quiet">Copy this invoice and pay it from any Fiber wallet.</p><div class="slip1"><code title="${esc(d.invoice)}">${esc(d.invoice)}</code><button type="button" class="btn" data-copy="${esc(d.invoice)}">Copy</button></div><p class="hint waits" role="status"><i class="turn"></i><span>Waiting for your payment</span></p><button type="button" class="text" data-fiber>Change the amount</button></div>`
  const look = async () => {
    if (due !== d || !sheet.open) return
    try {
      const now = await app.api('deposit?id=' + d.id)
      if (due !== d || !sheet.open) return
      if (now.state === 'paid') {
        await app.again()
        return added(d.amount)
      }
      if (now.state === 'expired') {
        sheet.querySelector('.waits').textContent = 'This invoice ran out after an hour. Choose an amount to get a new one.'
        return
      }
    } catch {}
    waitPay = setTimeout(look, 1500)
  }
  waitPay = setTimeout(look, 1500)
}
sheet.addEventListener('click', async e => {
  if (e.target.closest('[data-fiber]')) {
    due = null
    return openFund('fiber')
  }
  const b = e.target.closest('[data-gift]')
  if (b) {
    b.disabled = true
    b.dataset.busy = ''
    try {
      const { amount } = await app.api('gift', {})
      await app.again()
      added(amount, true)
    } catch (x) {
      const p = sheet.querySelector('.error')
      p.textContent = x.message
      p.hidden = false
      b.disabled = false
      delete b.dataset.busy
    }
  }
})
sheet.addEventListener('close', async () => {
  due = null
  clearTimeout(waitPay)
  await app.show()
  if (main.dataset.name === 'new') app.drawSide('new')
  main.querySelector('form[data-form=campaign]')?.dispatchEvent(new Event('input'))
})
