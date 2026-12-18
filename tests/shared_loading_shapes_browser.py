"""Real payment entry with controlled synthetic responses; no CRM data or network."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from card_conversations_browser import ROOT,SHELL,source

WRAP = r"""
const baseFetch=window.fetch;
let next;
window.releaseRead=()=>next();
window.fetch=async (url, opts={})=>{
 if(url!=='/rqsvc/payments') return baseFetch(url,opts);
 if(mode!=='fast') await new Promise(resolve=>next=resolve);
 if(mode==='deny') return json({error:'Недостаточно прав'},403);
 if(mode==='error') throw Error('Нет соединения');
 return json({rows:[],statuses:{2:'Проверка'},canSubmit:false,canEditRoutes:false});
};
"""
def run(browser, w, mode):
 page=browser.new_page(viewport={'width':w,'height':760}); errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.route('**/*',lambda r:r.fulfill(body='<main></main>',content_type='text/html'))
 page.goto('https://fixture.invalid/admin/payreqblk01')
 page.add_script_tag(content="(async mode=>{"+SHELL+WRAP+source('payments',pay_register=True)+"})('"+mode+"');")
 shell=page.locator('[data-payment-register]')
 sk=shell.locator('[data-kn-sk]')
 if mode!='fast':
  sk.wait_for(state='attached',timeout=2000)
  assert sk.get_attribute('data-kn-sk')=='table'
  assert sk.get_attribute('role')=='status'
  page.wait_for_function("getComputedStyle(document.querySelector('.knsk-band')).visibility==='visible'")
  assert sk.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
  if mode=='navigate':
   page.evaluate("document.querySelector('main').replaceChildren();location.hash='new-route';")
  page.evaluate('releaseRead()')
 if mode=='navigate':
  assert not sk.count()
 else:
  sk.wait_for(state='detached',timeout=2000)
  if mode in ('deny','error'): assert shell.get_by_role('alert').inner_text()
  else: assert shell.inner_text().strip()
  assert not page.locator('[data-pay-submit]').is_visible()
 assert not errors,errors
 page.close()
if __name__=='__main__':
 with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_BIN'))
  for w in [320,390,1120]:
   for mode in ['fast','slow','deny','error','navigate']: run(b,w,mode)
  print('15 payment register scenarios passed (synthetic reads, real mount and helper).')
