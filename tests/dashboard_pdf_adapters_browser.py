"""Validate PDF button wiring on existing dashboard render functions in Chromium.

The shared PDF transport is substituted by a recorder; integrated PDF bytes and
Capture selectors are checked by the separate shared export pipeline fixture.
Run with: CHROMIUM_BIN=/usr/bin/chromium python tests/dashboard_pdf_adapters_browser.py
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
def js(name):
    return ROOT.joinpath("src", name).read_text()

def section(source, start, end):
    a=source.index(start)
    return source[a:source.index(end,a+len(start))]

COMMON = r"""
localStorage.setItem('NOCOBASE_TOKEN','synthetic');
const host=document.getElementById('host');
const ctx={api:{auth:{role:'fixture-approved'}}, element: host};
const scopeChanged=()=>{ctx.api.auth.role='outside';};
const captures=[];
function crmDashboardPdf(button,template,title,report,options) {
  captures.push({template,title,meta:options.meta,sections:report.querySelectorAll(options.sectionSelectors).length});
}
window.captures=captures;
window.scopeChanged=scopeChanged;
"""

def run(browser, source, selector, template, expected_meta):
    page=browser.new_page()
    errors=[]
    page.on("pageerror", lambda e:errors.append(str(e)))
    page.route("**/*",lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main id="host"></main>'))
    page.goto("http://dashboard-fixture.test/")
    page.add_script_tag(content=COMMON+source)
    button=page.locator(selector)
    try:
        button.click(timeout=2000)
    except Exception as error:
        raise AssertionError((template, errors)) from error
    result=page.evaluate("captures[0]")
    assert result and result["template"] == template, (template, result, errors)
    assert result["sections"] > 0 and expected_meta in " ".join(result["meta"]), result
    page.evaluate("scopeChanged()")
    button.click()
    assert page.evaluate("captures.length") == 1, (template, "stale scope invoked export")
    assert not errors, errors
    return page

HR_FIXTURE = r"""
const hRoot=()=>host, hBody=()=>host.querySelector('[data-hr-body]');
const HR_MODE='hr', HR_STAFF_PAGE='/staff', HR_DASH_PAGE='/dash', HR_SECTIONS={staff:'Сотрудники'};
const hr={d:{vacs:[],safety:[],vacancies:[],events:[]},tab:'home'};
const hToday=()=> '2026-12-17', hDate=v=>v, hActive=()=>[], hCan=()=>false, hHasHr=()=>true;
const hEsc=String, hD=String, hDays=()=>0, hEmp=()=>null, crmSettingsGear=()=>'', hSafetyLast=()=>null;
function hRenderHome(){hBody().innerHTML='<div class="hr-home-groups"><section><h2>Команда</h2></section></div>'}
function hRenderStaff(){}
const hRenderVac=hRenderSafety=hRenderMil=hRenderDocs=hRenderHire=hRenderOwn=()=>{};
window.hrSub=()=>{hr.tab='staff'; hRender();}
"""

AHO_FIXTURE = r"""
const ah={tab:'home'}, A_SECTIONS={money:'Счета'}, aRoot=()=>host, aBody=()=>host.querySelector('[data-hr-body]');
const hToday=()=> '2026-12-17', hDate=v=>v;
const crmSettingsGear=()=> '';
function aRenderHome(){aBody().innerHTML='<div class="hr-tiles-home">Fixture</div>'}
const aRenderRoutines=aRenderMoney=aRenderPoa=aRenderFire=aRenderMail=aRenderCars=aRenderMailing=aRenderAtt=()=>{};
window.ahoSub=()=>{ah.tab='money'; aRender();}
"""

TASKS_FIXTURE = r"""
const tk={statsDays:90,statsBy:'obj'};
const TK_PERIODS=[[30,'30 дней'],[90,'3 месяца']], TK_BY=[['obj','Объекты','Объект']], TK_SCOLS=[];
const tkStats=()=>({all:{open:1,late:1,med:null,ontime:null},obj:[],weeks:[{from:'2026-12-01',openEnd:1}]});
const tkBody=()=>host,tkDate=v=>v,tkToday=()=> '2026-12-17',tkEsc=String,tkSCell=()=> '';
"""

MEETINGS_FIXTURE = r"""
host.innerHTML='<section><button data-tab="calendar"></button><button data-tab="stats"></button><div data-calendar-views></div><button data-create></button><button data-refresh></button><div data-meeting-content></div></section>';
const mt=host.querySelector('section'), mtToday='2026-12-17', mtEsc=String, mtLabel=String;
const mtNotice=(s,role='status')=>'<div role="'+role+'">'+s+'</div>';
const mtState={tab:'stats',statsDays:365,stats:{total:1,weeks:[]},meetings:[],view:'agenda'};
window.meetingsLoading=()=>{mtState.loading=true;mtRender();};
"""

def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN","/usr/bin/chromium"),args=["--no-sandbox"])
        src=js("crm-hr.js")
        hr=HR_FIXTURE+section(src,"function hPdfSessionToken(","function hGo(")+section(src,"function hRenderDirectorOverview(","function hRenderHome(")
        page=run(browser,hr+"hRender();","[data-hr-pdf]","hr","Отпуска: ближайший месяц")
        page.evaluate("hrSub()")
        assert not page.locator("[data-hr-pdf]").count()
        page.close()
        run(browser,hr+"hRenderDirectorOverview();","[data-hr-pdf]","hr","Отпуска: ближайшие 30 дней").close()

        src=js("crm-aho.js")
        page=run(browser,AHO_FIXTURE+section(src,"function aPdfSessionToken(","function aFind(")+"aRender();","[data-aho-pdf]","aho","Оплата: текущий месяц")
        page.evaluate("ahoSub()")
        assert not page.locator("[data-aho-pdf]").count()
        page.close()

        src=js("crm-tasks.js")
        run(browser,TASKS_FIXTURE+section(src,"function tkPdfSessionToken(","// @include src/_crm-workspace-ui.js")+"tkRenderStats();",
            "[data-tk-pdf]","tasks","Период: 3 месяца").close()

        src=js("crm-meetings.js")
        page=run(browser,MEETINGS_FIXTURE+section(src,"function mtPdfSessionToken(","async function mtLoad(")+"mtRender();",
                 "[data-mt-pdf]","meetings","Период: Год")
        page.evaluate("meetingsLoading()")
        assert not page.locator("[data-mt-pdf]").count()
        page.close()

        src=js("_crm-payment-stats.js")
        page=run(browser,src+"""const mounting=paymentStatsDashboard();
          mounting(host,{rows:[],statuses:{1:'Новая'},refresh(){},back(){}});""",
          "[data-pay-pdf]","payments","Объект: Все доступные объекты")
        page.close()
        browser.close()
    print("Dashboard PDF adapters: 6 simulated report variants, stale scope rejected.")
if __name__=="__main__":
    main()
