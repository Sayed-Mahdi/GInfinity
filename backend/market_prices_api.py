"""Read-only, authenticated market price overlay for StalkMoney investments.

No market quote is written to InvestmentAsset or InvestmentTrade. A manually
recorded price is retained as the fallback. Uses Finnhub only with a server-side
FINNHUB_API_KEY; personal/developer keys must not be deployed in a commercial app
without the necessary display and redistribution rights.
"""
from __future__ import annotations

from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from threading import Lock
from time import monotonic
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import json
import os
import re

from fastapi import APIRouter
from sqlalchemy import select
from backend.auth import DB, CurrentUser
from backend.planning_models import InvestmentAsset

router = APIRouter(prefix="/api/planning", tags=["Market prices"])

_TTL = 90.0
_CACHE_LOCK = Lock()
_CACHE: dict[str, tuple[float, dict]] = {}
_CALLS: deque[float] = deque()
_MAX_CALLS_PER_MIN = 50  # leave headroom under typical 60/min developer limit
_MAX_SYMBOLS = 40       # cap work triggered by one portfolio request
_SYMBOL = re.compile(r"^[A-Z0-9][A-Z0-9.\-]{0,19}$")


def _iso(epoch: int | float) -> str:
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat().replace("+00:00", "Z")


def _fetch_quote(symbol: str, api_key: str) -> dict:
    """Return one normalized observation; status never implies a successful trade."""
    endpoint = "https://finnhub.io/api/v1/quote?" + urlencode({"symbol": symbol})
    request = Request(endpoint, headers={"Accept": "application/json", "User-Agent": "StalkMoneyPortfolio/0.11.8", "X-Finnhub-Token": api_key})
    try:
        with urlopen(request, timeout=5) as response:
            raw = json.load(response)
        if not isinstance(raw, dict):
            return {"status": "unavailable"}
        price = Decimal(str(raw.get("c", "0")))
        quote_time = int(raw.get("t") or 0)
        if not price.is_finite() or price <= 0 or quote_time <= 0:
            return {"status": "unavailable"}
        if quote_time > datetime.now(timezone.utc).timestamp() + 120:
            return {"status": "unavailable"}
        return {"status": "ok", "price": format(price, "f"), "quoted_at": _iso(quote_time), "retrieved_at": _iso(datetime.now(timezone.utc).timestamp())}
    except (TimeoutError, OSError, ValueError, InvalidOperation, OverflowError, TypeError, HTTPError, URLError, json.JSONDecodeError):
        return {"status": "unavailable"}


def _cached_quote(symbol: str, api_key: str) -> dict:
    now = monotonic()
    with _CACHE_LOCK:
        saved = _CACHE.get(symbol)
        if saved and saved[0] > now:
            return dict(saved[1])
        while _CALLS and _CALLS[0] < now - 60.0:
            _CALLS.popleft()
        if len(_CALLS) >= _MAX_CALLS_PER_MIN:
            return {"status": "rate_limited"}
        _CALLS.append(now)
    quote = _fetch_quote(symbol, api_key)
    with _CACHE_LOCK:
        _CACHE[symbol] = (monotonic() + (_TTL if quote["status"] == "ok" else 30.0), quote)
    return dict(quote)


def _market_snapshot(positions: list[tuple[str, str]], api_key: str) -> list[dict]:
    """Whitelist asset types/symbols; cap work; never request arbitrary user URLs."""
    output: list[dict] = []
    symbols: list[str] = []
    for symbol, asset_type in positions:
        symbol = symbol.upper().strip()
        if asset_type not in ("stock", "etf") or not _SYMBOL.fullmatch(symbol):
            output.append({"symbol": symbol, "status": "unsupported"})
        elif symbol not in symbols:
            symbols.append(symbol)
    eligible = symbols[:_MAX_SYMBOLS]
    # The shared cache + global call budget avoid uncontrolled quote API use.
    with ThreadPoolExecutor(max_workers=5) as pool:
        values = list(pool.map(lambda sym: _cached_quote(sym, api_key), eligible))
    output.extend({"symbol": sym, **value} for sym, value in zip(eligible, values))
    output.extend({"symbol": sym, "status": "limit_reached"} for sym in symbols[_MAX_SYMBOLS:])
    return output


@router.get("/investments/market-prices")
def investment_market_prices(db: DB, user: CurrentUser):
    """Only symbols owned by the authenticated user may be queried."""
    positions = list(db.scalars(select(InvestmentAsset).where(
        InvestmentAsset.user_id == user.id
    ).order_by(InvestmentAsset.symbol).limit(250)).all())
    tickers = [(a.symbol, a.asset_type) for a in positions]
    key = os.environ.get("FINNHUB_API_KEY", "").strip()
    result = {
        "configured": bool(key), "provider": "Finnhub" if key else None,
        "refresh_seconds": 90,
        "message": "Price availability, freshness and licensing depend on the provider plan. These are not trade execution quotes." if key else "Set FINNHUB_API_KEY on the FastAPI server to enable automatic market price retrieval.",
        "quotes": [],
    }
    if not key:
        return result
    result["quotes"] = _market_snapshot(tickers, key)
    return result
