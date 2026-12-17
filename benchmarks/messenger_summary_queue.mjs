/* Compare exact Messenger summary transport/queue against the selected Git revision. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';
const base = process.argv[2] || 'HEAD^';
const flush = () => new Promise(resolve => setImmediate(resolve));

async function simulate(src) {
  function range(a, b) {
    const start = src.indexOf(a);
    const end = src.indexOf(b, start);
    assert(start >= 0 && end > start);
    return src.slice(start, end);
  }
  const waits = [];
  let active = 0, peak = 0, returned = 0;
  const reload = vm.runInNewContext(
    range('let msgrSummary;', 'async function loadMyConversations(') +
    range('let msgrListTail', 'async function refreshLoop(') +
    'function loadMyConversations() { return messengerRequest("read", {}); }\nreloadMyConversations',
    {
      ctx: { api: { auth: { role: 'fixture' } } }, location: { port: '' },
      authToken: () => 'synthetic', msgrScope: () => 'synthetic-scope',
      fetch(url) {
        assert.equal(url, '/rqsvc/messenger/read');
        peak = Math.max(peak, ++active);
        const snapshot = waits.length ? 'after' : 'before';
        return new Promise(resolve => waits.push(() => {
          active--;
          resolve({ ok: true, json: async () => ({ summaryCursor: snapshot }) });
        }));
      },
    },
  );
  const first = reload();
  await flush(); // background request is already in flight
  const after = Promise.all(Array.from({ length: 6 }, () => reload()));
  after.then(() => { returned = 6; });
  waits[0]();
  assert.equal((await first).summaryCursor, 'before');
  for (let i = 1; i < 8 && returned !== 6; i++) {
    await flush();
    if (waits[i]) waits[i]();
  }
  assert.equal((await after).every(x => x.summaryCursor === 'after'), true);
  return { summary_reads: waits.length, max_in_flight: peak, fresh_callers: returned };
}

console.log(JSON.stringify({
  baseline: await simulate(execFileSync('git', ['show', base + ':src/messenger.js'], { encoding: 'utf8' })),
  candidate: await simulate(fs.readFileSync(new URL('../src/messenger.js', import.meta.url), 'utf8')),
}));
