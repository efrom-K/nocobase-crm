"""Offline baseline comparison for viewport updates around an animated Android keyboard."""
import json
import os
from pathlib import Path
import statistics
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
# Use the same synthetic transport as the UI regression; don't run its driver.
fixture = (root/'benchmarks/mobile_message_actions.py').read_text().split('FIXTURE = r"""',1)[1].split('"""',1)[0]
fixture_url = 'https://crm.invalid/admin/msgspage01'
drive = r"""
async () => {
  const thread = document.querySelector('#msgr-thread'), input = document.querySelector('#msgr-input');
  const vv = visualViewport, root = document.documentElement;
  let layoutReads = 0, propWrites = 0, proposedHeight = height;
  const getter = Object.getOwnPropertyDescriptor(Element.prototype,'scrollHeight').get;
  Object.defineProperty(thread,'scrollHeight',{ get() { ++layoutReads; return getter.call(this); } });
  const put = root.style.setProperty.bind(root.style);
  root.style.setProperty = (key,value)=>{
    if (key==='--crm-vvh' || key==='--crm-vvt') ++propWrites;
    put(key,value);
  };
  Object.defineProperty(vv,'height',{ get:()=>proposedHeight });
  input.focus({preventScroll:true});
  thread.scrollTop=180;
  await new Promise(resolve=>setTimeout(resolve,70));
  layoutReads=0; propWrites=0;
  let samples=[], previous, long=[];
  const observer=new PerformanceObserver(entries=>entries.getEntries().forEach(x=>long.push(x.duration)));
  observer.observe({type:'longtask'});
  for (let frame=0; frame<25; frame++) {
    await new Promise(resolve=>requestAnimationFrame(t=>{
      if(previous!=null) samples.push(t-previous);
      previous=t;
      const progress = (frame > 12 ? 24-frame : frame)/12;
      proposedHeight = 750 - 275*progress;
      vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll'));
      vv.dispatchEvent(new Event('resize')); vv.dispatchEvent(new Event('scroll'));
      resolve();
    }));
  }
  await new Promise(resolve=>setTimeout(resolve,115));
  observer.disconnect();
  return {samples,long,layoutReads,propWrites,scrollTop:thread.scrollTop};
}
"""
def source(ref, path):
    return subprocess.check_output(['git','show',f'{ref}:{path}'],cwd=root,text=True) if ref else (root/path).read_text()
def execute(browser,ref):
    c=browser.new_context(is_mobile=True,has_touch=True,viewport={'width':390,'height':750})
    c.route('**/*',lambda r:r.fulfill(body='<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><main id="mount"></main>',content_type='text/html') if r.request.url==fixture_url else r.abort())
    p=c.new_page(); p.goto(fixture_url); p.evaluate(fixture)
    c.new_cdp_session(p).send('Emulation.setCPUThrottlingRate',{'rate':6})
    script=source(ref,'src/messenger.js')
    for f in ('src/_crm-mobile.js','src/_crm-calls.js'):
        script=script.replace('// @include '+f,source(ref,f))
    p.add_script_tag(content=script)
    p.locator('.msgr-conv-item[data-id="1"]').click()
    p.locator('.msgr-msg-row').first.wait_for()
    p.locator('.msgr-history-more').click()
    p.wait_for_function("document.querySelectorAll('.msgr-msg-row').length===96")
    p.wait_for_timeout(200)
    result=p.evaluate(drive.replace('proposedHeight = height', 'proposedHeight = vv.height'))
    c.close()
    return result
def report(rows):
    frames=sorted(x for row in rows for x in row['samples'])
    return {'jank_over_33_5ms':sum(x>33.5 for x in frames),
            'long_tasks_gt50ms':sum(len(row['long']) for row in rows),
            'p50_ms':round(statistics.median(frames),2),'p95_ms':round(frames[int(.95*len(frames))-1],2),
            **{name:statistics.median(row[name] for row in rows) for name in ('layoutReads','propWrites','scrollTop')}}
with sync_playwright() as pw:
    chrome=Path(os.environ.get('CHROMIUM_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'))
    b=pw.chromium.launch(headless=True,executable_path=str(chrome) if chrome.exists() else None)
    rev='5a84c4b'
    samples={rev:[],None:[]}
    for i in range(5):
        for ref in ((rev,None) if i%2==0 else (None,rev)):
            samples[ref].append(execute(b,ref))
    print(json.dumps({rev:report(samples[rev]),'candidate':report(samples[None])}),flush=True)
    assert all(abs(result['scrollTop']-180)<30 for result in samples[None])
    assert report(samples[None])['propWrites'] < report(samples[rev])['propWrites']
    b.close()
