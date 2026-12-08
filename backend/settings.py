"""Deployment settings read from environment variables (SEC-06).

Local development keeps its old defaults (PostgreSQL on 127.0.0.1, web app on :3001). With
GINFINITY_ENV=production the backend refuses to start until every required setting is present
and safe, so a misconfigured deployment fails loudly instead of running half-configured.
See docs/operations/DEPLOYMENT.md for the full list.
"""
from __future__ import annotations

import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from sqlalchemy.engine import URL, make_url

load_dotenv(Path(__file__).resolve().parent.parent / '.env')

DEV_ORIGINS = 'http://127.0.0.1:3001,http://localhost:3001'


def environment() -> str:
    return os.environ.get('GINFINITY_ENV', 'development').strip().lower()


def is_production() -> bool:
    return environment() == 'production'


def database_url() -> URL:
    """DATABASE_URL if set (any postgres:// form), else the local POSTGRES_* development defaults."""
    raw = os.environ.get('DATABASE_URL', '').strip()
    if raw:
        url = make_url(raw)
        if url.drivername in ('postgres', 'postgresql', 'postgresql+psycopg2'):
            url = url.set(drivername='postgresql+psycopg')
        return url
    if is_production():
        check_production_ready()  # lists every missing setting, not just this one
    return URL.create(
        drivername='postgresql+psycopg',
        username=os.environ.get('POSTGRES_USER', 'ginfinity'),
        password=os.environ['POSTGRES_PASSWORD'],
        host=os.environ.get('POSTGRES_HOST', '127.0.0.1'),
        port=int(os.environ.get('POSTGRES_PORT', '5432')),
        database=os.environ.get('POSTGRES_DB', 'ginfinity_v2_dev'),
    )


def app_origins() -> set[str]:
    """Browser origins allowed to use the API (checked against the Clerk token's azp claim)."""
    raw = os.environ.get('CLERK_ALLOWED_ORIGINS', '' if is_production() else DEV_ORIGINS)
    return {origin.strip().rstrip('/') for origin in raw.split(',') if origin.strip()}


def api_docs_enabled() -> bool:
    """Interactive /docs and /openapi.json: on in development, off in production unless forced (SEC-05)."""
    default = 'false' if is_production() else 'true'
    return os.environ.get('GINFINITY_API_DOCS', default).strip().lower() in ('1', 'true', 'yes')


def production_problems() -> list[str]:
    """Everything that would make a production deployment unsafe; empty when ready."""
    if not is_production():
        return []
    problems = []
    if not os.environ.get('DATABASE_URL', '').strip():
        problems.append('DATABASE_URL is not set')
    origins = app_origins()
    if not origins:
        problems.append('CLERK_ALLOWED_ORIGINS is not set (your https:// web address)')
    for origin in origins:
        parts = urlsplit(origin)
        if parts.scheme != 'https' or not parts.hostname or parts.hostname in ('localhost', '127.0.0.1'):
            problems.append(f'CLERK_ALLOWED_ORIGINS entry is not a public https origin: {origin}')
    if not os.environ.get('CLERK_SECRET_KEY', '').startswith('sk_live_'):
        problems.append('CLERK_SECRET_KEY must be a production key (sk_live_...)')
    issuer = os.environ.get('CLERK_ISSUER', '').strip()
    publishable = os.environ.get('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', '').strip()
    if not issuer and not publishable.startswith('pk_live_'):
        problems.append('Set CLERK_ISSUER or a production NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY (pk_live_...)')
    return problems


def check_production_ready() -> None:
    problems = production_problems()
    if problems:
        raise RuntimeError('StalkMoney production configuration is incomplete:\n  - ' + '\n  - '.join(problems))
