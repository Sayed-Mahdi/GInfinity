"""AUDIT: role-based access matrix for every admin / developer / staff endpoint (test data only)."""
import os
import json
import httpx, psycopg

API = os.environ.get('AUDIT_API', 'http://127.0.0.1:8003')
DB = os.environ.get('AUDIT_DB_DSN', 'host=127.0.0.1 dbname=ginfinity_v2_dev user=ginfinity')  # throwaway test database only
findings, passes = [], 0


def call(who, method, path, **kw):
    headers = {'X-GInfinity-Intent': '1'}
    if who:
        headers['Authorization'] = f'Bearer user_{who}'
    r = httpx.request(method, API + path, headers=headers, timeout=30, **kw)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text


def uid(who):
    call(who, 'GET', '/api/auth/me')
    with psycopg.connect(DB) as conn:
        return conn.execute('SELECT id FROM users WHERE clerk_user_id=%s', (f'user_{who}',)).fetchone()[0]


def audit_count():
    with psycopg.connect(DB) as conn:
        return conn.execute('SELECT COUNT(*) FROM control_audit_events').fetchone()[0]


personas = ['owner', 'envadmin', 'envdev', 'dbadmin', 'dbdev', 'sup', 'ana', 'plain']
ids = {p: uid(p) for p in personas}
target = uid('target')  # an ordinary customer that staff act on
for who, role in (('dbadmin', 'admin'), ('dbdev', 'developer'), ('sup', 'support'), ('ana', 'analyst')):
    s, b = call('owner', 'POST', f'/api/control/ops/staff/{ids[who]}/role', json={'role': role, 'enabled': True, 'reason': 'Audit role matrix setup'})
    assert s == 200, (who, s, b)
roles = {p: call(p, 'GET', '/api/control/ops/me')[1]['roles'] for p in personas}
print('effective roles:', roles)

case = call('owner', 'POST', '/api/control/ops/support', json={'subject': 'Matrix case', 'description': 'Created for the role matrix.', 'priority': 'normal', 'user_id': target})[1]
case_id = case.get('id') or case.get('case_id') or 1
inc = call('owner', 'POST', '/api/control/ops/incidents', json={'title': 'Matrix incident', 'summary': 'Created for the role matrix.', 'severity': 'sev4'})[1]
incident_id = (inc or {}).get('id') or 1

O = '/api/control/ops'
# (method, path, body, roles intended by the code's require() call; owner is always allowed)
endpoints = [
    ('GET', f'{O}/overview', None, {'admin', 'analyst', 'support'}),
    ('GET', f'{O}/users', None, {'admin', 'support', 'analyst'}),
    ('GET', f'{O}/users/{target}', None, {'admin', 'support'}),
    ('POST', f'{O}/users/{target}/reveal-email', {'reason': 'Matrix check of email reveal'}, {'admin'}),
    ('GET', f'{O}/staff', None, set()),
    ('GET', f'{O}/audit', None, {'admin', 'developer'}),
    ('GET', f'{O}/support', None, {'admin', 'support'}),
    ('GET', f'{O}/support/{case_id}', None, {'admin', 'support'}),
    ('POST', f'{O}/support', {'subject': 'Matrix case 2', 'description': 'Created by matrix persona.'}, {'admin', 'support'}),
    ('POST', f'{O}/support/{case_id}/notes', {'body': 'Matrix note'}, {'admin', 'support'}),
    ('POST', f'{O}/support/{case_id}/status', {'status': 'in_progress', 'reason': 'Matrix status'}, {'admin', 'support'}),
    ('GET', f'{O}/incidents', None, {'admin', 'developer', 'support', 'analyst'}),
    ('POST', f'{O}/incidents', {'title': 'Matrix inc', 'summary': 'Created by matrix persona.', 'severity': 'sev4'}, {'admin', 'developer'}),
    ('POST', f'{O}/incidents/{incident_id}/status', {'status': 'monitoring', 'update': 'Matrix update'}, {'admin', 'developer'}),
    ('GET', f'{O}/imports', None, {'admin', 'developer', 'support', 'analyst'}),
    ('GET', f'{O}/developer/status', None, {'developer', 'admin'}),
    ('GET', f'{O}/developer/traffic', None, {'developer', 'admin'}),
    ('GET', f'{O}/developer/errors', None, {'developer', 'admin'}),
    ('GET', '/api/control/admin/overview', None, {'envadmin'}),
    ('GET', '/api/control/admin/users', None, {'envadmin'}),
    ('GET', '/api/control/developer/status', None, {'envdev'}),
]
matrix = {}
for method, path, body, allowed in endpoints:
    row = {}
    for p in personas + [None]:
        status, _ = call(p, method, path, **({'json': body} if body is not None else {}))
        row[p or 'anon'] = status
        if 'envadmin' in allowed or 'envdev' in allowed:   # legacy routes: env lists only
            expected = p in allowed
        else:
            expected = p is not None and ('owner' in roles[p] or bool(set(roles[p]) & allowed))
        got = status < 300
        if got != expected:
            findings.append((f'{method} {path}', p or 'anon', status, 'allowed' if got else 'denied', 'expected ' + ('allowed' if expected else 'denied')))
        else:
            passes += 1
    matrix[f'{method} {path}'] = row

