"""Clerk session authentication for StalkMoney v0.4.1.

Local development only. Financial record ownership remains in PostgreSQL.
Never trust client-supplied user IDs, profile fields, or unsigned JWT claims.
"""
import base64
import os
from pathlib import Path
from typing import Annotated

import httpx
import jwt
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException, Request
from jwt import PyJWKClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.database import engine
from backend.request_guards import enforce_user_limits
from backend.settings import app_origins, is_production
from backend.user_models import User

# Both dev services run on the same developer machine. Secrets are never returned
# to a browser or checked into Git. Cloud deployment uses actual env vars instead.
load_dotenv(Path(__file__).resolve().parents[1] / 'web' / '.env.local', override=False)

router = APIRouter(prefix='/api/auth', tags=['Authentication'])


def get_db():
    with Session(engine) as session:
        yield session

DB = Annotated[Session, Depends(get_db)]


def clerk_issuer() -> str:
    explicit = os.environ.get('CLERK_ISSUER', '').strip().rstrip('/')
    if explicit:
        if not explicit.startswith('https://'):
            raise RuntimeError('CLERK_ISSUER must be HTTPS')
        return explicit
    publishable_key = os.environ.get('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', '')
    if not (publishable_key.startswith('pk_test_') or publishable_key.startswith('pk_live_')):
        raise RuntimeError('Missing valid Clerk publishable key in web/.env.local')
    try:
        encoded = publishable_key.split('_', 2)[2]
        host = base64.urlsafe_b64decode(encoded + '=' * (-len(encoded) % 4)).decode('ascii').rstrip('$')
        if not host or '/' in host or ':' in host or not all(ch.isalnum() or ch in '.-' for ch in host):
            raise ValueError('invalid host')
    except (ValueError, UnicodeDecodeError) as exc:
        raise RuntimeError('Could not derive Clerk issuer from publishable key') from exc
    return f'https://{host}'


_JWKS_CLIENTS: dict[str, PyJWKClient] = {}


def verify_clerk_token(token: str) -> dict:
    """Validate signature, time, issuer, and browser origin before trusting sub."""
    issuer = clerk_issuer()
    if issuer not in _JWKS_CLIENTS:
        _JWKS_CLIENTS[issuer] = PyJWKClient(
            f'{issuer}/.well-known/jwks.json', cache_keys=True, lifespan=300, timeout=5
        )
    try:
        public_key = _JWKS_CLIENTS[issuer].get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token, public_key, algorithms=['RS256'], issuer=issuer,
            options={'require': ['iss', 'sub', 'sid', 'exp', 'iat', 'nbf'], 'verify_aud': False},
            leeway=10,
        )
    except (jwt.PyJWTError, OSError, ValueError) as exc:
        raise HTTPException(401, 'Invalid or expired Clerk session') from exc

    if claims.get('azp') not in app_origins():
        detail = 'Session origin is not allowed'
        if not is_production():  # local only: say which address works instead of a bare refusal
            detail += f" ({claims.get('azp') or 'unknown'}). Open {sorted(app_origins())[0]} or add this address to CLERK_ALLOWED_ORIGINS"
        raise HTTPException(401, detail)
    if not isinstance(claims.get('sub'), str) or not claims['sub'].startswith('user_'):
        raise HTTPException(401, 'Invalid Clerk account')
    if not isinstance(claims.get('sid'), str) or not claims['sid'].startswith('sess_'):
        raise HTTPException(401, 'Invalid Clerk session type')
    return claims


def fetch_clerk_profile(clerk_id: str) -> tuple[str, str]:
    """Retrieve trusted account profile from Clerk, never a browser request body."""
    secret = os.environ.get('CLERK_SECRET_KEY', '')
    if not (secret.startswith('sk_test_') or secret.startswith('sk_live_')) or 'YOUR_' in secret or '…' in secret:
        raise HTTPException(503, 'Clerk backend key is not configured')
    try:
        response = httpx.get(
            f'https://api.clerk.com/v1/users/{clerk_id}',
            headers={'Authorization': f'Bearer {secret}'},
            timeout=8,
        )
        response.raise_for_status()
        profile = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(503, 'Cannot retrieve Clerk user profile') from exc

    if profile.get('id') != clerk_id:
        raise HTTPException(401, 'Clerk profile identity mismatch')
    primary_id = profile.get('primary_email_address_id')
    primary = next((item for item in profile.get('email_addresses', []) if item.get('id') == primary_id), None)
    if not primary or primary.get('verification', {}).get('status') != 'verified':
        raise HTTPException(403, 'A verified email address is required')
    email = (primary.get('email_address') or '').strip().lower()
    if '@' not in email or len(email) > 320:
        raise HTTPException(403, 'Clerk email is invalid')
    display_name = ' '.join(filter(None, [profile.get('first_name'), profile.get('last_name')])).strip()
    if not display_name:
        display_name = profile.get('username') or email.split('@')[0]
    return email, display_name[:100]


def get_current_user(request: Request, db: DB) -> User:
    authorization = request.headers.get('Authorization', '')
    if not authorization.startswith('Bearer ') or len(authorization) > 8192:
        raise HTTPException(401, 'Clerk sign-in required')
    token = authorization[len('Bearer '):].strip()
    if not token:
        raise HTTPException(401, 'Clerk sign-in required')
    claims = verify_clerk_token(token)
    clerk_id = claims['sub']
    # Per-user rate limits use the *verified* identity, so forged tokens can't throttle someone else.
    enforce_user_limits(clerk_id, request.method, request.url.path)
    user = db.scalar(select(User).where(User.clerk_user_id == clerk_id, User.is_legacy.is_(False)))
    if user:
        from backend.control_ops_security import enforce_user_active
        enforce_user_active(db, user)
        return user

    email, display_name = fetch_clerk_profile(clerk_id)
    # NEVER match an old, unverified local account automatically by email.
    # That could reassign another person's finances to a new Clerk identity.
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(409, 'An older local account uses this email. Ask the local developer to link it explicitly; no data was moved.')
    user = User(
        clerk_user_id=clerk_id, email=email, display_name=display_name,
        password_hash='!clerk-managed', is_legacy=False,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        user = db.scalar(select(User).where(User.clerk_user_id == clerk_id))
        if user is None:
            raise HTTPException(409, 'Clerk identity or email already linked to another workspace')
    db.refresh(user)
    from backend.control_ops_security import enforce_user_active
    enforce_user_active(db, user)
    return user

CurrentUser = Annotated[User, Depends(get_current_user)]


@router.get('/me')
def me(user: CurrentUser):
    return {'id': user.id, 'email': user.email, 'display_name': user.display_name}
