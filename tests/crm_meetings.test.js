'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createMeetings, monthlyDate, occurrenceDate} = require('../requests-service/meetings');

test('monthly meetings preserve the original day after a shorter month', () => {
  assert.equal(monthlyDate('2030-01-31', 1), '2030-02-28');
  assert.equal(monthlyDate('2030-01-31', 2), '2030-03-31');
  assert.equal(monthlyDate('2032-01-31', 1), '2032-02-29');
});

test('recurrences cross month boundaries and retain the original date for quarters', () => {
  assert.equal(occurrenceDate('2032-02-28', 2, 'daily'), '2032-03-01');
  assert.equal(occurrenceDate('2030-01-31', 1, 'weekly'), '2030-02-07');
  assert.equal(occurrenceDate('2030-01-31', 1, 'biweekly'), '2030-02-14');
  assert.equal(occurrenceDate('2030-01-31', 1, 'quarterly'), '2030-04-30');
  assert.equal(occurrenceDate('2030-01-31', 2, 'quarterly'), '2030-07-31');
});

test('meeting visibility, invitations, protocol and tasks follow CRM roles', async () => {
  const events = [];
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const store = createMeetings({file: ':memory:', ApiError, q: JSON.stringify,
    list: async () => [{id: 2, nickname: 'Employee'}, {id: 3, nickname: 'Other director'}],
    nb: async (method, path, values) => { events.push({path, values}); }
  });
  const director = {id: 1, name: 'Director', isDirector: true};
  const employee = {id: 2, name: 'Employee'};
  const guestDirector = {id: 3, name: 'Other director', isDirector: true};
  const outsider = {id: 4, name: 'Outsider', isDirector: true};
  const readonly = {...director, readOnly: true};
  const year = new Date().getUTCFullYear() + 1;
  const day = year + '-01-31';
  const dateRange = new URLSearchParams({from: year + '-01-01', to: year + '-03-31'});
  const data = {action: 'create', protocolOwner: 1, title: 'Planning', people: [2, 3], day, start: '11:00', end: '12:00', months: 3};
  await assert.rejects(store.action(employee, data), {status: 403});
  await assert.rejects(store.action(readonly, data), {status: 403});
  await assert.rejects(store.action(director, {...data, day: year + '-02-31'}), {status: 400});
  const {id} = await store.action(director, data);
  const own = (await store.read(director, dateRange)).meetings;
  assert.equal(own.length, 3);
  assert.equal(own[2].day, year + '-03-31');
  assert.equal((await store.read(employee, dateRange)).meetings.length, 3);
  assert.equal((await store.read(guestDirector, dateRange)).meetings.length, 3);
  assert.equal((await store.read(outsider, dateRange)).meetings.length, 0);
  await assert.rejects(store.read(outsider, new URLSearchParams({id})), {status: 404});
  await assert.rejects(store.action(outsider, {action: 'comment', id, body: 'Unauthorized'}), {status: 404});
  await assert.rejects(store.action(guestDirector, {action: 'protocol', id, present: []}), {status: 403});
  await assert.rejects(store.action(director, {action: 'task', id, person: 2, title: 'Follow up'}), {status: 400});
  assert.equal((await store.action(employee, {action: 'response', id, response: 'yes'})).people.find(row => row.user_id === 2).response, 'yes');
  await store.action(employee, {action: 'comment', id, body: 'Agenda item'});
  const protocol = await store.action(director, {action: 'protocol', id, progress: 'Reviewed', decisions: 'Approve', present: [2]});
  assert.equal(protocol.meeting.status, 'done');
  assert.equal(protocol.meeting.decisions, 'Approve');
  assert.equal(protocol.entries[0].author, employee.name);
  await assert.rejects(store.action(director, {action: 'task', id, person: 3, title: 'Follow up'}), {status: 400});
  const task = await store.action(director, {action: 'task', id, person: 2, title: 'Follow up'}, async values => {
    assert.equal(values.executor_id, 2);
    assert.equal(values.author_id, 1);
    return {id: 144};
  });
  assert.equal(task.entries[1].task_id, 144);
  await store.action(director, {action: 'cancel', id: own[1].id, series: true});
  assert.deepEqual((await store.read(employee, dateRange)).meetings.map(row => row.status), ['done', 'cancelled', 'cancelled']);
  await store.deliver();
  assert.ok(events.some(entry => entry.path === 'task_notifications:create' && entry.values.user_id === 2));
  assert.ok(!events.some(entry => entry.values.user_id === 4));
  const delivered = events.length;
  await store.deliver();
  assert.equal(events.length, delivered);
});

