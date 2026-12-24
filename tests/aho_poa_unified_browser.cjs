'use strict';
// Exercise deployed block (including includes) against a synthetic API contract.
// Service/database tests separately verify actual issuance and encrypted Word snapshot.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {word,mime}=require('../plugins/aho-poa/word'),root=path.join(__dirname,'..');
function expand(file){return fs.readFileSync(path.join(root,file),'utf8').replace(/^\/\/ @include (\S+)[ \t]*$/gm,(_,s)=>expand(s));}
(async()=>{let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking']});
 const page=await browser.newPage({viewport:{width:1280,height:850},locale:'ru-RU',timezoneId:'America/New_York'});
 const errors=[],issued=[],operations=[],phoneGets=[],registry=[],docs=new Map();
 page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>r.request().url().startsWith('http://aho.test')?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="mount"></main>'}):r.abort());
 await page.goto('http://aho.test/admin/dashpage01/tab/hometabaho1');
 const co=[{id:1,name:'ООО Учебная компания'},{id:2,name:'Нет реквизитов'}],employees=[{id:8,full_name:'Учебный Сотрудник',employment_type:'staff'},{id:9,full_name:'Нет телефона',employment_type:'external'}];
 const choices=[{id:'goods',title:'Получение товара',available:true,requiresTarget:true,requiresSubject:true,description:'Учебные ограничения'},{id:'mail',title:'Получение корреспонденции',available:true,termMonths:1},{id:'representation',title:'Представление интересов',available:true,requiresTarget:true,requiresSubject:true},{id:'other',title:'Другое',available:false}];
 const sample={direct:true,unified:true,key:'issuer-fixture',version:'1',entityId:1,title:'Доверенность',scopeChoices:choices,passport:true,position:true};
 await page.exposeFunction('entry',async({url,data,params})=>{
  operations.push(url);let out=[];
  if(url==='crmAhoPoa:options')out={ready:true,canUseRosterPassport:true,templates:[sample,{...sample,entityId:2,needs:['ИНН','ОГРН']}]};
  else if(url==='crm_legal_entities:list')out=co;
  else if(url==='crm_employees:list'){assert.ok(!params.page);out=employees;}
  else if(url==='crm_employees:get')throw Error('unexpected generic HR request');
  else if(url==='crmAhoPoa:roster'){
   if(params?.filterByTk){phoneGets.push(params.filterByTk);const id=Number(params.filterByTk);out={id,phone:id===8?'+7 900 000 00 01':''};}else out=employees;
  }
  else if(url==='crm_aho_poa:list')out=registry;
  else if(url==='crmAhoPoa:issue'){issued.push(data);const id=issued.length,number='АХО-Д/2026/'+id;
   registry.push({id,number,to_whom:'Учебный представитель',purpose:'Доверенность',legal_entity_id:1,issued_on:data.issued.slice(0,10),valid_until:data.end.slice(0,10),poa_starts_at:data.start+':00+03:00',poa_ends_at:data.end+':00+03:00',poa_can_print:true,status:'awaiting_signature'});
   docs.set(id,await word({title:'Учебная доверенность',number,lines:[number,'Синтетический текст']}));
   out={id,number,status:'awaiting_signature'};
  } else if(url==='crmAhoPoa:word'){return {syntheticWord:docs.get(Number(params.filterByTk)).toString('base64'),mime};}
  else if(url==='roles:get')out={resources:[],actions:{}};
  return {data:{data:out}};
 });
 await page.evaluate(()=>{localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.fetch=async()=>new Response(JSON.stringify({data:{id:5,roles:[{name:'aho'}]}}),{headers:{'Content-Type':'application/json'}});window.ctx={element:document.querySelector('main'),render:html=>document.querySelector('main').innerHTML=html,api:{auth:{role:'aho'},request:async req=>{const r=await window.entry(req);if(!r.syntheticWord)return r;return {data:new Blob([Uint8Array.from(atob(r.syntheticWord),c=>c.charCodeAt(0))],{type:r.mime})};},resource:()=>({list:()=>Promise.resolve({data:[]})})}};});
 await page.addScriptTag({content:'(async()=>{'+expand('src/crm-aho.js')+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})'});
 await page.locator('button[data-tab=poa]').waitFor();await page.locator('button[data-tab=poa]').click();
 const action=page.getByRole('button',{name:'Сформировать доверенность',exact:true});assert.equal(await action.count(),1);await action.click();
 const select=async(label,name)=>{await page.getByRole('button',{name:label,exact:true}).click();await page.getByRole('button',{name,exact:true}).click();};
 const save=page.locator('[data-issue]'),phone=page.locator('[name=phone]'),scope=page.locator('[name=scopeText]');
 await select('Компания','ООО Учебная компания');await select('Кому выдать','Учебный Сотрудник');
 await phone.waitFor();await page.waitForFunction(()=>document.querySelector('[name=phone]').value==='+7 900 000 00 01');
 assert.deepEqual(phoneGets,['8']);assert.ok(await save.isDisabled());assert.ok(await page.locator('[name=manualPassport]').isHidden());
 await phone.fill('+7 900 000 00 02');await select('Полномочия','Получение корреспонденции');assert.ok(await scope.isHidden());assert.ok(await save.isEnabled());
 assert.equal(await page.getByRole('button',{name:'1 месяц · по бланку'}).getAttribute('aria-pressed'),'true');
 assert.ok(await page.getByRole('button',{name:'7 дней',exact:true}).isDisabled());
 const d1=page.waitForEvent('download');await save.click();const f1=await d1;const buf=fs.readFileSync(await f1.path());assert.ok(buf.length>100);assert.ok(f1.suggestedFilename().includes('АХО-Д-2026-1'));
 await page.locator('tr[data-rec="poa:1"]').waitFor();await page.locator('tr[data-rec="poa:1"]').click();const d2=page.waitForEvent('download');await page.locator('[data-word]').click();const f2=await d2;assert.ok(buf.equals(fs.readFileSync(await f2.path())));assert.equal(issued.length,1);assert.equal(issued[0].phone,'+7 900 000 00 02');assert.equal(issued[0].scopeId,'mail');assert.ok(!('scopeText' in issued[0]));assert.ok(!('manualPassport' in issued[0]));await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 await action.click();await select('Компания','Нет реквизитов');await page.getByText('В карточке компании не хватает реквизитов: ИНН, ОГРН.').waitFor();assert.ok(await save.isDisabled());
 await select('Компания','ООО Учебная компания');await select('Кому выдать','Нет в справочнике · ввести вручную');await select('Полномочия','Получение товара');assert.ok(await scope.isHidden());assert.ok(await page.locator('[name=scopeTarget]').isVisible());assert.ok(await page.locator('[name=scopeSubject]').isVisible());assert.ok(await save.isDisabled());
 await page.locator('[name=name]').fill('Учебный подрядчик');await page.locator('[name=position]').fill('Тест');await page.locator('[name=manualPassport]').fill('Учебный реквизит');await phone.fill('+7 900 000 00 03');await page.locator('[name=scopeTarget]').fill('Учебный поставщик');await page.locator('[name=scopeSubject]').fill('Учебный заказ');assert.ok(await save.isEnabled());
 await select('Полномочия','Другое');assert.ok(await save.isDisabled());await scope.fill('Иной учебный текст');await page.getByRole('button',{name:'1 год',exact:true}).click();assert.ok(await save.isEnabled());
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.querySelector('.poa-sheet').scrollWidth<=document.querySelector('.poa-sheet').clientWidth+1));
 const d3=page.waitForEvent('download');await save.click();await d3;assert.equal(issued.length,2);assert.equal(issued[1].scopeId,'other');assert.equal(issued[1].scopeText,'Иной учебный текст');assert.ok(!('scopeTarget' in issued[1]));assert.ok(!('scopeSubject' in issued[1]));assert.equal(issued[1].manualPassport,'Учебный реквизит');assert.equal(issued[1].kind,'external');assert.ok(!('passport' in issued[1]));
 assert.ok(!operations.some(x=>/crmAhoPoa:(draft|approve|preview|document)|crm_hr_private/.test(x)));assert.deepEqual(errors,[]);
 console.log('PASS unified АХО entry point, scoped telephone, overrides, approved term, manual/custom clauses, missing company, 1-year validity, mobile, byte-identical Word reprint');
}finally{await browser?.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
