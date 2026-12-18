"""Cold loading of six real CRM workspace blocks with never-resolving synthetic reads."""
import os
import re
from playwright.sync_api import sync_playwright
from card_conversations_browser import ROOT, SHELL, source

CASES = {'tasks':'list', 'requests':'list', 'hr':'list', 'aho':'dashboard',
         'meetings':'calendar', 'calendar':'list'}
ORIGIN = 'https://crm-fixture.test/admin/fixture'
HOLD = '''
const wait=()=>new Promise(()=>{});
ctx.api.request=wait;ctx.api.resource=()=>({list:wait,get:wait});window.fetch=wait;
'''


def code(key):
    if key != 'calendar':
        return source(key)
    blocks = {'src/_crm-loading-shapes.js','src/_crm-calendar-view.js'}
    return re.sub(r'^// @include (\S+)[ \t]*$', lambda m:(ROOT / m[1]).read_text() if m[1] in blocks else '',
                  (ROOT / 'src/calendar.js').read_text(),flags=re.M)


def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'), args=['--no-sandbox'])
        for width in (320,390,1120):
            for key,kind in CASES.items():
                ctx=browser.new_context(viewport={'width':width,'height':820}, reduced_motion='reduce')
                ctx.route('**/*',lambda route:route.fulfill(content_type='text/html',body='<meta charset=utf-8><main></main>')
                          if route.request.url==ORIGIN else route.abort())
                page=ctx.new_page()
                errors=[]
                page.on('pageerror',lambda error: errors.append(str(error)))
                page.goto(ORIGIN)
                page.add_script_tag(content="(async mode=>{"+SHELL+HOLD+code(key)+"\n})('reader');")
                shell=page.locator(f'[data-kn-sk="{kind}"]')
                shell.wait_for(timeout=4000)
                shell.locator('.knsk-band').first.wait_for(timeout=4000)
                assert shell.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1'),(key,width)
                assert not errors,(key,width,errors)
                ctx.close()
        browser.close()
    print('18 cold workspace cases passed at 320/390/1120')

if __name__=='__main__': run()
