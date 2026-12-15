// @include src/_crm-permissions.js
// Календарь сроков доступных разделов CRM.
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
// @include src/_crm-object-request-visibility.js
const CAL_GROUPS = {
  contracts: { l: 'Договоры', c: '#1c2d58' }, requests: { l: 'Объекты', c: '#8a5a00' }, payments: { l: 'Оплата', c: '#aa5428' }, tasks: { l: 'Задачи', c: '#13a8a8' },
  meetings: { l: 'Совещания', c: '#4755a3' }, aho: { l: 'АХО', c: '#722ed1' }, hr: { l: 'Кадры', c: '#2f7d4f' }
};
const CAL_AHEAD = cfg('calendar.ahead');           // «Ближайшие»: на сколько дней вперёд (дальше — «Месяц»)
const CAL_DAY_MAX = cfg('calendar.dayMax');          // строк в дне, остальное — по клику «ещё N»
const P_REG = '/admin/b5znz7yxpy3', P_REQ = '/admin/j3a32zo1jzo', P_TSK = '/admin/tskpage01', P_PAY = '/admin/payreqpage1', P_AHO = '/admin/dashpage01/tab/hometabaho1', P_HRD = '/admin/dashpage01/tab/hometabhr01', P_HR = '/admin/hrpage01';

function cEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function cIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function cToday() { return cIso(new Date()); }
function cAdd(iso, n) { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return cIso(d); }
function cD(v) { return String(v || '').slice(0, 10); }
function cDM(iso) { return iso.slice(8, 10) + '.' + iso.slice(5, 7); }
function cDays(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
function cRows(res) { const d = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : []; return Array.isArray(d) ? d : (d ? [d] : []); }
function cToken() { try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; } }
function cGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function cSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* не запомним — не страшно */ } }

const cal = { me: null, items: null, avail: {}, view: cGet('crm-cal-view') || 'agenda', mine: cGet('crm-cal-mine-v3') !== '0',
  refreshing: false, failed: false, groups: null, month: null, day: null, lateOpen: false, openDays: {} };
function cDefaultGroups() {
  const saved = cGet('crm-cal-groups-v3');
  return saved === null ? Object.keys(CAL_GROUPS) : saved.split(',').filter(g => CAL_GROUPS[g]);
}

