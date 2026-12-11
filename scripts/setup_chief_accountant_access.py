#!/usr/bin/env python3
"""Apply migration 036 after a verified backup and refresh the role ACL cache."""

import argparse
from pathlib import Path

from setup_object_directory import api, sql

ROLE = 'chief_accountant'
WORKSPACE_READS = {'users', 'chat_conversation_members', 'crm_config', 'crm_vacations'}


def refresh_reads(resources_path, collections):
    resources = api(f'{resources_path}:list?paginate=false&appends=actions')
    resources_by_name = {r['name']: r for r in resources}
    for collection in sorted(collections):
        resource = resources_by_name[collection]
        actions = [
            {key: value for key, value in action.items() if key in ('id', 'name', 'fields', 'scopeId')}
            for action in resource['actions']
        ]
        api(f'{resources_path}:update?filterByTk={resource["id"]}', {
            'usingActionsConfig': resource['usingActionsConfig'],
            'actions': actions,
        })
        print(f'{collection}: ACL refreshed')


def apply():
    resources_path = f'roles/{ROLE}/resources'
    migration = Path(__file__).resolve().parents[1] / 'db/migrations/036_chief_accountant_read_access.sql'
    api(f'{resources_path}:list?paginate=false')
    sql('BEGIN;\n' + migration.read_text() + '\nCOMMIT;')
    refresh_reads(resources_path, WORKSPACE_READS | {'contract_chat_messages'})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    apply()
