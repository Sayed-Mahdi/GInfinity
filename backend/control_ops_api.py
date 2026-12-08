"""StalkMoney V2.23 operation center: permission-checked actions with audit trail.

No API here changes users' financial transactions, bank data, balances, or Clerk
accounts. Suspension is a StalkMoney application-level restriction. Support cases
are internal records, not messages delivered to customers.
"""
from __future__ import annotations

import os
import platform
import time
from datetime import datetime, timezone
from importlib.metadata import PackageNotFoundError, version
from pathlib import Path
from typing import Literal

from dotenv import dotenv_values, load_dotenv
from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from backend.auth import CurrentUser, DB

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / '.env', override=False)
router = APIRouter(prefix='/api/control/ops', tags=['StalkMoney Operations V2.23'])
STARTED = time.monotonic()

Role = Literal['admin', 'developer', 'support', 'analyst']
Priority = Literal['low', 'normal', 'high', 'urgent']
CaseStatus = Literal['open', 'in_progress', 'waiting', 'resolved']
IncidentStatus = Literal['investigating', 'identified', 'monitoring', 'resolved']
Severity = Literal['sev1', 'sev2', 'sev3', 'sev4']


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _nocache(response: Response):
    response.headers['Cache-Control'] = 'private, no-store'


def _env_ids(key: str) -> set[str]:
    return {x.strip() for x in os.getenv(key, '').split(',') if x.strip().startswith('user_')}


def roles_for(db: Session, user) -> set[str]:
    if not user.clerk_user_id or user.is_legacy:
        return set()
    roles: set[str] = set()
    if user.clerk_user_id in _env_ids('GINFINITY_OWNER_CLERK_IDS'):
        roles.add('owner')
    if user.clerk_user_id in _env_ids('GINFINITY_ADMIN_CLERK_IDS'):
        roles.add('admin')
    if user.clerk_user_id in _env_ids('GINFINITY_DEVELOPER_CLERK_IDS'):
        roles.add('developer')
    rows = db.execute(text('SELECT role FROM control_staff_roles WHERE user_id=:uid'), {'uid': user.id}).scalars()
    roles.update(rows)
    return roles


def require(db: Session, user, *allowed: str) -> set[str]:
    roles = roles_for(db, user)
    if not roles.intersection(allowed) and 'owner' not in roles:
        raise HTTPException(403, 'Control Center permission required')
    return roles


def audit(db: Session, actor, action: str, target_type: str, target_id: str, summary: str):
    db.execute(text('''INSERT INTO control_audit_events
        (actor_id,actor_clerk_id,action,target_type,target_id,summary)
        VALUES (:actor,:clerk,:action,:kind,:target,:summary)'''),
        {'actor': actor.id, 'clerk': actor.clerk_user_id, 'action': action,
         'kind': target_type, 'target': target_id, 'summary': summary[:500]})


def safe_user(db: Session, uid: int, *, lock: bool = False):
    q = '''SELECT id, display_name, email, clerk_user_id, is_legacy
        FROM users WHERE id=:uid AND is_legacy=FALSE'''
    if lock:
        q += ' FOR UPDATE'
    row = db.execute(text(q), {'uid': uid}).mappings().first()
    if not row:
        raise HTTPException(404, 'Workspace not found')
    return row


def mask_email(value: str | None) -> str:
    if not value or '@' not in value:
        return 'Unavailable'
    a, b = value.split('@', 1)
    return f'{a[:1]}***@{b}'


def paged(limit: int, offset: int, items, total: int) -> dict:
    return {'items': [dict(x) for x in items], 'total': total, 'limit': limit, 'offset': offset}


def count(db: Session, table: str) -> int:
    allowed = {'users','accounts','transactions','import_receipts','account_transfers','control_support_cases','control_incidents','control_audit_events'}
    if table not in allowed:
        raise ValueError('Unknown table')
    where = ' WHERE is_legacy=FALSE' if table == 'users' else ''
    return int(db.execute(text(f'SELECT COUNT(*) FROM {table}{where}')).scalar_one())


