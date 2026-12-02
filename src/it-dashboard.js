const resource = ctx.api.resource('crm_it_work');
const kinds = { support: 'Обращение', incident: 'Инцидент', maintenance: 'Плановая работа' };
const states = { open: 'В работе', waiting: 'Ждёт решения', done: 'Завершено' };
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });
const today = dateFormat.format(new Date());
const from = dateFormat.format(new Date(Date.now() - 6 * 86400000));
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

ctx.render(`<style>
  [data-it-work] { color:#1f2937; }
  [data-it-work] .it-head { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }
  [data-it-work] .it-metrics, [data-it-work] .it-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr)); gap:12px; }
  [data-it-work] .it-card { border:1px solid #e5e7eb; border-radius:8px; padding:14px; margin:10px 0; background:#fff; }
  [data-it-work] .it-metrics strong { display:block; font-size:23px; }
  [data-it-work] h2 { font-size:20px; margin:0; }
  [data-it-work] h3 { font-size:16px; }
  [data-it-work] label { display:block; }
  [data-it-work] input, [data-it-work] select, [data-it-work] textarea { box-sizing:border-box; width:100%; padding:8px; border:1px solid #cbd5e1; border-radius:6px; margin-top:4px; background:white; color:inherit; }
  [data-it-work] button { padding:7px 12px; border:1px solid #cbd5e1; border-radius:6px; background:#fff; color:#1f2937; cursor:pointer; }
  [data-it-work] button.it-primary { background:#1677ff; border-color:#1677ff; color:white; }
  [data-it-work] .it-note { color:#475569; overflow-wrap:anywhere; white-space:pre-wrap; }
  [data-it-work] .it-actions { display:flex; gap:8px; margin-top:12px; }
  [data-it-work] [role=alert] { color:#b42318; margin-top:8px; }
</style>
<section data-it-work aria-label="Работа ИТ">
  <div class="it-head"><h2>Работа ИТ</h2><button class="it-primary" type="button" data-it-add>Записать работу</button></div>
  <div data-it-form></div><div role="alert"></div><div aria-live="polite" data-it-content>Загрузка…</div>
</section>`);

const root = ctx.element.querySelector('[data-it-work]');
const content = root.querySelector('[data-it-content]');
const editor = root.querySelector('[data-it-form]');
const error = root.querySelector('[role=alert]');
const add = root.querySelector('[data-it-add]');
const options = (values, selected) => Object.entries(values).map(([key, label]) =>
  '<option value="' + key + '"' + (key === selected ? ' selected' : '') + '>' + label + '</option>').join('');
let entries = [];

function row(item) {
  return `<article class="it-card">
    <div class="it-head"><strong>${escape(item.title)}</strong><button type="button" data-it-edit="${escape(item.id)}">Изменить</button></div>
    <div class="it-note">${escape(item.work_on)} · ${escape(kinds[item.kind])} · ${escape(states[item.status])}${item.affected ? ' · ' + escape(item.affected) : ''}</div>
    ${item.summary ? '<div class="it-note">' + escape(item.summary) + '</div>' : ''}
  </article>`;
}

async function load() {
  const response = await resource.list({ paginate: false, sort: ['-work_on', '-id'] });
  entries = response.data.data;
  const weekly = entries.filter((item) => item.work_on >= from && item.work_on <= today);
  const open = entries.filter((item) => item.status !== 'done');
  function section(title, rows, empty) {
    return '<h3>' + title + '</h3>' + (rows.length ? rows.map(row).join('') : '<p class="it-note">' + empty + '</p>');
  }
  content.innerHTML = `<div class="it-metrics">
    <div class="it-card"><strong>${weekly.filter((item) => item.status === 'done').length}</strong>Завершено за 7 дней</div>
    <div class="it-card"><strong>${open.filter((item) => item.status === 'open').length}</strong>В работе</div>
    <div class="it-card"><strong>${open.filter((item) => item.status === 'waiting').length}</strong>Ждёт решения</div>
  </div>` + section('Открытые работы', open, 'Открытых работ нет.')
    + section('Завершённые работы', entries.filter((item) => item.status === 'done'), 'Завершённых работ пока нет.');
  content.querySelectorAll('[data-it-edit]').forEach((button) => button.addEventListener('click', () =>
    edit(entries.find((item) => String(item.id) === button.getAttribute('data-it-edit')))));
}

function edit(item = {}) {
  error.textContent = '';
  editor.innerHTML = `<form class="it-card">
    <label>Работа<input name="title" maxlength="160" required value="${escape(item.title)}"></label>
    <div class="it-fields">
      <label>Тип<select name="kind">${options(kinds, item.kind || 'maintenance')}</select></label>
      <label>Статус<select name="status">${options(states, item.status || 'done')}</select></label>
      <label>Дата<input name="work_on" type="date" required value="${escape(item.work_on || today)}"></label>
    </div>
    <label>Кого затронуло<input name="affected" maxlength="160" value="${escape(item.affected)}"></label>
    <label>Результат или следующий шаг<textarea name="summary" rows="3" maxlength="2000">${escape(item.summary)}</textarea></label>
    <div class="it-actions"><button class="it-primary" type="submit">Сохранить</button><button type="button" data-it-cancel>Отмена</button></div>
  </form>`;
  const form = editor.querySelector('form');
  const save = form.querySelector('[type=submit]');
  const cancel = form.querySelector('[data-it-cancel]');
  const close = () => { editor.innerHTML = ''; add.focus(); };
  cancel.addEventListener('click', close);
  form.elements.title.focus();
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = {};
    for (const key of ['title', 'kind', 'status', 'work_on', 'affected', 'summary']) {
      values[key] = form.elements[key].value.trim();
    }
    if (!values.title || (values.status === 'done' && !values.summary)) {
      error.textContent = 'Укажите работу и результат для завершённой записи.';
      return;
    }
    error.textContent = '';
    save.disabled = true;
    cancel.disabled = true;
    add.disabled = true;
    try {
      if (item.id) await resource.update({ filterByTk: item.id, values });
      else await resource.create({ values });
    } catch (e) {
      error.textContent = 'Сохранить работу не удалось. Попробуйте ещё раз.';
      save.disabled = false;
      cancel.disabled = false;
      return;
    } finally {
      add.disabled = false;
    }
    close();
    load().catch(() => { error.textContent = 'Работа сохранена, но список не обновился. Перезагрузите страницу.'; });
  });
}

add.addEventListener('click', () => edit());
load().catch(() => { content.textContent = 'Не удалось загрузить журнал ИТ.'; });
