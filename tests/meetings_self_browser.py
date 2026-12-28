"""Actual CRM meetings block + service + disposable SQLite. Only the identity/directory is synthetic."""
import json
import base64
import re
import os
import subprocess
from datetime import date, timedelta
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from card_conversations_browser import ROOT, SHELL, source

BACKEND = r"""
const {createMeetings}=require('./requests-service/meetings');
class ApiError extends Error { constructor(status,msg){super(msg);this.status=status;} }
const directory=[{id:1,nickname:'Тест Один'},{id:2,nickname:'Тест Два'},{id:3,nickname:'Тест Три'}];
const user={id:2,name:directory[1].nickname,isDirector:true};
const s=createMeetings({file:':memory:',ApiError,q:JSON.stringify,nb:async()=>{},
  list:async(_,p)=>p.includes('filter=')?directory.filter(x=>JSON.parse(p.split('filter=')[1]).id.$in.includes(x.id)):directory});
(async()=>{for await(const line of require('readline').createInterface({input:process.stdin})){
  const {url,body}=JSON.parse(line);
  try {const path=new URL(url,'https://fixture.invalid').pathname;const m=path.match(/\/meetings\/(\d+)\/files\/(\d+)$/);const data=m?{...s.download(user,m[1],m[2]),content:Buffer.from(s.download(user,m[1],m[2]).content).toString('base64')}:body?await s.action(user,path.endsWith('/comment-with-file')?{...body,action:'commentWithFile'}:body):await s.read(user,new URL(url,'https://fixture.invalid').searchParams);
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
        path=urlparse(request.request.url).path
        if path=='/rqsvc/meetings' or path=='/rqsvc/meetings/comment-with-file':
            reply=backend(request.request.url,request.request.post_data_json)
            return request.fulfill(status=reply['status'],json=reply['data'])
        if re.fullmatch(r'/rqsvc/meetings/\d+/files/\d+',path):
            reply=backend(request.request.url);return request.fulfill(status=reply['status'],body=base64.b64decode(reply['data']['content']))
        return request.fulfill(content_type='text/html',body='<main></main>')
    page.route('**/*',route)
    day=str(date.today()+timedelta(days=2))
    seed=backend('',dict(action='create',protocolOwner=1,title='Старая встреча',day=day,start='11:00',end='12:00',people=[1]))
    assert seed['status']==200,seed
    native_fetch = """
      const fallback=window.fetch;
      window.Option=undefined; // NocoBase evaluator may not expose the global constructor.
      window.fetch=(url,options)=>String(url).includes('/rqsvc/meetings')?realFetch(url,options):fallback(url,options);
    """
    def open_page(query=''):
        page.goto('https://crm-fixture.test/admin/meetpage01'+query)
        page.add_script_tag(content="(async (mode)=>{const realFetch=window.fetch.bind(window);"+SHELL+native_fetch+source('meetings')+"})('writer');")
    open_page()
    page.locator('[data-create]').click()
    form=page.locator('form[data-form=create]')
    form.locator('[name=title]').fill('Новая встреча')
    form.locator('[name=day]').fill(str(date.today()-timedelta(days=1)))
    expect(page.locator('[data-modal-error]')).to_have_text('Выберите время в будущем')
    form.locator('[name=day]').fill(day)
    expect(page.locator('[data-modal-error]')).to_be_hidden()
    form.locator('[data-meeting-person]').fill('Тест Два')
    form.locator('[role=option][data-key=u2]').click()
    form.locator('[data-add-person]').click()
    owner=form.locator('[name=protocolOwner]')
    owner.click()
    expect(form.locator('[data-meeting-person]').locator('xpath=..').locator('[role=listbox]')).to_be_hidden()
    owner.select_option('2')
    expect(owner).to_have_value('2')
    form.get_by_text('Назначить',exact=True).click()
    expect(page.locator('.mt-people li')).to_contain_text(['Тест Два'])
    expect(page.locator('[data-join-self]')).to_have_count(0)
    expect(page.locator('form[data-form=protocolOwner] select')).to_have_value('2')
    chat=page.locator('.crm-card-chat'); composer=chat.locator('textarea')
    expect(composer).to_be_visible()
    assert composer.evaluate('(e)=>getComputedStyle(e).overflowY')=='hidden'
    composer.fill('line\n'*20)
    assert composer.evaluate('(e)=>getComputedStyle(e).overflowY')=='auto'
    composer.fill('');assert composer.evaluate('(e)=>getComputedStyle(e).overflowY')=='hidden'
    picker=chat.locator('input[type=file]');pdf=b'%PDF-1.6\nsynthetic file\n'
    picker.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':pdf})
    expect(chat.locator('[data-cc-selection]')).to_contain_text('test.pdf')
    chat.locator('[data-cc-remove]').click();expect(chat.locator('[data-cc-selection]')).to_be_hidden()
    expect(chat.locator('.cc-file')).to_have_count(0)
    picker.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':pdf})
    chat.locator('[data-cc-send]').click()
    file=chat.locator('[data-cc-thread] .cc-file');expect(file).to_contain_text('test.pdf')
    with page.expect_download() as downloaded: file.click()
    assert downloaded.value.suggested_filename=='test.pdf' and downloaded.value.path().read_bytes()==pdf
    own = page.locator('form[data-form=personalProtocol]')
    own.locator('[name=body]').fill('Мои итоги синтетической встречи')
    own.get_by_text('Сохранить личный протокол').click()
    expect(own.locator('[name=body]')).to_have_value('Мои итоги синтетической встречи')
    master = page.locator('form[data-form=protocol]')
    master.locator('[name=progress]').fill('Проверено')
    master.locator('[name=decisions]').fill('Принято')
    master.locator('[name=present][value="2"]').check()
    master.get_by_text('Отметить проведённым').click()
    expect(master.get_by_text('Обновить протокол')).to_be_visible()
    expect(page.locator('form[data-form=task]')).to_be_visible()
    open_page('?meeting='+str(seed['data']['id']))
    expect(page.locator('.mt-people li')).to_have_count(1)
    page.get_by_role('button',name='Добавить себя').click()
    expect(page.locator('.mt-people li')).to_have_count(2)
    expect(page.locator('[data-join-self]')).to_have_count(0)
    expect(page.locator('[data-response]')).to_have_count(0)
    assert backend('',dict(action='response',id=seed['data']['id'],response='yes'))['status']==200
    page.locator('[data-show-add-participant]').click()
    picker=page.locator('[data-add-participant-picker]')
    picker.fill('Тест Три')
    page.locator('[role=option][data-key=u3]').click()
    page.locator('[data-confirm-add-participant]').click()
    expect(page.locator('.mt-people li')).to_have_count(3)
    expect(page.locator('.mt-people li').filter(has_text='Тест Три')).to_have_text('Тест Три')
    page.reload()
    open_page('?meeting='+str(seed['data']['id']))
    expect(page.locator('.mt-people li')).to_have_count(3)
    expect(page.locator('.mt-people li').filter(has_text='Тест Два')).to_have_text('Тест Два')
    assert next(p for p in backend('?id='+str(seed['data']['id']))['data']['people'] if p['user_id']==2)['response']=='yes'
    page.locator('[data-show-reschedule]').click()
    move=page.locator('form[data-form=reschedule]')
    expect(move.locator('[name=day]')).to_have_value(day)
    expect(move.locator('[name=start]')).to_have_value('11:00')
    move.locator('[name=day]').fill(str(date.today()-timedelta(days=1)))
    expect(page.locator('[data-modal-error]')).to_have_text('Выберите время в будущем')
    move.locator('[name=day]').fill(day)
    move.locator('[name=end]').fill('14:00')
    move.locator('[name=start]').fill('13:00')
    expect(page.locator('[data-modal-error]')).to_be_hidden()
    move.get_by_text('Сохранить перенос').click()
    expect(page.locator('.mt-card-summary')).to_contain_text('13:00–14:00')
    expect(page.locator('.mt-people li')).to_have_count(3)
    assert backend('?id='+str(seed['data']['id']))['data']['meeting']['start']=='13:00'
    page.on('dialog',lambda dialog:dialog.accept())
    page.locator('[data-cancel=one]').click()
    expect(page.locator('.mt-card-meta')).to_contain_text('Отменено')
    page.locator('[data-close]').click()
    page.locator('[data-tab=archive]').click()
    # The seed is in the next month around month boundaries; navigate using the same month controls.
    if day[:7]!=str(date.today())[:7]:page.locator('[data-act=mnext]').click()
    expect(page.locator('[data-meeting="'+str(seed['data']['id'])+'"]').first).to_be_visible(timeout=5000)
    page.locator('[data-meeting="'+str(seed['data']['id'])+'"]').first.click()
    expect(page.locator('.mt-card-meta')).to_contain_text('Отменено')
    page.locator('[data-close]').click()
    page.locator('[data-tab=calendar]').click()
    expect(page.locator('[data-meeting="'+str(seed['data']['id'])+'"]')).to_have_count(0)
    assert not errors,errors
    page.close()

if __name__=='__main__':
    with subprocess.Popen(['node','-e',BACKEND],cwd=ROOT,text=True,stdin=subprocess.PIPE,stdout=subprocess.PIPE) as svc:
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),headless=True)
                run(browser,svc)
                browser.close()
            print('PASS: past→future validation, create with self, protocol responsibility, personal and master minutes, attendance, task form, self-join, response, add participant and reload')
        finally:
            svc.stdin.close()
