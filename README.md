![Grevit. Get paid while people watch.](images/hero.jpg)

<h3 align="center">Grevit pays people for their videos while the views are still coming in.</h3>

<p align="center">
  <a href="https://grevitapp.com"><b>Try it</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://youtu.be/wInYoMPtfG8"><b>Watch the video</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://grevitapp.com/docs"><b>Read the docs</b></a>
  &nbsp;&nbsp;&nbsp;
  <a href="https://grevitapp.com/docs/brand"><b>See the brand</b></a>
</p>

<br>

## Every square is a view

One view is small, and nobody gets paid for just one. But views add up, and that's the whole idea behind Grevit.

You can see it in the logo. It's nine squares growing from small to big. The smallest one is the first person who watched your video, and it grows from there.

![The Grevit brand: the nine square logo, the coin and play pictures made of squares, the typeface and the colours.](images/brand.png)

## How it works

Mike sells pepper sauce and wants people to talk about it. He puts down a budget and picks how much he'll pay for every 1,000 views.

Sarah sees it and takes a spot. She makes her own video and posts it on her own YouTube. As people watch, the money starts entering her wallet, one cent at a time.

![A video on Grevit going from $0.30 to $9.40 as its views come in. Part of the money is paid straight away. The rest is locked, then opens.](images/earning.gif)

<p align="center"><sub>One sample video, sped up. Solid red is paid. Stripes are locked.</sub></p>

**If you make videos,** you get paid while your video is still getting views. You don't need a big following to join.

**If you have something to promote,** you get real people talking about it on their own channels. Money that nobody earns comes back to you.

## Fake views don't win

People buy fake views, so Grevit never pays everything at once.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/money-dark.png">
  <img src="images/money-light.png" alt="At $1.00 for 1,000 views, 20 cents is paid while people watch and 80 cents is locked on Fiber for 3 days. If the views were real, the creator gets the rest. If they were fake, it goes back to the host.">
</picture>

The 20 cents that comes first is less than what fake views usually cost, so anybody who tries it loses money. The rest waits for YouTube to remove the fake ones, then Grevit counts again and pays for the views that are still there.

## Why this needs Fiber

You can't send one cent with a card, because the fee is more than the cent. On the [Fiber Network](https://github.com/nervosnetwork/fiber), built on CKB, you can. It can also lock money until something is checked, and that's how the 3-day wait works.

Every payment in Grevit goes through Fiber. If you take Fiber out, there's no Grevit.

## Try it in two minutes

You don't need an account or a wallet, and there's nothing to install.

