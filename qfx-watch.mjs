#!/usr/bin/env node
/**
 * QFX Cinemas watcher: Avengers: Doomsday ticket alert -> Telegram.
 *
 * Usage:
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... node qfx-watch.mjs --once
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=... node qfx-watch.mjs --interval 120
 *   node qfx-watch.mjs --once --dry-run
 */

import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const TARGET = { name: 'Avengers: Doomsday' };

const PAGES = [
  { name: 'home', url: 'https://www.qfxcinemas.com/' },
  { name: 'now-showing', url: 'https://www.qfxcinemas.com/now-showing' },
  { name: 'home-coming-soon', url: 'https://www.qfxcinemas.com/', tab: 'Coming Soon' },
];

const BOOKING_TEXT_PATTERNS = [
  /\bbuy\s*now\b/i,
  /\bbuy\s*tickets?\b/i,
  /\bbook\s*(now|tickets?)\b/i,
  /\bget\s*tickets?\b/i,
  /\bselect\s*(seats?|show|time)\b/i,
  /\bshowtimes?\b/i,
  /\badd\s*to\s*cart\b/i,
  /\badvance\b/i,
];

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  if (!v || v.startsWith('--')) return true;
  return v;
}

const ONCE = process.argv.includes('--once') || !process.argv.includes('--interval');
const INTERVAL_SECONDS = Number(arg('--interval', '0')) || 0;
const STATE_PATH = path.resolve(String(arg('--state', '.qfx-watch-state.json')));
const DRY_RUN = process.argv.includes('--dry-run');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;
// Scheduled status pings (Kathmandu), comma-list "HH:MM,HH:MM". Empty/off = disabled.
// Real booking alert fires immediately anytime, independent of this.
const STATUS_TIMES_RAW = (process.env.STATUS_TIMES ?? '12:30,18:30').trim();
const STATUS_TIMES = (!STATUS_TIMES_RAW || STATUS_TIMES_RAW === '0' || /off/i.test(STATUS_TIMES_RAW))
  ? []
  : STATUS_TIMES_RAW.split(',').map((s) => s.trim()).filter((s) => /^\d{2}:\d{2}$/.test(s));
const STATUS_TZ = process.env.STATUS_TZ || 'Asia/Kathmandu';

const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function titleMatches(text) {
  if (!text) return false;
  return /avengers/i.test(text) && /doomsday/i.test(text);
}

function hasAny(text, patterns) {
  return patterns.some((re) => re.test(text));
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  } catch {
    return { notifiedKeys: {}, lastResult: null, updatedAt: null };
  }
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + '\n');
}

async function sendTelegram(text) {
  if (!BOT_TOKEN || !CHAT_ID) throw new Error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID');
  const url = 'https://api.telegram.org/bot' + BOT_TOKEN + '/sendMessage';
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text, disable_web_page_preview: false }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error('Telegram send failed: ' + res.status + ' ' + body.slice(0, 300));
  return body;
}

