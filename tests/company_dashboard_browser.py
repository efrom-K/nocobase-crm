"""Company dashboard RunJS in Chromium with a synthetic NocoBase API fixture.

Run: python tests/company_dashboard_browser.py [--baseline-ref 1515d9c]
Requires Python Playwright and local Chromium; no network, accounts or real data.
"""
import argparse
import json
import os
from pathlib import Path
import statistics
import subprocess

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = r"""
() => {
  localStorage.setItem('NOCOBASE_TOKEN','synthetic-token');
  const role = {role:'company'};
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  function localDate(d) { return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'); }
  const start = localDate(new Date(now.getFullYear(), now.getMonth()-2, 1));
  const rows = Array.from({length:240}, (_,i) => ({
    id: i+1, object_name: i === 1 ? 'Fixture A' : i === 0 ? 'Fixture B' : 'Fixture Bulk',
    object_kind: 'Помещение', tenant_name: 'Synthetic Tenant '+(i+1), contract_number:'S-'+(i+1),
    date_signed:start, date_act:start, rent_amount:123, utility_amount:5, rent_basis:'fixed',
    utility_basis:'fixed', deposit_amount:12, area_sqm:70, inn:'synthetic', bank_account:'synthetic',
    bik:'synthetic', contract_status:'3_ok', contract_members:i === 1 ? [] : Array.from({length:5}, (_,j) => ({id:j+1,nickname:'Synthetic participant '+j, fixturePayload:'a'.repeat(280)}))
  }));
  const periods = rows.map(r => ({
    id:r.id, contract_type:'active', contract_ref_id:r.id, date_from:localDate(tomorrow),
    date_to:null, rent_on:true, rent_value:135, rent_basis:'fixed', note:'Synthetic rate comment'
  }));
  const cfg = window.fixture = {calls:[], finishes:[], exports:[], deny:null, fail:null, missingMembers:false, role};
  window.crmCanRequest = async (c) => cfg.deny !== c;
  window.crmShowDepartmentLinks = () => {};
  window.crmSettingsGear = () => '';
  window.crmXlsx = (name, data) => cfg.exports.push({name,data});
  window.ctx = {
    element: document.getElementById('fixture-root'),
    render(markup) { this.element.innerHTML = markup; performance.mark('fixture:feedback'); },
    api: {
      auth:role,
      request:async() => ({data:{data:{roles:[{name:'company'}]}}}),
      resource(coll) {
        return { list: async function(opts) {
          const members = !!opts.appends?.includes('contract_members');
          const phase = coll === 'contract_price_periods' ? 'periods' : members ? 'members' : coll;
          const ids = opts.filter?.id?.$in || opts.filter?.contract_ref_id?.$in;
          const selectingRole = role.role;
          cfg.calls.push({phase,ids:ids || null,role:selectingRole});
          await new Promise(resolve => setTimeout(resolve, phase === 'periods' ? 350 : phase === 'members' ? 100 : 25));
          if (cfg.fail === coll) throw Error('synthetic server failure');
          let data = coll === 'rental_contracts' ? rows
            : coll === 'contract_price_periods' ? periods
            : coll === 'contract_objects' ? [{id:1,name:'Fixture A',total_area:100},{id:2,name:'Fixture B',total_area:180},{id:3,name:'Fixture Bulk',total_area:30000}]
            : coll === 'forming_contracts' ? [{id:1,object_name:'Fixture A',object_kind:'Помещение',current_stage:2}]
            : coll === 'completed_contracts' ? [{id:1,object_name:'Fixture B',object_kind:'Помещение'}] : [];
          if (ids) data = data.filter(r => ids.includes(coll === 'contract_price_periods' ? r.contract_ref_id : r.id));
          data = data.map(r => {
            const out = {...r};
            if (!members) delete out.contract_members;
            if (opts.fields) Object.keys(out).forEach(k => {if (!opts.fields.includes(k) && !(members && k === 'contract_members')) delete out[k];});
            if (cfg.missingMembers && members) delete out.contract_members;
            return out;
          });
          cfg.finishes.push({phase,bytes:new TextEncoder().encode(JSON.stringify(data)).length});
          return {data:{data}};
        }};
      }
    }
  };
}
"""

def assertion(condition, detail):
    if not condition:
        raise AssertionError(detail)

