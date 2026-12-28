"""Synthetic inbox, actual meeting UI. No external traffic or real notifications."""
import os
from playwright.sync_api import sync_playwright,expect
from card_conversations_browser import SHELL,source

FIXTURE=r"""
mtData.meeting.day=new Date(Date.now()+3*3600000).toISOString().slice(0,10);
fx.notices.push({id:101,title:'Новое совещание',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=5'},status:'unread'},
{id:102,title:'Совещание перенесено',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=5'},status:'unread'},
{id:103,title:'Новое совещание',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=6'},status:'unread'},
{id:104,title:'Задача по совещанию',channelName:'tasks',options:{url:'/admin/meetpage01?meeting=5'},status:'unread'});
const fixtureFetch=window.fetch;
window.fetch=(url,options)=>String(url).startsWith('/rqsvc/meetings?from=')?Promise.resolve(json({meetings:[mtData.meeting],canCreate:false})):fixtureFetch(url,options);
"""

def check(browser,direct):
    page=browser.new_page(viewport={'width':390,'height':820});errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<main></main>'))
    page.goto('https://crm-fixture.test/admin/meetpage01'+('?meeting=5' if direct else ''))
    page.add_script_tag(content="(async(mode)=>{"+SHELL+FIXTURE+source('meetings')+"})('writer');")
    if not direct:
        page.locator('[data-view=agenda]').click()
        page.locator('[data-meeting="5"]').first.click()
    expect(page.locator('.mt-card-meta')).to_be_visible()
    page.wait_for_function('fx.noticeReads.includes(101)&&fx.noticeReads.includes(102)')
    assert page.evaluate('!fx.noticeReads.includes(100)&&!fx.noticeReads.includes(103)&&!fx.noticeReads.includes(104)')
    page.locator('[data-mt-pane=chat]').click()
    page.wait_for_function('fx.noticeReads.includes(100)')
    assert page.evaluate('!fx.noticeReads.includes(103)&&!fx.noticeReads.includes(104)')
    assert not errors,errors
    page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),headless=True)
        check(b,True);check(b,False);b.close()
    print('PASS card notices: deep link and calendar click, unrelated unread, separate mobile chat receipt')
