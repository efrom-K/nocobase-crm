'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createTaskActions } = require('./tasks');

class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function setup(status = 'done', updateResult = [{status: 'closed'}]) {
  const writes = [];
  const task = {id: 8, status, title: 'Test', author_id: 2, executor_id: 3, controller_id: 4, observers: [{id: 5}]};
  const api = createTaskActions({
    ApiError, q: JSON.stringify,
    list: async collection => ({crm_tasks: [task], users: [{id: 6, nickname: 'Test user'}], attachments: []})[collection],
    nb: async (_method, path, data) => { writes.push({path, data}); return updateResult; }
  });
  return {run: (id, action, input, roles) => api({id, name: 'Test', ...roles}, {id: 8, action, ...input}), writes};
}

test('only the task author can add observers or reassign after submission', async () => {
  const {run, writes} = setup();
  for (const actor of [3, 4, 5, 7]) {
    await assert.rejects(run(actor, 'assign', {person: 'u6'}), {status: 403});
    await assert.rejects(run(actor, 'observe', {users: [6]}), {status: 403});
  }
  assert.equal(writes.length, 0);
  await run(2, 'observe', {users: [5, 6, 6]});
  assert.deepEqual(writes[0], {path: 'crm_tasks/8/observers:add', data: [6]});
  await run(2, 'assign', {person: 'u6'});
  assert.deepEqual(writes[3].data, {executor_id: 6, executor_name: 'Test user'});
});

test('an observer can comment but cannot write status history or link another attachment', async () => {
  const {run, writes} = setup();
  await assert.rejects(run(7, 'comment', {text: 'Hello'}), {status: 403});
  await assert.rejects(run(5, 'event', {kind: 'status', text: 'Changed'}), {status: 403});
  await assert.rejects(run(5, 'comment', {fileId: 19}), {status: 403});
  await run(5, 'comment', {text: ' Hello '});
  assert.deepEqual(writes[0].data, {task_id: 8, author_id: 5, author_name: 'Test', kind: 'comment', text: 'Hello', file_id: null});
  assert.deepEqual(writes.slice(1).map(x => x.data.user_id), [2, 3, 4]);
});

test('closed tasks reject changes to participants', async () => {
  const {run, writes} = setup('closed');
  await assert.rejects(run(2, 'observe', {users: [6]}), {status: 409});
  assert.equal(writes.length, 0);
});

test('a director can close a task they are not assigned to without other edit rights', async () => {
  for (const status of ['new', 'in_work', 'waiting', 'done']) {
    const {run, writes} = setup(status);
    await assert.rejects(run(9, 'close'), {status: 403});
    assert.equal(writes.length, 0);
    const director = {isDirector: true};
    const result = await run(9, 'close', {}, director);
    assert.equal(result.status, 'closed');
    assert.equal(result.closed_at, result.done_at);
    assert.match(writes[0].path, /filterByTk=8&filter=/);
    assert.equal(writes[1].data.author_id, 9);
    assert.equal(writes[1].data.kind, 'status');
    await assert.rejects(run(9, 'assign', {person: 'u6'}, director), {status: 403});
  }
});

test('closing a finished or concurrently updated task records no new history', async () => {
  for (const status of ['closed', 'cancelled']) {
    const {run, writes} = setup(status);
    await assert.rejects(run(9, 'close', {}, {isDirector: true}), {status: 409});
    assert.equal(writes.length, 0);
  }
  const {run, writes} = setup('done', []);
  await assert.rejects(run(9, 'close', {}, {isDirector: true}), {status: 409});
  assert.equal(writes.length, 1);
});

test('reopen uses native write permissions and targets just the checked occurrence', async () => {
  for (const status of ['done','closed','cancelled']) {
    for (const id of [2,4,8]) {
      const actions = [], logs = [];
      const task = {id:93,author_id:2,controller_id:4,executor_id:3,status};
      const run = createTaskActions({ApiError, q:JSON.stringify, list:async () => [task],
        nb:async (_m,path,data) => logs.push({path,data})});
      const result = await run({id,isAdmin:id===8},{id:93,action:'reopen',reason:' Проверить ',status},
        async (method,path,data) => {
          assert.equal(method,'POST');
          assert.match(path,/^crm_tasks:update\?filter=/);
          const filter = JSON.parse(path.split('=')[1]);
          assert.equal(filter.id,93);
          assert.equal(filter.status,status);
          if (id !== 8) assert.equal(filter[id===2 ? 'author_id' : 'controller_id'], id);
          actions.push(data);
          return [{id:93,...data}];
        });
      assert.deepEqual(result,{status:'in_work',closed_at:null,done_at:null,wait_reason:null});
      assert.deepEqual(actions,[result]);
      assert.equal(logs[0].data.text,'Вернул в работу: Проверить');
      assert.equal(logs[1].data.user_id,3);
    }
  }
});

