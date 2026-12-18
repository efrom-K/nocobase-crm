#!/usr/bin/env python3
"""Build a read-only debtam index from an official ZIP. No per-INN network access."""
import argparse
import datetime as dt
from decimal import Decimal
import fcntl
import hashlib
import os
from pathlib import Path
import re
import sqlite3
import tempfile
import zipfile
from xml.parsers import expat

ARCHIVE = re.compile(r'https://(?:file|data)\.nalog\.ru/opendata/7707329152-debtam/data-(\d{8})-structure-20181201\.zip')
MONEY = re.compile(r'\d{1,19}(?:\.\d{1,2})?')


def day(value):
    return dt.datetime.strptime(value, '%d.%m.%Y').date().isoformat()


def parse_member(stream, db, dates):
    stack, row, count, actual = [], {}, None, 0
    parser = expat.ParserCreate()

    def start(name, attrs):
        nonlocal row, count
        stack.append(name)
        if len(stack) > 12:
            raise ValueError('Unexpected XML depth')
        if len(stack) == 1:
            if name != 'Файл' or attrs.get('ТипИнф') != 'ОТКРДАННЫЕ6':
                raise ValueError('Not the FNS debtam format')
            count = int(attrs['КолДок'])
        elif stack == ['Файл', 'Документ']:
            row = dict(asof=day(attrs['ДатаСост']), total=Decimal('0'), lines=0)
        elif stack == ['Файл', 'Документ', 'СведНП']:
            if not re.fullmatch(r'\d{10}', attrs['ИННЮЛ']) or 'inn' in row:
                raise ValueError('Unexpected organization identifier')
            row['inn'] = attrs['ИННЮЛ']
        elif stack == ['Файл', 'Документ', 'СведНедоим']:
            raw = attrs['ОбщСумНедоим']
            if not MONEY.fullmatch(raw):
                raise ValueError('Unexpected monetary amount')
            row['total'] += Decimal(raw)
            row['lines'] += 1

    def end(name):
        nonlocal actual
        if stack == ['Файл', 'Документ']:
            if not row.get('inn') or not row['lines']:
                raise ValueError('Incomplete document')
            db.execute('INSERT INTO debts VALUES(?,?,?)',
                       (row['inn'], row['asof'], format(row['total'], '.2f')))
            dates.add(row['asof'])
            actual += 1
        stack.pop()

    def reject_doctype(*_):
        raise ValueError('DTD not accepted')

    parser.StartElementHandler, parser.EndElementHandler = start, end
    parser.StartDoctypeDeclHandler = reject_doctype
    for block in iter(lambda: stream.read(1024 * 256), b''):
        parser.Parse(block)
    parser.Parse(b'', True)
    if count != actual:
        raise ValueError('Document count does not match XML header')
    return actual


def build(archive, output, source):
    match = ARCHIVE.fullmatch(source)
    if not match:
        raise ValueError('Specify exact HTTPS archive URL from the official debtam passport')
    published = dt.datetime.strptime(match[1], '%Y%m%d').date().isoformat()
    dest = Path(output)
    checksum = hashlib.sha256()
    with open(archive, 'rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            checksum.update(chunk)
    with open(str(dest) + '.lock', 'a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fd, tmp = tempfile.mkstemp(dir=dest.parent, prefix='.debtam-', suffix='.sqlite')
        os.close(fd)
        try:
            db = sqlite3.connect(tmp)
            try:
                db.execute('CREATE TABLE debts(inn TEXT PRIMARY KEY, as_of TEXT NOT NULL, rub TEXT NOT NULL) WITHOUT ROWID')
                db.execute('CREATE TABLE meta(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID')
                dates, rows = set(), 0
                with zipfile.ZipFile(archive) as z:
                    members = [x for x in z.infolist() if not x.is_dir()]
                    if not members or len(members) > 25000 or sum(x.file_size for x in members) > 32 * 1024**3:
                        raise ValueError('Unexpected archive size')
                    for member in members:
                        if not member.filename.lower().endswith('.xml') or member.file_size > 512 * 1024**2:
                            raise ValueError('Unexpected archive entry')
                        with z.open(member) as f:
                            rows += parse_member(f, db, dates)
                if not rows or len(dates) != 1:
                    raise ValueError('Expected a nonempty snapshot with one as-of date')
                asof = dates.pop()
                if asof > published or published > dt.date.today().isoformat():
                    raise ValueError('Invalid snapshot date')
                meta = {'dataset': '7707329152-debtam', 'source': source, 'published': published,
                        'as_of': asof, 'sha256': checksum.hexdigest(), 'rows': str(rows),
                        'imported_at': dt.datetime.now(dt.timezone.utc).isoformat()}
                db.executemany('INSERT INTO meta VALUES(?,?)', meta.items())
                db.commit()
            finally:
                db.close()
            # Do not silently downgrade an existing report.
            if dest.exists():
                old = sqlite3.connect(dest.resolve().as_uri() + '?mode=ro', uri=True)
                try:
                    prev = dict(old.execute('SELECT k,v FROM meta'))
                    if asof < prev['as_of'] or published < prev['published']:
                        raise ValueError('Refusing to replace a newer snapshot')
                    if prev.get('sha256') == meta['sha256']:
                        return rows
                finally:
                    old.close()
            os.chmod(tmp, 0o644)  # public FNS totals only; directory is operator-owned
            os.replace(tmp, dest)
            return rows
        finally:
            Path(tmp).unlink(missing_ok=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archive', help='Complete ZIP from the FNS dataset passport')
    p.add_argument('output', help='Directory must already exist; do not bind-mount just the file')
    p.add_argument('--source', required=True, help='Exact archive URL from the passport')
    args = p.parse_args()
    print('Indexed organizations:', build(args.archive, args.output, args.source))
