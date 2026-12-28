"""Real form -> HTTP handler -> ephemeral SQLite (synthetic NocoBase fixture)."""
import os
import subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
def pick(page, form, label, value):
    form.get_by_role("combobox",name=label,exact=True).click()
    dropdown=page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last
    dropdown.locator('.ant-select-item-option').filter(has_text=value).first.click()
    expect(dropdown).not_to_be_visible()

def style_signature(page):
    page.mouse.move(1,1)
    page.wait_for_timeout(250)
    return page.evaluate("""() => {
      const props=['backgroundColor','color','fontSize','fontWeight','borderBottomColor','paddingTop','paddingBottom','paddingLeft'];
      const snap=selector=>{const el=document.querySelector(selector);const s=getComputedStyle(el);return props.map(p=>s[p]);};
      return {head:snap('.ant-table-thead th'),cell:snap('.ant-table-tbody tr.ant-table-row td'),button:snap('.ant-btn-primary')};
    }""")

def snap(page, name):
    if os.environ.get('PAPERWORK_ARTIFACTS'):
        out=Path(os.environ['PAPERWORK_ARTIFACTS']);out.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(out/name))
def run():
    proc=subprocess.Popen(['node',str(ROOT/'tests/paperwork_fixture.cjs')],stdout=subprocess.PIPE,text=True)
    try:
        base='http://127.0.0.1:'+proc.stdout.readline().strip()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN'),args=['--no-sandbox'])
            for width in (1280,380):
                page=browser.new_page(viewport={'width':width,'height':860},accept_downloads=True)
                errors=[]
                page.set_default_timeout(8000)
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.goto(base+'/admin/b5znz7yxpy3?tab=registry&as=clerk')
                page.get_by_text('Тестовая мастерская').wait_for()
                baseline=style_signature(page);snap(page,f'registry-{width}.png')
                page.get_by_role('link',name='Журнал учета').click()
                page.get_by_role('button',name='Присвоить номер').click()
                form=page.get_by_role('dialog');pick(page,form,'Объект','Тестовый двор')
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
                snap(page,f'journal-form-{width}.png')
                form.get_by_role('button',name='Сохранить').click()
                row=page.get_by_role('row').filter(has_text=number);expect(row).to_be_visible()
                assert not row.get_by_role('link').count()
                native=style_signature(page);snap(page,f'journal-{width}.png')
                if width==1280:
                    assert native['head']==baseline['head'],(native,baseline)
                    assert native['cell']==baseline['cell'],(native,baseline)
                    assert native['button'][:4]==baseline['button'][:4],(native,baseline)
                else:
                    assert native['cell'][1:3]==baseline['cell'][1:3],(native,baseline)
                if width==1280:
                    page.get_by_role('button',name='Тестовый склад',exact=True).click()
                    expect(page.get_by_text('Записей нет')).to_be_visible()
                    page.get_by_role('button',name='Все объекты',exact=True).click();expect(row).to_be_visible()
                    page.get_by_role('button',name='Столбцы').click()
                    page.get_by_role('checkbox',name='ИНН',exact=True).uncheck()
                    expect(page.get_by_role('columnheader',name='ИНН')).to_have_count(0)
                    page.get_by_role('button',name='Сбросить').click();page.get_by_role('button',name='Готово').click()
                    expect(page.get_by_role('columnheader',name='ИНН')).to_be_visible()
                    # Native table sorting plus the persisted page size/column controls.
                    page.get_by_role('columnheader',name='Дата').click()
                    expect(row).to_be_visible()
                if width==1280:
                    page.request.post(base+'/fixture/contract');page.reload()
                    expect(row.get_by_role('link',name=number)).to_have_attribute('href','/admin/b5znz7yxpy3?open=forming:5')
                    page.request.post(base+'/fixture/duplicate');page.reload();expect(row).to_be_visible()
                    assert not row.get_by_role('link').count()
                page.get_by_role('link',name='Исходящая корреспонденция').click()
                page.get_by_role('button',name='Зарегистрировать письмо').click()
                f=page.get_by_role('dialog');f.get_by_label('Номер письма').fill(str(width));pick(page,f,'Юрлицо-отправитель','ООО Тестовый отправитель А')
                f.get_by_role('combobox',name='Организация / адресат').fill('Тестовая')
                option=page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter(has_text='Тестовая мастерская · 0000000000').first
                expect(option).to_be_visible(timeout=12000);option.click()
                expect(f.get_by_role('combobox',name='Организация / адресат')).to_have_value('Тестовая мастерская')
                pick(page,f,'Договор (необязательно)','TEST-OLD');f.get_by_label('Содержание').fill('Синтетическое письмо')
                f.get_by_role('button',name='Сохранить').click();expect(f).to_be_visible()
                f.locator('input[type=file]').set_input_files({'name':'test.pdf','mimeType':'application/pdf','buffer':b'%PDF-test'})
                snap(page,f'outgoing-form-{width}.png')
                f.get_by_role('button',name='Сохранить').click();expect(f).not_to_be_visible()
                row=page.get_by_role('row').filter(has_text=str(width));expect(row.get_by_role('link',name='TEST-OLD')).to_be_visible()
                with page.expect_download() as downloaded: row.get_by_role('button',name='Скачать').click()
                assert Path(downloaded.value.path()).read_bytes()==b'%PDF-test'
                if width==1280:
                    expect(page.get_by_role('columnheader',name='Объект',exact=True)).to_have_count(0)
                    page.get_by_role('button',name='Столбцы').click()
                    page.get_by_role('checkbox',name='Объект',exact=True).check()
                    page.get_by_role('button',name='Готово').click()
                    expect(page.get_by_role('columnheader',name='Объект',exact=True)).to_be_visible()
                    page.reload();expect(page.get_by_role('columnheader',name='Объект',exact=True)).to_be_visible()
                    page.get_by_role('button',name='Столбцы').click()
                    page.get_by_role('button',name='Сбросить').click()
                    page.get_by_role('button',name='Готово').click()
                    expect(page.get_by_role('columnheader',name='Объект',exact=True)).to_have_count(0)
                    expect(page.get_by_text('Фильтр по юрлицам')).to_be_visible()
                    assert page.get_by_role('button',name='Все объекты',exact=True).count()==0
                    page.get_by_role('button',name='ООО Тестовый отправитель Б',exact=True).click()
                    expect(page.get_by_text('Записей нет')).to_be_visible()
                    page.get_by_role('button',name='ООО Тестовый отправитель А',exact=True).click();expect(row).to_be_visible()
                    page.get_by_role('button',name='Все юрлица',exact=True).click();expect(row).to_be_visible()
                assert page.get_by_role('button',name='Зарегистрировать письмо').evaluate("e => getComputedStyle(e).boxShadow")=='none'
                snap(page,f'outgoing-{width}.png')
                native=style_signature(page)
                if width==1280:
                    assert native['head']==baseline['head'],(native,baseline)
                    assert native['cell']==baseline['cell'],(native,baseline)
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
                    f=page.get_by_role('dialog');f.get_by_label('Номер письма').fill('PERSON');pick(page,f,'Юрлицо-отправитель','ООО Тестовый отправитель Б')
                    f.get_by_role('combobox',name='Организация / адресат').fill('Условный адресат')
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
