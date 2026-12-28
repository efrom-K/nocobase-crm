"""Touch browser, real shared bell block, fully synthetic and intercepted NocoBase API."""
import os
import time
import json
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
JS=(ROOT/'src/_crm-loading-shapes.js').read_text()+'\n'+(ROOT/'src/_crm-bell.js').read_text()
ORIGIN='https://notification-fixture.test'


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROME_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),args=['--disable-background-networking'])
        def fixture(width,native,touch=True,meeting=False):
            c=browser.new_context(viewport={'width':width,'height':750},has_touch=touch,is_mobile=touch)
            page=c.new_page();page.set_default_timeout(5000)
            now=int(time.time()*1000)
            def row(i,source='A',received=None):
                return {'id':source+str(i),'title':source+' synthetic '+str(i),'content':'Synthetic only',
                        'status':'unread','receiveTimestamp':now-60000-i if received is None else received,
                        'channelName':'status','options':{'url':'/admin/tskpage01'}}
            data={'a':[row(i) for i in range(125)],'b':[row(1,'B')],'failed':False,'hang':False,'newer':False}
            if meeting:
                data['a']=[dict(row(1),title='Ответ на приглашение',channelName='tasks',options={'url':'/admin/meetpage01?meeting=77'})]
            writes=[];held=[];fail=[];calls=[]
            page.on('pageerror',lambda e:fail.append(str(e)))
            def route(r):
                uri=urlparse(r.request.url)
                if uri.netloc!='notification-fixture.test': fail.append('Outbound: '+uri.netloc);r.abort();return
                if uri.path.startswith('/admin/'):
                    header='<button type="button" id="native" aria-label="Уведомления"><span class="ant-badge"><span class="anticon-bell">К</span></span></button>' if native else ''
                    r.fulfill(content_type='text/html',body='<meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>КН CRM</title>'+header+'<nav><div class="ant-menu-item">Задачи</div><div class="ant-menu-item">Совещания</div></nav>');return
                account=(r.request.headers.get('authorization') or '').replace('Bearer fixture-','')
                assert account in ['a','b'],account
                params=parse_qs(uri.query)
                filt=json.loads(params.get('filter',['{}'])[0]);calls.append((uri.path,account,filt))
                rows=data[account]
                if uri.path=='/api/auth:check': body={'data':{'id':1 if account=='a' else 2}}
                elif uri.path=='/rqsvc/messenger/unread': body={'count':7,'hasRead':True}
                elif uri.path=='/api/myInAppMessages:count': body={'data':{'count':sum(m['status']=='unread' for m in rows)}}
                elif uri.path=='/api/myInAppMessages:list':
                    selected=[m for m in rows if m['status']=='unread' and m['receiveTimestamp']>=filt.get('receiveTimestamp',{}).get('$gte',0) and m['id'] in filt.get('id',{}).get('$in',[m['id']])]
                    offset=int(params.get('offset',['0'])[0]);limit=int(params.get('limit',['20'])[0]);body={'data':{'messages':selected[offset:offset+limit]}}
                elif uri.path=='/api/notificationInAppMessages:updateMyOwn':
                    assert r.request.method=='POST' and r.request.post_data_json=={'status':'read'},r.request.post_data
                    if meeting and 'filterByTk' in params:
                        assert params['filterByTk']==['A1']
                        rows[0]['status']='read';writes.append((account,'A1'));r.fulfill(status=204);return
                    assert set(filt)=={'status','receiveTimestamp'} and filt['status']=='unread',filt
                    cutoff=filt['receiveTimestamp']['$lte'];assert isinstance(cutoff,int)
                    writes.append((account,cutoff))
                    if data['hang']:held.append(r);return
                    if data['failed']: r.fulfill(status=503,json={});return
                    if data['newer']:
                        data['newer']=False;new=row(200,received=cutoff+1);new['title']='Fresh after click';rows.append(new)
                    for entry in rows:
                        if entry['status']=='unread' and entry['receiveTimestamp']<=cutoff: entry['status']='read'
                    r.fulfill(status=204);return
                else: fail.append('Unexpected path '+uri.path);r.abort();return
                r.fulfill(json=body)
            page.route('**/*',route);page.goto(ORIGIN+'/admin/dashboard')
            page.evaluate("""() => {
              localStorage.setItem('NOCOBASE_TOKEN','fixture-a');
              window.nativeOpens=0; document.querySelector('#native')?.addEventListener('click',()=>nativeOpens++);
              window.fixtureTimers=[]; window.setInterval=(cb,ms)=>(fixtureTimers.push({cb,ms}),fixtureTimers.length);
              window.tick=ms=>fixtureTimers.find(t=>t.ms===ms)?.cb();
              window.switchSession=account=>{localStorage.setItem('NOCOBASE_TOKEN','fixture-'+account);window.dispatchEvent(new StorageEvent('storage',{key:'NOCOBASE_TOKEN'}));};
            }""")
            page.add_script_tag(content=JS)
            expect(page).to_have_title('(1) КН CRM' if meeting else '(99+) КН CRM')
            assert page.evaluate('fixtureTimers.map(t=>t.ms).sort((a,b)=>a-b)')==[250,1500,4000,15000]
            return c,page,data,writes,held,fail,calls
        c,p,data,writes,held,fail,calls=fixture(320,False)
        floating=p.locator('#crm-notice-bell');pane=p.get_by_role('region',name='Уведомления');bulk=p.get_by_role('button',name='Прочитать все')
        floating.tap();expect(bulk).to_be_enabled();expect(pane.locator('.crm-notice-item')).to_have_count(125)
        assert bulk.bounding_box()['height']>=44 and pane.bounding_box()['width']<=320
        data['failed']=True;bulk.tap();expect(pane.get_by_role('status')).to_contain_text('Не удалось');expect(bulk).to_be_enabled()
        assert len(writes)==1 and sum(n['status']=='unread' for n in data['a'])==125
        expect(p).to_have_title('(99+) КН CRM')
        data['failed']=False;data['newer']=True;bulk.tap()
        expect(p).to_have_title('(1) КН CRM')
        expect(pane.locator('.crm-notice-item')).to_have_count(1)
        expect(pane.get_by_text('Fresh after click')).to_be_visible()
        assert len(writes)==2 and len(data['a'])==126 and all(n['status']=='read' for n in data['a'][:-1])
        assert data['b'][0]['status']=='unread'
        expect(p.locator('.crm-menu-badge')).to_have_text('1')
        bulk.tap();expect(p).to_have_title('КН CRM');expect(pane.get_by_role('status')).to_have_text('Нет непрочитанных уведомлений');expect(bulk).to_be_disabled()
        expect(p.locator('.crm-menu-badge')).to_have_count(0)
        p.keyboard.press('Escape');expect(pane).to_be_hidden();assert p.evaluate('document.activeElement.id')=='crm-notice-bell'
        assert len(writes)==3 and not fail,fail
        c.close()
        c,p,data,writes,held,fail,calls=fixture(390,True)
        native=p.locator('#native');expect(p.locator('#crm-notice-bell')).to_be_hidden()
        native.tap();bulk=p.get_by_role('button',name='Прочитать все');expect(bulk).to_be_enabled()
        assert p.evaluate('nativeOpens')==0
        data['hang']=True
        with p.expect_request(lambda r:'notificationInAppMessages:updateMyOwn?' in r.url):bulk.tap()
        expect(bulk).to_be_disabled();expect(p.get_by_role('region',name='Уведомления').get_by_role('status')).to_contain_text('Отмечаю')
        p.evaluate("switchSession('b')");expect(p.get_by_role('region',name='Уведомления')).to_be_hidden();expect(p).to_have_title('(1) КН CRM')
        assert len(held)==1
        held.pop().fulfill(status=204)
        expect(p).to_have_title('(1) КН CRM')
        assert len(writes)==1 and writes[0][0]=='a' and data['b'][0]['status']=='unread' and not fail,fail
        native.tap();expect(p.get_by_text('B synthetic 1')).to_be_visible();expect(p.get_by_text('A synthetic 0')).to_have_count(0)
        c.close()
        c,p,data,writes,held,fail,calls=fixture(1120,True,False)
        p.locator('#native').click();assert p.evaluate('nativeOpens')==1
        expect(p.get_by_role('region',name='Уведомления')).to_have_count(0)
        assert not writes and not fail,fail
        c.close()
        c,p,data,writes,held,fail,calls=fixture(390,True,meeting=True)
        expect(p.locator('.ant-menu-item').filter(has_text='Совещания').locator('.crm-menu-badge')).to_have_text('1')
        p.locator('#native').tap()
        p.get_by_role('region',name='Уведомления').get_by_role('button',name='Ответ на приглашение',exact=False).tap()
        expect(p).to_have_url(ORIGIN+'/admin/meetpage01?meeting=77')
        assert writes==[('a','A1')] and data['a'][0]['status']=='read' and not fail,fail
        c.close();browser.close()
        print('PASS 320/390 touch inbox and native/floating entry; 125+ notification snapshot, 204, failure retry, newer unread, logout race, section/title counts, desktop pass-through; no new timers')

if __name__=='__main__':main()
