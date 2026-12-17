"""Synthetic Chromium tests at the card deep links. No production traffic or user records.
CHROMIUM_BIN=/path/to/chrome python3 tests/card_conversations_browser.py
"""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROUTES = {
    'tasks': 'tskpage01?open=task:5',
    'requests': 'j3a32zo1jzo?open=req:5',
    'meetings': 'meetpage01?meeting=5',
    'payments': 'payreqpage1?payments=5'
}
SHELL = r"""
localStorage.setItem('NOCOBASE_TOKEN','fixture-only');
const me = {id:2,nickname:'Тест Два',roles:[{name:mode==='manager'?'object_manager':'team'}]};
const other = {id:1,nickname:'Тест Один'};
const users = [me,other];
const date = new Date().toISOString();
const readOnly=mode==='reader', empty=mode==='empty';
const rec = {id:5, title:'Тестовая карточка', status:'new', urgency:'normal', author_id:1, executor_id:readOnly?1:2,
    createdAt:date, responsible_id:2, object_name:'Стенд', source:'portal', accept_mode:'tenant'};
const file = {id:7,name:'example.pdf',title:'example',extname:'.pdf',url:'/files/example.pdf',size:1024};
if(mode==='photo') Object.assign(file,{name:'example.png',extname:'.png',url:'/files/example.png'});
const events = empty ? [] : [
    {kind:'status',text:'Заявка закрыта',createdAt:date,author_id:1},
    {kind:'comment',text:'https://example.test/ <b>текст</b>',visibility:'public',createdAt:date,author_id:1,file},
    {kind:'comment',text:'Мой текст',createdAt:date,author_id:2}];
const mtData = {meeting:{...rec,status:'planned',day:date.slice(0,10),start:'11:00',end:'11:30',organizer:1,organizer_name:other.nickname},
    canWrite:!readOnly,canManage:false,people:[{user_id:2,name:me.nickname,response:'yes'}],
    entries:events.slice(1).map((row,i)=>({author:users[1-i].nickname,body:row.text,created:date,task_id:i?null:77}))};
const payment = {record:{...rec,status:2,readOnly,canDiscuss:mode!=='director',author:other.nickname,awaiting:[{id:2,name:me.nickname}],files:[file],
    history:events.map(row=>({kind:row.kind==='comment'?'message':'system',text:row.text,date,authorId:row.author_id,
        author:users.find(p=>p.id===row.author_id).nickname,fileId:row.file?.id}))},statuses:{2:'Проверка'},fileLabels:{}};
const fx = window.fx = {sent:[], fail:false, reads:[]};
const resource = key => ({list:async params=>{
    if (['request_events','crm_task_events'].includes(key)) {
      fx.reads.push(params);
      if (mode==='error') throw Error('Read failed');
      if (mode==='loading' && fx.reads.length===1) await new Promise(resolve=>{fx.resume=resolve;});
      return {data:{data:events}};
    }
    return {data:{data:['object_requests','crm_tasks'].includes(key)?[rec]:[]}};
}});
const ctx = {element:document.querySelector('main'),render:html=>{ctx.element.innerHTML=html;},
    api:{auth:{role:'team'},resource,request:async q=>({data:{data:q.url==='auth:check'?me:q.url==='users:list'?users:[]}})}};
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
window.fetch = async (path,options={})=>{
    if (path==='/api/auth:check') return json({data:me});
    if (path==='/rqsvc/acts') return json({acts:{5:readOnly?[]:['comment','reply']},me:{}});
    if (path==='/api/attachments:upload') return json({data:{id:7}});
    if (mode==='photo' && (path==='/rqsvc/payments/5/files/7' || path.endsWith('/files/example.png')))
        return new Response(Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/png'}});
    if (path==='/rqsvc/payments/5/files/7' || path.endsWith('/files/example.pdf')) return new Response('PDF');
    if (options.method==='POST') {
        const input = JSON.parse(options.body);
        fx.sent.push({path,input});
        if(fx.fail) return json({error:'Сбой при сохранении'},500);
        const text = input.body || input.text || input.comment || input.v;
        events.push({author_id:2,text,kind:'comment',createdAt:date});
        if(path==='/rqsvc/meetings') {mtData.entries.push({author:me.nickname,body:text,created:date});return json(mtData);}
        if(path==='/rqsvc/payments/5') payment.record.history.push({kind:'message',author:me.nickname,authorId:2,text,date});
        return json({});
    }
    if(path==='/rqsvc/payments/5') return json(payment);
    if(path.startsWith('/rqsvc/meetings?id=')) return json(mtData);
    if(path.startsWith('/rqsvc/meetings?')) return json({meetings:[],canCreate:false});
    return json({});
};
const crmCanRequest=async()=>true, crmLive=()=>()=>{}, crmSettingsGear=()=>'', crmPdfScope=()=>true;
const cfg=key=>key.endsWith('.status')?{new:{l:'Новая',c:'#1c2d58'}}:key.endsWith('.urgency')?{normal:{l:'Обычная',c:'#1c2d58'}}:[];
"""

def source(key):
    includes = {'_crm-request-row', '_crm-object-request-visibility', '_crm-calendar-view',
                '_crm-profile', '_crm-workspace-ui'}
    def expand(m):
        return (ROOT / m[1]).read_text() if Path(m[1]).stem in includes else ''
    block = (ROOT / 'src' / f'crm-{key}.js').read_text()
    if key == 'payments':
        # The real payment deep link is handled inside the profile block.
        block = '// @include src/_crm-profile.js'
    return re.sub(r'^// @include (\S+)[ \t]*$', expand, block, flags=re.M)

