"""Owner-scoped document vault built on top of existing Smart Receipts.

A Vault entry never creates a ledger transaction or exposes private receipts to
G Split members. Shareable G Split attachments remain a separate, explicit copy.
"""
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import re
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import String, cast, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import defer

from backend.auth import CurrentUser, DB
from backend.receipt_items import receipt_matches
from backend.receipt_models import SmartReceipt
from backend.vault_models import VaultDocument, VaultReceiptMeta

router = APIRouter(prefix='/api/vault', tags=['Receipt Vault'])
MAX_FILE = 5 * 1024 * 1024
MIME = {'jpeg': 'image/jpeg', 'png': 'image/png', 'webp': 'image/webp', 'pdf': 'application/pdf'}


def clean_folder(folder: str) -> str:
    result = ' '.join(folder.split())
    if not result:
        return 'Unfiled'
    if len(result) > 60 or any(ord(c) < 32 for c in result):
        raise HTTPException(422, 'Folder must be at most 60 characters.')
    return result


def clean_tags(tags: list[str]) -> list[str]:
    if len(tags) > 12:
        raise HTTPException(422, 'Use no more than 12 tags.')
    result = []
    seen = set()
    for tag in tags:
        if not isinstance(tag, str):
            raise HTTPException(422, 'Tags must be text.')
        value = ' '.join(tag.split())
        if not value:
            continue
        if len(value) > 32 or any(ord(c) < 32 for c in value):
            raise HTTPException(422, 'Each tag must be at most 32 characters.')
        if value.casefold() not in seen:
            result.append(value)
            seen.add(value.casefold())
    return result


def parse_tags(text: str) -> list[str]:
    return clean_tags(text.split(','))


def file_type(filename: str, content: bytes) -> str:
    suffix = Path(Path(filename).name).suffix.lower()
    kind = {'.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp', '.pdf': 'pdf'}.get(suffix)
    valid = {
        'jpeg': content.startswith(b'\xff\xd8\xff'),
        'png': content.startswith(b'\x89PNG\r\n\x1a\n'),
        'webp': content.startswith(b'RIFF') and content[8:12] == b'WEBP',
        'pdf': content.startswith(b'%PDF-'),
    }
    if kind is None or not valid.get(kind, False):
        raise HTTPException(422, 'Use a real JPG, PNG, WEBP or PDF document.')
    return MIME[kind]


async def upload_bytes(file: UploadFile) -> tuple[bytes, str, str]:
    try:
        content = await file.read(MAX_FILE + 1)
    finally:
        await file.close()
    if not content or len(content) > MAX_FILE:
        raise HTTPException(413, 'Documents must be smaller than 5 MB.')
    filename = Path(file.filename or 'document').name[:140]
    return content, file_type(filename, content), filename


class VaultEdit(BaseModel):
    folder: str = Field(default='Unfiled', max_length=60)
    tags: list[str] = Field(default_factory=list, max_length=12)
    favorite: bool = False
    note: str | None = Field(default=None, max_length=500)


class VaultDocumentEdit(VaultEdit):
    title: str = Field(default='', max_length=140)


def receipt_entry(receipt: SmartReceipt, metadata: VaultReceiptMeta | None) -> dict:
    return {
        'kind': 'receipt', 'id': receipt.id, 'title': receipt.merchant,
        'filename': None, 'date': receipt.purchase_date.isoformat(),
        'created_at': receipt.created_at.isoformat(),
        'updated_at': metadata.updated_at.isoformat() if metadata else receipt.created_at.isoformat(),
        'folder': metadata.folder if metadata else 'Unfiled',
        'tags': metadata.tags if metadata else [], 'favorite': bool(metadata.favorite) if metadata else False,
        'note': receipt.note, 'total': f'{receipt.total:.2f}', 'category': receipt.category,
        'has_file': bool(receipt.file_mime),
        'item_count': len(receipt.items or []),
    }


