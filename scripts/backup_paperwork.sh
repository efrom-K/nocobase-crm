#!/bin/bash
# Called after the existing CRM backups and encryption have completed.
# Arguments: existing private backup directory, timestamp YYYY-MM-DD_HHMM.
# An uninitialized paperwork database is normal; inability to reach the container is NOT.
set -euo pipefail
umask 077
D=${1:?missing backup directory}
T=${2:?missing timestamp}
[[ "$T" =~ ^20[0-9]{2}-[0-9]{2}-[0-9]{2}_[0-9]{4}$ ]] || exit 2
SNAP="$(dirname "$0")/paperwork_snapshot.js"
run_snapshot() { sudo -n docker exec -i nb_requests-requests-1 node - "$@" < "$SNAP"; }
probe="$(run_snapshot --probe)"
case "$probe" in
  absent) printf '%s paperwork: not initialized (previous backups retained)\n' "$(date '+%F %T')"; exit 0 ;;
  present) ;;
  *) exit 1 ;;
esac
tmp="$(mktemp -d "$D/.paperwork-backup.XXXXXXXX")"
trap 'rm -f -- "$tmp/archive.gz" "$tmp/latest"; rmdir -- "$tmp"' EXIT
# The source is not copied raw: the SQLite online snapshot includes committed WAL data.
run_snapshot | gzip > "$tmp/archive.gz"
gzip -t "$tmp/archive.gz"
[[ -s "$tmp/archive.gz" ]]
name="paperwork_$T.sqlite.gz"
mv -f "$tmp/archive.gz" "$D/$name"
ln -s "$name" "$tmp/latest"
mv -f "$tmp/latest" "$D/paperwork_latest.sqlite.gz"
# Never rotate the last successfully completed backup, even if it is older than 30 days.
find "$D" -maxdepth 1 -type f -name 'paperwork_20??-??-??_????.sqlite.gz' ! -name "$name" -mtime +30 -delete
printf '%s paperwork: ok (%s)\n' "$(date '+%F %T')" "$(du -h "$D/$name" | cut -f1)"
