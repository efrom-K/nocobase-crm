#!/usr/bin/env python3
"""Apply migration 040 after a verified backup and refresh the role ACL."""
import argparse
from pathlib import Path

from setup_object_directory import api, sql

CONTRACTS = {'rental_contracts', 'forming_contracts', 'draft_contracts', 'completed_contracts'}


def apply():
    path = 'roles/crm_test/resources'
    api(f'{path}:list?paginate=false')
    migration = Path(__file__).resolve().parents[1] / 'db/migrations/040_scope_legacy_staff_contracts.sql'
    sql('BEGIN;\n' + migration.read_text() + '\nCOMMIT;')

    resources = api(f'{path}:list?paginate=false&appends=actions')
    overrides = [entry for entry in resources if entry['name'] in CONTRACTS]
    if len(overrides) != len(CONTRACTS):
        raise RuntimeError('Unexpected CRM staff contract ACL')
    for resource in overrides:
        actions = [
            {key: value for key, value in action.items() if key in ('id', 'name', 'fields', 'scopeId')}
            for action in resource['actions']
        ]
        api(f'{path}:update?filterByTk={resource["id"]}', {
            'usingActionsConfig': True, 'actions': actions,
        })
        print(f'{resource["name"]}: contract ACL refreshed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    apply()
