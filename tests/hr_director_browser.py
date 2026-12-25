"""Director HR workspace in Chromium, using only synthetic rows; no production/network."""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
def expand(file):
    return re.sub(r'^// @include (\S+)[ \t]*$', lambda m: expand(m[1]), (ROOT / file).read_text(), flags=re.M)

FIXTURE = r'''({role, denied, failed, uid}) => {
  const rows = {
    crm_employees: [{id:1,full_name:'QA Employee A',position:'QA Engineer',department:'QA Department',legal_entity_id:5,extra_le_ids:[6],object_name:'QA Site',status:'active',work_schedule:'QA schedule',passport_number:'DO_NOT_SHOW_SECRET',employment_type:'staff'}, {id:2,full_name:'QA Former',status:'fired'}],
    crm_departments: [{id:3,name:'QA Department',head_employee_id:1}],
    crm_legal_entities:[{id:5,name:'QA Company A',director:'QA Director'},{id:6,name:'QA Company B'}],
    crm_vacations:[{id:4,employee_id:1,kind:'annual',start_date:'2030-01-03',end_date:'2030-01-15',days:12,status:'approved'}],
    crm_safety:[{id:6,employee_id:1,area:'QA Safety',kind:'QA Training',done_on:'2026-01-01',next_on:'2026-12-01'}],
    crm_sout:[{id:7,workplace:'QA Workplace',legal_entity_id:5,assessed_on:'2026-01-01',next_on:'2030-01-01'}],
    crm_hr_events:[{id:8,title:'QA Event',event_date:'2030-02-01',place:'QA Venue'}],
    crm_vacancies:[{id:9,title:'QA Vacancy',legal_entity_id:6,status:'open',department:'QA Department'}]
  };
  const allowed = {
    crm_employees:['id','department','email','extra_le_ids','first_name','full_name','last_name','legal_entity_id','middle_name','object_name','phone','position','status','user_id','work_schedule'],
    crm_departments:['id','head_employee_id','name','parent_name','sort'],
    crm_legal_entities:['id','director','egrul_checked_on','name','sort'],
    crm_vacations:['id','employee_id','kind','start_date','end_date','days','status','in_schedule'],
    crm_safety:['id','employee_id','area','kind','done_on','next_on'], crm_sout:['id','workplace','legal_entity_id','assessed_on','next_on'],
    crm_hr_events:['id','title','kind','event_date','place'], crm_vacancies:['id','title','legal_entity_id','department','object_name','status','opened_on','due_on','closed_on']
  };
  window.__testOps=[]; window.__testBad=[];
  localStorage.setItem('NOCOBASE_TOKEN','synthetic-token');
  window.fetch=async()=>new Response(JSON.stringify({data:{id:123,roles:[{name:'company_director'}]}}),{headers:{'Content-Type':'application/json'}});
  window.ctx={element:document.getElementById('mount'),model:{uid},render:s=>document.getElementById('mount').innerHTML=s,api:{auth:{role},resource:()=>{window.__testBad.push('resource');throw Error('forbidden endpoint');},request:async req=>{
    const {url,params}=req; window.__testOps.push(url);
    if(url==='auth:check')return {data:{data:{id:123,roles:[{name:'company_director'}]}}};
    if(url==='roles:check')return {data:{data:{actionAlias:{list:'view'},resources:Object.keys(allowed),actions:Object.fromEntries(Object.keys(allowed).filter(x=>x!==denied).map(x=>[x+':view',{}]))}}};
    const [c,a]=url.split(':');
    if(a!=='list'||!allowed[c]||c===denied||!Array.isArray(params?.fields)||params.fields.some(x=>!allowed[c].includes(x))||params.appends){window.__testBad.push(url);throw Error('unexpected request/projection');}
    if(c===failed)throw Error('fixture outage');
    return {data:{data:rows[c]}};
  }}};
}'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), headless=True, args=['--no-sandbox','--disable-background-networking'])
    try:
        for role, denied, failed, uid, route in [('company_director', '', '', 'crmblock007','admin/dashpage01/tab/hometabhr01'), ('__union__','','','crmblock004','admin/hrdash01'), (None,'crm_sout','crm_hr_events','crmblock007','admin/dashpage01/tab/hometabhr01')]:
            page = browser.new_page(viewport={'width':1280,'height':850}, locale='ru-RU'); errors=[]
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*', lambda route: route.fulfill(status=200, body='<!doctype html><meta charset=utf-8><main id="mount"></main>', content_type='text/html') if route.request.url.startswith('http://hr.test/') else route.abort())
            page.goto('http://hr.test/'+route)
            page.evaluate(FIXTURE, {'role':role,'denied':denied,'failed':failed,'uid':uid})
            page.add_script_tag(content='(async()=>{'+expand('src/crm-hr.js')+'})().catch(e=>{document.body.dataset.testErr=e.message;throw e;})')
            page.locator('[data-dir-tab="staff"]').first.wait_for(timeout=10000)
            assert page.locator('nav[aria-label="Разделы кадров"] button').count()==8
            page.locator('.hr-tile[data-dir-tab="staff"]').click()
            assert 'QA Employee A' in page.locator('[data-dir-content]').inner_text()
            assert 'QA Former' not in page.locator('[data-dir-content]').inner_text()
            page.locator('[data-dir-inactive]').check(); assert 'QA Former' in page.locator('[data-dir-content]').inner_text()
            page.locator('[data-dir-search]').fill('QA Engineer'); assert 'QA Former' not in page.locator('[data-dir-content]').inner_text()
            assert 'QA Company B' in page.locator('[data-dir-content]').inner_text()
            for k, expected in [('org','QA Department'),('entities','QA Company A'),('vac','QA Employee A'),('safety','QA Training'),('hire','QA Vacancy'),('events','QA Event' if not failed else 'Не удалось загрузить данные')]:
                page.locator(f'nav [data-dir-tab="{k}"]').click()
                text=page.locator('[data-dir-content]').inner_text(); assert expected in text,(k,text)
                if k=='safety': assert ('QA Workplace' if not denied else 'Недоступно для текущей роли') in text
                assert 'DO_NOT_SHOW_SECRET' not in text
                assert page.locator('[data-act], [data-emp], input[type=file], [data-transfer-section]').count()==0
            page.locator('[data-dir-refresh]').click(); page.locator('[data-dir-refresh]').wait_for(); page.wait_for_function("!document.querySelector('[data-dir-refresh]').disabled")
            assert 'DO_NOT_SHOW_SECRET' not in page.locator('#crm-hr').inner_text()
            assert page.evaluate('window.__testBad')==[],page.evaluate('window.__testBad')
            assert not errors,errors
            print(f'PASS director role={role} route={uid}: 8 sections, tables, search, refresh, ACL projection, no private/write calls')
            page.close()
    finally: browser.close()
