"""Synthetic browser regressions for narrow director working rights."""
import os
from playwright.sync_api import sync_playwright
from aho_skud_availability_browser import expand
from company_dashboard_browser import fixture_page, ROOT

AHO = r"""
(mode)=>{
 const role=mode==='viewer'?'company_director_readonly':'company_director';
 const user={id:5,roles:[{name:role}],crmReadOnly:mode==='read-only'};
 const rows={crm_aho_routines:[{id:1,title:'Fixture routine',period:'monthly',day:1,next_on:'2026-12-25',active:true}],
 crm_aho_fire:[{id:2,object_name:'Fixture A',tenant:'Synthetic',issued_on:'2026-12-25',status:'sent'}],
 crm_aho_mail:[{id:3,kind:'out',reg_on:'2026-12-25',subject:'Fixture mail',status:'registered'}],
 crm_aho_cars:[{id:4,name:'Fixture car',active:true}],crm_aho_expenses:[{id:5,title:'Fixture bill',status:'new',amount:3}],crm_aho_poa:[{id:6,to_whom:'Fixture person',status:'active'}]};
 const actions={};
 if(mode!=='denied') for(const coll of ['crm_aho_routines','crm_aho_fire','crm_aho_mail','crm_aho_cars'])for(const action of ['create','update']) actions[coll+':'+action]={};
 const root=document.querySelector('main');window.writes=[];localStorage.setItem('NOCOBASE_TOKEN','synthetic');
 window.fetch=async()=>new Response(JSON.stringify({data:user}),{headers:{'Content-Type':'application/json'}});
 window.ctx={element:root,render:html=>root.innerHTML=html,api:{auth:{role},resource:coll=>({create:async input=>{writes.push({coll,action:'create',input});rows[coll].push({...input.values,id:99});return {data:{data:rows[coll].slice(-1)}}},update:async input=>{writes.push({coll,action:'update',input});Object.assign(rows[coll].find(r=>r.id===input.filterByTk),input.values);return {data:{data:[]}}}}),request:async({url})=>{
 if(url==='roles:check')return {data:{data:{actions,resources:['app_settings','crm_aho_files','crm_sick_leaves'],strategy:{actions:[]}}}};
 if(url==='crmAhoPoa:options')return {data:{data:{ready:true,canIssue:false,templates:[]}}};
 return {data:{data:rows[url.split(':')[0]]||[]}};
 }}}
}
"""
IT = r"""
(mode)=>{
 const role=mode==='viewer'?'company_director_readonly':'company_director',root=document.querySelector('main');
 const rows=[{id:1,title:'Fixture journal',kind:'incident',status:'open',work_on:'2026-12-25',summary:'Fixture'}];
 window.writes=[];localStorage.setItem('NOCOBASE_TOKEN','synthetic');window.ctx={element:root,render:html=>root.innerHTML=html,api:{auth:{role},request:async()=>({data:{data:{id:5,roles:[{name:role}],crmReadOnly:mode==='read-only'}}}),resource:()=>({list:async()=>({data:{data:rows}}),create:async input=>{writes.push(input);rows.push({...input.values,id:2})}})}};
}
"""

def page_for(browser, fixture, mode, source):
    page=browser.new_page(viewport={'width':1280,'height':850});page.set_default_timeout(5000);errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><meta charset=utf-8><main></main>'))
    page.goto('http://director-fixture.test/admin/dashpage01')
    page.evaluate(fixture,mode)
    page.add_script_tag(content='(async()=>{'+expand(source)+'})()')
    return page,errors


