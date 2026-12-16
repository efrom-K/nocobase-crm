// @include src/_crm-calendar-view.js
// @include src/_crm-permissions.js
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
const mtToday = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const mtState = {month: mtToday.slice(0, 7), day: mtToday, meetings: [], request: 0, view: 'month', tab: 'calendar', statsDays: 30};
const mtMeetingColor = '#4755a3';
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

crmCalendarInstallStyles();
ctx.render(`<style>
#crm-meetings [hidden]{display:none!important}
#crm-meetings .mt-event{text-align:left;width:100%}
#crm-meetings .mt-event[data-status=cancelled]{--c:#68748a!important}
#crm-meetings .mt-primary{background:#1c2d58;color:#fff;border-color:#1c2d58;font-weight:600}
#crm-meetings .mt-primary:hover{background:#2f4a8a}
#crm-meetings dialog{color:#1f2433;background:#fff;border:1px solid #dfe3ec;border-radius:8px;padding:0;width:min(680px,calc(100% - 24px));max-height:88vh;max-height:88dvh}
#crm-meetings dialog::backdrop{background:#15234070}
.mt-modal{padding:16px}.mt-modal .cal-head{align-items:flex-start}
.mt-modal h4{color:#1c2d58;margin:0;font-size:15px}
.mt-muted,.mt-modal small{color:#505d74}.mt-error{color:#a83232}.mt-text{white-space:pre-wrap;overflow-wrap:anywhere;margin:6px 0}
.mt-modal form,.mt-fields{display:grid;gap:12px}.mt-fields{grid-template-columns:repeat(3,minmax(0,1fr))}
.mt-modal label{display:grid;gap:4px;min-width:0}.mt-modal input:not([type=checkbox]),.mt-modal textarea,.mt-modal select{box-sizing:border-box;width:100%;min-width:0;background:#fff;color:#1f2433;border:1px solid #c3cad8;border-radius:6px;padding:8px;font:inherit}
.mt-modal textarea{resize:vertical;min-height:60px}.mt-modal fieldset{margin:0;min-width:0;border:1px solid #dfe3ec;border-radius:6px;padding:8px}
.mt-checks{max-height:170px;overflow:auto;display:grid;gap:5px}.mt-checks label{display:flex;align-items:center;gap:7px;overflow-wrap:anywhere}
.mt-section{display:grid;gap:8px;border-top:1px solid #dfe3ec;padding-top:12px;margin-top:14px}
.mt-msg{border:1px solid #e7ebf3;border-radius:6px;background:#f8f9fc;padding:8px 12px}.mt-thread{max-height:270px;overflow:auto;display:grid;gap:6px}
.mt-modal a{color:#2f4a8a}
@media(max-width:700px){.mt-modal{padding:12px}.mt-fields{grid-template-columns:repeat(2,minmax(0,1fr))}.mt-modal input,.mt-modal select,.mt-modal textarea{font-size:16px}}
.mt-stats{display:grid;gap:12px;min-width:0}.mt-stat-period{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.mt-stat-period .cal-chip.on{background:#e8ebf8;border-color:#4755a3;color:#26376e}
.mt-stat-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;min-width:0}.mt-stat-tile,.mt-stat-card{box-sizing:border-box;min-width:0;border:1px solid #dfe3ec;border-radius:8px;background:#fff;padding:12px}.mt-stat-label{color:#505d74;font-size:13px}.mt-stat-value{font-size:23px;font-weight:650;color:#1c2d58;margin:4px 0}.mt-stat-note{color:#68748a;font-size:12px}.mt-stat-card h3{margin:0 0 8px;color:#1c2d58;font-size:14px}.mt-stat-table-wrap{min-width:0;max-width:100%;overflow:auto}.mt-stat-table{border-collapse:collapse;min-width:650px;width:100%;font-size:13px}.mt-stat-table th,.mt-stat-table td{border-bottom:1px solid #e7ebf3;padding:7px 9px;text-align:right;white-space:nowrap}.mt-stat-table th:first-child,.mt-stat-table td:first-child{text-align:left}
@media(max-width:600px){.mt-stat-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.mt-stat-tile{padding:9px}.mt-stat-value{font-size:20px}}
</style><section class="cal" id="crm-meetings"><div class="cal-head"><h2 class="cal-title">Совещания</h2>
<div class="cal-seg" aria-label="Раздел"><button type="button" data-tab="calendar">Календарь</button><button type="button" data-tab="stats">Статистика</button></div></div>
<div class="cal-seg" data-calendar-views aria-label="Вид календаря"><button type="button" data-view="agenda">Ближайшие</button><button type="button" data-view="month">Месяц</button></div>
<div class="cal-tools"><button type="button" class="cal-chip cal-refresh" data-refresh>Обновить</button>
<button type="button" class="cal-chip mt-primary" data-create hidden>Назначить</button></div>
<div data-meeting-content aria-live="polite"></div><dialog aria-label="Карточка совещания"><div class="mt-modal"></div></dialog></section>`);

