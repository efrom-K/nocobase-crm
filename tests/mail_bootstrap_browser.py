"""Actual Mail RunJS in Chromium with an isolated fake HTTP/CRM payload layer.

Run: CHROMIUM_BIN=/usr/bin/chromium python tests/mail_bootstrap_browser.py --baseline-ref 5347481
No real mailbox, server, credentials or network. Delays model stacked client calls.
"""
import argparse
import json
import os
from pathlib import Path
import statistics
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = r"""
(settings) => {
  localStorage.setItem('NOCOBASE_TOKEN','synthetic');
  if (settings.preferred) localStorage.setItem('ml-box',settings.preferred);
  const el=document.querySelector('#fixture-root');
  const role={role:'mail'};
  const fx=window.fixture=Object.assign({requests:[], contacts:[], role, foldersMs:220, listMs:55, metadataMs:45},settings);
  const me = box => ({email:box || 'primary@example.com',name:'Synthetic',configured:!fx.unconfigured});
  const boxes = [Object.assign(me(''),{primary:true}), Object.assign(me('extra@example.com'),{primary:false})];
  const prefs = {threads:fx.threads !== false, name:'Synthetic'};
  const dates = () => new Date().toISOString();
  const sender = {address:'sender@example.com',name:'Synthetic Sender'};
  function item(box, folder, subject) { return {uid:1,count:1,subject:subject || ((box || 'primary').split('@')[0] + ' ' + folder),date:dates(),from:[sender],to:[],seen:true}; }
  const reply=(payload,status=200)=>({ok:status<300,status,json:async()=>payload});
  window.fetch = async (target, options) => {
    const url=new URL(target), endpoint=url.pathname.split('/api/').pop(), box=url.searchParams.get('box') || '';
    const folder=url.searchParams.get('folder') || 'INBOX';
    const request={endpoint,box,folder,at:performance.now()};
    fx.requests.push(request);
    const wait = endpoint==='folders' ? fx.foldersMs : endpoint==='threads' || endpoint==='messages' ? (box && fx.extraListMs || fx.listMs) : fx.metadataMs;
    await new Promise(resolve=>setTimeout(resolve,wait));
    request.end=performance.now();
    switch(endpoint) {
      case 'bootstrap': {
        if(fx.legacy)return reply({error:'NOT_FOUND'},404);
        if(fx.disabled)return reply({enabled:false,code:'READ_ONLY'});
        const selected = boxes.some(x=>!x.primary && x.email===box) ? box : '';
        return reply({enabled:true,box:selected,boxes,me:me(selected),settings:prefs,scheduled:[]});
      }
      case 'unread': return reply({unseen:2});
      case 'availability': return reply({enabled:!fx.disabled,code:fx.disabled?'READ_ONLY':null});
      case 'boxes': return reply({boxes});
      case 'me': return reply(me(box));
      case 'settings': return reply({settings:prefs});
      case 'scheduled': return reply({items:[]});
      case 'folders': return reply({folders:[{path:'INBOX',name:'Входящие',special:'\\Inbox',unseen:2,total:1},{path:'Sent',name:'Отправленные',special:'\\Sent',unseen:0,total:1}]});
      case 'threads':
      case 'messages': return reply({total:1,items:[item(box,folder)]});
      case 'message': return reply(Object.assign(item(box,folder,'Synthetic deep-linked item'),{text:'Synthetic body',html:'',attachments:[],cc:[]}));
      default: throw Error('unexpected fixture route '+endpoint);
    }
  };
  window.crmCanRequest = async () => true;
  window.ctx = {element:el,render(str){el.innerHTML=str; performance.mark('fixture:feedback');},api:{auth:role,request:async({url})=>{
    fx.contacts.push(url);
    await new Promise(resolve=>setTimeout(resolve,55));
    return {data:{data:url==='users:list' ? [{email:'alice@example.com',nickname:'Alice Synthetic'}] : []}};
  }}};
  const watch=new MutationObserver(()=>{
    if (el.querySelector('.ml-row')) {
      performance.mark('fixture:usable');
      fx.firstUsableCalls=fx.requests.filter(x=>x.end!==undefined).map(x=>x.endpoint);
      watch.disconnect();
    }
  });
  watch.observe(el,{childList:true,subtree:true});
}
"""

def assertion(condition, detail):
    if not condition:
        raise AssertionError(detail)

def fixture_page(browser, code, location="", width=1120, **settings):
    page=browser.new_page(viewport={"width":width,"height":800})
    errors=[]
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*",lambda route: route.fulfill(status=200,content_type="text/html",body='<!doctype html><main id="fixture-root"></main>')
               if route.request.url.startswith("http://mail-fixture.test/") else route.abort())
    page.goto("http://mail-fixture.test/admin/mailpage01"+location)
    page.evaluate(FIXTURE,settings)
    page.evaluate("performance.mark('fixture:start')")
    page.add_script_tag(content=code.replace("// @include src/_crm-loading-shapes.js", ROOT.joinpath("src/_crm-loading-shapes.js").read_text()))
    return page,errors

def wait_subject(page,label):
    page.locator(".ml-subj").get_by_text(label,exact=True).wait_for(timeout=5000)

