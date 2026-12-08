"""Customer data export (ADM-02) and self-service account deletion (ADM-01, INT-06).

Export: GET /api/me/export returns a ZIP with one JSON file per kind of record, the original
receipt and vault files, and the shared Split groups the customer belongs to. Secrets (bank
tokens, invite hashes, password hashes) are never included.

Deletion: GET /api/me/deletion-preview explains what will happen; DELETE /api/me erases the
customer's data in one database transaction:
  * Split groups they own pass to the longest-standing other member; groups with no other
    StalkMoney member are deleted. Their member entry in shared groups is kept (other people's
    balances depend on it) but renamed "Former member" and unlinked; their name in activity
    history is replaced and their chat messages are deleted.
  * Everything they own is deleted: ledger, receipts, documents, plans, subscriptions, claims,
    Plaid connections (access revoked at Plaid first, best effort).
  * Staff accounts are refused until the owner removes the staff role.
  * An anonymized audit event records the deletion; the Clerk sign-in is deleted last (best effort).
"""
from __future__ import annotations

import io
import json
import os
import zipfile
from datetime import date, datetime, timezone
from decimal import Decimal

import httpx
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import inspect, text

from backend.auth import DB, CurrentUser

router = APIRouter(prefix='/api/me', tags=['Your data'])

DELETE_PHRASE = 'DELETE MY ACCOUNT'
FORMER = 'Former member'
SECRET_COLUMNS = {'password_hash', 'access_token_encrypted', 'cursor', 'token_hash', 'nonce_hash',
                  'file_content', 'receipt_file_content'}
FILE_EXT = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf'}

# (table, WHERE clause) for everything that belongs to the customer. :uid is their user id.
OWN = 'user_id = :uid'
EXPORT_TABLES = [
    ('users', 'id = :uid'),
    ('accounts', OWN), ('transactions', OWN), ('account_transfers', OWN), ('import_receipts', OWN),
    ('manual_subscriptions', OWN), ('subscription_decisions', OWN),
    ('smart_receipts', OWN),
    ('vault_receipt_metadata', 'receipt_id IN (SELECT id FROM smart_receipts WHERE user_id = :uid)'),
    ('vault_documents', OWN),
    ('reimbursement_claims', OWN),
    ('reimbursement_payments', 'claim_id IN (SELECT id FROM reimbursement_claims WHERE user_id = :uid)'),
    ('reimbursement_activity', 'claim_id IN (SELECT id FROM reimbursement_claims WHERE user_id = :uid)'),
    ('planning_budgets', OWN), ('planning_budget_preferences', OWN),
    ('planning_goals', OWN),
    ('planning_goal_entries', 'goal_id IN (SELECT id FROM planning_goals WHERE user_id = :uid)'),
    ('planning_investment_assets', OWN),
    ('planning_investment_trades', 'asset_id IN (SELECT id FROM planning_investment_assets WHERE user_id = :uid)'),
    ('plaid_items', OWN),
    ('plaid_accounts', 'item_id IN (SELECT id FROM plaid_items WHERE user_id = :uid)'),
    ('plaid_transactions', 'item_id IN (SELECT id FROM plaid_items WHERE user_id = :uid)'),
    ('control_user_access', OWN),
    ('control_support_cases', OWN),
]
MY_GROUPS = ('(SELECT id FROM split_groups WHERE user_id = :uid '
             'UNION SELECT group_id FROM split_members WHERE user_id = :uid)')
SPLIT_TABLES = [
    ('split_groups', f'id IN {MY_GROUPS}'),
    ('split_members', f'group_id IN {MY_GROUPS}'),
    ('split_expenses', f'group_id IN {MY_GROUPS}'),
    ('split_shares', f'expense_id IN (SELECT id FROM split_expenses WHERE group_id IN {MY_GROUPS})'),
    ('split_settlements', f'group_id IN {MY_GROUPS}'),
    ('split_chat_messages', f'group_id IN {MY_GROUPS}'),
    ('split_activity', f'group_id IN {MY_GROUPS}'),
]


def _tables(db) -> set[str]:
    # Inspect through the session's own connection: a separate pooled connection could end
    # (and, with a single shared connection, roll back) the transaction doing the deletion.
    return set(inspect(db.connection()).get_table_names())


