#!/usr/bin/env python3
"""Apply migration 037 after a verified backup and refresh the role ACL cache."""

import argparse
from pathlib import Path

from setup_chief_accountant_access import WORKSPACE_READS, refresh_reads
from setup_object_directory import api, sql


def apply():
    resources_path = 'roles/object_accountant/resources'
    api(f'{resources_path}:list?paginate=false')
    migration = Path(__file__).resolve().parents[1] / 'db/migrations/037_object_accountant_workspace_access.sql'
    sql('BEGIN;\n' + migration.read_text() + '\nCOMMIT;')
    refresh_reads(resources_path, WORKSPACE_READS)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    apply()
