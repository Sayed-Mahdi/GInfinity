"""v0.10.8: offline in-memory PDF and UI contract tests (no live DB)."""
from io import BytesIO
from pathlib import Path
import ast
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import csv
import io
import hashlib
import re
from collections import defaultdict
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal
from fastapi import HTTPException
import fitz

from backend.import_pdf import pdf_to_csv
# Load only the pure parsing functions to keep this smoke test independent of
# a running PostgreSQL instance, DB credentials or a network connection.
backend_text = (Path(__file__).resolve().parents[1] / "backend/imports_api.py").read_text()
module = ast.parse(backend_text)
pure_names = {"normalize_header", "pick", "detect_category", "parse_money", "blank_amount", "parse_date", "parse_csv_bytes", "parse_statement_bytes"}
selected_defs = [node for node in module.body if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name in pure_names]
namespace = dict(csv=csv, io=io, hashlib=hashlib, re=re, defaultdict=defaultdict,
                 date=date, datetime=datetime, Decimal=Decimal, InvalidOperation=InvalidOperation,
                 HTTPException=HTTPException, pdf_to_csv=pdf_to_csv, MAX_BYTES=2*1024*1024,
                 MAX_ROWS=1000, SIGN=Literal["positive_income", "positive_expense"],
                 DATE_NAMES=('date', 'transactiondate', 'postingdate', 'posteddate', 'postdate', 'effectivedate'),
                 DESC_NAMES=('description', 'merchant', 'payee', 'memo', 'details', 'name', 'transactiondescription'),
                 AMOUNT_NAMES=('amount', 'transactionamount', 'value'),
                 DEBIT_NAMES=('debit', 'withdrawal', 'withdrawals', 'moneyout', 'outflow', 'debitamount'),
                 CREDIT_NAMES=('credit', 'deposit', 'deposits', 'moneyin', 'inflow', 'creditamount'),
                 CATEGORY_NAMES=('category', 'transactioncategory'),
                 REFERENCE_NAMES=('transactionid', 'reference', 'referencenumber', 'referenceid', 'fitid'),
                 CURRENCY_NAMES=('currency', 'currencycode'),
                 TRANSFER_HINTS=('TRANSFER TO', 'TRANSFER FROM', 'INTERNAL TRANSFER', 'CREDIT CARD PAYMENT',
                                 'PAYMENT THANK YOU', 'AUTOPAY PAYMENT', 'ONLINE TRANSFER', 'BALANCE TRANSFER'))
exec(compile(ast.Module(body=selected_defs, type_ignores=[]), "imports_api.py", "exec"), namespace)
parse_csv_bytes = namespace["parse_csv_bytes"]
parse_statement_bytes = namespace["parse_statement_bytes"]

ROOT = Path(__file__).resolve().parents[1]
page = (ROOT / "web/app/imports/page.tsx").read_text()
css = (ROOT / "web/app/imports/imports.module.css").read_text()
backend = (ROOT / "backend/imports_api.py").read_text()


def pdf_statement(style="debit"):
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)
    x = [45, 130, 380, 460, 535]
    headers = ["Date", "Description", "Debit", "Credit", "Balance"] if style == "debit" else ["Date", "Description", "Amount", "Balance"]
    for pos, text in zip(x, headers):
        page.insert_text((pos, 60), text)
    if style == "debit":
        data = [(85, ["10/18/2026", "STARBUCKS CAFE", "$21.45", "", "$1587.30"]),
                (111, ["10/19/2026", "PAYROLL", "", "$1200.00", "$2787.30"])]
        for y, values in data:
            for pos, value in zip(x, values):
                if value: page.insert_text((pos, y), value)
    else:
        data = [(85, ["10/18/2026", "STARBUCKS CAFE", "-21.45", "$1587.30"]),
                (111, ["10/19/2026", "PAYROLL", "+1200.00", "$2787.30"])]
        for y, values in data:
            for pos, value in zip([45, 130, 380, 535], values):
                if value: page.insert_text((pos, y), value)
    payload = doc.tobytes()
    doc.close()
    return payload


def assert_reject(payload, reason):
    try: pdf_to_csv(payload)
    except HTTPException as exc:
        assert exc.status_code in (413, 422), (reason, exc)
    else:
        raise AssertionError(f"Should reject {reason}")


pdf = pdf_statement()
rows = parse_statement_bytes(pdf, True, "positive_income")
assert len(rows) == 2, rows
assert rows[0]["description"] == "STARBUCKS CAFE", rows
assert rows[0]["amount"] == "21.45" and rows[0]["kind"] == "expense", rows
assert rows[1]["amount"] == "1200.00" and rows[1]["kind"] == "income", rows
assert all(row['fingerprint'] and not row['error'] for row in rows)
assert parse_statement_bytes(pdf, True, "positive_expense")[0]["kind"] == "expense"  # debit/credit overrides sign
amount_rows = parse_statement_bytes(pdf_statement("amount"), True, "positive_income")
assert [r['kind'] for r in amount_rows] == ['expense', 'income'], amount_rows
assert [r['amount'] for r in amount_rows] == ['21.45', '1200.00'], amount_rows

csv_source = b"Date,Description,Debit,Credit\n10/18/2026,STARBUCKS CAFE,21.45,\n10/19/2026,PAYROLL,,1200.00\n"
assert [r["fingerprint"] for r in parse_csv_bytes(csv_source, "positive_income")] == [r["fingerprint"] for r in rows], "PDF and CSV must share duplicate fingerprints"
assert_reject(b"not a pdf", "bad PDF signature")
assert_reject(pdf[:30], "truncated PDF")
scanned = fitz.open(); scanned.new_page(); assert_reject(scanned.tobytes(), "image-only PDF"); scanned.close()
assert_reject(b"%PDF-" + b"0" * (8 * 1024 * 1024), "oversized PDF")
assert "application/pdf" in page and "Choose PDF or CSV" in page
assert "Upload your bank statement" in page and 'className={styles.guideLink}' in page
assert "max-width:510px" in css and "margin:22px auto 0" in css
assert "api.previewImport(formData())" in page and "api.commitImport(data)" in page
assert "read_statement" in backend and "parse_statement_bytes" in backend
assert "sha256(content).hexdigest()" in backend
print("PASS: PDF extraction, debit/credit interpretation, balance exclusion, CSV/PDF duplicate fingerprints, invalid PDF rejection, centered vertical UI, preview and approval preservation")
