// @include src/_crm-loading-shapes.js
// @include src/_crm-dashboard-pdf.js
// @include src/_crm-bell.js
// @include src/_crm-xlsx.js
const resource = ctx.api.resource('crm_it_work');
const kinds = { support: 'Обращение', incident: 'Инцидент', maintenance: 'Плановая работа' };
const states = { open: 'В работе', waiting: 'Ждёт решения', done: 'Завершено' };
const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });
const today = dateFormat.format(new Date());
const from = dateFormat.format(new Date(Date.now() - 6 * 86400000));
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

if (!document.getElementById('crm-it-dashboard-style')) {
  const style = document.createElement('style');
  style.id = 'crm-it-dashboard-style';
  style.textContent = `
  [data-it-work] { color:#1f2433; }
  [data-it-work] .it-head, [data-it-work] .it-bar { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px; }
  [data-it-work] h2 { font:650 20px/1.25 var(--kn-tilda,"Tilda Sans","Segoe UI",sans-serif); color:#1c2d58; margin:0 auto 0 0; }
  [data-it-work] h3 { font-size:15px; margin:0 0 8px; }
  [data-it-work] button, [data-it-work] input, [data-it-work] select, [data-it-work] textarea {
    border:1px solid #c3cad8; border-radius:6px; padding:7px 10px; font:inherit; font-size:13.5px; background:#fff; color:inherit; box-sizing:border-box;
  }
  [data-it-work] button { cursor:pointer; }
  [data-it-work] button:hover { border-color:#1c2d58; }
  [data-it-work] .it-primary { background:#1c2d58; border-color:#1c2d58; border-radius:8px; color:#fff; font-weight:600; }
  [data-it-work] .it-primary:hover { background:#2f4a8a; }
  [data-it-work] .it-metrics, [data-it-work] .it-fields { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr)); gap:10px; margin-bottom:14px; }
  [data-it-work] .it-card, [data-it-work] .it-tile { border:1px solid #dfe3ec; border-radius:8px; padding:12px 14px; background:#fff; min-width:0; margin-bottom:12px; }
  [data-it-work] .it-tile { border-radius:10px; display:flex; flex-direction:column; text-align:left; margin:0; }
  [data-it-work] .it-tile:hover { box-shadow:0 2px 8px rgba(28,45,88,.08); }
  [data-it-work] .it-tile b { font-size:24px; font-variant-numeric:tabular-nums; }
  [data-it-work] .it-tile span { color:#3a4256; font-weight:600; }
  [data-it-work] .it-tile small { color:#1c2d58; margin-top:6px; }
  [data-it-work] .it-card label { display:block; }
  [data-it-work] form label > :is(input, select, textarea) { width:100%; margin:4px 0 8px; }
  [data-it-work] .it-note { color:#3a4256; white-space:pre-wrap; overflow-wrap:anywhere; }
  [data-it-work] .it-empty { color:#5b6478; padding:28px 12px; text-align:center; background:#f3f5f9; border-radius:8px; }
  [data-it-work] .it-table { overflow-x:auto; }
  [data-it-work] table { width:100%; border-collapse:collapse; font-size:13px; }
  [data-it-work] th, [data-it-work] td { text-align:left; padding:6px 8px; border-bottom:1px solid #f3f5f9; vertical-align:top; }
  [data-it-work] th { color:#3a4256; border-color:#dfe3ec; }
  [data-it-work] th, [data-it-work] td:first-child { white-space:nowrap; }
  [data-it-work] td :is(strong, .it-note) { display:block; min-width:170px; }
  [data-it-work] tr:hover td { background:#eef2f9; }
  [data-it-work] .it-bar input { flex:1; min-width:min(100%,180px); }
  [data-it-work] [role=alert] { color:#c23b3b; }
  @media (max-width:640px) { [data-it-work] .it-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  `;
  document.head.appendChild(style);
}

