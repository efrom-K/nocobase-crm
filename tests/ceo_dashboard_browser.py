"""Run CEO dashboard source + exact plan arithmetic against synthetic CRM in Chromium.

Usage: CHROMIUM_BIN=/usr/bin/chromium python tests/ceo_dashboard_browser.py --baseline-ref 7af111a
No external CRM, employee records, account, or live navigation.
"""
import argparse
import json
import os
from pathlib import Path
import statistics
import subprocess
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
FIXTURE=r"""
(mode) => {
  const role={role:'director'};
  const root=document.querySelector('#fixture-root');
  const today=new Date(), days=n=> {
    const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()+n);
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  };
  const employee={id:1,full_name:'Synthetic Employee',status:'active',employment_type:'staff',hired_on:days(-7),contract_until:days(23),birthday:days(9)};
  const exp={id:1,status:'approval',title:'Synthetic invoice',due_on:days(-1),amount:103.23};
  const contract={id:42,contract_number:'TEST-42',tenant_name:'Synthetic Tenant',object_name:'Fixture A',rent_amount:110,
    area_sqm:75,utility_amount:3.1,base_rent_amount:110,base_utility_amount:3.1,contract_status:'1_problem',date_signed:days(-75),date_act:days(-74)};
  const rows={
    rental_contracts:[contract],
    forming_contracts:[{id:2}],draft_contracts:[{id:3}],completed_contracts:[{id:4}],
    object_requests:[{id:4,title:'Synthetic urgent request',status:'new',due_date:days(-1),urgency:'emergency',responsible_id:1}],
    crm_tasks:[{id:2,title:'Synthetic task',status:'waiting',due_date:days(-2),executor_name:employee.full_name}],
    users:[{id:1,nickname:employee.full_name},...Array.from({length:99},(_,i)=>({id:i+2,nickname:'Synthetic user '+(i+2)}))],
    crm_employees:[employee],crm_vacations:[{id:2,employee_id:1,start_date:days(-1),end_date:days(2),kind:'Fixture'}],
    crm_safety:[{id:1,employee_id:1,next_on:days(-1),kind:'Fixture'}],crm_vacancies:[{id:2,status:'open',due_on:days(2)}],
    crm_candidates:[{id:1,stage:'interview',full_name:'Synthetic candidate',interview_on:days(3)}],
    crm_hr_events:[{id:4,event_date:days(2),title:'Synthetic HR event'}],crm_aho_expenses:[exp],
    crm_aho_subs:[{id:1,active:true,next_pay_on:days(2),title:'Synthetic invoice repeat',amount:3.22}],
    crm_aho_routines:[],crm_aho_poa:[],crm_aho_fire:[],crm_aho_mail:[],crm_aho_fines:[],
    crm_skud_cards:[{card:'fixture-card',employee_id:1}],crm_skud_events:[{card:'fixture-card'}],
    contract_price_periods:[{id:3,contract_type:'active',contract_ref_id:42,date_from:days(1),date_to:null,rent_on:true,rent_value:140,rent_basis:'fixed'}]
  };
  if(mode==='no-names') rows.object_requests[0].responsible_id=null;
  let slots=0;
  const waiting=[];
  function acquire() {
    if(mode!=='shared') return Promise.resolve();
    if(slots<3) { slots++; return Promise.resolve(); }
    return new Promise(resolve=>waiting.push(resolve));
  }
  function release() {
    if(mode!=='shared') return;
    if(waiting.length) waiting.shift()(); else slots--;
  }
  // Wide synthetic API rows expose actual field projection costs in this fixture.
  for(const key of ['crm_employees','crm_aho_expenses','crm_hr_events','crm_skud_cards']) {
    rows[key]=rows[key].map(r=>({...r,unused_payload:'X'.repeat(10000)}));
  }
  localStorage.setItem('NOCOBASE_TOKEN','synthetic');
  const conf={'new':{l:'Новая',c:'#333'},waiting:{l:'Ожидает',c:'#333'},done:{l:'Готово',c:'#333'}};
  window.cfg=()=>conf;
  window.crmSettingsGear=()=> '';
  window.fixture={calls:[],loaded:[],max:0,inflight:0,bytes:0,role};
  window.crmCanRequest=async key=> !(mode==='denied' && key==='crm_skud_events');
  window.ctx={element:root,render(markup){root.innerHTML=markup; performance.mark('fixture:feedback');},api:{auth:role,request:async({url,params})=>{
    const coll=url.split(':')[0], scope=role.role;
    fixture.calls.push({coll,scope,filter:params?.filter,at:performance.now()}); fixture.inflight++; fixture.max=Math.max(fixture.max,fixture.inflight);
    await acquire();
    const isCore=['rental_contracts','object_requests','crm_tasks'].includes(coll);
    await new Promise(resolve=>setTimeout(resolve,mode==='slow-core'&&isCore?650:coll==='crm_skud_events'?400:coll==='contract_price_periods'?300:40));
    release();
    fixture.inflight--;
    fixture.loaded.push({coll,scope});
    if (mode==='error' && coll==='contract_price_periods') throw Error('fixture lost price periods');
    let data=rows[coll] || [];
    if(coll==='users' && params?.filter?.id?.$in) data=data.filter(r=>params.filter.id.$in.includes(r.id));
    if(params?.fields) data=data.map(r=>Object.fromEntries(Object.entries(r).filter(([k])=>params.fields.includes(k))));
    fixture.bytes+=new TextEncoder().encode(JSON.stringify(data)).length;
    return {data:{data}};
  }}};
  const watcher=new MutationObserver(()=>{
    const hit=Array.from(root.querySelectorAll('.c-tile')).find(x=>x.querySelector('span')?.textContent==='Доход в месяц' && x.querySelector('b')?.textContent.includes('₽'));
    if(hit&&!fixture.coreReads) {
      performance.mark('fixture:core');
      fixture.coreReads=fixture.loaded.length;
    }
    const work=Array.from(root.querySelectorAll('.c-card')).filter(x=>['Заявки по объектам','Задачи'].includes(x.querySelector('.c-card-t')?.firstChild?.textContent?.trim()));
    if(hit&&work.length===2&&work.every(x=>x.querySelector('.c-tile b'))&&!fixture.fullCoreReads) {
      performance.mark('fixture:core-all');
      fixture.fullCoreReads=fixture.loaded.length;
      watcher.disconnect();
    }
  });
  watcher.observe(root,{childList:true,subtree:true});
}
"""

