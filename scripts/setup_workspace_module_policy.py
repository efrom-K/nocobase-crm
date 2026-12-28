#!/usr/bin/env python3
"""Central menu policy for shared CRM work modules.

Default mode prints a live dry-run. It reads role/route inventory in a
read-only PostgreSQL transaction through SSH. --apply is the only mode that
uses the NocoBase roles/<role>/desktopRoutes:add|remove API.

Set NB_SSH (default: svc) for the read-only inventory. For --apply also set
NB_URL and NB_TOKEN. The menu policy does not change collection ACLs, data
scopes, or system and service roles.
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request


WORK_ROLES = (
    # Migration 016 role profiles.
    'staff_basic', 'object_manager', 'chief_manager', 'object_accountant',
    'chief_accountant', 'document_clerk', 'property_agency',
    'financial_accounting', 'it_staff', 'company_director',
    # Established working roles.
    'hr', 'aho', 'crm_test', 'accounting_dept', 'legal_dept', 'rental_dept',
)
NEVER_MANAGE = frozenset({'admin', 'root', 'member', 'requests_control', 'service'})

# Every listed module is open to working roles unless a role is excluded below.
MODULE_POLICY = {
    'tasks': ('tskpage01', 'tsktabs01'),
    'staff': ('hrpage01', 'hrtabs01'),
    'payment_requests': ('payreqpage1', 'payreqtabs1'),
    'calendar': ('calpage01', 'caltabs01'),
    'passwords': ('vaultpage01', 'vaulttabs01'),
    'mail': ('mailpage01', 'mailtabs01'),
    'messenger': ('msgspage01', 'msgstabs01'),
    'home': ('dashpage01',),
    'registry': ('b5znz7yxpy3', 'n3u0ryxmh0a', 'paperjrntab1', 'paperouttab1'),
    'contract_card': ('contractcard1', 'contractcardtabs1'),
    'objects': ('j3a32zo1jzo', 'yvsy7xrnfii', 'objplantab1'),
    'company': ('dashtabs01',),
    'director': ('ceotab01',),
    'object_management': ('hometabmgr1',),
    'hr': ('hometabhr01', 'hrdash01', 'hrdtabs01'),
    'aho': ('hometabaho1', 'ahodash01', 'ahotabs01'),
    'it': ('hometabit01',),
    'settings': ('crmcfg01', 'crmcfgtabs01'),
}

STAFF = frozenset(WORK_ROLES)
WITHOUT_REGISTRY = {'staff_basic', 'it_staff', 'hr', 'aho', 'crm_test'}
MODULE_EXCEPTIONS = {
    'home': {'staff_basic'},
    'registry': WITHOUT_REGISTRY,
    'contract_card': WITHOUT_REGISTRY | {'accounting_dept', 'legal_dept', 'rental_dept'},
    'objects': {'staff_basic', 'it_staff'},
    'company': STAFF - {'chief_accountant', 'company_director', 'document_clerk',
                       'financial_accounting', 'property_agency', 'accounting_dept', 'legal_dept'},
    'director': STAFF - {'company_director'},
    'object_management': STAFF - {'chief_manager', 'company_director', 'object_accountant',
                                  'object_manager', 'accounting_dept', 'crm_test', 'legal_dept',
                                  'rental_dept'},
    'hr': STAFF - {'company_director', 'hr'},
    'aho': STAFF - {'company_director', 'aho'},
    'it': STAFF - {'company_director', 'it_staff'},
    'settings': STAFF,
}

ROUTE_PARENTS = {
    'tsktabs01': 'tskpage01', 'hrtabs01': 'hrpage01', 'payreqtabs1': 'payreqpage1',
    'caltabs01': 'calpage01', 'vaulttabs01': 'vaultpage01', 'mailtabs01': 'mailpage01',
    'msgstabs01': 'msgspage01', 'n3u0ryxmh0a': 'b5znz7yxpy3',
    'paperjrntab1': 'b5znz7yxpy3', 'paperouttab1': 'b5znz7yxpy3',
    'contractcardtabs1': 'contractcard1', 'yvsy7xrnfii': 'j3a32zo1jzo',
    'objplantab1': 'j3a32zo1jzo', 'hrdtabs01': 'hrdash01', 'ahotabs01': 'ahodash01',
    'crmcfgtabs01': 'crmcfg01',
    **dict.fromkeys(('dashtabs01', 'ceotab01', 'hometabmgr1', 'hometabhr01',
                     'hometabaho1', 'hometabit01'), 'dashpage01'),
}

SQL = """
BEGIN READ ONLY;
SELECT 'ROLE', r.name, '', '', ''
  FROM roles r
 WHERE r.name IN ({roles})
UNION ALL
SELECT 'ROUTE', d."schemaUid", d.id::text, COALESCE(p."schemaUid", ''), d.type
  FROM "desktopRoutes" d
  LEFT JOIN "desktopRoutes" p ON p.id = d."parentId"
 WHERE d."schemaUid" IN ({routes})
UNION ALL
SELECT 'ASSIGNMENT', rd."roleName", d."schemaUid", d.id::text, ''
  FROM "rolesDesktopRoutes" rd
  JOIN "desktopRoutes" d ON d.id = rd."desktopRouteId"
 WHERE rd."roleName" IN ({roles}) AND d."schemaUid" IN ({routes})