ctx.render(`<section data-it-work aria-label="Работа ИТ">
  <div class="it-head"><button type="button" data-it-back hidden>← ИТ</button><h2 data-it-title>Работа ИТ</h2><button type="button" data-it-export disabled>Выгрузить в Excel</button><button type="button" data-it-pdf disabled>Скачать PDF</button><button class="it-primary" type="button" data-it-add hidden>+ Записать работу</button></div>
  <div data-it-form></div><div role="alert"></div><div aria-live="polite" data-it-content>${crmLoadingShape('dashboard', 'Загрузка журнала…', false)}</div>
</section>`);

const root = ctx.element.querySelector('[data-it-work]');
const content = root.querySelector('[data-it-content]');
const editor = root.querySelector('[data-it-form]');
const error = root.querySelector('[role=alert]');
let canEdit = false;
const add = root.querySelector('[data-it-add]');
const options = (values, selected) => Object.entries(values).map(([key, label]) =>
  '<option value="' + key + '"' + (key === selected ? ' selected' : '') + '>' + label + '</option>').join('');
const back = root.querySelector('[data-it-back]');
const heading = root.querySelector('[data-it-title]');
const exportButton = root.querySelector('[data-it-export]');
const itPdf = root.querySelector('[data-it-pdf]');
const itReportScope = crmPdfScope();
const sections = { open: 'В работе', waiting: 'Требует решения', recent: 'Завершено за 7 дней', all: 'Журнал работ' };
let entries = [];
let section = '';
let kind = '';
let search = '';

function selected(key) {
  if (key === 'all') return entries;
  if (key === 'recent') return entries.filter((item) => item.status === 'done' && item.work_on >= from && item.work_on <= today);
  return entries.filter((item) => item.status === key);
}

function filtered() {
  const text = search.trim().toLocaleLowerCase('ru');
  return selected(section || 'all').filter((item) =>
    (!kind || item.kind === kind) &&
    (!text || [item.title, item.affected, item.summary].some((value) => String(value ?? '').toLocaleLowerCase('ru').includes(text))));
}

function table(items, empty) {
  if (!items.length) return '<div class="it-empty">' + empty + '</div>';
  return `<div class="it-table" tabindex="0" role="region" aria-label="Журнал работ"><table><thead><tr>
    <th scope="col">Дата</th><th scope="col">Работа</th><th scope="col">Тип</th><th scope="col">Статус</th><th scope="col">Кого затронуло</th>${canEdit ? '<th scope="col">Действие</th>' : ''}
  </tr></thead><tbody>${items.map((item) => `<tr>
    <td>${escape(item.work_on)}</td><td><strong>${escape(item.title)}</strong><span class="it-note">${escape(item.summary)}</span></td>
    <td>${escape(kinds[item.kind])}</td><td>${escape(states[item.status])}</td><td>${escape(item.affected)}</td>
    ${canEdit ? `<td><button type="button" data-it-edit="${escape(item.id)}" aria-label="Изменить: ${escape(item.title)}">Изменить</button></td>` : ''}
  </tr>`).join('')}</tbody></table></div>`;
}

function bindEdits() {
  content.querySelectorAll('[data-it-edit]').forEach((button) => {
    button.addEventListener('click', () =>
      edit(entries.find((item) => String(item.id) === button.getAttribute('data-it-edit'))));
  });
}

function paintTable() {
  const items = filtered();
  content.querySelector('[data-it-rows]').innerHTML = table(items, 'Работ по этим фильтрам нет.');
  exportButton.disabled = !items.length;
  bindEdits();
}

