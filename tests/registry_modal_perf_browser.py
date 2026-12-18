"""Contract modal entry and core editing in Chromium using synthetic NocoBase calls.

Run: CHROMIUM_BIN=/usr/bin/chromium python tests/registry_modal_perf_browser.py --baseline-ref b6b271a
Unrelated CRM providers/side-panel renderers are stubbed; actual modal, lifecycle
orchestration and edit toggles run unchanged in the browser fixture.
"""
import argparse
import json
import os
from pathlib import Path
import statistics
import subprocess
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
FIXTURE=r"""
const fx=window.fixture={calls:[],loaded:[],fail:null,gone:false,holdCore:false,denyCore:false};
const ctx={api:{auth:{role:'admin'},resource(name){return {async get(){
    fx.calls.push(name); if(fx.holdCore) await new Promise(r=>fx.releaseCore=r); else await new Promise(r=>setTimeout(r,35));
    if(fx.denyCore) throw Error('Доступ запрещён');
    return {data:{data:{id:42,contract_number:'TEST-42',contract_members:[],contract_files:[],closing_files:[]}}};
}};}}};
const authToken=()=> 'synthetic';
const ACTIVE_BLOCK_DEFS=[{key:'counterparty'},{key:'pay'},{key:'areas'}];
const esc = s => String(s);
const canManageContractLifecycle=()=>true;
const canEditActiveBlocks=()=>true;
const canCloseContract=()=>false;
const canArchiveContract=()=>false;
const closingCanRestore=()=>false;
const getCurrentUser=async()=> ({id:1,__isAdmin:true});
const markContractNotificationsRead=()=>{};
const initChat=()=>{};
function renderActiveBlockSection(block){
  const k=block.key;
  return '<button data-active-edit-toggle="'+k+'" style="display:none">'+k+'</button>'
    +'<div data-active-readonly="'+k+'">Core '+k+'</div>'
    +'<form data-active-form="'+k+'" style="display:none"><input name="'+k+'"></form>';
}
const renderPricesSection=(prefix,html)=>'<div id="'+prefix+'-price-list">Loading price</div>'+html;
const renderContactsSection=prefix=>'<div id="'+prefix+'-contacts-list">Loading contact</div>';
const renderAddendumsSection=prefix=>'<div id="'+prefix+'-addendums-list">Loading addendum</div>';
const renderHistorySection=prefix=>'<div id="'+prefix+'-history">History</div>';
const renderFilesList=()=> 'Files';
const activeScans=()=>[];
const wireContractPdf=()=>{};
const wireCounterpartyReview=()=>{};
const wireClosingDocuments=async()=>{};
const paintInnStatus=()=>{};
const wireDerivedHints=()=>{};
const bindFileOpenLinks=()=>{};
const bindFileDeleteLinks=()=>{};
const bindFileUpload=()=>{};
const bindScanMarks=()=>{};
const initMembers=()=>{};
const wireGenericFieldMasks=()=>{};
const wireHistory=root=>{ root.dataset.historyReady='yes'; };
async function side(kind,root,prefix,delay) {
  fx.calls.push(kind);
  await new Promise(r=>setTimeout(r,delay));
  if(fx.fail===kind) throw Error('synthetic '+kind+' read failed');
  if(typeof cmCardLive==='function' && !cmCardLive(root)) return;
  const target=root.querySelector('#'+prefix+'-'+kind+'-list');
  if(target) target.textContent='Loaded '+kind;
  fx.loaded.push(kind);
  return true;
}
const wirePrices=(root,prefix)=>side('price',root,prefix,105);
const wireContacts=(root,prefix)=>side('contacts',root,prefix,280);
const wireAddendums=(root,prefix)=>side('addendums',root,prefix,345);
"""

def section(s,start,end):
    a=s.index(start)
    return s[a:s.index(end,a+len(start))]

def compose(src):
    helpers=section(src,"let cmLatestCard;","function closeContractModal()") if "let cmLatestCard;" in src else ""
    return ((ROOT/"src/_crm-loading-shapes.js").read_text()+FIXTURE+helpers+section(src,"function closeContractModal()","function row(")
            +section(src,"async function openCompletedContractModal(","// ---------- тип арендатора:")
            +section(src,"function wireActiveBlockEdits(","function renderFormingBody(")
            +"""
window.begin = (archive=false) => {
  performance.mark('modal:start');
  const obs = new MutationObserver(()=>{
    const button=document.querySelector('[data-active-edit-toggle=counterparty]');
    if(button?.style.display==='') {
      performance.mark('modal:ready');
      obs.disconnect();
    }
  });
  obs.observe(document.body,{childList:true,attributes:true,subtree:true});
  if(archive)openCompletedContractModal(42);else openContractModal(42);
};
""")

