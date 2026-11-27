"""Review-first local receipt scanner with optional on-device vision recognition.

Users explicitly choose whether to create an income/expense. Only reviewed facts
and the original uploaded image/PDF are stored after saving.
"""
from datetime import date, datetime, timedelta
from decimal import Decimal
from hashlib import sha256
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from typing import Annotated, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import select, cast, String, or_
from sqlalchemy.orm import defer
from sqlalchemy.exc import IntegrityError

from backend.auth import CurrentUser, DB
from backend.imports_api import detect_category
from backend.models import Transaction
from backend.receipt_models import SmartReceipt
from backend.receipt_items import extract_items, receipt_matches
from backend.receipt_vision import recognize_receipt
from backend.receipt_quality import quality_warnings

router = APIRouter(prefix='/api/receipts', tags=['Smart Receipts'])
MAX_BYTES = 5 * 1024 * 1024
MAX_TEXT = 40000
SUPPORTED = {'.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp', '.pdf': 'pdf'}
DATE_PATTERNS = (
    # MM/DD/YYYY, MM-DD-YY, MM.DD.YYYY, and OCR spaces
    r'\b(?P<month>0?[1-9]|1[0-2])\s*[/.\-]\s*(?P<day>0?[1-9]|[12]\d|3[01])\s*[/.\-]\s*(?P<year>20\d{2}|\d{2})\b',

    # YYYY/MM/DD, YYYY-MM-DD, YYYY.MM.DD
    r'\b(?P<year>20\d{2})\s*[/.\-]\s*(?P<month>0?[1-9]|1[0-2])\s*[/.\-]\s*(?P<day>0?[1-9]|[12]\d|3[01])\b',
)

MONTH_NAME_DATE_RE = re.compile(
    r'\b(?P<month_name>'
    r'JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|'
    r'JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|SEPT(?:EMBER)?|OCT(?:OBER)?|'
    r'NOV(?:EMBER)?|DEC(?:EMBER)?)'
    r'\s+(?P<day>0?[1-9]|[12]\d|3[01])(?:ST|ND|RD|TH)?'
    r'(?:\s*,?\s*)(?P<year>20\d{2}|\d{2})\b',
    re.I,
)

DAY_MONTH_NAME_DATE_RE = re.compile(
    r'\b(?P<day>0?[1-9]|[12]\d|3[01])(?:ST|ND|RD|TH)?\s+'
    r'(?P<month_name>'
    r'JAN(?:UARY)?|FEB(?:RUARY)?|MAR(?:CH)?|APR(?:IL)?|MAY|JUN(?:E)?|'
    r'JUL(?:Y)?|AUG(?:UST)?|SEP(?:TEMBER)?|SEPT(?:EMBER)?|OCT(?:OBER)?|'
    r'NOV(?:EMBER)?|DEC(?:EMBER)?)'
    r'(?:\s*,?\s*)(?P<year>20\d{2}|\d{2})\b',
    re.I,
)

MONTH_NUMBERS = {
    'JAN': 1, 'FEB': 2, 'MAR': 3, 'APR': 4,
    'MAY': 5, 'JUN': 6, 'JUL': 7, 'AUG': 8,
    'SEP': 9, 'SEPT': 9, 'OCT': 10, 'NOV': 11, 'DEC': 12,
}

AMOUNT_RE = re.compile(r'(?<![\w\d])\$?\s*(\d{1,7}(?:,\d{3})*\.\d{2})(?!\d)')
TOTAL_RE = re.compile(r'\b(?:GRAND\s+TOTAL|AMOUNT\s+(?:DUE|PAID)|BALANCE\s+DUE|TOTAL\s+(?:DUE|PAID)|TOTAL)\b', re.I)
AVOID_RE = re.compile(r'\b(?:SUBTOTAL|SUB\s+TOTAL|SAVINGS|DISCOUNT|CHANGE|CASHBACK|TENDER|TAX|TIP|QTY|QUANTITY)\b', re.I)
TAX_RE = re.compile(r'\b(?:SALES\s+TAX|TAX)\b', re.I)


