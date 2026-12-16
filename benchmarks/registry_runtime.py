""" Chromium benchmark: actual embedded registry JS, native models/HTTP simulated.
Usage: python benchmarks/registry_runtime.py [revision|working]
"""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
REV = sys.argv[1] if len(sys.argv)>1 else 'working'
def source(path):
    return (ROOT/path).read_text() if REV=='working' else subprocess.check_output(['git','show',f'{REV}:{path}'],cwd=ROOT,text=True)
js = source('src/registry-tabs.js')
def include(m):
    path=m[1]
    return source(path) if path=='src/_crm-screen-runtime.js' else ''
js=re.sub(r'^// @include (\S+)\s*$',include,js,flags=re.M)
fixtures="""
window.__bench={q:0, paints:0, bytes:0, requests:{}, models:{}, changes:0};
const ids=['ozazmpm4o4v','formtbl000001','ipb7gfluldk'];
const root=document.querySelector('#fixture-root');
function tableRows() {
 return Array.from({length:80}, (_,i)=>'<tr data-row-key="'+(i+1)+'">'+ Array.from({length:10},(_,k)=>'<td>Синтетическое значение '+i+'-'+k+'</td>').join('')+'</tr>').join('');
}
function showTables(){
 if(document.querySelector('#tables'))return;
 const el=document.createElement('main'); el.id='tables';
 el.innerHTML=ids.map(uid=>'<div class="ant-card"><div data-uid="'+uid+'"><table><thead class="ant-table-thead"><tr><th>Номер договора</th><th>Сумма договора</th><th>Арендная плата в месяц</th></tr></thead><tbody class="ant-table-tbody">'+tableRows()+'</tbody></table></div></div>').join('');
 root.after(el);
}
showTables();
const query=Document.prototype.querySelectorAll;
Document.prototype.querySelectorAll=function(s){if(s.includes('data-row-key')||s.includes('ant-table-thead'))__bench.q++;return query.call(this,s)};
const metricObserver=new MutationObserver(records=>{__bench.changes+=records.length});
metricObserver.observe(document.body,{subtree:true,childList:true});
for(const id of ids) {
 const listeners=new Set();
 __bench.models[id]={subModels:{columns:[{props:{dataIndex:'test'},sortIndex:0,setHidden(){}}]},resource:{
 addFilterGroup(){},removeFilterGroup(){},setPage(){},refresh(){listeners.forEach(f=>f());},
 on(event,f){if(event==='refresh')listeners.add(f);},off(event,f){if(event==='refresh')listeners.delete(f);},
 setPageSize(){},getPageSize(){return 20;},getMeta(){return 80;}}};
}
const api={auth:{role:'crm_test'},async request(){return {data:{data:[]}}},axios:{async request(){return {data:{data:[{id:1}]}}},interceptors:{response:{use(fn){window.__bench.intercept=fn;return 1},eject(){window.__bench.intercept=null}}}},resource(){return {list:async()=>({data:{data:[]}})}}};
window.crmCanRequest=async()=>true;
window.ctx={element:root, api, model:{flowEngine:{context:{api},getModel(uid){return __bench.models[uid]}}},render(s){root.innerHTML=s}};
window.fetch=async (u,o)=>{
 const name=u.split('?')[0];__bench.requests[name]=(__bench.requests[name]||0)+1;
 const role=o?.headers?.['X-Role']||'crm_test';
 let res={data:[]};
 if(name==='/api/auth:check')res={data:{id:12345}};
 if(name==='/api/myInAppMessages:list')res={data:{messages:role==='crm_test'?[{title:'Synthetic only',options:{url:'?open=active:1'}}]:[]}};
 if(name==='/api/contract_price_periods:list')res={data:[{contract_type:'active',contract_ref_id:1,date_from:'2026-01-01',date_to:null}]};
 if(name==='/api/completed_contracts:list' && String(u).includes('pageSize=1'))res.meta={count:0};
 const data=JSON.stringify(res); __bench.bytes+=data.length; await new Promise(r=>setTimeout(r,25+window.__benchDelay));
 return new Response(data,{status:200,headers:{'Content-Type':'application/json'}});
};
window.__benchDelay=0;
localStorage.setItem('NOCOBASE_TOKEN','synthetic-fixture-token-not-a-credential');
"""
def snapshot(p):
    return p.evaluate("JSON.parse(JSON.stringify(__bench, (k,v) => k === 'models' || k === 'intercept' ? undefined : v))")