// ---------- данные ----------
async function cList(coll, params) {
  if (!(await crmCanRequest(coll, 'list'))) return null;
  try { return cRows(await ctx.api.request({ url: coll + ':list', params: Object.assign({ paginate: false }, params || {}), skipNotify: true })); } catch (e) { return null; }   // нет прав — раздела нет
}
async function cService(path) {
  try {
    const response = await fetch('/rqsvc/' + path, {headers: {Authorization: 'Bearer ' + cToken()}});
    return response.ok ? response.json().catch(() => null) : null;
  } catch (e) { return null; }
}
async function cLoad() {
  const t = cToday();
  const [user, menu] = await Promise.all([
    ctx.api.request({url: 'auth:check'}),
    ctx.api.request({url: 'desktopRoutes:listAccessible', params: {paginate: false}}),
  ]);
  cal.me = cRows(user)[0] || {};
  cal.groups = cal.groups || cDefaultGroups();
  const routes = new Set();
  function addRoutes(items) {
    for (const route of items) {
      routes.add(route.schemaUid);
      if (Array.isArray(route.children)) addRoutes(route.children);
    }
  }
  addRoutes(cRows(menu));
  const allowed = {
    contracts: routes.has('b5znz7yxpy3'), requests: routes.has('j3a32zo1jzo'),
    tasks: routes.has('tskpage01'), payments: routes.has('payreqpage1'),
    aho: routes.has('hometabaho1'), hr: routes.has('hometabhr01'),
  };
  const roles = (cal.me.roles || []).map(role => role.name);
  const admin = roles.includes('admin') || roles.includes('root');
  const list = (group, collection, params) => allowed[group] ? cList(collection, params) : null;
  const meetingsUntil = new Date(t + 'T00:00:00');
  meetingsUntil.setMonth(meetingsUntil.getMonth() + 24);
  const r = await Promise.all([
    list('contracts', 'rental_contracts', { fields: ['id', 'contract_number', 'tenant_name', 'object_name', 'termination_date', 'end_date', 'author_id'] }),
    list('contracts', 'contract_price_periods', { fields: ['id', 'contract_ref_id', 'date_from'], filter: { contract_type: 'active' } }),
    list('requests', 'object_requests', { fields: ['id', 'title', 'object_name', 'due_date', 'status', 'responsible_id', 'author_id', 'accept_user_id', 'dept_user_id', 'dept', 'dept_due'], filter: { status: { $in: ['new', 'in_work', 'waiting', 'dept'] } } }),
    list('tasks', 'crm_tasks', { fields: ['id', 'title', 'due_date', 'status', 'executor_id', 'controller_id', 'author_id', 'object_name', 'done_at'], filter: { status: { $in: ['new', 'in_work', 'waiting', 'done'] } } }),
    list('aho', 'crm_aho_routines', { fields: ['id', 'title', 'next_on', 'period', 'active'] }),
    list('aho', 'crm_aho_subs', { fields: ['id', 'title', 'next_pay_on', 'amount', 'active'] }),
    list('aho', 'crm_aho_expenses', { fields: ['id', 'title', 'due_on', 'amount', 'status'], filter: { status: { $in: ['new', 'approval', 'approved'] } } }),
    list('aho', 'crm_aho_poa', { fields: ['id', 'to_whom', 'purpose', 'valid_until', 'status'] }),
    list('aho', 'crm_aho_fire', { fields: ['id', 'object_name', 'tenant', 'deadline_on', 'fixed_on'] }),
    list('aho', 'crm_aho_mail', { fields: ['id', 'subject', 'due_on', 'status'] }),
    list('aho', 'crm_aho_fines', { fields: ['id', 'amount', 'discount_until', 'paid_on'] }),
    list('hr', 'crm_employees', { fields: ['id', 'full_name', 'birthday', 'contract_until', 'status', 'employment_type'] }),
    list('hr', 'crm_vacations', { fields: ['id', 'employee_id', 'start_date', 'end_date', 'kind'] }),
    list('hr', 'crm_hr_events', { fields: ['id', 'title', 'event_date'] }),
    list('hr', 'crm_safety', { fields: ['id', 'employee_id', 'kind', 'area', 'next_on'] }),
    list('hr', 'crm_sout', { fields: ['id', 'workplace', 'next_on'] }),
    list('hr', 'crm_lna', { fields: ['id', 'title', 'review_on'] }),
    list('hr', 'crm_candidates', { fields: ['id', 'full_name', 'stage', 'interview_on', 'interview_time', 'start_on'] }),
    list('hr', 'crm_vacancies', { fields: ['id', 'title', 'due_on', 'status'] }),
    (allowed.requests || allowed.contracts) ? cList('contract_objects', {fields: ['name', 'manager_user_id', 'senior_user_id']}) : null,
    allowed.requests ? cService('acts') : null,
    allowed.payments ? cService('payments') : null,
    cService('meetings?from=' + t + '&to=' + cIso(meetingsUntil)),
  ]);
  const [contracts, prices, reqs, tasks, routines, subs, exps, poa, fire, mail, fines, emps, vacs, events, safety, sout, lna, cands, vacancies, objects, requestAccess, payments, meetings] = r;
  const me = Number(cal.me.id), items = [], avail = {};
  const add = function(group, date, title, url, o) { if (/^\d{4}-\d{2}-\d{2}$/.test(cD(date))) items.push(Object.assign({ group: group, date: cD(date), title: title, url: url, canLate: true,
    mine: !['aho', 'hr'].includes(group) || roles.includes(group) }, o || {})); };
  const empName = {}; (emps || []).forEach(function(e) { empName[e.id] = e.full_name; });
  const contractById = new Map((contracts || []).map(c => [Number(c.id), c]));
  const assignedObjects = new Set((objects || []).filter(object =>
    [object.manager_user_id, object.senior_user_id].some(value => Number(value) === me)).map(object => object.name));
  function contractEvent(contract, when, label) {
    add('contracts', when, label + ': ' + (contract.tenant_name || 'договор №' + contract.id),
      P_REG + '?open=active:' + Number(contract.id), {
        sub: [contract.object_name, contract.contract_number && '№' + contract.contract_number].filter(Boolean).join(' · '),
        canLate: false,
        mine: roles.includes('contract_registry_clerk') || Number(contract.author_id) === me || assignedObjects.has(contract.object_name),
      });
  }
  if (contracts) {
    avail.contracts = 1;
    for (const contract of contracts) {
      contractEvent(contract, contract.termination_date, 'Расторжение');
      if (!contract.termination_date || cD(contract.end_date) < cD(contract.termination_date)) {
        contractEvent(contract, contract.end_date, 'Окончание договора');
      }
    }
    for (const price of prices || []) {
      const contract = contractById.get(Number(price.contract_ref_id));
      if (contract) contractEvent(contract, price.date_from, 'Новая ставка');
    }
  }
  if (reqs) {
    avail.requests = 1;
    const actor = {id: me, isAdmin: admin, isCtl: requestAccess?.me?.isCtl, depts: requestAccess?.me?.depts};
    for (const request of reqs) {
      if (!crmObjectRequestVisible(request, objects || [], actor)) continue;
      const mine = crmObjectRequestVisible(request, objects || [], {id: me, depts: actor.depts});
      add('requests', request.status === 'dept' && request.dept_due || request.due_date,
        request.title || 'Заявка №' + request.id, P_REQ + '?open=req:' + Number(request.id),
        {sub: [request.object_name, request.status === 'dept' && request.dept].filter(Boolean).join(' · '), mine});
    }
  }
  if (tasks) {
    avail.tasks = 1;
    for (const task of tasks) {
      const checking = task.status === 'done';
      add('tasks', checking ? task.done_at : task.due_date,
        (checking ? 'Проверить: ' : '') + (task.title || 'Задача №' + task.id),
        P_TSK + '?open=task:' + Number(task.id),
        {sub: task.object_name, mine: checking ? Number(task.controller_id || task.author_id) === me
          : [task.executor_id, task.controller_id, task.author_id].some(value => Number(value) === me)});
    }
  }
  if (Array.isArray(payments?.rows)) {
    avail.payments = 1;
    for (const row of payments.rows) {
      if (![2, 3, 4].includes(row.status)) continue;
      add('payments', row.due, row.purpose || 'Платёж №' + row.id, P_PAY + '?payments=' + Number(row.id),
        {sub: [row.object, payments.statuses?.[row.status]].filter(Boolean).join(' · '), mine: row.needsAction === true || row.isAuthor === true});
    }
  }
  if (routines || exps || subs) avail.aho = 1;
  (routines || []).forEach(function(x) { if (x.active !== false && x.period !== 'daily') add('aho', x.next_on, x.title, P_AHO + '?open=routine:' + x.id, { sub: 'по регламенту' }); });
  (subs || []).forEach(function(x) { if (x.active !== false) add('aho', x.next_pay_on, 'Оплатить: ' + x.title, P_AHO + '?open=sub:' + x.id); });
  (exps || []).forEach(function(x) { add('aho', x.due_on, 'Счёт: ' + x.title, P_AHO + '?open=exp:' + x.id, { sub: 'оплатить до' }); });
  (poa || []).forEach(function(x) { if (x.status !== 'revoked') add('aho', x.valid_until, 'Кончается доверенность: ' + x.to_whom, P_AHO + '?open=poa:' + x.id, { sub: x.purpose }); });
  (fire || []).forEach(function(x) { if (!x.fixed_on) add('aho', x.deadline_on, 'Пожарка: ' + (x.tenant || ''), P_AHO + '?open=fire:' + x.id, { sub: x.object_name }); });
  (mail || []).forEach(function(x) { if (x.status !== 'done') add('aho', x.due_on, 'Ответ на письмо: ' + (x.subject || ''), P_AHO + '?open=mail:' + x.id); });
  (fines || []).forEach(function(x) { if (!x.paid_on) add('aho', x.discount_until, 'Штраф: скидка до этого дня', P_AHO + '?open=fine:' + x.id, { canLate: false }); });
  if (vacs || safety || events) avail.hr = 1;
  (emps || []).forEach(function(e) {
    if (e.status === 'fired') return;
    if (e.birthday) {   // ближайший день рождения
      const y = Number(t.slice(0, 4)), md = cD(e.birthday).slice(5);
      let b = y + '-' + md; if (b < t) b = (y + 1) + '-' + md;
      add('hr', b, 'День рождения: ' + e.full_name, P_HR + '?open=emp:' + e.id, { canLate: false, soft: true });
    }
    if (e.contract_until && e.employment_type !== 'staff') add('hr', e.contract_until, 'Кончается договор: ' + e.full_name, P_HR + '?open=emp:' + e.id);
  });
  (vacs || []).forEach(function(v) { if (cD(v.start_date) >= t) add('hr', v.start_date, 'В отпуск: ' + (empName[v.employee_id] || 'сотрудник'), P_HRD + '?sec=vac', { sub: 'до ' + cDM(cD(v.end_date)), canLate: false }); });
  (events || []).forEach(function(x) { add('hr', x.event_date, 'Мероприятие: ' + x.title, P_HRD + '?sec=docs', { canLate: false }); });
  (safety || []).forEach(function(x) { add('hr', x.next_on, (x.kind || 'Обучение') + (empName[x.employee_id] ? ': ' + empName[x.employee_id] : ''), P_HRD + '?sec=safety', { sub: x.area }); });
  (sout || []).forEach(function(x) { add('hr', x.next_on, 'СОУТ: ' + x.workplace, P_HRD + '?sec=safety'); });
  (lna || []).forEach(function(x) { add('hr', x.review_on, 'Пересмотреть ЛНА: ' + x.title, P_HRD + '?sec=docs'); });
  (cands || []).forEach(function(x) {
    if (x.stage === 'interview') add('hr', x.interview_on, 'Собеседование: ' + x.full_name + (x.interview_time ? ' в ' + x.interview_time : ''), P_HRD + '?sec=hire', { canLate: false });
    if (x.stage === 'offer' || x.stage === 'hired') add('hr', x.start_on, 'Выход на работу: ' + x.full_name, P_HRD + '?sec=hire', { canLate: false });
  });
  (vacancies || []).forEach(function(x) { if (x.status === 'open') add('hr', x.due_on, 'Закрыть вакансию: ' + x.title, P_HRD + '?sec=hire'); });

  if (Array.isArray(meetings?.meetings)) {
    avail.meetings = 1;
    for (const meeting of meetings.meetings) {
      if (meeting.status !== 'cancelled') add('meetings', meeting.day, meeting.title, '/admin/meetpage01?meeting=' + Number(meeting.id),
        {sub: meeting.start + '–' + meeting.end + ' МСК', canLate: false});
    }
  }
  items.forEach(function(x) { x.late = x.canLate && x.date < t; });
  cal.items = items.filter(function(x) { return x.late || x.date >= t; });
  cal.avail = avail;
  cal.unavailable = [allowed.payments && !payments && 'оплата',
    allowed.requests && (!reqs || (!admin && !requestAccess)) && 'объекты',
    allowed.tasks && !tasks && 'задачи', allowed.contracts && !contracts && 'договоры'].filter(Boolean);
}

