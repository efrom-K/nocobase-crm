"""Downloads real A4 PDFs from actual dashboard entry points in offline Chromium.

CHROMIUM_BIN=/usr/bin/chromium DASHBOARD_PDF_OUTPUT=/tmp/pdf-fixtures python tests/dashboard_pdf_download_browser.py
The browser's one first-party POST is intercepted; authenticated production
middleware is not run, but the live client contract and exact PDF renderer are.
"""
import json
import os
from pathlib import Path
import subprocess
import tempfile
from playwright.sync_api import sync_playwright
from ceo_dashboard_browser import FIXTURE as CEO_FIXTURE
from company_dashboard_browser import FIXTURE as COMPANY_FIXTURE
import dashboard_pdf_adapters_browser as adapters

ROOT=Path(__file__).resolve().parents[1]
OUT=Path(os.environ.get("DASHBOARD_PDF_OUTPUT") or tempfile.mkdtemp(prefix="dashboard-downloads-"))
OUT.mkdir(parents=True,exist_ok=True)
def js(name):
    code=(ROOT/"src"/name).read_text()
    return code.replace("// @include src/_crm-loading-shapes.js", (ROOT/"src/_crm-loading-shapes.js").read_text()) if "// @include src/_crm-loading-shapes.js" in code else code
RENDER=r"""
const fs=require('node:fs'); process.env.CONTRACT_PDF_BRAND_DIR=process.cwd()+'/brand';
const {dashboardPdf,validDashboardPdf}=require('./requests-service/dashboard-pdf');
const payload=JSON.parse(fs.readFileSync(0,'utf8'));
if (!validDashboardPdf(payload)) process.exit(9);
dashboardPdf(payload).then(buffer=>process.stdout.write(buffer)).catch(()=>process.exit(10));
"""
HELPER=js('_crm-dashboard-pdf.js')
IT=r"""
localStorage.setItem('NOCOBASE_TOKEN','synthetic');
const host=document.querySelector('#fixture-root');
const ctx={ element:host, render(v){host.innerHTML=v;}, api:{
  auth:{role:'it_staff'},
  request:async()=>({data:{data:{roles:[{name:'it_staff'}]}}}),
  resource:()=>({list:async()=>({data:{data:[
    {id:1,title:'Почтовый инцидент',summary:'Очередь проверена',kind:'incident',status:'open',work_on:'2026-12-16'},
    {id:2,title:'Другое обращение',summary:'Ожидает решения',kind:'support',status:'waiting',work_on:'2026-12-15'}
  ]}})})
}};
"""
FLOOR=r"""
localStorage.setItem('NOCOBASE_TOKEN','synthetic');
const host=document.querySelector('#fixture-root');
const rows={
  contract_objects:[{id:1,name:'Назначенный объект',manager_user_id:3},{id:2,name:'Чужой объект',manager_user_id:22}],
  crm_floor_plans:[{id:10,object_id:1,width_m:18,height_m:12,title:'Первый этаж',schematic:true},
    {id:20,object_id:2,width_m:20,height_m:10,title:'Секретный этаж'}],
  crm_rooms:[{id:100,object_id:1,plan_id:10,code:'А-01',area_sqm:48,x:1,y:1,w:7,h:8},
    {id:101,object_id:1,plan_id:10,code:'А-02',area_sqm:43,x:9,y:1,w:7,h:8,contract_id:8},
    {id:200,object_id:2,plan_id:20,code:'НЕ ВКЛЮЧАТЬ',area_sqm:10}],
  rental_contracts:[{id:8,tenant_name:'Видимый арендатор',contract_number:'С-8'}],
  object_requests:[{id:11,object_name:'Назначенный объект',title:'Проверить систему',status:'new',urgency:'emergency'}],
  crm_tasks:[]
};
const ctx={ element:host, render(v){host.innerHTML=v;}, api:{
  auth:{role:'object_manager'},
  request:async({url,params})=>{
    if(url==='auth:check')return {data:{data:{id:3,roles:[{name:'object_manager'}]}}};
    const name=url.split(':')[0]; let items=rows[name]||[];
    if(params?.filter?.object_id?.$in)items=items.filter(x=>params.filter.object_id.$in.includes(x.object_id));
    if(params?.filter?.object_name?.$in)items=items.filter(x=>params.filter.object_name.$in.includes(x.object_name) || name==='rental_contracts');
    return {data:{data:items}};
  }
}};
const crmCanRequest=async()=>true, cfg=()=>({new:{l:'Новая',c:'#1c2d58'},emergency:{l:'Авария',c:'#c23b3b'},normal:{l:'Обычная',c:'#1c2d58'}});
const crmShowDepartmentLinks=()=>{};
"""

