'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/registry-tabs.js'), 'utf8');
const code = source.slice(source.indexOf('async function xcGet'), source.indexOf('(function initExtraBtn'));
const uidByType = { active: 'ozazmpm4o4v', forming: 'formtbl000001', completed: 'ipb7gfluldk' };
const today = '2026-12-17';
function harness({ periods=[], type='active', accept=()=>200, allowed=true, dates=[today] }={}) {
  const calls = [], pins = [], paints = [], identity = { current: true }, window = { __cmExtraRows: {} };
  const time = dates.slice();
  const refresh = vm.runInNewContext(code + '\nrefreshExtraRows', {
    window, EXTRA_TABLE_BY_TYPE:uidByType, cmVisibleUid:()=>uidByType[type], crmCanRequest:()=>Promise.resolve(allowed),
    xcToday:()=>time.length > 1 ? time.shift() : time[0],
    colAuthHeaders:()=>({'X-Role':'test-scope'}),
    registryRuntime:{read:(_, task)=>task({},()=>identity.current),schedule:k=>paints.push(k)},
    paintRegistryRows(){}, refreshPinnedTables(){pins.push(Object.keys(window.__cmExtraRows[uidByType[type]]));},
    async fetch(input, options) {
      const url = new URL(input,'http://127.0.0.1');
      const filter = JSON.parse(url.searchParams.get('filter'));
      assert.equal(options.headers['X-Role'], 'test-scope');
      calls.push({path:url.pathname,filter,sort:url.searchParams.getAll('sort'),paginate:url.searchParams.get('paginate')});
      const status = accept(filter, calls, identity);
      if (url.pathname === '/api/rental_contracts:list') {
        return {ok:true,status:200,json:async()=>({data:filter.id.$in.filter(id=>id!==99).map(id=>({id,rent_amount:id*100,area_lines:[{area:12,rate:2}]}))})};
      }
      const cutoff = filter.$or?.[0].date_to.$dateNotBefore.slice(0,10);
      const data = periods.filter(p => p.contract_type === filter.contract_type
        && (!cutoff || !p.date_to || p.date_to.slice(0,10) >= cutoff));
      return {ok:status===200,status,json:async()=>({data})};
    }
  });
  return { refresh, calls, window, pins, paints };
}
test('server-date query preserves global off-page pins, open/future/today and all pricing inputs',async()=>{
  const periods = [
    {contract_type:'active',contract_ref_id:4,date_to:'2026-12-16'},
    {contract_type:'active',contract_ref_id:5,date_to:today,rent_lines:[{rate:2}]},
    {contract_type:'active',contract_ref_id:5,date_to:'2026-12-31',utility_value:213},
    {contract_type:'active',contract_ref_id:7,date_to:null},
    {contract_type:'active',contract_ref_id:99,date_to:'2099-12-31'},
    {contract_type:'forming',contract_ref_id:15,date_to:'2099-12-31'}
  ];
  const h = harness({periods});
  await h.refresh(false);
  assert.deepEqual(h.calls[0],{path:'/api/contract_price_periods:list',paginate:'false',sort:['date_from','id'],
    filter:{contract_type:'active',$or:[{date_to:{$dateNotBefore:today+'T00:00:00.000Z'}},{date_to:{$empty:true}}]}});
  assert.deepEqual(h.calls[1].filter,{id:{$in:[5,7,99]}});
  assert.deepEqual(h.pins,[['5','7','99']]);
  assert.deepEqual(Array.from(h.window.__cmExtraRows[uidByType.active][5].periods),periods.slice(1,3));
  assert.equal(h.window.__cmExtraRows[uidByType.active][5].rec.rent_amount,500);
  assert.equal(h.window.__cmExtraRows[uidByType.active][99].rec,undefined);
  await h.refresh(false);
  assert.equal(h.calls.length,2,'minute freshness TTL unchanged');
  await h.refresh(true);
  assert.equal(h.calls.length,4,'forced timer still reads fresh data');
});
test('date filter unsupported retries once on same scope; ACL denial and scope change do not retry',async()=>{
  const periods=[{contract_type:'active',contract_ref_id:1,date_to:today}];
  const fallback=harness({periods,accept:f=> f.$or ? 400 : 200});
  await fallback.refresh(true);
  assert.deepEqual(fallback.calls[1].filter,{contract_type:'active'});
  assert.deepEqual(fallback.pins,[['1']]);
  const denied=harness({periods,accept:()=>403});
  await denied.refresh(true);
  assert.equal(denied.calls.length,1); assert.equal(denied.pins.length,0);
  const scope=harness({periods,accept:(_,__,identity)=>{identity.current=false;return 400;}});
  await scope.refresh(true);
  assert.equal(scope.calls.length,1); assert.equal(scope.pins.length,0);
  const noPermission=harness({periods,allowed:false});
  await noPermission.refresh(true);
  assert.equal(noPermission.calls.length,0);
});
test('when date moves forward recheck rows; if local date moves back use legacy scope',async()=>{
  const periods=[{contract_type:'forming',contract_ref_id:1,date_to:today},
    {contract_type:'forming',contract_ref_id:2,date_to:'2026-12-16'},
    {contract_type:'forming',contract_ref_id:3,date_to:'2026-12-18'}];
  const later=harness({periods,type:'forming',dates:[today,'2026-12-18']});
  await later.refresh(true);
  assert.deepEqual(later.pins,[['3']]); assert.equal(later.calls.length,1);
  const earlier=harness({periods,type:'forming',dates:[today,'2026-12-16']});
  await earlier.refresh(true);
  assert.deepEqual(earlier.pins,[['1','2','3']]); assert.equal(earlier.calls.length,2);
});
