// Moves money. Two versions with the same five actions: real Fiber nodes, and practice mode that sends nothing.
import { USD } from './config.mjs'
const wait = ms => new Promise(r => setTimeout(r, ms)),
  hex = n => '0x' + BigInt(n).toString(16)

const MARK = '0x6772'
export function fiberMoney({ campaignNode, clipperNode, currency, ckbPerDollar }) {
  const perMicro = BigInt(Math.round(ckbPerDollar * 1e8)) / BigInt(USD)
  if (perMicro * BigInt(USD) !== BigInt(Math.round(ckbPerDollar * 1e8))) throw Error('CKB_PER_DOLLAR must divide evenly')
  const coins = micro => BigInt(micro) * perMicro
  async function rpc(url, method, params) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params: params ? [params] : [] })
    })
    const body = await res.json()
    if (body.error) throw Error(`${method}: ${body.error.data ?? body.error.message}`)
    return body.result
  }
  // Looking something up by its hash. Nothing there is a normal answer.
  const find = (url, method, hash) =>
    rpc(url, method, { payment_hash: hash }).catch(e => {
      if (/not found/i.test(e.message)) return null
      throw e
    })
  const invoice = hash => find(clipperNode, 'get_invoice', hash),
    payment = hash => find(campaignNode, 'get_payment', hash)
  // Safe to call again after a crash: the invoice and the payment are both looked up by hash first.
  async function send(p, held) {
    let inv = await invoice(p.hash)
    if (!inv)
      inv = await rpc(clipperNode, 'new_invoice', {
        amount: hex(coins(p.amount)),
        currency,
        description: held ? 'locked for a clip' : 'clip earnings',
        hash_algorithm: 'sha256',
        ...(held
          ? { payment_hash: p.hash, expiry: hex(13 * 86400), final_expiry_delta: hex(4 * 86400_000) }
          : { payment_preimage: p.preimage, expiry: hex(86400) })
      })
    const before = await payment(p.hash)
    if (!before || before.status === 'Failed') await rpc(campaignNode, 'send_payment', { invoice: inv.invoice_address })
    const goal = held ? ['Received', 'Paid'] : ['Paid']
    for (let i = 0; i < 400; i++) {
      if (goal.includes((await invoice(p.hash)).status)) return
      if (i % 5 === 4) {
        const s = await payment(p.hash)
        if (s?.status === 'Failed') throw Error('payment failed: ' + s.failed_error)
      }
      await wait(50)
    }
    throw Error('payment is taking too long')
  }
  const channels = async url =>
    (await rpc(url, 'list_channels', {})).channels.filter(c => c.enabled && /^channel_?ready$/i.test(c.state.state_name))
  return {
    real: true,
    network: currency === 'Fibt' ? 'CKB testnet' : 'local test network',
    pay: p => send(p, false),
    lock: p => send(p, true),
    async release(p) {
      const i = await invoice(p.hash)
      if (i.status !== 'Paid') await rpc(clipperNode, 'settle_invoice', { payment_hash: p.hash, payment_preimage: p.preimage })
    },
    async giveBack(p) {
      const i = await invoice(p.hash)
      if (i.status !== 'Cancelled') await rpc(clipperNode, 'cancel_invoice', { payment_hash: p.hash })
    },
    // Our channels to everyone but our own campaign node. With one, money can leave. `room` is the most one payment can bring in right now.
    async outside() {
      const own = (await rpc(campaignNode, 'node_info')).pubkey,
        list = (await channels(clipperNode)).filter(c => c.pubkey !== own)
      return {
        canLeave: list.length > 0,
        room: Number(
          list.reduce((most, c) => {
            const n = BigInt(c.remote_balance)
            return n > most ? n : most
          }, 0n) / perMicro
        )
      }
    },
    // Adding money: an invoice on the wallet's own node, paid from any Fiber wallet.
    async askFor(p) {
      return (
        await rpc(clipperNode, 'new_invoice', {
          amount: hex(coins(p.amount)),
          currency,
          description: 'Add money to Grevit',
          hash_algorithm: 'sha256',
          payment_preimage: p.preimage,
          expiry: hex(3600)
        })
      ).invoice_address
    },
    async arrived(hash) {
      return (await invoice(hash))?.status ?? 'Expired'
    },
    available: async () => Number((await channels(campaignNode)).reduce((a, c) => a + BigInt(c.local_balance), 0n) / perMicro),
    // amount is null when the invoice leaves it open.
    async readInvoice(text) {
      const { invoice: i } = await rpc(clipperNode, 'parse_invoice', { invoice: text }),
        c = i.amount == null ? null : BigInt(i.amount)
      if (i.currency !== currency) throw Error('That invoice is for a different network.')
      if (c !== null && (c <= 0n || c % perMicro)) throw Error('Grevit can’t send that exact amount. Ask for a rounder one.')
      return { amount: c === null ? null : Number(c / perMicro), hash: i.data.payment_hash }
    },
    // Asks the node whether a path exists, without sending anything.
    async canReach(wallet, amount) {
      try {
        await rpc(clipperNode, 'send_payment', { target_pubkey: wallet, amount: hex(coins(amount)), keysend: true, dry_run: true })
        return true
      } catch {
        return false
      }
    },
    // `id` travels with a payment to a wallet, so after a crash we can find it again instead of paying twice.
    async withdraw({ id, amount, invoice, hash, wallet }) {
      const sent = () => find(clipperNode, 'get_payment', hash)
      if (wallet) {
        hash = null
        for (let after; ;) {
          const { payments } = await rpc(clipperNode, 'list_payments', { limit: hex(100), ...(after && { after }) })
          hash = payments.find(p => p.custom_records?.[MARK] === '0x' + id)?.payment_hash ?? null
          if (hash || payments.length < 100) break
          after = payments.at(-1).payment_hash
        }
        hash ??= (
          await rpc(clipperNode, 'send_payment', {
            target_pubkey: wallet,
            amount: hex(coins(amount)),
            keysend: true,
            custom_records: { [MARK]: '0x' + id }
          })
        ).payment_hash
      } else if (!(await sent())) await rpc(clipperNode, 'send_payment', { invoice, amount: hex(coins(amount)) })
      for (let i = 0; i < 400; i++) {
        const s = await sent()
        if (s?.status === 'Success') return hash
        if (s?.status === 'Failed') return false
        await wait(50)
      }
      throw Error('still sending')
    }
  }
}
export function practiceMoney() {
  const ok = async () => {}
  return {
    real: false,
    network: 'practice mode',
    pay: ok,
    lock: ok,
    release: ok,
    giveBack: ok,
    available: async () => 1e6 * USD,
    outside: async () => ({ canLeave: false, room: 0 }),
    askFor: async () => {
      throw Error('practice mode')
    },
    arrived: async () => 'Open',
    readInvoice: async () => {
      throw Error('Withdrawals need real Fiber nodes. This is practice mode.')
    },
    withdraw: async () => false
  }
}
