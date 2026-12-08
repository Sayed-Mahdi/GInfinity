# StalkMoney v0.8.1 — local voice speed fix

Your voice endpoint currently defaults to Whisper Large V3 Turbo **on CPU**. Even though the model is installed, transcription can take a long time.

This small replacement changes the **CPU default** to `small` (a significantly lighter multilingual Whisper model), reduces search beam width, and leaves all receipt/financial/frontend code unchanged. It still accepts optional `GINFINITY_WHISPER_MODEL` and `GINFINITY_WHISPER_DEVICE` environment overrides. With CUDA configured, its default remains `turbo`.

## Install (VS Code WSL)

Copy `ginfinity-voice-fix-v081.zip` into `~/projects/ginfinity`, then run:

```bash
cd ~/projects/ginfinity
unzip -o ginfinity-voice-fix-v081.zip -d .
source .venv/bin/activate
python -m py_compile backend/g_voice.py
```

The first transcription after this update may download the **small** Whisper model (about 500 MB). This model is then cached and runs locally. The existing Turbo weights can remain installed.

**Restart Uvicorn (required).** In the VS Code terminal currently running Uvicorn, press Ctrl+C, and in that terminal run:

```bash
cd ~/projects/ginfinity
source .venv/bin/activate
uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
```

Don't start a second server if port 8002 is already occupied. Refresh `http://127.0.0.1:3000/g-ai`, speak a *short* question, and wait for the transcription to populate the composer. This code does not change the database or stored receipts.

## If still slow

Check whether you explicitly set an override in the root `.env`:

```bash
grep '^GINFINITY_WHISPER_' .env 2>/dev/null
```

If `GINFINITY_WHISPER_MODEL=turbo`, change it to `GINFINITY_WHISPER_MODEL=small` and restart the backend. If accuracy on English speech is preferred over multilingual support, `small.en` can be used. For an NVIDIA GPU and a compatible faster-whisper/CTranslate2 CUDA installation, setting `GINFINITY_WHISPER_DEVICE=cuda` and `GINFINITY_WHISPER_MODEL=turbo` can speed up Turbo, but CUDA compatibility should be tested before switching.

Note: if the app remains in a transcribing state, check the Uvicorn terminal for traceback/errors; do not share secrets, tokens or headers.
