"""Synthetic browser check for contract-number errors, no CRM or production access."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

SRC = (Path(__file__).resolve().parents[1] / 'src/contract-modals.js').read_text()

def section(start, end):
    lo = SRC.index(start)
    return SRC[lo:SRC.index(end, lo + len(start))]

FIXTURE = r"""
const fixture = { writes:[], requests:[], number:'ORIGINAL', fail:false, byCode:false, ticket:'fixture-ticket', stage:0, finalized:0, created:0 };
const normalize = v => String(v ?? '').trim().toLowerCase();
const conflict = () => ({response:{data:{errors:[fixture.byCode?{code:'KN_CONTRACT_NUMBER_EXISTS'}:{message:CM_DUPLICATE_NUMBER}]}}});
const updateWithHistory = async (collection,id,values) => {
  fixture.writes.push({collection,id,values});
  if (normalize(values.contract_number)==='used') throw conflict();
  if ('contract_number' in values) fixture.number = values.contract_number;
};
const ctx = {api:{resource(collection){return {
  async create({values}){await updateWithHistory(collection,7,values);return {data:{data:{id:7}}}},
  async get(){return {data:{data:{id:7,contract_number:fixture.number,current_stage:fixture.stage,contract_members:[]}}}},
  async update({values}){fixture.writes.push({collection,values});if ('current_stage' in values) fixture.stage=values.current_stage}
}}, async request(req) {
  fixture.requests.push(req);
  if (req.url.endsWith(':get')) return {data:{data:fixture.masked?{id:7}:{id:7,contract_number:fixture.number}},headers:{'x-kn-move-ticket':fixture.ticket}};
  if (fixture.fail) throw conflict();
  return {data:{data:{id:8}}};
}}};
const histPayload = res => res.data.data;
const areaLinesUpdates = () => ({});
const invalidFieldNames = () => [];
const collectStageValues = (root,stage) => Object.fromEntries([...root.querySelectorAll('.cm-stage-form[data-stage="'+stage+'"] [data-field]')].map(e=>[e.dataset.field,e.value]));
const STAGE_DEFS = [{role:'test',title:'Step1'},{role:'test',title:'Step2'}];
const canAdvanceContractStage = () => true;
const validateForm = () => null;
const logHistory = async () => {};
const membersForRole = async () => [];
const closeFormingModal = () => {};
const openFormingContractModal = async () => {};
const finalizeContract = async () => {fixture.finalized++};
const cmConfirm = async () => true;
const fieldLabel = String;
const ACTIVE_BLOCK_DEFS=[{key:'details',fields:[{name:'contract_number',type:'text'},{name:'object_name',type:'text'}],readonlyRenderer:r=>r.contract_number}];
const canEditContracts=()=>true;
const canEditActiveBlocks=()=>true;
const cmCardLive=root=>root.isConnected;
const wireGenericFieldMasks=()=>{};
const toApiValue=(name,el)=>el.value;
const renderAllActiveReadonly=()=>{};

