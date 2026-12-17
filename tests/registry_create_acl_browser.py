"""Contract creation controls in Chrome using the production entry points and synthetic ACL.

CHROMIUM_BIN=/path/to/chrome python3 tests/registry_create_acl_browser.py
No calls to CRM, and the empty editor is never saved.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

SRC = (Path(__file__).resolve().parents[1] / "src/contract-modals.js").read_text()


def section(start, end):
    lo = SRC.index(start)
    return SRC[lo:SRC.index(end, lo + len(start))]


FIXTURE = r"""
const fixture = window.fixture = {
  acl: {resources:['draft_contracts'], actions:{'draft_contracts:view':{}}, strategy:{actions:['create']}},
  role: 'property_agency', token:'fixture-a', count:0, readOnly:false, fail:false, hold:false, pending:null, writes:0
};
const authToken = () => fixture.token;
const ctx = {api: {
  auth:{get role(){return fixture.role;}},
  async request(req) {
    if (req.url === 'auth:check') return {data:{data:{id:42,crmReadOnly:fixture.readOnly}}};
    if (req.url !== 'roles:check') throw new Error('Unexpected request in fixture');
    fixture.count++;
    const snapshot = fixture.acl;
    if (fixture.hold) await new Promise(resolve => { fixture.pending = resolve; });
    if (fixture.fail) throw new Error('fixture unavailable ACL');
    return {data:{data:snapshot}};
  },
  resource() {fixture.writes++;throw new Error('No database calls in the blank editor fixture');}
}};
const getCurrentUser = async () => ({id:42,crmReadOnly:fixture.readOnly});
const openManagerContract = () => { throw new Error('Cannot start a new manager contract'); };
const cmStartCard = () => {};
const cmCardLive = root => root.isConnected;
function closeDraftModal() {document.querySelector('#draft-modal-root')?.remove()}
const onDraftModalEscape = e => { if (e.key==='Escape') closeDraftModal(); };
const renderFormingBody = () => '<div data-stage-content="0"><input aria-label="Test title"></div>';
const renderQuickFormingBody = () => '<div><input aria-label="Test quick title"><button id="cm-quick-publish"></button><button id="cm-quick-save"></button></div>';
const wireDerivedHints = () => {};
const wireFieldMasks = () => {};
const bindComboField = () => {};
const ensureQuickFormingButton = root => root.querySelector('#cm-quick-publish');
const wireAutoSaveDraftLazy = () => {};  // No writes from a browser fixture; we only exercise the empty editor.
const esc = String;
"""
BODY = (
    FIXTURE
    + section("function cmDraftCreateIdentity()", "window.openDraftModal = openDraftModal;")
    + section("function cmRemoveDraftCreateButtons(", "// таблицы реестра")
    + """
window.updateButtons = injectCreateContractButton;
window.reloadControls = async () => { await injectCreateContractButton(); };
"""
)
HTML = '<!doctype html><meta charset="utf-8"><div class="cm-reg-create"></div>'
CTA = "#cm-create-btn, #cm-create-quick-btn"


def scenario(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.fulfill(status=200, content_type="text/html", body=HTML)
               if route.request.url == "http://contract-acl-fixture.test/" else route.abort())
    page.goto("http://contract-acl-fixture.test/")
    page.add_script_tag(content=BODY)
    page.evaluate("reloadControls()")
    assert page.locator(CTA).count() == 0
    assert page.locator("#draft-modal-root").count() == 0

    # A rejected or malformed capability check must not expose mutating controls.
    for i, failing in enumerate(("fixture.fail=true", "fixture.fail=false; fixture.acl=null")):
        page.evaluate(f"async()=>{{fixture.token='fixture-f-{i}'; {failing}; await reloadControls()}}")
        assert page.locator(CTA).count() == 0

    # A slow response for the old role must not append its buttons after switching roles.
    page.evaluate("""() => {
        Object.assign(fixture, {role:'document_clerk',token:'fixture-wait',hold:true,
            acl:{resources:['draft_contracts'],actions:{'draft_contracts:create':{}}}});
        void reloadControls();
    }""")
    page.wait_for_function("fixture.pending !== null")
    page.evaluate("""async() => {
        Object.assign(fixture,{role:'property_agency',token:'fixture-b',hold:false,
            acl:{resources:['draft_contracts'],actions:{'draft_contracts:view':{}}}});
        await reloadControls();
        fixture.pending();
        await Promise.resolve();
    }""")
    assert page.locator(CTA).count() == 0

    # Actual create and urgent-create buttons still open the real unsaved editor shell for a writer.
    page.evaluate("""async() => {
        Object.assign(fixture,{role:'document_clerk',token:'fixture-w',
            acl:{resources:['draft_contracts'],actions:{'draft_contracts:create':{}}}});
        await reloadControls();
    }""")
    assert page.locator(CTA).count() == 2
    for target, label in (("#cm-create-btn", "Test title"), ("#cm-create-quick-btn", "Test quick title")):
        page.locator(target).click(timeout=3000)
        page.get_by_role("textbox", name=label, exact=True).wait_for(timeout=3000)
        page.get_by_role("button", name="Закрыть черновик").click(timeout=3000)
        assert page.locator("#draft-modal-root").count() == 0
    assert page.evaluate("fixture.writes") == 0

    # Buttons from a prior role cannot open an editor after the server confirms denial.
    page.evaluate("fixture.acl={resources:['draft_contracts'],actions:{'draft_contracts:view':{}}}")
    page.locator("#cm-create-btn").click(timeout=3000)
    page.locator(CTA).first.wait_for(state="detached", timeout=3000)
    page.wait_for_function("!document.querySelector('#draft-modal-root')")
    assert page.evaluate("fixture.writes") == 0
    page.evaluate("""async()=>{
        Object.assign(fixture,{role:'admin',token:'fixture-admin',acl:{allowAll:true},readOnly:false});
        await reloadControls();
    }""")
    assert page.locator(CTA).count() == 2
    page.evaluate("fixture.readOnly=true")
    page.locator("#cm-create-quick-btn").click(timeout=3000)
    page.locator(CTA).first.wait_for(state="detached", timeout=3000)
    assert page.locator("#draft-modal-root").count() == 0
    page.evaluate("async()=>{fixture.token='fixture-ro';await reloadControls()}")
    assert page.locator(CTA).count() == 0
    assert not errors, errors


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN", "/usr/bin/chromium"))
        try:
            scenario(browser.new_page())
        finally:
            browser.close()
    print("Registry creation UI: view-only, failure, stale response, writer and read-only checks passed.")
