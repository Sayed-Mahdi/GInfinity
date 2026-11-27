"""Conservative, deterministic detection of likely recurring subscriptions.

Only expense transactions are inspected. Two monthly payments can establish a
*likely* subscription for recognized subscription providers; unknown recurring
charges require review rather than being silently counted. Bank records do NOT
indicate service usage or guarantee future charges.
"""
from __future__ import annotations

import hashlib
import re
from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from statistics import median
from typing import Iterable

# Restrict known-provider matches to distinctive strings. Unknown merchants
# need enough recurrence evidence and explicit user confirmation.
KNOWN = (
    ("Netflix", ("NETFLIX",)),
    ("Spotify", ("SPOTIFY",)),
    ("YouTube Premium", ("YOUTUBE PREMIUM", "YOUTUBE RED")),
    ("Disney+", ("DISNEY+", "DISNEY PLUS", "DISNEYPLUS")),
    ("Hulu", ("HULU",)),
    ("Adobe", ("ADOBE",)),
    ("ChatGPT", ("CHATGPT", "OPENAI")),
    ("Apple Services", ("APPLE.COM/BILL", "APPLE COM BILL")),
    ("Microsoft 365", ("MICROSOFT 365", "MSFT 365")),
    ("Dropbox", ("DROPBOX",)),
    ("iCloud", ("ICLOUD",)),
    ("Amazon Prime", ("AMAZON PRIME", "PRIME VIDEO")),
    ("Paramount+", ("PARAMOUNT+", "PARAMOUNT PLUS")),
    ("Max", ("HBOMAX", "HBO MAX", "MAX.COM/BILL")),
    ("Planet Fitness", ("PLANET FITNESS",)),
)

EXCLUDED_PHRASES = (
    "TRANSFER TO", "TRANSFER FROM", "INTERNAL TRANSFER", "ONLINE TRANSFER",
    "BALANCE TRANSFER", "CREDIT CARD PAYMENT", "CARD PAYMENT", "AUTOPAY PAYMENT",
    "PAYMENT THANK YOU", "PAYMENT RECEIVED", "LOAN PAYMENT", "MORTGAGE PAYMENT",
    "RENT PAYMENT", "APARTMENT RENT", "UTILITY PAYMENT", "BILL PAYMENT",
)
NON_SUBSCRIPTION_CATEGORIES = {
    "groceries", "dining", "transportation", "rent", "utilities", "shopping",
    "health", "loan", "mortgage", "insurance", "taxes", "transfer",
}
STOPWORDS = {"POS", "PURCHASE", "DEBIT", "CARD", "RECURRING", "PAYMENT", "ONLINE",
             "AUTH", "PENDING", "REF", "USA", "US", "USD", "INC", "LLC", "CO", "WWW",
             "VISA", "MASTERCARD", "MC", "RENEWAL", "SUBSCRIPTION", "MONTHLY", "BILL"}
CYCLES = (
    ("weekly", 6, 8, 3, Decimal(52) / 12, 7),
    ("monthly", 25, 35, 2, Decimal(1), 30),
    ("quarterly", 80, 100, 2, Decimal(1) / 3, 91),
    ("yearly", 350, 380, 2, Decimal(1) / 12, 365),
)
MONEY = Decimal("0.01")


def merchant_identity(description: str, category: str) -> tuple[str, str, bool, bool] | None:
    text = " ".join((description or "").upper().split())
    if not text or any(phrase in text for phrase in EXCLUDED_PHRASES):
        return None
    for display, patterns in KNOWN:
        if any(pattern in text for pattern in patterns):
            return display.lower(), display, True, False
    if category.strip().lower() in NON_SUBSCRIPTION_CATEGORIES:
        return None
    # Strip statement references, dates, card suffixes and generic bank words.
    clean = re.sub(r"[^A-Z0-9 ]", " ", text)
    tokens = [word for word in clean.split()
              if not word.isdigit() and not re.fullmatch(r"\d{2,}", word)
              and word not in STOPWORDS and not re.fullmatch(r"[A-Z]?\d+[A-Z]?", word)]
    name = " ".join(tokens[:6]).strip()
    if len(name) < 3:
        return None
    return name.lower(), name.title(), False, category.strip().lower() == "subscriptions"


