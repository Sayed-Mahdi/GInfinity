"""StalkMoney v2.22 -- permission-checked, read-only control center.

Admin and developer roles are explicitly allowlisted by verified Clerk user IDs.
All financial records retain their existing owners. No mutation endpoints exist.
"""
from __future__ import annotations

import os
import platform
import time
from datetime import date, datetime, timedelta, timezone
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException, Query, Request, Response
from sqlalchemy import text

from backend.auth import CurrentUser, DB

# The normal StalkMoney backend already uses the root .env. Also load it here so
# allowlists work when this module is imported on its own during tests.
load_dotenv(Path(__file__).resolve().parents[1] / ".env", override=False)

router = APIRouter(prefix="/api/control", tags=["StalkMoney Control Center"])
STARTED_AT = datetime.now(timezone.utc)


def _allowed_ids(env_name: str) -> set[str]:
    return {
        value.strip()
        for value in os.getenv(env_name, "").split(",")
        if value.strip().startswith("user_")
    }


def _require_role(user: CurrentUser, role: str) -> None:
    # Only the Clerk subject verified by backend.auth is considered. Never
    # accept IDs, roles, or emails from browser query parameters or headers.
    env_name = (
        "GINFINITY_ADMIN_CLERK_IDS" if role == "admin"
        else "GINFINITY_DEVELOPER_CLERK_IDS"
    )
    if not user.clerk_user_id or user.clerk_user_id not in _allowed_ids(env_name):
        raise HTTPException(status_code=403, detail=f"{role.title()} access required")


def _no_cache(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store, private"


def _count_owned(db: DB, table: str) -> int:
    # table is ONLY passed as a literal from our source, never from a request.
    allowed = {"accounts", "transactions", "import_receipts", "account_transfers"}
    if table not in allowed:
        raise ValueError("Unsupported table")
    return int(db.execute(text(f"""
        SELECT COUNT(*) FROM {table} record
        JOIN users owner ON owner.id = record.user_id
        WHERE owner.is_legacy = FALSE
    """)).scalar_one())


def _daily_counts(db: DB, table: str, start: date) -> dict[str, int]:
    if table not in {"transactions", "import_receipts"}:
        raise ValueError("Unsupported table")
    rows = db.execute(text(f"""
        SELECT record.created_at::date AS day, COUNT(*) AS total
        FROM {table} record
        JOIN users owner ON owner.id = record.user_id
        WHERE owner.is_legacy = FALSE AND record.created_at >= :since
        GROUP BY record.created_at::date
    """), {"since": start}).mappings().all()
    return {row["day"].isoformat(): int(row["total"]) for row in rows}


def _masked_email(email: str | None) -> str:
    if not email or "@" not in email:
        return "Not available"
    local, domain = email.split("@", 1)
    return f"{local[:1]}***@{domain}"


@router.get("/admin/overview")
def admin_overview(user: CurrentUser, db: DB, response: Response):
    _require_role(user, "admin")
    _no_cache(response)

    users = int(db.execute(text("""
        SELECT COUNT(*) FROM users WHERE is_legacy = FALSE
    """)).scalar_one())
    linked = int(db.execute(text("""
        SELECT COUNT(*) FROM users
        WHERE is_legacy = FALSE AND clerk_user_id IS NOT NULL
    """)).scalar_one())
    start = date.today() - timedelta(days=13)
    transaction_days = _daily_counts(db, "transactions", start)
    import_days = _daily_counts(db, "import_receipts", start)

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "metrics": [
            {"key": "users", "label": "Active workspaces", "value": users, "detail": "Excludes locked legacy vault"},
            {"key": "linked", "label": "Clerk-linked users", "value": linked, "detail": "Verified identities linked to workspaces"},
            {"key": "accounts", "label": "Tracked accounts", "value": _count_owned(db, "accounts"), "detail": "Manual and tracked account records"},
            {"key": "transactions", "label": "Recorded transactions", "value": _count_owned(db, "transactions"), "detail": "Local ledger records"},
            {"key": "imports", "label": "Imported rows", "value": _count_owned(db, "import_receipts"), "detail": "Successfully recorded import receipts"},
            {"key": "transfers", "label": "Internal transfers", "value": _count_owned(db, "account_transfers"), "detail": "Not counted as spending"},
        ],
        "daily_activity": [
            {
                "date": (start + timedelta(days=day)).isoformat(),
                "transactions": transaction_days.get((start + timedelta(days=day)).isoformat(), 0),
                "imports": import_days.get((start + timedelta(days=day)).isoformat(), 0),
            }
            for day in range(14)
        ],
    }


