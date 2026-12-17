"""Offline Playwright regression for the real CRM Messenger UI; no CRM credentials or outbound requests."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = Path(__file__).resolve().parents[1]
SCRIPT = (BASE / 'src/messenger.js').read_text().replace('// @include src/_crm-calls.js', (BASE / 'src/_crm-calls.js').read_text())
SCRIPT = SCRIPT.replace('// @include src/_crm-mobile.js', (BASE / 'src/_crm-mobile.js').read_text())
URL = 'https://crm.invalid/admin/msgspage01'
FIXTURE = r"""
() => {
  const mount = document.querySelector('#mount');
  window.ctx = {element:mount,api:{auth:{role:'employee'}},render(html){mount.innerHTML=html;}};
  localStorage.setItem('NOCOBASE_TOKEN','test-only-fixture');
  window.__mlBadgeTimer=true;
  navigator.clipboard.writeText = async text => { qa.copy = text; };
  window.__crmRtc = {}; // Include real call buttons without opening the signalling stream.
  window.crmCall = (ids, opts) => qa.calls.push({ids,video:opts.video,title:opts.title});
  window.SpeechRecognition = window.webkitSpeechRecognition = undefined;
  // No permission requests: local synthetic audio and a still canvas, never camera/mic.
  navigator.mediaDevices.getUserMedia = async opts => {
    qa.attempts++;
    if (qa.denyMic) throw Error('denied');
    const ac = new AudioContext();
    const out = ac.createMediaStreamDestination(), tone = ac.createOscillator();
    tone.connect(out); tone.start();
    const stream = out.stream;
    if (opts.video) {
      const canvas = document.createElement('canvas');
      canvas.getContext('2d').fillRect(0,0,50,50);
      stream.addTrack(canvas.captureStream(10).getVideoTracks()[0]);
    }
    qa.stream = stream;
    return stream;
  };
  const people = [{id:1,nickname:'Тестовый пользователь'}, {id:2,nickname:'Саша'}, {id:3,nickname:'Женя'}];
  people.push({id:4,nickname:'Тестовый контакт'});
  const titles = ['Команда проекта','Дизайн','Заметки'];
  const date = i => new Date(Date.now()-1000000+1000*i).toISOString();
  const conversations = titles.map((name,i)=>({id:i+1,name,is_group:true,membership:{user_id:1,conversation_id:i+1}}));
  const roster = c => people.filter(user => c.users ? c.users.includes(user.id) : user.id<4)
    .map(user=>({conversation_id:c.id,user_id:user.id,user}));
  const history = {
    1:Array.from({length:500},(_,i)=>({id:i+1,conversation_id:1,author_id:i%2+1,created_at:date(i),
      author:people[i%2],message:['Покажу макет после обеда','Готово! Зацени новый экран.','Когда созвонимся?','Давай в три.'][i%4]})).reverse(),
    2:[{id:1100,conversation_id:2,message:'Предыдущий эскиз',author:people[1],author_id:2,created_at:date(0)}],3:[]
  };
  Object.assign(history[1][2],{message:'Эскиз', attachment_id:44,
    attachment:{id:44,url:'/storage/uploads/demo.pdf',title:'Презентация',extname:'.pdf',mimetype:'application/pdf',size:1024}});
  history[1][4].message='::reply:495\nГотово с первой попытки';
  history[1][5].message='https://example.invalid/long';
  Object.assign(history[1][11],{message:'Фото',attachment:{id:45,url:'/storage/uploads/demo.svg',
    title:'Эскиз "апрель"',extname:'.svg',mimetype:'image/svg+xml',size:120}});
  window.qa = {packsFail:false,packsDelay:0,conversations,attempts:0,calls:[],history, sends:[],uploads:0,reads:[],denied:false,delay:0,fail:false,failedThread:false};
  const json = (v, status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
  window.fetch = async (url,opt={})=>{
    const route = String(url).split('?')[0];
    if (route.endsWith('/api/attachments:upload')) {
      if (qa.failUpload) return json({},403);
      qa.uploads++;
      qa.lastUploadRole=opt.headers['X-Role'];
      return json({data:{id:50+qa.uploads}});
    }
    if (route.endsWith('demo.svg')) return new Response('<svg width="100" height="100" xmlns="http://www.w3.org/2000/svg"><rect fill="navy" width="100" height="100"/></svg>',{headers:{'Content-Type':'image/svg+xml'}});
    if (route.endsWith('demo.pdf')) return new Response('SYNTHETIC_PDF');
    if (route.endsWith('packs.json')) {
      if(qa.packsDelay) await new Promise(resolve=>setTimeout(resolve,qa.packsDelay));
      if(qa.packsFail) return json({},503);
      return json({packs:[{key:'one',cover:'a.webp',title:'Эмоции',stickers:[{file:'a.webp',alt:'Стикер'}]}]});
    }
    const body = opt.body ? JSON.parse(opt.body) : {};
    const id = body.conversationId;
    if (route.endsWith('/api/auth:check')) return json({data:{...people[0],roles:[{name:'employee'}],crmReadOnly:!!qa.readOnly}});
    if (route.endsWith('/setup')) return json({canDeleteOwn:true,users:people,folders:[{id:77,name:'Работа',convIds:[1]}]});
    if (route.endsWith('/read') && !id) return json({
        conversations, members:conversations.flatMap(roster),
        messages:conversations.map(c=>history[c.id][0]).filter(Boolean)
    });
    if (route.endsWith('/read') && id) {
      qa.reads.push(id);
      if (qa.denied) return json({},403);
      if (qa.failedThread) return json({},503);
      return json({messages:history[id].slice(0,body.limit||500),members:roster(conversations[id-1]), conversations:[conversations[id-1]]});
    }
    if (route.endsWith('/members')) {
      if(!id) {
        const newId = conversations.length+1;
        history[newId]=[];
        conversations.push({id:newId,users:[1,...body.userIds],is_group:body.userIds.length>1,name:body.name,membership:{user_id:1,conversation_id:newId}});
        return json({conversationId:newId});
      }
      conversations[id-1].users.push(...body.userIds);
      conversations[id-1].is_group=true;
      return json({});
    }
    if (route.endsWith('/preferences') && body.operation==='group-update') conversations[id-1].name=body.name;
    if (route.endsWith('/send')) {
      if(qa.delay) await new Promise(resolve=>setTimeout(resolve,qa.delay));
      if(qa.fail) return json({},503);
      qa.sends.push(body);
      history[id].unshift({id:2200+qa.sends.length,conversation_id:id,author:people[0],author_id:1,created_at:new Date().toISOString(),message:body.message});
    }
    if (route.endsWith('/mark-read')) conversations[id-1].membership.last_read_at=body.readAt;
    return json({});
  };
}
"""

def run(browser, width, read_only=False):
    touch = width < 800
    context = browser.new_context(is_mobile=touch,has_touch=touch,viewport={'width':width,'height':750},
                                  reduced_motion='reduce' if width == 320 else 'no-preference')
    context.route('**/*',lambda r:r.fulfill(body='<!DOCTYPE html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;font:15px Arial,sans-serif}</style><main id="mount"></main>',content_type='text/html') if r.request.url==URL else r.abort())
    p = context.new_page()
    p.set_default_timeout(5100)
    errors = []
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.goto(URL)
    p.evaluate(FIXTURE)
    if read_only:
        p.evaluate('qa.readOnly=true')
    p.add_script_tag(content=SCRIPT)
    chat = p.locator('[data-id="1"].msgr-conv-item')
    chat.wait_for()
    search = p.locator('#msgr-search-input')
    search.fill('диза')
    assert p.locator('.msgr-conv-item').count() == 1
    search.fill('')
    p.locator('[data-folder="77"]').click()
    assert p.locator('.msgr-conv-item').count() == 1
    p.locator('[data-folder="all"]').click()
    assert p.locator('.msgr-conv-item').count() == 3
    assert chat.locator('.msgr-badge').is_visible()
    chat.click()
    p.locator('.msgr-msg-row').first.wait_for()
    p.wait_for_timeout(270)
    assert p.locator('.msgr-msg-row').count()==48
    assert not chat.locator('.msgr-badge').is_visible()
    if touch and not read_only:
        history_pane = p.locator('#msgr-thread')
        history_pane.evaluate('el=>el.scrollTop=180')
        p.wait_for_timeout(70)
        p.set_viewport_size({'width':width,'height':480})
        p.wait_for_timeout(155)
        assert abs(history_pane.evaluate('el=>el.scrollTop')-180)<30
        p.set_viewport_size({'width':width,'height':750})
        p.wait_for_timeout(155)
        assert abs(history_pane.evaluate('el=>el.scrollTop')-180)<30
        history_pane.evaluate('el=>el.scrollTop=el.scrollHeight')
        p.wait_for_timeout(70)
        p.set_viewport_size({'width':width,'height':520})
        p.wait_for_timeout(155)
        assert history_pane.evaluate('el=>el.scrollHeight-el.scrollTop-el.clientHeight')<48
        p.set_viewport_size({'width':width,'height':750})
    menu = p.locator('dialog.msgr-action-dialog[open]')
    inp = p.locator('#msgr-input')
    send = p.locator('#msgr-send-btn')
    cdp = context.new_cdp_session(p)
    def row(mid):
        return p.locator(f'[data-message="{mid}"]')
    def point(mid):
        bubble = row(mid).locator('.msgr-bubble')
        bubble.scroll_into_view_if_needed()
        box = bubble.bounding_box()
        return dict(x=box['x']+box['width']/2, y=box['y']+box['height']/2)
    def gesture(mid=500, mode='hold'):
        if not touch:
            row(mid).locator('[data-actions]').click()
            return
        coords = point(mid)
        if mode=='tap':
            # Duration belongs to Chromium, not the lag between two Python/CDP
            # requests (a busy runner could otherwise inadvertently long-press).
            cdp.send('Input.synthesizeTapGesture',dict(**coords,gestureSourceType='touch',duration=45))
            return
        cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[coords]))
        if mode=='cancel':
            cdp.send('Input.dispatchTouchEvent',dict(type='touchCancel',touchPoints=[]))
        if mode=='scroll':
            cdp.send('Input.dispatchTouchEvent',dict(type='touchMove',touchPoints=[{**coords,'y':coords['y']-70}]))
        p.wait_for_timeout(495)
        if mode!='cancel':
            cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
        p.wait_for_timeout(55)
    def sheet(mid=500):
        gesture(mid)
        menu.wait_for()
        assert menu.locator('[data-reply]').is_visible() and menu.locator('[data-forward]').is_visible()
        assert menu.evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    def choose(mid=500):
        sheet(mid)
        menu.locator('[data-forward]').click()
        find = menu.get_by_role('searchbox')
        if touch:
            p.evaluate("document.documentElement.style.setProperty('--crm-vvh','355px')")
            find.focus()
            assert menu.evaluate('d=>d.getBoundingClientRect().bottom<=355')
            p.evaluate("document.documentElement.style.removeProperty('--crm-vvh')")
        find.fill('неизвестный')
        assert 'Чаты не найдены' in menu.inner_text()
        find.fill('Диз')
        menu.locator('[data-dest="2"]').click()
        return menu.locator('button[type="submit"]')
    def capture(name):
        out = os.environ.get('SCREENSHOTS')
        if out and width==390:
            p.wait_for_timeout(250)
            p.screenshot(path=str(Path(out)/(name+'.png')))
    if read_only:
        gesture()
        assert not menu.count() and inp.is_disabled() and not p.locator('[data-actions]').count() and not p.locator('[data-pick]').count()
        assert not errors, errors
        context.close()
        return
    p.locator('[data-call-go]').first.click()
    p.locator('[data-call-go]').last.click()
    p.wait_for_function('qa.calls.length===2')
    assert p.evaluate('qa.calls.map(c=>c.video)') == [False, True]
    if touch:
        long_title = 'Очень длинное название учебной группы и договоров с отступами и дополнительным текстом'
        p.evaluate("title=>{qa.conversations[0].name=title;document.dispatchEvent(new Event('visibilitychange'))}",long_title)
        p.wait_for_function('t=>document.querySelector(".msgr-chat-title").textContent.includes(t)',arg=long_title)
        head = p.locator('#msgr-chat-head')
        assert head.evaluate('n=>n.scrollWidth===n.clientWidth && n.getBoundingClientRect().top>=0')
        assert head.locator('.msgr-chat-title').evaluate('n=>n.scrollWidth>n.clientWidth')
        assert head.locator('.msgr-back-icon').is_visible()
        assert head.locator('[data-call-go]').count()==2
        capture('message-header')
        head.locator('#msgr-chat-options').click()
        head.locator('[data-chat-search]').click()
        find = p.get_by_role('searchbox',name='Поиск по загруженным сообщениям')
        find.fill('Когда созвонимся')
        p.locator('.msgr-search-thread output').get_by_text('загруженные сообщения',exact=False).wait_for()
        assert p.locator('.msgr-msg-row.msgr-message-highlight').count()==1
        assert p.evaluate('window.__knMessengerBack()') is True
        assert not find.is_visible()
        head.locator('#msgr-chat-options').click()
        head.locator('[data-chat-info="members"]').click()
        p.get_by_text('Добавить участника',exact=True).wait_for()
        assert p.evaluate('window.__knMessengerBack()') is True
        assert head.is_visible()
    if touch:
        for mode in ('tap','scroll','cancel'):
            gesture(mode=mode)
            assert not menu.count(),mode
    sheet(495)
    menu.get_by_role('button',name='Скопировать').click()
    assert p.evaluate('qa.copy')=='https://example.invalid/long'
    assert len(context.pages)==1
    sheet()
    capture('message-actions')
    menu.locator('[data-reply]').click()
    assert inp.evaluate("el=>el===document.activeElement")
    assert 'Давай в три' in p.locator('.msgr-reply-draft').inner_text()
    inp.fill('Принято!')
    capture('message-reply')
    if touch:
        inp.press('Enter')
        assert not p.evaluate('qa.sends.length')
    p.evaluate('qa.fail=true')
    send.click()
    p.locator('.msgr-rec-toast').first.wait_for()
    assert 'Принято' in inp.input_value() and p.locator('.msgr-reply-draft').is_visible()
    p.evaluate('qa.fail=false; qa.delay=260')
    send.click()
    inp.fill('Мой следующий черновик')
    p.wait_for_function('qa.sends.length===1')
    assert inp.input_value()=='Мой следующий черновик'
    assert p.evaluate('qa.sends[0].message')=='::reply:500\nПринято!'
    p.evaluate('qa.delay=0')
    row(2201).locator('[data-quote]').click()
    assert 'msgr-message-highlight' in row(500).get_attribute('class')
    sheet(499)
    menu.locator('[data-reply]').click()
    p.locator('.msgr-reply-draft button').click()
    assert not p.locator('.msgr-reply-draft').is_visible()
    submit=choose(496)
    assert p.evaluate('qa.sends.length')==1
    capture('message-forward')
    submit.click()
    menu.wait_for(state='detached')
    assert p.evaluate('qa.sends[1]')=={'conversationId':2,'message':'::forward:Саша\nГотово с первой попытки'}
    submit=choose(498)
    p.evaluate('qa.fail=true')
    submit.click()
    menu.get_by_text('Не удалось переслать',exact=False).wait_for()
    p.evaluate('qa.fail=false')
    submit.click()
    menu.wait_for(state='detached')
    assert p.evaluate('qa.uploads')==1 and p.evaluate('qa.sends[2].attachmentId')==51
    assert 'demo.pdf' not in p.evaluate('JSON.stringify(qa.sends[2])')
    sheet()
    p.keyboard.press('Escape')
    menu.wait_for(state='detached')
    assert inp.input_value()=='Мой следующий черновик'
    assert p.locator('#msgr-thread').evaluate('el=>el.scrollWidth<=el.clientWidth+1')
    row(489).locator('[data-image-url]').click()
    image = p.locator('dialog.msgr-image-view')
    image.locator('img').wait_for()
    assert image.locator('a').get_attribute('download')=='Эскиз "апрель".svg'
    image.get_by_role('button',name='Закрыть').click()
    image.wait_for(state='detached')
    p.locator('#msgr-chat-head').click()
    p.locator('[data-tab="media"]').click()
    p.locator('#msgr-media-search-input').fill('Презентация')
    p.locator('.msgr-file-row').first.wait_for()
    p.locator('.msgr-info-close').click()
    p.locator('.msgr-history-more').first.click()
    p.wait_for_function("document.querySelectorAll('.msgr-msg-row').length===96")
    assert inp.input_value()=='Мой следующий черновик'
    sheet(495)
    assert menu.get_by_role('button',name='Удалить у всех').count()==0
    assert menu.get_by_role('button',name='Выбрать',exact=True).count()==0
    p.keyboard.press('Escape')
    menu.wait_for(state='detached')
    p.evaluate("qa.failedThread=true;document.dispatchEvent(new Event('visibilitychange'))")
    p.get_by_role('button',name='Повторить').wait_for()
    # Restore the network on the retry click itself: a periodic poll can otherwise
    # recover before Playwright has scrolled the button into view.
    p.evaluate("document.addEventListener('click',()=>qa.failedThread=false,{capture:true,once:true})")
    p.get_by_role('button',name='Повторить').click()
    p.get_by_role('button',name='Повторить').wait_for(state='detached')
    submit=choose()
    # Revoke on the actual submit gesture, not a few frames before it: the
    # periodic access check can otherwise (correctly) close the dialog first.
    p.evaluate("document.addEventListener('click',()=>qa.denied=true,{capture:true,once:true})")
    submit.click()
    p.wait_for_function("qa.sends.length===3")
    p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    menu.wait_for(state='detached')
    assert inp.is_disabled() and not p.locator('.msgr-msg-row').count()
    p.evaluate("qa.denied=false")
    p.locator('#msgr-chat-close').click()
    p.locator('#msgr-chat-window').wait_for(state='detached')
    p.locator('.msgr-conv-item[data-id="3"]').click()
    p.get_by_text('Сообщений пока нет',exact=False).wait_for()
    inp.fill('Тестовый черновик')
    p.locator('#msgr-attach-btn').click()
    with p.expect_file_chooser() as picker:
        p.get_by_role('button',name='Файл Из документов').click()
    picker.value.set_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'fixture-file'})
    attachment = p.locator('.msgr-attachment-draft')
    attachment.get_by_text('test.pdf',exact=False).wait_for()
    assert p.evaluate('qa.sends.length===3')
    assert inp.input_value()=='Тестовый черновик'
    p.evaluate('qa.failUpload=true')
    send.click()
    attachment.get_by_text('Ошибка',exact=False).wait_for()
    assert p.evaluate('qa.uploads===1')
    p.evaluate('qa.failUpload=false; qa.fail=true')
    send.click()
    p.wait_for_function('qa.uploads===2')
    attachment.get_by_text('Ошибка',exact=False).wait_for()
    assert inp.input_value()=='Тестовый черновик'
    p.evaluate('qa.fail=false')
    send.click()
    p.wait_for_function('qa.sends.length===4')
    assert p.evaluate('qa.uploads===2 && qa.lastUploadRole==="employee"')
    assert p.evaluate('qa.sends[3].attachmentId')==52
    assert p.evaluate('qa.sends[3].message')=='Тестовый черновик'
    p.evaluate('qa.packsFail=true; qa.packsDelay=240')
    p.locator('#msgr-stk-btn').click()
    panel = p.locator('.msgr-stk-panel')
    panel.get_by_text('Загружаю стикеры…').wait_for()
    panel.locator('[data-stk-retry]').wait_for()
    p.evaluate('qa.packsFail=false; qa.packsDelay=0; qa.fail=true')
    panel.locator('[data-stk-retry]').click()
    p.locator('[data-stk]').click()
    panel.get_by_text('Не удалось отправить стикер',exact=False).wait_for()
    p.evaluate('qa.fail=false')
    p.locator('[data-stk]').click()
    p.wait_for_function('qa.sends.length===5')
    assert p.evaluate('qa.sends[4].message')=='::sticker:one/a.webp'
    if width == 390:
        rec = p.locator('#msgr-rec-btn')
        def record(signal):
            box = rec.bounding_box()
            point = dict(x=box['x']+16,y=box['y']+16)
            cdp.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[point]))
            if signal == 'immediate_cancel':
                cdp.send('Input.dispatchTouchEvent',dict(type='touchCancel',touchPoints=[]))
                p.wait_for_timeout(270)
                return
            p.wait_for_timeout(300)
            if signal=='release':
                p.wait_for_timeout(700)
            if signal=='swipe':
                cdp.send('Input.dispatchTouchEvent',dict(type='touchMove',touchPoints=[{**point,'x':point['x']-115}]))
            cdp.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
            p.locator('.msgr-rec-ui').wait_for(state='detached')
        record('immediate_cancel')
        assert p.evaluate('qa.attempts')==0
        p.evaluate('qa.denyMic=true')
        record('deny')
        p.get_by_text('Нет доступа к микрофону').wait_for()
        p.evaluate('qa.denyMic=false')
        record('swipe')
        assert p.evaluate('qa.sends.length===5 && !qa.stream.active')
        record('release')
        assert p.evaluate('qa.sends[5].message.startsWith("::voice:") && !qa.stream.active')
        rec.tap()
        assert 'Кружок:' in rec.get_attribute('title')
        record('release')
        assert p.evaluate('qa.sends[6].message.startsWith("::circle:") && !qa.stream.active')
    p.locator('#msgr-chat-close').click()
    p.locator('#msgr-chat-window').wait_for(state='detached')
    for ids in ([2],[2,3]):
        p.locator('#msgr-new-btn').click()
        for uid in ids: p.locator(f'#msgr-modal-box [data-uid="{uid}"]').check()
        if len(ids)>1: p.locator('#msgr-group-name').fill('Рабочий чат')
        p.locator('#msgr-modal-create').click()
        p.get_by_text('Сообщений пока нет',exact=False).wait_for()
        assert p.locator('[data-call-go]').first.get_attribute('data-call-ids')==','.join(map(str,ids))
        if len(ids)==1:
            p.locator('#msgr-chat-close').click()
            p.locator('#msgr-chat-window').wait_for(state='detached')
    p.locator('#msgr-chat-head').click()
    p.locator('#msgr-hero-edit').click()
    p.locator('#msgr-hero-title input').fill('Новая группа')
    p.locator('#msgr-hero-title input').press('Enter')
    p.locator('#msgr-hero-title input').wait_for(state='detached')
    p.locator('#msgr-add-member-btn').click()
    p.locator('#msgr-addmember-box [data-uid="4"]').check()
    p.locator('#msgr-addmember-confirm').click()
    p.locator('#msgr-addmember-box').wait_for(state='detached')
    p.locator('#msgr-info-close').click()
    calls = p.locator('[data-call-go]')
    assert p.locator('#msgr-chat-sub').inner_text()=='4 участника'
    for b in calls.all():
        assert b.get_attribute('data-call-title')=='Новая группа'
        assert b.get_attribute('data-call-ids')=='2,3,4'
    calls.first.click()
    p.wait_for_function('qa.calls.length===3')
    assert p.evaluate('qa.calls[2]')=={'title':'Новая группа','ids':[2,3,4],'video':False}
    # Simulate another client removing a recipient after the last summary.
    # Make the change on pointerdown so an idle poll cannot race this check.
    calls.last.evaluate("b=>b.addEventListener('pointerdown',()=>qa.conversations[4].users=[1,2,4],{once:true})")
    calls.last.click()
    p.get_by_text('Состав или название чата изменились.', exact=False).wait_for()
    assert p.evaluate('qa.calls.length')==3
    assert calls.last.get_attribute('data-call-ids')=='2,4'
    calls.last.click()
    p.wait_for_function('qa.calls.length===4')
    assert p.evaluate('qa.calls[3]')=={'title':'Новая группа','ids':[2,4],'video':True}
    p.evaluate('qa.denied=true')
    calls.first.click()
    p.get_by_text('Переписка недоступна.').wait_for()
    assert p.evaluate('qa.calls.length')==4
    assert calls.first.is_disabled() and calls.last.is_disabled()
    p.evaluate("ctx.api.auth.role='other';dispatchEvent(new Event('storage'))")
    assert not p.locator('.msgr-msg-row').count()
    assert not errors, errors
    context.close()

with sync_playwright() as pw:
    chrome=os.environ.get('CHROMIUM_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    browser=pw.chromium.launch(headless=True,executable_path=chrome if Path(chrome).exists() else None)
    for width in ([int(x) for x in sys.argv[1:]] or [390,320,430,1120]):
        run(browser,width)
        print(f'PASS {width} browser workflows',flush=True)
    run(browser,390,True)
    print('PASS 390 read-only',flush=True)
    browser.close()
