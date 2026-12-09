#!/usr/bin/env python3
"""Read existing production payment routes and transactionally refresh CRM accountant object scope."""
import json
import subprocess
import sys

REMOTE = sys.argv[1] if len(sys.argv) > 1 else 'svc'
DB = 'sudo -n docker exec -i nocobase-postgres-1 psql -X -At -v ON_ERROR_STOP=1 -U nocobase -d nocobase'
PAYMENTS = """
const { DatabaseSync } = require('node:sqlite');
const db = new DatabaseSync(process.env.PAYMENTS_DB || '/app/knowledge/payments.sqlite', { readOnly: true });
console.log(JSON.stringify(db.prepare('SELECT id, route FROM payment_routes').all()));
"""
ALIASES = {
    'Волковское': 'Волковское, 36',
    'Матросская Т.': 'Матросская Тишина',
    'Хлебозавдская': 'Хлебозаводская',
    'Технопарк': 'Технопарк Митрополье',
    'Офис': None,
}


def sql(statement):
    return subprocess.check_output(['ssh', REMOTE, DB], input=statement, text=True)


raw = subprocess.check_output(
    ['ssh', REMOTE, 'sudo -n docker exec -i nb_requests-requests-1 node -'],
    input=PAYMENTS, text=True,
)
objects = json.loads(sql("SELECT json_object_agg(name, id) FROM contract_objects;"))
routes = json.loads(raw)
assert objects and routes, 'Empty catalog or payment routes'
values = []
for item in routes:
    route = json.loads(item['route'])
    user = route['accountant']
    name = ALIASES.get(route['name'], route['name'])
    object_id = objects[name] if name is not None else None
    if type(user) is not int or user <= 0 or type(item['id']) is not int or item['id'] <= 0:
        raise ValueError(f'Invalid assignment for payment route {item["id"]}')
    values.append(f'({item["id"]},{user},{object_id if object_id is not None else "NULL"})')

result = sql(
    'BEGIN; LOCK TABLE crm_accountant_objects IN SHARE ROW EXCLUSIVE MODE; '
    'DELETE FROM crm_accountant_objects; '
    'INSERT INTO crm_accountant_objects(payment_route_id,user_id,object_id) VALUES '
    + ','.join(values) + '; COMMIT;'
)
print(result.strip())
