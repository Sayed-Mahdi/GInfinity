"""Optional authenticated local neural speech endpoint for StalkMoney.

Requires explicitly enabled Kokoro-ONNX with local model files. The feature
is disabled by default, and does not use a cloud TTS endpoint.
"""
from __future__ import annotations

import asyncio
import base64
import io
import os
from functools import lru_cache
from pathlib import Path
from threading import Lock

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Literal

from backend.auth import CurrentUser

_SPEECH_LOCK = Lock()
# one short answer per turn, deliberately bounded so one request cannot monopolize CPU/GPU
_ALLOWED_VOICES = ("am_michael", "am_adam", "af_heart", "af_bella")


class VoiceRequest(BaseModel):
    text: str = Field(min_length=1, max_length=850)
    voice: Literal["am_michael", "am_adam", "af_heart", "af_bella"] = "am_michael"


def _enabled() -> bool:
    return os.environ.get("GINFINITY_KOKORO_ENABLED", "0") == "1"


def _model_files() -> tuple[Path, Path]:
    folder = Path(os.environ.get("GINFINITY_KOKORO_DIR", str(Path.home() / "projects/ginfinity/models/kokoro"))).expanduser()
    return folder / "kokoro-v1.0.onnx", folder / "voices-v1.0.bin"


@lru_cache(maxsize=1)
def _model():
    from kokoro_onnx import Kokoro
    model, voices = _model_files()
    return Kokoro(str(model), str(voices))


def _generate_wav(text: str, voice: str) -> bytes:
    import soundfile as sf
    with _SPEECH_LOCK:
        output, sample_rate = _model().create(text, voice=voice, speed=1.0, lang="en-us")
    buf = io.BytesIO()
    sf.write(buf, output, sample_rate, format="WAV", subtype="PCM_16")
    return buf.getvalue()


def register_voice_tts(router: APIRouter) -> None:
    @router.get('/tts/status')
    async def tts_status(user: CurrentUser):
        del user
        model, voices = _model_files()
        return {"neural_available": _enabled() and model.is_file() and voices.is_file(),
                "provider": "local-kokoro-onnx", "voices": list(_ALLOWED_VOICES)}

    @router.post('/tts')
    async def tts(payload: VoiceRequest, user: CurrentUser):
        del user  # session authorization is a required FastAPI dependency
        if not _enabled():
            raise HTTPException(503, 'Local Kokoro voice is disabled; use browser speech instead.')
        model, voices = _model_files()
        if not model.is_file() or not voices.is_file():
            raise HTTPException(503, 'Local Kokoro model files missing; use browser speech instead.')
        # Do not reveal local model paths, inputs or other internal errors.
        try:
            audio = await asyncio.wait_for(
                asyncio.to_thread(_generate_wav, payload.text.strip(), payload.voice),
                timeout=35,
            )
        except Exception as exc:
            raise HTTPException(503, 'Local Kokoro synthesis unavailable; use browser speech instead.') from exc
        if len(audio) > 4_500_000:
            raise HTTPException(413, 'Speech answer exceeds the audio response limit.')
        return {"audio_base64": base64.b64encode(audio).decode('ascii'), "media_type": "audio/wav", "engine": "local-kokoro"}
