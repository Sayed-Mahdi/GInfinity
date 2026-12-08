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
    python tools/make_voiceover.py ~/kokoro --voice af_heart                     # 60-second promo
    python tools/make_voiceover.py ~/kokoro --plan voiceover/story.json         # 2-minute story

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
    ("intro", 0.5, "Meet StalkMoney."),
    ("problem", 0.4, "Your money lives in too many places. StalkMoney brings it all together."),
    ("overview", 0.6, "Every account, every balance, in one clear dashboard."),
    ("banking", 0.5, "Connect your bank, and transactions arrive on their own. Refunds and transfers, handled correctly."),
    ("planning", 0.5, "Set budgets and goals that keep you on track."),
    ("subscriptions", 0.4, "See every subscription you're paying for."),
    ("gsuite", 0.4, "Receipts, reimbursements and investments, all in one place."),
    ("gai", 0.4, "And just ask G anything about your money."),
    ("themes", 0.5, "Make it yours, on your laptop and your phone."),
    ("security", 0.4, "Private by design. Your data is only yours."),
    ("outro", 0.6, "StalkMoney. Join the free beta today."),
]


def scene_starts(scenes, transition) -> dict[str, float]:
    starts, frame = {}, 0
    for name, length in scenes:
        starts[name] = frame / FPS
        frame += length - transition
    return starts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("model_dir", help="folder with kokoro-v1.0.int8.onnx and voices-v1.0.bin")
    ap.add_argument("--plan", help="JSON plan with scenes/lines/out paths (e.g. voiceover/story.json)")
    ap.add_argument("--voice", default=None)
    ap.add_argument("--speed", type=float, default=None)
    ap.add_argument("--out", default=None)
    ap.add_argument("--captions", default=None)
    args = ap.parse_args()

    scenes, transition, lines = SCENES, TRANSITION, LINES
    out, caps, seg_path, voice, speed0 = "public/audio/voiceover.wav", "public/captions.json", "src/voiceSegments.ts", "af_heart", 1.0
    if args.plan:
        plan = json.loads(Path(args.plan).read_text(encoding="utf-8"))
        scenes = [tuple(s) for s in plan["scenes"]]
        transition, lines = plan["transition"], [tuple(l) for l in plan["lines"]]
        out, caps, seg_path = plan["out"], plan["captions"], plan["segments"]
        voice, speed0 = plan.get("voice", voice), plan.get("speed", speed0)
    out, caps = args.out or out, args.captions or caps
    voice, speed0 = args.voice or voice, args.speed or speed0

    model = Path(args.model_dir).expanduser()
    kokoro = Kokoro(str(model / "kokoro-v1.0.int8.onnx"), str(model / "voices-v1.0.bin"))
    total = (sum(length for _, length in scenes) - transition * (len(scenes) - 1)) / FPS
    starts = scene_starts(scenes, transition)
    sr = 24000
    track = np.zeros(int(total * sr), dtype=np.float32)
    captions = []
    segments = []

    timed = [(starts[scene] + offset, text) for scene, offset, text in lines]
    for i, (start, text) in enumerate(timed):
        limit = (timed[i + 1][0] if i + 1 < len(timed) else total) - start - 0.15
        speed = speed0
        audio, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
        while len(audio) / sr > limit and speed < 1.35:  # speed up slightly if a line would overlap the next
            speed += 0.05
            audio, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
        a = int(start * sr)
        audio = audio[: max(0, min(len(audio), len(track) - a))]
        track[a:a + len(audio)] += audio
        dur = len(audio) / sr
        segments.append((round(start, 2), round(start + dur, 2)))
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
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    sf.write(out, track, sr)
    Path(caps).write_text(json.dumps(captions, indent=1), encoding="utf-8")
    Path(seg_path).write_text(
        "// Generated by tools/make_voiceover.py: when the voice is speaking (seconds). Used to duck the music.\n"
        f"export const VOICE_SEGMENTS: [number, number][] = {json.dumps(segments)};\n", encoding="utf-8")
    print(f"wrote {out} ({total:.1f}s) and {caps} ({len(captions)} words)")


if __name__ == "__main__":
    main()
