'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../mail-service/server.js'), 'utf8');
function section(start, end) {
  const a = source.indexOf(start), b = source.indexOf(end, a + 1);
  assert.ok(a >= 0 && b > a, start);
  return source.slice(a, b);
}
const current = { userId: 7, name: 'Owner', email: 'primary@example.com' };
const owned = { email: 'owned@example.com' }, unowned = { email: 'other@example.com' };

test('startup metadata selects only mailboxes on the authenticated caller’s list', () => {
  const queried = [], updates = [];
  const ctx = vm.createContext({
    ApiError: class extends Error { constructor(status, code) { super(code); this.status = status; } },
    loadAccounts: () => ({ 7: [owned], 8: [unowned] }),
    boxesList: () => ({ boxes: [{ email: current.email, primary: true }, owned] }),
    loadState: () => ({}), patchState: (id, value) => updates.push([id, value]),
    boxAddr: key => key.split('|').at(-1),
    getPassword: key => { queried.push(key); return key.startsWith('7|'); },
    settingsOf: key => ({ signature: 'configured:' + key }),
    schedList: key => [{ id: 1, subject: 'schedule:' + key, raw: 'private server-only MIME', lastError: '' }],
  });
  vm.runInContext(section('function boxKey(', 'async function boxesAdd(')
    + section('function publicMailSettings(', 'function saveSettings(')
    + section('function requireMailboxAccess(', 'const server = http.createServer'), ctx);
  const own = ctx.mailBootstrap(current, owned.email);
  assert.equal(own.box, owned.email);
  assert.equal(own.me.email, owned.email);
  assert.equal(own.settings.signature, 'configured:7|owned@example.com');
  assert.equal(own.scheduled[0].raw, undefined);
  const fallback = ctx.mailBootstrap(current, unowned.email);
  assert.equal(fallback.box, '');
  assert.equal(fallback.me.email, current.email);
  assert.equal(fallback.me.configured, false);
  assert.deepEqual(Array.from(fallback.scheduled), []);
  assert.equal(fallback.settings.signature, undefined);
  assert.deepEqual(queried, ['7|owned@example.com', 'primary@example.com']);
  assert.deepEqual(updates.map(x => x[0]), queried);
  assert.throws(() => ctx.mailBootstrap({ ...current, readOnly: true }, owned.email), { status: 403 });
  assert.equal(queried.length, 2);
});

test('thread folder discovery avoids per-folder status work; sidebar still gets real counts', async () => {
  const calls = [];
  const client = { list: async options => {
    calls.push(options.statusQuery || null);
    return [
      { path: 'INBOX', name: 'INBOX', status: options.statusQuery ? { unseen: 3, messages: 9 } : null },
      { path: 'Sent', name: 'Sent', specialUse: '\\Sent' },
    ];
  } };
  const ctx = vm.createContext({});
  vm.runInContext(section('const SPECIAL = [', 'async function specialPath('), ctx);
  assert.equal((await ctx.foldersOf(client, 'account'))[1].special, '\\Sent');
  await ctx.foldersOf(client, 'account');
  const counted = await ctx.foldersOf(client, 'account', true);
  assert.equal(counted[0].unseen, 3);
  assert.equal(counted[0].total, 9);
  assert.equal(calls.length, 2);
  assert.equal(calls[0], null);
  assert.equal(calls[1].unseen, true);
});

test('preview memoization is scoped to the authorized internal mailbox key', () => {
  const ctx = vm.createContext({});
  vm.runInContext(section('function mailSnippetKey(', 'const SNIPPET_BYTES'), ctx);
  const box = { path: 'INBOX', uidValidity: 999n };
  assert.notEqual(ctx.mailSnippetKey('7|owned@example.com', box, 11), ctx.mailSnippetKey('8|other@example.com', box, 11));
  assert.notEqual(ctx.mailSnippetKey('7|owned@example.com', box, 11), ctx.mailSnippetKey('7|owned@example.com', { ...box, path: 'Drafts' }, 11));
});
