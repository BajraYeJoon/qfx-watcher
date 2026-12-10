# QFX Doomsday Watcher

Watches QFX Cinemas (Nepal) for **Avengers: Doomsday** and sends a **Telegram** alert
when booking/tickets look open. Runs on GitHub Actions, checks every ~2 minutes.

## What it detects
- Movie title match (`avengers` + `doomsday`) on home / now-showing / coming-soon.
- Booking signals: "Buy ticket", "Book now", showtimes, seat/date/time pickers.
- Alert fires **once** per state (deduped via `.qfx-watch-state.json`, cached between runs).
- **Scheduled status** at 12:30 + 18:30 Asia/Kathmandu (hardcoded `STATUS_TIMES`
  in `qfx-watch.mjs`) so you get midday + evening "not available yet" pings, not spam.
  Booking-open alert fires immediately, anytime, independent of schedule.

## Security first
The bot token you posted in chat is **compromised**. Revoke it:
1. Open Telegram -> @BotFather
2. `/mybots` -> pick your bot -> `API Token` -> `Revoke current token`
3. Copy the **new** token. Never paste it in chat again.

Get chat id: message your bot once, then open
`https://api.telegram.org/bot<NEW_TOKEN>/getUpdates` and read `chat.id`.
It is a number like `123456789`.

## Setup
1. Create a GitHub repo (private is fine) and push these files.
2. Repo -> Settings -> Secrets and variables -> Actions -> New repository secret:
   - `TELEGRAM_BOT_TOKEN` = new token
   - `TELEGRAM_CHAT_ID` = your chat id
3. Actions tab -> "QFX Doomsday watcher" -> Run workflow (test). Check Telegram.

## Run locally
```bash
npm install
npx playwright install chromium

# detection only, no Telegram
node qfx-watch.mjs --once --dry-run

# real alert test
TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=yyy node qfx-watch.mjs --once

# continuous, 60s interval (fastest; needs machine always on)
TELEGRAM_BOT_TOKEN=xxx TELEGRAM_CHAT_ID=yyy node qfx-watch.mjs --interval 60
```

## Speed reality
- Primary trigger: Cloudflare Worker cron every 2 min -> dispatch workflow.
  Each run = 1 fast check. GitHub `schedule:` kept only as fallback.
- GitHub runner queue can still delay a start. No free system guarantees <2 min.
- Guaranteed-fastest = run `--interval 70` on an always-on machine.
- Never poll the QFX site faster than ~30s; avoid getting blocked.

## Cloudflare trigger setup
1. GitHub -> Settings -> Developer settings -> Fine-grained tokens:
   repo `BajraYeJoon/qfx-watcher`, permission Actions = Read and write. Copy token.
2. Cloudflare dashboard -> Workers & Pages -> Create Worker -> paste `cloudflare/worker.js` -> Deploy.
3. Worker -> Settings -> Variables and Secrets -> Add secret `GH_TOKEN` = token above.
4. Worker -> Settings -> Triggers -> Cron Triggers -> add `*/2 * * * *`.
5. Done. Every 2 min a run starts; booking alert fires anytime it detects tickets.

## Tuning
- Title match: edit `titleMatches()` in `qfx-watch.mjs`.
- Notify when movie appears even before booking: set env `NOTIFY_ON_FOUND=1`.
- Different movie: change `TARGET.name` (name is cosmetic; match logic is the regex).

## Notes
- QFX is a JS app; script uses headless Chromium so it sees rendered content.
- If QFX redesigns, selectors may need refresh. Logic is text/CTA based, fairly resilient.
- This is unofficial. Respect QFX terms and do not hammer their servers.