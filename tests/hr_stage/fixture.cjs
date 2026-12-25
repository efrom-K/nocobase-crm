'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
if(process.env.DB_DATABASE!=='hr_fixture'||process.env.DB_HOST!=='pg'||process.env.INIT_ROOT_EMAIL!=='qa-hr-owner@example.org')throw Error('Not the isolated HR fixture');
const base='http://127.0.0.1/api/',mode=process.argv[2];let root;
async function request(action,opt={}){const headers={'X-Authenticator':'basic'};if(opt.token)headers.authorization='Bearer '+opt.token;if(opt.role)headers['X-Role']=opt.role;
 if(opt.body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+action,{redirect:'error',headers,method:opt.body!==undefined?'POST':'GET',body:opt.body!==undefined?JSON.stringify(opt.body):undefined,signal:AbortSignal.timeout(15000)});return {status:r.status,...await r.json().catch(()=>({}))};}
async function api(action,opt={}){const r=await request(action,{token:root,...opt});if(r.status>=300)throw Error(action.split('?')[0]+' HTTP '+r.status+' '+JSON.stringify(r.errors?.map(x=>String(x.message).slice(0,200))));return r.data;}
async function login(account,password){return (await api('auth:signIn',{body:{account,password},token:null})).token;}
const pass=process.env.INIT_ROOT_PASSWORD;
(async()=>{for(let i=0;i<100;i++){try{root=await login('qa-hr-owner@example.org',pass);if(root)break;}catch{}await new Promise(r=>setTimeout(r,2000));}assert.ok(root,'root session');
 if(mode==='seed'){
  const mk=async(name,fields)=>api('collections:create',{body:{name,title:name,autoGenId:true,createdAt:true,updatedAt:true,fields:Object.entries(fields).map(([field,type])=>({name:field,type,interface:type==='bigInt'?'integer':type==='dateOnly'?'date':type==='json'?'json':'input'}))}});
  await mk('crm_readonly_users',{user_id:'bigInt'});
  await mk('crm_legal_entities',{name:'string'});
  await mk('crm_staff_positions',{legal_entity_id:'bigInt',position:'string',department:'string'});
  await mk('crm_employees',{full_name:'string',position:'string',department:'string',legal_entity_id:'bigInt',extra_le_ids:'json',status:'string',employment_type:'string',hired_on:'dateOnly',started_on:'dateOnly',fired_on:'dateOnly',contract_until:'dateOnly',phone:'string',rate:'string',object_name:'string',work_schedule:'string',vacation_days:'integer',sout_id:'bigInt',note:'text'});
  await mk('crm_hr_private',{employee_id:'bigInt',passport:'string',reg_address:'text'});
  const co=await api('crm_legal_entities:create',{body:{name:'QA company A'}}),other=await api('crm_legal_entities:create',{body:{name:'QA company B'}});
  const emps=[];for(const [name,status,entity,extra,type='staff'] of [['QA Person One','active',co.id,[]],['QA Person Two','active',co.id,[],'self'],['QA Multi','active',co.id,[other.id]],['QA Missing','active',null,[],'external'],['QA Inactive','fired',co.id,[]]]){emps.push((await api('crm_employees:create',{body:{full_name:name,position:'QA previous',department:'QA depot',status,employment_type:type,legal_entity_id:entity,extra_le_ids:extra,hired_on:'2024-01-02',started_on:'2024-01-08',phone:'QA-TEST-PHONE',rate:'1'}})).id);}
  const priv=await api('crm_hr_private:create',{body:{employee_id:emps[0],passport:'QA-PRIVATE-CANARY',reg_address:'QA-ADDR-CANARY'}});
  await api('crm_staff_positions:create',{body:{legal_entity_id:co.id,position:'QA available job',department:'QA depot'}});
  await api('crm_staff_positions:create',{body:{legal_entity_id:other.id,position:'QA other company job',department:'QA depot'}});
  await api('roles:create',{body:{name:'hr',title:'QA HR',strategy:{actions:['view','create','update','destroy']},default:false,allowConfigure:false}});
  await api('roles:create',{body:{name:'aho',title:'QA office',strategy:{actions:[]},default:false,allowConfigure:false}});
  await api('roles:create',{body:{name:'company_director',title:'QA Director',strategy:{actions:[]},default:false,allowConfigure:false}});
  const hr=await api('users:create',{body:{username:'qa_hr',email:'qa-hr-editor@example.org',password:pass,nickname:'QA HR',roles:['hr']}});
  const admin=await api('users:create',{body:{username:'qa_admin',email:'qa-hr-admin@example.org',password:pass,nickname:'QA Admin',roles:['admin']}});
  await api('users:create',{body:{username:'qa_aho',email:'qa-hr-other@example.org',password:pass,nickname:'QA AHO',roles:['aho']}});
  await api('users:create',{body:{username:'qa_director',email:'qa-hr-director@example.org',password:pass,nickname:'QA Director',roles:['company_director']}});
  const ro=await api('users:create',{body:{username:'qa_director_ro',email:'qa-hr-director-ro@example.org',password:pass,nickname:'QA Director readonly',roles:['company_director']}});
  await api('crm_readonly_users:create',{body:{user_id:ro.id}});
  fs.writeFileSync('/tmp/hr-fixture-ids',JSON.stringify({co:co.id,other:other.id,emps,priv:priv.id,hr:hr.id,admin:admin.id}),{mode:384});
  console.log('PASS: isolated HR fixture seeded, no events backfilled');return;
 }
 if(mode!=='test')throw Error('usage seed|test');
 const ids=JSON.parse(fs.readFileSync('/tmp/hr-fixture-ids')),hr=await login('qa-hr-editor@example.org',pass),admin=await login('qa-hr-admin@example.org',pass),aho=await login('qa-hr-other@example.org',pass);
 const director=await login('qa-hr-director@example.org',pass),directorRO=await login('qa-hr-director-ro@example.org',pass);
 const staff=(path,body,token=hr,role='hr')=>api(path,{token,role,body});
 const get=(action,i,token=hr,role='hr')=>staff('crmHrTransfer:'+action+'?filterByTk='+i,undefined,token,role);
 const post=(body,token=hr,role='hr')=>request('crmHrTransfer:issue',{token,role,body});
 const h0=await get('history',ids.emps[0]);assert.equal(h0.events.length,0);assert.equal(h0.facts.length,2);
 const o=await get('options',ids.emps[0]);assert.equal(o.allowTransfer,true);assert.ok(o.suggestions.includes('QA available job'));assert.ok(!o.suggestions.includes('QA other company job'));
 assert.equal((await get('options',ids.emps[0],admin,'admin')).allowTransfer,true);
 assert.equal((await get('options',ids.emps[4])).allowTransfer,false);for(const [i,scope] of [[ids.emps[2],'shared'],[ids.emps[3],'unassigned']]){const opt=await get('options',i);assert.equal(opt.allowTransfer,true);assert.equal(opt.scope,scope);assert.deepEqual(opt.suggestions,[]);const before=await staff('crm_employees:get?filterByTk='+i);const input={employeeId:i,entityId:opt.entityId,expectedVersion:opt.version,newPosition:'QA common updated',requestId:crypto.randomUUID()};assert.equal((await post({...input,entityId:scope==='unassigned'?ids.co:null})).status,409);assert.equal((await post(input)).status,200);const after=await staff('crm_employees:get?filterByTk='+i);assert.equal(after.position,input.newPosition);for(const key of ['legal_entity_id','extra_le_ids','status','rate','employment_type','department','hired_on','started_on'])assert.deepEqual(after[key],before[key]);assert.equal((await get('history',i)).events[0].kind,'transfer');}
 for(const r of [{token:aho,role:'aho'},{token:root,role:'root'},{token:null}])for(const action of ['history','options'])assert.ok([401,403].includes((await request('crmHrTransfer:'+action+'?filterByTk='+ids.emps[0],r)).status));
 assert.ok([401,403].includes((await request('crmHrTransfer:history?filterByTk='+ids.emps[0],{token:aho,role:'hr'})).status));
 const payload={employeeId:ids.emps[0],entityId:ids.co,expectedVersion:o.version,newPosition:'QA transfer A',comment:'QA order',requestId:crypto.randomUUID()};
 assert.equal((await post({...payload,entityId:ids.other})).status,409);assert.equal((await post({...payload,department:'QA forbidded'})).status,422);
 // Concurrent operations on a single employee: exactly one version wins, the other is stale.
 const [a,b]=await Promise.all([post(payload),post({...payload,newPosition:'QA transfer B',requestId:crypto.randomUUID()})]);assert.deepEqual([a.status,b.status].sort(),[200,409]);
 let hist=await get('history',ids.emps[0]);assert.equal(hist.events.length,1);const winner=hist.events[0].changes[0].after;assert.ok(['QA transfer A','QA transfer B'].includes(winner));assert.equal(Number(hist.events[0].actor_id),Number(ids.hr));assert.equal(hist.events[0].author_name,'QA HR');
 // Native NocoBase CRUD uses the actor hook, not the dedicated transfer API.
 await staff('crm_employees:update?filterByTk='+ids.emps[0],{department:'QA changed department',phone:'QA-PHONE-NEW'});
 await staff('crm_hr_private:update?filterByTk='+ids.priv,{passport:'QA-PASSPORT-NEW'},admin,'admin');
 hist=await get('history',ids.emps[0]);assert.equal(hist.events.length,4);
 const change=hist.events.find(r=>r.kind==='card_changed');assert.equal(Number(change.actor_id),Number(ids.hr));assert.deepEqual(change.changes,[{field:'department',before:'QA depot',after:'QA changed department'}]);
 const priv=hist.events.filter(r=>r.kind==='private_changed');assert.deepEqual(priv.map(x=>Number(x.actor_id)).sort(),[Number(ids.hr),Number(ids.admin)].sort());assert.ok(priv.every(x=>x.changes.length===0));
 for(const canary of ['QA-PHONE-NEW','QA-TEST-PHONE','QA-PRIVATE-CANARY','QA-PASSPORT-NEW','QA-ADDR-CANARY'])assert.ok(!JSON.stringify(hist).includes(canary));
 const current=await staff('crm_employees:get?filterByTk='+ids.emps[0]);assert.equal(current.position,winner);assert.equal(String(current.legal_entity_id),String(ids.co));assert.equal(current.status,'active');assert.equal(current.rate,'1');
 const directorOpt=await get('options',ids.emps[1],director,'company_director');assert.equal(directorOpt.allowTransfer,true);assert.ok(directorOpt.suggestions.includes('QA available job'));
 assert.equal((await get('options',ids.emps[1],directorRO,'company_director')).allowTransfer,false);
 const dirInput={employeeId:ids.emps[1],entityId:directorOpt.entityId,expectedVersion:directorOpt.version,newPosition:'QA director position',requestId:crypto.randomUUID()};
 assert.equal((await post(dirInput,directorRO,'company_director')).status,403);assert.equal((await post(dirInput,director,'company_director')).status,200);
 const dirHistory=await get('history',ids.emps[1],directorRO,'company_director');assert.equal(dirHistory.events[0].changes[0].after,'QA director position');assert.equal(dirHistory.events[0].author_name,'QA Director');
 assert.ok([401,403].includes((await request('crmHrTransfer:history?filterByTk='+ids.emps[1],{token:aho,role:'company_director'})).status));
 const o2=await get('options',ids.emps[1],admin,'admin');assert.equal((await post({...payload,employeeId:ids.emps[1],expectedVersion:o2.version,requestId:crypto.randomUUID()},admin,'admin')).status,200);
 console.log('PASS actual NocoBase: HR/admin active roles, cross-company/other roles denied, atomic race, native actor attribution, safe private event and immutable association');
})().catch(err=>{console.error(err.message);process.exit(1);});
