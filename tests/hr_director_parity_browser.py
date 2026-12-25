"""Synthetic browser acceptance for full HR view and individual read-only guard."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def expand(file): return re.sub(r'^// @include (\S+)[ \t]*$',lambda m:expand(m[1]),(ROOT/file).read_text(),flags=re.M)
SCRIPT=r'''({readonly,role})=>{
 localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');
 const names=['crm_employees','crm_departments','crm_legal_entities','crm_vacations','crm_safety','crm_sout','crm_lna','crm_hr_programs','crm_hr_events','crm_hr_private','crm_hr_files','crm_staff_positions','crm_vacancies','crm_candidates','crm_le_owners','crm_sick_leaves','crm_sick_leave_files','crm_tasks','contract_objects'];
 const rows={crm_employees:[{id:1,full_name:'QA Person',last_name:'QA',first_name:'Person',position:'QA Job',status:'active',employment_type:'staff',legal_entity_id:5,department:'QA Department',hired_on:'2026-01-01',extra_le_ids:[],vacation_days:28}],crm_hr_private:[{id:1,employee_id:1,passport:'QA-PASSPORT-CANARY',mil_status:'not',file_docs:[]}],crm_legal_entities:[{id:5,name:'QA Company'}],crm_departments:[{id:2,name:'QA Department'}]};
 window.ops=[];window.bad=[];window.fetch=async()=>new Response(JSON.stringify({data:{id:123,roles:[{name:role}]},crmReadOnly:readonly}),{headers:{'Content-Type':'application/json'}});
 const response=x=>({data:{data:x}});window.ctx={element:document.getElementById('mount'),model:{uid:'crmblock007'},render:s=>document.getElementById('mount').innerHTML=s,api:{auth:{role},resource:()=>{window.bad.push('resource');throw Error('No writes in fixture');},request:async req=>{
   const {url,params}=req;window.ops.push(url);
   if(url==='auth:check')return response({id:123,roles:[{name:role}],crmReadOnly:readonly});
   if(url==='roles:check')return response({actionAlias:{list:'view'},resources:names,actions:Object.fromEntries(names.map(x=>[x+':view',{}]))});
   if(url==='crmHrTransfer:options')return response({allowTransfer:!readonly,currentPosition:'QA Job',entityId:5,entityName:'QA Company',scope:'single',version:'a'.repeat(64),suggestions:[]});
   if(url==='crmHrTransfer:history')return response({events:[],facts:[{label:'QA History',date:'2026-01-01'}]});
   const [c,a]=url.split(':');if(a==='list'&&names.includes(c))return response(rows[c]||[]);
   window.bad.push(url);throw Error('Unsupported request');
 }}};
}'''
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True,args=['--no-sandbox','--disable-background-networking'])
 try:
  for role,readonly in [('company_director',False),('company_director',True)]:
   page=browser.new_page(viewport={'width':1280,'height':850},locale='ru-RU');errors=[];page.on('pageerror',lambda e: errors.append(str(e)))
   page.route('**/*',lambda r:r.fulfill(status=200,body='<!doctype html><meta charset=utf-8><main id="mount"></main>',content_type='text/html') if r.request.url.startswith('http://hr.test/') else r.abort())
   page.goto('http://hr.test/admin/dashpage01/tab/hometabhr01');page.evaluate(SCRIPT,{'readonly':readonly,'role':role});page.add_script_tag(content='(async()=>{'+expand('src/crm-hr.js')+'})().catch(e=>{document.body.dataset.err=e.message;throw e;})')
   page.locator('[data-tab="staff"]').first.wait_for(timeout=10000)
   tabs=page.locator('.hr-tile[data-tab]').evaluate_all('(xs)=>xs.map(x=>x.dataset.tab)');assert set(['staff','hire','vac','sick','safety','mil','docs','own']).issubset(set(tabs)),tabs
   assert page.locator('[data-crm-settings]').count()==0
   assert page.locator('button[data-act="newemp"]').count()==(0 if readonly else 1)
   page.locator('[data-tab="sick"]').first.click(); assert 'Больничные недоступны' not in page.locator('#crm-hr').inner_text(); assert page.locator('[data-act="newsick"]').count()==(0 if readonly else 1)
   page.locator('[data-tab="home"]').first.click(); page.locator('[data-tab="vac"]').first.click(); page.locator('[data-vac-view="files"]').click(); assert page.locator('[data-files="vac_schedule"]').count()==1; assert page.locator('[data-fup]').count()==0
   page.locator('[data-tab="home"]').first.click()
   page.locator('[data-tab="staff"]').first.click();page.locator('tr[data-emp="1"]').click()
   card=page.locator('[data-hr-emp]');card.wait_for();assert 'QA-PASSPORT-CANARY' in card.inner_text();assert card.locator('[data-transfer-section]').count()==1
   card.locator('[data-transfer-history]').click();card.get_by_text('QA History',exact=True).wait_for()
   if readonly: assert card.locator('[data-transfer-open]').count()==0
   else: card.locator('[data-transfer-open]').wait_for();page.wait_for_function("!document.querySelector('[data-transfer-open]').disabled")
   assert page.locator('input[type="file"][data-fdoc],input[type="file"][data-fup]').count()==0
   assert not page.evaluate('window.bad'),page.evaluate('window.bad');assert not errors,errors
   assert not any(x.startswith('users:') or x.startswith('attachments:') or x.endswith(':issue') for x in page.evaluate('window.ops'))
   print('PASS director full HR readOnly='+str(readonly)+' sections, private-card view, history, transfer affordance, no generic/system API')
   page.close()
 finally:browser.close()