def file_kind(filename: str, content: bytes) -> str:
    name = Path(filename or '').name
    ext = Path(name).suffix.lower()
    kind = SUPPORTED.get(ext)
    signatures = {
        'jpeg': content.startswith(b'\xff\xd8\xff'),
        'png': content.startswith(b'\x89PNG\r\n\x1a\n'),
        'webp': content.startswith(b'RIFF') and content[8:12] == b'WEBP',
        'pdf': content.startswith(b'%PDF-'),
    }
    if not kind or not signatures.get(kind, False):
        raise HTTPException(422, 'Choose an actual JPG, PNG, WEBP or PDF receipt (not just a renamed file).')
    return kind


async def read_upload(file: UploadFile) -> tuple[bytes, str]:
    try:
        content = await file.read(MAX_BYTES + 1)
    finally:
        await file.close()
    if not content or len(content) > MAX_BYTES:
        raise HTTPException(413, 'Receipts must be between 1 byte and 5 MB.')
    return content, file_kind(file.filename or '', content)


def process_text(command: list[str]) -> str:
    """Sandboxing is not provided by this local prototype; subprocesses are time-limited."""
    try:
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                timeout=12, check=False)
    except (OSError, subprocess.TimeoutExpired):
        return ''
    if result.returncode != 0:
        return ''
    return result.stdout[:MAX_TEXT].decode('utf-8', errors='replace')


def extract_text(content: bytes, kind: str) -> tuple[str, str]:
    has_ocr = bool(shutil.which('tesseract'))
    with TemporaryDirectory(prefix='ginfinity_scan_') as folder:
        directory = Path(folder)
        input_path = directory / f'input.{kind if kind != "jpeg" else "jpg"}'
        input_path.write_bytes(content)
        if kind != 'pdf':
            if not has_ocr:
                return '', 'OCR unavailable. Install tesseract-ocr or enter details manually.'
            text = process_text(['tesseract', str(input_path), 'stdout', '-l', 'eng'])

            # Different Tesseract page layouts may reveal dates missed
            # by the default OCR mode.
            if not parse_receipt(text).get('purchase_date'):
                candidates = [text]
                for psm in ('6', '11'):
                    alternate = process_text([
                        'tesseract', str(input_path), 'stdout',
                        '-l', 'eng', '--psm', psm
                    ])
                    if alternate.strip():
                        candidates.append(alternate)

                def quality(candidate):
                    result = parse_receipt(candidate)
                    return (
                        10 * bool(result['purchase_date'])
                        + 3 * bool(result['total'])
                        + min(len(result['items']), 10),
                        len(candidate)
                    )

                text = max(candidates, key=quality)

            return text, ('OCR suggestions are approximate. Check the details before saving.' if text.strip()
                          else 'Could not read this image. Enter the details manually.')
        if shutil.which('pdftotext'):
            text = process_text(['pdftotext', '-f', '1', '-l', '2', '-layout', str(input_path), '-'])
            if text.strip():
                return text, 'PDF text is approximate. Check the details before saving.'
        if has_ocr and shutil.which('pdftoppm'):
            prefix = directory / 'scan'
            process_text(['pdftoppm', '-f', '1', '-l', '1', '-singlefile', '-scale-to', '1800',
                          '-png', str(input_path), str(prefix)])
            if (directory / 'scan.png').is_file():
                text = process_text(['tesseract', str(directory / 'scan.png'), 'stdout', '-l', 'eng'])
                if text.strip():
                    return text, 'Scanned PDF text is approximate. Check the details before saving.'
        return '', 'Could not extract PDF text. Install poppler-utils and tesseract-ocr, or enter details manually.'


