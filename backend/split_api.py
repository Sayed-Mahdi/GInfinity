"""G Split: single-account group splitting with precise cents and owner isolation.

Members are labels within one user's private workspace, not invited or synced users.
No Split expense is automatically posted to the main financial ledger.
"""
from datetime import date
from decimal import Decimal, ROUND_DOWN
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import load_only

from backend.auth import DB, CurrentUser
from backend.receipt_models import SmartReceipt
from backend.split_models import SplitExpense, SplitGroup, SplitMember, SplitSettlement, SplitShare

router = APIRouter(prefix="/api/split", tags=["G Split"])
CENT = Decimal("0.01")
MAX_MEMBERS = 25


def cents(amount: Decimal) -> int:
    if not amount.is_finite() or amount != amount.quantize(CENT):
        raise HTTPException(422, "Use valid USD amounts with at most two decimal places.")
    return int(amount * 100)


def fmt(value: int) -> str:
    return f"{Decimal(value) / 100:.2f}"


def allocations(amount: Decimal, method: str, members: list[int], inputs: list[tuple[int, Decimal]]) -> dict[int, int]:
    """Calculate shares exactly in cents; sum always matches bill amount."""
    total = cents(amount)
    if total <= 0:
        raise HTTPException(422, "Amount must be positive.")
    if not members:
        raise HTTPException(422, "Add at least one member.")
    if method == "equal":
        base, extra = divmod(total, len(members))
        return {member: base + (i < extra) for i, member in enumerate(members)}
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
        order = sorted(enumerate(members), key=lambda entry: (-(raw[entry[1]] - result[entry[1]]), entry[0]))
        for _, member in order[:remaining]:
            result[member] += 1
        return result
    raise HTTPException(422, "Unsupported split method.")


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    your_name: str = Field(default="You", min_length=1, max_length=80)
    people: list[str] = Field(default_factory=list, max_length=24)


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


class SettlementCreate(BaseModel):
    from_member_id: int = Field(gt=0)
    to_member_id: int = Field(gt=0)
    amount: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    settled_on: date
    note: str | None = Field(default=None, max_length=200)


def owned_group(db, group_id: int, user_id: int, lock: bool = False) -> SplitGroup:
    query = select(SplitGroup).where(SplitGroup.id == group_id, SplitGroup.user_id == user_id)
    if lock:
        query = query.with_for_update()
    group = db.scalar(query)
    if group is None:
        raise HTTPException(404, "Split group not found.")
    return group


def members_for(db, group_id: int) -> list[SplitMember]:
    return list(db.scalars(select(SplitMember).where(SplitMember.group_id == group_id).order_by(SplitMember.id)).all())


def rows_for(db, group_id: int):
    expenses = list(db.scalars(select(SplitExpense).where(SplitExpense.group_id == group_id).order_by(SplitExpense.spent_on.desc(), SplitExpense.id.desc())).all())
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


def view_group(db, group: SplitGroup) -> dict:
    members = members_for(db, group.id)
    expenses, shares, settlements = rows_for(db, group.id)
    balance = compute_balances([m.id for m in members], expenses, shares, settlements)
    by_expense: dict[int, list[dict]] = {e.id: [] for e in expenses}
    for share in shares:
        by_expense[share.expense_id].append({"member_id": share.member_id, "amount": fmt(cents(share.amount))})
    return {
        "id": group.id, "name": group.name, "created_at": group.created_at.isoformat(),
        "members": [{"id": m.id, "name": m.name, "is_self": m.is_self, "balance": fmt(balance[m.id])} for m in members],
        "expenses": [{"id": e.id, "title": e.title, "amount": fmt(cents(e.amount)), "spent_on": e.spent_on.isoformat(),
                      "paid_by_id": e.paid_by_id, "receipt_id": e.receipt_id, "method": e.split_method,
                      "shares": by_expense[e.id]} for e in expenses],
        "settlements": [{"id": s.id, "from_member_id": s.from_member_id, "to_member_id": s.to_member_id,
                         "amount": fmt(cents(s.amount)), "settled_on": s.settled_on.isoformat(), "note": s.note} for s in settlements],
        "suggestions": suggest_settlements(balance),
        "total_expenses": fmt(sum((cents(e.amount) for e in expenses), 0)),
    }


@router.get("/groups")
def list_groups(db: DB, user: CurrentUser):
    groups = db.scalars(select(SplitGroup).where(SplitGroup.user_id == user.id).order_by(SplitGroup.id.desc()).limit(100)).all()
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
        db.add(SplitMember(group_id=group.id, name=name, is_self=(i == 0)))
    db.commit()
    return view_group(db, group)


