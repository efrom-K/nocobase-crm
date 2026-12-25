#!/bin/sh
# Publish code only. Private forms and keys never belong in the package.
set -eu
[ "$#" -eq 1 ] || { echo "usage: $0 existing-output-directory" >&2; exit 2; }
src=$(CDPATH= cd -- "$(dirname "$0")/../plugins/aho-poa" && pwd)
out=$(CDPATH= cd -- "$1" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
# mktemp creates a private parent; npm records physical file mode into the tarball.
umask 022
mkdir -p "$tmp/dist/client"
for f in package.json package-lock.json catalog.js direct.js domain.js server.js service.js word.js letterhead.js unified.js unified-service.js synthetic-layout.json up.sql signature-up.sql rollback.sql; do
 install -m 0644 "$src/$f" "$tmp/$f"
done
install -m 0644 "$src/dist/client/index.js" "$tmp/dist/client/index.js"
(cd "$tmp" && npm ci --ignore-scripts --no-audit --no-fund >&2 && npm pack --ignore-scripts --silent --pack-destination "$out")
python3 - "$out" "$src/package.json" <<'PYTHON'
import json,pathlib,sys,tarfile
p=json.loads(pathlib.Path(sys.argv[2]).read_text())
f=pathlib.Path(sys.argv[1])/(p['name'].removeprefix('@').replace('/','-')+'-'+p['version']+'.tgz')
with tarfile.open(f) as t:
 m=t.getmember('package/dist/client/index.js')
 if not m.isfile() or not (m.mode & 4): raise SystemExit('REJECT: AMD entry must be world-readable by the web worker')
print('PASS: public AMD entry is readable by the web worker')
PYTHON