def parse_receipt(text: str) -> dict:
    lines = [' '.join(line.split()) for line in text.splitlines() if line.strip()]
    merchant = ''
    skip = re.compile(r'^(?:\d|TEL|PHONE|FAX|WWW\.|HTTP|RECEIPT|INVOICE|ORDER|THANK|WELCOME|DATE|TIME|TAX)', re.I)
    for line in lines[:10]:
        if not skip.search(line) and len(line) >= 3 and not re.search(r'\d{4,}', line):
            merchant = re.sub(r'[^\w)&. -]+$', '', line).strip(' >{<*:.- ')[:120]
            break

    purchase_date = ''

    # Prefer lines explicitly labelled as a receipt date.
    # This helps avoid accidentally selecting card expiration dates,
    # order numbers, or other date-like values.
    date_lines = [
        line for line in lines
        if re.search(r'\b(?:DATE|PURCHASE DATE|TRANSACTION DATE|SALE DATE)\b', line, re.I)
    ]
    date_lines += [line for line in lines if line not in date_lines]

    for line in date_lines:
        candidates = []

        # Numeric dates.
        for pattern in DATE_PATTERNS:
            candidates.extend(re.finditer(pattern, line))

        for match in candidates:
            parts = match.groupdict()
            year = int(parts['year'])
            if year < 100:
                year += 2000

            try:
                value = date(year, int(parts['month']), int(parts['day']))
            except ValueError:
                continue

            if 2000 <= value.year <= date.today().year + 1:
                purchase_date = value.isoformat()
                break

        if purchase_date:
            break

        # Month-name dates: Oct 20, 2026 / October 20 2026
        # and 20 Oct 2026 / 20 October 2026.
        for regex in (MONTH_NAME_DATE_RE, DAY_MONTH_NAME_DATE_RE):
            match = regex.search(line)
            if not match:
                continue

            parts = match.groupdict()
            year = int(parts['year'])
            if year < 100:
                year += 2000

            month_key = parts['month_name'].upper()
            if month_key.startswith('SEPT'):
                month_key = 'SEPT'
            else:
                month_key = month_key[:3]

            month = MONTH_NUMBERS.get(month_key)
            if not month:
                continue

            try:
                value = date(year, month, int(parts['day']))
            except ValueError:
                continue

            if 2000 <= value.year <= date.today().year + 1:
                purchase_date = value.isoformat()
                break

        if purchase_date:
            break

    total = ''
    tax = ''
    # Look at labeled totals, not the highest price: discounts, tender/change and subtotals can mislead.
    matches: list[tuple[int, Decimal]] = []
    for index, line in enumerate(lines):
        nums = AMOUNT_RE.findall(line)
        if not nums:
            continue
        try:
            amount = Decimal(nums[-1].replace(',', ''))
        except Exception:
            continue
        if not amount.is_finite() or amount <= 0:
            continue
        if TAX_RE.search(line) and not TOTAL_RE.search(line):
            tax = f'{amount:.2f}'
        if TOTAL_RE.search(line) and not AVOID_RE.search(line):
            weight = 2 if re.search(r'GRAND\s+TOTAL|AMOUNT\s+(?:PAID|DUE)', line, re.I) else 1
            matches.append((weight * 100 + index, amount))
    if matches:
        total = f'{max(matches, key=lambda item: item[0])[1]:.2f}'

    return {'merchant': merchant, 'purchase_date': purchase_date, 'total': total, 'tax': tax,
            'category': detect_category(merchant or 'UNRECOGNIZED', 'expense'),
            'items': extract_items(text, total)}



def _clean_money(value) -> str:
    if value is None or isinstance(value, bool):
        return ''
    raw = str(value).strip().replace('$', '').replace(',', '')
    if not re.fullmatch(r'\d{1,12}(?:\.\d{1,2})?', raw):
        return ''
    number = Decimal(raw)
    return f'{number:.2f}' if number.is_finite() and number > 0 else ''


def _date_from_vision(value) -> str:
    if not isinstance(value, str):
        return ''
    raw = value.strip()
    try:
        parsed = date.fromisoformat(raw)
    except ValueError:
        return ''
    return parsed.isoformat() if 2000 <= parsed.year <= date.today().year + 1 else ''


