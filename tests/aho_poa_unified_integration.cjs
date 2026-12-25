'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('node:crypto'), JSZip=require('jszip');
const {setup}=require('./aho_poa_support.cjs'),{service}=require('../plugins/aho-poa/service'),U=require('../plugins/aho-poa/unified');
const makeProfile=(id,name)=>({id,crmName:name,legalName:'ООО «Демонстрационный '+id+'»',sourceRef:'SYNTHETIC',role:'Директор',basis:'Устав',place:'г. Демоград'});
async function make(t){
 const {pg,db,ctx}=await setup({protectedWord:true});t.after(()=>pg.close());
 await pg.exec("ALTER TABLE crm_employees ADD COLUMN IF NOT EXISTS phone text; UPDATE crm_employees SET phone='QA-PHONE-ONLY-SELECTED' WHERE id=8; UPDATE crm_legal_entities SET inn='7000000001',ogrn='1234567890123',kpp='770101001',address='Демо, ул. Тестовая, д. 1',director='Демо Директор'; INSERT INTO crm_legal_entities SELECT 10,'Демо М',inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=1; INSERT INTO crm_legal_entities SELECT 5,'Демо КН',inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=1;");
 const profiles=[makeProfile(10,'Демо М'),makeProfile(5,'Демо КН')];
 const svc=service({db,templates:[],key:crypto.randomBytes(32),issuerProfiles:profiles,layouts:[]}), info=await svc.info(ctx);
 const base=(id=10,y=2026)=>({entityId:id,requestId:crypto.randomUUID(),templateKey:'letterhead',templateVersion:info.templates.find(x=>x.entityId===id).version,employeeId:8,phone:'+7 (000) 000-00-00',scopeId:'mail',issued:y+'-12-11T09:00',start:y+'-12-11T09:00',end:(y+1)+'-12-11T09:00'});
 return {ctx,pg,db,svc,info,base};
}
test('per-issuer/year serial, no overwrite of historical records, >99, idempotent retry, rollback and identity',async t=>{
 const {ctx,pg,svc,info,base}=await make(t);
 assert.deepEqual(info.templates.find(x=>x.entityId===10).scopeChoices.map(c=>c.id),['goods','mail','representation','representationExtended','other']);
 // The historic entry predates this release; new reservation must not renumber it.
 await pg.exec("INSERT INTO crm_aho_poa(number) VALUES('М/26/99'),('СТАРЫЙ № 1')");
 const a=base(),b=base(5),c=base(10,2027);const [one,retry]=await Promise.all([svc.issue(ctx,a),svc.issue(ctx,a)]);
 assert.deepEqual(one,retry);assert.equal(one.number,'М/26/100');assert.equal((await svc.issue(ctx,b)).number,'КН/26/01');assert.equal((await svc.issue(ctx,c)).number,'М/27/01');
 await assert.rejects(svc.issue(ctx,{...a,phone:'12345'}),{status:409});
 const [first,second]=await Promise.all([svc.issue(ctx,base()),svc.issue(ctx,base())]);assert.deepEqual([first.number,second.number].sort(),['М/26/101','М/26/102']);
 await assert.rejects(pg.exec("INSERT INTO crm_aho_poa(number) VALUES('М/26/100')"));
 const before=(await pg.query('select count(*) n from crm_aho_poa')).rows[0].n;
 await pg.exec("CREATE FUNCTION fail_snap() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$; CREATE TRIGGER fail_copy BEFORE INSERT ON kn_poa_documents FOR EACH ROW EXECUTE FUNCTION fail_snap()");
 await assert.rejects(svc.issue(ctx,base()));await pg.exec('DROP TRIGGER fail_copy ON kn_poa_documents');
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,before);assert.equal((await svc.issue(ctx,base())).number,'М/26/103');
 await pg.exec("UPDATE crm_legal_entities SET director='Позднейшее изменение' WHERE id=10; UPDATE crm_employees SET full_name='Иное имя';");
 assert.deepEqual(await svc.issue(ctx,a),one);const f=await svc.attachment(ctx,one.id);const xml=await (await JSZip.loadAsync(Buffer.from(f.base64,'base64'))).file('word/document.xml').async('text');
 assert.ok(xml.includes('М/26/100')&&!xml.includes('Позднейшее изменение')&&xml.includes('QA-PASSPORT-ONLY-WORD'));
 assert.equal((await pg.query("SELECT count(*) n FROM crm_aho_poa WHERE number IN('М/26/99','СТАРЫЙ № 1')")).rows[0].n,2);
});
test('private data only in the selected binary, current permissions, rejected/changed inputs do not issue',async t=>{
 const {ctx,pg,svc,base}=await make(t);const v=base();
 for(const patch of [{templateVersion:'stale'},{scopeId:'goods'},{scopeId:'representation',scopeTarget:'Демо организация'},{scopeId:'other'},{employeeId:931},{manualPassport:'wrong'},{issued:''},{phone:'Неверно'}])await assert.rejects(svc.issue(ctx,{...v,...patch}));
 const other={...v,scopeId:'other',scopeText:'Получить конкретный тестовый акт.'};
 const made=await svc.issue(ctx,other),file=await svc.attachment(ctx,made.id);assert.equal(made.status,'awaiting_signature');
 for(const [fn,id] of [[svc.document,made.id],[svc.info,null]]){const v=JSON.stringify(await fn(ctx,id));assert.ok(!v.includes('QA-PASSPORT')&&!v.includes(other.scopeText)&&!v.includes(other.phone));}
 await assert.rejects(svc.download(ctx,made.id),{status:409});
 await assert.rejects(svc.attachment({state:{currentUser:{id:5},currentRoles:['root']}},made.id),{status:403});
 await assert.rejects(svc.attachment({state:{currentUser:{id:6},currentRoles:['aho']}},made.id),{status:404});
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=2');await assert.rejects(svc.issue(ctx,base()),{status:403});await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null');
 await pg.exec('INSERT INTO crm_readonly_users VALUES(5)');await assert.rejects(svc.issue(ctx,base()),{status:403});await pg.exec('DELETE FROM crm_readonly_users');
 const ext={...base(),employeeId:'',name:'Демо Подрядчик',position:'Курьер',manualPassport:'QA-MANUAL-A',scopeId:'goods',scopeTarget:'Поставщик Демо',scopeSubject:'Заказ Т-1'};
 const m=await svc.issue(ctx,ext),x=await svc.attachment(ctx,m.id);
 const xml=await (await JSZip.loadAsync(Buffer.from(x.base64,'base64'))).file('word/document.xml').async('text');assert.ok(xml.includes('QA-MANUAL-A')&&xml.includes('Поставщик Демо')&&!xml.includes('QA-PASSPORT-ONLY-WORD'));
 assert.ok(!JSON.stringify((await pg.query('select * from kn_poa_documents')).rows).includes('QA-MANUAL-A'));
 assert.deepEqual(await svc.attachment(ctx,made.id),file);await svc.revoke(ctx,made.id);await assert.rejects(svc.attachment(ctx,made.id),{status:409});
});
test('official corrections cannot silently bind a different issuer; no home address of an individual',()=>{
 const co={id:5,name:'Демо',inn:'1234567890',ogrn:'1234567890123',kpp:'770101001',director:'Старый директор',address:'Старый адрес'},p={...makeProfile(5,'Демо'),authoritative:true,inn:co.inn,ogrn:co.ogrn,kpp:'770101002',director:'Новый директор',address:'Новый адрес'};
 let t=U.companyForm(co,[p],[]);assert.equal(t.company.kpp,p.kpp);assert.equal(t.company.address,p.address);assert.equal(t.company.director,p.director);assert.deepEqual(t.public.needs,[]);
 assert.ok(U.companyForm(co,[{...p,inn:'0000000000'}],[]).public.needs.length);
 assert.ok(U.companyForm(co,[{...p,managerOrganization:'Условная УК',blockedReason:'authority unsourced'}],[]).public.needs.some(n=>n.includes('управляющей организации')));
 assert.ok(U.companyForm({...co,inn:'',ogrn:''},[p],[]).public.needs.length);
 t=U.companyForm({...co,inn:'123456789012',ogrn:'123456789012345'},[{...p,individual:true,inn:'123456789012',ogrn:'123456789012345'}],[]);assert.equal(t.company.address,'');assert.equal(t.company.kpp,'');
});
test('admin narrow roster and selected Word, active-role revocation, root manual only, no cross-owner reprint',async t=>{
 const {pg,svc,ctx,base}=await make(t), admin={state:{currentUser:{id:15},currentRoles:['admin']}},root={state:{currentUser:{id:14},currentRoles:['root']}};
 const readOnly={state:{currentUser:{id:16},currentRoles:['admin']}},other={state:{currentUser:{id:17},currentRoles:['company_director']}},anonymous={state:{}};
 await pg.exec("INSERT INTO crm_readonly_users VALUES(16); INSERT INTO crm_employees VALUES(10,'Уволенный','','','Должность','staff','fired','QA-FIRED')");
 assert.equal((await svc.info(root)).canUseRosterPassport,false);assert.equal((await svc.info(admin)).canUseRosterPassport,true);assert.equal((await svc.info(ctx)).canUseRosterPassport,true);
 const roster=await svc.roster(admin);assert.equal(roster.rows.length,2);
 for(const e of roster.rows)assert.deepEqual(Object.keys(e).sort(),['employment_type','full_name','id','position']);
 assert.equal(JSON.stringify(roster).includes('QA-PHONE'),false);assert.equal(JSON.stringify(roster).includes('QA-PASSPORT'),false);
 assert.deepEqual(await svc.roster(admin,8),{id:8,phone:'QA-PHONE-ONLY-SELECTED'});
 await assert.rejects(svc.roster(admin,10),{status:404});
 for(const c of [root,readOnly,other,anonymous]){await assert.rejects(svc.roster(c));await assert.rejects(svc.roster(c,8));await assert.rejects(svc.issue(c,base()));}
 const selected=await svc.issue(admin,base()),file=await svc.attachment(admin,selected.id);
 const xml=await (await JSZip.loadAsync(Buffer.from(file.base64,'base64'))).file('word/document.xml').async('text');
 assert.ok(xml.includes('QA-PASSPORT-ONLY-WORD')&&!xml.includes('QA-OTHER-NO-DISCLOSURE'));
 assert.ok(!JSON.stringify(await svc.document(admin,selected.id)).includes('QA-PASSPORT'));
 await assert.rejects(svc.download(admin,selected.id),{status:409});
 await assert.rejects(svc.attachment(ctx,selected.id),{status:404});
 for(const role of ['root','company_director'])await assert.rejects(svc.attachment({state:{currentUser:{id:15},currentRoles:[role]}},selected.id),{status:403});
 await pg.exec('INSERT INTO crm_readonly_users VALUES(15)');await assert.rejects(svc.attachment(admin,selected.id),{status:403});await pg.exec('DELETE FROM crm_readonly_users WHERE user_id=15');
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=2');await assert.rejects(svc.roster(ctx),{status:403});await assert.rejects(svc.issue(ctx,base()),{status:403});
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null');
 assert.deepEqual(await svc.attachment(admin,selected.id),file);
 const v={...base(),employeeId:'',name:'Ручной представитель',position:'Курьер',manualPassport:'Данные введены вручную'};
 const rec=await svc.issue(root,v);const manual=await svc.attachment(root,rec.id);
 const manualXml=await (await JSZip.loadAsync(Buffer.from(manual.base64,'base64'))).file('word/document.xml').async('text');assert.ok(manualXml.includes(v.manualPassport)&&!manualXml.includes('QA-PASSPORT-ONLY-WORD'));
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,2);
});
test('a managing legal entity is an explicit, independently evidenced signing chain, not a fallback director',async t=>{
 const {pg,db,ctx}=await setup({protectedWord:true});t.after(()=>pg.close());
 await pg.exec("UPDATE crm_legal_entities SET inn='7000000001',ogrn='1234567890123',kpp='770101001',address='Демо, ул. Тестовая, д. 1',director='Бывший Директор'; INSERT INTO crm_legal_entities VALUES(13,'УК Демо','7000000013','770201001','1234567890013','Демо адрес','УК Подписант');");
 const manager={...makeProfile(13,'УК Демо'),legalName:'ООО «Демо УК»',authoritative:true,inn:'7000000013',ogrn:'1234567890013',director:'УК Подписант',role:'Генеральный директор'};
 const principal={...makeProfile(1,'Демо организация'),authoritative:true,inn:'7000000001',ogrn:'1234567890123',director:'',role:'',basis:'',managerOrganization:manager.legalName,management:{managerEntityId:13,inn:manager.inn,ogrn:manager.ogrn,effectiveOn:'2026-02-02',sourceRef:'QA-only relationship'}};
 const row=(await pg.query('select * from crm_legal_entities where id=1')).rows[0];
 for(const invalid of [{...principal,management:{...principal.management,ogrn:'1234567890000'}},{...principal,blockedReason:'unconfirmed'},{...principal,management:null}]){
  const result=U.companyForm(row,[invalid,manager],[]);assert.ok(result.public.needs.length);assert.equal(result.company.director,'');}
 const f=U.companyForm(row,[principal,manager],[]);assert.deepEqual(f.public.needs,[]);assert.equal(f.company.director,manager.director);
 assert.ok(U.companyForm(row,[principal,{...manager,managerOrganization:'Other company'}],[]).public.needs.length);
 const s=service({db,templates:[],key:crypto.randomBytes(32),issuerProfiles:[principal,manager],layouts:[]});
 const opts=await s.info(ctx),v={entityId:1,requestId:crypto.randomUUID(),templateKey:'letterhead',templateVersion:opts.templates.find(t=>t.entityId===1).version,employeeId:8,phone:'+7 (000) 000-00-00',scopeId:'mail',issued:'2026-12-24T11:00',start:'2026-12-24T11:00',end:'2026-12-31T23:59'};
 await assert.rejects(s.issue(ctx,{...v,issued:'2026-02-01T11:00'}),{status:422});
 const x=await s.issue(ctx,v),file=await s.attachment(ctx,x.id),xml=await (await JSZip.loadAsync(Buffer.from(file.base64,'base64'))).file('word/document.xml').async('text');
 assert.ok(xml.includes(principal.legalName)&&xml.includes(manager.legalName)&&xml.includes(manager.director));
 assert.ok(xml.includes('Статьи 40, 42')&&xml.includes(manager.inn)&&xml.includes(manager.ogrn));
 assert.ok(!xml.includes('Бывший Директор')&&!xml.includes('ОБРАЗЕЦ')&&!xml.includes('договор управления №'));
 assert.deepEqual(await s.attachment(ctx,x.id),file);assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,1);
});

