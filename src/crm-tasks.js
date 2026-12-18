// @include src/_crm-loading-shapes.js
// @include src/_crm-dashboard-pdf.js
// @include src/_crm-permissions.js
// Страница «Задачи (тест)» (/admin/tskpage01, блок crmblock002) — тестовый контур CRM.
// Коллекции — scripts/setup_crm_tasks.py, начальные данные — scripts/import_pyrus.py.
// Процесс задачи: Новая → В работе → Ждёт → На проверке (исполнитель отметил «Выполнена») → Закрыта проверяющим, + Отменена.
// Проверяющий = ответственный, если не указан — автор. Уведомления — очередь task_notifications → колокольчик.
// Вкладки: Задачи · Отчёты. Сотрудники и структура — на странице «Персонал» (src/crm-hr.js), ссылки на людей ведут туда.
// ?new=<u id учётки | e id сотрудника> — новая задача этому человеку, ?new=hr:<id сотрудника> — кадровая задача (из карточки «Персонала»).
// единый вид выпадающих списков и кнопок «Выберите файл» во всех блоках CRM — тот же фрагмент в каждом блоке, где они есть
// (не в branding/global.css: его браузеры кэшируют на год, правка дошла бы только после Ctrl+F5)
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
// @include src/_crm-live.js
window.crmTaskStyles();
const TK_PAGE = '/admin/tskpage01';   // «Задачи (тест)»
const TK_HR_PAGE = '/admin/hrpage01'; // «Персонал (тест)»: сотрудники, структура, кадры
const TK_ST = cfg('tasks.status');
const TK_OPEN = ['new', 'in_work', 'waiting'];
const TK_URG = cfg('tasks.urgency');
const TK_KINDS = cfg('tasks.kinds');
const TK_WAIT = cfg('tasks.wait');
const TK_HR_TPL = cfg('tasks.hrTemplates');
const TK_HR_DEPT = cfg('org.hrDept');
const TK_AVA = ['#1c2d58', '#13a8a8', '#722ed1', '#d46b08', '#389e0d', '#c41d7f', '#2f4373', '#08979c'];
const tk = { data: null, me: null, myEmp: null, tab: 'list', view: '', exec: '', kind: '', obj: '', q: '', limit: 50, layout: 'list', drop: null, statsDays: 30, statsBy: 'exec' };
try { if (localStorage.getItem('crm-tasks-layout') === 'board') tk.layout = 'board'; } catch (e) { /* хранилище недоступно — список */ }

function tkEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function tkToken() { try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; } }
function tkRows(res) { const d = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : []; return Array.isArray(d) ? d : (d ? [d] : []); }
function tkIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function tkToday() { return tkIso(new Date()); }
function tkDate(v) { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
function tkDateTime(v) { if (!v) return ''; const d = new Date(v); return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + String(d.getFullYear()).slice(2) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function tkDays(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }
function tkNoun(n, a, b, c) { const x = Math.abs(n) % 100, y = x % 10; return (x > 10 && x < 20) ? c : y === 1 ? a : (y >= 2 && y <= 4) ? b : c; }
function tkMedian(a) { if (!a.length) return null; const s = a.slice().sort(function(x, y) { return x - y; }); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
// ponytail: только выходные, праздники не учитываются — производственный календарь, если сроки начнут спорить
function tkAddWorkDays(n) {
  const d = new Date();
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  for (let i = 0; i < n;) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0 && d.getDay() !== 6) i++; }
  return tkIso(d);
}
function tkAddDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return tkIso(d); }
function tkIsOpen(t) { return TK_OPEN.indexOf(t.status) !== -1; }
function tkLate(t) { return tkIsOpen(t) && t.due_date && String(t.due_date).slice(0, 10) < tkToday(); }
// срок по-человечески: «срок сегодня», «срок завтра», «просрочено на 3 дня»
function tkDue(t) {
  if (!t.due_date) return 'без срока';
  const d = String(t.due_date).slice(0, 10), n = tkDays(tkToday(), d);
  if (!tkIsOpen(t)) return 'срок ' + tkDate(d);
  if (n < 0) return '<span class="tk-late">просрочено на ' + (-n) + ' ' + tkNoun(-n, 'день', 'дня', 'дней') + '</span>';
  if (n === 0) return '<span class="tk-late">срок сегодня</span>';
  if (n === 1) return 'срок завтра';
  return 'срок ' + tkDate(d);
}
function tkUserName(id) { const u = tk.data && tk.data.users[id]; return u ? (u.nickname || u.username) : null; }
function tkEmp(id) { return (tk.data.emps || []).find(function(e) { return e.id === Number(id); }) || null; }
function tkEmpOfUser(uid) { return uid ? (tk.data.emps || []).find(function(e) { return Number(e.user_id) === Number(uid); }) || null : null; }
// единый вид «Фамилия Имя»: для учётки — ФИО из справочника сотрудников, иначе сохранённое имя, иначе ник учётки
function tkWho(id, name) {
  const e = tkEmpOfUser(id);
  if (e && e.full_name) return e.full_name;
  return name || String(tkUserName(id) || '').replace(/ \(тест\)$/, '') || (id ? '#' + id : '—');
}
function tkInitials(n) { const p = String(n || '?').split(/\s+/); return ((p[0] || '')[0] || '') + ((p[1] || '')[0] || ''); }
function tkAva(n) {
  let h = 0; for (let i = 0; i < String(n).length; i++) h = (h * 31 + String(n).charCodeAt(i)) >>> 0;
  return '<span class="tk-ava" style="background:' + TK_AVA[h % TK_AVA.length] + ';">' + tkEsc(tkInitials(n).toUpperCase()) + '</span>';
}
function tkExecKey(t) { return t.executor_id ? 'u' + t.executor_id : t.executor_name ? 'n' + t.executor_name : ''; }
function tkRoleReadOnly() {
  return tk.me?.roles?.some(r => ['crm_readonly', 'company_director_readonly'].includes(r.name));
}
const TK_REPEAT = {no:'Разово', daily:'Каждый день', weekly:'Каждую неделю', biweekly:'Раз в две недели', monthly:'Каждый месяц', quarterly:'Каждый квартал'};
function tkSeriesKey() {
  // The JS block sandbox may not expose browser crypto. This key is for
  // retry deduplication within an actor, not for authentication.
  const bytes = new Uint8Array(16);
  try { crypto.getRandomValues(bytes); }
  catch (_) { for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256); }
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0,8), hex.slice(8,12), hex.slice(12,16), hex.slice(16,20), hex.slice(20)].join('-');
}
function tkSeries(t) {
  const match = /^crm:series:(daily|weekly|biweekly|monthly|quarterly):(\d{1,2}):(\d{1,2}):[a-f0-9-]{36}$/.exec(t.source || '');
  return match ? TK_REPEAT[match[1]] + ' · ' + match[2] + ' из ' + match[3] : '';
}
function tkIsAdmin() { return !!(tk.me && tk.me.__isAdmin); }
function tkIsDirector() { return !!(tk.me && tk.me.__isDirector); }
function tkPill(s) { const x = TK_ST[s] || { l: s, c: '#5b6478' }; return '<span class="tk-pill" style="color:' + x.c + ';border-color:' + x.c + '55;background:' + x.c + '10;">' + tkEsc(x.l) + '</span>'; }
function tkChecker(t) { return Number(t.controller_id || t.author_id) || null; }
function tkEmpTasks(e) {
  return tk.data.tasks.filter(function(t) {
    return (e.user_id && Number(t.executor_id) === Number(e.user_id)) || (t.executor_name && t.executor_name === e.full_name) || Number(t.employee_id) === e.id;
  });
}

