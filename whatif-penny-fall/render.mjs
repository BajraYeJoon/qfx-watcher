// Usage:
//   node render.mjs stills 0.5,4.5,9,13,20,24,28,32 out_stills   -> PNG stills (720x1280)
//   node render.mjs video out.mp4 [fps]                          -> frames piped to ffmpeg (silent; VO+SFX muxed later by audio/mix.sh)
//   node render.mjs frames out_frames [fps]                      -> individual PNGs frame_0001.png... (for inspection / Blender-free pipeline)
// Env: GL=swiftshader on CI runners without GPU (software WebGL not needed for 2D canvas, kept for parity)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(d);
  });
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:${port}/index.html?render=1`);
await page.waitForFunction(() => window.renderAt && window.ready, null, { timeout: 120000 });
const shot = () => page.screenshot({ clip: { x: 0, y: 0, width: 720, height: 1280 }, type: 'png' });
const [mode, a, b, c] = process.argv.slice(2);
try {
  if (mode === 'stills') {
    fs.mkdirSync(b, { recursive: true });
    for (const t of a.split(',').map(Number)) {
      const t0 = Date.now();
      await page.evaluate(tt => window.renderAt(tt), t);
      fs.writeFileSync(path.join(b, `t_${t.toFixed(2)}.png`), await shot());
      console.log('still', t, Date.now() - t0, 'ms');
    }
  } else if (mode === 'frames') {
    const fps = Number(c || 30); const dur = await page.evaluate(() => window.DURATION);
    fs.mkdirSync(a, { recursive: true });
    const total = Math.floor(dur * fps);
    const T0 = Date.now();
    for (let n = 0; n < total; n++) {
      await page.evaluate(tt => window.renderAt(tt), n / fps);
      fs.writeFileSync(path.join(a, `frame_${String(n + 1).padStart(4, '0')}.png`), await shot());
      if (n % 90 === 0) console.log(`frame ${n}/${total}`);
    }
    console.log(`frames done ${total} in ${((Date.now() - T0) / 1000).toFixed(1)}s`);
  } else {
    const fps = Number(b || 30), dur = await page.evaluate(() => window.DURATION);
    const n1 = Math.floor(dur * fps);
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', a], { stdio: ['pipe', 'inherit', 'inherit'] });
    // Fail clearly if ffmpeg is missing (e.g. a bare CI runner) instead of
    // an unhandled 'error' event / ENOENT stack trace.
    let ffError = null;
    ff.on('error', (e) => { ffError = e; });
    ff.stdin.on('error', () => {}); // ignore EPIPE if ffmpeg died; ffError/close code reports it
    const ffDone = new Promise((resolve) => ff.on('close', (code) => resolve(code)));
    const T0 = Date.now();
    for (let n = 0; n < n1; n++) {
      await page.evaluate(tt => window.renderAt(tt), n / fps);
      const buf = await shot();
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if (n % 90 === 0) console.log(`frame ${n}/${n1} ${((Date.now() - T0) / (n + 1)).toFixed(0)} ms/frame`);
    }
    ff.stdin.end();
    const ffCode = await ffDone;
    if (ffError) {
      console.error(`ffmpeg failed to start: ${ffError.message}`);
      console.error('Install it first: sudo apt-get install -y ffmpeg  (the GitHub Actions workflow now does this).');
      process.exitCode = 1;
    } else if (ffCode !== 0) {
      console.error(`ffmpeg exited with code ${ffCode}`);
      process.exitCode = 1;
    } else {
      console.log(`video done ${a} (${n1} frames @ ${fps}fps)`);
    }
  }
} finally {
  await browser.close(); server.close();
}