def page_for(browser):
    context=browser.new_context(accept_downloads=True)
    page=context.new_page()
    captures=[]; errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def target(route):
        if route.request.url=="http://dashboard-fixture.test/rqsvc/dashboard-pdf":
            data=route.request.post_data_json
            assert route.request.headers.get("authorization") in ("Bearer synthetic","Bearer synthetic-token")
            captures.append(data)
            result=subprocess.run(["node","-e",RENDER],cwd=ROOT,input=json.dumps(data,ensure_ascii=False).encode(),capture_output=True)
            if result.returncode:
                shape=[(s.get("title"),len(s.get("rows",[])),len(s.get("headers",[]))) for s in data["sections"]]
                errors.append(f"renderer rejected synthetically generated shape ({result.returncode}): {shape}")
                route.fulfill(status=400,body="Fixture rejected"); return
            route.fulfill(status=200,content_type='application/pdf',body=result.stdout)
        elif route.request.url.startswith("http://dashboard-fixture.test/"):
            route.fulfill(status=200,content_type='text/html',body='<!doctype html><main id="fixture-root"><div id="host"></div></main>')
        else: route.abort()
    page.route("**/*",target)
    page.goto("http://dashboard-fixture.test/admin/dashpage01")
    return page,captures,errors

def download(page,captures,errors,selector,name,template,required=(),excluded=()):
    try:
        with page.expect_download(timeout=6000) as pending: page.locator(selector).click(timeout=5000)
        item=pending.value
    except Exception as error:
        raise AssertionError((name,errors,page.locator('[data-pdf-feedback]').all_text_contents())) from error
    assert item.suggested_filename.endswith(".pdf"),item.suggested_filename
    dest=OUT/(name+".pdf")
    item.save_as(str(dest))
    assert dest.read_bytes().startswith(b"%PDF-")
    payload=captures[-1]; assert payload["template"]==template,payload
    raw=json.dumps(payload,ensure_ascii=False)
    text=subprocess.check_output(["pdftotext","-layout",str(dest),"-"],encoding="utf-8")
    assert "КОНСАЛТ НЕДВИЖИМОСТЬ" in text
    assert "Скачать PDF" not in text
    for term in required: assert term in text,(name,term)
    for term in excluded: assert term not in text and term not in raw,(name,term)
    assert not errors,errors
    return payload

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
        page,c,e=page_for(browser)
        page.evaluate(CEO_FIXTURE,"full")
        page.add_script_tag(content=HELPER+js('_crm-plan.js')+js('ceo-dashboard.js'))
        page.wait_for_function("fixture.loaded.length===23")
        # Final state plus exact known fixture data and attention rows.
        page.get_by_text("План на следующий месяц",exact=True).wait_for(state="hidden")
        page.evaluate("""() => {
          const style=document.createElement('style'); style.textContent='.hidden-print-fixture{visibility:hidden}.transparent-print-fixture{opacity:0}';
          document.head.appendChild(style);
          document.querySelector('.c-alerts').insertAdjacentHTML('beforeend',
            '<p class="hidden-print-fixture">СКРЫТОЕ ПОЛЕ</p><p class="transparent-print-fixture">ПРОЗРАЧНОЕ ПОЛЕ</p>');
        }""")
        download(page,c,e,'[data-act="pdf"]','ceo','ceo',['Доход в месяц','Требует внимания','Сводка руководителя'],
            ['СКРЫТОЕ ПОЛЕ','ПРОЗРАЧНОЕ ПОЛЕ'])
        page.close()

        page,c,e=page_for(browser)
        page.evaluate(COMPANY_FIXTURE)
        page.add_script_tag(content=HELPER+js('_crm-plan.js')+js('dashboard.js'))
        page.locator(".dash-title").get_by_text("Объекты аренды",exact=True).wait_for()
        page.locator('[data-act="kindsel"]').select_option('Помещение')
        calls=page.evaluate("fixture.calls.length")
        report=download(page,c,e,'[data-act="pdf"]','company','company',['Помещения','Fixture A','Fixture B','Сравнение объектов','Общие итоги'],['Synthetic Tenant','Synthetic participant'])
        assert page.evaluate("fixture.calls.length")==calls
        assert {s.get('object') for s in report['sections'] if s.get('object')}=={'Fixture A','Fixture B','Fixture Bulk'}
        assert any(s.get('kind')=='bars' and s.get('object')=='Fixture A' for s in report['sections'])
        compare=next(s for s in report['sections'] if s['title']=='Сравнение объектов')
        assert {row[0] for row in compare['rows']}=={'Fixture A','Fixture B','Fixture Bulk'}
        first=subprocess.check_output(['pdftotext','-f','1','-l','1',str(OUT/'company.pdf'),'-'],text=True)
        assert 'Сравнение объектов' in first and 'Показатели объекта' not in first
        page.locator('[data-obj-card="Fixture A"]').click()
        page.get_by_text("Цена: S-2",exact=False).wait_for()
        report=download(page,c,e,'[data-act="pdf"]','company-object','company',['Объект: Fixture A','Synthetic Tenant 2'],['Synthetic Tenant 1 ·','изменить','открыть договор'])
        assert all(s.get('object')=='Fixture A' for s in report['sections'])
        page.get_by_text("← Все объекты",exact=True).click()
        page.get_by_text("Планирование",exact=True).click()
        page.get_by_role('button',name='Выгрузить в Excel').wait_for()
        page.locator('[data-obj="Fixture Bulk"]').click()
        calls=page.evaluate("fixture.calls.length")
        report=download(page,c,e,'[data-act="pdf"]','company-planning-long','company',['Период:','Synthetic Tenant 240','Сравнение объектов'],['S-1 · Synthetic Tenant','S-2 · Synthetic Tenant','Synthetic participant'])
        assert page.evaluate("fixture.calls.length")==calls
        assert [s.get('object') for s in report['sections'] if s['title']=='Начисления по договорам']==['Fixture Bulk']
        pages=subprocess.check_output(['pdftotext','-layout',str(OUT/'company-planning-long.pdf'),'-'],text=True).split(chr(12))
        bulk=[pg for pg in pages if 'Synthetic Tenant' in pg]
        assert len(bulk)>3 and all('Объект · Fixture Bulk' in pg and 'Договор' in pg for pg in bulk)
        page.evaluate("ctx.api.auth.role='unrelated-role'")
        page.locator('[data-act="pdf"]').click()
        page.wait_for_timeout(100)
        assert len(c)==3
        page.close()

        page,c,e=page_for(browser)
        alt=COMPANY_FIXTURE.replace("object_kind: 'Помещение', tenant_name:", "object_kind: i === 0 ? 'Машино-место' : 'Помещение', tenant_name:")
        page.evaluate(alt)
        page.add_script_tag(content=HELPER+js('_crm-plan.js')+js('dashboard.js'))
        page.locator('.dash-title').get_by_text('Объекты аренды',exact=True).wait_for()
        page.locator('[data-act="kindsel"]').select_option('Машино-место')
        report=download(page,c,e,'[data-act="pdf"]','company-filtered','company',['Машино-места','Fixture B'],['Fixture A','Fixture Bulk'])
        assert {s.get('object') for s in report['sections'] if s.get('object')} == {'Fixture B'}
        page.locator('[data-act="kindsel"]').select_option('Земельный участок')
        report=download(page,c,e,'[data-act="pdf"]','company-empty','company',['Договоров пока нет'],['Fixture A','Fixture B','Fixture Bulk'])
        assert not any(s.get('object') for s in report['sections'])
        page.close()

        page,c,e=page_for(browser)
        large=COMPANY_FIXTURE.replace("i === 1 ? 'Fixture A' : i === 0 ? 'Fixture B' : 'Fixture Bulk'", "'Пилотный объект ' + (i%12+1)")
        from re import sub
        large=sub(r"(coll === 'contract_objects' \? )\[[^\n]+\]", r"\1Array.from({length:12},(_,i)=>({id:i+1,name:'Пилотный объект '+(i+1),total_area:2400}))",large)
        large=large.replace("object_name:'Fixture A'", "object_name:'Пилотный объект 1'").replace("object_name:'Fixture B'", "object_name:'Пилотный объект 2'")
        page.evaluate(large)
        page.add_script_tag(content=HELPER+js('_crm-plan.js')+js('dashboard.js'))
        page.locator('.dash-title').get_by_text('Объекты аренды',exact=True).wait_for()
        assert page.locator('.dash-obj').count()==12
        calls=page.evaluate("fixture.calls.length")
        report=download(page,c,e,'[data-act="pdf"]','company-12-objects','company',['Пилотный объект 12','Сравнение объектов'])
        assert len(report['sections'])>30 and len({s['object'] for s in report['sections'] if s.get('object')})==12
        assert page.evaluate("fixture.calls.length")==calls
        page.close()

        page,c,e=page_for(browser)
        page.evaluate(COMPANY_FIXTURE)
        page.evaluate("fixture.deny='rental_contracts'")
        page.add_script_tag(content=HELPER+js('_crm-plan.js')+js('dashboard.js'))
        page.wait_for_function("document.querySelector('#fixture-root').innerText.includes('недоступ') || document.querySelector('#fixture-root').innerText.includes('доступа')")
        assert page.locator('[data-act="pdf"]').count()==0 and not c
        page.close()

        page,c,e=page_for(browser)
        page.add_script_tag(content=IT+HELPER+js('it-dashboard.js'))
        download(page,c,e,'[data-it-pdf]','it','it',['Работа ИТ','Требует решения'])
        page.locator('[data-it-section="all"]').click()
        page.locator('[data-it-kind]').select_option('incident')
        download(page,c,e,'[data-it-pdf]','it-filtered','it',['Тип: Инцидент','Почтовый инцидент'],['Другое обращение','Редактирование','Изменить'])
        page.close()

        page,c,e=page_for(browser)
        page.add_script_tag(content=FLOOR+HELPER+js('_crm-room-card.js')+js('_crm-request-row.js')+js('_crm-dashboard-floor.js')+js('manager-dashboard.js'))
        payload=download(page,c,e,'[data-floor-pdf]','manager','manager',['Первый этаж','А-01','Свободно','А-02'],['Чужой объект','Секретный этаж','НЕ ВКЛЮЧАТЬ'])
        assert any(section.get("diagram") for section in payload["sections"])
        assert not any('Сводка по объектам' in section['title'] for section in payload['sections'])
        page.evaluate("ctx.api.auth.role='different'")
        page.locator('[data-floor-pdf]').click()
        assert len(c)==1,"stale object-manager data exported"
        page.close()

        common=adapters.COMMON.split('const captures=[];')[0]
        hr=adapters.HR_FIXTURE.replace('<h2>Команда</h2>','<h2>Команда</h2><button class="hr-tile"><span class="hr-tile-l">Сотрудники</span><span class="hr-tile-v">3</span></button>')
        hr+=adapters.section(js('crm-hr.js'),'function hPdfSessionToken(','function hGo(')
        hr+=adapters.section(js('crm-hr.js'),'function hRenderDirectorOverview(','function hRenderHome(')
        aho=adapters.AHO_FIXTURE.replace('>Fixture</div>','><button class="hr-tile"><span class="hr-tile-l">На согласовании</span><span class="hr-tile-v">3</span></button></div>')
        aho+=adapters.section(js('crm-aho.js'),'function aPdfSessionToken(','function aFind(')
        tasks=adapters.TASKS_FIXTURE.replace("all:{open:1,late:1,med:null,ontime:null}","all:{open:1,late:1,asap:0,hot:0,created:3,closed:2,check:1,med:null,ontime:null}")+adapters.section(js('crm-tasks.js'),'function tkPdfSessionToken(','// @include src/_crm-workspace-ui.js')
        meetings=adapters.MEETINGS_FIXTURE+adapters.section(js('crm-meetings.js'),'function mtPdfSessionToken(','async function mtLoad(')
        pays=js('_crm-payment-stats.js')+"""const mounting=paymentStatsDashboard();
          const today=new Date().toISOString();
          mounting(host,{rows:[{id:1,created:today,due:today,status:4,amount:2500,object:'Синтетический объект'},
            {id:2,created:today,due:today,status:3,amount:500,object:'Синтетический офис'}],
            statuses:{3:'Согласование',4:'Оплата'},refresh(){},back(){}});"""
        for name,template,source,event,selector,markers in [
            ('hr','hr',hr,'hRender();','[data-hr-pdf]',['Кадры','Команда','Сотрудники']),
            ('hr-director','hr',hr,'hRenderDirectorOverview();','[data-hr-pdf]',['Кадры','Отпуска: ближайшие 30 дней']),
            ('aho','aho',aho,'aRender();','[data-aho-pdf]',['На согласовании']),
            ('tasks','tasks',tasks,'tkRenderStats();','[data-tk-pdf]',['Отчёт по задачам','Период: 3 месяца']),
            ('meetings','meetings',meetings,'mtRender();','[data-mt-pdf]',['Статистика совещаний','Всего совещаний']),
            ('payments','payments',pays,'','[data-pay-pdf]',['Статистика заявок на оплату'])]:
            page,c,e=page_for(browser)
            page.add_script_tag(content=common+HELPER+source+event)
            report=download(page,c,e,selector,name,template,markers,['undefined'])
            if name=='payments':
                bars=[section for section in report['sections'] if section.get('kind')=='bars']
                assert bars and any(0<float(row[2][:-1])<100 for section in bars for row in section['rows'])
                assert any(section.get('kind')=='cards' for section in report['sections'])
            page.close()
        req=js('crm-requests.js')
        metrics="""const rq={tab:'stats',statsDays:30,statsBy:'obj',kpiDemo:false,data:{marks:{},approvals:[],reqs:[]}};
          const rqReportIdentity=crmPdfScope(), rqRoot=()=>host, rqIsBoss=()=>ctx.api.auth.role==='fixture-approved';
          const RQ_OPEN=['new'];const RQ_PERIODS=[[30,'30 дней']];const rqDate=String,rqToday=()=> '2026-12-16',rqEsc=String,rqNoun=(n,a)=>a;
          const values={open:3,late:1,em:1,created:8,done:7,ontime:88,med:null,moved:1,esc:0,reopen:0};
          const rows=[{...values,k:'test',label:'Синтетический объект'}];
          rows.others=[];
          const weeks=Array.from({length:8},(_, i)=>({from:'2026-12-'+(i+10),created:i,done:i,ontime:i,openEnd:i}));
          const rqStats=()=>({all:values,byObj:rows,weeks}),rqKpi=()=>rows,rqDemoBtns=()=> '';
          host.innerHTML='<div id="rq-body"></div>';
        """+adapters.section(req,'function rqOnClick(', '// ---------- доска ----------')+adapters.section(req,'const RQ_COLS_STAT','// ---------- выгрузка статистики')
        metrics+=adapters.section(req,'const RQ_KPI_COLS','function rqKpi()')+adapters.section(req,'function rqKpiCell(', 'function rqExportKpi(')
        metrics+="host.addEventListener('click',rqOnClick);rqRenderStats();"
        page,c,e=page_for(browser)
        page.add_script_tag(content=common+HELPER+metrics)
        report=download(page,c,e,'[data-act="pdf-report"]','requests','requests',['Период: 30 дней','Синтетический объект'])
        assert any(len(section.get('headers', [])) == 8 for section in report['sections'])
        assert any('Проблемы за период' in section.get('headers', []) for section in report['sections'])
        page.evaluate("rq.tab='kpi';rqRenderKpi()")
        download(page,c,e,'[data-act="pdf-report"]','requests-kpi','requests',['KPI управляющих','Демо-заявки: не считаются'])
        page.evaluate("scopeChanged()")
        page.locator('[data-act="pdf-report"]').click()
        assert len(c)==2
        page.close()
        browser.close()
    print("Real dashboard downloads verified:", len(list(OUT.glob('*.pdf'))), OUT)

if __name__=="__main__": main()