// ---------- отрисовка ----------
function cVisible() {
  return cal.items.filter(function(x) { return cal.groups.indexOf(x.group) !== -1 && cal.avail[x.group] && (!cal.mine || x.mine !== false); });
}
function cItem(x, withDate) {
  const g = CAL_GROUPS[x.group];
  return '<a class="cal-it' + (x.late ? ' late' : '') + '" href="' + cEsc(x.url) + '" style="--c:' + g.c + ';">'
    + (withDate ? '<time class="cal-d" datetime="' + cEsc(x.date) + '">' + cDM(x.date) + '</time>' : '')
    + '<span class="cal-copy"><span class="cal-t">' + cEsc(x.title) + '</span>'
    + '<span class="cal-s">' + cEsc([g.l, x.sub].filter(Boolean).join(' · ')) + '</span></span></a>';
}
function cDayTitle(iso) {
  const n = cDays(cToday(), iso);
  const date = new Date(iso + 'T00:00:00');
  const label = date.toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'long'});
  return n === 0 ? 'Сегодня, ' + cDM(iso) : n === 1 ? 'Завтра, ' + cDM(iso) : label;
}
function cByDate(list) {
  const by = {};
  list.forEach(function(x) { (by[x.date] = by[x.date] || []).push(x); });
  return by;
}
function cAgenda(list) {
  const t = cToday(), until = cAdd(t, CAL_AHEAD);
  const late = list.filter(function(x) { return x.late; }).sort(function(a, b) { return a.date.localeCompare(b.date); });
  const by = cByDate(list.filter(function(x) { return !x.late && x.date <= until; }));
  const days = Object.keys(by).sort();
  return (late.length ? '<div class="cal-late"><button class="cal-late-h" data-act="late" aria-expanded="' + cal.lateOpen + '">Просрочено: ' + late.length + ' <span>' + (cal.lateOpen ? 'скрыть' : 'показать') + '</span></button>'
      + (cal.lateOpen ? late.map(function(x) { return cItem(x, true); }).join('') : '') + '</div>' : '')
    + (days.length ? '<div class="cal-days">' + days.map(function(d) {
        const its = by[d], all = cal.openDays[d] || its.length <= CAL_DAY_MAX;
        return '<section class="cal-day"><h3 class="cal-day-h"><time datetime="' + d + '">' + cDayTitle(d) + '</time></h3>'
          + '<div class="cal-day-events">' + (all ? its : its.slice(0, CAL_DAY_MAX)).map(function(x) { return cItem(x, false); }).join('')
          + (all ? '' : '<button type="button" class="cal-more-b" data-act="dayall" data-d="' + d + '">Показать ещё ' + (its.length - CAL_DAY_MAX) + '</button>') + '</div></section>';
      }).join('') + '</div>'
      : '<div class="cal-empty">В ближайшие ' + CAL_AHEAD + ' дней сроков нет</div>');
}
function cMonth(list) {
  const t = cToday(), m = cal.month || t.slice(0, 7);
  const first = new Date(m + '-01T00:00:00'), shift = (first.getDay() + 6) % 7;
  const start = cAdd(m + '-01', -shift);
  const by = cByDate(list);
  const name = first.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = cAdd(start, i), its = by[d] || [];
    if (i === 35 && d.slice(0, 7) !== m) break;   // шестая неделя целиком из следующего месяца — не рисуем
    cells += '<button type="button" class="cal-cell' + (d.slice(0, 7) !== m ? ' out' : '') + (d === t ? ' today' : '') + (d === cal.day ? ' sel' : '') + '" data-day="' + d
      + '" aria-pressed="' + (d === cal.day) + '" aria-label="' + cEsc(cDayTitle(d) + ', событий: ' + its.length) + '">'
      + '<span class="cal-cell-top"><span class="cal-n">' + Number(d.slice(8)) + '</span>'
      + (its.length ? '<span class="cal-count">' + its.length + '</span>' : '') + '</span>'
      + its.slice(0, 2).map(function(x) { return '<span class="cal-dot" style="--c:' + CAL_GROUPS[x.group].c + ';">' + cEsc(x.title) + '</span>'; }).join('')
      + '</button>';
  }
  const sel = cal.day ? '<section class="cal-day cal-month-day"><h3 class="cal-day-h">' + cDayTitle(cal.day) + '</h3><div class="cal-day-events">'
    + ((by[cal.day] || []).map(x => cItem(x, false)).join('') || '<div class="cal-empty">На этот день событий нет</div>') + '</div></section>' : '';
  return '<div class="cal-mh"><button type="button" data-act="mprev" aria-label="Предыдущий месяц">‹</button><b>' + name.charAt(0).toUpperCase() + name.slice(1) + '</b><button type="button" data-act="mnext" aria-label="Следующий месяц">›</button>' + (m !== t.slice(0, 7) ? '<button data-act="mnow" class="cal-link">Сегодня</button>' : '') + '</div>'
    + '<div class="cal-grid">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(function(w) { return '<div class="cal-wd">' + w + '</div>'; }).join('') + cells + '</div>' + sel;
}
function cRender(slot) {
  if (!cal.items) { slot.innerHTML = '<div class="cal"><div class="cal-empty">Загрузка календаря…</div></div>'; return; }
  const list = cVisible(), avail = Object.keys(CAL_GROUPS).filter(function(g) { return cal.avail[g]; });
  slot.innerHTML = '<div class="cal"><div class="cal-head"><div class="cal-heading"><h2 class="cal-title">' + (cal.mine ? 'Мои события' : 'Все доступные события') + '</h2>' + crmSettingsGear('Календарь') + '</div>'
    + '<div class="cal-seg" aria-label="Вид календаря">' + [['agenda', 'Ближайшие'], ['month', 'Месяц']].map(function(v) {
      return '<button type="button" data-v="' + v[0] + '" aria-pressed="' + (cal.view === v[0]) + '"' + (cal.view === v[0] ? ' class="on"' : '') + '>' + v[1] + '</button>';
    }).join('') + '</div></div><div class="cal-tools"><div class="cal-chips" aria-label="Источники событий">' + avail.map(function(g) {
        const on = cal.groups.indexOf(g) !== -1;
        return '<button class="cal-chip' + (on ? ' on' : '') + '" data-group="' + g + '" aria-pressed="' + on + '" style="--c:' + CAL_GROUPS[g].c + ';">' + CAL_GROUPS[g].l + '</button>';
      }).join('') + '</div>'
    + (avail.length ? '<label class="cal-mine"><input type="checkbox" data-act="mine"' + (cal.mine ? '' : ' checked') + '> Все доступные события</label>' : '')
    + '<button type="button" class="cal-chip cal-refresh" data-act="refresh"' + (cal.refreshing ? ' disabled' : '') + '>Обновить</button></div>'
    + (cal.failed ? '<div class="cal-empty" role="status">Не удалось обновить календарь.</div>' : '')
    + (cal.unavailable.length ? '<div class="cal-empty" role="status">Не удалось полностью обновить: ' + cEsc(cal.unavailable.join(', ')) + '.</div>' : '')
    + (cal.view === 'month' ? cMonth(list) : cAgenda(list)) + '</div>';
}
function cWire(slot) {
  slot.addEventListener('click', function(e) {
    const c = function(s) { return e.target.closest ? e.target.closest(s) : null; };
    const item = c('a.cal-it[href^="/admin/"]');
    if (item && ctx.router?.navigate && !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      ctx.router.navigate(item.getAttribute('href'));
      return;
    }
    const g = c('[data-group]');
    if (g) {
      const k = g.getAttribute('data-group'), i = cal.groups.indexOf(k);
      if (i === -1) cal.groups.push(k); else cal.groups.splice(i, 1);
      cSet('crm-cal-groups-v3', cal.groups.join(','));
      return cRenderAll();
    }
    const v = c('[data-v]');
    if (v) { cal.view = v.getAttribute('data-v'); cSet('crm-cal-view', cal.view); return cRenderAll(); }
    const day = c('[data-day]');
    if (day) {
      const date = day.getAttribute('data-day');
      cal.day = cal.day === date ? null : date;
      cRenderAll();
      slot.querySelector('[data-day="' + date + '"]')?.focus();
      return;
    }
    const a = c('[data-act]'), act = a && a.getAttribute('data-act');
    if (act === 'dayall') { cal.openDays[a.getAttribute('data-d')] = true; return cRenderAll(); }
    if (act === 'refresh') { cRefresh(); return; }
    if (act === 'late') { cal.lateOpen = !cal.lateOpen; return cRenderAll(); }
    if (act === 'mprev' || act === 'mnext') {
      const d = new Date((cal.month || cToday().slice(0, 7)) + '-01T00:00:00'); d.setMonth(d.getMonth() + (act === 'mnext' ? 1 : -1));
      cal.month = cIso(d).slice(0, 7); cal.day = null; return cRenderAll();
    }
    if (act === 'mnow') { cal.month = null; cal.day = null; return cRenderAll(); }
  });
  slot.addEventListener('change', function(e) {
    if (e.target.getAttribute('data-act') === 'mine') { cal.mine = !e.target.checked; cSet('crm-cal-mine-v3', cal.mine ? '1' : '0'); cRenderAll(); }
  });
}
function cRenderAll() {
  document.querySelectorAll('[data-crm-calendar]').forEach(function(slot) {
    if (!slot.__calWired) { slot.__calWired = true; cWire(slot); }
    cRender(slot);
  });
}

