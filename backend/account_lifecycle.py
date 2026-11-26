"""V2.20 manual-account archive and explicit permanent erasure.

Sandbox Plaid Items are never modified by this router. No implicit cascades:
anything outside the examined ledger dependencies blocks the destructive route.
"""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from backend.auth import DB, CurrentUser

router = APIRouter(prefix="/api/account-lifecycle", tags=["manual-account-lifecycle"])


class PermanentDeleteInput(BaseModel):
    confirm: str
    account_name: str = Field(min_length=1, max_length=100)
    transaction_count: int = Field(ge=0)
    transfer_count: int = Field(ge=0)
    import_count: int = Field(ge=0)


def _account(db, user_id: int, account_id: int, *, lock=False):
    suffix = " FOR UPDATE" if lock else ""
    row = db.execute(text("SELECT id, name, archived_at FROM accounts WHERE id=:id AND user_id=:uid" + suffix),
                     {"id": account_id, "uid": user_id}).mappings().first()
    if row is None:
        raise HTTPException(status_code=404, detail="Manual account not found")
    return row


def _counts(db, user_id: int, account_id: int):
    p = {"id": account_id, "uid": user_id}
    t = db.execute(text("SELECT COUNT(*) FROM transactions WHERE user_id=:uid AND account_id=:id"), p).scalar_one()
    x = db.execute(text("SELECT COUNT(*) FROM account_transfers WHERE user_id=:uid AND (source_account_id=:id OR destination_account_id=:id)"),p).scalar_one()
    imp = db.execute(text("SELECT COUNT(*) FROM import_receipts WHERE user_id=:uid AND account_id=:id"),p).scalar_one()
    other = db.execute(text("""
        SELECT a.id, a.name, COUNT(*) AS transfers
        FROM account_transfers t JOIN accounts a ON a.id =
          CASE WHEN t.source_account_id = :id THEN t.destination_account_id ELSE t.source_account_id END
        WHERE t.user_id=:uid AND a.user_id=:uid AND (t.source_account_id=:id OR t.destination_account_id=:id)
        GROUP BY a.id,a.name ORDER BY a.name, a.id
    """), p).mappings().all()
    return {"transaction_count": t, "transfer_count": x, "import_count": imp,
            "affected_accounts": [dict(row) for row in other]}


@router.get("/archived")
def archived_manual_accounts(db: DB, user: CurrentUser):
    ids = db.execute(text("SELECT id FROM accounts WHERE user_id=:uid AND archived_at IS NOT NULL ORDER BY id"),
                     {"uid": user.id}).scalars().all()
    return {"archived_ids": ids}


@router.get("/{account_id}/impact")
def deletion_impact(account_id: int, db: DB, user: CurrentUser):
    a = _account(db, user.id, account_id)
    return {"name": a["name"], "archived": a["archived_at"] is not None,
            **_counts(db, user.id, account_id)}


@router.post("/{account_id}/archive")
def archive_manual_account(account_id: int, db: DB, user: CurrentUser):
    _account(db, user.id, account_id, lock=True)
    db.execute(text("UPDATE accounts SET archived_at=CURRENT_TIMESTAMP WHERE id=:id AND user_id=:uid AND archived_at IS NULL"),
               {"id":account_id, "uid":user.id})
    db.commit()
    return {"message":"Manual account archived. Its ledger records are preserved.", "account_id":account_id}


@router.post("/{account_id}/restore")
def restore_manual_account(account_id: int, db: DB, user: CurrentUser):
    _account(db, user.id, account_id, lock=True)
    db.execute(text("UPDATE accounts SET archived_at=NULL WHERE id=:id AND user_id=:uid"),
               {"id":account_id, "uid":user.id})
    db.commit()
    return {"message":"Manual account restored.", "account_id":account_id}


def _check_references(db):
    """Fail closed on unknown relations to prevent silent integrity side effects."""
    references = db.execute(text("""
        SELECT conrelid::regclass::text AS dependent, confrelid::regclass::text AS parent
        FROM pg_constraint
        WHERE contype='f'
          AND confrelid IN ('accounts'::regclass, 'transactions'::regclass, 'account_transfers'::regclass)
    """)).mappings().all()
    allowed = {('transactions','accounts'), ('account_transfers','accounts'),
               ('import_receipts','accounts'), ('import_receipts','transactions'),
               ('smart_receipts','transactions')}
    # Ignore schema prefix for pg table names; V2 uses the public schema.
    unexpected = sorted({(r['dependent'].split('.')[-1],r['parent'].split('.')[-1]) for r in references} - allowed)
    if unexpected:
        raise HTTPException(status_code=409, detail="Deletion requires review of additional financial dependencies. Archive this account instead.")


@router.delete("/{account_id}/permanent")
def permanently_delete_manual_account(account_id: int, data: PermanentDeleteInput, db: DB, user: CurrentUser):
    """Scoped transactional purge. A transfer affects TWO accounts; explicit preview required."""
    try:
        a = _account(db, user.id, account_id, lock=True)
        if data.confirm != "DELETE" or a["name"] != data.account_name:
            raise HTTPException(status_code=422, detail="Type DELETE and confirm the exact account name")
        impact = _counts(db, user.id, account_id)
        if any(impact[k] != getattr(data, k) for k in ('transaction_count','transfer_count','import_count')):
            raise HTTPException(status_code=409, detail="Account activity changed. Reopen the deletion confirmation and review the impact again.")
        _check_references(db)
        p={"id":account_id,"uid":user.id}
        # Delete owner-scoped source imports first. Smart receipt files are retained,
        # with their transaction relation becoming NULL via their FK's SET NULL.
        db.execute(text("DELETE FROM import_receipts WHERE user_id=:uid AND account_id=:id"),p)
        db.execute(text("DELETE FROM account_transfers WHERE user_id=:uid AND (source_account_id=:id OR destination_account_id=:id)"),p)
        db.execute(text("DELETE FROM transactions WHERE user_id=:uid AND account_id=:id"),p)
        deleted=db.execute(text("DELETE FROM accounts WHERE user_id=:uid AND id=:id"),p)
        if deleted.rowcount != 1:
            raise HTTPException(status_code=409, detail="Account changed during deletion. Try again.")
        # Clear ID-based budget account selections so a deleted account cannot remain selected.
        pref=db.execute(text("SELECT selected_account_ids FROM planning_budget_preferences WHERE user_id=:uid FOR UPDATE"), {"uid":user.id}).scalar_one_or_none()
        if isinstance(pref,list) and account_id in pref:
            import json
            db.execute(text("UPDATE planning_budget_preferences SET selected_account_ids=CAST(:items AS json) WHERE user_id=:uid"),
                       {"items":json.dumps([v for v in pref if v != account_id]),"uid":user.id})
        db.commit()
        return {"message":"Manual account and its associated ledger records permanently deleted.",
                "account_id":account_id, **impact}
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Database integrity protection blocked deletion. No records were deleted. Archive this account instead.")
    except Exception:
        db.rollback()
        raise