def fixture_page(browser, code, deep_link=False, **settings):
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.route("**/*", lambda route: route.fulfill(status=200, body='<!doctype html><main id="fixture-root"></main>', content_type="text/html")
               if route.request.url.startswith("http://company-fixture.test/") else route.abort())
    page.goto("http://company-fixture.test/admin/dashpage01" + ("?view=plan" if deep_link else ""))
    page.evaluate(FIXTURE)
    page.evaluate("(settings)=>Object.assign(fixture,settings)", settings)
    # The unrelated common shell is stubbed above. Use the actual price
    # calculator, dashboard RunJS, event delegation, markup and DOM here.
    block = ROOT.joinpath("src/_crm-plan.js").read_text() + "\n" + code
    page.evaluate("""() => {
      performance.mark('fixture:start');
      const watch = new MutationObserver(() => {
        if (document.querySelector('.dash-title')?.textContent === 'Объекты аренды') {
          performance.mark('fixture:usable');
          watch.disconnect();
        }
      });
      watch.observe(ctx.element, { childList: true, subtree: true });
    }""")
    page.add_script_tag(content=block)
    return page, errors

def rendered(page, title):
    page.locator(".dash-title").get_by_text(title, exact=True).wait_for()

def ui_elapsed(page, mark):
    return round(page.evaluate("(mark)=>performance.getEntriesByName('fixture:' + mark)[0].startTime - performance.getEntriesByName('fixture:start')[0].startTime", mark),1)

def read_counts(page):
    return page.evaluate("({calls:fixture.calls.length, bytes:fixture.finishes.reduce((n,x)=>n+x.bytes,0)})")

