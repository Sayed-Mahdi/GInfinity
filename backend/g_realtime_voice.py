"""StalkMoney v0.12.1: authenticated, opt-in OpenAI Realtime WebRTC SDP broker.

Provider API keys stay server-side. This module never reads financial tables or
stores microphone audio; financial lookups go through the existing authenticated
/api/g/chat endpoint, invoked only when the user speaks a private-data query.

Local development guardrails are included; production needs central rate limits,
usage quotas, a privacy/security review, and observability.
"""
from __future__ import annotations

from collections import defaultdict, deque
from hashlib import sha256
import json
import os
import threading
import time

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.auth import CurrentUser

router = APIRouter(prefix="/api/g/voice", tags=["G Voice realtime"])
_OPENAI_URL = "https://api.openai.com/v1/realtime/calls"
_ALLOWED_MODELS = {"gpt-realtime-2.1", "gpt-realtime-2.1-mini"}
_ALLOWED_VOICES = {"marin", "cedar", "coral", "sage", "verse"}
_ALLOWED_EAGERNESS = {"low", "medium", "high"}
_calls: dict[int, deque[float]] = defaultdict(deque)
_lock = threading.Lock()


class VoiceOffer(BaseModel):
    sdp: str = Field(min_length=100, max_length=20000)


def _configured() -> bool:
    return os.getenv("GINFINITY_REALTIME_VOICE_ENABLED", "0") == "1" and bool(os.getenv("OPENAI_API_KEY", "").strip())


def _model() -> str:
    model = os.getenv("GINFINITY_REALTIME_MODEL", "gpt-realtime-2.1").strip()
    return model if model in _ALLOWED_MODELS else "gpt-realtime-2.1"


def _session_config() -> dict:
    voice = os.getenv("GINFINITY_REALTIME_VOICE", "marin").strip()
    if voice not in _ALLOWED_VOICES:
        voice = "marin"
    eagerness = os.getenv("GINFINITY_REALTIME_EAGERNESS", "medium").strip()
    if eagerness not in _ALLOWED_EAGERNESS:
        eagerness = "medium"
    return {
        "type": "realtime",
        "model": _model(),
        "output_modalities": ["audio"],
        "instructions": (
            "You are G, StalkMoney's friendly personal finance assistant. Speak naturally, like a helpful, "
            "attentive person, not an automated menu. Usually answer in 1-3 short sentences. "
            "Let the person finish and respond gracefully to interruptions. "
            "For ANY question about this user's balances, accounts, budgets, spending, subscriptions, "
            "goals, investments, split groups, receipts, reimbursements, dates or transaction details, "
            "ALWAYS call ask_g_finances first. Do not invent data or imply external banks are connected. "
            "When the tool returns, quote its data faithfully and mention missing/stale data when relevant. "
            "If asked for actions like sending money or buying stocks, say those actions are not "
            "available through voice. Do not request passwords, card numbers or banking secrets. "
            "You can discuss general finance and math directly without accessing personal data."
        ),
        "audio": {
            "input": {
                "turn_detection": {
                    "type": "semantic_vad",
                    "eagerness": eagerness,
                    "create_response": True,
                    "interrupt_response": True,
                },
                "transcription": {"model": "gpt-4o-mini-transcribe"},
                "noise_reduction": {"type": "near_field"},
            },
            "output": {"voice": voice},
        },
        "tools": [{
            "type": "function",
            "name": "ask_g_finances",
            "description": (
                "Read the signed-in user's StalkMoney financial records via the existing G AI engine. "
                "Use for every account-specific or financial-history query. Read-only."
            ),
            "parameters": {
                "type": "object",
                "properties": {"question": {"type": "string", "description": "The user's exact financial question, with conversational context if necessary."}},
                "required": ["question"],
                "additionalProperties": False,
            },
        }],
        "tool_choice": "auto",
    }


def _rate_limit(user_id: int, *, now: float | None = None) -> None:
    instant = time.monotonic() if now is None else now
    with _lock:
        times = _calls[user_id]
        while times and times[0] < instant - 60:
            times.popleft()
        # A modest per-process development ceiling; not a production quota.
        if len(times) >= 6:
            raise HTTPException(429, "Too many voice session attempts. Try again in a minute.")
        times.append(instant)
        if len(_calls) > 10000:
            for key in list(_calls)[:1000]:
                if not _calls[key] or _calls[key][-1] < instant - 60:
                    _calls.pop(key, None)


@router.get("/status")
def realtime_voice_status(user: CurrentUser):
    del user
    return {
        "available": _configured(),
        "engine": "openai-realtime-webrtc" if _configured() else "local-whisper-browser-tts",
        "model": _model() if _configured() else None,
        "provider": "OpenAI" if _configured() else "local",
        "note": (
            "Cloud voice sends microphone audio to OpenAI. Account questions send the StalkMoney AI answer "
            "to the voice service. Choose Start Cloud Voice to consent."
            if _configured() else
            "Cloud voice is not configured. Local Whisper conversation remains available."
        ),
    }


@router.post("/offer")
async def realtime_voice_offer(body: VoiceOffer, user: CurrentUser):
    if not _configured():
        raise HTTPException(503, "Cloud voice is disabled. Configure your OpenAI key and opt in on the server.")
    sdp = body.sdp.strip()
    if not (sdp.startswith("v=0") and "m=audio" in sdp and "a=ice-ufrag" in sdp):
        raise HTTPException(422, "Invalid WebRTC audio offer.")
    _rate_limit(user.id)

    user_identity = user.clerk_user_id or str(user.id)
    salt = os.getenv("GINFINITY_VOICE_HASH_SALT", "ginfinity-local-development")
    safety_hash = sha256((salt + ":" + user_identity).encode("utf-8")).hexdigest()
    headers = {
        "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"].strip(),
        "OpenAI-Safety-Identifier": safety_hash,
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(24.0)) as client:
            response = await client.post(
                _OPENAI_URL, headers=headers,
                files={
                    "sdp": (None, sdp),
                    "session": (None, json.dumps(_session_config(), separators=(",", ":"))),
                },
            )
    except (httpx.TimeoutException, httpx.RequestError) as exc:
        raise HTTPException(502, "Realtime voice provider is unreachable.") from exc
    if response.status_code >= 400:
        # Provider response may contain configuration details. Do not expose it.
        raise HTTPException(502, "Realtime voice provider rejected the connection. Check the API key, model access, and backend logs.")
    answer = response.text
    if not answer.startswith("v=0") or len(answer) > 40000:
        raise HTTPException(502, "Realtime voice returned an invalid connection response.")
    return {"answer_sdp": answer, "provider": "OpenAI"}
