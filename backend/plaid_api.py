"""StalkMoney V2.16: read-only Plaid Sandbox connection preview.

Plaid records are *not* added to the user's manual financial ledger. The bank
connection is only a test; never switch this release to production credentials.
"""
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from hashlib import sha256
import os
import secrets
from urllib.parse import urlsplit

from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
import httpx

from backend.auth import CurrentUser, DB
from backend.settings import app_origins
from backend.plaid_models import PlaidAccount, PlaidItem, PlaidLinkSession, PlaidTransaction
from backend.bank_ledger import classify_all, sync_user_ledger

router = APIRouter(prefix="/api/plaid", tags=["Plaid Sandbox"])
PLAID_HOST = "https://sandbox.plaid.com"  # Deliberately not configurable in V2.16
PLAID_VERSION = "2020-09-14"


def utcnow():
    return datetime.now(timezone.utc)


def active_config():
    # Fail closed: V2.16 must NEVER link a live bank account.
    if os.getenv("PLAID_ENV", "sandbox") != "sandbox":
        raise HTTPException(503, "V2.16 supports Plaid Sandbox only")
    client = os.getenv("PLAID_CLIENT_ID", "").strip()
    secret = os.getenv("PLAID_SANDBOX_SECRET", "").strip()
    key = os.getenv("GINFINITY_PLAID_FERNET_KEY", "").strip()
    if not client or not secret or not key:
        raise HTTPException(503, "Plaid Sandbox setup is incomplete. See V2.16 README.")
    try:
        cipher = Fernet(key.encode())
    except (ValueError, TypeError) as exc:
        raise HTTPException(503, "Invalid GINFINITY_PLAID_FERNET_KEY") from exc
    return client, secret, cipher


def plaid_request(path: str, fields: dict) -> dict:
    client, secret, _ = active_config()
    try:
        result = httpx.post(
            PLAID_HOST + path,
            json={"client_id": client, "secret": secret, **fields},
            headers={"Plaid-Version": PLAID_VERSION},
            timeout=25,
        )
        payload = result.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(502, "Plaid Sandbox is temporarily unavailable") from exc
    if result.status_code >= 400:
        code = payload.get("error_code", "REQUEST_FAILED") if isinstance(payload, dict) else "REQUEST_FAILED"
        # Only return the standardized error code, not raw provider diagnostics.
        raise HTTPException(502, f"Plaid Sandbox request failed ({str(code)[:80]})")
    if not isinstance(payload, dict):
        raise HTTPException(502, "Invalid Plaid Sandbox response")
    return payload


def encrypted(token: str) -> str:
    return active_config()[2].encrypt(token.encode()).decode()


def access_token(item: PlaidItem) -> str:
    try:
        return active_config()[2].decrypt(item.access_token_encrypted.encode()).decode()
    except InvalidToken as exc:
        raise HTTPException(503, "Plaid encryption key mismatch. Restore the original key.") from exc


def safe_balance(value):
    if value is None:
        return None
    try:
        return Decimal(str(value)).quantize(Decimal("0.01"))
    except (ValueError, InvalidOperation, TypeError) as exc:
        raise HTTPException(502, "Plaid sent an invalid balance") from exc


def for_user(db: DB, user_id: int, item_id: int, lock: bool = False) -> PlaidItem:
    stmt = select(PlaidItem).where(PlaidItem.id == item_id, PlaidItem.user_id == user_id)
    if lock:
        stmt = stmt.with_for_update()
    row = db.scalar(stmt)
    if row is None:
        raise HTTPException(404, "Bank connection not found")
    return row