async function collectPageSignal(page, pageInfo) {
  await page.goto(pageInfo.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(4500);

  if (pageInfo.tab) {
    try {
      const tab = page.getByText(pageInfo.tab, { exact: false }).first();
      await tab.click({ timeout: 5000 });
      await page.waitForTimeout(3500);
    } catch {
      // tab may already be active / different layout
    }
  }

  await page.mouse.wheel(0, 1200).catch(() => {});
  await page.waitForTimeout(900);

  return await page.evaluate(() => {
    const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
    const text = norm(document.body?.innerText || '');
    const title = norm(document.title || '');
    const anchors = Array.from(document.querySelectorAll('a[href]')).map((a) => ({
      text: norm(a.textContent || ''), href: a.href || '',
      aria: norm(a.getAttribute('aria-label') || ''), title: norm(a.getAttribute('title') || ''),
    }));

    // Candidate cards: smallest-ish element containing both words, with local context.
    const candidates = [];
    const nodes = Array.from(document.querySelectorAll('a, article, div, li, section, h1,h2,h3,h4,h5,h6'));
    for (const el of nodes) {
      const t = norm(el.textContent || '');
      if (!t) continue;
      if (!/avengers/i.test(t) || !/doomsday/i.test(t)) continue;
      if (t.length > 700) continue;
      const a = el.closest('a[href]') || (el.tagName === 'A' ? el : null);
      candidates.push({ text: t.slice(0, 400), href: a?.href || '', tag: el.tagName.toLowerCase() });
    }
    return { text: text.slice(0, 25000), title, anchors, candidates, url: location.href };
  });
}

function summarizeSignal(pageInfo, data) {
  const haystack = [data.title, data.text].join(' \n ');
  const matchedCandidates = data.candidates.filter((c) => titleMatches(norm(c.text)));

  // Local booking signal per matched card.
  const candidateBooking = matchedCandidates.map((c) => {
    const t = norm(c.text);
    return {
      text: t,
      href: c.href,
      bookable: hasAny(t, BOOKING_TEXT_PATTERNS),
      advance: /\badvance\b/i.test(t),
      nowShowing: /\bnow\s*showing\b/i.test(t),
    };
  });

  const found = titleMatches(haystack) && (matchedCandidates.length > 0 || titleMatches(haystack));
  const pageLooksNowShowing = /now\s*showing/i.test(haystack) || /now-showing/i.test(pageInfo.url) || /now-showing/i.test(data.url);
  const anyCandidateBookable = candidateBooking.some((c) => c.bookable || c.advance || c.nowShowing);
  const bookingOpen = found && (anyCandidateBookable || pageLooksNowShowing);

  const detailLinks = [...new Set(matchedCandidates.map((c) => c.href).filter(Boolean))].slice(0, 5);

  return {
    page: pageInfo.name,
    url: data.url,
    found,
    bookingOpen,
    pageLooksNowShowing,
    anyCandidateBookable,
    matchedCandidates: matchedCandidates.map((c) => ({ text: norm(c.text).slice(0, 220), href: c.href })).slice(0, 8),
    candidateBooking: candidateBooking.filter((c) => c.bookable || c.advance).slice(0, 5),
    detailLinks,
    title: data.title,
  };
}

async function inspectDetail(page, url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.mouse.wheel(0, 1000).catch(() => {});
    await page.waitForTimeout(800);
    const data = await page.evaluate(() => {
      const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
      const text = norm(document.body?.innerText || '');
      const controls = Array.from(document.querySelectorAll('button, [role="button"], a[href], select, option'))
        .map((el) => ({ text: norm(el.textContent || ''), aria: norm(el.getAttribute('aria-label') || ''),
          href: el.href || '', disabled: !!el.disabled || el.getAttribute('aria-disabled') === 'true' }))
        .filter((x) => x.text || x.aria || x.href);
      return { url: location.href, title: norm(document.title || ''), text: text.slice(0, 20000), controls };
    });
    const haystack = data.title + ' ' + data.text;
    const found = titleMatches(haystack);
    const bookingHits = data.controls
      .map((c) => ({ label: (c.text + ' ' + c.aria).trim(), href: c.href || '', disabled: c.disabled }))
      .filter((c) => c.label && hasAny(c.label, BOOKING_TEXT_PATTERNS));
    const hasScheduleWords = /\b(showtime|schedule|cinema hall|screen|auditorium|select date|select time)\b/i.test(haystack);
    const hasTimePattern = /\b([1-9]|1[0-2]):[0-5][0-9]\s?(AM|PM)\b/i.test(haystack);
    const bookingOpen = found && (bookingHits.length > 0 || (hasScheduleWords && hasTimePattern));
    return { url: data.url, title: data.title, found, bookingOpen, hasScheduleWords, hasTimePattern, bookingHits: bookingHits.slice(0, 12) };
  } catch (err) {
    return { url, error: String(err).slice(0, 300) };
  }
}

function kathmanduNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: STATUS_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const m = {};
  for (const p of parts) m[p.type] = p.value;
  const hh = m.hour === '24' ? '00' : m.hour;
  const minutes = Number(hh) * 60 + Number(m.minute);
  return { dateStr: m.year + '-' + m.month + '-' + m.day, hhmm: hh + ':' + m.minute, minutes };
}

