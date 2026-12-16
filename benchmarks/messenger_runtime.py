""" Chromium exercises actual Messenger RunJS with no production environment or credentials. """
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
rev = sys.argv[1] if len(sys.argv)>1 else 'working'
candidate = rev not in ('5347481','1515d9c')
js = (root/'src/messenger.js').read_text() if rev=='working' else subprocess.check_output(
    ['git','show',rev+':src/messenger.js'],cwd=root,text=True)
fixture = r"""
const mount = document.querySelector('#mount');
window.ctx = {element:mount,api:{auth:{role:'employee'}},render(html){mount.innerHTML=html;}};
window.crmCallButtons=()=>''; window.__mlBadgeTimer=true;
window.STUB={requests:[], history:{}, revision:1, online:true, denied:false, threadFail:false, outstanding:0, peak:0};
localStorage.setItem('NOCOBASE_TOKEN','synthetic-messenger-identity');
window.newFixture = function(n,lag) {
 STUB.lag=lag;
 STUB.users=[{id:7,nickname:'Synthetic A'},{id:8,nickname:'Synthetic B'}];
 for (const id of [31,32]){
   STUB.history[id]=Array.from({length:n},(_,i)=>({id:id*10000+i,conversation_id:id,author_id:i%3===0?7:8,
     created_at:new Date(Date.UTC(2026,1,1,0,0,i)).toISOString(),
     message:'Synthetic unique '+i+' '+String(i).padStart(6,'0').repeat(45),
     author:{id:8,nickname:'Synthetic B'}})).reverse();
 }
};
window.fetch=async (url,options={})=>{
 const u=String(url), body=options.body ? JSON.parse(options.body) : {};
 const row={route:u.split('?')[0], limit:body.limit??null, thread:body.conversationId??null,
   cursor:!!body.threadCursor, at:performance.now(),bytes:0};
 STUB.requests.push(row);
 const threaded=row.route==='/rqsvc/messenger/read' && row.thread;
 if(threaded){STUB.outstanding++; STUB.peak=Math.max(STUB.peak,STUB.outstanding);}
 try{
  await new Promise((resolve,reject)=>{
    const t=setTimeout(resolve,STUB.lag);
    options.signal?.addEventListener('abort',()=>{clearTimeout(t);row.aborted=true;reject(Error('aborted'));},{once:true});
  });
  let result={}, status=200;
  if(u.includes('/api/auth:check')) result={data:{id:7,nickname:'Synthetic A',roles:[{name:'employee'}]}};
  if(u.endsWith('/setup')) result={enabled:true,folders:[],users:STUB.users};
  if(u.endsWith("/read") && !body.conversationId){
    const conversations=[31,32].map(id=>({id,name:'Synthetic '+id,is_group:true,membership:{user_id:7,conversation_id:id}}));
    const members=[31,32].flatMap(id=>STUB.users.map(user=>({conversation_id:id,user_id:user.id,user})));
    const messages=[STUB.history[31][0],STUB.history[32][0]];
    const key='summary-'+STUB.revision;
    result=body.summaryCursor===key ? {unchanged:true,summaryCursor:key} : {conversations,members,messages,summaryCursor:key};
  }
  if(threaded){
    if(STUB.denied){status=404;result={};}
    else if(STUB.threadFail){status=503;result={};}
    else {
      const cursor=(Number(body.conversationId).toString(16)+Number(body.limit||500).toString(16).padStart(3,'0')+STUB.revision.toString(16).padStart(8,'0')).padEnd(64,'0');
      const messages=STUB.history[body.conversationId].slice(0,body.limit||500);
      result=body.threadCursor===cursor ? {unchanged:true,threadCursor:cursor}
        : {messages,members:[{user_id:8}],threadCursor:cursor};
    }
  }
  const bytes=JSON.stringify(result); row.bytes=new TextEncoder().encode(bytes).length;
  return new Response(bytes,{status,headers:{'Content-Type':'application/json'}});
 } finally { if(threaded)STUB.outstanding--; }
};
"""
def execute(browser,n,lag,regression=False):
    context=browser.new_context()
    errors=[]
    # No URL except the synthetic page is routable.
    context.route('**/*',lambda route:route.fulfill(body="<!doctype html><main id='mount'></main>",content_type='text/html')
                  if route.request.url=='http://bench.invalid/admin/msgspage01' else route.abort())
    p=context.new_page()
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto('http://bench.invalid/admin/msgspage01')
    p.add_script_tag(content=fixture)
    p.evaluate('([n,lag])=>newFixture(n,lag)',[n,lag])
    p.add_script_tag(content='performance.mark("boot");\n'+js)
    p.wait_for_selector('.msgr-conv-item[data-id="31"]')
    elapsed=lambda name:round(p.evaluate('name=>performance.now()-performance.getEntriesByName(name).at(-1).startTime',name),1)
    info={'boot_ms':elapsed('boot'),'boot_calls':p.evaluate('STUB.requests.length')}
    p.evaluate('performance.mark("thread")')
    # Original UI uses click only; candidate must work using Enter.
    conv=p.locator('.msgr-conv-item[data-id="31"]')
    if candidate:
        conv.focus(); p.keyboard.press('Enter')
    else:
        conv.click()
    p.wait_for_selector('.msgr-msg-row')
    info['thread_ms']=elapsed('thread')
    info['first_rows']=p.locator('.msgr-msg-row').count()
    info['first_thread_bytes']=p.evaluate('STUB.requests.find(r=>r.thread===31&&r.route.endsWith("/read")).bytes')
    p.wait_for_timeout(lag*2+30)
    p.locator('#msgr-chat-close').click()
    p.wait_for_selector('#msgr-chat-window',state='detached')
    p.evaluate('performance.mark("return")')
    p.locator('.msgr-conv-item[data-id="31"]').click()
    p.wait_for_selector('.msgr-msg-row')
    info['return_ms']=elapsed('return')
    info['return_thread_bytes']=p.evaluate('STUB.requests.filter(r=>r.thread===31&&r.route.endsWith("/read")).at(-1).bytes')
    if regression and candidate:
        p.locator('#msgr-input').fill('Синтетический черновик')
        if n>48:
            assert p.locator('.msgr-history-more').count()==1
            p.locator('.msgr-history-more').click()
            p.wait_for_function("document.querySelectorAll('.msgr-msg-row').length===96")
            assert p.locator('#msgr-input').input_value()=='Синтетический черновик'
        p.evaluate("""() => {
          window.stableMsg = document.querySelectorAll('.msgr-msg-row')[2];
          STUB.history[31][0].message='Edited synthetic latest';
          STUB.revision++;
          document.dispatchEvent(new Event('visibilitychange'));
        }""")
        p.wait_for_selector('text=Edited synthetic latest')
        assert p.evaluate("window.stableMsg===document.querySelectorAll('.msgr-msg-row')[2]")
        assert p.locator('#msgr-input').input_value()=='Синтетический черновик'
        # First go hidden and prove no poll enters the network, then fail and retry.
        p.evaluate("""() => {
            window.__hiddenFlag=true;
            Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hiddenFlag});
            document.dispatchEvent(new Event('visibilitychange'));
        }""")
        p.wait_for_timeout(lag+60)
        start=p.evaluate('STUB.requests.filter(x=>x.thread).length')
        p.wait_for_timeout(3080)
        assert p.evaluate('STUB.requests.filter(x=>x.thread).length')==start
        p.evaluate("STUB.threadFail=true; __hiddenFlag=false; document.dispatchEvent(new Event('visibilitychange'))")
        p.wait_for_selector('text=Не удалось обновить переписку')
        assert p.locator('#msgr-input').input_value()=='Синтетический черновик'
        p.evaluate("STUB.threadFail=false")
        p.get_by_role('button',name='Повторить').click()
        p.wait_for_selector('text=Не удалось обновить переписку',state='detached')
        p.evaluate("STUB.denied=true; document.dispatchEvent(new Event('visibilitychange'))")
        p.wait_for_selector('text=Переписка недоступна')
        assert p.locator('.msgr-msg-row').count()==0
        assert p.locator('#msgr-input').is_disabled()
        assert p.evaluate('STUB.peak')==1
        p.evaluate("""() => {
          STUB.denied=false;
          window.__msgrOpenConversation(32);
          setTimeout(()=>window.__msgrOpenConversation(31),25);
        }""")
        p.wait_for_selector('.msgr-msg-row[data-message^="31"]')
        p.wait_for_timeout(lag+12)
        assert p.locator('.msgr-msg-row[data-message^="32"]').count()==0
        assert p.evaluate("STUB.requests.some(r=>r.thread===32&&r.aborted)")
        p.evaluate("ctx.api.auth.role='other-role'; dispatchEvent(new Event('storage'))")
        assert p.locator('.msgr-msg-row').count()==0
    if errors: raise RuntimeError(errors)
    context.close()
    return info

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'),args=['--no-sandbox'])
    for n,lag in [(8,70),(500,170)]:
        results=[execute(browser,n,lag,regression=(i==0 and n==500)) for i in range(3)]
        print(json.dumps({'rev':rev,'messages':n,'simulated_rtt_ms':lag,
              **{k:statistics.median(r[k] for r in results) for k in results[0]}},sort_keys=True),flush=True)
    browser.close()
