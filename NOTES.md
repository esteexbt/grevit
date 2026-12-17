# Running it
1. Install Node.js 22.13 or newer. There is nothing else to install.
2. Run `npm start`, then open http://localhost:3000. While you're changing the code, use `npm run dev` instead: it restarts the server each time you save. Without a `.env` file it starts in practice mode, which sends no payments.
3. For real test payments: run `npm run fiber`, follow the two faucet steps, and keep that window open. Then start the app in a second window. `npm run practice` goes back to practice mode at any time.
4. Run `npm test` to check the payout rules.

# Turning on posting and the automatic check
Both are optional and free. Fill these in `.env`, then restart the app.
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`: let people post to YouTube from inside Grevit. Without them, people post by themselves and paste the link. In Google Cloud, the allowed redirect address is `http://localhost:3000/youtube/done` (plus the same path on your public address once it is online).
- `GEMINI_API_KEY`: lets Gemini watch each video and compare it with what the host asked for. Without it, the host reviews every video. It asks `gemini-3.5-flash-lite` first and moves to the next model when one is busy or slow. `GEMINI_MODEL` can hold your own list, separated by commas.

# Putting it online
Grevit keeps its records and Fiber wallets on disk, so it needs a host with storage that stays. It is set up for Railway, whose trial asks for no card.
1. Run `npm run online`. It signs you in to Railway, makes the project with its storage and web address, and sends the app with the keys from `.env`. Run it again after any change. Wallets and records there are kept.
2. The first time, follow the two faucet steps it shows. The server has wallets of its own. Yours stay on your computer.
3. In Google Cloud, allow `https://<your address>/youtube/done` as a redirect address.
4. For a domain of your own, put it in `package.json` as `homepage`, add it to the service in Railway, and copy the two records it shows to where the domain’s DNS is kept. Then run `npm run online` again. It moves Grevit over once the domain answers, and the first address keeps working by leading there.

Hosts pay for campaigns from their wallet. They can take $100 of free test money once, and again a day after it runs out, or add their own from any Fiber wallet. Free test money can't be withdrawn.

# How a video gets paid
1. A host sets a budget and a number of people. Each person's part is at least $2.
2. Someone takes a spot. Their part is held for 24 hours while they make the video.
3. They add a video (upright or sideways, up to 15 minutes), a title, a description and a thumbnail. The video is checked. A clear yes starts earning at once. Anything else waits for the host, for 48 hours at most.
4. 20 cents per 1,000 views is paid right away. The rest is locked for 3 days, then released if the views are real.
5. A video that used up its part stops earning, unless the host adds money. Added money pays only for new views.

# Accounts
Anyone can look around and try the samples as a guest. A guest is a random key in a browser cookie, never an IP address. An account ties that key to a person: their wallet and campaigns then open on any device. People sign in with an email and password, or with Google. Passwords are never stored, only a scrambled form of them. Hosting a campaign or taking a real spot needs a sign-in, so one person can't take every spot from many browsers. Without the Google keys in `.env`, only email and password is offered.

# What each file does
- `server/rules.mjs`: every payout rule, in plain functions. Start here.
- `server/engine.mjs`: reads views, pays, locks and does the final check.
- `server/money.mjs`: talks to the two Fiber nodes. Also holds practice mode.
- `server/views.mjs`: reads view counts from YouTube, and holds the sample videos.
- `server/accounts.mjs`: guests, signing in, and signing out. `server/google.mjs`: the trip to Google and back, used for signing in and for posting.
- `public/say.js`: the pop-up that asks before something that can’t be undone, and the notes that slide in at the top.
- `public/photo.js`: choosing and cropping a profile picture. `server/accounts.mjs` keeps it.
- `server/check.mjs`: asks Gemini whether a video does what the host asked for.
- `server/post.mjs`: posting to YouTube. `server/films.mjs`: what happens to a film between the two, and deleting it after.
- `server/store.mjs`: the database. `server/index.mjs`: the web server. `server/config.mjs`: every number you may want to change. The pages get the fee, the 20 cents and the $2 from there too.
- `tools/fiber.mjs`: downloads Fiber, makes the two wallets and opens the channel. Keys live in `nodes/`, which is never committed.
- `tools/online.mjs`: putting Grevit online. `Dockerfile` and `railway.json` say how the server is built, and `tools/server.mjs` runs the app and Fiber together there.
- `public/app.js`: the screens. `public/wallet.js`: the pop-ups for adding and withdrawing money. `public/chart.js`: the charts. `public/kit.js`: small helpers every page uses. `public/reels.js`: the three videos on the sign-in page. `public/studio.js`: the screen for adding and posting a video. `public/theme.js`: light and dark mode. `public/art.js`: the pixel covers. `public/style.css`: the look, with brand colours and font at the top. The name is `NAME` in `server/index.mjs` and the title in `public/index.html`.

# Not done yet
- Emails aren't confirmed, and there is no reset email. Someone who forgets a password gets back in with Google, if it uses the same email.
- Posting to YouTube works with a real account. Custom thumbnails haven't been confirmed on a real Short yet.
- If something fails while the app runs, the reason is written to `data/problems.log`.
- Public testnet: both nodes run there and their channel is open. Withdrawing to an outside public node works there. Paying in from an outside wallet is tested on a private network so far.
- Checking where real views came from: the rule works for sample videos, but creators can't share their YouTube Analytics yet. For real videos we only know what YouTube's own clean-up leaves.
- The server holds everyone's money until they withdraw. Fine for a demo, not for real money.
- Budgets are set aside in our own records, and paid out of one campaign wallet. The app never promises the same money twice. Fiber locks money only as views come in.