def cadence_for(dates: list[date]) -> tuple[str | None, Decimal | None, int | None]:
    unique = sorted(set(dates))
    if len(unique) < 2:
        return None, None, None
    # Use recent intervals rather than old noisy charges.
    recent = unique[-7:]
    gaps = [(b - a).days for a, b in zip(recent[:-1], recent[1:])]
    for cycle, minimum, maximum, min_payments, monthly_factor, days in CYCLES:
        if len(unique) < min_payments:
            continue
        matches = [gap for gap in gaps if minimum <= gap <= maximum]
        if len(matches) >= max(1, (len(gaps) * 2 + 2) // 3):
            return cycle, monthly_factor, int(median(matches)) if matches else days
    return None, None, None


def money(value: Decimal) -> str:
    return str(value.quantize(MONEY, rounding=ROUND_HALF_UP))


def detect_subscriptions(transactions: Iterable, decisions: dict[str, str],
                         *, today: date | None = None) -> dict:
    today = today or date.today()
    groups: dict[tuple[int | None, str], list] = defaultdict(list)
    info: dict[tuple[int | None, str], tuple[str, bool, bool]] = {}
    for tx in transactions:
        if tx.kind != "expense" or tx.transaction_date > today:
            continue
        identity = merchant_identity(tx.description or "", tx.category or "")
        if identity is None:
            continue
        normalized, display, known, hinted = identity
        key = (tx.account_id, normalized)
        groups[key].append(tx)
        info[key] = display, (info.get(key, ("", False, False))[1] or known), (info.get(key, ("", False, False))[2] or hinted)

    results = []
    for (account_id, normalized), rows in groups.items():
        display, known, hinted = info[(account_id, normalized)]
        rows.sort(key=lambda t: (t.transaction_date, t.id))
        cadence, factor, interval_days = cadence_for([r.transaction_date for r in rows])
        recurring = cadence is not None
        # Unknown merchants require repeat behavior, known providers get a one-charge review entry.
        if not recurring and not known and not hinted:
            continue
        key = hashlib.sha256(f"v06|{account_id or 'unassigned'}|{normalized}".encode()).hexdigest()[:40]
        decision = decisions.get(key)
        last = rows[-1]
        amount = Decimal(str(last.amount))
        previous = Decimal(str(rows[-2].amount)) if len(rows) >= 2 else None
        variance = abs(amount - previous) / previous if previous and previous > 0 else Decimal(0)
        interval_ok = known or (len(rows) >= 3 and variance <= Decimal("0.15"))
        likely = recurring and interval_ok
        next_due = last.transaction_date + timedelta(days=interval_days) if recurring and interval_days else None
        # Past estimated renewal may mean cancellation, but we cannot know for sure.
        grace = 10 if cadence == "weekly" else 20 if cadence == "monthly" else 40 if cadence == "quarterly" else 65
        possibly_ended = bool(next_due and today > next_due + timedelta(days=grace))
        if decision == "ignored":
            status = "ignored"
        elif possibly_ended:
            status = "possibly_ended"
        elif decision == "confirmed":
            status = "confirmed"
        elif likely and known:
            status = "likely"
        else:
            status = "review"
        monthly = (amount * factor).quantize(MONEY, rounding=ROUND_HALF_UP) if factor is not None else None
        delta = amount - previous if previous is not None and recurring else None
        confidence = "high" if known and recurring and len(rows) >= 3 and variance <= Decimal("0.15") else (
            "medium" if known and recurring else "low")
        reason = ("Only one recognized payment; more history is needed" if not recurring else
                  "Repeated charge from a recognized subscription provider" if known else
                  "Regular payments detected; confirm whether this is a subscription")
        if possibly_ended:
            reason = "No recent matching payment; this subscription may have ended"
        results.append({
            "key": key, "merchant": display, "account_id": account_id,
            "payment_count": len(rows), "last_payment_date": last.transaction_date.isoformat(),
            "latest_amount": money(amount), "previous_amount": money(previous) if previous is not None else None,
            "price_change": money(delta) if delta is not None else None,
            "frequency": cadence, "next_due_estimate": next_due.isoformat() if next_due else None,
            "monthly_equivalent": money(monthly) if monthly is not None else None,
            "status": status, "decision": decision, "confidence": confidence,
            "reason": reason, "is_known_provider": known,
            # 'bank' when every matching charge came from a linked bank account.
            "source": "bank" if all(getattr(r, "source", "manual") == "bank" for r in rows) else "recorded",
        })

    results.sort(key=lambda r: (r["status"] not in {"confirmed", "likely"}, r["merchant"].lower()))
    counted = [r for r in results if r["status"] in {"confirmed", "likely"} and r["monthly_equivalent"] is not None]
    total_monthly = sum((Decimal(r["monthly_equivalent"]) for r in counted), Decimal(0))
    return {
        "summary": {
            "likely_active": len(counted),
            "needs_review": sum(r["status"] == "review" for r in results),
            "possibly_ended": sum(r["status"] == "possibly_ended" for r in results),
            "monthly_estimate": money(total_monthly),
            "annualized_estimate": money(total_monthly * 12),
            "price_increases": sum(r["status"] in {"confirmed", "likely"} and
                                  Decimal(r["price_change"] or "0") > 0 for r in results),
        },
        "items": results,
        "notice": ("Estimates from recorded USD expenses, not verified service memberships. "
                   "Bank transactions cannot reveal app usage. Renewal dates are approximate."),
    }
