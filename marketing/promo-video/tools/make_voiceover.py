"""Generate the voiceover with Kokoro (free, offline AI voice, Apache-2.0) and matching captions.

Each line starts when its scene starts, so voice and picture stay in sync. Captions are timed by
spreading each line's duration across its words (for exact word timing, run WhisperX instead;
see tools/README.md).

Setup (once):
    python3 -m venv ~/kokoro-venv && source ~/kokoro-venv/bin/activate
    pip install kokoro-onnx soundfile
    mkdir -p ~/kokoro && cd ~/kokoro
    curl -L -O https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx
    curl -L -O https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

Run (from marketing/promo-video):
    python tools/make_voiceover.py ~/kokoro --voice af_heart

Voices to try: af_heart, af_bella, af_nicole (US female); am_michael, am_fenrir (US male);
bf_emma (UK female); bm_george (UK male).
"""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

FPS = 30
TRANSITION = 15
# Same order and lengths as src/timing.ts.
SCENES = [("intro", 120), ("problem", 150), ("overview", 210), ("banking", 210), ("planning", 180),
          ("subscriptions", 165), ("gsuite", 180), ("gai", 180), ("themes", 150), ("phone", 120),
          ("security", 135), ("outro", 165)]

# (scene it starts with, seconds after that scene starts, text). Edit freely.
LINES = [
    ("intro", 0.5, "Meet GInfinity."),
    ("problem", 0.4, "Your money lives in too many places. GInfinity brings it all together."),
    ("overview", 0.6, "Every account, every balance, in one clear dashboard."),
    ("banking", 0.5, "Connect your bank, and transactions arrive on their own. Refunds and transfers, handled correctly."),
    ("planning", 0.5, "Set budgets and goals that keep you on track."),
    ("subscriptions", 0.4, "See every subscription you're paying for."),
    ("gsuite", 0.4, "Receipts, reimbursements and investments, all in one place."),
    ("gai", 0.4, "And just ask G anything about your money."),
    ("themes", 0.5, "Make it yours, on your laptop and your phone."),
    ("security", 0.4, "Private by design. Your data is only yours."),
    ("outro", 0.6, "GInfinity. Join the free beta today."),
]


def scene_starts() -> dict[str, float]:
    starts, frame = {}, 0
    for name, length in SCENES:
        starts[name] = frame / FPS
        frame += length - TRANSITION
    return starts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("model_dir", help="folder with kokoro-v1.0.int8.onnx and voices-v1.0.bin")
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--out", default="public/audio/voiceover.wav")
    ap.add_argument("--captions", default="public/captions.json")
    args = ap.parse_args()

    model = Path(args.model_dir).expanduser()
    kokoro = Kokoro(str(model / "kokoro-v1.0.int8.onnx"), str(model / "voices-v1.0.bin"))
    total = (sum(length for _, length in SCENES) - TRANSITION * (len(SCENES) - 1)) / FPS
    starts = scene_starts()
    sr = 24000
    track = np.zeros(int(total * sr), dtype=np.float32)
    captions = []

    timed = [(starts[scene] + offset, text) for scene, offset, text in LINES]
    for i, (start, text) in enumerate(timed):
        limit = (timed[i + 1][0] if i + 1 < len(timed) else total) - start - 0.15
        speed = args.speed
        audio, sr = kokoro.create(text, voice=args.voice, speed=speed, lang="en-us")
        while len(audio) / sr > limit and speed < 1.35:  # speed up slightly if a line would overlap the next
            speed += 0.05
            audio, sr = kokoro.create(text, voice=args.voice, speed=speed, lang="en-us")
        a = int(start * sr)
        audio = audio[: max(0, min(len(audio), len(track) - a))]
        track[a:a + len(audio)] += audio
        dur = len(audio) / sr
        words = text.split()
        weights = [len(w) + 2 for w in words]
        t = start
        for w, wt in zip(words, weights):
            d = dur * wt / sum(weights)
            captions.append({"text": (" " if captions else "") + w, "startMs": round(t * 1000), "endMs": round((t + d) * 1000),
                             "timestampMs": round((t + d / 2) * 1000), "confidence": None})
            t += d
        print(f"{start:5.1f}s  {dur:4.1f}s  x{speed:.2f}  {text}")

    peak = float(np.max(np.abs(track))) or 1.0
    track = track / peak * 0.89  # normalise to about -1 dBFS
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    sf.write(args.out, track, sr)
    Path(args.captions).write_text(json.dumps(captions, indent=1), encoding="utf-8")
    print(f"wrote {args.out} ({total:.1f}s) and {args.captions} ({len(captions)} words)")


if __name__ == "__main__":
    main()
