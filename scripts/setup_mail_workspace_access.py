#!/usr/bin/env python3
"""Apply migration 038 after a verified backup and refresh role ACL caches."""

import argparse
from pathlib import Path

from setup_object_directory import api, sql

ROLES = ('company_director', 'document_clerk')


def apply():
    for role in ROLES:
        api(f'roles/{role}/resources:list?paginate=false')

    migration = Path(__file__).resolve().parents[1] / 'db/migrations/038_mail_users_workspace_access.sql'
    sql('BEGIN;\n' + migration.read_text() + '\nCOMMIT;')

    for role in ROLES:
        path = f'roles/{role}/resources'
        resources = api(f'{path}:list?paginate=false&appends=actions')
        resource = next(r for r in resources if r['name'] == 'crm_config')
        actions = [
            {key: value for key, value in action.items() if key in ('id', 'name', 'fields', 'scopeId')}
            for action in resource['actions']
        ]
        api(f'{path}:update?filterByTk={resource["id"]}', {
            'usingActionsConfig': resource['usingActionsConfig'],
            'actions': actions,
        })
        print(f'{role}: crm_config ACL refreshed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    apply()
