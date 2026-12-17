const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');
const src = fs.readFileSync(require('node:path').join(__dirname, '../src/messenger.js'), 'utf8');
const range = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
  let token = 'fixture-token';
  const ctx = { api: { auth: { role: 'fixture-role' } } };
  const pending = [];
  const realReload = vm.runInNewContext(
    range('let msgrSummary;', 'async function loadMyConversations(') +
    range('let msgrListTail', 'async function refreshLoop(') +
    '\nfunction loadMyConversations() { return messengerRequest("read", {}); }\nreloadMyConversations',
    {
      ctx, authToken: () => token, msgrScope: () => JSON.stringify([token, ctx.api.auth.role]),
      location: { port: '' },
      fetch: (url, opts) => new Promise(resolve => pending.push({
        url, opts, role: ctx.api.auth.role, complete: (data, status = 200) =>
          resolve({ ok: status === 200, status, json: async () => data }),
      })),
    },
  );
  return { reload: realReload, pending, setRole: role => { ctx.api.auth.role = role; } };
}

test('overlapping post-mutation refreshes share only a waiting read', async () => {
  const { reload, pending } = fixture();
  const old = reload();
  await flush();
  assert.equal(pending.length, 1);
  const after = Array.from({ length: 6 }, () => reload());
  pending[0].complete({ summaryCursor: 'before' });
  assert.equal((await old).summaryCursor, 'before');
  await flush();
  assert.equal(pending.length, 2);
  assert.equal(pending[1].url, '/rqsvc/messenger/read');
  assert.equal(JSON.parse(pending[1].opts.body).summaryCursor, 'before');
  pending[1].complete({ summaryCursor: 'after' });
  assert.deepEqual((await Promise.all(after)).map(x => x.summaryCursor), Array(6).fill('after'));
  assert.equal(pending.length, 2);
  const later = reload();
  await flush();
  assert.equal(pending.length, 3);
  pending[2].complete({ summaryCursor: 'later' });
  assert.equal((await later).summaryCursor, 'later');
});

test('queued follower gets a fresh read if its shared attempt fails', async () => {
  const { reload, pending } = fixture();
  const leader = reload();
  const leaderRejected = assert.rejects(leader, /Не удалось/);
  const follower = reload();
  await flush();
  assert.equal(pending.length, 1);
  pending[0].complete({}, 503);
  await leaderRejected;
  await flush();
  assert.equal(pending.length, 2);
  pending[1].complete({ summaryCursor: 'retried' });
  assert.equal((await follower).summaryCursor, 'retried');
});

test('new role does not join waiting old role or use its cursor', async () => {
  const { reload, pending, setRole } = fixture();
  const old = reload();
  const oldRejected = assert.rejects(old, /Сеанс/);
  await flush();
  const obsolete = reload();
  setRole('new-role');
  const current = reload();
  pending[0].complete({ summaryCursor: 'old-cursor' });
  await oldRejected;
  assert.equal(await obsolete, undefined);
  await flush();
  assert.equal(pending.length, 2);
  assert.equal(pending[1].role, 'new-role');
  assert.equal(JSON.parse(pending[1].opts.body).summaryCursor, '');
  pending[1].complete({ summaryCursor: 'new-role-cursor' });
  assert.equal((await current).summaryCursor, 'new-role-cursor');
});