def merge_visual_details(ocr: dict, visual: dict) -> tuple[dict, list[str]]:
    """Treat visual output as untrusted suggestions, never an automatic ledger import."""
    merged = dict(ocr)
    warnings: list[str] = []
    if not isinstance(visual, dict) or not visual:
        return merged, warnings

    visual_date = _date_from_vision(visual.get('purchase_date'))
    if visual_date:
        if merged.get('purchase_date') and merged['purchase_date'] != visual_date:
            warnings.append('OCR and vision disagree about the date; check the image.')
        else:
            merged['purchase_date'] = visual_date
    merchant = visual.get('merchant')
    if isinstance(merchant, str) and 2 <= len(merchant.strip()) <= 120:
        candidate = re.sub(r'[^\w)&. -]+$', '', merchant).strip(' >{<*:.- ')
        if candidate and (not merged.get('merchant') or len(merged['merchant'].split()) > 4 or
                          any(ch in merged['merchant'] for ch in '<>{}')):
            merged['merchant'] = candidate
    for key in ('total', 'tax'):
        money = _clean_money(visual.get(key))
        if not money:
            continue
        if not merged.get(key):
            merged[key] = money
        elif merged[key] != money:
            warnings.append(f'OCR and vision disagree about {key}; verify the amount.')
    cleaned_items: list[dict] = []
    for raw in visual.get('items', []) if isinstance(visual.get('items'), list) else []:
        if not isinstance(raw, dict):
            continue
        name = raw.get('name')
        if not isinstance(name, str):
            continue
        name = re.sub(r'\s+', ' ', name).strip(' -.:#')[:160]
        if len(name) < 2 or not re.search(r'[A-Za-z]{2}', name):
            continue
        # Treat vision mistakes like SUBTOTAL or TEND as non-products.
        if re.search(r'\b(?:subtotal|total|tax|tend|tender|change|cash|payment|debit|credit|balance)\b', name, re.I):
            continue
        price = _clean_money(raw.get('price'))
        if not price:
            continue
        if merged.get('total') and Decimal(price) > Decimal(merged['total']):
            continue
        quantity = raw.get('quantity', 1)
        try:
            qty = Decimal(str(quantity or 1))
        except Exception:
            qty = Decimal(1)
        if not qty.is_finite() or not Decimal('0.01') <= qty <= Decimal('10000'):
            qty = Decimal(1)
        cleaned_items.append({'name': name, 'quantity': str(qty), 'price': price})
        if len(cleaned_items) == 80:
            break
    if cleaned_items:
        merged['items'] = cleaned_items
    if not merged.get('purchase_date'):
        warnings.append('Purchase date could not be confirmed. Enter it manually.')
    if not merged.get('items'):
        warnings.append('No reliable product names detected; add them manually if needed.')
    return merged, warnings