def run_regressions(browser, current, baseline=None):
    if baseline:
        old_page, errors = fixture_page(browser, baseline)
        rendered(old_page, "Объекты аренды")
        old_summary = old_page.locator(".dash-tiles").inner_text()
        old_page.get_by_role("button", name="Выгрузить в Excel").click()
        old_export = old_page.evaluate("fixture.exports[0]")
        old_page.get_by_role("button", name="Планирование").click()
        rendered(old_page, "Планирование")
        old_plan = old_page.locator(".dash-tiles").inner_text()
        assertion(not errors, errors)
        old_page.close()

    page, errors = fixture_page(browser, current)
    rendered(page, "Объекты аренды")
    if baseline:
        assertion(page.locator(".dash-tiles").inner_text() == old_summary, "main counts or amounts changed")
    assertion(page.evaluate("fixture.calls.map(x=>x.phase)") == ["rental_contracts","forming_contracts","completed_contracts","contract_objects"], "main requests details")
    page.locator('[data-obj-card="Fixture A"]').click()
    rendered(page, "Fixture A")
    page.get_by_text("Загружаем изменения цены…", exact=True).wait_for()
    page.get_by_text("Цена: S-2", exact=False).wait_for()
    page.get_by_text("ответственные сотрудники", exact=True).wait_for()
    assertion(page.evaluate("fixture.calls.filter(x=>['members','periods'].includes(x.phase)).every(x=>x.ids.join(',')==='2')"), "object query was broader than known contract IDs")
    page.get_by_role("button", name="← Все объекты").click()
    prior = page.evaluate("fixture.calls.length")
    page.locator('[data-obj-card="Fixture A"]').click()
    rendered(page, "Fixture A")
    page.get_by_text("Цена: S-2", exact=False).wait_for()
    assertion(page.evaluate("fixture.calls.length") == prior, "warm object did not reuse own completed detail")
    page.get_by_role("button", name="← Все объекты").click()
    page.get_by_role("button", name="Выгрузить в Excel").click()
    page.wait_for_function("fixture.exports.length === 1")
    if baseline:
        assertion(page.evaluate("fixture.exports[0]") == old_export, "Excel workbook input changed")
    assertion(page.evaluate("fixture.calls.filter(x=>x.phase==='periods').every(x=>x.ids.length <= 100)"), "price filter not bounded")
    prior = page.evaluate("fixture.calls.length")
    page.get_by_role("button", name="Планирование").click()
    rendered(page, "Планирование")
    page.get_by_role("button", name="Выгрузить в Excel").wait_for()
    if baseline:
        assertion(page.locator(".dash-tiles").inner_text() == old_plan, "Planning totals changed")
    assertion(page.evaluate("fixture.calls.length") == prior, "Planning did not reuse full current period set")
    assertion(not errors, errors)
    page.close()

    page, errors = fixture_page(browser, current, deny="contract_price_periods", missingMembers=True)
    rendered(page, "Объекты аренды")
    page.locator('[data-obj-card="Fixture A"]').click()
    page.get_by_text("Не удалось проверить ближайшие изменения цены.", exact=True).wait_for()
    page.get_by_text("Назначения ответственных доступны не для всех договоров.", exact=True).wait_for()
    assertion(not page.get_by_text("Нет: ответственные сотрудники", exact=False).count(), "missing ACL projection was shown as missing assignments")
    page.get_by_role("button", name="← Все объекты").click()
    page.get_by_role("button", name="Выгрузить в Excel").click()
    page.get_by_role("button", name="Excel недоступен: обновите сводку").wait_for()
    assertion(page.evaluate("fixture.exports.length") == 0, "finance export used unavailable periods")
    assertion(not errors, errors)
    page.close()

    page, errors = fixture_page(browser, current, deep_link=True, fail="contract_price_periods")
    rendered(page, "Планирование")
    page.get_by_text("Не удалось загрузить периоды цен.", exact=False).wait_for()
    assertion(not page.get_by_role("button", name="Выгрузить в Excel").count(), "failed Planning exposed an export")
    assertion(not errors, errors)
    page.close()

    page, errors = fixture_page(browser, current)
    rendered(page, "Объекты аренды")
    page.locator('[data-obj-card="Fixture A"]').click()
    page.evaluate("fixture.role.role='other'; localStorage.setItem('NOCOBASE_TOKEN','different-token'); window.dispatchEvent(new Event('focus'))")
    page.get_by_text("Права изменились.", exact=False).wait_for()
    page.wait_for_function("fixture.finishes.some(x=>x.phase==='periods')")
    assertion(not page.get_by_text("Цена: S-2", exact=False).count(), "stale detail painted after scope transition")
    page.get_by_role("button", name="↻ Обновить").click()
    rendered(page, "Объекты аренды")
    assertion(page.evaluate("fixture.calls.slice(-4).every(x=>x.role==='other')"), "old role results replayed")
    page.locator('[data-obj-card="Fixture A"]').click()
    page.evaluate("ctx.element.remove()")
    page.wait_for_function("fixture.finishes.filter(x=>x.phase==='periods').length===2")
    assertion(not errors, errors)
    page.close()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline-ref")
    args = parser.parse_args()
    current = (ROOT / "src/dashboard.js").read_text()
    baseline = subprocess.check_output(["git","show",args.baseline_ref + ":src/dashboard.js"], cwd=ROOT, text=True) if args.baseline_ref else None
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN", "/usr/bin/chromium"), args=["--no-sandbox"])
        run_regressions(browser, current, baseline)
        result = {}
        for label, code in (("baseline", baseline),("candidate", current)):
            if not code:
                continue
            samples = []
            for _ in range(3):
                page, errors = fixture_page(browser, code)
                feedback_ms = ui_elapsed(page, "feedback")
                rendered(page, "Объекты аренды")
                cold_ms = ui_elapsed(page, "usable")
                cold = read_counts(page)
                page.locator('[data-obj-card="Fixture A"]').click()
                rendered(page, "Fixture A")
                page.get_by_text("Цена: S-2", exact=False).wait_for()
                page.get_by_role("button", name="← Все объекты").click()
                page.evaluate("performance.mark('fixture:warm')")
                page.locator('[data-obj-card="Fixture A"]').click()
                rendered(page, "Fixture A")
                page.get_by_text("Цена: S-2", exact=False).wait_for()
                warm_ms=round(page.evaluate("performance.now() - performance.getEntriesByName('fixture:warm')[0].startTime"),1)
                samples.append({"feedback_ms":feedback_ms,"cold_usable_ms":cold_ms,"warm_object_ms":warm_ms,**cold})
                assertion(not errors, errors)
                page.close()
            result[label] = {k:statistics.median(s[k] for s in samples) for k in samples[0]}
        print(json.dumps({"tests":"passed","synthetic_chromium_medians":result}, ensure_ascii=False))
        browser.close()

if __name__ == "__main__":
    main()
