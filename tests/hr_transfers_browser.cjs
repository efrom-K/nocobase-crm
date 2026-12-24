'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright-core'),{PGlite}=require('@electric-sql/pglite'),{service}=require('../plugins/hr-transfers/service');
const root=path.join(__dirname,'..');function expand(file){return fs.readFileSync(path.join(root,file),'utf8').replace(/^\/\/ @include (\S+)[ \t]*$/gm,(_,s)=>expand(s));}
(async()=>{let browser;const pg=new PGlite();await pg.exec(fs.readFileSync(path.join(__dirname,'hr_transfer_fixture.sql'),'utf8'));await pg.exec(fs.readFileSync(path.join(root,'plugins/hr-transfers/up.sql'),'utf8'));
 const db={sequelize:{query:async(q,{bind,transaction})=>[(await (transaction||pg).query(q,bind)).rows],transaction:fn=>pg.transaction(fn)}};const svc=service({db});
 try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--disable-background-networking']});
 for(const [role,id,employeeId,expected] of [['admin',102,1,true],['hr',101,6,true],['hr',101,3,false],['hr',101,4,false],['root',104,1,false]]){
  const page=await browser.newPage({viewport:{width:1280,height:850},locale:'ru-RU',timezoneId:'America/New_York'});const errors=[],ops=[];const auth={state:{currentUser:{id},currentRoles:[role]}};
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',r=>r.request().url().startsWith('http://hr.test')?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><main id="mount"></main>'}):r.abort());
  await page.goto('http://hr.test/admin/dashpage01/tab/hometabhr01?sec=staff');
  await page.exposeFunction('entry',async({url,data,params})=>{
   ops.push(url);let out=[];
   if(url==='roles:check')out={allowAll:true};
   else if(url==='crm_employees:list')out=(await pg.query('select * from crm_employees order by id')).rows.map(e=>({...e,id:Number(e.id),legal_entity_id:e.legal_entity_id==null?null:Number(e.legal_entity_id),full_name:'QA Employee '+e.id,last_name:'QA',first_name:'Employee '+e.id}));
   else if(url==='crm_legal_entities:list')out=(await pg.query('select id,name from crm_legal_entities order by id')).rows.map(e=>({...e,id:Number(e.id)}));
   else if(url==='crmHrTransfer:options')out=await svc.options(auth,params.filterByTk);
   else if(url==='crmHrTransfer:history')out=await svc.history(auth,params.filterByTk);
   else if(url==='crmHrTransfer:issue'){out=await svc.issue(auth,data);}
   return {data:{data:out}};
  });
  await page.evaluate(({role,id})=>{localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.fetch=async()=>new Response(JSON.stringify({data:{id,roles:[{name:role}]}}),{headers:{'Content-Type':'application/json'}});window.ctx={element:document.querySelector('main'),model:{uid:'crmblock007'},render:html=>document.querySelector('main').innerHTML=html,api:{auth:{role},request:req=>window.entry(req),resource:()=>({list:()=>Promise.resolve({data:[]})})}};},{role,id});
  await page.addScriptTag({content:'(async()=>{'+expand('src/crm-hr.js').replace("} catch (e) {\n    hRoot().innerHTML","} catch (e) {console.error(e);document.body.dataset.startErr=e.message;\n    hRoot().innerHTML")+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})'});
  await page.locator('#crm-hr tr[data-emp="'+employeeId+'"]').click();
  const card=page.locator('[data-hr-emp]');try{await card.waitFor({timeout:8000});}catch(e){console.error({body:(await page.locator('body').innerText()).slice(0,1000),errors,ops:ops.slice(-30),currentUrl:page.url(),startErr:await page.locator('body').getAttribute('data-start-err')});throw e;}
  if(role==='root'){assert.equal(await page.locator('[data-transfer-section]').count(),0);assert.ok(!ops.some(x=>x.startsWith('crmHrTransfer:')));}
  else{
   const action=page.getByRole('button',{name:'Перевести на новую должность',exact:true});await action.waitFor();
   if(expected){await page.waitForFunction(()=>!document.querySelector('[data-transfer-open]').disabled);await action.click();const form=page.locator('[data-transfer-form]');await form.waitFor();assert.ok(await page.getByText('Юрлицо, отдел, ставка, статус и даты трудоустройства не меняются.',{exact:false}).isVisible());assert.match(await page.locator('.hr-modal').last().innerText(),/QA company A/);
    await form.locator('[name=position]').fill('QA new '+role);await form.locator('[name=comment]').fill('QA order '+role);await form.getByRole('button',{name:'Перевести',exact:true}).click();
    await page.getByText('Перевод зарегистрирован',{exact:true}).waitFor();await page.locator('[data-transfer-list]').getByText('QA new '+role,{exact:true}).waitFor();assert.ok((await page.locator('[data-transfer-list]').innerText()).includes(role==='admin'?'QA Admin':'QA HR'));assert.equal((await pg.query('SELECT count(*)::int AS n FROM kn_hr_employee_history WHERE employee_id=$1 AND kind=\'transfer\'',[employeeId])).rows[0].n,1);
   }else{await page.getByText(employeeId===3?'Карточка относится к нескольким юрлицам: общую должность нельзя изменить только для одного из них':'Сначала укажите основное юридическое лицо в карточке',{exact:true}).waitFor();assert.ok(await action.isDisabled());}
  }
  assert.deepEqual(errors,[]);await page.close();console.log('PASS browser '+role+' employee '+employeeId);
 }
 }finally{if(browser)await browser.close();await pg.close();}
})().catch(e=>{console.error(e);process.exit(1);});