def check(browser, key, width, mode):
    page=browser.new_page(viewport={'width':width,'height':760})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><style>body{margin:0}</style><main></main>'))
    page.goto('https://crm-fixture.test/admin/'+ROUTES[key])
    page.set_default_timeout(3000)
    try:
        page.add_script_tag(content="(async (mode) => {"+SHELL+source(key)+"\n})('"+mode+"');")
        chat=page.locator('.crm-card-chat')
        if width<851:
            page.locator('.tk-card-switch button').last.click()
        chat.wait_for()
        thread=chat.locator('[data-cc-thread]')
        if mode=='loading':
            assert thread.get_attribute('aria-busy')=='true'
            page.evaluate("fx.resume()")
        page.wait_for_selector('[data-cc-thread]:not([aria-busy])')
        assert page.evaluate("""() => {
          const chat = document.querySelector('.crm-card-chat'), r = chat.getBoundingClientRect();
          return r.width>180 && r.height>180 && r.left>=-1 && r.right<=innerWidth+1 &&
            chat.scrollWidth<=chat.clientWidth+1 && r.bottom<=innerHeight+1;
        }""")
        if mode=='error':
            assert 'Не удалось загрузить' in thread.inner_text()
            return
        if mode=='empty':
            assert 'Пока нет сообщений' in thread.inner_text()
        else:
            assert chat.locator('.cc-row.own').count()==1
            url=thread.locator('a[href="https://example.test/"]')
            assert url.get_attribute('rel')=='noopener noreferrer'
            assert '<b>текст</b>' in thread.inner_text()
            if key=='meetings':
                assert thread.locator('a[href$="task:77"]').count()==1
            else:
                assert not thread.locator('[data-cc-system]').is_visible()
                chat.locator('[data-cc-toggle]').check()
                assert thread.locator('[data-cc-system]').is_visible()
            if key=='requests':
                assert thread.locator('.cc-public').count()==1
                if mode=='manager':
                    assert 'appends' not in page.evaluate('fx.reads[0]')
                    assert thread.locator('.cc-file').count()==0
        if mode=='photo':
            thread.locator('.cc-file img').wait_for()
            chat.locator('[data-cc-title]').click()
            chat.locator('[data-cc-media]').click()
            chat.locator('[data-cc-results] img').wait_for()
            return
        chat.locator('[data-cc-title]').click()
        assert 'Тест' in chat.locator('[data-cc-people]').inner_text()
        if key!='meetings' and mode not in ('manager','empty'):
            chat.locator('[data-cc-media]').click()
            chat.locator('[data-cc-search]').fill('not-found')
            assert 'не найдены' in chat.locator('[data-cc-results]').inner_text()
            chat.locator('[data-cc-search]').fill('EXAMPLE')
            with page.expect_download() as download:
                chat.locator('[data-cc-results] .cc-file').click()
            assert download.value.suggested_filename=='example.pdf'
        chat.locator('[data-cc-close]').click()
        if mode in ('reader','director'):
            assert chat.locator('textarea').count()==0 and chat.locator('.cc-readonly').is_visible()
            return
        if key!='meetings':
            f = chat.locator('input[type=file]')
            f.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
            assert 'test.pdf' in chat.locator('[data-cc-selection]').inner_text()
            chat.locator('[data-cc-remove]').click()
            assert not chat.locator('[data-cc-selection]').is_visible()
        ta=chat.locator('textarea')
        ta.fill('   ')
        ta.press('Enter')
        ta.fill('Проверка')
        ta.press('Shift+Enter')
        ta.press('x')
        assert page.evaluate('fx.sent.length')==0 and '\n' in ta.input_value()
        original=ta.input_value()
        page.evaluate('fx.fail=true')
        ta.press('Enter')
        page.wait_for_selector('[data-cc-status]:not(:empty)')
        assert ta.input_value()==original
        page.evaluate('fx.fail=false')
        ta.press('Enter')
        page.wait_for_function('document.querySelector(".crm-card-chat textarea")?.value===""')
        assert 'Проверка' in thread.inner_text()
        assert page.evaluate('fx.sent.length')==2
        if key=='requests':
            assert page.evaluate('fx.sent[1].input.a')=='comment' and chat.locator('.cc-note').is_visible()
        if key!='meetings':
            f.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
            ta.fill('Вложение')
            chat.locator('[data-cc-send]').click()
            page.wait_for_function('fx.sent.length===3')
            payload=page.evaluate('fx.sent[2].input')
            assert payload.get('fileId')==7 or payload.get('file_id')==7 or payload.get('file',{}).get('name')=='test.pdf'
        else:
            assert not chat.locator('[data-cc-attach]').count()
    except Exception:
        print(key,width,mode,errors,page.locator('body').inner_text()[:250])
        raise
    finally:
        page.close()
        assert not errors,errors

if __name__=='__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),headless=True)
        for key in ROUTES:
            for width in (320,1120):
                for mode in ('writer','reader','empty'):
                    check(browser,key,width,mode)
            if key in ['tasks','requests']:
                for mode in ['error','loading']:
                    check(browser,key,1120,mode)
            if key!='meetings':
                check(browser,key,320,'photo')
            if key=='payments':
                check(browser,key,1120,'director')
            print('PASS',key)
        check(browser,'requests',320,'manager')
        print('PASS: 33 synthetic card scenarios')
        browser.close()
