'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMessenger } = require('./messenger');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

test('reads only member conversations and returns only approved fields', async () => {
  const calls = [];
  const own = { id: 8, user_id: 7, conversation_id: 12, conversation: { id: 12, name: 'Group' } };
  const filterOf = path => JSON.parse(new URLSearchParams(path.split('?').at(-1)).get('filter'));
  const { read } = createMessenger({
    ApiError, q: encodeURIComponentJson,
    list: async (collection, params) => {
      assert.equal(collection, 'chat_conversation_members');
      const filter = filterOf(params);
      calls.push(filter);
      return filter.user_id ? [own] : [own, { conversation_id: 99 }];
    },
    nb: async (method, path) => {
      assert.equal(method, 'GET');
      calls.push(filterOf(path));
      return [
        { id: 10, conversation_id: 12, author: { id: 2, email: 'private' } },
        { id: 11, conversation_id: 99 }
      ];
    }
  });
  const result = await read({ id: 7 }, { conversationId: 12, media: true });
  assert.deepEqual(calls, [
    { user_id: 7, conversation_id: 12 },
    { conversation_id: { $in: [12] } },
    { conversation_id: { $in: [12] }, attachment_id: { $ne: null } }
  ]);
  assert.equal(result.members.length, 1);
  assert.deepEqual(result.messages.map(row => row.author), [{ id: 2 }]);
  await assert.rejects(read({ id: 7 }, { conversationId: 99 }), { status: 404 });
  assert.equal(calls.length, 4);
  await assert.rejects(read({ id: 7 }, { limit: 501 }), { status: 400 });
});

function encodeURIComponentJson(value) {
  return encodeURIComponent(JSON.stringify(value));
}

test('binds message author to the session and requires membership and attachment ownership', async () => {
  const writes = [];
  const { send } = createMessenger({
    ApiError, q: encodeURIComponentJson,
    list: async (collection, params) => {
      const filter = JSON.parse(new URLSearchParams(params).get('filter'));
      assert.equal(collection, 'chat_conversation_members');
      return filter.conversation_id === 12 ? [{ id: 8, user_id: 7, conversation_id: 12 },
        { id: 9, user_id: 8, conversation_id: 12 }] : [];
    },
    query: async (sql, [actor, file]) => {
      assert.match(sql, /crm_messenger_owns_attachment/);
      return { rows: [{ owned: actor === 7 && file === 5 }] };
    },
    nb: async (method, path, body) => writes.push({ method, path, body })
  });
  const user = { id: 7 };
  await assert.rejects(send(user, { conversationId: 99, message: 'Hello' }), { status: 404 });
  await assert.rejects(send(user, { conversationId: 12, message: '', attachmentId: 4 }), { status: 403 });
  assert.equal(writes.length, 0);
  await send({ ...user, readOnly: true }, { conversationId: 12, message: 'Hello', attachmentId: 5, author_id: 3 });
  assert.equal(writes[0].method, 'POST');
  assert.equal(writes[0].path, 'chat_messages:create');
  assert.equal(writes[0].body.author_id, 7);
  assert.equal(writes[0].body.attachment_id, 5);
  assert.equal(writes[1].path, 'chat_notifications:create');
  assert.equal(writes[1].body.user_id, 8);
});

test('read receipts can only move the current participant forward', async () => {
  const writes = [];
  const { markRead } = createMessenger({
    ApiError, q: encodeURIComponentJson,
    nb: async (method, path, body) => writes.push({ method, path, body })
  });
  const readAt = '2026-01-01T10:00:00.000Z';
  await markRead({ id: 7 }, { conversationId: 12, readAt, user_id: 3 });
  assert.equal(writes.length, 1);
  assert.deepEqual(JSON.parse(new URLSearchParams(writes[0].path.split('?')[1]).get('filter')), {
    user_id: 7, conversation_id: 12,
    $or: [{ last_read_at: null }, { last_read_at: { $lt: readAt } }]
  });
  await assert.rejects(markRead({ id: 7 }, { conversationId: 12, readAt: 'invalid' }), { status: 400 });
});

test('setup returns only personal folders and the messenger directory fields', async () => {
  const { setup } = createMessenger({
    ApiError, q: encodeURIComponentJson,
    nb: async (method, path) => path.startsWith('users:')
      ? [{ id: 8, nickname: 'Employee', email: 'private' }]
      : [{ id: 2, user_id: 7, name: 'Mine' }, { id: 3, user_id: 8, name: 'Other' }],
    list: async (collection, params) => {
      assert.equal(collection, 'chat_folder_items');
      assert.deepEqual(JSON.parse(new URLSearchParams(params).get('filter')), { folder_id: { $in: [2] } });
      return [{ folder_id: 2, conversation_id: 11 }, { folder_id: 3, conversation_id: 12 }];
    }
  });
  assert.deepEqual(await setup({ id: 7 }), {
    users: [{ id: 8, nickname: 'Employee' }],
    folders: [{ id: 2, name: 'Mine', convIds: [11] }]
  });
});

test('membership operations use the session actor and reject outsiders', async () => {
  const calls = [];
  const { changeMembers } = createMessenger({
    ApiError, query: async (sql, params) => {
      assert.match(sql, /crm_messenger_members/);
      calls.push(params);
      return { rows: [{ id: params[1] === 99 ? null : '12' }] };
    }
  });
  const actor = { id: 7 };
  await assert.rejects(changeMembers(actor, { userIds: [7] }), { status: 400 });
  await assert.rejects(changeMembers(actor, { conversationId: 99, userIds: [8] }), { status: 404 });
  assert.deepEqual(await changeMembers(actor, { actor: 8, userIds: [8, 8], name: ' Group ' }), { conversationId: 12 });
  assert.deepEqual(calls, [[7, 99, [8], ''], [7, null, [8], 'Group']]);
});

test('unread counters only query conversations of the session member', async () => {
  const { unread } = createMessenger({
    ApiError, q: encodeURIComponentJson,
    list: async () => [{ user_id: 7, conversation_id: 12, last_read_at: '2026-01-01' },
      { user_id: 8, conversation_id: 99 }],
    nb: async (method, path, body, includeMeta) => {
      assert.equal(includeMeta, true);
      const filter = JSON.parse(new URLSearchParams(path.split('?')[1]).get('filter'));
      assert.deepEqual(filter, { author_id: { $ne: 7 }, $or: [{ conversation_id: 12, created_at: { $gt: '2026-01-01' } }] });
      return { meta: { count: 2 } };
    }
  });
  await assert.rejects(unread({ id: 7 }, { conversationId: 99 }), { status: 404 });
  assert.deepEqual(await unread({ id: 7 }, {}), { count: 2, hasRead: true });
});
