"""Exercise provider normalization, cache, rate limit, and failure fallback offline.

Test suite uses import stubs only and never sends live market requests.
"""
from __future__ import annotations
import importlib.util
from io import BytesIO
from pathlib import Path
import sys
from types import ModuleType, SimpleNamespace
from unittest.mock import patch
from datetime import datetime, timezone

# Stub dependency injection and ORM imports to run without a local database.
fastapi = ModuleType('fastapi')
class DummyRouter:
    def __init__(self, **kw): pass
    def get(self, _url): return lambda fn: fn
fastapi.APIRouter = DummyRouter
sys.modules['fastapi'] = fastapi
sqla = ModuleType('sqlalchemy')
class FakeCol:
    def __eq__(self, value): return ('user', value)
class FakeModel:
    user_id = FakeCol()
    symbol = SimpleNamespace()
class FakeStatement:
    def __init__(self): self.user=None
    def where(self, value): self.user=value; return self
    def order_by(self, *_args): return self
    def limit(self, *_args): return self
sqla.select = lambda _: FakeStatement()
sys.modules['sqlalchemy'] = sqla
backend = ModuleType('backend');backend.__path__=[]
auth = ModuleType('backend.auth');auth.DB=object;auth.CurrentUser=object
models = ModuleType('backend.planning_models');models.InvestmentAsset=FakeModel
sys.modules.update({'backend':backend,'backend.auth':auth,'backend.planning_models':models})
spec = importlib.util.spec_from_file_location('market_prices_tested',Path('backend/market_prices_api.py'))
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

class FakeResponse:
    def __enter__(self):return self
    def __exit__(self,*_):return False
    def read(self):return b''

# Normalize a real-shaped quote and make sure arbitrary values are rejected.
future = int(datetime.now(timezone.utc).timestamp()) - 30
class JSONResponse:
    def __init__(self,value):self.value=value
    def __enter__(self):return self
    def __exit__(self,*_):return False
    def read(self):return __import__('json').dumps(self.value).encode()
with patch.object(mod, 'urlopen', lambda *_args, **_kw: JSONResponse({'c':125.44,'t':future})):
    good = mod._fetch_quote('NVDA','test-key')
assert good['status']=='ok' and good['price']=='125.44' and good['quoted_at'].endswith('Z')
with patch.object(mod, 'urlopen', lambda *_args, **_kw: JSONResponse({'c':0,'t':0})):
    assert mod._fetch_quote('BAD','test-key')['status']=='unavailable'
with patch.object(mod, 'urlopen', side_effect=TimeoutError()):
    assert mod._fetch_quote('NVDA','test-key')['status']=='unavailable'
print('PASS: provider price and timestamp parsing, unavailable quote, network failure')

calls=[]
def fake_fetch(symbol, _key):
    calls.append(symbol)
    return {'status':'ok','price':'99.5','quoted_at':good['quoted_at'],'retrieved_at':good['retrieved_at']}
mod._CACHE.clear();mod._CALLS.clear()
with patch.object(mod,'_fetch_quote',side_effect=fake_fetch):
    a=mod._cached_quote('NVDA','test-key')
    b=mod._cached_quote('NVDA','test-key')
assert a==b and calls==['NVDA']
print('PASS: repeated requests reuse server-side cached quotes')

mod._CACHE.clear();mod._CALLS.clear()
with patch.object(mod,'_fetch_quote',side_effect=fake_fetch):
    out=mod._market_snapshot([('NVDA','stock'),('NVDA','stock'),('BTC','crypto'),('%%%','stock'),('SPY','etf')],'key')
assert len(out)==4 and [r['status'] for r in out].count('ok')==2 and [r['status'] for r in out].count('unsupported')==2
print('PASS: ticker dedupe, equity/ETF inclusion, unsupported-asset fallback')

mod._CACHE.clear();mod._CALLS.clear()
for _ in range(mod._MAX_CALLS_PER_MIN): mod._CALLS.append(mod.monotonic())
assert mod._cached_quote('MSFT','key')['status']=='rate_limited'
print('PASS: global provider request budget')

class ScopedDB:
    def scalars(self, statement):
        assert statement.user == ('user',42)
        return SimpleNamespace(all=lambda: [SimpleNamespace(symbol='NVDA',asset_type='stock')])
with patch.object(mod.os.environ,'get',lambda key,default='': '' if key=='FINNHUB_API_KEY' else default):
    result = mod.investment_market_prices(ScopedDB(), SimpleNamespace(id=42))
assert result['configured'] is False and not result['quotes']
print('PASS: authenticated-user query scoping and missing-key graceful fallback')
