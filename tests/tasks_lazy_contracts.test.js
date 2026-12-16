const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const src = fs.readFileSync(require('node:path').join(__dirname, '../src/crm-tasks.js'), 'utf8');
test('task list starts before contract lookup; detail and form use independently scoped reads', async () => {
  const calls = [];
  let allowed = true, settle, pending = false;
  const tk = {me:{id:5}};
  const ctx = {api:{auth:{role:'fixture'},resource(name){return {list:async()=>{calls.push(name);return [{id:1}];}};},
    request(query) { calls.push(query); return pending ? new Promise(resolve=>{settle=resolve;}) : Promise.resolve([{id:3}]); }}};
  const api = vm.runInNewContext(src.slice(src.indexOf('async function tkRelated'),src.indexOf('async function tkParticipantAction'))
    + '\n({tkLoad,tkContracts})',{tk,ctx,tkToken:()=> 'synthetic',crmCanRequest:async resource=>resource!=='rental_contracts'||allowed,
      tkRows:rows=>rows??[],tkEmpOfUser:()=>null});
  await api.tkLoad();
  assert.deepEqual(calls.map(c=>c.url||c),['crm_tasks','users:list','contract_objects:list','crm_employees:list']);
  assert.equal(tk.data.tasks[0].id,1);
  allowed=false; assert.equal((await api.tkContracts({id:3})).length,0);
  assert.equal(calls.length,4);
  allowed=true;
  await api.tkContracts({object_name:'Fixture A'});
  assert.equal(calls[4].params.filter.object_name,'Fixture A');
  pending=true;
  const slow=api.tkContracts({id:3});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls[5].params.filter.id,3);
  ctx.api.auth.role='another-fixture-role';
  settle([{id:3,tenant_name:'Synthetic'}]);
  assert.equal((await slow).length,0);
});