test('reject unrelated, read-only, empty-reason and stale transitions before recording history', async () => {
  const calls = [];
  const run = createTaskActions({ApiError, q:JSON.stringify,
    list:async () => [{id:9,status:'closed',executor_id:3,author_id:2,controller_id:4,observers:[{id:5}]}],
    nb:async () => assert.fail('unexpected service write')});
  const update = async (...args) => { calls.push(args);return []; };
  const input = {id:9,status:'closed',action:'reopen',reason:'Проверить'};
  for (const user of [{id:3},{id:5},{id:6,isDirector:true},{id:2,readOnly:true},{id:4,readOnly:true}]) {
    await assert.rejects(run(user,input,update),{status:403});
  }
  await assert.rejects(run({id:7,isAdmin:true},{...input,role:'team'},update),{status:403});
  await assert.rejects(run({id:4},{...input,reason:' '},update),{status:400});
  await assert.rejects(run({id:4},{...input,status:'done'},update),{status:409});
  assert.equal(calls.length,0);
  await assert.rejects(run({id:4},input,update),{status:409});
  assert.equal(calls.length,1);
});

function fixture(seriesFile=':memory:') {
  const actor = {id:2,knowledgeAudiences:['staff_basic'],name:'Автор'};
  const task = {title:'Проверка', description:'Тест', kind:'Общая', urgency:'normal',
    executor_id:3,executor_name:'Исполнитель',controller_id:4,controller_name:'Проверяющий',
    author_id:30, status:'closed',object_name:'Объект', contract_id:8, due_date:'2028-01-31', observers:[4,5]};
  const input = {action:'series',repeat:'monthly',count:3, task, fileId:91, key:require('node:crypto').randomUUID()};
  const rows = [], events = [], notifications = [];
  const asActor = async (method,path,data) => {
    if (method === 'POST') {
      assert.equal(path,'crm_tasks:create');
      const row = {...data,id:12 + rows.length};
      rows.push(row);
      return row;
    }
    const filter = JSON.parse(path.split('&filter=')[1]);
    return (path.startsWith('crm_task_events:') ? events : rows).filter(row =>
      Object.entries(filter).every(([k,v])=>row[k]===v));
  };
  const make = () => createTaskActions({seriesFile, ApiError,q:JSON.stringify,
    list:async (resource,params) => {
      assert.equal(resource,'attachments');
      return params.includes('"createdById":2') && params.includes('"id":91') ? [{id:91}] : [];
    },
    nb:async (_,path,data) => {
      if (path === 'crm_task_events:create') events.push(data);
      else {
        assert.equal(path,'task_notifications:create');
        notifications.push(data);
      }
    }});
  return {actor,input,rows,events,notifications,asActor,make,run:make()};
}

test('dates stay anchored across leap day; the series retains assignments and sends only one notice per person', async () => {
  const f = fixture();
  for (let i=0;i<2;i++) assert.deepEqual(await f.run(f.actor,f.input,f.asActor),{id:12,count:3});
  assert.deepEqual(f.rows.map(r=>r.due_date),['2028-01-31','2028-02-29','2028-03-31']);
  assert.equal(f.rows.every(r=>r.status==='new' && r.author_id===2 && r.executor_id===3 && r.controller_id===4 &&
    r.contract_id===8 && r.object_name==='Объект' && r.observers.join(',')==='4,5'),true);
  assert.equal(new Set(f.rows.map(r=>r.source)).size,3);
  assert.deepEqual(f.events.map(e=>[e.task_id,e.file_id]),[[12,91],[13,91],[14,91]]);
  assert.deepEqual(f.notifications.map(n=>n.user_id),[3,4,5]);
  await assert.rejects(f.run(f.actor,{...f.input,count:4},f.asActor),{status:409});
});