class ReceiptLineItem(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    price: Decimal | None = Field(default=None, ge=0, max_digits=18, decimal_places=2)
    quantity: Decimal | None = Field(default=1, gt=0, max_digits=10, decimal_places=2)


class ReceiptSave(BaseModel):
    sha256: str = Field(pattern=r'^[0-9a-f]{64}$')
    merchant: str = Field(min_length=2, max_length=120)
    purchase_date: date
    total: Decimal = Field(gt=0, max_digits=18, decimal_places=2)
    tax: Decimal | None = Field(default=None, ge=0, max_digits=18, decimal_places=2)
    category: str = Field(min_length=1, max_length=100)
    note: str | None = Field(default=None, max_length=500)
    transaction_id: int | None = Field(default=None, gt=0)
    items: list[ReceiptLineItem] = Field(default_factory=list, max_length=80)
    ledger_action: Literal['receipt_only', 'expense', 'income'] = 'receipt_only'
    confirm_similar_expense: bool = False


def serialize_receipt(receipt: SmartReceipt) -> dict:
    return {
        'id': receipt.id, 'merchant': receipt.merchant,
        'purchase_date': receipt.purchase_date.isoformat(), 'total': f'{receipt.total:.2f}',
        'tax': f'{receipt.tax:.2f}' if receipt.tax is not None else None,
        'category': receipt.category, 'note': receipt.note,
        'transaction_id': receipt.transaction_id,
        'items': receipt.items or [],
        'has_file': bool(receipt.file_mime),
        'created_at': receipt.created_at.isoformat(),
    }


@router.post('/preview')
async def preview_receipt(file: Annotated[UploadFile, File(...)], db: DB, user: CurrentUser):
    content, kind = await read_upload(file)
    digest = sha256(content).hexdigest()
    existing = db.scalar(select(SmartReceipt.id).where(SmartReceipt.user_id == user.id, SmartReceipt.sha256 == digest))
    # OCR and model inference are CPU/GPU-heavy: do not block the FastAPI event loop.
    import asyncio
    text, notice = await asyncio.to_thread(extract_text, content, kind)
    base = parse_receipt(text)
    visual_text, visual, warnings = await asyncio.to_thread(recognize_receipt, content, kind)
    if visual_text:
        visual_base = parse_receipt(visual_text)
        for key in ('merchant', 'purchase_date', 'total', 'tax'):
            if not base.get(key) and visual_base.get(key):
                base[key] = visual_base[key]
        if visual_base.get('items') and not base.get('items'):
            base['items'] = visual_base['items']
    suggestions, field_warnings = merge_visual_details(base, visual)
    warnings.extend(field_warnings)
    warnings.extend(quality_warnings(suggestions))
    # An OCR/vision discrepancy is a review hint, not an automatic override.
    warnings = list(dict.fromkeys(warnings))
    if visual_text or visual:
        notice = 'Local vision AI suggestions are approximate; verify every field and product before saving.'
    return {'sha256': digest, 'already_saved': existing is not None, 'suggestions': suggestions,
            'extraction_notice': notice, 'warnings': warnings,
            'has_text': bool(text.strip() or visual_text or visual),
            'notice': 'Suggestions require your review. No transaction is created unless you select Expense or Income.'}


@router.get('')
def list_receipts(db: DB, user: CurrentUser):
    receipts = db.scalars(select(SmartReceipt).options(defer(SmartReceipt.file_content)).where(SmartReceipt.user_id == user.id)
                          .order_by(SmartReceipt.created_at.desc(), SmartReceipt.id.desc()).limit(100)).all()
    return [serialize_receipt(r) for r in receipts]


@router.get('/search')
def search_receipts(db: DB, user: CurrentUser, q: str):
    """Search merchant, reviewed product descriptions, category and notes, across all dates."""
    needle = ' '.join(q.split())
    if not 2 <= len(needle) <= 80:
        raise HTTPException(422, 'Search must be 2 to 80 characters.')
    escaped = needle.replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
    pattern = f'%{escaped}%'
    rows = db.scalars(
        select(SmartReceipt).options(defer(SmartReceipt.file_content))
        .where(SmartReceipt.user_id == user.id,
               or_(SmartReceipt.merchant.ilike(pattern, escape='\\'),
                   SmartReceipt.category.ilike(pattern, escape='\\'),
                   SmartReceipt.note.ilike(pattern, escape='\\'),
                   cast(SmartReceipt.items, String).ilike(pattern, escape='\\')))
        .order_by(SmartReceipt.purchase_date.desc(), SmartReceipt.id.desc()).limit(1000)
    ).all()
    # The SQL text cast of items also matches JSON keys; keep only real matches.
    return [serialize_receipt(r) for r in rows if receipt_matches(needle, r)][:50]


@router.post('/{receipt_id}/rescan')
async def rescan_saved_receipt(receipt_id: int, db: DB, user: CurrentUser):
    """Preview new AI suggestions from a stored original; NEVER overwrite reviewed data."""
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.user_id == user.id, SmartReceipt.id == receipt_id))
    if receipt is None:
        raise HTTPException(404, 'Receipt not found.')
    formats = {'image/jpeg': 'jpeg', 'image/png': 'png',
               'image/webp': 'webp', 'application/pdf': 'pdf'}
    if not receipt.file_content or receipt.file_mime not in formats:
        raise HTTPException(404, 'This receipt has no original image or PDF to scan.')
    import asyncio
    content, kind = bytes(receipt.file_content), formats[receipt.file_mime]
    text, notice = await asyncio.to_thread(extract_text, content, kind)
    base = parse_receipt(text)
    visual_text, visual, warnings = await asyncio.to_thread(recognize_receipt, content, kind)
    if visual_text:
        fallback = parse_receipt(visual_text)
        for key in ('merchant', 'purchase_date', 'total', 'tax', 'items'):
            if not base.get(key) and fallback.get(key):
                base[key] = fallback[key]
    suggestions, issues = merge_visual_details(base, visual)
    warnings.extend(issues)
    warnings.extend(quality_warnings(suggestions))
    return {'suggestions': suggestions, 'warnings': list(dict.fromkeys(warnings)),
            'extraction_notice': 'Re-scan suggestions require review; existing receipt and transactions are unchanged.'}


