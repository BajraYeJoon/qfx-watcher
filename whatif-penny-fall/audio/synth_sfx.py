#!/usr/bin/env python3
"""Code-synthesized SFX + music bed for the penny-fall short.

No samples, no copyrighted audio: every sound is synthesized with numpy into
one WAV (48 kHz stereo) whose length matches script.json `duration`.
The viral-short structure mirrors the soundtrack skill: groove at ~112 BPM
(beat = 0.5357s), cuts land on beats, SFX only at semantic beats
(hook pop / BUT record-scratch / wind whoosh / gauge tick / TAP impact /
payoff chime), and nothing jumps >+3 dB over its neighbors (no startle).

Usage: python3 audio/synth_sfx.py [script.json] [out.wav]
Requires: numpy, soundfile
"""
import json, math, os, sys
import numpy as np
import soundfile as sf

SR = 48000
BPM = 112.0
BEAT = 60.0 / BPM  # 0.5357s

def beat_round(t: float) -> float:
    """Snap a time to the nearest beat so SFX sit on the groove."""
    return round(t / BEAT) * BEAT

TWO_PI = 2 * math.pi
_rng = np.random.default_rng(112)

def env(n, attack=0.005, decay=None):
    x = np.arange(n) / SR
    e = np.ones(n)
    a = max(1, int(attack * SR))
    e[:a] = np.linspace(0, 1, a)
    if decay is not None:
        d = max(1, int(decay * SR))
        if d < n:
            e[a:a + d] *= np.exp(-np.arange(d) / (SR * decay / 3.0))
            e[a + d:] = 0.0
    return e

def add(buf, sig, t0, gain=1.0):
    i0 = int(t0 * SR)
    if i0 >= len(buf):
        return
    n = min(len(sig), len(buf) - i0)
    buf[i0:i0 + n] += sig[:n] * gain

def osc(freq, dur, wave="sine", freq_end=None):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if freq_end is not None:
        f = np.linspace(freq, freq_end, n)
        ph = np.cumsum(f) / SR * TWO_PI
    else:
        ph = freq * t * TWO_PI
    if wave == "sine":
        return np.sin(ph)
    if wave == "square":
        return np.sign(np.sin(ph)) * 0.6
    if wave == "saw":
        return 2 * ((ph / TWO_PI) % 1.0) - 1
    raise ValueError(wave)

def noise(dur, seed=1):
    r = np.random.default_rng(seed)
    return r.standard_normal(int(dur * SR))

def lp(sig, cutoff):
    # simple one-pole lowpass, cutoff in Hz
    a = 1.0 - math.exp(-TWO_PI * cutoff / SR)
    out = np.empty_like(sig)
    acc = 0.0
    for i, x in enumerate(sig):
        acc += a * (x - acc)
        out[i] = acc
    return out

def bp(sig, lo, hi):
    return lp(sig, hi) - lp(sig, lo)

# ---- SFX one-shots (mono) ----
def s_pop():
    s = osc(660, 0.18, "sine", 180) * env(int(0.18 * SR), 0.003, 0.06)
    return s * 0.9

def s_scratch():
    # record-stop: descending saw buzz + noise tick, ~0.45s
    n = int(0.45 * SR)
    s = osc(340, 0.45, "saw", 60) * env(n, 0.002, 0.16) * 0.5
    s += bp(noise(0.45, 3), 800, 6000) * env(n, 0.002, 0.16) * 0.35
    return s

def s_whoosh(dur=1.6, seed=7):
    n = int(dur * SR)
    x = bp(noise(dur, seed), 300, 2500) * env(n, 0.25, dur)
    # swell then release with a smooth window
    w = np.sin(np.pi * np.arange(n) / n) ** 1.5
    return x * w * 0.8

def s_tick():
    n = int(0.06 * SR)
    return bp(noise(0.06, 11), 2000, 9000) * env(n, 0.001, 0.02) * 0.7

def s_tap():
    # soft wooden tap: low thump + short filtered noise click
    n = int(0.22 * SR)
    s = osc(190, 0.22, "sine", 90) * env(n, 0.002, 0.07) * 0.9
    s += bp(noise(0.22, 5), 900, 5000) * env(n, 0.001, 0.03) * 0.5
    return s

def s_chime():
    n = int(0.9 * SR)
    s = np.zeros(n)
    for f, g in ((880, 0.50), (1318.5, 0.28), (1760, 0.16)):
        seg = osc(f, 0.9, "sine") * env(n, 0.004, 0.3) * g
        s += seg
    return s

