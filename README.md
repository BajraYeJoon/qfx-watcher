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
- GitHub Actions cron has a 5-min minimum and can be delayed; the internal loop
  gives ~2-min granularity while a run is active. Good, free, always-on.
- Absolute fastest = run `--interval 60` on a VPS / your always-on PC.
- Never poll faster than ~30s; avoid getting blocked.

## Tuning
- Title match: edit `titleMatches()` in `qfx-watch.mjs`.
- Notify when movie appears even before booking: set env `NOTIFY_ON_FOUND=1`.
- Different movie: change `TARGET.name` (name is cosmetic; match logic is the regex).

## Notes
- QFX is a JS app; script uses headless Chromium so it sees rendered content.
- If QFX redesigns, selectors may need refresh. Logic is text/CTA based, fairly resilient.
- This is unofficial. Respect QFX terms and do not hammer their servers.