@router.get('/matches')
def matching_transactions(db: DB, user: CurrentUser, amount: Decimal, purchase_date: date):
    if amount <= 0 or amount > Decimal('9999999999999999.99'):
        raise HTTPException(422, 'Invalid amount')
    start, end = purchase_date - timedelta(days=7), purchase_date + timedelta(days=7)
    booked = select(SmartReceipt.transaction_id).where(
        SmartReceipt.user_id == user.id, SmartReceipt.transaction_id.is_not(None))
    rows = db.scalars(select(Transaction).where(
        Transaction.user_id == user.id, Transaction.kind == 'expense',
        Transaction.amount == amount, Transaction.transaction_date >= start,
        Transaction.transaction_date <= end, Transaction.id.not_in(booked))
        .order_by(Transaction.transaction_date.desc()).limit(15)).all()
    return [{'id': r.id, 'date': r.transaction_date.isoformat(), 'description': r.description or r.category,
             'amount': f'{r.amount:.2f}', 'category': r.category} for r in rows]


@router.post('', status_code=201)
async def save_receipt(data: Annotated[str, Form(...)], file: Annotated[UploadFile, File(...)],
                       db: DB, user: CurrentUser):
    # Reupload the identical bytes; never trust a client-provided digest alone.
    try:
        payload = ReceiptSave.model_validate_json(data)
    except Exception as exc:
        raise HTTPException(422, 'Check the receipt fields before saving.') from exc
    content, kind = await read_upload(file)
    if sha256(content).hexdigest() != payload.sha256:
        raise HTTPException(409, 'The file changed since preview. Scan it again.')
    if payload.tax is not None and payload.tax > payload.total:
        raise HTTPException(422, 'Tax cannot exceed the receipt total.')
    if payload.purchase_date > date.today() + timedelta(days=1):
        raise HTTPException(422, 'Receipt date cannot be in the future.')
    merchant = ' '.join(payload.merchant.split())
    category = ' '.join(payload.category.split())
    if len(merchant) < 2 or not category:
        raise HTTPException(422, 'Enter a merchant and category.')
    if payload.ledger_action != 'receipt_only' and payload.transaction_id is not None:
        raise HTTPException(422, 'Choose a new transaction or an existing match, not both.')

    if payload.transaction_id is not None:
        tx = db.scalar(select(Transaction).where(Transaction.id == payload.transaction_id,
            Transaction.user_id == user.id, Transaction.kind == 'expense'))
        if tx is None:
            raise HTTPException(404, 'Expense transaction not found in your account.')
        if tx.amount != payload.total:
            raise HTTPException(422, 'Linked transaction must have the same amount as the receipt.')
        if abs((tx.transaction_date - payload.purchase_date).days) > 7:
            raise HTTPException(422, 'Linked transaction must be within 7 days of the receipt.')
        other = db.scalar(select(SmartReceipt.id).where(
            SmartReceipt.user_id == user.id, SmartReceipt.transaction_id == payload.transaction_id))
        if other is not None:
            raise HTTPException(409, 'This transaction already has a receipt.')
    existing = db.scalar(select(SmartReceipt.id).where(
        SmartReceipt.user_id == user.id, SmartReceipt.sha256 == payload.sha256))
    if existing is not None:
        raise HTTPException(409, 'This receipt is already saved.')
    linked_transaction_id = payload.transaction_id

    if payload.ledger_action == 'expense' and not payload.confirm_similar_expense:
        duplicate = db.scalar(select(Transaction.id).where(
            Transaction.user_id == user.id, Transaction.kind == 'expense',
            Transaction.amount == payload.total,
            Transaction.transaction_date >= payload.purchase_date - timedelta(days=1),
            Transaction.transaction_date <= payload.purchase_date + timedelta(days=1)
        ).limit(1))
        if duplicate is not None:
            raise HTTPException(409, 'An expense with the same amount and nearby date already exists. Choose Receipt only and link it, or explicitly allow a separate expense.')

    if payload.ledger_action in ('expense', 'income'):
        transaction = Transaction(
            user_id=user.id,
            source='receipt',
            account_id=None,
            kind=payload.ledger_action,
            amount=payload.total,
            category=category,
            description=f'Receipt: {merchant}',
            transaction_date=payload.purchase_date,
        )
        db.add(transaction)
        db.flush()
        linked_transaction_id = transaction.id

    receipt = SmartReceipt(user_id=user.id, sha256=payload.sha256, merchant=merchant,
        purchase_date=payload.purchase_date, total=payload.total, tax=payload.tax,
        category=category, note=payload.note or None, transaction_id=linked_transaction_id,
        items=[item.model_dump(mode='json', exclude_none=True) for item in payload.items],
        file_content=content,
        file_mime={
            'jpeg': 'image/jpeg',
            'png': 'image/png',
            'webp': 'image/webp',
            'pdf': 'application/pdf',
        }[kind])
    db.add(receipt)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, 'This receipt or transaction has already been linked.') from exc
    db.refresh(receipt)
    return serialize_receipt(receipt)


