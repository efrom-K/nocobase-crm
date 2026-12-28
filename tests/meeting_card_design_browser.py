"""Synthetic-only meeting card visual regression; optional screenshot directory."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from card_conversations_browser import SHELL,source

RICH = '''Object.assign(mtData.meeting,{title:'Планирование работы — тест',id:5,agenda:'Согласовать план работ и сроки исполнения.',protocol_owner:2});
Object.assign(mtData,{canManage:true,canProtocol:true,canPersonal:true,canTask:true,protocolOwnerName:'Тест Два',personalProtocols:[{author_id:2,author_name:'Тест Два',body:'Проверить задачи и сроки.',updated:date}],protocolAudit:[{actor_name:'Тест Два',action:'assign',new_owner:2,created:date}]});
mtData.people.push({user_id:1,name:'Тест Один',response:'yes'});
'''

def run(browser,width,baseline=None):
    page=browser.new_page(viewport={'width':width,'height':820 if width<851 else 1000})
    errs=[];page.on('pageerror',lambda e:errs.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><style>body{margin:0;font:14px -apple-system,BlinkMacSystemFont,Arial,sans-serif}</style><main></main>'))
    page.goto('https://crm-fixture.test/admin/meetpage01?meeting=5')
    page.add_script_tag(content="(async (mode)=>{"+SHELL+RICH+source('meetings',baseline=baseline)+"})('writer');")
    expect(page.locator('[data-card]')).to_be_visible(timeout=5000)
    expect(page.locator('[data-form=protocol]')).to_have_count(1)
    if not baseline:
        assert page.locator('[data-response=yes]').get_attribute('aria-pressed')=='true'
        assert page.locator('[data-mt-call]').evaluate("el=>getComputedStyle(el).boxShadow")=='none'
        assert page.locator('.tk-card-data').evaluate("el=>el.scrollWidth<=el.clientWidth+1")
    output=os.getenv('MEETING_CARD_SCREENSHOTS')
    if output:page.screenshot(path=str(Path(output)/f'{"before" if baseline else "after"}-{width}.png'))
    if width<851:
        page.locator('[data-mt-pane=chat]').click();expect(page.locator('.crm-card-chat')).to_be_visible()
        assert page.locator('[data-cc-thread]').evaluate('e=>e.getBoundingClientRect().width>180')
        if output:page.screenshot(path=str(Path(output)/f'{"before" if baseline else "after"}-{width}-chat.png'))
    assert not errs,errs
    page.close()

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_BIN'),headless=True)
        for width in (320,390,1440):
            if os.getenv('MEETING_CARD_BASELINE'):run(browser,width,os.environ['MEETING_CARD_BASELINE'])
            run(browser,width)
        browser.close()
    print('PASS meeting card 320/390/1440, form, selected response, shadowless buttons, no overflow, mobile chat')
