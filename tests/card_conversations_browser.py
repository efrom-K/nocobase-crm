"""Synthetic Chromium tests at the card deep links. No production traffic or user records.
CHROMIUM_BIN=/path/to/chrome python3 tests/card_conversations_browser.py
"""
import os
import re
import subprocess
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
const date = '2026-03-15T11:00:00.000Z';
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
    currentUserId:2,canWrite:!readOnly,canManage:false,people:[{user_id:2,name:me.nickname,response:'yes'}],
    entries:events.slice(1).map((row,i)=>({id:i+10,author:users[1-i].nickname,body:row.text,created:date,task_id:i?null:77}))};
const payment = {record:{...rec,status:2,readOnly,canDiscuss:mode!=='director',author:other.nickname,awaiting:[{id:2,name:me.nickname}],files:[file],
    history:events.map(row=>({kind:row.kind==='comment'?'message':'system',text:row.text,date,authorId:row.author_id,
        author:users.find(p=>p.id===row.author_id).nickname,fileId:row.file?.id}))},statuses:{2:'Проверка'},fileLabels:{}};
const fx = window.fx = {sent:[], fail:false, reads:[], messenger:[], remoteReads:0, deny:false, noticeReads:[], notices:mode==='empty'?[]:[{id:100,title:'Обсуждение совещания',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=5&comment=11'},status:'unread'}]};
fx.remote = text => {
    events.push({author_id:1,text,kind:'comment',createdAt:date});
    const id=mtData.entries.length+10;
    mtData.entries.push({id,author:other.nickname,body:text,created:date});
    fx.notices.push({id:100+id,title:'Обсуждение совещания',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=5&comment='+id},status:'unread'});
    payment.record.history.push({kind:'message',author:other.nickname,authorId:1,text,date});
};
const resource = key => ({list:async params=>{
    if (['request_events','crm_task_events'].includes(key)) {
      fx.reads.push(params); fx.remoteReads++;
      if (fx.deny) throw Object.assign(Error('forbidden'), {status:403});
      if (mode==='error') throw Error('Read failed');
      if (mode==='loading' && fx.reads.length===1) await new Promise(resolve=>{fx.resume=resolve;});
      return {data:{data:events}};
    }
    return {data:{data:['object_requests','crm_tasks'].includes(key)?[rec]:[]}};
}});
const ctx = {element:document.querySelector('main'),render:html=>{ctx.element.innerHTML=html;},
    api:{auth:{role:'team'},resource,request:async q=>({data:{data:q.url==='auth:check'?me:q.url==='users:list'?users:[]}})}};
const json = (body,status=200) => new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const msgrMembers = users.map(user=>({conversation_id:9,user_id:user.id,user}));
const msgrMessages = [{id:15,conversation_id:9,message:'Личное синтетическое сообщение',author_id:1,author:other,created_at:date}];

window.fetch = async (path,options={})=>{
    if (path.startsWith('/rqsvc/messenger/')) {
        const action = path.split('/').pop(), input = JSON.parse(options.body);
        fx.messenger.push({action,input});
        if(action==='setup') return json({enabled:true,users,folders:[]});
        if(action==='read' && input.conversationId) return json({messages:msgrMessages,members:msgrMembers});
        if(action==='read') return json({messages:msgrMessages,members:msgrMembers,conversations:[{membership:{conversation_id:9}}]});
        if(action==='send') {
            msgrMessages.unshift({id:16,conversation_id:9,message:input.message,author_id:2,author:me,created_at:date});
        }
        return json({});
    }
    if (path==='/rqsvc/payments') return json({rows:[{...payment.record,purpose:rec.title}],statuses:payment.statuses});
    if (path==='/api/auth:check') return json({data:me});
    if (path.startsWith('/api/myInAppMessages:list?')) return json({data:{messages:fx.notices.filter(n=>n.status==='unread')}});
    if (path.startsWith('/api/notificationInAppMessages:updateMyOwn?')) {
      const filter=JSON.parse(new URL(path,location.origin).searchParams.get('filter'));
      fx.notices.filter(n=>filter.id.$in.includes(n.id)).forEach(n=>{n.status='read';fx.noticeReads.push(n.id);});
      return json({});
    }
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
        if(path==='/rqsvc/meetings' || path==='/rqsvc/meetings/comment-with-file') {mtData.entries.push({author:me.nickname,body:text,created:date,...(input.file?{file:{name:input.file.name,size:9,url:'/rqsvc/meetings/5/files/99'}}:{})});return json(mtData);}
        if(path==='/rqsvc/payments/5') payment.record.history.push({kind:'message',author:me.nickname,authorId:2,text,date});
        return json({});
    }
    if(path==='/rqsvc/payments/5') {fx.remoteReads++;return fx.deny?json({error:'forbidden'},403):json(payment);}
    if(path.startsWith('/rqsvc/meetings?id=')) {fx.remoteReads++;return fx.deny?json({error:'forbidden'},403):json(mtData);}
    if(path.startsWith('/rqsvc/meetings?')) return json({meetings:[],canCreate:false});
    return json({});
};
const crmCanRequest=async()=>true, crmLive=()=>()=>{}, crmSettingsGear=()=>'<button type="button">Настройки</button>', crmPdfScope=()=>true;
const crmCallButtons=()=>'', paymentStatsDashboard=()=>null;
const cfg=key=>key.endsWith('.status')?{new:{l:'Новая',c:'#1c2d58'}}:key.endsWith('.urgency')?{normal:{l:'Обычная',c:'#1c2d58'}}:[];
"""

def source(key, *, pay_register=False, baseline=None):
    includes = {'_crm-request-row', '_crm-object-request-visibility', '_crm-calendar-view',
                '_crm-profile', '_crm-workspace-ui', '_crm-loading-shapes', '_crm-meeting-call', '_crm-meeting-notices'}
    def read(rel):
        if baseline:
            return subprocess.check_output(['git', 'show', baseline+':'+rel], cwd=ROOT, text=True)
        return (ROOT / rel).read_text()
    def expand(m):
        return read(m[1]).rstrip('\n') if Path(m[1]).stem in includes else ''
    block = read('src/messenger.js' if key=='messenger' else f'src/crm-{key}.js')
    if key == 'payments' and not pay_register:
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
        if key in ROUTES:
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
        if key in ROUTES:
            f.set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
            ta.fill('Вложение')
            chat.locator('[data-cc-send]').click()
            page.wait_for_function('fx.sent.length===3')
            payload=page.evaluate('fx.sent[2].input')
            assert payload.get('fileId')==7 or payload.get('file_id')==7 or payload.get('file',{}).get('name')=='test.pdf'
    except Exception:
        print(key,width,mode,errors,page.locator('body').inner_text()[:250])
        raise
    finally:
        page.close()
        assert not errors,errors

def messenger_pass(browser, width, key=None, baseline=None):
    page=browser.new_page(viewport={'width':width,'height':760})
    errors=[]
    page.on('pageerror',lambda error: errors.append(str(error)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main></main>'))
    page.goto('https://crm-fixture.test/admin/msgspage01')
    page.set_default_timeout(3000)
    try:
        # Keep the actual Messenger block and profile; only adjacent global services are synthetic.
        page.add_script_tag(content="(async (mode) => {"+SHELL+source('messenger', baseline=baseline)+"\n})('writer');")
        page.locator('#msgr-conv-list .msgr-conv-item').wait_for()
        page.evaluate("window.__msgrOpenConversation(9)")
        page.locator('#msgr-thread').get_by_text('Личное синтетическое сообщение').wait_for()
        page.locator('#msgr-input').fill('Контроль личной переписки')
        page.locator('#msgr-send-btn').click()
        page.wait_for_function('fx.messenger.some(x=>x.action==="send")')
        page.locator('#msgr-thread').get_by_text('Контроль личной переписки').wait_for()
        page.wait_for_function('fx.messenger.some(x=>x.action==="mark-read")')
        result = page.evaluate('''() => {
            const css = (selector, props) => props.map(name=>getComputedStyle(document.querySelector(selector))[name]);
            const order = new Map(fx.messenger.map(x=>[JSON.stringify(x),x]));
            const requests = [...order.values()].map(({action,input})=>{
                if (action==='mark-read') delete input.readAt;
                return JSON.stringify({action,input});
            }).sort();
            return {
                title:document.querySelector('.msgr-chat-title').textContent,
                messages:document.querySelector('#msgr-thread').textContent,
                present:['#msgr-attach-btn','#msgr-stk-btn','#msgr-rec-btn','#msgr-send-btn'].every(s=>!!document.querySelector(s)),
                layout:css('.msgr-chat-window',['width','height','flexDirection','borderRadius']),
                composer:css('.msgr-composer',['display','padding','backgroundColor']),
                requests, cardChatPresent:!!document.querySelector('.crm-card-chat')
            };
        }''')
        page.locator('#msgr-chat-close').click()
        if key:
            # First profile is from Messenger; use SPA transition without reloading it.
            page.evaluate("(route)=>{window.history.pushState(null,'','/admin/'+route); document.querySelector('main').replaceChildren();}",
                          ROUTES[key].split('?')[0] if key=='payments' else ROUTES[key])
            page.evaluate("window.fixtureMountedProfile=window.__crmProf")
            page.add_script_tag(content="(async (mode)=>{"+SHELL+source(key,pay_register=True)+"\n})('writer');")
            if key=='payments':
                page.locator('[data-pay-id="5"]').click()
            if width<851:
                page.locator('.tk-card-switch button').last.click()
            page.locator('.crm-card-chat [data-cc-thread]').get_by_text('Мой текст').wait_for()
            assert page.evaluate('window.__crmProf === window.fixtureMountedProfile')
            assert page.locator('.crm-card-chat textarea').is_visible()
        return result
    except Exception:
        print('Messenger',width,key,baseline,errors,page.locator('body').inner_text()[:250])
        raise
    finally:
        page.close()
        assert not errors,errors

def live_check(browser,key,width):
    page=browser.new_page(viewport={'width':width,'height':760});errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main></main>'))
    try:
        page.goto('https://crm-fixture.test/admin/'+ROUTES[key])
        page.add_script_tag(content="(async (mode) => {"+SHELL+source(key)+"\n})('writer');")
        chat=page.locator('.crm-card-chat')
        if key=='meetings' and width<851:
            page.locator('.tk-card-switch').wait_for()
            assert page.evaluate('fx.noticeReads.length')==0
        if width<851: page.locator('.tk-card-switch button').last.click()
        if key=='meetings': page.wait_for_function('fx.noticeReads.includes(100)',timeout=2000)
        chat.wait_for()
        thread=chat.locator('[data-cc-thread]')
        thread.get_by_text('Мой текст',exact=True).wait_for()
        composer=chat.locator('textarea')
        composer.fill('Несохраненный черновик')
        # Simulate another participant's already-authorized server write, not a local send.
        page.evaluate("fx.remote('Сообщение другого сотрудника')")
        thread.get_by_text('Сообщение другого сотрудника').wait_for(timeout=6500)
        if key=='meetings': page.wait_for_function('fx.noticeReads.length===2',timeout=2000)
        assert composer.input_value()=='Несохраненный черновик'
        assert page.evaluate('fx.sent.length')==0
        # Identical snapshots must not replace the message DOM or redownload images.
        page.evaluate("window.originalChatRow=document.querySelector('[data-cc-thread] .cc-row')")
        page.wait_for_timeout(3400)
        assert page.evaluate("window.originalChatRow===document.querySelector('[data-cc-thread] .cc-row')")
        page.evaluate('fx.deny=true')
        page.get_by_text('Переписка недоступна для текущего пользователя').wait_for(timeout=6500)
        reads=page.evaluate('fx.remoteReads');page.wait_for_timeout(3400)
        assert page.evaluate('fx.remoteReads')==reads
        assert not errors,errors
    finally:
        page.close()

def live_contract(browser):
    page=browser.new_page(viewport={'width':1120,'height':760});errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main></main>'))
    try:
        page.goto('https://crm-fixture.test/admin/b5znz7yxpy3')
        profile=(ROOT/'src/_crm-profile.js').read_text()
        helper=profile[profile.index('  window.crmThreadLive = function'):profile.index('  // Common card thread.')]
        actual=(ROOT/'src/contract-modals.js').read_text()
        read_render=actual[actual.index('async function loadChatMessages('):actual.index('function presenceLabelCM(')]
        init=actual[actual.index('async function initChat('):actual.index('async function loadAllUsers(')]
        page.add_script_tag(content=r"""
window.localStorage.setItem('NOCOBASE_TOKEN','test-session');
const api={auth:{role:'test-role'}};
const fx=window.fx={reads:0,params:null,deny:false,rows:Array.from({length:200},(_,i)=>({id:i+1,message:'Fixture '+(i+1),author_id:1,author:{nickname:'Тест'}}))};
const ctx={api:{request:async q=>{fx.reads++;fx.params=q.params;
 if(fx.deny)throw Object.assign(Error('forbidden'),{status:403});
 const rows=fx.rows.slice().sort((a,b)=>q.params.sort[0].startsWith('-')?b.id-a.id:a.id-b.id);
 return {data:{data:rows.slice(0,q.params.pageSize)}};}}};
const crmCanRequest=async(resource,action)=>action==='list';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const avatarColor=()=> '#aaa',initials=()=> 'Т',linkifyText=esc,fmtDateTime=()=> '00:00',isImageMime=()=>false;
const canManageContractLifecycle=()=>false,cmHydrateChatImages=()=>{},cmWireChatFileOpen=()=>{};
document.querySelector('main').innerHTML='<div id="cm-chat-col"><div id="cm-chat-messages" style="height:300px;overflow:auto"></div><div id="cm-chat-input-area"></div></div>';
"""+helper+read_render+init+r"""
initChat(5,document.querySelector('main'),{id:2},false,'TEST',{},'active');
""")
        page.get_by_text('Fixture 200',exact=True).wait_for(timeout=5000)
        page.evaluate("fx.rows.push({id:201,message:'Fresh contract message',author_id:1,author:{nickname:'Тест'}})")
        page.get_by_text('Fresh contract message',exact=True).wait_for(timeout=6500)
        assert page.evaluate('fx.params.filter.owner_contract_id===5 && fx.params.filter.source==="active"')
        assert page.get_by_text('Fixture 1',exact=True).count()==0
        # Closing/navigating cannot trigger another scoped read.
        page.evaluate("document.getElementById('cm-chat-col').remove()")
        reads=page.evaluate('fx.reads');page.wait_for_timeout(3400)
        assert page.evaluate('fx.reads')==reads
        assert not errors,errors
    finally:
        if errors: print('contract fixture errors',errors)
        page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),headless=True)
        if os.environ.get('CRM_EMBEDDED_LIVE_ONLY'):
            for key in ROUTES:
                live_check(browser,key,320 if key in ['requests','meetings'] else 1120);print('LIVE PASS',key)
            live_contract(browser);print('LIVE PASS contracts')
            browser.close()
            raise SystemExit(0)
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
        baseline = os.environ.get('CRM_COMPARE_BASELINE')
        if baseline:
            for width in (320,1120):
                old = messenger_pass(browser,width,baseline=baseline)
                for key in ROUTES:
                    current = messenger_pass(browser,width,key)
                    assert old==current, (key,width,old,current)
            print('PASS: unchanged Messenger interactions and requests; 8 SPA transitions to card discussions')
        browser.close()
