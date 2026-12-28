#!/usr/bin/env python3
"""Read-only, fail-closed storage gate for the documented Linux/ext4/LUKS2 layout.
No key handling, enumeration of uploads, Docker operations or dataset mutations.
"""
import argparse
import os
from pathlib import Path
import re
import sys
import uuid


class GateError(ValueError):
    pass


def mountpoints(lines):
    # /proc/self/mountinfo encodes tabs, spaces, newlines and backslashes as octal.
    def decode(text):
        return re.sub(r"\\([0-7]{3})", lambda match: chr(int(match.group(1), 8)), text)
    rows = []
    for line in lines:
        left, right = line.rstrip("\n").split(" - ", 1)
        fields = left.split()
        rows.append((Path(decode(fields[4])), fields[2], decode(fields[3]), right.split()[0]))
    return rows


def validate_mapper(expected, actual):
    token = uuid.UUID(expected)
    if str(token) != expected.lower():
        raise GateError("expected UUID must use canonical dashed form")
    if not actual.startswith("CRYPT-LUKS2-" + token.hex + "-"):
        raise GateError("storage is not the expected LUKS2 mapping")


def devname(path):
    value = path.stat().st_dev
    return f"{os.major(value)}:{os.minor(value)}"


def check(mount, covered, expected, rows, dm_uuid, device=devname):
    mount = Path(mount)
    if not mount.is_absolute() or mount.resolve(strict=True) != mount or not mount.is_dir():
        raise GateError("mount must be a real absolute directory")
    actual = device(mount)
    # Reject stacked mounts and ext4 bind mounts of a subdirectory presented as the volume.
    candidates = [(dev, root, fs) for path, dev, root, fs in rows if path == mount]
    if candidates != [(actual, "/", "ext4")]:
        raise GateError("expected a direct ext4 filesystem mount")
    validate_mapper(expected, dm_uuid(actual).strip())
    for name in covered:
        path = Path(name)
        if not path.is_absolute():
            raise GateError("coverage paths must be absolute")
        target = path.resolve(strict=True)
        if not target.is_dir() or device(target) != actual:
            raise GateError("required directory outside protected storage: " + str(path))
        # A separately mounted WAL, tablespace, upload child or dump directory must
        # not hide a different filesystem underneath a protected parent.
        if any((p == target or target in p.parents) and dev != actual for p, dev, _, _ in rows):
            raise GateError("unexpected nested filesystem: " + str(path))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--uuid-file", type=Path, required=True, help="public LUKS UUID, NOT a keyfile")
    parser.add_argument("--mount", type=Path, required=True)
    parser.add_argument("--pgdata", type=Path, required=True)
    parser.add_argument("--storage", type=Path, required=True)
    parser.add_argument("--backup", type=Path, required=True)
    parser.add_argument("--cover", type=Path, action="append", default=[], help="additional real backup/temp paths")
    args = parser.parse_args()
    protected = [args.pgdata, args.pgdata / "pg_wal", args.pgdata / "base",
                 args.pgdata / "pg_tblspc", args.storage, args.storage / "uploads", args.backup, *args.cover]
    # PostgreSQL places sort spill below base or pg_tblspc. Detect external targets,
    # even when the visible link lives on the correct mount.
    protected.extend((args.pgdata / "pg_tblspc").iterdir())
    # No symlink inside an uploads tree is assumed safe. Scanning every user
    # file on each boot is deliberately not the job of this guard (see runbook).
    check(args.mount, protected, args.uuid_file.read_text().strip(),
          mountpoints(Path("/proc/self/mountinfo").read_text().splitlines()),
          lambda dev: Path("/sys/dev/block", dev, "dm/uuid").read_text())
    print("OK: required storage, PG WAL/tablespaces, uploads and local backup directories on expected LUKS2 device")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError) as err:
        print("Storage gate refused: " + str(err), file=sys.stderr)
        sys.exit(1)
