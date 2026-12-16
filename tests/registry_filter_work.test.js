const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require('node:path').join(__dirname, '../src',name),'utf8');

test('sidebar deep link installs kind, object and status before one active refresh', async () => {
  const active = 'ozazmpm4o4v', formed = 'formtbl000001', archive = 'ipb7gfluldk';
  const calls = [], timers = [];
  const window = {innerWidth:1000,addEventListener(){},switchRegistryTable(uid){this.__activeRegistryTable=uid;}};
  window.__crmObjects = {list:async()=>[{name:'Fixture'}],canCreate:async()=>false};
  const root = {isConnected:true,querySelectorAll:()=>[]};
  const document = {getElementById:()=>null,addEventListener(){},createElement:()=>({}),head:{appendChild(){}}};
  window.history={replaceState(){}};
  const models=Object.fromEntries([active,formed,archive].map(uid=>{
    const groups = {};
    return [uid,{resource:{addFilterGroup(k,g){groups[k]=g;},removeFilterGroup(k){delete groups[k];},setPage(p){assert.equal(p,1);},
      refresh(){calls.push([uid,JSON.parse(JSON.stringify(groups))]); return Promise.resolve();}}}];
  }));
  vm.runInNewContext(source('objects-sidebar.js'),{
    document,window,location:{pathname:'/admin/b5znz7yxpy3',search:'?kind=none&obj=Fixture&status=3_ok'},
    localStorage:{getItem:()=> 'synthetic'},crmCanRequest:async()=>true,clearInterval(){},
    setInterval(fn,ms){timers.push([fn,ms]);return timers.length;},
    ctx:{element:{querySelector:selector=>selector==='#obj-list-root'?root:null},render(){},
      model:{flowEngine:{getModel:uid=>models[uid]}},api:{auth:{role:'fixture'},resource:()=>({list:async()=>({data:[]})})}},
  });
  await new Promise(resolve=>setImmediate(resolve));
  timers.find(t=>t[1]===200)[0]();
  assert.deepEqual(calls,[
    [active,{kindFilter:{object_kind:{$empty:true}},statusFilter:{contract_status:'3_ok'},objFilter:{object_name:'Fixture'}}],
    [formed,{kindFilter:{object_kind:{$empty:true}}}],[archive,{kindFilter:{object_kind:{$empty:true}}}]
  ]);
});

test('registry search drops pending work on tab, role, input reset or unmount', async () => {
  let onInput, run, refreshed=0, filterFields;
  const input={id:'global-search-input',value:'  fixture  ',isConnected:true};
  const window={__activeRegistryTable:'active'};
  const api={auth:{role:'fixture'}};
  const res={addFilterGroup(name,g){assert.equal(name,'search');filterFields=g.$or.length;},setPage(p){assert.equal(p,1);},
    refresh(){refreshed++;return Promise.resolve();}};
  vm.runInNewContext(source('global-search.js'),{
    ctx:{api,element:{addEventListener(_,fn){onInput=fn;}},render(){},model:{flowEngine:{getModel:()=>({resource:res})}}},
    document:{getElementById:()=>true},window,localStorage:{getItem:()=> 'synthetic'},
    setTimeout(fn,ms){assert.equal(ms,300);run=fn;},clearTimeout(){},
  });
  onInput({target:input});window.__activeRegistryTable='archive';await run();
  onInput({target:input});api.auth.role='another';await run();
  onInput({target:input});input.value='';await run();
  input.value='fixture';onInput({target:input});input.isConnected=false;await run();
  assert.equal(refreshed,0);
  input.isConnected=true;onInput({target:input});await run();
  assert.equal(refreshed,1);assert.equal(filterFields,7);
});
