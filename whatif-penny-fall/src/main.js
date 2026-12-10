// What-if penny fall — 9:16 short, drawn every frame in code (2D canvas).
// Voiceover + SFX/music are generated in CI (audio/tts_kokoro.py +
// audio/synth_sfx.py from ../script.json) and muxed by audio/mix.sh.
// No Blender. Pure function of t (seconds) so GitHub Actions can seek
// frame-by-frame and stitch PNGs with ffmpeg. Hand-drawn "boil" + Zach-D
// format: hook -> myth -> BUT twist -> build -> payoff. Captions 1-3 words.
import { fontsReady } from './fonts.js';
const W = 720, H = 1280;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');

export const DURATION = 36.0;
export const FPS = 30;

// ---------- helpers (pure, seeded — never Math.random / Date) ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeIn = t => t * t * t;
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const pop = t => { // branded pop: slight overshoot then settle
  const u = clamp(t, 0, 1);
  return 1 + 2.2 * Math.pow(u - 1, 3) + 1.2 * Math.pow(u - 1, 2) * 0; // placeholder replaced below
};
// proper overshoot ease (back-out s=1.7)
const backOut = t => { const u = clamp(t, 0, 1), s = 1.70158; return 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rng = seed => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const flicker = t => Math.floor(t * 7.5); // wobble changes ~7.5x/sec = hand-drawn boil

// ---------- hand-drawn primitives ----------
function wob(ctx, amount, seed) {
  const r = rng(seed * 1000 + flicker(currentT));
  return () => (r() - 0.5) * 2 * amount;
}
let currentT = 0;
function hLine(x1, y1, x2, y2, opts = {}) {
  const { width = 6, color = '#1b2634', seed = 1, amt = 2.2 } = opts;
  const w = wob(ctx, amt, seed);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  const n = 6;
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = lerp(x1, x2, u) + (i > 0 && i < n ? w() : 0), y = lerp(y1, y2, u) + (i > 0 && i < n ? w() : 0);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
}
function hRect(x, y, w, h, opts = {}) {
  const { stroke = '#1b2634', fill = null, lw = 6, seed = 1, r = 14 } = opts;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function hCircle(x, y, rad, opts = {}) {
  const { stroke = '#1b2634', fill = null, lw = 6, seed = 1 } = opts;
  const w = wob(ctx, 1.6, seed);
  ctx.beginPath();
  const n = 20;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, rr = rad + w() * 0.5;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function text(w, x, y, size, color = '#fff', align = 'center', weight = 900) {
  ctx.font = `${weight} ${size}px Montserrat, Verdana, sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(4, size * 0.16); ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(12,20,32,.85)'; ctx.strokeText(w, x, y);
  ctx.fillStyle = color; ctx.fillText(w, x, y);
}
function sky(top = '#2f7fd6', mid = '#6fb1f0', bot = '#bfe0fb') {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(.55, mid); g.addColorStop(1, bot);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
// deterministic puffs / stars / windows
function puff(x, y, s, a, seed) {
  ctx.save(); ctx.globalAlpha = a;
  const r = rng(seed);
  for (let i = 0; i < 5; i++) hCircle(x + (r() - .5) * s * 1.4, y + (r() - .5) * s * .5, s * (.45 + r() * .4), { fill: '#ffffff', stroke: 'rgba(27,38,52,.35)', lw: 3, seed: seed + i });
  ctx.restore();
}
function hatch(x, y, w, h, gap, color, alpha) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = 4;
  for (let i = 0; i < w / gap; i++) { ctx.beginPath(); ctx.moveTo(x + i * gap, y + h); ctx.lineTo(x + i * gap + h * .4, y); ctx.stroke(); }
  ctx.restore();
}

// ---------- storyboard: 8 shots, cuts on caption beats ----------
// t=local time inside shot
const SHOTS = [
  { start: 0.0, end: 4.2, draw: shot1 },
  { start: 4.2, end: 8.0, draw: shot2 },
  { start: 8.0, end: 12.5, draw: shot3 },
  { start: 12.5, end: 18.0, draw: shot4 },
  { start: 18.0, end: 22.5, draw: shot5 },
  { start: 22.5, end: 26.5, draw: shot6 },
  { start: 26.5, end: 30.5, draw: shot7 },
  { start: 30.5, end: 36.0, draw: shot8 },
];
const CAPTIONS = [
  [0.00, 'What if you dropped'], [0.85, 'a penny'], [1.55, 'from a skyscraper?'],
  [4.20, 'Some people think'], [5.10, 'it would fly'], [5.95, 'like a bullet…'],
  [8.00, 'BUT'], [8.45, 'a penny is light'], [9.60, 'and flat'],
  [12.50, 'It flutters.'], [13.50, 'It spins.'], [14.60, 'Air pushes back.'],
  [18.00, 'It never gets faster'], [19.40, 'than this.'],
  [22.50, 'That is slower'], [23.50, 'than a falling cat.'],
  [26.50, 'So it would tap…'], [27.90, 'not crack…'], [29.30, 'your head.'],
  [30.50, 'A falling coin'], [31.50, 'is harmless.'],
  [33.15, 'Follow for more'], [34.30, 'what-ifs.'],
];
const FADES = [[7.82, 8.0, 8.08, 8.3]]; // dip to black on the BUT turn
function captionAt(t) {
  let cur = null;
  for (const c of CAPTIONS) if (t >= c[0]) cur = c;
  if (!cur) return '';
  const nxt = CAPTIONS[CAPTIONS.indexOf(cur) + 1];
  if (nxt && t > nxt[0] - 0.001) return cur[1];
  return cur[1];
}
function drawCaption(t) {
  const s = captionAt(t); if (!s) return;
  const words = s.split(' ');
  // 2 lines max for long captions
  ctx.save();
  ctx.font = '900 54px Montserrat, Verdana, sans-serif';
  const wtext = ctx.measureText(s).width;
  const boxW = Math.min(W - 70, Math.max(wtext + 56, 300));
  const inAnim = easeOut(seg(t - (CAPTIONS.find(c => c[1] === s)?.[0] ?? t), 0, 0.22));
  ctx.translate(W / 2, 1015); // keep captions above Shorts/Reels bottom UI (~y950-1030 already has scene text in shots 6-8; captions sit in dedicated band) ctx.scale(0.7 + 0.3 * backOut(seg(t - (CAPTIONS.find(c => c[1] === s)?.[0] ?? 0), 0, 0.28)), 0.7 + 0.3 * backOut(seg(t - (CAPTIONS.find(c => c[1] === s)?.[0] ?? 0), 0, 0.28)));
  ctx.globalAlpha = clamp(inAnim * 1.6, 0, 1);
  hRect(-boxW / 2, -46, boxW, 92, { fill: 'rgba(10,18,30,.82)', stroke: 'rgba(255,255,255,.9)', lw: 4, r: 22, seed: 9 });
  text(s, 0, 4, 50);
  ctx.restore();
}

// ---------- characters (Zach-D style simple figures) ----------
function figure(x, y, s, pose, expr, seed = 5) {
  // pose: 'drop' holding penny up | 'wait' hands up | 'hit' arms flail | 'ok' thumbs up
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  // legs
  hLine(-18, 118, -26, 178, { width: 13, seed }); hLine(18, 118, 26, 178, { width: 13, seed: seed + 1 });
  // boots
  hLine(-26, 178, -42, 180, { width: 12, seed }); hLine(26, 178, 44, 180, { width: 12, seed });
  // torso (rounded)
  hRect(-42, 18, 84, 106, { fill: '#e8412c', seed, r: 26 });
  // arms
  if (pose === 'drop') { hLine(38, 44, 86, -8, { width: 12, seed }); hLine(-38, 48, -70, 88, { width: 12, seed }); }
  else if (pose === 'hit') { hLine(38, 40, 88, -26, { width: 12, seed }); hLine(-38, 40, -88, -18, { width: 12, seed }); }
  else if (pose === 'ok') { hLine(38, 44, 78, 30, { width: 12, seed }); hLine(-38, 48, -72, 84, { width: 12, seed }); }
  else { hLine(38, 46, 66, 92, { width: 12, seed }); hLine(-38, 46, -66, 92, { width: 12, seed }); }
  // head
  hCircle(0, -28, 46, { fill: '#ffd9b3', seed });
  // hair cap
  ctx.beginPath(); ctx.arc(0, -34, 47, Math.PI * 1.02, Math.PI * 1.98); ctx.lineTo(47, -18); ctx.arc(0, -34, 40, 0, Math.PI, true); ctx.closePath();
  ctx.fillStyle = '#3a2a1c'; ctx.fill();
  // face
  const ex = expr === 'scared' ? -2 : 0;
  hCircle(-15 + ex, -26, 5, { fill: '#1b2634', stroke: null, seed });
  hCircle(15 + ex, -26, 5, { fill: '#1b2634', stroke: null, seed });
  if (expr === 'scared') { ctx.beginPath(); ctx.ellipse(0, -8, 10, 13, 0, 0, Math.PI * 2); ctx.fillStyle = '#1b2634'; ctx.fill(); }
  else if (expr === 'wow') { ctx.beginPath(); ctx.ellipse(0, -6, 8, 10, 0, 0, Math.PI * 2); ctx.fillStyle = '#1b2634'; ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(0, -14, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.strokeStyle = '#1b2634'; ctx.lineWidth = 5; ctx.stroke(); }
  ctx.restore();
}
function penny(x, y, r, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  const squash = Math.abs(Math.cos(rot * 1.0)); // spinning coin: width oscillates
  ctx.scale(0.25 + 0.75 * squash, 1);
  hCircle(0, 0, r, { fill: '#f2b63c', lw: 5, seed: 3 });
  hCircle(0, 0, r * 0.68, { fill: '#ffd66e', stroke: '#b97e12', lw: 3, seed: 4 });
  text('1¢', 0, 2, r * 0.85, '#8a5c07');
  ctx.restore();
}
function building(x, y, w, h, seed = 7, lit = true) {
  hRect(x, y, w, h, { fill: '#33465f', seed, r: 6 });
  const r = rng(seed * 31);
  for (let row = 0; row < Math.floor(h / 74); row++)
    for (let col = 0; col < Math.floor(w / 58); col++) {
      const on = lit && r() > 0.35;
      hRect(x + 18 + col * 58, y + 22 + row * 74, 34, 44, { fill: on ? '#ffd66e' : '#1d2c42', stroke: '#16222f', lw: 3, seed: seed + row * 10 + col, r: 5 });
    }
  hLine(x - 10, y, x + w + 10, y, { width: 10, seed });
}

// ---------- SHOTS ----------
function shot1(t) { // hook: rooftop, MYTH in mind — hand on ledge, penny up
  sky(); puff(120, 210, 46, .9, 11); puff(590, 150, 38, .85, 12); puff(360, 330, 30, .55, 13);
  building(30, 700, 180, 580, 7); building(510, 620, 180, 660, 8);
  // rooftop platform
  hRect(150, 640, 420, 44, { fill: '#54657c', seed: 2, r: 10 });
  hatch(160, 652, 400, 26, 34, 'rgba(0,0,0,.25)', .6);
  const bob = Math.sin(t * 2.2) * 5;
  figure(360, 470 + bob, 1.05, 'drop', 'wow', 5);
  penny(452, 408 + bob, 30, t * 0.4);
  // giant question text top
  const s = backOut(seg(t, 0.15, 0.7));
  ctx.save(); ctx.translate(W / 2, 96); ctx.scale(s, s); ctx.rotate(-0.02);
  text('DROP a PENNY', 0, -22, 62); text('off a skyscraper?', 0, 44, 58, '#ffd66e');
  ctx.restore();
  if (t > 1.2) { ctx.save(); ctx.globalAlpha = clamp(seg(t, 1.2, 1.7), 0, 1); text('💥 ?', 600, 430, 54, '#ffdf6b'); ctx.restore(); }
}
function shot2(t) { // MYTH: bullet ghost — red dashed trajectory, thought bubble
  sky('#274b78', '#3f6ea8', '#7fb2e8');
  building(258, 180, 204, 1100, 9);
  figure(360, 300, .8, 'wait', 'wow', 6);
  // thought bubble
  ctx.save(); ctx.globalAlpha = clamp(seg(t, .4, 1.1), 0, 1);
  hCircle(360, 470, 105, { fill: 'rgba(255,255,255,.95)', seed: 3 });
  hCircle(292, 545, 18, { fill: '#fff', seed: 4 }); hCircle(276, 578, 10, { fill: '#fff', seed: 5 });
  // bullet streak in bubble
  const u = seg(t, 1.2, 3.2);
  ctx.strokeStyle = '#e8412c'; ctx.lineWidth = 7; ctx.setLineDash([16, 12]);
  ctx.beginPath(); ctx.moveTo(290, 520); ctx.lineTo(lerp(290, 430, u), lerp(520, 455, u)); ctx.stroke(); ctx.setLineDash([]);
  ctx.save(); ctx.translate(lerp(290, 445, u), lerp(520, 450, u)); ctx.rotate(-0.5);
  ctx.fillStyle = '#ffb13c'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#e8412c'; ctx.fillRect(-2, -8, 16, 16); ctx.restore();
  text('KNOCK-OUT', 360, 492, 34, '#e8412c'); text('bullet?', 360, 530, 30, '#1b2634');
  ctx.restore();
}
function shot3(t) { // BUT: split — light flat penny vs heavy bullet
  sky('#1d3a5f', '#2f5b8f', '#6fa8e0');
  // left: penny with feather/air
  hRect(36, 300, 300, 560, { fill: 'rgba(255,214,110,.16)', stroke: '#ffd66e', lw: 5, seed: 2, r: 24 });
  const py = 380 + Math.sin(t * 1.6) * 22, px = 186 + Math.sin(t * 0.9) * 26;
  ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(t * 1.4) * .5);
  hCircle(0, 0, 62, { fill: '#f2b63c', seed: 3 }); text('1¢', 0, 4, 52, '#8a5c07'); ctx.restore();
  // air swirls
  ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 6;
  for (let i = 0; i < 3; i++) { const yy = 520 + i * 90 + Math.sin(t * 3 + i) * 10; ctx.beginPath(); ctx.arc(186, yy, 70 - i * 12, t * 2 + i, t * 2 + i + 3.6); ctx.stroke(); }
  text('LIGHT + FLAT', 186, 895, 42, '#ffd66e'); text('catches the air', 186, 945, 34);
  // right: bullet heavy
  hRect(384, 300, 300, 560, { fill: 'rgba(232,65,44,.14)', stroke: '#ff7a5c', lw: 5, seed: 3, r: 24 });
  ctx.save(); ctx.translate(534, 430); ctx.rotate(0.6);
  ctx.fillStyle = '#ffb13c'; ctx.beginPath(); ctx.ellipse(0, 0, 95, 38, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8412c'; ctx.fillRect(-14, -30, 54, 60);
  ctx.strokeStyle = '#1b2634'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(0, 0, 95, 38, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  text('HEAVY', 534, 620, 52, '#ff9a7a'); text('a bullet is dense', 534, 895, 36); text('+ solid metal', 534, 945, 36);
  // BUT banner
  const s = backOut(seg(t, 0.1, 0.55));
  ctx.save(); ctx.translate(360, 200); ctx.rotate(-0.06); ctx.scale(s, s);
  hRect(-130, -52, 260, 104, { fill: '#e8412c', stroke: '#fff', lw: 6, seed: 1, r: 18 });
  text('BUT…', 0, 4, 72); ctx.restore();
}
function shot4(t) { // fall: building height ruler, penny fluttering down (slow-mo)
  sky('#2f6fc0', '#79b4ec', '#cfe9fd');
  building(70, 160, 150, 1040, 7); building(505, 160, 150, 1040, 8);
  // height ruler right edge
  hLine(668, 170, 668, 1120, { width: 5, seed: 1 });
  for (let i = 0; i <= 10; i++) { const y = lerp(170, 1120, i / 10); hLine(652, y, 668, y, { width: 4, seed: i }); if (i % 2 === 0) text(`${100 - i * 10}m`, 620, y, 20); }
  text('100 m', 600, 150, 26, '#ffd66e');
  // cloud bands passing = falling sense
  for (let i = 0; i < 4; i++) {
    const yy = ((i * 340 + t * 190) % 1400) - 120;
    puff(150 + (i % 2) * 380, yy, 42, .8, 20 + i);
  }
  // penny descends slowly, fluttering/spinning
  const u = easeInOut(seg(t, 0.2, 5.2));
  const y = lerp(250, 990, u);
  const x = 360 + Math.sin(t * 2.4) * 68;
  penny(x, y, 52, t * 2.2);
  // wind lines
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 5;
  for (let i = 0; i < 4; i++) { const wy = y - 90 + i * 36 + Math.sin(t * 5 + i) * 8; ctx.beginPath(); ctx.moveTo(x - 130, wy); ctx.quadraticCurveTo(x, wy - 22, x + 130, wy); ctx.stroke(); }
  text('terminal velocity', 360, 1080, 40, '#ffd66e');
}
function shot5(t) { // terminal velocity proof: gauge / speed cap
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#17365c'); g.addColorStop(1, '#2d5a8f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // giant gauge
  ctx.save(); ctx.translate(360, 560);
  ctx.beginPath(); ctx.arc(0, 0, 230, Math.PI * 0.75, Math.PI * 2.25); ctx.strokeStyle = '#8fb8dd'; ctx.lineWidth = 26; ctx.stroke();
  const u = clamp(seg(t, .3, 2.6), 0, 1); // needle rises then CAPS
  const capped = u >= 0.999;
  const a = Math.PI * 0.75 + u * Math.PI * 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 230, Math.PI * 0.75, a); ctx.strokeStyle = capped ? '#ffd66e' : '#7ee2a8'; ctx.lineWidth = 26; ctx.stroke();
  hCircle(0, 0, 34, { fill: '#fff', seed: 2 });
  ctx.rotate(a); hLine(0, 0, 200, 0, { width: 12, color: '#e8412c', seed: 1 }); ctx.restore();
  text('9 m/s', 360, 520, 44, '#ffd66e'); text('≈ 32 km/h', 360, 578, 40);
  if (t > 2.2) { const s = backOut(seg(t, 2.2, 2.8)); ctx.save(); ctx.translate(360, 330); ctx.scale(s, s); hRect(-210, -54, 420, 108, { fill: '#e8412c', stroke: '#fff', lw: 6, seed: 1, r: 20 }); text('IT CAN’T GO FASTER', 0, 4, 52); ctx.restore(); }
  penny(360 + Math.sin(t * 3) * 40, 900 + Math.sin(t * 2) * 16, 46, t * 3);
  text('air drag = gravity', 360, 1010, 38);
}
function shot6(t) { // comparison: cat vs penny (fun scale beat)
  sky('#3a7bd0', '#83b8ee', '#d3ecff');
  // left cat (simple rounded)
  ctx.save(); ctx.translate(180, 640);
  hCircle(0, 0, 88, { fill: '#f5a65b', seed: 3 });
  hCircle(-52, -86, 34, { fill: '#f5a65b', seed: 4 }); hCircle(52, -86, 34, { fill: '#f5a65b', seed: 4 });
  hCircle(-52, -98, 14, { fill: '#ffb3c2', stroke: null, seed: 5 }); hCircle(52, -98, 14, { fill: '#ffb3c2', stroke: null, seed: 5 });
  hCircle(-28, -18, 9, { fill: '#1b2634', stroke: null, seed: 6 }); hCircle(28, -18, 9, { fill: '#1b2634', stroke: null, seed: 6 });
  ctx.strokeStyle = '#1b2634'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 8, 22, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // legs splayed
  hLine(-70, 60, -120, 110, { width: 16, seed: 7 }); hLine(70, 60, 120, 110, { width: 16, seed: 8 });
  ctx.restore();
  text('a cat:', 180, 820, 44); text('~27 m/s', 180, 878, 54, '#ffd66e');
  // vs divider
  text('VS', 360, 640, 56, '#ffdf6b');
  // right penny
  penny(545 + Math.sin(t * 2) * 24, 640 + Math.sin(t * 3) * 18, 82, t * 2.4);
  text('a penny:', 545, 820, 44); text('~9 m/s', 545, 878, 54, '#ffd66e');
  // speed bars
  const bw1 = 240 * seg(t, .4, 1.6), bw2 = 90 * seg(t, .8, 2.0);
  hRect(62, 935, bw1, 34, { fill: '#f5a65b', seed: 1, r: 10 }); hRect(478, 935, bw2, 34, { fill: '#f2b63c', seed: 2, r: 10 });
}
function shot7(t) { // impact: tap on head, red ripple, stars — NOT a crack
  sky('#4a90d9', '#8fc0f2', '#dcefff');
  building(40, 980, 640, 300, 7);
  figure(360, 660 + Math.sin(t * 1.8) * 4, 1.25, 'hit', 'scared', 8);
  // penny falls in slow-mo then TAP + ripple rings
  const fall = easeIn(seg(t, 0.2, 1.9));
  const px = 360 + Math.sin(Math.min(t, 1.9) * 6) * 30, py = lerp(180, 560, fall);
  penny(px, py, 44, t * 4);
  if (t > 1.9) {
    const u = seg(t, 1.9, 2.8);
    ctx.save(); ctx.globalAlpha = 1 - u * 0.4; ctx.strokeStyle = '#e8412c'; ctx.lineWidth = 9;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(360 + Math.sin(t * 30 + i) * 3, 545, 60 + u * 180 + i * 46, 0, Math.PI * 2); ctx.globalAlpha = (1 - u) * (1 - i * 0.22); ctx.stroke(); }
    ctx.restore();
    // impact stars
    if (t > 2.0) { text('✦', 275, 470, 44, '#ffd66e'); text('✦', 445, 480, 38, '#ffd66e'); text('✦', 360, 430, 34, '#ffd66e'); }
    const s = backOut(seg(t, 1.95, 2.5));
    ctx.save(); ctx.translate(360, 300); ctx.scale(s, s); hRect(-180, -52, 360, 104, { fill: '#fff', stroke: '#e8412c', lw: 7, seed: 1, r: 20 }); text('*TAP*', 0, 4, 66, '#e8412c'); ctx.restore();
    text('not a crack!', 360, 945, 46, '#ffd66e');
  } else text('…', 360, 945, 60);
}
function shot8(t) { // payoff: coin lands softly, thumbs up, loop cue
  sky('#2f7fd6', '#6fb1f0', '#bfe0fb');
  puff(140, 220, 44, .9, 31); puff(580, 180, 36, .85, 32);
  // ground
  hRect(0, 1020, W, 260, { fill: '#7ec850', stroke: '#3f7d24', lw: 6, seed: 2, r: 0 });
  figure(240, 760, 1.1, 'ok', 'happy', 9);
  // penny resting on ground with a small bounce-settle
  const bounce = Math.abs(Math.sin(Math.min(t, 1.2) * 6)) * 26 * (1 - seg(t, 0, 1.2));
  penny(500, 975 - bounce, 54, 0.15);
  // radiating "harmless" sparks
  ctx.strokeStyle = '#ffd66e'; ctx.lineWidth = 6;
  for (let i = 0; i < 6; i++) { const a = -0.4 + i * 0.45; hLine(500 + Math.cos(a) * 80, 975 + Math.sin(a) * 60, 500 + Math.cos(a) * 150, 975 + Math.sin(a) * 110, { width: 6, color: '#ffd66e', seed: i }); }
  const s = backOut(seg(t, 0.3, 0.95));
  ctx.save(); ctx.translate(360, 210); ctx.scale(s, s);
  text('HARMLESS.', 0, -30, 78, '#ffd66e'); text('A falling penny is just…', 0, 36, 38);
  ctx.restore();
  if (t > 2.65) { const s2 = backOut(seg(t, 2.65, 3.25)); ctx.save(); ctx.translate(360, 1120); ctx.scale(s2, s2); text('▶ FOLLOW for more what-ifs', 0, 0, 40, '#fff'); ctx.restore(); }
}
// ---------- timeline ----------
function fadeBlack(t) {
  for (const [a, b, c, d] of FADES) {
    if (t >= a && t <= d) {
      const al = t < b ? seg(t, a, b) : t < c ? 1 : 1 - seg(t, c, d);
      ctx.fillStyle = `rgba(0,0,0,${al})`; ctx.fillRect(0, 0, W, H); return true;
    }
  } return false;
}
window.DURATION = DURATION;
window.renderAt = (tRaw) => {
  const t = clamp(tRaw, 0, DURATION - 0.001);
  currentT = t;
  ctx.clearRect(0, 0, W, H);
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const sh = SHOTS[idx];
  sh.draw(t - sh.start);
  drawCaption(t);
  fadeBlack(t);
  // safe-area guides only in preview (?guides=1), never in render
  if (new URLSearchParams(location.search).has('guides')) {
    ctx.strokeStyle = 'rgba(255,0,90,.7)'; ctx.lineWidth = 3; ctx.setLineDash([12, 10]);
    ctx.strokeRect(48, 190, W - 96, H - 190 - 210); ctx.setLineDash([]);
    text('SAFE 48px · top190 · bottom210', W / 2, 209, 22, '#ff2e7a');
  }
};
window.ready = false;
fontsReady().then(() => { window.ready = true; window.renderAt(currentT); });

// live preview loop (not used by renderer; pure function of t via renderAt)
if (!new URLSearchParams(location.search).has('render')) {
  const params = new URLSearchParams(location.search);
  let start = performance.now();
  let offset = params.has('t') ? parseFloat(params.get('t')) || 0 : 0;
  let playing = true;
  const loop = (now) => {
    const elapsed = playing ? (now - start) / 1000 + offset : offset;
    window.renderAt(elapsed % DURATION);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  addEventListener('click', () => { playing = !playing; offset = (playing ? performance.now() : performance.now()) - start + offset; start = performance.now(); });
}
const q = new URLSearchParams(location.search);
if (q.has('t')) window.renderAt(parseFloat(q.get('t')) || 0);
