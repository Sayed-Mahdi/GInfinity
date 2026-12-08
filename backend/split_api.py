"""G Split: auditable shared-account groups; no bank money is moved or duplicated."""
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from typing import Annotated
import re
from decimal import Decimal, ROUND_DOWN
import hashlib
import secrets
from typing import Literal

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, or_, exists, func
from sqlalchemy.orm import defer

from backend.auth import DB, CurrentUser
from backend.receipt_models import SmartReceipt
from backend.split_models import SplitActivity, SplitExpense, SplitGroup, SplitInvite, SplitMember, SplitSettlement, SplitShare, SplitNotificationCursor

router = APIRouter(prefix="/api/split", tags=["G Split"])
CENT = Decimal("0.01")
MAX_MEMBERS = 25


def cents(amount: Decimal) -> int:
    if not amount.is_finite() or amount != amount.quantize(CENT):
        raise HTTPException(422, "Use valid USD amounts with at most two decimal places.")
    return int(amount * 100)


def fmt(value: int) -> str:
    return f"{Decimal(value) / 100:.2f}"


def allocations(amount: Decimal, method: str, members: list[int], inputs: list[tuple[int, Decimal]],
                rotate: int = 0) -> dict[int, int]:
    """Calculate shares exactly in cents; sum always matches bill amount.

    Leftover cents (and percentage ties) start at position ``rotate`` in the member
    list. Callers pass ``earlier_expenses()`` so the extra cent moves between members
    across bills instead of always landing on the earliest-added member. The web form
    computes the same value from the group's expense list, so its preview matches.
    """
    total = cents(amount)
    if total <= 0:
        raise HTTPException(422, "Amount must be positive.")
    if not members:
        raise HTTPException(422, "Add at least one member.")
    if method == "equal":
        base, extra = divmod(total, len(members))
        start = rotate % len(members)
        return {member: base + ((i - start) % len(members) < extra) for i, member in enumerate(members)}
    if len(inputs) != len(members) or {member for member, _ in inputs} != set(members):
        raise HTTPException(422, "Provide exactly one share per group member.")
    if len(set(member for member, _ in inputs)) != len(inputs):
        raise HTTPException(422, "Each member may appear only once.")
    given = {member: value for member, value in inputs}
    if method == "custom":
        if any(value < 0 for value in given.values()):
            raise HTTPException(422, "Custom shares cannot be negative.")
        result = {member: cents(given[member]) for member in members}
        if sum(result.values()) != total:
            raise HTTPException(422, "Custom shares must add up to the exact bill total.")
        return result
    if method == "percentage":
        if any(value < 0 or value > 100 or value != value.quantize(CENT) for value in given.values()):
            raise HTTPException(422, "Use percentages from 0 to 100 with at most two decimal places.")
        if sum(given.values(), Decimal(0)) != Decimal(100):
            raise HTTPException(422, "Percentages must total exactly 100%.")
        raw = {member: Decimal(total) * given[member] / Decimal(100) for member in members}
        result = {member: int(raw[member].to_integral_value(rounding=ROUND_DOWN)) for member in members}
        remaining = total - sum(result.values())
        # Largest remainder distributes leftover cents without bias toward one person.
        start = rotate % len(members)
        order = sorted(enumerate(members), key=lambda entry: (-(raw[entry[1]] - result[entry[1]]), (entry[0] - start) % len(members)))
        for _, member in order[:remaining]:
            result[member] += 1
        return result
    raise HTTPException(422, "Unsupported split method.")


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    your_name: str = Field(default="You", min_length=1, max_length=80)
    people: list[str] = Field(default_factory=list, max_length=24)


