"""Actual unbundled sidebar JS in Chromium against identical mocked ACL/native list responses."""
import argparse
import json
import os
from pathlib import Path
import statistics
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = r"""
localStorage.setItem('NOCOBASE_TOKEN','synthetic');
const sheet=document.querySelector('#table'), host=document.querySelector('#host');
const fx=window.fixture={calls:[],useful:null,start:performance.now()};
const active='ozazmpm4o4v', forming='formtbl000001', archive='ipb7gfluldk';
const groups={pin:{id:{$ne:99999}}};
const selected=Array.from({length:8000},(_,i)=>({id:i+1,object_name:i%2?'Fixture A':'Fixture B'}));
const mark=()=>performance.now()-fx.start;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let count;
const table={resource:{
  loading:false,getMeta:()=>count,
  addFilterGroup(k,g){groups[k]=g;},removeFilterGroup(k){delete groups[k];},setPage(p){if(p!==1)throw Error('wrong page');},
  async refresh(){
    this.loading=true;
    const correct=groups.objFilter?.object_name==='Fixture A' && groups.statusFilter?.contract_status==='3_ok';
    fx.calls.push({kind:'table',at:mark(),correct,hasPinGroup:!!groups.pin,size:50});
    await delay(correct?80:140);
    count=correct?4000:8000;this.loading=false;
    sheet.textContent=correct?'filtered 4000':'unfiltered 8000';
    if(correct && fx.useful===null)fx.useful=mark();
  }
}};
window.ctx={element:host,render(html){host.innerHTML=html;},model:{flowEngine:{getModel(uid){return uid===active?table:null;}}},
  api:{auth:{role:'read-scoped'},resource(coll){return {list:async opts=>{
    if(coll!=='rental_contracts'||opts.paginate!==false||opts.fields.join(',')!=='id,object_name')throw Error('wrong projection');
    fx.calls.push({kind:'count',at:mark()});await delay(320);
    return {data:{data:selected}};
  }}}}};
window.crmCanRequest=async()=>true;
window.__crmObjects={list:async()=>{fx.calls.push({kind:'directory',at:mark()});await delay(60);return [{name:'Fixture A'},{name:'Fixture B'}];},
  canCreate:async()=>{fx.calls.push({kind:'button',at:mark()});await delay(30);return false;}};
window.switchRegistryTable=(uid)=>{window.__activeRegistryTable=uid;};
table.resource.refresh();
"""

def source(ref):
    path = "src/objects-sidebar.js"
    return ROOT.joinpath(path).read_text() if ref is None else subprocess.check_output(
        ["git","show",f"{ref}:{path}"],cwd=ROOT,text=True)

def exercise(browser, code, width, optimized):
    page = browser.new_page(viewport={"width":width,"height":920})
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*",lambda route:route.fulfill(body="<!doctype html><main id='host'></main><div id='table'></div>",
        content_type="text/html") if route.request.url.startswith("http://registry-fixture.test/") else route.abort())
    page.goto("http://registry-fixture.test/admin/b5znz7yxpy3?obj=Fixture+A&status=3_ok")
    page.add_script_tag(content=FIXTURE)
    page.add_script_tag(content=(ROOT/"src/_crm-loading-shapes.js").read_text()+"\n"+code)
    page.wait_for_function("fixture.useful !== null")
    assert page.locator("#table").text_content()=="filtered 4000"
    assert page.locator("#obj-filter-selection").text_content()=="· Fixture A"
    assert page.evaluate("fixture.calls.filter(x=>x.kind==='table'&&x.correct).every(x=>x.hasPinGroup&&x.size===50)")
    first=page.evaluate("fixture.useful")
    calls=page.evaluate("fixture.calls.filter(x=>x.kind!=='table'&&x.at<fixture.useful).length")
    if width < 700:
        assert not page.locator("#obj-filters").evaluate("el=>el.open")
        if optimized:
            page.evaluate("window.dispatchEvent(new Event('focus'))")
            page.wait_for_timeout(360)
            assert page.evaluate("fixture.calls.filter(x=>x.kind!=='table').length")==0
        page.locator("#obj-filters summary").click()
    page.get_by_text("Все объекты",exact=True).wait_for()
    assert page.locator("#obj-list-root .obj-item").first.locator(".obj-count").text_content()=="8000"
    assert page.locator('#obj-list-root [data-obj="Fixture A"] .obj-count').text_content()=="4000"
    assert page.locator("#table").text_content()=="filtered 4000", "older native response replaced deep-link result"
    assert page.locator('#obj-list-root [data-obj="Fixture A"]').evaluate("el=>el.classList.contains('active')")
    assert page.evaluate("fixture.calls.filter(x=>x.kind==='count').length")==1
    assert page.evaluate("fixture.calls.filter(x=>x.kind==='directory').length")==1
    assert not errors,errors
    page.close()
    return round(first,1),calls

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline",nargs="?",default="HEAD^")
    parser.add_argument("--expect-equal-transport",action="store_true")
    args=parser.parse_args()
    before, after = source(args.baseline), source(None)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN","/usr/bin/chromium"),args=["--no-sandbox"])
        for width in (1366,390):
            samples={}
            for name,code,new in (("before",before,args.expect_equal_transport),("after",after,True)):
                data=[exercise(browser,code,width,new) for _ in range(3)]
                samples[name]={"first_filtered_ms_p50":statistics.median(s[0] for s in data),
                               "sidebar_calls_before_filtered_table":statistics.median(s[1] for s in data)}
            assert samples["before"]["sidebar_calls_before_filtered_table"]==(0 if args.expect_equal_transport else 3)
            assert samples["after"]["sidebar_calls_before_filtered_table"]==0
            print(json.dumps({"viewport":width,"synthetic_scoped_rows":8000,"regressions":"pass",**samples}))
        browser.close()

if __name__=="__main__":
    main()