test('explicit multiple scope selection, canonical retry, selective Word, expanded draft and exact reprint',async t=>{
 const {ctx,pg,svc,base}=await make(t);
 const {scopeId,...v}=base(), goods={id:'goods',target:'Поставщик Демо',subject:'Заказ Т-1'},mail={id:'mail'},extended={id:'representationExtended',target:'Организация Демо',subject:'Учебный вопрос'};
 for(const patch of [{scopes:[]},{scopes:[mail,mail]},{scopes:[{id:'unknown'}]},{scopeId:'mail',scopes:[mail]},{scopes:[{id:'goods',target:'x'}]},{scopes:[{...mail,target:'x'}]},{scopes:[{id:'other'}]},{scopes:[mail,{id:'mailSource'}]},{scopes:[{id:'representation',target:'x',subject:'y'},extended]}])await assert.rejects(svc.issue(ctx,{...v,...patch}),{status:422});
 assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),0);
 const m=await svc.issue(ctx,{...v,scopes:[mail,goods]});assert.equal(m.number,'М/26/01');assert.equal(m.status,'awaiting_signature');
 assert.deepEqual(await svc.issue(ctx,{...v,scopes:[goods,mail]}),m);
 await assert.rejects(svc.issue(ctx,{...v,scopes:[mail]}),{status:409});
 const file=await svc.attachment(ctx,m.id), xml=await (await JSZip.loadAsync(Buffer.from(file.base64,'base64'))).file('word/document.xml').async('text');
 assert.match(xml,/Поставщик Демо/);assert.match(xml,/письменную корреспонденцию/);assert.doesNotMatch(xml,/вести переговоры/);
 assert.equal((await pg.query('select purpose from crm_aho_poa')).rows[0].purpose,'Получение товара; Получение корреспонденции');
 const newer={...v,requestId:crypto.randomUUID(),scopes:[goods,mail,extended]},n=await svc.issue(ctx,newer);
 assert.equal(n.status,'draft_incomplete');assert.equal(n.number,'М/26/02');
 const second=await svc.attachment(ctx,n.id),sx=await (await JSZip.loadAsync(Buffer.from(second.base64,'base64'))).file('word/document.xml').async('text');
 const foot=await (await JSZip.loadAsync(Buffer.from(second.base64,'base64'))).file('word/footer1.xml').async('text');assert.match(foot,/М\/26\/02/);assert.match(foot,/ЧЕРНОВИК/);assert.match(sx,/ЧЕРНОВИК/);assert.match(sx,/вести переговоры без принятия обязательств/);assert.match(sx,/представительство в суде или передоверие/);assert.match(sx,/Поставщик Демо/);assert.match(sx,/письменную корреспонденцию/);
 assert.deepEqual(await svc.attachment(ctx,n.id),second);assert.deepEqual(await svc.attachment(ctx,m.id),file);
 const meta=JSON.stringify(await svc.document(ctx,n.id));assert.doesNotMatch(meta,/QA-PASSPORT|Учебный вопрос|Поставщик Демо/);
});

