#!/usr/bin/env python3
"""Pad Kokoro line WAVs with silence so sentence starts match target caption times.
Usage: pad_vo.py <audio_dir> <out.wav> [start1,start2,...]
Reads lines.json (start/dur per line) + line_XX.wav files in audio_dir.
Targets default to the Zach example caption sentence starts (seconds).
"""
import json, os, sys
import numpy as np
import soundfile as sf

audio_dir = sys.argv[1] if len(sys.argv) > 1 else "audio"
out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(audio_dir, "vo_padded.wav")
targets = [0.0, 6.1, 10.7, 18.9, 25.4]
if len(sys.argv) > 3:
    targets = [float(x) for x in sys.argv[3].split(",")]

meta = json.load(open(os.path.join(audio_dir, "lines.json")))
parts = []
cursor = 0.0
for i, m in enumerate(meta):
    wav = os.path.join(audio_dir, f"line_{m['i']:02d}.wav")
    samples, sr = sf.read(wav)
    target = targets[i] if i < len(targets) else None
    if target is not None and target > cursor:
        parts.append(np.zeros(int((target - cursor) * sr), dtype=samples.dtype))
        cursor = target
    parts.append(samples)
    cursor += len(samples) / sr
    print(f"line {i} start={cursor - len(samples)/sr:.2f}s dur={len(samples)/sr:.2f}s")
vo = np.concatenate(parts)
sf.write(out_path, vo, sr)
print(f"wrote {out_path} total {len(vo)/sr:.2f}s")