"""All v0.4 financial account operations are scoped to the authenticated owner."""
from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.account_models import Account, AccountTransfer
from backend.import_models import ImportReceipt
from backend.auth import DB, CurrentUser
from backend.models import Transaction

router = APIRouter(tags=["Accounts and Transfers"])
# Upper bound for one page of ledger rows (transactions or transfers); the default stays 100.
MAX_LIST = 1000


def owned_account(db: Session, account_id: int, user_id: int) -> Account | None:
    return db.scalar(select(Account).where(Account.id == account_id, Account.user_id == user_id))


ARCHIVED_DETAIL = "This account is archived. Restore it from Archived accounts before recording new activity."


def ensure_not_archived(account: Account) -> None:
    """Archived accounts keep their history but accept no new or changed ledger activity."""
    if account.archived_at is not None:
        raise HTTPException(status_code=409, detail=ARCHIVED_DETAIL)


def validate_account(db: Session, account_id: int | None, user_id: int) -> None:
    if account_id is None:
        return
    account = owned_account(db, account_id, user_id)
    if account is None:
        raise HTTPException(status_code=422, detail="Selected account does not exist")
    ensure_not_archived(account)


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    account_type: Literal["checking", "savings", "cash"]
    currency: Literal["USD"] = "USD"
    opening_balance: Decimal = Field(default=Decimal("0.00"), max_digits=18, decimal_places=2)


