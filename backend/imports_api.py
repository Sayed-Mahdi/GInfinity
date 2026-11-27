"""Authenticated, preview-first USD CSV and text-PDF statement importing.

No raw statement bytes are written to disk or retained in the database. The
same file is uploaded again on confirmation and re-parsed on the server.
"""
import csv
import hashlib
import io
import json
import re
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.account_models import Account
from backend.auth import DB, CurrentUser
from backend.import_models import ImportReceipt
from backend.models import Transaction
from backend.import_pdf import MAX_PDF_BYTES, pdf_to_csv
from backend.bank_ledger import bank_match_for

router = APIRouter(prefix='/api/imports', tags=['Bank Statement Import'])
MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 1000
SIGN = Literal['positive_income', 'positive_expense']

DATE_NAMES = ('date', 'transactiondate', 'postingdate', 'posteddate', 'postdate', 'effectivedate')
DESC_NAMES = ('description', 'merchant', 'payee', 'memo', 'details', 'name', 'transactiondescription')
AMOUNT_NAMES = ('amount', 'transactionamount', 'value')
DEBIT_NAMES = ('debit', 'withdrawal', 'withdrawals', 'moneyout', 'outflow', 'debitamount')
CREDIT_NAMES = ('credit', 'deposit', 'deposits', 'moneyin', 'inflow', 'creditamount')
CATEGORY_NAMES = ('category', 'transactioncategory')
REFERENCE_NAMES = ('transactionid', 'reference', 'referencenumber', 'referenceid', 'fitid')
CURRENCY_NAMES = ('currency', 'currencycode')

TRANSFER_HINTS = ('TRANSFER TO', 'TRANSFER FROM', 'INTERNAL TRANSFER', 'CREDIT CARD PAYMENT',
                  'PAYMENT THANK YOU', 'AUTOPAY PAYMENT', 'ONLINE TRANSFER', 'BALANCE TRANSFER')


def normalize_header(value: str) -> str:
    return re.sub(r'[^a-z0-9]', '', (value or '').strip().lower())


def pick(headers: dict[str, str], names: tuple[str, ...]) -> str | None:
    return next((headers[item] for item in names if item in headers), None)


def detect_category(description: str, kind: str) -> str:
    if kind == 'income':
        return 'Income'
    text = description.upper()
    groups = (
        ('Subscriptions', ('NETFLIX', 'SPOTIFY', 'APPLE.COM/BILL', 'YOUTUBE PREMIUM', 'ADOBE', 'CHATGPT', 'DISNEY+', 'HULU')),
        ('Groceries', ('WHOLE FOODS', 'TRADER JOE', 'WALMART', 'KROGER', 'ALDI', 'GROCERY', 'COSTCO')),
        ('Dining', ('RESTAURANT', 'CAFE', 'COFFEE', 'STARBUCKS', 'DOORDASH', 'UBER EATS', 'GRUBHUB')),
        ('Transportation', ('UBER TRIP', 'LYFT', 'MTA', 'METRO', 'TOLL', 'GAS STATION')),
        ('Rent', ('RENT PAYMENT', 'APARTMENT RENT')),
        ('Utilities', ('ELECTRIC', 'WATER BILL', 'INTERNET', 'VERIZON', 'T-MOBILE')),
        ('Health', ('PHARMACY', 'CVS', 'WALGREENS', 'DENTAL', 'HOSPITAL')),
        ('Shopping', ('AMAZON', 'TARGET', 'BEST BUY', 'ETSY')),
    )
    for category, phrases in groups:
        if any(phrase in text for phrase in phrases):
            return category
    return 'Other'


def parse_money(raw: str) -> Decimal:
    value = str(raw or '').strip().replace('$', '').replace(',', '').replace(' ', '')
    if not value:
        raise ValueError('Missing amount')
    if value.startswith('(') and value.endswith(')'):
        value = '-' + value[1:-1]
    try:
        amount = Decimal(value)
        if not amount.is_finite() or amount == 0 or amount.copy_abs() > Decimal('9999999999999999.99'):
            raise ValueError('Amount must be a nonzero USD value')
        if amount.as_tuple().exponent < -2:
            raise ValueError('Amount has more than two decimal places')
        return amount.quantize(Decimal('.01'))
    except InvalidOperation as exc:
        raise ValueError('Invalid amount') from exc


