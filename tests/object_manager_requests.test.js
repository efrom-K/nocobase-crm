'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const policy = require('../requests-service/rules');

test('strict request scope is opted into only for sole object managers', () => {
  assert.equal(policy.isSoleObjectManager({knowledgeAudiences:['object_manager']}), true);
  for (const knowledgeAudiences of [[],['chief_manager'],['object_manager','crm_test'],['object_manager','admin'],undefined]) {
    assert.equal(policy.isSoleObjectManager({knowledgeAudiences}), false);
  }
  assert.deepEqual(policy.assignedObjectFilter('33'), {$or:[{manager_user_id:33},{senior_user_id:33}]});
  assert.deepEqual(policy.assignedObjectFilter(undefined), {id:{$in:[]}});
});

test('assigned object fixtures see exact assigned names; outsiders and unmatched records stay out', () => {
  for (const [i, count] of [1,2,4].entries()) {
    const id=101+i;
    const own=Array.from({length:count}, (_, k) => ({name:'Own '+k,[k%2?'senior_user_id':'manager_user_id']:id}));
    const objects=[...own,{name:'Foreign',manager_user_id:999},{name:'',manager_user_id:id},own[0]];
    const {object_name:{$in:names}}=policy.assignedRequestFilter(objects,id);
    assert.deepEqual(names, own.map(row=>row.name));
    assert.deepEqual(policy.assignedRequestFilter(objects,800), {object_name:{$in:[]}});
    assert.equal(policy.manageObject(id,{manager_user_id:999}),false);
  }
});

test('participant scope for decisions does not accept a missing identity', () => {
  const id=108;
  for (const field of ['author_id','responsible_id','accept_user_id','dept_user_id']) assert.ok(policy.requestParticipant(id,{[field]:id}));
  assert.equal(policy.requestParticipant(id,{responsible_id:999}),false);
  assert.equal(policy.requestParticipant(null,{}),false);
});

test('actual actions handler filters privileged request lookup first and projects participant decisions only', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const path = require('node:path');
  const source = fs.readFileSync(path.resolve(__dirname, '../requests-service/server.js'), 'utf8');
  const begin = source.indexOf('async function objectManagerRequestFilter');
  const end = source.indexOf('async function create(user, body)', begin);
  assert.ok(begin > 0 && end > begin);
  const calls = [];
  let zeroObjects = false;
  const objects = [{name:'Assigned', manager_user_id:101}, {name:'NotAssigned', manager_user_id:999}];
  const requests = [
    {id:11, object_name:'Assigned', status:'new', responsible_id:101},
    {id:12, object_name:'Assigned', status:'new', responsible_id:202},
    {id:13, object_name:'NotAssigned', status:'new', responsible_id:101},
  ];
  const pending = [11,12,13].map(request_id=>({request_id,status:'pending'}));
  const clone = value=>JSON.parse(JSON.stringify(value));
  const scope = vm.runInNewContext(source.slice(begin,end) + '\nacts', {
    managerRequestScope:policy, q: obj=>encodeURIComponent(JSON.stringify(obj)),
    R:{OPEN:['new'],actions:()=>[]},
    refs:async()=>({depts:{}}), doneByOf:async()=>({}), seniorsFor:async()=>new Map(), ctxFor:()=>({}),
    list:async (resource,query)=>{
      const filter=JSON.parse(new URLSearchParams(query).get('filter'));
      calls.push({resource,filter});
      if(resource==='contract_objects') return zeroObjects ? [] : objects;
      if(resource==='object_requests') return filter.object_name ? requests.filter(row=>filter.object_name.$in.includes(row.object_name)) : requests;
      if(resource==='request_approvals') return filter.request_id ? pending.filter(row=>filter.request_id.$in.includes(row.request_id)) : pending;
      throw Error('unexpected resource in synthetic fixture');
    },
  });
  const actor={id:101,knowledgeAudiences:['object_manager']};
  const page=await scope(actor);
  assert.deepEqual(Object.keys(page.acts),['11','12']);
  assert.deepEqual(clone(page.pending).map(p=>p.request_id),[11]);
  assert.deepEqual(calls.map(x=>x.resource),['contract_objects','object_requests','request_approvals']);
  assert.deepEqual(calls[1].filter.object_name,{$in:['Assigned']});
  assert.deepEqual(calls[2].filter.request_id,{$in:[11,12]});
  calls.length=0; zeroObjects=true;
  const empty=await scope(actor);
  assert.deepEqual(clone(empty.acts),{});
  assert.deepEqual(clone(empty.pending),[]);
  assert.deepEqual(calls.map(x=>x.resource),['contract_objects']);
  calls.length=0;
  const unaffected = await scope({id:202,knowledgeAudiences:['chief_manager']});
  assert.deepEqual(Object.keys(unaffected.acts),['11','12','13']);
  assert.deepEqual(clone(unaffected.pending).map(r=>r.request_id),[11,12,13]);
  assert.deepEqual(calls.map(x=>x.resource),['object_requests','request_approvals']);
  assert.equal(calls[0].filter.object_name,undefined);
  assert.equal(calls[1].filter.request_id,undefined);

});
