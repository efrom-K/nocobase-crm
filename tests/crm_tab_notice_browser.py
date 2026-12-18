"""Exercise the shared CRM bell and tab title using only synthetic browser responses."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
BELL=(ROOT/'src/_crm-bell.js').read_text()
RTC=(ROOT/'src/_crm-calls.js').read_text().split('  let titleTimer =',1)[1].split('  // ---------- медиа ----------',1)[0]
MAIL=next(line.strip() for line in (ROOT/'src/mail.js').read_text().splitlines()
          if line.strip()=='if (window.crmTabNoticeTitle) window.crmTabNoticeTitle.setMailTitle();')
ORIGIN='https://title-fixture.test'


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), args=['--disable-background-networking'])
        page=browser.new_page(); page.set_default_timeout(4000)
        failures=[]; calls=[]; unread=[{'id':'synthetic', 'channelName':'messenger','title':'Not a title', 'content':'Do not display', 'options':{'url':'/admin/msgspage01'}}]
        state={'count':3,'code':200,'hold':False}; held=[]
        page.on('pageerror',lambda e:failures.append(str(e)))
        def route(r):
            uri=urlparse(r.request.url)
            if uri.netloc!='title-fixture.test':
                failures.append('Unexpected external request '+uri.netloc);r.abort();return
            if uri.path.startswith('/admin/'):
                r.fulfill(content_type='text/html', body='<meta charset=utf-8><title>КН CRM</title><body>Fixture</body>');return
            endpoint=uri.path
            calls.append((endpoint,r.request.headers.get('authorization')))
            if endpoint=='/api/auth:check': body={'data':{'id':2 if calls[-1][1]=='Bearer fixture-b' else 1}}
            elif endpoint=='/rqsvc/messenger/unread': body={'count':7,'hasRead':True}
            elif endpoint=='/api/myInAppMessages:list': body={'data':{'messages':[] if 'offset=' in uri.query else unread}}
            elif endpoint=='/api/myInAppMessages:count':
                if state['hold']:
                    held.append(r);return
                r.fulfill(status=state['code'],json={'data':{'count':state['count']}});return
            else:
                failures.append('Unexpected fixture request '+endpoint);r.abort();return
            r.fulfill(json=body)
        page.route('**/*',route)
        page.goto(ORIGIN+'/admin/dashboard')
        page.evaluate("""() => {
          localStorage.setItem('NOCOBASE_TOKEN','fixture-a');
          window.fixtureTimers=[];
          window.setInterval=(cb,ms)=>(fixtureTimers.push({cb,ms,active:true}),fixtureTimers.length);
          window.clearInterval=(id)=>{fixtureTimers[id-1].active=false};
          window.tick = ms=>fixtureTimers.find(t=>t.active&&t.ms===ms)?.cb();
          window.setTabHidden = hidden=>{Object.defineProperty(document,'hidden',{value:hidden,configurable:true}); document.dispatchEvent(new Event('visibilitychange'));};
          window.fakeSession=token=>{localStorage.setItem('NOCOBASE_TOKEN',token); window.dispatchEvent(new StorageEvent('storage',{key:'NOCOBASE_TOKEN'}));};
        }""")
        page.add_script_tag(content=BELL)
        expect(page).to_have_title('(3) КН CRM')
        assert len([x for x in calls if x[0]=='/api/myInAppMessages:count'])==1
        assert page.evaluate('fixtureTimers.map(t=>t.ms).sort((a,b)=>a-b)')==[250,1500,4000,15000]
        assert any(p=='/rqsvc/messenger/unread' for p,_ in calls)
        page.add_script_tag(content=BELL)
        assert page.evaluate('fixtureTimers.map(t=>t.ms).sort((a,b)=>a-b)')==[250,1500,4000,15000]
        page.evaluate("history.pushState({},'', '/admin/report'); document.title='(2024) Отчёт'; tick(1500)")
        expect(page).to_have_title('(3) (2024) Отчёт')
        state['count']=0;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('(2024) Отчёт')
        state['count']=127;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('(99+) (2024) Отчёт')
        page.evaluate("history.pushState({},'', '/admin/mailpage01'); " + MAIL)
        expect(page).to_have_title('(99+) Почта')
        page.evaluate("history.pushState({},'', '/admin/report'); tick(1500)")
        expect(page).to_have_title('(99+) (2024) Отчёт')
        page.add_script_tag(content="(() => {const W=window,tok=()=>localStorage.getItem('NOCOBASE_TOKEN'); let titleTimer ="+RTC+"; window.startCallTitle=flashTitle; window.stopCallTitle=stopFlash;})();")
        page.evaluate("startCallTitle('☎ Тестовый вызов'); tick(900)")
        expect(page).to_have_title('☎ Тестовый вызов')
        state['count']=2;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('☎ Тестовый вызов')
        page.evaluate('stopCallTitle()')
        expect(page).to_have_title('(2) (2024) Отчёт')
        before=sum(x[0]=='/api/myInAppMessages:count' for x in calls)
        page.evaluate('setTabHidden(true); tick(15000)')
        expect(page).to_have_title('• (2024) Отчёт')
        assert sum(x[0]=='/api/myInAppMessages:count' for x in calls)==before
        unread.clear();page.evaluate('tick(15000)')
        expect(page).to_have_title('(2024) Отчёт')
        state['count']=5;page.evaluate('setTabHidden(false)')
        expect(page).to_have_title('(5) (2024) Отчёт')
        state['hold']=True
        with page.expect_request(lambda r:r.url.endswith('myInAppMessages:count')):
            page.evaluate('() => {window.inflightTitle = crmRefreshNotificationPopups();}')
        page.wait_for_function("document.title.startsWith('(5)')")
        page.evaluate("fakeSession('fixture-b')")
        expect(page).to_have_title('(2024) Отчёт')
        assert len(held)==1
        held.pop().fulfill(json={'data':{'count':89}})
        page.evaluate('inflightTitle')
        expect(page).to_have_title('(2024) Отчёт')
        state['hold']=False;state['count']=6;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('(6) (2024) Отчёт')
        state['code']=403;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('(2024) Отчёт')
        state['code']=200;page.evaluate('crmRefreshNotificationPopups()')
        expect(page).to_have_title('(6) (2024) Отчёт')
        page.evaluate("localStorage.removeItem('NOCOBASE_TOKEN'); history.pushState({},'', '/signin');tick(1500)")
        expect(page).to_have_title('(2024) Отчёт')
        assert not failures,failures
        browser.close()
        print('PASS stock count; no double counting or extra polling; SPA/mail/call; hidden fallback; account race; authentication rejection/logout')

if __name__=='__main__':main()
