"""Two independent synthetic CRM users, original Messenger UI and actual service/SQL.
No network requests escape the Playwright interceptor. Requires locally installed PGlite.
"""
import json
import os
import subprocess as sp
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / 'src/messenger.js').read_text()
HTML = '<meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><main></main>'
ORIGIN = 'https://messenger-fixture.test'


def main():
    worker = sp.Popen(['node', str(ROOT/'tests/messenger_actions_fixture.cjs')], stdin=sp.PIPE,
                      stdout=sp.PIPE, text=True, cwd=ROOT, bufsize=1)
    assert worker.stdout.readline().strip() == 'READY'
    calls=[]
    failures=[]
    def service(actor, action, body, old=False):
        worker.stdin.write(json.dumps(dict(actor=actor,action=action,body=body,old=old),ensure_ascii=False)+'\n'); worker.stdin.flush()
        result=json.loads(worker.stdout.readline()); assert result['status'] != 500, result
        calls.append((actor,action,body,result))
        return result
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), args=['--disable-background-networking'])
            def open_chat(actor,width,old=False):
                ctx = browser.new_context(viewport={'width':width,'height':750}, device_scale_factor=1, has_touch=True, is_mobile=True)
                page = ctx.new_page(); page.set_default_timeout(9000); page.on('pageerror',lambda e:failures.append(str(e)))
                def route(r):
                    url=urlparse(r.request.url)
                    if (url.scheme+'://'+url.netloc) != ORIGIN:
                        failures.append('Unexpected outbound request: '+url.netloc); r.abort(); return
                    if url.path=='/admin/msgspage01': r.fulfill(content_type='text/html', body=HTML); return
                    if url.path.startswith('/rqsvc/messenger/'):
                        out=service(actor,url.path.rsplit('/',1)[1],r.request.post_data_json,old)
                    elif url.path=='/api/auth:check': out=service(actor,'auth',{},old)
                    elif url.path=='/mailsvc/api/unread': out=service(actor,'mail',{},old)
                    elif url.path=='/api/notificationInAppMessages:updateMyOwn': out={'status':200,'data':{}}
                    else: failures.append('Unexpected fixture route: '+url.path); r.abort(); return
                    r.fulfill(status=out['status'],json=out['data'])
                page.route('**/*',route)
                page.goto(ORIGIN+'/admin/msgspage01')
                page.evaluate("""token=>{localStorage.setItem('NOCOBASE_TOKEN',token);window.ctx={element:document.querySelector('main'),render(x){this.element.innerHTML=x},api:{auth:{role:'member'}}};window.crmCallButtons=()=>''}""",'test-token-'+str(actor))
                page.add_script_tag(content=JS)
                page.locator('.msgr-conv-item').first.tap()
                expect(page.locator('[data-message="103"]')).to_be_visible()
                return page,ctx
            def hold(page,mid):
                # Android WebView presents a coarse primary pointer. CDP sends
                # real Chromium touch start/end, not a direct handler invocation.
                cdp=page.context.new_cdp_session(page)
                target=page.locator(f'[data-message="{mid}"] .msgr-bubble');target.scroll_into_view_if_needed()
                rect=target.bounding_box();point={'x':int(rect['x']+8),'y':int(rect['y']+12)}
                cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[point]})
                page.wait_for_timeout(560)
                cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); cdp.detach()
                menu=page.get_by_role('dialog',name='Действия с сообщением')
                expect(menu).to_be_visible()
                return menu
            a,ac=open_chat(1,320); b,bc=open_chat(2,390)
            # Initial read receipts alter the thread validator; wait for both
            # browser sessions to acknowledge the updated plain thread first.
            a.wait_for_timeout(3250)
            arm=[{'name':'A','page':a},{'name':'B','page':b}]
            for info in arm:
                info['page'].evaluate("window.retained = document.querySelector('[data-message=\"102\"]')")
            menu=hold(b,101)
            expect(menu.get_by_role('button',name='Удалить сообщение')).to_have_count(0)
            picker=menu.get_by_role('group',name='Реакции')
            assert picker.bounding_box()['width']<=390
            for button in picker.get_by_role('button').all():
                box=button.bounding_box();assert box['width']>=44 and box['height']>=44
            picker.get_by_role('button',name='Нравится').tap()
            row=lambda page:page.locator('[data-message="101"]')
            expect(row(b).get_by_role('button',name='Нравится: 1')).to_have_attribute('aria-pressed','true')
            expect(row(a).get_by_role('button',name='Нравится: 1')).to_have_attribute('aria-pressed','false')
            assert any(q[0]==1 and q[1]=='read' and q[3]['data'].get('unchanged') and 'reactions' in q[3]['data'] and 'messages' not in q[3]['data'] for q in calls)
            for info in arm:
                assert info['page'].evaluate('window.retained === document.querySelector(\'[data-message="102"]\')')
            hold(a,101).get_by_role('button',name='Нравится').tap()
            expect(row(a).get_by_role('button',name='Нравится: 2')).to_be_visible()
            expect(row(b).get_by_role('button',name='Нравится: 2')).to_be_visible()
            row(a).get_by_role('button',name='Нравится: 2').tap()
            expect(row(a).get_by_role('button',name='Нравится: 1')).to_have_attribute('aria-pressed','false')
            hold(b,101).get_by_role('button',name='Огонь').tap()
            expect(row(a).get_by_role('button',name='Огонь: 1')).to_be_visible()
            assert row(a).get_by_role('button',name='Нравится: 1').count()==0
            denied=service(2,'delete-own',{'conversationId':10,'messageIds':[101]});assert denied['status']==404
            assert service(3,'reaction',{'conversationId':10,'messageId':101,'emoji':'👍'})['status']==403
            assert service(4,'reaction',{'conversationId':10,'messageId':101,'emoji':'🔥'})['status']==404
            menu=hold(a,101)
            menu.get_by_role('button',name='Удалить сообщение').tap()
            expect(menu.get_by_text('Сообщение исчезнет у всех участников.',exact=False)).to_be_visible()
            before=len([x for x in calls if x[1]=='delete-own'])
            menu.get_by_role('button',name='Отмена',exact=True).tap()
            assert len([x for x in calls if x[1]=='delete-own'])==before
            menu.get_by_role('button',name='Удалить сообщение').tap()
            confirm=menu.get_by_role('button',name='Удалить у всех')
            expect(confirm).to_be_visible(); assert confirm.bounding_box()['height']>=44
            assert a.evaluate('document.activeElement?.textContent')=='Отмена'
            confirm.tap()
            expect(row(a).get_by_text('Сообщение удалено',exact=True)).to_be_visible()
            expect(row(b).get_by_text('Сообщение удалено',exact=True)).to_be_visible()
            expect(row(b).locator('.msgr-reactions')).to_have_count(0)
            expect(b.locator('[data-message="103"] .msgr-quote')).to_contain_text('Сообщение удалено')
            expect(b.locator('#msgr-thread')).not_to_contain_text('Синтетическое своё сообщение')
            assert not b.locator('[data-message="101"] [data-actions]').count()
            assert service(1,'delete-own',{'conversationId':10,'messageIds':[101,101]})['data']=={'deleted':[101]}
            assert service(2,'reaction',{'conversationId':10,'messageId':101,'emoji':'👍'})['status']==404
            assert service(1,'test-audit',{})['data']=={'deletions':1,'reactions':0,'preview':'Сообщение'}
            assert not b.locator('[data-message="104"]').count()
            b.get_by_role('button',name='Действия чата').tap()
            b.get_by_role('button',name='Медиа и файлы').tap()
            expect(b.locator('#msgr-media-list').get_by_text('Учебный файл.pdf')).to_be_visible()
            assert service(1,'delete-own',{'conversationId':10,'messageIds':[104]})['status']==200
            expect(b.locator('#msgr-media-list').get_by_text('Учебный файл.pdf')).to_have_count(0)
            assert any(q[0]==2 and q[1]=='read' and q[2].get('trackedMessageIds')==[104] and q[3]['data'].get('deletedMessageIds')==[104] for q in calls)
            ac.close();bc.close()
            legacy,lc=open_chat(2,360,True)
            menu=hold(legacy,102)
            expect(menu.get_by_role('button',name='Ответить')).to_be_visible()
            assert not menu.get_by_role('group',name='Реакции').count() and not menu.get_by_role('button',name='Удалить сообщение').count()
            lc.close();browser.close()
            assert not failures, failures
            print('PASS two isolated coarse-pointer CRM users, 320/390 px; 360 px legacy UI; persistent reactions, member restriction, stable rows, cancel/confirm, tombstone/quote, SQL cleanup, bounded old media cleanup, old-server feature gates')
    finally:
        worker.stdin.close()
        if worker.wait(timeout=8)!=0: raise RuntimeError('Synthetic database fixture did not close cleanly')

if __name__ == '__main__':
    main()
