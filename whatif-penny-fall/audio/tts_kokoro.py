#!/usr/bin/env python3
"""Kokoro-82M voiceover for the penny-fall short. Free, no API key, CI-friendly.

Reads ../script.json (lines with absolute `start` times). Each line is
synthesized separately so the line starts land exactly on the shot beats;
lines are placed on a silent timeline of the script duration and written as
audio/vo.wav (24 kHz mono) + audio/lines.json (measured start/dur per line).

Env overrides: KOKORO_VOICE (default from script, am_michael),
               KOKORO_SPEED (default from script, 1.12).

Install (CI does this):  pip install "kokoro>=0.9.4" soundfile numpy
                         + system espeak-ng (phonemizer backend)
Local note: needs Python >=3.10,<3.13 and espeak-ng; if unavailable locally,
the GitHub Actions job generates vo.wav instead — never block on local TTS.
"""
import json, os, sys
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

def load_script():
    p = os.path.join(ROOT, "script.json")
    with open(p) as f:
        return json.load(f)

def main():
    script = load_script()
    voice = os.environ.get("KOKORO_VOICE", script.get("voice", "am_michael"))
    speed = float(os.environ.get("KOKORO_SPEED", script.get("speed", 1.12)))
    dur = float(script.get("duration", 34.0))

    from kokoro import KPipeline
    pipe = KPipeline(lang_code=voice[0])  # 'a' -> American English

    sr = 24000  # Kokoro native sample rate
    total = int(dur * sr)
    timeline = np.zeros(total, dtype=np.float32)
    measured = []

    for line in script["lines"]:
        text = line["text"].strip()
        start = float(line["start"])
        chunks = []
        for _, _, audio in pipe(text, voice=voice, speed=speed):
            if audio is not None and len(audio):
                chunks.append(np.asarray(audio, dtype=np.float32))
        if not chunks:
            print(f"WARN empty audio for line {line['id']}: {text!r}", file=sys.stderr)
            measured.append({**line, "measured_dur": 0.0, "overflow": False})
            continue
        seg = np.concatenate(chunks)
        seg_dur = len(seg) / sr
        # gentle peak trim per line (Kokoro can peak hot on plosives)
        peak = np.max(np.abs(seg)) or 1.0
        if peak > 0.95:
            seg = seg / peak * 0.95
        i0 = int(start * sr)
        i1 = min(total, i0 + len(seg))
        if i1 > i0:
            timeline[i0:i1] += seg[: i1 - i0]
        overflow = (start + seg_dur) > dur
        print(f"line {line['id']:8s} start={start:5.2f}s dur={seg_dur:5.2f}s "
              f"ends={start + seg_dur:5.2f}s {'OVERFLOW' if overflow else ''}")
        measured.append({**line, "measured_dur": round(seg_dur, 3), "overflow": overflow})

    out_wav = os.path.join(HERE, "vo.wav")
    sf.write(out_wav, timeline, sr, subtype="PCM_16")
    out_json = os.path.join(HERE, "lines.json")
    with open(out_json, "w") as f:
        json.dump({"duration": dur, "voice": voice, "speed": speed, "lines": measured}, f, indent=2)
    print(f"wrote {out_wav} ({dur:.1f}s @ {sr} Hz) and {out_json}")

if __name__ == "__main__":
    main()
