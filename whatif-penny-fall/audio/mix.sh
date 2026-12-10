#!/usr/bin/env bash
# Mix voiceover + synthesized SFX/music bed under the rendered video.
#   bash audio/mix.sh <silent.mp4> <out.mp4> [vo.wav] [sfx.wav]
# Defaults: silent = penny_fall_silent.mp4 next to this script's project root.
# Voice is loud, bed is ducked ~-14 dB under it, final loudnorm to -14 LUFS
# (YouTube Shorts / Reels delivery level). SFX/music never startle: the mix
# uses gentle compression + limiting rather than hard peaks.
set -euo pipefail
cd "$(dirname "$0")/.."

VIDEO_IN="${1:-penny_fall_silent.mp4}"
VIDEO_OUT="${2:-penny_fall_voiced.mp4}"
VO="${3:-audio/vo.wav}"
SFX="${4:-audio/sfx.wav}"

for f in "$VIDEO_IN" "$VO" "$SFX"; do
  [ -f "$f" ] || { echo "missing: $f" >&2; exit 1; }
done

ffmpeg -y -v error \
  -i "$VIDEO_IN" -i "$VO" -i "$SFX" \
  -filter_complex "[1:a]aresample=48000,highpass=f=70,acompressor=threshold=-18dB:ratio=3:attack=5:release=120,asplit=2[vo][sc]; \
[2:a]aresample=48000,volume=0.55[sfx]; \
[sc][sfx]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=250[ducked]; \
[vo][ducked]amix=inputs=2:duration=longest:dropout_transition=0, loudnorm=I=-14:TP=-1.5:LRA=8[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart \
  "$VIDEO_OUT"

echo "wrote $VIDEO_OUT"
ffprobe -v error -show_entries format=duration -of csv=p=0 "$VIDEO_OUT"
