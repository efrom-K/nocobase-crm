'use strict';
// A single consistent snapshot, including committed WAL pages. Stdout is binary only.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { DatabaseSync } = require('node:sqlite');

async function main() {
  const source = process.env.PAPERWORK_DB || '/app/knowledge/paperwork.sqlite';
  if (process.argv.includes('--probe')) {
    try {
      if (!fs.statSync(source).isFile()) throw new Error('not a SQLite file');
      process.stdout.write('present');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      process.stdout.write('absent');
    }
    return;
  }
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'paperwork-backup-'));
  const dest = path.join(work, 'paperwork.sqlite');
  let db, check;
  try {
    db = new DatabaseSync(source, { readOnly: true });
    db.exec('PRAGMA busy_timeout=10000');
    db.prepare('VACUUM INTO ?').run(dest);
    db.close(); db = undefined;
    check = new DatabaseSync(dest, { readOnly: true });
    const results = check.prepare('PRAGMA quick_check').all();
    if (results.length !== 1 || Object.values(results[0])[0] !== 'ok') throw new Error('snapshot integrity check failed');
    const fields = new Set(check.prepare('PRAGMA table_info(paperwork)').all().map(row => row.name));
    if (!fields.has('id') || !fields.has('scan') || !fields.has('scan_name') || !fields.has('version')) throw new Error('unexpected paperwork schema');
    check.close(); check = undefined;
    await pipeline(fs.createReadStream(dest), process.stdout);
  } finally {
    try { check?.close(); } finally {
      try { db?.close(); } finally { fs.rmSync(work, { recursive: true, force: true }); }
    }
  }
}

main().catch(() => {
  // Avoid logging document contents, paths, or DB errors containing personal information.
  console.error('paperwork snapshot failed');
  process.exitCode = 1;
});