function dueStatusSlot(state) {
  if (!STATUS_TIMES.length) return null;
  state.statusSent = state.statusSent || {};
  const now = kathmanduNow();
  for (const slot of STATUS_TIMES) {
    const [h, min] = slot.split(':').map(Number);
    const slotMin = h * 60 + min;
    // Due from slot time until 20 min after (covers cron delay / 90s loop).
    if (now.minutes >= slotMin && now.minutes < slotMin + 20) {
      const key = now.dateStr + '@' + slot;
      if (!state.statusSent[key]) return { key, slot, now };
    }
  }
  return null;
}

function buildStatusMessage(result) {
  const status = result.bookingOpen
    ? 'BOOKING OPEN / TICKETS LIKELY AVAILABLE'
    : result.found
      ? 'FOUND, but booking not confirmed open yet'
      : 'NOT AVAILABLE YET';
  const lines = [];
  lines.push('QFX status: Avengers: Doomsday -> ' + status);
  lines.push('Checked: ' + result.checkedAt);
  if (result.bestUrl) lines.push('URL: ' + result.bestUrl);
  lines.push('Target: https://www.qfxcinemas.com/');
  return lines.join('\n');
}

function buildMessage(result) {
  const lines = [];
  lines.push('QFX ticket alert: Avengers: Doomsday');
  lines.push('');
  lines.push('Status: ' + (result.bookingOpen ? 'BOOKING OPEN / TICKETS LIKELY AVAILABLE' : result.found ? 'FOUND (not confirmed bookable yet)' : 'NOT FOUND'));
  lines.push('Checked: ' + result.checkedAt);
  if (result.bestUrl) lines.push('URL: ' + result.bestUrl);
  if (result.evidence?.length) {
    lines.push('');
    lines.push('Evidence:');
    for (const e of result.evidence.slice(0, 6)) lines.push('- ' + e);
  }
  lines.push('');
  lines.push('Check now: https://www.qfxcinemas.com/');
  return lines.join('\n');
}

async function runCheck() {
  const checkedAt = new Date().toISOString();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'en-US',
    user_agent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();
  const pageSignals = [];
  const detailSignals = [];
  const evidence = [];
  const detailLinks = new Set();

  try {
    for (const p of PAGES) {
      try {
        const data = await collectPageSignal(page, p);
        const sig = summarizeSignal(p, data);
        pageSignals.push(sig);
        log('[page] ' + p.name + ' found=' + sig.found + ' bookingOpen=' + sig.bookingOpen + ' candidates=' + sig.matchedCandidates.length);
        for (const link of sig.detailLinks) detailLinks.add(link);
        if (sig.found) {
          evidence.push('Found on ' + p.name + ' (' + sig.url + ')');
          for (const c of sig.matchedCandidates.slice(0, 2)) evidence.push('Card: ' + c.text.slice(0, 160));
          for (const b of sig.candidateBooking.slice(0, 2)) evidence.push('Bookable card: ' + b.text.slice(0, 140));
        }
      } catch (err) {
        log('[page] ' + p.name + ' error: ' + String(err).slice(0, 200));
        pageSignals.push({ page: p.name, url: p.url, error: String(err).slice(0, 300) });
      }
    }
    for (const url of [...detailLinks].slice(0, 4)) {
      const d = await inspectDetail(page, url);
      detailSignals.push(d);
      log('[detail] ' + url + ' found=' + !!d.found + ' bookingOpen=' + !!d.bookingOpen);
      if (d.found) evidence.push('Detail page: ' + d.url);
      if (d.bookingOpen) {
        evidence.push('Booking signal on detail page');
        for (const b of (d.bookingHits || []).slice(0, 3)) evidence.push('Detail CTA: ' + b.label);
      }
      if (d.error) evidence.push('Detail error: ' + d.error);
    }
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }

  const found = pageSignals.some((s) => s.found) || detailSignals.some((s) => s.found);
  const bookingOpen = pageSignals.some((s) => s.bookingOpen) || detailSignals.some((s) => s.bookingOpen);
  const bestDetail = detailSignals.find((d) => d.bookingOpen) || detailSignals.find((d) => d.found) || null;
  const bestPage = pageSignals.find((s) => s.bookingOpen) || pageSignals.find((s) => s.found) || null;
  const bestUrl = bestDetail?.url || bestPage?.url || 'https://www.qfxcinemas.com/';

  return { checkedAt, target: TARGET.name, found, bookingOpen, bestUrl, evidence: [...new Set(evidence)],
    pageSignals: pageSignals.map(({ page, url, found, bookingOpen, error, matchedCandidates, candidateBooking }) => ({
      page, url, found: !!found, bookingOpen: !!bookingOpen, error, matchedCandidates, candidateBooking })),
    detailSignals };
}

