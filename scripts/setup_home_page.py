#!/usr/bin/env python3
"""Единая страница «Главная» (/admin/dashpage01): один дашборд для всех, вкладки по ролям.

  - «Сводка» (ceotab01, блок ceoblock01 ← src/ceo-dashboard.js) — первая вкладка, сводка руководителя по всем модулям — admin.
  - «Дашборд» → «Главная», вкладки включены: «Компания» (dashtabs01, блок dashblock001 ← src/dashboard.js) — admin,
    «Кадры» (hometabhr01, блок crmblock007 ← src/crm-hr.js) — admin, hr; «АХО» (hometabaho1, блок crmblock008 ← src/crm-aho.js) — admin, aho.
    NocoBase сам показывает роли только её вкладки.
  - Старые «Дашборд HR (тест)» / «Дашборд АХО (тест)» убраны из меню, но открываются: ссылки в уже отправленных уведомлениях работают.

    NB_URL=http://localhost:13000 NB_TOKEN=<токен root> NB_SSH=user@server python3 setup_home_page.py
"""
import json, os, subprocess, sys, urllib.parse, urllib.request, urllib.error

BASE = os.environ.get('NB_URL', 'http://localhost:13000').rstrip('/')
TOKEN = os.environ.get('NB_TOKEN') or sys.exit('NB_TOKEN is required')

def call(path, body=None):
    req = urllib.request.Request(BASE + '/api/' + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={'Content-Type': 'application/json', 'Authorization': 'Bearer ' + TOKEN, 'X-Authenticator': 'basic'},
                                 method='POST' if body is not None else 'GET')
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        return {'error': e.code, 'body': e.read().decode()[:300]}

def ok(r): return 'ok' if 'data' in r else r.get('body', r)

def psql(sql):
    cmd = ['docker', 'exec', '-i', os.environ.get('NB_PG_CONTAINER', 'nocobase-postgres-1'), 'psql', '-U', 'nocobase', '-d', 'nocobase', '-At', '-v', 'ON_ERROR_STOP=1']
    if os.environ.get('NB_SSH'): cmd = ['ssh', os.environ['NB_SSH'], 'sudo -n ' + ' '.join(cmd)]
    r = subprocess.run(cmd, input=sql.encode(), capture_output=True)
    if r.returncode: sys.exit('SQL error: ' + r.stderr.decode()[:600])
    return r.stdout.decode()

def route(uid):
    d = call('desktopRoutes:list?paginate=false&filter=' + urllib.parse.quote(json.dumps({'schemaUid': uid})))['data']
    return d[0] if d else None

def upd(uid, values):
    print('update', uid, ok(call('desktopRoutes:update?filterByTk=%s' % route(uid)['id'], values)))

def make_models(tab, grid_uid, block_uid):
    layout = {'rows': [{'id': grid_uid + 'r', 'cells': [{'id': grid_uid + 'r:cell:0', 'items': [block_uid]}], 'sizes': [24]}], 'version': 2}
    grid = {'use': 'BlockGridModel', 'parent': tab, 'parentId': tab, 'subKey': 'grid', 'subType': 'object', 'sortIndex': 0, 'flowRegistry': {},
            'props': {'rows': {grid_uid + 'r': [[block_uid]]}, 'sizes': {grid_uid + 'r': [24]}, 'colGap': 16, 'rowGap': 16, 'rowOrder': [grid_uid + 'r'], 'layout': layout},
            'stepParams': {'gridSettings': {'grid': {'layout': layout}}}}
    block = {'use': 'JSBlockModel', 'props': {}, 'subKey': 'items', 'subType': 'array', 'parentId': grid_uid, 'sortIndex': 0,
             'stepParams': {'jsSettings': {'runJs': {'code': 'ctx.render("Загрузка…");'}}}}
    psql("""begin;
insert into "flowModels"(uid,name,options) values ('%(t)s','%(t)s','{"schema":{"use":"RouteModel"}}') on conflict do nothing;
insert into "flowModels"(uid,name,options) values ('%(g)s','%(g)s','%(grid)s') on conflict do nothing;
insert into "flowModels"(uid,name,options) values ('%(b)s','%(b)s','%(block)s') on conflict do nothing;
insert into "flowModelTreePath"(ancestor,descendant,depth,async,type,sort) values
 ('%(t)s','%(t)s',0,false,null,null),
 ('%(g)s','%(g)s',0,false,'grid',null),('%(t)s','%(g)s',1,false,null,null),
 ('%(b)s','%(b)s',0,false,'items',null),('%(g)s','%(b)s',1,false,null,1),('%(t)s','%(b)s',2,false,null,1)
 on conflict do nothing;
commit;""" % {'t': tab, 'g': grid_uid, 'b': block_uid, 'grid': json.dumps(grid, ensure_ascii=False), 'block': json.dumps(block, ensure_ascii=False)})
    print('models', tab, 'ok')