"""
BODY = FIXTURE + section("function cmToast(msg)", "function cmConfirm(msg)") + section("function collectFormValues(", "function renderFormingBody(") + section("function wireAutoSave(", "function wireStageCollapseToggles(") + section("async function saveStage(", "// поля, которые переезжают") + section("async function cmMoveSource(", "async function completeContract(") + section("function wireAutoSaveDraftLazy(", "// перерисовка модалки") + """
window.resetForm = (stage, lazy=false) => {
  document.body.innerHTML='<div id="root"><div class="cm-stage-form" data-stage="'+stage+'"><input data-field="contract_number"><input data-field="object_name"></div><div class="cm-save-status" id="cm-save-status-'+stage+'"></div></div>';
  const root=document.querySelector('#root');
  if(lazy) wireAutoSaveDraftLazy(root,stage,'cm-save-status-'+stage,stage==='quick',42,()=>{fixture.created++});
  else wireAutoSave(root,7,stage,'cm-save-status-'+stage);
};
window.resetActive=(coll)=>{
  document.body.innerHTML='<div id="root"><button data-active-edit-toggle="details">Edit</button><div data-active-readonly="details"></div><div style="display:none" data-active-form="details"><input data-field="contract_number" value="ORIGINAL"><input data-field="object_name"><button data-active-save="details">Save</button></div><div class="cm-save-status" id="cm-active-save-status-details"></div></div>';
  wireActiveBlockEdits(document.querySelector('#root'),7,{contract_number:'ORIGINAL'}, {__isAdmin:true},coll);
};
window.flush=()=>document.querySelector('.cm-stage-form').__cmFlush();
window.state=()=>fixture;
window.advance=()=>advanceStage(7,document.querySelector('#root'),{});
window.publish=()=>publishQuickContract(7,document.querySelector('#root'));
window.move=async()=>cmMoveCreate('rental_contracts',{contract_number:fixture.number},await cmMoveSource('draft_contracts',7,'rental_contracts',['contract_files']));
window.showFailure=async()=>{try{await window.move()}catch(e){cmSaveFailure(e,document.querySelector('.cm-save-status'))}};
"""
MESSAGE = 'Этот номер договора уже используется. Укажите другой номер.'

def run(page):
    errors=[]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', lambda route: route.abort())
    page.set_content('<!doctype html><meta charset="utf-8">')
    page.add_script_tag(content=BODY)
    num=page.locator('[data-field=contract_number]')
    other=page.locator('[data-field=object_name]')
    status=page.locator('.cm-save-status')
    for stage,lazy in [('0',False),('quick',False),('0',True),('quick',True)]:
        page.evaluate("([stage,lazy])=>resetForm(stage,lazy)",[stage,lazy])
        num.fill('  uSeD  ')
        other.fill('Сохранить эти данные')
        assert page.evaluate('flush()') is False
        assert status.inner_text()==MESSAGE
        assert page.locator('#cm-toast').inner_text()==MESSAGE
        assert other.input_value()=='Сохранить эти данные'
        assert num.input_value()=='  uSeD  '
        if not lazy:
            page.evaluate("fixture.byCode=true")
            page.evaluate('advance()' if stage=='0' else 'publish()')
            assert page.evaluate('state().stage')==0
            assert page.evaluate('state().finalized')==0
            assert status.inner_text()==MESSAGE
            page.evaluate("fixture.byCode=false")
        num.fill('ORIGINAL')
        assert page.evaluate('flush()') is True  # unchanged original allowed by API
        assert status.inner_text()=='Сохранено'
        if not lazy:
            num.fill('')
            assert page.evaluate('flush()') is True
            assert status.inner_text()=='Сохранено'
    assert page.evaluate('state().created')==2
    # The real active/archive edit handler keeps editing open on conflict.
    for coll in ('rental_contracts','completed_contracts'):
        page.evaluate('resetActive',coll)
        page.get_by_text('Edit',exact=True).click()
        num.fill('USED')
        other.fill('Still here')
        page.get_by_text('Save',exact=True).click()
        page.wait_for_function("(msg)=>document.querySelector('.cm-save-status').textContent===msg",arg=MESSAGE)
        assert num.is_visible() and other.input_value()=='Still here'
        num.fill('CORRECTED')
        page.get_by_text('Save',exact=True).click()
        num.wait_for(state='hidden')
        assert page.evaluate('state().number')=='CORRECTED'
    # Real timer path (not just explicit flush).
    page.evaluate("resetForm('0',false)")
    num.fill('USED')
    page.wait_for_function("(msg)=>document.querySelector('.cm-save-status').textContent===msg",arg=MESSAGE)
    num.fill('CORRECTED')
    page.wait_for_function("document.querySelector('.cm-save-status').textContent==='Сохранено'")
    # Native lifecycle handoff retains payload and only authorizes the intended destination.
    page.evaluate("fixture.number='MOVE-42';fixture.ticket='fixture-ticket'")
    page.evaluate('move()')
    get,create=page.evaluate('state().requests.slice(-2)')
    assert get['headers']=={'X-KN-Move-To':'rental_contracts'}
    assert get['params']=={'filterByTk':7,'appends':['contract_files']}
    assert create['headers']=={'X-KN-Move-Ticket':'fixture-ticket'}
    assert create['data']=={'contract_number':'MOVE-42'}
    page.evaluate("fixture.ticket=null")
    assert page.evaluate("async()=>{try{await move();return false}catch(e){return true}}")
    assert page.evaluate('state().requests.at(-1).url')=='draft_contracts:get'
    page.evaluate("fixture.masked=true")
    assert page.evaluate("async()=>{try{await move();return false}catch(e){return true}}")
    assert page.evaluate('state().requests.at(-1).url')=='draft_contracts:get'
    page.evaluate("fixture.masked=false;fixture.number=' ';fixture.ticket=null")
    page.evaluate("move()")
    assert page.evaluate('state().requests.at(-1).headers')=={}
    assert not errors,errors

if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'),headless=True,args=['--no-sandbox'])
        run(browser.new_page())
        browser.close()
    print('PASS: duplicate autosave, explicit flush, staged/quick publication, lazy drafts, correction, blank, unchanged number, native move handoff')