test('administrators manage every meeting while other roles keep their scoped access and statistics', async () => {
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const notices = [];
  const store = createMeetings({file: ':memory:', ApiError, q: JSON.stringify,
    list: async (_collection, suffix) => {
      const ids = !suffix.includes('filter=') ? [2, 3] : suffix.includes('2,3') ? [2, 3] : suffix.includes('3') ? [3] : [2];
      return ids.map(id => ({id, nickname: id === 2 ? 'Employee' : 'Other director'}));
    }, nb: async (_method, _path, values) => notices.push(values)
  });
  const director = {id: 1, name: 'Director', isDirector: true};
  const admin = {id: 9, name: 'Admin', isAdmin: true};
  const otherDirector = {id: 8, name: 'Other director', isDirector: true};
  const employee = {id: 2, name: 'Employee'};
  const year = new Date().getUTCFullYear() + 1;
  const day = year + '-04-15';
  const range = new URLSearchParams({from: year + '-01-01', to: year + '-12-31'});
  const created = await store.action(director, {action: 'create', protocolOwner: 1, title: 'Director meeting', people: [2], day, start: '11:00', end: '12:00'});
  assert.equal((await store.read(admin, range)).meetings.length, 1);
  assert.equal((await store.read(admin, new URLSearchParams({people: '1'}))).people.length, 2);
  const protocol = await store.action(admin, {action: 'protocol', id: created.id, progress: 'Discussed', decisions: 'Decided', present: [2]});
  assert.equal(protocol.meeting.status, 'done');
  assert.equal(protocol.canManage, true);
  await assert.rejects(store.action(otherDirector, {action: 'protocol', id: created.id, present: []}), {status: 404});
  await assert.rejects(store.action({...admin, readOnly: true}, {action: 'cancel', id: created.id}), {status: 403});
  const directorPlan = await store.action(director, {action: 'create', protocolOwner: 1, title: 'Director follow-up', people: [2], day, start: '12:00', end: '13:00', months: 2});
  assert.equal((await store.action(admin, {action: 'cancel', id: directorPlan.id, series: true})).meeting.status, 'cancelled');
  assert.deepEqual((await store.read(admin, range)).meetings.map(meeting => meeting.status), ['done', 'cancelled', 'cancelled']);
  const adminMeeting = await store.action(admin, {action: 'create', protocolOwner: 9, title: 'Admin meeting', people: [2, 3], day, start: '13:00', end: '14:00'});
  assert.equal((await store.action(admin, {action: 'cancel', id: adminMeeting.id})).meeting.status, 'cancelled');
  const future = new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  await store.action(admin, {action: 'create', protocolOwner: 9, title: 'Future admin meeting', people: [3], day: future, start: '13:00', end: '14:00'});
  await assert.rejects(store.action(director, {action: 'cancel', id: adminMeeting.id}), {status: 404});
  assert.equal((await store.read(otherDirector, range)).meetings.length, 0);
  assert.equal((await store.read(employee, range)).meetings.length, 4);
  const adminStats = (await store.read(admin, new URLSearchParams({stats: '1', to: day}))).stats;
  assert.deepEqual([adminStats.total, adminStats.planned, adminStats.done, adminStats.cancelled, adminStats.upcoming], [3, 0, 1, 2, 1]);
  assert.equal(adminStats.responses.pending + adminStats.responses.yes + adminStats.responses.maybe + adminStats.responses.no, 4);
  assert.equal(adminStats.weeks.reduce((sum, week) => sum + week.total, 0), 3);
  const directorStats = (await store.read(director, new URLSearchParams({stats: '1', from: year + '-01-01', to: day}))).stats;
  assert.deepEqual([directorStats.total, directorStats.done, directorStats.cancelled], [2, 1, 1]);
  const outsiderStats = (await store.read(otherDirector, new URLSearchParams({stats: '1', to: day}))).stats;
  assert.equal(outsiderStats.total, 0);
  await store.deliver();
  assert.equal(notices.filter(notice => notice.title === 'Совещание отменено' && notice.user_id === director.id).length, 1);
});

