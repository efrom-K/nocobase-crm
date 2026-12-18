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
    canDeleteOwn: false, users: [{ id: 8, nickname: 'Employee' }],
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
      assert.deepEqual(filter, { $and: [{ author_id: { $ne: 7 } }, { $or: [{ conversation_id: 12, created_at: { $gt: '2026-01-01' } }] },
          { $or: [{ message: null }, { message: { $ne: '::deleted:' } }] }] });
      return { meta: { count: 2 } };
    }
  });
  await assert.rejects(unread({ id: 7 }, { conversationId: 99 }), { status: 404 });
  assert.deepEqual(await unread({ id: 7 }, {}), { count: 2, hasRead: true });
});

test('conditional summary validates a newly scoped snapshot, account, session and roles', async () => {
  const account = {id: 7, knowledgeAudiences: ['employee']};
  let own = {id: 8, user_id: 7, conversation_id: 12, conversation: {id: 12, name: 'Group'}};
  let message = {id: 3, conversation_id: 12, message: 'A'.repeat(1000)};
  let queries = 0;
  const {read} = createMessenger({
    ApiError, q: encodeURIComponentJson,
    list: async () => { queries++; return own ? [own] : []; },
    nb: async () => { queries++; return message ? [message] : []; },
  });
  const session = 'synthetic-session-a';
  const original = await read(account, {summaryCursor: ''}, session);
  assert.match(original.summaryCursor, /^[a-f0-9]{64}$/);
  const same = await read(account, {summaryCursor: original.summaryCursor}, session);
  assert.deepEqual(same, {summaryCursor: original.summaryCursor, unchanged: true});
  assert.equal(queries, 6);
  assert.ok(JSON.stringify(same).length < JSON.stringify(original).length / 5);
  for (const body of [{}, {conversationId:12, summaryCursor:original.summaryCursor}]) {
    const legacy = await read(account, body, session);
    assert.deepEqual(Object.keys(legacy), ['conversations','members','messages']);
  }
  for (const [user, token] of [[account,'synthetic-session-b'],[{...account,knowledgeAudiences:['director']},session],[{...account,id:9},session]]) {
    const separate = await read(user, {summaryCursor: original.summaryCursor}, token);
    assert.notEqual(separate.summaryCursor, original.summaryCursor);
    assert.equal(separate.unchanged, undefined);
  }
  message = {...message, message:'edited'};
  const edit = await read(account, {summaryCursor:original.summaryCursor}, session);
  assert.equal(edit.messages[0].message, 'edited');
  message = null;
  const removed = await read(account, {summaryCursor:edit.summaryCursor}, session);
  assert.deepEqual(removed.messages, []);
  own = {...own,last_read_at:'2026-12-16T10:00:00Z'};
  const receipt = await read(account, {summaryCursor:removed.summaryCursor}, session);
  assert.equal(receipt.conversations[0].membership.last_read_at, own.last_read_at);
  own = null;
  const lostMembership = await read(account, {summaryCursor:receipt.summaryCursor}, session);
  assert.deepEqual(lostMembership.conversations, []);
  assert.deepEqual(lostMembership.members, []);
});

