"""Private receipt organization and financial documents for StalkMoney Vault.

Receipts remain in smart_receipts; vault metadata never duplicates receipt bytes.
"""
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, LargeBinary, String, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.models import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VaultReceiptMeta(Base):
    __tablename__ = 'vault_receipt_metadata'

    receipt_id: Mapped[int] = mapped_column(ForeignKey('smart_receipts.id', ondelete='CASCADE'), primary_key=True)
    folder: Mapped[str] = mapped_column(String(60), nullable=False, default='Unfiled')
    tags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)


class VaultDocument(Base):
    __tablename__ = 'vault_documents'

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    filename: Mapped[str] = mapped_column(String(140), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    folder: Mapped[str] = mapped_column(String(60), nullable=False, default='Unfiled')
    tags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    favorite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    mime: Mapped[str] = mapped_column(String(32), nullable=False)
    file_content: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    __table_args__ = (
        UniqueConstraint('user_id', 'sha256', name='uq_vault_document_owner_hash'),
    )