test('source-attested powers stay exclusive and preserve all special constraints',()=>{
 const f={public:{scopeChoices:[{id:'goods',exclusive:true},{id:'mail'}]},grants:{goods:{text:'Учебный текст',sourceRef:'QA-only',termMonths:1,addressRequired:true,redelegation:'Учебное условие'}}};
 const display={issued:'2026-12-24T11:00',start:'2026-12-24T11:00',end:'2027-01-24T11:00'};
 assert.throws(()=>U.grant(f,{display,scopes:[{id:'goods'},{id:'mail'}]}),{status:422});
 const g=U.grant(f,{display,scopes:[{id:'goods'}]});assert.equal(g.addressRequired,true);assert.equal(g.termMonths,1);assert.equal(g.redelegation,'Учебное условие');
});

test('manual paper-signature mark is owner/role constrained, immutable, auditable and idempotent',async t=>{
 const {ctx,pg,svc,base}=await make(t),clock=Date.now(),msk=x=>new Date(x+10800000).toISOString().slice(0,16),day=86400000;
 const active={...base(),issued:msk(clock-day),start:msk(clock-day),end:msk(clock+day)};
 const future={...base(),issued:msk(clock-day),start:msk(clock+day),end:msk(clock+2*day)};
 const expired={...base(),issued:msk(clock-3*day),start:msk(clock-2*day),end:msk(clock-day)};
 const draft={...active,requestId:crypto.randomUUID(),scopeId:'representationExtended',scopeTarget:'Демо организация',scopeSubject:'Учебный вопрос'};
 const a=await svc.issue(ctx,active),f=await svc.issue(ctx,future),e=await svc.issue(ctx,expired),d=await svc.issue(ctx,draft);
 const admin={state:{currentUser:{id:5},currentRoles:['admin']}},root={state:{currentUser:{id:5},currentRoles:['root']}},other={state:{currentUser:{id:6},currentRoles:['aho']}};
 const orig=await svc.attachment(ctx,a.id),req={id:a.id,confirmed:true};
 await assert.rejects(svc.sign(ctx,{id:a.id}),{status:422});
 await assert.rejects(svc.sign(ctx,{...req,signedBy:99}),{status:422});
 await assert.rejects(svc.sign(root,req),{status:403});
 await assert.rejects(svc.sign(other,req),{status:404});
 await pg.exec("INSERT INTO crm_readonly_users VALUES(5)");await assert.rejects(svc.sign(ctx,req),{status:403});await pg.exec("DELETE FROM crm_readonly_users");
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=2');await assert.rejects(svc.sign(ctx,req),{status:403});await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=null');
 await assert.rejects(svc.sign(ctx,{id:e.id,confirmed:true}),{status:409});
 await assert.rejects(svc.sign(ctx,{id:d.id,confirmed:true}),{status:409});
 await assert.rejects(pg.exec("UPDATE crm_aho_poa SET status='active' WHERE id="+a.id));
 await assert.rejects(pg.exec("INSERT INTO kn_poa_signature_marks(registry_id,signed_by) VALUES("+a.id+",5)"));
 const [one,retry]=await Promise.all([svc.sign(ctx,req),svc.sign(admin,req)]);assert.deepEqual(one,retry);assert.equal(one.status,'active');
 assert.equal(Number(one.signedBy),5);assert.ok(Date.parse(one.signedAt)>clock-10000);
 assert.deepEqual(await svc.attachment(ctx,a.id),orig);assert.equal((await svc.document(ctx,a.id)).status,'active');
 const fu=await svc.sign(ctx,{id:f.id,confirmed:true});assert.equal(fu.status,'future');
 assert.equal((await svc.document(ctx,f.id)).status,'future');
 assert.equal(Number((await pg.query('select count(*) n from kn_poa_signature_marks')).rows[0].n),2);
 await assert.rejects(pg.exec("UPDATE kn_poa_signature_marks SET signed_by=6 WHERE registry_id="+a.id));
 await assert.rejects(pg.exec("DELETE FROM kn_poa_signature_marks WHERE registry_id="+a.id));
 await assert.rejects(pg.exec("UPDATE crm_aho_poa SET purpose='altered' WHERE id="+a.id));
 await svc.revoke(ctx,a.id);await assert.rejects(svc.sign(ctx,req),{status:409});
 await assert.rejects(pg.exec("UPDATE crm_aho_poa SET status='active' WHERE id="+a.id));
 assert.equal(Number((await pg.query('select count(*) n from kn_poa_signature_marks')).rows[0].n),2);
 // Idempotent migration does not erase the audit or change pre-existing documents.
 const dir=require('node:path').join(__dirname,'../plugins/aho-poa'),fs=require('node:fs');const sql=fs.readFileSync(dir+'/signature-up.sql','utf8');assert.ok(fs.readFileSync(dir+'/up.sql','utf8').includes(sql.split('-- Existing kn_poa_registry_lock')[0]));await pg.exec(sql);
 assert.equal(Number((await pg.query('select count(*) n from kn_poa_signature_marks')).rows[0].n),2);
 assert.equal((await pg.query('select status from crm_aho_poa where id='+d.id)).rows[0].status,'draft_incomplete');
});