def save_accounts(db: DB, item: PlaidItem, entries: list):
    timestamp = utcnow()
    ids = set()
    for account in entries:
        provider_id = account.get("account_id")
        if not isinstance(provider_id, str) or not provider_id:
            continue
        ids.add(provider_id)
        row = db.scalar(select(PlaidAccount).where(PlaidAccount.plaid_account_id == provider_id))
        if row is not None and row.item_id != item.id:
            raise HTTPException(409, "Linked account already belongs to another connection")
        if row is None:
            # Real banks count in totals by default; test banks only when the customer opts in.
            row = PlaidAccount(item_id=item.id, plaid_account_id=provider_id,
                               include_in_totals=(item.environment == "production"))
            db.add(row)
        balances = account.get("balances") or {}
        row.name = str(account.get("name") or "Bank account")[:150]
        row.mask = str(account.get("mask") or "")[:8] or None
        row.account_type = str(account.get("type") or "other")[:30]
        row.subtype = str(account.get("subtype") or "")[:50] or None
        row.currency = str(balances.get("iso_currency_code") or "USD")[:3]
        row.current_balance = safe_balance(balances.get("current"))
        row.available_balance = safe_balance(balances.get("available"))
        row.checked_at = timestamp
    # Don't silently delete missing accounts: Plaid may return a restricted selection.
    item.last_checked_at = timestamp


def stored_items(db: DB, user_id: int):
    result = []
    items = db.scalars(select(PlaidItem).where(PlaidItem.user_id == user_id).order_by(PlaidItem.id.desc())).all()
    for item in items:
        account_rows = db.scalars(select(PlaidAccount).where(PlaidAccount.item_id == item.id).order_by(PlaidAccount.id)).all()
        result.append({
            "id": item.id,
            "institution": item.institution_name,
            "institution_id": item.institution_id,
            "last_checked_at": item.last_checked_at,
            "last_transactions_sync_at": item.last_transactions_sync_at,
            "environment": item.environment,
            "accounts": [{
                "id": row.id, "name": row.name, "mask": row.mask,
                "type": row.account_type, "subtype": row.subtype,
                "currency": row.currency,
                "current_balance": f"{row.current_balance:.2f}" if row.current_balance is not None else None,
                "available_balance": f"{row.available_balance:.2f}" if row.available_balance is not None else None,
                "checked_at": row.checked_at,
                "include_in_totals": row.include_in_totals,
            } for row in account_rows]
        })
    return result


@router.get("/status")
def status(user: CurrentUser):
    # No credentials or account numbers are returned.
    ready = bool(os.getenv("PLAID_CLIENT_ID") and os.getenv("PLAID_SANDBOX_SECRET")
                 and os.getenv("GINFINITY_PLAID_FERNET_KEY") and os.getenv("PLAID_ENV", "sandbox") == "sandbox")
    return {"configured": ready, "environment": "sandbox", "read_only": True}


@router.get("/connections")
def connections(db: DB, user: CurrentUser):
    return {"connections": stored_items(db, user.id), "note": "Sandbox data only. Not included in manual ledger totals."}


@router.post("/link-token")
def link_token(db: DB, user: CurrentUser):
    active_config()
    nonce = secrets.token_urlsafe(36)
    link_fields = {
        "client_name": "StalkMoney",
        "country_codes": ["US"],
        "language": "en",
        "products": ["transactions"],
        "user": {"client_user_id": f"ginfinity-v2-{user.id}"},
        "transactions": {"days_requested": 90},
    }
    redirect_uri = os.getenv("PLAID_SANDBOX_REDIRECT_URI", "").strip()
    if redirect_uri:
        parts = urlsplit(redirect_uri)
        # Must be this app's own Accounts page on an allowed origin (CLERK_ALLOWED_ORIGINS).
        if f"{parts.scheme}://{parts.netloc}" not in app_origins() or parts.path != "/accounts" or parts.query or parts.fragment:
            raise HTTPException(503, "Sandbox OAuth redirect must be <your web origin>/accounts on an allowed origin")
        link_fields["redirect_uri"] = redirect_uri
    response = plaid_request("/link/token/create", link_fields)
    token = response.get("link_token")
    if not token:
        raise HTTPException(502, "Plaid did not return a link token")
    db.add(PlaidLinkSession(user_id=user.id, nonce_hash=sha256(nonce.encode()).hexdigest(),
                            expires_at=utcnow() + timedelta(minutes=20), consumed=False))
    db.commit()
    return {"link_token": token, "link_nonce": nonce}


