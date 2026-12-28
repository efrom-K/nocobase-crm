"""Actual CRM meetings block + service + disposable SQLite. Only the identity/directory is synthetic."""
import json
import os
import subprocess
from datetime import date, timedelta
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from card_conversations_browser import ROOT, SHELL, source

BACKEND = r"""
const {createMeetings}=require('./requests-service/meetings');
class ApiError extends Error { constructor(status,msg){super(msg);this.status=status;} }
const directory=[{id:1,nickname:'Тест Один'},{id:2,nickname:'Тест Два'}];
const user={id:2,name:directory[1].nickname,isDirector:true};
const s=createMeetings({file:':memory:',ApiError,q:JSON.stringify,nb:async()=>{},
  list:async(_,p)=>p.includes('filter=')?directory.filter(x=>JSON.parse(p.split('filter=')[1]).id.$in.includes(x.id)):directory});
(async()=>{for await(const line of require('readline').createInterface({input:process.stdin})){
  const {url,body}=JSON.parse(line);
  try {const data=body?await s.action(user,body):await s.read(user,new URL(url,'https://fixture.invalid').searchParams);
    console.log(JSON.stringify({status:200,data}));}
  catch(e){console.log(JSON.stringify({status:e.status||500,data:{error:e.message}}));}
}})();
"""

def run(browser, svc):
    def backend(path, body=None):
        svc.stdin.write(json.dumps({'url':path,'body': body})+'\n')
        svc.stdin.flush()
        return json.loads(svc.stdout.readline())

    page=browser.new_page(viewport={'width':1280,'height':900})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    def route(request):
        if urlparse(request.request.url).path=='/rqsvc/meetings':
            reply=backend(request.request.url,request.request.post_data_json)
            return request.fulfill(status=reply['status'],json=reply['data'])
        return request.fulfill(content_type='text/html',body='<main></main>')
    page.route('**/*',route)
    day=str(date.today()+timedelta(days=2))
    seed=backend('',dict(action='create',title='Старая встреча',day=day,start='11:00',end='12:00',people=[1]))
    assert seed['status']==200,seed
    native_fetch = """
      const fallback=window.fetch;
      window.fetch=(url,options)=>url.startsWith('/rqsvc/meetings')?realFetch(url,options):fallback(url,options);
    """
    def open_page(query=''):
        page.goto('https://crm-fixture.test/admin/meetpage01'+query)
        page.add_script_tag(content="(async (mode)=>{const realFetch=window.fetch.bind(window);"+SHELL+native_fetch+source('meetings')+"})('writer');")
    open_page()
    page.locator('[data-create]').click()
    form=page.locator('form[data-form=create]')
    form.locator('[name=title]').fill('Новая встреча')
    form.locator('[name=day]').fill(day)
    form.locator('[data-meeting-person]').fill('Тест Два')
    form.locator('[role=option][data-key=u2]').click()
    form.locator('[data-add-person]').click()
    form.get_by_text('Назначить',exact=True).click()
    expect(page.locator('.mt-people li')).to_contain_text(['Тест Два'])
    expect(page.locator('[data-join-self]')).to_have_count(0)
    open_page('?meeting='+str(seed['data']['id']))
    expect(page.locator('.mt-people li')).to_have_count(1)
    page.get_by_role('button',name='Добавить себя').click()
    expect(page.locator('.mt-people li')).to_have_count(2)
    expect(page.locator('[data-join-self]')).to_have_count(0)
    page.locator('[data-response=yes]').click()
    expect(page.locator('.mt-people li').filter(has_text='Тест Два')).to_contain_text('Приду')
    page.reload()
    open_page('?meeting='+str(seed['data']['id']))
    expect(page.locator('.mt-people li').filter(has_text='Тест Два')).to_contain_text('Приду')
    assert not errors,errors
    page.close()

if __name__=='__main__':
    with subprocess.Popen(['node','-e',BACKEND],cwd=ROOT,text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE) as svc:
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),headless=True)
                run(browser,svc)
                browser.close()
            print('PASS: create with self, existing meeting self-join, response and reload')
        finally:
            svc.stdin.close()