test('self-selection and self-enrolment use the authenticated actor and preserve scopes', async () => {
  class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
  const directory = Array.from({length: 53}, (_, n) => ({id:n + 1, nickname:'Synthetic ' + (n + 1)}));
  const notices = [];
  const store = createMeetings({file:':memory:', ApiError, q:JSON.stringify,
    list:async (_, params) => params.includes('filter=')
      ? directory.filter(p => JSON.parse(params.split('filter=')[1]).id.$in.includes(p.id)) : directory,
    nb:async (_m, _p, v) => notices.push(v)});
  const director = {id:1, name:'Synthetic 1', isDirector:true}, outsider = {...director,id:2};
  const employee = {id:3, name:'Synthetic 3'}, admin = {id:4,name:'Synthetic 4',isAdmin:true};
  const create = people => store.action(director, {action:'create', protocolOwner: 1, title:'Synthetic',
    day:(new Date().getUTCFullYear()+1)+'-03-01',start:'10:00',end:'11:00',people});
  const read = id => store.read(director,new URLSearchParams({id}));
  const join = (actor,id,extra={}) => store.action(actor,{action:'joinSelf',id,...extra});
  assert.ok((await store.read(director,new URLSearchParams({people:1}))).people.some(p=>p.id===1));
  const solo = (await create([1,1])).id;
  assert.deepEqual((await read(solo)).people.map(p=>p.user_id), [1]);
  await store.deliver();
  assert.deepEqual(notices.map(n=>n.user_id),[1]);
  const mixed = (await create([1,3])).id;
  assert.deepEqual((await read(mixed)).people.map(p=>p.user_id),[1,3]);
  await assert.rejects(create([1,999]),{status:400});
  const existing = (await create([3])).id;
  await assert.rejects(join(outsider,existing),{status:404});
  await assert.rejects(join(employee,existing),{status:403});
  for (const flag of ['readOnly','crmReadOnly']) await assert.rejects(join({...admin,[flag]:true},existing),{status:403});
  await assert.rejects(join(director,existing,{person:2}),{status:400});
  await join(director,existing);
  await join(director,existing);
  await join(admin,existing);
  assert.deepEqual((await read(existing)).people.map(p=>p.user_id),[1,3,4]);
  await store.action(director,{action:'response',id:existing,response:'yes'});
  await store.action(director,{action:'protocol',id:existing,present:[1]});
  await assert.rejects(join(admin,existing),{status:409});
  await store.action(director,{action:'cancel',id:solo});
  await assert.rejects(join(admin,solo),{status:409});
  const full=(await create(directory.slice(1,51).map(p=>p.id))).id;
  await assert.rejects(join(director,full),{status:409});
});