async function main() {
  if (process.argv.includes('--test-telegram')) {
    if (!BOT_TOKEN || !CHAT_ID) {
      console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.');
      process.exit(2);
    }
    await sendTelegram('QFX watcher test: Telegram wiring works. Waiting for Avengers: Doomsday.');
    log('Test Telegram message sent.');
    return;
  }

  if (!DRY_RUN && (!BOT_TOKEN || !CHAT_ID)) {
    console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.');
    console.error('Set env vars, or use --dry-run to test detection only.');
    process.exit(2);
  }
  const state = loadState();
  log('QFX watcher start', { once: ONCE || INTERVAL_SECONDS <= 0, intervalSeconds: INTERVAL_SECONDS, statePath: STATE_PATH, dryRun: DRY_RUN });

  do {
    try {
      const result = await runCheck();
      state.lastResult = { checkedAt: result.checkedAt, found: result.found, bookingOpen: result.bookingOpen, bestUrl: result.bestUrl, evidence: result.evidence.slice(0, 8) };
      saveState(state);
      log('Result', { found: result.found, bookingOpen: result.bookingOpen, bestUrl: result.bestUrl });
      for (const e of result.evidence.slice(0, 10)) log('  -', e);

      const key = result.bookingOpen ? 'booking-open' : result.found ? 'found-not-bookable' : 'not-found';
      const notifyKey = TARGET.name + '::' + key;

      if (result.bookingOpen && !state.notifiedKeys[notifyKey]) {
        const msg = buildMessage(result);
        if (DRY_RUN) {
          log('[dry-run] Would send Telegram message:\n' + msg);
        } else {
          await sendTelegram(msg);
          state.notifiedKeys[notifyKey] = { at: new Date().toISOString(), url: result.bestUrl };
          saveState(state);
          log('Telegram alert sent.');
        }
      } else if (result.bookingOpen) {
        log('Booking-open already notified; skipping duplicate.');
      } else if (result.found) {
        log('Movie found but booking not confirmed open yet.');
      } else {
        log('No match found yet.');
      }

      // Scheduled status ping only (midday/evening). Not spam.
      // Booking-open alert above fires immediately, anytime.
      if (!result.bookingOpen) {
        const slot = dueStatusSlot(state);
        if (slot) {
          const msg = buildStatusMessage(result) + '\nSlot: ' + slot.slot + ' ' + STATUS_TZ;
          if (DRY_RUN) {
            log('[dry-run] Would send scheduled status:\n' + msg);
          } else {
            await sendTelegram(msg);
            state.statusSent[slot.key] = new Date().toISOString();
            saveState(state);
            log('Scheduled status sent for ' + slot.key);
          }
        }
      }

      if (process.env.NOTIFY_ON_FOUND === '1' && result.found && !result.bookingOpen) {
        const foundKey = TARGET.name + '::found-not-bookable';
        if (!state.notifiedKeys[foundKey]) {
          const msg = buildMessage(result);
          if (!DRY_RUN) {
            await sendTelegram(msg);
            state.notifiedKeys[foundKey] = { at: new Date().toISOString(), url: result.bestUrl };
            saveState(state);
            log('Telegram "found but not bookable" alert sent.');
          } else {
            log('[dry-run] Would send found-not-bookable alert.');
          }
        }
      }

      if (ONCE || INTERVAL_SECONDS <= 0) break;
      log('Sleeping ' + INTERVAL_SECONDS + 's...');
      await new Promise((r) => setTimeout(r, INTERVAL_SECONDS * 1000));
    } catch (err) {
      log('Check failed:', String(err).slice(0, 500));
      if (ONCE || INTERVAL_SECONDS <= 0) {
        process.exitCode = 1;
        break;
      }
      log('Retrying after interval...');
      await new Promise((r) => setTimeout(r, INTERVAL_SECONDS * 1000));
    }
  } while (true);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});