function render() {
  itPdf.disabled = !crmPdfScopeMatches(itReportScope, crmPdfScope());
  back.hidden = !section;
  heading.textContent = sections[section] || 'Работа ИТ';
  if (!section) {
    exportButton.disabled = !entries.length;
    content.innerHTML = '<div class="it-metrics">' + Object.entries(sections).map(([key, label]) =>
      `<button type="button" class="it-tile" data-it-section="${key}"><span>${label}</span><b>${selected(key).length}</b><small>Открыть →</small></button>`).join('') +
      '</div><div class="it-card"><h3>Требует внимания</h3>' + table(selected('waiting').slice(0, 5), 'Работ, требующих решения, нет.') + '</div>';
    content.querySelectorAll('[data-it-section]').forEach((button) =>
      button.addEventListener('click', () => go(button.getAttribute('data-it-section'))));
    bindEdits();
    return;
  }
  content.innerHTML = `<div class="it-bar">
    <input type="search" data-it-search aria-label="Поиск по журналу" placeholder="Поиск по журналу" value="${escape(search)}">
    <select data-it-kind aria-label="Тип работы">${options({ '': 'Все типы', ...kinds }, kind)}</select>
  </div><div class="it-card" data-it-rows></div>`;
  content.querySelector('[data-it-search]').addEventListener('input', (event) => {
    search = event.target.value;
    paintTable();
  });
  content.querySelector('[data-it-kind]').addEventListener('change', (event) => {
    kind = event.target.value;
    paintTable();
  });
  paintTable();
}

async function load() {
  const response = await resource.list({ paginate: false, sort: ['-work_on', '-id'] });
  entries = response.data.data;
  render();
}

function go(key) {
  section = key;
  kind = '';
  search = '';
  render();
  if (key) back.focus();
  else content.querySelector('[data-it-section]').focus();
}

function exportJournal() {
  error.textContent = '';
  try {
    crmXlsx('Журнал работ ИТ', {
      title: 'Журнал работ ИТ',
      filters: [['Раздел', sections[section] || sections.all], ['Тип', kinds[kind] || 'Все'], ['Поиск', search]],
      sheets: [{ name: 'Работы ИТ', cols: [
        { h: 'Дата', t: 'date' }, { h: 'Работа', w: 32 }, { h: 'Тип' }, { h: 'Статус' },
        { h: 'Кого затронуло', w: 25 }, { h: 'Результат или следующий шаг', t: 'long', w: 48 },
      ], rows: filtered().map((item) => [item.work_on, item.title, kinds[item.kind], states[item.status], item.affected, item.summary]) }],
    });
  } catch (e) {
    error.textContent = 'Не удалось выгрузить журнал.';
  }
}

function edit(item = {}) {
  if (!canEdit || !crmPdfScopeMatches(itReportScope, crmPdfScope())) return;
  error.textContent = '';
  editor.innerHTML = `<form class="it-card">
    <h3>${item.id ? 'Редактирование работы' : 'Новая работа'}</h3>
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
    if (!canEdit || !crmPdfScopeMatches(itReportScope, crmPdfScope())) return;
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

back.addEventListener('click', () => go(''));
exportButton.addEventListener('click', exportJournal);
itPdf.addEventListener('click', () => {
  const view = section, type = kind, query = search;
  const meta = ['Раздел: ' + (sections[view] || 'Сводка ИТ')];
  if (view === 'recent') meta.push('Период: ' + from + ' — ' + today);
  if (view) meta.push('Тип: ' + (kinds[type] || 'Все'));
  if (query) meta.push('Поиск: ' + query);
  crmDashboardPdf(itPdf, 'it', 'Работа ИТ · ' + (sections[view] || 'Сводка'), content, {
    sectionSelectors: '.it-metrics,.it-card', meta: meta,
    isCurrent: () => crmPdfScopeMatches(itReportScope, crmPdfScope()) && section === view && kind === type && search === query
  });
});
add.addEventListener('click', () => edit());
async function start() {
  const role = ctx.api.auth && ctx.api.auth.role;
  const response = await ctx.api.request({ url: 'auth:check' });
  const user = response.data.data;
  const roles = role && role !== '__union__' ? [role] : (user.roles || []).map((r) => r.name);
  canEdit = user.crmReadOnly !== true && roles.some((name) => ['admin','root','it_staff','company_director'].includes(name));
  add.hidden = !canEdit;
  await load();
}
start().catch(() => { content.innerHTML = '<div class="it-empty" role="alert">Не удалось загрузить журнал ИТ.</div>'; });
// @include src/_crm-workspace-ui.js
