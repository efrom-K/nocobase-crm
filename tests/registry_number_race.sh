#!/bin/sh
# Only the dedicated CI DB established by registry_number_guard.sql.
set -eu
[ "${PGDATABASE:-}" = crm_registry_number_fixture ] || exit 2
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
# An advisory lock is used solely as a test barrier: wait for A to insert before B starts.
psql -X -v ON_ERROR_STOP=1 >"$out/a" 2>&1 <<'SQL' &
BEGIN;
INSERT INTO draft_contracts VALUES(380001,'PARALLEL-01',6);
SELECT pg_advisory_xact_lock(81116911);
SELECT pg_sleep(2);
COMMIT;
SQL
a=$!
i=0
while [ "$(psql -XAtqc "SELECT EXISTS(SELECT FROM pg_locks WHERE locktype='advisory' AND objid=81116911 AND granted)")" != t ]; do
  i=$((i+1)); [ "$i" -lt 100 ] || exit 1; sleep 0.02
done
if psql -X -v ON_ERROR_STOP=1 -c "INSERT INTO completed_contracts VALUES(380002,' parallel-01 ',99)" >"$out/b" 2>&1; then exit 1; fi
wait "$a"
grep -q KN_CONTRACT_NUMBER_EXISTS "$out/b"
[ "$(psql -XAtqc "SELECT usages FROM kn_registry_number_occupancy WHERE key='parallel-01'")" = 1 ]
echo 'Concurrent cross-stage/cross-object writers: one committed, one rejected.'
