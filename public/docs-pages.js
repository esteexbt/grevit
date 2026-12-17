// Every docs page. Each one is: id, group, name in the menu, icon, one line about it, then the text.
// The text uses small marks: "## " starts a section, "- " a list, "1. " steps, "> " a tip, "| " a table row, "? " a question
// that opens, and "$ " a line to type. Lines that start with "<" are drawn as they are. {{…}} is code, [words](address) is a link.
export const groups = ['Start here', 'Make videos', 'Host', 'Money', 'Good to know', 'How it’s built', 'Brand']
const split = (a, b, left, right) =>
  `<div class="card pad dsplit"><div class="bar" aria-hidden="true"><i class="solid" style="width:${a}%"></i><i class="stripe" style="width:${b}%"></i></div><div class="key num"><div><i class="solid"></i><span>${left}</span></div><div><i class="stripe"></i><span>${right}</span></div></div></div>`
const flow = list =>
  `<ol class="card dflow">${list.map(([mark, title, text]) => `<li><i class="${mark}"></i><b>${title}</b><p>${text}</p></li>`).join('')}</ol>`
const cards = list =>
  `<div class="dcards">${list.map(([to, icon, title, text]) => `<a class="card" href="#/docs/${to}"><span class="mark" data-icon="${icon}"></span><b>${title}</b><p>${text}</p></a>`).join('')}</div>`
const field = (id, label, value, min, max, step, money) =>
  `<div><label class="f" for="${id}">${label}</label>${money ? '<div class="money">' : ''}<input class="in3" id="${id}" type="number" inputmode="decimal" value="${value}" min="${min}" max="${max}" step="${step}">${money ? '</div>' : ''}</div>`

