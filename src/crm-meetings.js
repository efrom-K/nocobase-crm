// @include src/_crm-loading-shapes.js
// @include src/_crm-meeting-notices.js
// @include src/_crm-dashboard-pdf.js
// @include src/_crm-calendar-view.js
// @include src/_crm-permissions.js
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-meeting-call.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
const mtToday = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const mtState = {month: mtToday.slice(0, 7), day: mtToday, meetings: [], request: 0, view: 'month', tab: 'calendar', statsDays: 30};
const mtMeetingColor = '#4755a3';
const mtDateFormat = new Intl.DateTimeFormat('ru-RU', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});
const mtStatuses = {planned: 'Запланировано', done: 'Проведено', cancelled: 'Отменено'};
function mtEsc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function mtDate(month, offset, day = 1) {
  const [year, part] = month.split('-').map(Number);
  return new Date(Date.UTC(year, part - 1 + offset, day));
}
function mtISO(date) { return date.toISOString().slice(0, 10); }
function mtLabel(day) { return mtDateFormat.format(new Date(day + 'T00:00:00Z')); }
async function mtApi(query, body, endpoint='') {
  const response = await fetch('/rqsvc/meetings' + endpoint + (query ? '?' + query : ''), {
    method: body ? 'POST' : 'GET',
    headers: {'Authorization': 'Bearer ' + localStorage.getItem('NOCOBASE_TOKEN'), 'Content-Type': 'application/json'},
    body: body && JSON.stringify(body)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(result.error || result.message || 'Не удалось загрузить совещания'), {status:response.status});
  return result;
}

crmCalendarInstallStyles();
window.crmTaskStyles();
function mtInstallStyles() {
  if (document.getElementById('crm-meeting-style')) return;
  const style = document.createElement('style');
  style.id = 'crm-meeting-style';
  style.textContent = `
#crm-meetings{--mt-ink:#1c2d58;--mt-muted:#505d74;--mt-line:#dfe3ec;--mt-surface:#f5f7fb;--mt-danger:#a83232;min-width:0}
#crm-meetings [hidden]{display:none!important}
#crm-meetings .cal-title{font-size:clamp(22px,3vw,30px)}
#crm-meetings .cal-tools{justify-content:space-between}
#crm-meetings .mt-actions,#crm-meetings .mt-tags{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
#crm-meetings .mt-actions{margin-left:auto}
#crm-meetings .cal-chip[data-create]{background:var(--mt-ink);color:#fff;border-color:var(--mt-ink)}
#crm-meetings .cal-chip[data-create]:hover{background:#304779}
#crm-meetings .mt-event{text-align:left;width:100%;padding:10px 12px;gap:6px 16px;flex-wrap:wrap;align-items:baseline}
#crm-meetings .mt-event[data-status=cancelled]{--c:#68748a!important}
#crm-meetings .mt-event .cal-copy{flex:1 1 11rem}
#crm-meetings .mt-time{font-size:13px;font-variant-numeric:tabular-nums;white-space:nowrap;color:var(--mt-ink)}
#crm-meetings .mt-tags{gap:4px 6px}
#crm-meetings .mt-tag{display:inline-block;padding:2px 6px;border-radius:4px;background:#e8edf7;color:#364873;font-size:12px;line-height:1.4}
#crm-meetings .mt-tag[data-tone=done]{background:#e5f1ea;color:#285d40}
#crm-meetings .mt-tag:is([data-tone=cancelled],[data-tone=no]){background:#faeeee;color:#892f2f}
#crm-meetings .mt-tag[data-tone=yes]{background:#e5f1ea;color:#285d40}
#crm-meetings .mt-tag[data-tone=maybe]{background:#fbf0d7;color:#6b4611}
#crm-meetings .mt-state{text-align:left;padding:14px 16px;border:1px dashed var(--mt-line);border-radius:8px;background:var(--mt-surface);color:var(--mt-muted)}
#crm-meetings .mt-state[role=alert]{border-color:#edc4c4;background:#faeeee;color:var(--mt-danger);overflow-wrap:anywhere}
#crm-meetings .st{min-width:0}
#crm-meetings .st-tiles{grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))}
#crm-meetings .st-bar .cal-seg{flex-wrap:wrap}
#crm-meetings .st-card .st-ch{flex-wrap:wrap;gap:4px 12px}
#crm-meetings .st-scroll .st-t:not(.st-wk){min-width:320px}
#crm-meetings dialog{box-sizing:border-box;border:1px solid var(--mt-line);padding:0;width:min(760px,calc(100% - 24px));max-width:none;max-height:calc(100dvh - 24px);margin:auto;overflow:auto;border-radius:12px;color:inherit}
#crm-meetings dialog::backdrop{background:rgba(20,28,40,.5)}
#crm-meetings dialog[data-card]{width:min(1240px,calc(100% - 24px));height:min(820px,calc(100dvh - 24px));overflow:hidden}
#crm-meetings .mt-modal{max-width:none;min-width:0;min-height:0}
#crm-meetings [data-card] .mt-modal{height:100%;display:flex;flex-direction:column}
#crm-meetings [data-card] .tk-card-body{flex:1}
#crm-meetings .tk-box-t{margin:0;overflow-wrap:anywhere}
#crm-meetings .tk-box-h{align-items:flex-start}
#crm-meetings .tk-box-h .tk-x{flex-shrink:0}
#crm-meetings .tk-card-data .tk-card-section:first-child{margin-top:0}
#crm-meetings .tk-card-section,#crm-meetings fieldset{min-width:0}
#crm-meetings .tk-meta{grid-template-columns:repeat(2,minmax(0,1fr))}
#crm-meetings .mt-place{grid-column:1/-1}
#crm-meetings .mt-place a{overflow-wrap:anywhere}
#crm-meetings .tk-form .mt-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px 16px}
#crm-meetings dialog :is(input:not([type=checkbox]),textarea,select){border:1px solid #c3cad8;border-radius:6px;padding:7px 10px;font:inherit;font-size:13.5px;background:#fff;color:#1f2433;box-sizing:border-box;min-width:0}
#crm-meetings dialog :is(input,textarea,select):focus-visible{outline:2px solid #2f4a8a;outline-offset:1px}
#crm-meetings dialog .crm-card-chat textarea{background:#f3f5f9;border-radius:16px;padding:7px 12px}
#crm-meetings dialog .crm-card-chat textarea:focus{background:#fff}
#crm-meetings .tk-pill.st-ok{color:#2f7d4f;background:#e5f1ea;border-color:#bdd9c8}
#crm-meetings .tk-pill.st-badt{color:#a83232;background:#faeeee;border-color:#edc4c4}
#crm-meetings .tk-f input[type=checkbox]{width:auto;margin:0}
#crm-meetings .mt-checks{max-height:144px;overflow:auto;margin-top:8px;display:grid;gap:4px}
#crm-meetings .mt-checks label{display:flex;align-items:center;gap:8px;padding:6px 8px;margin:0;overflow-wrap:anywhere}
#crm-meetings .mt-checks label:hover{background:#eef2f9}
#crm-meetings .mt-error{color:var(--mt-danger);background:#faeeee;margin:0;padding:10px 20px;overflow-wrap:anywhere}
#crm-meetings .mt-text{white-space:pre-wrap;overflow-wrap:anywhere}
#crm-meetings .mt-section-form{margin-top:12px}
#crm-meetings .mt-section-form + .mt-section-form,#crm-meetings .mt-cancel{border-top:1px solid var(--mt-line);padding-top:12px}
#crm-meetings .mt-selected-people{display:flex;flex-wrap:wrap;gap:6px}
#crm-meetings .mt-selected-people:not(:empty){margin-top:8px}
#crm-meetings .mt-selected-people button{max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:left;background:var(--mt-surface)}
#crm-meetings [data-add-participant-panel]{margin-top:10px}
#crm-meetings .mt-person-row{display:flex;align-items:center;gap:8px}
#crm-meetings .mt-person-row .tk-person{flex:1;min-width:0}
#crm-meetings .mt-people{display:grid;margin:0;padding:0;list-style:none}
#crm-meetings .mt-people li{display:flex;justify-content:space-between;align-items:center;gap:6px 12px;flex-wrap:wrap;padding:6px 0}
#crm-meetings .mt-people li+li{border-top:1px solid var(--mt-line)}
#crm-meetings .mt-controls{margin-top:12px}
/* Meeting card: same quiet native-card hierarchy and controls as the registry. */
#crm-meetings dialog[data-card]{border-radius:8px;background:#fff}
#crm-meetings [data-card] .mt-modal{color:#1f2433;background:#fff}
#crm-meetings [data-card] .tk-box-h{align-items:center;padding:16px 22px;gap:12px;border-bottom:1px solid var(--mt-line);background:#fff}
#crm-meetings [data-card] .tk-box-t{font-size:20px;line-height:1.35;font-weight:600;min-width:0}
#crm-meetings .mt-card-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;line-height:1.4;font-weight:400;color:var(--mt-muted);margin-top:5px}
#crm-meetings [data-card] .tk-card-data{padding:18px 22px;background:#fff}
#crm-meetings [data-card] .tk-card-section{border:1px solid var(--mt-line);border-radius:6px;margin:0 0 12px;padding:14px 16px;background:#fff}
#crm-meetings [data-card] .tk-card-section h3{margin:0 0 12px;font-size:15px;font-weight:600;line-height:1.4;color:var(--mt-ink)}
#crm-meetings [data-card] .tk-card-section .tk-meta{gap:12px 20px;line-height:1.5}
#crm-meetings [data-card] .tk-meta .l{font-size:12px;color:var(--mt-muted);margin-bottom:3px}
#crm-meetings [data-card] .tk-form{gap:12px;margin:0}
#crm-meetings [data-card] .tk-form label{font-size:13px;font-weight:500;line-height:1.45}
#crm-meetings [data-card] .tk-f :is(input:not([type=checkbox]),textarea,select){margin-top:4px;width:100%;border:1px solid #d5d9e2;border-radius:4px;box-shadow:none;background:#fff}
#crm-meetings [data-card] .tk-f :is(input:not([type=checkbox]),select){height:34px;padding:6px 10px}
#crm-meetings [data-card] .tk-f textarea{min-height:76px;resize:vertical}
#crm-meetings [data-card] .tk-btn{min-height:32px;border-radius:4px;box-shadow:none!important;font-weight:500;white-space:normal}
#crm-meetings [data-card] button{box-shadow:none!important}
#crm-meetings [data-card] .tk-actions{justify-content:flex-start;gap:8px;flex-wrap:wrap;margin-top:8px}
#crm-meetings [data-card] .mt-section-form{margin-top:12px;gap:12px}
#crm-meetings [data-card] .mt-owner-form{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:end;gap:10px}
#crm-meetings [data-card] .mt-owner-form .full{grid-column:auto}
#crm-meetings [data-card] .mt-owner-form .tk-actions{margin-top:0}
#crm-meetings [data-card] .mt-people li{padding:6px 0;line-height:1.4}
#crm-meetings [data-card] .mt-people li:first-child{padding-top:0}
#crm-meetings [data-card] .mt-people li:last-child{padding-bottom:0}
#crm-meetings [data-card] .mt-controls{border-top:1px solid var(--mt-line);padding-top:8px;margin-top:8px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#crm-meetings [data-card] .mt-controls .tk-actions{margin-top:0}
#crm-meetings [data-card] .mt-protocol-item{padding:10px 0;border-top:1px solid var(--mt-line);line-height:1.5}
#crm-meetings [data-card] .mt-protocol-item p{margin:6px 0 0}
#crm-meetings [data-card] .mt-audit-item{padding:9px 0;border-top:1px solid var(--mt-line);font-size:13px;line-height:1.5}
#crm-meetings [data-card] .mt-audit-time{display:block;color:var(--mt-muted);font-size:12px}
#crm-meetings [data-card] .tk-card-section fieldset{margin:0;border:1px solid var(--mt-line);border-radius:4px;padding:6px 10px}
#crm-meetings [data-card] .tk-card-section legend{padding:0 4px;font-size:13px;color:var(--mt-muted)}
#crm-meetings [data-card] .tk-tl{background:#f5f7fb}
#crm-meetings [data-card] .cc-head{padding:15px 16px}
#crm-meetings [data-card] .cc-bubble{box-shadow:none}
#crm-meetings [data-card] .mt-card-summary{padding:10px 14px}
#crm-meetings [data-card] .mt-card-summary h3{margin-bottom:8px}
#crm-meetings [data-card] .mt-agenda{border-top:1px solid var(--mt-line);margin-top:10px;padding-top:8px;font-size:13px;line-height:1.45}
#crm-meetings [data-card] .mt-agenda .l{color:var(--mt-muted);font-size:12px;margin-bottom:3px}
#crm-meetings [data-card] .mt-card-summary .tk-meta{grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 14px}
#crm-meetings [data-card] .mt-call-card{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:10px 14px}
#crm-meetings [data-card] .mt-call-card h3{margin:0}
#crm-meetings [data-card] .mt-call-card .mt-call-copy{grid-column:1;grid-row:2;line-height:1.35;font-size:12px;color:var(--mt-muted)}
#crm-meetings [data-card] .mt-call-card .tk-actions{grid-column:2;grid-row:1/3;margin:0}
#crm-meetings [data-card] .mt-call-card [role=status]:empty{display:none}
#crm-meetings [data-card] .mt-call-card [role=status]{grid-column:1/-1}
#crm-meetings [data-card] .mt-participant-list{max-height:144px;overflow:auto;overscroll-behavior:contain}

@media(max-width:850px){
  #crm-meetings dialog[data-card]{width:100%;height:100dvh;max-height:none;border:0;border-radius:0}
  #crm-meetings [data-card] .tk-card-body{grid-template-columns:minmax(0,1fr);grid-template-areas:"details"}
  #crm-meetings [data-card] [data-task-pane=chat] .tk-card-body{grid-template-areas:"thread"}
  #crm-meetings .tk-card-body .tk-tl{border-left:0}
  #crm-meetings [data-card] .tk-box-h{padding:10px 14px}
  #crm-meetings [data-card] .tk-box-t{font-size:18px}
  #crm-meetings [data-card] .tk-card-data{padding:12px}
  #crm-meetings [data-card] .tk-card-section{padding:12px}
  #crm-meetings [data-card] .mt-owner-form{grid-template-columns:minmax(0,1fr)}
  #crm-meetings [data-card] .mt-card-summary .tk-meta{grid-template-columns:repeat(2,minmax(0,1fr))}
  #crm-meetings [data-card] .mt-call-card{grid-template-columns:minmax(0,1fr)}
  #crm-meetings [data-card] .mt-call-card .tk-actions{grid-column:1;grid-row:auto}
  #crm-meetings [data-card] .tk-btn{min-height:44px}
  #crm-meetings [data-card] .tk-f :is(input:not([type=checkbox]),select){height:44px}
}
@media(max-width:600px){
  #crm-meetings .cal-seg button,#crm-meetings .cal-chip,#crm-meetings dialog .tk-x{min-height:44px}
  #crm-meetings dialog:not([data-card]){width:100%;max-height:100dvh;border-radius:0}
  #crm-meetings .tk-box-h,#crm-meetings .tk-box-b{padding-left:12px;padding-right:12px}
  #crm-meetings .tk-form,#crm-meetings .tk-form .mt-fields{grid-template-columns:minmax(0,1fr)}
  #crm-meetings dialog :is(input:not([type=checkbox]),textarea,select){font-size:16px}
}
`;
  document.head.appendChild(style);
}
mtInstallStyles();
ctx.render(`<section class="cal" id="crm-meetings"><div class="cal-head"><h2 class="cal-title">Совещания</h2>
<div class="cal-seg" aria-label="Раздел"><button type="button" data-tab="calendar">Календарь</button><button type="button" data-tab="stats">Статистика</button><button type="button" data-tab="archive">Отменённые</button></div></div>
<div class="cal-tools"><div class="cal-seg" data-calendar-views aria-label="Вид календаря"><button type="button" data-view="agenda">Ближайшие</button><button type="button" data-view="month">Месяц</button></div>
<div class="mt-actions"><button type="button" class="cal-chip cal-refresh" data-refresh>Обновить</button>
<button type="button" class="cal-chip on" data-create hidden>Назначить</button></div></div>
<div data-meeting-content aria-live="polite"></div><dialog aria-labelledby="mt-dialog-title"><div class="mt-modal tk-box"></div></dialog></section>`);

const mt = (ctx.element && ctx.element.querySelector('#crm-meetings')) || document.getElementById('crm-meetings');
const mtDialog = mt.querySelector('dialog');

const mtModal = mt.querySelector('.mt-modal');
function mtTag(label, tone = '') {
  return label ? '<span class="mt-tag" data-tone="' + mtEsc(tone) + '">' + mtEsc(label) + '</span>' : '';
}
function mtNotice(text, kind = '') {
  return '<div class="cal-empty mt-state"' + (kind ? ' role="' + kind + '"' : '') + '>' + mtEsc(text) + '</div>';
}
function mtEvent(meeting) {
  return '<button type="button" class="cal-it mt-event" data-meeting="' + Number(meeting.id) + '" data-status="' + mtEsc(meeting.status)
    + '" style="--c:' + mtMeetingColor + '"><span class="mt-time">' + mtEsc(meeting.start + '–' + meeting.end + ' МСК')
    + '</span><span class="cal-copy"><span class="cal-t">' + mtEsc(meeting.title)
    + '</span><span class="mt-tags">' + mtTag(mtStatuses[meeting.status], meeting.status)
    + (meeting.series ? mtTag('Серия') : '') + '</span></span></button>';
}
function mtDay(day, entries, month) {
  return '<section class="cal-day' + (month ? ' cal-month-day' : '') + '"><h3 class="cal-day-h"><time datetime="' + day + '">'
    + mtEsc(mtLabel(day)) + '</time></h3><div class="cal-day-events">'
    + (entries.map(mtEvent).join('') || mtNotice('На этот день совещаний нет')) + '</div></section>';
}
function mtPdfSessionToken() {
  try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
}
const mtPdfToken = mtPdfSessionToken(), mtPdfRole = ctx?.api?.auth?.role;
function mtPdfCurrent() {
  return Boolean(mtPdfToken && mtPdfToken === mtPdfSessionToken() && mtPdfRole === ctx?.api?.auth?.role);
}
function mtStatsRender(stats) {
  if (!stats) return mtNotice('Статистика пока не загружена');
  const periods = [[30, '30 дней'], [90, '3 месяца'], [365, 'Год'], [0, 'Всё время']];
  const period = mtState.statsDays ? 'за ' + periods.find(p => p[0] === mtState.statsDays)[1].toLowerCase() : 'за всё время';
  const tiles = [
    ['Всего совещаний', stats.total, period], ['Запланировано', stats.planned, period],
    ['Предстоит', stats.upcoming, 'сегодня и позже'], ['Проведено', stats.done, period],
    ['Отменено', stats.cancelled, period]
  ];
  const weeks = stats.weeks || [];
  const rows = [
    ['Всего', w => w.total], ['Запланировано', w => w.total - w.done - w.cancelled],
    ['Проведено', w => w.done], ['Отменено', w => w.cancelled]
  ];
  const cell = value => '<td class="n">' + (Number(value) || '<span class="st-mute">0</span>') + '</td>';
  const date = day => day.slice(8, 10) + '.' + day.slice(5, 7);
  const card = (title, hint, content) => '<section class="st-card"><div class="st-ch"><h3 class="st-ct">' + title
    + '</h3><span class="st-hint">' + hint + '</span></div>' + content + '</section>';
  const weekTable = weeks.length ? '<div class="st-scroll" tabindex="0" role="region" aria-label="Сводка по неделям"><table class="st-t st-wk"><thead><tr><th scope="col">Неделя с</th>'
    + weeks.map(w => '<th class="n" scope="col">' + mtEsc(date(w.from)) + '</th>').join('') + '</tr></thead><tbody>'
    + rows.map(([label, count]) => '<tr><th scope="row">' + label + '</th>' + weeks.map(w => cell(count(w))).join('') + '</tr>').join('')
    + '</tbody></table></div>' : mtNotice('Данных за период нет');
  return '<div class="st"><div class="st-bar"><span class="st-lbl">Период</span><div class="cal-seg" aria-label="Период">'
    + periods.map(([days, label]) => '<button type="button" class="' + (mtState.statsDays === days ? 'on' : '')
      + '" data-period="' + days + '" aria-pressed="' + (mtState.statsDays === days) + '">' + label + '</button>').join('') + '</div><button type="button" class="tk-btn" data-mt-pdf>Скачать PDF</button></div>'
    + '<div class="st-tiles">' + tiles.map(([label, value, note]) => '<div class="st-tile"><div class="st-tl">' + label
      + '</div><div class="st-tv">' + Number(value || 0) + '</div><div class="st-tn">' + note + '</div></div>').join('') + '</div>'
    + card('Неделя за неделей', 'Последние 8 недель в пределах выбранного периода', weekTable) + '</div>';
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
  if (mtState.loading || mtState.error) {
    content.innerHTML = mtState.error
      ? mtNotice(mtState.error, 'alert')
      : crmLoadingShape(mtState.tab === 'stats' ? 'chart' : mtState.view === 'agenda' ? 'list' : 'calendar', mtState.tab === 'stats' ? 'Загрузка статистики…' : 'Загрузка совещаний…');
    return;
  }
  if (mtState.tab === 'stats') {
    content.innerHTML = mtStatsRender(mtState.stats);
    const button = mtPdfCurrent() ? content.querySelector('[data-mt-pdf]') : null;
    if (button) {
      button.disabled = !mtPdfCurrent();
      button.addEventListener('click', function() {
        const period = content.querySelector('[data-period][aria-pressed="true"]');
        if (mtPdfCurrent()) crmDashboardPdf(button, 'meetings', 'Статистика совещаний', content, {
          sectionSelectors: '.st-tiles, .st-card',
          meta: ['Период: ' + (period ? period.textContent : '—'), 'По дату: ' + mtLabel(mtToday) + ' (МСК)']
        });
      });
    }
    return;
  }
  const byDate = {};
  for (const meeting of mtState.meetings) {
    if ((meeting.status === 'cancelled') !== (mtState.tab === 'archive')) continue;
    if (mtState.tab === 'archive' && !meeting.day.startsWith(mtState.month)) continue;
    (byDate[meeting.day] ||= []).push(meeting);
  }
  if (mtState.tab === 'archive') {
    const days=Object.entries(byDate);
    content.innerHTML=crmCalendarMonthHeading(mtState.month,mtToday) + (days.length ? '<div class="cal-days">'+days.map(([day,entries])=>mtDay(day,entries,false)).join('')+'</div>' : mtNotice('В этом месяце отменённых совещаний нет'));
    return;
  }
  if (mtState.view === 'agenda') {
    const days = Object.entries(byDate).filter(([, entries]) => entries.some(meeting => meeting.status !== 'cancelled'));
    content.innerHTML = days.length ? '<div class="cal-days">' + days.map(([day, entries]) =>
      mtDay(day, entries.filter(meeting => meeting.status !== 'cancelled'), false)).join('') + '</div>'
      : mtNotice('В ближайшие 30 дней совещаний нет');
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
    const from = mtState.tab === 'calendar' && mtState.view === 'agenda' ? mtToday : mtISO(mtDate(mtState.month, 0, -5));
    const to = mtState.tab === 'calendar' && mtState.view === 'agenda' ? mtISO(mtDate(mtToday.slice(0, 7), 0, Number(mtToday.slice(8)) + 30))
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
function mtShow(title, content, status = '') {
  mtDialog.toggleAttribute('data-card', Boolean(status));
  mtModal.toggleAttribute('data-tk-card', Boolean(status));
  if (!status || !mtModal.hasAttribute('data-task-pane')) mtModal.setAttribute('data-task-pane', 'details');
  const pane = mtModal.getAttribute('data-task-pane');
  mtModal.innerHTML = '<header class="tk-box-h"><h3 class="tk-box-t" id="mt-dialog-title">' + mtEsc(title) + status
    + '</h3><button type="button" class="tk-x" data-close aria-label="Закрыть">×</button></header>'
    + '<p data-modal-error class="mt-error" role="alert" hidden></p>'
    + (status ? '<div class="tk-card-switch" role="group" aria-label="Разделы совещания"><button type="button" data-mt-pane="details" aria-pressed="' + (pane === 'details') + '">Сведения</button><button type="button" data-mt-pane="chat" aria-pressed="' + (pane === 'chat') + '">Переписка</button></div>' + content
      : '<div class="tk-box-b">' + content + '</div>');
  if (!mtDialog.open) mtDialog.showModal();
}
function mtField(label, input, full = false, extra = '') {
  return '<div class="tk-f' + (full ? ' full' : '') + '"' + extra + '><label>' + label + input + '</label></div>';
}
function mtError(error) {
  const target = mtModal.querySelector('[data-modal-error]');
  if (target) { target.hidden = false; target.textContent = error.message; }
}
function mtValidateMeetingTime(form) {
  const day=form.elements.namedItem('day')?.value, start=form.elements.namedItem('start')?.value, end=form.elements.namedItem('end')?.value;
  if (!day || !start || !end) return false;
  const dateError = 'Выберите время в будущем', timeError = form.dataset.form === 'reschedule' ? 'Проверьте дату и время' : 'Проверьте дату, время и число повторений';
  const error = !Number.isFinite(Date.parse(day+'T'+start+':00+03:00')) || start>=end ? timeError : Date.parse(day+'T'+start+':00+03:00')<=Date.now() ? dateError : '';
  const target = mtModal.querySelector('[data-modal-error]');
  if (error) mtError(new Error(error));
  else if (target && [dateError,timeError].includes(target.textContent)) {target.textContent='';target.hidden=true;}
  return !error;
}
function mtChecklist(people, key, selected) {
  return '<div class="mt-checks">' + people.map(person => '<label><input type="checkbox" name="' + key + '" value="' + Number(person.user_id || person.id) + '"'
    + (selected && person.present ? ' checked' : '') + '> ' + mtEsc(person.name) + '</label>').join('') + '</div>';
}
async function mtCreate() {
  mtShow('Назначить совещание', crmLoadingShape('form', 'Загрузка участников…'));
  try {
    const result = await mtApi('people=1');
    if (!mtDialog.open) return;
    const people = result.people;
    mtShow('Назначить совещание', '<form data-form="create"><div class="tk-form">'
      + mtField('Тема <i>*</i>', '<input name="title" required maxlength="180" placeholder="Например: итоги недели">', true)
      + '<div class="mt-fields full">'
      + mtField('Дата <i>*</i>', '<input type="date" name="day" required min="' + mtToday + '" value="' + (!mtState.day || mtState.day < mtToday ? mtToday : mtState.day) + '">')
      + mtField('Начало, МСК <i>*</i>', '<input type="time" name="start" required value="10:00">')
      + mtField('Окончание, МСК <i>*</i>', '<input type="time" name="end" required value="11:00">') + '</div>'
      + mtField('Место или ссылка', '<input name="place" maxlength="500" placeholder="Переговорная или ссылка на звонок">', true)
      + mtField('Повестка', '<textarea name="agenda" maxlength="8000" placeholder="Что нужно обсудить"></textarea>', true)
      + mtField('Повтор', '<select name="repeat"><option value="no">Разово</option><option value="daily">Каждый день</option><option value="weekly">Каждую неделю</option><option value="biweekly">Раз в две недели</option><option value="monthly">Каждый месяц</option><option value="quarterly">Каждый квартал</option></select>')
      + mtField('Количество встреч', '<input name="months" type="number" min="2" max="24" value="6">', false, ' data-repeat-count hidden')
      + '<fieldset class="tk-card-section full"><legend>Участники <span data-mt-count class="tk-hint">0 выбрано</span></legend>'
      + '<div class="mt-person-row">' + window.crmTaskPersonPicker(people.map(p => ['u' + Number(p.id), p.name, '']), 'data-meeting-person', 'Участник', '', 'Выберите сотрудника')
      + '<button type="button" class="tk-btn" data-add-person>Добавить</button></div><div class="mt-selected-people" data-selected-people aria-live="polite"></div><input type="hidden" name="people" value=""></fieldset>'
      + mtField('Ответственный за главный протокол <i>*</i>', '<select name="protocolOwner" required><option value="">Выберите ответственного</option><option value="' + Number(result.currentUserId) + '">Организатор (я)</option></select>', true) + '</div>'
      + '<div class="tk-actions"><button class="tk-btn pri" type="submit">Назначить</button><button class="tk-btn link" type="button" data-close>Отмена</button></div></form>');
    window.crmBindTaskPeople(mtModal, (input, menu) => {
      const field = input.getBoundingClientRect();
      const bounds = mtDialog.getBoundingClientRect();
      const up = bounds.bottom - field.bottom < 180 && field.top - bounds.top > 180;
      menu.style.top = up ? 'auto' : 'calc(100% + 4px)';
      menu.style.bottom = up ? 'calc(100% + 4px)' : 'auto';
    });
    mtBindMeetingPeople(mtModal);
  } catch (error) { mtShow('Назначить совещание', ''); mtError(error); }
}
function mtBindMeetingPeople(root) {
  const picker = root.querySelector('[data-meeting-person]'), add = root.querySelector('[data-add-person]');
  const list = root.querySelector('[data-selected-people]'), hidden = root.querySelector('input[name=people]');
  if (!picker || !add) return;
  const selected = new Map();
  function sync() {
    hidden.value = [...selected.keys()].join(',');
    root.querySelector('[data-mt-count]').textContent = selected.size + ' выбрано';
    const owner = root.querySelector('select[name=protocolOwner]');
    const chosen = owner.value, organizer = Number(owner.options[1].value);
    while (owner.options.length > 2) owner.remove(2);
    for (const [id, name] of selected) if (id !== organizer) {
      const option=document.createElement('option');option.value=String(id);option.textContent=name;owner.appendChild(option);
    }
    owner.value = chosen;
    if (owner.selectedIndex < 0) owner.value = '';

  }
  add.addEventListener('click', () => {
    const key = window.crmTaskPersonKey(picker);
    if (!key || selected.has(Number(key.slice(1)))) { picker.focus(); return; }
    if (selected.size >= 50) { mtError(new Error('Можно выбрать до 50 участников')); return; }
    const id = Number(key.slice(1)), name = picker.value;
    selected.set(id, name);
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'tk-btn';
    chip.textContent = name + ' ×';
    chip.setAttribute('aria-label', 'Убрать: ' + name);
    chip.addEventListener('click', () => {
      selected.delete(id);
      chip.remove();
      sync();
      root.querySelector('select[name=protocolOwner]').focus();
    });
    list.appendChild(chip);
    picker.value = '';
    picker.setAttribute('data-person-key', '');
    sync();
    // Do not reopen the participant popup over the following select.
    root.querySelector('select[name=protocolOwner]').focus();
  });
}
function mtPlace(value) {
  if (/^https?:\/\/[^\s]+$/i.test(value)) return '<a href="' + mtEsc(value) + '" target="_blank" rel="noopener noreferrer">' + mtEsc(value) + '</a>';
  return mtEsc(value);
}
function mtCard(data, legacyNoticeIds=[]) {
  mtState.card = data;
  const {meeting, people, entries, canManage, canWrite, canProtocol, canPersonal, canTask} = data;
  const textBlock = (label, text) => text ? '<div><strong>' + label + '</strong><p class="mt-text">' + mtEsc(text) + '</p></div>' : '';
  const statusClass = meeting.status === 'done' ? 'st-ok' : meeting.status === 'cancelled' ? 'st-badt' : '';
  const status = '<span class="mt-card-meta"><span class="tk-pill ' + statusClass + '">' + mtEsc(mtStatuses[meeting.status]) + '</span> · №' + Number(meeting.id) + '</span>';
  const meta = (label, value, extra = '') => '<div class="' + extra + '"><div class="l">' + label + '</div>' + value + '</div>';
  let content = '<div class="tk-card-body"><div class="tk-card-data"><section class="tk-card-section mt-card-summary"><h3>Сведения о совещании</h3><div class="tk-meta">'
    + meta('Дата', mtEsc(mtLabel(meeting.day))) + meta('Время, МСК', mtEsc(meeting.start + '–' + meeting.end))
    + meta('Организатор', mtEsc(meeting.organizer_name)) + (meeting.series ? meta('Тип', 'Серия встреч') : '')
    + (meeting.place ? meta('Место или ссылка', mtPlace(meeting.place), 'mt-place') : '') + '</div>'
    + (meeting.agenda ? '<div class="mt-agenda"><div class="l">Повестка</div><div class="mt-text">' + mtEsc(meeting.agenda) + '</div></div>' : '')
    + (canManage && meeting.status === 'planned' ? '<div class="tk-actions"><button type="button" class="tk-btn" data-show-reschedule aria-expanded="false">Перенести</button></div><form data-form="reschedule" class="tk-form mt-section-form" hidden>'
      + '<div class="mt-fields full">' + mtField('Дата', '<input type="date" name="day" required min="' + mtToday + '" value="' + mtEsc(meeting.day) + '">')
      + mtField('Начало, МСК', '<input type="time" name="start" required value="' + mtEsc(meeting.start) + '">') + mtField('Окончание, МСК', '<input type="time" name="end" required value="' + mtEsc(meeting.end) + '">') + '</div>'
      + (meeting.series ? '<div class="tk-hint full">Переносится только эта встреча серии.</div>' : '')
      + '<div class="tk-actions full"><button type="submit" class="tk-btn pri">Сохранить перенос</button><button type="button" class="tk-btn" data-hide-reschedule>Отмена</button></div></form>' : '') + '</section>'
    + '<section class="tk-card-section"><h3>Участники <small class="tk-hint">' + people.length + '</small></h3>'
    + (people.length ? '<ul class="mt-people mt-participant-list">' + people.map(person => '<li><span>' + mtEsc(person.name) + '</span>'
      + (person.present ? mtTag('Присутствовал','done') : '') + '</li>').join('') + '</ul>'
      : '<div class="tk-hint">Участники не добавлены</div>');
  const ownParticipant = people.find(person => Number(person.user_id) === Number(data.currentUserId));
  const onRoster = Boolean(ownParticipant);
  if (canManage && meeting.status === 'planned' && people.length < 50) {
    content += '<div class="tk-actions"><button type="button" class="tk-btn" data-show-add-participant>Добавить участника</button></div><div data-add-participant-panel hidden></div>';
  }
  if (canManage && !onRoster && meeting.status === 'planned' && people.length < 50) {
    content += '<div class="tk-actions"><button type="button" class="tk-btn" data-join-self>Добавить себя</button></div>';
  }
  content += '</section>' + mtMeetingCallHtml(data) + '<section class="tk-card-section"><h3>Главный протокол</h3>';
  content += '<div class="tk-hint">Ответственный: ' + mtEsc(data.protocolOwnerName || 'Не указан') + '</div>';
  if (canManage && meeting.status !== 'cancelled') {
    const owners = [{user_id:meeting.organizer, name:meeting.organizer_name}, ...people.filter(p => p.user_id !== meeting.organizer)];
    content += '<form data-form="protocolOwner" class="tk-form mt-section-form mt-owner-form">'
      + mtField('Ответственный', '<select name="protocolOwner" required>' + owners.map(person => '<option value="' + Number(person.user_id) + '"' + (person.user_id === meeting.protocol_owner ? ' selected' : '') + '>' + mtEsc(person.name) + '</option>').join('') + '</select>', true)
      + '<div class="tk-actions full"><button class="tk-btn">Сменить ответственного</button></div></form>';
  }
  if (!canProtocol || meeting.status === 'cancelled') content += textBlock('Что сделано', meeting.progress) + textBlock('Решения', meeting.decisions);
  if (!meeting.progress && !meeting.decisions && (!canProtocol || meeting.status === 'cancelled')) content += '<small>Итоги пока не внесены</small>';
  if (canProtocol && meeting.status !== 'cancelled') {
    content += '<form data-form="protocol" class="tk-form mt-section-form">' + mtField('Что сделано', '<textarea name="progress" maxlength="8000">' + mtEsc(meeting.progress) + '</textarea>', true)
      + mtField('Важные решения', '<textarea name="decisions" maxlength="8000">' + mtEsc(meeting.decisions) + '</textarea>', true)
      + '<fieldset class="full"><legend>Присутствовали</legend>' + mtChecklist(people, 'present', true) + '</fieldset>'
      + '<div class="tk-actions full"><button class="tk-btn pri">' + (meeting.status === 'done' ? 'Обновить протокол' : 'Отметить проведённым') + '</button></div></form>';
  }
  if (canTask) {
    const present = people.filter(person => person.present);
    if (meeting.status === 'done' && present.length) {
      content += '<form data-form="task" class="tk-form mt-section-form"><h3 class="full">Поручение</h3><div class="tk-f full"><label>Что сделать<input name="title" maxlength="180" required></label></div>'
        + '<div class="tk-f"><label>Исполнитель<select name="person">' + present.map(person => '<option value="' + Number(person.user_id) + '">' + mtEsc(person.name) + '</option>').join('')
        + '</select></label></div><div class="tk-f"><label>Срок<input type="date" name="due"></label></div><div class="tk-actions full"><button class="tk-btn pri">Поставить задачу</button></div></form>';
    }
  }
  if (canManage) {
    if (meeting.status === 'planned') content += '<div class="tk-actions mt-cancel"><button type="button" class="tk-btn warn" data-cancel="one">Отменить встречу</button>'
      + (meeting.series ? '<button type="button" class="tk-btn warn" data-cancel="series">Отменить эту и следующие</button>' : '') + '</div>';
  }
  content += '</section><section class="tk-card-section"><h3>Личные протоколы участников</h3>';
  const notes = data.personalProtocols || [], own = notes.find(note => note.author_id === data.currentUserId);
  if (canPersonal && meeting.status !== 'cancelled') {
    content += '<form data-form="personalProtocol" class="tk-form mt-section-form">'
      + mtField('Мой протокол', '<textarea name="body" maxlength="8000" placeholder="Ваши итоги и заметки, видимые участникам совещания">' + mtEsc(own?.body || '') + '</textarea>', true)
      + '<div class="tk-actions full"><button class="tk-btn pri">Сохранить личный протокол</button></div></form>';
  }
  for (const note of notes.filter(n => n.body)) {
    content += '<div class="mt-protocol-item"><strong>' + mtEsc(note.author_name) + '</strong> <small class="tk-hint">' + mtEsc(new Date(note.updated).toLocaleString('ru-RU', {timeZone:'Europe/Moscow'})) + '</small><p class="mt-text">' + mtEsc(note.body) + '</p></div>';
  }
  if (!notes.some(n => n.body)) content += '<div class="tk-hint">Личных протоколов пока нет</div>';
  content += '</section><section class="tk-card-section"><h3>История протоколов</h3>';
  const labels = {assign:'Назначение ответственного',master:'Изменение главного протокола',personal:'Изменение личного протокола'};
  for (const row of data.protocolAudit || []) {
    const name = uid => uid === meeting.organizer ? meeting.organizer_name : people.find(p => p.user_id === uid)?.name || '#' + uid;
    content += '<div class="mt-audit-item mt-text"><time class="mt-audit-time">' + mtEsc(new Date(row.created).toLocaleString('ru-RU', {timeZone:'Europe/Moscow'})) + '</time><strong>' + mtEsc(row.actor_name) + '</strong>' + ' · ' + mtEsc(labels[row.action] || row.action) + (row.new_owner ? ': ' + mtEsc(name(row.new_owner)) : '') + '</div>';
  }
  content += '</section></div><section class="tk-tl"></section></div>';
  mtShow(meeting.title, content, status);
  mtBindMeetingCall(mtModal,data);
  const members = [{id:meeting.organizer, name:meeting.organizer_name}, ...people.filter(p => Number(p.user_id) !== Number(meeting.organizer)).map(p => ({id:p.user_id, name:p.name}))];
  const me = window.__crmProf?.me;
  const threadRoot = mtModal.querySelector('.tk-tl');
  const chat = window.crmCardChat(threadRoot, {
    title:'Переписка по совещанию', members, me:me?.id, limit:8000,autoSizeComposer:true,
    accept:'.pdf,.png,.jpg,.jpeg,.gif,.webp,.docx,.xlsx,.pptx,.zip,.txt,.csv',fetchFile:window.crmCardFile,
    send:canWrite ? async (text,file) => {
      if (mtState.saving) throw new Error('Дождитесь сохранения изменений');
      mtState.saving = true;
      try {
        let payload={action:'comment',id:meeting.id,body:text},endpoint='';
        const token=localStorage.getItem('NOCOBASE_TOKEN'),role=ctx.api.auth?.role;
        if(file){
          if (!file.size || file.size>8*1024*1024) throw new Error('Вложение должно быть не больше 8 МБ');
          const base64=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Не удалось прочитать файл'));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);});
          if(mtState.card!==data || !mtDialog.open || token!==localStorage.getItem('NOCOBASE_TOKEN') || role!==ctx.api.auth?.role) throw new Error('Карточка закрыта или сеанс изменился');
          payload={...payload,file:{name:file.name,base64}};endpoint='/comment-with-file';
        }
        const updated = await mtApi('',payload,endpoint);
        if (mtState.card !== data || !mtDialog.open) return;
        data.entries = updated.entries;
        live.accept(updated.entries);
      } finally { mtState.saving = false; }
    } : null
  });
  const acknowledge = mtBindNoticeReader(threadRoot,data,legacyNoticeIds);
  function refreshThread(rows) {
    chat.update(rows.map(entry => {
      // Older entries have no author ID. Only a unique roster match is a visual hint.
      const matches = members.filter(p => p.name === entry.author);
      return {
        id:entry.author_id || (matches.length === 1 ? matches[0].id : null),
        author:entry.author, text:entry.body, task:entry.task_id,file:entry.file,
        time:new Date(entry.created).toLocaleString('ru-RU', {timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'})
      };
    }));
    acknowledge(rows);
  }
  refreshThread(entries);
  const live = window.crmThreadLive(threadRoot, async () => (await mtApi('id=' + Number(meeting.id))).entries, refreshThread, {failed:chat.failed});
  mtState.chatOpen=()=>{if (mtState.card===data && mtDialog.open && threadRoot.isConnected) live.refresh();};
}
function mtScrollThread() {
  const thread = mtModal.querySelector('[data-cc-thread]');
  if (thread) thread.scrollTop = thread.scrollHeight;
}
let mtOpenRevision=0;
async function mtOpen(id) {
  const revision=++mtOpenRevision, token=localStorage.getItem('NOCOBASE_TOKEN'), role=ctx.api.auth?.role;
  mtModal.setAttribute('data-task-pane','details');
  mtShow('Совещание', crmLoadingShape('detail', 'Загрузка сведений о совещании…'));
  const lease=mtModal.firstElementChild;
  const current=()=>revision===mtOpenRevision && token===localStorage.getItem('NOCOBASE_TOKEN') && role===ctx.api.auth?.role && mtDialog.open && lease?.isConnected && mtModal.contains(lease);
  const visible=()=>current() && !document.hidden;
  try {
    const [legacy,cardNotices] = await Promise.all([mtNoticeBefore(id,token,visible),mtCardNoticeBefore(id,token,visible)]);
    if (!current()) return;
    const result = await mtApi('id=' + Number(id));
    if (current()) {mtCard(result,legacy);const root=mtModal.querySelector('.tk-card-data');if(root)mtAcknowledgeCard(root,result,cardNotices);}
  } catch (error) { if (current()) {mtShow('Совещание', ''); mtError(error);} }
}
async function mtAddParticipant(button) {
  const card = mtState.card, root = mtModal.querySelector('[data-add-participant-panel]');
  if (!card || !root || button.disabled) return;
  if (!root.hidden) {root.hidden = true; return;}
  root.hidden = false; root.innerHTML = crmLoadingShape('form', 'Загрузка участников…');
  button.disabled = true;
  const current = () => mtDialog.open && mtState.card === card && root.isConnected;
  try {
    const result = await mtApi('people=1');
    if (!current()) return;
    const existing = new Set(card.people.map(p => Number(p.user_id)));
    // The organizer may already have access but is not a new invitee; self-enrolment is separate.
    existing.add(Number(card.meeting.organizer));
    const people = result.people.filter(p => !existing.has(Number(p.id)));
    if (!people.length) {root.textContent = 'Все доступные сотрудники уже добавлены.'; return;}
    root.innerHTML = '<div class="mt-person-row">' + window.crmTaskPersonPicker(people.map(p => ['u' + Number(p.id), p.name, '']), 'data-add-participant-picker', 'Сотрудник', '', 'Поиск сотрудника')
      + '<button type="button" class="tk-btn pri" data-confirm-add-participant>Добавить</button></div>';
    window.crmBindTaskPeople(root, (input, menu) => {
      const field=input.getBoundingClientRect(), bounds=mtDialog.getBoundingClientRect();
      const up=bounds.bottom-field.bottom<180 && field.top-bounds.top>180;
      menu.style.top=up?'auto':'calc(100% + 4px)';menu.style.bottom=up?'calc(100% + 4px)':'auto';
    });
    root.querySelector('[data-add-participant-picker]')?.focus();
  } catch(error) {if (current()) {root.textContent='Не удалось загрузить список сотрудников.';mtError(error);}}
  finally {button.disabled=false;}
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
    if (payload.action === 'reschedule') { mtState.month=payload.day.slice(0,7); mtState.day=payload.day; }
    if (['reschedule','create', 'cancel', 'protocol', 'response', 'joinSelf', 'addParticipant'].includes(payload.action)) await mtLoad();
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
  if (button.dataset.mtPane) {
    mtModal.setAttribute('data-task-pane', button.dataset.mtPane);
    for (const pane of mtModal.querySelectorAll('[data-mt-pane]')) pane.setAttribute('aria-pressed', String(pane === button));
    if (button.dataset.mtPane === 'chat') {mtScrollThread(); mtState.chatOpen?.();}
  }
  if (button.dataset.meeting) mtOpen(button.dataset.meeting);
  if (button.hasAttribute('data-show-reschedule') || button.hasAttribute('data-hide-reschedule')) {
    const form=mtModal.querySelector('[data-form=reschedule]'), toggle=mtModal.querySelector('[data-show-reschedule]');
    if (form && toggle) {form.hidden=button.hasAttribute('data-hide-reschedule') || !form.hidden;toggle.setAttribute('aria-expanded',String(!form.hidden));if(form.hidden){form.reset();const error=mtModal.querySelector('[data-modal-error]');if(error){error.hidden=true;error.textContent='';}}else form.elements.namedItem('day')?.focus();}
  }
  if (button.hasAttribute('data-show-add-participant')) mtAddParticipant(button);
  if (button.hasAttribute('data-confirm-add-participant')) {
    const picker = mtModal.querySelector('[data-add-participant-picker]');
    const key = window.crmTaskPersonKey(picker);
    if (!key) {picker.focus(); return;}
    mtSave(button,{action:'addParticipant',id:mtState.card.meeting.id,person:Number(key.slice(1))});
  }
  if (button.hasAttribute('data-join-self')) mtSave(button, {action:'joinSelf', id:mtState.card.meeting.id});
  if (button.dataset.cancel && window.confirm(button.dataset.cancel === 'series' ? 'Отменить эту и все следующие встречи серии?' : 'Отменить эту встречу?')) {
    mtSave(button, {action: 'cancel', id: mtState.card.meeting.id, series: button.dataset.cancel === 'series'});
  }
});
mt.addEventListener('input', event => {
  const form=event.target.closest('form[data-form=create],form[data-form=reschedule]');
  if (form && ['day','start','end'].includes(event.target.name)) mtValidateMeetingTime(form);
});
mt.addEventListener('change', event => {
  const form=event.target.closest('form[data-form=create],form[data-form=reschedule]');
  if (form && ['day','start','end'].includes(event.target.name)) mtValidateMeetingTime(form);
  if (event.target.name === 'repeat') mtModal.querySelector('[data-repeat-count]').hidden = event.target.value === 'no';
});
mt.addEventListener('submit', event => {
  const form = event.target, action = form.dataset.form;
  if (!action) return;
  event.preventDefault();
  if (['create','reschedule'].includes(action) && !mtValidateMeetingTime(form)) return;
  const values = name => [...form.querySelectorAll('input[name="' + name + '"]:checked')].map(input => Number(input.value));
  const value = name => form.elements.namedItem(name).value;
  const payload = {action};
  if (action === 'create') Object.assign(payload, {title: value('title'), day: value('day'), start: value('start'), end: value('end'),
    place: value('place'), agenda: value('agenda'), protocolOwner: Number(value('protocolOwner')), people: (value('people') ? value('people').split(',').map(Number) : []), repeat: value('repeat'), months: value('repeat') === 'no' ? 1 : Number(value('months'))});
  else {
    payload.id = mtState.card.meeting.id;
    if (action === 'reschedule') Object.assign(payload,{day:value('day'),start:value('start'),end:value('end')});
    if (action === 'protocolOwner') payload.protocolOwner = Number(value('protocolOwner'));
    if (action === 'personalProtocol') payload.body = value('body');
    if (action === 'protocol') Object.assign(payload, {progress: value('progress'), decisions: value('decisions'), present: values('present')});
    if (action === 'task') Object.assign(payload, {title: value('title'), due: value('due'), person: Number(value('person'))});
  }
  mtSave(event.submitter || form.querySelector('button'), payload);
});
mtLoad();
const mtDeep = (location.search || '').match(/(?:^\?|&)meeting=(\d+)(?:&|$)/);
if (mtDeep) mtOpen(mtDeep[1]);