def s_thud():
    n = int(0.3 * SR)
    return osc(120, 0.3, "sine", 55) * env(n, 0.002, 0.1) * 0.8

# ---- music bed ----
def groove(dur):
    """Two-chord Am groove: soft kick, hats, bass pulse. Tempo 112 BPM."""
    n = int(dur * SR)
    out = np.zeros(n)
    t = 0.0
    bar = 0
    while t < dur:
        # chord roots Am (A2) / F (F2) alternate per bar; G2 on beat 4.5 flavor
        roots = [110.0, 110.0, 87.31, 98.0]
        root = roots[bar % 4]
        for b in range(4):
            bt = t + b * BEAT
            if bt >= dur:
                break
            # kick on 1 & 3
            if b in (0, 2):
                add(out, (osc(130, 0.18, "sine", 55) * env(int(0.18 * SR), 0.002, 0.06)) * 0.55, bt)
            # hat on every offbeat (and soft on-beat)
            add(out, bp(noise(0.05, 20 + bar * 4 + b), 6000, 16000) * env(int(0.05 * SR), 0.001, 0.015) * (0.10 if b % 2 else 0.06), bt + BEAT / 2)
            add(out, bp(noise(0.04, 40 + bar * 4 + b), 6000, 16000) * env(int(0.04 * SR), 0.001, 0.012) * 0.05, bt)
            # bass pulse: root on 1, fifth on 3.5
            add(out, (osc(root, BEAT * 0.9, "sine") * env(int(BEAT * 0.9 * SR), 0.01, BEAT * 0.5)) * 0.22, bt)
            if b == 2:
                add(out, (osc(root * 1.5, BEAT * 0.5, "sine") * env(int(BEAT * 0.5 * SR), 0.01, BEAT * 0.25)) * 0.16, bt + BEAT / 2)
        t += BEAT * 4
        bar += 1
    # gentle fade in/out so edges never click
    fade = int(0.25 * SR)
    out[:fade] *= np.linspace(0, 1, fade)
    out[-fade:] *= np.linspace(1, 0, fade)
    return out

def build(script_path, out_path):
    with open(script_path) as f:
        script = json.load(f)
    dur = float(script.get("duration", 34.0))
    starts = {l["id"]: float(l["start"]) for l in script["lines"]}

    bed = groove(dur) * 0.35  # music sits well under voice (-15 dB rel.)

    # --- semantic SFX on beat-snapped times ---
    events = []  # (time, signal, gain)
    events.append((beat_round(starts.get("hook", 0.15)), s_pop(), 0.55))            # hook pop
    events.append((beat_round(starts.get("but", 8.10)), s_scratch(), 0.55))        # BUT scratch
    events.append((beat_round(starts.get("flutter", 12.60)), s_whoosh(1.8, 7), 0.5))  # fall whoosh
    events.append((beat_round(starts.get("cap", 18.10)), s_tick(), 0.9))            # gauge tick
    events.append((beat_round(starts.get("cap", 18.10)) + BEAT * 4, s_tick(), 0.7))
    events.append((beat_round(starts.get("cat", 22.60)), s_pop(), 0.35))            # cat beat pop
    events.append((beat_round(starts.get("tap", 26.60)), s_whoosh(0.9, 9), 0.45))   # falling whistle-in
    events.append((beat_round(starts.get("tap2", 28.45)), s_tap(), 0.85))           # TAP impact
    events.append((beat_round(starts.get("payoff", 30.60)), s_chime(), 0.5))        # payoff chime
    events.append((beat_round(starts.get("payoff", 30.60)) + BEAT * 2, s_thud(), 0.4))  # coin settles

    mono = bed.copy()
    for t0, sig, g in events:
        add(mono, sig, max(0.0, t0), g)

    # soft safety: peak-normalize to -3 dBFS, never brick-wall
    peak = np.max(np.abs(mono)) or 1.0
    mono = mono / peak * 0.71

    # stereo: music slightly wide, SFX centered — keep bed mono-ish, add tiny decorrelated hat layer already in bed
    stereo = np.column_stack([mono, mono])
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    sf.write(out_path, stereo, SR, subtype="PCM_16")
    print(f"wrote {out_path}  dur={dur:.2f}s  events={len(events)}  peak={peak:.3f}")
    for t0, _, g in events:
        print(f"  @{t0:6.2f}s gain={g}")
    return out_path

if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    script = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, "..", "script.json")
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(here, "sfx.wav")
    build(script, out)
