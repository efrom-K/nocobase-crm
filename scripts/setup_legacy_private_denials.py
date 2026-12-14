#!/usr/bin/env python3
"""Apply migration 039 after a verified backup and refresh role ACL caches."""
import argparse
from pathlib import Path

from setup_object_directory import api, sql

ROLES = ('accounting_dept', 'crm_readonly', 'crm_test', 'hr', 'legal_dept',
         'member', 'n_safina_clerk', 'rental_dept')


def apply():
    for role in ROLES:
        api(f'roles/{role}/resources:list?paginate=false')

    migration = Path(__file__).resolve().parents[1] / 'db/migrations/039_close_legacy_private_collections.sql'
    sql('BEGIN;\n' + migration.read_text() + '\nCOMMIT;')

    for role in ROLES:
        path = f'roles/{role}/resources'
        resources = api(f'{path}:list?paginate=false&appends=actions')
        expected = {'crm_aho_files'}
        if role == 'crm_readonly':
            expected.update(('crm_hr_private', 'crm_hr_files', 'crm_candidates'))
        overrides = [r for r in resources if r['name'] in expected]
        if len(overrides) != len(expected) or any(
            not r['usingActionsConfig'] or r['actions'] for r in overrides
        ):
            raise RuntimeError(f'{role}: unexpected private collection ACL')
        for resource in overrides:
            api(f'{path}:update?filterByTk={resource["id"]}', {
                'usingActionsConfig': True, 'actions': [],
            })
        print(f'{role}: {len(overrides)} private collection denials refreshed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    apply()
