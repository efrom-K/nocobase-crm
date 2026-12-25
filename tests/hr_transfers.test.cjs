'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{test}=require('node:test');
const {service,Problem}=require('../plugins/hr-transfers/service');
const fixture=fs.readFileSync(path.join(__dirname,'hr_transfer_fixture.sql'),'utf8'),up=fs.readFileSync(path.join(__dirname,'../plugins/hr-transfers/up.sql'),'utf8');
const {PGlite}=require('@electric-sql/pglite');
const role=(name,id)=>({state:{currentUser:{id},currentRoles:[name]}}),hr=role('hr',101),admin=role('admin',102),aho=role('aho',103),root=role('root',104);
const code=status=>e=>e instanceof Problem&&e.status===status;
test('transaction, current permissions, no historical backfill, idempotent transfer, private data isolation',async()=>{
 const pg=new PGlite();await pg.exec(fixture);await pg.exec(up);
 const sql=async(q,b=[],tx=pg)=>(await tx.query(q,b)).rows;
 const db={sequelize:{query:async(q,{bind,transaction})=>[await sql(q,bind,transaction||pg)],transaction:fn=>pg.transaction(fn)}};
 const svc=service({db});
 let o=await svc.options(hr,1);assert.equal(o.allowTransfer,true);assert.equal(o.entityName,'QA company A');assert.deepEqual(o.suggestions,['QA candidate','QA roster same','QA same-company position']);
 assert.equal((await svc.options(admin,1)).allowTransfer,true);
 assert.equal((await svc.history(hr,1)).events.length,0);assert.equal((await svc.history(hr,1)).facts.length,2);
 for(const c of [aho,root,role('hr',103),{state:{}}]){await assert.rejects(svc.options(c,1),e=>[401,403].includes(e.status));await assert.rejects(svc.history(c,1),e=>[401,403].includes(e.status));}
 for(const i of [3,4,6]){const opt=await svc.options(hr,i);assert.equal(opt.allowTransfer,true);assert.equal(opt.scope,i===3?'shared':i===4?'unassigned':'single');if(i!==6)assert.deepEqual(opt.suggestions,[]);const before=(await sql("SELECT to_jsonb(e)-ARRAY['position','updatedAt'] AS e FROM crm_employees e WHERE id=$1",[i]))[0].e;const payload={employeeId:i,entityId:opt.entityId,expectedVersion:opt.version,newPosition:'QA transfer '+i,requestId:crypto.randomUUID()};await assert.rejects(svc.issue(hr,{...payload,entityId:i===4?10:null}),code(409));assert.equal((await svc.issue(hr,payload)).ok,true);assert.deepEqual((await sql("SELECT to_jsonb(e)-ARRAY['position','updatedAt'] AS e FROM crm_employees e WHERE id=$1",[i]))[0].e,before);assert.equal((await svc.history(hr,i)).events[0].kind,'transfer');}assert.equal((await svc.options(hr,5)).allowTransfer,false);
 await sql('INSERT INTO crm_readonly_users VALUES(102)');assert.equal((await svc.options(admin,1)).allowTransfer,false);await sql('DELETE FROM crm_readonly_users WHERE user_id=102');
 const send=(custom={})=>({...{employeeId:1,entityId:10,expectedVersion:o.version,newPosition:'QA transferred',comment:'QA order',requestId:crypto.randomUUID()},...custom});
 await assert.rejects(svc.issue(hr,send({entityId:20})),code(409));await assert.rejects(svc.issue(hr,send({department:'QA other'})),code(422));await assert.rejects(svc.issue(hr,send({newPosition:'QA old'})),code(422));await assert.rejects(svc.issue(aho,send()),code(403));
 const before=(await sql('SELECT to_jsonb(e)-ARRAY[\'position\',\'updatedAt\'] AS e FROM crm_employees e WHERE id=1'))[0].e;
 const request=send();assert.equal((await svc.issue(hr,request)).ok,true);assert.equal((await svc.issue(hr,request)).ok,true);await assert.rejects(svc.issue(hr,send({newPosition:'QA stale'})),code(409));await assert.rejects(svc.issue(admin,request),code(409));
 const after=(await sql('SELECT to_jsonb(e)-ARRAY[\'position\',\'updatedAt\'] AS e FROM crm_employees e WHERE id=1'))[0].e;assert.deepEqual(after,before);
 let result=await svc.history(admin,1);assert.equal(result.events.length,1);assert.equal(result.events[0].kind,'transfer');assert.equal(Number(result.events[0].actor_id),101);assert.equal(result.events[0].author_name,'QA HR');assert.deepEqual(result.events[0].changes,[{field:'position',before:'QA old',after:'QA transferred'}]);assert.equal(result.events[0].comment,'QA order');
 // Actual ordinary CRM writes with an actor in the same transaction, as done by the before hook.
 await pg.transaction(async tx=>{await sql("SELECT set_config('kn_hr.actor_id','102',true)",[],tx);await sql("UPDATE crm_employees SET department='QA renamed',phone='QA-NEW-PHONE',\"updatedAt\"=clock_timestamp() WHERE id=1",[],tx);await sql("UPDATE crm_hr_private SET passport='QA-NEW-PASSPORT',\"updatedAt\"=clock_timestamp() WHERE employee_id=1",[],tx);});
 result=await svc.history(hr,1);assert.equal(result.events.length,4);assert.equal(result.events.filter(x=>x.kind==='private_changed').length,2);assert.equal(result.events.find(x=>x.kind==='card_changed').changes[0].after,'QA renamed');assert.ok(result.events.slice(0,3).every(x=>Number(x.actor_id)===102));
 const serialized=JSON.stringify(result);for(const canary of ['QA-PHONE-PRIVATE','QA-NEW-PHONE','QA-PASSPORT-CANARY','QA-NEW-PASSPORT','QA-HOME-CANARY'])assert.ok(!serialized.includes(canary));
 await sql("UPDATE crm_employees SET position='QA system',\"updatedAt\"=now() WHERE id=1");result=await svc.history(hr,1);assert.equal(result.events[0].kind,'card_changed');assert.equal(result.events[0].actor_id,null);
 await sql(`INSERT INTO "dataSourcesRolesResources" ("dataSourceKey","roleName",name,"usingActionsConfig") VALUES ('main','hr','crm_employees',true)`);await assert.rejects(svc.history(hr,1),code(403));await sql(`DELETE FROM "dataSourcesRolesResources"`);
 const rollback=fs.readFileSync(path.join(__dirname,'../plugins/hr-transfers/rollback.sql'),'utf8');await pg.exec(rollback);assert.equal((await sql('SELECT count(*)::int AS n FROM kn_hr_employee_history'))[0].n,8);
 await pg.close();
});