def run_regressions(browser, current):
    for width in (320,390,1120):
        page,errors=fixture_page(browser,current,width=width,metadataMs=10,listMs=600,foldersMs=10)
        pending=page.locator('#ml-list [data-kn-sk="list"]')
        pending.wait_for(timeout=3000)
        page.wait_for_function("""() => { const band=document.querySelector('#ml-list .knsk-band');return band && getComputedStyle(band).visibility==='visible'}""")
        assert pending.evaluate("(el)=>el.scrollWidth <= el.clientWidth+1"), "mail placeholder overflow"
        wait_subject(page,"primary INBOX")
        page.evaluate("document.querySelector('[data-act=refresh]').click()")
        assert page.locator('.ml-row').count()==1 and not pending.count(),"same-scope refresh flashed blank"
        page.wait_for_function("fixture.requests.filter(x=>x.endpoint==='threads' && x.end).length>=2")
        assert not errors,errors
        page.close()
    page,errors=fixture_page(browser,current)
    wait_subject(page,"primary INBOX")
    assertion(page.evaluate("fixture.firstUsableCalls") == ["bootstrap","threads"],"sidebar blocked first paint")
    assertion(page.evaluate("fixture.contacts.length") == 0,"early employee directory lookup")
    page.get_by_text("Прочитать все",exact=True).wait_for(timeout=5000)
    page.locator('[data-folder="Sent"]').click()
    wait_subject(page,"primary Sent")
    page.locator('#ml-compose').click()
    # Inputs create suggestions only at two characters, coalesced even when typing.
    input=page.locator('.ml-compose .ml-chips input').first
    input.fill("a")
    assertion(page.evaluate("fixture.contacts.length") == 0,"directory queried for one character")
    input.fill("al")
    input.fill("ali")
    page.get_by_text("Alice Synthetic",exact=False).wait_for(timeout=5000)
    assertion(page.evaluate("fixture.contacts") == ["users:list","contract_contacts:list"],"concurrent autocomplete did not coalesce")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,preferred="extra@example.com",threads=False)
    wait_subject(page,"extra INBOX")
    assertion(page.evaluate("fixture.firstUsableCalls") == ["bootstrap","messages"],"saved threaded preference ignored")
    page.locator('[data-box=""]').click()
    wait_subject(page,"primary INBOX")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,disabled=True)
    page.get_by_text("Почта недоступна для этой учётной записи").wait_for(timeout=5000)
    assertion(page.evaluate("fixture.requests.map(x=>x.endpoint)") == ["bootstrap"],"disabled mailbox fetched protected detail")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,unconfigured=True)
    page.get_by_text("Подключение почты",exact=True).wait_for(timeout=5000)
    assertion(page.evaluate("fixture.requests.map(x=>x.endpoint)") == ["bootstrap"],"unconfigured mailbox started IMAP reads")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,legacy=True,preferred="removed@example.com")
    wait_subject(page,"primary INBOX")
    assertion(page.evaluate("!localStorage.getItem('ml-box')"),"removed selection was retained")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,"?open=Sent%3A1")
    page.locator('.ml-read h1').get_by_text("Synthetic deep-linked item",exact=True).wait_for(timeout=5000)
    assertion(page.evaluate("fixture.requests.find(x=>x.endpoint==='message').folder") == "Sent","deep link read wrong mailbox path")
    assertion(not errors,errors)
    page.close()

    page,errors=fixture_page(browser,current,extraListMs=350)
    wait_subject(page,"primary INBOX")
    page.locator('[data-box="extra@example.com"]').click()
    page.wait_for_function("fixture.requests.some(x=>x.box==='extra@example.com' && x.endpoint==='threads')")
    page.locator('[data-box=""]').click()
    wait_subject(page,"primary INBOX")
    page.wait_for_function("fixture.requests.some(x=>x.box==='extra@example.com' && x.endpoint==='threads' && x.end)")
    assertion(not page.locator('text=extra INBOX').count(),"old mailbox result replaced current mailbox")
    page.locator('[data-box="extra@example.com"]').click()
    page.wait_for_function("fixture.requests.filter(x=>x.box==='extra@example.com' && x.endpoint==='threads').length===2")
    page.evaluate("fixture.role.role='new'; localStorage.setItem('NOCOBASE_TOKEN','next')")
    page.get_by_text("Права или сессия изменились",exact=True).wait_for(timeout=5000)
    assertion(not page.locator(".ml-row").count(),"role/session transition retained old mailbox")
    assertion(not errors,errors)
    page.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline-ref")
    args=parser.parse_args()
    current=(ROOT/"src/mail.js").read_text()
    baseline=subprocess.check_output(["git","show",args.baseline_ref+":src/mail.js"],cwd=ROOT,text=True) if args.baseline_ref else None
    with sync_playwright() as playwright:
        browser=playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN","/usr/bin/chromium"),args=["--no-sandbox"])
        run_regressions(browser,current)
        results={}
        for name,code in (("baseline",baseline),("candidate",current)):
            if not code:
                continue
            samples=[]
            for _ in range(3):
                page,errors=fixture_page(browser,code)
                wait_subject(page,"primary INBOX")
                page.wait_for_timeout(145)  # includes the formerly eager post-paint directory calls
                samples.append(page.evaluate("""() => {
                  const time = k => performance.getEntriesByName('fixture:'+k)[0].startTime;
                  return {feedback_ms:Math.round((time('feedback')-time('start'))*10)/10,
                    usable_ms:Math.round((time('usable')-time('start'))*10)/10,
                    requests_to_usable:fixture.firstUsableCalls.length, automatic_directory_calls:fixture.contacts.length};
                }"""))
                assertion(not errors,errors)
                page.close()
            results[name]={key:statistics.median(s[key] for s in samples) for key in samples[0]}
        print(json.dumps({"tests":"passed","synthetic_chromium_medians":results},ensure_ascii=False))
        browser.close()

if __name__=="__main__":
    main()