def run(browser):
    context=browser.new_context()
    metrics={}
    # Avoid real network, including redirects: one synthetic origin only.
    context.route("**/*",lambda route:route.fulfill(body="<!doctype html><body><div id='fixture-root'></div></body>",content_type="text/html")
            if route.request.url=="http://bench.invalid/admin/b5znz7yxpy3" else route.abort())
    p=context.new_page()
    errs=[]; p.on("pageerror",lambda e:errs.append(str(e)))
    p.goto("http://bench.invalid/admin/b5znz7yxpy3"); p.add_script_tag(content=fixtures)
    cdp=context.new_cdp_session(p); cdp.send('Performance.enable')
    p.add_script_tag(content=f'window.__perfRegistryBoot=()=>{{{js}\n}}; performance.mark("mount"); __perfRegistryBoot();')
    p.wait_for_selector('.cm-notif-row')
    metrics['cold_row_and_badge_ms']=round(p.evaluate('performance.now()-performance.getEntriesByName("mount")[0].startTime'),1)
    p.wait_for_timeout(300)
    first=snapshot(p); initial=cdp.send('Performance.getMetrics')
    p.wait_for_timeout(3600)
    idle=snapshot(p); after=cdp.send('Performance.getMetrics')
    def key(data,name): return next((v['value'] for v in data['metrics'] if v['name']==name),0)
    metrics['idle_table_queries_3_6s']=idle['q']-first['q']
    metrics['idle_script_ms_3_6s']=round(1000*(key(after,'ScriptDuration')-key(initial,'ScriptDuration')),2)
    metrics['cold_api_requests']=sum(first['requests'].values()); metrics['cold_bytes']=first['bytes']
    p.locator('[data-table="formtbl000001"]').focus(); t=p.evaluate('performance.now()'); p.keyboard.press('Enter')
    assert p.locator('[data-uid="formtbl000001"]').is_visible()
    metrics['warm_keyboard_to_visible_ms']=round(p.evaluate('(t)=>performance.now()-t',t),1)
    p.locator('[data-table="ozazmpm4o4v"]').focus(); p.keyboard.press('Space')
    assert p.locator('[data-uid="ozazmpm4o4v"]').is_visible()
    t=p.evaluate("""() => {let tb=document.querySelector('[data-uid="ozazmpm4o4v"] tbody');const start=performance.now();
    tb.innerHTML=tableRows();__bench.models.ozazmpm4o4v.resource.refresh();return start;}""")
    p.wait_for_selector('.cm-notif-row')
    metrics['replacement_to_enriched_ms']=round(p.evaluate('(t)=>performance.now()-t',t),1)
    if REV=='working':
        p.evaluate("""async () => {
          const intercept=__bench.intercept, auth={Authorization:'Bearer synthetic-fixture-token-not-a-credential','X-Role':'crm_test'};
          const invoke=params=>intercept({config:{url:'rental_contracts:list',method:'get',headers:auth,params},data:{data:[{id:24}]}});
          if ((await invoke({paginate:false,pageSize:20})).data.data.map(x=>x.id).join(',')!=='24') throw Error('unpaginated intercepted');
          if ((await invoke({page:1,pageSize:20})).data.data.map(x=>x.id).join(',')!=='1,24') throw Error('native table pin failed');
          const stale=params=>intercept({config:{url:'rental_contracts:list',method:'get',headers:{...auth,'X-Role':'was-admin'},params},data:{data:[{id:24}]}});
          if ((await stale({page:1,pageSize:20})).data.data.map(x=>x.id).join(',')!=='24') throw Error('stale role intercepted');
          __benchDelay=250;
          dispatchEvent(new Event('focus'));
        }""")
        p.wait_for_timeout(30)
        p.evaluate("ctx.api.auth.role='property_agency'; dispatchEvent(new Event('storage'))")
        assert p.locator('.cm-notif-row').count()==0
        p.wait_for_timeout(350)
        assert p.locator('.cm-notif-row').count()==0, 'old role was painted'
        metrics['role_change_discarded_old_result']=True
    # Route removed: registry work should not live across navigate-away.
    p.evaluate("document.querySelector('#tables').remove(); document.querySelector('#fixture-root').remove();window.dispatchEvent(new PopStateEvent('popstate'));")
    p.wait_for_timeout(250)
    gone=snapshot(p); p.wait_for_timeout(4500); off=snapshot(p)
    metrics['off_route_table_queries_4_5s']=off['q']-gone['q']
    metrics['off_route_api_requests_4_5s']=sum(off['requests'].values())-sum(gone['requests'].values())
    if errs: raise RuntimeError(errs)
    context.close()
    return metrics
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
    print(json.dumps({'revision':REV,**run(browser)},sort_keys=True))
    browser.close()
