"""Registry RunJS browser benchmark with synthetic scoped native resource/transport adapters."""
import json
import os
from pathlib import Path
import re
import statistics
import subprocess
import sys
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
REV=sys.argv[1] if len(sys.argv)>1 else 'working'
def source(path):
    return (ROOT/path).read_text() if REV=='working' else subprocess.check_output(['git','show',f'{REV}:{path}'],cwd=ROOT,text=True)
registry=re.sub(r'^// @include (\S+)[ \t]*$',lambda m:source(m[1]) if m[1]=='src/_crm-screen-runtime.js' else '',source('src/registry-tabs.js'),flags=re.M)
search=source('src/global-search.js')
FIXTURE=r"""
const main=document.querySelector('#mount');
const ids=['ozazmpm4o4v','formtbl000001','ipb7gfluldk'];
const cols=['rental_contracts','forming_contracts','completed_contracts'];
window.fx={reads:[], resources:{}, size:8000, role:'manager', generation:0, paints:{}, reloads:{}};
const all=Object.fromEntries(cols.map((n,k)=>[n,Array.from({length:k ? 2000 : 8000},(_,i)=>({
 id:i+1,contract_number:'CTR-'+(i+1),tenant_name:i%11===0?'Filter Target':'Other Synthetic Tenant',
 object_name:i%5===0?'Object B':'Object A', object_kind:i%2?'Помещение':'Участок',
 closure_state:i%3===0?'pending':'archived', payload:String(i).padStart(8,'0').repeat(32)
}))]));
function match(row,filter) {
 if(!filter) return true;
 return Object.entries(filter).every(([k,v])=>{
   if(k==='$and')return v.every(s=>match(row,s));
   if(k==='$or')return v.some(s=>match(row,s));
   if(v&&typeof v==='object'){
     if(v.$in)return v.$in.includes(row[k]);
     if(v.$includes!==undefined)return String(row[k]??'').toLowerCase().includes(String(v.$includes).toLowerCase());
   }
   return row[k]===v;
 });
}
function scoped(rows,role){return role==='manager' ? rows.filter(r=>r.object_name==='Object A') : rows.filter(r=>r.object_name==='Object B');}
let handler;
const api={auth:{role:'manager'},
 request:async ({url})=>({data:{data:url==='user_table_settings:list'?[{id:1,table_uid:'registry:pageSize',config:{pageSize:50}}]:[]}}),
 axios:{interceptors:{response:{use(fn){handler=fn;return 1},eject(){handler=null}}}, request:transport}};
async function transport(cfg) {
 const p=cfg.params||{}, col=cfg.url.split(':')[0], reqRole=cfg.headers?.['X-Role'];
 const entry={col,page:p.page,limit:p.pageSize,supplement:!!cfg.__cmPinned,filter:p.filter,at:performance.now()};
 fx.reads.push(entry);
 await new Promise(r=>setTimeout(r,cfg.__cmPinned?120:95));
 let rows=scoped(all[col],reqRole).filter(row=>match(row,p.filter));
 const sort=Array.isArray(p.sort)&&p.sort[0];
 rows.sort(sort==='tenant_name'?(a,b)=>a.tenant_name.localeCompare(b.tenant_name)||b.id-a.id:(a,b)=>b.id-a.id);
 const count=rows.length, page=p.page||1, limit=p.pageSize||20;
 const data=rows.slice((page-1)*limit,page*limit);
 entry.bytes=new TextEncoder().encode(JSON.stringify({data,meta:{count,page,pageSize:limit}})).length;
 const resp={config:cfg,data:{data,meta:{count,page,pageSize:limit}}};
 return handler&&!cfg.__cmPinned?await handler(resp):resp;
}
function draw(uid,resp) {
 const tb=document.querySelector('[data-uid="'+uid+'"] tbody');
 tb.innerHTML=resp.data.map(r=>'<tr data-row-key="'+r.id+'"><td>'+r.contract_number+'</td><td>'+r.tenant_name+'</td><td>'+r.object_name+'</td></tr>').join('');
 tb.dataset.page=String(resp.meta.page);tb.dataset.count=String(resp.meta.count);tb.dataset.size=String(resp.meta.pageSize);
 fx.paints[uid]=(fx.paints[uid]||0)+1;
}
function installModels() {
 for(let i=0;i<ids.length;i++){
  const id=ids[i], col=cols[i], groups={}, events=new Set();let page=1, size=20, result=undefined, serial=0;
  const resource={loading:false, addFilterGroup(n,value){groups[n]=value;},removeFilterGroup(n){delete groups[n];},
   setPage(n){page=n;},setPageSize(n){size=n;},getPageSize(){return size;},getMeta(key){return key==='count'?result:undefined;},
   on(e,fn){if(e==='refresh')events.add(fn);},off(e,fn){events.delete(fn);},
   async refresh() {
    this.loading=true; const mine=++serial;
    const cfg={method:'get',url:col+':list',headers:{Authorization:'Bearer '+localStorage.getItem('NOCOBASE_TOKEN'),'X-Role':api.auth.role},
      params:{page,pageSize:size,sort:fx.sort||['-id'],filter:{$and:Object.values(groups)}}};
    const reply=await transport(cfg);
    if(mine===serial){result=reply.data.meta.count;draw(id,reply.data);events.forEach(fn=>fn());this.loading=false;}
   }};
  fx.resources[id]={resource};
 }
}
installModels();
const engine={context:{api},getModel(uid){return fx.resources[uid]}};
for(const entry of Object.values(fx.resources))entry.subModels={columns:[{props:{dataIndex:'test'},sortIndex:0,setHidden(){}}]};
window.ctx={element:main,api,model:{flowEngine:engine},render(s){main.innerHTML=s}};
window.searchCtx={element:document.querySelector('#search'),api,model:{flowEngine:engine},render(s){this.element.innerHTML=s}};
window.crmCanRequest=async()=>true;
window.fetch=async (u,o)=>{
 await new Promise(r=>setTimeout(r,25));
 let data={data:[]};
 if(String(u).includes('auth:check'))data={data:{id:12345}};
 if(String(u).includes('myInAppMessages:list'))data={data:{messages:[
  {title:'Pinned synthetic',options:{url:'?open=active:7999'}},
  {title:'Pinned synthetic',options:{url:'?open=active:7998'}}
 ]}};
 if(String(u).includes('completed_contracts:list')&&String(u).includes('pageSize=1'))data.meta={count:533};
 return new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
};
localStorage.setItem('NOCOBASE_TOKEN','synthetic-registry-fixture');
localStorage.setItem('cm-pagesize-12345','50');
window.expectedCount=function(col,role,filter){return scoped(all[col],role).filter(row=>match(row,filter)).length;};
window.reloadNative=function(){return Promise.all(Object.values(fx.resources).map(v=>v.resource.refresh()));};
document.querySelector('#page2').addEventListener('click',function(){
 const res=fx.resources.ozazmpm4o4v.resource;
 res.setPage(2); res.refresh();
});
"""
TABLES=''.join(f'<div class="ant-card"><div data-uid="{uid}"><table><thead class="ant-table-thead"><tr><th>Номер договора</th><th>Арендатор</th><th>Объект</th></tr></thead><tbody class="ant-table-tbody"></tbody></table></div></div>' for uid in ['ozazmpm4o4v','formtbl000001','ipb7gfluldk'])
HTML='<!doctype html><main id="mount"></main><section id="search"></section><button id="page2">Page 2</button>'+TABLES
def exercise(browser):
    context=browser.new_context()
    errors=[]
    context.route('**/*',lambda route:route.fulfill(body=HTML,content_type='text/html') if route.request.url=='http://bench.invalid/admin/b5znz7yxpy3' else route.abort())
    p=context.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto('http://bench.invalid/admin/b5znz7yxpy3')
    p.add_script_tag(content=FIXTURE)
    p.add_script_tag(content='performance.mark("cold");\n'+registry)
    p.add_script_tag(content='(function(ctx){'+search+'})(searchCtx);\nreloadNative();')
    real='[data-uid=ozazmpm4o4v] tbody'
    metric=lambda m:round(p.evaluate('m=>performance.now()-performance.getEntriesByName(m).at(-1).startTime',m),1)
    p.wait_for_selector(real+' tr')
    stats={'first_useful_ms':metric('cold')}
    p.wait_for_function("document.querySelector('[data-uid=ozazmpm4o4v] tbody').dataset.size==='50'")
    stats['saved_size_usable_ms']=metric('cold')
    p.wait_for_timeout(225)
    p.wait_for_function("document.querySelector('[data-uid=ozazmpm4o4v] tbody > tr').dataset.rowKey==='7999'")
    stats['cold_native_reads']=p.evaluate("fx.reads.filter(r=>!r.supplement).length")
    stats['cold_pin_reads']=p.evaluate("fx.reads.filter(r=>r.supplement).length")
    stats['cold_hidden_reads']=p.evaluate("fx.reads.filter(r=>!r.supplement&&r.col!=='rental_contracts').length")
    expected=p.evaluate("expectedCount('rental_contracts','manager',{})")
    assert int(p.locator(real).get_attribute('data-count'))==expected
    p.evaluate('performance.mark("search")')
    p.locator('#global-search-input').fill('Filter Target')
    p.wait_for_function("Number(document.querySelector('[data-uid=ozazmpm4o4v] tbody').dataset.count)<"+str(expected))
    stats['search_results_ms']=metric('search')
    # Search hits plus existing unread pins. Scope must always exclude Object B.
    assert p.locator(real+" tr:has-text('Object B')").count()==0
    assert p.locator(real+" tr:has-text('Filter Target')").count()>0
    assert p.evaluate("fx.reads.at(-1).filter") is not None
    p.evaluate('performance.mark("paging")')
    p.get_by_role('button',name='Page 2').click()
    p.wait_for_function("document.querySelector('[data-uid=ozazmpm4o4v] tbody').dataset.page==='2'")
    stats['page2_ms']=metric('paging')
    assert p.locator(real+' tr[data-row-key="7999"]').count()==0
    p.locator('[data-table="cm-closing-tab"]').focus();p.keyboard.press('Enter')
    p.wait_for_function("fx.reads.some(r=>r.col==='completed_contracts'&&r.filter.$and.some(v=>v.closure_state==='pending'))")
    p.wait_for_function("Number(document.querySelector('[data-uid=ipb7gfluldk] tbody').dataset.count)===expectedCount('completed_contracts','manager',{closure_state:'pending'})")
    p.evaluate('performance.mark("warm")')
    p.locator('[data-table="ozazmpm4o4v"]').focus();p.keyboard.press('Space')
    assert p.locator(real+' tr').first.is_visible()
    stats['warm_tab_usable_ms']=metric('warm')
    if REV=='working':
        p.evaluate("""() => {
          ctx.api.auth.role='another-role'; dispatchEvent(new Event('storage'));
          const res=fx.resources.ozazmpm4o4v.resource;
          res.removeFilterGroup('search');res.setPage(1);res.refresh();
        }""")
        p.wait_for_function("""() => {
          const tbl=document.querySelector('[data-uid="ozazmpm4o4v"] tbody');
          return tbl.querySelector('tr')?.textContent.includes('Object B')
            && Number(tbl.dataset.count)===expectedCount('rental_contracts','another-role',{});
        }""")
        assert p.locator(real+" tr:has-text('Object A')").count()==0
    # Fresh native model instances on the same address/context: no fixture cache of rows.
    p.reload()
    p.add_script_tag(content=FIXTURE)
    p.add_script_tag(content='performance.mark("revisit");\n'+registry)
    p.add_script_tag(content='(function(ctx){'+search+'})(searchCtx);\nreloadNative();')
    p.wait_for_selector(real+' tr')
    stats['warm_route_first_useful_ms']=metric('revisit')
    if errors: raise RuntimeError(errors)
    context.close()
    return stats
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_BIN','/tmp/chromium'),args=['--no-sandbox'])
    results=[exercise(browser) for _ in range(3)]
    print(json.dumps({'rev':REV,'synthetic_contracts':12000,**{k:statistics.median(r[k] for r in results) for k in results[0]}},sort_keys=True))
    browser.close()
