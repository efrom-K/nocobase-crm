'use strict';
// Actual service send/read functions atop a tiny PostgreSQL adapter, not a fake
// encrypted API. Only disposable CI data. No production service/credentials.
const {execFileSync} = require('node:child_process');
const {readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const assert = require('node:assert/strict');
const {createMessenger} = require('../../requests-service/messenger');
const [mode, container, directory, database] = process.argv.slice(2);
if (!['send', 'verify'].includes(mode) || !/^crm-luks-ci-[0-9]+$/.test(container) || !['postgres', 'restored'].includes(database)) throw Error('fixture arguments');
const marker = 'ci-only.синтетическое-сообщение.89131';
const file = Buffer.from('ci-only.synthetic-attachment.89131');
const storageName = 'fixture.bin';
const quoted = v => "convert_from(decode('" + Buffer.from(v).toString('hex') + "','hex'),'UTF8')";
const sql = input => execFileSync('docker',['exec','-i',container,'psql','-XAt','--set','ON_ERROR_STOP=1','-U','postgres','-d',database],
  {input, encoding:'utf8'}).trim();
const rows = expr => JSON.parse(sql('SELECT coalesce(json_agg(row_to_json(t)),\'[]\'::json) FROM (' + expr + ') t;'));
class ApiError extends Error {constructor(status,msg){super(msg); this.status=status;}}
const scope = {1:{id:1,user_id:1,conversation_id:12},2:{id:2,user_id:2,conversation_id:12}};
const ids = Object.values(scope);
const messenger = createMessenger({ApiError, q: v=>encodeURIComponent(JSON.stringify(v)),
  list: async (entity,params)=>{
    assert.equal(entity,'chat_conversation_members');
    const filter=JSON.parse(new URLSearchParams(params.replace(/^&/,'')).get('filter'));
    return ids.filter(m=>(!filter.user_id || filter.user_id===m.user_id) &&
      (filter.conversation_id===12 || filter.conversation_id?.$in?.includes(12)));
  },
  query: async (s,[actor,id])=>{
    assert.match(s,/crm_messenger_owns_attachment/);
    return {rows:[{owned:actor===1 && id===31}]};
  },
  nb: async (method,resource,data)=>{
    if (method==='POST' && resource==='chat_messages:create') {
      assert.equal(data.author_id,1); assert.equal(data.conversation_id,12); assert.equal(data.attachment_id,31);
      return sql('INSERT INTO chat_messages VALUES (100,12,1,31,' + quoted(data.message) + ');');
    }
    if (method==='POST' && resource==='chat_notifications:create') {assert.equal(data.text,'Вложение');return;}
    if (method==='GET' && resource.startsWith('chat_messages:list?')) {
      const f=JSON.parse(new URLSearchParams(resource.split('?')[1]).get('filter'));
      assert.deepEqual(f.conversation_id.$in,[12]);
      return rows('SELECT * FROM chat_messages WHERE conversation_id=12').map(r=>({...r,attachment:{
        id:31, filename:storageName, url:'/storage/uploads/'+storageName}}));
    }
    throw Error('Unexpected call');
  }
});
(async()=>{
  if (mode==='send') {
    sql('CREATE TABLE chat_messages(id bigint, conversation_id bigint, author_id bigint, attachment_id bigint, message text);');
    writeFileSync(join(directory,storageName),file,{flag:'wx'});
    await messenger.send({id:1},{conversationId:12,message:marker,attachmentId:31});
  }
  const seen=await messenger.read({id:2},{conversationId:12});
  assert.equal(seen.messages.length,1);
  assert.equal(seen.messages[0].message,marker);
  assert.equal(seen.messages[0].attachment.filename,storageName);
  assert.deepEqual(readFileSync(join(directory,seen.messages[0].attachment.filename)),file);
  assert.equal(Number(sql("SELECT count(*) FROM chat_messages WHERE message ILIKE '%синтетическое%';")),1);
  await assert.rejects(messenger.read({id:3},{conversationId:12}),{status:404});
  console.log('OK: service read, plaintext search, attachment bytes and scope ('+mode+'/'+database+')');
})().catch(err=>{console.error(err); process.exitCode=1;});
