"""Emit an atomic migration, including real block code (no live connections or writes here).
Pipe stdout to psql -X -v ON_ERROR_STOP=1 against the explicitly selected deployment.
"""
from pathlib import Path
import base64

ROOT = Path(__file__).resolve().parents[1]
def script():
    shared = (ROOT / 'src/_crm-paperwork.js').read_text()
    sql = (ROOT / 'db/migrations/047_records_office.sql').read_text()
    for name in ('journal', 'outgoing'):
        code = (ROOT / ('src/paperwork-' + name + '.js')).read_text().replace(
            '// @include src/_crm-paperwork.js', shared.rstrip('\n'))
        b64 = base64.b64encode(code.encode()).decode('ascii')
        sql = sql.replace(":'" + name + "_js'", "convert_from(decode('" + b64 + "','base64'),'UTF8')")
    return 'BEGIN;\n' + sql + '\nCOMMIT;\n'

if __name__ == '__main__':
    print(script())
