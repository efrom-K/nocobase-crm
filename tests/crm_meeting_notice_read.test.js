'use strict';
const assert=require('node:assert/strict');const {test}=require('node:test');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');
const {createMeetings}=require('../requests-service/meetings');
const source=fs.readFileSync(path.join(__dirname,'../src/_crm-meeting-notices.js'),'utf8');
const TITLE='Обсуждение совещания';
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const user=(id,admin=false)=>({id,name:'Synthetic '+id,isDirector:admin});
function fixture(notices,initial=2){
  let actor=initial;const doc={hidden:false};const dialog={open:true};const root={isConnected:true,closest:()=>dialog,getClientRects:()=>[1]};
  const dismiss=[],refresh=[],requests=[];
  const ctx=vm.createContext({document:doc,ctx:{api:{auth:{role:'employee'}}},localStorage:{getItem:()=>String(actor)},window:{crmDismissReadMeetingPopups:(ids,token)=>dismiss.push({ids:[...ids],token}),crmRefreshMenuBadges:()=>refresh.push('menu'),crmRefreshNotificationPopups:()=>refresh.push('bell')},
    fetch:async(url,opt)=>{
      const token=Number(opt.headers.Authorization.slice(7)); const query=new URL(url,'http://fixture').searchParams; const f=JSON.parse(query.get('filter')||'{}');requests.push({url,opt,f,token});
      const page=notices.filter(m=>m.receiver===token && m.status==='unread' && (!f.title||m.title===f.title) && (!f.channelName||m.channelName===f.channelName));
      if(url.includes('updateMyOwn')){assert.equal(opt.method,'POST');assert.deepEqual(JSON.parse(opt.body),{status:'read'});for(const n of page)if(f.id.$in.includes(n.id))n.status='read';return{ok:true};}
      return {ok:true,json:async()=>({data:{messages:page.slice(Number(query.get('offset'))||0,(Number(query.get('offset'))||0)+100)}})};
    }});
  vm.runInContext(source,ctx);return{ctx,root,doc,dialog,dismiss,refresh,requests,setActor:n=>actor=n};
}
test('synthetic end-to-end meeting comments to notification read, correct current user and watermark only',async()=>{
  const notices=[];
  const append=(receiver,title,url,channelName='tasks')=>notices.push({id:notices.length+1,receiver,title,channelName,status:'unread',options:{url}});
  const store=createMeetings({file:':memory:',ApiError,q:JSON.stringify,list:async()=>[user(2),user(3)],nb:async(_method,_path,n)=>append(n.user_id,n.title,n.url)});
  const owner=user(1,true), reader=user(2), other=user(3), day=String(new Date().getUTCFullYear()+1)+'-03-01';
  const create={action:'create',title:'Synthetic One',people:[2,3],day,start:'10:00',end:'11:00'};
  const a=(await store.action(owner,create)).id,b=(await store.action(owner,{...create,title:'Synthetic Two'})).id;
  await store.action(owner,{action:'comment',id:a,body:'First'});await store.action(owner,{action:'comment',id:b,body:'Separate'});
  await store.deliver();
  const legacyUrl='/admin/meetpage01?meeting='+a;
  append(2,TITLE,legacyUrl);append(2,'Итоги совещания',legacyUrl);append(2,TITLE,legacyUrl,'messenger');append(2,'Задача по совещанию',legacyUrl);
  const f=fixture(notices);const legacy=await f.ctx.mtNoticeBefore(a,'2',()=>true);
  const detail=await store.read(reader,new URLSearchParams({id:a}));
  const acknowledge=f.ctx.mtBindNoticeReader(f.root,detail,legacy);
  // New message delivered after the initial chat snapshot must stay new until a fresh successful paint.
  await store.action(owner,{action:'comment',id:a,body:'Newer'});await store.deliver();
  await acknowledge(detail.entries);
  const selected=notices.filter(m=>m.status==='read');
  assert.equal(selected.length,2);assert.ok(selected.every(n=>n.receiver===2 && n.title===TITLE && n.channelName==='tasks' && (n.options.url===legacyUrl || n.options.url===legacyUrl+'&comment='+detail.entries[0].id)));
  assert.equal(notices.filter(n=>n.receiver===3 && n.status==='read').length,0);
  assert.equal(f.dismiss.length,1);assert.deepEqual(f.refresh,['menu','bell']);
  const fresh=await store.read(reader,new URLSearchParams({id:a}));
  const later=fresh.entries.at(-1);assert.equal(notices.find(n=>n.receiver===2&&n.options.url===legacyUrl+'&comment='+later.id).status,'unread');
  await acknowledge(fresh.entries);assert.equal(notices.find(n=>n.receiver===2&&n.options.url===legacyUrl+'&comment='+later.id).status,'read');
  assert.equal(notices.find(n=>n.receiver===2&&n.title===TITLE&&n.options.url.includes('meeting='+b+'&comment=')).status,'unread');
  await store.action(other,{action:'comment',id:a,body:'Hidden'});await store.deliver();
  const next=await store.read(reader,new URLSearchParams({id:a}));f.doc.hidden=true;await acknowledge(next.entries);
  assert.equal(notices.find(n=>n.receiver===2&&n.options.url===legacyUrl+'&comment='+next.entries.at(-1).id).status,'unread');
  f.doc.hidden=false;f.setActor(3);await acknowledge(next.entries);assert.equal(notices.filter(n=>n.receiver===3&&n.status==='read').length,0);
});
test('legacy exact IDs not collected after snapshot and closed card cannot acknowledge',async()=>{
 const n={id:1,receiver:2,title:TITLE,channelName:'tasks',status:'unread',options:{url:'/admin/meetpage01?meeting=8'}};
 const f=fixture([n]);const ack=f.ctx.mtBindNoticeReader(f.root,{meeting:{id:8}},[]);await ack([{id:9,task_id:null}]);assert.equal(n.status,'unread');
 f.dialog.open=false;const pre=f.requests.length;await ack([{id:10,task_id:null}]);assert.equal(f.requests.length,pre);
});

