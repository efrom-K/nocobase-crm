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
  aho: { l: 'АХО', c: '#722ed1' }, hr: { l: 'Кадры', c: '#2f7d4f' }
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
  const saved = cGet('crm-cal-groups-v2');
  return saved === null ? Object.keys(CAL_GROUPS) : saved.split(',').filter(g => CAL_GROUPS[g]);
}

// ---------- данные ----------
async function cList(coll, params) {
  try { return cRows(await ctx.api.resource(coll).list(Object.assign({ paginate: false }, params || {}))); } catch (e) { return null; }   // нет прав — раздела нет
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
  ]);
  const [contracts, prices, reqs, tasks, routines, subs, exps, poa, fire, mail, fines, emps, vacs, events, safety, sout, lna, cands, vacancies, objects, requestAccess, payments] = r;
  const me = Number(cal.me.id), items = [], avail = {};
  const add = function(group, date, title, url, o) { if (/^\d{4}-\d{2}-\d{2}$/.test(cD(date))) items.push(Object.assign({ group: group, date: cD(date), title: title, url: url, canLate: true }, o || {})); };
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
    + (withDate ? '<span class="cal-d">' + cDM(x.date) + '</span>' : '') + '<span class="cal-t">' + cEsc(x.title) + '</span>'
    + '<span class="cal-s">' + cEsc([g.l, x.sub].filter(Boolean).join(' · ')) + '</span></a>';
}
function cDayTitle(iso) {
  const n = cDays(cToday(), iso);
  const wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(iso + 'T00:00:00').getDay()];
  return n === 0 ? 'Сегодня' : n === 1 ? 'Завтра' : wd + ', ' + cDM(iso);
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
  return (late.length ? '<div class="cal-late"><button class="cal-late-h" data-act="late">⚠ Просрочено: ' + late.length + ' <span>' + (cal.lateOpen ? 'скрыть' : 'показать') + '</span></button>'
      + (cal.lateOpen ? late.map(function(x) { return cItem(x, true); }).join('') : '') + '</div>' : '')
    + (days.length ? '<div class="cal-days">' + days.map(function(d) {
        const its = by[d], all = cal.openDays[d] || its.length <= CAL_DAY_MAX + 1;
        return '<div class="cal-day"><div class="cal-day-h">' + cDayTitle(d) + '</div>' + (all ? its : its.slice(0, CAL_DAY_MAX)).map(function(x) { return cItem(x, false); }).join('')
          + (all ? '' : '<button class="cal-more-b" data-act="dayall" data-d="' + d + '">ещё ' + (its.length - CAL_DAY_MAX) + '</button>') + '</div>';
      }).join('') + '</div>'
      : '<div class="cal-empty">В ближайшие ' + CAL_AHEAD + ' дней сроков нет</div>');
}
function cMonth(list) {
  const t = cToday(), m = cal.month || t.slice(0, 7);
  const first = new Date(m + '-01T00:00:00'), shift = (first.getDay() + 6) % 7;
  const start = cAdd(m + '-01', -shift);
  const by = cByDate(list.filter(function(x) { return !x.late; }));
  const name = first.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = cAdd(start, i), its = by[d] || [];
    if (i === 35 && d.slice(0, 7) !== m) break;   // шестая неделя целиком из следующего месяца — не рисуем
    cells += '<div class="cal-cell' + (d.slice(0, 7) !== m ? ' out' : '') + (d === t ? ' today' : '') + (d === cal.day ? ' sel' : '') + '" data-day="' + d + '"><div class="cal-n">' + Number(d.slice(8)) + '</div>'
      + its.slice(0, 3).map(function(x) { return '<div class="cal-dot" style="--c:' + CAL_GROUPS[x.group].c + ';">' + cEsc(x.title) + '</div>'; }).join('')
      + (its.length > 3 ? '<div class="cal-more">ещё ' + (its.length - 3) + '</div>' : '') + '</div>';
  }
  const sel = cal.day && by[cal.day] ? '<div class="cal-day" style="margin-top:10px;"><div class="cal-day-h">' + cDayTitle(cal.day) + '</div>' + by[cal.day].map(function(x) { return cItem(x, false); }).join('') + '</div>' : '';
  return '<div class="cal-mh"><button data-act="mprev">‹</button><b>' + name.charAt(0).toUpperCase() + name.slice(1) + '</b><button data-act="mnext">›</button>' + (m !== t.slice(0, 7) ? '<button data-act="mnow" class="cal-link">сегодня</button>' : '') + '</div>'
    + '<div class="cal-grid">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(function(w) { return '<div class="cal-wd">' + w + '</div>'; }).join('') + cells + '</div>' + sel;
}
function cRender(slot) {
  if (!cal.items) { slot.innerHTML = '<div class="cal"><div class="cal-empty">Загрузка календаря…</div></div>'; return; }
  const list = cVisible(), avail = Object.keys(CAL_GROUPS).filter(function(g) { return cal.avail[g]; });
  slot.innerHTML = '<div class="cal"><div class="cal-head"><div class="cal-title">Календарь сроков</div>' + crmSettingsGear('Календарь') + ''
    + '<div class="cal-chips">' + avail.map(function(g) {
        const on = cal.groups.indexOf(g) !== -1;
        return '<button class="cal-chip' + (on ? ' on' : '') + '" data-group="' + g + '" aria-pressed="' + on + '" style="--c:' + CAL_GROUPS[g].c + ';">' + CAL_GROUPS[g].l + '</button>';
      }).join('') + '</div>'
    + ((cal.avail.tasks || cal.avail.requests || cal.avail.payments || cal.avail.contracts) ? '<label class="cal-mine"><input type="checkbox" data-act="mine"' + (cal.mine ? '' : ' checked') + '> Все доступные события</label>' : '')
    + '<button type="button" class="cal-chip" data-act="refresh"' + (cal.refreshing ? ' disabled' : '') + '>Обновить</button>'
    + '<div class="cal-seg">' + [['agenda', 'Ближайшие'], ['month', 'Месяц']].map(function(v) { return '<button data-v="' + v[0] + '"' + (cal.view === v[0] ? ' class="on"' : '') + '>' + v[1] + '</button>'; }).join('') + '</div></div>'
    + (cal.failed ? '<div class="cal-empty" role="status">Не удалось обновить календарь.</div>' : '')
    + (cal.unavailable.length ? '<div class="cal-empty" role="status">Не удалось полностью обновить: ' + cEsc(cal.unavailable.join(', ')) + '.</div>' : '')
    + (cal.view === 'month' ? cMonth(list) : cAgenda(list)) + '</div>';
}
function cWire(slot) {
  slot.addEventListener('click', function(e) {
    const c = function(s) { return e.target.closest ? e.target.closest(s) : null; };
    const g = c('[data-group]');
    if (g) {
      const k = g.getAttribute('data-group'), i = cal.groups.indexOf(k);
      if (i === -1) cal.groups.push(k); else cal.groups.splice(i, 1);
      cSet('crm-cal-groups-v2', cal.groups.join(','));
      return cRenderAll();
    }
    const v = c('[data-v]');
    if (v) { cal.view = v.getAttribute('data-v'); cSet('crm-cal-view', cal.view); return cRenderAll(); }
    const day = c('[data-day]');
    if (day) { cal.day = cal.day === day.getAttribute('data-day') ? null : day.getAttribute('data-day'); return cRenderAll(); }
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
    .cal-head { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
    .cal-title { font-size:18px; font-weight:700; margin-right:6px; }
    .cal-chips { display:flex; gap:6px; flex-wrap:wrap; }
    .cal-chip { border:1px solid #c3cad8; background:#fff; border-radius:14px; padding:3px 11px; font:inherit; font-size:12.5px; cursor:pointer; color:#5b6478; }
    .cal-chip.on { border-color:var(--c); color:var(--c); background:#fff; font-weight:600; box-shadow:inset 0 0 0 1px var(--c); }
    .cal-mine { font-size:12.5px; color:#3a4256; display:flex; align-items:center; gap:5px; cursor:pointer; }
    .cal-seg { margin-left:auto; display:flex; gap:2px; background:#f3f5f9; border-radius:6px; padding:2px; }
    .cal-seg button { border:none; background:transparent; padding:4px 12px; border-radius:5px; font:inherit; font-size:13px; cursor:pointer; color:#3a4256; }
    .cal-seg button.on { background:#fff; color:#1f2433; font-weight:600; box-shadow:0 1px 2px rgba(0,0,0,.08); }
    .cal-days { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:4px 20px; align-items:start; }
    .cal-day { margin-bottom:10px; min-width:0; }
    .cal-more-b { border:none; background:none; color:#1c2d58; font:inherit; font-size:12.5px; cursor:pointer; padding:2px 10px; text-decoration:underline; }
    .cal-day-h { font-size:12px; font-weight:600; color:#5b6478; text-transform:uppercase; letter-spacing:.03em; margin-bottom:4px; }
    .cal-it { display:flex; align-items:baseline; gap:8px; padding:5px 8px 5px 10px; border-left:3px solid var(--c); border-radius:4px; cursor:pointer; margin-bottom:3px; background:#f3f5f9; color:inherit; text-decoration:none; }
    .cal-it:hover { background:#eef2f9; }
    .cal-it.late .cal-t { color:#c23b3b; }
    .cal-d { font-variant-numeric:tabular-nums; color:#c23b3b; font-size:12px; min-width:38px; }
    .cal-t { font-weight:500; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .cal-s { color:#5b6478; font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .cal-late { margin-bottom:12px; }
    .cal-late-h { border:1px solid #e7b9b9; background:#f9e6e6; color:#c23b3b; border-radius:6px; padding:5px 12px; font:inherit; font-size:13px; font-weight:600; cursor:pointer; margin-bottom:6px; }
    .cal-late-h span { font-weight:400; text-decoration:underline; margin-left:6px; }
    .cal-empty { color:#8a92a3; padding:16px 0; text-align:center; }
    .cal-mh { display:flex; align-items:center; gap:10px; margin-bottom:8px; }
    .cal-mh button { border:1px solid #c3cad8; background:#fff; border-radius:6px; padding:2px 10px; font:inherit; cursor:pointer; }
    .cal-mh .cal-link { border:none; color:#1c2d58; text-decoration:underline; }
    .cal-grid { display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)); border-top:1px solid #dfe3ec; border-left:1px solid #dfe3ec; }
    .cal-wd { font-size:11.5px; color:#5b6478; padding:4px 6px; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; background:#f3f5f9; }
    .cal-cell { min-height:78px; padding:3px 4px; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; cursor:pointer; min-width:0; }
    .cal-cell:hover { background:#eef2f9; }
    .cal-cell.out { background:#f3f5f9; color:#8a92a3; }
    .cal-cell.sel { background:#eef2f9; }
    .cal-cell.today .cal-n { background:#1c2d58; color:#fff; border-radius:10px; padding:0 6px; display:inline-block; }
    .cal-n { font-size:12px; font-weight:600; margin-bottom:2px; }
    .cal-dot { font-size:11px; line-height:15px; border-left:3px solid var(--c); padding-left:4px; margin-bottom:1px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#3a4256; }
    .cal-more { font-size:11px; color:#5b6478; }
    @media (max-width: 700px) {
      .cal-seg { margin-left:0; }
      .cal-cell { min-height:44px; }
      .cal-dot { font-size:0; line-height:3px; height:3px; }
      .cal-it { flex-wrap:wrap; gap:4px 8px; }
      .cal-t { white-space:normal; }
      .cal-s { max-width:100%; }
      .cal-cell .cal-n::after { content:''; }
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
