const test=require('node:test'),assert=require('node:assert/strict'),{setup}=require('./aho_poa_support.cjs');
test('draft-only to authorized, scoped, immutable version',async t=>{
 const {pg,svc,ctx}=await setup();t.after(()=>pg.close());const opt={entityId:1,layoutKey:'fixture-only',title:'Тест назначения',scope:'Условные действия в учебной базе',basis:'Демо основание',place:'Демо город',redelegation:'Условие проверено в тестовом бланке',signer:'Демо подписант',approvalRef:'Демо входящий 1',issuerConfirmation:'Демо организация',confirmed:true,explicitIssuerMapping:true,forApproval:true};
 const draft=await svc.draft(ctx,opt);assert.equal(draft.proof,null);assert.match(draft.title,/ЧЕРНОВИК/);assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
 await assert.rejects(svc.approve(ctx,opt),{status:403});await pg.exec('INSERT INTO kn_poa_approvers VALUES(5)');
 const checked=await svc.draft(ctx,opt);assert.ok(checked.proof);
 for(const ch of [{explicitIssuerMapping:false},{scope:'Подменённый текст'},{issuerConfirmation:'Другой'},{signer:'[не указано]'},{scope:'⟦уточнить договор⟧'}])await assert.rejects(svc.approve(ctx,{...opt,...ch,proof:checked.proof}));
 await svc.approve(ctx,{...opt,proof:checked.proof});await svc.approve(ctx,{...opt,proof:checked.proof});assert.equal((await pg.query('SELECT count(*) n FROM kn_poa_template_versions')).rows[0].n,1);
 await assert.rejects(pg.exec("UPDATE kn_poa_template_versions SET form='{}'"));
 const old=(await svc.info(ctx)).templates.find(x=>x.title===opt.title),v2={...opt,scope:'Иная редакция учебного полномочия'};const preview2=await svc.draft(ctx,v2);await svc.approve(ctx,{...v2,proof:preview2.proof});const updated=(await svc.info(ctx)).templates.filter(x=>x.title===opt.title);assert.equal(updated.length,1);assert.notEqual(updated[0].version,old.version);
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
});

test('issuer-specific drafts: no cross-company reuse, missing authority stays draft, no real names in fixture',async t=>{
 const {pg,db,ctx}=await setup();t.after(()=>pg.close());const {service}=require('../plugins/aho-poa/service'),fixture=require('../plugins/aho-poa/synthetic-layout.json');
 const layout={...fixture,entityId:1,review:{displayTitle:'Демо вариант',purposeTitle:'Только подтверждённое назначение',sourceMatched:true,preset:{basis:'Только учебное основание',scope:'Условный предмет без реальных прав'},sourceRef:'private-test-reference'}};
 const svc=service({db,layouts:[layout],templates:[],key:Buffer.alloc(32,1)});
 assert.deepEqual((await svc.info(ctx)).layouts[0],{key:layout.key,label:'Демо вариант',entityId:1,source:'sample',title:layout.review.purposeTitle,missing:[]});
 const hints=await svc.draft(ctx,{layoutKey:layout.key,entityId:1,defaultsOnly:true});assert.equal(hints.fields.basis,'Только учебное основание');assert.equal(hints.fields.scope,'Условный предмет без реальных прав');assert.ok(!JSON.stringify(hints).includes('private-test-reference'));assert.equal(hints.fields.signer,undefined);await assert.rejects(svc.draft(ctx,{layoutKey:layout.key,entityId:2,defaultsOnly:true}),{status:422});
 const draft=await svc.draft(ctx,{layoutKey:layout.key,entityId:1});assert.match(draft.title,/ЧЕРНОВИК/);assert.match(draft.title,/подтверждённое назначение/);assert.equal(draft.proof,null);
 await assert.rejects(svc.draft(ctx,{layoutKey:layout.key,entityId:2}),{status:422});
 await pg.exec('INSERT INTO kn_poa_approvers VALUES(5)');await assert.rejects(svc.draft(ctx,{layoutKey:layout.key,entityId:1,forApproval:true}),{status:422});
 assert.equal((await pg.query('select count(*) n from kn_poa_template_versions')).rows[0].n,0);
});

test('an original kept for reference cannot publish via approval even for an administrator',async t=>{
 const {pg,db,ctx}=await setup();t.after(()=>pg.close());const orig=require('../plugins/aho-poa/synthetic-layout.json');
 const layout={...orig,entityId:1,review:{sourceDraftOnly:'source cannot be automatically reissued',purposeTitle:'Учебный образец'}};
 const svc=require('../plugins/aho-poa/service').service({db,layouts:[layout],templates:[],key:Buffer.alloc(32,1)});
 assert.ok((await svc.info(ctx)).layouts[0].sampleOnly);const opt={entityId:1,layoutKey:layout.key};
 const draft=await svc.draft(ctx,opt);assert.match(draft.title,/ЧЕРНОВИК/);assert.equal(draft.proof,null);
 const admin={state:{currentUser:{id:5},currentRoles:['admin']}};await assert.rejects(svc.draft(admin,{...opt,forApproval:true}),{status:422});
 await assert.rejects(svc.approve(admin,{...opt,confirmed:true}),{status:422});assert.equal((await pg.query('select count(*) n from kn_poa_template_versions')).rows[0].n,0);
});
