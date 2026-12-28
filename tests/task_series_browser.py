"""Desktop/narrow tests of the shipped tasks entry point against a synthetic CRM environment.
CHROMIUM_BIN=/path/to/chrome python3 tests/task_series_browser.py
"""
import os
from playwright.sync_api import sync_playwright
from card_conversations_browser import SHELL, source

FIXTURE = r"""
if (mode === 'director') { me.roles = [{name:'company_director'}]; ctx.api.auth.role='company_director'; }
if (mode === 'director-readonly') { me.roles = [{name:'company_director_readonly'}]; ctx.api.auth.role='company_director_readonly'; }
if (mode === 'readonly') me.roles = [{name:'crm_readonly'}];
rec.author_id = 2; rec.controller_id = 2; rec.executor_id = 1;
if (mode === 'observer') { rec.author_id = 1; rec.controller_id = 1; rec.observers = [me]; }
rec.status = 'closed'; rec.result = 'Предыдущий результат';
const records = [rec], base = ctx.api.resource;
ctx.api.resource = key => key === 'crm_tasks' ? {
    list: async() => ({data:{data:records}}),
    create: async({values}) => {
        const row = {...values, id:15};
        records.push(row); fx.single = row;
        return {data:{data:row}};
    },
    update: async() => { throw Error('Should use the participant action'); }
} : key === 'task_notifications' ? { create: async() => ({}) } : base(key);
const agent = window.fetch;
window.fetch = async (path,options={})=>{
    if (path !== '/rqsvc/task-action') return agent(path,options);
    const input=JSON.parse(options.body); fx.sent.push(input);
    if(input.action === 'series') {
        if(fx.fail) { fx.fail = false; return json({error:'Повторите отправку'},502); }
        records.push({...input.task,id:23,source:'crm:series:monthly:1:3:'+input.key});
        return json({id:23,count:input.count});
    }
    if(input.action === 'reopen') {
        rec.status = 'in_work';
        return json({status:rec.status,closed_at:null,done_at:null});
    }
    return json({});
};
"""

def check(browser, width, mode):
    page = browser.new_page(viewport={'width':width,'height':800})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><style>body{margin:0}</style><main></main>'))
    page.goto('https://crm-fixture.test/admin/tskpage01?open=task:5')
    page.set_default_timeout(4000)
    try:
        page.add_script_tag(content="(async (mode) => {"+SHELL.replace("l:'Обычная',c:", "l:'Обычная',d:2,c:")+FIXTURE+source('tasks')+"\n})('"+mode+"');")
        page.locator('[data-tk-card]').wait_for()
        reopen = page.get_by_role('button',name='Вернуть в работу',exact=True)
        if mode=='director-readonly':
            assert not page.locator('[data-act="new"]').count()
            return
        if mode=='director':
            page.locator('[data-tk-card] .tk-x').click()
            page.locator('[data-act="new"]').click()
            page.locator('[data-n="title"]').fill('Задача директора')
            page.locator('[data-n="executor"]').click()
            page.locator('[data-person-picker]:has([data-n="executor"]) [data-key="u1"]').click()
            page.locator('[data-save]').click()
            page.locator('[data-open="15"]').wait_for()
            assert page.evaluate("fx.single.author_id===2 && fx.single.executor_id===1")
            assert page.evaluate("fx.sent.some(v=>v.action==='event' && v.role==='company_director' && v.kind==='create' && v.notifyCreated===true)")
            return
        if mode!='writer':
            assert not reopen.count()
            return
        reopen.click()
        page.locator('[data-go-a]').click()
        assert not page.evaluate('fx.sent.length')
        page.locator('[data-actbox] [data-in]').fill('Исправить дату')
        page.locator('[data-go-a]').click()
        page.locator('[data-a="reopen"]').wait_for(state='detached')
        assert page.evaluate('fx.sent[0]') == dict(action='reopen', id=5, role='team',status='closed',reason='Исправить дату')
        assert page.get_by_text('Предыдущий результат').is_visible()
        page.locator('[data-tk-card] .tk-x').click()
        page.locator('[data-act="new"]').click()
        page.locator('[data-n="title"]').fill('Контроль исполнения')
        page.locator('[data-n="executor"]').click()
        page.locator('[data-person-picker]:has([data-n="executor"]) [data-key="u1"]').click()
        repeat = page.locator('[data-n="repeat"]')
        count = page.locator('[data-n="count"]')
        assert repeat.input_value() == 'no' and not count.is_visible()
        assert repeat.locator('option').count() == 6
        repeat.select_option('monthly')
        assert count.is_visible()
        assert page.locator('.tk-box').evaluate('(el)=>el.scrollWidth <= el.clientWidth+1')
        page.locator('[data-n="due_date"]').fill('')
        page.locator('[data-save]').click()
        assert page.evaluate('fx.sent.length')==1
        page.locator('[data-n="due_date"]').fill('2028-01-31')
        count.fill('25')
        page.locator('[data-save]').click()
        assert page.evaluate('fx.sent.length')==1
        count.fill('3')
        page.evaluate('fx.fail=true')
        page.locator('[data-save]').click()
        page.get_by_role('button',name='Повторить отправку').click()
        page.locator('[data-open="23"]').wait_for()
        a,b = page.evaluate('fx.sent.slice(1)')
        assert a==b and a['repeat']=='monthly' and a['count']==3 and a['task']['executor_id']==1
        assert 'Каждый месяц · 1 из 3' in page.locator('[data-open="23"]').inner_text()
        page.locator('[data-act="new"]').click()
        page.locator('[data-n="title"]').fill('Разовая задача')
        page.locator('[data-n="executor"]').click()
        page.locator('[data-person-picker]:has([data-n="executor"]) [data-key="u1"]').click()
        page.locator('[data-due=""]').click()
        page.locator('[data-save]').click()
        page.locator('[data-open="15"]').wait_for()
        assert page.evaluate("fx.single.source==='crm' && fx.single.due_date===null")
    finally:
        page.close()
        assert not errors,errors

if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),headless=True)
        for width in (320,1120):
            for mode in ('writer','readonly','observer','director','director-readonly'):
                check(browser,width,mode)
                print('PASS',width,mode)
        browser.close()