def document_entry(document: VaultDocument) -> dict:
    return {
        'kind': 'document', 'id': document.id, 'title': document.title,
        'filename': document.filename, 'date': document.created_at.date().isoformat(),
        'created_at': document.created_at.isoformat(),
        'updated_at': document.updated_at.isoformat(),
        'folder': document.folder, 'tags': document.tags or [], 'favorite': document.favorite,
        'note': document.note, 'total': None, 'category': None,
        'has_file': True, 'item_count': 0,
    }


def _owner_receipt(db, user_id: int, receipt_id: int):
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.id == receipt_id, SmartReceipt.user_id == user_id))
    if receipt is None:
        raise HTTPException(404, 'Receipt not found in your vault.')
    return receipt


def _owner_document(db, user_id: int, document_id: int, include_file: bool = False):
    stmt = select(VaultDocument).where(VaultDocument.id == document_id, VaultDocument.user_id == user_id)
    if not include_file:
        stmt = stmt.options(defer(VaultDocument.file_content))
    document = db.scalar(stmt)
    if document is None:
        raise HTTPException(404, 'Document not found in your vault.')
    return document


@router.get('')
def list_vault(db: DB, user: CurrentUser, q: str = '', kind: Literal['all', 'receipt', 'document'] = 'all',
               folder: str = '', favorites: bool = False):
    """Search ALL dates on server. At most 250 per type; preview bytes never loaded."""
    needle = ' '.join(q.split())
    if len(needle) > 80:
        raise HTTPException(422, 'Search must be at most 80 characters.')
    if len(folder) > 60:
        raise HTTPException(422, 'Invalid folder filter.')
    folder = folder.strip()
    pattern = '%' + needle.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_') + '%'
    entries = []
    has_more = False
    if kind in ('all', 'receipt'):
        stmt = (select(SmartReceipt, VaultReceiptMeta)
                .outerjoin(VaultReceiptMeta, SmartReceipt.id == VaultReceiptMeta.receipt_id)
                .where(SmartReceipt.user_id == user.id))
        if needle:
            stmt = stmt.where(or_(
                SmartReceipt.merchant.ilike(pattern, escape='\\'),
                SmartReceipt.category.ilike(pattern, escape='\\'),
                SmartReceipt.note.ilike(pattern, escape='\\'),
                cast(SmartReceipt.items, String).ilike(pattern, escape='\\'),
                cast(VaultReceiptMeta.tags, String).ilike(pattern, escape='\\'),
            ))
        if folder:
            stmt = stmt.where(func.coalesce(VaultReceiptMeta.folder, 'Unfiled') == folder)
        if favorites:
            stmt = stmt.where(VaultReceiptMeta.favorite.is_(True))
        rows = db.execute(stmt.options(defer(SmartReceipt.file_content))
                          .order_by(SmartReceipt.purchase_date.desc(), SmartReceipt.id.desc())
                          .limit(1000 if needle else 251)).all()
        if needle:
            # The SQL text cast of items also matches JSON keys; keep only real matches.
            rows = [(r, meta) for r, meta in rows if receipt_matches(needle, r, meta.tags if meta else None)]
        has_more = has_more or len(rows) > 250
        entries += [receipt_entry(r, meta) for r, meta in rows[:250]]
    if kind in ('all', 'document'):
        stmt = select(VaultDocument).options(defer(VaultDocument.file_content)).where(VaultDocument.user_id == user.id)
        if needle:
            stmt = stmt.where(or_(
                VaultDocument.title.ilike(pattern, escape='\\'),
                VaultDocument.filename.ilike(pattern, escape='\\'),
                VaultDocument.note.ilike(pattern, escape='\\'),
                cast(VaultDocument.tags, String).ilike(pattern, escape='\\'),
            ))
        if folder:
            stmt = stmt.where(VaultDocument.folder == folder)
        if favorites:
            stmt = stmt.where(VaultDocument.favorite.is_(True))
        rows = db.scalars(stmt.order_by(VaultDocument.created_at.desc(), VaultDocument.id.desc()).limit(251)).all()
        has_more = has_more or len(rows) > 250
        entries += [document_entry(r) for r in rows[:250]]
    entries.sort(key=lambda e: (e['date'], e['created_at'], e['kind'], e['id']), reverse=True)

    # Return all named folders for this user, not just currently visible search results.
    receipt_folders = db.scalars(select(VaultReceiptMeta.folder)
        .join(SmartReceipt, SmartReceipt.id == VaultReceiptMeta.receipt_id)
        .where(SmartReceipt.user_id == user.id).distinct()).all()
    document_folders = db.scalars(select(VaultDocument.folder)
        .where(VaultDocument.user_id == user.id).distinct()).all()
    folders = ['Unfiled'] + sorted({x for x in receipt_folders + document_folders if x and x != 'Unfiled'}, key=str.casefold)
    return {'entries': entries, 'folders': folders, 'has_more': has_more}