test('missing selected-employee fields are one-off, guarded, and never written to HR',async t=>{
 const {ctx,pg,svc,base}=await make(t);
 await pg.exec("ALTER TABLE crm_hr_private ADD COLUMN reg_address text; DELETE FROM crm_hr_private WHERE employee_id=8");
 assert.deepEqual(await svc.requirements(ctx,8),{id:8,passportMissing:true,addressMissing:true});
 await assert.rejects(svc.requirements({state:{currentUser:{id:5},currentRoles:['root']}},8),{status:403});
 await assert.rejects(svc.requirements(ctx,9999),{status:404});
 const v=base();
 await assert.rejects(svc.issue(ctx,v),{status:422});
 await assert.rejects(svc.issue(ctx,{...v,missingPassport:'QA-ONE-OFF',missingRegistrationAddress:'QA-FORBIDDEN-ADDRESS'}),{status:409});
 const payload={...v,missingPassport:'QA-ONE-OFF'};
 const r=await svc.issue(ctx,payload),f=await svc.attachment(ctx,r.id),xml=await (await JSZip.loadAsync(Buffer.from(f.base64,'base64'))).file('word/document.xml').async('text');
 assert.match(xml,/QA-ONE-OFF/);assert.doesNotMatch(xml,/QA-OTHER-NO-DISCLOSURE/);
 assert.equal(Number((await pg.query('select count(*) n from crm_hr_private where employee_id=8')).rows[0].n),0);
 assert.doesNotMatch(JSON.stringify(await svc.document(ctx,r.id)),/QA-ONE-OFF/);
 assert.doesNotMatch(JSON.stringify((await pg.query('select * from kn_poa_documents')).rows),/QA-ONE-OFF/);
 await pg.exec("INSERT INTO crm_hr_private VALUES(8,'QA-NOW-PRESENT',null)");
 assert.deepEqual(await svc.issue(ctx,payload),r); // original immutable retry survives HR edits
 await assert.rejects(svc.issue(ctx,{...base(),missingPassport:'QA-OVERRIDE'}),{status:409});
 assert.deepEqual(await svc.requirements(ctx,8),{id:8,passportMissing:false,addressMissing:true});
 await pg.exec("INSERT INTO crm_hr_private VALUES(8,'QA-DUPLICATE',null)");
 await assert.rejects(svc.requirements(ctx,8),{status:409});await assert.rejects(svc.issue(ctx,base()),{status:409});
 assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),1);
});
test('partial private record accepts only missing address for address-required grant',async t=>{
 const {ctx,pg,db}=await make(t);
 await pg.exec("ALTER TABLE crm_hr_private ADD COLUMN reg_address text");
 const profile={...makeProfile(10,'Демо М'),scopes:{mail:{text:'Учебный адресный вариант',sourceRef:'QA-only',addressRequired:true}}};
 const svc=service({db,templates:[],key:crypto.randomBytes(32),issuerProfiles:[profile],layouts:[]}),info=await svc.info(ctx);
 const base=()=>({entityId:10,requestId:crypto.randomUUID(),templateKey:'letterhead',templateVersion:info.templates.find(x=>x.entityId===10).version,employeeId:8,phone:'+7 (000) 000-00-00',scopeId:'mail',issued:'2026-12-11T09:00',start:'2026-12-11T09:00',end:'2027-12-11T09:00'});
 assert.equal(info.templates.find(x=>x.entityId===10).scopeChoices.find(x=>x.id==='mail').addressRequired,true);
 await assert.rejects(svc.issue(ctx,base()),{status:422});
 await assert.rejects(svc.issue(ctx,{...base(),missingRegistrationAddress:'QA-ADDRESS',missingPassport:'QA-OVERRIDE'}),{status:409});
 const r=await svc.issue(ctx,{...base(),missingRegistrationAddress:'QA-ADDRESS'}),f=await svc.attachment(ctx,r.id),xml=await (await JSZip.loadAsync(Buffer.from(f.base64,'base64'))).file('word/document.xml').async('text');
 assert.match(xml,/QA-ADDRESS/);assert.match(xml,/QA-PASSPORT-ONLY-WORD/);
 assert.deepEqual((await pg.query('select reg_address from crm_hr_private where employee_id=8')).rows,[{reg_address:null}]);
 await pg.exec("UPDATE crm_hr_private SET reg_address='QA-NOW-PRESENT' WHERE employee_id=8");
 await assert.rejects(svc.issue(ctx,{...base(),missingRegistrationAddress:'QA-OVERRIDE'}),{status:409});
});

