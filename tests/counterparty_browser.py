"""Browser integration: synthetic FNS ZIP -> importer -> actual route logic -> inline contract facts."""
import datetime as dt
import json
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile
from urllib.request import urlopen
from playwright.sync_api import expect, sync_playwright
from counterparty_import_test import build, SOURCE, XML

ROOT=Path(__file__).resolve().parents[1]
def main():
    with tempfile.TemporaryDirectory() as td:
        z=Path(td)/'f.zip'
        def prepare(xml, source, name):
            db=Path(td)/name
            with zipfile.ZipFile(z,'w') as f:f.writestr('x.xml',xml.encode('cp1251'))
            build(z,db,source)
            return str(db)
        stale=prepare(XML,SOURCE,'stale.sqlite')
        today=dt.date.today()
        fresh=prepare(XML.replace('10.01.2025',today.strftime('%d.%m.%Y')),
                      SOURCE.replace('20250125',today.strftime('%Y%m%d')),'fresh.sqlite')
        srv=subprocess.Popen(['node',str(ROOT/'tests/counterparty_browser_backend.js'),stale,fresh],stdout=subprocess.PIPE,text=True)
        try:
            url='http://127.0.0.1:'+srv.stdout.readline().strip()
            def counts():return json.load(urlopen(url+'/counts'))
            with sync_playwright() as pw:
                mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
                exe=os.getenv('CHROME_BIN') or (mac if Path(mac).exists() else None)
                browser=pw.chromium.launch(headless=True,executable_path=exe)
                page=browser.new_page(viewport={'width':320,'height':844})
                errors=[]; foreign=[]
                page.on('pageerror', lambda e:errors.append(str(e)))
                def route(r):
                    if r.request.url.startswith(url+'/'):return r.continue_()
                    foreign.append(r.request.url);r.abort()
                page.route('**/*',route);page.goto(url)
                page.evaluate('window.AbortController=undefined') # force a genuine out-of-order HTTP response
                hint=page.get_by_role('status',name='Проверка контрагента по ИНН')
                raw=page.locator('.cm-counterparty-result')
                field=page.get_by_role('textbox',name='ИНН',exact=True)
                ogrn=page.get_by_role('textbox',name='ОГРН',exact=True)
                field.fill('000000001')
                page.wait_for_timeout(450)
                assert not hint.is_visible() and counts()=={},'no request on a partial INN'
                field.press('End');field.press('8')
                expect(hint).to_contain_text('Проверяем сведения по ИНН')
                expect(hint).to_contain_text('2,43 ₽')
                expect(hint).to_contain_text('Снимок старше')
                expect(hint.locator('.cm-review-positive')).to_contain_text('действует')
                assert hint.locator('.cm-review-alert').count()==0,'stale debt is never red'
                assert page.evaluate('fx.fixture.calls')==1 and counts()=={'0000000018':1}
                assert hint.evaluate("e => e.parentElement === document.querySelector('form') && e.previousElementSibling.contains(document.querySelector('[data-field=date_signed]'))")
                assert not page.locator('details').count() and field.evaluate('e => e === document.activeElement')
                assert raw.get_attribute('aria-live')=='polite' and raw.get_attribute('aria-atomic')=='true'
                assert hint.locator('.cm-review-icon[aria-hidden=true]').count()>=2
                # A valid formatting-only match is not a warning; a valid different OGRN gives a specific reason.
                ogrn.fill('000000-0000011')
                assert 'не совпадает' not in hint.inner_text()
                ogrn.fill('0000000000022')
                expect(hint).to_contain_text('ОГРН в карточке не совпадает с ОГРН из ЕГРЮЛ')
                assert counts()=={'0000000018':1} and page.evaluate('fx.fixture.calls')==1
                ogrn.fill('12')
                assert 'не совпадает' not in hint.inner_text()
                for w in (320,390,1280):
                    page.set_viewport_size({'width':w,'height':844})
                    assert hint.evaluate("e => e.scrollWidth <= e.clientWidth+1 && e.getBoundingClientRect().right <= innerWidth")
                    ratios=hint.evaluate("""e => {
                      const num = v => v.match(/\\d+/g).slice(0,3).map(Number);
                      const lum = a => a.map(x=>x/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
                        .reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
                      return [...e.querySelectorAll('p,a')].map(p=>{const c=lum(num(getComputedStyle(p).color));return 1.05/(c+.05);});
                    }""")
                    assert min(ratios)>=4.5,ratios
                field.fill('0000000032')
                page.wait_for_timeout(520)
                assert counts().get('0000000032')==1
                field.fill('0000000025')

                expect(hint).to_contain_text('ФНС · на 10.01.2025: опубликованной налоговой задолженности не найдено.')
                assert hint.get_by_text('опубликованной налоговой задолженности не найдено',exact=False).evaluate("e => !e.className && e.querySelector('span') === null")
                assert hint.get_by_role('link',name='ФНС: участие в ЮЛ (руководитель или учредитель)').get_attribute('href')=='https://pb.nalog.ru/'
                assert '₽' not in hint.inner_text()
                expect(hint.locator('.cm-review-alert')).to_contain_text('ликвидируется')
                assert 'банкротство по статусу' not in hint.inner_text()
                page.wait_for_timeout(1100)
                assert 'банкротство по статусу' not in hint.inner_text() and '2,43 ₽' not in hint.inner_text()
                assert counts().get('0000000025')==1
                page.evaluate("fx.viewMode('read')")
                assert page.locator('[data-active-readonly] .cm-counterparty-result').is_visible()
                expect(hint).to_contain_text('2,43 ₽')
                page.evaluate("fx.viewMode('edit')")
                expect(hint).to_contain_text('ликвидируется')
                field.fill('0000000040')
                expect(hint.locator('.cm-review-alert')).to_contain_text('банкротство по статусу ЕГРЮЛ')
                field.fill('0000000057') # registry row's identity does not match; no misattributed status
                expect(hint).to_contain_text('DaData: регистрационный статус недоступен.')
                assert hint.locator('.cm-review-alert').count()==0
                page.locator('select').select_option('Физлицо');field.fill('000000000184')
                page.wait_for_timeout(450);assert '000000000184' not in counts() and not hint.is_visible()
                page.locator('select').select_option('ИП')
                expect(hint).to_contain_text('Долги ИП по ней не проверяются')
                expect(hint.locator('.cm-review-positive')).to_contain_text('ИП действует. ЕГРИП через DaData')
                ogrn.fill('000000000000022')
                expect(hint).to_contain_text('ОГРНИП в карточке не совпадает с ОГРНИП из ЕГРИП')
                assert 'опубликованной налоговой задолженности не найдено' not in hint.inner_text()
                page.evaluate("fx.ctx.api.auth.role='unprivileged'; fx.mount()")
                page.locator('select').select_option('Юрлицо');field.fill('0000000018')
                expect(hint).to_contain_text('Нет доступа к проверке для этой карточки.')
                assert hint.locator('a').count()==0 and '2,43 ₽' not in hint.inner_text()
                page.evaluate("fx.ctx.api.auth.role='manager'; fx.mount(38)")
                expect(hint.locator('.cm-review-alert')).to_contain_text('2,43 ₽')
                assert 'Снимок старше' not in hint.inner_text()
                page.evaluate("fx.mount(39)")
                expect(hint.locator('.cm-review-caution').filter(has_text='снимок недоступен')).to_contain_text('Задолженность не проверена.')
                assert '2,43 ₽' not in hint.inner_text() and not hint.locator('.cm-review-alert').count()
                assert errors==[] and foreign==[],(errors,foreign)
                npd=browser.new_page(viewport={'width':390,'height':844})
                npd.on('pageerror',lambda e:errors.append(str(e)))
                npd.route('**/*',route); npd.goto(url)
                npd.evaluate("window.mockNow=Date.parse('2026-02-01T22:30:00Z'); Date.now=()=>window.mockNow; fx.useNpdFixture()")
                status=npd.get_by_role('status',name='Проверка контрагента по ИНН')
                expect(status.locator('.cm-review-positive')).to_contain_text('НПД подтверждён на 10.01.2025 (дата договора)')
                assert npd.locator('[data-active-readonly] .cm-counterparty-result').is_visible()
                assert npd.evaluate("fx.fixture.npd.map(r=>r.body)")==[{'inn':'000000000184','requestDate':'2025-01-10'}]
                assert npd.evaluate("fx.fixture.npd[0].options.credentials==='omit' && fx.fixture.npd[0].options.referrerPolicy==='no-referrer'")
                npd.evaluate("fx.viewMode('edit')")
                expect(status).to_contain_text('НПД подтверждён на 10.01.2025')
                assert npd.evaluate("fx.fixture.npd.length")==1
                date=npd.get_by_label('Дата договора')
                date.fill('2025-01-11')
                expect(status.locator('.cm-review-caution')).to_contain_text('НПД не подтверждён на 11.01.2025 (дата из формы)')
                assert npd.evaluate("fx.fixture.npd.length")==2
                date.fill('2025-01-12')
                expect(status).to_contain_text('статус НПД на 12.01.2025 (дата из формы) сейчас недоступен')
                assert npd.evaluate("fx.fixture.npd.length")==2,'local budget must prevent a third request'
                npd.evaluate('window.mockNow+=61000')
                date.fill('2025-01-12')
                expect(status).to_contain_text('статус НПД на 12.01.2025 (дата из формы) сейчас недоступен')
                assert npd.evaluate("fx.fixture.npd.length")==3
                date.fill('2025-01-13')
                expect(status).to_contain_text('статус НПД на 13.01.2025 (дата из формы) сейчас недоступен')
                assert npd.evaluate("fx.fixture.npd.length")==3,'provider cooldown must be honored'
                npd.evaluate('window.mockNow+=61000')
                date.fill('2025-01-14')
                npd.wait_for_timeout(600)
                assert npd.evaluate("fx.fixture.npd.length")==4
                date.fill('2025-01-13')
                expect(status).to_contain_text('статус НПД на 13.01.2025 (дата из формы) сейчас недоступен')
                npd.wait_for_timeout(800)
                assert '14.01.2025' not in status.inner_text() and not status.locator('.cm-review-positive').count()
                date.fill('2027-01-01')
                expect(status).to_contain_text('не позже сегодняшнего дня')
                npd.evaluate("document.querySelector('[data-npd-signed-date]').setAttribute('data-npd-signed-date',''); fx.viewMode('read')")
                expect(status).to_contain_text('Дата договора не указана. Статус НПД не проверен.')
                assert npd.evaluate("fx.fixture.npd.length")==5
                npd.evaluate("window.mockNow+=61000; fx.viewMode('edit'); fx.ctx.api.auth.role='unprivileged'; fx.mount(40)")
                date.fill('2025-01-15')
                expect(status).to_contain_text('Нет доступа к проверке для этой карточки.')
                assert npd.evaluate("fx.fixture.npd.length")==5
                npd.evaluate("fx.ctx.api.auth.role='manager'; fx.mount(40)")
                date.fill('')
                expect(status).to_contain_text('02.02.2026 (сегодня; дата договора не указана)')
                assert npd.evaluate("fx.fixture.npd.at(-1).body.requestDate")=='2026-02-02'
                before=npd.evaluate("fx.fixture.npd.length")
                npd.locator('select').select_option('Физлицо')
                npd.wait_for_timeout(450)
                assert not status.is_visible() and npd.evaluate("fx.fixture.npd.length")==before
                npd.evaluate("window.mockNow+=61000");date.fill('2025-01-16')
                npd.evaluate("document.querySelector('main').__counterpartyPromptNpd('000000000184',()=>{document.querySelector('select').value='Самозанятый';document.querySelector('select').dispatchEvent(new Event('change',{bubbles:true}));})")
                expect(status).to_contain_text('НПД подтверждён на 16.01.2025')
                assert 'НПД — статус налогового режима, не проверка долгов' in status.inner_text()
                assert status.get_by_role('link',name='ФНС: участие в ЮЛ (руководитель или учредитель)').get_attribute('href')=='https://pb.nalog.ru/'
                status.get_by_role('button',name='Отметить как самозанятого').click()
                expect(status).to_contain_text('НПД подтверждён на 16.01.2025')
                assert npd.evaluate("fx.fixture.npd.length")==before+1
                assert json.load(urlopen(url+'/affiliation-counts'))=={'providerCalls':0}
                npd.locator('select').select_option('Самозанятый')
                npd.evaluate('window.mockNow+=61000; fx.mount(41); fx.viewMode("read")')
                expect(status).to_contain_text('Учредитель (участник): 1 ЮЛ по результатам DaData · действующих среди полученных: 1')
                expect(status).to_contain_text('Руководитель: 1 ЮЛ по результатам DaData · статус неизвестен: 1')
                assert json.load(urlopen(url+'/affiliation-counts'))=={'providerCalls':2}
                assert '0000000000011' not in status.inner_text()
                assert errors==[] and foreign==[],(errors,foreign)
                browser.close()
            print('PASS: LLC/IP/NPD inline, 3 widths, contrast/date/ACL/races, neutral FNS absence, manual affiliations and NPD, no outbound calls.')
        finally:srv.terminate();srv.wait(timeout=5)
if __name__=='__main__':main()
