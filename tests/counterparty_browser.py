"""Browser integration: synthetic FNS ZIP -> importer -> actual route logic -> contract fact panel."""
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
from counterparty_import_test import build, SOURCE, XML

ROOT=Path(__file__).resolve().parents[1]
def main():
    with tempfile.TemporaryDirectory() as td:
        z=Path(td)/'f.zip'; db=Path(td)/'f.sqlite'
        with zipfile.ZipFile(z,'w') as f:f.writestr('x.xml',XML.encode('cp1251'))
        build(z,db,SOURCE)
        srv=subprocess.Popen(['node',str(ROOT/'tests/counterparty_browser_backend.js'),str(db)],stdout=subprocess.PIPE,text=True)
        try:
            url='http://127.0.0.1:'+srv.stdout.readline().strip()
            def counts():return json.load(urlopen(url+'/counts'))
            with sync_playwright() as pw:
                mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
                exe=os.getenv('CHROME_BIN') or (mac if Path(mac).exists() else None)
                browser=pw.chromium.launch(headless=True,executable_path=exe)
                page=browser.new_page(viewport={'width':390,'height':844})
                errors=[]; foreign=[]
                page.on('pageerror', lambda e:errors.append(str(e)))
                def route(r):
                    if r.request.url.startswith(url+'/'):return r.continue_()
                    foreign.append(r.request.url);r.abort()
                page.route('**/*',route);page.goto(url)
                page.wait_for_timeout(450);assert counts()=={},'card must not load review by default'
                page.get_by_text('Проверка контрагента').click()
                page.get_by_text('2,43 ₽',exact=False).wait_for()
                page.get_by_text('DaData · ЕГРЮЛ/ЕГРИП',exact=False).wait_for()
                assert page.get_by_text('Снимок старше',exact=False).count()==1
                assert page.evaluate('fx.fixture.calls')==1
                assert counts()=={'0000000018':1}
                field=page.get_by_label('ИНН')
                field.fill('000000002');field.fill('0000000025')
                page.get_by_text('строки по этому ИНН в наборе нет',exact=False).wait_for()
                assert counts().get('0000000025')==1
                page.get_by_text('Проверка контрагента').click()
                field.fill('bad')
                page.get_by_text('Укажите корректный',exact=False).wait_for()
                page.locator('select').select_option('Физлицо');field.fill('000000000184')
                page.wait_for_timeout(450);assert '000000000184' not in counts()
                page.locator('select').select_option('ИП')
                page.get_by_text('набор задолженности охватывает юрлица, не ИП',exact=False).wait_for()
                page.evaluate("fx.ctx.api.auth.role='unprivileged'")
                page.locator('select').select_option('Юрлицо');field.fill('0000000018')
                page.get_by_text('Нет доступа к проверке для этой карточки.',exact=False).wait_for()
                assert '2,43 ₽' not in page.locator('details').inner_text()
                assert page.locator('details a').count()==0
                assert errors==[] and foreign==[],(errors,foreign)
                browser.close()
            print('PASS: Chrome, real synthetic ZIP/index/HTTP, scopes, stale/absent, edit/debounce, no person lookup, no external calls.')
        finally:srv.terminate();srv.wait(timeout=5)
if __name__=='__main__':main()