test('preview projection removes author expansion only when opted in; selective thread response keeps native order and membership checks', async () => {
  const account = {id: 7, knowledgeAudiences: ['employee']};
  const session = 'synthetic-session';
  const date = '2026-12-16T10:00:00.000Z';
  const messages = Array.from({length: 55}, (_,index) => ({
    id: 100-index, conversation_id:12, author_id:7, created_at:date, message:'fixture',
    author:{id:7,nickname:'Fixture'}, attachment:{id:4,title:'Fixture'},
  }));
  let memberships = [12,13];
  let path;
  const {read} = createMessenger({
    ApiError,q: encodeURIComponentJson,
    list: async (_table, params) => {
      const filter=JSON.parse(new URLSearchParams(params).get('filter'));
      return memberships.filter(id => !filter.conversation_id || filter.conversation_id === id)
        .map(id => ({id:id+100,user_id:7,conversation_id:id,conversation:{id}}));
    },
    nb: async (_method, uri) => {
      path=uri;
      const params=new URLSearchParams(uri.split('?')[1]);
      return messages.slice(0,Number(params.get('pageSize')));
    },
  });
  const legacy=await read(account,{},session);
  assert.match(path,/appends\[\]=author/);
  const preview=await read(account,{summaryCursor:'',summaryShape:'preview-v1'},session);
  assert.doesNotMatch(path,/appends\[\]=author/);
  assert.match(path,/fields=id,conversation_id,author_id,message,attachment_id,created_at/);
  assert.deepEqual(preview.messages.map(m=>m.id),legacy.messages.map(m=>m.id));
  assert.ok(preview.messages.every(m=>m.author===null));
  assert.equal(legacy.messages[0].author.nickname,'Fixture');
  const short=await read(account,{conversationId:12,threadCursor:'',limit:50},session);
  assert.match(path,/sort\[\]=-created_at&sort\[\]=-id&pageSize=50/);
  assert.deepEqual(short.messages.map(m=>m.id),messages.slice(0,50).map(m=>m.id));
  assert.deepEqual(await read(account,{conversationId:12,threadCursor:short.threadCursor,limit:50},session),
    {threadCursor:short.threadCursor,unchanged:true});
  for (const body of [{conversationId:13,threadCursor:short.threadCursor,limit:50},
    {conversationId:12,threadCursor:short.threadCursor,limit:49},
    {conversationId:12,threadCursor:'malformed',limit:50},
    {conversationId:12,threadCursor:short.threadCursor,media:true,limit:50}]) {
    const other=await read(account,body,session);
    assert.equal(other.unchanged,undefined);
    assert.notEqual(other.threadCursor,short.threadCursor);
  }
  messages[0]={...messages[0],message:'Edited'};
  assert.equal((await read(account,{conversationId:12,threadCursor:short.threadCursor,limit:50},session)).messages[0].message,'Edited');
  memberships = [13];
  await assert.rejects(read(account,{conversationId:12,threadCursor:short.threadCursor,limit:50},session),{status:404});
});

test('delete-only route binds actor, validates batches and fails closed for readonly and unsupported SQL', async () => {
  const calls = [];
  const { deleteOwn } = createMessenger({ ApiError, query: async (sql, params) => {
    assert.equal(sql,'SELECT public.crm_messenger_delete_own($1,$2,$3) AS result');
    calls.push(params);
    if (params[1] === 11) throw Object.assign(Error('undefined'),{code:'42883'});
    return { rows:[{result:params[1] === 12 ? {deleted:params[2]} : null}] };
  } });
  await assert.rejects(deleteOwn({id:7,readOnly:true}, {conversationId:12,messageIds:[1]}), {status:403});
  await assert.rejects(deleteOwn({id:7,crmReadOnly:true}, {conversationId:12,messageIds:[1]}), {status:403});
  for (const bad of [[],[1,2.1],['1'],[null],Array(101).fill(1),[0]]) {
    await assert.rejects(deleteOwn({id:7},{conversationId:12,messageIds:bad}),{status:400});
  }
  assert.equal(calls.length,0);
  await assert.rejects(deleteOwn({id:7}, {conversationId:9,messageIds:[4]}), {status:404});
  await assert.rejects(deleteOwn({id:7}, {conversationId:11,messageIds:[4]}), {status:503});
  assert.deepEqual(await deleteOwn({id:7}, {conversationId:12,actor:8,messageIds:[5,5,4]}),{deleted:[5,4]});
  assert.deepEqual(calls,[[7,9,[4]],[7,11,[4]],[7,12,[5,4]]]);
});
test('send does not let a user create a deletion marker', async () => {
  let stored;
  const {send} = createMessenger({ ApiError,q:encodeURIComponentJson,
    list:async () => [{user_id:7,conversation_id:12}],
    nb:async (_method,_path,row) => {stored=row.message;}
  });
  await send({id:7},{conversationId:12,message:'::deleted:'});
  assert.equal(stored,'\u200b::deleted:');
});

