const test=require('node:test'),assert=require('node:assert/strict'),{setup}=require('./aho_poa_support.cjs');
test('draft-only to authorized, scoped, immutable version',async t=>{
 const {pg,svc,ctx}=await setup();t.after(()=>pg.close());const opt={entityId:1,layoutKey:'fixture-only',title:'Тест назначения',scope:'Условные действия в учебной базе',basis:'Демо основание',place:'Демо город',redelegation:'Условие проверено в тестовом бланке',signer:'Демо подписант',approvalRef:'Демо входящий 1',issuerConfirmation:'Демо организация',confirmed:true,explicitIssuerMapping:true,forApproval:true};
 const draft=await svc.draft(ctx,opt);assert.equal(draft.proof,null);assert.match(draft.title,/ЧЕРНОВИК/);assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
 await assert.rejects(svc.approve(ctx,opt),{status:403});await pg.exec('INSERT INTO kn_poa_approvers VALUES(5)');
 const checked=await svc.draft(ctx,opt);assert.ok(checked.proof);
 for(const ch of [{explicitIssuerMapping:false},{scope:'Подменённый текст'},{issuerConfirmation:'Другой'},{signer:'[не указано]'}])await assert.rejects(svc.approve(ctx,{...opt,...ch,proof:checked.proof}));
 await svc.approve(ctx,{...opt,proof:checked.proof});await svc.approve(ctx,{...opt,proof:checked.proof});assert.equal((await pg.query('SELECT count(*) n FROM kn_poa_template_versions')).rows[0].n,1);
 await assert.rejects(pg.exec("UPDATE kn_poa_template_versions SET form='{}'"));
 const old=(await svc.info(ctx)).templates.find(x=>x.title===opt.title),v2={...opt,scope:'Иная редакция учебного полномочия'};const preview2=await svc.draft(ctx,v2);await svc.approve(ctx,{...v2,proof:preview2.proof});const updated=(await svc.info(ctx)).templates.filter(x=>x.title===opt.title);assert.equal(updated.length,1);assert.notEqual(updated[0].version,old.version);
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
});
