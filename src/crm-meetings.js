// @include src/_crm-permissions.js
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
const mtToday = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const mtState = {month: mtToday.slice(0, 7), day: mtToday, meetings: [], request: 0};
const mtMonthFormat = new Intl.DateTimeFormat('ru-RU', {month: 'long', year: 'numeric', timeZone: 'UTC'});
const mtDateFormat = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const mtStatuses = {planned: 'Запланировано', done: 'Проведено', cancelled: 'Отменено'};
const mtResponses = {pending: 'Ожидается ответ', yes: 'Приду', maybe: 'Под вопросом', no: 'Не приду'};
function mtEsc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function mtDate(month, offset, day = 1) {
  const [year, part] = month.split('-').map(Number);
  return new Date(Date.UTC(year, part - 1 + offset, day));
}
function mtISO(date) { return date.toISOString().slice(0, 10); }
function mtLabel(day) { return mtDateFormat.format(new Date(day + 'T00:00:00Z')); }
async function mtApi(query, body) {
  const response = await fetch('/rqsvc/meetings' + (query ? '?' + query : ''), {
    method: body ? 'POST' : 'GET',
    headers: {'Authorization': 'Bearer ' + localStorage.getItem('NOCOBASE_TOKEN'), 'Content-Type': 'application/json'},
    body: body && JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || result.message || 'Не удалось загрузить совещания');
  return result;
}

ctx.render(`<style>
.mt{--ink:#1c2d58;--line:#e4e9f2;--muted:#586680;color:var(--ink);font:inherit}
.mt button,.mt input,.mt textarea,.mt select{font:inherit;color:inherit}
.mt button{cursor:pointer;background:white;border:1px solid var(--line);border-radius:8px;padding:8px 12px}
.mt [hidden]{display:none!important}.mt button:disabled{opacity:.55;cursor:wait}.mt button.mt-primary{background:var(--ink);color:white;border-color:var(--ink)}
.mt h2,.mt h3,.mt h4{margin:0}.mt h3{font-size:17px}
.mt-bar,.mt-actions,.mt-month{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mt-bar{justify-content:space-between;margin-bottom:16px}.mt-month strong{min-width:132px;text-align:center;text-transform:capitalize}
.mt-layout{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:16px}
.mt-panel{background:white;border:1px solid var(--line);border-radius:12px;padding:14px;min-width:0}
.mt-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;text-align:center}
.mt-grid>span{padding:5px 0;color:var(--muted);font-size:12px}
.mt-grid button{padding:4px 0;height:44px;min-width:0;display:grid;justify-items:center;align-content:center;line-height:1.15}
.mt-grid button[aria-pressed=true]{background:#e8efff;border-color:#587bbd;font-weight:700}
.mt-grid button[aria-current=date]{box-shadow:inset 0 0 0 1px #587bbd}
.mt-grid small{color:#315a9a;font-size:10px}.mt-list{display:grid;gap:8px;margin-top:12px}
.mt .mt-event{text-align:left;overflow-wrap:anywhere;display:grid;gap:4px}
.mt .mt-event[data-status=cancelled]{text-decoration:line-through;color:var(--muted)}
.mt-muted,.mt small{color:var(--muted)}.mt-error{color:#9e2525}.mt-text{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0}
.mt dialog{color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:0;width:min(680px,calc(100% - 24px));max-height:88vh;max-height:88dvh}
.mt dialog::backdrop{background:#15234070}.mt-modal{padding:16px}.mt-modal>.mt-bar{align-items:flex-start}
.mt form,.mt-fields{display:grid;gap:10px}.mt-fields{grid-template-columns:repeat(3,minmax(0,1fr))}
.mt label{display:grid;gap:4px;min-width:0}.mt input:not([type=checkbox]),.mt textarea,.mt select{box-sizing:border-box;width:100%;min-width:0;background:white;border:1px solid #c9d2e3;border-radius:8px;padding:8px}
.mt textarea{resize:vertical;min-height:60px}.mt fieldset{margin:0;min-width:0;border:1px solid var(--line);border-radius:8px;padding:8px}
.mt-checks{max-height:170px;overflow:auto;display:grid;gap:5px}.mt-checks label{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}
.mt-section{display:grid;gap:8px;border-top:1px solid var(--line);padding-top:12px;margin-top:14px}.mt-msg{border-radius:10px;background:#f0f4fa;padding:8px 10px}.mt-thread{max-height:270px;overflow:auto;display:grid;gap:6px}
.mt a{color:#28558c}.mt .mt-quiet{background:#f5f7fb}
@media(max-width:700px){.mt-layout{grid-template-columns:1fr;gap:10px}.mt-panel{padding:10px}.mt-modal{padding:12px}.mt-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.mt input,.mt select,.mt textarea{font-size:16px}.mt-grid button{height:40px}}
</style><section id="crm-meetings" class="mt"><div class="mt-bar"><h2>Совещания</h2><button type="button" class="mt-primary" data-create hidden>Назначить</button></div>
<div class="mt-layout"><section class="mt-panel" aria-label="Календарь совещаний"><div class="mt-bar"><div class="mt-month">
<button type="button" data-month="-1" aria-label="Предыдущий месяц">‹</button><strong data-caption></strong><button type="button" data-month="1" aria-label="Следующий месяц">›</button></div>
<button type="button" data-today>Сегодня</button></div><div class="mt-grid" data-grid></div></section>
<section class="mt-panel" aria-label="Совещания на выбранный день"><h3 data-day-label></h3><div class="mt-list" data-list aria-live="polite"></div></section></div>
<dialog aria-label="Карточка совещания"><div class="mt-modal"></div></dialog></section>`);

const mt = (ctx.element && ctx.element.querySelector('#crm-meetings')) || document.getElementById('crm-meetings');
const mtDialog = mt.querySelector('dialog');
const mtModal = mt.querySelector('.mt-modal');
function mtRender() {
  const first = mtDate(mtState.month, 0), last = mtDate(mtState.month, 1, 0);
  mt.querySelector('[data-caption]').textContent = mtMonthFormat.format(first);
  mt.querySelector('[data-day-label]').textContent = mtLabel(mtState.day);
  const counts = {};
  for (const meeting of mtState.meetings) if (meeting.status !== 'cancelled') counts[meeting.day] = (counts[meeting.day] || 0) + 1;
  let grid = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => '<span>' + day + '</span>').join('');
  grid += '<span></span>'.repeat((first.getUTCDay() + 6) % 7);
  for (let n = 1; n <= last.getUTCDate(); n++) {
    const day = mtISO(mtDate(mtState.month, 0, n));
    const count = counts[day] || 0;
    grid += '<button type="button" data-day="' + day + '" aria-pressed="' + (day === mtState.day) + '" aria-label="' + mtEsc(mtLabel(day) + (count ? ', совещаний: ' + count : '')) + '"'
      + (day === mtToday ? ' aria-current="date"' : '') + '>' + n + (count ? '<small>' + count + '</small>' : '') + '</button>';
  }
  mt.querySelector('[data-grid]').innerHTML = grid;
  mt.querySelector('[data-create]').hidden = !mtState.canCreate;
  const list = mt.querySelector('[data-list]');
  if (mtState.loading || mtState.error) { list.textContent = mtState.error || 'Загрузка…'; return; }
  const meetings = mtState.meetings.filter(meeting => meeting.day === mtState.day);
  list.innerHTML = meetings.map(meeting => '<button type="button" class="mt-event" data-meeting="' + Number(meeting.id) + '" data-status="' + mtEsc(meeting.status) + '"><strong>'
    + mtEsc(meeting.title) + '</strong><small>' + mtEsc(meeting.start + '–' + meeting.end + ' МСК · ' + mtStatuses[meeting.status]
      + (meeting.response ? ' · ' + mtResponses[meeting.response] : '') + (meeting.series ? ' · Ежемесячно' : '')) + '</small></button>').join('')
    || '<span class="mt-muted">На этот день совещаний нет</span>';
}
async function mtLoad() {
  const request = ++mtState.request;
  mtState.loading = true; mtState.error = ''; mtState.meetings = []; mtRender();
  try {
    const result = await mtApi('from=' + mtState.month + '-01&to=' + mtISO(mtDate(mtState.month, 1, 0)));
    if (request !== mtState.request) return;
    mtState.meetings = result.meetings; mtState.canCreate = result.canCreate;
  } catch (error) {
    if (request !== mtState.request) return;
    mtState.error = error.message;
  }
  mtState.loading = false; mtRender();
}
function mtShow(title, content) {
  mtModal.innerHTML = '<div class="mt-bar"><h3>' + mtEsc(title) + '</h3><button type="button" data-close aria-label="Закрыть">×</button></div>'
    + '<p data-modal-error class="mt-error" role="alert" hidden></p>' + content;
  if (!mtDialog.open) mtDialog.showModal();
}
function mtError(error) {
  const target = mtModal.querySelector('[data-modal-error]');
  if (target) { target.hidden = false; target.textContent = error.message; }
}
function mtChecklist(people, key, selected) {
  return '<div class="mt-checks">' + people.map(person => '<label><input type="checkbox" name="' + key + '" value="' + Number(person.user_id || person.id) + '"'
    + (selected && person.present ? ' checked' : '') + '> ' + mtEsc(person.name) + '</label>').join('') + '</div>';
}
async function mtCreate() {
  mtShow('Назначить совещание', '<p>Загрузка участников…</p>');
  try {
    const result = await mtApi('people=1');
    if (!mtDialog.open) return;
    mtShow('Назначить совещание', '<form data-form="create"><label>Тема<input name="title" required maxlength="180"></label>'
      + '<div class="mt-fields"><label>Дата<input type="date" name="day" required min="' + mtToday + '" value="' + (mtState.day < mtToday ? mtToday : mtState.day) + '"></label>'
      + '<label>Начало, МСК<input type="time" name="start" required value="10:00"></label><label>Конец, МСК<input type="time" name="end" required value="11:00"></label></div>'
      + '<label>Место или ссылка<input name="place" maxlength="500"></label><label>Повестка<textarea name="agenda" maxlength="8000"></textarea></label>'
      + '<label>Повтор<select name="repeat"><option value="no">Разово</option><option value="monthly">Каждый месяц</option></select></label>'
      + '<label data-repeat-count hidden>Количество встреч<input name="months" type="number" min="2" max="24" value="6"></label>'
      + '<fieldset><legend>Участники</legend><label>Поиск по имени<input type="search" data-person-search></label>'
      + mtChecklist(result.people, 'people') + '</fieldset><div><button class="mt-primary">Назначить</button></div></form>');
  } catch (error) { mtShow('Назначить совещание', ''); mtError(error); }
}
function mtPlace(value) {
  if (/^https?:\/\/[^\s]+$/i.test(value)) return '<a href="' + mtEsc(value) + '" target="_blank" rel="noopener noreferrer">' + mtEsc(value) + '</a>';
  return mtEsc(value);
}
function mtCard(data) {
  mtState.card = data;
  const {meeting, people, entries, canManage, canWrite} = data;
  const textBlock = (label, text) => text ? '<div><strong>' + label + '</strong><p class="mt-text">' + mtEsc(text) + '</p></div>' : '';
  let content = '<p class="mt-muted">' + mtEsc([mtLabel(meeting.day), meeting.start + '–' + meeting.end + ' МСК', mtStatuses[meeting.status], meeting.series && 'Ежемесячно'].filter(Boolean).join(' · ')) + '</p>'
    + '<p>Организатор: ' + mtEsc(meeting.organizer_name) + '</p>'
    + (meeting.place ? '<p class="mt-text">Место: ' + mtPlace(meeting.place) + '</p>' : '') + textBlock('Повестка', meeting.agenda)
    + '<section class="mt-section"><h4>Участники</h4>' + people.map(person => '<div>' + mtEsc(person.name) + ' <small>· '
      + mtEsc(person.present ? 'Присутствовал' : mtResponses[person.response]) + '</small></div>').join('');
  if (canWrite && !canManage && meeting.status === 'planned') {
    content += '<div class="mt-actions">' + ['yes', 'maybe', 'no'].map(key => '<button type="button" data-response="' + key + '">' + mtResponses[key] + '</button>').join('') + '</div>';
  }
  content += '</section><section class="mt-section"><h4>Протокол</h4>' + textBlock('Что сделано', meeting.progress) + textBlock('Решения', meeting.decisions);
  if (!meeting.progress && !meeting.decisions && !canManage) content += '<small>Итоги пока не внесены</small>';
  if (canManage && meeting.status !== 'cancelled') {
    content += '<form data-form="protocol"><label>Что сделано<textarea name="progress" maxlength="8000">' + mtEsc(meeting.progress) + '</textarea></label>'
      + '<label>Важные решения<textarea name="decisions" maxlength="8000">' + mtEsc(meeting.decisions) + '</textarea></label>'
      + '<fieldset><legend>Присутствовали</legend>' + mtChecklist(people, 'present', true) + '</fieldset>'
      + '<div><button class="mt-primary">' + (meeting.status === 'done' ? 'Обновить протокол' : 'Отметить проведённым') + '</button></div></form>';
    const present = people.filter(person => person.present);
    if (meeting.status === 'done' && present.length) {
      content += '<form data-form="task"><h4>Поручение</h4><label>Что сделать<input name="title" maxlength="180" required></label>'
        + '<label>Исполнитель<select name="person">' + present.map(person => '<option value="' + Number(person.user_id) + '">' + mtEsc(person.name) + '</option>').join('')
        + '</select></label><label>Срок<input type="date" name="due"></label><div><button class="mt-primary">Поставить задачу</button></div></form>';
    }
    if (meeting.status === 'planned') content += '<div class="mt-actions"><button type="button" data-cancel="one">Отменить встречу</button>'
      + (meeting.series ? '<button type="button" data-cancel="series">Отменить эту и следующие</button>' : '') + '</div>';
  }
  content += '</section><section class="mt-section"><h4>Обсуждение</h4><div class="mt-thread">' + (entries.map(entry =>
    '<div class="mt-msg"><small>' + mtEsc(entry.author + ' · ' + new Date(entry.created).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'}))
    + '</small><p class="mt-text">' + mtEsc(entry.body) + '</p>' + (entry.task_id ? '<a href="/admin/tskpage01?open=task:' + Number(entry.task_id) + '">Задача №' + Number(entry.task_id) + '</a>' : '') + '</div>').join('')
    || '<small>Сообщений пока нет</small>') + '</div>';
  if (canWrite) content += '<form data-form="comment"><label>Сообщение<textarea name="body" maxlength="8000" required></textarea></label><div><button class="mt-primary">Отправить</button></div></form>';
  mtShow(meeting.title, content + '</section>');
  const thread = mtModal.querySelector('.mt-thread');
  thread.scrollTop = thread.scrollHeight;
}
async function mtOpen(id) {
  mtShow('Совещание', '<p>Загрузка…</p>');
  try {
    const result = await mtApi('id=' + Number(id));
    if (mtDialog.open) mtCard(result);
  } catch (error) { mtShow('Совещание', ''); mtError(error); }
}
async function mtSave(control, payload) {
  if (mtState.saving) return;
  mtState.saving = true; control.disabled = true;
  try {
    const result = await mtApi('', payload);
    if (payload.action === 'create') {
      mtState.month = payload.day.slice(0, 7); mtState.day = payload.day;
      await mtOpen(result.id);
    } else if (mtDialog.open) mtCard(result);
    if (['create', 'cancel', 'protocol', 'response'].includes(payload.action)) await mtLoad();
  } catch (error) { mtError(error); }
  finally { mtState.saving = false; control.disabled = false; }
}
mt.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.hasAttribute('data-create')) mtCreate();
  if (button.hasAttribute('data-close')) mtDialog.close();
  if (button.dataset.day) { mtState.day = button.dataset.day; mtRender(); mt.querySelector('[data-day="' + mtState.day + '"]').focus(); }
  if (button.dataset.month || button.hasAttribute('data-today')) {
    mtState.month = button.dataset.month ? mtISO(mtDate(mtState.month, Number(button.dataset.month))).slice(0, 7) : mtToday.slice(0, 7);
    mtState.day = mtState.month === mtToday.slice(0, 7) ? mtToday : mtState.month + '-01';
    mtLoad();
  }
  if (button.dataset.meeting) mtOpen(button.dataset.meeting);
  if (button.dataset.response) mtSave(button, {action: 'response', id: mtState.card.meeting.id, response: button.dataset.response});
  if (button.dataset.cancel && window.confirm(button.dataset.cancel === 'series' ? 'Отменить эту и все следующие встречи серии?' : 'Отменить эту встречу?')) {
    mtSave(button, {action: 'cancel', id: mtState.card.meeting.id, series: button.dataset.cancel === 'series'});
  }
});
mt.addEventListener('change', event => {
  if (event.target.name === 'repeat') mtModal.querySelector('[data-repeat-count]').hidden = event.target.value !== 'monthly';
});
mt.addEventListener('input', event => {
  if (!event.target.hasAttribute('data-person-search')) return;
  const search = event.target.value.trim().toLowerCase();
  for (const label of mtModal.querySelectorAll('.mt-checks label')) label.style.display = label.textContent.toLowerCase().includes(search) ? '' : 'none';
});
mt.addEventListener('submit', event => {
  const form = event.target, action = form.dataset.form;
  if (!action) return;
  event.preventDefault();
  const values = name => [...form.querySelectorAll('input[name="' + name + '"]:checked')].map(input => Number(input.value));
  const value = name => form.elements.namedItem(name).value;
  const payload = {action};
  if (action === 'create') Object.assign(payload, {title: value('title'), day: value('day'), start: value('start'), end: value('end'),
    place: value('place'), agenda: value('agenda'), people: values('people'), months: value('repeat') === 'monthly' ? Number(value('months')) : 1});
  else {
    payload.id = mtState.card.meeting.id;
    if (action === 'comment') payload.body = value('body');
    if (action === 'protocol') Object.assign(payload, {progress: value('progress'), decisions: value('decisions'), present: values('present')});
    if (action === 'task') Object.assign(payload, {title: value('title'), due: value('due'), person: Number(value('person'))});
  }
  mtSave(event.submitter || form.querySelector('button'), payload);
});
mtLoad();
const mtDeep = (location.search || '').match(/(?:^\?|&)meeting=(\d+)(?:&|$)/);
if (mtDeep) mtOpen(mtDeep[1]);