class ExchangeRequest(BaseModel):
    public_token: str = Field(min_length=10, max_length=2048)
    link_nonce: str = Field(min_length=20, max_length=256)
    institution_name: str = Field(default="Linked institution", max_length=140)
    institution_id: str | None = Field(default=None, max_length=100)


@router.post("/exchange")
def exchange(data: ExchangeRequest, db: DB, user: CurrentUser):
    active_config()
    session = db.scalar(select(PlaidLinkSession).where(
        PlaidLinkSession.user_id == user.id,
        PlaidLinkSession.nonce_hash == sha256(data.link_nonce.encode()).hexdigest()
    ).with_for_update())
    if session is None or session.consumed or session.expires_at < utcnow():
        raise HTTPException(403, "Link session expired. Start Connect Bank again.")
    # Invalidate challenge even if the provider call fails to avoid replay.
    session.consumed = True
    db.commit()
    response = plaid_request("/item/public_token/exchange", {"public_token": data.public_token})
    token = response.get("access_token")
    plaid_item_id = response.get("item_id")
    if not token or not plaid_item_id:
        raise HTTPException(502, "Plaid did not return a bank connection")
    try:
        if db.scalar(select(PlaidItem.id).where(PlaidItem.plaid_item_id == plaid_item_id)) is not None:
            raise HTTPException(409, "Bank is already connected")
        item = PlaidItem(user_id=user.id, plaid_item_id=plaid_item_id,
                         access_token_encrypted=encrypted(token),
                         institution_name=data.institution_name.strip() or "Linked institution",
                         institution_id=data.institution_id)
        db.add(item)
        db.commit()
        db.refresh(item)
    except Exception:
        db.rollback()
        # If token exchange succeeded but persistence did not, revoke remote access.
        try:
            plaid_request("/item/remove", {"access_token": token})
        except Exception:
            pass
        raise
    # Account fetch can fail temporarily; don't discard a successfully linked Item.
    warning = None
    try:
        response = plaid_request("/accounts/get", {"access_token": token})
        save_accounts(db, item, response.get("accounts", []))
        db.commit()
    except Exception:
        db.rollback()
        warning = "Connected. Account details will be available after Sync."
    return {"connected": True, "connection_id": item.id, "warning": warning}


def fetch_all_transaction_changes(token: str, previous_cursor: str | None):
    """Gather a complete delta before any DB writes. Restart on pagination mutation."""
    for attempt in range(3):
        cursor = previous_cursor or ""
        changes = {"added": [], "modified": [], "removed": []}
        try:
            for _ in range(30):
                response = plaid_request("/transactions/sync", {
                    "access_token": token, "cursor": cursor, "count": 500,
                })
                for kind in changes:
                    changes[kind].extend(response.get(kind) or [])
                next_cursor = response.get("next_cursor")
                if not isinstance(next_cursor, str):
                    raise HTTPException(502, "Plaid returned no transaction cursor yet; retry later")
                cursor = next_cursor
                if not response.get("has_more", False):
                    return changes, cursor
            raise HTTPException(503, "Too many transaction pages; no changes saved")
        except HTTPException as exc:
            if "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION" not in str(exc.detail) or attempt == 2:
                raise
    raise HTTPException(503, "Transactions sync did not complete")


