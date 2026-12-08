# StalkMoney receipt AI hotfix — compatible with G Split v0.9.3

This **scanner-only hotfix** updates `backend/receipt_vision.py`, which is shared by G Split's receipt preview and personal Smart Receipts. It does not alter the G Suite UI, expense editor, voice mode, database tables, or existing data.

## Why this helps

- Sets **`think: false` as a top-level `/api/chat` parameter**. Qwen3.5 models may otherwise spend their generation budget on `message.thinking`, leaving `message.content` empty.
- Requests a **JSON schema** for vision-based receipt extraction; falls back to JSON mode if an older Ollama rejects the schema.
- If image-based Qwen extraction returns no JSON, tries a **text-only extraction from GLM-OCR transcription**.
- Keeps uncertain product names empty rather than inventing them. Every value needs user review.

## Installation

From WSL Bash, in the StalkMoney project root:

```bash
ZIP=$(find /mnt/c/Users/sayed/Downloads -maxdepth 1 -type f -iname 'ginfinity-receipt-ai-hotfix-v093*.zip' -print -quit)
[ -n "$ZIP" ] && unzip -o "$ZIP" -d .

source .venv/bin/activate
python scripts/test_receipt_vision_fix.py
python -m py_compile backend/receipt_vision.py
```

No database migration is needed. With `uvicorn --reload`, the backend should reload automatically; otherwise restart it **once**, making sure port 8002 isn't already occupied.

Then visit G Suite → Split Bills → Add Expense → Upload Receipt and try the same photo again. The OCR/vision extraction can still fail for blurry images; check merchant, date, tax, total and item lines against the original before saving.

For local troubleshooting only, confirm Ollama responds at `http://127.0.0.1:11434` and `ollama list` includes `glm-ocr` and `qwen3.5:9b`. No cloud services or additional model downloads are required.
