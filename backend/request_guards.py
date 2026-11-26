"""Request-size cap (SEC-03) and rate limiting (SEC-01), with no extra dependencies.

* Size cap: any /api request body over GINFINITY_MAX_REQUEST_BYTES (default 12 MB) is refused with
  413, whether it declares a Content-Length or streams chunks. Per-endpoint limits (5 MB receipts,
  8 MB PDFs, ...) still apply on top.
* Rate limits: a per-IP limit for every /api request (applied before sign-in is checked, so invalid
  tokens are throttled too) and per-user limits applied *after* the Clerk token is verified, so a
  forged token can never throttle somebody else.

Counters live in this process's memory. With several workers or servers, also set limits at the
reverse proxy / CDN (see docs/operations/DEPLOYMENT.md).
"""
from __future__ import annotations

import json
import os
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


# Requests per minute. "heavy" = uploads, statement imports, receipt scanning, data export, account
# deletion; "staff" = admin/developer/staff console writes.
LIMITS = {
    'ip': lambda: _int('GINFINITY_RATE_LIMIT_IP_PER_MIN', 300),
    'user': lambda: _int('GINFINITY_RATE_LIMIT_USER_PER_MIN', 180),
    'heavy': lambda: _int('GINFINITY_RATE_LIMIT_HEAVY_PER_MIN', 12),
    'staff': lambda: _int('GINFINITY_RATE_LIMIT_STAFF_WRITES_PER_MIN', 30),
}
WINDOW = 60.0
HEAVY_PATHS = ('/api/imports/', '/api/receipts/preview', '/api/me/export', '/upload', '/rescan')
WRITE_METHODS = {'POST', 'PUT', 'PATCH', 'DELETE'}

_lock = threading.Lock()
_hits: dict[tuple[str, str], deque] = defaultdict(deque)


def max_request_bytes() -> int:
    return _int('GINFINITY_MAX_REQUEST_BYTES', 12 * 1024 * 1024)


def _take(bucket: str, key: str, limit: int, now: float | None = None) -> float | None:
    """Record one hit; return seconds to wait if the limit is exceeded, else None."""
    if limit <= 0:
        return None
    now = time.monotonic() if now is None else now
    with _lock:
        hits = _hits[(bucket, key)]
        while hits and hits[0] <= now - WINDOW:
            hits.popleft()
        if len(hits) >= limit:
            return max(1.0, WINDOW - (now - hits[0]))
        hits.append(now)
        if len(_hits) > 50_000:  # drop idle keys so memory stays bounded
            for stale in [k for k, v in _hits.items() if not v or v[-1] <= now - WINDOW][:10_000]:
                _hits.pop(stale, None)
    return None


def reset() -> None:
    """Clear all counters (tests)."""
    with _lock:
        _hits.clear()


def _too_many(retry: float) -> HTTPException:
    return HTTPException(429, 'Too many requests. Please wait a moment and try again.',
                         headers={'Retry-After': str(int(retry + 0.999))})


def enforce_user_limits(user_id: int, method: str, path: str) -> None:
    """Called from backend.auth.get_current_user once the session token is verified."""
    buckets = ['user']
    if path.startswith('/api/me/export') or (method == 'DELETE' and path == '/api/me') \
            or (method in WRITE_METHODS and any(p in path for p in HEAVY_PATHS)):
        buckets.append('heavy')
    if method in WRITE_METHODS and path.startswith('/api/control/'):
        buckets.append('staff')
    for bucket in buckets:
        retry = _take(bucket, str(user_id), LIMITS[bucket]())
        if retry is not None:
            raise _too_many(retry)


def client_ip(scope) -> str:
    """Client address; trusts X-Forwarded-For only for GINFINITY_TRUSTED_PROXY_HOPS proxies."""
    hops = _int('GINFINITY_TRUSTED_PROXY_HOPS', 0)
    if hops > 0:
        for name, value in scope.get('headers') or []:
            if name == b'x-forwarded-for':
                chain = [part.strip() for part in value.decode('latin-1').split(',') if part.strip()]
                if len(chain) >= hops:
                    return chain[-hops]
    client = scope.get('client')
    return client[0] if client else 'unknown'


class RequestGuardMiddleware:
    """ASGI middleware: per-IP rate limit and body-size cap for /api requests."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http' or not scope['path'].startswith('/api/'):
            return await self.app(scope, receive, send)

        retry = _take('ip', client_ip(scope), LIMITS['ip']())
        if retry is not None:
            return await _respond(send, 429, 'Too many requests. Please wait a moment and try again.',
                                  [(b'retry-after', str(int(retry + 0.999)).encode())])

        cap = max_request_bytes()
        for name, value in scope.get('headers') or []:
            if name == b'content-length':
                try:
                    if int(value) > cap:
                        return await _respond(send, 413, f'Request is larger than {cap // (1024 * 1024)} MB.')
                except ValueError:
                    return await _respond(send, 400, 'Invalid Content-Length.')

        received = 0
        too_large = False
        started = False

        async def limited_receive():
            # Past the cap, tell the app the client went away (frameworks may swallow exceptions
            # raised while reading the body) and answer 413 ourselves below.
            nonlocal received, too_large
            if too_large:
                return {'type': 'http.disconnect'}
            message = await receive()
            if message['type'] == 'http.request':
                received += len(message.get('body', b''))
                if received > cap:
                    too_large = True
                    return {'type': 'http.disconnect'}
            return message

        async def guarded_send(message):
            nonlocal started
            if not too_large:  # once over the cap, nothing the app sends reaches the client
                started = started or message['type'] == 'http.response.start'
                await send(message)

        try:
            await self.app(scope, limited_receive, guarded_send)
        except Exception:
            if not too_large:
                raise
        if too_large and not started:
            await _respond(send, 413, f'Request is larger than {cap // (1024 * 1024)} MB.')


async def _respond(send, status: int, detail: str, extra_headers=()):
    body = json.dumps({'detail': detail}).encode()
    await send({'type': 'http.response.start', 'status': status,
                'headers': [(b'content-type', b'application/json'), (b'content-length', str(len(body)).encode()), *extra_headers]})
    await send({'type': 'http.response.body', 'body': body})
