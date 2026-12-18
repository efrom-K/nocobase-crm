"""Public RunJS snippets/actual Messenger UI, Chromium, loopback-free fixture only."""
import ast,json,os,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def src(file,revision):
 return (ROOT/file).read_text() if revision=='working' else subprocess.check_output(['git','show',revision+':'+file],cwd=ROOT,text=True)
tree=ast.parse((ROOT/'benchmarks/messenger_runtime.py').read_text())
fixture=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='fixture' for t in n.targets))
def new_page(browser,width):
 ctx=browser.new_context(viewport={'width':width,'height':865})
 ctx.route('**/*',lambda r:r.fulfill(body='<meta charset=utf-8><main id="mount"></main>',content_type='text/html') if r.request.url=='http://bench.invalid/' else r.abort())
 page=ctx.new_page();page.goto('http://bench.invalid/');return ctx,page
def registry(browser,rev):
 s=src('src/registry-tabs.js',rev)
 mark=re.search(r"ctx.render\('(.*?)'\);",s).group(1)
 css=re.search(r'nst.textContent = `(.*?)`;',s,re.S).group(1)+re.search(r'lst.textContent = `(.*?)`;',s,re.S).group(1)
 paint=s[s.index('function paintNotifRows()'):s.index('function refreshNotifRows()')]
 ctx,p=new_page(browser,390);p.add_style_tag(content='*,*:before,*:after{box-sizing:border-box}'+css)
 p.locator('#mount').evaluate('(m,h)=>m.innerHTML=h',mark)
 p.evaluate('''() => {window.TABLES=['ozazmpm4o4v','formtbl000001','ipb7gfluldk'];window.cmVisibleUid=()=>null;window.crmCanRequest=async()=>true;window.fetch=async()=>({ok:true,json:async()=>({meta:{count:530}})});window.colAuthHeaders=()=>({});}''')
 p.add_script_tag(content=paint)
 result={}
 for w in [320,360,375,390,412,480,640,1024,1440]:
  p.set_viewport_size({'width':w,'height':865})
  p.locator('#mount').evaluate('(m,h)=>m.innerHTML=h',mark)
  tabs=p.locator('.registry-local-tab')
  tabs.nth(1).focus()
  def rects(): return tabs.evaluate_all('(a)=>a.map(e=>{let b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width)]})')
  before=rects();tool_y=p.locator('#cm-cols-btn').bounding_box()['y']
  p.evaluate("""async()=>{window.__cmNotifRows={'ozazmpm4o4v':{'1':[]},'formtbl000001':{'2':[]},'ipb7gfluldk':{'3':[]}};paintNotifRows();await refreshClosingCount(null,()=>true)}""")
  after=rects();after_tool=p.locator('#cm-cols-btn').bounding_box()['y']
  assert p.evaluate("document.activeElement.dataset.table")== 'formtbl000001'
  assert '530' in tabs.nth(2).inner_text()
  assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
  result[w]=[max(abs(x[0]-y[0]) for x,y in zip(before,after)),round(after_tool-tool_y)]
 ctx.close();return result
def messenger(browser,rev,w,scrolled=False):
 ctx,p=new_page(browser,w)
 p.emulate_media(reduced_motion='reduce')
 p.add_script_tag(content=fixture)
 p.evaluate("""(up)=>{newFixture(8,15);
 const base=fetch;window.fetch=async(url,o)=>{if(String(url).includes('synthetic-image')){await new Promise(r=>setTimeout(r,350));return new Response('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1200"/>',{headers:{'Content-Type':'image/svg+xml'}})}return base(url,o)};
 const img=STUB.history[31][up ? 6 : 1];img.attachment={id:99,url:'/synthetic-image',mimetype:'image/png',title:'Fixture image'};img.attachment_id=99;
 }""",scrolled)
 p.add_script_tag(content=(ROOT/'src/_crm-loading-shapes.js').read_text()+'\n'+src('src/messenger.js',rev))
 p.locator('.msgr-conv-item[data-id="31"]').click()
 img=p.locator('img.msgr-att-image')
 img.wait_for()
 if scrolled: p.locator('#msgr-thread').evaluate('(e)=>e.scrollTop=0')
 before=img.bounding_box()
 row=img.locator('xpath=ancestor::div[contains(@class,"msgr-msg-row")][1]')
 next_row=row.locator('xpath=following-sibling::div[contains(@class,"msgr-msg-row")][1]')
 next_before=next_row.bounding_box()['y']
 p.wait_for_function("document.querySelector('img.msgr-att-image')?.naturalWidth===1000")
 after=img.bounding_box()
 next_after=next_row.bounding_box()['y']
 p.locator('.msgr-image-button').click()
 p.wait_for_function("document.querySelector('dialog[open] img')?.naturalWidth===1000")
 p.locator('dialog[open] [data-close], dialog[open] button').first.click()
 assert p.locator('#msgr-input').is_visible()
 ctx.close()
 return [round(before['width']),round(before['height']),round(after['width']),round(after['height']),round(next_after-next_before)]
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'),args=['--no-sandbox'])
 for rev in ('7e0a73f','working'):
  reg=registry(b,rev)
  photos={f'{w}/{mode}':messenger(b,rev,w,mode=='history') for w in (390,1200) for mode in ('tail','history')}
  print(json.dumps({'rev':rev,'registry':reg,'messenger':photos},ensure_ascii=False),flush=True)
  if rev=='working':
   assert all(at==[0,0] for at in reg.values())
   assert all(x[:2]==x[2:4] and abs(x[4])<=1 for x in photos.values())
 b.close()
