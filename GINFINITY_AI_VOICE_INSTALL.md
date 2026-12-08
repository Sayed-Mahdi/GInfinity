# StalkMoney — AI Vision & Voice Update v0.8

**This is a replacement-file package for your existing StalkMoney project.** It was prepared from the 13 source files you uploaded. It does not contain `.env`, database data, tokens, model weights, or private receipts. It does not require a database migration (your existing Alembic revision `20261020_0007` remains current).

## What's included

- **Vision-based receipt scan:** GLM-OCR transcribes the image; Qwen3.5 9B attempts structured receipt fields from the original image, when those models are installed locally. Original Tesseract OCR remains a fallback. Images and PDF first pages are handled; scanned PDFs need `poppler-utils`.
- **Cleaner product extraction:** avoid saving subtotal/tax/tender/payment rows as items. Display recognition warnings and keep review editable.
- **Correct saved items:** edit product names/prices inside a previously saved receipt, so G can answer with corrected names.
- **Recover legacy receipt files:** reattach the **identical original file** to a receipt saved before image retention was enabled; SHA-256 must match. There is no way to recover a discarded file without a matching copy.
- **Voice input:** a mic control in G AI records up to 20 seconds. An authenticated `/api/g/transcribe` endpoint transcribes locally with faster-whisper; text appears in the composer for you to approve and send. Audio is temporary and never saved as part of StalkMoney.
- **Spoken answers:** Listen/Stop button uses your **browser/operating system's speech synthesis**, not Kokoro. Depending on browser and selected voice, synthesis might use an online voice; it is *not guaranteed offline*. Local Whisper transcription remains local after initial model download.
- **Better chat model:** defaults to Qwen3.5 9B (install below). Exact financial calculations remain generated from your database.

## Install safely (WSL Ubuntu / VS Code)

1. Your last confirmed source commit was `cce6bbb` and tag `ginfinity-smart-receipts-v2-20261020`. Check that the source has not changed since you uploaded the ZIP:

   ```bash
   cd ~/projects/ginfinity
   git status --short
   ```

   If that prints unexpected modifications, save/check them before replacing files.

2. Put this ZIP in the `ginfinity` project folder using File Explorer (`explorer.exe .`). Then in the **VS Code WSL terminal**, run:

   ```bash
   cd ~/projects/ginfinity
   unzip -o ginfinity-ai-voice-v08.zip -d .
   ```

   This overwrites **only the files listed in the ZIP**; there are no `.env` files or migrations in it. To undo code changes after testing, restore from your Git checkpoint rather than deleting the database.

3. Install the two local Ollama vision models and G chat model:

   ```bash
   ollama pull glm-ocr
   ollama pull qwen3.5:9b
   ```

   If 9B runs too slowly or you want to preserve your former chat model, set `GINFINITY_OLLAMA_MODEL=qwen3:4b` in the root `.env` and restart Uvicorn. Receipt image recognition still uses Qwen3.5 9B until configured otherwise.

4. Install the optional **local speech recognition** dependency in the current Python environment:

   ```bash
   cd ~/projects/ginfinity
   source .venv/bin/activate
   pip install faster-whisper
   ```

   At your **first** transcription, faster-whisper downloads its `turbo` model from Hugging Face and caches it. It does **not** send your audio to Hugging Face; speech inference occurs locally. The default uses CPU for maximum WSL compatibility; turbo can be slow on CPU. For a smaller model, set `GINFINITY_WHISPER_MODEL=small` in root `.env`. To try NVIDIA CUDA instead, set `GINFINITY_WHISPER_DEVICE=cuda` (requires compatible CUDA/cuDNN libraries for CTranslate2). Restart backend after changing environment variables.

5. Test without modifying your database:

   ```bash
   cd ~/projects/ginfinity
   python scripts/smoke_ai_voice_v08.py
   python -m py_compile backend/receipts_api.py backend/receipt_vision.py backend/g_ai.py backend/g_voice.py
   cd web && npx tsc --noEmit
   ```

6. Ensure Docker/Postgres is healthy, then start the backend and frontend if they are not already running:

   ```bash
   cd ~/projects/ginfinity
   docker compose up -d postgres
   source .venv/bin/activate
   uvicorn backend.postgres_app:app --reload --host 127.0.0.1 --port 8002
   ```

   In a **second** VS Code WSL terminal:

   ```bash
   cd ~/projects/ginfinity/web
   npm run dev
   ```

   If port 8002 or 3000 is already in use, don't start a second process; refresh the browser.

7. Test at `http://127.0.0.1:3000/g-suite/receipts` and `http://127.0.0.1:3000/g-ai`. **Choose Receipt only** for your first test (so it doesn't add duplicate expenses). Verify the date, amount, merchandise, and saved image before saving. For old records, correcting products doesn't change the already-recorded transaction amount.

## Optional model configuration (in root `.env`)

```dotenv
GINFINITY_OLLAMA_MODEL=qwen3.5:9b
GINFINITY_RECEIPT_OCR_MODEL=glm-ocr
GINFINITY_RECEIPT_VISION_MODEL=qwen3.5:9b
GINFINITY_WHISPER_MODEL=turbo
GINFINITY_WHISPER_DEVICE=cpu
```

No passwords or API keys are needed for Ollama loopback. Only localhost Ollama is accepted by the existing G AI URL safety validator. Keep your `.env` out of Git.

## Limitations & privacy

- Receipt OCR, even with a powerful model, **is not infallible**—especially on a blurry/low-resolution bill. Suggestions require human review; unsupported guesses are not guaranteed to disappear.
- First-time model downloads require internet and enough disk space. Subsequent inference is local. The vision model and chat model might require several GB of GPU/RAM each.
- New receipts still retain their original images in local PostgreSQL, as your preexisting v2 implementation does. Voice recordings are not retained.
- The microphone needs browser permission and a secure context (`localhost` / `127.0.0.1` works). Spoken answer playback depends on your system's available voices.
- **Full integration and model inference cannot be tested from this ZIP alone**, because your local Docker, Clerk account, Ollama weights, and browser are not included. Syntax and pure parser tests were run while packaging.
- Do **not** use this local prototype for public internet deployment without an independent security/privacy review.

## Changed project files

- `backend/receipt_items.py`
- `backend/receipt_vision.py` (new)
- `backend/receipts_api.py`
- `backend/g_ai.py`
- `backend/g_voice.py` (new)
- `backend/postgres_app.py`
- `web/app/g-ai/page.tsx`
- `web/app/g-suite/receipts/page.tsx`
- `web/app/globals.css`
- `web/lib/api.ts`
- `scripts/smoke_ai_voice_v08.py` (new)