test('signature migration upgrades the actual previous registry guard without altering existing rows',async t=>{
 const {ctx,pg,svc,base}=await make(t),n=Date.now(),date=x=>new Date(x+10800000).toISOString().slice(0,16),day=86400000;
 const a=await svc.issue(ctx,{...base(),issued:date(n-day),start:date(n-day),end:date(n+day)}),before=await svc.attachment(ctx,a.id);
 const historic=(await pg.query('select * from crm_aho_poa order by id')).rows;
 await pg.exec("DROP TABLE kn_poa_signature_marks; DROP FUNCTION kn_poa_signature_guard();\nCREATE OR REPLACE FUNCTION kn_poa_registry_guard() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n IF EXISTS(SELECT 1 FROM kn_poa_documents WHERE registry_id=OLD.id) AND\n   (to_jsonb(NEW) - ARRAY['status','updatedAt','updatedById']) IS DISTINCT FROM\n   (to_jsonb(OLD) - ARRAY['status','updatedAt','updatedById']) THEN\n   RAISE EXCEPTION 'Generated document fields cannot be changed';\n END IF;\n IF EXISTS(SELECT 1 FROM kn_poa_documents WHERE registry_id=OLD.id) AND NEW.status IS DISTINCT FROM OLD.status\n   AND (coalesce(OLD.status,'') NOT IN ('active','awaiting_signature','draft_incomplete') OR NEW.status IS DISTINCT FROM 'revoked' OR\n        current_setting('kn_poa.revoke_id',true) IS DISTINCT FROM OLD.id::text) THEN\n   RAISE EXCEPTION 'Cannot reactivate a revoked document';\n END IF;\n RETURN NEW;\nEND $$;\n");
 await assert.rejects(pg.exec('UPDATE crm_aho_poa SET status=\'active\' WHERE id='+a.id));
 const migration=require('node:fs').readFileSync(require('node:path').join(__dirname,'../plugins/aho-poa/signature-up.sql'),'utf8');
 await pg.exec(migration);assert.deepEqual((await pg.query('select * from crm_aho_poa order by id')).rows,historic);assert.deepEqual(await svc.attachment(ctx,a.id),before);
 assert.equal((await svc.sign(ctx,{id:a.id,confirmed:true})).status,'active');assert.deepEqual(await svc.attachment(ctx,a.id),before);
});