class ReceiptItemsUpdate(BaseModel):
    """Correct previously reviewed product names without changing the ledger."""
    items: list[ReceiptLineItem] = Field(default_factory=list, max_length=80)


@router.patch('/{receipt_id}/items')
def update_receipt_items(receipt_id: int, payload: ReceiptItemsUpdate, db: DB, user: CurrentUser):
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.id == receipt_id, SmartReceipt.user_id == user.id
    ))
    if receipt is None:
        raise HTTPException(404, 'Receipt not found.')
    receipt.items = [item.model_dump(mode='json', exclude_none=True) for item in payload.items]
    db.commit()
    db.refresh(receipt)
    return serialize_receipt(receipt)


@router.get('/{receipt_id}/file')
def get_receipt_file(receipt_id: int, db: DB, user: CurrentUser):
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.id == receipt_id,
        SmartReceipt.user_id == user.id
    ))

    if receipt is None:
        raise HTTPException(404, 'Receipt not found.')

    if not receipt.file_content:
        raise HTTPException(
            404,
            'This older receipt has no saved original file.'
        )

    extensions = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
    }

    if receipt.file_mime not in extensions:
        raise HTTPException(415, 'Unsupported receipt file type.')

    extension = extensions[receipt.file_mime]

    return Response(
        content=bytes(receipt.file_content),
        media_type=receipt.file_mime,
        headers={
            'Content-Disposition':
                f'inline; filename="receipt-{receipt.id}.{extension}"',
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
            'Content-Security-Policy': 'sandbox',
        }
    )


@router.patch('/{receipt_id}/file')
async def attach_old_receipt_file(receipt_id: int, file: Annotated[UploadFile, File(...)], db: DB, user: CurrentUser):
    """Restore an older receipt's original only when its SHA-256 matches exactly."""
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.id == receipt_id, SmartReceipt.user_id == user.id
    ))
    if receipt is None:
        raise HTTPException(404, 'Receipt not found.')
    if receipt.file_content:
        raise HTTPException(409, 'This receipt already has its original file.')
    content, kind = await read_upload(file)
    if sha256(content).hexdigest() != receipt.sha256:
        raise HTTPException(409, 'This file is different from the original scanned receipt.')
    receipt.file_content = content
    receipt.file_mime = {
        'jpeg': 'image/jpeg', 'png': 'image/png',
        'webp': 'image/webp', 'pdf': 'application/pdf',
    }[kind]
    db.commit()
    db.refresh(receipt)
    return serialize_receipt(receipt)


@router.delete('/{receipt_id}')
def delete_receipt(receipt_id: int, db: DB, user: CurrentUser):
    receipt = db.scalar(select(SmartReceipt).where(
        SmartReceipt.id == receipt_id, SmartReceipt.user_id == user.id))
    if receipt is None:
        raise HTTPException(404, 'Receipt not found.')
    db.delete(receipt)
    db.commit()
    return {'message': 'Receipt details deleted; transactions were not changed.'}
