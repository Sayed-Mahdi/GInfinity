"""v0.10.4 offline tests, isolated SQLite only (never use live StalkMoney data)."""
from datetime import date
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fastapi import HTTPException
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from backend.models import Base, Transaction

fake_auth = ModuleType("backend.auth")
fake_auth.DB = Any
fake_auth.CurrentUser = Any
sys.modules["backend.auth"] = fake_auth

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)

from backend.account_models import Account, AccountTransfer
from backend.import_models import ImportReceipt
from backend.accounts_api import AccountCreate, TransferCreate, create_account, create_transfer, delete_account, get_account, list_accounts, update_account, AccountUpdate


def reject(status, action):
    try:
        action()
    except HTTPException as e:
        assert e.status_code == status, (e.status_code, e.detail)
        return e.detail
    raise AssertionError(f"Expected HTTP {status}")


def main():
    engine = create_engine("sqlite+pysqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    @event.listens_for(engine, "connect")
    def fk_on(connection, record):
        connection.execute("PRAGMA foreign_keys=ON")
    Base.metadata.create_all(engine)
    alice = SimpleNamespace(id=1)
    bob = SimpleNamespace(id=2)
    with Session(engine) as db:
        db.add_all([User(id=1), User(id=2)])
        db.commit()
        unused = create_account(AccountCreate(name="Personal test", account_type="savings", opening_balance="50000"), db, alice)
        other = create_account(AccountCreate(name="Bob's account", account_type="checking", opening_balance="100"), db, bob)
        active = create_account(AccountCreate(name="Linked", account_type="checking", opening_balance="100"), db, alice)
        transfer_peer = create_account(AccountCreate(name="Transfer peer", account_type="checking", opening_balance="100"), db, alice)
        # An unauthorized request must not reveal/delete other users' accounts.
        reject(404, lambda: delete_account(unused['id'], db, bob))
        reject(404, lambda: delete_account(other['id'], db, alice))
        assert get_account(unused['id'], db, alice)['balance'] == '50000.00'
        # An unused account can be deleted, even with a manually-entered opening balance.
        assert delete_account(unused['id'], db, alice)['message'] == 'Account deleted.'
        reject(404, lambda: delete_account(unused['id'], db, alice))
        assert db.get(Account, unused['id']) is None
        assert db.get(Account, other['id']) is not None
        assert all(item['id'] != unused['id'] for item in list_accounts(db, alice))

        # Do not detach transactions when someone deletes a linked account.
        tx = Transaction(user_id=alice.id, account_id=active['id'], kind='expense', amount='5', category='Dining', description=None, transaction_date=date(2026, 10, 20))
        db.add(tx)
        db.commit()
        reject(409, lambda: delete_account(active['id'], db, alice))
        assert db.get(Transaction, tx.id).account_id == active['id']

        # Transfers in either direction must block deletion.
        move = create_transfer(TransferCreate(source_account_id=active['id'], destination_account_id=transfer_peer['id'], amount='10', transfer_date=date(2026, 10, 20)), db, alice)
        reject(409, lambda: delete_account(active['id'], db, alice))
        reject(409, lambda: delete_account(transfer_peer['id'], db, alice))
        assert db.get(AccountTransfer, move.id) is not None

        # Import markers should remain untouched even when a transaction is later deleted.
        # Imports have a DB FK to transactions, so the importer’s own lifecycle will handle this case.
        import_receipt = ImportReceipt(user_id=alice.id, account_id=active['id'], transaction_id=tx.id, fingerprint='a' * 64)
        db.add(import_receipt)
        db.commit()
        assert get_account(active['id'], db, alice)['has_activity'] is True
        reject(409, lambda: delete_account(active['id'], db, alice))
        assert db.scalar(select(ImportReceipt.id).where(ImportReceipt.account_id == active['id'])) is not None
        assert db.scalar(select(AccountTransfer.amount)) is not None
        # Old account editing endpoint still works after delete feature.
        patched = update_account(other['id'], AccountUpdate(name="Bob renamed"), db, bob)
        assert patched['name'] == 'Bob renamed'

    root = Path(__file__).resolve().parents[1]
    page = (root/'web/app/accounts/page.tsx').read_text()
    css = (root/'web/app/accounts/accounts.module.css').read_text()
    api = (root/'web/lib/api.ts').read_text()
    shell = (root/'web/components/app-shell.tsx').read_text()
    backend = (root/'backend/accounts_api.py').read_text()
    assert '@router.delete("/api/accounts/{account_id}")' in backend
    assert 'with_for_update()' in backend
    assert 'deleteAccount:' in api and 'method: \'DELETE\'' in api
    # v0.11+ replaced the two-button confirm with archive-first plus a typed DELETE confirmation.
    assert 'permanentlyDeleteAccount' in page and 'deleteText !== "DELETE"' in page
    assert 'editingAccount.has_activity' in page and 'archiveAccount' in page
    assert '.deleteButton' in css and '.deleteConfirm' in css
    assert 'className="breadcrumb"' not in shell, 'Top bar must not repeat the page heading'
    print('PASS: v0.10.4 unused-account deletion, owner scope, transfer/transaction/import protection, confirmation UI, header adjustment')

if __name__ == '__main__':
    main()
