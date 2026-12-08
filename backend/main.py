import csv
import io
import os
import uuid
from datetime import datetime, timezone, date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, StreamingResponse
from pydantic import BaseModel, Field
from dotenv import load_dotenv
from .drive_store import DriveStore

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
app = FastAPI(title="StalkMoney Local MVP")

def store():
    try:
        return DriveStore(os.getenv("GOOGLE_DRIVE_FOLDER_ID"))
    except Exception as e:
        raise HTTPException(503, f"Google Drive unavailable: {e}")

class Transaction(BaseModel):
    date: date
    amount: str
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    type: str = Field(pattern=r"^(income|expense|refund)$")
    category: str = Field(min_length=1,max_length=80)
    merchant: str = Field(default="",max_length=160)
    notes: str = Field(default="",max_length=1000)

def validate_amount(raw):
    try:
        value = Decimal(raw)
        if not value.is_finite() or value <= 0 or value.as_tuple().exponent < -2:
            raise ValueError()
        return f"{value:.2f}"
    except (InvalidOperation, ValueError):
        raise HTTPException(422, "Amount must be positive, finite, with at most two decimal places")

def now():
    return datetime.now(timezone.utc).isoformat()

@app.get("/", response_class=HTMLResponse)
def index():
    return (ROOT / "frontend" / "index.html").read_text(encoding="utf-8")

@app.get("/api/status")
def status():
    s = store()
    return {"connected":True,"folder":s.folder_name}

@app.get("/api/transactions")
def transactions():
    document, _ = store().read()
    return document["transactions"]

@app.post("/api/transactions")
def add(t:Transaction):
    s=store()
    doc, version=s.read()
    item=t.model_dump(mode="json")
    item.update(id=str(uuid.uuid4()),amount=validate_amount(t.amount),created_at=now(),updated_at=now())
    doc["transactions"].append(item)
    s.write(doc,version)
    return {"saved":True,"record":item}

@app.put("/api/transactions/{record_id}")
def edit(record_id:str,t:Transaction):
    s=store()
    doc, version=s.read()
    for item in doc["transactions"]:
        if item["id"]==record_id:
            item.update(t.model_dump(mode="json"))
            item["amount"]=validate_amount(t.amount)
            item["updated_at"]=now()
            s.write(doc,version)
            return {"saved":True,"record":item}
    raise HTTPException(404,"Transaction not found")

@app.delete("/api/transactions/{record_id}")
def delete(record_id:str):
    s=store()
    doc,version=s.read()
    new=[x for x in doc["transactions"] if x["id"]!=record_id]
    if len(new)==len(doc["transactions"]):
        raise HTTPException(404,"Transaction not found")
    doc["transactions"]=new
    s.write(doc,version)
    return {"saved":True}

@app.get("/api/dashboard")
def dashboard(month:str):
    try:
        date.fromisoformat(month+"-01")
    except ValueError:
        raise HTTPException(422,"Month must be YYYY-MM")
    doc,_=store().read()
    # Never sum distinct currencies into a single amount.
    totals={}
    for t in doc["transactions"]:
        if not t["date"].startswith(month): continue
        bucket=totals.setdefault(t["currency"],{"income":Decimal(0),"expenses":Decimal(0)})
        amount=Decimal(t["amount"])
        if t["type"]=="income": bucket["income"]+=amount
        elif t["type"]=="expense": bucket["expenses"]+=amount
        elif t["type"]=="refund": bucket["expenses"]-=amount
    return {"month":month,"by_currency":{c:{"income":str(v["income"]),"expenses":str(v["expenses"]),"net_savings":str(v["income"]-v["expenses"]),"savings_rate":str((v["income"]-v["expenses"])/v["income"]*100) if v["income"] else None} for c,v in totals.items()}}

@app.get("/api/export.csv")
def export():
    records=store().read()[0]["transactions"]
    out=io.StringIO()
    fields=["id","date","amount","currency","type","category","merchant","notes","created_at","updated_at"]
    writer=csv.DictWriter(out,fieldnames=fields,extrasaction="ignore")
    writer.writeheader()
    writer.writerows(records)
    return StreamingResponse(iter([out.getvalue()]),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=stalkmoney-transactions.csv"})
