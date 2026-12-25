'use strict';
// Real service and encrypted Word/registry end-to-end through the actual АХО block.
// Synthetic PGlite database and CRM API adapter only; no production traffic.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setup}=require('./aho_poa_support.cjs'),{service}=require('../plugins/aho-poa/service'),root=path.join(__dirname,'..');
function expand(file){return fs.readFileSync(path.join(root,file),'utf8').replace(/^\/\/ @include (\S+)[ \t]*$/gm,(_,s)=>expand(s));}
(async()=>{let browser;const {pg,db,ctx}=await setup({protectedWord:true});const activeRole=process.env.AHO_UI_ROLE||'aho';ctx.state.currentRoles=[activeRole];
try{
 await pg.exec("ALTER TABLE crm_hr_private ADD COLUMN reg_address text; DELETE FROM crm_hr_private WHERE employee_id=9; ALTER TABLE crm_employees ADD COLUMN IF NOT EXISTS phone text; UPDATE crm_employees SET full_name='Учебный Сотрудник',phone='+7 900 000 00 01' where id=8; UPDATE crm_employees SET full_name='Нет телефона' where id=9; UPDATE crm_legal_entities SET name='Нет реквизитов' WHERE id=2; INSERT INTO crm_legal_entities VALUES(5,'ООО Учебная компания','0000000000','770001001','0000000000000','г. Тест, учебный адрес','Учебный Подписант')");
 const svc=service({db,templates:[],layouts:[],issuerProfiles:[{id:5,crmName:'ООО Учебная компания',legalName:'ООО Учебная компания',role:'Директор',basis:'Устав',place:'г. Тест',sourceRef:'QA-only'}],key:require('node:crypto').randomBytes(32)});
 browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking']});
 const page=await browser.newPage({viewport:{width:1280,height:850},locale:'ru-RU',timezoneId:'America/New_York'});
 const errors=[],issued=[],operations=[],phoneGets=[],registry=[],docs=new Map(),poaRosterRequests=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>r.request().url().startsWith('http://aho.test')?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="mount"></main>'}):r.abort());
 await page.goto('http://aho.test/admin/dashpage01/tab/hometabaho1');
 await page.exposeFunction('entry',async({url,data,params})=>{
  operations.push(url);let out=[];
  if(url==='crmAhoPoa:options')out=await svc.info(ctx);
  else if(url==='crm_legal_entities:list')out=(await pg.query('select id,name from crm_legal_entities order by id')).rows;
  else if(url==='crm_employees:list'){assert.ok(!params.page,'wizard must not use generic HR');out=(await pg.query('select id,full_name,position,employment_type from crm_employees order by id')).rows;}
  else if(url==='crm_employees:get')throw Error('wizard must not use generic HR get');
  else if(url==='crmAhoPoa:roster'){
   if(params?.filterByTk){phoneGets.push(params.filterByTk);out=await svc.roster(ctx,params.filterByTk);assert.deepEqual(Object.keys(out).sort(),['id','phone']);}
   else{poaRosterRequests.push(1);out=await svc.roster(ctx);for(const row of Array.isArray(out)?out:out.rows){assert.deepEqual(Object.keys(row).sort(),['employment_type','full_name','id','position']);}}
  }
  else if(url==='crmAhoPoa:requirements'){out=await svc.requirements(ctx,params.filterByTk);assert.deepEqual(Object.keys(out).sort(),['addressMissing','id','passportMissing']);}
  else if(url==='crm_aho_poa:list')out=(await pg.query('select p.*,d.starts_at poa_starts_at,d.ends_at poa_ends_at,m.signed_at poa_signed_at,true poa_can_print from crm_aho_poa p left join kn_poa_documents d on d.registry_id=p.id left join kn_poa_signature_marks m on m.registry_id=p.id')).rows;
  else if(url==='crmAhoPoa:issue'){issued.push(data);out=await svc.issue(ctx,data);}
  else if(url==='crmAhoPoa:sign'){out=await svc.sign(ctx,data);}
  else if(url==='crmAhoPoa:word'){const f=await svc.attachment(ctx,params.filterByTk);return {syntheticWord:f.base64,mime:f.mime};}
  else if(url==='roles:get')out={resources:[],actions:{}};
  return {data:{data:out}};
 });
 await page.evaluate((activeRole)=>{localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.fetch=async()=>new Response(JSON.stringify({data:{id:5,roles:[{name:activeRole}]}}),{headers:{'Content-Type':'application/json'}});window.ctx={element:document.querySelector('main'),render:html=>document.querySelector('main').innerHTML=html,api:{auth:{role:activeRole},request:async req=>{const r=await window.entry(req);if(!r.syntheticWord)return r;return {data:new Blob([Uint8Array.from(atob(r.syntheticWord),c=>c.charCodeAt(0))],{type:r.mime})};},resource:()=>({list:()=>Promise.resolve({data:[]})})}};},activeRole);
 await page.addScriptTag({content:'(async()=>{'+expand('src/crm-aho.js')+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})'});
 await page.locator('button[data-tab=poa]').waitFor();await page.locator('button[data-tab=poa]').click();
 const action=page.getByRole('button',{name:'Сформировать доверенность',exact:true});assert.equal(await action.count(),1);await action.click();
 const select=async(label,name)=>{if(label==='Полномочия'){await page.getByRole('checkbox',{name,exact:true}).check();return;}await page.getByRole('button',{name:label,exact:true}).click();await page.getByRole('button',{name,exact:true}).click();};
 const save=page.locator('[data-issue]'),phone=page.locator('[name=phone]'),scope=page.locator('[name=other-text]');
 if(activeRole==='root'){
  await page.getByText('Для автозаполнения кадровых данных используйте доступную роль АХО или администратора. Сейчас можно ввести представителя вручную.').waitFor();
  assert.ok(await page.locator('[name=name]').isVisible());assert.ok(await page.getByRole('button',{name:'Кому выдать',exact:true}).isDisabled());
  await select('Компания','ООО Учебная компания');await select('Полномочия','Получение корреспонденции');
  await page.locator('[name=name]').fill('Учебный внешний представитель');await page.locator('[name=position]').fill('Представитель');await page.locator('[name=manualPassport]').fill('QA-MANUAL');await phone.fill('+7 900 000 00 04');assert.ok(await save.isEnabled());
  const dl=page.waitForEvent('download');await save.click();const f=await dl;const bytes=fs.readFileSync(await f.path());assert.ok(bytes.length>100);const xml=require('node:child_process').execFileSync('unzip',['-p',await f.path(),'word/document.xml'],{encoding:'utf8'});assert.match(xml,/QA-MANUAL/);assert.doesNotMatch(xml,/QA-PASSPORT-ONLY-WORD|QA-OTHER-NO-DISCLOSURE/);
  await page.locator('tr[data-rec="poa:1"]').waitFor();await page.locator('tr[data-rec="poa:1"]').click();const dl2=page.waitForEvent('download');await page.locator('[data-word]').click();const f2=await dl2;assert.equal(f2.suggestedFilename(),f.suggestedFilename());assert.ok(bytes.equals(fs.readFileSync(await f2.path())));
  assert.equal(issued.length,1);assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),1);assert.equal(issued[0].employeeId,'');assert.deepEqual(phoneGets,[]);assert.deepEqual(poaRosterRequests,[]);assert.deepEqual(errors,[]);
  console.log('PASS '+activeRole+': manual issue, real Word and reprint, no privileged directory/phone reads');return;
 }
 await select('Компания','ООО Учебная компания');await select('Кому выдать','Учебный Сотрудник');
 await phone.waitFor();await page.waitForFunction(()=>document.querySelector('[name=phone]').value==='+7 900 000 00 01');
 assert.deepEqual(poaRosterRequests,[1]);assert.deepEqual(phoneGets,['8']);assert.ok(await save.isDisabled());assert.ok(await page.locator('[name=manualPassport]').isHidden());
 await phone.fill('+7 900 000 00 02');await select('Полномочия','Получение корреспонденции');assert.ok(await scope.isHidden());assert.ok(await save.isEnabled());
 assert.ok(await page.getByRole('button',{name:'7 дней',exact:true}).isEnabled());
 await page.getByText('Изменить даты и время · МСК').click();await page.locator('[name=issued]').fill('2026-12-24T11:00');await page.locator('[name=start]').fill('2026-12-24T11:00');
 const d1=page.waitForEvent('download');await save.click();const f1=await d1;const buf=fs.readFileSync(await f1.path());assert.ok(buf.length>100);assert.equal(f1.suggestedFilename(),'Доверенность-КН-26-01.docx');
 const xml=require('node:child_process').execFileSync('unzip',['-p',await f1.path(),'word/document.xml'],{encoding:'utf8'});assert.match(xml,/КН\/26\/01/);assert.match(xml,/QA-PASSPORT-ONLY-WORD/);assert.match(xml,/\+7 900 000 00 02/);assert.doesNotMatch(xml,/QA-OTHER-NO-DISCLOSURE/);
 await page.locator('tr[data-rec="poa:1"]').waitFor();await page.locator('tr[data-rec="poa:1"]').click();const d2=page.waitForEvent('download');await page.locator('[data-word]').click();const f2=await d2;assert.equal(f2.suggestedFilename(),f1.suggestedFilename());assert.ok(buf.equals(fs.readFileSync(await f2.path())));assert.equal(issued.length,1);assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),1);assert.equal((await pg.query('select number from crm_aho_poa')).rows[0].number,'КН/26/01');assert.equal(issued[0].phone,'+7 900 000 00 02');assert.deepEqual(issued[0].scopes,[{id:'mail'}]);assert.ok(!('scopeText' in issued[0]));assert.ok(!('manualPassport' in issued[0]));await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await action.click();await select('Компания','Нет реквизитов');await page.getByText(/В карточке компании не хватает реквизитов/).waitFor();assert.ok(await save.isDisabled());
 await select('Компания','ООО Учебная компания');await select('Кому выдать','Нет в справочнике · ввести вручную');await select('Полномочия','Получение товара');assert.ok(await scope.isHidden());assert.ok(await page.locator('[name=goods-target]').isVisible());assert.ok(await page.locator('[name=goods-subject]').isVisible());assert.ok(await save.isDisabled());
 await page.locator('[name=name]').fill('Учебный подрядчик');await page.locator('[name=position]').fill('Тест');await page.locator('[name=manualPassport]').fill('Учебный реквизит');await phone.fill('+7 900 000 00 03');await page.locator('[name=goods-target]').fill('Учебный поставщик');await page.locator('[name=goods-subject]').fill('Учебный заказ');assert.ok(await save.isEnabled());
 await page.getByRole('checkbox',{name:'Получение товара',exact:true}).uncheck();await select('Полномочия','Другое');assert.ok(await save.isDisabled());await scope.fill('Иной учебный текст');await page.getByRole('button',{name:'1 год',exact:true}).click();assert.ok(await save.isEnabled());
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.querySelector('.poa-sheet').scrollWidth<=document.querySelector('.poa-sheet').clientWidth+1));
 const d3=page.waitForEvent('download');await save.click();const f3=await d3;const xml3=require('node:child_process').execFileSync('unzip',['-p',await f3.path(),'word/document.xml'],{encoding:'utf8'});assert.match(xml3,/Иной учебный текст/);assert.match(xml3,/Учебный реквизит/);assert.doesNotMatch(xml3,/QA-PASSPORT-ONLY-WORD/);assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),2);assert.equal(issued.length,2);assert.deepEqual(issued[1].scopes,[{id:'other',text:'Иной учебный текст'}]);assert.ok(!('scopeTarget' in issued[1]));assert.ok(!('scopeSubject' in issued[1]));assert.equal(issued[1].manualPassport,'Учебный реквизит');assert.equal(issued[1].kind,'external');assert.ok(!('passport' in issued[1]));
 await page.locator('tr[data-rec="poa:2"]').waitFor();await page.setViewportSize({width:1280,height:850});await action.click();await select('Компания','ООО Учебная компания');await select('Кому выдать','Учебный Сотрудник');await page.waitForFunction(()=>document.querySelector('[name=phone]').value==='+7 900 000 00 01');await select('Полномочия','Получение товара');await page.locator('[name=goods-target]').fill('Учебный поставщик');await page.locator('[name=goods-subject]').fill('Учебный заказ № 1');await select('Полномочия','Получение корреспонденции');await select('Полномочия','Представление интересов компании (расширенное)');assert.ok(await page.getByRole('checkbox',{name:'Представление интересов',exact:true}).isDisabled());assert.ok(await save.isDisabled());await page.locator('[name=representationExtended-target]').fill('Учебная организация');await page.locator('[name=representationExtended-subject]').fill('Учебный вопрос');assert.ok(await save.isEnabled());const gd=page.waitForEvent('download');await save.click();const gf=await gd;const gx=require('node:child_process').execFileSync('unzip',['-p',await gf.path(),'word/document.xml'],{encoding:'utf8'});assert.match(gx,/Учебный поставщик/);assert.match(gx,/Учебный заказ № 1/);assert.match(gx,/не включает заключение или изменение договоров/);assert.match(gx,/письменную корреспонденцию/);assert.match(gx,/вести переговоры/);assert.match(gx,/ЧЕРНОВИК/);assert.equal((await pg.query('select status from crm_aho_poa where id=3')).rows[0].status,'draft_incomplete');assert.equal(Number((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n),3);assert.equal(new Set((await pg.query('select number from crm_aho_poa')).rows.map(r=>r.number)).size,3);

 // Real UI confirmation of a fresh synthetic document, without changing its Word.
 await page.locator('tr[data-rec="poa:3"]').waitFor();await page.locator('tr[data-rec="poa:3"]').click();assert.equal(await page.locator('[data-sign]').count(),0);await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await action.click();await select('Компания','ООО Учебная компания');await select('Кому выдать','Учебный Сотрудник');await page.waitForFunction(()=>document.querySelector('[name=phone]').value==='+7 900 000 00 01');await select('Полномочия','Получение корреспонденции');
 const newDownload=page.waitForEvent('download');await save.click();const newFile=await newDownload;const original=fs.readFileSync(await newFile.path());
 await page.locator('tr[data-rec="poa:4"]').waitFor();await page.locator('tr[data-rec="poa:4"]').click();await page.getByRole('button',{name:'Отметить подписанной',exact:true}).click();assert.equal(Number((await pg.query('select count(*) n from kn_poa_signature_marks')).rows[0].n),0);
 await page.getByRole('button',{name:'Подтвердить фактическую подпись',exact:true}).click();await page.locator('[data-sign]').waitFor({state:'detached'});
 assert.equal((await pg.query('select status from crm_aho_poa where id=4')).rows[0].status,'active');assert.equal(Number((await pg.query('select count(*) n from kn_poa_signature_marks')).rows[0].n),1);
 await page.locator('tr[data-rec="poa:4"]').getByText('Действует',{exact:true}).waitFor();await page.getByRole('button',{name:'Действующие · 1',exact:true}).waitFor();
 await page.locator('tr[data-rec="poa:4"]').click();await page.locator(".hr-box-t small").getByText(/Подпись отмечена/).waitFor();assert.equal(await page.locator('[data-sign]').count(),0);
 const lastDownload=page.waitForEvent('download');await page.locator('[data-word]').click();const lastFile=await lastDownload;assert.ok(original.equals(fs.readFileSync(await lastFile.path())));
 await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await page.locator('tr[data-rec="poa:3"]').waitFor();await action.click();await select('Компания','ООО Учебная компания');await select('Кому выдать','Нет телефона');await select('Полномочия','Получение корреспонденции');
 const fallback=page.locator('[name=missingPassport]');await fallback.waitFor();assert.ok(await page.locator('[name=missingRegistrationAddress]').isHidden());assert.ok(await save.isDisabled());
 await fallback.fill('QA-MISSING-PASSPORT');await phone.fill('+7 900 000 00 04');assert.ok(await save.isEnabled());const extra=page.waitForEvent('download');await save.click();const ef=await extra,ex=require('node:child_process').execFileSync('unzip',['-p',await ef.path(),'word/document.xml'],{encoding:'utf8'});assert.match(ex,/QA-MISSING-PASSPORT/);assert.doesNotMatch(ex,/QA-PASSPORT-ONLY-WORD/);assert.equal(Number((await pg.query('select count(*) n from crm_hr_private where employee_id=9')).rows[0].n),0);
 assert.equal(issued[4].missingPassport,'QA-MISSING-PASSPORT');assert.ok(!('missingRegistrationAddress' in issued[4]));
 assert.ok(!operations.some(x=>/crmAhoPoa:(draft|approve|preview|document)|crm_hr_private/.test(x)));assert.deepEqual(errors,[]);
 console.log('PASS: real protected service + PGlite + browser, unique per-company numbers, selected Word-only identity, exact reprint, constrained goods and manual issuance');
}finally{await browser?.close();await pg.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