test('all entity links are versioned; stale shared and unassigned requests are rejected',async()=>{
 const pg=new PGlite();await pg.exec(fixture);await pg.exec(up);
 const db={sequelize:{query:async(q,{bind,transaction})=>[(await (transaction||pg).query(q,bind)).rows],transaction:fn=>pg.transaction(fn)}};const svc=service({db});
 for(const [employeeId,change] of [[3,"extra_le_ids='[20,10]'"],[4,'legal_entity_id=10']]){
  const o=await svc.options(hr,employeeId);const request={employeeId,entityId:o.entityId,expectedVersion:o.version,newPosition:'QA obsolete job',requestId:crypto.randomUUID()};
  await pg.exec(`UPDATE crm_employees SET ${change} WHERE id=${employeeId}`);await assert.rejects(svc.issue(hr,request),code(409));
  assert.ok(!(await svc.history(hr,employeeId)).events.some(r=>r.kind==='transfer'));
 }await pg.close();
});


test('director requires active membership, exact unscoped grants and respects individual readonly',async()=>{
 const pg=new PGlite();await pg.exec(fixture);await pg.exec(up);
 const sql=async(q,b=[],tx=pg)=>(await tx.query(q,b)).rows;
 const db={sequelize:{query:async(q,{bind,transaction})=>[await sql(q,bind,transaction||pg)],transaction:fn=>pg.transaction(fn)}};
 const svc=service({db}),director=role('company_director',105),readOnly=role('company_director',106);
 const opt=await svc.options(director,1);assert.equal(opt.allowTransfer,true);assert.ok(opt.suggestions.includes('QA roster same'));assert.ok(!opt.suggestions.includes('QA roster other'));
 assert.equal((await svc.options(readOnly,1)).allowTransfer,false);assert.equal((await svc.history(readOnly,1)).facts.length,2);
 const payload={employeeId:1,entityId:10,expectedVersion:opt.version,newPosition:'QA director transfer',comment:'QA director order',requestId:crypto.randomUUID()};
 for(const c of [readOnly,role('company_director',103),role('aho',105),root])await assert.rejects(svc.issue(c,payload),code(403));
 for(const c of [role('company_director',103),role('aho',105)])await assert.rejects(svc.history(c,1),code(403));
 // Unrelated or scoped roster entries never appear as suggestions.
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=22 WHERE "rolesResourceId"=1053`);
 assert.equal((await svc.options(director,1)).allowTransfer,true);assert.ok(!(await svc.options(director,1)).suggestions.includes('QA roster same'));
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null WHERE "rolesResourceId"=1053`);
 // The entire historical field set is required, not just visible position.
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields=fields-'rate' WHERE "rolesResourceId"=1051 AND name='view'`);
 await assert.rejects(svc.history(director,1),code(403));await assert.rejects(svc.options(director,1),code(403));
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields=fields||'"rate"'::jsonb WHERE "rolesResourceId"=1051 AND name='view'`);
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=99 WHERE "rolesResourceId"=1051 AND name='view'`);
 await assert.rejects(svc.history(director,1),code(403));await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null WHERE "rolesResourceId"=1051 AND name='view'`);
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields='["id"]' WHERE "rolesResourceId"=1052`);
 await assert.rejects(svc.history(director,1),code(403));await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields='["id","name"]' WHERE "rolesResourceId"=1052`);
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields='["department"]' WHERE "rolesResourceId"=1051 AND name='update'`);
 assert.equal((await svc.options(director,1)).allowTransfer,false);await assert.rejects(svc.issue(director,payload),code(403));
 await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET fields='["position"]',"scopeId"=88 WHERE "rolesResourceId"=1051 AND name='update'`);
 await assert.rejects(svc.issue(director,payload),code(403));await pg.exec(`UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null WHERE "rolesResourceId"=1051 AND name='update'`);
 const before=(await sql("SELECT to_jsonb(e)-ARRAY['position','updatedAt'] AS e FROM crm_employees e WHERE id=1"))[0].e;
 assert.equal((await svc.issue(director,payload)).ok,true);
 assert.deepEqual((await sql("SELECT to_jsonb(e)-ARRAY['position','updatedAt'] AS e FROM crm_employees e WHERE id=1"))[0].e,before);
 const history=await svc.history(director,1);assert.equal(Number(history.events[0].actor_id),105);assert.equal(history.events[0].changes[0].after,'QA director transfer');
 for(const secret of ['QA-PHONE-PRIVATE','QA-PASSPORT-CANARY','QA-HOME-CANARY'])assert.ok(!JSON.stringify(history).includes(secret));
 assert.equal((await svc.history(readOnly,1)).events[0].kind,'transfer');
 // Fail closed on disabled config even when the role has global strategy permissions.
 await pg.exec(`UPDATE "dataSourcesRolesResources" SET "usingActionsConfig"=false WHERE id=1051; UPDATE roles SET strategy='{"actions":["view","update"]}' WHERE name='company_director'`);
 await assert.rejects(svc.history(director,1),code(403));assert.equal((await svc.options(hr,1)).allowTransfer,true);assert.equal((await svc.options(admin,1)).allowTransfer,true);
 await pg.close();
});
