'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite'),{mkdtempSync,rmSync}=require('node:fs'),{tmpdir}=require('node:os'),{join}=require('node:path');
const P=require('../requests-service/paperwork');
const all={can:oid=>oid===null||[1,2].includes(oid),objects:new Map([[1,'Двор'],[2,'Склад']]),write:true,remove:true,global:true};
const scoped={can:oid=>oid===2,objects:new Map([[2,'Склад']]),write:false,remove:false,global:false};
const data={object_id:1,number:'K/1',day:'2026-12-25',party:{inn:'0000000000',tenant_name:'Пример'},summary:''};
const letter={...data,summary:'О проверке',scan:{name:'example.pdf',data:Buffer.from('%PDF-1.6').toString('base64')}};
test('reservation is global across objects, supports dates and Cyrillic search',()=>{
 const db=P.createStore(':memory:');try{
 const key=db.save('journal',all,data,5);
 assert.throws(()=>db.save('journal',all,{...data,number:' k/1 '},5),{status:409});
 assert.throws(()=>db.save('journal',all,{...data,object_id:2},5),{status:409,message:'Номер договора уже занят'});
 db.save('journal',all,{...data,object_id:2,number:'K/02'},5);
 for(const day of ['2026-02-31','31.12.26','today'])assert.throws(()=>db.save('journal',all,{...data,day},5),{status:400});
 assert.equal(db.browse('journal',scoped,new URLSearchParams({q:'примеР'})).total,1);
 assert.throws(()=>db.save('journal',scoped,data,5),{status:403});
 assert.throws(()=>db.get(key,'journal',scoped),{status:404});
 const prior=db.get(key,'journal',all);
 assert.throws(()=>db.save('journal',all,{...data,number:'K/02',version:prior.version},5,prior),{status:409});
 db.save('journal',all,{...data,number:'K/2',version:prior.version},5,prior);
 assert.throws(()=>db.save('journal',all,{...data,version:prior.version},5,prior),{status:409});
 }finally{db.close();}
});
test('global journal comparison handles NFC, whitespace, case and dash variants without removing meaningful characters',()=>{
 const db=P.createStore(':memory:');try{
 const key=db.save('journal',all,{...data,number:'Й  01–А / 7'},5);
 const writeScoped={...scoped,write:true};
 assert.throws(()=>db.save('journal',writeScoped,{...data,object_id:2,number:' й\u00a001‑а / 7 '},5),{status:409,message:'Номер договора уже занят'});
 assert.equal(db.browse('journal',writeScoped,new URLSearchParams()).total,0);
 assert.throws(()=>db.get(key,'journal',writeScoped),{status:404});
 for(const number of ['Й 1-А / 7','Й 01-А/7','Й 01-А . 7'])db.save('journal',all,{...data,number},5);
 // Letter numbers are not subject to journal reservation.
 db.save('outgoing',all,{...letter,number:'Й 01-А / 7'},5);
 db.save('outgoing',all,{...letter,object_id:2,number:'Й 01-А / 7'},5);
 db.save('outgoing',all,{...letter,number:'Й 01-А / 7'},5);
 }finally{db.close();}
});
test('legacy duplicates and number_key values survive opening; unchanged duplicates editable, new collisions rejected',()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperwork-reservation-')),path=join(dir,'journal.db');
 let db,raw;try{
 db=P.createStore(path);db.close();db=null;
 raw=new DatabaseSync(path);
 raw.exec("CREATE UNIQUE INDEX IF NOT EXISTS journal_reserved ON paperwork(object_id,number_key) WHERE kind='journal'");
 const insert=raw.prepare("INSERT INTO paperwork(kind,object_id,day,number,number_key,party,summary,created_by,updated_by) VALUES('journal',?,?,?,?,?,'',5,5)");
 const a=Number(insert.run(1,data.day,'K  01–A','k  01–a',JSON.stringify(data.party)).lastInsertRowid);
 const b=Number(insert.run(2,data.day,'K 01-A','k 01-a',JSON.stringify(data.party)).lastInsertRowid);
 const c=Number(insert.run(1,data.day,'K 01-A','k 01-a',JSON.stringify(data.party)).lastInsertRowid);
 const before=raw.prepare('SELECT * FROM paperwork ORDER BY id').all();raw.close();raw=null;
 db=P.createStore(path);
 raw=new DatabaseSync(path);
 assert.deepEqual(raw.prepare('SELECT * FROM paperwork ORDER BY id').all(),before);
 assert.ok(raw.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='journal_reserved'").get());
 raw.close();raw=null;
 assert.throws(()=>db.save('journal',all,{...data,number:'k\u00a001—a'},5),{status:409});
 const prior=db.get(a,'journal',all);
 db.save('journal',all,{...data,number:'K 01-A',summary:'Edited',version:prior.version},5,prior);
 assert.equal(db.get(a,'journal',all).summary,'Edited');
 assert.equal(db.get(b,'journal',all).number,'K 01-A');
 assert.equal(db.get(c,'journal',all).number,'K 01-A');
 const other=db.save('journal',all,{...data,number:'K/99'},5),r=db.get(other,'journal',all);
 assert.throws(()=>db.save('journal',all,{...data,number:'k 01-a',version:r.version},5,r),{status:409});
 assert.equal(db.get(other,'journal',all).number,'K/99');
 db.save('journal',all,{...data,number:'K/98',version:r.version},5,r);
 assert.equal(db.get(other,'journal',all).number,'K/98');
 }finally{if(raw)raw.close();if(db)db.close();rmSync(dir,{recursive:true,force:true});}
});
test('two separate stores share reservation and permit non-conflicting subsequent writes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperwork-reservation-')),path=join(dir,'journal.db');
 let a,b;try{
 a=P.createStore(path);b=P.createStore(path);
 a.save('journal',all,data,5);
 assert.throws(()=>b.save('journal',all,{...data,object_id:2},5),{status:409});
 b.save('journal',all,{...data,object_id:2,number:'K/2'},5);
 assert.equal(a.browse('journal',all,new URLSearchParams()).total,2);
 }finally{if(b)b.close();if(a)a.close();rmSync(dir,{recursive:true,force:true});}
});
test('private scan mandatory, format checked, edit keeps scan, read/delete use scope and version',()=>{
 const db=P.createStore(':memory:');try{
 assert.throws(()=>db.save('outgoing',all,data,5),{status:400});
 assert.throws(()=>db.save('outgoing',all,{...letter,scan:{...letter.scan,name:'example.jpg'}},5),{status:400});
 const key=db.save('outgoing',all,{...letter,object_id:null},10);
 assert.deepEqual(db.file(key,all).bytes,Buffer.from('%PDF-1.6'));
 assert.throws(()=>db.file(key,scoped),{status:404});
 assert.equal(db.browse('outgoing',scoped,new URLSearchParams()).total,0);
 assert.throws(()=>db.del(key,'outgoing',scoped,1),{status:403});
 const r=db.get(key,'outgoing',all);db.save('outgoing',all,{...r,scan:null,summary:'Повторно'},11,r);
 assert.deepEqual(db.file(key,all).bytes,Buffer.from('%PDF-1.6'));
 assert.throws(()=>db.del(key,'outgoing',all,1),{status:409});
 db.del(key,'outgoing',all,2);assert.throws(()=>db.file(key,all),{status:404});
 }finally{db.close();}
});
test('issuer classification is additive, filters only authorized sender and preserves object scope and scan',()=>{
 const dir=mkdtempSync(join(tmpdir(),'paperwork-issuer-')),path=join(dir,'fixture.sqlite');
 const issuers=new Map([[11,'ООО Тест-A'],[22,'ООО Тест-B']]),writer={...all,entities:issuers,entitiesReady:true};
 let db=P.createStore(path);
 try{
  const legacy=db.save('outgoing',writer,{...letter,object_id:1},5);db.close();
  // Simulate the pre-issuer schema on a synthetic disk file, without altering business data.
  const raw=new DatabaseSync(path);raw.exec('DROP INDEX paperwork_sender;ALTER TABLE paperwork DROP COLUMN sender_entity_id');raw.close();
  db=P.createStore(path);assert.equal(db.get(legacy,'outgoing',writer).sender_entity_id,null);
  assert.deepEqual(db.file(legacy,writer).bytes,Buffer.from(letter.scan.data,'base64'));
  const a=db.save('outgoing',writer,{...letter,object_id:1,sender_entity_id:11},5);
  db.save('outgoing',writer,{...letter,object_id:2,sender_entity_id:22},5);
  assert.equal(db.browse('outgoing',writer,new URLSearchParams({sender:'11',sort:'sender'})).total,1);
  assert.equal(db.browse('outgoing',writer,new URLSearchParams({sender:'none'})).total,1);
  const objectRestricted={...writer,can:oid=>oid===2,objects:new Map([[2,'Склад']]),global:false,entities:new Map([[22,'ООО Тест-B']])};
  assert.equal(db.browse('outgoing',objectRestricted,new URLSearchParams({sender:'22'})).total,1);
  assert.throws(()=>db.browse('outgoing',objectRestricted,new URLSearchParams({sender:'11'})),{status:403});
  assert.throws(()=>db.save('outgoing',objectRestricted,{...letter,object_id:2,sender_entity_id:11},5),{status:403});
  const noDirectory={...writer,entities:new Map()};
  const prior=db.get(a,'outgoing',writer);
  db.save('outgoing',noDirectory,{...letter,object_id:1,version:prior.version,scan:null},5,prior);
  assert.equal(db.get(a,'outgoing',writer).sender_entity_id,11);
 }finally{db.close();rmSync(dir,{recursive:true,force:true});}
});
const fixtureMenu=['b5znz7yxpy3','n3u0ryxmh0a','paperjrntab1','paperouttab1'];
const clerkAcl={resources:['contract_objects','forming_contracts','rental_contracts','completed_contracts','draft_contracts'],
 actions:{'contract_objects:view':{fields:['id','name']},
 'forming_contracts:view':{own:false,filter:{}},'rental_contracts:view':{own:false,filter:{}},
 'completed_contracts:view':{own:false,filter:{}},'forming_contracts:create':{},'forming_contracts:destroy':{}}};