if sys.argv[1:] in (['--prepare-it'], ['--publish-it']):
    page = route('dashpage01')
    if not page:
        sys.exit('Home route is missing')
    tab, block = 'hometabit01', 'itdashblk01'
    collection = 'crm_it_work'
    target = route(tab)

    def checked(path, body=None):
        response = call(path, body)
        if 'error' in response:
            sys.exit('IT dashboard setup failed at ' + path + ': ' + str(ok(response)))
        return response.get('data')

    roles = [row['name'] for row in checked('roles:list?paginate=false')]
    if sys.argv[1:] == ['--prepare-it']:
        if not checked('collections:list?filter=' + urllib.parse.quote(json.dumps({'name': collection}))):
            fields = [
                {'name': name, 'type': kind, 'interface': interface,
                 'uiSchema': {'title': title, 'type': 'string'}}
                for name, kind, interface, title in (
                    ('title', 'string', 'input', 'Работа'),
                    ('kind', 'string', 'input', 'Тип'),
                    ('status', 'string', 'input', 'Статус'),
                    ('work_on', 'dateOnly', 'date', 'Дата'),
                    ('affected', 'string', 'input', 'Кого затронуло'),
                    ('summary', 'text', 'textarea', 'Результат или следующий шаг'),
                )
            ]
            checked('collections:create', {'name': collection, 'title': 'Журнал работ ИТ',
                    'autoGenId': True, 'createdAt': True, 'updatedAt': True,
                    'createdBy': True, 'fields': fields})
        for role in sorted(set(roles) - {'admin', 'root'}):
            endpoint = 'roles/' + urllib.parse.quote(role, safe='') + '/resources'
            rows = checked(endpoint + ':list?filter=' + urllib.parse.quote(json.dumps({'name': collection})))
            payload = {'name': collection, 'usingActionsConfig': True, 'actions': []}
            if rows:
                checked(endpoint + ':update?filterByTk=' + str(rows[0]['id']), payload)
            else:
                checked(endpoint + ':create', payload)
        if not target:
            target = checked('desktopRoutes:create', {'type': 'tabs', 'parentId': page['id'],
                             'schemaUid': tab, 'title': 'ИТ', 'hidden': True, 'sort': 5})
        for role in sorted(set(roles) - {'admin', 'root'}):
            checked('roles/' + urllib.parse.quote(role, safe='') + '/desktopRoutes:remove', [target['id']])
        make_models(tab, 'homegridit1', block)
    else:
        if not target or str(target['parentId']) != str(page['id']):
            sys.exit('IT dashboard route is missing or has the wrong parent')
        deployed = psql("""select coalesce(options::jsonb #>> '{stepParams,jsSettings,runJs,code}'
                     like '%data-it-work%', false) from "flowModels" where uid='itdashblk01'""").strip()
        if deployed != 't':
            sys.exit('Deploy the IT dashboard block before publishing its route')
        checked('roles/admin/desktopRoutes:add', [page['id'], target['id']])
        checked('desktopRoutes:update?filterByTk=' + str(target['id']), {'hidden': False})
        print('IT dashboard published')
    sys.exit(0)

if sys.argv[1:] in (['--prepare-payments'], ['--publish-payments']):
    page_uid, tab_uid, block_uid = 'payreqpage1', 'payreqtabs1', 'payreqblk01'
    target = route(page_uid)
    if sys.argv[1] == '--prepare-payments':
        if not target:
            result = call('desktopRoutes:create', {'type': 'flowPage', 'title': 'Заявки на оплату',
                          'icon': 'AccountBookOutlined', 'sort': 8, 'hidden': True,
                          'schemaUid': page_uid, 'menuSchemaUid': 'payreqmenu1',
                          'children': [{'type': 'tabs', 'schemaUid': tab_uid, 'hidden': True}]})
            if 'data' not in result:
                sys.exit('Could not create CRM payment page')
        if not route(tab_uid):
            sys.exit('Payment page tab is missing')
        make_models(tab_uid, 'payreqgrid1', block_uid)
    else:
        child = route(tab_uid)
        if not target or not child or str(child['parentId']) != str(target['id']):
            sys.exit('Payment page or its tab is missing')
        deployed = psql("""select coalesce(options::jsonb #>> '{stepParams,jsSettings,runJs,code}'
                     like '%crm-payments-page%', false) from "flowModels" where uid='payreqblk01'""").strip()
        if deployed != 't':
            sys.exit('Deploy the payment block before publishing its route')
        task_id = int(route('tskpage01')['id'])
        roles = set(psql('select "roleName" from "rolesDesktopRoutes" where "desktopRouteId"=%d' % task_id).splitlines())
        roles.discard('crm_readonly')
        roles.update(('admin', 'aho', 'requests_control'))
        route_ids = [int(target['id']), int(child['id'])]
        inherited = set(psql('select distinct "roleName" from "rolesDesktopRoutes" where "desktopRouteId" in (%d,%d)' %
                             tuple(route_ids)).splitlines())
        for role in sorted(roles | inherited):
            action = 'add' if role in roles else 'remove'
            result = call('roles/%s/desktopRoutes:%s' % (urllib.parse.quote(role, safe=''), action), route_ids)
            if 'error' in result:
                sys.exit('Could not update payment route for ' + role)
        result = call('desktopRoutes:update?filterByTk=%s' % route_ids[0], {'hidden': False})
        if 'error' in result:
            sys.exit('Could not show payment page')
        print('Payment page published')
    sys.exit(0)