test('replay after server restart recovers an ambiguous committed create without duplicating tasks',async t=>{
  const fs = require('node:fs'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'crm-tasks-fixture-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const f = fixture(path.join(dir,'state.sqlite'));
  await assert.rejects(f.run(f.actor,f.input,async (...args)=>{
    const row = await f.asActor(...args);
    if (row.id===13) throw Error('lost response');
    return row;
  }),{status:502});
  assert.equal(f.rows.length,2);
  assert.deepEqual(await f.make()(f.actor,f.input,f.asActor),{id:12,count:3});
  assert.equal(f.rows.length,3);
  assert.equal(f.events.length,3);
});

test('unknown outcome with no matching row never issues another create; a definite refusal can retry',async()=>{
  for (const status of [403,502]) {
    const f = fixture();
    await assert.rejects(f.run(f.actor,f.input,async ()=>{throw new ApiError(status,'blocked');}),{status});
    assert.equal(f.rows.length,0);
    if (status===403) await f.run(f.actor,f.input,f.asActor);
    else await assert.rejects(f.run(f.actor,f.input,f.asActor),{status:409});
    assert.equal(f.rows.length,status===403 ? 3 : 0);
  }
});

test('all supported cadences, bounds, permissions and attachment ownership',async()=>{
  for (const [repeat, second] of Object.entries({daily:'2028-02-01',weekly:'2028-02-07',biweekly:'2028-02-14',quarterly:'2028-04-30'})) {
    const f = fixture();
    await f.run(f.actor,{...f.input,repeat,count:24},f.asActor);
    assert.equal(f.rows.length,24);
    assert.equal(f.rows[1].due_date,second);
  }
  const f = fixture();
  for (const patch of [{repeat:'yearly'},{count:1},{count:25},{count:2.5},{key:'bad'},
    ...['2027-02-29','2099-12-31',''].map(due_date=>({task:{...f.input.task,due_date}}))]) {
    await assert.rejects(f.run(f.actor,{...f.input,...patch},f.asActor),{status:400});
  }
  await assert.rejects(f.run({...f.actor,readOnly:true,knowledgeAudiences:['guest']},f.input,f.asActor),{status:403});
  await assert.rejects(f.run(f.actor,{...f.input,fileId:85},f.asActor),{status:403});
  assert.equal(f.rows.length,0);
});

test('two concurrent submissions share a single series',async()=>{
  const f = fixture();
  const results = await Promise.allSettled([f.run(f.actor,f.input,f.asActor),f.run(f.actor,f.input,f.asActor)]);
  assert.deepEqual(results.map(r=> r.reason?.status || r.value.count),[3,409]);
  assert.equal(f.rows.length,3);
});

test('directory-only read mode does not remove independent native task rights', async () => {
  const f = fixture();
  await f.run({...f.actor,crmReadOnly:true},f.input,f.asActor);
  assert.equal(f.rows.length,3);
  const api = createTaskActions({ApiError, q:JSON.stringify, list:async () => [{id:9,status:'done',author_id:2}], nb:async () => {}});
  const result = await api({...f.actor,crmReadOnly:true},{action:'reopen',id:9,reason:'Проверить',status:'done'},
    async (_method, _path, values) => [{id:9,...values}]);
  assert.equal(result.status,'in_work');
});

test('director task creation history notifies actual recipients through service without arbitrary notice grants', async () => {
  const {run,writes}=setup('new');
  const input={kind:'create',text:'Task created',notifyCreated:true};
  await assert.rejects(run(3,'event',input,{isDirector:true}),{status:403});
  await assert.rejects(run(2,'event',input,{readOnly:true,knowledgeAudiences:['guest']}),{status:403});
  assert.equal(writes.length,0);
  await run(2,'event',input,{isDirector:true,knowledgeAudiences:['company_director']});
  assert.equal(writes[0].path,'crm_task_events:create');
  assert.equal(writes[0].data.author_id,2);
  assert.deepEqual(writes.slice(1).map(w=>[w.path,w.data.user_id,w.data.url]),[3,4,5].map(id=>['task_notifications:create',id,'/admin/tskpage01?open=task:8']));
});

test('read-only staff can record a new authored task and notify actual members, not outsiders', async () => {
  for (const role of ['company_director_readonly','crm_readonly']) {
    const {run,writes}=setup('new');
    await run(2,'event',{kind:'create',text:'Task created',notifyCreated:true},{readOnly:true,knowledgeAudiences:[role]});
    assert.equal(writes.length,4);
    await assert.rejects(run(2,'event',{kind:'status',text:'Changed',notifyCreated:true},{readOnly:true,knowledgeAudiences:[role]}),{status:403});
    assert.equal(writes.length,4);
  }
  for(const role of ['guest','anonymous','requests_service','mail_service','service']) {
    const {run,writes}=setup('new');
    await assert.rejects(run(2,'event',{kind:'create',text:'Task created',notifyCreated:true},{knowledgeAudiences:[role]}),{status:403});
    assert.equal(writes.length,0);
  }
});

test('read-only staff can create a recurring task through native ACL; existing tasks remain read-only',async()=>{
  for(const role of ['crm_readonly','company_director_readonly']){
    const f=fixture();
    await f.run({...f.actor,readOnly:true,knowledgeAudiences:[role]},f.input,f.asActor);
    assert.equal(f.rows.length,3);
    const {run,writes}=setup('new');
    for(const action of ['assign','observe','close','reopen','comment']) await assert.rejects(run(2,action,{}, {readOnly:true,knowledgeAudiences:[role],isDirector:true}),{status:403});
    assert.equal(writes.length,0);
  }
});
