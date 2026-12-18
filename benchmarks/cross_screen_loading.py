"""Loading/denial gates with exact RunJS and production helper, no network."""
import ast, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
get=lambda f:(ROOT/f).read_text()
helper=get('src/_crm-loading-shapes.js')
tree=ast.parse(get('benchmarks/messenger_runtime.py'))
fixture=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture' for t in n.targets))
def open_page(browser,w):
 c=browser.new_context(viewport={'width':w,'height':865})
 c.route('**/*',lambda r:r.fulfill(body='<meta charset=utf-8><main id="mount"></main>',content_type='text/html') if r.request.url=='http://bench.invalid/admin/msgspage01' else r.abort())
 p=c.new_page(); p.set_default_timeout(5000);p.goto('http://bench.invalid/admin/msgspage01')
 return c,p
def messenger(b,w,lag,deny):
 c,p=open_page(b,w);p.add_script_tag(content=fixture)
 p.evaluate("""([lag,deny])=>{newFixture(10,lag);if(deny){ const f=fetch;window.fetch=(u,o)=>String(u).endsWith('/setup')?new Promise(r=>setTimeout(()=>r(new Response('{"enabled":false}',{status:200})),lag)):f(u,o); }}""",[lag,deny])
 p.add_script_tag(content=helper+'\n'+get('src/messenger.js'))
 loading=p.locator('#msgr-conv-list .knsk-band').first
 if lag>140:
  assert loading.evaluate("e=>getComputedStyle(e).visibility")=='hidden'
  loading.wait_for(state='visible')
 if deny:
  p.get_by_text('Мессенджер доступен сотрудникам компании.').wait_for()
  assert p.locator('.knsk,.msgr-conv-item').count()==0
 else:
  chat=p.locator('.msgr-conv-item[data-id="31"]');chat.wait_for();assert not loading.count()
  chat.focus();p.keyboard.press('Enter')
  thread=p.locator('#msgr-thread .knsk-band').first
  if lag>140: thread.wait_for(state='visible')
  p.locator('.msgr-msg-row').first.wait_for()
  assert not thread.count()
  p.locator('#msgr-input').fill('Локальный черновик')
  p.locator('#msgr-chat-close').click()
  p.locator('#msgr-chat-window').wait_for(state='detached')
  chat.click()
  p.locator('.msgr-msg-row').first.wait_for()
  assert not thread.count()
 c.close()
def registry(b,w):
 c,p=open_page(b,w)
 p.locator('#mount').evaluate("e=>e.innerHTML='<div data-uid=\"fixture\"><table><tbody class=\"ant-table-tbody\"></tbody></table></div>'")
 s=get('src/registry-tabs.js'); code=s[s.index('let registryLoading;'):s.index('function postModelPaint()')]
 p.add_script_tag(content=helper+'''\nwindow.allowed=true;window.resource={loading:true};window.registryRuntime={current:()=>window.allowed};window.cmVisibleUid=()=>'fixture';window.colTable=()=>({resource:window.resource});\n'''+code)
 p.evaluate('syncRegistryTableLoading()')
 shape=p.locator('.cm-table-loading-shape .knsk-band').first
 assert shape.evaluate("e=>getComputedStyle(e).visibility")=='hidden'
 shape.wait_for(state='visible')
 p.locator('tbody').evaluate("e=>e.innerHTML='<tr data-row-key=\"1\"><td>Строка</td></tr>'")
 p.evaluate('syncRegistryTableLoading()');assert not shape.count()
 p.locator('tbody').evaluate("e=>e.innerHTML=''")
 p.evaluate('window.allowed=false;syncRegistryTableLoading()');assert not shape.count()
 c.close()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'), args=['--no-sandbox'])
 for w in (390,1200):
  registry(b,w)
  for lag,deny in ((430,False),(15,False),(430,True)): messenger(b,w,lag,deny)
 b.close()
print('Registry + Messenger loading smoke: 8 scenarios pass')
