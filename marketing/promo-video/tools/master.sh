#!/usr/bin/env bash
# Final audio mastering for social platforms: loudness-normalise to -14 LUFS (YouTube, Instagram,
# TikTok, LinkedIn all target about this), true peak -1 dB. The picture is copied untouched.
#
#   bash tools/master.sh out/stalkmoney-story.mp4      → out/stalkmoney-story-master.mp4
set -euo pipefail
IN="${1:?usage: tools/master.sh <video.mp4>}"
OUT="${IN%.*}-master.mp4"
command -v ffmpeg >/dev/null || { echo "Install ffmpeg first: sudo apt install -y ffmpeg"; exit 1; }

echo "Measuring loudness…"
STATS=$(ffmpeg -hide_banner -i "$IN" -af loudnorm=I=-14:TP=-1:LRA=11:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$STATS" | grep "\"$1\"" | sed -E 's/.*: "?([^",]*)"?,?/\1/'; }

echo "Mastering to -14 LUFS…"
ffmpeg -hide_banner -y -i "$IN" -c:v copy -af "loudnorm=I=-14:TP=-1:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true" \
  -c:a aac -b:a 320k -ar 48000 "$OUT"
echo "Done: $OUT"
