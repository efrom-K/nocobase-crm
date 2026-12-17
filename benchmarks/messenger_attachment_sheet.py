"""Offline picker UX and CPU-throttled chat opening on synthetic CRM fixtures."""
import base64, json, os, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
# Use the exact same fixture, with no external API or user records.
fixture = (ROOT/'benchmarks/mobile_message_actions.py').read_text().split('FIXTURE = r"""',1)[1].split('"""',1)[0]
BASELINE='1579362da608306a7fb68c21ffd331da359c1609'
URL='https://crm.invalid/admin/msgspage01'
def script(ref):
    def source(name):
        return subprocess.check_output(['git','show',f'{ref}:{name}'],cwd=ROOT,text=True) if ref else (ROOT/name).read_text()
    s=source('src/messenger.js')
    for f in ('src/_crm-mobile.js','src/_crm-calls.js'): s=s.replace('// @include '+f,source(f))
    return s
def setup(b, width, ref=None,ro=False):
    c=b.new_context(viewport={'width':width,'height':750},has_touch=width<800,is_mobile=width<800,
        reduced_motion='reduce' if width==320 else 'no-preference')
    c.route('**/*',lambda r:r.fulfill(body='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:15px system-ui,sans-serif}</style><main id="mount"></main>',content_type='text/html') if r.request.url==URL else r.abort())
    p=c.new_page(); p.set_default_timeout(5000); p.goto(URL); p.evaluate(fixture); p.evaluate('qa.readOnly='+str(ro).lower())
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate',{'rate':6})
    p.add_script_tag(content=script(ref))
    chat=p.locator('.msgr-conv-item[data-id="1"]'); chat.wait_for()
    return c,p,chat
def ux(b,w):
    c,p,chat=setup(b,w); chat.click()
    p.locator('.msgr-msg-row').first.wait_for()
    inp=p.locator('#msgr-input'); inp.fill('Пример'); trigger=p.locator('#msgr-attach-btn')
    thread=p.locator('#msgr-thread'); before=thread.evaluate('e=>{e.scrollTop=20;return e.scrollTop}')
    trigger.click()
    sheet=p.get_by_role('dialog',name='Вложение'); sheet.wait_for()
    assert sheet.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
    assert all(x.bounding_box()['height']>=44 for x in sheet.locator('[data-pick]').all())
    if w==320: assert sheet.evaluate("e=>getComputedStyle(e).animationName")=='none'
    assert p.evaluate('window.__knMessengerBack()')
    sheet.wait_for(state='hidden')
    assert abs(before-thread.evaluate('e=>e.scrollTop'))<4
    trigger.click(); p.keyboard.press('Escape'); sheet.wait_for(state='hidden')
    assert trigger.evaluate('e=>e===document.activeElement')
    png=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yYAAAAASUVORK5CYII=')
    for route,accept,capture in [('photos','image/*',False),('camera','image/*',True),('files','',False)]:
        trigger.click()
        with p.expect_file_chooser() as picker: sheet.locator(f'[data-pick={route}]').click()
        chooser=picker.value
        assert chooser.element.evaluate("e=>e.accept")==accept
        assert chooser.element.evaluate("e=>e.hasAttribute('capture')")==capture
        name=route+('.png' if accept else '.txt')
        chooser.set_files({'name':name,'mimeType':'image/png' if accept else 'text/plain','buffer':png if accept else b'local-fixture'})
        draft=p.locator('.msgr-attachment-draft'); assert name in draft.inner_text()
        assert draft.locator('img').count()==int(bool(accept))
        assert inp.input_value()=='Пример' and p.evaluate('qa.sends.length===0 && qa.uploads===0')
        trigger.click()
        if accept:
            assert sheet.locator('.msgr-sheet-selected img').is_visible()
            assert sheet.locator('.msgr-sheet-selected b').inner_text()==name
        with p.expect_file_chooser() as picker: sheet.locator('[data-pick=files]').click()
        picker.value.set_files([]); assert name in draft.inner_text()
    p.locator('#msgr-send-btn').click(); p.wait_for_function('qa.sends.length===1 && qa.uploads===1')
    assert p.locator('.msgr-attachment-draft').is_hidden()
    c.close()
def frames(b,ref):
    c,p,chat=setup(b,390,ref)
    result=p.evaluate("""async()=>{
      const rows=new Set, samples=[]; let last, start, firstFrame=null, parse=0, inserts=0;
      const desc=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');
      Object.defineProperty(Element.prototype,'innerHTML',{...desc,set(v){if(typeof v==='string' && v.startsWith('<div class="msgr-msg-row'))parse++;desc.set.call(this,v)}});
      for(const key of ['insertBefore','appendChild']){
        const original=Node.prototype[key];Node.prototype[key]=function(...args){
          if(this.id==='msgr-thread' && (args[0]?.nodeType===11 || args[0]?.classList?.contains('msgr-msg-row')))inserts++;
          return original.apply(this,args);
        }
      }
      document.addEventListener('animationstart',e=>{if(e.animationName==='msgrFadeIn') rows.add(e.target)});
      await new Promise(resolve=>requestAnimationFrame(t=>{start=last=t;document.querySelector('.msgr-conv-item[data-id="1"]').click();resolve()}));
      for(let i=0;i<27;i++) await new Promise(resolve=>requestAnimationFrame(t=>{samples.push(t-last);last=t;
        if(firstFrame===null && document.querySelectorAll('.msgr-msg-row').length===48)firstFrame=t-start;
        resolve()}));
      return {firstFrame,parse,inserts,animated:rows.size,rows:document.querySelectorAll('.msgr-msg-row').length,samples}
    }""")
    assert result['rows']==48
    c.close();return result
if __name__=='__main__':
    with sync_playwright() as pw:
        chrome=Path(os.environ.get('CHROMIUM_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
        b=pw.chromium.launch(headless=True,executable_path=str(chrome) if chrome.exists() else None)
        for width in [320,390,430,1120]:
            ux(b,width);print('PASS picker',width,flush=True)
        c,p,chat=setup(b,390,ro=True);chat.click();assert p.locator('#msgr-attach-btn').is_disabled(); c.close()
        values={'baseline':[],'candidate':[]}
        for i in range(5):
            for name in (['baseline','candidate'] if i%2==0 else ['candidate','baseline']):
                values[name].append(frames(b,BASELINE if name=='baseline' else None))
        for name,runs in values.items():
            sam=sorted(v for r in runs for v in r['samples'])
            print(name,json.dumps({'first_full_frame_ms':sorted(round(r['firstFrame'],1) for r in runs),'row_parse':runs[0]['parse'],'thread_inserts':runs[0]['inserts'],'row_animations':[r['animated'] for r in runs],'frames':len(sam),'p95_ms':round(sam[int(len(sam)*.95)-1],1),'over_33.5ms':sum(v>33.5 for v in sam)}),flush=True)
        assert all(r['animated']==0 for r in values['candidate'])
        b.close()