@router.patch('/receipts/{receipt_id}')
def update_vault_receipt(receipt_id: int, payload: VaultEdit, db: DB, user: CurrentUser):
    receipt = _owner_receipt(db, user.id, receipt_id)
    meta = db.get(VaultReceiptMeta, receipt_id)
    if meta is None:
        meta = VaultReceiptMeta(receipt_id=receipt_id)
        db.add(meta)
    meta.folder = clean_folder(payload.folder)
    meta.tags = clean_tags(payload.tags)
    meta.favorite = payload.favorite
    if 'note' in payload.model_fields_set:
        receipt.note = payload.note.strip() if payload.note else None
    meta.updated_at = datetime.now(timezone.utc)
    db.commit()
    return receipt_entry(receipt, meta)


@router.post('/documents', status_code=201)
async def upload_document(file: Annotated[UploadFile, File(...)], db: DB, user: CurrentUser,
                          title: Annotated[str, Form(...)], folder: Annotated[str, Form()] = 'Unfiled',
                          tags: Annotated[str, Form()] = '', note: Annotated[str, Form()] = ''):
    content, mime, filename = await upload_bytes(file)
    name = ' '.join(title.split())
    if not 2 <= len(name) <= 140 or len(note) > 500:
        raise HTTPException(422, 'Document title must be 2–140 characters; notes up to 500.')
    digest = sha256(content).hexdigest()
    if db.scalar(select(VaultDocument.id).where(VaultDocument.user_id == user.id, VaultDocument.sha256 == digest)):
        raise HTTPException(409, 'This document is already in your vault.')
    record = VaultDocument(user_id=user.id, sha256=digest, filename=filename, title=name,
                           folder=clean_folder(folder), tags=parse_tags(tags), note=note.strip() or None,
                           mime=mime, file_content=content)
    db.add(record)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'This document is already in your vault.') from exc
    db.refresh(record)
    return document_entry(record)


@router.patch('/documents/{document_id}')
def edit_document(document_id: int, payload: VaultDocumentEdit, db: DB, user: CurrentUser):
    doc = _owner_document(db, user.id, document_id)
    fields = payload.model_fields_set
    if 'title' in fields:
        title = ' '.join(payload.title.split())
        if len(title) < 2:
            raise HTTPException(422, 'Document title must be at least 2 characters.')
        doc.title = title
    if 'folder' in fields:
        doc.folder = clean_folder(payload.folder)
    if 'tags' in fields:
        doc.tags = clean_tags(payload.tags)
    if 'favorite' in fields:
        doc.favorite = payload.favorite
    if 'note' in fields:
        doc.note = payload.note.strip() if payload.note else None
    doc.updated_at = datetime.now(timezone.utc)
    db.commit()
    return document_entry(doc)


@router.get('/documents/{document_id}/file')
def document_file(document_id: int, db: DB, user: CurrentUser):
    doc = _owner_document(db, user.id, document_id, include_file=True)
    if doc.mime not in MIME.values():
        raise HTTPException(415, 'Unsupported stored file type.')
    return Response(content=bytes(doc.file_content), media_type=doc.mime, headers={
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'inline',
        'Content-Security-Policy': 'sandbox',
    })


@router.delete('/documents/{document_id}')
def delete_document(document_id: int, db: DB, user: CurrentUser):
    doc = _owner_document(db, user.id, document_id)
    db.delete(doc)
    db.commit()
    return {'deleted': True, 'id': document_id}
