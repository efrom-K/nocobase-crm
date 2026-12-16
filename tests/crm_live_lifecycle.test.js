'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/_crm-live.js'),'utf8');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture() {
  const mount={isConnected:true,displayed:true,getClientRects(){return this.displayed?[{}]:[]}};
  const doc=new EventTarget();
  Object.assign(doc,{hidden:false,body:{},activeElement:null,querySelector(){return null}});
  const win=new EventTarget(); win.location={pathname:'/workspace'};
  const timeouts=new Map(),intervals=new Map();
  let seq=0,token='synthetic-A',n=0,reloads=0,error=null;
  const requests=[];
  const ctx={api:{auth:{role:'director'},request(){
    return new Promise((resolve,reject)=>requests.push(()=>error?reject(error):resolve({data:{data:[{updatedAt:String(n)}],meta:{count:1}}})));
  }}};
  const make=(m=mount)=>{
    const build=vm.runInNewContext(source+'\ncrmLive',{
      window:win, document:doc, ctx,
      localStorage:{getItem(){return token;}},crmCanRequest:async()=>true,
      setTimeout(fn){const id=++seq;timeouts.set(id,fn);return id;},clearTimeout(id){timeouts.delete(id);},
      setInterval(fn){const id=++seq;intervals.set(id,fn);return id;},clearInterval(id){intervals.delete(id);}
    });
    return build('test',['synthetic_collection'],()=>{reloads++;},()=>m);
  };
  return {mount,doc,win,ctx,timeouts,intervals,requests,make,
    set change(v){n=v;},set fail(e){error=e;},set token(v){token=v;},get reloads(){return reloads;},
    async frame(){for(const [id,fn] of [...timeouts]){timeouts.delete(id);fn();}await flush();},
    async tick(){for(const fn of intervals.values())fn();await flush();},
    async finish(){requests.splice(0).forEach(fn=>fn());await flush();}
  };
}
test('visible mounted data coalesces snapshots and hidden tabs avoid requests',async()=>{
  const f=fixture();f.make();await f.frame();
  assert.equal(f.requests.length,1);
  await f.tick();await f.tick();
  assert.equal(f.requests.length,1);
  await f.finish();
  f.mount.displayed=false;await f.tick();assert.equal(f.requests.length,0);
  f.mount.displayed=true;f.doc.hidden=true;await f.tick();assert.equal(f.requests.length,0);
  f.doc.hidden=false;f.doc.dispatchEvent(new Event('visibilitychange'));await f.frame();
  f.change=2;await f.finish();assert.equal(f.reloads,1);
});
test('deduped mutation, network failure and switching role do not trigger stale reloads',async()=>{
  const f=fixture();const touch=f.make();await f.frame();await f.finish();
  touch();touch();await f.frame();assert.equal(f.requests.length,1);
  f.change=1;await f.finish();assert.equal(f.reloads,0);
  f.fail=Error('fixture offline');await f.tick();await f.finish();assert.equal(f.reloads,0);
  f.fail=null;await f.tick();f.change=2;f.ctx.api.auth.role='property_agency';
  f.win.dispatchEvent(new Event('storage'));
  await f.finish();assert.equal(f.reloads,0);assert.equal(f.intervals.size,0);
});
test('remount tears down the old model even when its last read is pending',async()=>{
  const f=fixture();f.make();await f.frame();
  f.make();await f.frame();
  assert.equal(f.intervals.size,1);
  f.change=3;await f.finish();assert.equal(f.reloads,0);
  f.mount.isConnected=false;
  await f.tick();assert.equal(f.intervals.size,0);
  assert.equal(f.requests.length,0);
});
