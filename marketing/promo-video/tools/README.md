# Optional tools: voiceover, captions, fresh screenshots

All free. None of these are needed to render the video; they add sound and captions.

## 1. Voiceover

**Already included:** `public/audio/voiceover.wav`, read by the free **Kokoro** AI voice
("af_heart"), with captions in `public/captions.json`. To turn it off, set `voiceover: null`
and `captions: null` in `src/config.ts`.

**Change the words or the voice** with `tools/make_voiceover.py`. Kokoro is free, runs offline,
and its Apache-2.0 licence allows commercial use. Set it up once (about 120 MB):

```bash
python3 -m venv ~/kokoro-venv && source ~/kokoro-venv/bin/activate && pip install kokoro-onnx soundfile
```

```bash
mkdir -p ~/kokoro && curl -L -o ~/kokoro/kokoro-v1.0.int8.onnx https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.int8.onnx && curl -L -o ~/kokoro/voices-v1.0.bin https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
```

Edit the `LINES` list at the top of `tools/make_voiceover.py`, then run it from this folder. It
rewrites both the voice and the captions:

```bash
source ~/kokoro-venv/bin/activate && python tools/make_voiceover.py ~/kokoro --voice af_heart
```

Other voices to try: `am_michael` or `am_fenrir` (US male), `af_bella` or `af_nicole`
(US female), `bm_george` (UK male), `bf_emma` (UK female).

**Your own voice:** read `voiceover/script.md` into your phone, save it as
`public/audio/voiceover.mp3`, and set `voiceover: "audio/voiceover.mp3"` in `src/config.ts`. For
captions, use WhisperX (section 2).

**Or the Piper AI voice** (runs on your computer, no account). Check the Piper
README if a command has changed (https://github.com/OHF-Voice/piper1-gpl).

```bash
python3 -m venv ~/piper-venv && source ~/piper-venv/bin/activate && pip install piper-tts
```

```bash
python3 -m piper.download_voices en_US-lessac-medium
```

```bash
python3 -m piper -m en_US-lessac-medium -f public/audio/voiceover.wav -- "Meet StalkMoney. Your money lives in too many places..."
```

Remotion plays `.wav` too: set `voiceover: "audio/voiceover.wav"`.

## 2. Captions with WhisperX (word-by-word highlight)

WhisperX listens to your voiceover and writes the exact time of every word. Install it once,
in its own Python environment. It needs `ffmpeg`, and the first run downloads the speech model
(about 3 GB):

```bash
sudo apt install -y ffmpeg
```

```bash
python3 -m venv ~/whisperx-venv && source ~/whisperx-venv/bin/activate && pip install whisperx
```

Transcribe your voiceover. `int8` makes it run on a normal CPU; a few minutes for 60 seconds:

```bash
whisperx public/audio/voiceover.mp3 --model large-v3 --language en --compute_type int8 --output_format json --output_dir out/whisperx
```

Convert it to Remotion's caption format:

```bash
python3 tools/whisperx_to_captions.py out/whisperx/voiceover.json public/captions.json
```

Then set `captions: "captions.json"` in `src/config.ts`. Open the studio (`npm run studio`)
and check them. Fix any misheard word directly in `public/captions.json`.

## 3. Music and sound effects

**Already included:** `public/audio/music.mp3` and `public/audio/sfx/*.mp3`. They're original,
composed in code by `tools/make_sound.py` (no samples), so you own them and can use them anywhere.
The music follows the scenes: a soft intro, the beat starts with the dashboard, it pulls back while
G answers, then rises into a final hit on the call to action. It also dips automatically while the
voice speaks.
- **Volumes:** `musicVolume`, `duckTo`, `voiceVolume` and `sfxVolume` in `src/config.ts`.
- **When each effect plays:** `src/sfx.ts`.
- **Regenerate** after editing chords or tempo in `tools/make_sound.py` (needs numpy, soundfile and ffmpeg):

```bash
python tools/make_sound.py
```

**Prefer a real track?** Download one instead:

Use music you're allowed to use in ads. Free options:
- **YouTube Audio Library** (studio.youtube.com, Audio library): many tracks need no credit.
- **Pixabay Music** (pixabay.com/music): free under the Pixabay content license.

Pick something calm and modern, 100 to 120 BPM ("corporate", "tech", "lo-fi"), and save it over
`public/audio/music.mp3`. It fades in and out automatically and dips under the voice.

## 4. Fresh screenshots of your own app

The screenshots in `public/shots/` come from a test account ("Alex Morgan"). To use your own:
take screenshots of the same pages in your browser (Windows: Win + Shift + S), with the browser
window about 1600×1000, and save them over the files in `public/shots/` with the **same names**.
Phone shots are 390×844 (use the browser's device toolbar, F12 then Ctrl + Shift + M).
