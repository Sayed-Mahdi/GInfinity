"""Capture unhandled backend errors for the developer console, with optional alerts (ADM-03).

* Errors are grouped by type + the code location that raised them, with a running count.
* Nothing financial is stored: messages lose SQL text/parameters, emails and long numbers;
  stacks keep file:line function only (no variable values, no request bodies).
* GINFINITY_ALERT_WEBHOOK_URL (optional, https): a short JSON message the first time an error
  group appears or when a resolved one comes back. Works with Slack/Discord-style webhooks
  ({"text": ...}).
* Recording never breaks a request: failures here are swallowed.
"""
from __future__ import annotations

import hashlib
import os
import re
import threading
import traceback
from datetime import datetime, timezone
from pathlib import Path

import httpx
from fastapi import Request
from sqlalchemy import text

from backend.control_request_metrics import _group
from backend.database import engine

ROOT = str(Path(__file__).resolve().parents[1])
_EMAIL = re.compile(r'[\w.+-]+@[\w-]+\.[\w.-]+')
_NUMBER = re.compile(r'\d{4,}')
_QUOTED = re.compile(r"'[^']*'|\"[^\"]*\"")


def scrub(message: str) -> str:
    """Keep the error's shape, drop values that could be personal or financial."""
    first = message.split('\n[SQL:')[0].split('\n[parameters:')[0].split('\nDETAIL:')[0]
    first = _EMAIL.sub('<email>', first)
    first = _QUOTED.sub("'…'", first)
    first = _NUMBER.sub('<n>', first)
    return ' '.join(first.split())[:500]


def stack_of(exc: BaseException) -> tuple[str, str]:
    """(fingerprint location, stack text) using only file:line function."""
    frames = traceback.extract_tb(exc.__traceback__)
    lines = []
    for frame in frames:
        name = frame.filename.replace(ROOT + os.sep, '')
        if 'site-packages' in name:
            name = 'lib/' + name.split('site-packages' + os.sep)[-1]
        lines.append(f'{name}:{frame.lineno} in {frame.name}')
    own = [line for line in lines if line.startswith('backend' + os.sep) or line.startswith('backend/')]
    location = (own or lines or ['unknown'])[-1]
    return location, '\n'.join(lines[-25:])


def record(exc: BaseException, method: str, path: str) -> None:
    try:
        location, stack = stack_of(exc)
        error_type = type(exc).__module__.split('.')[0] + '.' + type(exc).__name__
        route = _group(path) or 'other'
        fingerprint = hashlib.sha256(f'{error_type}|{location}|{route}|{method}'.encode()).hexdigest()
        now = datetime.now(timezone.utc)
        with engine.begin() as conn:
            row = conn.execute(text('SELECT id, resolved_at FROM control_error_groups WHERE fingerprint = :f'),
                               {'f': fingerprint}).first()
            if row is None:
                conn.execute(text('''INSERT INTO control_error_groups
                    (fingerprint, error_type, message, route_group, method, stack, occurrences, first_seen, last_seen)
                    VALUES (:f, :t, :m, :r, :method, :s, 1, :now, :now)'''),
                    {'f': fingerprint, 't': error_type, 'm': scrub(str(exc)), 'r': route, 'method': method[:10],
                     's': stack, 'now': now})
                alert = 'New error'
            else:
                conn.execute(text('''UPDATE control_error_groups SET occurrences = occurrences + 1, last_seen = :now,
                    message = :m, stack = :s, resolved_at = NULL, resolved_by = NULL WHERE id = :id'''),
                    {'now': now, 'm': scrub(str(exc)), 's': stack, 'id': row.id})
                alert = 'Resolved error is back' if row.resolved_at is not None else None
        if alert:
            _alert(f'StalkMoney {alert}: {error_type} on {method} {route} at {location}')
    except Exception:
        pass  # error tracking must never take the API down


def _alert(message: str) -> None:
    url = os.environ.get('GINFINITY_ALERT_WEBHOOK_URL', '').strip()
    if not url.startswith('https://'):
        return

    def post():
        try:
            httpx.post(url, json={'text': message, 'content': message}, timeout=5)
        except Exception:
            pass
    threading.Thread(target=post, daemon=True).start()


async def capture_errors(request: Request, call_next):
    """HTTP middleware: record unhandled exceptions, then let the normal 500 response happen."""
    try:
        return await call_next(request)
    except Exception as exc:
        record(exc, request.method, request.url.path)
        raise