async function tkMe() {
  const res = await fetch('/api/auth:check', { headers: { Authorization: 'Bearer ' + tkToken() } });
  const u = ((await res.json()) || {}).data || null;
  if (u) {
    const n = (u.roles || []).map(function(r) { return r.name; });
    u.__isAdmin = n.includes('admin') || n.includes('root');
    u.__isDirector = n.includes('company_director');
  }
  return u;
}
async function tkRelated(resource, params) {
  if (!(await crmCanRequest(resource, 'list'))) return null;
  return ctx.api.request({ url: resource + ':list', params: params, skipNotify: true }).catch(function() { return null; });
}
async function tkContracts(filter) {
  const token = tkToken(), role = ctx.api.auth?.role;
  const rows = tkRows(await tkRelated('rental_contracts', {
    paginate: false, fields: ['id', 'contract_number', 'tenant_name', 'object_name'], filter: filter
  }));
  return token && token === tkToken() && role === ctx.api.auth?.role ? rows : [];
}
async function tkLoad() {
  tk.me = tk.me || await tkMe();
  const all = await Promise.all([
    ctx.api.resource('crm_tasks').list({ paginate: false, sort: ['-id'], appends: ['observers'] }),
    tkRelated('users', { paginate: false, fields: ['id', 'nickname', 'username'] }),
    tkRelated('contract_objects', { paginate: false, sort: ['name'], fields: ['id', 'name'] }),
    tkRelated('crm_employees', { paginate: false, sort: ['last_name', 'first_name'] })
  ]);
  const users = {};
  tkRows(all[1]).forEach(function(u) { users[u.id] = u; });   // служебные учётки — только для отображения имени, в выбор не попадают
  tk.data = { tasks: tkRows(all[0]), users: users, objects: tkRows(all[2]), emps: tkRows(all[3]) };
  tk.myEmp = tkEmpOfUser(tk.me.id);
}
async function tkParticipantAction(task, action, data) {
  const res = await fetch('/rqsvc/task-action', { method: 'POST',
    headers: { Authorization: 'Bearer ' + tkToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ id: task.id, action: action, role: ctx.api.auth?.role }, data)) });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const error = new Error('Не удалось сохранить изменение');
    error.taskField = body?.field;
    if (typeof body?.error === 'string') error.taskMessage = body.error;
    throw error;
  }
  return res.json();
}
function tkObservers(t) { return Array.isArray(t.observers) ? t.observers : []; }
function tkNotify(userId, title, text, taskId) {
  if (!userId || (tk.me && Number(userId) === Number(tk.me.id))) return;
  ctx.api.resource('task_notifications').create({ values: { user_id: Number(userId), title: title, text: text, url: TK_PAGE + '?open=task:' + taskId } }).catch(function() { /* уведомление не должно ломать действие */ });
}
function tkEvent(taskId, kind, text, fileId) {
  return tkParticipantAction({id: taskId}, 'event', {kind: kind, text: text || '', fileId: fileId || null});
}
async function tkUpload(file) {
  const boundary = '----tkBoundary' + Math.random().toString(16).slice(2);
  const head = '--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + file.name.replace(/"/g, '') + '"\r\nContent-Type: ' + (file.type || 'application/octet-stream') + '\r\n\r\n';
  const res = await fetch('/api/attachments:upload', { method: 'POST', headers: { Authorization: 'Bearer ' + tkToken(), 'Content-Type': 'multipart/form-data; boundary=' + boundary },
    body: new Blob([head, file, '\r\n--' + boundary + '--\r\n']) });
  const id = (((await res.json()) || {}).data || {}).id;
  if (!id) throw new Error('upload');
  return id;
}
function tkToast(t) {
  const el = document.createElement('div');
  el.textContent = t;
  el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1f2433;color:#fff;padding:9px 16px;border-radius:8px;font-size:13.5px;z-index:1100;max-width:90vw;';
  document.body.appendChild(el);
  setTimeout(function() { el.remove(); }, 2800);
}
function tkModal(html) {
  const m = document.createElement('div');
  m.className = 'tk-modal';
  m.innerHTML = '<div class="tk-box">' + html + '</div>';
  // окно закрывается только крестиком/«Отмена»/после сохранения — клик по фону не закрывает (владелец 10-28: окна закрывались сами)
  m.addEventListener('click', function(e) { if (e.target.closest && e.target.closest('.tk-x')) m.remove(); });
  document.body.appendChild(m);
  return m;
}
// люди для выбора: работающие сотрудники, value — "u<id учётки>" (без учётки — "e<id сотрудника>")
function tkPeopleOptions(accountOnly) {
  const seen = {}, out = [];
  tk.data.emps.filter(function(e) { return e.status !== 'fired' && (!accountOnly || e.user_id); }).forEach(function(e) {
    if (e.user_id) seen[e.user_id] = 1;
    out.push([e.user_id ? 'u' + e.user_id : 'e' + e.id, e.full_name || '', e.position || '']);
  });
  Object.keys(tk.data.users).forEach(function(id) {
    const u = tk.data.users[id];
    if (!seen[id] && u.username !== 'mail-service' && u.username !== 'nocobase' && !/^test_/.test(u.username)) out.push(['u' + id, tkWho(Number(id)), '']);
  });
  return out.sort(function(a, b) { return a[1].localeCompare(b[1], 'ru'); });
}
function tkPersonPicker(attr, label, selected, empty, accountOnly) {
  return window.crmTaskPersonPicker(tkPeopleOptions(accountOnly),attr,label,selected,empty);
}
const tkPersonKey = window.crmTaskPersonKey;
const tkBindPeople = window.crmBindTaskPeople;
function tkObserverPicker() {
  return tkPersonPicker('data-observer-person', 'Наблюдатель', '', 'Выберите сотрудника', true)
    + '<button type="button" class="tk-btn" data-observer-add>Добавить</button><div data-observer-list aria-live="polite"></div>';
}
function tkBindObservers(root) {
  const selected = new Map(), select = root.querySelector('[data-observer-person]'), list = root.querySelector('[data-observer-list]');
  root.querySelector('[data-observer-add]').addEventListener('click', function() {
    const person = tkPersonFromKey(tkPersonKey(select));
    if (!person.id || selected.has(person.id)) { select.focus(); return; }
    const item = list.ownerDocument.createElement('button');
    item.type = 'button';
    item.className = 'tk-btn';
    item.textContent = person.name + ' ×';
    item.setAttribute('aria-label', 'Убрать: ' + person.name);
    item.addEventListener('click', function() { selected.delete(person.id); item.remove(); select.focus(); });
    selected.set(person.id, person);
    list.appendChild(item);
    select.value = '';
    select.setAttribute('data-person-key', '');
  });
  return selected;
}
function tkPersonFromKey(k) {
  if (!k) return { id: null, name: null };
  if (k[0] === 'u') { const id = Number(k.slice(1)); return { id: id, name: tkWho(id) }; }
  const e = tkEmp(Number(k.slice(1)));
  return { id: e && e.user_id ? Number(e.user_id) : null, name: e ? e.full_name : null };
}
function tkKeyOf(id, name) {
  if (id) return 'u' + id;
  const e = (tk.data.emps || []).find(function(x) { return x.full_name === name; });
  return e ? (e.user_id ? 'u' + e.user_id : 'e' + e.id) : '';
}

// ---------- задачи: списки по смыслу ----------
const TK_VIEWS = [
  ['mine', 'Мне поручено', function(l) { return l.filter(function(t) { return tkIsOpen(t) && Number(t.executor_id) === tk.me.id; }); }],
  ['given', 'Поручил я', function(l) { return l.filter(function(t) { return (tkIsOpen(t) || t.status === 'done') && Number(t.executor_id) !== tk.me.id && (Number(t.author_id) === tk.me.id || Number(t.controller_id) === tk.me.id); }); }],
  ['observe', 'Наблюдаю', function(l) { return l.filter(function(t) { return tkObservers(t).some(function(u) { return Number(u.id) === Number(tk.me.id); }); }); }],
  ['check', 'Проверить', function(l) { return l.filter(function(t) { return t.status === 'done' && (tkIsDirector() || tkChecker(t) === tk.me.id); }); }],
  ['open', 'Все открытые', function(l) { return l.filter(tkIsOpen); }],
  ['late', 'Просроченные', function(l) { return l.filter(tkLate); }],
  ['closed', 'Закрытые', function(l) { return l.filter(function(t) { return t.status === 'closed' || t.status === 'cancelled'; }); }]
];
const TK_EMPTY = {
  mine: ['Вам сейчас ничего не поручено', 'Когда кто-то поставит вам задачу, она появится здесь.'],
  given: ['Вы пока никому не поручали задач', 'Нажмите «+ Поставить задачу», выберите исполнителя и срок.'],
  observe: ['Пока нет задач с вашим участием как наблюдателя', ''],
  check: ['Проверять нечего', 'Здесь появятся задачи, которые исполнители отметили выполненными.'],
  open: ['Открытых задач нет', ''], late: ['Просроченных задач нет', 'Все укладываются в сроки.'], closed: ['Закрытых задач пока нет', '']
};

// ---------- каркас ----------
ctx.render('<div id="crm-tasks" class="tk">'+ crmLoadingShape(tk.layout === 'board' ? 'board' : 'list', 'Загрузка задач…') + '</div>');
function tkRoot() { return (ctx.element && ctx.element.querySelector('#crm-tasks')) || document.getElementById('crm-tasks'); }
function tkBody() { return tkRoot().querySelector('[data-tk-body]'); }
async function tkStart() {
  try {
    await tkLoad();
    tk.view = TK_VIEWS[0][2](tk.data.tasks).length ? 'mine' : TK_VIEWS.find(function(v) { return v[0] === 'check'; })[2](tk.data.tasks).length ? 'check' : 'open';
    tkRender();
    tkLive = crmLive('tasks', ['crm_tasks'], tkReload, tkRoot);
    const m = location.search.match(/[?&]open=(task|emp):(\d+)/);
    if (m) {
      if (m[1] === 'task') tkOpenCard(Number(m[2])); else tkOpenEmp(Number(m[2]));
      try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ }
    }
    const n = location.search.match(/[?&]new=(hr:)?([ue]?\d+)/);
    if (n) {
      if (n[1]) tkOpenNew({ kind: 'Кадры', employee_id: Number(n[2]), executor: tk.myEmp && tk.myEmp.department === TK_HR_DEPT ? 'u' + tk.me.id : '' });
      else tkOpenNew({ executor: n[2] });
      try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ }
    }
  } catch (e) {
    tkRoot().innerHTML = '<div class="tk-empty" role="alert">Не удалось загрузить задачи. Обновите страницу.</div>';
  }
}
let tkLive = function() {};   // crmLive: отметить своё изменение, чтобы блок не перерисовался второй раз
async function tkReload() { await tkLoad(); tkRender(); tkLive(); }
tkRoot().addEventListener('click', tkOnClick);
tkRoot().addEventListener('keydown', crmWorkspaceRowKey);
tkRoot().addEventListener('change', tkOnChange);
tkRoot().addEventListener('input', function(e) {
  const f = e.target.getAttribute('data-f');
  if (f === 'q') { tk.q = e.target.value; tk.limit = 50; tkRenderList(); }
});
tkStart();

function tkRender() {
  const open = tk.data.tasks.filter(tkIsOpen).length;
  const tabs = [['list', 'Задачи', open], ['stats', 'Отчёты', '']];
  tkRoot().innerHTML = '<div class="tk-head"><h2 class="tk-title">Задачи</h2>' + crmSettingsGear('Задачи') + '<button class="tk-new" data-act="new"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Поставить задачу</button></div>'
    + '<div class="tk-sub">Поставьте задачу → исполнитель получит уведомление → отметит «Выполнена» → вы проверите и закроете.</div>'
    + '<div class="tk-tabs" role="group" aria-label="Разделы задач">' + tabs.map(function(t) { return '<button class="tk-tab' + (tk.tab === t[0] ? ' on' : '') + '" data-tab="' + t[0] + '" aria-pressed="' + (tk.tab === t[0]) + '">' + t[1] + (t[2] !== '' ? '<b>' + t[2] + '</b>' : '') + '</button>'; }).join('') + '</div>'
    + '<div data-tk-body></div>';
  if (tk.tab === 'list') tkRenderListShell();
  else tkRenderStats();
}