1. Open [Campaigns](https://grevitapp.com/#/explore) and choose **Try our pepper sauce**.
2. Press **Try a good video** and watch for about a minute. It ends on $9.40, all of it paid.
3. Go back and press **Try one with fake views**. The same number of views come in, but this time $7.52 goes back to the host.
4. Open your [wallet](https://grevitapp.com/#/wallet) and withdraw $1.00. The [test page](https://grevitapp.com/docs/test) has a public Fiber wallet you can send it to.

## What's real and what isn't

| Part | Today |
| :--- | :--- |
| Payments, locks, releases and returns | **Real**, on the CKB testnet |
| Withdrawing to an outside Fiber wallet | **Real**, sent to a public testnet node |
| Adding money from a Fiber wallet | **Real invoices.** Tested start to finish on a private Fiber network. Nobody has paid in on the public testnet yet |
| Views on real campaigns | **Real**, read from YouTube |
| Posting to YouTube | **Real.** Google shows a warning first, because it hasn't reviewed Grevit yet |
| Checking a video against what the host asked for | **Real**, done by Google Gemini. The host decides when it isn't sure |
| Views and hosts on sample campaigns | **Made up**, so you can see a full payout in a minute |
| The 3-day wait on sample campaigns | **Shortened** to 22 seconds |
| The money | **Test CKB.** It has no value |

## What's not there yet

- Grevit holds people's money until they withdraw it. That's okay for test money, but not for real money yet.
- For real videos, Grevit depends on YouTube to remove fake views. Checking where the views came from only works on the samples for now, because the creator has to give permission first.
- A campaign's budget is set aside in Grevit's own records. Fiber only locks the money as the views come in.
- It only works with YouTube for now, and only in English.

<br>

---

## For developers

### Where Fiber is in the code

| What Grevit needs | How Fiber does it | In the code |
| :--- | :--- | :--- |
| Pay one cent at a time | A normal invoice, paid within seconds | [`pay`](server/money.mjs#L61) |
| Lock money so the host can't spend it | A **hold invoice**: the payment is on its way, but nobody has it yet | [`lock`](server/money.mjs#L62) |
| Pay the creator when the views were real | `settle_invoice` opens the lock | [`release`](server/money.mjs#L63) |
| Give it back when the views were fake | `cancel_invoice` returns it | [`giveBack`](server/money.mjs#L67) |
| Let hosts add money from any Fiber wallet | An invoice that's good for an hour | [`askFor`](server/money.mjs#L86) |
| Let people take their money out | An invoice, or a keysend payment to a wallet ID | [`withdraw`](server/money.mjs#L120) |

```mermaid
sequenceDiagram
    participant H as Mike's campaign wallet
    participant G as Grevit
    participant C as Creators' wallet
    participant S as Sarah's own wallet
    G->>G: 1,000 new views on YouTube
    H->>C: 20¢, in small payments (invoice)
    H-->>C: 80¢, locked (hold invoice)
    Note over H,C: 3 days
    G->>G: Count the views again
    alt The views were real
        G->>C: Open the lock (settle_invoice)
    else The views were fake
        G->>H: Send it back (cancel_invoice)
    end
    C->>S: Withdraw any time
```

If the server or a node goes off in the middle of a payment, it continues from where it stopped once it's back. Every payment keeps the same ID from start to finish, so nobody gets paid twice. [The tests](test/engine.test.mjs) turn the node off again and again just to check this.

### Run it yourself

You need [Node.js](https://nodejs.org) 22.13 or newer, on Windows or Linux. There's nothing else to install.

```bash
git clone https://github.com/esteexbt/grevit
cd grevit
npm run practice
```

Open http://localhost:3000. This is practice mode: everything works, but no payments are sent.

#### With real Fiber payments

```bash
npm run fiber
```

This downloads Fiber, starts two nodes and shows you an address. Claim 10,000 test CKB for it from the [testnet faucet](https://faucet.nervos.org). It asks twice, once for each wallet, then opens the channel between them.

Keep that window open and start Grevit in a second one:

```bash
npm run dev
```

#### Settings

Copy `.env.example` to `.env`. Every key is optional and free.

| Name | What it turns on |
| :--- | :--- |
| `YOUTUBE_API_KEY` | Counting views on real videos |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Signing in with Google, and posting to YouTube |
| `GEMINI_API_KEY` | The automatic check. Without it, hosts review every video |
| `CAMPAIGN_NODE`, `CLIPPER_NODE` | Your Fiber nodes. `npm run fiber` fills these in |

#### Tests

```bash
npm test
```

42 tests cover the payout rules, fake views, failed nodes, double spending, sign-in and the web server.

### How it's built

It's one small server, one web page and two Fiber wallets. I didn't use any outside packages, so there's less that can break.

| Part | Made with |
| :--- | :--- |
| Server | Node.js |
| Records | SQLite, in one file |
| Web page | HTML, CSS and JavaScript |
| Payments | Two `fnn` v0.10.1 nodes on the CKB testnet |
| Online | Railway, from one [Dockerfile](Dockerfile) |

```
server/
  rules.mjs      every rule about money, start here
  engine.mjs     reads views, pays, locks and does the final check
  money.mjs      talks to the Fiber nodes
  check.mjs      asks Gemini if a video does what the host asked for
public/          the app people see
tools/
  fiber.mjs      sets up and runs the two Fiber nodes
  online.mjs     puts Grevit online
test/            the tests
```

There's more detail in the [docs](https://grevitapp.com/docs/built) and in [NOTES.md](NOTES.md).

---

## Who made it

I'm [Estee](https://github.com/esteexbt). I made Grevit for the Nervos **Show Me the Use Case** Fiber Network hackathon, and I plan to keep building it after.

If you have a question, an idea, or you found something broken, email me at [esteexbt@gmail.com](mailto:esteexbt@gmail.com).

## Using the code

© 2026 Estee. All rights reserved. You can read the code and run it to try Grevit, but please don't copy it or use it in something else without asking me first.
