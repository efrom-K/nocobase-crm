const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/crm-requests.js'), 'utf8');
const read = source.slice(source.indexOf('async function rqMe()'), source.indexOf('function rqIsBoss()'));
function fixture(src = read) {
  const calls = [], allows = [];
  let allowed = true, token = 'fixture', pause = null, known = true;
  const rq = { me: {id: 5} };
  const ctx = { api: { auth: { role: 'fixture' },
    resource(c) { return { list: async function(p) { calls.push([c, p]); return c === 'object_requests' ? [{ id: 1 }] : []; } }; },
    request(spec) {
      calls.push([spec.url, spec.params, spec.skipNotify]);
      if (pause) return new Promise(resolve => pause.push(resolve));
      if (spec.url === 'users:list' && !known) return Promise.reject({response:{status:403}});
      if (spec.url === 'rental_contracts:list') return Promise.resolve([{id: 3, object_name:'A'}, {id:4, object_name:'B'}]);
      if (spec.url === 'crm_departments:list') return Promise.resolve([{name:'Руководство компании'},{name:'Бухгалтерия'},{name:'Юристы'}]);
      return Promise.resolve([]);
    }
  } };
  const names = src.includes('function rqLookupScope') ? 'rqLoad,rqLookupScope,rqContractsForObject,rqDepartments' : 'rqLoad';
  const api = vm.runInNewContext(src + '\n({' + names + '})', {
    ctx, rq, rqRows: v => v || [], rqToken: () => token, rqIsAdmin: () => false,
    crmCanRequest: async c => { allows.push(c); return allowed; },
    crmObjectRequestVisible: () => true,
    rqSvc: async path => { calls.push([path]); return { acts:{1:['done']}, pending:[{request_id:1}], me:{isCtl:true,depts:['mine']} }; }
  });
  return { api, calls, allows, ctx, rq, deny:()=>{allowed=false;}, paused: q=>{pause=q;}, newToken:()=>{token='new-fixture';}, forbidUsers:()=>{known=false;} };
}
const names = f => f.calls.map(c=>c[0]).sort();
const json = v => JSON.parse(JSON.stringify(v));
test('Requests startup/reload do not fetch contracts or departments; action and controller state unchanged', async () => {
  const f = fixture();
  for(let i=0;i<2;i++) await f.api.rqLoad();
  assert.deepEqual(names(f), ['/acts','/acts','contract_objects','contract_objects','object_requests','object_requests','users:list','users:list']);
  assert.ok(!f.allows.includes('rental_contracts') && !f.allows.includes('crm_departments'));
  assert.equal(f.rq.data.reqs[0].id,1);
  assert.deepEqual(f.rq.data.acts, {1:['done']});
  assert.equal(f.rq.data.pending[0].request_id,1);
  assert.equal(f.rq.me.__isCtl,true);
  assert.deepEqual(f.rq.me.__depts,['mine']);
});
test('fallback for a role denied users is retained without either lazy catalogue', async () => {
  const f = fixture(); f.forbidUsers();
  await f.api.rqLoad();
  assert.deepEqual(names(f), ['/acts','contract_objects','crm_employees','object_requests','users:list']);
  assert.equal(f.calls.find(x=>x[0]==='crm_employees')[1].filter.status.$ne,'fired');
});
test('new form does not read contracts without an object; selected-object exact query and fallback filtering', async () => {
  const f = fixture(), scope = f.api.rqLookupScope();
  assert.equal((await f.api.rqContractsForObject('', scope)).length,0);
  assert.equal(f.calls.length,0);
  assert.deepEqual(json(await f.api.rqContractsForObject('A',scope)), [{id:3,object_name:'A'}]);
  assert.deepEqual(json(f.calls[0]), ['rental_contracts:list', {paginate:false,fields:['id','contract_number','tenant_name','object_name'],filter:{object_name:'A'}},true]);
  assert.deepEqual(json(await f.api.rqDepartments(scope)), ['Бухгалтерия','Юристы']);
  assert.equal(f.calls[1][0],'crm_departments:list');
  assert.equal(f.calls.length,2);
});
test('in-flight is reused only for exact object and scope; subsequent opens stay fresh', async () => {
  const f = fixture(), q = []; f.paused(q);
  const scope = f.api.rqLookupScope();
  const a=f.api.rqContractsForObject('A',scope), b=f.api.rqContractsForObject('A',scope);
  const c=f.api.rqContractsForObject('B',scope);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.length,2);
  q[0]([{id:3,object_name:'A'}]); q[1]([{id:4,object_name:'B'}]);
  assert.deepEqual(json(await Promise.all([a,b,c])),[[{id:3,object_name:'A'}],[{id:3,object_name:'A'}],[{id:4,object_name:'B'}]]);
  f.paused(null);
  await f.api.rqContractsForObject('A',scope);
  assert.equal(f.calls.length,3);
});
test('stale and denied reads return no rows; role/token changes split in-flight reads', async () => {
  const f = fixture(), q = []; f.paused(q);
  const old = f.api.rqLookupScope(), a=f.api.rqContractsForObject('A',old);
  await new Promise(resolve=>setImmediate(resolve));
  f.ctx.api.auth.role='another-role'; f.newToken();
  const b=f.api.rqContractsForObject('A',f.api.rqLookupScope());
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.calls.length,2);
  q[0]([{id:3,object_name:'A'}]); q[1]([{id:5,object_name:'A'}]);
  assert.equal((await a).length,0);
  assert.deepEqual(json(await b),[{id:5,object_name:'A'}]);
  f.deny();
  assert.equal((await f.api.rqDepartments(f.api.rqLookupScope())).length,0);
  assert.equal(f.calls.length,2);
});
if (process.env.RQ_BASE_FILE) {
  test('controlled before/after: 6 → 4 data reads on opening and on reload', async () => {
    const base=fs.readFileSync(process.env.RQ_BASE_FILE,'utf8');
    const before=fixture(base.slice(base.indexOf('async function rqMe()'),base.indexOf('function rqIsBoss()')));
    const after=fixture();
    for(let i=0;i<2;i++) {
      await before.api.rqLoad();
      await after.api.rqLoad();
    }
    assert.equal(before.calls.length,12);
    assert.equal(after.calls.length,8);
    assert.equal(before.calls.filter(x=>x[0]==='rental_contracts:list' && !x[1].filter).length,2);
    console.log('Same role and fixture: 6 → 4 data reads per board load, excludes auth check; unfiltered contract reads 1 → 0.');
  });
}