function tkHasFilter() { return !!(tk.q || tk.exec || tk.kind || tk.obj); }
function tkRenderListShell() {
  const d = tk.data, execs = {};
  d.tasks.forEach(function(t) { const k = tkExecKey(t); if (k) execs[k] = tkWho(t.executor_id, t.executor_name); });
  const ek = Object.keys(execs).sort(function(a, b) { return execs[a].localeCompare(execs[b], 'ru'); });
  tkBody().innerHTML = '<div class="tk-views" data-tk-views></div><div class="tk-filters">'
    + '<input type="text" data-f="q" aria-label="Поиск задач" placeholder="Найти: текст задачи, номер, фамилия" value="' + tkEsc(tk.q) + '">'
    + '<select data-f="exec" aria-label="Исполнитель"><option value="">Любой исполнитель</option>' + ek.map(function(k) { return '<option value="' + tkEsc(k) + '"' + (tk.exec === k ? ' selected' : '') + '>' + tkEsc(execs[k]) + '</option>'; }).join('') + '</select>'
    + '<select data-f="kind" aria-label="Тип задачи"><option value="">Любой тип</option>' + TK_KINDS.map(function(k) { return '<option' + (tk.kind === k ? ' selected' : '') + '>' + tkEsc(k) + '</option>'; }).join('') + '</select>'
    + '<select data-f="obj" aria-label="Объект"><option value="">Любой объект</option><option value="-"' + (tk.obj === '-' ? ' selected' : '') + '>— без объекта —</option>' + d.objects.map(function(o) { return '<option' + (tk.obj === o.name ? ' selected' : '') + '>' + tkEsc(o.name) + '</option>'; }).join('') + '</select>'
    + '<button class="tk-reset" data-act="reset"' + (tkHasFilter() ? '' : ' style="display:none;"') + '>Сбросить фильтры</button>'
    + window.crmTaskLayoutSwitch(tk.layout)
    + '</div><div class="tk-list" data-tk-list></div>';
  tkRenderList();
}
function tkFiltered() {
  const q = tk.q.trim().toLowerCase();
  return tk.data.tasks.filter(function(t) {
    if (tk.exec && tkExecKey(t) !== tk.exec) return false;
    if (tk.kind && t.kind !== tk.kind) return false;
    if (tk.obj === '-' ? !!t.object_name : (tk.obj && t.object_name !== tk.obj)) return false;
    if (q && [t.title, t.description, t.object_name, '№' + t.id, String(t.id), tkWho(t.executor_id, t.executor_name), tkWho(t.controller_id, t.controller_name), tkWho(t.author_id, t.author_name)].join(' ').toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
}
function tkRenderList() {
  const base = tkFiltered();
  const rs = tkRoot().querySelector('[data-act="reset"]'); if (rs) rs.style.display = tkHasFilter() ? '' : 'none';
  if (tk.layout === 'board') { tkRenderBoard(base); return; }
  tkRoot().querySelector('[data-tk-views]').innerHTML = TK_VIEWS.map(function(v) {
    const n = v[2](base).length;
    return '<button class="tk-view' + (tk.view === v[0] ? ' on' : '') + ((v[0] === 'late' || v[0] === 'check') && n ? ' bad' : '') + '" data-view="' + v[0] + '"><span class="n">' + n + '</span><span class="l">' + v[1] + '</span></button>';
  }).join('');
  const cur = TK_VIEWS.find(function(v) { return v[0] === tk.view; }) || TK_VIEWS[3];
  const rows = cur[2](base).sort(function(a, b) {   // открытые: «горит» и просрочка сверху, потом по сроку; закрытые — свежие сверху
    const w = function(t) { return !tkIsOpen(t) ? (t.status === 'done' ? 0 : 3) : t.urgency === 'asap' ? 0 : tkLate(t) ? 1 : 2; };
    return w(a) - w(b) || (w(a) === 3 ? String(b.closed_at || b.createdAt).localeCompare(String(a.closed_at || a.createdAt)) : String(a.due_date || '9').localeCompare(String(b.due_date || '9'))) || b.id - a.id;
  });
  const empty = TK_EMPTY[cur[0]] || ['Ничего нет', ''];
  tkRoot().querySelector('[data-tk-list]').innerHTML = rows.length ? rows.slice(0, tk.limit).map(tkRowHtml).join('')
      + (rows.length > tk.limit ? '<button class="tk-btn tk-more" data-act="more">Показать ещё ' + Math.min(100, rows.length - tk.limit) + ' из ' + (rows.length - tk.limit) + '</button>' : '')
    : '<div class="tk-empty"><b>' + (tkHasFilter() ? 'Под фильтр ничего не попало' : empty[0]) + '</b>' + (tkHasFilter() ? 'Измените или сбросьте фильтры.' : empty[1]) + '</div>';
}
function tkRowHtml(t) {
  const open = tkIsOpen(t), u = TK_URG[t.urgency], chk = tkChecker(t);
  return '<div class="tk-row" role="button" tabindex="0" data-open="' + t.id + '" style="--c:' + (t.urgency === 'asap' && open ? '#c23b3b' : (TK_ST[t.status] || {}).c || '#c3cad8') + ';">'
    + '<div style="min-width:0;"><div class="tk-row-title">' + (u && t.urgency !== 'normal' && open ? '<span class="tk-urg" style="color:' + u.c + ';">' + tkEsc(u.l) + ' · </span>' : '') + tkEsc(t.title || 'Без названия') + '</div>'
    + '<div class="tk-row-meta"><span>👤 ' + tkEsc(tkWho(t.executor_id, t.executor_name)) + '</span><span>📅 ' + tkDue(t) + '</span>'
    + (tkSeries(t) ? '<span class="tk-tag">' + tkSeries(t) + '</span>' : '')
    + (t.status === 'done' && chk ? '<span>проверяет ' + tkEsc(tkWho(chk)) + '</span>' : '')
    + (t.object_name ? '<span class="tk-tag">' + tkEsc(t.object_name) + '</span>' : '') + (t.kind && t.kind !== 'Общая' ? '<span class="tk-tag">' + tkEsc(t.kind) + '</span>' : '') + '</div></div>'
    + '<div class="tk-row-side">' + tkPill(t.status) + (t.status === 'waiting' && t.wait_reason ? '<div class="tk-hint">ждём ' + tkEsc(t.wait_reason) + '</div>' : '') + '<div class="tk-hint">№' + t.id + '</div></div></div>';
}

function tkOnChange(e) {
  const f = e.target.getAttribute('data-f');
  if (f === 'exec' || f === 'kind' || f === 'obj') { tk[f] = e.target.value; tk.limit = 50; tkRenderList(); }
}
function tkOnClick(e) {
  const c = function(s) { return e.target.closest ? e.target.closest(s) : null; };
  if (c('a[href^="tel:"], a[href^="mailto:"]')) return;
  const tab = c('[data-tab]');
  if (tab) { tk.tab = tab.getAttribute('data-tab'); tkRender(); tkRoot().querySelector('[data-tab="' + tk.tab + '"]')?.focus(); return; }
  if (c('[data-act="new"]')) { tkOpenNew({}); return; }
  if (c('[data-act="more"]')) { tk.limit += 100; tkRenderList(); return; }
  if (c('[data-act="reset"]')) { tk.q = ''; tk.exec = ''; tk.kind = ''; tk.obj = ''; tkRenderListShell(); return; }
  const pr = c('[data-period]');
  if (pr) { tk.statsDays = Number(pr.getAttribute('data-period')); tkRenderStats(); return; }
  const sb = c('[data-by]');
  if (sb) { tk.statsBy = sb.getAttribute('data-by'); tkRenderStats(); return; }
  const ly = c('[data-layout]');
  if (ly) { tk.layout = ly.getAttribute('data-layout'); try { localStorage.setItem('crm-tasks-layout', tk.layout); } catch (err) { /* не запомним — не страшно */ } tkRenderListShell(); return; }
  const vw = c('[data-view]');
  if (vw) { tk.view = vw.getAttribute('data-view'); tk.limit = 50; tkRenderList(); return; }
  const go = c('[data-go]');
  if (go) {   // из отчётов — в список с фильтром
    const p = JSON.parse(go.getAttribute('data-go'));
    tk.exec = p.exec || ''; tk.kind = p.kind || ''; tk.obj = p.obj || ''; tk.view = p.view || 'open'; tk.q = ''; tk.tab = 'list'; tk.limit = 50;
    tkRender(); return;
  }
  const op = c('[data-open]');
  if (op) tkOpenCard(Number(op.getAttribute('data-open')));
}

// ---------- доска ----------
// Колонки = статусы, одной высоты (до низа экрана), прокрутка внутри колонки. Взяли карточку — колонки, куда её можно
// перенести, подсвечены, остальные бледные. Перенос = то же действие, что кнопка в карточке (tkNext + tkDo): права, история,
// уведомления. Где нужен ввод (что сделано, чего ждём, причина) — форма прямо на карточке в новой колонке, без окон.
// Фильтры (исполнитель, тип, объект, поиск) действуют и на доске.
const TK_COLS = [['new', ['new'], 'Новые'], ['in_work', ['in_work'], 'В работе'], ['waiting', ['waiting'], 'Ждут'], ['done', ['done'], 'На проверке'], ['closed', ['closed', 'cancelled'], 'Закрытые']];
const TK_CLOSED_DAYS = cfg('tasks.closedDays');
const TK_DROP_ASK = { wait: 'Чего ждём', done: 'Что сделано — коротко, увидит проверяющий', reopen: 'Что нужно доделать', cancel: 'Почему отменяем' };
function tkColOf(st) { return (TK_COLS.find(function(c) { return c[1].indexOf(st) !== -1; }) || [''])[0]; }
function tkDropAction(from, col) {
  const open = TK_OPEN.indexOf(from) !== -1;
  if (col === 'in_work') return from === 'new' ? 'take' : from === 'waiting' ? 'resume' : !open ? 'reopen' : null;
  if (col === 'waiting') return (from === 'new' || from === 'in_work') ? 'wait' : null;
  if (col === 'done') return open ? 'done' : null;
  if (col === 'closed' && (from === 'done' || (open && tkIsDirector()))) return 'close';
  if (col === 'closed' && open) return 'cancel';
  return null;
}
function tkDropAllowed(t, col) {
  const a = tkDropAction(t.status, col), n = tkNext(t);
  return a && n.main.concat(n.more).some(function(x) { return x[0] === a; }) ? a : null;
}
function tkRenderBoard(base) {
  tkRoot().querySelector('[data-tk-views]').innerHTML = '';
  const d = new Date(); d.setDate(d.getDate() - TK_CLOSED_DAYS);
  const since = tkIso(d), pd = tk.drop;
  tkRoot().querySelector('[data-tk-list]').innerHTML = '<div class="kb" data-kb tabindex="0" role="region" aria-label="Доска задач">' + TK_COLS.map(function(col) {
    let items = base.filter(function(t) { return pd && t.id === pd.id ? col[0] === pd.col : col[1].indexOf(t.status) !== -1; });
    const all = items.length;
    if (col[0] === 'closed') items = items.filter(function(t) { return String(t.closed_at || '').slice(0, 10) >= since; }).sort(function(a, b) { return String(b.closed_at || '').localeCompare(String(a.closed_at || '')); });
    else items.sort(function(a, b) {
      const w = function(t) { return pd && t.id === pd.id ? -1 : t.urgency === 'asap' ? 0 : tkLate(t) ? 1 : 2; };
      return w(a) - w(b) || String(a.due_date || '9').localeCompare(String(b.due_date || '9')) || b.id - a.id;
    });
    return '<div class="kb-col" data-col="' + col[0] + '"><div class="kb-col-h" style="--c:' + TK_ST[col[1][0]].c + ';"><i></i>' + col[2] + '<b>' + items.length + '</b></div><div class="kb-col-b">'
      + items.map(tkCardHtml).join('')
      + (all > items.length ? '<div class="kb-note">Ещё ' + (all - items.length) + ' старше ' + TK_CLOSED_DAYS + ' дней — в списке «Закрытые»</div>' : '')
      + (items.length ? '' : '<div class="kb-empty">Пусто</div>') + '</div></div>';
  }).join('') + '</div>';
  kbFit();
  const f = document.querySelector('.kb-form [data-bf-in]'); if (f) f.focus();
}
function tkCardHtml(t) {
  const open = tkIsOpen(t), u = TK_URG[t.urgency], pd = tk.drop && tk.drop.id === t.id ? tk.drop : null;
  return '<div class="kb-card' + (pd ? ' pending' : '') + '"' + (pd ? '' : ' draggable="true" role="button" tabindex="0" data-open="' + t.id + '"') + ' data-id="' + t.id + '" style="--c:' + (t.urgency === 'asap' && open ? '#c23b3b' : (TK_ST[t.status] || {}).c || '#c3cad8') + ';">'
    + '<div class="kb-t">' + (u && t.urgency !== 'normal' && open ? '<span style="color:' + u.c + ';">' + tkEsc(u.l) + ' · </span>' : '') + tkEsc(t.title || 'Без названия') + '</div>'
    + '<div class="kb-s">№' + t.id + ' · ' + tkEsc(tkWho(t.executor_id, t.executor_name)) + (t.object_name ? ' · ' + tkEsc(t.object_name) : '') + '</div>'
    + '<div class="kb-s">' + (open ? tkDue(t) : t.status === 'cancelled' ? 'отменена' : 'закрыта ' + tkDate(t.closed_at))
    + (t.status === 'waiting' && t.wait_reason ? ' · <span style="color:#5b6478;">ждём ' + tkEsc(t.wait_reason) + '</span>' : '') + '</div>'
    + (pd ? '<div class="kb-form"><label>' + TK_DROP_ASK[pd.a] + '</label>'
      + (pd.a === 'wait' ? '<select data-bf-in>' + TK_WAIT.map(function(w) { return '<option>' + w + '</option>'; }).join('') + '</select>' : '<textarea data-bf-in rows="2"></textarea>')
      + '<div class="kb-form-b"><button class="kb-ok" data-bf-ok>Сохранить</button><button class="kb-no" data-bf-no>Отмена</button><span>Ctrl+Enter — сохранить, Esc — отмена</span></div></div>' : '')
    + '</div>';
}
async function tkDrop(id, col) {
  const t = tk.data.tasks.find(function(x) { return x.id === id; });
  if (!t || tkColOf(t.status) === col) return;
  const a = tkDropAllowed(t, col);
  if (!a) return;
  if (TK_DROP_ASK[a]) { tk.drop = { id: id, col: col, a: a }; tkRenderList(); return; }   // нужен ввод — форма на карточке
  await tkDropSave(t, a, '');
}
async function tkDropSave(t, a, v) {
  try {
    const res = await tkDo(t, a, v, '', '', '');
    if (res && res.err) { tkToast(res.err); const f = document.querySelector('.kb-form [data-bf-in]'); if (f) f.focus(); return; }
    tk.drop = null;
    await tkReload();
    tkToast('№' + t.id + ': ' + (TK_DONE_MSG[a] || 'сохранено').toLowerCase());
  } catch (e) { tkToast(e.taskMessage || 'Не удалось сохранить'); tk.drop = null; tkRenderList(); }
}
function tkDropSubmit() {
  const pd = tk.drop, f = document.querySelector('.kb-form [data-bf-in]');
  if (!pd || !f) return;
  const t = tk.data.tasks.find(function(x) { return x.id === pd.id; });
  document.querySelectorAll('.kb-form button').forEach(function(b) { b.disabled = true; });
  tkDropSave(t, pd.a, f.value.trim()).then(function() { document.querySelectorAll('.kb-form button').forEach(function(b) { b.disabled = false; }); });
}
// доска до низа окна: колонки прокручиваются внутри, страница не растягивается
function kbFit() {
  const kb = document.querySelector('[data-kb]');
  if (!kb || window.innerWidth <= 700) return;
  kb.style.height = Math.max(380, window.innerHeight - kb.getBoundingClientRect().top - window.scrollY - 24) + 'px';
}
(function() {
  const root = tkRoot();
  let drag = null;
  if (!window.__tkKbResize) { window.__tkKbResize = true; window.addEventListener('resize', function() { kbFit(); }); }
  root.addEventListener('dragstart', function(e) {
    const k = e.target.closest ? e.target.closest('.kb-card[draggable]') : null;
    if (!k) return;
    const t = tk.data.tasks.find(function(x) { return x.id === Number(k.getAttribute('data-id')); });
    if (!t) return;
    drag = t;
    k.classList.add('drag');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(t.id));
    root.querySelectorAll('.kb-col').forEach(function(c) {
      const col = c.getAttribute('data-col');
      c.classList.add(col === tkColOf(t.status) ? 'home' : tkDropAllowed(t, col) ? 'ok' : 'no');
    });
  });
  root.addEventListener('dragend', function() {
    drag = null;
    root.querySelectorAll('.kb-card.drag, .kb-col').forEach(function(x) { x.classList.remove('drag', 'drop', 'ok', 'no', 'home'); });
  });
  root.addEventListener('dragover', function(e) {
    const c = e.target.closest ? e.target.closest('.kb-col.ok') : null;
    if (!c || !drag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    root.querySelectorAll('.kb-col.drop').forEach(function(x) { if (x !== c) x.classList.remove('drop'); });
    c.classList.add('drop');
  });
  root.addEventListener('dragleave', function(e) {
    const c = e.target.closest ? e.target.closest('.kb-col.drop') : null;
    if (c && !c.contains(e.relatedTarget)) c.classList.remove('drop');
  });
  root.addEventListener('drop', function(e) {
    const c = e.target.closest ? e.target.closest('.kb-col.ok') : null;
    if (!c || !drag) return;
    e.preventDefault();
    tkDrop(drag.id, c.getAttribute('data-col'));
  });
  root.addEventListener('click', function(e) {
    if (!e.target.closest) return;
    if (e.target.closest('[data-bf-ok]')) { tkDropSubmit(); return; }
    if (e.target.closest('[data-bf-no]')) { tk.drop = null; tkRenderList(); }
  });
  root.addEventListener('keydown', function(e) {
    if (!tk.drop || !e.target.closest || !e.target.closest('.kb-form')) return;
    if (e.key === 'Escape') { tk.drop = null; tkRenderList(); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || e.target.tagName === 'SELECT')) { e.preventDefault(); tkDropSubmit(); }
  });
})();

// ---------- новая задача ----------
// preset: { kind, employee_id, title, object_name, executor } — например, кадровая задача из карточки сотрудника
function tkOpenNew(preset) {
  const d = tk.data, hr = preset.kind === 'Кадры';
  const m = tkModal('<div class="tk-box-h"><div class="tk-box-t">' + (hr ? 'Кадровая задача' : 'Новая задача') + '</div><button class="tk-x">✕</button></div><div class="tk-box-b"><div class="tk-form">'
    + (hr ? '<div class="tk-f full"><label>Что оформляем</label><div class="tk-seg">' + TK_HR_TPL.map(function(x) { return '<button type="button" style="--c:#1c2d58;" data-hr="' + tkEsc(x) + '">' + tkEsc(x) + '</button>'; }).join('') + '</div></div>' : '')
    + '<div class="tk-f full"><label>Что сделать <i>*</i></label><input type="text" data-n="title" placeholder="Например: подготовить акт сверки с арендатором" value="' + tkEsc(preset.title || '') + '"></div>'
    + '<div class="tk-f"><label>Кому <i>*</i></label>' + tkPersonPicker('data-n="executor"', 'Исполнитель', preset.executor || '', 'Выберите сотрудника') + '</div>'
    + '<div class="tk-f"><label>Срок</label><input type="date" data-n="due_date" min="2000-01-01" max="2099-12-31" value="' + tkAddWorkDays(TK_URG.normal.d) + '">'
    + '<div class="tk-quickdue"><button type="button" data-due="0">сегодня</button><button type="button" data-due="1">завтра</button><button type="button" data-due="7">через неделю</button><button type="button" data-due="">без срока</button></div></div>'
    + (tkRoleReadOnly() ? '' : '<div class="tk-f"><label>Повтор</label><select data-n="repeat" aria-label="Повтор">'
      + Object.keys(TK_REPEAT).map(k => '<option value="' + k + '">' + TK_REPEAT[k] + '</option>').join('') + '</select></div>'
      + '<div class="tk-f" data-repeat-count hidden><label>Количество задач, включая первую</label><input data-n="count" aria-label="Количество задач" type="number" step="1" min="2" max="24" value="6"></div>'
      + '<div class="tk-hint full" data-series-hint aria-live="polite" hidden></div>')
    + '<div class="tk-f full"><label>Подробности</label><textarea data-n="description" placeholder="Что именно нужно, где взять данные, что уже сделано"></textarea></div>'
    + '<div class="tk-f full"><label>Срочность</label><div class="tk-seg">' + Object.keys(TK_URG).map(function(k) { return '<button type="button" data-urg="' + k + '" style="--c:' + (k === 'normal' ? '#1c2d58' : TK_URG[k].c) + ';"' + (k === 'normal' ? ' class="on"' : '') + '>' + TK_URG[k].l + '</button>'; }).join('') + '</div></div>'
    + '<div class="tk-f"><label>Кто проверяет и закрывает</label>' + tkPersonPicker('data-n="controller"', 'Проверяющий', '', 'Я (' + tkWho(tk.me.id) + ')', true) + '</div>'
    + '<div class="tk-f"><label>Наблюдатели</label>' + tkObserverPicker() + '</div>'
    + '</div>'
    + '<div class="tk-adv"><button type="button" class="tk-adv-t" data-adv>' + (hr ? '▾' : '▸') + ' Дополнительно: тип, объект, договор, файл</button><div class="tk-form" data-adv-b style="margin-top:10px;' + (hr ? '' : 'display:none;') + '">'
    + '<div class="tk-f"><label>Тип</label><select data-n="kind">' + TK_KINDS.map(function(k) { return '<option' + ((preset.kind || 'Общая') === k ? ' selected' : '') + '>' + tkEsc(k) + '</option>'; }).join('') + '</select></div>'
    + '<div class="tk-f"><label>Объект</label><select data-n="object_name"><option value="">— не относится к объекту —</option>' + d.objects.map(function(o) { return '<option' + (preset.object_name === o.name ? ' selected' : '') + '>' + tkEsc(o.name) + '</option>'; }).join('') + '</select></div>'
    + '<div class="tk-f"><label>Договор / арендатор</label><select data-n="contract_id"><option value="">— не по договору —</option></select></div>'
    + '<div class="tk-f" data-emp-f><label>Сотрудник, по которому задача</label><select data-n="employee_id"><option value="">—</option>' + d.emps.filter(function(e) { return e.status !== 'fired' || e.id === preset.employee_id; }).map(function(e) { return '<option value="' + e.id + '"' + (e.id === preset.employee_id ? ' selected' : '') + '>' + tkEsc(e.full_name) + '</option>'; }).join('') + '</select></div>'
    + '<div class="tk-f"><label>Файл</label><input type="file" data-n="file"></div>'
    + '</div></div>'
    + '<div class="tk-hint" data-task-error role="alert" hidden></div>'
    + '<div class="tk-actions"><button class="tk-btn pri" data-save>Поставить задачу</button><button class="tk-btn link tk-x">Отмена</button></div></div>');
  const q = function(n) { return m.querySelector('[data-n="' + n + '"]'); };
  tkBindPeople(m);
  const observers = tkBindObservers(m);
  let urg = 'normal', dueTouched = false;
  const repeat = q('repeat'), count = q('count'), save = m.querySelector('[data-save]');
  let attempt = null;
  function showRepeat() {
    const many = repeat.value !== 'no';
    m.querySelector('[data-repeat-count]').hidden = !many;
    const hint = m.querySelector('[data-series-hint]');
    hint.hidden = !many;
    hint.textContent = 'Срок первой задачи указан выше. Все задачи появятся сразу, с отдельными статусами и перепиской. От 2 до 24 задач.';
    save.textContent = many ? 'Создать серию' : 'Поставить задачу';
    q('due_date').required = many;
  }
  if (repeat) repeat.addEventListener('change', showRepeat);
  q('due_date').addEventListener('change', function() { dueTouched = true; });
  m.querySelector('[data-adv]').addEventListener('click', function(e) {
    const b = m.querySelector('[data-adv-b]'), show = b.style.display === 'none';
    b.style.display = show ? '' : 'none'; e.target.textContent = (show ? '▾' : '▸') + e.target.textContent.slice(1);
    if (show && !contractOptionsLoaded) onObject();
  });
  function onKind() { m.querySelector('[data-emp-f]').style.display = q('kind').value === 'Кадры' ? '' : 'none'; }
  q('kind').addEventListener('change', onKind); onKind();
  let contractRequest = 0, contractOptionsLoaded = false;
  async function onObject() {
    const name = q('object_name').value, key = ++contractRequest;
    const select = q('contract_id');
    const empty = '<option value="">— не по договору —</option>';
    contractOptionsLoaded = true;
    select.disabled = true; select.innerHTML = '<option value="">Загрузка…</option>';
    const contracts = await tkContracts({ object_name: name }).catch(function() { return []; });
    if (!m.isConnected || key !== contractRequest || q('object_name').value !== name) return;
    select.innerHTML = empty + contracts.filter(function(c) { return c.object_name === name; })
      .map(function(c) { return '<option value="' + c.id + '">' + tkEsc([c.contract_number, c.tenant_name].filter(Boolean).join(' · ') || ('#' + c.id)) + '</option>'; }).join('');
    select.disabled = false;
  }
  q('object_name').addEventListener('change', onObject);
  if (hr) onObject();
  m.querySelectorAll('[data-due]').forEach(function(b) {
    b.addEventListener('click', function() { const v = b.getAttribute('data-due'); q('due_date').value = v === '' ? '' : tkAddDays(Number(v)); dueTouched = true; });
  });
  m.querySelectorAll('[data-urg]').forEach(function(b) {
    b.addEventListener('click', function() {
      urg = b.getAttribute('data-urg');
      m.querySelectorAll('[data-urg]').forEach(function(x) { x.classList.toggle('on', x === b); });
      if (!dueTouched) q('due_date').value = tkAddWorkDays(TK_URG[urg].d);
    });
  });
  m.querySelectorAll('[data-hr]').forEach(function(b) {
    b.addEventListener('click', function() {
      m.querySelectorAll('[data-hr]').forEach(function(x) { x.classList.toggle('on', x === b); });
      const e = tkEmp(Number(q('employee_id').value));
      q('title').value = b.getAttribute('data-hr') + (e ? ': ' + e.full_name : '') + (b.getAttribute('data-hr') === 'Отпуск' ? ' с ДД.ММ по ДД.ММ' : '');
      q('title').focus();
    });
  });
  q('title').focus();
  m.querySelector('[data-save]').addEventListener('click', async function(e) {
    const title = q('title').value.trim(), ex = tkPersonFromKey(tkPersonKey(q('executor')));
    if (!title) { tkToast('Напишите, что нужно сделать'); q('title').focus(); return; }
    if (!ex.id && !ex.name) { tkToast('Выберите, кому поручить'); q('executor').focus(); return; }
    const due = q('due_date').value;
    if (due && !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(due)) { tkToast('Проверьте срок'); q('due_date').focus(); return; }
    const many = repeat && repeat.value !== 'no';
    if (many && title.length > 255) { tkToast('Сократите название до 255 знаков'); q('title').focus(); return; }
    if (many && (!due || !q('due_date').checkValidity())) { tkToast('Укажите срок первой задачи'); q('due_date').focus(); return; }
    if (many && observers.size > 50) { tkToast('Укажите не больше 50 наблюдателей'); return; }
    if (many && (!count.value || !count.checkValidity())) { tkToast('Укажите от 2 до 24 задач'); count.focus(); return; }
    const checker = q('controller'), checkerId = tkPersonKey(checker);
    if (checker.value.trim() && !checkerId) { tkToast('Выберите проверяющего из подсказок'); checker.focus(); return; }
    const observer = m.querySelector('[data-observer-person]');
    if (observer.value.trim()) { tkToast('Добавьте выбранного наблюдателя или очистите поле'); observer.focus(); return; }
    const ctl = tkPersonFromKey(checkerId).id || tk.me.id;
    const error = m.querySelector('[data-task-error]');
    error.hidden = true;
    save.disabled = true;
    const selectedFile = q('file').files[0];
    const role = ctx.api.auth?.role, token = tkToken();
    const vals = { title: title, description: q('description').value.trim(), kind: q('kind').value, urgency: urg, due_date: due || null, status: 'new', due_moved: 0,
        executor_id: ex.id, executor_name: ex.name, controller_id: ctl, controller_name: tkWho(ctl),
        author_id: tk.me.id, author_name: tkWho(tk.me.id), object_name: q('object_name').value || null,
        contract_id: Number(q('contract_id').value) || null, employee_id: q('kind').value === 'Кадры' ? (Number(q('employee_id').value) || null) : null, source: 'crm', observers: [...observers.keys()] };
    try {
      if (many) {
        const payload = {repeat:repeat.value, count:Number(count.value), task:vals};
        if (!attempt) {
          const key = tkSeriesKey();
          const fileId = selectedFile ? await tkUpload(selectedFile) : null;
          attempt = {payload:{...payload, key, fileId}, role, token};
          // Retry with the identical submission (including the original file).
          m.querySelectorAll('input:enabled,select:enabled,textarea:enabled,button:enabled:not([data-save]):not(.tk-x)')
            .forEach(el => { el.disabled = true; el.setAttribute('data-series-locked',''); });
        }
        if (attempt.role !== ctx.api.auth?.role || attempt.token !== tkToken()) throw new Error('session changed');
        save.textContent = 'Создаём серию…';
        const result = await tkParticipantAction({}, 'series', attempt.payload);
        if (!result.id || result.count !== payload.count) throw new Error('incomplete');
        if (window.crmRefreshTaskCount) window.crmRefreshTaskCount();
      } else {
        const fileId = selectedFile ? await tkUpload(selectedFile) : null;
        const rec = tkRows(await ctx.api.resource('crm_tasks').create({ values: vals }))[0];
        if (window.crmRefreshTaskCount) window.crmRefreshTaskCount();
        await tkEvent(rec.id, 'create', 'Поставил задачу' + (fileId ? ', приложил файл' : ''), fileId);
        tkNotify(vals.executor_id, 'Новая задача №' + rec.id, (urg === 'asap' ? 'Горит! ' : urg === 'urgent' ? 'Срочно: ' : '') + title + (due ? ' (срок ' + tkDate(due) + ')' : ''), rec.id);
        if (ctl !== vals.executor_id) tkNotify(ctl, 'Задача №' + rec.id, 'Вы проверяете: ' + title, rec.id);
        vals.observers.filter(function(id) { return id !== ctl && id !== vals.executor_id; }).forEach(function(id) { tkNotify(id, 'Задача №' + rec.id, 'Вы наблюдаете: ' + title, rec.id); });
      }
      m.remove();
      tkToast(many ? 'Создано задач: ' + count.value : 'Задача поставлена: ' + ex.name);
      tk.view = Number(vals.executor_id) === tk.me.id ? 'mine' : 'given';
      tk.tab = 'list';
      await tkReload().catch(() => tkToast('Задачи сохранены. Обновите список'));
    } catch (err) {
      save.disabled = false;
      if (attempt && err.taskField === 'seriesInput') {
        attempt = null;
        m.querySelectorAll('[data-series-locked]').forEach(el => { el.disabled = false; el.removeAttribute('data-series-locked'); });
        showRepeat();
      }
      if (attempt) save.textContent = 'Повторить отправку';
      error.textContent = err.taskMessage || (attempt ? 'Серия могла сохраниться частично. Повторите отправку из этой формы.' : 'Не удалось поставить задачу');
      error.hidden = false;
    }
  });
}

// ---------- карточка задачи ----------
async function tkOpenCard(id) {
  let t = tk.data.tasks.find(function(x) { return x.id === id; });
  if (!t) { try { t = tkRows(await ctx.api.resource('crm_tasks').get({ filterByTk: id, appends: ['observers'] }))[0]; } catch (e) { t = null; } }
  if (!t) { tkToast('Задача №' + id + ' не найдена'); return; }
  const previous = document.activeElement;
  const m = tkModal('<div data-tk-card role="dialog" aria-modal="true" aria-label="Карточка задачи"></div>');
  m.classList.add('tk-card-modal');
  m.addEventListener('keydown', function(e) {
    const close = m.querySelector('.tk-x');
    if (!close || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close.click();
      return;
    }
    if (e.key !== 'Tab') return;
    const controls = Array.from(m.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]'))
      .filter(function(el) { return el.getClientRects().length; });
    const first = controls[0], last = controls[controls.length - 1];
    if (first && ((e.shiftKey && e.target === first) || (!e.shiftKey && e.target === last))) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  });
  m.addEventListener('click', function(e) {
    if (e.target.closest && e.target.closest('.tk-x') && previous && previous.isConnected) previous.focus();
  });
  const rendering = tkRenderCard(m, t);
  if (m.isConnected) m.querySelector('.tk-x').focus();
  await rendering;
}
// следующий шаг и доступные действия. Исполнитель ведёт задачу, проверяющий (ответственный или автор) закрывает,
// администратор может всё; если у исполнителя нет учётки — задачу ведёт проверяющий
function tkNext(t) {
  const me = tk.me.id, adm = tkIsAdmin();
  const chk = tkChecker(t) === Number(me) || Number(t.author_id) === Number(me) || adm;
  const activeRole = ctx.api.auth?.role;
  const canReopen = !tkRoleReadOnly() && (tkChecker(t) === Number(me) || Number(t.author_id) === Number(me) ||
    (adm && (!activeRole || ['admin','root'].includes(activeRole))));
  const ex = Number(t.executor_id) === me || adm || (!t.executor_id && chk);
  const exName = tkWho(t.executor_id, t.executor_name), chkName = tkWho(tkChecker(t));
  let title = '', text = '', main = [];
  if (t.status === 'new') {
    if (ex) { title = 'Задачу ещё не взяли в работу'; text = 'Нажмите «Взять в работу» — проверяющий увидит, что вы начали.'; main = [['take', 'Взять в работу', 'pri'], ['done', 'Уже выполнено', 'ok']]; }
    else { title = 'Ждём, когда ' + exName + ' возьмёт задачу'; text = 'Исполнитель получил уведомление.'; }
  } else if (t.status === 'in_work') {
    if (ex) { title = 'Задача в работе'; text = 'Когда закончите — нажмите «Выполнена» и коротко напишите результат.'; main = [['done', 'Выполнена', 'ok'], ['wait', 'Жду чего-то…', '']]; }
    else { title = exName + ' работает над задачей'; text = tkLate(t) ? 'Срок прошёл — напишите в обсуждении или перенесите срок.' : ''; }
  } else if (t.status === 'waiting') {
    title = 'Задача ждёт: ' + (t.wait_reason || '—');
    if (ex) { text = 'Когда дождётесь — продолжите работу.'; main = [['resume', 'Продолжить работу', 'pri'], ['done', 'Выполнена', 'ok']]; }
  } else if (t.status === 'done') {
    if (chk) { title = 'Проверьте результат'; text = 'Если всё сделано — закройте задачу. Если нет — верните исполнителю.'; main = [['close', 'Принять и закрыть', 'ok']]; if (canReopen) main.push(['reopen', 'Вернуть в работу', 'warn']); }
    else { title = 'Задача выполнена и ждёт проверки'; text = 'Проверяет ' + chkName + '.'; }
  } else if (t.status === 'closed') { title = 'Задача закрыта'; if (canReopen) main = [['reopen', 'Вернуть в работу', 'pri']]; }
  else if (t.status === 'cancelled') { title = 'Задача отменена'; if (canReopen) main = [['reopen', 'Вернуть в работу', 'pri']]; }
  if (t.status === 'done' && !chk && tkIsDirector()) main.push(['close', 'Принять и закрыть', 'ok']);
  const more = [];
  if (tkIsOpen(t) && tkIsDirector()) more.push(['close', 'Закрыть задачу', 'ok']);
  if (tkIsOpen(t) && (ex || chk)) more.push(['due', 'Перенести срок', '']);
  if ((tkIsOpen(t) || t.status === 'done') && Number(t.author_id) === Number(me)) {
    more.push(['assign', 'Передать другому', ''], ['observe', 'Добавить наблюдателей', '']);
  }
  if (chk) more.push(['edit', 'Тип, объект, срочность', '']);
  if (tkIsOpen(t) && chk) more.push(['cancel', 'Отменить задачу', 'warn']);
  return { title: title, text: text, main: main, more: more };
}
async function tkRenderCard(m, t) {
  const box = m.querySelector('[data-tk-card]');
  const u = TK_URG[t.urgency], emp = t.employee_id ? tkEmp(t.employee_id) : null;
  const nx = tkNext(t);
  const btn = function(a) { return '<button class="tk-btn ' + a[2] + '" data-a="' + a[0] + '">' + a[1] + '</button>'; };
  const restoreFocus = box.contains(document.activeElement);
  box.innerHTML = '<div class="tk-box-h"><div class="tk-box-t">' + tkEsc(t.title) + '<small>' + tkPill(t.status)
    + (u && t.urgency !== 'normal' ? ' <span class="tk-pill" style="color:' + u.c + ';border-color:' + u.c + '55;">' + tkEsc(u.l) + '</span>' : '') + ' &nbsp;№' + t.id + '</small></div><button class="tk-x" aria-label="Закрыть карточку задачи">✕</button></div>'
    + '<div class="tk-card-switch" role="group" aria-label="Разделы задачи">'
    + '<button type="button" data-pane="details" aria-pressed="true">Сведения</button>'
    + '<button type="button" data-pane="chat" aria-pressed="false">Переписка</button></div>'
    + '<div class="tk-card-body"><div class="tk-card-data">'
    + '<div class="tk-next"><div class="tk-next-t">' + tkEsc(nx.title) + '</div>' + (nx.text ? '<div class="tk-next-s">' + tkEsc(nx.text) + '</div>' : '')
    + ((nx.main.length || nx.more.length) ? '<div class="tk-actions">' + nx.main.map(btn).join('') + (nx.more.length ? '<button class="tk-btn link" data-more>Ещё ▾</button>' : '') + '</div>'
      + '<div class="tk-more-menu" data-more-menu>' + nx.more.map(btn).join('') + '</div>' : '') + '<div data-actbox></div></div>'
    + '<section class="tk-card-section"><h3>Участники</h3><div class="tk-meta">'
    + '<div><div class="l">Исполнитель</div>' + tkEsc(tkWho(t.executor_id, t.executor_name)) + '</div>'
    + '<div><div class="l">Проверяет</div>' + tkEsc(tkWho(tkChecker(t), t.controller_name || t.author_name)) + '</div>'
    + (tkObservers(t).length ? '<div><div class="l">Наблюдатели</div>' + tkObservers(t).map(function(u) { return tkEsc(tkWho(u.id, u.nickname)); }).join(', ') + '</div>' : '')
    + '<div><div class="l">Поставил</div>' + tkEsc(tkWho(t.author_id, t.author_name)) + ' · ' + tkDateTime(t.createdAt) + '</div>'
    + '</div></section><section class="tk-card-section"><h3>Сведения о задаче</h3><div class="tk-meta">'
    + (tkSeries(t) ? '<div><div class="l">Повтор</div>' + tkSeries(t) + '</div>' : '')
    + '<div><div class="l">Срок</div>' + tkDue(t) + (t.due_moved ? ' <span class="tk-hint">(переносили ' + t.due_moved + ' раз)</span>' : '') + '</div>'
    + (t.object_name ? '<div><div class="l">Объект</div>' + tkEsc(t.object_name) + '</div>' : '')
    + (t.contract_id ? '<div><div class="l">Договор</div><a class="tk-link" data-tk-linked-contract href="/admin/b5znz7yxpy3?open=active:' + t.contract_id + '">' + tkEsc('#' + t.contract_id) + '</a></div>' : '')
    + (t.kind && t.kind !== 'Общая' ? '<div><div class="l">Тип</div>' + tkEsc(t.kind) + '</div>' : '')
    + (emp ? '<div><div class="l">Сотрудник</div><a class="tk-link" data-emp-open="' + emp.id + '" style="cursor:pointer;">' + tkEsc(emp.full_name) + '</a></div>' : '')
    + '</div></section>'
    + (t.description ? '<section class="tk-card-section"><h3>Описание</h3><div class="tk-desc">' + tkEsc(t.description) + '</div></section>' : '')
    + (t.result ? '<section class="tk-card-section"><h3>Результат</h3><div class="tk-desc" style="background:#e5f1ea;">' + tkEsc(t.result) + '</div></section>' : '')
    + '</div>'
    + '<section class="tk-tl"></section></div>';
  const contractLink = box.querySelector('[data-tk-linked-contract]');
  const contractId = Number(t.contract_id);
  if (contractLink && Number.isSafeInteger(contractId) && contractId > 0) {
    tkContracts({ id: contractId }).then(function(rows) {
      const row = rows.find(function(c) { return Number(c.id) === contractId; });
      const label = row && [row.contract_number, row.tenant_name].filter(Boolean).join(' · ');
      if (label && contractLink.isConnected) contractLink.textContent = label;
    }).catch(function() { /* leave the existing ID fallback */ });
  }
  if (restoreFocus) box.querySelector('.tk-x').focus({ preventScroll: true });
  box.querySelectorAll('[data-a]').forEach(function(b) { b.addEventListener('click', function() { tkAction(m, t, b.getAttribute('data-a')); }); });
  const mo = box.querySelector('[data-more]');
  if (mo) mo.addEventListener('click', function() { box.querySelector('[data-more-menu]').classList.toggle('on'); });
  const eo = box.querySelector('[data-emp-open]');
  if (eo) eo.addEventListener('click', function() { m.remove(); tkOpenEmp(Number(eo.getAttribute('data-emp-open'))); });
  const members = [
    {id:t.executor_id, name:tkWho(t.executor_id,t.executor_name)},
    {id:tkChecker(t), name:tkWho(tkChecker(t),t.controller_name || t.author_name)},
    {id:t.author_id, name:tkWho(t.author_id,t.author_name)},
    ...tkObservers(t).map(u => ({id:u.id, name:tkWho(u.id,u.nickname)}))
  ].filter(u => u.name !== '—');
  const readOnly = tk.me.crmReadOnly || tkRoleReadOnly();
  const canWrite = !readOnly && (tkIsAdmin() || members.some(u => u.id && Number(u.id) === Number(tk.me.id)));
  const chat = window.crmCardChat(box.querySelector('.tk-tl'), {
    title:'Переписка по задаче', members, me:tk.me.id, limit:16000,
    onCount:n => { box.querySelector('[data-pane="chat"]').textContent = 'Переписка' + (n ? ' (' + n + ')' : ''); },
    fetchFile:window.crmCardFile,
    send:canWrite ? async (text,file) => {
      const fileId = file ? await tkUpload(file) : null;
      await tkParticipantAction(t, 'comment', {text, fileId});
      await refreshThread();
    } : null
  });
  const thread = box.querySelector('[data-cc-thread]');
  const panes = box.querySelectorAll('[data-pane]');
  const selectPane = function(pane) {
    box.setAttribute('data-task-pane', pane);
    panes.forEach(function(button) { button.setAttribute('aria-pressed', String(button.getAttribute('data-pane') === pane)); });
    thread.scrollTop = thread.scrollHeight;
  };
  panes.forEach(function(button) { button.addEventListener('click', function() { selectPane(button.getAttribute('data-pane')); }); });
  selectPane(box.getAttribute('data-task-pane') || 'details');
  let revision = 0;
  async function refreshThread() {
    const current = ++revision;
    try {
      const evs = tkRows(await ctx.api.resource('crm_task_events').list({
        filter: {task_id:t.id}, sort: ['createdAt','id'], appends:['file'], paginate:false
      }));
      if (current !== revision || !thread.isConnected) return;
      chat.update(evs.map(x => ({
        id:x.author_id, author:tkWho(x.author_id,x.author_name), text:x.text, time:tkDateTime(x.createdAt),
        system:x.kind !== 'comment' && !x.file,
        file:x.file && {name:(x.file.title || 'файл') + (x.file.extname || ''), url:x.file.url, size:x.file.size, type:x.file.mimetype}
      })));
    } catch { if (current === revision) chat.failed(); }
  }
  await refreshThread();
}
// действие по задаче: где нужен ввод — встроенная форма, без окон браузера
function tkAction(m, t, a) {
  const box = m.querySelector('[data-actbox]');
  const lbl = function(s) { return '<label style="font-size:12.5px;color:#3a4256;display:block;margin-top:6px;">' + s + '</label>'; };
  const need = {
    wait: lbl('Чего ждём') + '<select data-in style="width:100%;margin-top:4px;">' + TK_WAIT.map(function(w) { return '<option>' + w + '</option>'; }).join('') + '</select>',
    done: lbl('Что сделано — коротко, увидит проверяющий') + '<textarea data-in style="width:100%;margin-top:4px;min-height:60px;"></textarea>',
    reopen: lbl('Что нужно доделать или почему возвращаем в работу') + '<textarea data-in maxlength="2000" style="width:100%;margin-top:4px;min-height:60px;"></textarea>',
    cancel: lbl('Почему отменяем') + '<textarea data-in style="width:100%;margin-top:4px;min-height:50px;"></textarea>',
    due: lbl('Новый срок') + '<input type="date" data-in min="2000-01-01" max="2099-12-31" value="' + tkEsc(String(t.due_date || '').slice(0, 10)) + '" style="width:100%;margin-top:4px;">'
      + lbl('Почему переносим') + '<input type="text" data-in2 style="width:100%;margin-top:4px;">',
    assign: lbl('Кому передать') + tkPersonPicker('data-in', 'Новый исполнитель', tkKeyOf(t.executor_id, t.executor_name), 'Выберите сотрудника'),
    observe: lbl('Наблюдатели') + tkObserverPicker(),
    edit: lbl('Тип') + '<select data-in style="width:100%;margin-top:4px;">' + TK_KINDS.map(function(k) { return '<option' + (t.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>'
      + lbl('Объект') + '<select data-in2 style="width:100%;margin-top:4px;"><option value="">— не относится к объекту —</option>' + tk.data.objects.map(function(o) { return '<option' + (t.object_name === o.name ? ' selected' : '') + '>' + tkEsc(o.name) + '</option>'; }).join('') + '</select>'
      + lbl('Срочность') + '<select data-in4 style="width:100%;margin-top:4px;">' + Object.keys(TK_URG).map(function(k) { return '<option value="' + k + '"' + ((t.urgency || 'normal') === k ? ' selected' : '') + '>' + TK_URG[k].l + '</option>'; }).join('') + '</select>'
      + lbl('Сотрудник (для кадровой задачи)') + '<select data-in3 style="width:100%;margin-top:4px;"><option value="">—</option>' + tk.data.emps.map(function(e) { return '<option value="' + e.id + '"' + (Number(t.employee_id) === e.id ? ' selected' : '') + '>' + tkEsc(e.full_name) + '</option>'; }).join('') + '</select>'
  }[a];
  if (need) {
    box.innerHTML = '<div class="tk-actbox">' + need + '<div class="tk-actions" style="margin-top:10px;"><button class="tk-btn pri" data-go-a>Сохранить</button><button class="tk-btn link" data-no-a>Отмена</button></div></div>';
    box.querySelector('[data-no-a]').addEventListener('click', function() { box.innerHTML = ''; });
    tkBindPeople(box);
    const observers = a === 'observe' ? tkBindObservers(box) : null;
    box.querySelector('[data-go-a]').addEventListener('click', function(e) { tkApply(m, t, a, e.target, observers); });
    const f = box.querySelector('[data-person-picker] input, [data-in]'); if (f) f.focus();
  } else tkApply(m, t, a, null);
}
// действие по задаче без интерфейса — его зовут и кнопки карточки, и доска. Ошибка ввода → { err, field: 1|2 };
// ничего не меняется → { skip: true }; сбой сети → исключение. Перерисовку делает вызывающий.
async function tkDo(t, a, v, v2, v3, v4) {
  if (a === 'close' && tkIsDirector()) {
    Object.assign(t, await tkParticipantAction(t, a));
    if (window.crmRefreshTaskCount) window.crmRefreshTaskCount();
    return null;
  }
  const now = new Date().toISOString(), title = 'Задача №' + t.id, chk = tkChecker(t);
  let upd = null, ev = '', kind = 'status', notify = [];
  if (a === 'take') { upd = { status: 'in_work' }; ev = 'Взял в работу'; notify = [[chk, 'Взята в работу: ' + t.title]]; }
  if (a === 'wait') { upd = { status: 'waiting', wait_reason: v }; ev = 'Ждёт ' + v; notify = [[chk, 'Ждёт ' + v + ': ' + t.title]]; }
  if (a === 'resume') { upd = { status: 'in_work', wait_reason: null }; ev = 'Продолжил работу'; }
  if (a === 'done') { if (!v) return { err: 'Напишите, что сделано', field: 1 }; upd = { status: 'done', result: v, done_at: now, wait_reason: null }; ev = 'Выполнил: ' + v; notify = [[chk, 'Выполнена, проверьте: ' + t.title]]; }
  if (a === 'close') { upd = { status: 'closed', closed_at: now }; ev = 'Принял и закрыл'; notify = [[t.executor_id, 'Закрыта: ' + t.title]]; }
  if (a === 'reopen') {
    if (!v || !v.trim() || v.length > 2000) return {err:'Укажите причину возврата (до 2000 знаков)', field:1};
    Object.assign(t, await tkParticipantAction(t, a, {status:t.status, reason:v.trim()}));
    if (window.crmRefreshTaskCount) window.crmRefreshTaskCount();
    return null;
  }
  if (a === 'cancel') { if (!v) return { err: 'Напишите причину', field: 1 }; upd = { status: 'cancelled', closed_at: now, result: v }; ev = 'Отменил: ' + v; notify = [[t.executor_id, 'Отменена: ' + t.title]]; }
  if (a === 'due') {
    const reason = v2;
    if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(v)) return { err: 'Укажите новый срок', field: 1 };
    if (!reason) return { err: 'Напишите, почему переносим', field: 2 };
    upd = { due_date: v, due_moved: (Number(t.due_moved) || 0) + 1 };
    ev = 'Перенёс срок с ' + (tkDate(t.due_date) || '«без срока»') + ' на ' + tkDate(v) + ': ' + reason; kind = 'due';
    notify = [[t.executor_id, 'Срок перенесён на ' + tkDate(v) + ': ' + reason], [chk, 'Срок перенесён на ' + tkDate(v) + ': ' + reason]];
  }
  if (a === 'assign' || a === 'observe') {
    if (Number(t.author_id) !== Number(tk.me.id)) return { err: 'Изменить участников может только постановщик' };
    if (!v.length) return { err: 'Выберите сотрудника', field: 1 };
    await tkParticipantAction(t, a, a === 'assign' ? { person: v } : { users: v });
    if (a === 'assign' && window.crmRefreshTaskCount) window.crmRefreshTaskCount();
    return null;
  }
  if (a === 'edit') {
    upd = { kind: v, object_name: v2 || null, urgency: v4, employee_id: v === 'Кадры' ? (Number(v3) || null) : null };
    const ch = [];
    if (upd.kind !== t.kind) ch.push('тип: ' + upd.kind);
    if ((upd.object_name || '') !== (t.object_name || '')) ch.push('объект: ' + (upd.object_name || '—'));
    if (upd.urgency !== (t.urgency || 'normal')) ch.push('срочность: ' + TK_URG[upd.urgency].l);
    if ((upd.employee_id || null) !== (t.employee_id ? Number(t.employee_id) : null)) ch.push('сотрудник: ' + (upd.employee_id ? tkEmp(upd.employee_id).full_name : '—'));
    if (!ch.length) return { skip: true };
    ev = 'Изменил ' + ch.join(', '); kind = 'edit';
  }
  if (!upd) return { skip: true };
  await ctx.api.resource('crm_tasks').update({ filterByTk: t.id, values: upd });
  if (t.status === 'new' && upd.status && window.crmRefreshTaskCount) window.crmRefreshTaskCount();
  await tkEvent(t.id, kind, ev);
  notify.forEach(function(n) { tkNotify(n[0], title, n[1], t.id); });
  Object.assign(t, upd);
  return null;
}
const TK_DONE_MSG = { take: 'Задача в работе', done: 'Отправлено на проверку', close: 'Задача закрыта', reopen: 'Задача снова в работе', cancel: 'Задача отменена', due: 'Срок перенесён', assign: 'Задача передана', wait: 'Задача ждёт', resume: 'Задача снова в работе' };
async function tkApply(m, t, a, btn, observers) {
  const box = m.querySelector('[data-actbox]');
  const inp = box.querySelector('[data-in]'), inp2 = box.querySelector('[data-in2]'), inp3 = box.querySelector('[data-in3]'), inp4 = box.querySelector('[data-in4]');
  const val = function(x) { return x ? x.value.trim() : ''; };
  if (btn) btn.disabled = true;
  try {
    if (observers && box.querySelector('[data-observer-person]').value.trim()) {
      tkToast('Добавьте выбранного наблюдателя или очистите поле');
      box.querySelector('[data-observer-person]').focus();
      btn.disabled = false;
      return;
    }
    const res = await tkDo(t, a, observers ? [...observers.keys()] : a === 'assign' ? tkPersonKey(inp) : val(inp), val(inp2), val(inp3), val(inp4));
    if (res && res.err) { tkToast(res.err); const f = res.field === 2 ? inp2 : inp; if (f) f.focus(); if (btn) btn.disabled = false; return; }
    if (res && res.skip) { box.innerHTML = ''; return; }
    await tkReload();
    const fresh = tk.data.tasks.find(function(x) { return x.id === t.id; }) || t;
    await tkRenderCard(m, fresh);
    tkToast(TK_DONE_MSG[a] || 'Сохранено');
  } catch (e) { tkToast(e.taskMessage || 'Не удалось сохранить'); if (btn) btn.disabled = false; }
}

// ---------- сотрудники — на странице «Персонал» ----------
function tkOpenEmp(id) { location.href = TK_HR_PAGE + '?open=emp:' + id; }

// ---------- отчёты ----------
// Отчёты — тот же вид, что статистика заявок: период, плитки, одна таблица «В разрезе» с переключателем, неделя за неделей.
// «Открыто / просрочено / горит» и «В срок» — на сегодня; остальное — за выбранный период.
const TK_PERIODS = [[30, '30 дней'], [90, '3 месяца'], [365, 'год'], [0, 'всё время']];
const TK_BY = [['exec', 'Исполнители', 'Исполнитель'], ['obj', 'Объекты', 'Объект'], ['kind', 'Типы задач', 'Тип']];
const TK_SCOLS = [['open', 'Открыто', 'Сейчас в работе'], ['late', 'Просрочено', 'Сейчас, срок прошёл'], ['hot', 'Горит и срочно', 'Открытые «Горит» и «Срочно»'],
  ['created', 'Поставлено', 'Поставлено за период'], ['closed', 'Закрыто', 'Выполнено или закрыто за период'], ['ontime', 'В срок', 'Доля всех задач без просрочки на сегодня'],
  ['med', 'Медиана, дн.', 'Медиана дней от постановки до выполнения (за период)'], ['moved', 'Переносили срок', 'Задачи за период, срок которых переносили']];
function tkStats() {
  const tasks = tk.data.tasks, days = tk.statsDays;
  const d = new Date(); d.setDate(d.getDate() - days);
  const from = days ? tkIso(d) : '0000';
  const inP = function(v) { return !!v && String(v).slice(0, 10) >= from; };
  const finished = function(t) { return String(t.done_at || t.closed_at || '').slice(0, 10); };
  const isClosed = function(t) { return (t.status === 'closed' || t.status === 'done') && inP(finished(t)); };
  const today = tkToday();
  const ended = function(t) {
    if (t.status === 'cancelled') return String(t.closed_at || '').slice(0, 10);
    return tkIsOpen(t) ? '' : finished(t);
  };
  function onTimePercent(list, asOf) {
    if (!list.length) return null;
    const onTime = list.filter(function(t) {
      const end = ended(t);
      return !t.due_date || (end && end < asOf ? end : asOf) <= String(t.due_date).slice(0, 10);
    }).length;
    return onTime === list.length ? 100 : Math.min(99, Math.round(100 * onTime / list.length));
  }
  function metrics(l) {
    const o = l.filter(tkIsOpen), c = l.filter(isClosed);
    return { open: o.length, late: o.filter(tkLate).length, hot: o.filter(function(t) { return t.urgency && t.urgency !== 'normal'; }).length,
      asap: o.filter(function(t) { return t.urgency === 'asap'; }).length,
      created: l.filter(function(t) { return inP(t.createdAt); }).length, closed: c.length,
      ontime: onTimePercent(l, today),
      med: tkMedian(c.map(function(t) { return tkDays(String(t.createdAt).slice(0, 10), finished(t)); })),
      moved: l.filter(function(t) { return inP(t.createdAt) && t.due_moved > 0; }).length,
      check: l.filter(function(t) { return t.status === 'done'; }).length };
  }
  function group(keyFn, labelFn) {
    const g = {};
    tasks.forEach(function(t) { const k = keyFn(t); if (!k) return; (g[k] = g[k] || []).push(t); });
    return Object.keys(g).map(function(k) { return Object.assign({ k: k, label: labelFn(k) }, metrics(g[k])); })
      .sort(function(a, b) { return b.late - a.late || b.open - a.open || b.closed - a.closed || a.label.localeCompare(b.label, 'ru'); });
  }
  const names = {};
  tasks.forEach(function(t) { const k = tkExecKey(t); if (k) names[k] = tkWho(t.executor_id, t.executor_name); });
  const weeks = [], mon = new Date(); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  for (let i = 7; i >= 0; i--) {
    const start = new Date(mon);
    start.setDate(start.getDate() - 7 * i);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const last = tkIso(end);
    end.setDate(end.getDate() + 1);
    weeks.push([tkIso(start), tkIso(end), last]);
  }
  const inW = function(v, w) { const x = String(v || '').slice(0, 10); return x >= w[0] && x < w[1]; };
  return {
    all: metrics(tasks),
    exec: group(tkExecKey, function(k) { return names[k] || k; }),
    obj: group(function(t) { return t.object_name; }, function(k) { return k; }),
    kind: group(function(t) { return t.kind; }, function(k) { return k; }),
    weeks: weeks.map(function(w) {
      const c = tasks.filter(function(t) { return (t.status === 'closed' || t.status === 'done') && inW(finished(t), w); });
      const openEnd = tasks.filter(function(t) {
        const cr = String(t.createdAt || '').slice(0, 10), f = finished(t), x = t.status === 'cancelled' ? String(t.closed_at || '').slice(0, 10) : '';
        return cr && cr < w[1] && !(f && f < w[1]) && !(x && x < w[1]);
      }).length;
      const cutoff = w[2] < today ? w[2] : today;
      const applicable = tasks.filter(function(t) {
        const created = String(t.createdAt || '').slice(0, 10), end = ended(t);
        return created && created <= cutoff && (!end || end >= w[0]);
      });
      return { from: w[0], created: tasks.filter(function(t) { return inW(t.createdAt, w); }).length, closed: c.length, ontime: onTimePercent(applicable, cutoff), openEnd: openEnd };
    })
  };
}
function tkSCell(x, k) {
  const v = x[k];
  if (v === null || v === undefined) return '<span class="st-mute">—</span>';
  if (k === 'late') return v ? '<span class="st-bad">' + v + '</span>' : '<span class="st-mute">0</span>';
  if (k === 'hot') return v ? '<span class="st-hot">' + v + '</span>' : '<span class="st-mute">0</span>';
  if (k === 'ontime') return '<span class="' + (v >= 80 ? 'st-ok' : v >= 50 ? 'st-warn' : 'st-badt') + '">' + v + '%</span>';
  if (k === 'med') return Math.round(v * 10) / 10;
  return v === 0 ? '<span class="st-mute">0</span>' : v;
}
function tkPdfSessionToken() {
  try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
}
const tkPdfToken = tkPdfSessionToken(), tkPdfRole = ctx?.api?.auth?.role;
function tkPdfCurrent() {
  return Boolean(tkPdfToken && tkPdfToken === tkPdfSessionToken() && tkPdfRole === ctx?.api?.auth?.role);
}
function tkRenderStats() {
  const st = tkStats(), a = st.all;
  const per = (TK_PERIODS.find(function(p) { return p[0] === tk.statsDays; }) || [0, ''])[1];
  const seg = function(list, attr, cur) { return '<div class="tk-layout">' + list.map(function(p) { return '<button ' + attr + '="' + p[0] + '"' + (cur === p[0] ? ' class="on"' : '') + '>' + p[1] + '</button>'; }).join('') + '</div>'; };
  const tiles = [
    ['Открыто сейчас', a.open, a.late ? '<span class="st-bad">просрочено ' + a.late + '</span>' : 'просрочек нет', { view: 'open' }],
    ['Горит и срочно', a.hot, '«горит»: ' + a.asap, { view: 'open' }],
    ['Поставлено', a.created, 'за ' + per, { view: 'open' }],
    ['Закрыто', a.closed, a.ontime === null ? 'за ' + per : 'в срок среди всех задач <b>' + a.ontime + '%</b>', { view: 'closed' }],
    ['На задачу уходит', a.med === null ? '—' : (Math.round(a.med * 10) / 10) + '<small> ' + tkNoun(Math.round(a.med), 'день', 'дня', 'дней') + '</small>', 'медиана за ' + per, { view: 'closed' }],
    ['Ждут проверки', a.check, a.moved ? 'переносили срок: ' + a.moved : 'выполнены, не закрыты', { view: 'check' }]
  ];
  const by = TK_BY.find(function(b) { return b[0] === tk.statsBy; }) || TK_BY[0];
  const rows = st[by[0]];
  const table = rows.length ? '<div class="st-scroll" tabindex="0" role="region" aria-label="Сводка по группам задач"><table class="st-t"><thead><tr><th class="st-name">' + by[2] + '</th>'
      + TK_SCOLS.map(function(c, n) { return '<th class="n' + (n === 3 ? ' st-sep' : '') + (n < 3 || c[0] === 'ontime' ? ' st-now' : '') + '" title="' + c[2] + '">' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>'
      + rows.map(function(x) {
          const go = { view: 'open' }; go[by[0]] = x.k;
          return '<tr data-go="' + tkEsc(JSON.stringify(go)) + '" class="st-link"><td class="st-name">' + tkEsc(x.label) + '</td>'
            + TK_SCOLS.map(function(c, n) { return '<td class="n' + (n === 3 ? ' st-sep' : '') + '">' + tkSCell(x, c[0]) + '</td>'; }).join('') + '</tr>';
        }).join('') + '</tbody></table></div>'
    : '<div class="tk-hint">Данных пока нет</div>';
  const W = st.weeks;
  const wrow = function(title, fn, hint) { return '<tr><th title="' + (hint || '') + '">' + title + '</th>' + W.map(function(w) { return '<td class="n">' + fn(w) + '</td>'; }).join('') + '</tr>'; };
  const weeks = '<div class="st-scroll" tabindex="0" role="region" aria-label="Задачи по неделям"><table class="st-t st-wk"><thead><tr><th>Неделя с</th>' + W.map(function(w, i) { return '<th class="n">' + (i === W.length - 1 ? 'эта' : tkDate(w.from).slice(0, 5)) + '</th>'; }).join('') + '</tr></thead><tbody>'
    + wrow('Поставлено', function(w) { return w.created || '<span class="st-mute">0</span>'; })
    + wrow('Закрыто', function(w) { return w.closed || '<span class="st-mute">0</span>'; })
    + wrow('Очередь за неделю', function(w) { const dd = w.created - w.closed; return dd > 0 ? '<span class="st-badt">+' + dd + '</span>' : dd < 0 ? '<span class="st-ok">−' + (-dd) + '</span>' : '<span class="st-mute">0</span>'; }, 'Поставлено минус закрыто: плюс — задач копится больше, минус — разбираются')
    + wrow('Открыто на конец', function(w) { return '<b>' + w.openEnd + '</b>'; }, 'Сколько задач оставалось открытыми в конце недели')
    + wrow('В срок', function(w) { return tkSCell(w, 'ontime'); }, 'Доля задач, которые были открыты или завершились на неделе, без просрочки к её концу. Для текущей недели — на сегодня.')
    + '</tbody></table></div>';
  const f = W[0].openEnd, l = W[W.length - 1].openEnd;
  const trend = l > f ? '<span class="st-badt">открытых задач стало больше: ' + f + ' → ' + l + '</span>' : l < f ? '<span class="st-ok">открытых задач стало меньше: ' + f + ' → ' + l + '</span>' : 'открытых задач столько же: ' + l;
  tkBody().innerHTML = '<div class="st">'
    + '<div class="st-bar"><span class="st-lbl">Период</span>' + seg(TK_PERIODS, 'data-period', tk.statsDays) + '<button type="button" class="tk-btn" data-tk-pdf>Скачать PDF</button></div>'
    + '<div class="st-tiles">' + tiles.map(function(t) {
        return '<div class="st-tile" data-go="' + tkEsc(JSON.stringify(t[3])) + '"><div class="st-tl">' + t[0] + '</div><div class="st-tv">' + t[1] + '</div><div class="st-tn">' + t[2] + '</div></div>';
      }).join('') + '</div>'
    + '<div class="st-card"><div class="st-ch"><div class="st-ct">В разрезе</div>' + seg(TK_BY, 'data-by', by[0])
    + '<span class="st-hint">открыто, просрочено, горит и в срок — на ' + tkDate(tkToday()) + '; остальное — за ' + per + '. Клик по строке — список этих задач</span></div>' + table + '</div>'
    + '<div class="st-card"><div class="st-ch"><div class="st-ct">Неделя за неделей</div><span class="st-hint">за 8 недель ' + trend + '</span></div>' + weeks + '</div>'
    + '</div>';
  const report = tkBody().querySelector('.st'), button = report.querySelector('[data-tk-pdf]');
  button.disabled = !tkPdfCurrent();
  button.addEventListener('click', function() {
    if (tkPdfCurrent()) crmDashboardPdf(button, 'tasks', 'Отчёт по задачам', report, {
      sectionSelectors: '.st-tiles, .st-card',
      meta: ['Период: ' + per, 'Группировка: ' + by[1], 'Текущие показатели на ' + tkDate(tkToday())]
    });
  });
}
// @include src/_crm-workspace-ui.js
