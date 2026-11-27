# Optional tools: voiceover, captions, fresh screenshots

All free. None of these are needed to render the video; they add sound and captions.

## 1. Voiceover

**Easiest: record your own voice.** Read `voiceover/script.md` into your phone, save as
`public/audio/voiceover.mp3`, and set `voiceover: "audio/voiceover.mp3"` in `src/config.ts`.

**Or a free AI voice with Piper** (runs on your computer, no account). Check the Piper
README if a command has changed (https://github.com/OHF-Voice/piper1-gpl).

```bash
python3 -m venv ~/piper-venv && source ~/piper-venv/bin/activate && pip install piper-tts
```

```bash
python3 -m piper.download_voices en_US-lessac-medium
```

```bash
python3 -m piper -m en_US-lessac-medium -f public/audio/voiceover.wav -- "Meet GInfinity. Your money lives in too many places..."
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

## 3. Music

Use music you're allowed to use in ads. Free options:
- **YouTube Audio Library** (studio.youtube.com, Audio library): many tracks need no credit.
- **Pixabay Music** (pixabay.com/music): free under the Pixabay content license.

Pick something calm and modern, 100 to 120 BPM ("corporate", "tech", "lo-fi"). Save it as
`public/audio/music.mp3` and set `music: "audio/music.mp3"` in `src/config.ts`. It fades in and
out automatically, and drops lower while the voiceover speaks.

## 4. Fresh screenshots of your own app

The screenshots in `public/shots/` come from a test account ("Alex Morgan"). To use your own:
take screenshots of the same pages in your browser (Windows: Win + Shift + S), with the browser
window about 1600×1000, and save them over the files in `public/shots/` with the **same names**.
Phone shots are 390×844 (use the browser's device toolbar, F12 then Ctrl + Shift + M).
