'use strict';
// Browser exercises real deploy-block sources and real service + PostgreSQL WASM; CRM session/API adapter is synthetic.
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {setup}=require('./aho_poa_support.cjs'), root=path.join(__dirname,'..');
function expand(file){return fs.readFileSync(path.join(root,file),'utf8').replace(/^\/\/ @include (\S+)[ \t]*$/gm,(_,s)=>expand(s));}
(async()=>{const {pg,svc,ctx}=await setup();let browser;
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking']});
 const dir=process.env.AHO_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'aho-poa-ui-'));const page=await browser.newPage({viewport:{width:1280,height:850},locale:'ru-RU',timezoneId:'America/New_York'});let authorizedPassport=false;const employeePages=[],errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.route('**/*',r=>r.request().url().startsWith('http://aho.test')?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="mount"></main>'}):r.abort());
 await page.addInitScript(()=>Object.defineProperty(window,'crypto',{value:undefined,configurable:true})); // NocoBase JS sandbox
 await page.goto('http://aho.test/admin/dashpage01/tab/hometabaho1');
 await page.exposeFunction('entry',async({url,data,params})=>{
  const [col,act]=url.split(':');let out=[];
  if(col==='crmAhoPoa'){const a={options:'info',draft:'draft',approve:'approve',preview:'preview',issue:'issue',document:'document',download:'download',revoke:'revoke'};out=await svc[a[act]](ctx,['document','download'].includes(act)?params.filterByTk:act==='revoke'?data.id:data);}
  else if(col==='crm_legal_entities')out=(await pg.query('select * from crm_legal_entities')).rows;
  else if(col==='crm_employees'){
   out=(await pg.query("select * from crm_employees where status is distinct from 'fired' order by id")).rows;
   if(params.page){employeePages.push(params.page);assert.deepEqual(params.filter,{status:{$ne:'fired'}});assert.ok(!params.fields.includes('passport'));
    out=out.concat(Array.from({length:53},(_,i)=>({id:1000+i,full_name:'Тестовый представитель '+i,employment_type:'self'})));
    const n=out.length,start=(params.page-1)*params.pageSize;return {data:{data:out.slice(start,start+params.pageSize),meta:{count:n}}};}
  }
  else if(col==='crm_aho_poa')out=(await pg.query('select p.*,d.starts_at poa_starts_at,d.ends_at poa_ends_at,true poa_can_print from crm_aho_poa p left join kn_poa_documents d on d.registry_id=p.id')).rows;
  else if(col==='roles')out={resources:['crm_hr_private'],actions:authorizedPassport?{'crm_hr_private:list':{fields:['passport']}}:{}};
  else if(col==='crm_hr_private'){if(!authorizedPassport)throw new Error('test failed: unexpected HR read');out=[{passport:'Учебные реквизиты'}];}
  return {data:{data:out}};
 });
 await page.evaluate(()=>{localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.fetch=async()=>new Response(JSON.stringify({data:{id:5,roles:[{name:'aho'}]}}),{headers:{'Content-Type':'application/json'}});window.ctx={element:document.querySelector('main'),render:html=>document.querySelector('main').innerHTML=html,api:{auth:{role:'aho'},request:window.entry,resource:()=>({list:()=>Promise.resolve({data:[]})})}};});
 await page.addScriptTag({content:'(async()=>{'+expand('src/crm-aho.js')+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})'});
 await page.locator('button[data-tab=poa]').waitFor({timeout:6000});assert.equal(await page.locator('[data-act=newpoa]').count(),0);
 await page.locator('button[data-tab=poa]').click();const formAction=page.getByRole('button',{name:'Сформировать доверенность',exact:true});assert.equal(await formAction.count(),1);
 await page.setViewportSize({width:390,height:844});assert.ok(await formAction.evaluate(e=>e.getBoundingClientRect().right<=innerWidth));await page.setViewportSize({width:1280,height:850});await formAction.click();
 const select=async(label,name)=>{const trigger=page.getByRole('button',{name:label,exact:true});await trigger.click();
  // Safari pointer selection can clear focus with no related target before click.
  await trigger.dispatchEvent('focusout',{relatedTarget:null});await page.getByRole('button',{name,exact:true}).click();assert.equal(await trigger.textContent(),name);};
 await page.getByRole('button',{name:'Тип представителя',exact:true}).waitFor();assert.deepEqual(employeePages,[1,2]);assert.equal(await page.getByRole('button',{name:'Тип представителя',exact:true}).innerText(),'Все сотрудники');
 await page.getByRole('button',{name:'Сотрудник или ручной ввод'}).click();await page.getByRole('searchbox',{name:'Поиск по ФИО'}).fill('представитель 52');
 assert.equal(await page.locator('.poa-list:not([hidden]) button:visible').count(),1);await page.getByRole('button',{name:'Тестовый представитель 52'}).click();
 assert.equal(await page.locator('[name=name]').inputValue(),'Тестовый представитель 52');
 await select('Сотрудник или ручной ввод','Демо Подрядчик');assert.equal(await page.locator('[name=position]').inputValue(),'Консультант');
 await select('Тип представителя','Аутсорс');await select('Сотрудник или ручной ввод','Демо Подрядчик');await select('Тип представителя','Все сотрудники');
 await select('Юрлицо','Без бланка');assert.equal(await page.locator('[data-issue]').isEnabled(),false);await select('Юрлицо','Демо организация');await select('Сотрудник или ручной ввод','Демо Сотрудник');assert.equal(await page.locator('[name=name]').inputValue(),'Демо Сотрудник');assert.equal(await page.locator('[name=passport]').inputValue(),'');
 await page.getByRole('button',{name:'На 7 дней',exact:true}).click();
 await page.locator('[data-peek]').click();await page.getByText('Для этого бланка нужны паспортные данные.',{exact:false}).waitFor();authorizedPassport=true;
 await select('Сотрудник или ручной ввод','Демо Сотрудник');await page.waitForFunction(()=>document.querySelector('[name=passport]').value==='Учебные реквизиты');
 assert.equal(Math.round((Date.parse(await page.locator('[name=end]').inputValue()+'Z')-Date.parse(await page.locator('[name=start]').inputValue()+'Z'))/86400000),7);
 await page.locator('[data-peek]').click();await page.getByText('ПРЕДПРОСМОТР · НЕ ЗАРЕГИСТРИРОВАНО').waitFor();

 for(const [k,d] of Object.entries({issued:'2026-12-01T10:00',start:'2026-12-01T10:00',end:'2026-12-01T11:00'}))await page.locator('[name='+k+']').fill(d);
 await page.locator('[data-peek]').click();await page.getByText('ПРЕДПРОСМОТР · НЕ ЗАРЕГИСТРИРОВАНО').waitFor();
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,0);
 await page.screenshot({path:path.join(dir,'form-desktop.png')});
 await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.querySelector('.poa-sheet').scrollWidth<=document.querySelector('.poa-sheet').clientWidth+1));await page.screenshot({path:path.join(dir,'form-mobile.png')});await page.setViewportSize({width:1280,height:850});
 const fileEvent=page.waitForEvent('download');await page.locator('[data-issue]').click();const file=await fileEvent;assert.ok(file.suggestedFilename().endsWith('.docx'));await file.saveAs(path.join(dir,'synthetic.docx'));await page.getByRole('button',{name:'Печать / PDF'}).waitFor();const again=page.waitForEvent('download');await page.locator('[data-word]').click();const file2=await again;assert.ok(fs.readFileSync(await file2.path()).equals(fs.readFileSync(path.join(dir,'synthetic.docx'))));
 await page.locator('[data-print]').click();await page.locator('iframe[title="Печать доверенности"]').waitFor({state:'attached'});const html=await page.locator('iframe[title="Печать доверенности"]').getAttribute('srcdoc');assert.ok(html.includes('АХО-Д/2026/1'));assert.ok(!html.includes('НЕ ЗАРЕГИСТРИРОВАНО'));const print=await browser.newPage();await print.setContent(html);await print.pdf({path:path.join(dir,'synthetic.pdf'),preferCSSPageSize:true,printBackground:true});
 await page.getByRole('button',{name:'Закрыть',exact:true}).click();await page.getByRole('button',{name:'Истекшие · 1'}).click();await page.locator('tr[data-rec="poa:1"]').waitFor();await page.screenshot({path:path.join(dir,'registry-expired.png')});
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,1);
 // Approve once via the actual CRM controls in the synthetic browser; this must not issue another document.
 await pg.query('INSERT INTO kn_poa_approvers(user_id) VALUES(5)');
 await page.getByRole('button',{name:'Сформировать доверенность',exact:true}).first().click();await select('Юрлицо','Демо организация');
 await page.getByRole('button',{name:/^Бланки и черновики/}).click();
 await page.waitForFunction(()=>document.querySelector('#poa-approve-signer')?.value==='Демо Подписант');assert.equal(await page.locator('#poa-approve-issuerConfirmation').inputValue(),'Демо организация');
 for(const [k,v] of Object.entries({title:'Учебный макет',place:'Демо',signer:'Учебный Подписант',basis:'Согласованное учебное основание',scope:'Демонстрационное полномочие',redelegation:'Учебное условие',approvalRef:'Демо 01',issuerConfirmation:'Демо организация'}))await page.locator('#poa-approve-'+k).fill(v);
 await page.locator('#poa-approve-explicitIssuerMapping').check();await page.locator('#poa-approve-confirmed').check();
 const draftDownload=page.waitForEvent('download');await page.locator('[data-sample]').click();const sample=await draftDownload;assert.ok(sample.suggestedFilename().includes('Черновик'));
 await page.locator('[data-check]').click();await page.getByText('Текст проверен. Теперь версию можно утвердить.').waitFor();
 await page.locator('#poa-approve-scope').fill('Изменённое учебное полномочие');assert.equal(await page.locator('[data-approve]').isEnabled(),false);
 await page.locator('[data-check]').click();await page.getByText('Текст проверен. Теперь версию можно утвердить.').waitFor();await page.locator('[data-approve]').click();
 await page.getByText('Версия бланка утверждена для выбранного юрлица').waitFor();assert.equal((await pg.query('select count(*) n from kn_poa_template_versions')).rows[0].n,1);
 assert.equal((await pg.query('select count(*) n from crm_aho_poa')).rows[0].n,1);
 assert.deepEqual(errors,[]);console.log('PASS: actual АХО homepage → template/employee/manual eligibility → preview → registry → reprint/PDF → expired filter, desktop/mobile. Artifacts:',dir);
}finally{await browser?.close();await pg.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