// ---------- запуск ----------
if (!document.getElementById('crm-cal-style')) {
  const st = document.createElement('style');
  st.id = 'crm-cal-style';
  st.textContent = `
    .cal { color:#1f2433; font-size:14px; }
    [aria-label="Открыть ИИ-чат"] { display:none !important; }
    .cal-head, .cal-tools, .cal-heading { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
    .cal-head { justify-content:space-between; margin-bottom:12px; }
    .cal-tools { padding:0 0 16px; margin-bottom:16px; border-bottom:1px solid #dfe3ec; gap:8px 16px; }
    .cal-title { margin:0; color:#1c2d58; font-size:20px; font-weight:700; line-height:1.35; }
    .cal-chips { display:flex; gap:8px; flex-wrap:wrap; }
    .cal-chip, .cal-seg button, .cal-mh button { min-height:36px; border:1px solid #c3cad8; background:#fff; border-radius:6px; padding:4px 12px; font:inherit; font-size:13px; cursor:pointer; color:#3a4256; }
    .cal-chip.on { background:#f3f5f9; color:#1c2d58; font-weight:600; }
    .cal-chip[data-group]::before { content:''; display:inline-block; width:8px; height:8px; margin-right:6px; border-radius:50%; background:var(--c); vertical-align:1px; }
    .cal-chip[data-group]:not(.on)::before { opacity:.35; }
    .cal-refresh:disabled { opacity:.65; cursor:default; }
    .cal-mine { color:#3a4256; display:flex; align-items:center; gap:8px; min-height:36px; cursor:pointer; }
    .cal-mine input { accent-color:#1c2d58; }
    .cal-seg { display:flex; gap:4px; background:#f3f5f9; border-radius:8px; padding:4px; }
    .cal-seg button { background:transparent; border-color:transparent; }
    .cal-seg button.on { background:#fff; color:#1c2d58; font-weight:600; border-color:#dfe3ec; }
    .cal-days, .cal-late { max-width:1100px; }
    .cal-day { display:grid; grid-template-columns:144px minmax(0,1fr); align-items:start; gap:12px; min-width:0; padding:12px 0; border-top:1px solid #dfe3ec; }
    .cal-days .cal-day:first-child { border-top:0; padding-top:0; }
    .cal-day-h { font-size:15px; font-weight:700; color:#1c2d58; margin:8px 0 0; }
    .cal-day-events { display:grid; gap:8px; min-width:0; }
    .cal-more-b { justify-self:start; border:none; background:none; color:#1c2d58; font:inherit; font-size:13px; cursor:pointer; min-height:36px; padding:4px 8px; text-decoration:underline; }
    .cal-it { display:flex; align-items:flex-start; gap:12px; min-width:0; padding:8px 12px; border:1px solid #e7ebf3; border-left:3px solid var(--c); border-radius:6px; cursor:pointer; background:#f8f9fc; color:inherit; text-decoration:none; }
    .cal-it:hover { background:#eef2f9; color:#1c2d58; }
    .cal-copy { display:grid; gap:4px; min-width:0; }
    .cal-d { font-variant-numeric:tabular-nums; color:#a83232; font-size:13px; min-width:40px; }
    .cal-t { font-weight:600; line-height:1.4; overflow-wrap:anywhere; }
    .cal-s { color:#505d74; font-size:13px; line-height:1.35; overflow-wrap:anywhere; }
    .cal-late { margin-bottom:16px; }
    .cal-late .cal-it { margin-bottom:8px; }
    .cal-late-h { min-height:36px; border:1px solid #e7b9b9; background:#f9eded; color:#a83232; border-radius:6px; padding:4px 12px; font:inherit; font-size:13px; font-weight:700; cursor:pointer; margin-bottom:8px; }
    .cal-late-h span { font-weight:500; text-decoration:underline; margin-left:8px; }
    .cal-empty { color:#505d74; padding:16px 0; text-align:center; }
    .cal-mh { display:flex; align-items:center; gap:8px; margin-bottom:12px; color:#1c2d58; }
    .cal-mh button { min-width:36px; }
    .cal-mh .cal-link { border:none; color:#1c2d58; text-decoration:underline; }
    .cal-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); border-top:1px solid #dfe3ec; border-left:1px solid #dfe3ec; }
    .cal-wd { font-size:13px; font-weight:600; color:#505d74; padding:8px; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; background:#f3f5f9; }
    .cal-cell { min-height:88px; padding:4px 8px; display:flex; flex-direction:column; gap:4px; border:0; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; background:#fff; cursor:pointer; min-width:0; text-align:left; color:#1f2433; font:inherit; }
    .cal-cell.out { background:#f8f9fc; color:#68748a; }
    .cal-cell:hover, .cal-cell.sel { background:#eef2f9; }
    .cal-cell-top { display:flex; width:100%; align-items:center; justify-content:space-between; gap:4px; }
    .cal-cell.today .cal-n { background:#1c2d58; color:#fff; border-radius:6px; }
    .cal-n { font-size:13px; font-weight:700; padding:2px 4px; }
    .cal-count { font-size:12px; color:#505d74; background:#e9edf5; border-radius:4px; padding:0 4px; }
    .cal-dot { width:100%; font-size:12px; line-height:16px; border-left:2px solid var(--c); padding-left:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#3a4256; box-sizing:border-box; }
    .cal-month-day { max-width:1100px; margin-top:16px; }
    .cal button:focus-visible, .cal a:focus-visible, .cal input:focus-visible { outline:2px solid #2f4a8a; outline-offset:2px; }
    @media (max-width:700px) {
      .cal-head { align-items:flex-start; }
      .cal-title { font-size:18px; }
      .cal-chip, .cal-seg button, .cal-mh button { min-height:44px; }
      .cal-day { grid-template-columns:minmax(0,1fr); gap:8px; }
      .cal-day-h { margin:0; }
      .cal-wd { padding:4px; text-align:center; }
      .cal-cell { min-height:52px; padding:4px; }
      .cal-cell-top { flex-direction:column; gap:2px; }
      .cal-dot { display:none; }
    }
  `;
  document.head.appendChild(st);
}
ctx.render('<div id="crm-cal" data-crm-calendar></div>');
cRenderAll();
async function cRefresh() {
  if (cal.refreshing) return;
  cal.refreshing = true;
  cal.failed = false;
  cRenderAll();
  try {
    await cLoad();
  } catch (error) {
    cal.items = [];
    cal.avail = {};
    cal.unavailable = [];
    cal.failed = true;
  } finally {
    cal.refreshing = false;
    cRenderAll();
  }
}
cRefresh();
