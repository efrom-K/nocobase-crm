'use strict';
// Offline JSON-line bridge used by Playwright. Only synthetic data and SQL-in-WASM.
const {readFileSync}=require('node:fs');
const {resolve}=require('node:path');
const {createInterface}=require('node:readline');
const {createMessenger}=require('../requests-service/messenger');
const {PGlite}=require(process.env.CRM_PGLITE || '@electric-sql/pglite');
const people=[{id:1,nickname:'Тестовый сотрудник A'},{id:2,nickname:'Тестовый сотрудник B'},{id:3,nickname:'Тестовый сотрудник C'},{id:4,nickname:'Тестовый сотрудник D'}];
const group={id:10,is_group:true,name:'Тестовое совещание'};
const sql=name=>readFileSync(resolve(__dirname,'../db/migrations',name),'utf8');
class ApiError extends Error { constructor(status,message){super(message);this.status=status;} }
(async function(){
  const db=new PGlite();
  await db.exec(`CREATE ROLE crm_push_service;
    CREATE TABLE users (id bigint PRIMARY KEY);
    CREATE TABLE chat_messages (id bigint PRIMARY KEY, conversation_id bigint NOT NULL, author_id bigint NOT NULL, message text, attachment_id bigint, created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE chat_conversation_members (id bigint PRIMARY KEY, conversation_id bigint, user_id bigint, last_read_at timestamptz);
    CREATE TABLE chat_notifications(conversation_id bigint, text text, created_at timestamptz);
    INSERT INTO users VALUES (1),(2),(3),(4);
    INSERT INTO chat_conversation_members VALUES (1,10,1,now()),(2,10,2,now());
    INSERT INTO chat_messages VALUES (101,10,1,'Синтетическое своё сообщение',NULL,now()-interval '2 minutes'),
      (102,10,2,'Синтетическое чужое сообщение',NULL,now()-interval '1 minute'),
      (103,10,2,'::reply:101'||chr(10)||'Синтетический ответ',NULL,now()-interval '30 seconds'),
      (104,10,1,'Вложение в учебной переписке',77,now()-interval '3 minutes');
    -- Place the synthetic PDF out of the default 48-message window.
    INSERT INTO chat_messages (id,conversation_id,author_id,message,created_at)
      SELECT i,10,2,'Учебная строка '||i,now()-interval '150 seconds' FROM generate_series(200,253) i;
    INSERT INTO chat_notifications VALUES (10,'Синтетическое своё сообщение',now());
    GRANT SELECT ON chat_messages,chat_conversation_members TO crm_push_service;`);
  for(let i=0;i<2;i++) for(const file of ['042_messenger_delete_own.sql','043_messenger_reactions.sql']) await db.exec(sql(file));
  function readParams(url){return new URLSearchParams(url.includes('?')?url.split('?')[1]:url);}
  const nb=async(method,url,body)=>{
    const [entity,queryPart]=url.split('?');
    const params=new URLSearchParams(queryPart);const f=JSON.parse(params.get('filter')||'{}');
    if(entity==='users:list') return people;
    if(entity==='chat_folders:list') return [];
    if(entity==='chat_conversation_members:update') return db.query('UPDATE chat_conversation_members SET last_read_at=$1 WHERE user_id=$2 AND conversation_id=$3',[body.last_read_at,f.user_id,f.conversation_id]);
    if(entity==='chat_messages:list') {
      const page=await db.query('SELECT * FROM chat_messages WHERE conversation_id=ANY($1::bigint[]) AND (NOT $3::boolean OR attachment_id IS NOT NULL) ORDER BY created_at DESC,id DESC LIMIT $2',[f.conversation_id.$in,Number(params.get('pageSize')),Boolean(f.attachment_id)]);
      return page.rows.filter(row=>!f.attachment_id || row.attachment_id!==null).map(row=>({...row,author:people.find(u=>u.id===row.author_id),attachment:row.attachment_id===77 ? {id:77,title:'Учебный файл',extname:'.pdf',url:'/fixture/file.pdf',mimetype:'application/pdf',size:28}:null}));
    }
    throw Error('unapproved synthetic fixture operation '+entity);
  };
  const messenger=createMessenger({ApiError,nb,q:value=>encodeURIComponent(JSON.stringify(value)),list:async(entity,params)=>{
    if(entity!=='chat_conversation_members') throw Error('unapproved list '+entity);
    const f=JSON.parse(readParams(params).get('filter')||'{}');
    const {rows}=await db.query('SELECT * FROM chat_conversation_members');
    return rows.filter(r=>(f.user_id===undefined||r.user_id===f.user_id)&& (f.conversation_id===undefined || r.conversation_id===f.conversation_id || f.conversation_id.$in?.includes(r.conversation_id))).map(r=>({...r,conversation:group,user:people.find(u=>u.id===r.user_id)}));
  },query:async(sql,params)=>{
    await db.exec('SET ROLE crm_push_service');
    try{return await db.query(sql,params);}finally{await db.exec('RESET ROLE');}
  }});
  const channels=createInterface({input:process.stdin,crlfDelay:Infinity});
  process.stdout.write('READY\n');
  for await (const line of channels) {
    try {
      const {actor,old,action,body}=JSON.parse(line);
      if(action==='test-audit') {
        const {rows}=await db.query('SELECT (SELECT count(*) FROM crm_messenger_deletion_audit) AS deletions, (SELECT count(*) FROM crm_messenger_reactions) AS reactions, (SELECT text FROM chat_notifications LIMIT 1) AS preview');
        process.stdout.write(JSON.stringify({status:200,data:rows[0]})+'\n');continue;
      }
      if(!['read','setup','reaction','delete-own','mark-read','preferences','auth','mail'].includes(action)) throw Error('unapproved fixture endpoint '+action);
      const user={...people.find(u=>u.id===actor),...(actor===3?{crmReadOnly:true}:{})};
      let out;
      if(action==='auth') out={data:user};
      else if(action==='mail') out={unseen:0};
      else if(action==='preferences') out={};
      else if(action==='read') {
        const args={...body};if(old) delete args.reactionCursor;
        out=await messenger.read(user,args,'test-session-'+actor);
      } else if(action==='setup') {
        out=await messenger.setup(user);if(old) delete out.canDeleteOwn;
      } else out=await messenger[{'mark-read':'markRead','delete-own':'deleteOwn'}[action]||action](user,body);
      process.stdout.write(JSON.stringify({status:200,data:out})+'\n');
    } catch(error) { process.stdout.write(JSON.stringify({status:error.status||500,data:{error:error.message}})+'\n'); }
  }
  await db.close();
})().catch(error=>{console.error(error);process.exit(1);});