def fresh(browser,src,width=1120):
    page=browser.new_page(viewport={"width":width,"height":820})
    page.route("**/*",lambda route:route.fulfill(status=200,content_type="text/html",body="<!doctype html><main></main>"))
    page.goto("http://modal-fixture.test/")
    page.add_script_tag(content=compose(src))
    return page

def test(browser,source):
    for archive in (False,True):
        page=fresh(browser,source)
        page.evaluate("archive=>begin(archive)",archive)
        main=page.locator('[data-active-edit-toggle="counterparty"]')
        main.wait_for(timeout=3000)
        assert page.evaluate("fixture.loaded.length===0"),"core editor waited for auxiliary data"
        pricing=page.locator('[data-active-edit-toggle="pay"]')
        assert pricing.is_disabled(),"price control ran before price read"
        assert page.locator('#contract-modal-root').get_attribute('data-history-ready')=='yes'
        main.click()
        page.locator('[data-active-form="counterparty"]').wait_for(timeout=3000)
        page.wait_for_function("fixture.loaded.includes('price')")
        assert pricing.is_enabled(),"price control did not activate after verified price read"
        page.close()

    page=fresh(browser,source)
    page.evaluate("fixture.fail='addendums';begin()")
    page.get_by_text("Не удалось загрузить дополнительные соглашения",exact=True).wait_for(timeout=3000)
    assert page.locator('[data-active-edit-toggle="counterparty"]').is_enabled(),"side failure broke the core"
    page.close()

    page=fresh(browser,source)
    page.evaluate("fixture.fail='price';begin()")
    page.get_by_text("Не удалось загрузить дополнительные расчёты",exact=True).wait_for(timeout=3000)
    assert page.locator('[data-active-edit-toggle="pay"]').is_disabled(),"failed pricing was exposed as ready"
    assert page.locator('[data-active-edit-toggle="counterparty"]').is_enabled()
    page.close()

    page=fresh(browser,source)
    page.evaluate("begin()")
    page.locator('[data-active-edit-toggle="counterparty"]').wait_for(timeout=3000)
    page.locator('#cm-close-btn').click()
    page.wait_for_timeout(380)
    assert page.evaluate("fixture.loaded.length") == 0,"side response painted a closing card"
    page.close()

def test_skeleton(browser, source):
    for width in (320,390,1120):
        for archive in (False,True):
            for outcome in ('ready','denied','closed'):
                page=fresh(browser,source,width)
                page.evaluate("([archive,denied])=>{fixture.holdCore=true;fixture.denyCore=denied;begin(archive)}",[archive,outcome=='denied'])
                pending=page.locator('#cm-body [data-kn-sk="detail"]')
                pending.wait_for()
                first=pending.locator('.knsk-band').first
                assert first.evaluate("e=>getComputedStyle(e).visibility") == 'hidden'
                page.wait_for_function("getComputedStyle(document.querySelector('#cm-body .knsk-band')).visibility==='visible'")
                assert pending.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
                assert page.locator('#cm-close-btn').is_enabled()
                assert not page.locator('[data-active-edit-toggle]').count()
                if outcome=='closed': page.locator('#cm-close-btn').click()
                page.evaluate('fixture.releaseCore()')
                pending.wait_for(state='detached',timeout=2000)
                if outcome=='ready':
                    assert page.locator('[data-active-edit-toggle="counterparty"]').is_enabled()
                elif outcome=='denied':
                    assert 'Доступ запрещён' in page.locator('#cm-body').inner_text()
                    assert not page.locator('[data-active-edit-toggle]').count()
                else:
                    assert not page.locator('#contract-modal-root').count()
                    assert not page.evaluate('fixture.loaded.length')
                page.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline-ref")
    args=parser.parse_args()
    current=(ROOT/"src/contract-modals.js").read_text()
    baseline=subprocess.check_output(["git","show",args.baseline_ref+":src/contract-modals.js"],cwd=ROOT,text=True) if args.baseline_ref else None
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN","/usr/bin/chromium"),args=["--no-sandbox"])
        test(browser,current)
        test_skeleton(browser,current)
        results={}
        for label,source in (("baseline",baseline),("candidate",current)):
            if not source: continue
            samples=[]
            for _ in range(3):
                page=fresh(browser,source)
                page.evaluate("begin()")
                page.wait_for_function("performance.getEntriesByName('modal:ready').length===1")
                samples.append(page.evaluate("""()=>({
                  core_ready_ms: +(performance.getEntriesByName('modal:ready')[0].startTime-performance.getEntriesByName('modal:start')[0].startTime).toFixed(1),
                  auxiliary_reads_finished_at_core:fixture.loaded.length
                })"""))
                page.close()
            results[label]={k:statistics.median(s[k] for s in samples) for k in samples[0]}
        print(json.dumps({"tests":"passed","synthetic_chromium_medians":results}))
        browser.close()

if __name__=="__main__":
    main()
