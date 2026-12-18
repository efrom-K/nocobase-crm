"""Exact modal member/appendix orchestration in local Chrome with synthetic transports."""
import argparse
import json
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = r"""
const fx=window.fx={reads:[],writes:[],audits:[],notices:[],members:[{id:7,nickname:'Assigned name'}],role:'admin',live:true,fail:false};
const ctx={api:{auth:{role:'admin'},resource(name){return {
  async list() {
    fx.reads.push(name);
    if(name==='crm_employees') return [{user_id:7,full_name:'Canonical name'},{user_id:8,full_name:'Available editor'}];
    if(name==='contract_addendums') return {data:{data:[]}};
    return [];
  },
  async get() { fx.reads.push(name+':members'); return {data:{data:{contract_members:fx.members}}}; },
  async create(body) { fx.writes.push({name,values:body.values}); }
};}}};
const authToken=()=> 'fixture';
const canManageContractLifecycle=user=>user?.clerk===true;
const getCurrentUser=async()=> ({id:1});
const cmCardLive=root=>root.isConnected&&fx.live;
const histPayload=v=>v;
const esc=s=>String(s);
const avatarColor=()=> '#111111';
const initials=s=>s[0];
const cmToast=()=>{};
const logHistory=(type,id,items)=>fx.audits.push(...items.map(x=>x.text));
const createNotification=(...a)=>fx.notices.push(a[0]);
const HIST_TYPE_BY_COLL={rental_contracts:'active'};
async function loadAllUsers() {
  fx.reads.push('users');
  if(fx.delayUsers) await new Promise(resolve=>fx.release=resolve);
  if(fx.fail) throw new Error('fixture');
  return [{id:7,nickname:'Canonical name'},{id:8,nickname:'Available editor'}];
}
const fetch=async (url, opts)=>{
 const uid=JSON.parse(opts.body)[0];fx.writes.push(url);
 if(url.endsWith(':remove'))fx.members=fx.members.filter(x=>x.id!==uid);
 if(url.endsWith(':add'))fx.members.push({id:uid,nickname:'Available editor'});
 return {ok:true};
};
const overlay=document.getElementById('card');
const renderAddendumsList=()=> 'Appendices ready';
const bindFileOpenLinks=()=>{};
const canEditActiveBlocks=()=>true;
const canEditContracts=()=>true;
const dateProblem=()=>null;
const cmConfirm=async()=>true;
overlay.__cmRefreshStatus=()=>fx.reads.push('status');
window.start=(admin=true,clerk=false)=>initMembers(42,overlay,fx.members,admin,'Fixture',{members:fx.members},'rental_contracts','active',{id:1,clerk});
window.startAddendum=()=>wireAddendums(overlay,'fixture','active',42,{id:1,__isAdmin:true});
"""
HTML = """<!doctype html><style>.popover:not(.open){display:none}</style><main id="card">
<button id="cm-members-add-btn">Add</button><div id="cm-members-list"></div>
<div class="popover" id="cm-add-popover"><div id="cm-add-popover-list"></div></div>
<div id="fixture-addendums-list"></div><button id="fixture-addendum-add-btn">Appendix</button>
<form id="fixture-addendum-form" style="display:none">
<input id="fixture-addendum-title"><input id="fixture-addendum-desc"><input id="fixture-addendum-date">
<input type="file" id="fixture-addendum-file"><button id="fixture-addendum-pick-btn"></button>
<div id="fixture-addendum-filename"></div><button type="button" id="fixture-addendum-save-btn"></button>
<button id="fixture-addendum-cancel-btn"></button><span id="fixture-addendum-status"></span></form>
</main>"""


def section(s, start, end):
    return s[s.index(start):s.index(end, s.index(start) + len(start))]


def fresh(browser, src):
    page = browser.new_page()
    page.route("**/*", lambda route: route.fulfill(status=200, content_type="text/html", body=HTML))
    page.goto("http://fixture.invalid/")
    page.add_script_tag(content=(ROOT/"src/_crm-loading-shapes.js").read_text()+section(src, "function closeAddPopover(", "// ---------- правила ввода")
                          + section(src, "function userNameById(", "function contactSummary(")
                          + section(src, "async function loadAddendums(", "async function uploadContractFile(")
                          + FIXTURE)
    return page