def blank_amount(raw: str) -> bool:
    """True for an empty Debit/Credit cell. Many banks fill the unused column with 0.00 or '-'."""
    value = str(raw or '').strip().replace('$', '').replace(',', '').replace(' ', '').strip('()')
    if value in ('', '-', '--'):
        return True
    try:
        return Decimal(value) == 0
    except InvalidOperation:
        return False


def parse_date(value: str) -> date:
    raw = str(value or '').strip()
    for fmt in ('%Y-%m-%d', '%m/%d/%Y', '%m/%d/%y', '%m-%d-%Y', '%m-%d-%y', '%Y/%m/%d'):
        try:
            result = datetime.strptime(raw, fmt).date()
            if not 1900 <= result.year <= 2100:
                raise ValueError('Date is outside the supported range')
            return result
        except ValueError:
            continue
    raise ValueError('Unsupported date format; use YYYY-MM-DD or MM/DD/YYYY')


def parse_csv_bytes(content: bytes, sign: SIGN) -> list[dict]:
    if sign not in ('positive_income', 'positive_expense'):
        raise HTTPException(422, 'Choose how positive amounts are interpreted')
    if not content or len(content) > MAX_BYTES:
        raise HTTPException(413, 'CSV must be non-empty and at most 2 MB')
    if b'\x00' in content:
        raise HTTPException(422, 'Please export a UTF-8 CSV, not an Excel or UTF-16 file')
    try:
        decoded = content.decode('utf-8-sig')
    except UnicodeDecodeError as exc:
        raise HTTPException(422, 'CSV must use UTF-8 encoding') from exc
    try:
        reader = csv.DictReader(io.StringIO(decoded, newline=''), restkey='_extra_fields')
        if not reader.fieldnames:
            raise HTTPException(422, 'The CSV is missing a header row')
        headers = {normalize_header(h): h for h in reader.fieldnames if h is not None}
        date_key, desc_key = pick(headers, DATE_NAMES), pick(headers, DESC_NAMES)
        amount_key = pick(headers, AMOUNT_NAMES)
        debit_key, credit_key = pick(headers, DEBIT_NAMES), pick(headers, CREDIT_NAMES)
        if not date_key or not desc_key or (not amount_key and not (debit_key and credit_key)):
            raise HTTPException(422, 'CSV needs Date, Description and Amount (or Debit and Credit) columns')
        category_key, reference_key, currency_key = pick(headers, CATEGORY_NAMES), pick(headers, REFERENCE_NAMES), pick(headers, CURRENCY_NAMES)
        parsed: list[dict] = []
        occurrences: dict[str, int] = defaultdict(int)
        for row in reader:
            if len(parsed) >= MAX_ROWS:
                raise HTTPException(413, f'Maximum {MAX_ROWS} transactions per CSV')
            if not any(str(v or '').strip() for k, v in row.items() if k != '_extra_fields'):
                continue
            position = len(parsed)
            base = {'index': position, 'date': '', 'description': '', 'amount': '0.00', 'kind': 'expense',
                    'category': 'Other', 'fingerprint': '', 'error': None, 'needs_review': False}
            try:
                if row.get('_extra_fields'):
                    raise ValueError('Unexpected extra columns; check CSV formatting')
                raw_currency = str(row.get(currency_key) or '').strip().upper() if currency_key else ''
                if raw_currency and raw_currency not in ('USD', 'US DOLLAR', 'US DOLLARS', '$'):
                    raise ValueError('Only USD rows can be imported in v0.5')
                tx_date = parse_date(str(row.get(date_key) or ''))
                desc = ' '.join(str(row.get(desc_key) or '').split())
                if not desc or len(desc) > 500:
                    raise ValueError('Description is required (maximum 500 characters)')
                if amount_key:
                    signed = parse_money(str(row.get(amount_key) or ''))
                    income = signed > 0 if sign == 'positive_income' else signed < 0
                    kind = 'income' if income else 'expense'
                    amount = abs(signed)
                else:
                    raw_debit = str(row.get(debit_key) or '').strip()
                    raw_credit = str(row.get(credit_key) or '').strip()
                    raw_debit = '' if blank_amount(raw_debit) else raw_debit
                    raw_credit = '' if blank_amount(raw_credit) else raw_credit
                    if bool(raw_debit) == bool(raw_credit):
                        raise ValueError('Exactly one Debit or Credit amount is required')
                    kind = 'expense' if raw_debit else 'income'
                    amount = abs(parse_money(raw_debit or raw_credit))
                bank_cat = str(row.get(category_key) or '').strip() if category_key else ''
                if bank_cat and len(bank_cat) > 100:
                    bank_cat = ''
                category = bank_cat or detect_category(desc, kind)
                upper = desc.upper()
                review = any(hint in upper for hint in TRANSFER_HINTS)
                ref = str(row.get(reference_key) or '').strip() if reference_key else ''
                if ref and len(ref) > 150:
                    ref = ''
                canonical = f'{tx_date.isoformat()}|{kind}|{amount:.2f}|{desc.casefold()}|{ref.casefold()}'
                occurrences[canonical] += 1
                digest = hashlib.sha256(f'v05|{canonical}|{occurrences[canonical]}'.encode()).hexdigest()
                base.update(date=tx_date.isoformat(), description=desc, amount=f'{amount:.2f}',
                            kind=kind, category=category, fingerprint=digest, needs_review=review)
            except ValueError as exc:
                # Show the raw text so the user can find the rejected line; error rows are never importable.
                base['error'] = str(exc)
                base['date'] = str(row.get(date_key) or '').strip()[:20]
                base['description'] = ' '.join(str(row.get(desc_key) or '').split())[:500]
            parsed.append(base)
        if not parsed:
            raise HTTPException(422, 'CSV contains no transactions')
        return parsed
    except csv.Error as exc:
        raise HTTPException(422, 'Invalid CSV structure') from exc


