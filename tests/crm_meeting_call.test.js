'use strict';
const assert=require('node:assert/strict');const {test}=require('node:test');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const src=fs.readFileSync(path.join(__dirname,'../src/_crm-meeting-call.js'),'utf8');
const makeData=()=>({canWrite:true,currentUserId:11,meeting:{id:42,status:'planned',organizer:11},people:[{user_id:22},{user_id:33}]});
function fixture(replies,fail=false){
  const calls=[],button={disabled:false,isConnected:true},status={textContent:''},dialog={open:true,close(){this.open=false;}};
  const root={querySelector(q){return q==='[data-mt-call]'?button:status;},closest(){return dialog;}};
  const W={crmCall:async(ids,options)=>{calls.push({ids,options});if(!fail)W.__crmRtc={call:{conv:options.conv}};},crmRejoinGroupCall:async(ids,options)=>{calls.push({ids,options});W.__crmRtc={call:{conv:options.conv}};}};
  const ctx=vm.createContext({window:W,localStorage:{getItem:()=> 'synthetic'},location:{port:'',protocol:'https:',hostname:'localhost'},fetch:async(url,params)=>{calls.push({url,params});const reply=replies.shift();return {ok:!!reply,json:async()=>reply};}});
  vm.runInContext(src,ctx);return {ctx,root,dialog,button,status,calls};
}
const room={conversationId:-42,members:[11,22,33],names:{},title:'Synthetic'};
test('card closes only after native scoped call starts',async()=>{
  const f=fixture([room,{supported:true,active:null}]);
  f.ctx.mtBindMeetingCall(f.root,makeData()); await f.button.onclick();
  assert.equal(f.calls[0].url,'/rqsvc/meetings/call-roster');assert.equal(f.calls[1].url,'/mailsvc/rtc/group/status');
  assert.equal(f.calls[2].options.conv,-42);assert.equal(f.calls[2].options.freshChat,true);assert.equal(f.calls[2].options.video,true);
  assert.equal(f.dialog.open,false);
});
test('stale roster, API error, unavailable scope never start the call or close card',async()=>{
  for(const replies of [[{...room,members:[11,22,99]}],[null],[room,{supported:false}],[room,{supported:true,inProgress:true,active:null}]]){
    const f=fixture(replies);f.ctx.mtBindMeetingCall(f.root,makeData());await f.button.onclick();
    assert.equal(f.dialog.open,true);assert.equal(f.button.disabled,false);assert.ok(f.status.textContent);assert.ok(f.calls.every(c=>c.url));
  }
  const f=fixture([room,{supported:true,active:null}],true);f.ctx.mtBindMeetingCall(f.root,makeData());await f.button.onclick();assert.equal(f.dialog.open,true);
});
test('read-only, observer, and oversized meeting are disabled or hidden',()=>{
  const f=fixture([]);const d=makeData();assert.match(f.ctx.mtMeetingCallHtml(d),/Видеозвонок/);assert.match(f.ctx.mtMeetingCallHtml(d),/без записи/);
  assert.equal(f.ctx.mtMeetingCallHtml({...d,canWrite:false}), '');assert.equal(f.ctx.mtMeetingCallHtml({...d,currentUserId:99}), '');
  d.people.push(...Array.from({length:14},(_,i)=>({user_id:100+i})));assert.match(f.ctx.mtMeetingCallHtml(d),/ disabled/);
});

test('meeting UI keeps 15 available, 16 unavailable',()=>{
 const f=fixture([]),d=makeData();
 d.people.push(...Array.from({length:12},(_,i)=>({user_id:100+i})));
 assert.doesNotMatch(f.ctx.mtMeetingCallHtml(d),/ disabled/);
 d.people.push({user_id:200});assert.match(f.ctx.mtMeetingCallHtml(d),/ disabled/);assert.match(f.ctx.mtMeetingCallHtml(d),/15 участников/);
});
