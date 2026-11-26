"""Conservative receipt line-item suggestions; suggestions always require review."""
from __future__ import annotations

from decimal import Decimal, InvalidOperation
import re

AMOUNT = r"\d{1,7}(?:,\d{3})*\.\d{2}"
# Require an actual price at the end of the product line.
ITEM_RE = re.compile(rf"^(?P<name>.+?)\s+\$?(?P<price>{AMOUNT})(?:\s+[A-Z])?$", re.I)
SUMMARY = re.compile(
    r"\b(?:SUB\s*TOTAL|SUBTOTA\w*|TOTAL|TOTA[L1]|SALES?\s*TAX|TAX|TEND\w*|"
    r"BALANCE|AMOUNT\s+(?:PAID|DUE)|CASH|CHANGE|CHNG|CARD|VISA|MASTER\s*CARD|"
    r"DEBIT|CREDIT|PAYMENT|PAID|GIFT\s*CARD|DISCOUNT|SAVINGS|COUPON|"
    r"REFUND|RETURN|REWARDS|RECEIPT|INVOICE|ORDER|TRANSACTION|AUTH|"
    r"PHONE|POINTS|TIP|CASHIER|CUSTOMER|SHIPPING|DELIVERY|FEE|"
    r"ITEMS\s+SOLD|BARCODE)\b", re.I,
)
DATE_RE = re.compile(r"\b\d{1,4}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}\b")
BARCODE_RE = re.compile(r"\b\d{12,}\b")


def receipt_matches(needle: str, receipt, tags=None) -> bool:
    """Exact check behind the broad SQL filter: match merchant, category, note, product
    names and tags, never the JSON field names ("name", "price", "quantity")."""
    n = needle.casefold()
    fields = [receipt.merchant, receipt.category, receipt.note or '']
    fields += [str(item.get('name', '')) for item in (receipt.items or []) if isinstance(item, dict)]
    fields += [str(tag) for tag in (tags or [])]
    return any(n in (value or '').casefold() for value in fields)


def extract_items(text: str, receipt_total: str = "") -> list[dict]:
    items: list[dict] = []
    try:
        maximum = Decimal(str(receipt_total).replace(',', '')) if receipt_total else None
    except InvalidOperation:
        maximum = None

    for raw in text.splitlines():
        line = ' '.join(raw.split())
        if not 4 <= len(line) <= 180:
            continue
        # Printed receipts normally list products before payment summaries.
        if re.search(r'\b(?:SUB\s*TOTAL|SUBTOTA\w*|GRAND\s*TOTAL)\b', line, re.I):
            break
        if SUMMARY.search(line) or DATE_RE.search(line) or BARCODE_RE.search(line):
            continue
        match = ITEM_RE.fullmatch(line)
        if not match:
            continue
        name = re.sub(r'^\d{5,14}\s+', '', match['name']).strip(' -.:#*')
        if not 2 <= len(name) <= 160 or not re.search(r'[A-Za-z]{2}', name):
            continue
        # Reject rows which look like nonsensical OCR/stand-alone payment metadata.
        if SUMMARY.search(name):
            continue
        try:
            price = Decimal(match['price'].replace(',', ''))
        except InvalidOperation:
            continue
        if price <= 0 or (maximum is not None and price > maximum):
            continue
        items.append({'name': name, 'quantity': '1', 'price': f'{price:.2f}'})
        if len(items) >= 80:
            break
    return items
