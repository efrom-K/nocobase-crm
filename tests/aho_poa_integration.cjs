'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),D=require('../plugins/aho-poa/domain'),{setup,v,base}=require('./aho_poa_support.cjs');
test('synthetic transactions, ACL, print snapshot and lifecycle',async t=>{
 const {pg,svc,ctx}=await setup({protectedWord:true});t.after(()=>pg.close());let doc;const val={...v(),passport:'',templateVersion:'11111111-1111-4111-8111-111111111111'};
 await t.test('preview does not register',async()=>{const r=await svc.preview(ctx,val);assert.ok(r.lines.join('').includes('ПРЕДПРОСМОТР'));assert.equal((await pg.query('select * from crm_aho_poa')).rows.length,0);});
 await t.test('no selected passport in previews, denied roles and scoped rosters fail closed',async()=>{
   const p=await svc.preview(ctx,val);assert.ok(!JSON.stringify(p).includes('QA-PASSPORT-ONLY-WORD'));await assert.rejects(svc.issue(ctx,{...val,passport:'forged'}),{status:422});
   await assert.rejects(svc.issue({state:{currentUser:{id:5},currentRoles:['admin']}},val),{status:403});
   await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=2');await assert.rejects(svc.issue(ctx,val),{status:403});await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null');
   assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
 });await t.test('date range and Moscow minute boundaries',async()=>{for(const invalid of [{issued:'2026-02-30T00:00'},{end:val.start},{issued:''},{entityId:2},{templateVersion:'old'},{name:'Other'}])await assert.rejects(svc.issue(ctx,{...val,...invalid}));assert.equal(D.state({starts_at:D.msk(val.start),ends_at:D.msk(val.end)},Date.parse(D.msk(val.start))-1),'future');assert.equal(D.state({starts_at:D.msk(val.start),ends_at:D.msk(val.end)},Date.parse(D.msk(val.end))-1),'active');assert.equal(D.state({starts_at:D.msk(val.start),ends_at:D.msk(val.end)},Date.parse(D.msk(val.end))),'expired');});
 await t.test('duplicate concurrent clicks count once and payload mismatch fails',async()=>{const rows=await Promise.all([svc.issue(ctx,val),svc.issue(ctx,val)]);assert.deepEqual(rows[0],rows[1]);doc=rows[0];assert.equal((await pg.query('select * from crm_aho_poa')).rows.length,1);await assert.rejects(svc.issue(ctx,{...val,end:'2026-12-02T09:00'}),{status:409});});
 await t.test('immutable encrypted snapshot, no passport in public table',async()=>{const d=await svc.document(ctx,doc.id);assert.ok(!d.lines.join('').includes('QA-PASSPORT-ONLY-WORD'));await assert.rejects(svc.download(ctx,doc.id),{status:409});const f=await svc.attachment(ctx,doc.id);const zip=await require('jszip').loadAsync(Buffer.from(f.base64,'base64'));const xml=await zip.file('word/document.xml').async('string');assert.ok(xml.includes('QA-PASSPORT-ONLY-WORD'));assert.ok(!xml.includes('QA-OTHER-NO-DISCLOSURE'));for(const tab of ['crm_aho_poa','kn_poa_documents'])assert.ok(!JSON.stringify((await pg.query('SELECT * FROM '+tab)).rows).includes('QA-PASSPORT-ONLY-WORD'));await assert.rejects(pg.query("UPDATE crm_aho_poa SET purpose='altered' WHERE id=$1",[doc.id]));await assert.rejects(pg.query("DELETE FROM crm_aho_poa WHERE id=$1",[doc.id]));});
 await t.test('denied for director/anonymous/read-only and other owner',async()=>{for (const state of [{currentRoles:['company_director'],currentUser:{id:5}},{currentRoles:[],currentUser:null}])await assert.rejects(svc.issue({state},val));await assert.rejects(svc.document({state:{currentRoles:['aho'],currentUser:{id:8}}},doc.id),{status:404});await pg.exec('INSERT INTO crm_readonly_users VALUES(5)');await assert.rejects(svc.issue(ctx,val),{status:403});await pg.exec('DELETE FROM crm_readonly_users');});
 await t.test('manual contractor, late registration failure is fully rolled back',async()=>{const input={...val,requestId:require('node:crypto').randomUUID(),passport:'Синтетический ручной реквизит',employeeId:null,kind:'external',name:'Демо Внешний'};await pg.exec("CREATE FUNCTION fail_snap() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_copy BEFORE INSERT ON kn_poa_documents FOR EACH ROW EXECUTE FUNCTION fail_snap()");await assert.rejects(svc.issue(ctx,input));assert.equal((await pg.query('select * from crm_aho_poa')).rows.length,1);await pg.exec('DROP TRIGGER fail_copy ON kn_poa_documents');const second=await svc.issue(ctx,input);assert.notEqual(second.id,doc.id);});
 await t.test('revocation, rollback refuses destruction of registered docs',async()=>{await assert.rejects(pg.query("UPDATE crm_aho_poa SET status='revoked' WHERE id=$1",[doc.id]));await svc.revoke(ctx,doc.id);assert.equal((await svc.document(ctx,doc.id)).status,'revoked');await assert.rejects(pg.query("UPDATE crm_aho_poa SET status='active' WHERE id=$1",[doc.id]));await assert.rejects(pg.exec(fs.readFileSync(base+'/rollback.sql','utf8')));await pg.exec('ROLLBACK');assert.equal((await pg.query('select * from kn_poa_documents')).rows.length,2);});
});
test('a short burst cannot produce an unbounded series of private Words',async t=>{
 const {pg,svc,ctx}=await setup({protectedWord:true});t.after(()=>pg.close());
 const val={...v(),passport:'',templateVersion:'11111111-1111-4111-8111-111111111111'};
 const fresh=()=>({...val,requestId:require('node:crypto').randomUUID()});const original=fresh();
 await svc.issue(ctx,original);for(let i=1;i<10;i++)await svc.issue(ctx,fresh());
 await assert.rejects(svc.issue(ctx,fresh()),{status:429});await svc.issue(ctx,original);
 assert.equal((await pg.query('select count(*)::int as n from kn_poa_documents')).rows[0].n,10);
});
test('fixed source → single click, no approval, distinct pending or incomplete status',async t=>{
 const {pg,db,ctx}=await setup({protectedWord:true});t.after(()=>pg.close());
 const {service}=require('../plugins/aho-poa/service'),form=require('../plugins/aho-poa/synthetic-layout.json');
 await pg.exec('TRUNCATE kn_poa_template_versions');
 const layout={...form,entityId:1,review:{sourceMatched:true,purposeTitle:'Выдать учебную доверенность',issuerLegalForm:'ООО',directProfile:{signerRole:'Руководитель',scope:'Действия в учебной базе',basis:'Демо основание',place:'Учебный город',redelegation:'Только условный пример',sourceRef:'fixture',complete:true}}};
 const svc=service({db,templates:[],key:Buffer.alloc(32,5),layouts:[layout,{...layout,key:'unconfirmed',review:{...layout.review,directProfile:undefined}}]});
 const opt=await svc.info(ctx);assert.equal(opt.canApprove,false);assert.equal(opt.templates.length,2);
 const call=template=>({entityId:1,employeeId:8,templateKey:template.key,templateVersion:template.version,requestId:require('node:crypto').randomUUID(),issued:'2026-01-02T10:00',start:'2026-01-02T10:00',end:'2026-01-09T10:00'});
 const read=async r=>{const f=await svc.attachment(ctx,r.id);return (await require('jszip').loadAsync(Buffer.from(f.base64,'base64'))).file('word/document.xml').async('string')};
 const v1=call(opt.templates[0]);await assert.rejects(svc.issue(ctx,{...v1,scope:'Different'}),{status:422});
 const [ready,again]=await Promise.all([svc.issue(ctx,v1),svc.issue(ctx,v1)]);assert.deepEqual(ready,again);assert.equal(ready.status,'awaiting_signature');assert.equal((await svc.document(ctx,ready.id)).status,'awaiting_signature');assert.match(await read(ready),/QA-PASSPORT-ONLY-WORD/);
 const incomplete=await svc.issue(ctx,call(opt.templates[1]));assert.equal(incomplete.status,'draft_incomplete');const word=await read(incomplete);assert.match(word,/ЧЕРНОВИК/);assert.doesNotMatch(word,/QA-PASSPORT-ONLY-WORD/);
 await pg.exec('DELETE FROM crm_hr_private');const missing=await svc.issue(ctx,call(opt.templates[0]));assert.equal(missing.status,'draft_incomplete');assert.match(await read(missing),/Удостоверяющий документ/);
 assert.equal((await pg.query('select count(*)::int as n from kn_poa_template_versions')).rows[0].n,0);
 await svc.revoke(ctx,ready.id);await assert.rejects(svc.attachment(ctx,ready.id),{status:409});
});

test('source month is a calendar month rather than thirty days',()=>{
 const {monthEnd}=require('../plugins/aho-poa/direct');
 assert.equal(monthEnd('2026-01-31T12:15',1),'2026-02-28T12:15');assert.equal(monthEnd('2028-01-31T12:15',1),'2028-02-29T12:15');assert.equal(monthEnd('2026-12-23T12:15',1),'2027-01-23T12:15');
});