async def read_statement(file: UploadFile) -> tuple[bytes, bool]:
    """Read raw bytes in-memory. Return original bytes and whether the source is PDF."""
    name = (file.filename or "").lower()
    is_pdf = name.endswith('.pdf')
    if not (is_pdf or name.endswith('.csv')):
        raise HTTPException(422, 'Choose a .csv or .pdf bank statement')
    limit = MAX_PDF_BYTES if is_pdf else MAX_BYTES
    content = await file.read(limit + 1)
    await file.close()
    if len(content) > limit:
        raise HTTPException(413, f"{'PDF must be 8' if is_pdf else 'CSV must be 2'} MB or smaller")
    if not content:
        raise HTTPException(422, 'The bank statement is empty')
    if is_pdf and not content.startswith(b'%PDF-'):
        raise HTTPException(422, 'This is not a valid PDF')
    if not is_pdf and content.startswith(b'%PDF-'):
        raise HTTPException(422, 'File contents do not match the .csv extension')
    return content, is_pdf


def parse_statement_bytes(content: bytes, is_pdf: bool, sign: SIGN) -> list[dict]:
    # Route PDF rows through the original strict CSV validation and fingerprint
    # generation, preserving cross-format duplicate detection and safeguards.
    parsed_content = pdf_to_csv(content) if is_pdf else content
    return parse_csv_bytes(parsed_content, sign)


def checked_account(db: Session, user_id: int, account_id: int) -> Account:
    account = db.scalar(select(Account).where(Account.user_id == user_id, Account.id == account_id))
    if account is None or account.currency != 'USD':
        raise HTTPException(422, 'Select one of your USD accounts')
    if account.archived_at is not None:
        raise HTTPException(409, 'This account is archived. Restore it from Archived accounts before importing statements.')
    return account


def covered_by_bank(db: Session, user_id: int, row: dict) -> bool:
    """A counted bank transaction with the same type and amount within 3 days already covers this row."""
    if row.get('error') or not row.get('date'):
        return False
    return bank_match_for(db, user_id, row['kind'], Decimal(row['amount']), date.fromisoformat(row['date']))


def already_imported(db: Session, user_id: int, account_id: int, rows: list[dict]) -> set[str]:
    digests = [r['fingerprint'] for r in rows if r['fingerprint']]
    if not digests:
        return set()
    return set(db.scalars(select(ImportReceipt.fingerprint).where(
        ImportReceipt.user_id == user_id, ImportReceipt.account_id == account_id,
        ImportReceipt.fingerprint.in_(digests))).all())


