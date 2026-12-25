"""Synthetic AHO dashboard: unavailable settings must not imply a failed reader.
No external CRM endpoints, user data or credentials are used.
"""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def expand(file):
    return re.sub(r'^// @include (\S+)[ \t]*$', lambda m: expand(m[1]),
                  (ROOT / file).read_text(), flags=re.M)


FIXTURE = r"""
(mode) => {
  const realDate = Date, instant = new Date('2026-12-25T12:00:00+03:00');
  window.Date = class extends realDate { constructor(...args) { super(...(args.length ? args : [instant.getTime()])); } static now() { return instant.getTime(); } };
  const role = mode === 'denied' ? 'company_director' : 'aho';
  const root = document.querySelector('main');
  const rows = {
    crm_employees: [{id:1,full_name:'Synthetic Employee',position:'Fixture',work_schedule:'09:00-18:00',employment_type:'staff'}],
    crm_skud_cards: [{id:1,card:'fixture-card',employee_id:1,skud_name:'Synthetic Employee'}],
    crm_skud_events: [{day:'2026-12-25',time:'09:00',card:'fixture-card',kind:'card'}]
  };
  window.fixture = {calls:[]};
  localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');
  window.fetch = async()=>new Response(JSON.stringify({data:{id:5,roles:[{name:role}]}}),{headers:{'Content-Type':'application/json'}});
  window.ctx = {
    element:root, render:html=>root.innerHTML=html,
    api:{auth:{role},resource:()=>({list:async()=>({data:[]})}),request:async({url,params})=>{
      fixture.calls.push(url);
      if(url==='roles:check') return {data:{data:mode==='denied'?{resources:['app_settings'],actions:{},strategy:{actions:['view']},actionAlias:{list:'view'}}:{allowAll:true}}};
      if(url==='crmAhoPoa:options') return {data:{data:{ready:true,canIssue:false,templates:[]}}};
      if(url==='app_settings:list') {
        if(mode==='denied') throw Error('unexpected forbidden request');
        if(mode==='error') throw Error('unavailable setting source');
        if(mode==='empty'||!params?.filter?.name?.$in) return {data:{data:[]}};
        return {data:{data:[{name:'skud_synced_at',value:mode==='stale'?'2026-12-25T10:00:00+03:00':'2026-12-25T11:55:00+03:00'},
                            {name:'skud_last_event',value:'2026-12-25T11:59:00+03:00'}]}};
      }
      return {data:{data:rows[url.split(':')[0]]||[]}};
    }}
  };
}
"""


def main():
    code = '(async()=>{' + expand('src/crm-aho.js') + '})()'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN', '/usr/bin/chromium'), args=['--no-sandbox'])
        for mode, label, alert in (('denied','метрика недоступна',False),('error','метрика недоступна',False),('empty','не загружались',True),('fresh','5 мин назад',False),('stale','25.12',True)):
            page = browser.new_page(viewport={'width':1280,'height':850}, timezone_id='Europe/Moscow')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><meta charset=utf-8><main></main>'))
            page.goto('http://aho-fixture.test/admin/dashpage01/tab/hometabaho1')
            page.evaluate(FIXTURE,mode)
            page.add_script_tag(content=code)
            tile = page.locator('button[data-tab=att]')
            tile.wait_for()
            assert label in tile.inner_text(), (mode,tile.inner_text())
            assert ('Нет связи с компьютером СКУД' in page.locator('#aho-attention').inner_text()) == alert, mode
            if mode == 'denied':
                assert not page.evaluate("fixture.calls.includes('app_settings:list')")
            tile.click()
            page.get_by_text('данные СКУД:',exact=False).first.wait_for()
            assert label in page.locator('[data-hr-body]').inner_text(), mode
            assert not errors, (mode, errors)
            page.close()
        browser.close()
    print('AHO SKUD availability: 5 synthetic browser cases passed')


if __name__ == '__main__':
    main()