export const pages = [
  [
    'what',
    'Start here',
    'What is Grevit',
    'book-open',
    'Grevit pays people for short videos while those videos are being watched.',
    `
Someone with something to talk about sets a topic and a budget. That person is the **host**. People take a spot, film their own short video about it and post it on their own YouTube. Those people are **creators**. As views come in, money moves from the host’s budget to the creator, a few cents at a time.

${flow([
  ['wait', 'A host sets a topic', 'They write what they want, choose a price per 1,000 views, and put the money in first.'],
  ['', 'Creators take spots', 'Each spot has its own part of the budget, so nobody else’s views can use it up.'],
  ['solid', 'Views pay', 'The first 20¢ of every 1,000 views is paid while people watch.'],
  ['stripe', 'The rest unlocks', 'It waits 3 days while the views are checked, then it’s released.']
])}

## Who it’s for

- **Creators** who can make a decent short video but don’t have a big following. You’re paid for views, not for followers.
- **Hosts** with something to share: a song, a product, an app, a match, an event. You pay for real views, and you know the most you can spend before you start.

## What makes it different

- **The money is there first.** A campaign can’t open until its full budget is set aside.
- **You don’t wait for payday.** Part of what you earn reaches your wallet while the video is still being watched.
- **Every video is original.** Nobody reposts the host’s clip. You film your own.
- **Fake views get sent back.** Most of the money stays locked until the views have been checked.

## Why it needs the Fiber Network

Paying someone one cent at a time is impossible with a bank or a card, because the fee is bigger than the payment. The [Fiber Network](#/docs/fiber) makes tiny, instant payments possible, and it can lock money that only opens when a condition is met. Grevit uses both.

> Grevit is in testing. The money is **test money** on the CKB testnet. It moves through the real Fiber test network, but you can’t spend it in a shop.
`
  ],
  [
    'how',
    'Start here',
    'How it works',
    'workflow',
    'One campaign, from the first dollar to the last payment.',
    `
## Follow one campaign

Say Emma wants people to react to her new song. This is what happens, with real numbers.

1. **Emma adds money.** She puts $54 in her wallet and starts a campaign: $1.00 per 1,000 views, 10 people.
2. **$54 is set aside.** $50 of it is for creators. $4 is Grevit’s 8% fee, and it’s only taken on money that really gets paid.
3. **Sarah takes a spot.** $5 of the budget is now held for her. She has 24 hours to add her video.
4. **Sarah films and posts.** An automatic check watches the video and compares it with what Emma asked for. It passes, so it goes on Sarah’s YouTube.
5. **People watch.** At 3,000 views Sarah has earned $3.00.
6. **60¢ is already hers.** That’s 20¢ for each 1,000 views, paid in small pieces while people watched.
7. **$2.40 is locked for her.** It can’t go to anyone else, and Emma can’t take it back by changing her mind.
8. **3 days later the views are checked again.** They’re still there, so the $2.40 is released.
9. **Sarah withdraws.** She sends her money to any Fiber wallet.

${split(20, 80, '<b>$0.60</b> paid while people watched', '<b>$2.40</b> locked, then released')}

## What the colours mean

You’ll see the same three marks everywhere money is shown.

<div class="card dmarks"><div><i class="solid"></i><b>Solid red</b><span>Paid. It’s in the wallet.</span></div><div><i class="stripe"></i><b>Stripes</b><span>Locked. Waiting for the check.</span></div><div><i class="grey"></i><b>Grey</b><span>Gone back, or already withdrawn.</span></div></div>

## Try it without risking anything

Open any campaign marked **Sample** and press one of the sample videos. The views are made up and run fast, but the payments are real test payments on Fiber. You’ll see money arrive, lock and unlock in about a minute. You don’t need an account for this.
`
  ],
  [
    'first',
    'Start here',
    'Your first five minutes',
    'rocket',
    'Pick the side you’re on and follow the steps.',
    `
## I want to make videos

1. Open [Campaigns](#/explore) and choose one you’d enjoy filming.
2. Press **Take a spot**. If you’re not signed in, you’ll be asked to first.
3. Read what the host asked for, then film your video. Phone video is fine.
4. Drop it in, write a title, and press **Post to YouTube**.
5. Choose how to post it: let Grevit do it, or [post it yourself](#/docs/post).
6. Watch your earnings on [Home](#/home).

## I want to host

1. Switch to **Host** at the top of the side menu and press [New campaign](#/new).
2. Press **Add money** and take the free test money.
3. Write what people should talk about and what they should do in the video.
4. Set your budget, your price per 1,000 views and how many people can join.
5. Press **Start campaign**. It’s live right away.

> Not sure yet? Hosts can press **Load a sample campaign** on the [Overview](#/host) page. It fills itself with videos, including one with fake views, so you can see what happens to them.

## What you need

| For | You need |
| Looking around and trying samples | Nothing |
| Taking a spot | A free account and a YouTube channel |
| Hosting | A free account |
| Withdrawing | A Fiber wallet |
`
  ],
  [
    'test',
    'Start here',
    'Test it in two minutes',
    'play',
    'For hackathon judges, and anyone who wants proof before reading.',
    `
No account, no wallet and no install needed for the first part.

## See a video get paid

1. Open [Campaigns](#/explore) and choose **Try our pepper sauce**.
2. Press **Try a good video**.
3. Stay on the page for about a minute. Solid red is money paid on Fiber. Stripes are money locked on Fiber.
4. When the views stop, the locked part opens and turns solid. The video ends with $9.40: $1.88 paid while people watched, and $7.52 released after the check.

## See fake views lose

1. Go back to the campaign and press **Try one with fake views**.
2. The same 9,400 views come in, but from bought traffic.
3. The video keeps $1.88. The locked $7.52 goes back to the host.

## Take the money out

1. Open your [wallet](#/wallet) and press **Withdraw**.
2. Paste an invoice or a wallet ID from your own Fiber testnet wallet. No wallet? Use this public testnet node:

$ 02b6d4e3ab86a2ca2fad6fae0ecb2e1e559e0b911939872a90abdda6d20302be71

Send $1.00. You get a payment ID once the other side has received it.

## Try the host’s side

[Create an account](#/signin), press **New campaign**, then **Add money**. The first $100 of test money is free and takes one press.

## What’s real and what isn’t

| Part | Today |
| Payments, locks, releases and returns | **Real.** Two {{fnn}} v0.10.1 nodes on the CKB testnet |
| Withdrawing to an outside wallet | **Real.** Sent to a public testnet node |
| Adding money from a Fiber wallet | **Real invoices.** Tested from start to finish on a private Fiber network. Nobody has paid in on the public testnet yet. |
| Views on sample campaigns | **Simulated.** Made-up counts that run fast |
| The 3-day wait on sample campaigns | **Shortened** to about 22 seconds. Real campaigns wait 3 days. |
| Checking where views came from | **Samples only.** Real videos rely on YouTube’s own clean-up. |
| The hosts on sample campaigns | **Made up** |
| Views on real campaigns | **Real**, from YouTube |
| Posting to YouTube | **Real.** Google shows a warning until its review is done. |
| The automatic check | **Real**, with Google Gemini |
| The money | **Test CKB**, with no value |

## Read more

- [Life of a payment](#/docs/payments): every Fiber call we make, step by step
- [What’s missing](#/docs/missing): what we know isn’t there yet
- [The code](https://github.com/esteexbt/grevit): start with {{server/rules.mjs}}
`
  ],
  [
    'words',
    'Start here',
    'Words we use',
    'list-checks',
    'Short meanings for everything you’ll see in the app.',
    `
| Word | What it means |
| **Campaign** | One topic with a budget that people make videos about. |
| **Host** | The person who starts and pays for a campaign. |
| **Creator** | The person who makes a video for it. |
| **Spot** | One place in a campaign. Taking it holds your part of the budget. |
| **Budget** | The most a host can spend, with our fee included. |
| **Per 1,000 views** | The price the host pays for every thousand views. |
| **Yours** | Paid to you. You can withdraw it. |
| **Locked** | Earned, but waiting 3 days while the views are checked. |
| **Returned** | Went back to the host because the views didn’t hold up. |
| **Automatic check** | AI that watches a video and compares it with what the host asked for. |
| **Free test money** | Money we give hosts to try Grevit. It only pays for campaigns. |
| **Fiber Network** | The payment network on CKB that moves the money. |
| **CKB** | The coin of the Nervos network. Here, $1 is 1 test CKB. |
| **Invoice** | A long code that asks for one payment. It starts with {{fib}}. |
| **Wallet ID** | The address of a Fiber wallet. It starts with {{02}} or {{03}}. |
| **Testnet** | A copy of the network for trying things. Its coins have no value. |
`
  ],

  [
    'find',
    'Make videos',
    'Find a campaign',
    'compass',
    'How to choose a campaign, and what a spot gives you.',
    `
Open [Campaigns](#/explore). Each card shows who’s paying, what it’s about, the price per 1,000 views and how many spots are left. You can search by word, or sort by newest, best paid or most spots.

## What to look at before you join

- **The request.** This is what your video is checked against. If you can’t do it well, choose another one.
- **The price.** At $1.00 per 1,000 views, 2,000 views earn $2.00.
- **Your part.** Every campaign says the most one video can earn. A high price with a small part fills up fast.

## Taking a spot

Press **Take a spot** and your part of the budget is held for you.

- You have **24 hours** to add your video. After that the spot opens for someone else.
- You can hold **3 spots** at the same time.
- Each campaign takes **one video per person**.
- You can’t join your own campaign.

Changed your mind? Open the spot and press **Give up this spot**. Nothing happens to your account.
`
  ],
  [
    'film',
    'Make videos',
    'Make your video',
    'video',
    'What works, what’s allowed, and the limits.',
    `
Make it your own. The host gives you a topic, not a script. You can like it, joke about it or say what you didn’t enjoy. An honest bad opinion still counts.

## Limits

| | |
| Length | Up to 15 minutes. Most hosts ask for 15 to 45 seconds. |
| Shape | Upright or sideways |
| File | MP4, MOV or WebM |
| Size | Up to 95 MB. If it’s bigger, [post it yourself](#/docs/post/post-it-yourself) |
| Title | Up to 100 characters |
| Description | Up to 4,000 characters |
| Your own thumbnail | Up to 2 MB. YouTube only allows these on channels with a confirmed phone number. |

## What gets a video turned down

- It’s about something else, or the thing the host asked for never shows up.
- It’s someone else’s video posted again.
- It shows nudity, hate, violence or something dangerous.

## Make more people stay

- Start with the thing itself. Skip the greeting.
- Show it in the first two seconds, then talk.
- Film where your voice is clear. People forgive a shaky picture faster than bad sound.
- Put the topic in the title, so people can find it in search.

> You keep your video. It’s on your channel, under your name, and you can delete it whenever you want. Deleting it while it’s earning [stops the payments](#/docs/earn/when-it-stops).
`
  ],
  [
    'post',
    'Make videos',
    'Post it',
    'upload',
    'Two ways to get your video on YouTube.',
    `
When your video is ready, choose how to post it. Both ways pay the same.

## Let Grevit post it

Press **Connect YouTube**, choose your Google account, and Grevit puts the video on your channel. The title, description, thumbnail and the paid promotion label are filled in for you.

### Why Google shows a warning

Google reviews every app that can post to YouTube. Our review isn’t done yet, so Google first shows a page that says it hasn’t verified Grevit. To go on:

1. Press **Advanced**.
2. Press **Go to** followed by Grevit’s address.
3. Allow Grevit to upload videos.

We only ask for permission to **upload**. We can’t see your history, read your messages, change your other videos or delete anything. The permission is kept for about an hour and never saved. You can remove it any time in your [Google Account](https://myaccount.google.com/connections).

If the warning makes you uncomfortable, don’t press through it. Use the other way.

## Post it yourself

No permission needed.

1. Press **Post it myself**, then **Copy**. The text has your personal code in it, like {{grevit-93c43924}}.
2. Post the video on YouTube as you always do, and paste that text in the description.
3. In YouTube’s settings for the video, turn on **paid promotion**.
4. Make sure the video is **public**, then paste its link in Grevit.

### Why the code and the label

The **code** proves the channel is yours, so nobody can paste your link and take your money. **Paid promotion** tells viewers that the video is paid for. YouTube asks for it, and so do many countries.

> If you post it yourself, views the video already had don’t count. Paste the link as soon as it’s up.
`
  ],
  [
    'checks',
    'Make videos',
    'Checks and approval',
    'shield-check',
    'Who looks at your video, and how long it takes.',
    `
## The automatic check

Google’s Gemini watches your video and compares it with what the host asked for. It usually takes less than a minute, and it gives one of three answers.

| Answer | What happens |
| **Yes** | Your video starts earning. |
| **No** | You’re told what’s missing. Press **Change video**, or **Ask the host** if you think it’s a mistake. |
| **Not sure** | The host decides. |

It isn’t there to judge your taste. Small misses and negative opinions are fine.

## When the host decides

The host has **48 hours** to answer. If they say nothing, your video is approved by itself. There’s one exception: if the automatic check said no and the host never answers, it’s declined.

Views count while you wait.

## After it’s approved

- An approval can’t be taken back.
- If only the automatic check saw your video, the host can still stop it during the **first 24 hours**. You keep what it earned up to then.
- If a host declines your video, it stays on your YouTube. It just doesn’t earn, and the spot opens up.
`
  ],
  [
    'earn',
    'Make videos',
    'How you earn',
    'circle-dollar-sign',
    'What each view pays, when it arrives, and when it stops.',
    `
Every campaign has a price per 1,000 views. Your money comes in two parts.

${split(20, 80, '<b>20¢ per 1,000</b> right away', '<b>The rest</b> after 3 days')}

- **Right away:** the first 20¢ of every 1,000 views. It lands in small pieces while people watch. The first cent comes after about 50 views.
- **After 3 days:** everything above 20¢. It’s locked for you as you earn it, and each locked piece opens 3 days later if the views are still there.

## See what a video would earn

<div class="card pad dcalc" data-calc="earn"><div class="pair trio">${field('c-views', 'Views', 5000, 0, 10000000, 100)}${field('c-rate', 'Per 1,000 views', '1.00', 0.25, 10, 0.05, 1)}${field('c-most', 'Your part', '10.00', 1, 500, 1, 1)}</div><div class="dsum num"></div></div>

## How often views are counted

About once a minute, from YouTube’s public count. YouTube itself updates in jumps, so your number can stand still and then leap. That’s normal. Grevit spreads each jump out, so your money doesn’t arrive in one lump.

If YouTube takes views away and they come back later, you’re not paid twice for them.

## The most one video can earn

It’s the smaller of these two:

- **Your part of the campaign.** The page shows it before you join.
- **Your own limit.** It starts at $10 for a video. After one finished video with real views it’s $50, and after two it’s $250.

When you reach it, the video is **full**. If people are still watching, the host can add money and it earns again.

## When it stops

A video earns for **7 days**. After that the last locked pieces open, 3 days after each one was locked.

It stops early if:

- you delete the video or make it private. What’s already yours stays yours, and what’s locked goes back to the host.
- it reaches the most it can earn.
- the host stops it in the first 24 hours.
`
  ],

  [
    'host',
    'Host',
    'Start a campaign',
    'megaphone',
    'What to write, and what each box does.',
    `
Open [New campaign](#/new). You’ll see your card on the side as people will see it.

## Each box

| Box | What to write |
| **What should people talk about?** | The title. Up to 70 characters. Say the thing itself: “Try our pepper sauce”. |
| **What should they do in the video?** | Your request. Up to 600 characters. Every video is checked against this. |
| **Your name or brand** | Shown on the card and in each video’s description. |
| **Link** | Optional. It has to start with {{https://}}, and it’s added to each video’s description. |
| **Budget** | $5 to $500, with our fee included. |
| **Per 1,000 views** | $0.25 to $10. |
| **People** | How many can join. Each one gets at least $2 of the budget. |

## Write a request that works

People and the automatic check both read this, so be clear about what must be in the video.

<div class="card dpair"><div><span class="tag on">Clear</span><p>Put the sauce on anything and say what you really think. Show the bottle once. 15 to 40 seconds.</p></div><div><span class="tag">Too loose</span><p>Make something cool about our brand!</p></div></div>

- Name the one thing that has to be seen or heard.
- Give a length.
- Leave the rest to them. Scripted videos get fewer views.
- Don’t ask for a good review. People must be free to say what they think.

You can run **5 campaigns** at the same time.
`
  ],
  [
    'budget',
    'Host',
    'Budget and price',
    'banknote',
    'What your money buys, worked out for you.',
    `
You always know the most you can spend. Nothing is taken on top of your budget.

## Work it out

<div class="card pad dcalc" data-calc="budget"><div class="pair trio">${field('c-total', 'Budget', 50, 5, 500, 1, 1)}${field('c-price', 'Per 1,000 views', '1.00', 0.25, 10, 0.05, 1)}${field('c-people', 'People', 10, 1, 230, 1)}</div><div class="dsum num"></div></div>

## Our fee

Grevit takes **8%** on top of what creators are paid, and it’s already inside your budget. With a $108 budget, $100 is for creators and $8 is the fee. If only half of it is earned, you only pay the fee on that half.

## Choosing a price

- **Low, around $0.50:** your budget buys more views, but fewer people will want a spot.
- **Middle, around $1.00:** a good place to start.
- **High, $2.00 and up:** for things that are harder to film, or when you need people quickly.

## Choosing how many people

More people means more different videos, but a smaller part each. If one video takes off, a small part fills up fast. You can [add money](#/docs/running/add-money-to-a-video) when that happens.

> Not sure? Start with $20, $1.00 per 1,000 views and 5 people. You’ll learn more from that than from any guess.
`
  ],
  [
    'review',
    'Host',
    'Review videos',
    'inbox',
    'When a video needs your eyes, and what your answer does.',
    `
Most videos are approved by the [automatic check](#/docs/checks) before you see them. The unclear ones wait in [Review](#/review), with a red number beside it.

## What to do

1. Press the picture to watch the video.
2. Read why it’s waiting. The check tells you what it couldn’t see.
3. Press **Approve** or **Decline**.

You have **48 hours**. After that, a waiting video is approved by itself, so people aren’t left hanging. If the check had already said no, it’s declined.

## Fair reasons to decline

- It’s about something else.
- The thing you asked for never shows up.
- It’s somebody else’s video.

Not liking what someone said about you isn’t one. If they did what you asked, approve it.

## If a video got through and shouldn’t have

When only the automatic check approved it, you can press **Stop paying** during the first 24 hours. The creator keeps what it earned so far, and new views earn nothing. A video you approved yourself can’t be stopped.
`
  ],
  [
    'running',
    'Host',
    'While it runs',
    'layout-dashboard',
    'Read your numbers, add money, and close when you’re done.',
    `
## Your numbers

| On Overview | What it tells you |
| **Views delivered** | Views on all your videos that count. |
| **Paid to creators** | Money that has really moved. Locked money isn’t in here yet. |
| **Cost per 1,000 views** | What you’ve paid so far for each thousand. It grows as locked money opens. |
| **Returned from fake views** | Money that came back because the views didn’t hold up. |

## Add money to a video

When a video uses up its part and people are still watching, you’ll see **Add $5, $10 or $20** on its page. It only pays for new views from then on. Views it got while it was full aren’t charged.

## Close a campaign

Open it and press **Close campaign**.

- Nobody new can join.
- People who already have a spot keep it, and videos that are in keep earning.
- Money nobody can earn anymore goes back to your wallet at once. The rest follows when the last video finishes.

You can’t open a closed campaign again, but you can start a new one.
`
  ],

  [
    'wallet',
    'Money',
    'Your wallet',
    'wallet',
    'One wallet for what you earn, add and spend.',
    `
The same wallet works on both sides. What you earn from videos can pay for a campaign, and money you add can be withdrawn again if you don’t spend it.

## What you see

| | |
| **Your money** | Earned or added by you. You can withdraw it. |
| **Free test money** | From us, for trying campaigns. You can’t withdraw it. |
| **Total earned** | Everything your videos made, locked money included. |
| **In your campaigns** | Set aside for campaigns you host. |
| **Locked** | Earned, and waiting for the 3-day check. |
| **Withdrawn** | What you’ve sent out. |

Press the eye to hide the amounts when someone’s next to you.

When you start a campaign, free test money is used first. Your own money only fills in what’s missing.

## Who holds the money

Your wallet is a balance that Grevit keeps for you. The coins behind it sit in Grevit’s own Fiber wallet until you withdraw. So you’re trusting us with it in between, like with any app that holds a balance. Withdraw to your own wallet whenever you want it in your own hands.

> **Guests have a wallet too**, but it lives in one browser. If you clear the browser, it’s gone. [Create an account](#/signin) to keep it.
`
  ],
  [
    'add',
    'Money',
    'Add money',
    'plus',
    'Free test money in one press, or pay in from a Fiber wallet.',
    `
Open your [wallet](#/wallet) and press **Add money**. You’ll also find it on the New campaign page.

## Free test money

Press **Get $100 free**. It’s ready at once. You can get more a day later, once you’ve used it up. It only pays for campaigns, so it can’t be withdrawn.

## From a Fiber wallet

1. Press **Choose an amount** and type how much, from $1 to $500.
2. Press **Get an invoice**, then **Copy**.
3. Paste it in your Fiber wallet and pay.
4. Keep the window open if you like. It changes by itself when the money lands, usually in a few seconds.

An invoice works for **one hour** and for that exact amount. $1 is 1 test CKB.

## If it says the amount is too big

A payment channel can only take in as much as the other side of it holds. If yours is too big, Grevit tells you the most it can take right now. Pay in smaller pieces.

## Getting money back

Money you added and didn’t spend is yours to [withdraw](#/docs/withdraw). When you [close a campaign](#/docs/running/close-a-campaign), what nobody earned comes back too.
`
  ],
  [
    'withdraw',
    'Money',
    'Withdraw',
    'send',
    'Send your money to any Fiber wallet.',
    `
Open your [wallet](#/wallet) and press **Withdraw**. There are two ways to say where it should go.

| | Fiber invoice | Wallet ID |
| Looks like | {{fibt…}}, very long | {{02…}} or {{03…}}, 66 characters |
| Amount | Set by the invoice | You choose |
| Good for | One payment | Sending again and again |

1. Paste the invoice or wallet ID.
2. Type an amount if you’re asked, or press **Max**.
3. Press **Withdraw**. It usually takes a few seconds.

Grevit takes **no fee** for this, and there’s no smallest amount.

## Your receipt

You’ll see where it went and a **payment ID**. That ID is your proof on the Fiber Network. We only say “sent” when the other wallet has really received it.

If it says **on its way**, the payment is taking longer than usual. The money stays set aside, and Grevit keeps trying without ever paying twice.

## A CKB address won’t work

Addresses that start with {{ckt1}} or {{ckb1}} are for the main chain, where one transfer can’t be smaller than 61 CKB. Use a Fiber invoice or wallet ID.
`
  ],
  [
    'fiber',
    'Money',
    'The Fiber Network',
    'zap',
    'What it is, and why Grevit couldn’t work without it.',
    `
Fiber is a payment network built on top of CKB, the Nervos blockchain. Two wallets open a **channel** and put coins in it once. After that they can pay each other as often as they like, in an instant, without writing each payment to the blockchain. Channels join up, so you can pay someone you have no channel with.

## What Grevit uses it for

| Need | How Fiber does it |
| Pay for 50 views at a time | Payments of one cent, with almost no fee |
| Pay while people watch | Each payment lands within seconds |
| Keep a creator’s money safe from the host | A **hold invoice** locks it until it’s checked |
| Send back money for fake views | The lock is cancelled, and the money returns |
| Let people leave with their money | Payments to any Fiber wallet |

## Why not a bank, a card or the blockchain itself

A card payment has a fixed fee that’s often bigger than the whole payment here. On the blockchain, each payment would need its own transaction. Neither can pay someone five cents and then five cents more.

## What about test money

Grevit runs on the CKB **testnet**. The payments, the locks and the withdrawals all happen on real Fiber wallets, but the coins have no value. That’s on purpose while we find out what breaks.

Want the technical version? Read [Life of a payment](#/docs/payments). To learn about Fiber itself, see [its code and documents](https://github.com/nervosnetwork/fiber).
`
  ],
  [
    'fakes',
    'Money',
    'Fake views',
    'eye',
    'What stops someone from buying views and taking the money.',
    `
Views can be bought, and cheaply. So Grevit never pays it all at once.

## How it’s stopped

1. **Only a small part is paid right away.** 20¢ per 1,000 views is less than fake views usually cost, so buying them loses money.
2. **The rest is locked for 3 days.** YouTube removes views it believes are fake, and that often takes a day or two.
3. **The views are counted again.** Only what’s still there is paid. The rest goes back to the host.
4. **New people start small.** A first video can earn up to $10. The limit only grows after videos that held up.
5. **Each person has their own part.** One person’s fake views can’t use up anybody else’s money.

${split(20, 80, 'At risk if every view is fake', 'Goes back to the host')}

## What we can’t do yet

We’d rather say it plainly. For real videos, Grevit relies on YouTube’s own clean-up of the public count. If YouTube misses fake views, so do we. A stronger check looks at **where views come from**, like the Shorts feed, search or outside links. That needs permission to read a channel’s statistics, so today it only runs in the sample campaigns.

## If you’re a creator with real views

You don’t have to do anything. Real views stay, and your locked money opens. If YouTube removes a few, you lose those few and keep the rest.

> Please don’t buy views, not even to give a video a push. It doesn’t pay, and your channel can get in trouble with YouTube.
`
  ],
  [
    'limits',
    'Money',
    'Fees and limits',
    'scale',
    'Every number in one place.',
    `
## Fees

| | |
| Creators | Nothing |
| Hosts | 8% on top of what creators are paid, inside the budget |
| Adding money | Nothing |
| Withdrawing | Nothing |

## For creators

| | |
| Paid right away | 20¢ per 1,000 views |
| Locked | Everything above that, for 3 days |
| A video earns for | 7 days |
| Most per video | $10 for your first, $50 after one good video, $250 after two |
| Spots at the same time | 3 |
| Time to add your video | 24 hours |
| Videos per campaign | 1 |

## For hosts

| | |
| Budget | $5 to $500 |
| Price per 1,000 views | $0.25 to $10 |
| Least for each person | $2 |
| Open campaigns | 5 |
| Time to review a video | 48 hours |
| Time to stop a video | 24 hours, if only the automatic check saw it |

## Money in and out

| | |
| Free test money | $100, and again a day later once it’s used up |
| Adding from a Fiber wallet | $1 to $500 at a time |
| An invoice works for | 1 hour |
| Smallest withdrawal | None |
| $1 equals | 1 test CKB |

## Videos

| | |
| Length | 15 minutes |
| File | MP4, MOV or WebM, up to 95 MB |
| Thumbnail | 2 MB |
`
  ],

  [
    'account',
    'Good to know',
    'Your account',
    'user',
    'Signing in, your profile, and how Grevit looks.',
    `
## Signing in

Use Google, or an email and a password with at least 8 characters. Both can open the same account: add the other one in [Settings](#/settings).

You can look around and try samples as a **guest**. When you create an account in the same browser, everything you did as a guest moves into it.

## Forgot your password

Press **Continue with Google** and choose the Google account with the same email. It opens your Grevit account. The old password stops working, and you can set a new one in Settings, under **Security**.

We can’t send password emails yet.

## Change your details

- **Name and picture:** Settings, then Profile.
- **Password and Google:** Settings, then Security.
- **Light or dark:** the Theme row in the account menu. **System** follows your device.
- **Side menu:** drag its edge, or fold it with the button beside the logo.

## Delete your account

Email [esteexbt@gmail.com](mailto:esteexbt@gmail.com) from the address on your account. We’ll delete it within 30 days. Withdraw your money first.
`
  ],
  [
    'rules',
    'Good to know',
    'Rules',
    'hand',
    'Short, and the same for everyone.',
    `
## Everyone

- Be 18 or over.
- Use one account.
- Follow YouTube’s rules too. Your video lives there.

## Creators

- Film it yourself. Don’t repost other people’s videos.
- Say what you really think.
- Keep **paid promotion** turned on.
- Don’t buy views, trade views or use bots.
- No nudity, hate, violence or dangerous stunts.

## Hosts

- Ask for something people can safely film.
- Don’t ask anyone to lie, or to hide that it’s paid.
- Only promote what you’re allowed to promote.
- Approve what does what you asked, even if you don’t love the opinion.

## If someone breaks them

Videos with fake views lose their locked money. Videos that break the content rules are turned down. If you see something that shouldn’t be here, [email us](mailto:esteexbt@gmail.com) with the link.
`
  ],
  [
    'privacy',
    'Good to know',
    'Privacy and safety',
    'shield',
    'What we keep, what we never see, and how it’s protected.',
    `
This is the short version. The [privacy policy](/privacy) has all of it.

## What we keep

- Your name, email and picture
- Your campaigns, videos, view counts, earnings and withdrawals
- One cookie, so you stay signed in

No ads and no tracking.

## What we never have

- **Your password.** We keep a scrambled version that can’t be turned back.
- **Your YouTube history, messages or other videos.** We can only upload.
- **Your YouTube permission after about an hour.** It’s held in memory and never written down.

## Your video file

Our copy is deleted as soon as it’s on YouTube. If you never post it, it’s deleted after about an hour. The automatic check runs on Google’s Gemini, on its free service, so Google may use what it’s sent to improve its products. Don’t put anything private in your video.

## How it’s protected

- After 8 wrong passwords, signing in pauses for 15 minutes.
- Other websites can’t act for you while you’re signed in here.
- Every payment is written down before it’s sent, so a crash can’t lose it or pay it twice.

## Found a security problem?

Please email [esteexbt@gmail.com](mailto:esteexbt@gmail.com) before telling anyone else, so we can fix it first.
`
  ],
  [
    'faq',
    'Good to know',
    'Questions people ask',
    'circle-help',
    'Quick answers. Press one to open it.',
    `
## The basics

? Is this real money?
Not yet. It’s test money on the CKB testnet. The payments are real payments on the Fiber test network, but the coins have no value.

? Is Grevit free?
For creators, yes. Hosts pay 8% on top of what creators are paid, and it’s already inside the budget they set.

? Do I need a lot of followers?
No. You’re paid for views. A small channel with one good video can earn more than a big channel with a dull one.

? Do I need to know anything about crypto?
No. You only meet it when you withdraw, because the money goes to a Fiber wallet.

? Which countries can use it?
Anyone can open it. You need to be 18 and have a YouTube channel to earn.

? Does it work on my phone?
Yes, in the browser. There’s no app to install. You can add it to your home screen from your browser’s menu.

## For creators

? How much will I earn?
It depends on your views and the campaign’s price. We can’t promise a number. Use the [calculator](#/docs/earn/see-what-a-video-would-earn) to see what a certain number of views would pay.

? When do I get paid?
Part of it while people watch, and the rest 3 days after each piece is earned. See [How you earn](#/docs/earn).

? Why did my views go up but not my money?
Your video may be full, or YouTube gave back views it had taken away before. Views up to your old highest count were already paid.

? Why is most of my money locked?
So that people with fake views can’t run off with it. It’s yours if the views are real. Nobody can give it to someone else.

? Can I use a video I posted last month?
You can paste its link if it does what the host asked, but only new views count.

? Can I post the same video on TikTok or Instagram too?
Yes. It’s your video. Only the YouTube views are paid.

? Can I make two videos for one campaign?
No, one for each person. That leaves room for more people.

? What if the host doesn’t like my video?
If it does what they asked, it should be approved. Most videos never reach the host, because the automatic check says yes first.

? Can the host take my money back?
No. What’s paid is yours, and what’s locked only goes back if the views don’t hold up or the video disappears.

? What happens if I delete my video?
It stops earning. You keep what was paid, and the locked part goes back to the host.

## For hosts

? Can I lose more than my budget?
No. The budget is the most you can spend, with our fee included.

? What if nobody joins?
Close the campaign and everything goes back to your wallet. You pay nothing.

? Can I change a campaign after it starts?
No, because people film based on what it says. Close it and start a new one.

? Can I use the videos in my own ads?
The video belongs to the person who made it. Ask them first.

? Can I choose who joins?
Not yet. Anyone with an account can take a spot. You only pay for videos that do what you asked.

## About Grevit

? Who made it?
[Estee](https://esteexbt.vercel.app), a designer who builds products. It was made for the Fiber Network hackathon in December 2026.

? Is the code open to read?
Yes, on [GitHub](https://github.com/esteexbt/grevit).

? Is Grevit part of YouTube or Google?
No. It uses YouTube’s public tools to post videos and count views.
`
  ],
  [
    'fix',
    'Good to know',
    'Fix a problem',
    'wrench',
    'Find the message you’re seeing, and what to do about it.',
    `
## Posting

? “Google hasn’t verified this app”
That’s expected for now. [Here’s why](#/docs/post/why-google-shows-a-warning), and how to post without it.

? “YouTube can’t find that video. Make sure it is public.”
Open the video in YouTube Studio and set it to **Public**. If you posted it a moment ago, wait a minute and try again.

? “The view count is hidden on that video.”
In YouTube Studio, turn the view count back on. Without it we can’t count anything.

? “Add grevit-… to the video’s description”
Your code isn’t in the description, or YouTube hasn’t saved it yet. Paste the code, save, and try again.

? “Turn on ‘paid promotion’”
In YouTube Studio, open the video’s details, press **Show more** and tick the paid promotion box.

? “That Google account has no YouTube channel yet”
Open YouTube with that account and create a channel. It’s free. Then connect again.

? “YouTube won’t take more videos from Grevit today”
YouTube limits how many videos an app can post in a day. [Post it yourself](#/docs/post/post-it-yourself) and paste the link. It pays the same.

? “That video was already submitted”
One video can only be used once, in one campaign.

? My thumbnail doesn’t show
It can take a few minutes. YouTube also only allows your own thumbnail on channels with a [confirmed phone number](https://www.youtube.com/verify).

? “Edit on YouTube” shows an error
You’re probably signed in to YouTube with another Google account. Choose the one you posted with.

## Earning

? My video says “Being checked” for a long time
The checker is probably busy. Grevit tries again by itself every minute. If it still can’t, the host decides.

? My views on YouTube are higher than here
Grevit reads the count about once a minute, and your video only starts counting from the moment you added it.

? Nothing is arriving yet
The first cent comes after about 50 views. If your video is waiting for approval, views count but nothing is paid until it’s approved.

## Money

? “Grevit can’t reach that wallet right now”
The other wallet may be offline, or there’s no path to it on the network. Check the ID, turn that wallet on, or use an invoice from it.

? “That’s a CKB address”
It’s the wrong kind of address. Use a [Fiber invoice or wallet ID](#/docs/withdraw/a-ckb-address-won-t-work).

? “That invoice was already used”
Each invoice works once. Make a new one in your wallet.

? “Payments are paused for a moment”
The payment system is restarting. Nothing is lost, and payments continue by themselves.

? I paid an invoice, but the money isn’t here
Give it a minute and open your wallet again. If it’s still not there, email us the payment ID from your Fiber wallet.

## Signing in

? “Too many tries. Wait 15 minutes”
There were 8 wrong passwords for that email. Wait, or continue with Google.

? “That email signs in with Google”
You made the account with Google, so use the Google button. You can add a password afterwards in Settings.

## Still stuck?

Email [esteexbt@gmail.com](mailto:esteexbt@gmail.com). Say what you pressed and what you saw. A screenshot helps a lot.
`
  ],
  [
    'missing',
    'Good to know',
    'What’s missing',
    'triangle-alert',
    'Things Grevit can’t do yet, so nothing surprises you.',
    `
Grevit is new. This is what we know isn’t there.

| Not yet | What it means for you |
| **Real money** | Everything runs on test coins. There’s no date for real money yet. |
| **Google’s review** | You’ll see a warning when you connect YouTube. Until the review is done, only 100 people can connect. You can always post it yourself. |
| **Other platforms** | Only YouTube views are paid. |
| **Checking where views come from** | For real videos we rely on YouTube to remove fake views. |
| **Holding your own keys** | Grevit holds your balance until you withdraw. |
| **Password emails** | Use Google to get back in. |
| **A delete button** | Email us, and we’ll delete your account. |
| **Choosing who joins** | Anyone with an account can take a spot. |
| **More languages** | English only. |

Want one of these sooner, or something else? [Tell us](mailto:esteexbt@gmail.com).
`
  ],

  [
    'built',
    'How it’s built',
    'The parts',
    'server',
    'What runs where, and who talks to whom.',
    `
Grevit is one small server, one web page and two Fiber wallets. It has no outside packages, so there’s very little that can break or be tampered with.

<div class="card darch" role="img" aria-label="The host’s budget sits in the campaign wallet. It pays the creators’ wallet through one Fiber channel. The creators’ wallet pays out to any wallet on the Fiber Network. The Grevit server tells the wallets what to do, and reads YouTube for views."><div class="top3"><div><b>YouTube</b><span>View counts and posting</span></div><div><b>Gemini</b><span>The automatic check</span></div></div><div class="mid3"><b>Grevit server</b><span>Rules, records, and what to pay</span></div><div class="low3"><div><b>Campaign wallet</b><span>Pays for views</span></div><i><em>Fiber channel</em></i><div><b>Creators’ wallet</b><span>Receives earnings</span></div><i><em>Fiber Network</em></i><div><b>Any wallet</b><span>Yours</span></div></div></div>

| Part | Made with |
| Server | Node.js, with nothing installed on top |
| Records | SQLite, in one file |
| Web page | Plain HTML, CSS and JavaScript |
| Payments | Two {{fnn}} v0.10.1 nodes on the CKB testnet |
| Views and posting | YouTube Data API v3 |
| Automatic check | Google Gemini |
| Online | Railway, from one Dockerfile |

## Where to look in the code

| File | What’s in it |
| {{server/rules.mjs}} | Every rule about money, with no network or database in it |
| {{server/engine.mjs}} | Reads views, pays, locks and does the final check |
| {{server/money.mjs}} | Talks to the Fiber nodes |
| {{server/check.mjs}} | The automatic check |
| {{server/accounts.mjs}} | Signing in |
| {{public/app.js}} | The screens you see |
| {{tools/fiber.mjs}} | Sets up and runs the two nodes |
| {{test/}} | Tests for the rules and payments |

The code is on [GitHub](https://github.com/esteexbt/grevit).
`
  ],
  [
    'payments',
    'How it’s built',
    'Life of a payment',
    'coins',
    'Every step on Fiber, with the names developers know.',
    `
## Money that’s paid right away

1. The server reads a higher view count and works out what’s owed.
2. It writes the payment down first, with a fresh secret and its hash.
3. The creators’ node makes an invoice: {{new_invoice}}.
4. The campaign node pays it: {{send_payment}}.
5. The server waits until the invoice says {{Paid}}.

Each jump in views is spread over the next minute, and a payment goes out for every cent or more.

## Money that’s locked

This is a **hold invoice**. The money leaves the host’s side, but nobody can take it until the secret is shown.

${flow([
  ['stripe', 'Locked', '<code>new_invoice</code> with only the hash, then <code>send_payment</code>. The invoice says Received.'],
  ['wait', '3 days', 'The secret stays on the server. Neither side can move the money.'],
  ['solid', 'Views held up', '<code>settle_invoice</code> shows the secret, and the creator has it.'],
  ['grey', 'Views fell', '<code>cancel_invoice</code> sends it back to the campaign.']
])}

If only part of the views held up, the lock is cancelled and the part that was really earned is paid as a normal payment.

A channel can hold a limited number of locks at once. So each new lock is at least 25¢, or a quarter of what’s already locked, and small amounts wait a few hours to go together.

## Money in and out

| | |
| Adding | The creators’ node makes an invoice with {{new_invoice}} that’s good for an hour. |
| Withdrawing to an invoice | {{parse_invoice}}, then {{send_payment}} |
| Withdrawing to a wallet ID | A **keysend** payment, after a {{dry_run}} to see if there’s a path |

## What happens in a crash

Every step is saved before it’s tried, and every payment has one hash for its whole life. After a restart the server asks the node about that hash and carries on from the answer. Doing a step twice changes nothing. Tests switch the node off in the middle of payments, again and again, to make sure.

## Is everything always backed?

A campaign only opens if the campaign node really holds enough for it and for every other open campaign. The server also checks that no host can spend the same money twice, even with two campaigns started in the same moment.
`
  ],
  [
    'run',
    'How it’s built',
    'Run it yourself',
    'code',
    'Start Grevit on your own computer.',
    `
You need [Node.js](https://nodejs.org) 22.13 or newer, on Windows or Linux. There’s nothing else to install.

## Just look around

$ git clone https://github.com/esteexbt/grevit
$ cd grevit
$ npm run practice

Open {{http://localhost:3000}}. This is practice mode: everything works, but no payments are sent.

## With real Fiber payments

$ npm run fiber

This downloads Fiber, starts two nodes and shows you an address. Copy it, open the [testnet faucet](https://faucet.nervos.org), and claim 10,000 test CKB. It asks for this twice, once for each wallet. Then it opens the channel.

Keep that window open. In a second window:

$ npm run dev

## Settings

Copy {{.env.example}} to {{.env}}. All of these are optional.

| Name | What it turns on |
| {{YOUTUBE_API_KEY}} | Counting views on real videos |
| {{GOOGLE_CLIENT_ID}} and {{GOOGLE_CLIENT_SECRET}} | Signing in with Google, and posting to YouTube |
| {{GEMINI_API_KEY}} | The automatic check. Without it, hosts review every video. |
| {{CAMPAIGN_NODE}} and {{CLIPPER_NODE}} | Your Fiber nodes. {{npm run fiber}} fills these in. |
| {{CKB_PER_DOLLAR}} | How many test CKB stand for $1 |

## Commands

| Command | What it does |
| {{npm run practice}} | Starts Grevit without payments |
| {{npm run fiber}} | Sets up and runs the two Fiber nodes |
| {{npm run dev}} | Starts Grevit, and restarts it when you change the code |
| {{npm test}} | Runs the tests |
| {{npm run online}} | Puts it on Railway |

> The {{nodes}} folder holds your wallets’ keys. Never share it, and never put it on GitHub. It’s already left out for you.

## Is it up?

Any Grevit server answers at {{/healthz}}.

$$ {"ok":true,"fiber":true,"out":true,"takesIn":151}

| | |
| {{fiber}} | Payments are running |
| {{out}} | Withdrawals can leave |
| {{takesIn}} | The most dollars one payment can bring in |

There’s no public API yet.
`
  ],

  [
    'brand',
    'Brand',
    'Logo',
    'shapes',
    'Nine squares that grow. Every square is a view.',
    `
One view is small, but they add up. The smallest square is the first person who watched, and it grows from there.

<div class="dlogos"><div class="on1">@logo:pair</div><div class="on2">@logo:pair</div><div class="on3">@logo:one</div><div class="on4">@logo:one</div></div>

## Which one to use

- **The full logo** most of the time.
- **The squares alone** when people already know it’s us, like a profile picture or an app icon.
- **Four squares** only below 20 pixels, like a browser tab. Nine would blur there.

<div class="card dmarkrow"><div>@logo:pair<span>Full logo</span></div><div>@logo:nine<span>Squares alone</span></div><div>@logo:four<span>Tiny sizes</span></div></div>

## Space and size

- Keep a gap on every side as big as the largest square.
- The full logo is never smaller than 24 pixels tall, or 8 mm on paper.
- Always scale it as one piece. The name is 76% as tall as the squares, and that balance is the logo.

## How it’s drawn

The squares sit in a box of 92 by 92. They come in five sizes: 8, 14, 20, 26 and 32. The gap between the columns is always 7.

## Please don’t

<div class="dno"><div><p style="transform:rotate(-14deg)">@logo:pair</p><span>Turn it</span></div><div><p style="transform:scale(1.15,.6)">@logo:pair</p><span>Stretch it</span></div><div><p class="blue">@logo:pair</p><span>Use other colours</span></div><div><p style="transform:scaleX(-1)">@logo:nine</p><span>Flip it</span></div><div><p class="busy">@logo:pair</p><span>Put it on a busy picture</span></div><div><p class="retyped">@logo:nine<b>Grevit</b></p><span>Retype the name</span></div></div>

You can use the logo to write about Grevit or to show that you work with us. Don’t use it in a way that looks like we made or approved something we didn’t. [Get the files](#/docs/files).
`
  ],
  [
    'colour',
    'Brand',
    'Colours',
    'palette',
    'Red does the talking. Press a colour to copy its code.',
    `
<div class="dswatch">${[
      ['#e6352b', 'Grevit red', 'w big'],
      ['#18181a', 'Ink', 'w'],
      ['#ffffff', 'White', 'k'],
      ['#ffb3ac', 'Blush', 'k'],
      ['#fbfbfa', 'Paper', 'k'],
      ['#8f1d18', 'Deep red', 'w'],
      ['#63656a', 'Slate', 'w'],
      ['#efefed', 'Mist', 'k']
    ]
      .map(
        ([c, n, k]) =>
          `<button type="button" class="${k}" style="background:${c}" data-code="${c.toUpperCase()}"><b>${n}</b><span class="num">${c.toUpperCase()}</span></button>`
      )
      .join('')}</div>

## How much of each

About half of anything we make is red. Ink and paper take most of the rest. Blush and deep red only show up inside patterns and pictures.

<div class="dshare" aria-hidden="true"><i style="background:#e6352b;flex:50"></i><i style="background:#18181a;flex:25"></i><i style="background:#fbfbfa;flex:15"></i><i style="background:#ffb3ac;flex:6"></i><i style="background:#8f1d18;flex:4"></i></div>

## Keep words easy to read

| Words | On | Use it for |
| White | Grevit red | 24 pixels and bigger |
| White | {{#D92C24}} | Buttons and small words |
| White | Ink | Anything |
| {{#FF8F88}} | Ink | Small red words on dark |
| Ink | Paper | Anything |
| {{#B8231C}} | Paper | Small red words on light |

## In the app

Colour always means something there. Solid red is money that’s paid, stripes are money that’s locked, and grey is money that went back. Red words are things you can press. Everything else stays quiet.
`
  ],
  [
    'type',
    'Brand',
    'Type and squares',
    'type',
    'One typeface, and one shape.',
    `
## Hanken Grotesk

<div class="card dspec"><p>Get paid while people watch</p><div><span>ABCDEFGHIJKLMNOPQRSTUVWXYZ</span><span>abcdefghijklmnopqrstuvwxyz</span><span class="num">0123456789 $ . , ? ! “ ”</span></div></div>

We use it for everything. It’s [free to download](https://fonts.google.com/specimen/Hanken+Grotesk), and it stays easy to read when it’s small.

| Use | Weight | Line height | Spacing |
| Headlines | SemiBold 600 | 102% | −3.5% |
| Titles | SemiBold 600 | 105% | −3% |
| Short lines | Medium 500 | 130% | −2% |
| Reading | Regular 400 | 145% | 0 |
| Money and numbers | SemiBold 600, numbers of equal width | 145% | 0 |

Write in normal sentences. No all capitals and no italics.

## Everything is made of squares

<div class="dart">@art:goal of the week@art:kemi sole@art:lantern@art:grevit wallet</div>

- They sit on an even grid.
- They never touch, never turn and never get round corners.
- Bigger and brighter means more.

In the app, each campaign without a picture gets its own pattern, worked out from its name. The same name always gives the same pattern.

## Movement

The logo grows in: the smallest square first, the biggest last, then the name. It takes just over a second, and nothing bounces.
`
  ],
  [
    'voice',
    'Brand',
    'How we write',
    'pen-line',
    'We write like we talk.',
    `
| We say | We don’t say |
| Get paid while people watch. | Monetise your content in real time. |
| Your video is waiting for approval. | Submission pending review. |
| That video is private. Make it public and try again. | Error: invalid resource visibility. |
| $2.40 is locked for you. | Funds are held in escrow. |

## The rules

- Use short, normal words.
- Say what happens next.
- When something goes wrong, say what it was and how to fix it.
- Call things what people call them. Say “video”, not “asset”.
- Never promise how much someone will earn.

## Describing Grevit

**In one line:** Get paid while people watch.

**In a sentence:** Grevit pays people for short videos while those videos are being watched.

**A bit longer:** Hosts set a topic and a budget. People film their own short videos about it, post them on their own YouTube and get paid per view over the Fiber Network, a few cents at a time.

Write the name as **Grevit**, with one capital letter.
`
  ],
  [
    'files',
    'Brand',
    'Get the files',
    'download',
    'Logos ready to use.',
    `
<div class="card dfiles"><a href="/press/grevit-logo.svg" download><span class="on1">@logo:pair</span><b>Full logo</b><small>SVG, for light backgrounds</small></a><a href="/press/grevit-logo-dark.svg" download><span class="on2">@logo:pair</span><b>Full logo</b><small>SVG, for dark backgrounds</small></a><a href="/press/grevit-logo-white.svg" download><span class="on3">@logo:one</span><b>White</b><small>SVG, for red and photos</small></a><a href="/press/grevit-squares.svg" download><span class="on1">@logo:nine</span><b>Squares</b><small>SVG</small></a><a href="/press/grevit-app-icon.png" download><span class="on3 ic">@logo:one9</span><b>App icon</b><small>PNG, 1024 pixels</small></a><a href="/press/grevit-logos.zip" download><span class="zip"><i data-icon="download"></i></span><b>Everything</b><small>ZIP, with PNG versions</small></a></div>

Use SVG whenever you can. It stays sharp at any size. Use PNG where SVG isn’t accepted.

Read [how to use the logo](#/docs/brand) first. Need another format, or not sure about something? [Ask us](mailto:esteexbt@gmail.com).
`
  ]
]