test('meeting notices follow recipients, replies, protocol and series cancellation; reminders expire', async t => {
  class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
  const sent=[];
  const directory=Array.from({length:5},(_,i)=>({id:i+1,nickname:'Synthetic '+(i+1)}));
  const store=createMeetings({file:':memory:',ApiError,q:JSON.stringify,list:async(_,q)=>q.includes('filter=')?directory.filter(p=>JSON.parse(q.split('filter=')[1]).id.$in.includes(p.id)):directory,
    nb:async(_m,path,notice)=>{if(path==='task_notifications:create')sent.push(notice);}});
  const actor=(id,role={})=>({id,name:'Synthetic '+id,...role});
  const owner=actor(1,{isDirector:true}), employee=actor(2), employee2=actor(3), admin=actor(4,{isAdmin:true}), outsider=actor(5);
  const start='2039-03-01T10:00:00+03:00';
  let now=Date.parse(start)-86400000;
  t.mock.method(Date,'now',()=>now);
  const create=(o={})=>store.action(owner,{action:'create',protocolOwner:1,title:'Synthetic',day:'2039-03-01',start:'10:00',end:'11:00',people:[1,2,2,3],...o});
  const {id}=await create({repeat:'daily',months:3});
  const url=id=>'/admin/meetpage01?meeting='+id;
  const drain=async()=>{await store.deliver();const items=sent.splice(0);await store.deliver();assert.equal(sent.length,0);return items;};
  let notices=await drain();
  assert.deepEqual(notices.map(n=>[n.user_id,n.url,n.title]),[1,2,3].map(person=>[person,url(id),'Новая серия совещаний']));
  await assert.rejects(store.action(outsider,{action:'response',id,response:'yes'}),{status:404});
  await store.action(employee,{action:'response',id,response:'no'});
  await store.action(employee,{action:'response',id,response:'no'});
  await store.action(employee2,{action:'response',id,response:'yes'});
  await store.action(owner,{action:'response',id,response:'yes'});
  notices=await drain();
  assert.deepEqual(notices.map(n=>[n.user_id,n.title,n.url]),[[1,'Ответ на приглашение',url(id)],[1,'Ответ на приглашение',url(id)]]);
  assert.match(notices[0].text,/Не приду/);
  assert.match(notices[1].text,/Приду/);
  await store.action(employee,{action:'comment',id,body:'Discussion'});
  notices=await drain();assert.deepEqual(notices.map(n=>n.user_id),[1,3]);
  now=Date.parse(start)-60*60000;
  notices=await drain();assert.deepEqual(notices.map(n=>[n.user_id,n.title,n.url]),[1,2,3].map(person=>[person,'Совещание через час',url(id)]));
  await store.action(owner,{action:'protocol',id,present:[1,3]});
  notices=await drain();assert.deepEqual(notices.map(n=>n.user_id),[2,3]);
  await store.action(owner,{action:'protocol',id,present:[1,3]});assert.equal((await drain()).length,0);
  await store.action(owner,{action:'protocol',id,present:[1]});assert.equal((await drain()).length,2);
  await store.action(owner,{action:'task',id,person:1,title:'Own task'},async()=>({id:9}));assert.equal((await drain()).length,0);
  const rows=(await store.read(owner,new URLSearchParams({from:'2039-03-01',to:'2039-03-03'}))).meetings;
  const seriesTwo=rows[1].id, seriesThree=rows[2].id;
  await store.action(admin,{action:'joinSelf',id:seriesThree});
  await store.action(owner,{action:'cancel',id:seriesTwo,series:true});
  notices=await drain();
  assert.deepEqual(notices.map(n=>[n.user_id,n.url]),[[4,url(seriesThree)],[2,url(seriesTwo)],[3,url(seriesTwo)],[4,url(seriesThree)]]);
  now=Date.parse('2039-03-04T10:00:00+03:00');assert.equal((await drain()).length,0);
  const pastSoon=(await create({day:'2039-03-05'})).id;await drain();
  now=Date.parse('2039-03-05T10:01:00+03:00');assert.equal((await drain()).length,0);
  assert.equal((await store.read(owner,new URLSearchParams({id:pastSoon}))).meeting.status,'planned');
});

