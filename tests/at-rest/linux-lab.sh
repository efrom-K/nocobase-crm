#!/usr/bin/env bash
# No arguments, device inputs or site config. Never run on an office server.
set -euo pipefail
[[ $# == 0 && "$(id -u)" == 0 && "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || { echo "Disposable GitHub-hosted CI only"; exit 2; }
umask 077
here=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
secrets=$(mktemp -d /dev/shm/crm-luks-ci.XXXXXXXX)
img="$work/new-volume.img"; vol="$work/mount"; tag="crm-luks-ci-$$"
opened=0; mounted=0; container=0; nested=0
cleanup() {
  set +e
  if (( container )); then docker rm -f "$tag" >/dev/null; fi
  if (( nested )); then umount "$vol/storage/uploads/sub"; fi
  if (( mounted )); then umount "$vol"; fi
  if (( opened )); then cryptsetup close "$tag"; fi
  # Only remove files below the original temporary directories, never a mounted filesystem.
  if ! mountpoint -q "$vol"; then rm -rf --one-file-system "$work"; fi
  rm -rf --one-file-system "$secrets"
}
trap cleanup EXIT
mkdir "$vol"
# cryptsetup supports regular files and allocates its own loop device. There
# is no external disk-selection option or production key in this test.
truncate -s 384M "$img"
head -c 64 /dev/urandom > "$secrets/normal"
head -c 64 /dev/urandom > "$secrets/recovery"
head -c 64 /dev/urandom > "$secrets/wrong"
cryptsetup luksFormat --type luks2 --batch-mode --key-file "$secrets/normal" "$img"
cryptsetup luksAddKey --key-file "$secrets/normal" "$img" "$secrets/recovery"
cryptsetup luksUUID "$img" > "$work/uuid"
cryptsetup open --key-file "$secrets/normal" "$img" "$tag"; opened=1
mkfs.ext4 -q "/dev/mapper/$tag"
mount "/dev/mapper/$tag" "$vol"; mounted=1
mkdir -p "$vol/pgdata" "$vol/storage/uploads" "$vol/backup"
runpg() {
 docker run -d --name "$tag" --network none --tmpfs /tmp --tmpfs /var/run/postgresql --mount "type=bind,src=$vol/pgdata,dst=/var/lib/postgresql/data" \
   -e POSTGRES_HOST_AUTH_METHOD=trust postgres:14-alpine >/dev/null
 container=1
 for _ in {1..100}; do if docker exec "$tag" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q -U postgres'; then return 0; fi; sleep 1; done; return 1
}
stop() { docker stop -t 45 "$tag" >/dev/null; docker rm "$tag" >/dev/null; container=0; }
guard() { python3 "$here/deploy/at-rest/verify.py" --uuid-file "$work/uuid" --mount "$vol" --pgdata "$vol/pgdata" --storage "$vol/storage" --backup "$vol/backup"; }
runpg
guard
node "$here/tests/at-rest/messenger-fixture.cjs" send "$tag" "$vol/storage/uploads" postgres
docker exec "$tag" pg_dump -U postgres -d postgres --table=chat_messages > "$vol/backup/db.sql"
tar -cf "$vol/backup/uploads.tar" -C "$vol/storage" uploads
# Refuse an ordinary directory injected underneath an otherwise correct mount.
mkdir "$work/outside" "$vol/storage/uploads/sub"
mount --bind "$work/outside" "$vol/storage/uploads/sub"; nested=1
set +e; guard; rejection=$?; set -e
umount "$vol/storage/uploads/sub"; nested=0; (( rejection != 0 ))
stop
sync; umount "$vol"; mounted=0
cryptsetup close "$tag"; opened=0
if guard; then echo 'guard accepted missing mount'; exit 1; fi
if cryptsetup open --test-passphrase --key-file "$secrets/wrong" "$img" 2>/dev/null; then echo 'wrong key accepted'; exit 1; fi
# Sanity check, not a cryptographic proof. Raw disk is never printed.
if LC_ALL=C grep -aFq -e 'ci-only.synthetic-attachment.89131' -e 'ci-only.синтетическое-сообщение.89131' "$img"; then echo 'plaintext test marker on locked media'; exit 1; fi
cryptsetup open --key-file "$secrets/recovery" "$img" "$tag"; opened=1
mount "/dev/mapper/$tag" "$vol"; mounted=1
guard; runpg
node "$here/tests/at-rest/messenger-fixture.cjs" verify "$tag" "$vol/storage/uploads" postgres
docker exec "$tag" createdb -U postgres restored
docker exec -i "$tag" psql -v ON_ERROR_STOP=1 -U postgres -d restored < "$vol/backup/db.sql" >/dev/null
mkdir "$vol/restore"; tar -xf "$vol/backup/uploads.tar" -C "$vol/restore"
node "$here/tests/at-rest/messenger-fixture.cjs" verify "$tag" "$vol/restore/uploads" restored
echo 'PASS: locked volume refused, recovery key independently reopened volume, PostgreSQL and attachment restore verified.'
