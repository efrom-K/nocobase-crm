#!/bin/sh
# Build the user-access plugin including NocoBase's mandatory AMD entrypoint.
set -eu
[ "$#" -eq 1 ] || { echo "usage: $0 existing-output-directory" >&2; exit 2; }
src=$(CDPATH= cd -- "$(dirname "$0")/../plugins/user-access" && pwd)
out=$(CDPATH= cd -- "$1" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
umask 022
mkdir -p "$tmp/dist/client"
for f in package.json server.js guard.js director-operations.js registry-numbers.js client.js; do install -m 0644 "$src/$f" "$tmp/$f"; done
cmp "$src/client.js" "$src/dist/client/index.js"
install -m 0644 "$src/dist/client/index.js" "$tmp/dist/client/index.js"
(cd "$tmp" && npm pack --ignore-scripts --silent --pack-destination "$out")
python3 - "$out" "$src/package.json" "$src/client.js" <<'PY'
import json,pathlib,sys,tarfile
p=json.loads(pathlib.Path(sys.argv[2]).read_text())
f=pathlib.Path(sys.argv[1])/(p['name'].removeprefix('@').replace('/','-')+'-'+p['version']+'.tgz')
with tarfile.open(f) as t:
    for name in p['files']:
        if not t.getmember('package/'+name).isfile(): raise SystemExit('REJECT: missing required package file '+name)
    m=t.getmember('package/dist/client/index.js')
    if not m.isfile() or not (m.mode & 4): raise SystemExit('REJECT: AMD entry must be world-readable')
    if t.extractfile(m).read()!=pathlib.Path(sys.argv[3]).read_bytes(): raise SystemExit('REJECT: wrong AMD entry')
print('PASS: user-access AMD entry is present, readable and matches source')
PY