const mt = (ctx.element && ctx.element.querySelector('#crm-meetings')) || document.getElementById('crm-meetings');
const mtDialog = mt.querySelector('dialog');
const mtModal = mt.querySelector('.mt-modal');
function mtEvent(meeting) {
  const metadata = [meeting.start + '–' + meeting.end + ' МСК', mtStatuses[meeting.status],
    meeting.response && mtResponses[meeting.response], meeting.series && 'Ежемесячно'].filter(Boolean).join(' · ');
  return '<button type="button" class="cal-it mt-event" data-meeting="' + Number(meeting.id) + '" data-status="' + mtEsc(meeting.status)
    + '" style="--c:' + mtMeetingColor + '"><span class="cal-copy"><span class="cal-t">' + mtEsc(meeting.title)
    + '</span><span class="cal-s">' + mtEsc(metadata) + '</span></span></button>';
}
function mtDay(day, entries, month) {
  return '<section class="cal-day' + (month ? ' cal-month-day' : '') + '"><h3 class="cal-day-h"><time datetime="' + day + '">'
    + mtEsc(mtLabel(day)) + '</time></h3><div class="cal-day-events">'
    + (entries.map(mtEvent).join('') || '<div class="cal-empty">На этот день совещаний нет</div>') + '</div></section>';
}
function mtStatsRender(stats) {
  if (!stats) return '<div class="cal-empty">Статистика пока не загружена</div>';
  const period = mtState.statsDays ? 'за ' + (mtState.statsDays === 30 ? '30 дней' : mtState.statsDays === 90 ? '3 месяца' : 'год') : 'за всё время';
  const periods = [[30, '30 дней'], [90, '3 месяца'], [365, 'Год'], [0, 'Всё время']];
  const tile = (label, value, note) => '<div class="mt-stat-tile"><div class="mt-stat-label">' + label + '</div><div class="mt-stat-value">' + Number(value || 0)
    + '</div><div class="mt-stat-note">' + note + '</div></div>';
  const weeks = stats.weeks || [];
  const table = weeks.length ? '<div class="mt-stat-note">8 последних недель · встречи по дате проведения; выбранный период — ' + period + '</div><div class="mt-stat-table-wrap"><table class="mt-stat-table"><thead><tr><th>Неделя с</th><th>Всего</th><th>Проведено</th><th>Запланировано</th><th>Отменено</th></tr></thead><tbody>'
    + weeks.map(week => '<tr><td>' + mtEsc(week.from.slice(5)) + '–' + mtEsc(week.to.slice(5)) + '</td><td>' + Number(week.total || 0)
      + '</td><td>' + Number(week.done || 0) + '</td><td>' + Number(week.total - week.done - week.cancelled) + '</td><td>' + Number(week.cancelled || 0) + '</td></tr>').join('')
    + '</tbody></table></div>' : '<div class="cal-empty">Данных за период нет</div>';
  const responses = stats.responses || {};
  return '<div class="mt-stats"><div class="mt-stat-period" aria-label="Период">' + periods.map(p => '<button type="button" class="cal-chip' + (mtState.statsDays === p[0] ? ' on' : '')
    + '" data-period="' + p[0] + '" aria-pressed="' + (mtState.statsDays === p[0]) + '">' + p[1] + '</button>').join('') + '</div>'
    + '<div class="mt-stat-tiles">' + tile('Всего совещаний', stats.total, period) + tile('Назначено', stats.planned, 'даты в выбранном периоде')
    + tile('Предстоит', stats.upcoming, 'по всем будущим датам') + tile('Проведено', stats.done, period) + tile('Отменено', stats.cancelled, period) + '</div>'
    + '<div class="mt-stat-card"><h3>Ответы участников · ' + period + '</h3><div class="mt-stat-label">Приду: <b>' + Number(responses.yes || 0)
    + '</b> · Под вопросом: <b>' + Number(responses.maybe || 0) + '</b> · Не приду: <b>' + Number(responses.no || 0)
    + '</b> · Ожидается: <b>' + Number(responses.pending || 0) + '</b></div></div>'
    + '<div class="mt-stat-card"><h3>Динамика · 8 недель</h3>' + table + '</div></div>';
}
function mtRender() {
  for (const button of mt.querySelectorAll('[data-tab]')) {
    const current = button.dataset.tab === mtState.tab;
    button.classList.toggle('on', current);
    button.setAttribute('aria-pressed', String(current));
  }
  mt.querySelector('[data-calendar-views]').hidden = mtState.tab !== 'calendar';
  mt.querySelector('[data-create]').hidden = !mtState.canCreate || mtState.tab !== 'calendar';
  mt.querySelector('[data-refresh]').disabled = mtState.loading;
  for (const button of mt.querySelectorAll('[data-view]')) {
    const current = button.dataset.view === mtState.view;
    button.classList.toggle('on', current);
    button.setAttribute('aria-pressed', String(current));
  }
  const content = mt.querySelector('[data-meeting-content]');
  if (mtState.tab === 'stats') {
    if (mtState.loading || mtState.error) { content.innerHTML = '<div class="cal-empty">' + mtEsc(mtState.error || 'Загрузка статистики…') + '</div>'; return; }
    content.innerHTML = mtStatsRender(mtState.stats);
    return;
  }
  if (mtState.loading || mtState.error) {
    content.innerHTML = '<div class="cal-empty">' + mtEsc(mtState.error || 'Загрузка совещаний…') + '</div>';
    return;
  }
  const byDate = {};
  for (const meeting of mtState.meetings) (byDate[meeting.day] ||= []).push(meeting);
  if (mtState.view === 'agenda') {
    const days = Object.entries(byDate).filter(([, entries]) => entries.some(meeting => meeting.status !== 'cancelled'));
    content.innerHTML = days.length ? '<div class="cal-days">' + days.map(([day, entries]) =>
      mtDay(day, entries.filter(meeting => meeting.status !== 'cancelled'), false)).join('') + '</div>'
      : '<div class="cal-empty">В ближайшие 30 дней совещаний нет</div>';
    return;
  }
  content.innerHTML = crmCalendarMonthHeading(mtState.month, mtToday) + crmCalendarMonthGrid({
    month: mtState.month, today: mtToday, selected: mtState.day, byDate, dayTitle: mtLabel,
    color: meeting => meeting.status === 'cancelled' ? '#68748a' : mtMeetingColor
  }) + (mtState.day ? mtDay(mtState.day, byDate[mtState.day] || [], true) : '');
}
async function mtLoad() {
  const request = ++mtState.request;
  mtState.loading = true; mtState.error = ''; mtState.meetings = []; mtRender();
  try {
    if (mtState.tab === 'stats') {
      const start = new Date(mtToday + 'T00:00:00Z');
      if (mtState.statsDays) start.setUTCDate(start.getUTCDate() - (mtState.statsDays - 1));
      const from = mtState.statsDays ? '&from=' + mtISO(start) : '';
      const result = await mtApi('stats=1&to=' + mtToday + from);
      if (request !== mtState.request) return;
      mtState.stats = result.stats; mtState.loading = false; mtRender(); return;
    }
    const from = mtState.view === 'agenda' ? mtToday : mtISO(mtDate(mtState.month, 0, -5));
    const to = mtState.view === 'agenda' ? mtISO(mtDate(mtToday.slice(0, 7), 0, Number(mtToday.slice(8)) + 30))
      : mtISO(mtDate(mtState.month, 1, 6));
    const result = await mtApi('from=' + from + '&to=' + to);
    if (request !== mtState.request) return;
    mtState.meetings = result.meetings; mtState.canCreate = result.canCreate;
  } catch (error) {
    if (request !== mtState.request) return;
    mtState.error = error.message;
  }
  mtState.loading = false; mtRender();
}
function mtShow(title, content) {
  mtModal.innerHTML = '<div class="cal-head"><h3 class="cal-title">' + mtEsc(title) + '</h3><button type="button" class="cal-chip" data-close aria-label="Закрыть">×</button></div>'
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
      + '<div class="mt-fields"><label>Дата<input type="date" name="day" required min="' + mtToday + '" value="' + (!mtState.day || mtState.day < mtToday ? mtToday : mtState.day) + '"></label>'
      + '<label>Начало, МСК<input type="time" name="start" required value="10:00"></label><label>Конец, МСК<input type="time" name="end" required value="11:00"></label></div>'
      + '<label>Место или ссылка<input name="place" maxlength="500"></label><label>Повестка<textarea name="agenda" maxlength="8000"></textarea></label>'
      + '<label>Повтор<select name="repeat"><option value="no">Разово</option><option value="monthly">Каждый месяц</option></select></label>'
      + '<label data-repeat-count hidden>Количество встреч<input name="months" type="number" min="2" max="24" value="6"></label>'
      + '<fieldset><legend>Участники</legend><label>Поиск по имени<input type="search" data-person-search></label>'
      + mtChecklist(result.people, 'people') + '</fieldset><div><button class="cal-chip mt-primary">Назначить</button></div></form>');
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
    content += '<div class="cal-heading">' + ['yes', 'maybe', 'no'].map(key => '<button type="button" class="cal-chip" data-response="' + key + '">' + mtResponses[key] + '</button>').join('') + '</div>';
  }
  content += '</section><section class="mt-section"><h4>Протокол</h4>' + textBlock('Что сделано', meeting.progress) + textBlock('Решения', meeting.decisions);
  if (!meeting.progress && !meeting.decisions && !canManage) content += '<small>Итоги пока не внесены</small>';
  if (canManage && meeting.status !== 'cancelled') {
    content += '<form data-form="protocol"><label>Что сделано<textarea name="progress" maxlength="8000">' + mtEsc(meeting.progress) + '</textarea></label>'
      + '<label>Важные решения<textarea name="decisions" maxlength="8000">' + mtEsc(meeting.decisions) + '</textarea></label>'
      + '<fieldset><legend>Присутствовали</legend>' + mtChecklist(people, 'present', true) + '</fieldset>'
      + '<div><button class="cal-chip mt-primary">' + (meeting.status === 'done' ? 'Обновить протокол' : 'Отметить проведённым') + '</button></div></form>';
    const present = people.filter(person => person.present);
    if (meeting.status === 'done' && present.length) {
      content += '<form data-form="task"><h4>Поручение</h4><label>Что сделать<input name="title" maxlength="180" required></label>'
        + '<label>Исполнитель<select name="person">' + present.map(person => '<option value="' + Number(person.user_id) + '">' + mtEsc(person.name) + '</option>').join('')
        + '</select></label><label>Срок<input type="date" name="due"></label><div><button class="cal-chip mt-primary">Поставить задачу</button></div></form>';
    }
    if (meeting.status === 'planned') content += '<div class="cal-heading"><button type="button" class="cal-chip" data-cancel="one">Отменить встречу</button>'
      + (meeting.series ? '<button type="button" class="cal-chip" data-cancel="series">Отменить эту и следующие</button>' : '') + '</div>';
  }
  content += '</section><section class="mt-section"><h4>Обсуждение</h4><div class="mt-thread">' + (entries.map(entry =>
    '<div class="mt-msg"><small>' + mtEsc(entry.author + ' · ' + new Date(entry.created).toLocaleString('ru-RU', {timeZone: 'Europe/Moscow'}))
    + '</small><p class="mt-text">' + mtEsc(entry.body) + '</p>' + (entry.task_id ? '<a href="/admin/tskpage01?open=task:' + Number(entry.task_id) + '">Задача №' + Number(entry.task_id) + '</a>' : '') + '</div>').join('')
    || '<small>Сообщений пока нет</small>') + '</div>';
  if (canWrite) content += '<form data-form="comment"><label>Сообщение<textarea name="body" maxlength="8000" required></textarea></label><div><button class="cal-chip mt-primary">Отправить</button></div></form>';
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
  if (button.hasAttribute('data-refresh')) mtLoad();
  if (button.dataset.tab && button.dataset.tab !== mtState.tab) { mtState.tab = button.dataset.tab; mtLoad(); }
  if (button.dataset.period !== undefined) { mtState.statsDays = Number(button.dataset.period); mtLoad(); }
  if (button.dataset.view && button.dataset.view !== mtState.view) { mtState.view = button.dataset.view; mtLoad(); }
  if (button.dataset.day) {
    const day = button.dataset.day;
    mtState.day = mtState.day === day ? null : day;
    mtRender();
    mt.querySelector('[data-day="' + day + '"]')?.focus();
  }
  const monthAction = button.dataset.act;
  if (['mprev', 'mnext', 'mnow'].includes(monthAction)) {
    mtState.month = monthAction === 'mnow' ? mtToday.slice(0, 7)
      : mtISO(mtDate(mtState.month, monthAction === 'mnext' ? 1 : -1)).slice(0, 7);
    mtState.day = null;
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
