'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { gunzipSync } = require('node:zlib');
const { DatabaseSync } = require('node:sqlite');

test('online backup preserves committed WAL, scans, failed/absent state and unrelated backups', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'paperwork-backup-fixture-'));
  let source;
  try {
    const file = path.join(work, 'paperwork.sqlite');
    const bin = path.join(work, 'bin'), daily = path.join(work, 'daily');
    fs.mkdirSync(bin); fs.mkdirSync(daily);
    // The deployed script's only Docker invocation is simulated with a local node process.
    // No calls to real sudo, Docker, the user's SQLite or a live server.
    fs.writeFileSync(path.join(bin, 'sudo'), `#!/bin/bash
[[ "$1" == -n && "$2" == docker && "$3" == exec && "$4" == -i && "$5" == nb_requests-requests-1 && "$6" == node && "$7" == - ]] || exit 99
shift 6
exec node "$@"
`, { mode: 0o700 });
    const env = {...process.env, PATH:bin+path.delimiter+process.env.PATH, PAPERWORK_DB:file};
    const run = (stamp, extra={}) => spawnSync('bash', ['scripts/backup_paperwork.sh', daily, stamp], { env:{...env,...extra}, encoding:'utf8' });
    const gz = 'paperwork_2026-12-28_1300.sqlite.gz', latest = path.join(daily, 'paperwork_latest.sqlite.gz');
    const stale = path.join(daily, 'paperwork_2026-11-01_1300.sqlite.gz');
    const other = path.join(daily, 'knowledge_2026-11-01_1300.sqlite.gz');
    for (const p of [stale,other]) {
      fs.writeFileSync(p,'fixture');
      const old = new Date(Date.now()-40*24*60*60*1000);fs.utimesSync(p,old,old);
    }
    const absent=run('2026-12-28_1200');assert.equal(absent.status,0,absent.stderr);
    assert.match(absent.stdout,/not initialized/);assert(fs.existsSync(stale));
    source = new DatabaseSync(file);
    source.exec('PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE paperwork(id INTEGER PRIMARY KEY,scan BLOB,scan_name TEXT,version INTEGER);');
    const bytes=Buffer.from('%PDF-1.6 synthetic test scan');
    source.prepare('INSERT INTO paperwork(scan,scan_name,version) VALUES(?,?,1)').run(bytes,'fixture.pdf');
    assert(fs.statSync(file+'-wal').size>0);
    source.exec('BEGIN IMMEDIATE');
    source.prepare('INSERT INTO paperwork(scan,scan_name,version) VALUES(?,?,1)').run(Buffer.from('not committed'),'pending.pdf');
    const result=run('2026-12-28_1300');assert.equal(result.status,0,result.stderr);
    assert.match(result.stdout,/paperwork: ok/);assert.equal(fs.readlinkSync(latest),gz);
    assert.equal(fs.statSync(latest).mode & 0o777,0o600);
    assert(!fs.existsSync(stale));assert(fs.existsSync(other));
    const saved=fs.readFileSync(latest);
    const restored=path.join(work,'restored.sqlite');fs.writeFileSync(restored,gunzipSync(saved));
    const reopened=new DatabaseSync(restored,{readOnly:true});
    try {
      assert.equal(reopened.prepare('SELECT count(*) AS total FROM paperwork').get().total,1);
      const row=reopened.prepare('SELECT scan, scan_name FROM paperwork').get();
      assert.equal(row.scan_name,'fixture.pdf');assert.deepEqual(Buffer.from(row.scan),bytes);
      assert.equal(reopened.prepare('PRAGMA quick_check').get().quick_check,'ok');
    } finally {reopened.close();}
    source.exec('ROLLBACK');
    const bad=path.join(work,'bad.sqlite');fs.writeFileSync(bad,'not a database');
    const failed=run('2026-12-28_1400',{PAPERWORK_DB:bad});assert.notEqual(failed.status,0);
    assert.equal(fs.readlinkSync(latest),gz);assert.deepEqual(fs.readFileSync(latest),saved);
    assert.deepEqual(fs.readdirSync(daily).sort(),[path.basename(other),gz,path.basename(latest)].sort());
    // If initialization subsequently disappears, keep the last valid snapshot and skip rotation.
    assert.equal(run('2026-12-28_1400',{PAPERWORK_DB:path.join(work,'missing.sqlite')}).status,0);
    assert.equal(fs.readlinkSync(latest),gz);
  } finally {source?.close();fs.rmSync(work,{force:true,recursive:true});}
});
