"""Private local speech transcription for G AI; user audio is not persisted.

Requires optional `faster-whisper`, installed separately. On first use the model
may be downloaded from Hugging Face; inference runs locally thereafter.
"""
from __future__ import annotations

import asyncio
from functools import lru_cache
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import APIRouter, File, HTTPException, UploadFile
from typing import Annotated

from backend.auth import CurrentUser

router = APIRouter(prefix='/api/g', tags=['G AI voice'])
MAX_AUDIO_BYTES = 8 * 1024 * 1024
ALLOWED_AUDIO = {
    'audio/webm': '.webm', 'audio/ogg': '.ogg', 'audio/mp4': '.m4a',
    'audio/mpeg': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav',
}


@lru_cache(maxsize=1)
def _whisper():
    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        raise RuntimeError('Local speech model not installed. Run: pip install faster-whisper') from exc
    # A large-v3-turbo model can take a long time on CPU, which makes the
    # browser look stuck at 'Transcribing on your computer'. Default to a
    # compact multilingual model for CPU; keep Turbo for CUDA if configured.
    device = os.environ.get('GINFINITY_WHISPER_DEVICE', 'cpu').strip().lower()
    if device not in {'cpu', 'cuda'}:
        raise RuntimeError('Speech device must be cpu or cuda.')
    default_model = 'small' if device == 'cpu' else 'turbo'
    name = os.environ.get('GINFINITY_WHISPER_MODEL', default_model).strip()
    if name not in {'turbo', 'large-v3-turbo', 'small', 'small.en', 'medium', 'medium.en', 'base', 'base.en'}:
        raise RuntimeError('Invalid local speech model selection.')
    compute = 'float16' if device == 'cuda' else 'int8'
    return WhisperModel(name, device=device, compute_type=compute)


def _transcribe(data: bytes, suffix: str) -> str:
    with TemporaryDirectory(prefix='ginfinity_speech_') as folder:
        recording = Path(folder) / ('voice' + suffix)
        recording.write_bytes(data)
        model = _whisper()
        segments, _ = model.transcribe(str(recording), beam_size=2, vad_filter=True, condition_on_previous_text=False)
        return ' '.join(segment.text.strip() for segment in segments).strip()[:1000]


@router.post('/transcribe')
async def transcribe_speech(file: Annotated[UploadFile, File(...)], user: CurrentUser):
    # Authentication is resolved through CurrentUser even though no financial
    # facts are accessed. FastAPI validates the dependency before invocation.
    del user
    media_type = (file.content_type or '').split(';', 1)[0].lower()
    if media_type not in ALLOWED_AUDIO:
        await file.close()
        raise HTTPException(415, 'Unsupported audio recording format.')
    try:
        audio = await file.read(MAX_AUDIO_BYTES + 1)
    finally:
        await file.close()
    if not audio or len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(413, 'Voice recording is empty or exceeds 8 MB.')
    try:
        text = await asyncio.to_thread(_transcribe, audio, ALLOWED_AUDIO[media_type])
    except Exception as exc:
        # No exception details (paths, device internals) exposed to the client.
        raise HTTPException(503, 'Local Whisper transcription unavailable. Check faster-whisper, model downloads, and CPU/GPU settings.') from exc
    if not text:
        raise HTTPException(422, 'No speech detected. Try speaking clearly and recording again.')
    return {'text': text, 'engine': 'local-whisper'}

# StalkMoney v0.12.9 optional local Kokoro speech
from backend.g_tts_kokoro import register_voice_tts
register_voice_tts(router)