test('card reads only matched snapshot event notices, not discussion, tasks, other recipients or later arrivals',async()=>{
 const mk=(id,title,receiver=2,meeting=8,channelName='tasks')=>({id,receiver,title,channelName,status:'unread',options:{url:'/admin/meetpage01?meeting='+meeting}});
 const notices=[mk(1,'Новое совещание'),mk(2,'Новая серия совещаний'),mk(3,'Совещание сегодня'),mk(4,'Совещание через час'),mk(5,'Совещание через 59 мин.'),mk(6,'Совещание перенесено'),mk(7,'Совещание отменено'),mk(8,'Итоги совещания'),mk(9,TITLE),mk(10,'Задача по совещанию'),mk(11,'Новое совещание',3),mk(12,'Новое совещание',2,9),mk(13,'Новое совещание',2,8,'messenger')];
 const f=fixture(notices);const snapshot=await f.ctx.mtCardNoticeBefore(8,'2',()=>true);assert.equal(snapshot.length,8);
 notices.push(mk(14,'Совещание перенесено'));
 f.doc.hidden=true;await f.ctx.mtAcknowledgeCard(f.root,{meeting:{id:8}},snapshot);assert.equal(notices.filter(x=>x.status==='read').length,0);
 f.doc.hidden=false;await f.ctx.mtAcknowledgeCard(f.root,{meeting:{id:8}},snapshot);assert.deepEqual(notices.filter(x=>x.status==='read').map(x=>x.id),[1,2,3,4,5,6,7,8]);
 assert.ok(f.refresh.includes('menu')&&f.refresh.includes('bell'));assert.equal(notices[13].status,'unread');
 const fresh=await f.ctx.mtCardNoticeBefore(8,'2',()=>true);f.dialog.open=false;await f.ctx.mtAcknowledgeCard(f.root,{meeting:{id:8}},fresh);assert.equal(notices[13].status,'unread');
});
