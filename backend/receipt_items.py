"""Conservative OCR line-item suggestions. Users must review them."""
import re
from decimal import Decimal, InvalidOperation

ITEM_RE = re.compile(
    r"^(?P<name>.+?)\s+\$?(?P<price>\d{1,7}(?:,\d{3})*\.\d{2})"
    r"(?:\s+[A-Z])?$",
    re.I,
)

SKIP_RE = re.compile(
    r"\b(?:subtotal|total|tax|balance|visa|mastercard|amex|cash|"
    r"debit|credit|payment|tender|change|discount|coupon|savings|"
    r"card|authorization|approval|receipt|invoice|order|transaction|"
    r"phone|points|rewards|refund|return|tip|cashier|customer|"
    r"shipping|delivery|fee)\b",
    re.I,
)

DATE_RE = re.compile(
    r"\b\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}\b"
)


def extract_items(text: str, receipt_total: str = "") -> list[dict]:
    items = []
    try:
        maximum = Decimal(receipt_total.replace(",", "")) if receipt_total else None
    except InvalidOperation:
        maximum = None

    for raw in text.splitlines():
        line = " ".join(raw.split())
        if not 4 <= len(line) <= 180:
            continue
        if SKIP_RE.search(line) or DATE_RE.search(line):
            continue

        match = ITEM_RE.match(line)
        if not match:
            continue

        name = match.group("name").strip(" -.:#")
        name = re.sub(r"^\d{5,14}\s+", "", name)
        name = name.strip(" -.:#")

        if not 2 <= len(name) <= 160 or not re.search(r"[A-Za-z]{2}", name):
            continue

        try:
            price = Decimal(match.group("price").replace(",", ""))
        except InvalidOperation:
            continue

        if price <= 0 or (maximum is not None and price > maximum):
            continue

        items.append({
            "name": name,
            "quantity": "1",
            "price": f"{price:.2f}",
        })

        if len(items) >= 80:
            break

    return items