def test(browser, src):
    p = fresh(browser, src)
    p.evaluate("window.start()")
    p.get_by_text("Assigned name").wait_for()
    assert p.evaluate("fx.reads") == []
    p.evaluate("window.startAddendum()")
    p.get_by_text("Appendices ready").wait_for()
    assert p.evaluate("fx.reads") == ["contract_addendums"]
    p.get_by_role("button", name="Add").click()
    p.get_by_text("Available editor").wait_for()
    assert p.evaluate("fx.reads") == ["contract_addendums", "users"]
    p.get_by_text("Available editor").click()
    p.wait_for_function("fx.notices.includes(8)")
    p.wait_for_function("fx.reads.includes('rental_contracts:members')")
    assert "Сотрудник добавлен к договору: Available editor" in p.evaluate("fx.audits")
    p.close()

    p = fresh(browser, src)
    p.evaluate("window.start(true,true)")
    p.get_by_text("Assigned name").wait_for()
    assert p.evaluate("fx.reads") == []
    p.locator('[data-remove-id="7"]').click()
    p.wait_for_function("fx.reads.includes('rental_contracts:members')")
    assert p.evaluate("fx.reads") == ["crm_employees", "rental_contracts:members"]
    assert p.evaluate("fx.audits") == ["Сотрудник убран из договора: Canonical name"]
    p.close()

    p = fresh(browser, src)
    p.evaluate("fx.delayUsers=true;window.start()")
    p.get_by_role("button", name="Add").click()
    p.wait_for_function("!!fx.release")
    p.locator('#cm-add-popover-list [data-kn-sk="list"]').wait_for()
    p.get_by_role("button", name="Add").click()
    p.evaluate("fx.release()")
    p.get_by_role("button", name="Add").click()
    p.get_by_text("Available editor").wait_for()
    assert p.evaluate("fx.reads") == ["users"]
    p.close()

    p = fresh(browser, src)
    p.evaluate("fx.delayUsers=true;window.start()")
    p.get_by_role("button", name="Add").click()
    p.wait_for_function("!!fx.release")
    p.evaluate("fx.live=false;fx.release()")
    assert p.get_by_text("Available editor").count() == 0
    assert p.evaluate("fx.writes") == []
    p.close()

    p = fresh(browser, src)
    p.evaluate("window.start(false)")
    assert p.evaluate("fx.reads") == []
    assert p.get_by_role("button", name="Add").is_hidden()
    p.close()

    p = fresh(browser, src)
    p.evaluate("window.startAddendum()")
    p.get_by_text("Appendices ready").wait_for()
    p.get_by_role("button", name="Appendix").click()
    p.locator('#fixture-addendum-title').fill('Fixture appendix')
    p.locator('#fixture-addendum-save-btn').click()
    p.wait_for_function("fx.reads.includes('status')")
    assert p.evaluate("fx.reads") == ["contract_addendums", "contract_addendums", "status"]
    assert p.evaluate("fx.writes[0].values.contract_ref_id") == 42
    assert p.evaluate("fx.audits") == ["Добавлено дополнительное соглашение: Fixture appendix"]
    p.close()


def counts(browser, src):
    p = fresh(browser, src)
    p.evaluate("Promise.all([window.start(),window.startAddendum()])")
    p.get_by_text("Assigned name").wait_for()
    p.get_by_text("Appendices ready").wait_for()
    out = p.evaluate("fx.reads")
    p.close()
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline-ref")
    parser.add_argument("--expect-equal-transport",action="store_true",help="Compare against a baseline with existing lazy member reads")
    args = parser.parse_args()
    current = (ROOT / "src/contract-modals.js").read_text()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN", "/usr/bin/chromium"))
        test(browser, current)
        result = {"browser_scenarios": 6, "candidate": counts(browser, current)}
        if args.baseline_ref:
            base = subprocess.check_output(["git","show",args.baseline_ref+":src/contract-modals.js"], cwd=ROOT, text=True)
            result["baseline"] = counts(browser, base)
            if args.expect_equal_transport: assert result["baseline"] == result["candidate"]
            else: assert sorted(result["baseline"]) == ["contract_addendums", "status", "users"]
        assert result["candidate"] == ["contract_addendums"]
        print(json.dumps(result, ensure_ascii=False))
        browser.close()
