const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(require('node:path').join(__dirname, '../src',name),'utf8');
const sidebar = () => source('_crm-loading-shapes.js') + '\n' + source('objects-sidebar.js');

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
  let sidebarReads=0;
  vm.runInNewContext(sidebar(),{
    document,window,location:{pathname:'/admin/b5znz7yxpy3',search:'?kind=none&obj=Fixture&status=3_ok'},
    localStorage:{getItem:()=> 'synthetic'},crmCanRequest:async()=>true,clearInterval(){},clearTimeout(){},
    setInterval(){},setTimeout(fn,ms){timers.push([fn,ms]);return timers.length;},
    ctx:{element:{querySelector:selector=>selector==='#obj-list-root'?root:null},render(){},
      model:{flowEngine:{getModel:uid=>models[uid]}},api:{auth:{role:'fixture'},resource:()=>({list:async()=>{sidebarReads++;return {data:[]};}})}},
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(sidebarReads,0,'native filters ran before sidebar lookups');
  assert.equal(timers[0][1],0,'sidebar scheduled independently');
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

test('sidebar shares only same-scope in-flight focus; completed and object-change reads stay fresh', async () => {
  const counts=[], dir=[], events={}, fetchResults=[];
  const root={isConnected:true,innerHTML:'',querySelectorAll:()=>[]};
  const doc={getElementById:()=>null,addEventListener(){},createElement:()=>({}),head:{appendChild(){}}};
  const api={auth:{role:'first'},resource:()=>({list:()=>new Promise(resolve=>counts.push(resolve))})};
  const window={innerWidth:1000,addEventListener:(k,fn)=>{events[k]=fn;},__crmObjects:{
    list:()=>new Promise(resolve=>dir.push(resolve)),canCreate:async()=>false
  }};
  const scope={document:doc,window,location:{pathname:'/admin/b5znz7yxpy3',search:''},localStorage:{getItem:()=> 'synthetic'},setInterval(){},clearInterval(){},setTimeout,clearTimeout,
    crmCanRequest:async()=>true,ctx:{api,element:{querySelector:s=>s==='#obj-list-root'?root:null},render(){},model:{flowEngine:{getModel(){return {resource:{getMeta:()=>0}};}}}}};
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  const resolveRead=(i,name)=>{
    fetchResults.push(name); dir[i]([{name}]); counts[i]({data:[{object_name:name}]});
  };
  vm.runInNewContext(sidebar(),scope);
  await new Promise(resolve=>setTimeout(resolve,8));
  events.focus();events.focus();await tick();
  assert.equal(counts.length,1);assert.equal(dir.length,1);
  resolveRead(0,'First');await tick();assert.match(root.innerHTML,/First/);
  events.focus();await tick();assert.equal(counts.length,2);
  events['crm-objects-changed']();await tick();assert.equal(counts.length,3);
  resolveRead(2,'Newer');await tick();resolveRead(1,'Older');await tick();
  assert.match(root.innerHTML,/Newer/);assert.doesNotMatch(root.innerHTML,/Older/);
  events.focus();await tick();assert.equal(counts.length,4);
  api.auth.role='second';events.focus();await tick();assert.equal(counts.length,5);
  resolveRead(4,'Other scope');await tick();resolveRead(3,'Stale scope');await tick();
  assert.match(root.innerHTML,/Other scope/);assert.doesNotMatch(root.innerHTML,/Stale scope/);
  assert.equal(fetchResults.length,5);
});

test('sidebar opens on demand under the same ACL; closed and denied states never fetch collections', async () => {
  const events={}, calls=[], jobs=[];
  const root={isConnected:true,innerHTML:'',querySelectorAll:()=>[]};
  const details={open:false,addEventListener:(k,fn)=>{events[k]=fn;}};
  const doc={getElementById:()=>null,addEventListener(){},createElement:()=>({}),head:{appendChild(){}}};
  const api={auth:{role:'first'},resource:()=>({list:async()=>{calls.push('contracts');return {data:[]};}})};
  const window={innerWidth:390,addEventListener:(k,fn)=>{events[k]=fn;},__crmObjects:{
    list:async()=>{calls.push('directory');return [];},canCreate:async()=>false
  }};
  const scope={document:doc,window,location:{pathname:'/admin/b5znz7yxpy3',search:''},
    localStorage:{getItem:()=> 'synthetic'},setInterval(){},clearInterval(){},setTimeout(fn){jobs.push(fn);return jobs.length;},clearTimeout(){},
    crmCanRequest:async()=> api.auth.role === 'first',
    ctx:{api,element:{querySelector:s=>s==='#obj-list-root'?root:s==='#obj-filters'?details:null},render(){},model:{flowEngine:{getModel(){}}}}};
  const tick=()=>new Promise(resolve=>setImmediate(resolve));
  vm.runInNewContext(sidebar(),scope);
  await tick();events.focus();events['crm-objects-changed']();await tick();
  assert.equal(calls.length,0);assert.equal(jobs.length,0,'closed panel has no polling');
  details.open=true;events.toggle();await tick();
  assert.deepEqual(calls,['directory','contracts']);
  details.open=false;events.toggle(); api.auth.role='denied'; events.focus();await tick();
  assert.equal(calls.length,2);
  details.open=true;events.toggle();await tick();
  assert.equal(calls.length,2);
  assert.equal(root.innerHTML,'','denied scope no previous rows');
});

test('sidebar mounted before tab controls waits and applies stage/object only to forming', async () => {
  const active='ozazmpm4o4v', forming='formtbl000001', events=[], timers=[];
  const root={isConnected:true,querySelectorAll:()=>[]};
  const document={getElementById:()=>null,addEventListener(){},createElement:()=>({}),head:{appendChild(){}}};
  const window={__activeRegistryTable:active,innerWidth:1000,addEventListener(){},
    history:{replaceState(){events.push('consume URL');}},
    __crmObjects:{list:async()=>[],canCreate:async()=>false}};
  const models=Object.fromEntries([active,forming].map(uid=>{
    const groups={};
    return [uid,{resource:{loading:false,addFilterGroup(k,v){groups[k]=v;},removeFilterGroup(k){delete groups[k];},setPage(){},
      refresh(){events.push([uid,JSON.parse(JSON.stringify(groups))]);return Promise.resolve();}}}];
  }));
  vm.runInNewContext(sidebar(),{
    document,window,location:{pathname:'/admin/b5znz7yxpy3',search:'?stage=quick&obj=Fixture'},
    localStorage:{getItem:()=> 'synthetic'},crmCanRequest:async()=>true,clearInterval(){},clearTimeout(){},
    setInterval(){},setTimeout(fn,ms){timers.push([fn,ms]);return timers.length;},
    ctx:{element:{querySelector:s=>s==='#obj-list-root'?root:null},render(){},
      model:{flowEngine:{getModel:uid=>models[uid]}},api:{auth:{role:'fixture'}}},
  });
  assert.equal(timers[0][1],50);
  assert.deepEqual(events,[],'no refresh or URL consumption before tab control mounts');
  window.switchRegistryTable=function(uid){events.push('activate '+uid);this.__activeRegistryTable=uid;};
  timers[0][0]();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(events,[
    'activate '+forming,
    [forming,{statusFilter:{is_quick:{$isTruly:true}},objFilter:{object_name:'Fixture'}}],
    'consume URL'
  ]);
});
