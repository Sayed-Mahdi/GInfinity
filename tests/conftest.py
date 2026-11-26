"""Shared pytest setup.

backend.database builds its Postgres URL at import time from POSTGRES_PASSWORD.
The tests use in-memory SQLite and never connect to Postgres, so a placeholder
lets them be collected without a local .env.
"""
import os

os.environ.setdefault("POSTGRES_PASSWORD", "test-placeholder-not-used")