class AccessChange(BaseModel):
    reason: str = Field(min_length=10, max_length=500)
    confirmation: Literal['SUSPEND', 'RESTORE']


class RoleChange(BaseModel):
    role: Role
    enabled: bool
    reason: str = Field(min_length=10, max_length=500)


class NewCase(BaseModel):
    subject: str = Field(min_length=5, max_length=160)
    description: str = Field(min_length=10, max_length=2000)
    priority: Priority = 'normal'
    user_id: int | None = Field(default=None, gt=0)


class CaseUpdate(BaseModel):
    status: CaseStatus
    reason: str = Field(min_length=5, max_length=500)


class CaseNote(BaseModel):
    body: str = Field(min_length=3, max_length=2000)


class NewIncident(BaseModel):
    title: str = Field(min_length=5, max_length=180)
    summary: str = Field(min_length=10, max_length=2000)
    severity: Severity


class IncidentUpdate(BaseModel):
    status: IncidentStatus
    update: str = Field(min_length=5, max_length=500)


@router.get('/me')
def me(user: CurrentUser, db: DB, response: Response):
    _nocache(response)
    return {'roles': sorted(roles_for(db, user)), 'user_id': user.id, 'release': '2.23.0'}


@router.get('/overview')
def overview(user: CurrentUser, db: DB, response: Response):
    require(db, user, 'admin','analyst','support')
    _nocache(response)
    active = int(db.execute(text('SELECT COUNT(*) FROM control_user_access WHERE suspended=TRUE')).scalar_one())
    cases = int(db.execute(text("SELECT COUNT(*) FROM control_support_cases WHERE status <> 'resolved'")).scalar_one())
    incidents = int(db.execute(text("SELECT COUNT(*) FROM control_incidents WHERE status <> 'resolved'")).scalar_one())
    return {'generated_at': now(), 'metrics': {
        'users': count(db,'users'), 'accounts': count(db,'accounts'),
        'transactions': count(db,'transactions'), 'imports': count(db,'import_receipts'),
        'transfers': count(db,'account_transfers'), 'suspended': active,
        'open_cases': cases, 'open_incidents': incidents,
    }, 'billing': {'state': 'not_integrated', 'detail': 'Connect a billing provider before using revenue or subscription controls'},
       'ai': {'state': 'not_integrated', 'detail': 'OpenAI API has not been integrated'}}


@router.get('/users')
def users(user: CurrentUser, db: DB, response: Response,
          q: str = Query(default='', max_length=100),
          limit: int = Query(default=25, ge=1, le=100), offset: int = Query(default=0, ge=0)):
    require(db, user, 'admin','support','analyst')
    _nocache(response)
    search = '%' + q.strip().lower().replace('\\', '\\\\').replace('%','\\%').replace('_','\\_') + '%'
    clause = "u.is_legacy=FALSE AND (:empty OR lower(coalesce(u.email,'')||' '||coalesce(u.display_name,'')||' '||u.id::text) LIKE :search ESCAPE '\\')"
    params = {'empty': not bool(q.strip()), 'search': search, 'limit': limit, 'offset': offset}
    total = int(db.execute(text(f'SELECT COUNT(*) FROM users u WHERE {clause}'), params).scalar_one())
    rows = db.execute(text(f'''
        SELECT u.id,u.display_name,u.email,(u.clerk_user_id IS NOT NULL) AS linked,
               COALESCE(a.total,0) AS accounts,COALESCE(t.total,0) AS transactions,
               COALESCE(r.suspended,FALSE) AS suspended
        FROM users u
        LEFT JOIN (SELECT user_id,COUNT(*) total FROM accounts GROUP BY user_id) a ON a.user_id=u.id
        LEFT JOIN (SELECT user_id,COUNT(*) total FROM transactions GROUP BY user_id) t ON t.user_id=u.id
        LEFT JOIN control_user_access r ON r.user_id=u.id
        WHERE {clause} ORDER BY u.id DESC LIMIT :limit OFFSET :offset
    '''), params).mappings().all()
    return paged(limit,offset,({
        'id': r['id'], 'display_name':r['display_name'] or f"Workspace #{r['id']}",
        'masked_email':mask_email(r['email']), 'linked':r['linked'],
        'accounts':r['accounts'], 'transactions':r['transactions'], 'suspended':r['suspended'],
    } for r in rows),total)


