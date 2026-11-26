"""Careful, in-memory extraction of *text-based, tabular* USD bank PDFs.

This is intentionally not an OCR or general-purpose LLM extractor. Ambiguous
layouts are rejected instead of silently inventing financial transactions.
Rows are normalized to the existing CSV importer to retain duplicate detection,
transfer review, category suggestions and commit-time validation.
"""
from __future__ import annotations

import csv
import io
import re
from collections import defaultdict

from fastapi import HTTPException

MAX_PDF_BYTES = 8 * 1024 * 1024
MAX_PDF_PAGES = 20
MAX_PDF_TEXT = 500_000
MAX_PDF_ROWS = 1000

_DATE = re.compile(r"^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})$")
_FOREIGN_CURRENCY = re.compile(r"(?:[€£₹¥]|\b(?:EUR|GBP|INR|CAD|AUD|JPY|CNY)\b)", re.IGNORECASE)
_MONEY = re.compile(r"^[-+]?(?:\$)?(?:\(\$?)?\d{1,3}(?:,\d{3})*(?:\.\d{2})\)?$|^[-+]?(?:\$)?\d+\.\d{2}$")


def _lines(page) -> list[list[tuple]]:
    # Word-level coordinates let us distinguish Balance from Amount instead of
    # importing the wrong figure from a bank-statement table.
    words = sorted(page.get_text("words"), key=lambda w: ((w[1] + w[3]) / 2, w[0]))
    groups: list[list[tuple]] = []
    cy: float | None = None
    for word in words:
        mid = (word[1] + word[3]) / 2
        if cy is None or abs(mid - cy) > 4:
            groups.append([word])
            cy = mid
        else:
            groups[-1].append(word)
            cy = sum((w[1] + w[3]) / 2 for w in groups[-1]) / len(groups[-1])
    return [sorted(line, key=lambda w: w[0]) for line in groups]


def _columns(words: list[tuple]) -> dict[str, float] | None:
    found: dict[str, float] = {}
    for w in words:
        token = re.sub(r"[^a-z]", "", w[4].lower())
        if token in ("date", "posted", "postingdate", "transactiondate") and "date" not in found:
            found["date"] = w[0]
        elif token in ("description", "details", "merchant", "payee", "transaction") and "description" not in found:
            found["description"] = w[0]
        elif token in ("debit", "withdrawal", "withdrawals", "moneyout") and "debit" not in found:
            found["debit"] = w[0]
        elif token in ("credit", "deposit", "deposits", "moneyin") and "credit" not in found:
            found["credit"] = w[0]
        elif token in ("amount", "value") and "amount" not in found:
            found["amount"] = w[0]
        elif token in ("balance", "runningbalance") and "balance" not in found:
            found["balance"] = w[0]
    if {"date", "description"}.issubset(found) and ("amount" in found or {"debit", "credit"}.issubset(found)):
        if found["description"] <= found["date"]:
            return None
        if any(found[k] <= found["description"] for k in ("amount", "debit", "credit") if k in found):
            return None
        return found
    return None


def _normalize_money(value: str) -> str:
    # CSV parser validates the value; here we only normalize display punctuation.
    return value.replace("$", "").replace("+", "").strip()


