# What if you dropped a penny off a skyscraper? — silent Short

A **34-second, 9:16, no-voiceover** explainer made entirely in code.
Hand-drawn canvas animation (Zach-D-style format: hook → myth → **BUT** →
build → payoff), captions only. **No Blender, no local rendering** — frames
are rendered on GitHub Actions runners because a low-end laptop shouldn't
have to.

## The video (scenes, no voice)

| Time | Scene |
|---|---|
| 0–4s | Rooftop hook: "DROP a PENNY off a skyscraper?" |
| 4–8s | The myth: thought bubble — "bullet?" |
| 8–12.5s | **BUT…** light + flat catches air vs heavy bullet |
| 12.5–18s | Fluttering fall past a 100 m ruler, wind lines |
| 18–22.5s | Terminal-velocity gauge caps at ~9 m/s |
| 22.5–26.5s | Fun comparison: cat ~27 m/s vs penny ~9 m/s |
| 26.5–30.5s | Slow-mo impact: `*TAP*`, red ripple — not a crack |
| 30.5–34s | Payoff: "HARMLESS." + follow cue |

Captions (white bold, 1–3 words) carry the whole story — readable on mute,
which is how most Shorts/Reels are watched.

## Render on GitHub (you don't render locally)

1. Push this repo (already done — see `Default Project` repo, folder `whatif-penny-fall/`).
2. GitHub → **Actions** → **"Render penny-fall silent Short (GitHub-hosted)"** → **Run workflow**.
3. `mode: stills` first if you want a quick preview (8 PNGs, ~2 min).
   `mode: video` renders the full MP4 (~5–15 min on a free runner).
4. Download the artifact **`penny-fall-1080x1920`** (30-day retention) →
   upload to **YouTube Shorts** and **Facebook Reels**. It's silent by design;
   add trending audio inside each app if you want music.

## Edit something?

Everything is in [`src/main.js`](src/main.js) — pure function of time.
Change `CAPTIONS`, shot timing, colours, or a scene function
(`shot1`…`shot8`), commit, re-run the workflow. Preview locally (cheap):
serve the folder and open `index.html?t=13`. Add `?render=1` is only for the
renderer. `?guides=1` shows the Shorts safe area.

Want a new topic? Copy a shot function, swap the props/captions — the
renderer, workflow, and 1080×1920 export stay the same.

## Why not Blender / Remotion locally?

Blender (even Cycles CPU) is the heavy tier: minutes per frame on a low-end
machine. This pipeline draws 1020 frames (34s × 30fps) as 2D canvas on
GitHub's runners in minutes, with deterministic output you can diff in git.
If you later want true 3D Zach-D episodes, use `whatif_armor/` (Three.js,
same GitHub-Actions pattern) — and still render it in the cloud.

## Local (optional, stills only on low-end)

```bash
npm ci && npx playwright install chromium
node render.mjs stills 0.5,9,28 stills_out   # a few PNGs, no full video
```
