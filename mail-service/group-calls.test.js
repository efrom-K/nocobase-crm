'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createGroupCalls} = require('./group-calls');

class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
const user = (uid, readOnly = false) => ({userId:uid, name:'Member '+uid,readOnly});
const ringData = {groupRejoinV:1,groupConvId:9,video:true,title:'Group'};
const v1 = {groupRejoinV:1};
function setup(enabled = true) {
  let t = 5000; const roster = new Set([11,22,33]), pushed = [];
  const c = createGroupCalls({
    ApiError,enabled,now:() => t,push:(uid,message) => pushed.push({uid,message}),
    members:async (who, conv, token) => conv === 9 && token === String(who.userId)
      && roster.has(who.userId) ? [...roster] : null
  });
  const start = () => c.ring(user(11), 'X', [22,33], ringData, '11');
  const join = (n, data = v1) => c.signal(user(n), 'X', [11,22,33,99], 'join', data, String(n));
  const leave = n => c.signal(user(n), 'X', [11,22,33,99], 'hangup', null, String(n));
  const status = n => c.status(user(n), 9, String(n));
  const rejoin = (n, id = 'X') => c.rejoin(user(n), 9, id, String(n));
  return {c,roster,pushed,tick:ms => { t += ms; c.sweep(); },start,join,leave,status,rejoin};
}

test('returning member rejoins exactly existing meeting, not original ringing roster', async () => {
  const x = setup();
  assert.deepEqual((await x.start()).members,[11,22,33]);
  assert.deepEqual((await x.join(22)).to,[11]);
  assert.deepEqual((await x.join(33)).to,[11,22]);
  assert.deepEqual((await x.status(33)).active,null);
  assert.deepEqual((await x.leave(33)).to,[11,22]);
  assert.deepEqual((await x.status(33)).active,{call:'X',video:true});
  await assert.rejects(x.rejoin(33,'different'),{status:409});
  assert.deepEqual(await x.rejoin(33),{call:'X',groupConvId:9,members:[11,22,33],title:'Group',video:true});
  assert.deepEqual(x.pushed.map(o => [o.uid,o.message.type,o.message.call,o.message.from]), [[11,'rejoin','X',33],[22,'rejoin','X',33]]);
  assert.equal((await x.status(33)).active,null);
  await assert.rejects(x.rejoin(33),{status:409});
});

test('host may return; after only one remains the call cannot be revived', async () => {
  const x=setup(); await x.start(); await x.join(22); await x.join(33);
  await x.leave(11);
  assert.equal((await x.status(11)).active.call,'X');
  await x.rejoin(11);
  await x.leave(33); await x.leave(11);
  assert.equal((await x.status(33)).active,null);
  await assert.rejects(x.rejoin(33),{status:409});
  assert.ok(x.pushed.some(x => x.uid === 33 && JSON.stringify(x.message) === '{"type":"group-state"}'));
  assert.deepEqual(await x.c.signal(user(33),'X',[11,22],'offer',{},'33'),{to:[],data:null});
});

test('roster, authenticated membership and already-joined requirement are fail-closed', async () => {
  const x=setup();
  await assert.rejects(x.c.ring(user(11),'X',[22,99],ringData,'11'),{status:404});
  await x.start(); await x.join(22);
  await assert.rejects(x.c.signal(user(99),'X',[11],'offer',{},'99'),{status:404});
  await assert.rejects(x.c.signal(user(33),'X',[11],'offer',{},'33'),{status:404});
  assert.equal((await x.status(33)).active,null);
  await assert.rejects(x.rejoin(33),{status:409});
  await x.join(33);
  assert.deepEqual((await x.c.signal(user(11),'X',[22,99],'media',{},'11')).to,[22]);
  await x.leave(33); x.roster.delete(33);
  await assert.rejects(x.status(33),{status:404});
  await assert.rejects(x.rejoin(33),{status:404});
  await assert.rejects(x.c.status(user(11,true),9,'11'),{status:404});
  await assert.rejects(x.c.status(user(11),9,'22'),{status:404});
});

test('legacy peers still join normally but cannot provide advertised rejoin', async () => {
  const x=setup(); await x.start(); await x.join(22,{}); await x.join(33);
  await x.leave(33);
  assert.equal((await x.status(33)).active,null);
  await assert.rejects(x.rejoin(33),{status:409});
  assert.deepEqual(await setup(false).status(11),{supported:false,active:null});
});

test('final stream disconnect has grace, expired room and ringing cannot be resurrected', async () => {
  const x=setup(); await x.start(); await x.join(22); await x.join(33);
  x.c.connection(33,false); x.tick(24_999); assert.equal((await x.status(33)).active,null);
  x.c.connection(33,true); x.tick(100); assert.equal((await x.status(33)).active,null);
  x.c.connection(33,false); x.tick(25_000); assert.equal((await x.status(33)).active.call,'X');
  assert.equal(x.pushed.filter(o => o.message.type === 'hangup').length,2);
  await x.rejoin(33); x.tick(8*60*60*1000); assert.equal((await x.status(33)).active,null);
  await assert.rejects(x.rejoin(33),{status:409});
  const y=setup(); await y.start(); y.tick(65_000);
  assert.equal((await y.status(11)).active,null);
});

test('concurrent joins/rejoins accept at most one authenticated session for a member', async () => {
  const x=setup(); await x.start();
  let r = await Promise.allSettled([x.join(22), x.join(22)]);
  assert.equal(r.filter(v => v.status === 'fulfilled').length,1);
  await x.join(33); await x.leave(33);
  r = await Promise.allSettled([x.rejoin(33), x.rejoin(33)]);
  assert.equal(r.filter(v => v.status === 'fulfilled').length,1);
});

test('standard deploy ships every mail-service Docker COPY input in service order', () => {
  const fs = require('node:fs');
  const services = require('../deploy/services.json');
  const list = Object.keys(services);
  assert.ok(list.indexOf('requests-service') < list.indexOf('mail-service'));
  const dockerfile = fs.readFileSync(__dirname + '/Dockerfile','utf8');
  for (const line of dockerfile.split('\n').filter(l => /^COPY /.test(l))) {
    for (const src of line.trim().split(/\s+/).slice(1,-1))
      assert.ok(services['mail-service'].files.includes(src), src);
  }
  assert.ok(services['requests-service'].files.includes('messenger.js'));
});

test('native meeting and messenger scope at 15; 16 rejected without a legacy downgrade',async()=>{
  const all=Array.from({length:15},(_,i)=>i+1), roster=new Set(all);
  const c=createGroupCalls({ApiError,enabled:true,push:()=>{},members:async()=>[...roster]});
  for(const [conv,call] of [[-9,'meeting-full'],[9,'chat-full']]){
    const ring=await c.ring(user(1),call,all.slice(1),{groupConvId:conv,groupRejoinV:1,video:true},'1');
    assert.equal(ring.groupConvId,conv);assert.equal(ring.groupRejoinV,1);assert.deepEqual(ring.members,all);
    for(const n of all.slice(1)) await c.signal(user(n),call,all,'join',v1,String(n));
    assert.deepEqual((await c.signal(user(1),call,[15,99],'media',{},'1')).to,[15]);
    await assert.rejects(c.signal(user(99),call,[1],'offer',{},'99'),{status:404});
  }
  roster.add(16);
  for(const conv of [-10,10]){
    await assert.rejects(c.ring(user(1),'over-'+conv,[...roster].slice(1),{groupConvId:conv,groupRejoinV:1},'1'),{status:404});
    await assert.rejects(c.status(user(1),conv,'1'),{status:404});
  }
});