@router.post('/preview')
async def preview_import(db: DB, user: CurrentUser, file: UploadFile = File(...),
                         account_id: int = Form(...), sign: SIGN = Form('positive_income')):
    checked_account(db, user.id, account_id)
    content, is_pdf = await read_statement(file)
    rows = parse_statement_bytes(content, is_pdf, sign)
    old = already_imported(db, user.id, account_id, rows)
    for row in rows:
        row['duplicate'] = bool(row['fingerprint'] and row['fingerprint'] in old)
        row['duplicate_reason'] = 'imported' if row['duplicate'] else None
        if not row['duplicate'] and covered_by_bank(db, user.id, row):
            row['duplicate'], row['duplicate_reason'] = True, 'bank'  # already counted from a linked bank
    return {'sha256': hashlib.sha256(content).hexdigest(), 'account_id': account_id,
            'sign': sign, 'rows': rows,
            'eligible': sum(not r['error'] and not r['duplicate'] and not r['needs_review'] for r in rows),
            'duplicates': sum(r['duplicate'] for r in rows),
            'review': sum(r['needs_review'] for r in rows),
            'invalid': sum(bool(r['error']) for r in rows),
            'notice': 'USD only. PDF extraction is supported for readable tables; check every extracted amount and date. Transfers and card payments require separate review; balances are not reconciled automatically.' if is_pdf else 'USD only. Transfers and card payments require separate review; balances are not reconciled automatically.'}


@router.post('/commit')
async def commit_import(db: DB, user: CurrentUser, file: UploadFile = File(...),
                        account_id: int = Form(...), sign: SIGN = Form('positive_income'),
                        sha256: str = Form(...), selected: str = Form(...), categories: str = Form('{}')):
    checked_account(db, user.id, account_id)
    content, is_pdf = await read_statement(file)
    if not re.fullmatch(r'[0-9a-f]{64}', sha256) or hashlib.sha256(content).hexdigest() != sha256:
        raise HTTPException(409, 'The statement has changed. Preview it again before importing.')
    rows = parse_statement_bytes(content, is_pdf, sign)
    try:
        selected_indices = json.loads(selected)
        changes = json.loads(categories)
    except (ValueError, TypeError) as exc:
        raise HTTPException(422, 'Invalid selection or category edits') from exc
    if not isinstance(selected_indices, list) or not selected_indices or len(selected_indices) > MAX_ROWS or not all(
        type(idx) is int and 0 <= idx < len(rows) for idx in selected_indices
    ) or len(selected_indices) != len(set(selected_indices)):
        raise HTTPException(422, 'Select at least one valid transaction')
    if not isinstance(changes, dict) or len(changes) > MAX_ROWS:
        raise HTTPException(422, 'Invalid category edits')
    for key, category in changes.items():
        if not str(key).isdigit() or int(key) >= len(rows) or not isinstance(category, str) or not category.strip() or len(category.strip()) > 100:
            raise HTTPException(422, 'Invalid category edit')
    targets = [rows[i] for i in selected_indices]
    if any(r['error'] or r['needs_review'] for r in targets):
        raise HTTPException(422, 'Invalid rows and possible transfers cannot be imported as transactions')

    imported, duplicate_skipped = 0, 0
    for row in targets:
        if covered_by_bank(db, user.id, row):
            duplicate_skipped += 1  # a linked bank already supplied this transaction
            continue
        # Nested transactions turn a concurrent duplicate into a harmless skip,
        # without rolling back previously inserted rows.
        try:
            with db.begin_nested():
                tx = Transaction(
                    user_id=user.id, account_id=account_id, kind=row['kind'], source='import',
                    amount=Decimal(row['amount']), transaction_date=date.fromisoformat(row['date']),
                    description=row['description'], category=changes.get(str(row['index']), row['category']).strip(),
                )
                db.add(tx)
                db.flush()
                db.add(ImportReceipt(user_id=user.id, account_id=account_id,
                                     transaction_id=tx.id, fingerprint=row['fingerprint']))
                db.flush()
            imported += 1
        except IntegrityError as exc:
            # Ignore only the specific duplicate fingerprint constraint. Other
            # integrity errors indicate bugs or invalid relationships.
            constraint_name = getattr(getattr(exc.orig, 'diag', None), 'constraint_name', None)
            if constraint_name == 'uq_import_receipt_owner_account_fingerprint' or (
                'uq_import_receipt_owner_account_fingerprint' in str(exc.orig) or
                ('import_receipts.user_id' in str(exc.orig) and 'fingerprint' in str(exc.orig))
            ):
                duplicate_skipped += 1
                continue
            raise
    db.commit()
    return {'imported': imported, 'duplicate_skipped': duplicate_skipped, 'account_id': account_id,
            'message': f'Imported {imported} transaction(s). {duplicate_skipped} duplicate(s) skipped.'}
