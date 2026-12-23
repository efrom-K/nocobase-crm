'use strict';
// Browser exercises real deploy-block sources and real service + PostgreSQL WASM; CRM session/API adapter is synthetic.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {setup}=require('./aho_poa_support.cjs'),{service}=require('../plugins/aho-poa/service'),fixture=require('../plugins/aho-poa/synthetic-layout.json'),root=path.join(__dirname,'..');
const demo={...fixture,key:'direct-fixture',entityId:1,review:{purposeTitle:'Учебный бланк',issuerLegalForm:'ООО',sourceMatched:true,directProfile:{complete:true,scope:'Учебное полномочие',place:'Тестовый город',basis:'Учебное основание',redelegation:'Учебное ограничение',signerRole:'Учебный руководитель',sourceRef:'demo'}}};
const neutral={...demo,key:'neutral-fixture',entityId:2,review:{purposeTitle:'Неполный учебный бланк',issuerLegalForm:'ООО',sourceMatched:false}};
const alternate={...neutral,key:'alternate-fixture',review:{...neutral.review,purposeTitle:'Другой учебный бланк'}};
const monthly={...demo,key:'monthly-fixture',entityId:3,review:{...demo.review,purposeTitle:'Месячный учебный бланк',directProfile:{...demo.review.directProfile,termMonths:1}}};
const monthlyNeutral={...neutral,key:'monthly-neutral',entityId:3};
function expand(file){return fs.readFileSync(path.join(root,file),'utf8').replace(/^\/\/ @include (\S+)[ \t]*$/gm,(_,s)=>expand(s));}
(async()=>{const {pg,db,ctx}=await setup({protectedWord:true}),svc=service({db,templates:[],layouts:[demo,neutral,alternate,monthly,monthlyNeutral],key:require('node:crypto').randomBytes(32)});let browser;
try{
 await pg.query('INSERT INTO crm_legal_entities VALUES (3,$1,$2,$3,$4,$5,$6)',['Месячная организация','0000000000','','0000000000000','','Учебный Подписант']);
 browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking']});
 const dir=process.env.AHO_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'aho-poa-ui-'));const page=await browser.newPage({viewport:{width:1280,height:850},locale:'ru-RU',timezoneId:'America/New_York'});const employeePages=[],errors=[],issued=[],operations=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>r.request().url().startsWith('http://aho.test')?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="mount"></main>'}):r.abort());
 await page.addInitScript(()=>Object.defineProperty(window,'crypto',{value:undefined,configurable:true})); // NocoBase JS sandbox
 await page.goto('http://aho.test/admin/dashpage01/tab/hometabaho1');
 await page.exposeFunction('entry',async({url,data,params})=>{
  const [col,act]=url.split(':');let out=[];if(col==='crmAhoPoa'){operations.push(act);if(act==='issue'){issued.push(data);assert.ok(!('passport' in data));if(data.employeeId){assert.ok(!('name' in data));assert.ok(!('position' in data));}}}if(url==='crmAhoPoa:word'){const f=await svc.attachment(ctx,params.filterByTk);return {syntheticWord:f.base64,mime:f.mime};}
  if(col==='crmAhoPoa'){const a={options:'info',draft:'draft',approve:'approve',preview:'preview',issue:'issue',document:'document',download:'download',revoke:'revoke'};out=await svc[a[act]](ctx,['document','download'].includes(act)?params.filterByTk:act==='revoke'?data.id:data);}
  else if(col==='crm_legal_entities')out=(await pg.query('select * from crm_legal_entities')).rows;
  else if(col==='crm_employees'){
   out=(await pg.query("select * from crm_employees where status is distinct from 'fired' order by id")).rows;
   if(params.page){employeePages.push(params.page);assert.deepEqual(params.filter,{status:{$ne:'fired'}});assert.ok(!params.fields.includes('passport'));
    out=out.concat(Array.from({length:53},(_,i)=>({id:1000+i,full_name:'Тестовый представитель '+i,employment_type:'self'})));
    const n=out.length,start=(params.page-1)*params.pageSize;return {data:{data:out.slice(start,start+params.pageSize),meta:{count:n}}};}
  }
  else if(col==='crm_aho_poa')out=(await pg.query('select p.*,d.starts_at poa_starts_at,d.ends_at poa_ends_at,true poa_can_print from crm_aho_poa p left join kn_poa_documents d on d.registry_id=p.id')).rows;
  else if(col==='roles')out={resources:[],actions:{}};
  else if(col==='crm_hr_private'){throw new Error('test failed: unexpected HR read');}
  return {data:{data:out}};
 });
 await page.evaluate(()=>{localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.fetch=async()=>new Response(JSON.stringify({data:{id:5,roles:[{name:'aho'}]}}),{headers:{'Content-Type':'application/json'}});window.ctx={element:document.querySelector('main'),render:html=>document.querySelector('main').innerHTML=html,api:{auth:{role:'aho'},request:async req=>{const r=await window.entry(req);if(!r.syntheticWord)return r;return {data:new Blob([Uint8Array.from(atob(r.syntheticWord),c=>c.charCodeAt(0))],{type:r.mime})};},resource:()=>({list:()=>Promise.resolve({data:[]})})}};});
 await page.addScriptTag({content:'(async()=>{'+expand('src/crm-aho.js')+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})'});
 await page.locator('button[data-tab=poa]').waitFor({timeout:6000});assert.equal(await page.locator('[data-act=newpoa]').count(),0);
 await page.locator('button[data-tab=poa]').click();const formAction=page.getByRole('button',{name:'Сформировать доверенность',exact:true});assert.equal(await formAction.count(),1);
 await page.setViewportSize({width:390,height:844});assert.ok(await formAction.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));await page.setViewportSize({width:1280,height:850});await formAction.click();
 const select=async(label,name)=>{const trigger=page.getByRole('button',{name:label,exact:true});await trigger.click();
  // Safari pointer selection can clear focus with no related target before click.
  await trigger.dispatchEvent('focusout',{relatedTarget:null});await page.getByRole('button',{name,exact:true}).click();assert.equal(await trigger.textContent(),name);};
 await page.getByRole('button',{name:'Кому выдать',exact:true}).waitFor();assert.deepEqual(employeePages,[1,2]);
 assert.equal(await page.locator('[name=passport],[data-peek],[data-templates],.poa-paper').count(),0);
 await page.getByRole('button',{name:'Кому выдать'}).click();await page.getByRole('searchbox',{name:'Поиск по ФИО'}).fill('представитель 52');
 assert.equal(await page.locator('.poa-list:not([hidden]) button:visible').count(),2);await page.getByRole('button',{name:'Тестовый представитель 52'}).click();
 await select('Кому выдать','Демо Подрядчик');assert.ok(await page.locator('[name=name]').isHidden());
 await select('Компания','Без бланка');assert.equal(await page.locator('[data-issue]').isEnabled(),false);await select('Тип доверенности','Неполный учебный бланк');assert.equal(await page.locator('[data-issue]').isEnabled(),true);
 await select('Компания','Демо организация');await select('Кому выдать','Демо Сотрудник');
 assert.ok(await page.getByRole('button',{name:'Тип доверенности',exact:true}).isHidden());
 assert.equal(await page.getByRole('button',{name:'7 дней',exact:true}).getAttribute('aria-pressed'),'true');
 assert.equal(Math.round((Date.parse(await page.locator('[name=end]').inputValue()+'Z')-Date.parse(await page.locator('[name=start]').inputValue()+'Z'))/86400000),7);
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
 await page.screenshot({path:path.join(dir,'form-desktop.png')});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.querySelector('.poa-sheet').scrollWidth<=document.querySelector('.poa-sheet').clientWidth+1));await page.screenshot({path:path.join(dir,'form-mobile.png')});
 const word=path.join(dir,'synthetic.docx');const fileEvent=page.waitForEvent('download');await page.locator('[data-issue]').click();const file=await fileEvent;assert.ok(file.suggestedFilename().endsWith('.docx'));await file.saveAs(word);assert.equal(fs.readFileSync(word).subarray(0,2).toString(),'PK');
 await page.locator('tr[data-rec="poa:1"]').waitFor();assert.ok(await page.locator('[aria-label="Статус доверенности"]').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth));assert.ok((await page.locator('tr[data-rec="poa:1"]').innerText()).includes('Ожидает подписи'));assert.ok(!(await page.locator('tr[data-rec="poa:1"]').innerText()).includes('Действует'));
 assert.equal(await page.locator('.poa-sheet').count(),0);
 await page.setViewportSize({width:1280,height:850});await page.locator('tr[data-rec="poa:1"]').click();const again=page.waitForEvent('download');await page.locator('[data-word]').click();const file2=await again;assert.ok(fs.readFileSync(await file2.path()).equals(fs.readFileSync(word)));assert.equal(await page.locator('[data-print],.poa-paper').count(),0);
 await page.getByRole('button',{name:'Закрыть',exact:true}).click();
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,1);
 assert.equal(issued.length,1);assert.equal(issued[0].employeeId,'8');assert.equal(Math.round((Date.parse(issued[0].end+'Z')-Date.parse(issued[0].start+'Z'))/86400000),7);
 // No person record required: manual entry may produce a clearly incomplete Word, never a falsely active one.
 await formAction.click();await select('Компания','Демо организация');await select('Кому выдать','Нет в справочнике · ввести вручную');
 await page.locator('[name=name]').fill('Учебный представитель');await page.locator('[name=position]').fill('Учебная должность');
 await page.getByRole('button',{name:'1 день',exact:true}).click();assert.equal(await page.getByRole('button',{name:'1 день',exact:true}).getAttribute('aria-pressed'),'true');
 await page.getByText('Изменить даты и время · МСК').click();
 for(const [k,d] of Object.entries({issued:'2026-12-01T10:00',start:'2026-12-01T10:00',end:'2026-12-01T11:00'}))await page.locator('[name='+k+']').fill(d);
 const incompleteDownload=page.waitForEvent('download');await page.locator('[data-issue]').click();const draft=await incompleteDownload;assert.ok(draft.suggestedFilename().endsWith('.docx'));assert.equal(fs.readFileSync(await draft.path()).subarray(0,2).toString(),'PK');
 await page.locator('tr[data-rec="poa:2"]').waitFor();assert.ok((await page.locator('tr[data-rec="poa:2"]').innerText()).includes('Черновик · требуется дополнение'));assert.ok((await page.locator('tr[data-rec="poa:2"]').innerText()).includes('Срок истёк'));
 await page.getByRole('button',{name:'Истекшие · 1'}).click();await page.locator('tr[data-rec="poa:2"]').waitFor();assert.equal(await page.locator('tr[data-rec="poa:1"]').count(),0);await page.screenshot({path:path.join(dir,'registry-expired.png')});
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,2);
 assert.equal(issued.length,2);assert.equal(issued[1].employeeId,'');assert.equal(issued[1].name,'Учебный представитель');
 // The one complete form is preferred among alternatives and its strict term is a calendar month.
 await formAction.click();await select('Компания','Месячная организация');await select('Кому выдать','Демо Сотрудник');
 assert.equal(await page.getByRole('button',{name:'Тип доверенности',exact:true}).innerText(),'Месячный учебный бланк');
 const month=page.getByRole('button',{name:'1 месяц · по бланку',exact:true});assert.equal(await month.getAttribute('aria-pressed'),'true');
 await page.getByText('Изменить даты и время · МСК').click();
 await page.locator('[name=issued]').fill('2027-01-31T10:00');await page.locator('[name=start]').fill('2027-01-31T10:00');assert.equal(await page.locator('[name=end]').inputValue(),'2027-02-28T10:00');
 await page.locator('[name=start]').fill('2028-01-31T10:00');assert.equal(await page.locator('[name=end]').inputValue(),'2028-02-29T10:00');await page.locator('[name=start]').fill('2027-01-31T10:00');
 await page.getByRole('button',{name:'30 дней',exact:true}).click();assert.equal(await page.locator('[name=end]').inputValue(),'2027-03-02T10:00');await page.getByText('По этому бланку срок — 1 календарный месяц с даты выдачи. При другом сроке Word будет черновиком.').waitFor();
 await month.click();assert.equal(await page.locator('[name=end]').inputValue(),'2027-02-28T10:00');assert.equal(await page.getByText('По этому бланку срок — 1 календарный месяц с даты выдачи. При другом сроке Word будет черновиком.').count(),0);
 const monthlyDownload=page.waitForEvent('download');await page.locator('[data-issue]').click();const mf=await monthlyDownload;assert.equal(fs.readFileSync(await mf.path()).subarray(0,2).toString(),'PK');
 await page.locator('tr[data-rec="poa:3"]').waitFor();assert.ok((await page.locator('tr[data-rec="poa:3"]').innerText()).includes('Ожидает подписи'));
 assert.equal(issued[2].end,'2027-02-28T10:00');
 // A nonconforming term is permitted only as documented incomplete output.
 await formAction.click();await select('Компания','Месячная организация');await select('Кому выдать','Демо Сотрудник');await page.getByRole('button',{name:'1 день',exact:true}).click();await page.getByText('По этому бланку срок — 1 календарный месяц с даты выдачи. При другом сроке Word будет черновиком.').waitFor();
 const nonconforming=page.waitForEvent('download');await page.locator('[data-issue]').click();const nf=await nonconforming;assert.equal(fs.readFileSync(await nf.path()).subarray(0,2).toString(),'PK');
 await page.locator('tr[data-rec="poa:4"]').waitFor();assert.ok((await page.locator('tr[data-rec="poa:4"]').innerText()).includes('Черновик · требуется дополнение'));
 assert.equal(issued.length,4);assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,4);
 assert.ok(!operations.some(x=>['draft','approve','preview','document'].includes(x)));assert.ok(!(await page.locator('body').innerText()).includes('QA-PASSPORT-ONLY-WORD'));
 assert.deepEqual(errors,[]);console.log('PASS: actual АХО homepage → company/person → 7-day Word → registry → identical download → incomplete manual Word & calendar expiry, strict calendar month & nonconforming draft, desktop/mobile. Artifacts:',dir);
}finally{await browser?.close();await pg.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
