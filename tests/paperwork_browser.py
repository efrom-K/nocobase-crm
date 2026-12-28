"""Real form -> HTTP handler -> ephemeral SQLite (synthetic NocoBase fixture)."""
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def run():
    proc=subprocess.Popen(['node',str(ROOT/'tests/paperwork_fixture.cjs')],stdout=subprocess.PIPE,text=True)
    try:
        base='http://127.0.0.1:'+proc.stdout.readline().strip()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),args=['--no-sandbox'])
            for width in (1280,380):
                page=browser.new_page(viewport={'width':width,'height':860},accept_downloads=True)
                errors=[]
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.goto(base+'/admin/b5znz7yxpy3?as=clerk')
                page.get_by_role('link',name='Журнал учета').click()
                page.get_by_role('button',name='Присвоить номер').click()
                form=page.get_by_role('dialog');form.get_by_label('Объект',exact=True).select_option('1')
                number='TEST-61' if width==1280 else 'TEST-MOB'
                form.get_by_label('Номер договора').fill(number);form.get_by_label('ИНН',exact=True).fill('0000000000')
                expect(form.get_by_label('Контрагент',exact=True)).to_have_value('Тестовая мастерская')
                expect(form.get_by_label('Юридический адрес')).to_have_value('Тестовый адрес')
                if width==380:
                    # An unlisted INN must not silently retain details from the previous party.
                    form.get_by_label('ИНН',exact=True).fill('1111111111')
                    expect(form.get_by_text('Не нашли реквизиты. Заполните их вручную.')).to_be_visible()
                    expect(form.get_by_label('Контрагент',exact=True)).to_have_value('')
                    form.get_by_label('Контрагент',exact=True).fill('Введено вручную')
                form.get_by_role('button',name='Сохранить').click()
                row=page.get_by_role('row').filter(has_text=number);expect(row).to_be_visible()
                assert not row.get_by_role('link').count()
                if width==1280:
                    page.request.post(base+'/fixture/contract');page.reload()
                    expect(row.get_by_role('link',name=number)).to_have_attribute('href','/admin/b5znz7yxpy3?open=forming:5')
                    page.request.post(base+'/fixture/duplicate');page.reload();expect(row).to_be_visible()
                    assert not row.get_by_role('link').count()
                page.get_by_role('link',name='Исходящая корреспонденция').click()
                page.get_by_role('button',name='Зарегистрировать письмо').click()
                f=page.get_by_role('dialog');f.get_by_label('Номер письма').fill(str(width))
                f.get_by_label('Организация / адресат').fill('Тестовая')
                f.get_by_role('button',name='Тестовая мастерская · 0000000000').click()
                f.get_by_label('Договор (необязательно)').select_option('active:8');f.get_by_label('Содержание').fill('Синтетическое письмо')
                f.get_by_role('button',name='Сохранить').click();expect(f).to_be_visible()
                f.locator('input[type=file]').set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
                f.get_by_role('button',name='Сохранить').click();expect(f).not_to_be_visible()
                row=page.get_by_role('row').filter(has_text=str(width));expect(row.get_by_role('link',name='TEST-OLD')).to_be_visible()
                with page.expect_download() as downloaded: row.get_by_role('button',name='Скачать').click()
                assert Path(downloaded.value.path()).read_bytes()==b'%PDF-test'
                if os.environ.get('PAPERWORK_ARTIFACTS'):
                    out=Path(os.environ['PAPERWORK_ARTIFACTS']);out.mkdir(parents=True,exist_ok=True)
                    page.screenshot(path=str(out/f'outgoing-{width}.png'))
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.goto(base+'/admin/b5znz7yxpy3?tab=outgoing&as=viewer')
                expect(page.get_by_text('Записей нет')).to_be_visible()
                assert not page.get_by_role('button',name='Зарегистрировать письмо').count()
                page.goto(base+'/admin/b5znz7yxpy3?tab=outgoing&as=restricted')
                expect(page.get_by_text('Синтетическое письмо').first).to_be_visible()
                assert not page.get_by_role('button',name='Зарегистрировать письмо').count()
                if width==380:
                    page.goto(base+'/admin/b5znz7yxpy3?tab=outgoing&as=clerk')
                    page.get_by_role('button',name='Зарегистрировать письмо').click()
                    f=page.get_by_role('dialog');f.get_by_label('Номер письма').fill('PERSON')
                    f.get_by_label('Организация / адресат').fill('Условный адресат')
                    f.get_by_label('Содержание').fill('Письмо физическому лицу без договора')
                    f.locator('input[type=file]').set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
                    f.get_by_role('button',name='Сохранить').click()
                    person=page.get_by_role('row').filter(has_text='PERSON');expect(person).to_be_visible()
                    assert not person.get_by_role('link').count()
                assert not errors,errors
                page.close()
            browser.close()
        print('Desktop + mobile paperwork flows OK')
    finally:
        proc.terminate();proc.wait()
if __name__=='__main__': run()
