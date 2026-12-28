'use strict';
const assert = require('node:assert/strict');
const {test}=require('node:test');
const {meetingCallRoster}=require('./meeting-call');
const {createGroupCalls}=require('../mail-service/group-calls');
class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
const user=id=>({id,userId:id,name:'Test '+id});
const detail=()=>({canWrite:true,meeting:{id:42,organizer:11,organizer_name:'Organizer',status:'planned',title:'Synthetic'},people:[{user_id:11,name:'Organizer'},{user_id:22,name:'Participant'},{user_id:33,name:'Participant B'}]});
const read=(id,d=detail(),flags={})=>meetingCallRoster({...user(id),...flags},d,ApiError);
test('meeting scope only includes distinct current participants and organizer',()=>{
  const room=read(11);assert.deepEqual(room.members,[11,22,33]);assert.equal(room.conversationId,-42);assert.equal(room.recording.available,false);assert.equal(room.ai.available,false);
  assert.deepEqual(read(22).members,room.members);
  assert.throws(()=>read(99,detail(),{isAdmin:true}),{status:404});
  assert.throws(()=>read(22,detail(),{readOnly:true}),{status:404});
  const d=detail();d.meeting.status='cancelled';assert.throws(()=>read(11,d),{status:404});
  d.meeting.status='planned';for(let i=40;i<54;i++)d.people.push({user_id:i,name:'Other'});assert.throws(()=>read(11,d),{status:409});
});
test('native group call namespace does not alias chats, stale roster or unknown invitees cannot participate',async()=>{
  const d=detail(); const events=[];
  const c=createGroupCalls({ApiError,enabled:true,push:(uid,message)=>events.push({uid,message}),members:async(who,conv)=>conv===-42?read(who.userId,d).members:[11,99]});
  const ring=(id,to,scope=-42)=>c.ring(user(11),id,to,{groupConvId:scope,groupRejoinV:1,video:true},'11');
  await assert.rejects(ring('bad',[22,99]),{status:404});
  await assert.rejects(ring('partial',[22]),{status:404});
  assert.equal((await ring('meeting-ok',[22,33])).groupConvId,-42);
  assert.equal((await ring('chat-ok',[99],42)).groupConvId,42);
  await assert.rejects(c.signal(user(99),'meeting-ok',[11],'join',{},'99'),{status:404});
  assert.deepEqual((await c.signal(user(22),'meeting-ok',[11,99],'join',{groupRejoinV:1},'22')).to,[11]);
  d.people=d.people.filter(x=>x.user_id!==33);
  await assert.rejects(c.signal(user(33),'meeting-ok',[11],'join',{},'33'),{status:404});
  assert.deepEqual((await c.signal(user(11),'meeting-ok',[22,99],'media',{},'11')).to,[22]);
  d.meeting.status='cancelled';
  await assert.rejects(c.status(user(11),-42,'11'),{status:404});
  await assert.rejects(c.signal(user(11),'meeting-ok',[22],'offer',{},'11'),{status:404});
});
test('meeting roster helper shipped in docker and deployment manifest',()=>{
  const fs=require('node:fs');const path=require('node:path');
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,'../deploy/services.json'),'utf8'));
  assert.ok(manifest['requests-service'].files.includes('meeting-call.js'));
  assert.match(fs.readFileSync(path.join(__dirname,'Dockerfile'),'utf8'),/COPY .*meeting-call\.js/);
});

test('current guest can enter established meeting without prior ring answer; ordinary chats cannot', async()=>{
  const d=detail();const c=createGroupCalls({ApiError,enabled:true,push:()=>{},members:async(who,conv)=>conv===-42?read(who.userId,d).members:[11,22,33]});
  for(const [id,conv] of [['meeting-live',-42],['chat-live',42]]){
    await c.ring(user(11),id,[22,33],{groupRejoinV:1,groupConvId:conv,video:true},'11');
    await c.signal(user(22),id,[11],'join',{groupRejoinV:1},'22');
  }
  assert.deepEqual((await c.status(user(33),-42,'33')).active,{call:'meeting-live',video:true});
  assert.deepEqual((await c.rejoin(user(33),-42,'meeting-live','33')).members,[11,22,33]);
  assert.equal((await c.status(user(33),42,'33')).active,null);
  await assert.rejects(c.rejoin(user(33),42,'chat-live','33'),{status:409});
});

test('RTC store projects meeting metadata without reading minutes or comments', async()=>{
  const {createMeetings}=require('./meetings');
  const store=createMeetings({file:':memory:',ApiError,q:JSON.stringify,list:async()=>[{id:22,nickname:'Synthetic participant'}],nb:async()=>{}});
  const host={id:11,name:'Synthetic host',isDirector:true};
  const day=new Date(Date.now()+604800000).toISOString().slice(0,10);
  const {id}=await store.action(host,{action:'create',day,start:'10:00',end:'11:00',title:'Fixture',people:[22],protocolOwner:11});
  await store.action(host,{action:'comment',id,body:'private-synthetic-comment'});
  await store.action(host,{action:'personalProtocol',id,body:'private-synthetic-note'});
  const room=store.callRoster(user(22),id);assert.deepEqual(room.members,[11,22]);
  assert.doesNotMatch(JSON.stringify(room),/private-synthetic|entries|personalProtocols/);
  assert.throws(()=>store.callRoster({...user(99),isAdmin:true},id),{status:404});
});

test('meeting projection allows exactly 15 people and denies 16',()=>{
 const d=detail();for(let i=40;i<52;i++)d.people.push({user_id:i,name:'Test'});
 assert.equal(read(11,d).members.length,15);
 d.people.push({user_id:52,name:'Too many'});assert.throws(()=>read(11,d),{status:409});
});