test('responsible person, personal minutes and narrow read-only task permissions', async () => {
  class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
  const people = [2,3,4].map(id=>({id,nickname:'Person '+id}));
  const store=createMeetings({file:':memory:',ApiError,q:JSON.stringify,list:async()=>people,nb:async()=>{}});
  const owner={id:1,name:'Organizer',isDirector:true}, recorder={id:2,name:'Recorder',readOnly:true}, attendee={id:3,name:'Attendee',crmReadOnly:true}, other={id:4,name:'Other'}, outsider={id:5,name:'Outsider'}, admin={id:9,name:'Admin',isAdmin:true,readOnly:true};
  const data={action:'create',title:'Synthetic scope',day:'2039-01-01',start:'10:00',end:'11:00',people:[2,3,4]};
  await assert.rejects(store.action(owner,{...data,protocolOwner:null}),{status:400});
  await assert.rejects(store.action(owner,{...data,protocolOwner:5}),{status:400});
  const {id}=await store.action(owner,{...data,protocolOwner:2});
  const d=await store.read(recorder,new URLSearchParams({id}));
  assert.equal(d.canProtocol,true);
  assert.equal(d.canPersonal,true);
  assert.equal(d.canManage,false);
  await assert.rejects(store.action(outsider,{action:'personalProtocol',id,body:'Unauthorized'}),{status:404});
  await assert.rejects(store.action(admin,{action:'personalProtocol',id,body:'Not in roster'}),{status:403});
  await assert.rejects(store.action(attendee,{action:'personalProtocol',id,body:'Spoof',authorId:2}),{status:400});
  await store.action(recorder,{action:'personalProtocol',id,body:'My notes'});
  await store.action(attendee,{action:'personalProtocol',id,body:'Their notes'});
  await assert.rejects(store.action(attendee,{action:'comment',id,body:'No'}),{status:403});
  await assert.rejects(store.action(attendee,{action:'protocol',id,present:[2]}),{status:403});
  await assert.rejects(store.action(recorder,{action:'protocolOwner',id,protocolOwner:3}),{status:403});
  await store.action(recorder,{action:'protocol',id,present:[2,3],decisions:'Approved'});
  const task=await store.action(attendee,{action:'task',id,person:2,title:'Follow-up'},async values=>{
    assert.equal(values.author_id,3); assert.equal(values.executor_id,2); return {id:123};
  });
  assert.equal(task.personalProtocols.length,2);
  assert.equal(task.protocolAudit.length,4);
  assert.equal(task.entries[0].task_id,123);
  await assert.rejects(store.action(attendee,{action:'task',id,person:4,title:'Not present'},async()=>{throw new Error('not called');}),{status:400});
  await assert.rejects(store.action(outsider,{action:'task',id,person:2,title:'No'}),{status:404});
  await store.action(owner,{action:'protocolOwner',id,protocolOwner:3});
  await assert.rejects(store.action(recorder,{action:'protocol',id,present:[2]}),{status:403});
  assert.equal((await store.read(attendee,new URLSearchParams({id}))).canProtocol,true);
  await assert.rejects(store.action(admin,{action:'protocol',id,present:[]}),{status:403});
});

test('legacy mobile create omits owner; only omission assigns authenticated organizer in every occurrence', async () => {
  class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
  const store=createMeetings({file:':memory:',ApiError,q:JSON.stringify,
    list:async()=>[{id:2,nickname:'Participant'}],nb:async()=>{}});
  const organizer={id:1,name:'Organizer',isDirector:true}, guest={id:2,name:'Participant'};
  const data={action:'create',title:'Mobile legacy',day:'2039-03-01',start:'10:00',end:'11:00',people:[2],repeat:'daily',months:2};
  for (const invalid of [null,undefined,'',0,-1,false,true,[],[1],{},' ',1.5,999]) {
    await assert.rejects(store.action(organizer,{...data,protocolOwner:invalid}),{status:400});
  }
  const created=await store.action(organizer,data);
  const meetings=(await store.read(organizer,new URLSearchParams({from:'2039-03-01',to:'2039-03-02'}))).meetings;
  assert.equal(meetings.length,2);
  assert.equal(meetings[0].id,created.id);
  for (const {id} of meetings) {
    const detail=await store.read(organizer,new URLSearchParams({id}));
    assert.equal(detail.meeting.protocol_owner,1);
    assert.equal(detail.protocolOwnerName,'Organizer');
    assert.equal(detail.canProtocol,true);
    assert.equal(detail.protocolAudit[0].new_owner,1);
    assert.equal((await store.read(guest,new URLSearchParams({id}))).canProtocol,false);
    await assert.rejects(store.action(organizer,{action:'protocolOwner',id}),{status:400});
    await assert.rejects(store.action(organizer,{action:'protocolOwner',id,protocolOwner:true}),{status:400});
  }
});

