"""Convert a WhisperX JSON transcript into Remotion captions (public/captions.json).

    python tools/whisperx_to_captions.py out/whisperx/voiceover.json public/captions.json

WhisperX gives word-level timings (segments[].words[] with word/start/end/score). Remotion's
@remotion/captions expects a list of {text, startMs, endMs, timestampMs, confidence}, where each
word after the first starts with a space.
"""
import json
import sys
from pathlib import Path


def main(src: str, dst: str) -> None:
    data = json.loads(Path(src).read_text(encoding="utf-8"))
    captions = []
    last_end = 0.0
    for segment in data.get("segments", []):
        for w in segment.get("words", []):
            word = (w.get("word") or "").strip()
            if not word:
                continue
            # WhisperX can't time some tokens (numbers, symbols): place them right after the previous word.
            start = w.get("start", last_end)
            end = w.get("end", start + 0.25)
            last_end = end
            captions.append({
                "text": (" " if captions else "") + word,
                "startMs": round(start * 1000),
                "endMs": round(end * 1000),
                "timestampMs": round((start + end) / 2 * 1000),
                "confidence": w.get("score"),
            })
    Path(dst).write_text(json.dumps(captions, indent=1), encoding="utf-8")
    print(f"{len(captions)} words -> {dst}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