class GroupEdit(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class MemberCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class ShareInput(BaseModel):
    member_id: int = Field(gt=0)
    value: Decimal = Field(ge=0, max_digits=18, decimal_places=2)


class ExpenseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    spent_on: date
    paid_by_id: int = Field(gt=0)
    method: Literal["equal", "custom", "percentage"] = "equal"
    shares: list[ShareInput] = Field(default_factory=list, max_length=25)
    receipt_id: int | None = Field(default=None, gt=0)
    remove_receipt: bool = False


class ExpenseEdit(ExpenseCreate):
    revision: int = Field(ge=1)


class InviteCreate(BaseModel):
    member_id: int = Field(gt=0)


class InviteJoin(BaseModel):
    code: str = Field(min_length=16, max_length=160)


class SettlementCreate(BaseModel):
    from_member_id: int = Field(gt=0)
    to_member_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    settled_on: date
    note: str | None = Field(default=None, max_length=200)


def earlier_expenses(db, group_id: int, expense_id: int | None) -> int:
    """How many expenses in the group were created before this one (all of them for a new one)."""
    query = select(func.count(SplitExpense.id)).where(SplitExpense.group_id == group_id)
    if expense_id is not None:
        query = query.where(SplitExpense.id < expense_id)
    return int(db.scalar(query) or 0)


def owned_group(db, group_id: int, user_id: int, lock: bool = False) -> SplitGroup:
    linked = select(SplitMember.id).where(SplitMember.group_id == SplitGroup.id, SplitMember.user_id == user_id).exists()
    query = select(SplitGroup).where(SplitGroup.id == group_id, or_(SplitGroup.user_id == user_id, linked))
    if lock:
        query = query.with_for_update()
    group = db.scalar(query)
    if group is None:
        raise HTTPException(404, "Split group not found.")
    return group


def members_for(db, group_id: int) -> list[SplitMember]:
    return list(db.scalars(select(SplitMember).where(SplitMember.group_id == group_id).order_by(SplitMember.id)).all())


def rows_for(db, group_id: int):
    expenses = list(db.scalars(select(SplitExpense).options(defer(SplitExpense.receipt_file_content)).where(SplitExpense.group_id == group_id).order_by(SplitExpense.spent_on.desc(), SplitExpense.id.desc())).all())
    expense_ids = [row.id for row in expenses]
    shares = list(db.scalars(select(SplitShare).where(SplitShare.expense_id.in_(expense_ids))).all()) if expense_ids else []
    settlements = list(db.scalars(select(SplitSettlement).where(SplitSettlement.group_id == group_id).order_by(SplitSettlement.settled_on.desc(), SplitSettlement.id.desc())).all())
    return expenses, shares, settlements


def compute_balances(members: list[int], expenses, shares, settlements) -> dict[int, int]:
    balances = {member: 0 for member in members}
    for expense in expenses:
        balances[expense.paid_by_id] += cents(expense.amount)
    for share in shares:
        balances[share.member_id] -= cents(share.amount)
    for settlement in settlements:
        balances[settlement.from_member_id] += cents(settlement.amount)
        balances[settlement.to_member_id] -= cents(settlement.amount)
    return balances


def suggest_settlements(balances: dict[int, int]) -> list[dict]:
    debts = [[mid, -value] for mid, value in balances.items() if value < 0]
    credits = [[mid, value] for mid, value in balances.items() if value > 0]
    debts.sort(key=lambda row: (-row[1], row[0]))
    credits.sort(key=lambda row: (-row[1], row[0]))
    suggestions = []
    i = j = 0
    while i < len(debts) and j < len(credits):
        amount = min(debts[i][1], credits[j][1])
        suggestions.append({"from_member_id": debts[i][0], "to_member_id": credits[j][0], "amount": fmt(amount)})
        debts[i][1] -= amount
        credits[j][1] -= amount
        if not debts[i][1]:
            i += 1
        if not credits[j][1]:
            j += 1
    return suggestions


def actor_name(db, group: SplitGroup, user_id: int) -> str:
    actor = db.scalar(select(SplitMember.name).where(SplitMember.group_id == group.id, SplitMember.user_id == user_id))
    return actor or "A member"


def record_activity(db, group: SplitGroup, user_id: int, action: str, summary: str,
                    expense_id: int | None = None, before: dict | None = None, after: dict | None = None):
    db.add(SplitActivity(group_id=group.id, actor_user_id=user_id,
                         actor_name=actor_name(db, group, user_id), action=action,
                         summary=summary[:300], expense_id=expense_id, before=before, after=after))


def snapshot(db, expense: SplitExpense) -> dict:
    shares = db.scalars(select(SplitShare).where(SplitShare.expense_id == expense.id).order_by(SplitShare.member_id)).all()
    return {"title": expense.title, "amount": str(expense.amount), "spent_on": expense.spent_on.isoformat(),
            "receipt_id": expense.receipt_id, "receipt_filename": expense.receipt_filename,
            "receipt_uploaded_at": expense.receipt_uploaded_at.isoformat() if expense.receipt_uploaded_at else None,
            "paid_by_id": expense.paid_by_id, "method": expense.split_method,
            "shares": [{"member_id": x.member_id, "amount": str(x.amount)} for x in shares]}


def validate_receipt(db, receipt_id: int | None, amount: Decimal, group_id: int, user_id: int,
                     existing_expense_id: int | None = None):
    """Find an owned receipt to explicitly share. The bill may include tips or discounts."""
    if receipt_id is None:
        return None
    receipt = db.scalar(select(SmartReceipt).where(SmartReceipt.id == receipt_id, SmartReceipt.user_id == user_id))
    if receipt is None:
        raise HTTPException(404, "Receipt not found in your workspace.")
    other = db.scalar(select(SplitExpense.id).where(SplitExpense.group_id == group_id,
                     SplitExpense.receipt_id == receipt_id, SplitExpense.id != (existing_expense_id or -1)).limit(1))
    if other is not None:
        raise HTTPException(409, "This receipt is already included in this group.")
    return receipt


MIME_TYPES = {".jpg": ("image/jpeg", b"\xff\xd8\xff"),
              ".jpeg": ("image/jpeg", b"\xff\xd8\xff"),
              ".png": ("image/png", b"\x89PNG\r\n\x1a\n"),
              ".pdf": ("application/pdf", b"%PDF-")}
MAX_RECEIPT_BYTES = 5 * 1024 * 1024


async def read_split_upload(file: UploadFile) -> tuple[bytes, str, str]:
    """Bound size and verify content signature, not just the file extension."""
    try:
        content = await file.read(MAX_RECEIPT_BYTES + 1)
    finally:
        await file.close()
    if not content or len(content) > MAX_RECEIPT_BYTES:
        raise HTTPException(413, "Choose a receipt smaller than 5 MB.")
    filename = Path(file.filename or "receipt").name[:140]
    ext = Path(filename).suffix.lower()
    if ext == ".webp":
        valid = content.startswith(b"RIFF") and content[8:12] == b"WEBP"
        mime = "image/webp"
    else:
        item = MIME_TYPES.get(ext)
        valid = bool(item and content.startswith(item[1]))
        mime = item[0] if item else ""
    if not valid:
        raise HTTPException(422, "Upload an actual JPG, PNG, WEBP, or PDF receipt.")
    return content, mime, filename


def set_receipt_copy(expense: SplitExpense, content: bytes, mime: str, filename: str, user_id: int):
    expense.receipt_file_content = content
    expense.receipt_file_mime = mime
    expense.receipt_filename = filename
    expense.receipt_uploaded_by_user_id = user_id
    expense.receipt_uploaded_at = datetime.now(timezone.utc)


def clear_receipt_copy(expense: SplitExpense):
    expense.receipt_file_content = None
    expense.receipt_file_mime = None
    expense.receipt_filename = None
    expense.receipt_uploaded_by_user_id = None
    expense.receipt_uploaded_at = None


def copy_personal_receipt(expense: SplitExpense, receipt, user_id: int):
    """Explicit selection grants only this group a copy, never the private vault."""
    if receipt and getattr(receipt, "file_content", None) and getattr(receipt, "file_mime", None):
        mime = receipt.file_mime
        ext = {"image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "application/pdf":"pdf"}.get(mime)
        if ext:
            set_receipt_copy(expense, bytes(receipt.file_content), mime, f"receipt-{receipt.id}.{ext}", user_id)
        else:
            clear_receipt_copy(expense)
    else:
        clear_receipt_copy(expense)


def optionally_save_personal_receipt(db, user_id: int, expense_data: ExpenseCreate,
                                     content: bytes, mime: str) -> int:
    """Optional receipt-only personal copy; never creates an expense transaction."""
    digest = sha256(content).hexdigest()
    existing = db.scalar(select(SmartReceipt.id).where(SmartReceipt.user_id == user_id,
                          SmartReceipt.sha256 == digest))
    if existing is not None:
        return existing
    receipt = SmartReceipt(user_id=user_id, sha256=digest, merchant=expense_data.title.strip()[:120],
                           purchase_date=expense_data.spent_on, total=expense_data.amount,
                           tax=None, category="Shared expense", note="Uploaded from G Split",
                           transaction_id=None, file_content=content, file_mime=mime, items=[])
    db.add(receipt)
    db.flush()
    return receipt.id


def view_group(db, group: SplitGroup, user_id: int) -> dict:
    members = members_for(db, group.id)
    expenses, shares, settlements = rows_for(db, group.id)
    balance = compute_balances([m.id for m in members], expenses, shares, settlements)
    by_expense: dict[int, list[dict]] = {e.id: [] for e in expenses}
    for share in shares:
        by_expense[share.expense_id].append({"member_id": share.member_id, "amount": fmt(cents(share.amount))})
    activities = db.scalars(select(SplitActivity).where(SplitActivity.group_id == group.id)
                            .order_by(SplitActivity.id.desc()).limit(35)).all()
    cursor = db.scalar(select(SplitNotificationCursor).where(
        SplitNotificationCursor.group_id == group.id, SplitNotificationCursor.user_id == user_id))
    watermark = cursor.cleared_through_activity_id if cursor else 0
    unread_query = (SplitActivity.group_id == group.id, SplitActivity.id > watermark)
    unread = db.scalars(select(SplitActivity).where(*unread_query).order_by(SplitActivity.id.desc()).limit(30)).all()
    unread_count = db.scalar(select(func.count(SplitActivity.id)).where(*unread_query)) or 0
    edited_names = {m.user_id: m.name for m in members if m.user_id is not None}
    return {
        "id": group.id, "name": group.name, "created_at": group.created_at.isoformat(),
        "is_owner": group.user_id == user_id,
        "unread_count": unread_count,
        "notifications": [{"id": a.id, "actor": a.actor_name, "action": a.action,
                            "summary": a.summary, "at": a.occurred_at.isoformat()}
                           for a in unread],
        "activity": [{"id": a.id, "action": a.action, "actor": a.actor_name,
                      "summary": a.summary, "expense_id": a.expense_id,
                      "before": a.before, "after": a.after,
                      "at": a.occurred_at.isoformat()} for a in activities],
        "members": [{"id": m.id, "name": m.name, "is_self": m.user_id == user_id,
                     "is_linked": m.user_id is not None, "balance": fmt(balance[m.id])} for m in members],
        "expenses": [{"id": e.id, "title": e.title, "amount": fmt(cents(e.amount)), "spent_on": e.spent_on.isoformat(),
                      "paid_by_id": e.paid_by_id, "receipt_id": e.receipt_id, "method": e.split_method,
                      "has_group_receipt": bool(e.receipt_file_mime),
                      "receipt_filename": e.receipt_filename,
                      "receipt_uploaded_by": edited_names.get(e.receipt_uploaded_by_user_id, "A member") if e.receipt_uploaded_by_user_id else None,
                      "receipt_uploaded_at": e.receipt_uploaded_at.isoformat() if e.receipt_uploaded_at else None,
                      "shares": by_expense[e.id], "revision": e.revision,
                      "edited_at": e.edited_at.isoformat() if e.edited_at else None,
                      "edited_by": edited_names.get(e.edited_by_user_id, "A member") if e.edited_at else None} for e in expenses],
        "settlements": [{"id": s.id, "from_member_id": s.from_member_id, "to_member_id": s.to_member_id,
                         "amount": fmt(cents(s.amount)), "settled_on": s.settled_on.isoformat(), "note": s.note} for s in settlements],
        "suggestions": suggest_settlements(balance),
        "total_expenses": fmt(sum((cents(e.amount) for e in expenses), 0)),
    }


@router.get("/groups")
def list_groups(db: DB, user: CurrentUser):
    linked = select(SplitMember.id).where(SplitMember.group_id == SplitGroup.id, SplitMember.user_id == user.id).exists()
    groups = db.scalars(select(SplitGroup).where(or_(SplitGroup.user_id == user.id, linked))
                        .order_by(SplitGroup.id.desc()).limit(100)).all()
    return [{"id": group.id, "name": group.name, "created_at": group.created_at.isoformat()} for group in groups]


@router.post("/groups", status_code=201)
def create_group(data: GroupCreate, db: DB, user: CurrentUser):
    names = [data.your_name.strip(), *(name.strip() for name in data.people)]
    if not data.name.strip() or any(not name for name in names):
        raise HTTPException(422, "Group and member names cannot be empty.")
    if len(names) > MAX_MEMBERS or len({name.casefold() for name in names}) != len(names):
        raise HTTPException(422, "Use unique member names (up to 25 per group).")
    group = SplitGroup(user_id=user.id, name=data.name.strip())
    db.add(group)
    db.flush()
    for i, name in enumerate(names):
        db.add(SplitMember(group_id=group.id, name=name, is_self=(i == 0), user_id=(user.id if i == 0 else None)))
    record_activity(db, group, user.id, "group_created", f"Created group {group.name}")
    db.commit()
    return view_group(db, group, user.id)


@router.patch("/groups/{group_id}")
def edit_group(group_id: int, data: GroupEdit, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if group.user_id != user.id:
        raise HTTPException(403, "Only the group creator can edit group details.")
    name = data.name.strip()
    if not name:
        raise HTTPException(422, "Enter a group name.")
    if name != group.name:
        previous = group.name
        group.name = name
        record_activity(db, group, user.id, "group_renamed", f"Renamed group from {previous} to {name}",
                        before={"name": previous}, after={"name": name})
        db.commit()
    return view_group(db, group, user.id)


@router.post("/groups/{group_id}/notifications/clear")
def clear_notifications(group_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    latest = db.scalar(select(func.max(SplitActivity.id)).where(SplitActivity.group_id == group.id)) or 0
    cursor = db.scalar(select(SplitNotificationCursor).where(
        SplitNotificationCursor.group_id == group.id, SplitNotificationCursor.user_id == user.id).with_for_update())
    if cursor is None:
        cursor = SplitNotificationCursor(group_id=group.id, user_id=user.id,
                                         cleared_through_activity_id=latest)
        db.add(cursor)
    else:
        cursor.cleared_through_activity_id = max(cursor.cleared_through_activity_id, latest)
    db.commit()
    return view_group(db, group, user.id)


@router.get("/groups/{group_id}")
def get_group(group_id: int, db: DB, user: CurrentUser):
    return view_group(db, owned_group(db, group_id, user.id), user.id)


@router.post("/groups/{group_id}/members", status_code=201)
def add_member(group_id: int, data: MemberCreate, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if group.user_id != user.id:
        raise HTTPException(403, "Only the group creator can add or invite members.")
    members = members_for(db, group.id)
    name = data.name.strip()
    if not name or len(name) > 80:
        raise HTTPException(422, "Enter a member name up to 80 characters.")
    if len(members) >= MAX_MEMBERS or any(m.name.casefold() == name.casefold() for m in members):
        raise HTTPException(422, "Member already exists or group is full (25 max).")
    db.add(SplitMember(group_id=group.id, name=name))
    record_activity(db, group, user.id, "member_added", f"Added member {name}")
    db.commit()
    return view_group(db, group, user.id)


def _create_expense(group_id: int, data: ExpenseCreate, db, user,
                    uploaded: tuple[bytes, str, str] | None = None, save_to_vault: bool = False):
    group = owned_group(db, group_id, user.id, lock=True)
    member_ids = [m.id for m in members_for(db, group.id)]
    if data.paid_by_id not in member_ids:
        raise HTTPException(422, "Payer must belong to this group.")
    if not data.title.strip():
        raise HTTPException(422, "Enter an expense description.")
    share_values = allocations(data.amount, data.method, member_ids, [(s.member_id, s.value) for s in data.shares],
                               rotate=earlier_expenses(db, group.id, None))
    receipt = validate_receipt(db, data.receipt_id, data.amount, group.id, user.id)
    expense = SplitExpense(group_id=group.id, paid_by_id=data.paid_by_id, receipt_id=data.receipt_id,
                           title=data.title.strip(), amount=data.amount, spent_on=data.spent_on, split_method=data.method)
    db.add(expense)
    if uploaded:
        content, mime, filename = uploaded
        set_receipt_copy(expense, content, mime, filename, user.id)
        if save_to_vault:
            # An uploaded group attachment and a private vault copy are distinct.
            # Reusing an existing private receipt ID here can falsely trigger the
            # duplicate check when that private receipt is already used elsewhere
            # in the group. Keep receipt_id for explicit "Use saved receipt" only.
            optionally_save_personal_receipt(db, user.id, data, content, mime)
    elif receipt:
        copy_personal_receipt(expense, receipt, user.id)
    db.flush()
    for member_id, share in share_values.items():
        db.add(SplitShare(expense_id=expense.id, member_id=member_id, amount=Decimal(share) / 100))
    record_activity(db, group, user.id, "expense_created", f"Added {expense.title} ({fmt(cents(expense.amount))})",
                    expense.id, after=snapshot(db, expense))
    db.commit()
    return view_group(db, group, user.id)


@router.post("/groups/{group_id}/expenses", status_code=201)
def create_expense(group_id: int, data: ExpenseCreate, db: DB, user: CurrentUser):
    return _create_expense(group_id, data, db, user)


@router.post("/groups/{group_id}/expenses/upload", status_code=201)
async def create_uploaded_expense(group_id: int, data: Annotated[str, Form(...)],
                                  file: Annotated[UploadFile, File(...)], db: DB, user: CurrentUser,
                                  save_to_vault: bool = Form(False)):
    try:
        payload = ExpenseCreate.model_validate_json(data)
    except Exception as exc:
        raise HTTPException(422, "Review the expense details and try again.") from exc
    uploaded = await read_split_upload(file)
    return _create_expense(group_id, payload, db, user, uploaded, save_to_vault)


def _update_expense(group_id: int, expense_id: int, data: ExpenseEdit, db, user,
                    uploaded: tuple[bytes, str, str] | None = None, save_to_vault: bool = False):
    group = owned_group(db, group_id, user.id, lock=True)
    expense = db.scalar(select(SplitExpense).where(SplitExpense.group_id == group.id,
                                                  SplitExpense.id == expense_id).with_for_update())
    if expense is None:
        raise HTTPException(404, "Split expense not found.")
    if expense.revision != data.revision:
        raise HTTPException(409, "This expense changed since you opened it. Refresh the group before editing again.")
    members = [m.id for m in members_for(db, group.id)]
    if data.paid_by_id not in members or not data.title.strip():
        raise HTTPException(422, "Enter a title and select a payer from this group.")
    amounts = allocations(data.amount, data.method, members, [(x.member_id, x.value) for x in data.shares],
                          rotate=earlier_expenses(db, group.id, expense.id))
    before = snapshot(db, expense)
    old_shares = {x["member_id"]: cents(Decimal(x["amount"])) for x in before["shares"]}
    if (data.method == "equal" and expense.split_method == "equal" and cents(data.amount) == cents(expense.amount)
            and set(old_shares) == set(members) and sum(old_shares.values()) == cents(data.amount)):
        # Same equal split as before: keep the stored shares, so editing a title or date on an
        # expense created before cent rotation never moves a cent or counts as a balance change.
        amounts = old_shares
    balances_changed = (cents(data.amount) != cents(expense.amount) or data.paid_by_id != expense.paid_by_id
                        or amounts != old_shares)
    if balances_changed and db.scalar(select(SplitSettlement.id).where(SplitSettlement.group_id == group.id).limit(1)) is not None:
        raise HTTPException(409, "A repayment is already recorded. Undo repayments before changing amounts, payer or shares.")
    new_receipt = None
    if data.receipt_id is not None and data.receipt_id != expense.receipt_id and not uploaded:
        new_receipt = validate_receipt(db, data.receipt_id, data.amount, group.id, user.id, expense.id)
    expense.title = data.title.strip()
    expense.amount = data.amount
    expense.spent_on = data.spent_on
    expense.paid_by_id = data.paid_by_id
    expense.split_method = data.method
    expense.receipt_id = data.receipt_id
    if uploaded:
        content, mime, filename = uploaded
        set_receipt_copy(expense, content, mime, filename, user.id)
        # Uploading a new group attachment never implicitly links an existing
        # personal SmartReceipt to the split expense. The checkbox is optional
        # archival only, not a request to reuse the saved-receipt ID.
        expense.receipt_id = None
        if save_to_vault:
            optionally_save_personal_receipt(db, user.id, data, content, mime)
    elif new_receipt:
        copy_personal_receipt(expense, new_receipt, user.id)
    elif data.remove_receipt or (before.get("receipt_id") is not None and data.receipt_id is None):
        clear_receipt_copy(expense)
    for old in db.scalars(select(SplitShare).where(SplitShare.expense_id == expense.id)).all():
        db.delete(old)
    db.flush()
    for mid, amount in amounts.items():
        db.add(SplitShare(expense_id=expense.id, member_id=mid, amount=Decimal(amount)/100))
    db.flush()
    after = snapshot(db, expense)
    if after == before:
        return view_group(db, group, user.id)
    expense.revision += 1
    expense.edited_by_user_id = user.id
    expense.edited_at = datetime.now(timezone.utc)
    record_activity(db, group, user.id, "expense_edited", f"Edited {expense.title} (revision {expense.revision})",
                    expense.id, before=before, after=after)
    db.commit()
    return view_group(db, group, user.id)


@router.put("/groups/{group_id}/expenses/{expense_id}")
def update_expense(group_id: int, expense_id: int, data: ExpenseEdit, db: DB, user: CurrentUser):
    return _update_expense(group_id, expense_id, data, db, user)


@router.put("/groups/{group_id}/expenses/{expense_id}/upload")
async def update_uploaded_expense(group_id: int, expense_id: int, data: Annotated[str, Form(...)],
                                  file: Annotated[UploadFile, File(...)], db: DB, user: CurrentUser,
                                  save_to_vault: bool = Form(False)):
    try:
        payload = ExpenseEdit.model_validate_json(data)
    except Exception as exc:
        raise HTTPException(422, "Review the expense details and try again.") from exc
    uploaded = await read_split_upload(file)
    return _update_expense(group_id, expense_id, payload, db, user, uploaded, save_to_vault)


@router.get("/groups/{group_id}/expenses/{expense_id}/receipt")
def group_receipt_file(group_id: int, expense_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id)
    expense = db.scalar(select(SplitExpense).where(SplitExpense.group_id == group.id,
                                                   SplitExpense.id == expense_id))
    if expense is None or not expense.receipt_file_content or not expense.receipt_file_mime:
        raise HTTPException(404, "No receipt attachment available for this expense.")
    mime = expense.receipt_file_mime
    ext = {"image/jpeg":"jpg", "image/png":"png", "image/webp":"webp", "application/pdf":"pdf"}.get(mime)
    if ext is None:
        raise HTTPException(415, "Unsupported receipt type.")
    return Response(content=bytes(expense.receipt_file_content), media_type=mime,
                    headers={"Content-Disposition":f'attachment; filename="g-split-receipt-{expense.id}.{ext}"',
                             "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
                             "Content-Security-Policy":"sandbox"})


@router.delete("/groups/{group_id}/expenses/{expense_id}")
def delete_expense(group_id: int, expense_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    expense = db.scalar(select(SplitExpense).where(SplitExpense.group_id == group.id, SplitExpense.id == expense_id))
    if expense is None:
        raise HTTPException(404, "Split expense not found.")
    if db.scalar(select(SplitSettlement.id).where(SplitSettlement.group_id == group.id).limit(1)) is not None:
        raise HTTPException(409, "This group has recorded settlements. Remove those first before deleting an expense.")
    before = snapshot(db, expense)
    record_activity(db, group, user.id, "expense_deleted", f"Removed {expense.title}", expense.id, before=before)
    for row in db.scalars(select(SplitShare).where(SplitShare.expense_id == expense.id)).all():
        db.delete(row)
    db.flush()  # Let ORM delete child rows before DB cascades the parent.
    db.delete(expense)
    db.commit()
    return view_group(db, group, user.id)


@router.post("/groups/{group_id}/settlements", status_code=201)
def create_settlement(group_id: int, data: SettlementCreate, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    member_ids = [m.id for m in members_for(db, group.id)]
    if data.from_member_id not in member_ids or data.to_member_id not in member_ids or data.from_member_id == data.to_member_id:
        raise HTTPException(422, "Choose two different group members.")
    expenses, shares, settlements = rows_for(db, group.id)
    balance = compute_balances(member_ids, expenses, shares, settlements)
    amount = cents(data.amount)
    if not (balance[data.from_member_id] < 0 and balance[data.to_member_id] > 0 and
            amount <= min(-balance[data.from_member_id], balance[data.to_member_id])):
        raise HTTPException(422, "Repayment exceeds what the payer owes or the recipient is owed.")
    db.add(SplitSettlement(group_id=group.id, from_member_id=data.from_member_id, to_member_id=data.to_member_id,
                           amount=data.amount, settled_on=data.settled_on, note=(data.note or "").strip() or None))
    record_activity(db, group, user.id, "repayment_recorded", f"Recorded repayment of {fmt(amount)}")
    db.commit()
    return view_group(db, group, user.id)


@router.delete("/groups/{group_id}/settlements/{settlement_id}")
def delete_settlement(group_id: int, settlement_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    settlement = db.scalar(select(SplitSettlement).where(SplitSettlement.group_id == group.id, SplitSettlement.id == settlement_id))
    if settlement is None:
        raise HTTPException(404, "Settlement not found.")
    record_activity(db, group, user.id, "repayment_reversed", f"Reversed repayment of {fmt(cents(settlement.amount))}")
    db.delete(settlement)
    db.commit()
    return view_group(db, group, user.id)


@router.delete("/groups/{group_id}")
def delete_empty_group(group_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if group.user_id != user.id:
        raise HTTPException(403, "Only the group creator can remove the group.")
    if db.scalar(select(SplitExpense.id).where(SplitExpense.group_id == group.id).limit(1)) or db.scalar(select(SplitSettlement.id).where(SplitSettlement.group_id == group.id).limit(1)):
        raise HTTPException(409, "Remove expenses and settlements before deleting this group.")
    if any(m.user_id is not None and m.user_id != user.id for m in members_for(db, group.id)):
        raise HTTPException(409, "Disconnect linked members before deleting this empty group.")
    for member in members_for(db, group.id):
        db.delete(member)
    db.delete(group)
    db.commit()
    return {"deleted": True, "id": group_id}


@router.post("/groups/{group_id}/invites", status_code=201)
def create_invite(group_id: int, data: InviteCreate, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if group.user_id != user.id:
        raise HTTPException(403, "Only the group creator can invite members.")
    member = db.scalar(select(SplitMember).where(SplitMember.group_id == group.id, SplitMember.id == data.member_id))
    if member is None or member.user_id is not None:
        raise HTTPException(422, "Select an unlinked group member to invite.")
    code = secrets.token_urlsafe(32)
    expiry = datetime.now(timezone.utc) + timedelta(days=7)
    db.add(SplitInvite(group_id=group.id, target_member_id=member.id, token_hash=hashlib.sha256(code.encode()).hexdigest(),
                       created_by_user_id=user.id, expires_at=expiry))
    record_activity(db, group, user.id, "invite_created", f"Created an invitation for {member.name}")
    db.commit()
    return {"code": code, "member_name": member.name, "expires_at": expiry.isoformat(),
            "message": "Single-use invite valid for seven days. Share the link privately."}


@router.post("/join", status_code=200)
def join_invite(data: InviteJoin, db: DB, user: CurrentUser):
    invite = db.scalar(select(SplitInvite).where(SplitInvite.token_hash == hashlib.sha256(data.code.encode()).hexdigest()).with_for_update())
    if invite is None or invite.claimed_at is not None:
        raise HTTPException(404, "Invite invalid or already used.")
    now = datetime.now(timezone.utc)
    expiry = invite.expires_at.replace(tzinfo=timezone.utc) if invite.expires_at.tzinfo is None else invite.expires_at
    if expiry <= now:
        raise HTTPException(410, "Invite expired. Ask the group owner for a new one.")
    group = db.scalar(select(SplitGroup).where(SplitGroup.id == invite.group_id).with_for_update())
    member = db.scalar(select(SplitMember).where(SplitMember.id == invite.target_member_id, SplitMember.group_id == invite.group_id))
    if group is None or member is None or member.user_id is not None:
        raise HTTPException(409, "This member slot is no longer available.")
    if group.user_id == user.id or db.scalar(select(SplitMember.id).where(SplitMember.group_id == group.id, SplitMember.user_id == user.id)):
        raise HTTPException(409, "You're already part of this group.")
    # A new member receives notifications from joining onward, not historical alerts.
    latest = db.scalar(select(func.max(SplitActivity.id)).where(SplitActivity.group_id == group.id)) or 0
    existing_cursor = db.scalar(select(SplitNotificationCursor).where(
        SplitNotificationCursor.group_id == group.id, SplitNotificationCursor.user_id == user.id))
    if existing_cursor is None:
        db.add(SplitNotificationCursor(group_id=group.id, user_id=user.id,
                                       cleared_through_activity_id=latest))
    else:
        existing_cursor.cleared_through_activity_id = max(existing_cursor.cleared_through_activity_id, latest)
    member.user_id = user.id
    invite.claimed_by_user_id = user.id
    invite.claimed_at = now
    record_activity(db, group, user.id, "member_joined", f"{member.name} joined with a StalkMoney account")
    db.commit()
    return view_group(db, group, user.id)


@router.post("/groups/{group_id}/members/{member_id}/disconnect")
def disconnect_member(group_id: int, member_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if group.user_id != user.id:
        raise HTTPException(403, "Only the group creator can disconnect accounts.")
    member = db.scalar(select(SplitMember).where(SplitMember.group_id == group.id, SplitMember.id == member_id))
    if member is None:
        raise HTTPException(404, "Member not found.")
    if member.user_id is None or member.user_id == group.user_id:
        raise HTTPException(422, "Choose a connected member other than the group creator.")
    name = member.name
    member.user_id = None
    # Existing unclaimed links for this slot must not grant access again.
    for pending in db.scalars(select(SplitInvite).where(SplitInvite.group_id == group.id,
                              SplitInvite.target_member_id == member.id, SplitInvite.claimed_at.is_(None))).all():
        pending.expires_at = datetime.now(timezone.utc)
    record_activity(db, group, user.id, "member_disconnected", f"Disconnected {name}'s account")
    db.commit()
    return view_group(db, group, user.id)