const routeRows=fixtureMenu.map((schemaUid,i)=>({schemaUid,id:String(10+i),type:i?'tabs':'flowPage',parentId:i?'10':null}));
const actor={id:1,knowledgeAudiences:['document_clerk','object_manager']};
function nativeFixture({allowed=fixtureMenu,acl=clerkAcl,flat=false,wrongParent=false,denied=[],calls=[]}={}){
 const chosen=routeRows.filter(r=>allowed.includes(r.schemaUid)),page=chosen.find(r=>r.schemaUid===fixtureMenu[0]);
 return async path=>{
  calls.push(path);
  if(path.startsWith('desktopRoutes:listAccessible?')){
   const q=new URLSearchParams(path.split('?')[1]);assert.equal(q.get('tree'),'true');assert.equal(q.get('sort'),'sort');assert.equal(q.get('layout'),'admin-layout-model');
   return {data:flat?chosen:page?[{...page,children:chosen.filter(r=>r!==page)}]:[]};
  }
  if(path.startsWith('desktopRoutes:getAccessible?')){
   const q=new URLSearchParams(path.split('?')[1]),uid=JSON.parse(q.get('filter')).schemaUid;assert.equal(q.get('layout'),'admin-layout-model');
   if(denied.includes(uid))throw Object.assign(Error('forbidden'),{status:403});
   let row=chosen.find(r=>r.schemaUid===uid);
   if(wrongParent&&uid==='paperjrntab1')row={...row,parentId:'99'};
   return {data:row||null};
  }
  if(path==='roles:check')return {data:acl};
  return {data:[{id:2,name:'Склад'}]};
 };
}
test('real document_clerk all-scope ACL permits journal and general letters, preserving object/role limits',async()=>{
 const req={kind:'journal',user:actor,role:'document_clerk',get:nativeFixture()};
 const allowed=await P.access(req);assert.equal(allowed.write,true);assert.equal(allowed.global,true);assert.equal(allowed.remove,true);
 assert.equal(allowed.can(2),true);assert.equal(allowed.can(99),false);assert.equal(allowed.can(null),true);
 assert.equal((await P.access({...req,kind:'outgoing'})).journalVisible,true);
 assert.equal((await P.access({...req,role:'object_manager'})).global,false);
 assert.equal((await P.access({...req,user:{...actor,crmReadOnly:true}})).write,false);
 const scoped=structuredClone(clerkAcl);scoped.actions['forming_contracts:view']={own:false,filter:{object_id:2}};
 assert.equal((await P.access({...req,get:nativeFixture({acl:scoped})})).global,false);
 const own=structuredClone(clerkAcl);own.actions['rental_contracts:view']={own:true,filter:{}};
 assert.equal((await P.access({...req,get:nativeFixture({acl:own})})).global,false);
 const missing=structuredClone(clerkAcl);delete missing.actions['completed_contracts:view'];
 assert.equal((await P.access({...req,get:nativeFixture({acl:missing})})).global,false);
 const strategy={resources:[],strategy:{actions:['view']}};
 assert.equal((await P.access({...req,get:nativeFixture({acl:strategy})})).global,true);
 await assert.rejects(P.access({...req,get:nativeFixture({acl:{actions:{}}})}),{status:403});
});
test('HTTP list redacts an issuer not readable by the current role, and does not leak rows from other objects',async()=>{
 const db=P.createStore(':memory:'),writer={...all,entities:new Map([[11,'ООО скрытое'],[22,'ООО видимое']])};
 try{
  db.save('outgoing',writer,{...letter,object_id:1,sender_entity_id:22},5);
  db.save('outgoing',writer,{...letter,object_id:2,sender_entity_id:11},5);
  const acl={...clerkAcl,resources:[...clerkAcl.resources,'crm_legal_entities'],actions:{...clerkAcl.actions,'crm_legal_entities:view':{fields:['id','name'],filter:{}}}};
  const get=nativeFixture({acl});
  let response;
  const handler=require('../requests-service/paperwork-http')({
   nbUrl:'https://fixture.invalid',store:()=>db,send:(_res,status,value)=>{response={status,value};},
   fetchImpl:async(url,params)=>{assert.equal(params.headers['X-Role'],'object_manager');assert.equal(params.headers.Authorization,'Bearer fixture');
    const u=new URL(url),path=u.pathname.slice(5)+u.search;
    if(path.startsWith('crm_legal_entities:list'))return Response.json({data:[{id:22,name:'ООО видимое'}]});
    return Response.json(await get(path));}
  });
  const call=query=>handler({url:'/paperwork/outgoing'+query,headers:{'x-role':'object_manager'},method:'GET'},null,'/paperwork/outgoing',{user:actor,token:'fixture'});
  await call('');assert.equal(response.status,200);assert.equal(response.value.total,1);
  const row=response.value.rows[0];assert.equal(row.sender_hidden,true);
  assert(!Object.hasOwn(row,'sender_entity_id'));assert(!JSON.stringify(row).includes('ООО скрытое'));
  await assert.rejects(call('?sender=11'),{status:403});
 }finally{db.close();}
});
test('native exact route fallback is authenticated; missing/denied/foreign-parent tabs remain inaccessible',async()=>{
 const req={kind:'journal',user:actor,role:'document_clerk',get:nativeFixture()};
 const calls=[],report=[];
 assert.equal((await P.access({...req,get:nativeFixture({flat:true,calls})})).write,true);
 assert.equal(calls.filter(s=>s.startsWith('desktopRoutes:getAccessible?')).length,3);
 for(const blocked of fixtureMenu.slice(0,3)){
  await assert.rejects(P.access({...req,get:nativeFixture({allowed:fixtureMenu.filter(r=>r!==blocked)}),report:(stage,status)=>report.push([stage,status])}),{status:403});
 }
 assert.deepEqual(report,[['routes',403],['routes',403],['routes',403]]);
 await assert.rejects(P.access({...req,get:nativeFixture({flat:true,denied:['paperjrntab1']})}),{status:403});
 await assert.rejects(P.access({...req,get:nativeFixture({flat:true,wrongParent:true})}),{status:403});
 await assert.rejects(P.access({...req,role:'admin'}),{status:403});
});

test('contract lookup handles ambiguity, caller-denied collections, wrong object',async()=>{
 const row={...data,kind:'journal'},a={...all,get:async path=>{const type=path.split(':')[0];if(type==='completed_contracts')throw Object.assign(Error(),{status:403});return {data:type==='forming_contracts'?[{id:14,contract_number:'K/1',object_id:1},{id:18,contract_number:'K/1',object_id:2}]:[]};}};
 await P.links(a,[row]);assert.equal(row.href,'/admin/b5znz7yxpy3?open=forming:14');
 await P.links({...a,get:async()=>({data:[{id:14,contract_number:'K/1',object_id:1}]})},[row]);assert.equal(row.href,null);
});