def page_for(browser,source,mode="full"):
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.route("**/*",lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main id="fixture-root"></main>'))
    page.goto("http://ceo-fixture.test/admin/dashpage01")
    page.evaluate(FIXTURE,mode)
    page.evaluate("performance.mark('fixture:start')")
    page.add_script_tag(content=(ROOT/'src/_crm-plan.js').read_text()+"\n"+source)
    return page,errors

def tile(page,title):
    return page.locator('.c-tile').filter(has=page.get_by_text(title,exact=True)).locator('b')

def done(page,count=23):
    page.wait_for_function("(count)=>fixture.loaded.length>=count",arg=count,timeout=5000)
    page.wait_for_timeout(30)

def test(browser,current,baseline):
    old=None
    if baseline:
        old,errors=page_for(browser,baseline)
        done(old)
        old_cards=old.locator('.c-grid .c-card').all_text_contents()
        old_alerts=old.locator('.c-alerts').all_text_contents()
        assert not errors,errors
    page,errors=page_for(browser,current)
    page.wait_for_function("fixture.coreReads >= 1",timeout=3000)
    assert '₽' in tile(page,'Доход в месяц').inner_text()
    assert tile(page,'План на следующий месяц').text_content()=='Загрузка…'
    assert tile(page,'Пришли сегодня').text_content()=='Загрузка…'
    assert page.get_by_text('Проверяем остальные источники…',exact=True).count()
    done(page)
    assert page.evaluate("fixture.calls.slice(0,3).map(x=>x.coll)") == ['rental_contracts','object_requests','crm_tasks']
    assert page.evaluate("fixture.calls.find(x=>x.coll==='users').filter.id.$in") == [1]
    assert page.get_by_role('button',name='Скачать PDF').is_enabled()
    if old:
        assert page.locator('.c-grid .c-card').all_text_contents()==old_cards, "final card values/design content changed"
        assert page.locator('.c-alerts').all_text_contents()==old_alerts, "final alert counts changed"
        old.close()
    assert not errors,errors
    page.close()

    page,errors=page_for(browser,current,'no-names')
    done(page,22)
    assert not page.evaluate("fixture.calls.some(x=>x.coll==='users')")
    assert 'Не назначен' in page.locator('.c-grid').inner_text()
    assert not errors,errors
    page.close()

    page,errors=page_for(browser,current,'slow-core')
    page.wait_for_function("fixture.calls.some(x=>x.coll==='contract_price_periods')",timeout=3000)
    assert page.evaluate("fixture.calls.find(x=>x.coll==='contract_price_periods').at-fixture.calls[0].at") < 600
    assert not page.evaluate("fixture.loaded.some(x=>x.coll==='rental_contracts')")
    done(page)
    assert not errors,errors
    page.close()

    page,errors=page_for(browser,current,'error')
    done(page)
    assert tile(page,'План на следующий месяц').text_content()=='Недоступно'
    assert '₽' in tile(page,'Доход в месяц').text_content()
    assert not errors,errors
    page.close()

    page,errors=page_for(browser,current,'denied')
    done(page,22)
    assert not page.evaluate("fixture.calls.some(x=>x.coll==='crm_skud_events')")
    assert tile(page,'Пришли сегодня').text_content()=='Недоступно'
    assert not errors,errors
    page.close()

    page,errors=page_for(browser,current)
    page.wait_for_function("fixture.coreReads >= 1",timeout=3000)
    page.evaluate("fixture.role.role='other'; localStorage.setItem('NOCOBASE_TOKEN','different'); window.dispatchEvent(new Event('focus'))")
    page.get_by_text('Права изменились.',exact=False).wait_for(timeout=3000)
    page.wait_for_timeout(430)
    assert not page.locator('.c-tile').count()
    assert not errors,errors
    page.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline-ref")
    args=parser.parse_args()
    current=(ROOT/'src/ceo-dashboard.js').read_text()
    baseline=subprocess.check_output(['git','show',args.baseline_ref+':src/ceo-dashboard.js'],cwd=ROOT,text=True) if args.baseline_ref else None
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
        test(browser,current,baseline)
        results={}
        for label,source in [('baseline',baseline),('candidate',current)]:
            if source is None:continue
            samples=[]
            for _ in range(3):
                page,errors=page_for(browser,source,'shared')
                done(page)
                samples.append(page.evaluate("""()=> {
                    const t=(k)=>performance.getEntriesByName('fixture:'+k)[0].startTime;
                    return {feedback_ms:+(t('feedback')-t('start')).toFixed(1),monthly_revenue_usable_ms:+(t('core')-t('start')).toFixed(1),
                      core_cards_usable_ms:+(t('core-all')-t('start')).toFixed(1),reads_before_usable:fixture.coreReads,
                      reads_before_core_cards:fixture.fullCoreReads,max_inflight:fixture.max,total_json_bytes:fixture.bytes};
                }"""))
                assert not errors,errors
                page.close()
            results[label]={k:statistics.median(s[k] for s in samples) for k in samples[0]}
        print(json.dumps({'tests':'passed','synthetic_chromium_medians':results}))
        browser.close()

if __name__=='__main__':
    main()