def merge_transactions(db: DB, item: PlaidItem, changes: dict):
    for tx in changes["added"] + changes["modified"]:
        identifier = tx.get("transaction_id")
        account_id = tx.get("account_id")
        if not identifier or not account_id:
            continue
        row = db.scalar(select(PlaidTransaction).where(PlaidTransaction.plaid_transaction_id == identifier))
        if row is not None and row.item_id != item.id:
            raise HTTPException(409, "Transaction belongs to another bank connection")
        if row is None:
            row = PlaidTransaction(item_id=item.id, plaid_transaction_id=identifier)
            db.add(row)
        row.plaid_account_id = str(account_id)[:255]
        row.name = str(tx.get("name") or "Transaction")[:500]
        row.merchant_name = str(tx.get("merchant_name") or "")[:255] or None
        row.amount = safe_balance(tx.get("amount"))
        if row.amount is None:
            raise HTTPException(502, "Plaid transaction missing amount")
        try:
            row.posted_on = date.fromisoformat(str(tx.get("date")))
        except ValueError as exc:
            raise HTTPException(502, "Plaid returned invalid transaction date") from exc
        row.pending = bool(tx.get("pending"))
        category = tx.get("personal_finance_category") or {}
        row.category = str(category.get("primary") or "Uncategorized")[:100]
        row.detailed_category = str(category.get("detailed") or "")[:120] or None
    for removed in changes["removed"]:
        identifier = removed.get("transaction_id")
        if identifier:
            db.execute(delete(PlaidTransaction).where(
                PlaidTransaction.item_id == item.id, PlaidTransaction.plaid_transaction_id == identifier))


def _refresh_item(db: DB, item: PlaidItem) -> None:
    """Fetch balances and new transactions for one connection (no commit)."""
    token = access_token(item)
    account_result = plaid_request("/accounts/get", {"access_token": token})
    # The very first sync may return no transactions while Plaid prepares the Item.
    changes, cursor = fetch_all_transaction_changes(token, item.cursor)
    save_accounts(db, item, account_result.get("accounts") or [])
    merge_transactions(db, item, changes)
    item.cursor = cursor
    item.last_transactions_sync_at = utcnow()
    db.flush()


@router.post("/connections/{connection_id}/sync")
def sync(connection_id: int, db: DB, user: CurrentUser):
    item = for_user(db, user.id, connection_id, lock=True)
    _refresh_item(db, item)
    stats = sync_user_ledger(db, user.id)  # copy counted bank activity into the ledger
    db.commit()
    count = db.scalar(select(PlaidTransaction.id).where(PlaidTransaction.item_id == item.id).limit(1))
    return {"synced": True, "has_transactions": count is not None, "ledger": stats,
            "message": "Bank data refreshed. Bank updates may take a little while to appear."}


AUTO_SYNC_AFTER = timedelta(hours=6)


@router.post("/auto-sync")
def auto_sync(db: DB, user: CurrentUser):
    """Called when the app opens: refresh connections not synced in the last 6 hours."""
    due_before = utcnow() - AUTO_SYNC_AFTER
    items = db.scalars(select(PlaidItem).where(PlaidItem.user_id == user.id).with_for_update(skip_locked=True)).all()
    refreshed, failed = 0, 0
    for item in items:
        last = item.last_transactions_sync_at
        if last is not None and last.replace(tzinfo=last.tzinfo or timezone.utc) > due_before:
            continue
        try:
            with db.begin_nested():
                _refresh_item(db, item)
            refreshed += 1
        except Exception:
            failed += 1  # one unreachable bank must not stop the others; the next open retries
    stats = sync_user_ledger(db, user.id) if items else {}
    db.commit()
    return {"refreshed": refreshed, "failed": failed, "ledger": stats}


class AccountSettings(BaseModel):
    include_in_totals: bool


@router.patch("/accounts/{account_id}")
def account_settings(account_id: int, data: AccountSettings, db: DB, user: CurrentUser):
    """Turn "Count in totals" on or off for one linked account."""
    row = db.scalar(select(PlaidAccount).join(PlaidItem, PlaidItem.id == PlaidAccount.item_id).where(
        PlaidAccount.id == account_id, PlaidItem.user_id == user.id).with_for_update())
    if row is None:
        raise HTTPException(404, "Linked account not found")
    row.include_in_totals = data.include_in_totals
    db.flush()
    stats = sync_user_ledger(db, user.id)
    db.commit()
    return {"id": row.id, "include_in_totals": row.include_in_totals, "ledger": stats}


class BankTransactionEdit(BaseModel):
    category: str | None = Field(default=None, max_length=100)
    hidden: bool | None = None
    reset_category: bool = False