test('both participants get a new thread validator and neutral attachment-free snapshot after deletion', async () => {
  const members=[{id:1,user_id:7,conversation_id:12,conversation:{id:12,name:'Group'}},
    {id:2,user_id:8,conversation_id:12,conversation:{id:12,name:'Group'}}];
  let msg={id:101,conversation_id:12,author_id:7,message:'initial message',
    attachment_id:4,attachment:{id:4,url:'/storage/uploads/synthetic.pdf'},author:{id:7}};
  const {read,deleteOwn}=createMessenger({ApiError,q:encodeURIComponentJson,
    list:async (_collection,params)=>{
      const actor=JSON.parse(new URLSearchParams(params).get('filter')).user_id;
      return actor==null ? members : members.filter(row=>row.user_id===actor);
    },
    nb:async (_method,path)=>{
      const filter=JSON.parse(new URLSearchParams(path.split('?')[1]).get('filter'));
      return filter.attachment_id && !msg.attachment ? [] : [msg];
    },
    query:async (_sql,[actor,conversation,ids])=>{
      assert.deepEqual([actor,conversation,ids],[7,12,[101]]);
      msg={...msg,message:'::deleted:',attachment_id:null,attachment:null};
      return {rows:[{result:{deleted:ids}}]};
    }
  });
  const a={id:7}, b={id:8};
  const bThread=await read(b,{conversationId:12,threadCursor:''},'b-only');
  const bSummary=await read(b,{summaryShape:'preview-v1',summaryCursor:''},'b-only');
  assert.equal(bThread.messages[0].message,'initial message');
  assert.equal((await read(b,{conversationId:12,media:true})).messages.length,1);
  await assert.rejects(read({id:9},{conversationId:12}),{status:404});
  await deleteOwn(a,{conversationId:12,messageIds:[101]});
  const after=await read(b,{conversationId:12,threadCursor:bThread.threadCursor},'b-only');
  assert.notEqual(after.threadCursor,bThread.threadCursor);
  assert.deepEqual(after.messages.map(m=>[m.id,m.message,m.attachment]),[[101,'::deleted:',null]]);
  assert.equal((await read(b,{conversationId:12,media:true})).messages.length,0);
  const latest=await read(b,{summaryShape:'preview-v1',summaryCursor:bSummary.summaryCursor},'b-only');
  assert.notEqual(latest.summaryCursor,bSummary.summaryCursor);
  assert.equal(latest.messages[0].message,'::deleted:');
});

test('thread can advertise deletion and refresh tracked tombstones beyond the page without exposing stale media', async () => {
  const calls = [];
  const own = { user_id: 7, conversation_id: 12, conversation: { id: 12 } };
  const page = [
    { id: 10, conversation_id: 12, message: '::deleted:', attachment_id: 81, attachment: { id: 81, url: 'old fixture' } },
    { id: 11, conversation_id: 12, message: 'Visible', attachment_id: 82, attachment: { id: 82 } }
  ];
  const { read } = createMessenger({
    ApiError, q: encodeURIComponentJson, list: async () => [own], nb: async () => page,
    query: async (sql, args) => {
      calls.push(args);
      return { rows: [/deleted_ids/.test(sql) ? { ids: [30] } : { enabled: true }] };
    }
  });
  const body = { conversationId: 12, messageActions: true, trackedMessageIds: [30, 30], threadCursor: '' };
  const thread = await read({ id: 7 }, body, 'test');
  assert.deepEqual(thread.messageActions, { deleteOwn: true });
  assert.deepEqual(thread.deletedMessageIds, [30]);
  assert.deepEqual(calls, [[], [7, 12, [30]]]);
  assert.equal(thread.messages[0].attachment, null);
  assert.equal(thread.messages[0].attachment_id, null);
  const oldClient = await read({ id: 7 }, { conversationId: 12 });
  assert.equal(oldClient.messages[0].message, '::deleted:');
  assert.equal(oldClient.messages[0].attachment_id, null);
  assert.deepEqual((await read({ id: 7 }, { conversationId: 12, media: true })).messages.map(row => row.id), [11]);
  assert.deepEqual((await read({ id: 7, crmReadOnly: true }, body)).messageActions, { deleteOwn: false });
  await assert.rejects(read({ id: 8 }, body), { status: 404 });
  await assert.rejects(read({ id: 7 }, { ...body, trackedMessageIds: [null] }), { status: 400 });
});