# GINFINITY_V224_AUDITED_EMAIL: explicit authorized PII reveal.
class EmailReveal(BaseModel):
    reason: str = Field(min_length=10, max_length=500)


@router.post('/users/{uid}/reveal-email')
def reveal_registered_email(uid: int, data: EmailReveal, user: CurrentUser, db: DB, response: Response):
    require(db, user, 'admin')
    _nocache(response)
    target = safe_user(db, uid)
    # Do not expose email through the general user listing or support roles.
    audit(db, user, 'user.email_reveal', 'user', str(uid),
          'Registered email accessed; reason: ' + data.reason)
    db.commit()
    return {'email': target['email']}


@router.get('/users/{uid}')
def user_details(uid: int, user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin','support')
    _nocache(response)
    found = safe_user(db,uid)
    stats = db.execute(text('''SELECT
      (SELECT count(*) FROM accounts WHERE user_id=:uid) accounts,
      (SELECT count(*) FROM transactions WHERE user_id=:uid) transactions,
      (SELECT count(*) FROM import_receipts WHERE user_id=:uid) imports,
      (SELECT count(*) FROM account_transfers WHERE user_id=:uid) transfers,
      (SELECT count(*) FROM control_support_cases WHERE user_id=:uid) support_cases,
      COALESCE((SELECT suspended FROM control_user_access WHERE user_id=:uid),FALSE) suspended,
      (SELECT updated_at FROM control_user_access WHERE user_id=:uid) access_changed_at'''), {'uid':uid}).mappings().one()
    return {'id':found['id'],'display_name':found['display_name'],
            'masked_email':mask_email(found['email']), 'linked':bool(found['clerk_user_id']),
            'stats':dict(stats)}


@router.post('/users/{uid}/suspend')
def suspend(uid: int, data: AccessChange, user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin')
    if data.confirmation != 'SUSPEND':
        raise HTTPException(422, 'Type SUSPEND to confirm')
    if uid == user.id:
        raise HTTPException(409, 'You cannot suspend your own workspace')
    target = safe_user(db,uid,lock=True)
    if target['clerk_user_id'] in _env_ids('GINFINITY_OWNER_CLERK_IDS') | _env_ids('GINFINITY_ADMIN_CLERK_IDS') | _env_ids('GINFINITY_DEVELOPER_CLERK_IDS'):
        raise HTTPException(403, 'Privileged staff require an offline owner-led review')
    if db.execute(text('SELECT 1 FROM control_staff_roles WHERE user_id=:uid LIMIT 1'), {'uid':uid}).first():
        raise HTTPException(403, 'Staff workspaces cannot be suspended from this panel')
    already = db.execute(text('SELECT suspended FROM control_user_access WHERE user_id=:uid FOR UPDATE'),{'uid':uid}).scalar()
    if already is True:
        raise HTTPException(409, 'Workspace already suspended')
    db.execute(text('''INSERT INTO control_user_access (user_id,suspended,reason,updated_by)
      VALUES (:uid,TRUE,:reason,:actor)
      ON CONFLICT (user_id) DO UPDATE SET suspended=TRUE,reason=:reason,updated_by=:actor,updated_at=now()'''),
      {'uid':uid,'reason':data.reason,'actor':user.id})
    audit(db,user,'user.suspend','user',str(uid),'StalkMoney application access suspended: '+data.reason)
    db.commit()
    _nocache(response)
    return {'ok':True,'workspace_id':uid,'suspended':True,'scope':'ginfinity_app_only'}


@router.post('/users/{uid}/restore')
def restore(uid: int, data: AccessChange, user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin')
    if data.confirmation != 'RESTORE':
        raise HTTPException(422, 'Type RESTORE to confirm')
    safe_user(db,uid,lock=True)
    old = db.execute(text('SELECT suspended FROM control_user_access WHERE user_id=:uid FOR UPDATE'), {'uid':uid}).scalar()
    if old is not True:
        raise HTTPException(409, 'Workspace is not suspended')
    db.execute(text('''UPDATE control_user_access SET suspended=FALSE,reason=:reason,
      updated_by=:actor,updated_at=now() WHERE user_id=:uid'''),
      {'uid':uid,'reason':data.reason,'actor':user.id})
    audit(db,user,'user.restore','user',str(uid),'StalkMoney application access restored: '+data.reason)
    db.commit()
    _nocache(response)
    return {'ok':True,'workspace_id':uid,'suspended':False}


@router.get('/staff')
def staff(user: CurrentUser, db: DB, response: Response):
    require(db,user,'owner')
    _nocache(response)
    rows = db.execute(text('''SELECT r.user_id,u.display_name,r.role,r.granted_at
      FROM control_staff_roles r JOIN users u ON u.id=r.user_id ORDER BY r.user_id,r.role''')).mappings().all()
    return {'items':[dict(r) for r in rows], 'note':'Owner IDs are securely bootstrapped from server environment, not delegated by API'}


@router.post('/staff/{uid}/role')
def change_staff(uid: int, data: RoleChange, user: CurrentUser, db: DB, response: Response):
    require(db,user,'owner')
    if uid == user.id:
        raise HTTPException(409, 'Change your own staff permissions offline')
    target = safe_user(db,uid,lock=True)
    if target['clerk_user_id'] in _env_ids('GINFINITY_OWNER_CLERK_IDS'):
        raise HTTPException(403,'Cannot modify platform owner')
    if data.enabled:
        db.execute(text('''INSERT INTO control_staff_roles (user_id,role,granted_by)
          VALUES (:uid,:role,:actor) ON CONFLICT (user_id,role) DO NOTHING'''),
          {'uid':uid,'role':data.role,'actor':user.id})
    else:
        db.execute(text('DELETE FROM control_staff_roles WHERE user_id=:uid AND role=:role'),{'uid':uid,'role':data.role})
    audit(db,user,'staff.grant' if data.enabled else 'staff.revoke','user',str(uid),f'{data.role}: {data.reason}')
    db.commit()
    _nocache(response)
    return {'ok':True}


@router.get('/audit')
def audit_log(user: CurrentUser, db: DB, response: Response,
              limit: int=Query(default=40,ge=1,le=100),offset: int=Query(default=0,ge=0)):
    require(db,user,'admin','developer')
    _nocache(response)
    total = count(db,'control_audit_events')
    rows = db.execute(text('''SELECT id,actor_id,action,target_type,target_id,summary,created_at
      FROM control_audit_events ORDER BY id DESC LIMIT :limit OFFSET :offset'''),
      {'limit':limit,'offset':offset}).mappings().all()
    return paged(limit,offset,rows,total)


@router.get('/support')
def support_cases(user: CurrentUser, db: DB, response: Response,
                  status: str=Query(default='',max_length=20),limit:int=Query(default=30,ge=1,le=100),
                  offset:int=Query(default=0,ge=0)):
    require(db,user,'admin','support')
    _nocache(response)
    conditions = "(:status='' OR c.status=:status)"
    params={'status':status,'limit':limit,'offset':offset}
    total=int(db.execute(text(f'SELECT COUNT(*) FROM control_support_cases c WHERE {conditions}'),params).scalar_one())
    rows=db.execute(text(f'''SELECT c.id,c.user_id,c.subject,c.priority,c.status,c.created_at,c.updated_at
      FROM control_support_cases c WHERE {conditions} ORDER BY c.updated_at DESC
      LIMIT :limit OFFSET :offset'''),params).mappings().all()
    return paged(limit,offset,rows,total)


@router.get('/support/{case_id}')
def support_detail(case_id: int, user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin','support')
    _nocache(response)
    case = db.execute(text('SELECT * FROM control_support_cases WHERE id=:id'),{'id':case_id}).mappings().first()
    if not case:
        raise HTTPException(404,'Case not found')
    notes=db.execute(text('''SELECT id,author_id,body,created_at FROM control_support_notes
      WHERE case_id=:id ORDER BY id'''),{'id':case_id}).mappings().all()
    return {'case':dict(case),'notes':[dict(n) for n in notes]}


@router.post('/support',status_code=201)
def create_support(data: NewCase, user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin','support')
    if data.user_id is not None:
        safe_user(db,data.user_id)
    id = db.execute(text('''INSERT INTO control_support_cases
      (user_id,subject,description,priority,status,created_by,updated_by)
      VALUES (:uid,:subject,:description,:priority,'open',:actor,:actor) RETURNING id'''),
      {'uid':data.user_id,'subject':data.subject.strip(),'description':data.description.strip(),
       'priority':data.priority,'actor':user.id}).scalar_one()
    audit(db,user,'case.create','case',str(id),data.subject)
    db.commit()
    _nocache(response)
    return {'id':id,'ok':True}


@router.post('/support/{case_id}/status')
def update_case(case_id:int,data:CaseUpdate,user:CurrentUser,db:DB,response:Response):
    require(db,user,'admin','support')
    row=db.execute(text('SELECT status FROM control_support_cases WHERE id=:id FOR UPDATE'),{'id':case_id}).first()
    if not row:
        raise HTTPException(404,'Case not found')
    db.execute(text('''UPDATE control_support_cases SET status=:status,updated_by=:actor,
      updated_at=now() WHERE id=:id'''),{'id':case_id,'status':data.status,'actor':user.id})
    # Internal case note provides an auditable reason for status transitions.
    db.execute(text('INSERT INTO control_support_notes (case_id,author_id,body) VALUES (:id,:actor,:body)'),
      {'id':case_id,'actor':user.id,'body':data.reason})
    audit(db,user,'case.status','case',str(case_id),f'{row.status} → {data.status}: {data.reason}')
    db.commit()
    _nocache(response)
    return {'ok':True}


@router.post('/support/{case_id}/notes',status_code=201)
def add_case_note(case_id:int,data:CaseNote,user:CurrentUser,db:DB,response:Response):
    require(db,user,'admin','support')
    if not db.execute(text('SELECT id FROM control_support_cases WHERE id=:id'),{'id':case_id}).scalar():
        raise HTTPException(404,'Case not found')
    db.execute(text('INSERT INTO control_support_notes (case_id,author_id,body) VALUES (:id,:actor,:body)'),
      {'id':case_id,'actor':user.id,'body':data.body.strip()})
    db.execute(text('UPDATE control_support_cases SET updated_at=now(),updated_by=:actor WHERE id=:id'),{'id':case_id,'actor':user.id})
    audit(db,user,'case.note','case',str(case_id),'Internal note added')
    db.commit()
    _nocache(response)
    return {'ok':True}


@router.get('/incidents')
def incidents(user: CurrentUser, db: DB, response: Response):
    require(db,user,'admin','developer','support','analyst')
    _nocache(response)
    rows = db.execute(text('''SELECT id,title,summary,severity,status,created_at,updated_at,resolved_at
      FROM control_incidents ORDER BY id DESC LIMIT 100''')).mappings().all()
    return {'items':[dict(x) for x in rows]}


@router.post('/incidents',status_code=201)
def create_incident(data: NewIncident,user:CurrentUser,db:DB,response:Response):
    require(db,user,'admin','developer')
    id=db.execute(text('''INSERT INTO control_incidents(title,summary,severity,status,created_by,updated_by)
      VALUES (:title,:summary,:severity,'investigating',:actor,:actor) RETURNING id'''),
      {'title':data.title.strip(),'summary':data.summary.strip(),'severity':data.severity,'actor':user.id}).scalar_one()
    audit(db,user,'incident.create','incident',str(id),data.title)
    db.commit()
    _nocache(response)
    return {'id':id,'ok':True}


@router.post('/incidents/{incident_id}/status')
def incident_status(incident_id:int,data:IncidentUpdate,user:CurrentUser,db:DB,response:Response):
    require(db,user,'admin','developer')
    old=db.execute(text('SELECT status FROM control_incidents WHERE id=:id FOR UPDATE'),{'id':incident_id}).scalar()
    if old is None:
        raise HTTPException(404,'Incident not found')
    db.execute(text('''UPDATE control_incidents SET status=:status,updated_by=:actor,
      updated_at=now(),resolved_at=CASE WHEN :status='resolved' THEN now() ELSE NULL END
      WHERE id=:id'''),{'id':incident_id,'status':data.status,'actor':user.id})
    audit(db,user,'incident.status','incident',str(incident_id),f'{old} → {data.status}: {data.update}')
    db.commit()
    _nocache(response)
    return {'ok':True}


@router.get('/imports')
def import_diagnostics(user: CurrentUser,db:DB,response:Response):
    require(db,user,'admin','developer','support','analyst')
    _nocache(response)
    r=db.execute(text('''SELECT
      COUNT(*) AS receipts,
      COUNT(*) FILTER (WHERE t.id IS NULL) AS missing_transactions,
      COUNT(DISTINCT r.user_id) AS workspaces,
      MAX(r.created_at) AS last_import_at
      FROM import_receipts r LEFT JOIN transactions t ON
       t.id=r.transaction_id AND t.user_id=r.user_id''')).mappings().one()
    recent=db.execute(text('''SELECT r.user_id,COUNT(*) AS receipts,MAX(r.created_at) AS latest
      FROM import_receipts r GROUP BY r.user_id ORDER BY latest DESC LIMIT 20''')).mappings().all()
    return {'summary':dict(r),'recent':[dict(x) for x in recent],
            'tracking_limit':'Historic import failures were not recorded by earlier StalkMoney versions. Only committed receipts can be analyzed.'}


def get_config(*names: str) -> bool:
    # Include the root backend and Next.js local env files; never expose their values.
    envs=[dotenv_values(ROOT/'.env'),dotenv_values(ROOT/'web'/'.env.local')]
    return all(bool(next((str(o[n]).strip() for o in [os.environ,*envs] if o.get(n)),'')) for n in names)


def package(pkg: str) -> str:
    try:
        return version(pkg)
    except PackageNotFoundError:
        return 'Not installed'


@router.get('/developer/status')
def developer(user:CurrentUser,db:DB,response:Response,request:Request):
    require(db,user,'developer','admin')
    _nocache(response)
    start=time.perf_counter()
    db.execute(text('SELECT 1')).scalar_one()
    latency=round((time.perf_counter()-start)*1000,2)
    tables=set(inspect(db.get_bind()).get_table_names())
    pa=int(db.execute(text('SELECT COUNT(*) FROM plaid_accounts')).scalar_one()) if 'plaid_accounts' in tables else 0
    pt=int(db.execute(text('SELECT COUNT(*) FROM plaid_transactions')).scalar_one()) if 'plaid_transactions' in tables else 0
    mig=None
    if 'alembic_version' in tables:
        mig=db.execute(text('SELECT version_num FROM alembic_version LIMIT 1')).scalar()
    def integration(name,keys,records=None,connected=False,description=''):
        return {'name':name,'configured':get_config(*keys),'record_count':records,
                'live_connection_verified':connected,'description':description}
    return {'generated_at':now(),'release':'2.23.0','api':'online','database':'connected',
            'database_latency_ms':latency,'uptime_seconds':int(time.monotonic()-STARTED),
            'python_version':platform.python_version(),
            'registered_api_routes':sum(1 for r in request.app.routes if str(getattr(r,'path','')).startswith('/api/')),
            'migration':mig,'packages':{k:package(v) for k,v in [('FastAPI','fastapi'),('SQLAlchemy','SQLAlchemy'),('psycopg','psycopg'),('Uvicorn','uvicorn')]},
            'integrations':[
                integration('Clerk',['CLERK_SECRET_KEY','NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'],description='Configured credentials, not an uptime check'),
                integration('Plaid',['PLAID_CLIENT_ID','PLAID_SECRET'],records={'accounts':pa,'transactions':pt},description='Previously stored Sandbox records are not a live Plaid connectivity test'),
                integration('OpenAI API',['OPENAI_API_KEY'],description='Not yet integrated into StalkMoney'),
                integration('Billing provider',['STRIPE_SECRET_KEY'],description='Billing management requires a connected payment provider')
            ],'runtime_note':'Uptime is per process. Unhandled errors are grouped under Errors; no distributed tracing installed'}


@router.get('/developer/errors')
def error_groups(user: CurrentUser, db: DB, response: Response, include_resolved: bool = False):
    """Grouped unhandled backend errors (ADM-03). Messages are scrubbed before storage."""
    require(db, user, 'developer', 'admin')
    _nocache(response)
    if 'control_error_groups' not in set(inspect(db.get_bind()).get_table_names()):
        return {'items': [], 'open': 0, 'note': 'Run database migrations to enable error tracking.'}
    where = '' if include_resolved else 'WHERE resolved_at IS NULL'
    rows = db.execute(text(f'''SELECT id, error_type, message, route_group, method, stack, occurrences,
      first_seen, last_seen, resolved_at FROM control_error_groups {where} ORDER BY last_seen DESC LIMIT 100''')).mappings().all()
    open_count = int(db.execute(text('SELECT COUNT(*) FROM control_error_groups WHERE resolved_at IS NULL')).scalar_one())
    return {'items': [dict(r) for r in rows], 'open': open_count,
            'alerts': bool(os.getenv('GINFINITY_ALERT_WEBHOOK_URL', '').startswith('https://')),
            'note': 'Unhandled API errors grouped by type and code location. No request bodies or values are stored.'}


class ErrorResolve(BaseModel):
    note: str = Field(min_length=5, max_length=300)


@router.post('/developer/errors/{error_id}/resolve')
def resolve_error(error_id: int, data: ErrorResolve, user: CurrentUser, db: DB, response: Response):
    require(db, user, 'developer', 'admin')
    row = db.execute(text('SELECT error_type FROM control_error_groups WHERE id=:id FOR UPDATE'), {'id': error_id}).first()
    if row is None:
        raise HTTPException(404, 'Error group not found')
    db.execute(text('UPDATE control_error_groups SET resolved_at=now(), resolved_by=:actor WHERE id=:id'),
               {'id': error_id, 'actor': user.id})
    audit(db, user, 'error.resolve', 'error', str(error_id), f'{row.error_type}: {data.note}')
    db.commit()
    _nocache(response)
    return {'ok': True}


@router.get('/developer/traffic')
def traffic(user: CurrentUser, db: DB, response: Response):
    require(db,user,'developer','admin')
    _nocache(response)
    rows=db.execute(text('''SELECT date_trunc('hour',bucket) AS hour,
      SUM(requests)::bigint requests,
      SUM(requests) FILTER (WHERE status_class='5xx')::bigint server_errors,
      SUM(requests) FILTER (WHERE status_class='4xx')::bigint client_errors
      FROM control_http_metrics
      WHERE bucket >= now() - INTERVAL '24 hours'
      GROUP BY 1 ORDER BY 1''')).mappings().all()
    endpoints=db.execute(text('''SELECT route_group, SUM(requests)::bigint AS requests,
      ROUND(SUM(total_duration_ms)/NULLIF(SUM(requests),0),2) avg_duration_ms,
      MAX(max_duration_ms) max_duration_ms
      FROM control_http_metrics WHERE bucket >= now() - INTERVAL '24 hours'
      GROUP BY 1 ORDER BY requests DESC LIMIT 20''')).mappings().all()
    return {'generated_at':now(),'hours':[dict(r) for r in rows],
            'route_groups':[dict(r) for r in endpoints],
            'note':'Aggregated local traffic since V2.23 instrumentation began. No user identifiers, raw URL parameters, or request bodies are stored.'}