class AccountResponse(AccountCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    balance: str
    created_at: datetime
    has_activity: bool
    archived: bool = False


def money(value) -> Decimal:
    return Decimal(str(value or 0)).quantize(Decimal("0.01"))


def calculate_balance(db: Session, account: Account) -> Decimal:
    user_id = account.user_id
    # Money in: income and refunds both raise the balance.
    income = money(db.scalar(select(func.sum(Transaction.amount)).where(
        Transaction.user_id == user_id, Transaction.account_id == account.id, Transaction.kind.in_(("income", "refund"))
    )))
    expenses = money(db.scalar(select(func.sum(Transaction.amount)).where(
        Transaction.user_id == user_id, Transaction.account_id == account.id, Transaction.kind == "expense"
    )))
    incoming = money(db.scalar(select(func.sum(AccountTransfer.amount)).where(
        AccountTransfer.user_id == user_id, AccountTransfer.destination_account_id == account.id
    )))
    outgoing = money(db.scalar(select(func.sum(AccountTransfer.amount)).where(
        AccountTransfer.user_id == user_id, AccountTransfer.source_account_id == account.id
    )))
    return money(account.opening_balance) + income - expenses + incoming - outgoing


def account_has_activity(db: Session, account: Account) -> bool:
    # An opening balance is the baseline for all subsequent ledger activity.
    # Never rewrite that baseline once any transaction or transfer references it.
    transaction = db.scalar(select(Transaction.id).where(
        Transaction.user_id == account.user_id, Transaction.account_id == account.id
    ).limit(1))
    transfer = db.scalar(select(AccountTransfer.id).where(
        AccountTransfer.user_id == account.user_id,
        or_(AccountTransfer.source_account_id == account.id,
            AccountTransfer.destination_account_id == account.id)
    ).limit(1))
    imported = db.scalar(select(ImportReceipt.id).where(
        ImportReceipt.user_id == account.user_id,
        ImportReceipt.account_id == account.id
    ).limit(1))
    return transaction is not None or transfer is not None or imported is not None


def account_payload(db: Session, account: Account):
    return dict(id=account.id, name=account.name, account_type=account.account_type,
                currency=account.currency, opening_balance=account.opening_balance,
                created_at=account.created_at, balance=f"{calculate_balance(db, account):.2f}",
                has_activity=account_has_activity(db, account),
                archived=account.archived_at is not None)


@router.post("/api/accounts", response_model=AccountResponse, status_code=201)
def create_account(data: AccountCreate, db: DB, user: CurrentUser):
    account = Account(**data.model_dump(), user_id=user.id)
    db.add(account)
    db.commit()
    db.refresh(account)
    return account_payload(db, account)


@router.get("/api/accounts", response_model=list[AccountResponse])
def list_accounts(db: DB, user: CurrentUser):
    return [account_payload(db, a) for a in db.scalars(
        select(Account).where(Account.user_id == user.id).order_by(Account.id)
    ).all()]


@router.get("/api/accounts/{account_id}", response_model=AccountResponse)
def get_account(account_id: int, db: DB, user: CurrentUser):
    account = owned_account(db, account_id, user.id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    return account_payload(db, account)


class AccountUpdate(BaseModel):
    """Partial edits: owner-only and no silent rewrites of active balance baselines."""
    name: str | None = Field(default=None, min_length=1, max_length=100)
    account_type: Literal["checking", "savings", "cash"] | None = None
    opening_balance: Decimal | None = Field(default=None, max_digits=18, decimal_places=2)

    @model_validator(mode="after")
    def validate_edit(self):
        if not self.model_fields_set:
            raise ValueError("Provide an account field to update")
        if any(getattr(self, key) is None for key in self.model_fields_set):
            raise ValueError("Account fields cannot be null")
        if self.name is not None and not self.name.strip():
            raise ValueError("Account name cannot be blank")
        return self


@router.patch("/api/accounts/{account_id}", response_model=AccountResponse)
def update_account(account_id: int, data: AccountUpdate, db: DB, user: CurrentUser):
    account = owned_account(db, account_id, user.id)
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    changes = data.model_dump(exclude_unset=True)
    if "opening_balance" in changes:
        new_balance = changes["opening_balance"]
        if new_balance != account.opening_balance and account_has_activity(db, account):
            raise HTTPException(status_code=409, detail=(
                "Opening balance cannot be edited after transactions or transfers exist. "
                "You can still edit the account name and type."
            ))
    if "name" in changes:
        changes["name"] = changes["name"].strip()
    for field, value in changes.items():
        setattr(account, field, value)
    db.commit()
    db.refresh(account)
    return account_payload(db, account)


@router.delete("/api/accounts/{account_id}")
def delete_account(account_id: int, db: DB, user: CurrentUser):
    """Delete only an owner's unused account; never orphan financial activity.

    Lock the account row while checking references so concurrent transaction writes
    cannot bypass the check. The DB constraints remain the final defense.
    """
    account = db.scalar(select(Account).where(
        Account.id == account_id, Account.user_id == user.id
    ).with_for_update())
    if account is None:
        raise HTTPException(status_code=404, detail="Account not found")
    if account_has_activity(db, account):
        raise HTTPException(status_code=409, detail=(
            "This account has transactions, transfers, or import history and cannot be deleted. "
            "Keep it to preserve your financial records."
        ))
    db.delete(account)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=(
            "This account is referenced by other financial records and cannot be deleted."
        )) from exc
    return {"message": "Account deleted."}


class TransferCreate(BaseModel):
    source_account_id: int = Field(gt=0)
    destination_account_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    transfer_date: date
    description: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def distinct_accounts(self):
        if self.source_account_id == self.destination_account_id:
            raise ValueError("Source and destination accounts must differ")
        return self


class TransferResponse(TransferCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


@router.post("/api/transfers", response_model=TransferResponse, status_code=201)
def create_transfer(data: TransferCreate, db: DB, user: CurrentUser):
    source = owned_account(db, data.source_account_id, user.id)
    destination = owned_account(db, data.destination_account_id, user.id)
    if source is None or destination is None:
        raise HTTPException(status_code=422, detail="One or both accounts do not exist")
    ensure_not_archived(source)
    ensure_not_archived(destination)
    if source.currency != destination.currency:
        raise HTTPException(status_code=422, detail="Cross-currency transfers are not supported")
    transfer = AccountTransfer(**data.model_dump(), user_id=user.id)
    db.add(transfer)
    db.commit()
    db.refresh(transfer)
    return transfer


@router.get("/api/transfers", response_model=list[TransferResponse])
def list_transfers(db: DB, user: CurrentUser, limit: int = Query(default=100, ge=1, le=MAX_LIST)):
    return db.scalars(select(AccountTransfer).where(AccountTransfer.user_id == user.id)
                      .order_by(AccountTransfer.transfer_date.desc(), AccountTransfer.id.desc()).limit(limit)).all()
