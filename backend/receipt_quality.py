"""Checks for receipt OCR suggestions; never silently changes financial records.

Receipt images and parsed descriptions are untrusted user data. Only warnings and
reviewable suggestions are returned; final values are always user-confirmed.
"""
from __future__ import annotations

from decimal import Decimal, InvalidOperation
import re

SUMMARY_NAME = re.compile(
    r'\b(?:sub\s*total|tota[l1]|tax|tender|tend|change|balance|amount\s+due|'
    r'cash\s*back|credit\s*card|debit\s*card|visa|mastercard|payment|'
    r'items?\s+sold|refund|store\s+number|receipt\s+number)\b', re.I
)


def normalized_items(items: object, total: str = '') -> list[dict]:
    """Validate models' line items and filter payment/summary OCR artifacts."""
    if not isinstance(items, list):
        return []
    try:
        maximum = Decimal(str(total).replace(',', '')) if total else None
    except (InvalidOperation, ValueError):
        maximum = None
    cleaned = []
    for row in items[:160]:
        if not isinstance(row, dict):
            continue
        name = re.sub(r'\s+', ' ', str(row.get('name', ''))).strip(' -.:#*')[:160]
        if len(name) < 2 or not re.search(r'[a-z]{2}', name, re.I) or SUMMARY_NAME.search(name):
            continue
        try:
            price = Decimal(str(row.get('price', '')).replace('$', '').replace(',', ''))
            quantity = Decimal(str(row.get('quantity') or 1))
        except (InvalidOperation, ValueError, TypeError):
            continue
        if not (price.is_finite() and quantity.is_finite() and price > 0 and Decimal('.01') <= quantity <= 10000):
            continue
        if maximum is not None and price > maximum:
            continue
        cleaned.append({'name': name, 'quantity': str(quantity), 'price': f'{price:.2f}'})
        if len(cleaned) >= 80:
            break
    return cleaned


def quality_warnings(suggestions: dict) -> list[str]:
    """Check arithmetic conservatively; discounts/tips can cause mismatches."""
    warnings: list[str] = []
    if not suggestions.get('purchase_date'):
        warnings.append('Purchase date needs your review. Enter it manually if unreadable.')
    rows = normalized_items(suggestions.get('items'), str(suggestions.get('total') or ''))
    suggestions['items'] = rows
    if not rows:
        warnings.append('No reliable products were found. Check the image and add products manually.')
        return warnings
    try:
        total = Decimal(str(suggestions.get('total') or ''))
        tax = Decimal(str(suggestions.get('tax') or '0'))
    except (InvalidOperation, ValueError):
        return warnings
    if total <= 0 or tax < 0:
        return warnings
    product_sum = sum((Decimal(item['price']) for item in rows), Decimal('0'))
    difference = total - tax - product_sum
    tolerance = max(Decimal('0.05'), total * Decimal('.01'))
    if difference < -tolerance:
        warnings.append('Detected product prices exceed the receipt total before tax. Check for summary lines or incorrect prices.')
    elif difference > tolerance:
        warnings.append('Products do not add up to the receipt total. Some items, discounts or fees may be missing.')
    return warnings
