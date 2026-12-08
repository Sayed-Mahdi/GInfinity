"""Authenticated ScribeUp embedded session gateway for StalkMoney V2.

This does NOT independently cancel merchant contracts. It opens the partner's
embedded cancellation workflow after explicit user consent. The integration is
DISABLED until partner credentials are provisioned. No Plaid tokens are shared.
"""
from __future__ import annotations
import os
from urllib.parse import urlparse
import httpx
from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field
from typing import Literal
from backend.auth import CurrentUser

router=APIRouter(prefix="/api/cancellation-partner", tags=["cancellation-partner"])


def _config():
    token=os.getenv("SCRIBEUP_API_TOKEN", "").strip()
    client_id=os.getenv("SCRIBEUP_CLIENT_ID", "").strip()
    mode=os.getenv("SCRIBEUP_MODE", "staging").strip().lower()
    # Require explicit approval before production. Never trust browser-supplied endpoints.
    if mode not in {"staging", "production"}:
        return None
    if mode == "staging":
        base="https://staging.api.scribeup.co"
    else:
        base=os.getenv("SCRIBEUP_PRODUCTION_API_BASE", "").strip().rstrip("/")
        parsed=urlparse(base)
        if parsed.scheme!="https" or parsed.hostname is None or not parsed.hostname.endswith(".scribeup.co") or parsed.username or parsed.password or parsed.port:
            return None
    return (token,client_id,mode,base) if token and client_id else None


@router.get("/status")
def status(_user:CurrentUser, response:Response):
    response.headers["Cache-Control"]="no-store"
    conf=_config()
    return {"provider":"ScribeUp", "ready":conf is not None,
            "mode":conf[2] if conf else "unconfigured"}


class LaunchInput(BaseModel):
    approved:Literal[True]
    acknowledgment:Literal["OPEN_EMBEDDED_PROVIDER_SESSION"]
    merchant:str=Field(min_length=2,max_length=120)
    source:Literal["manual","recorded"]


def _safe_partner_url(value:str, mode:str)->bool:
    p=urlparse(value)
    allowed={"staging.widget.scribeup.io","widget.scribeup.io"} if mode=="staging" else {"widget.scribeup.io"}
    # Additional partner-provided domains must be reviewed before allowing them.
    return p.scheme=="https" and p.hostname in allowed and p.port is None and not p.username and not p.password


@router.post("/session")
def launch(data:LaunchInput,user:CurrentUser,response:Response):
    response.headers["Cache-Control"]="no-store"
    conf=_config()
    if not conf:
        raise HTTPException(503, "Cancellation integration isn't enabled. Partner access is required.")
    token,client_id,mode,base=conf
    # ScribeUp initialization starts a provider-managed UI; it does not prove cancellation.
    # We don't send Plaid access/processor tokens or create local cancellation records.
    payload={"user_id":str(user.id),"section":"list",
             "metadata":{"ginfinity_intent":"subscription_cancellation","merchant":data.merchant}}
    try:
        with httpx.Client(timeout=12.0,follow_redirects=False) as client:
            remote=client.post(base+"/api/v1/auth/users/init",
              headers={"Authorization":f"Bearer {token}","X-Client-ID":client_id},json=payload)
        remote.raise_for_status()
        body=remote.json()
    except (httpx.HTTPError,ValueError) as exc:
        raise HTTPException(502,"The subscription cancellation provider is unavailable. No cancellation was confirmed.") from exc
    if not isinstance(body,dict):
        raise HTTPException(502,"Unexpected provider session response.")
    result=body.get("data") if isinstance(body.get("data"),dict) else body
    url=result.get("url") or result.get("session_url")
    if not isinstance(url,str) or not _safe_partner_url(url,mode):
        raise HTTPException(502,"Provider session URL requires configuration review. No cancellation was confirmed.")
    return {"provider":"ScribeUp","session_url":url}