test('add participant only to visible planned meeting, preserves responses and invites once', async()=>{
  const directory=[1,2,3,4].map(id=>({id,nickname:'User '+id})), notices=[];
  const store=createMeetings({file:':memory:',ApiError:class extends Error{constructor(status,m){super(m);this.status=status;}},q:JSON.stringify,list:async(_,q)=>q.includes('filter=')?directory.filter(p=>JSON.parse(q.split('filter=')[1]).id.$in.includes(p.id)):directory,nb:async(_,path,body)=>{if(path==='task_notifications:create')notices.push(body);}});
  const owner={id:1,name:'Owner',isDirector:true}, guest={id:2,name:'Guest'}, added={id:3,name:'New'}, outside={id:4,name:'Other',isDirector:true};
  const day=new Date(Date.now()+864000000).toISOString().slice(0,10), {id}=await store.action(owner,{action:'create',title:'Fixture',people:[2],day,start:'10:00',end:'11:00'});
  await store.action(guest,{action:'response',id,response:'yes'});
  const add= (who,person)=>store.action(who,{action:'addParticipant',id,person});
  await assert.rejects(add(guest,3),{status:403});await assert.rejects(add(outside,3),{status:404});await assert.rejects(add({...owner,readOnly:true},3),{status:403});await assert.rejects(add(owner,999),{status:400});
  const [detail]=await Promise.all([add(owner,3),add(owner,3)]);
  assert.equal(detail.people.find(x=>x.user_id===2).response,'yes');assert.equal(detail.people.find(x=>x.user_id===3).response,'pending');
  const visible=await store.read(added,new URLSearchParams({id}));assert.equal(visible.people.filter(p=>p.user_id===3).length,1);
  await store.deliver();assert.equal(notices.filter(x=>x.user_id===3&&x.title==='Новое совещание').length,1);
  await store.action(owner,{action:'cancel',id});await assert.rejects(add(owner,4),{status:409});
});