if sys.argv[1:] in (['--prepare-managers'], ['--grant-managers']):
    page = route('dashpage01')
    if not page:
        sys.exit('Home route is missing')
    tab = 'hometabmgr1'
    target = route(tab)
    if sys.argv[1] == '--prepare-managers':
        if not target:
            result = call('desktopRoutes:create', {'type': 'tabs', 'parentId': page['id'], 'schemaUid': tab,
                          'title': 'Управляющие', 'hidden': True, 'sort': 4})
            if 'data' not in result:
                sys.exit('Could not create manager dashboard route')
        make_models(tab, 'homegridmgr', 'mgrdashblk1')
    else:
        if not target or str(target['parentId']) != str(page['id']):
            sys.exit('Manager dashboard route is missing or has the wrong parent')
        if psql("select coalesce(options::jsonb #>> '{stepParams,jsSettings,runJs,code}' like '%function crmMountFloor%', false) from \"flowModels\" where uid='mgrdashblk1';").strip() != 't':
            sys.exit('Deploy the manager dashboard block before granting visibility')
        roles = ('admin', 'requests_control', 'rental_dept', 'crm_test', 'accounting_dept', 'legal_dept')
        for role in roles:
            result = call('roles/%s/desktopRoutes:add' % role, [page['id'], target['id']])
            if 'error' in result:
                sys.exit('Could not grant dashboard route to ' + role)
        unwanted = psql('select "roleName" from "rolesDesktopRoutes" where "desktopRouteId"=%d' % int(target['id'])).splitlines()
        for role in set(unwanted) - set(roles):
            result = call('roles/%s/desktopRoutes:remove' % urllib.parse.quote(role, safe=''), [target['id']])
            if 'error' in result:
                sys.exit('Could not restrict dashboard route for ' + role)
        result = call('desktopRoutes:update?filterByTk=%s' % target['id'], {'hidden': False})
        if 'error' in result:
            sys.exit('Could not show dashboard')
        print('Manager dashboard published')
    sys.exit(0)

page = route('dashpage01')
upd('dashpage01', {'title': 'Главная', 'icon': 'HomeOutlined', 'enableTabs': True})
upd('dashtabs01', {'title': 'Компания', 'hidden': False})
TABS = [('ceotab01', 'Сводка', 'ceogrid01', 'ceoblock01', (), 0),
        ('hometabhr01', 'Кадры', 'homegridhr1', 'crmblock007', ('hr',), 2), ('hometabaho1', 'АХО', 'homegridaho', 'crmblock008', ('aho',), 3)]
for tab, title, grid_uid, block_uid, roles, sort in TABS:
    if not route(tab):
        print('tab', tab, ok(call('desktopRoutes:create', {'type': 'tabs', 'parentId': page['id'], 'schemaUid': tab, 'title': title, 'hidden': False, 'sort': sort})))
    rid = [route(tab)['id']]
    for role in ('admin',) + roles:
        print('menu', role, tab, ok(call('roles/%s/desktopRoutes:add' % role, [page['id']] + rid)))
    make_models(tab, grid_uid, block_uid)
# роли с «новые пункты меню доступны сразу» получают и новые вкладки — убрать (у них нет «Главной», вкладки не для них)
tab_ids = [route(t[0])['id'] for t in TABS]
for role in ('accounting_dept', 'legal_dept', 'member', 'rental_dept', 'crm_test', 'mail_service'):
    print('hide tabs from', role, ok(call('roles/%s/desktopRoutes:remove' % role, tab_ids)))
# hr и aho видят «Главную» вместо своих старых пунктов меню; старые страницы остаются (скрыты из меню) для ссылок из уведомлений
for uid in ('hrdash01', 'ahodash01'):
    upd(uid, {'hideInMenu': True})
