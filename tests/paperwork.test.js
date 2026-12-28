'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../requests-service/paperwork');
const all={can:oid=>oid===null||[1,2].includes(oid),objects:new Map([[1,'Двор'],[2,'Склад']]),write:true,remove:true,global:true};
const scoped={can:oid=>oid===2,objects:new Map([[2,'Склад']]),write:false,remove:false,global:false};
const data={object_id:1,number:'K/1',day:'2026-12-25',party:{inn:'0000000000',tenant_name:'Пример'},summary:''};
const letter={...data,summary:'О проверке',scan:{name:'example.pdf',data:Buffer.from('%PDF-1.6').toString('base64')}};
test('reservation is atomic by object + number, supports dates and Cyrillic search',()=>{
 const db=P.createStore(':memory:');try{
 const key=db.save('journal',all,data,5);
 assert.throws(()=>db.save('journal',all,{...data,number:' k/1 '},5),{status:409});
 db.save('journal',all,{...data,object_id:2},5);
 for(const day of ['2026-02-31','31.12.26','today'])assert.throws(()=>db.save('journal',all,{...data,day},5),{status:400});
 assert.equal(db.browse('journal',scoped,new URLSearchParams({q:'примеР'})).total,1);
 assert.throws(()=>db.save('journal',scoped,data,5),{status:403});
 assert.throws(()=>db.get(key,'journal',scoped),{status:404});
 const prior=db.get(key,'journal',all);db.save('journal',all,{...data,number:'K/2',version:prior.version},5,prior);
 assert.throws(()=>db.save('journal',all,{...data,version:prior.version},5,prior),{status:409});
 }finally{db.close();}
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
test('auth requires selected membership, original route+tab+new tab, write grants & user mode',async()=>{
 const menu=['b5znz7yxpy3','n3u0ryxmh0a','paperjrntab1'],user={id:1,knowledgeAudiences:['document_clerk','object_manager']};
 const make=(r=menu,can=true)=>async p=>p.startsWith('desktopRoutes')?{data:r.map(schemaUid=>({schemaUid}))}:p==='roles:check'?{data:{actions:{'forming_contracts:view':{},...(can?{'forming_contracts:update':{}}:{})}}}:{data:[{id:2,name:'Склад'}]};
 const req={kind:'journal',user,role:'document_clerk',get:make(),globalGrant:async()=>true};
 assert.equal((await P.access(req)).write,true);
 assert.equal((await P.access({...req,role:'object_manager'})).global,false);
 assert.equal((await P.access({...req,user:{...user,crmReadOnly:true}})).write,false);
 assert.equal((await P.access({...req,get:make(menu,false)})).write,false);
 assert.equal((await P.access({...req,globalGrant:async()=>false})).global,false);
 await assert.rejects(P.access({...req,get:async path=>path==='roles:check'?{data:{actions:{}}}:make()(path)}),{status:403});
 for(const blocked of menu)await assert.rejects(P.access({...req,get:make(menu.filter(r=>r!==blocked))}),{status:403});
 await assert.rejects(P.access({...req,role:'admin'}),{status:403});
});
test('contract lookup handles ambiguity, caller-denied collections, wrong object',async()=>{
 const row={...data,kind:'journal'},a={...all,get:async path=>{const type=path.split(':')[0];if(type==='completed_contracts')throw Object.assign(Error(),{status:403});return {data:type==='forming_contracts'?[{id:14,contract_number:'K/1',object_id:1},{id:18,contract_number:'K/1',object_id:2}]:[]};}};
 await P.links(a,[row]);assert.equal(row.href,'/admin/b5znz7yxpy3?open=forming:14');
 await P.links({...a,get:async()=>({data:[{id:14,contract_number:'K/1',object_id:1}]})},[row]);assert.equal(row.href,null);
});