print('\n' + ' ' * 52 + ''.join(f'{p[:7]:>8}' for p in personas + ['anon']))
for k, row in matrix.items():
    print(f'{k[:52]:52}' + ''.join(f'{row[p]:>8}' for p in personas + ['anon']))

# Suspension / role escalation edge cases.
extra = {}
extra['admin grants a role (owner-only)'] = call('dbadmin', 'POST', f'{O}/staff/{ids["plain"]}/role', json={'role': 'admin', 'enabled': True, 'reason': 'Escalation attempt by admin'})[0]
extra['owner changes own role'] = call('owner', 'POST', f'{O}/staff/{ids["owner"]}/role', json={'role': 'admin', 'enabled': True, 'reason': 'Self change attempt here'})[0]
extra['admin suspends a staff member'] = call('dbadmin', 'POST', f'{O}/users/{ids["sup"]}/suspend', json={'reason': 'Trying to suspend staff', 'confirmation': 'SUSPEND'})[0]
extra['admin suspends the owner'] = call('dbadmin', 'POST', f'{O}/users/{ids["owner"]}/suspend', json={'reason': 'Trying to suspend owner', 'confirmation': 'SUSPEND'})[0]
extra['admin suspends self'] = call('dbadmin', 'POST', f'{O}/users/{ids["dbadmin"]}/suspend', json={'reason': 'Trying to suspend myself', 'confirmation': 'SUSPEND'})[0]
extra['suspend without typing SUSPEND'] = call('dbadmin', 'POST', f'{O}/users/{target}/suspend', json={'reason': 'Missing confirmation word', 'confirmation': 'RESTORE'})[0]
n = audit_count()
extra['admin suspends customer'] = call('dbadmin', 'POST', f'{O}/users/{target}/suspend', json={'reason': 'Audit suspension test', 'confirmation': 'SUSPEND'})[0]
extra['suspended customer uses app'] = call('target', 'GET', '/api/accounts')[0]
extra['suspended customer reaches control me'] = call('target', 'GET', f'{O}/me')[0]
extra['audit rows added by suspend'] = audit_count() - n
n = audit_count()
extra['admin restores customer'] = call('dbadmin', 'POST', f'{O}/users/{target}/restore', json={'reason': 'Audit restore test', 'confirmation': 'RESTORE'})[0]
extra['audit rows added by restore'] = audit_count() - n
extra['restored customer uses app'] = call('target', 'GET', '/api/accounts')[0]
# Does revoking a DB role take effect immediately?
call('owner', 'POST', f'{O}/staff/{ids["sup"]}/role', json={'role': 'support', 'enabled': False, 'reason': 'Revoke support role'})
extra['support after role revoked -> /support'] = call('sup', 'GET', f'{O}/support')[0]
# Which actions wrote audit rows?
with psycopg.connect(DB) as conn:
    extra['audit actions recorded'] = sorted({a for (a,) in conn.execute('SELECT action FROM control_audit_events')})
for k, v in extra.items():
    print(f'  {k}: {v}')
print(f'\nrole checks matching the code: {passes}, mismatches: {len(findings)}')
for f in findings:
    print('  MISMATCH', f)
json.dump({'matrix': matrix, 'extra': extra, 'findings': findings, 'roles': roles},
          open('role_result.json', 'w'), indent=1, default=str)