def _plain(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return format(value, 'f')
    if isinstance(value, (bytes, memoryview)):
        return None
    return value


def _rows(db, table: str, where: str, uid: int) -> list[dict]:
    rows = db.execute(text(f'SELECT * FROM {table} WHERE {where}'), {'uid': uid}).mappings().all()
    return [{k: _plain(v) for k, v in row.items() if k not in SECRET_COLUMNS} for row in rows]


@router.get('/export')
def export_my_data(user: CurrentUser, db: DB):
    """Everything StalkMoney stores about the signed-in customer, as a ZIP download."""
    existing = _tables(db)
    buffer = io.BytesIO()
    counts = {}
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for table, where in EXPORT_TABLES + SPLIT_TABLES:
            if table not in existing:
                continue
            rows = _rows(db, table, where, user.id)
            counts[table] = len(rows)
            folder = 'split' if table.startswith('split_') else 'data'
            archive.writestr(f'{folder}/{table}.json', json.dumps(rows, indent=1, ensure_ascii=False))
        for rid, mime, content in db.execute(text(
                'SELECT id, file_mime, file_content FROM smart_receipts WHERE user_id = :uid AND file_content IS NOT NULL'),
                {'uid': user.id}):
            archive.writestr(f'files/receipts/receipt-{rid}.{FILE_EXT.get(mime, "bin")}', bytes(content))
        for did, mime, name, content in db.execute(text(
                'SELECT id, mime, filename, file_content FROM vault_documents WHERE user_id = :uid'), {'uid': user.id}):
            safe = ''.join(c for c in (name or 'document') if c.isalnum() or c in '._- ')[:80] or 'document'
            archive.writestr(f'files/vault/{did}-{safe}', bytes(content))
        archive.writestr('README.txt', (
            'Your StalkMoney data export\n\n'
            f'Generated {datetime.now(timezone.utc).isoformat()} for workspace #{user.id}.\n'
            'data/   your own records (one JSON file per kind of record)\n'
            'split/  shared Split Bills groups you belong to, as other members also see them\n'
            'files/  original receipt images and vault documents\n\n'
            'Bank access tokens, invite codes and other secrets are never included.\n'))
        archive.writestr('manifest.json', json.dumps({'generated_at': datetime.now(timezone.utc).isoformat(),
                                                      'workspace_id': user.id, 'record_counts': counts}, indent=1))
    _audit(db, user.id, 'user.export', f'Customer downloaded a data export ({sum(counts.values())} records)')
    db.commit()
    stamp = datetime.now(timezone.utc).strftime('%Y-%m-%d')
    return Response(content=buffer.getvalue(), media_type='application/zip', headers={
        'Content-Disposition': f'attachment; filename="stalkmoney-export-{stamp}.zip"',
        'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'})


def _audit(db, uid: int, action: str, summary: str):
    if 'control_audit_events' in _tables(db):
        db.execute(text('''INSERT INTO control_audit_events (actor_id, actor_clerk_id, action, target_type, target_id, summary)
            VALUES (NULL, NULL, :action, 'user', :target, :summary)'''),
            {'action': action, 'target': str(uid), 'summary': summary[:500]})


def _is_staff(db, user) -> bool:
    ids = set()
    for key in ('GINFINITY_OWNER_CLERK_IDS', 'GINFINITY_ADMIN_CLERK_IDS', 'GINFINITY_DEVELOPER_CLERK_IDS'):
        ids |= {x.strip() for x in os.getenv(key, '').split(',') if x.strip()}
    if user.clerk_user_id and user.clerk_user_id in ids:
        return True
    if 'control_staff_roles' in _tables(db):
        return db.execute(text('SELECT 1 FROM control_staff_roles WHERE user_id = :uid LIMIT 1'), {'uid': user.id}).first() is not None
    return False


def _group_plan(db, uid: int) -> list[dict]:
    """What will happen to each Split group the customer owns or belongs to."""
    plan = []
    groups = db.execute(text(f'SELECT id, name, user_id FROM split_groups WHERE id IN {MY_GROUPS} ORDER BY id'), {'uid': uid}).all()
    for gid, name, owner in groups:
        successor = db.execute(text('''SELECT m.user_id, m.name FROM split_members m
            WHERE m.group_id = :g AND m.user_id IS NOT NULL AND m.user_id <> :uid ORDER BY m.id LIMIT 1'''),
            {'g': gid, 'uid': uid}).first()
        if owner == uid:
            outcome = 'delete' if successor is None else 'transfer'
        else:
            outcome = 'leave'
        plan.append({'group_id': gid, 'name': name, 'outcome': outcome,
                     'new_owner': successor[1] if outcome == 'transfer' else None,
                     '_successor_user_id': successor[0] if successor else None})
    return plan


def _counts(db, uid: int) -> dict:
    existing = _tables(db)
    labels = {'accounts': 'Accounts', 'transactions': 'Transactions', 'account_transfers': 'Transfers',
              'smart_receipts': 'Receipts', 'vault_documents': 'Vault documents', 'planning_budgets': 'Budgets',
              'planning_goals': 'Goals', 'planning_investment_assets': 'Investments',
              'manual_subscriptions': 'Subscriptions', 'reimbursement_claims': 'Reimbursement claims',
              'plaid_items': 'Bank connections'}
    return {label: int(db.execute(text(f'SELECT COUNT(*) FROM {table} WHERE user_id = :uid'), {'uid': uid}).scalar_one())
            for table, label in labels.items() if table in existing}


@router.get('/deletion-preview')
def deletion_preview(user: CurrentUser, db: DB):
    plan = _group_plan(db, user.id)
    return {'email': user.email, 'confirmation_phrase': DELETE_PHRASE, 'staff_account': _is_staff(db, user),
            'records': _counts(db, user.id),
            'split_groups': [{k: v for k, v in g.items() if not k.startswith('_')} for g in plan],
            'note': 'Deletion is permanent and cannot be undone. Download your data first if you want a copy.'}


class DeleteAccount(BaseModel):
    confirmation: str = Field(max_length=40)
    email: str = Field(max_length=320)


def _revoke_plaid(db, uid: int) -> int:
    """Best effort: tell Plaid to drop access before the encrypted tokens are deleted."""
    if 'plaid_items' not in _tables(db):
        return 0
    from backend.plaid_api import PlaidItem, access_token, plaid_request
    from sqlalchemy import select
    revoked = 0
    for item in db.scalars(select(PlaidItem).where(PlaidItem.user_id == uid)).all():
        try:
            plaid_request('/item/remove', {'access_token': access_token(item)})
            revoked += 1
        except Exception:
            pass
    return revoked


def delete_clerk_user(clerk_id: str | None) -> bool:
    secret = os.environ.get('CLERK_SECRET_KEY', '')
    if not clerk_id or not secret.startswith(('sk_test_', 'sk_live_')):
        return False
    try:
        response = httpx.delete(f'https://api.clerk.com/v1/users/{clerk_id}',
                                headers={'Authorization': f'Bearer {secret}'}, timeout=8)
        return response.status_code in (200, 404)
    except httpx.HTTPError:
        return False


@router.delete('')
def delete_my_account(data: DeleteAccount, user: CurrentUser, db: DB):
    if data.confirmation.strip() != DELETE_PHRASE or data.email.strip().lower() != (user.email or '').lower():
        raise HTTPException(422, f'Type {DELETE_PHRASE} and your account email to confirm.')
    if _is_staff(db, user):
        raise HTTPException(409, 'Staff accounts cannot be deleted here. Ask the platform owner to remove your staff role first.')
    uid, clerk_id = user.id, user.clerk_user_id
    counts = _counts(db, uid)
    plaid_revoked = _revoke_plaid(db, uid)
    existing = _tables(db)
    p = {'uid': uid}
    try:
        # 1. Shared Split data: transfer or delete owned groups, anonymize the leaving member.
        plan = _group_plan(db, uid) if 'split_groups' in existing else []
        for g in plan:
            if g['outcome'] == 'transfer':
                db.execute(text('UPDATE split_groups SET user_id = :new WHERE id = :g'), {'new': g['_successor_user_id'], 'g': g['group_id']})
            elif g['outcome'] == 'delete':
                # Children first: PostgreSQL checks the RESTRICT keys on split_members immediately,
                # so shares and settlements must go before the cascade reaches the members.
                gp = {'g': g['group_id']}
                db.execute(text('DELETE FROM split_shares WHERE expense_id IN (SELECT id FROM split_expenses WHERE group_id = :g)'), gp)
                db.execute(text('DELETE FROM split_settlements WHERE group_id = :g'), gp)
                db.execute(text('DELETE FROM split_expenses WHERE group_id = :g'), gp)
                db.execute(text('DELETE FROM split_groups WHERE id = :g'), gp)
        for gid, old_name in db.execute(text('SELECT group_id, name FROM split_members WHERE user_id = :uid'), p).all():
            if old_name and old_name != FORMER:
                db.execute(text('UPDATE split_activity SET summary = REPLACE(summary, :old, :new) WHERE group_id = :g'),
                           {'old': old_name, 'new': FORMER, 'g': gid})
        if 'split_activity' in existing:
            db.execute(text('UPDATE split_activity SET actor_name = :new, actor_user_id = NULL WHERE actor_user_id = :uid'), {**p, 'new': FORMER})
        if 'split_chat_messages' in existing:
            db.execute(text('DELETE FROM split_chat_messages WHERE sender_user_id = :uid'), p)
        if 'split_members' in existing:
            db.execute(text('UPDATE split_members SET name = :new, user_id = NULL WHERE user_id = :uid'), {**p, 'new': FORMER})
        # 2. The ledger (these block a user delete, so remove them explicitly, children first).
        for table in ('import_receipts', 'account_transfers', 'transactions', 'accounts'):
            if table in existing:
                db.execute(text(f'DELETE FROM {table} WHERE user_id = :uid'), p)
        # 3. The user row; everything else they own cascades (receipts, vault, plans, claims, Plaid...).
        db.execute(text('DELETE FROM users WHERE id = :uid'), p)
        _audit(db, uid, 'user.self_delete',
               f'Customer deleted their workspace: {sum(counts.values())} records; '
               f'{sum(g["outcome"] == "transfer" for g in plan)} shared group(s) transferred, '
               f'{sum(g["outcome"] == "delete" for g in plan)} unshared group(s) deleted')
        db.commit()
    except Exception:
        db.rollback()
        raise
    clerk_deleted = delete_clerk_user(clerk_id)
    return {'deleted': True, 'records_deleted': counts, 'plaid_connections_revoked': plaid_revoked,
            'sign_in_deleted': clerk_deleted,
            'message': 'Your StalkMoney data has been deleted.' + ('' if clerk_deleted else
                       ' Your sign-in could not be removed automatically; contact support to finish closing it.')}
