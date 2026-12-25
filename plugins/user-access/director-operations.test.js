'use strict';
const {test}=require('node:test');const assert=require('node:assert/strict');
const {createDirectorOperations,expenseTransition,markInput,isDirectorSession}=require('./director-operations');
const day='2026-12-25', state={currentRoles:['company_director'],currentUser:{id:5,nickname:'Synthetic director'}};
const required={crm_aho_expenses:['id','status','author_id','title','sent_on','approved_on','approved_by','decision_note','paid_on','docs_on','handed_on'],crm_skud_marks:['id','employee_id','day','time','comment','excused','remote'],crm_employees:['id','status']};
function fixture(opts={}){
 const calls=[],notices=[];let record={id:1,status:'new',author_id:8,title:'Synthetic invoice'},mark=null,audits=[];
 const db={getRepository(name){assert.equal(name,'task_notifications');return {create:async input=>notices.push(input.values)}},sequelize:{async transaction(fn){const backup=structuredClone({record,mark,audits});try{return await fn({id:'tx'})}catch(e){({record,mark,audits}=backup);throw e}},async query(sql,{bind,transaction}){
   assert.equal(transaction.id,'tx');calls.push({sql,bind});
   if(sql.includes('FROM "rolesUsers"'))return [opts.readonly||opts.unassigned?[]:[{}]];
   if(sql.includes('FROM "dataSourcesRolesResources"'))return [opts.removed===bind[0]?[]:[{usingActionsConfig:true,scopeId:opts.scoped===bind[0]?1:null,fields:opts.partial===bind[0]?required[bind[0]].slice(1):required[bind[0]]}]];
   if(sql.includes('FROM app_settings'))return [[{value:'5'}]];
   if(sql.includes('to_regclass'))return [[{ready:true}]];
   if(sql.includes('FROM crm_aho_expenses'))return [record?[{...record}]:[]];
   if(sql.includes('SELECT EXISTS'))return [[{present:!opts.noInvoice}]];
   if(sql.startsWith('UPDATE crm_aho_expenses')){const keys=[...sql.matchAll(/"(\w+)"=\$(\d+)/g)].map(m=>[m[1],Number(m[2])-1]);for(const[k,i]of keys)record[k]=bind[i];return [[]]}
   if(sql.includes('FROM crm_employees WHERE'))return [opts.inactive?[]:[{id:2}]];
   if(sql.includes('FROM crm_skud_marks'))return [opts.duplicate?[{id:9},{id:10}]:mark?[{...mark}]:[]];
   if(sql.startsWith('INSERT INTO crm_skud_marks')){const keys=sql.split('"updatedAt",')[1].split(') VALUES')[0].replaceAll('"','').split(',');mark={id:9,employee_id:bind[0],day:bind[1]};keys.forEach((k,i)=>mark[k]=bind[i+2]);return [[{...mark}]]}
   if(sql.startsWith('UPDATE crm_skud_marks')){for(const m of sql.matchAll(/"(\w+)"=\$(\d+)/g))mark[m[1]]=bind[Number(m[2])-1];return [[{...mark}]]}
   if(sql.startsWith('INSERT INTO crm_director_aho_audit')){if(opts.auditError)throw Error('fixture audit failed');audits.push(bind);return [[]]}
   throw Error('Unexpected SQL '+sql);
 }}};return {api:createDirectorOperations(db,()=>day),calls,notices,get state(){return {record,mark,audits}}};
}
const transition=(api,step,expectedStatus,reason='')=>api.expenseStep(state,{id:1,step,expectedStatus,reason});
const change=(api,changes)=>api.skudMark(state,{employeeId:2,day,changes});
const forbidden=f=>assert.rejects(f,{status:403});
test('director options are only capability booleans; readonly/other/union/unassigned denied',async()=>{
 const f=fixture();assert.deepEqual(await f.api.options(state),{expenseWorkflow:true,skudCorrection:true,canApprove:true});
 assert.equal(isDirectorSession({...state,currentRoles:['company_director','hr']}),false);
 for(const actor of [{...state,currentRoles:['hr']},{...state,currentRoles:['company_director_readonly']},{...state,currentRoles:['company_director','hr']},{currentRoles:['company_director']}])await forbidden(f.api.options(actor));
 for(const opts of [{readonly:true},{unassigned:true}]){const x=fixture(opts);await forbidden(x.api.options(state));await forbidden(transition(x.api,'send','new'));await forbidden(change(x.api,{remote:true}));assert.equal(x.state.audits.length,0)}
});
test('future native ACL deny, scope or missing field fails closed for each action',async()=>{
 for(const coll of Object.keys(required))for(const kind of ['removed','scoped','partial']){
  const f=fixture({[kind]:coll}), options=await f.api.options(state);
  if(coll==='crm_aho_expenses'){assert.equal(options.expenseWorkflow,false);await forbidden(transition(f.api,'send','new'))}
  else{assert.equal(options.skudCorrection,false);await forbidden(change(f.api,{time:'09:10'}))}
  assert.equal(f.state.audits.length,0);assert.equal(f.state.mark,null);assert.equal(f.state.record.status,'new');
 }
});
test('expense status is ordered, assigned-only approval, invoice existence required, no payment action',async()=>{
 const f=fixture();await assert.rejects(transition(f.api,'paid','new'),{status:409});
 assert.deepEqual(await transition(f.api,'send','new'),{id:1,status:'approval'});assert.equal(f.notices[0].user_id,5);
 await assert.rejects(transition(f.api,'approve','new'),{status:409});
 await forbidden(f.api.expenseStep({...state,currentUser:{id:6}},{id:1,step:'approve',expectedStatus:'approval'}));
 assert.deepEqual(await transition(f.api,'approve','approval'),{id:1,status:'approved'});assert.equal(f.state.record.approved_by,'Synthetic director');
 await transition(f.api,'paid','approved');await transition(f.api,'docs','paid');await transition(f.api,'handed','docs');
 assert.equal(f.state.record.status,'handed');assert.equal(f.state.audits.length,5);
 assert.equal(f.calls.filter(c=>c.sql.startsWith('UPDATE crm_aho_expenses')).length,5);
 assert.ok(f.calls.every(c=>!c.sql.includes('payment_requests')));
 const missing=fixture({noInvoice:true});await assert.rejects(transition(missing.api,'send','new'),{status:409});assert.equal(missing.state.audits.length,0);
 const bad=fixture();await assert.rejects(bad.api.expenseStep(state,{id:1,step:'send',expectedStatus:'new',amount:100}),{status:400});
 assert.throws(()=>expenseTransition('approval','reject',{canApprove:true,reason:'',day}),{status:400});
});
test('manual correction only allowed fields, no future/raw/schedule, audit is atomic',async()=>{
 for(const input of [{employeeId:2,day,changes:{work_schedule:'09:00'}},{employeeId:2,day,changes:{time:'25:00'}},{employeeId:2,day:'2026-12-26',changes:{remote:true}},{employeeId:2,day:'2026-02-30',changes:{remote:true}}])assert.throws(()=>markInput(input,day),{status:400});
 const f=fixture();await change(f.api,{time:'09:20',comment:'Synthetic reason'});await change(f.api,{time:null,excused:true});
 assert.equal(f.state.mark.time,null);assert.equal(f.state.mark.excused,true);assert.equal(f.state.audits.length,2);
 const [entity,id,actor,action,before,after]=f.state.audits[1];assert.deepEqual([entity,id,actor,action],['skud_mark',9,5,'update']);assert.deepEqual(JSON.parse(before),{employee_id:2,day,time:'09:20',excused:null});assert.deepEqual(JSON.parse(after),{employee_id:2,day,time:null,excused:true});
 await change(f.api,{time:null});assert.equal(f.state.audits.length,2);
 const no=fixture({inactive:true});await assert.rejects(change(no.api,{remote:true}),{status:404});assert.equal(no.state.mark,null);
 const duplicate=fixture({duplicate:true});await assert.rejects(change(duplicate.api,{remote:true}),{status:409});assert.equal(duplicate.state.audits.length,0);
 const rollback=fixture({auditError:true});await assert.rejects(change(rollback.api,{remote:true}));assert.equal(rollback.state.mark,null);assert.equal(rollback.state.audits.length,0);
 const expenseRollback=fixture({auditError:true});await assert.rejects(transition(expenseRollback.api,'send','new'));assert.equal(expenseRollback.state.record.status,'new');assert.equal(expenseRollback.notices.length,0);
});
