"""Local, minute-granularity API telemetry. No personal identifiers or request content.

Uses a separate connection so request failures do not poison business transactions.
This demo-quality PostgreSQL instrumentation has one write per API request; in a
scaled deployment migrate to async OpenTelemetry/metrics aggregation and retention.
"""
from __future__ import annotations

import re
import time
from datetime import datetime, timezone

from fastapi import Request
from sqlalchemy import text
from backend.database import engine


def _group(path: str) -> str:
    """Only allow route families, never raw paths with user IDs or secrets."""
    # A small fixed taxonomy ensures even arbitrary URL segments are not stored.
    if not path.startswith('/api/'):
        return ''
    section = path.split('/')[2]
    taxonomy = {
        'auth','accounts','account-lifecycle','transactions','plaid','imports','g',
        'summary','analytics','planning','subscriptions','voice','receipts',
        'split','vault','reimbursements','control','market','investments',
        'transfers','goals','budgets','me','manual-subscriptions','cancellation-partner'
    }
    return '/api/' + section if section in taxonomy else '/api/other'


async def observe_request(request: Request, call_next):
    group = _group(request.url.path)
    if not group:
        return await call_next(request)
    start=time.perf_counter()
    code=500
    try:
        response=await call_next(request)
        code=response.status_code
        return response
    finally:
        duration=min((time.perf_counter()-start)*1000,1000000)
        bucket=datetime.now(timezone.utc).replace(second=0,microsecond=0)
        status=f'{code//100}xx'
        try:
            with engine.begin() as conn:
                conn.execute(text('''INSERT INTO control_http_metrics
                  (bucket,route_group,method,status_class,requests,total_duration_ms,max_duration_ms)
                  VALUES (:bucket,:group,:method,:status,1,:duration,:duration)
                  ON CONFLICT (bucket,route_group,method,status_class) DO UPDATE SET
                    requests=control_http_metrics.requests+1,
                    total_duration_ms=control_http_metrics.total_duration_ms+:duration,
                    max_duration_ms=GREATEST(control_http_metrics.max_duration_ms,:duration)'''),
                    {'bucket':bucket,'group':group,'method':request.method[:10],
                     'status':status,'duration':round(duration,2)})
        except Exception:
            # The application must continue to work even when telemetry fails.
            # Production installation should send these errors to a monitoring service.
            pass
