#!/usr/bin/env python3
"""Provision the Meetings page shell and grant access to human CRM roles."""
import json
import os
import subprocess
import urllib.parse
import urllib.request

PAGE, TAB, GRID, BLOCK, ROW = 'meetpage01', 'meettabs01', 'meetgrid01', 'meetpageblk1', 'meetrow01'
BASE = os.environ.get('NB_URL', 'http://127.0.0.1:13000').rstrip('/')
TOKEN = os.environ['NB_TOKEN']


def api(path, body=None):
    request = urllib.request.Request(
        BASE + '/api/' + path,
        data=None if body is None else json.dumps(body).encode(),
        headers={'Authorization': 'Bearer ' + TOKEN, 'X-Authenticator': 'basic',
                 'Content-Type': 'application/json'},
    )
    with urllib.request.urlopen(request, timeout=15) as result:
        response = result.read()
        return json.loads(response).get('data') if response else None


def routes(schemas):
    filters = urllib.parse.urlencode({'filter': json.dumps({'schemaUid': {'$in': schemas}})})
    return api('desktopRoutes:list?paginate=false&' + filters)


def sql_json(value):
    return "'" + json.dumps(value, ensure_ascii=False).replace("'", "''") + "'::json"


layout = {'version': 2, 'rows': [{'id': ROW, 'cells': [{'id': ROW + ':cell:0', 'items': [BLOCK]}], 'sizes': [24]}]}
grid = {'use': 'BlockGridModel', 'parent': TAB, 'parentId': TAB, 'subKey': 'grid', 'subType': 'object',
        'sortIndex': 0, 'flowRegistry': {}, 'props': {'rows': {ROW: [[BLOCK]]}, 'sizes': {ROW: [24]},
        'colGap': 16, 'rowGap': 16, 'rowOrder': [ROW], 'layout': layout},
        'stepParams': {'gridSettings': {'grid': {'layout': layout}}}}
block = {'use': 'JSBlockModel', 'props': {}, 'subKey': 'items', 'subType': 'array', 'parentId': GRID,
         'sortIndex': 0, 'stepParams': {'jsSettings': {'runJs': {'code': 'ctx.render("Загрузка…");'}}}}

if not routes([PAGE]):
    api('desktopRoutes:create', {'type': 'flowPage', 'title': 'Совещания', 'icon': 'TeamOutlined',
                                 'schemaUid': PAGE, 'menuSchemaUid': 'meetmenu01',
                                 'children': [{'type': 'tabs', 'schemaUid': TAB, 'hidden': True}]})
by_schema = {row['schemaUid']: row['id'] for row in routes([PAGE, TAB])}
route_ids = [by_schema[PAGE], by_schema[TAB]]
role_names = {role['name'] for role in api('roles:list?paginate=false')}
service = {'root', 'anonymous', 'guest', 'mail_service', 'requests_service', 'service'}
for name in sorted(role_names - service):
    api('roles/' + urllib.parse.quote(name, safe='') + '/desktopRoutes:add', route_ids)
for name in sorted((role_names & service) - {'root'}):
    api('roles/' + urllib.parse.quote(name, safe='') + '/desktopRoutes:remove', route_ids)

root_routes = api('desktopRoutes:list?paginate=false&sort=sort&filter=' + urllib.parse.quote('{"parentId":null}'))
tail = [route for route in root_routes if route['schemaUid'] in {'mailpage01', 'msgspage01'}]
other = [route for route in root_routes if route not in tail and route['schemaUid'] != PAGE]
order = other + [{'id': by_schema[PAGE]}] + tail
for index, route in enumerate(order, 1):
    if route.get('sort') != index:
        api('desktopRoutes:update?filterByTk=' + str(route['id']), {'sort': index})

sql = f'''
BEGIN;
INSERT INTO "flowModels"(uid,name,options) VALUES
 ('{GRID}','{GRID}',{sql_json(grid)}), ('{BLOCK}','{BLOCK}',{sql_json(block)}) ON CONFLICT DO NOTHING;
INSERT INTO "flowModelTreePath"(ancestor,descendant,depth,async,type,sort) VALUES
 ('{GRID}','{GRID}',0,false,'grid',null), ('{TAB}','{GRID}',1,false,null,null),
 ('{BLOCK}','{BLOCK}',0,false,'items',null), ('{GRID}','{BLOCK}',1,false,null,1),
 ('{TAB}','{BLOCK}',2,false,null,1) ON CONFLICT DO NOTHING;
COMMIT;
'''
subprocess.run(['sudo', '-n', 'docker', 'exec', '-i', os.environ.get('NB_PG_CONTAINER', 'nocobase-postgres-1'),
                'psql', '-U', 'nocobase', '-d', 'nocobase', '-v', 'ON_ERROR_STOP=1'], input=sql.encode(), check=True)
print('Маршрут и блок совещаний готовы')
