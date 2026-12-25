"""Synthetic request fixtures for director finance/attendance/owner-only POA UI."""
import os
from playwright.sync_api import sync_playwright
from aho_skud_availability_browser import expand

FIXTURE=r"""
(mode)=>{
 const role=mode==='viewer'?'company_director_readonly':'company_director';
 const user={id:5,roles:[{name:role}],crmReadOnly:mode==='read-only'};
 const enabled=mode==='writable'||mode==='not-approver';
 const realDate=Date,instant=new Date('2026-12-25T12:00:00+03:00');window.Date=class extends realDate{constructor(...a){super(...(a.length?a:[instant.getTime()]));}static now(){return instant.getTime();}};
 const root=document.querySelector('main'), rows={crm_aho_expenses:[{id:1,title:'Synthetic invoice',status:'approval',amount:3},{id:2,title:'Synthetic paid invoice',status:'approved',amount:4}],
 crm_aho_poa:[{id:10,number:'F-1',to_whom:'Fixture owner',status:'awaiting_signature',legal_entity_id:1,issued_on:'2026-12-25',valid_until:'2027-01-02',poa_ends_at:'2027-01-02T18:00:00+03:00',poa_can_print:enabled},{id:11,number:'F-2',to_whom:'Fixture unrelated',status:'awaiting_signature',legal_entity_id:1,issued_on:'2026-12-25',valid_until:'2027-01-02',poa_ends_at:'2027-01-02T18:00:00+03:00',poa_can_print:false}],
 crm_legal_entities:[{id:1,name:'Synthetic company'}],crm_employees:[{id:1,full_name:'Synthetic employee',work_schedule:'09:00-18:00',status:'active'}],crm_skud_cards:[{id:1,employee_id:1,skud_name:'Synthetic employee',card:'fixture-card'}],crm_skud_events:[{day:'2026-12-25',time:'09:00',card:'fixture-card',kind:'card'}],crm_skud_marks:[]};
 localStorage.setItem('NOCOBASE_TOKEN','synthetic-session');window.operations=[];
 window.fetch=async()=>new Response(JSON.stringify({data:user}),{headers:{'Content-Type':'application/json'}});
 window.ctx={element:root,render:html=>root.innerHTML=html,api:{auth:{role},resource:coll=>({list:async()=>({data:{data:rows[coll]||[]}}),update:async()=>{throw Error('generic update forbidden '+coll)},create:async()=>{throw Error('generic create forbidden '+coll)},destroy:async()=>{throw Error('generic destroy forbidden '+coll)}}),request:async({url,data,params})=>{
 if(url==='roles:check')return {data:{data:{actions:{},resources:['app_settings','crm_aho_files','crm_sick_leaves'],strategy:{actions:[]}}}};
 if(url==='crmDirectorAho:options')return {data:{data:{expenseWorkflow:enabled,skudCorrection:enabled,canApprove:mode==='writable'}}};
 if(url==='crmAhoPoa:options')return {data:{data:{ready:true,canIssue:enabled,canSign:enabled,canUseRosterPassport:false,templates:[]}}};
 if(url==='crmDirectorAho:expenseStep'){operations.push({url,data});const x=rows.crm_aho_expenses.find(r=>r.id===data.id);x.status={approve:'approved',paid:'paid'}[data.step];return {data:{data:{id:x.id,status:x.status}}};}
 if(url==='crmDirectorAho:skudMark'){operations.push({url,data});const record={id:1,employee_id:data.employeeId,day:data.day,...data.changes};rows.crm_skud_marks=[record];return {data:{data:record}};}
 if(url==='crmAhoPoa:roster')return {data:{data:[]}};
 if(url.startsWith('crmAhoPoa:')){operations.push({url,data});throw Error('No issuance, signing, revoke or Word in this fixture');}
 return {data:{data:rows[url.split(':')[0]]||[]}};
 }}}
}
"""


def main():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/usr/bin/chromium'),args=['--no-sandbox'])
        for mode in ('writable','not-approver','read-only','denied','viewer'):
            enabled=mode in ('writable','not-approver')
            page=browser.new_page(viewport={'width':1280,'height':850},timezone_id='Europe/Moscow');page.set_default_timeout(6000);errors=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><meta charset=utf-8><main></main>'))
            page.goto('http://aho-fixture.test/admin/dashpage01/tab/hometabaho1');page.evaluate(FIXTURE,mode)
            page.add_script_tag(content='(async()=>{'+expand('src/crm-aho.js')+'})()')
            page.locator('[data-tab=money]').wait_for();page.locator('[data-tab=money]').click();page.locator('[data-rec="exp:1"]').click()
            modal=page.locator('.hr-modal');modal.wait_for();assert not modal.locator('[data-v=title]').is_enabled(),mode
            assert not modal.locator('[data-save]').is_visible() and modal.locator('[data-del],[data-fup]').count()==0,mode
            approve=modal.locator('[data-step=approve]');assert approve.is_visible()==(mode=='writable'),mode
            if mode=='writable':
                approve.click();modal.wait_for(state='detached');page.wait_for_function("operations.some(o=>o.data.step==='approve')")
            else: modal.locator('.hr-x').first.click()
            page.locator('[data-rec="exp:2"]').click();modal.wait_for();paid=modal.locator('[data-step=paid]');assert paid.is_visible()==enabled,mode
            if enabled:
                assert 'без платежа' in paid.inner_text();paid.click();modal.wait_for(state='detached')
            else: modal.locator('.hr-x').first.click()
            page.locator('[data-tab=home]').click();page.locator('[data-tab=att]').click()
            mark=page.locator('[data-mark-time]').first;mark.wait_for(state='attached');assert mark.is_visible()==enabled,mode
            assert not page.locator('[data-start-emp]').first.is_visible(),mode
            if enabled:
                mark.fill('09:15');mark.dispatch_event('change');page.wait_for_function("operations.some(o=>o.url==='crmDirectorAho:skudMark')")
                mark_payload=page.evaluate("operations.find(o=>o.url==='crmDirectorAho:skudMark').data")
                assert mark_payload=={'employeeId':1,'day':'2026-12-25','changes':{'time':'09:15'}},mark_payload
            page.locator('[data-tab=home]').click();page.locator('[data-tab=poa]').click()
            create=page.locator('[data-act=newpoa]');assert create.is_visible()==enabled,mode
            page.locator('[data-rec="poa:11"]').click();assert modal.count()==0,mode
            if enabled:
                page.locator('[data-rec="poa:10"]').click();modal.wait_for();assert modal.locator('[data-word]').is_visible() and modal.locator('[data-sign]').is_visible(),mode;modal.locator('.hr-x').first.click()
            assert not page.evaluate("operations.some(o=>o.url.startsWith('crmAhoPoa:'))"),mode
            if not enabled:assert page.evaluate('operations.length')==0,mode
            assert not errors,(mode,errors);page.close()
        browser.close()
    print('5 synthetic writable/denied/readonly AHO special workflow UI cases passed')

if __name__=='__main__':main()