ORDER BY 1, 2, 3;
ROLLBACK;
"""


def sql_quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def read_inventory(ssh_host: str) -> tuple[set[str], dict[str, tuple[int, str, str]], dict[str, set[int]]]:
    role_names = ','.join(sql_quote(role) for role in WORK_ROLES)
    schema_uids = sorted({uid for uids in MODULE_POLICY.values() for uid in uids})
    route_names = ','.join(sql_quote(uid) for uid in schema_uids)
    sql = SQL.format(roles=role_names, routes=route_names)
    remote = (
        'sudo -n docker exec -i nocobase-postgres-1 '
        "psql -X -U nocobase -d nocobase -At -F '|' -v ON_ERROR_STOP=1"
    )
    result = subprocess.run(['ssh', ssh_host, remote], input=sql, text=True,
                            capture_output=True, check=False, timeout=30)
    if result.returncode:
        raise RuntimeError('read-only inventory query failed: ' + result.stderr.strip()[:500])
    roles: set[str] = set()
    routes: dict[str, tuple[int, str, str]] = {}
    assigned: dict[str, set[int]] = {role: set() for role in WORK_ROLES}
    for row in csv.reader(io.StringIO(result.stdout), delimiter='|'):
        if not row or row[0] in ('BEGIN', 'ROLLBACK'):
            continue
        if len(row) != 5:
            raise RuntimeError('unexpected inventory row shape')
        kind, first, second, third, fourth = row
        if kind == 'ROLE':
            roles.add(first)
        elif kind == 'ROUTE':
            uid, route_id, parent_uid, route_type = first, int(second), third, fourth
            if uid in routes:
                raise RuntimeError(f'duplicate route schemaUid: {uid}')
            routes[uid] = (route_id, parent_uid, route_type)
        elif kind == 'ASSIGNMENT':
            role, uid, route_id = first, second, int(third)
            assigned.setdefault(role, set()).add(route_id)
        else:
            raise RuntimeError('unexpected inventory row kind')
    missing_roles = set(WORK_ROLES) - roles
    if missing_roles:
        raise RuntimeError('managed roles missing: ' + ', '.join(sorted(missing_roles)))
    if set(WORK_ROLES) & NEVER_MANAGE:
        raise RuntimeError('system role appeared in managed role set')
    for uid in schema_uids:
        if uid not in routes:
            raise RuntimeError(f'managed route missing: {uid}')
        _, parent, route_type = routes[uid]
        expected_parent = ROUTE_PARENTS.get(uid, '')
        if parent != expected_parent or (not expected_parent and route_type != 'flowPage'):
            raise RuntimeError(f'{uid}: unexpected route parent or type')
    return roles, routes, assigned


def changes(routes: dict[str, tuple[int, str, str]], assigned: dict[str, set[int]]):
    plan: list[tuple[str, str, str, int]] = []
    for module, uids in MODULE_POLICY.items():
        for role in WORK_ROLES:
            open_for_role = role not in MODULE_EXCEPTIONS.get(module, ())
            for uid in uids:
                route_id = routes[uid][0]
                has_access = route_id in assigned.get(role, set())
                if open_for_role and not has_access:
                    plan.append(('add', role, module, route_id))
                elif not open_for_role and has_access:
                    plan.append(('remove', role, module, route_id))
    return plan


def api_post(base: str, token: str, path: str, body: list[int]) -> None:
    request = urllib.request.Request(
        base.rstrip('/') + '/api/' + path,
        data=json.dumps(body).encode(),
        headers={'Authorization': 'Bearer ' + token, 'X-Authenticator': 'basic',
                 'Content-Type': 'application/json'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            # NocoBase relationship actions can return 204 with no JSON body.
            if response.status not in (200, 201, 202, 204):
                raise RuntimeError(f'{path} returned HTTP {response.status}')
            payload = response.read()
            if payload:
                parsed = json.loads(payload)
                if isinstance(parsed, dict) and parsed.get('error'):
                    raise RuntimeError(f'{path} returned an API error')
    except urllib.error.HTTPError as error:
        raise RuntimeError(f'{path} returned HTTP {error.code}') from None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', help='apply planned role menu associations')
    parser.add_argument('--ssh', default=os.environ.get('NB_SSH', 'svc'), help='SSH host for read-only inventory')
    args = parser.parse_args()
    if args.apply and (not os.environ.get('NB_URL') or not os.environ.get('NB_TOKEN')):
        parser.error('--apply requires NB_URL and NB_TOKEN')
    try:
        _, routes, assigned = read_inventory(args.ssh)
        plan = changes(routes, assigned)
        adds = [row for row in plan if row[0] == 'add']
        removes = [row for row in plan if row[0] == 'remove']
        print(f'mode={"apply" if args.apply else "dry-run"} roles={len(WORK_ROLES)} modules={len(MODULE_POLICY)}')
        print(f'planned additions={len(adds)} removals={len(removes)}')
        for action, role, module, route_id in plan:
            print(f'{action} role={role} module={module} route_id={route_id}')
        if not args.apply:
            return 0
        base, token = os.environ['NB_URL'], os.environ['NB_TOKEN']
        for action, entries in (('remove', removes), ('add', adds)):
            by_role: dict[str, list[int]] = {}
            for _, role, _, route_id in entries:
                by_role.setdefault(role, []).append(route_id)
            for role, route_ids in by_role.items():
                path = f'roles/{urllib.parse.quote(role, safe="")}/desktopRoutes:{action}'
                api_post(base, token, path, route_ids)
        # Re-read persisted state after all API actions; fail closed if anything
        # disagrees with the declared menu policy.
        _, checked_routes, checked_assigned = read_inventory(args.ssh)
        remaining = changes(checked_routes, checked_assigned)
        if remaining:
            raise RuntimeError(f'post-check failed: {len(remaining)} route association(s) remain')
        print('post-check=ok')
        return 0
    except (OSError, RuntimeError, subprocess.SubprocessError) as error:
        print(str(error), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
