#!/usr/bin/env bash
# Generate all audio for both videos: voices (Kokoro), captions, music and sound effects.
# Run after tools/setup.sh, from marketing/promo-video, with the venv active:
#   source ~/ginfinity-video-venv/bin/activate && bash tools/make_all.sh
# Change the story voice: edit "voice" in voiceover/story.json (af_heart, am_michael, bf_emma, bm_george…)
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python3}

echo "== Story voiceover + captions (2:00)"
$PY tools/make_voiceover.py ~/kokoro --plan voiceover/story.json
echo "== Promo voiceover + captions (0:60)"
$PY tools/make_voiceover.py ~/kokoro
echo "== Music (both) + sound effects"
$PY tools/make_sound.py --story
echo
echo "Done. Preview with: npm run studio"
