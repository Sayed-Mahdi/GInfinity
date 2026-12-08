# StalkMoney Voice Mode v0.8.2

This is a **local, turn-by-turn voice conversation**, not a real-time full-duplex speech API. Your normal Financial Intelligence chat and existing G AI endpoint remain in place.

## What's new

- Tap or hold the microphone beside the G chat input to open a dedicated dark/silver voice screen.
- Speak naturally; the page detects when you finish speaking and submits the captured audio to the existing `/api/g/transcribe` endpoint, using local faster-whisper.
- After transcription, G sends the recognized question to the existing `/api/g/chat` endpoint and shows both sides of the conversation in the regular chat history.
- G reads its response aloud using browser speech synthesis and returns to listening automatically. Tap **Interrupt** to stop G speaking and ask something else.
- **Mute** disables the browser audio track. Switching tabs automatically mutes the microphone. **End** stops all local audio tracks and closes the voice overlay.
- Silent/indistinct transcriptions automatically resume listening without raising a prominent error.

## Installation

Requires prior working StalkMoney v0.8.1 installation, with `faster-whisper` and working audio decoding (previously fixed by `pip install "av<19"`). No Python dependencies or database migration are added by this package.

1. Download `ginfinity-voice-mode-v082.zip` in ChatGPT.
2. Open a WSL bash terminal in VS Code. The commands below locate your Windows Downloads folder.

```bash
cd ~/projects/ginfinity
mkdir -p ~/ginfinity-backups/voice-v082
cp web/app/g-ai/page.tsx ~/ginfinity-backups/voice-v082/page.tsx
ZIP=$(find /mnt/c/Users -maxdepth 4 -type f -iname 'ginfinity-voice-mode-v082*.zip' -print -quit 2>/dev/null)
if [ -z "$ZIP" ]; then echo 'Download the v0.8.2 ZIP from ChatGPT first.'; else unzip -o "$ZIP" -d .; fi
```

3. Check TypeScript and frontend:

```bash
cd ~/projects/ginfinity/web
npx tsc --noEmit
```

4. If Next.js is already running, let it recompile. Otherwise run `npm run dev` from `~/projects/ginfinity/web`. Don't start duplicate backend servers on port 8002. Refresh `http://127.0.0.1:3000/g-ai` with Ctrl+Shift+R.
5. Tap/hold the microphone button, allow mic access, speak one short question, wait for G to respond aloud, then ask another. For best results use headphones if G's speech leaks into the mic.

## Troubleshooting

- **Listening but not hearing you:** In Edge/Chrome, verify that the selected input device is the correct microphone and that Windows and the website have microphone permission.
- **'Understanding your words…' for a long time:** Whisper on CPU may be slow; check CPU usage, ensure no model download is in progress, and check Uvicorn logs (remove any tokens/secrets before sharing logs).
- **Speaking audio isn't heard:** Check Windows output device and browser tab sound. Browser speech synthesis voices and quality depend on your installed browser/system voices.
- **Chat answers but conversation isn't instantaneous:** This design performs record → local Whisper → local G AI → browser TTS for each turn, not streaming bi-directional audio. It will still have turn latency; it deliberately prevents the microphone from listening to G's own voice.
- **Rollback:** Restore `~/ginfinity-backups/voice-v082/page.tsx` to `web/app/g-ai/page.tsx`, and remove `web/components/g-voice-mode.tsx` and `web/app/g-ai/voice-mode.css`.

This package changes only:

- `web/app/g-ai/page.tsx`
- `web/components/g-voice-mode.tsx`
- `web/app/g-ai/voice-mode.css`

The database, files under `backend/`, and StalkMoney's existing global CSS are unchanged.