test('reaction cursor clocks an older in-window change without resending the thread', async () => {
  const account = {id: 7}, session = 'fixture-session';
  const page = Array.from({length: 120}, (_, i) => ({id: 120-i, conversation_id:12, message:'fixture'}));
  const membership = {id:1,user_id:7,conversation_id:12,conversation:{id:12}};
  let state = {}, queries = 0, scoped, available = true;
  const {read} = createMessenger({
    ApiError, q: encodeURIComponentJson, list: async () => [membership], nb: async () => page,
    query: async (sql, args) => {
      assert.match(sql,/crm_messenger_reaction_state/);
      queries++;
      scoped=args;
      if (!available) throw Object.assign(new Error('no migration'),{code:'42883'});
      return {rows:[{result:state}]};
    },
  });
  const base={conversationId:12,limit:120,threadCursor:'',reactionCursor:''};
  const first=await read(account,base,session);
  assert.deepEqual(scoped,[7,12,page.map(m=>m.id)]);
  assert.ok(first.reactionCapability.canReact);
  assert.deepEqual(first.reactions,{});
  const next={...base,threadCursor:first.threadCursor,reactionCursor:first.reactionCursor};
  state={1:{mine:'👍',counts:[{emoji:'👍',count:2}]}};
  const updated=await read(account,next,session);
  assert.equal(updated.unchanged,true);
  assert.equal(updated.messages,undefined);
  assert.notEqual(updated.reactionCursor,first.reactionCursor);
  assert.deepEqual(updated.reactions,state);
  const same=await read({...account,crmReadOnly:true},{...next,reactionCursor:updated.reactionCursor},session);
  assert.equal(same.reactions,undefined);
  assert.equal(same.reactionCapability.canReact,false);
  state={};
  const removed=await read(account,{...next,reactionCursor:updated.reactionCursor},session);
  assert.deepEqual(removed.reactions,{});
  assert.equal(queries,4);
  available=false;
  const rolling=await read(account,next,session);
  assert.deepEqual(rolling,{threadCursor:first.threadCursor,unchanged:true});
});

test('set reaction validates desired state and forwards only authenticated actor', async () => {
  const args=[];
  let valid=true;
  const {reaction} = createMessenger({ApiError, query:async(sql, values) => {
    assert.match(sql,/crm_messenger_reaction_set/);
    args.push(values);
    return {rows:[{result:valid?{mine:values[3],counts:[]}:null}]};
  }});
  const account={id:7}, body={conversationId:12,messageId:8,emoji:'👍',userId:99};
  assert.deepEqual(await reaction(account,body),{messageId:8,reactions:{mine:'👍',counts:[]}});
  assert.deepEqual(await reaction(account,{...body,emoji:null}),{messageId:8,reactions:{mine:null,counts:[]}});
  assert.deepEqual(args,[[7,12,8,'👍'],[7,12,8,null]]);
  await assert.rejects(reaction(account,{...body,emoji:'💸'}),{status:400});
  await assert.rejects(reaction(account,{...body,emoji:undefined}),{status:400});
  await assert.rejects(reaction({...account,crmReadOnly:true},body),{status:403});
  valid=false;
  await assert.rejects(reaction(account,body),{status:404});
});