def aho(browser):
    for mode in ('working','read-only','denied','viewer'):
        page,errors=page_for(browser,AHO,mode,'src/crm-aho.js')
        page.locator('[data-tab=routines]').wait_for();page.locator('[data-tab=routines]').click()
        create=page.locator('[data-act=newroutine]');assert create.is_visible()==(mode=='working'),mode
        if mode=='working':
            create.click();page.locator('.hr-modal [data-v=title]').fill('Synthetic new routine')
            assert page.locator('.hr-modal [data-fup]').count()==0
            page.locator('.hr-modal [data-save]').click();page.locator('.hr-modal').wait_for(state='detached')
            assert page.evaluate('writes.length')==1
        for tab,record,field in (('routines','routine:1','title'),('fire','fire:2','tenant'),('mail','mail:3','subject'),('cars','car:4','name'),('money','exp:5','title'),('poa','poa:6','to_whom')):
            if tab!='routines':
                page.locator('[data-tab=home]').click();page.locator('[data-tab='+tab+']').click()
            page.locator('[data-rec="'+record+'"]').click();modal=page.locator('.hr-modal');modal.wait_for()
            allowed=mode=='working' and tab in ('routines','fire','mail','cars')
            assert modal.locator('[data-v='+field+']').is_enabled()==allowed,(mode,tab)
            assert modal.locator('[data-save]').is_visible()==allowed,(mode,tab)
            assert modal.locator('[data-del],[data-fup]').count()==0,(mode,tab)
            if allowed:
                modal.locator('[data-v='+field+']').fill('Synthetic edit');modal.locator('[data-save]').click();modal.wait_for(state='detached')
            else: modal.locator('.hr-x').first.click()
        assert page.evaluate('writes.length')==(5 if mode=='working' else 0),(mode,page.evaluate('writes'))
        assert not errors,(mode,errors);page.close()


def it(browser):
    for mode in ('working','read-only','viewer'):
        page,errors=page_for(browser,IT,mode,'src/it-dashboard.js')
        page.locator('[data-it-section]').first.wait_for();button=page.locator('[data-it-add]')
        assert button.is_visible()==(mode=='working'),mode
        if mode=='working':
            button.click();page.locator('input[name=title]').fill('Synthetic IT entry');page.locator('textarea[name=summary]').fill('Synthetic result');page.locator('[data-it-form] button[type=submit]').click()
            page.wait_for_function('writes.length===1')
            assert set(page.evaluate('Object.keys(writes[0].values)'))=={'title','kind','status','work_on','affected','summary'}
        else: assert page.evaluate('writes.length')==0
        assert not errors,(mode,errors);page.close()


def company(browser):
    code=(ROOT/'src/dashboard.js').read_text()
    for mode in ('working','read-only','denied'):
        # Fixture auth changes are injected before dashboard starts (no live/API access).
        from company_dashboard_browser import FIXTURE
        page=browser.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main id="fixture-root"></main>'))
        page.goto('http://company-fixture.test/admin/dashpage01');page.evaluate(FIXTURE)
        page.evaluate("""(mode)=>{fixture.role.role='company_director'; window.writes=[];
          ctx.api.request=async()=>({data:{data:{id:5,crmReadOnly:mode==='read-only',roles:[{name:'company_director'}]}}});
          const can=window.crmCanRequest;window.crmCanRequest=(c,a)=>a==='update'&&mode==='denied'?Promise.resolve(false):can(c,a);
          const resource=ctx.api.resource;ctx.api.resource=c=>({...resource(c),update:async input=>writes.push({c,input})});}""",mode)
        page.add_script_tag(content=(ROOT/'src/_crm-plan.js').read_text()+'\n'+(ROOT/'src/_crm-dashboard-pdf.js').read_text()+'\n'+code.replace('// @include src/_crm-loading-shapes.js',(ROOT/'src/_crm-loading-shapes.js').read_text()))
        page.locator('[data-obj-card="Fixture A"]').wait_for();page.locator('[data-obj-card="Fixture A"]').click()
        edit=page.locator('[data-edit-area]');assert edit.is_visible()==(mode=='working'),mode
        if mode=='working':
            edit.click();page.locator('.dash-area-input').fill('120');page.locator('.dash-area-input').press('Enter');page.wait_for_function('writes.length===1')
            assert page.evaluate('writes[0]')=={'c':'contract_objects','input':{'filterByTk':1,'values':{'total_area':120}}}
        assert not errors,(mode,errors);page.close()


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
        aho(browser);it(browser);company(browser);browser.close()
    print('10 synthetic director working/read-only/denied dashboard cases passed')

if __name__=='__main__':main()