test('HR uses current own global roster strategy; scoped/readonly/unassigned and other owner denied',async t=>{
 const {pg,svc,base}=await make(t),hr={state:{currentUser:{id:5},currentRoles:['hr']}},stranger={state:{currentUser:{id:6},currentRoles:['hr']}},other={state:{currentUser:{id:5},currentRoles:['company_director']}};
 await pg.exec('ALTER TABLE crm_hr_private ADD COLUMN reg_address text');
 assert.equal((await svc.info(hr)).canUseRosterPassport,true);assert.equal((await svc.info(hr)).canSign,true);
 assert.deepEqual(await svc.requirements(hr,8),{id:8,passportMissing:false,addressMissing:true});
 const roster=await svc.roster(hr);assert.doesNotMatch(JSON.stringify(roster),/QA-PASSPORT|QA-OTHER-NO-DISCLOSURE/);
 const rec=await svc.issue(hr,base(10,2098)),initial=await svc.attachment(hr,rec.id);
 const xml=await (await JSZip.loadAsync(Buffer.from(initial.base64,'base64'))).file('word/document.xml').async('text');
 assert.match(xml,/QA-PASSPORT-ONLY-WORD/);assert.doesNotMatch(xml,/QA-OTHER-NO-DISCLOSURE/);
 await assert.rejects(svc.info(stranger),{status:403});await assert.rejects(svc.info(other),{status:403});
 await pg.exec('INSERT INTO "rolesUsers" VALUES (\'hr\',6)');
 await assert.rejects(svc.attachment(stranger,rec.id),{status:404});await assert.rejects(svc.sign(stranger,{id:rec.id,confirmed:true}),{status:404});await assert.rejects(svc.revoke(stranger,rec.id),{status:404});
 await pg.exec('INSERT INTO crm_readonly_users VALUES(5)');
 await assert.rejects(svc.info(hr),{status:403});await assert.rejects(svc.sign(hr,{id:rec.id,confirmed:true}),{status:403});await assert.rejects(svc.revoke(hr,rec.id),{status:403});
 await pg.exec('DELETE FROM crm_readonly_users WHERE user_id=5');
 // Even though the AHO grant is still present, active HR alone cannot borrow it.
 for(const resource of ['crm_employees','crm_hr_private']){
  await pg.query('INSERT INTO "dataSourcesRolesResources" VALUES(2,\'main\',\'hr\',$1,true)',[resource]);
  await pg.exec('INSERT INTO "dataSourcesRolesResourcesActions" VALUES(2,\'view\',2,\'["id"]\')');
  assert.equal((await svc.info(hr)).canUseRosterPassport,false);await assert.rejects(svc.roster(hr),{status:403});await assert.rejects(svc.requirements(hr,8),{status:403});await assert.rejects(svc.issue(hr,base()),{status:403});await assert.rejects(svc.attachment(hr,rec.id),{status:403});await assert.rejects(svc.sign(hr,{id:rec.id,confirmed:true}),{status:403});
  await pg.exec('DELETE FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=2; DELETE FROM "dataSourcesRolesResources" WHERE id=2');
 }
 await pg.exec('UPDATE "dataSourcesRoles" SET strategy=\'{"actions":["create"]}\' WHERE "roleName"=\'hr\'');
 assert.equal((await svc.info(hr)).canUseRosterPassport,false);await assert.rejects(svc.issue(hr,base()),{status:403});
 await pg.exec('UPDATE "dataSourcesRoles" SET strategy=\'{"actions":["view"]}\' WHERE "roleName"=\'hr\'');
 const marked=await svc.sign(hr,{id:rec.id,confirmed:true});assert.equal(marked.status,'future');assert.deepEqual(await svc.attachment(hr,rec.id),initial);
 await svc.revoke(hr,rec.id);await assert.rejects(svc.attachment(hr,rec.id),{status:409});
 await pg.exec('DELETE FROM "rolesUsers" WHERE "userId"=5');
 await assert.rejects(svc.info(hr),{status:403});await assert.rejects(svc.issue(hr,base()),{status:403});
});

