"""Generate a guarded idempotent update for ONLY the two records-office JS blocks.

Use after ordinary auto-deploy finishes, if a block is not automatically reconciled:
  python3 scripts/paperwork_block_update.py --from-ref <known-deployed-commit> |
    psql -X -v ON_ERROR_STOP=1

Does not connect to a database. Refuses unknown prior content; normal deploy/blocks.json
remains the recurring source of truth. No route, role, ACL, or records are modified.
"""
import argparse
import base64
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BLOCKS = {'paperjrnblk1': 'src/paperwork-journal.js', 'paperoutblk1': 'src/paperwork-outgoing.js'}
INCLUDE = re.compile(r'^// @include (\S+)[ \t]*$', re.M)

def codes(ref=None):
    def read(rel):
        if ref is None:
            return (ROOT / rel).read_text(encoding='utf-8')
        return subprocess.check_output(['git', 'show', ref + ':' + rel], cwd=ROOT, text=True)
    mapping = json.loads(read('deploy/blocks.json'))
    if any(mapping.get(uid) != path for uid, path in BLOCKS.items()):
        raise ValueError('Both known paperwork block UIDs must be in deploy/blocks.json')
    return {uid: INCLUDE.sub(lambda m: read(m[1]).rstrip('\n'), read(path)).rstrip('\n') for uid, path in BLOCKS.items()}

def sql_text(text):
    encoded = base64.b64encode(text.encode()).decode('ascii')
    return "convert_from(decode('" + encoded + "','base64'),'UTF8')"

def update_sql(before, after):
    if set(before) != set(BLOCKS) or set(after) != set(BLOCKS):
        raise ValueError('Require exactly the two paperwork UIDs')
    rows = ',\n'.join("('%s',%s,%s)" % (uid, sql_text(before[uid]), sql_text(after[uid])) for uid in BLOCKS)
    return '''
BEGIN;
LOCK TABLE "flowModels" IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE paper_block_expected(uid text PRIMARY KEY, old_code text, new_code text) ON COMMIT DROP;
INSERT INTO paper_block_expected VALUES
''' + rows + ''';
DO $$
BEGIN
 IF EXISTS (
 SELECT FROM paper_block_expected p LEFT JOIN "flowModels" f ON f.uid=p.uid
 WHERE f.uid IS NULL OR f.options::jsonb->>'use' IS DISTINCT FROM 'JSBlockModel'
    OR f.options::jsonb#>>'{stepParams,jsSettings,runJs,code}' IS NULL
    OR rtrim(f.options::jsonb#>>'{stepParams,jsSettings,runJs,code}',E'\\n') NOT IN (p.old_code,p.new_code)
 ) THEN RAISE EXCEPTION 'Missing or unexpected records-office JS block; normal deploy/review required'; END IF;
END $$;
UPDATE "flowModels" f
SET options=jsonb_set(f.options::jsonb,'{stepParams,jsSettings,runJs,code}',to_jsonb(p.new_code),false)::json
FROM paper_block_expected p WHERE f.uid=p.uid
 AND rtrim(f.options::jsonb#>>'{stepParams,jsSettings,runJs,code}',E'\\n')<>p.new_code;
COMMIT;
'''

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--from-ref', required=True, help='Exact previously deployed commit/ref to verify')
    args = parser.parse_args()
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._/-]*', args.from_ref):
        parser.error('Invalid git ref')
    print(update_sql(codes(args.from_ref), codes()))