@router.patch("/transactions/{transaction_id}")
def edit_bank_transaction(transaction_id: int, data: BankTransactionEdit, db: DB, user: CurrentUser):
    """Re-categorize or hide a bank transaction. Amounts and dates come from the bank and stay as they are."""
    tx = db.scalar(select(PlaidTransaction).join(PlaidItem, PlaidItem.id == PlaidTransaction.item_id).where(
        PlaidTransaction.id == transaction_id, PlaidItem.user_id == user.id).with_for_update())
    if tx is None:
        raise HTTPException(404, "Bank transaction not found")
    if data.reset_category:
        tx.user_category = None
    elif data.category is not None:
        category = " ".join(data.category.split())
        if not category:
            raise HTTPException(422, "Enter a category")
        tx.user_category = category[:100]
    if data.hidden is not None:
        tx.hidden = data.hidden
    db.flush()
    sync_user_ledger(db, user.id)
    db.commit()
    return _bank_row(tx, None, _account_flags(db, user.id), classify_all(_user_bank_rows(db, user.id)))


def _account_flags(db: DB, user_id: int) -> dict[str, bool]:
    return {a.plaid_account_id: a.include_in_totals for a in db.scalars(
        select(PlaidAccount).join(PlaidItem, PlaidItem.id == PlaidAccount.item_id).where(PlaidItem.user_id == user_id)).all()}


def _user_bank_rows(db: DB, user_id: int) -> list[PlaidTransaction]:
    return db.scalars(select(PlaidTransaction).join(PlaidItem, PlaidItem.id == PlaidTransaction.item_id)
                      .where(PlaidItem.user_id == user_id)).all()


def _bank_row(tx: PlaidTransaction, institution: str | None, included: dict[str, bool],
              kinds: dict[int, tuple[str | None, str]]) -> dict:
    kind, category = kinds[tx.id]
    counted = bool(included.get(tx.plaid_account_id) and kind and not tx.pending and not tx.hidden)
    return {"id": tx.id, "institution": institution, "name": tx.name, "merchant_name": tx.merchant_name,
            "amount": f"{tx.amount:.2f}", "date": tx.posted_on, "pending": tx.pending,
            "category": category, "bank_category": tx.category, "kind": kind or "transfer",
            "hidden": tx.hidden, "counted": counted, "category_changed": tx.user_category is not None}


@router.get("/transactions")
def transactions(db: DB, user: CurrentUser, limit: int = 200):
    if limit < 1 or limit > 1000:
        raise HTTPException(422, "Limit must be between 1 and 1000")
    rows = db.execute(select(PlaidTransaction, PlaidItem.institution_name, PlaidItem.environment).join(
        PlaidItem, PlaidItem.id == PlaidTransaction.item_id).where(
        PlaidItem.user_id == user.id).order_by(
        PlaidTransaction.posted_on.desc(), PlaidTransaction.id.desc()).limit(limit)).all()
    included = _account_flags(db, user.id)
    kinds = classify_all(_user_bank_rows(db, user.id))  # refunds judged against the full history
    return {"transactions": [{**_bank_row(tx, inst, included, kinds), "environment": env} for tx, inst, env in rows],
            "note": "Counted rows also appear in the ledger as bank entries; the rest are shown for reference only."}


@router.delete("/connections/{connection_id}")
def disconnect(connection_id: int, db: DB, user: CurrentUser):
    item = for_user(db, user.id, connection_id, lock=True)
    try:
        plaid_request("/item/remove", {"access_token": access_token(item)})
    except HTTPException as exc:
        # If Plaid no longer knows this connection (expired, already removed, or a
        # sandbox reset), there is nothing left to revoke: remove the local copy anyway.
        if not any(code in str(exc.detail) for code in ("ITEM_NOT_FOUND", "INVALID_ACCESS_TOKEN")):
            raise
    db.delete(item)  # ondelete CASCADE removes cached Plaid accounts/transactions
    db.commit()
    return {"disconnected": True, "note": "Manual accounts and transactions were not changed."}