def _parse_row(words: list[tuple], cols: dict[str, float]) -> dict[str, str] | None:
    if not words:
        return None
    start = words[0][4].strip()
    if not _DATE.fullmatch(start):
        return None
    money_cols = [key for key in ("debit", "credit", "amount", "balance") if key in cols]
    first_money = min(cols[k] for k in money_cols)
    date = start
    description_words = [w[4] for w in words[1:] if w[0] < first_money - 8]
    if not description_words:
        raise HTTPException(422, f"PDF row {date} has no recognizable description. Export a CSV instead.")
    description = " ".join(description_words)
    buckets: dict[str, list[str]] = defaultdict(list)
    for w in words[1:]:
        if w[0] < first_money - 8:
            continue
        value = w[4].strip()
        if not _MONEY.fullmatch(value):
            if value in ("$", "USD"):
                continue
            # A trailing text column must never be mistaken for an amount.
            continue
        nearest = min(money_cols, key=lambda k: abs(w[0] - cols[k]))
        buckets[nearest].append(value)

    out = {"Date": date, "Description": description}
    if "amount" in cols:
        values = buckets["amount"]
        if len(values) != 1:
            raise HTTPException(422, f"Ambiguous amount on PDF row {date}; use CSV export instead.")
        out["Amount"] = _normalize_money(values[0])
    else:
        debit, credit = buckets["debit"], buckets["credit"]
        if len(debit) > 1 or len(credit) > 1 or bool(debit) == bool(credit):
            raise HTTPException(422, f"Ambiguous debit/credit on PDF row {date}; use CSV export instead.")
        out["Debit"] = _normalize_money(debit[0]) if debit else ""
        out["Credit"] = _normalize_money(credit[0]) if credit else ""
    return out


def pdf_to_csv(content: bytes) -> bytes:
    if not content.startswith(b"%PDF-") or len(content) > MAX_PDF_BYTES:
        raise HTTPException(422, "Choose a valid PDF bank statement no larger than 8 MB")
    try:
        import fitz  # PyMuPDF, text extraction only; no OCR or cloud requests.
    except ImportError as exc:
        raise HTTPException(503, "PDF support requires PyMuPDF. Install it in the server's virtual environment.") from exc
    try:
        doc = fitz.open(stream=content, filetype="pdf")
    except Exception as exc:
        raise HTTPException(422, "Unable to read this PDF. Try exporting a CSV instead.") from exc
    with doc:
        if doc.needs_pass:
            raise HTTPException(422, "Password-protected PDF statements are not supported. Export a CSV instead.")
        if not 1 <= len(doc) <= MAX_PDF_PAGES:
            raise HTTPException(413, "PDF must contain 1 to 20 pages")
        records: list[dict[str, str]] = []
        text_count = 0
        mode: str | None = None
        for page in doc:
            columns: dict[str, float] | None = None
            lines = _lines(page)
            if _FOREIGN_CURRENCY.search(" ".join(w[4] for line in lines for w in line)):
                raise HTTPException(422, "This statement may contain non-USD currency. Export a USD CSV instead.")
            text_count += sum(len(w[4]) for line in lines for w in line)
            if text_count > MAX_PDF_TEXT:
                raise HTTPException(413, "PDF contains too much text")
            candidate_date_without_header = False
            for line in lines:
                new_cols = _columns(line)
                if new_cols:
                    next_mode = "Amount" if "amount" in new_cols else "DebitCredit"
                    if mode and mode != next_mode:
                        raise HTTPException(422, "PDF mixes incompatible transaction table layouts. Export a CSV instead.")
                    mode = next_mode
                    columns = new_cols
                    continue
                if not columns and line and _DATE.fullmatch(line[0][4].strip()):
                    candidate_date_without_header = True
                if columns:
                    row = _parse_row(line, columns)
                    if row:
                        records.append(row)
                        if len(records) > MAX_PDF_ROWS:
                            raise HTTPException(413, "Maximum 1,000 transactions per statement")
            if candidate_date_without_header:
                raise HTTPException(422, "This PDF contains dated lines outside a recognized transaction table. Export a CSV to avoid missing transactions.")
        if not records:
            raise HTTPException(422,
                "No readable Date / Description / Amount table found in this PDF. "
                "Scanned, image-only, and unstructured PDFs aren't supported yet; export a CSV instead.")

    fields = ["Date", "Description", "Amount"] if mode == "Amount" else ["Date", "Description", "Debit", "Credit"]
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fields)
    writer.writeheader()
    for row in records:
        writer.writerow(row)
    return output.getvalue().encode("utf-8")
