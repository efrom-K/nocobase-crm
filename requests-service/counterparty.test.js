'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {validInn,createReview,localSnapshot}=require('./counterparty');
const legal='0000000018', ip='000000000184'; // synthetic range; never queried remotely
const body={id:37,collection:'rental_contracts',inn:legal,partyType:'Юрлицо'};
test('input checksum, length and blank validation',()=>{
  assert.equal(validInn(legal),true);assert.equal(validInn(ip),true);
  for(const s of ['0000000000','abc','0000000017','000000000185',123])assert.equal(validInn(s),false);
});
test('NocoBase row/field ACL uses user token and active role before reading facts',async()=>{
  let count=0,last;
  const make=(status,data)=>createReview({nbUrl:'https://fixture.invalid',fetchImpl:async(url,opts)=>{
    last={url,opts};return new Response(JSON.stringify({data}),{status});
  },readIndex:()=>{count++;return {status:'not_listed'};}});
  for(const [status,data] of [[403,{}],[404,{}],[200,{id:37}],[200,{id:38,inn:legal,tenant_type:'Юрлицо'}],[503,null]]){
    await assert.rejects(make(status,data)({token:'fixture',role:'manager',body}));
  }
  assert.equal(count,0);
  const review=make(200,{id:37,inn:legal,tenant_type:'Юрлицо'});
  await assert.rejects(review({body}),e=>e.status===401);
  for(const bad of [{...body,collection:'users'},{...body,partyType:'Физлицо'},{...body,id:0},{...body,inn:'0000000017'}]){
    await assert.rejects(review({token:'fixture',body:bad}),e=>e.status===400);
  }
  assert.equal(count,0);
  const r=await review({token:'fixture',role:'manager',body});
  assert.equal(count,1);assert.equal(r.saved,true);
  assert.match(last.url,/rental_contracts:get\?filterByTk=37&fields=id,inn,tenant_type$/);
  assert.equal(last.opts.headers.Authorization,'Bearer fixture');assert.equal(last.opts.headers['X-Role'],'manager');
  const npd={...body,inn:ip,partyType:'Самозанятый'};
  assert.deepEqual(await review({token:'fixture',role:'manager',body:npd}),{saved:false});
  assert.deepEqual(await make(200,{id:37,inn:ip,tenant_type:'Самозанятый'})({token:'fixture',role:'manager',body:npd}),{saved:true});
  await assert.rejects(make(403,{})({token:'fixture',role:'manager',body:npd}),e=>e.status===403);
  assert.equal(count,1,'NPD must not read the business debt snapshot');
});
test('local database: record / absence / stale / unavailable / not applicable, without remote IO',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fns-fixture-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'facts.sqlite');
  assert.equal(localSnapshot(legal,file).status,'unavailable');
  assert.equal(localSnapshot(ip,file).status,'not_applicable');
  let db=new DatabaseSync(file);db.exec('CREATE TABLE debts(inn TEXT PRIMARY KEY,as_of TEXT,rub TEXT); CREATE TABLE meta(k TEXT,v TEXT);');
  const meta={dataset:'7707329152-debtam',source:'https://file.nalog.ru/opendata/7707329152-debtam/data-20250125-structure-20181201.zip',published:'2025-01-25',as_of:'2025-01-10',sha256:'f'.repeat(64),rows:'1'};
  for(const entry of Object.entries(meta))db.prepare('INSERT INTO meta VALUES(?,?)').run(...entry);
  db.prepare('INSERT INTO debts VALUES(?,?,?)').run(legal,meta.as_of,'123.45'); db.close();
  const r=localSnapshot(legal,file,Date.parse('2025-01-28'));assert.equal(r.status,'record');
  assert.equal(r.amount,'123.45');assert.equal(r.stale,false);assert.equal(r.sha256,meta.sha256);
  const no=localSnapshot('0000000025',file,Date.parse('2025-08-01'));assert.equal(no.status,'not_listed');assert.equal(no.stale,true);assert.equal(no.amount,null);
  db=new DatabaseSync(file);db.exec("DELETE FROM meta WHERE k='rows'");db.close();
  assert.equal(localSnapshot(legal,file).status,'unavailable');
});
