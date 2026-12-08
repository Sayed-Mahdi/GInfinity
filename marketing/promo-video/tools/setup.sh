#!/usr/bin/env bash
# One-time setup of every free tool the video kit uses (WSL / Ubuntu). Safe to run again.
#   bash tools/setup.sh            # everything except WhisperX
#   bash tools/setup.sh --whisperx # also WhisperX for exact word-timed captions (~3 GB model download on first use)
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1/5 System packages (ffmpeg, Python venv, libraries Remotion's browser needs)"
ASOUND=libasound2t64; apt-cache show libasound2t64 >/dev/null 2>&1 || ASOUND=libasound2
sudo apt update
sudo apt install -y ffmpeg python3-venv python3-pip curl \
  libnss3 libdbus-1-3 libatk1.0-0 libgbm-dev "$ASOUND" libxrandr2 libxkbcommon-dev libxfixes3 \
  libxcomposite1 libxdamage1 libatk-bridge2.0-0 libpango-1.0-0 libcairo2 libcups2

echo "== 2/5 Node packages (Remotion, transitions, motion blur, noise, paths, captions, Playwright)"
npm install

echo "== 3/5 Browser for screenshot capture (Playwright Chromium)"
npx playwright install chromium

echo "== 4/5 Python tools: Kokoro AI voice + audio synthesis (in ~/ginfinity-video-venv)"
python3 -m venv ~/ginfinity-video-venv
~/ginfinity-video-venv/bin/pip install --upgrade pip
~/ginfinity-video-venv/bin/pip install kokoro-onnx soundfile numpy
mkdir -p ~/kokoro
[ -f ~/kokoro/kokoro-v1.0.int8.onnx ] || curl -L -o ~/kokoro/kokoro-v1.0.int8.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx
[ -f ~/kokoro/voices-v1.0.bin ] || curl -L -o ~/kokoro/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

if [[ "${1:-}" == "--whisperx" ]]; then
  echo "== 5/5 WhisperX (exact word timing for captions)"
  ~/ginfinity-video-venv/bin/pip install whisperx
else
  echo "== 5/5 Skipping WhisperX (run with --whisperx to add it)"
fi

cat <<'EOF'

All set. Next:
  source ~/ginfinity-video-venv/bin/activate
  bash tools/make_all.sh          # voice + music + sound effects for both videos
  npm run studio                  # preview (pick StalkMoneyStory)
  npm run render:story            # 2-minute MP4 → out/stalkmoney-story.mp4
EOF
