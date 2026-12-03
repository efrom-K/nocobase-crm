#!/usr/bin/env python3
"""Add the manual contract status to the existing NocoBase select field."""
import json
import os
import urllib.parse
import urllib.request


def main():
    root = os.environ['NB_URL'].rstrip('/') + '/api/'
    headers = {'Authorization': 'Bearer ' + os.environ['NB_TOKEN'], 'X-Role': 'root',
               'Content-Type': 'application/json'}
    endpoint = 'collections/rental_contracts/fields'
    option = {'value': '2_changes', 'label': 'Изменения', 'color': 'blue'}

    def call(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        with urllib.request.urlopen(urllib.request.Request(root + path, data, headers), timeout=15) as result:
            return json.load(result)['data']

    def schema():
        query = urllib.parse.urlencode({'filter': json.dumps({'name': 'contract_status'})})
        rows = call(endpoint + ':list?' + query)
        if len(rows) != 1 or rows[0]['uiSchema'].get('x-component') != 'Select':
            raise SystemExit('Ожидалось одно поле выбора статуса договора')
        return rows[0]['uiSchema']

    ui = schema()
    matches = [item for item in ui['enum'] if item['value'] == option['value']]
    if not matches:
        call(endpoint + ':update?filterByTk=contract_status', {'uiSchema': {**ui, 'enum': [*ui['enum'], option]}})
    if [item for item in schema()['enum'] if item['value'] == option['value']] != [option]:
        raise SystemExit('Не удалось подтвердить вариант «Изменения»')
    print('Статус «Изменения» доступен в поле договора')


if __name__ == '__main__':
    main()
