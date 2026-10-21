"""Isolated Receipt Vault integration tests (SQLite, no personal database or Clerk access)."""
import asyncio
import io
import sys
from datetime import date, datetime, timezone
from decimal import Decimal
from hashlib import sha256
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from fastapi import HTTPException
from sqlalchemy import JSON, ForeignKey, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
from starlette.datastructures import UploadFile

fake_auth = ModuleType('backend.auth')
fake_auth.DB = Any
fake_auth.CurrentUser = Any
sys.modules['backend.auth'] = fake_auth

class Base(DeclarativeBase): pass
class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
class SmartReceipt(Base):
    __tablename__ = 'smart_receipts'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'))
    merchant: Mapped[str] = mapped_column()
    purchase_date: Mapped[date] = mapped_column()
    total: Mapped[Decimal] = mapped_column()
    category: Mapped[str] = mapped_column()
    note: Mapped[str | None] = mapped_column(nullable=True)
    items: Mapped[list] = mapped_column(JSON, default=list)
    file_mime: Mapped[str | None] = mapped_column(nullable=True)
    file_content: Mapped[bytes | None] = mapped_column(nullable=True)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))

base_module=ModuleType('backend.models');base_module.Base=Base;sys.modules['backend.models']=base_module
receipt_module=ModuleType('backend.receipt_models');receipt_module.SmartReceipt=SmartReceipt;sys.modules['backend.receipt_models']=receipt_module
from backend.vault_api import (
    VaultEdit, VaultDocumentEdit, list_vault, update_vault_receipt, edit_document,
    upload_document, document_file, delete_document, clean_tags, clean_folder,
)
from backend.vault_models import VaultDocument, VaultReceiptMeta

PNG = b'\x89PNG\r\n\x1a\n' + b'private-doc-data'
PNG2 = b'\x89PNG\r\n\x1a\n' + b'private-doc-data-different'

def uploaded(content=PNG, name='Warranty.png'):
    return UploadFile(io.BytesIO(content), filename=name)

def rejects(status, func):
    try: func()
    except HTTPException as exc: assert exc.status_code == status, (exc.status_code, exc.detail)
    else: raise AssertionError(f'Expected {status}')

async def rejects_async(status, func):
    try: await func()
    except HTTPException as exc: assert exc.status_code == status, (exc.status_code, exc.detail)
    else: raise AssertionError(f'Expected {status}')

async def main():
    engine = create_engine('sqlite+pysqlite://', connect_args={'check_same_thread':False}, poolclass=StaticPool)
    @event.listens_for(engine, 'connect')
    def fk(connection, record): connection.execute('PRAGMA foreign_keys=ON')
    Base.metadata.create_all(engine)
    alice, bob = SimpleNamespace(id=1), SimpleNamespace(id=2)
    with Session(engine) as db:
        db.add_all([User(id=1),User(id=2)]);db.flush()
        db.add_all([
            SmartReceipt(id=100,user_id=1,merchant='Walmart',purchase_date=date(2024,12,21),
                         total=Decimal('1080.07'),category='Shopping',note='TV purchase',
                         items=[{'name':'LG Smart TV','price':'998.00'}],file_mime='image/png',file_content=PNG),
            SmartReceipt(id=101,user_id=2,merchant='Private store',purchase_date=date(2026,10,20),
                         total=Decimal('35.00'),category='Other',note=None,items=[],file_mime=None),
        ]);db.commit()
        listing=list_vault(db,alice)
        assert len(listing['entries'])==1 and listing['entries'][0]['id']==100
        assert not listing['has_more']
        assert len(list_vault(db,alice,q='lg smart tv')['entries'])==1
        assert len(list_vault(db,alice,q='private')['entries'])==0
        rejects(404,lambda:update_vault_receipt(101,VaultEdit(folder='Illegal'),db,alice))
        updated=update_vault_receipt(100,VaultEdit(folder='Warranty',tags=['TV','Electronics'],favorite=True,note='Keep until 2030'),db,alice)
        assert updated['favorite'] and updated['folder']=='Warranty'
        assert len(list_vault(db,alice,folder='Warranty',favorites=True)['entries'])==1
        assert len(list_vault(db,bob,folder='Warranty')['entries'])==0
        assert len(list_vault(db,alice,q='Electronics')['entries'])==1
        assert db.get(SmartReceipt,100).note=='Keep until 2030'
        assert not hasattr(db.get(SmartReceipt,100),'vault_duplicate_bytes')
        doc=await upload_document(uploaded(),db,alice,title='Warranty card',folder='Warranty',tags='electronics, warranty',note='Original')
        assert doc['kind']=='document' and doc['favorite'] is False
        assert len(list_vault(db,alice,kind='all')['entries'])==2
        assert len(list_vault(db,alice,q='warranty',kind='document')['entries'])==1
        assert len(list_vault(db,bob,kind='document')['entries'])==0
        assert document_file(doc['id'],db,alice).body==PNG
        rejects(404,lambda:document_file(doc['id'],db,bob))
        rejects(404,lambda:edit_document(doc['id'],VaultDocumentEdit(title='Stolen'),db,bob))
        changed=edit_document(doc['id'],VaultDocumentEdit(title='Updated warranty',favorite=True),db,alice)
        assert changed['title']=='Updated warranty' and changed['favorite']
        assert changed['folder']=='Warranty' and changed['tags']==['electronics','warranty']
        await rejects_async(409,lambda:upload_document(uploaded(),db,alice,title='Duplicate'))
        await rejects_async(422,lambda:upload_document(uploaded(b'bad', 'fake.png'),db,alice,title='Fake'))
        await rejects_async(413,lambda:upload_document(uploaded(PNG+b'x'*(5*1024*1024),'huge.png'),db,alice,title='Huge'))
        assert clean_tags(['Hi','hi','  Tax '])==['Hi','Tax']
        rejects(422,lambda:clean_tags(['a']*13))
        assert clean_folder('   ')=='Unfiled'
        rejects(404,lambda:delete_document(doc['id'],db,bob))
        delete_document(doc['id'],db,alice)
        assert not list_vault(db,alice,kind='document')['entries']
        assert db.get(SmartReceipt,100).merchant=='Walmart', 'Vault deletes must never remove receipts'
    print('PASS: existing receipts reused, historic product search, folders/tags/favorites, private uploads, owner-only file access, metadata updates, deduplication, deletion and validation')

if __name__=='__main__':
    asyncio.run(main())
