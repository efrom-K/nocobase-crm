"""Actual CRM dashboard and map entrypoints. Isolated synthetic data; no live endpoints."""
import os
from playwright.sync_api import sync_playwright
from dashboard_pdf_download_browser import IT,FLOOR,HELPER,js,page_for

MAP = """
const host=document.querySelector('#fixture-root');
const ctx={element:host,render(v){host.innerHTML=v},api:{auth:{role:'viewer'},resource(){return {list:async()=>({data:{data:[]}})}}}};
window.fetch=async()=>({json:async()=>({data:{roles:[{name:'viewer'}]}})});
"""
GATE="""window.gate=new Promise(r=>window.finish=r);window.failed=false;
const original=ctx.api.request; if(original)ctx.api.request=async(...args)=>{await gate;if(failed)throw Error('fixture');return original(...args)};
if(!original){const f=window.fetch;window.fetch=async(...args)=>{await gate;if(failed)throw Error('fixture');return f(...args)}}
"""
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
        cases=[
            ('it',IT,HELPER+js('it-dashboard.js'),'dashboard','[data-it-section]'),
            ('manager',FLOOR,HELPER+js('_crm-room-card.js')+js('_crm-request-row.js')+js('_crm-dashboard-floor.js')+js('manager-dashboard.js'),'dashboard','[data-floor-overview]'),
            ('map',MAP,js('_crm-room-card.js')+js('objects-plans.js').replace('// @include src/_crm-object-map.js',js('_crm-object-map.js')),'map','[data-q]')]
        for width in (320,390,1120):
            for name,fixture,code,shape,selector in cases:
                for failure in (False,True):
                    page,_,errors=page_for(browser)
                    page.set_viewport_size({'width':width,'height':800})
                    page.add_script_tag(content=fixture+GATE+code)
                    pending=page.locator('[data-kn-sk="'+shape+'"]')
                    pending.wait_for(timeout=2000)
                    if name=='it':
                        assert pending.get_attribute('role') is None  # The existing live wrapper speaks once.
                    page.wait_for_function("getComputedStyle(document.querySelector('.knsk-band')).visibility==='visible'")
                    assert pending.evaluate("el=>el.scrollWidth<=el.clientWidth+1"),(name,width)
                    page.evaluate('(fail)=>{window.failed=fail;finish()}',failure)
                    pending.wait_for(state='detached',timeout=2000)
                    if failure:
                        assert 'Не удалось' in page.locator('#fixture-root').inner_text() or (name=='manager' and 'Нет' in page.locator('#fixture-root').inner_text()),(name,page.locator('#fixture-root').inner_text())
                    else:page.locator(selector).first.wait_for(state='attached',timeout=3000)
                    assert not errors,(name,errors)
                    page.context.close()
        browser.close()
    print('18 slow/success/error dashboard and map cases passed at 320/390/1120')
if __name__=='__main__':run()