test('reminder migration, Moscow slots, after-threshold creation, cancellation and restart',async t=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'meeting-reminders-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'meetings.sqlite'),sent=[];
  const directory=[1,2,3,4].map(id=>({id,nickname:'Synthetic '+id}));
  const opts={file,ApiError:class extends Error{constructor(status,m){super(m);this.status=status;}},q:JSON.stringify,list:async(_,q)=>q.includes('filter=')?directory.filter(p=>JSON.parse(q.split('filter=')[1]).id.$in.includes(p.id)):directory,nb:async(_,p,b)=>{if(p==='task_notifications:create')sent.push(b);}};
  let now=Date.parse('2039-03-01T08:00:00+03:00');t.mock.method(Date,'now',()=>now);
  let store=createMeetings(opts);const owner={id:1,name:'Owner',isDirector:true},member={id:2,name:'Member'};
  const create=(day,start,end)=>store.action(owner,{action:'create',title:'Fixture',people:[2],day,start,end});
  const drain=async()=>{await store.deliver();return sent.splice(0)};
  const url=id=>'/admin/meetpage01?meeting='+id;
  const a=(await create('2039-03-01','12:00','13:00')).id;
  assert.deepEqual((await drain()).map(x=>x.user_id),[2,1]);
  // Simulate old DB with pending 30-minute notices and no migration marker.
  const db=new DatabaseSync(file);db.exec('DELETE FROM meeting_notice_migration; DELETE FROM meeting_reminder_slot;DELETE FROM meeting_notice WHERE reminder=1');
  db.prepare('INSERT INTO meeting_notice(meeting_id,user_id,title,body,due,reminder) VALUES(?,?,?,?,?,1)').run(a,2,'Old 30 min','Fixture',Date.parse('2039-03-01T11:30:00+03:00'));
  store=createMeetings(opts);assert.equal((await drain()).length,0);
  await store.action(member,{action:'response',id:a,response:'no'});await drain();
  now=Date.parse('2039-03-01T09:00:00+03:00');assert.deepEqual((await drain()).map(x=>[x.user_id,x.title]),[[1,'Совещание сегодня'],[2,'Совещание сегодня']]);
  store=createMeetings(opts);assert.equal((await drain()).length,0);
  now=Date.parse('2039-03-01T10:00:00+03:00');
  await store.action(owner,{action:'addParticipant',id:a,person:3});await store.action(owner,{action:'addParticipant',id:a,person:3});
  assert.deepEqual((await drain()).map(x=>[x.user_id,x.title]),[[3,'Новое совещание']]);
  const b=(await create('2039-03-01','10:30','11:30')).id;assert.equal((await drain()).length,2);
  now=Date.parse('2039-03-01T11:00:00+03:00');assert.deepEqual((await drain()).map(x=>[x.user_id,x.title,x.url]),[1,2,3].map(u=>[u,'Совещание через час',url(a)]));
  store=createMeetings(opts);assert.equal((await drain()).length,0);
  now=Date.parse('2039-03-02T08:00:00+03:00');const c=(await create('2039-03-02','10:00','11:00')).id;await drain();
  const d=(await create('2039-03-02','14:00','15:00')).id;await drain();await store.action(owner,{action:'cancel',id:d});await drain();
  const e=(await create('2039-03-02','15:00','16:00')).id;await drain();await store.action(owner,{action:'protocol',id:e,present:[]});await drain();
  now=Date.parse('2039-03-02T09:00:00+03:00');assert.deepEqual((await drain()).map(x=>[x.user_id,x.url]),[[2,url(c)],[1,url(c)]]);
  now=Date.parse('2039-03-02T14:00:00+03:00');assert.equal((await drain()).length,0);
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
});


test('series sends one invitation per member but future reminder for every occurrence', async t=>{
  const sent=[];let now=Date.parse('2039-03-01T08:00:00+03:00');t.mock.method(Date,'now',()=>now);
  const store=createMeetings({file:':memory:',ApiError:class extends Error{constructor(status,m){super(m);this.status=status;}},q:JSON.stringify,list:async()=>[{id:2,nickname:'Synthetic participant'}],nb:async(_,p,b)=>{if(p==='task_notifications:create')sent.push(b);}});
  const organizer={id:1,isDirector:true,name:'Synthetic organizer'};
  const {id}=await store.action(organizer,{action:'create',title:'Fixture series',people:[2],day:'2039-03-01',start:'10:00',end:'11:00',repeat:'daily',months:3});
  await store.deliver();assert.deepEqual(sent.splice(0).map(n=>[n.user_id,n.title]),[[2,'Новая серия совещаний'],[1,'Новая серия совещаний']]);
  for(let offset=0;offset<3;offset++) {
    now=Date.parse('2039-03-01T09:00:00+03:00')+offset*86400000;
    await store.deliver();assert.deepEqual(sent.splice(0).map(n=>[n.user_id,n.url,n.title]),[2,1].map(uid=>[uid,'/admin/meetpage01?meeting='+(id+offset),'Совещание через час']));
  }
});