@router.get("/admin/users")
def admin_users(
    user: CurrentUser,
    db: DB,
    response: Response,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    _require_role(user, "admin")
    _no_cache(response)
    total = int(db.execute(text("SELECT COUNT(*) FROM users WHERE is_legacy = FALSE")).scalar_one())
    rows = db.execute(text("""
        SELECT u.id, u.display_name, u.email,
               (u.clerk_user_id IS NOT NULL) AS clerk_linked,
               COUNT(DISTINCT a.id) AS account_count,
               COUNT(DISTINCT t.id) AS transaction_count
        FROM users u
        LEFT JOIN accounts a ON a.user_id = u.id
        LEFT JOIN transactions t ON t.user_id = u.id
        WHERE u.is_legacy = FALSE
        GROUP BY u.id, u.display_name, u.email, u.clerk_user_id
        ORDER BY u.id DESC
        LIMIT :limit OFFSET :offset
    """), {"limit": limit, "offset": offset}).mappings().all()
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": int(row["id"]),
                "display_name": row["display_name"] or f"Workspace #{row['id']}",
                "masked_email": _masked_email(row["email"]),
                "clerk_linked": bool(row["clerk_linked"]),
                "account_count": int(row["account_count"]),
                "transaction_count": int(row["transaction_count"]),
            }
            for row in rows
        ],
    }


def _installed_version(package: str) -> str:
    try:
        return version(package)
    except PackageNotFoundError:
        return "Not installed"


def _configured(*keys: str) -> bool:
    return all(bool(os.getenv(name, "").strip()) for name in keys)


@router.get("/developer/status")
def developer_status(user: CurrentUser, db: DB, response: Response, request: Request):
    _require_role(user, "developer")
    _no_cache(response)
    started = time.perf_counter()
    db.execute(text("SELECT 1")).scalar_one()
    latency_ms = round((time.perf_counter() - started) * 1000, 2)

    # Never return actual environment values, URLs, API keys, or user data.
    migration = "Unknown"
    try:
        from sqlalchemy import inspect
        if inspect(db.get_bind()).has_table("alembic_version"):
            migration = db.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).scalar() or "Empty"
        else:
            migration = "No alembic_version table"
    except Exception:
        # An absent/misconfigured migration tracker should not hide core health.
        db.rollback()
        migration = "Unavailable"

    route_count = sum(
        1 for route in request.app.routes
        if str(getattr(route, "path", "")).startswith("/api/")
    )
    now = datetime.now(timezone.utc)
    return {
        "generated_at": now.isoformat(),
        "release": "2.22.0",
        "api_status": "online",
        "database_status": "connected",
        "database_latency_ms": latency_ms,
        "server_uptime_seconds": max(0, int((now - STARTED_AT).total_seconds())),
        "python_version": platform.python_version(),
        "registered_api_routes": route_count,
        "migration_version": migration,
        "package_versions": {
            "fastapi": _installed_version("fastapi"),
            "sqlalchemy": _installed_version("SQLAlchemy"),
            "psycopg": _installed_version("psycopg"),
            "uvicorn": _installed_version("uvicorn"),
        },
        "integration_config": [
            {"name": "Clerk", "configured": _configured("CLERK_SECRET_KEY", "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY")},
            {"name": "Plaid", "configured": _configured("PLAID_CLIENT_ID", "PLAID_SECRET")},
            {"name": "OpenAI API", "configured": _configured("OPENAI_API_KEY")},
        ],
        "notes": "Configuration checks report key presence, not provider connectivity. Financial records are never returned.",
    }