@router.get("/groups/{group_id}")
def get_group(group_id: int, db: DB, user: CurrentUser):
    return view_group(db, owned_group(db, group_id, user.id))


@router.post("/groups/{group_id}/members", status_code=201)
def add_member(group_id: int, data: MemberCreate, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    members = members_for(db, group.id)
    name = data.name.strip()
    if not name or len(name) > 80:
        raise HTTPException(422, "Enter a member name up to 80 characters.")
    if len(members) >= MAX_MEMBERS or any(m.name.casefold() == name.casefold() for m in members):
        raise HTTPException(422, "Member already exists or group is full (25 max).")
    db.add(SplitMember(group_id=group.id, name=name))
    db.commit()
    return view_group(db, group)


@router.post("/groups/{group_id}/expenses", status_code=201)
def create_expense(group_id: int, data: ExpenseCreate, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    member_ids = [m.id for m in members_for(db, group.id)]
    if data.paid_by_id not in member_ids:
        raise HTTPException(422, "Payer must belong to this group.")
    if not data.title.strip():
        raise HTTPException(422, "Enter an expense description.")
    share_values = allocations(data.amount, data.method, member_ids, [(s.member_id, s.value) for s in data.shares])
    if data.receipt_id is not None:
        receipt = db.scalar(select(SmartReceipt).options(load_only(SmartReceipt.id, SmartReceipt.total))
                            .where(SmartReceipt.id == data.receipt_id, SmartReceipt.user_id == user.id))
        if receipt is None:
            raise HTTPException(404, "Receipt not found in your workspace.")
        if cents(receipt.total) != cents(data.amount):
            raise HTTPException(422, "The split total must match the selected receipt total.")
        # Prevent accidental double-splitting of the same receipt in the same group.
        existing = db.scalar(select(SplitExpense.id).where(SplitExpense.group_id == group.id, SplitExpense.receipt_id == receipt.id).limit(1))
        if existing is not None:
            raise HTTPException(409, "This receipt is already included in this group.")
    expense = SplitExpense(group_id=group.id, paid_by_id=data.paid_by_id, receipt_id=data.receipt_id,
                           title=data.title.strip(), amount=data.amount, spent_on=data.spent_on, split_method=data.method)
    db.add(expense)
    db.flush()
    for member_id, share in share_values.items():
        db.add(SplitShare(expense_id=expense.id, member_id=member_id, amount=Decimal(share) / 100))
    db.commit()
    return view_group(db, group)


@router.delete("/groups/{group_id}/expenses/{expense_id}")
def delete_expense(group_id: int, expense_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    expense = db.scalar(select(SplitExpense).where(SplitExpense.group_id == group.id, SplitExpense.id == expense_id))
    if expense is None:
        raise HTTPException(404, "Split expense not found.")
    if db.scalar(select(SplitSettlement.id).where(SplitSettlement.group_id == group.id).limit(1)) is not None:
        raise HTTPException(409, "This group has recorded settlements. Remove those first before deleting an expense.")
    for row in db.scalars(select(SplitShare).where(SplitShare.expense_id == expense.id)).all():
        db.delete(row)
    db.flush()  # Let ORM delete child rows before DB cascades the parent.
    db.delete(expense)
    db.commit()
    return view_group(db, group)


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
    db.commit()
    return view_group(db, group)


@router.delete("/groups/{group_id}/settlements/{settlement_id}")
def delete_settlement(group_id: int, settlement_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    settlement = db.scalar(select(SplitSettlement).where(SplitSettlement.group_id == group.id, SplitSettlement.id == settlement_id))
    if settlement is None:
        raise HTTPException(404, "Settlement not found.")
    db.delete(settlement)
    db.commit()
    return view_group(db, group)


@router.delete("/groups/{group_id}")
def delete_empty_group(group_id: int, db: DB, user: CurrentUser):
    group = owned_group(db, group_id, user.id, lock=True)
    if db.scalar(select(SplitExpense.id).where(SplitExpense.group_id == group.id).limit(1)) or db.scalar(select(SplitSettlement.id).where(SplitSettlement.group_id == group.id).limit(1)):
        raise HTTPException(409, "Remove expenses and settlements before deleting this group.")
    for member in members_for(db, group.id):
        db.delete(member)
    db.delete(group)
    db.commit()
    return {"deleted": True, "id": group_id}