test('reschedule one occurrence preserves notes/files/people, updates pending slots and de-duplicates delivered reminders', async t=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{DatabaseSync}=require('node:sqlite');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'meeting-reschedule-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'meeting.sqlite'),sent=[],directory=[1,2,3].map(id=>({id,nickname:'Synthetic '+id}));
  let now=Date.parse('2039-03-01T08:00:00+03:00');t.mock.method(Date,'now',()=>now);
  const opts={file,ApiError:class extends Error{constructor(status,m){super(m);this.status=status;}},q:JSON.stringify,list:async(_,q)=>q.includes('filter=')?directory.filter(p=>JSON.parse(q.split('filter=')[1]).id.$in.includes(p.id)):directory,nb:async(_,p,b)=>{if(p==='task_notifications:create')sent.push(b);}};
  let store=createMeetings(opts);const owner={id:1,isDirector:true,name:'Organizer'},guest={id:2,name:'Guest'},outsider={id:3,name:'Other',isDirector:true},admin={id:4,isAdmin:true,name:'Admin'};
  const {id}=await store.action(owner,{action:'create',title:'Fixture',people:[2],protocolOwner:2,day:'2039-03-01',start:'12:00',end:'13:00',repeat:'daily',months:2});
  const read=(who=owner,meeting=id)=>store.read(who,new URLSearchParams({id:meeting}));
  const move=(who,day,start,end)=>store.action(who,{action:'reschedule',id,day,start,end});
  await store.action(guest,{action:'personalProtocol',id,body:'Synthetic note'});
  const content=Buffer.from('fixture attachment');await store.action(guest,{action:'commentWithFile',id,body:'Comment',file:{name:'example.txt',base64:content.toString('base64')}});
  const prior=await read();const entry=prior.entries.at(-1);await store.deliver();sent.length=0;
  await assert.rejects(move(guest,'2039-03-01','14:00','15:00'),{status:403});await assert.rejects(move(outsider,'2039-03-01','14:00','15:00'),{status:404});await assert.rejects(move({...admin,readOnly:true},'2039-03-01','14:00','15:00'),{status:403});
  await assert.rejects(move(owner,'2039-02-28','14:00','15:00'),{status:400});await assert.rejects(move(owner,'2039-03-01','14:00','13:00'),{status:400});
  await move(owner,'2039-03-01','12:00','13:00');await store.deliver();assert.equal(sent.length,0);
  const moved=await move(admin,'2039-03-01','14:00','15:00');assert.equal(moved.meeting.id,id);assert.deepEqual(moved.people,prior.people);assert.deepEqual(moved.entries,prior.entries);assert.deepEqual(moved.personalProtocols,prior.personalProtocols);assert.equal(moved.meeting.protocol_owner,2);assert.equal(Buffer.from(store.download(guest,id,entry.id).content).toString(),content.toString());
  const other=await read(owner,id+1);assert.equal(other.meeting.start,'12:00');assert.equal(other.meeting.day,'2039-03-02');
  await store.deliver();assert.deepEqual(sent.splice(0).map(n=>[n.user_id,n.title]),[[1,'Совещание перенесено'],[2,'Совещание перенесено']]);
  now=Date.parse('2039-03-01T09:00:00+03:00');await store.deliver();assert.equal(sent.splice(0).length,2);
  await move(owner,'2039-03-01','12:00','13:00');await store.deliver();assert.equal(sent.splice(0).length,2);
  // Reopen storage; never recreate a delivered morning slot, but the prior pending hour slot is correctly restored.
  store=createMeetings(opts);await store.deliver();assert.equal(sent.length,0);
  const db=new DatabaseSync(file);assert.deepEqual(db.prepare('SELECT DISTINCT slot_at FROM meeting_notice WHERE meeting_id=? AND reminder=1').all(id).map(r=>r.slot_at),[Date.parse('2039-03-01T11:00:00+03:00')]);
  assert.equal(db.prepare('SELECT count(*) n FROM meeting_reminder_slot WHERE meeting_id=? AND scheduled_at=?').get(id,now).n,2);
  now=Date.parse('2039-03-01T11:00:00+03:00');await store.deliver();assert.equal(sent.splice(0).length,2);
  await store.action(owner,{action:'cancel',id});await assert.rejects(move(owner,'2039-03-02','12:00','13:00'),{status:409});
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');db.close();
});