test('company director uses only current explicit unscoped personnel grants, owner-only Word and signature, read-only director denied',async t=>{
 const {ctx,pg,svc,base}=await make(t),n=Date.now(),date=x=>new Date(x+10800000).toISOString().slice(0,16),day=86400000;
 await pg.exec("ALTER TABLE crm_hr_private ADD COLUMN IF NOT EXISTS reg_address text; UPDATE crm_hr_private SET reg_address='QA-ADDRESS-ONLY-WORD' WHERE employee_id=8");
 await pg.exec("INSERT INTO roles VALUES('company_director','{\"actions\":[]}'); INSERT INTO \"rolesUsers\" VALUES('company_director',41),('company_director',42),('company_director',43); INSERT INTO \"dataSourcesRoles\" VALUES('main','company_director','{\"actions\":[]}'); INSERT INTO \"dataSourcesRolesResources\" VALUES(2,'main','company_director','crm_employees',true),(3,'main','company_director','crm_hr_private',true); INSERT INTO \"dataSourcesRolesResourcesActions\" VALUES(2,'view',null,'[\"id\",\"full_name\",\"first_name\",\"last_name\",\"position\",\"employment_type\",\"status\",\"phone\"]'),(3,'view',null,'[\"employee_id\",\"passport\",\"reg_address\"]'); INSERT INTO crm_readonly_users VALUES(42)");
 const who=(id,role='company_director')=>({state:{currentUser:{id},currentRoles:[role]}}),director=who(41),readonly=who(42),other=who(43),unassigned=who(44),ordinary=who(41,'object_manager');
 const req={...base(),issued:date(n-day),start:date(n-day),end:date(n+day)},manual={...req,requestId:crypto.randomUUID(),employeeId:'',name:'Демо Внешний',position:'Тест',manualPassport:'QA-MANUAL'};
 for(const c of [readonly,unassigned,ordinary]){await assert.rejects(svc.info(c),{status:403});await assert.rejects(svc.roster(c),{status:403});await assert.rejects(svc.requirements(c,8),{status:403});await assert.rejects(svc.issue(c,req),{status:403});}
 for(const action of ['draft','approve','preview'])await assert.rejects(svc[action](director,{}),{status:403});
 assert.equal((await svc.info(director)).canIssue,true);assert.equal((await svc.info(director)).canSign,true);assert.equal((await svc.info(director)).canUseRosterPassport,true);
 const roster=await svc.roster(director);assert.doesNotMatch(JSON.stringify(roster),/QA-PASSPORT|QA-ADDRESS|QA-OTHER-NO-DISCLOSURE/);
 for(const row of roster.rows)assert.deepEqual(Object.keys(row).sort(),['employment_type','full_name','id','position']);
 assert.deepEqual(await svc.requirements(director,8),{id:8,passportMissing:false,addressMissing:false});
 const a=await svc.issue(director,req),original=await svc.attachment(director,a.id),xml=await (await JSZip.loadAsync(Buffer.from(original.base64,'base64'))).file('word/document.xml').async('text');
 assert.match(xml,/QA-PASSPORT-ONLY-WORD/);assert.doesNotMatch(xml,/QA-OTHER-NO-DISCLOSURE|QA-ADDRESS-ONLY-WORD/);
 assert.doesNotMatch(JSON.stringify(await svc.document(director,a.id)),/QA-PASSPORT|QA-ADDRESS/);
 await assert.rejects(svc.attachment(other,a.id),{status:404});await assert.rejects(svc.sign(other,{id:a.id,confirmed:true}),{status:404});await assert.rejects(svc.revoke(other,a.id),{status:404});
 await assert.rejects(svc.sign(readonly,{id:a.id,confirmed:true}),{status:403});await assert.rejects(svc.revoke(readonly,a.id),{status:403});
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=2 WHERE "rolesResourceId"=2');
 await assert.rejects(svc.info(director),{status:403});await assert.rejects(svc.issue(director,manual),{status:403});await assert.rejects(svc.attachment(director,a.id),{status:403});await assert.rejects(svc.sign(director,{id:a.id,confirmed:true}),{status:403});
 await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET "scopeId"=NULL WHERE "rolesResourceId"=2; UPDATE "dataSourcesRolesResourcesActions" SET fields=\'["employee_id","passport"]\' WHERE "rolesResourceId"=3');
 await assert.rejects(svc.info(director),{status:403});await pg.exec('UPDATE "dataSourcesRolesResourcesActions" SET fields=\'["employee_id","passport","reg_address"]\' WHERE "rolesResourceId"=3');
 await pg.exec('INSERT INTO "dataSourcesRolesResourcesActions" VALUES(3,\'view\',null,\'["employee_id","passport","reg_address"]\')');
 await assert.rejects(svc.info(director),{status:403});
 await pg.exec('DELETE FROM "dataSourcesRolesResourcesActions" WHERE "rolesResourceId"=3; INSERT INTO "dataSourcesRolesResourcesActions" VALUES(3,\'view\',null,\'["employee_id","passport","reg_address"]\')');
 const signed=await svc.sign(director,{id:a.id,confirmed:true});assert.equal(signed.status,'active');assert.deepEqual(await svc.attachment(director,a.id),original);
 await svc.revoke(director,a.id);await assert.rejects(svc.attachment(director,a.id),{status:409});
 const b=await svc.issue(director,manual);assert.equal(b.status,'awaiting_signature');
 await pg.exec('DELETE FROM "rolesUsers" WHERE "roleName"=\'company_director\' AND "userId"=41');await assert.rejects(svc.info(director),{status:403});await assert.rejects(svc.revoke(director,b.id),{status:403});
 // Existing department role remains intact.
 assert.equal((await svc.info(ctx)).canIssue,true);
});
