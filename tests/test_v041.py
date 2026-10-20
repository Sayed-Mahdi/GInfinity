"""Clerk v0.4.1 security-specific checks, fully offline."""
import base64
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

from backend import auth
from backend.auth import get_db
from backend.models import Base
from backend.user_models import User
from backend.postgres_app import app


def test_jwt_verification_rejects_forged_bad_origin_expired(monkeypatch):
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    public = private.public_key()
    class LocalJwks:
        def __init__(self, *_args, **_kwargs): pass
        def get_signing_key_from_jwt(self, token): return SimpleNamespace(key=public)
    monkeypatch.setattr(auth, 'PyJWKClient', LocalJwks)
    monkeypatch.setenv('CLERK_ISSUER', 'https://clerk-test.example.com')
    monkeypatch.setenv('CLERK_ALLOWED_ORIGINS', 'http://127.0.0.1:3001')
    auth._JWKS_CLIENTS.clear()
    now=int(datetime.now(timezone.utc).timestamp())
    def make_token(**changes):
        claims={'iss':'https://clerk-test.example.com','sub':'user_valid','sid':'sess_valid',
                'iat':now-5,'nbf':now-5,'exp':now+60,'azp':'http://127.0.0.1:3001'}
        claims.update(changes)
        return jwt.encode(claims, private, algorithm='RS256')
    assert auth.verify_clerk_token(make_token())['sub']=='user_valid'
    for malformed in (
        make_token(azp='https://bad.example.com'),
        make_token(iss='https://attacker.com'),
        make_token(exp=now-3600),
        make_token(sub='not-clerk-user'),
        make_token(sid='m2m-test'),
    ):
        with pytest.raises(HTTPException): auth.verify_clerk_token(malformed)
    forged = jwt.encode({'sub':'user_valid'}, rsa.generate_private_key(public_exponent=65537,key_size=2048), algorithm='RS256')
    with pytest.raises(HTTPException): auth.verify_clerk_token(forged)
    auth._JWKS_CLIENTS.clear()


def test_unverified_clerk_profile_rejected(monkeypatch):
    monkeypatch.setenv('CLERK_SECRET_KEY', 'sk_test_fakebutlongenoughforoffline')
    class FakeResponse:
        def raise_for_status(self): pass
        def json(self):
            return {'id':'user_1','primary_email_address_id':'id1',
                    'email_addresses':[{'id':'id1','email_address':'someone@example.com','verification':{'status':'unverified'}}]}
    monkeypatch.setattr(auth.httpx, 'get', lambda *a, **k: FakeResponse())
    with pytest.raises(HTTPException) as error:
        auth.fetch_clerk_profile('user_1')
    assert error.value.status_code == 403


def test_old_unverified_local_user_is_not_auto_linked(monkeypatch):
    db_engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread':False}, poolclass=StaticPool)
    Base.metadata.create_all(db_engine)
    def override():
        with Session(db_engine) as db: yield db
    app.dependency_overrides[get_db] = override
    monkeypatch.setattr(auth, 'verify_clerk_token', lambda token: {'sub': 'user_clerk123'})
    monkeypatch.setattr(auth, 'fetch_clerk_profile', lambda cid: ('previous@example.com','New User'))
    try:
        with Session(db_engine) as db:
            db.add(User(email='previous@example.com', display_name='Old Local Account', password_hash='hashed', is_legacy=False))
            db.commit()
        with TestClient(app) as client:
            response=client.get('/api/auth/me', headers={'Authorization':'Bearer token'})
            assert response.status_code == 409
            with Session(db_engine) as db:
                user=db.query(User).filter_by(email='previous@example.com').one()
                assert user.clerk_user_id is None
    finally:
        app.dependency_overrides.clear()
        db_engine.dispose()
