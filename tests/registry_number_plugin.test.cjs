'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {install,identity}=require('../plugins/user-access/registry-numbers');
function fixture({scope=true,can=true,readOnly=false}={}){
 const q=[],handlers={},headers={},binds=[];let middleware;
 const db={sequelize:{query:async(sql,opts)=>{q.push(sql);binds.push(opts);}},on:(name,fn)=>{handlers[name]=fn;},getRepository:()=>({findOne:async opt=>{assert.deepEqual(opt.filter,{created_by_id:8});assert.equal(opt.filterByTk,6);return scope?{id:6}:null;}})};
 const app={db,resourceManager:{use:fn=>middleware=fn}};
 install(app,async()=>readOnly);
 const requestHeaders={'X-KN-Move-To':'rental_contracts'};
 const ctx={state:{currentUser:{id:8},currentRoles:['clerk']},action:{resourceName:'draft_contracts',actionName:'get',params:{filterByTk:6}},
 acl:{resolveActionParams:async()=>({can,mergedParams:{filter:{created_by_id:8}}})},can:()=>can,
 get:k=>requestHeaders[k],set:(k,v)=>headers[k]=v,throw:(status,message,p)=>{throw Object.assign(new Error(message),{status},p)}};
 const read=async()=>{ctx.body={id:6,contract_number:'TEST'}};
 return {q,binds,requestHeaders,headers,handlers,ctx,read,run:next=>middleware(ctx,next??read)};
}
test('ticket only after native GET, actor, scope, source destroy and destination create',async()=>{
 for(const denied of [{scope:false},{can:false},{readOnly:true}]){
   const f=fixture(denied);await assert.rejects(f.run(),{status:403});assert.equal(f.q.length,0);
 }
 const f=fixture();await assert.rejects(f.run(async()=>f.ctx.throw(404,'missing')),{status:404});
 await f.run(async()=>{f.ctx.body={id:7,contract_number:'TEST'}});assert.equal(f.q.length,0);
 await f.run(async()=>{f.ctx.body={id:6}});assert.equal(f.q.length,0);
 f.requestHeaders['X-KN-Move-To']='completed_contracts';await f.run();assert.equal(f.q.length,0);
 f.requestHeaders['X-KN-Move-To']='rental_contracts';await f.run();
 assert.equal(f.headers['Cache-Control'],'private, no-store');assert.match(f.headers['X-KN-Move-Ticket'],/^[\da-f-]{36}$/);
 assert.deepEqual(f.binds[1].bind.slice(1),[8,'["clerk"]','draft_contracts',6,'rental_contracts']);
});
test('native creation remains permission gated and requires the actual write transaction',async()=>{
 const f=fixture();await f.run();f.requestHeaders['X-KN-Move-Ticket']=f.headers['X-KN-Move-Ticket'];
 const hook=f.handlers['rental_contracts.beforeCreate'];
 await assert.rejects(hook({}, {context:f.ctx,transaction:{}}),/KN_CONTRACT_MOVE_INVALID/);
 f.ctx.action={actionName:'create',resourceName:'rental_contracts'};
 await assert.rejects(hook({}, {context:f.ctx}),/KN_CONTRACT_MOVE_INVALID/);
 const tx={id:1};await hook({},{context:f.ctx,transaction:tx});
 assert.deepEqual(f.binds.at(-1),{bind:[f.headers['X-KN-Move-Ticket'],'8','["clerk"]'],transaction:tx,logging:false});
 delete f.requestHeaders['X-KN-Move-Ticket'];await hook({},{});assert.equal(f.q.length,3);
 assert.deepEqual(identity({state:{currentUser:{id:9},currentRoles:['z','a','a']}}),[9,'["a","z"]']);
});
test('duplicate response contains no source, object, counterparty or contract ID',async()=>{
 const f=fixture();f.ctx.action.actionName='create';
 await assert.rejects(f.run(async()=>{throw Object.assign(new Error('sensitive SQL'),{original:new Error('KN_CONTRACT_NUMBER_EXISTS')})}),{status:409,message:'Этот номер договора уже используется. Укажите другой номер.',code:'KN_CONTRACT_NUMBER_EXISTS'});
 await assert.rejects(f.run(async()=>{throw new Error('ordinary error')}),/ordinary error/);
});
