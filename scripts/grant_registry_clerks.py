#!/usr/bin/env python3
"""Grant active document clerks read access to the contract register."""
import argparse
import json
import os
import urllib.parse
import urllib.request

ROLE = 'contract_registry_clerk'
COLLECTIONS = (
    'rental_contracts', 'forming_contracts', 'completed_contracts', 'draft_contracts',
    'contract_price_periods', 'contract_addendums', 'contract_contacts', 'contract_history',
    'rentalContractsMembers', 'formingContractsMembers', 'completedContractsMembers',
    'completedContractsAttachments',
)
ROUTES = ('b5znz7yxpy3', 'n3u0ryxmh0a', 'calpage01', 'caltabs01')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    base = os.environ['NB_URL'].rstrip('/')
    headers = {'Authorization': 'Bearer ' + os.environ['NB_TOKEN'], 'Content-Type': 'application/json',
               'X-Authenticator': 'basic', 'X-Role': 'root'}

    def call(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        with urllib.request.urlopen(urllib.request.Request(base + '/api/' + path, data, headers), timeout=20) as r:
            return json.load(r).get('data')

    def rows(path, **filters):
        query = urllib.parse.urlencode({'paginate': 'false', 'filter': json.dumps(filters)})
        return call(path + '?' + query)

    clerks = [x for x in rows('crm_employees:list', status='active')
              if 'делопроизводител' in ' '.join((x.get('position') or '').casefold().split())
              and not x.get('fired_on')]
    if not clerks or any(not x.get('user_id') for x in clerks):
        raise SystemExit('Не найдены активные делопроизводители с учётными записями CRM.')
    users = sorted({x['user_id'] for x in clerks})
    routes = rows('desktopRoutes:list', schemaUid={'$in': ROUTES})
    if {r['schemaUid'] for r in routes} != set(ROUTES):
        raise SystemExit('Маршруты реестра не совпадают с ожидаемыми.')
    reference = {r['name']: r for r in rows('roles/crm_readonly/resources:list')}
    templates = {}
    for name in COLLECTIONS:
        resource = rows('roles/crm_readonly/resources:list', name=name)
        if name not in reference or len(resource) != 1:
            raise SystemExit('Нет эталонного доступа для ' + name)
        query = urllib.parse.urlencode({'filterByTk': resource[0]['id'], 'appends[]': 'actions'})
        view = next(a for a in call('roles/crm_readonly/resources:get?' + query)['actions'] if a['name'] == 'view')
        templates[name] = {k: view[k] for k in ('name', 'fields', 'scopeId') if k in view}
    print('Пользователи:', users, 'коллекций:', len(templates), 'маршрутов:', len(routes))
    if not args.apply:
        return
    if not rows('roles:list', name=ROLE):
        call('roles:create', {'name': ROLE, 'title': 'Делопроизводство — реестр договоров',
                             'strategy': {'actions': []}, 'snippets': ['!pm', '!pm.*', '!ui.*'],
                             'allowConfigure': False, 'allowNewMenu': False})
    resources = {r['name']: r for r in rows(f'roles/{ROLE}/resources:list')}
    if resources.keys() - templates.keys():
        raise SystemExit('В роли найдены дополнительные коллекции.')
    for name, view in templates.items():
        values = {'name': name, 'usingActionsConfig': True, 'actions': [view]}
        action = 'update?filterByTk=' + str(resources[name]['id']) if name in resources else 'create'
        call(f'roles/{ROLE}/resources:{action}', values)
    call(f'roles/{ROLE}/desktopRoutes:add', [r['id'] for r in routes])
    call(f'roles/{ROLE}/users:add', users)


if __name__ == '__main__':
    main()
