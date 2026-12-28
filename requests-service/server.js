// Сервис заявок по объектам: все изменения заявок идут только через него (у ролей сотрудников на заявки — только чтение).
// Кто пришёл — по сессии NocoBase (как почтовый сервис), что можно — rules.js, записывает служебная учётка requests-service.
//   GET  /acts            — что текущему пользователю можно по каждой открытой заявке + запросы на решение
//   POST /create {...}    — новая заявка (срок и ответственный — по правилам)
//   POST /act {id, a,...} — действие по заявке
//   POST /object-person {id, field, user_id} — управляющий / старший управляющий объекта (на нём строится KPI, поэтому только контролёр и админ)
//   POST /portal-link {contract_id} — личная ссылка арендатора на портал (старая перестаёт работать)
//   /portal/ и /portal/api/* — портал арендатора (help.ykinvest.ru): вход по коду на почту из договора или по личной ссылке
'use strict';
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const R = require('./rules');
const Paperwork = require('./paperwork');
const {createMobilePush, tokenPattern} = require('./mobile-push');
const { dashboardPdf, validDashboardPdf, MAX_DASHBOARD_PDF_BYTES } = require('./dashboard-pdf');
const { validContractPdf, contractPdf, parseContractPdf, MAX_CONTRACT_PDF_BYTES, MAX_CONTRACT_PDF_METADATA_BYTES } = require('./contract-pdf');
const {objectRoute, RouteError} = require('./routes');
const {createPayments, paymentManagementPosition, canViewPaymentDashboard, PaymentError, MAX_FILE: MAX_PAYMENT_FILE, STATUS: PAYMENT_STATUS, FILE_LABELS: PAYMENT_FILES} = require('./payments');
const {createKnowledge, KnowledgeError, topics, audiences} = require('./knowledge');
let knowledge;
const OBJECT_MAP_HTML = fs.readFileSync(path.join(__dirname, 'object-map.html'));

const env = process.env;
const PORT = Number(env.PORT) || 8097;
const NB_URL = (env.NB_URL || '').replace(/\/$/, '');
const ORIGINS = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const PAGE = '/admin/j3a32zo1jzo';
const CTL_ROLE = 'requests_control';   // роль «Контроль заявок»: главный управляющий, операционный директор
if (!NB_URL || !env.NB_SERVICE_USER || !env.NB_SERVICE_PASSWORD) { console.error('Нужны NB_URL, NB_SERVICE_USER, NB_SERVICE_PASSWORD'); process.exit(1); }

const {createReview,createAffiliationReview}=require('./counterparty');
const affiliationsEnabled=env.COUNTERPARTY_AFFILIATED_ENABLED==='1';
async function registryDadataToken() {
  const rows=(await messengerDb?.query({text:'SELECT value FROM public.crm_registry_dadata_token LIMIT 1',query_timeout:2500}))?.rows;
  return rows?.[0]?.value?.trim();
}
const reviewAffiliations=createAffiliationReview({nbUrl:NB_URL,enabled:affiliationsEnabled,
  lookup:require('./affiliations').createAffiliated({enabled:affiliationsEnabled,getToken:registryDadataToken})});
const reviewCounterparty=createReview({nbUrl:NB_URL,indexFile:'/app/counterparty/fns.sqlite',affiliationsEnabled});
const mobilePush = createMobilePush(env);
let payments;
function paymentStore() { return payments ||= createPayments(env.PAYMENTS_DB || '/app/knowledge/payments.sqlite'); }
async function paymentNotice(users, id, text, me) {
  for (const userId of new Set(users)) {
    if (!userId || userId === me) continue;
    await nb('POST', 'request_notifications:create', {user_id:userId, title:'Заявка на оплату № ' + id, text,
      url:'/admin/payreqpage1?payments=' + id}).catch(error => console.error('payment notice', error.message));
  }
}

class ApiError extends Error { constructor(status, message, field) { super(message); this.status = status; this.field = field; } }

// ---------- NocoBase ----------
let svcToken = null;
async function nb(method, pathName, body, includeMeta = false) {   // запрос служебной учёткой
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!svcToken) {
      const r = await fetch(NB_URL + '/api/auth:signIn', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Authenticator': 'basic' },
        body: JSON.stringify({ account: env.NB_SERVICE_USER, password: env.NB_SERVICE_PASSWORD }) });
      const j = await r.json().catch(() => null);
      svcToken = j && j.data && j.data.token;
      if (!svcToken) throw new ApiError(502, 'Сервис заявок не смог войти в CRM');
    }
    const r = await fetch(NB_URL + '/api/' + pathName, { method: method, headers: { 'Content-Type': 'application/json', 'X-Authenticator': 'basic', Authorization: 'Bearer ' + svcToken },
      body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) { svcToken = null; continue; }
    const nt = r.headers.get('x-new-token'); if (nt) svcToken = nt;
    const j = await r.json().catch(() => null);
    if (!r.ok) { console.error('nb', method, pathName, r.status, JSON.stringify(j).slice(0, 300)); throw new ApiError(502, 'CRM не приняла изменение'); }
    return includeMeta ? j : j && j.data;
  }
  throw new ApiError(502, 'Сервис заявок не смог войти в CRM');
}
const q = (o) => encodeURIComponent(JSON.stringify(o));
const list = (coll, params) => nb('GET', coll + ':list?paginate=false' + (params || ''));
const taskAction = require('./tasks').createTaskActions({nb, list, q, ApiError});
let meetings;
function meetingStore() {
  if (!meetings) meetings = require('./meetings').createMeetings({
    file: env.MEETINGS_DB || '/app/knowledge/meetings.sqlite', nb, list, q, ApiError
  });
  return meetings;
}
setInterval(async () => {
  try { await meetingStore().deliver(); }
  catch (error) { console.error('meeting notices unavailable', error.code || error.name); }
}, 15000).unref();

const messengerDb = env.MOBILE_PUSH_PG_URL && new (require('pg').Pool)({
  connectionString: env.MOBILE_PUSH_PG_URL, max: 2, statement_timeout: 5000, connectionTimeoutMillis: 5000
});
messengerDb?.on('error', () => console.error('messenger: database connection lost'));
const messenger = require('./messenger').createMessenger({nb, list, q, ApiError, query: (sql, params) => {
  if (!messengerDb) throw new ApiError(503, 'Хранилище мессенджера недоступно');
  return messengerDb.query(sql, params);
}});

// кто пришёл: сессия NocoBase пользователя
const tokenCache = new Map();
async function whoami(token, fresh = false) {
  if (!token) return null;
  const c = tokenCache.get(token);
  if (!fresh && c && c.exp > Date.now()) return c;
  let u = null;
  try {
    const r = await fetch(NB_URL + '/api/auth:check', { headers: { Authorization: 'Bearer ' + token, 'X-Authenticator': 'basic' } });
    if (r.ok) { const j = await r.json(); u = j && j.data; }
  } catch (e) { u = null; }
  if (!u || !u.id) { tokenCache.delete(token); return null; }
  const roles = (u.roles || []).map(x => x.name);
  const directorReadOnly = roles.includes('company_director_readonly');
  const v = { id: u.id, name: u.nickname || u.username || '#' + u.id, knowledgeAudiences: roles, crmReadOnly: u.crmReadOnly === true, isAdmin: roles.includes('admin') || roles.includes('root'), isCtl: roles.includes(CTL_ROLE), isDirector: roles.includes('company_director') || directorReadOnly, directorReadOnly, readOnly: roles.includes('crm_readonly') || directorReadOnly, exp: Date.now() + 60000 };
  tokenCache.set(token, v);
  if (tokenCache.size > 500) for (const [k, x] of tokenCache) if (x.exp < Date.now()) tokenCache.delete(k);
  return v;
}

// справочники: люди, контролёры, отделы сотрудников, настройки — раз в минуту
const ref = { at: 0 };
async function refs() {
  if (Date.now() - ref.at < 60000) return ref;
  const [users, emps, cfgRows] = await Promise.all([
    list('users', '&fields=' + ['id', 'nickname', 'username'].join(',') + '&appends=' + ['roles'].join(',')),
    list('crm_employees', '&fields=' + ['user_id', 'department', 'fired_on', 'status', 'position', 'full_name'].join(',')),
    list('crm_config', '&filter=' + q({ key: { $in: ['requests.urgency', 'requests.deptDays', 'requests.kinds'] } }))
  ]);
  ref.names = {}; ref.ctl = [];
  (users || []).forEach(u => { ref.names[u.id] = u.nickname || u.username; if ((u.roles || []).some(x => x.name === CTL_ROLE)) ref.ctl.push(u.id); });
  const rolesByUser = new Map((users || []).map(u => [u.id,new Set((u.roles || []).map(role => role.name))]));
  ref.paymentManagers = new Set();
  ref.requestDirectors = new Set();
  ref.activeEmployeeIds = new Set();
  const paymentObservers = new Map();
  for (const employee of emps || []) {
    const id = Number(employee.user_id), roles = rolesByUser.get(id);
    if (!id || employee.fired_on || employee.status === 'fired') continue;
    ref.activeEmployeeIds.add(id);
    const position = String(employee.position || '').trim().replace(/\s+/g, ' ');
    if (roles?.has(CTL_ROLE) && /^директор управляющей компании(?:, главный управляющий)?$/i.test(position)) ref.requestDirectors.add(id);
    if (paymentManagementPosition(employee.position)) ref.paymentManagers.add(id);
    if (employee.full_name && roles && !roles.has('crm_readonly') &&
      (ref.paymentManagers.has(id) || roles.has(CTL_ROLE) || roles.has('admin') || roles.has('root'))) {
      paymentObservers.set(id,{id,name:employee.full_name});
    }
  }
  ref.paymentObservers = [...paymentObservers.values()].sort((a,b) => a.name.localeCompare(b.name,'ru'));
  ref.depts = {};   // user_id → [отделы]
  ref.deptUsers = {};   // отдел → [user_id]
  (emps || []).forEach(e => {
    if (!e.user_id || !e.department || e.fired_on) return;
    (ref.depts[e.user_id] = ref.depts[e.user_id] || []).push(e.department);
    (ref.deptUsers[e.department] = ref.deptUsers[e.department] || []).push(e.user_id);
  });
  const c = {}; (cfgRows || []).forEach(x => { c[x.key] = x.value; });
  ref.cfg = { urgency: c['requests.urgency'] || null, deptDays: c['requests.deptDays'] };
  ref.kinds = Array.isArray(c['requests.kinds']) && c['requests.kinds'].length ? c['requests.kinds'] : KINDS_DEF;
  ref.at = Date.now();
  return ref;
}
function ctxFor(user, rf, r, pending, doneBy, seniorId) {
  return { me: user.id, readOnly: user.readOnly, isAdmin: user.isAdmin, isCtl: user.isCtl, depts: rf.depts[user.id] || [], r: r, pending: pending || [], doneBy: doneBy || null, seniorId, isRequestDirector: rf.requestDirectors.has(user.id), userName: id => rf.names[id] || '#' + id };
}
// кто отметил «Решена» (последнее такое событие) — по заявкам на приёмке; он же их принять не может
async function doneByOf(ids) {
  const out = {};
  if (!ids.length) return out;
  const evs = await list('request_events', '&sort=id&fields=request_id,author_id&filter=' + q({ request_id: { $in: ids }, kind: 'status', text: { $startsWith: 'Решена' } }));
  (evs || []).forEach(e => { out[e.request_id] = e.author_id; });
  return out;
}

async function notify(ids, r, text, me) {
  if (r.demo) return;   // демо-заявки (проверки) никого не будят
  const seen = new Set();
  for (const id of ids) {
    const n = Number(id);
    if (!n || n === Number(me) || seen.has(n)) continue;
    seen.add(n);
    await nb('POST', 'request_notifications:create', { user_id: n, title: ('Заявка №' + r.id + ' · ' + r.object_name).slice(0, 250), text: String(text).slice(0, 1000), url: PAGE + '?open=req:' + r.id })
      .catch(e => console.error('notify', e.message));   // уведомление не должно ломать действие
  }
}
async function event(r, me, kind, text, fileId, visibility) {   // public — видно арендатору на портале
  return nb('POST', 'request_events:create', { request_id: r.id, author_id: me || null, kind: kind, text: text || '', file_id: fileId || null, visibility: visibility || 'internal' });
}

async function seniorsFor(requests) {
  const names = [...new Set(requests.filter(r => r.accept_mode === 'tenant' && r.object_name).map(r => r.object_name))];
  if (!names.length) return new Map();
  const objects = await list('contract_objects', '&fields=name,senior_user_id&filter=' + q({ name: { $in: names } }));
  return new Map((objects || []).map(o => [o.name, o.senior_user_id]));
}

// ---------- обработчики ----------
const managerRequestScope = R;
async function objectManagerRequestFilter(user) {
  const objects = await list('contract_objects', '&fields=name,manager_user_id,senior_user_id&filter=' +
    q(managerRequestScope.assignedObjectFilter(user.id)));
  return managerRequestScope.assignedRequestFilter(objects, user.id);
}
async function acts(user) {
  const rf = await refs();
  const view = {status: {$in: R.OPEN.concat(['done'])}};
  const manager = managerRequestScope.isSoleObjectManager(user);
  if (manager) {
    Object.assign(view, await objectManagerRequestFilter(user));
    if (!view.object_name.$in.length) return {me:{isCtl:false,isAdmin:false,depts:rf.depts[user.id] || []}, acts:{}, pending:[]};
  }
  const requestRows = () => list('object_requests', '&fields=' + ['id', 'status', 'object_name', 'responsible_id', 'author_id', 'accept_mode', 'accept_user_id', 'dept', 'dept_user_id'].join(',') + '&filter=' + q(view));
  let reqs, aps;
  if (manager) {
    reqs = await requestRows();
    const ids = (reqs || []).map(row => row.id);
    aps = ids.length ? await list('request_approvals', '&filter=' + q({status:'pending',request_id:{$in:ids}})) : [];
  } else {
    [reqs,aps] = await Promise.all([requestRows(),list('request_approvals','&filter=' + q({status:'pending'}))]);
  }
  const done = (reqs || []).filter(r => r.status === 'done');
  const [by, seniors] = await Promise.all([doneByOf(done.map(r => r.id)), seniorsFor(done)]);
  const out = {};
  (reqs || []).forEach(r => { out[r.id] = R.actions(ctxFor(user, rf, r, (aps || []).filter(p => Number(p.request_id) === r.id), by[r.id], seniors.get(r.object_name))); });
  const participants = manager ? new Set((reqs || []).filter(r => managerRequestScope.requestParticipant(user.id, r)).map(r => Number(r.id))) : null;
  const pending = participants ? (aps || []).filter(p => participants.has(Number(p.request_id))) : aps || [];
  return { me: { isCtl: user.isCtl, isAdmin: user.isAdmin, depts: rf.depts[user.id] || [] }, acts: out, pending };
}
async function create(user, body) {
  const rf = await refs();
  const objs = await list('contract_objects', '&filter=' + q({ name: body.object_name || '' }));
  if (managerRequestScope.isSoleObjectManager(user) &&
      !(objs || []).some(object => managerRequestScope.manageObject(user.id, object))) {
    throw new ApiError(403, 'Объект не назначен текущему управляющему');
  }
  const res = R.create(ctxFor(user, rf, null), body, (objs || [])[0] || null, rf.cfg, new Date());
  if (res.err) throw new ApiError(400, res.err, res.field);
  if (body.demo && user.isAdmin) res.values.demo = true;
  const rec = await nb('POST', 'object_requests:create', res.values);
  await event(rec, user.id, 'create', res.event + (body.file_id ? ', приложен файл' : ''), Number(body.file_id) || null);
  for (const n of res.notify) await notify([n[0]], rec, n[1], user.id);
  return { id: rec.id };
}
async function act(user, body) {
  const rf = await refs();
  const r = managerRequestScope.isSoleObjectManager(user)
    ? (await list('object_requests', '&filter=' + q({id: Number(body.id), ...await objectManagerRequestFilter(user)})))?.[0]
    : await nb('GET', 'object_requests:get?filterByTk=' + Number(body.id));
  if (!r) throw new ApiError(404, 'Заявка не найдена');
  const pending = await list('request_approvals', '&filter=' + q({ request_id: r.id, status: 'pending' }));
  const ap = body.a === 'decide' ? (pending || []).find(p => p.id === Number(body.approval_id)) : null;
  const [by, seniors] = await Promise.all([doneByOf(r.status === 'done' ? [r.id] : []), seniorsFor([r])]);
  const ctx = ctxFor(user, rf, r, pending, by[r.id], seniors.get(r.object_name));
  const res = R.apply(ctx, body.a, body, rf.cfg, new Date(), ap);
  if (res.err) throw new ApiError(res.code || 400, res.err, res.field);
  if (res.upd) await nb('POST', 'object_requests:update?filterByTk=' + r.id, res.upd);
  if (res.approval) await nb('POST', 'request_approvals:create', res.approval);
  if (res.decided) await nb('POST', 'request_approvals:update?filterByTk=' + res.decided.id, res.decided);
  for (const e of res.events) await event(r, user.id, e[0], e[1], e[2], e[3]);
  const after = Object.assign({}, r, res.upd || {});
  await mailTenantAbout(r, after, res.mailTenant);
  for (const n of res.notify) await notify([n[0]], after, n[1], user.id);
  if (res.notifyCtl) await notify(rf.ctl.filter(id => id !== Number(after.responsible_id)), after, res.notifyCtl, user.id);
  if (res.notifyDept) await notify((rf.deptUsers[res.notifyDept] || []).filter(id => id !== Number(body.user_id)), after,   // названному сотруднику уже ушло «Вам заявка из отдела»
    'Заявка для отдела «' + res.notifyDept + '»: ' + r.title, user.id);
  return { ok: true };
}

async function objectPerson(user, body) {
  if (!user.isAdmin && !user.isCtl) throw new ApiError(403, 'Назначать управляющих может только руководитель');
  if (['manager_user_id', 'senior_user_id'].indexOf(body.field) === -1) throw new ApiError(400, 'Неверный запрос');
  const v = {}; v[body.field] = Number(body.user_id) || null;
  await nb('POST', 'contract_objects:update?filterByTk=' + Number(body.id), v);
  console.log('object-person', body.id, body.field, v[body.field], 'by', user.id);
  return { ok: true };
}

// ---------- портал арендатора ----------
const KINDS_DEF = ['Ремонт и эксплуатация', 'Вопрос арендатора', 'Расторжение и выезд', 'Платёж, долг, штраф', 'Проверка, пожарная безопасность', 'Коммуналка, счётчики', 'Прочее'];   // как в src/_crm-config.js
const PORTAL_SECRET = env.PORTAL_SECRET || '';
const PORTAL_URL = (env.PORTAL_URL || '').replace(/\/$/, '') + '/';
const PORTAL_HTML = fs.readFileSync(path.join(__dirname, 'portal.html'));
const BRAND_TYPES = { css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2' };
// письма арендаторам — только когда в .env есть ящик (SMTP_HOST, SMTP_USER, SMTP_PASS); без него — вход по личной ссылке, без писем
const SMTP_PORT = Number(env.SMTP_PORT) || 465;
const mailer = env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS
  ? require('nodemailer').createTransport({ host: env.SMTP_HOST, port: SMTP_PORT, secure: SMTP_PORT === 465, auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }) : null;
if (!PORTAL_SECRET) console.error('PORTAL_SECRET не задан — вход на портал по почте выключен');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = (s) => crypto.createHmac('sha256', PORTAL_SECRET).update(s).digest('base64url');
const normEmail = (e) => String(e || '').trim().toLowerCase();
const emailsIn = (s) => String(s || '').toLowerCase().split(/[\s,;]+/).filter(Boolean);

async function mailTo(to, subject, text) {
  if (!mailer || !to) return;
  await mailer.sendMail({ from: { name: 'Заявки арендаторов', address: env.SMTP_USER }, to: to, subject: subject, text: text + '\n\nЗаявки и переписка: ' + PORTAL_URL })
    .catch(e => console.error('mail', to, e.message));   // письмо не должно ломать действие
}
// арендатору — о том, что ему важно: ответ, взяли в работу, нужен его ответ, решена (принять), отменена, закрыта
async function mailTenantAbout(r, after, reply) {
  if (r.accept_mode !== 'tenant' || !after.contact_email || r.demo) return;
  const n = 'Заявка №' + r.id + ' «' + r.title + '»';
  let text = null;
  if (reply) text = 'Ответ по заявке:\n\n' + reply;
  else if (after.status !== r.status) {
    if (after.status === 'in_work' && r.status === 'new') text = 'Статус заявки изменился на «В работе». Подробности доступны на портале.';
    else if (after.status === 'waiting' && after.wait_reason === R.TENANT_WAIT) text = 'Нужен ваш ответ — напишите в заявке на портале.';
    else if (after.status === 'done') text = 'Работа выполнена: ' + (after.result || '') + '\n\nРаботу принимает старший управляющий объекта, директор управляющей компании или администратор. Если проблема осталась, сообщите об этом в карточке заявки.';
    else if (after.status === 'cancelled') text = 'Заявка отменена: ' + (after.result || '');
    else if (after.status === 'closed') text = 'Заявка закрыта.';
  }
  if (text) await mailTo(after.contact_email, n, text);
}

// кто вошёл: «L.<токен>» — личная ссылка (portal_links), «S.<данные>.<подпись>» — вход по коду на почту
async function contractsByEmail(email) {
  const e = normEmail(email);
  if (!e) return [];
  const [rc, cc] = await Promise.all([
    list('rental_contracts', '&fields=id,email&filter=' + q({ email: { $includes: e } })),
    list('contract_contacts', '&fields=contract_ref_id,email&filter=' + q({ contract_type: 'active', email: { $includes: e } }))
  ]);
  const ids = new Set();
  (rc || []).forEach(x => { if (emailsIn(x.email).includes(e)) ids.add(x.id); });
  (cc || []).forEach(x => { if (emailsIn(x.email).includes(e)) ids.add(Number(x.contract_ref_id)); });
  return [...ids];
}
const tenantCache = new Map();
async function tenant(auth) {
  const tok = String(auth || '').replace(/^Bearer\s+/i, '');
  const c = tenantCache.get(tok);
  if (c && c.exp > Date.now()) return c.t;
  let ids = [], email = null, demo = false;
  if (tok.startsWith('L.') && tok.length > 20) {
    const l = ((await list('portal_links', '&filter=' + q({ token_hash: sha(tok.slice(2)), revoked_at: { $empty: true } }))) || [])[0];
    if (l) { ids = [Number(l.contract_id)]; demo = !!l.demo; nb('POST', 'portal_links:update?filterByTk=' + l.id, { last_used_at: new Date().toISOString() }).catch(() => {}); }
  } else if (tok.startsWith('S.') && PORTAL_SECRET) {
    const [, data, sig] = tok.split('.');
    const want = hmac(data || '');
    if (sig && sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) {
      let d = {}; try { d = JSON.parse(Buffer.from(data, 'base64url').toString()); } catch (e) { d = {}; }
      if (d.x > Date.now()) { email = d.e; ids = await contractsByEmail(email); }
    }
  }
  if (!ids.length) { tenantCache.delete(tok); return null; }
  // только действующие договоры (договор ушёл в завершённые — доступ пропадает)
  const cons = await list('rental_contracts', '&fields=id,contract_number,tenant_name,object_name&filter=' + q({ id: { $in: ids } }));
  if (!(cons || []).length) return null;
  const t = { contracts: cons.map(x => x.id), cons: cons, email: email, name: cons[0].tenant_name || '', demo: demo, key: sha(tok) };
  tenantCache.set(tok, { t: t, exp: Date.now() + 60000 });
  if (tenantCache.size > 500) for (const [k, x] of tenantCache) if (x.exp < Date.now()) tenantCache.delete(k);
  return t;
}

// ---------- фото и файлы арендатора ----------
// Загружает сервис своей учёткой в хранилище NocoBase; id файла запоминается за тем, кто загрузил, — чужой id к заявке не приложить.
// ponytail: «чей файл» в памяти — после перезапуска загруженные, но не отправленные файлы надо загрузить заново
const FILE_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'image/heif': '.heif', 'application/pdf': '.pdf' };
const MAX_FILE = 12 * 1024 * 1024, MAX_FILES = 5;
const uploads = new Map();   // file_id → { who, exp }
function readRaw(req, max) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > max) { reject(new ApiError(413, 'Файл больше 12 МБ')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function svcFetch(pathName, opts) {   // как nb(), но с произвольным телом/ответом
  for (let i = 0; i < 2; i++) {
    if (!svcToken) await nb('GET', 'auth:check');
    const r = await fetch(NB_URL + pathName, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + svcToken, 'X-Authenticator': 'basic' }, (opts || {}).headers || {}) }));
    if (r.status === 401) { svcToken = null; continue; }
    return r;
  }
  throw new ApiError(502, 'Сервис заявок не смог войти в CRM');
}
async function portalUpload(t, req) {
  const type = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!FILE_TYPES[type]) throw new ApiError(415, 'Можно приложить фото (JPG, PNG, HEIC) или PDF');
  limit('upload:' + t.key, 60, 3600000);
  const buf = await readRaw(req, MAX_FILE);
  if (!buf.length) throw new ApiError(400, 'Пустой файл');
  const form = new FormData();
  form.append('file', new Blob([buf], { type: type }), 'portal-' + Date.now() + FILE_TYPES[type]);
  const r = await svcFetch('/api/attachments:upload', { method: 'POST', body: form });
  const j = await r.json().catch(() => null);
  const id = j && j.data && j.data.id;
  if (!r.ok || !id) { console.error('upload', r.status, JSON.stringify(j).slice(0, 300)); throw new ApiError(502, 'Не удалось сохранить файл'); }
  uploads.set(id, { who: t.key, exp: Date.now() + 6 * 3600e3 });
  for (const [k, x] of uploads) if (x.exp < Date.now()) uploads.delete(k);
  return { file_id: id };
}
function ownFiles(t, ids) {   // только свои недавно загруженные, не больше MAX_FILES
  const out = [...new Set((Array.isArray(ids) ? ids : []).map(Number))].filter(id => { const u = uploads.get(id); return u && u.who === t.key && u.exp > Date.now(); });
  if ((ids || []).length && out.length !== new Set(ids).size) throw new ApiError(400, 'Файл не найден — приложите его заново');
  if (out.length > MAX_FILES) throw new ApiError(400, 'Не больше ' + MAX_FILES + ' файлов за раз');
  return out;
}
async function attachFiles(r, ids) { for (const id of ids) { await event(r, null, 'comment', 'Фото', id, 'public'); uploads.delete(id); } }
// файл из переписки — только публичное событие заявки, которую арендатор видит
async function portalFile(t, res, evId) {
  const e = await nb('GET', 'request_events:get?filterByTk=' + Number(evId) + '&appends=file');
  if (!e || e.visibility !== 'public' || !e.file) throw new ApiError(404, 'Файл не найден');
  const r = await nb('GET', 'object_requests:get?filterByTk=' + Number(e.request_id));
  if (!R.tenantSees(t, r)) throw new ApiError(404, 'Файл не найден');
  const f = await svcFetch('/storage/uploads/' + encodeURIComponent(e.file.filename));
  if (!f.ok) throw new ApiError(404, 'Файл не найден');
  res.writeHead(200, { 'Content-Type': e.file.mimetype || 'application/octet-stream', 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': (/^image\//.test(e.file.mimetype || '') ? 'inline' : 'attachment') + '; filename="file' + (e.file.extname || '') + '"' });
  res.end(Buffer.from(await f.arrayBuffer()));
}

// ponytail: лимиты и коды в памяти — после перезапуска сервиса сбрасываются; для одного сервера достаточно
const hits = new Map(), codes = new Map(), paymentInFlight = new Set();
function limit(key, n, ms) {
  const h = hits.get(key);
  if (!h || h.reset < Date.now()) { hits.set(key, { n: 1, reset: Date.now() + ms }); return; }
  if (++h.n > n) throw new ApiError(429, 'Слишком много попыток — подождите несколько минут');
}
async function portalCode(ip, body) {
  if (!mailer || !PORTAL_SECRET) throw new ApiError(503, 'Вход по почте пока не подключён — попросите у управляющего личную ссылку на портал');
  const e = normEmail(body.email);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new ApiError(400, 'Проверьте адрес почты', 'email');
  limit('ip:' + ip, 20, 600000); limit('mail:' + e, 3, 600000);
  if ((await contractsByEmail(e)).length) {   // нет такой почты в договорах — ответ тот же, чтобы по порталу нельзя было проверять адреса
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    codes.set(e, { h: sha(code), exp: Date.now() + 15 * 60000, tries: 0 });
    await mailTo(e, 'Код для входа: ' + code, 'Код для входа на портал заявок: ' + code + '\nДействует 15 минут. Если вы не запрашивали код — просто удалите это письмо.');
  }
  return { ok: true };
}
async function portalLogin(ip, body) {
  limit('ip:' + ip, 20, 600000);
  const e = normEmail(body.email), c = codes.get(e);
  if (!c || c.exp < Date.now() || c.tries >= 5) throw new ApiError(400, 'Код устарел — запросите новый', 'code');
  c.tries++;
  if (sha(String(body.code || '').trim()) !== c.h) throw new ApiError(400, 'Неверный код', 'code');
  codes.delete(e);
  const data = Buffer.from(JSON.stringify({ e: e, x: Date.now() + 30 * 864e5 })).toString('base64url');
  return { token: 'S.' + data + '.' + hmac(data) };
}
async function portalMe(t) {
  const rf = await refs();
  const reqs = await list('object_requests', '&sort=-id&fields=' + ['id', 'title', 'description', 'kind', 'urgency', 'status', 'createdAt', 'due_date', 'result', 'done_at', 'closed_at', 'rating', 'contract_id', 'object_name', 'accept_mode', 'wait_reason', 'responsible_id'].join(',')
    + '&filter=' + q({ contract_id: { $in: t.contracts }, accept_mode: 'tenant' }));
  const ids = (reqs || []).map(r => r.id);
  const evs = ids.length ? await list('request_events', '&sort=createdAt&fields=id,request_id,author_id,text,createdAt,file_id&filter=' + q({ request_id: { $in: ids }, visibility: 'public' })) : [];
  const u = R.DEF.urgency, cu = (rf.cfg && rf.cfg.urgency) || {};
  return {
    name: t.name, email: t.email, mail: !!mailer, kinds: rf.kinds,
    urgency: Object.keys(u).map(k => ({ k: k, l: (cu[k] && cu[k].l) || u[k].l })),
    contracts: t.cons.map(c => ({ id: c.id, number: c.contract_number, object: c.object_name, tenant: c.tenant_name })),
    requests: (reqs || []).map(r => ({ id: r.id, title: r.title, description: r.description, kind: r.kind, urgency: r.urgency, status: r.status, createdAt: r.createdAt, due_date: r.due_date,
      result: r.result, done_at: r.done_at, closed_at: r.closed_at, rating: r.rating, object: r.object_name, waitingYou: r.status === 'waiting' && r.wait_reason === R.TENANT_WAIT,
      manager: r.responsible_id ? rf.names[r.responsible_id] || null : null, acts: R.tenantActions(t, r),
      events: (evs || []).filter(e => e.request_id === r.id).map(e => ({ id: e.id, at: e.createdAt, mine: !e.author_id, who: e.author_id ? rf.names[e.author_id] || 'Сотрудник' : null, text: e.text, file: !!e.file_id })) }))
  };
}
async function portalCreate(t, body) {
  const rf = await refs();
  const contract = t.cons.find(c => c.id === Number(body.contract_id)) || (t.cons.length === 1 ? t.cons[0] : null);
  const obj = contract ? ((await list('contract_objects', '&filter=' + q({ name: contract.object_name || '' }))) || [])[0] : null;
  const res = R.tenantCreate(t, body, contract, obj, rf.kinds, rf.cfg, new Date());
  if (res.err) throw new ApiError(400, res.err, res.field);
  const files = ownFiles(t, body.file_ids);
  if (t.demo) res.values.demo = true;   // демо-ссылка админа: заявка демо, никого не уведомляет
  const rec = await nb('POST', 'object_requests:create', res.values);
  await event(rec, null, 'create', res.event + (files.length ? ' · фото: ' + files.length : ''), null, 'public');
  await attachFiles(rec, files);
  if (rec.demo) return { id: rec.id };
  for (const n of res.notify) await notify([n[0]], rec, n[1], null);
  if (res.notifyCtl) await notify(rf.ctl, rec, res.notifyCtl, null);
  await mailTo(rec.contact_email, 'Обращение №' + rec.id + ' зарегистрировано', 'Обращение «' + rec.title + '» зарегистрировано на портале. Статус доступен в карточке обращения.');
  return { id: rec.id };
}
async function portalAct(t, body) {
  const r = await nb('GET', 'object_requests:get?filterByTk=' + Number(body.id));
  if (!r || !R.tenantSees(t, r)) throw new ApiError(404, 'Заявка не найдена');
  const files = body.a === 'comment' ? ownFiles(t, body.file_ids) : [];
  const res = R.tenantApply(t, r, body.a, Object.assign({}, body, { file_ids: files }), new Date());
  if (res.err) throw new ApiError(res.code || 400, res.err, res.field);
  if (res.upd) await nb('POST', 'object_requests:update?filterByTk=' + r.id, res.upd);
  for (const e of res.events) await event(r, null, e[0], e[1], e[2], e[3]);
  await attachFiles(r, files);
  for (const n of res.notify) await notify([n[0]], r, n[1], null);
  return { ok: true };
}
// личная ссылка — даёт контролёр, админ или управляющий объекта договора; новая отменяет прежние ссылки договора
async function portalLink(user, body) {
  if (!env.PORTAL_URL) throw new ApiError(503, 'Адрес портала не настроен (PORTAL_URL)');
  const c = ((await list('rental_contracts', '&fields=id,object_name&filter=' + q({ id: Number(body.contract_id) || 0 }))) || [])[0];
  if (!c) throw new ApiError(404, 'Договор не найден');
  const o = ((await list('contract_objects', '&filter=' + q({ name: c.object_name || '' }))) || [])[0] || {};
  if (!user.isAdmin && !user.isCtl && Number(o.manager_user_id) !== user.id && Number(o.senior_user_id) !== user.id) throw new ApiError(403, 'Ссылку даёт управляющий объекта или руководитель');
  const demo = !!body.demo && user.isAdmin;   // демо-ссылка (проверка портала): заявки по ней демо, настоящую ссылку не отменяет
  for (const l of (await list('portal_links', '&filter=' + q({ contract_id: c.id, revoked_at: { $empty: true }, demo: demo ? true : { $ne: true } }))) || []) await nb('POST', 'portal_links:update?filterByTk=' + l.id, { revoked_at: new Date().toISOString() });
  const tok = crypto.randomBytes(24).toString('base64url');
  await nb('POST', 'portal_links:create', { contract_id: c.id, token_hash: sha(tok), created_by: user.id, demo: demo });
  tenantCache.clear();
  return { url: PORTAL_URL + '#t=L.' + tok };
}
async function portal(req, res, p, origin) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (p === '/portal/api/code' && req.method === 'POST') return send(res, 200, await portalCode(ip, await readJson(req)), origin);
  if (p === '/portal/api/login' && req.method === 'POST') return send(res, 200, await portalLogin(ip, await readJson(req)), origin);
  const t = await tenant(req.headers.authorization);
  if (!t) throw new ApiError(401, 'Войдите заново');
  if (p === '/portal/api/me') return send(res, 200, await portalMe(t), origin);
  if (p === '/portal/api/create' && req.method === 'POST') { limit('create:' + t.contracts.join(','), 30, 3600000); return send(res, 200, await portalCreate(t, await readJson(req)), origin); }
  if (p === '/portal/api/act' && req.method === 'POST') return send(res, 200, await portalAct(t, await readJson(req)), origin);
  if (p === '/portal/api/upload' && req.method === 'POST') return send(res, 200, await portalUpload(t, req), origin);
  if (p === '/portal/api/file') return await portalFile(t, res, new URL(req.url, 'http://x').searchParams.get('ev'));
  throw new ApiError(404, 'Нет такого адреса');
}

// ---------- HTTP ----------
function cors(origin) {
  if (!origin || !ORIGINS.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' };
}
function privateResponseHeaders(headers) {
  // Service responses are not marketing pages. Prevent sniffing and accidental indexing.
  return Object.assign({}, headers, { 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow' });
}
function send(res, status, obj, origin) {
  res.writeHead(status, privateResponseHeaders(Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, cors(origin))));
  res.end(JSON.stringify(obj));
}
function readJson(req, max = 256 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > max) { reject(new ApiError(413, 'Слишком большой запрос')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new ApiError(400, 'Неверный запрос')); } });
    req.on('error', reject);
  });
}
let paperDb;
const paperHttp = require('./paperwork-http')({
  nbUrl: NB_URL, store: () => paperDb ||= Paperwork.createStore(env.PAPERWORK_DB || '/app/knowledge/paperwork.sqlite'),
  send, readJson, limit,
  report: (stage,status) => console.warn('paperwork access', stage, status)
});
http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') { res.writeHead(204, cors(origin)); return res.end(); }
  const p = new URL(req.url, 'http://x').pathname;
  try {
    if (p === '/health') return send(res, 200, { ok: true }, origin);
    if (p === '/knowledge' && req.method === 'GET') {
      const id = new URL(req.url, 'http://x').searchParams.get('id');
      res.writeHead(302, {Location:'/admin/dashpage01?knowledge=' + (/^[1-9]\d*$/.test(id || '') ? id : 'open'), 'Cache-Control':'no-store'});
      return res.end();
    }
    if (p === '/payment-request' && req.method === 'GET') {
      res.writeHead(302, {Location:'/admin/payreqpage1?payment=open', 'Cache-Control':'no-store'});
      return res.end();
    }
    // Generic isolated renderer: object data arrives from its authenticated CRM parent, never from this endpoint.
    if (p === '/object-map' && req.method === 'GET') {
      res.writeHead(200, privateResponseHeaders({'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-cache', 'Referrer-Policy':'origin',
        'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline' https://unpkg.com; style-src 'unsafe-inline' https://unpkg.com; img-src blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self' " + ORIGINS.join(' ')}));
      return res.end(OBJECT_MAP_HTML);
    }
    if (p === '/portal' || p === '/portal/' || (p === '/' && /^help\./.test(String(req.headers.host || '')))) {
      res.writeHead(200, privateResponseHeaders({ 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'" }));
      return res.end(PORTAL_HTML);
    }
    const bf = p.match(/^\/portal\/brand\/([a-z0-9-]+\.(css|svg|woff2))$/);   // фирменный кит (каталог brand/ монтируется из репозитория)
    if (bf) return fs.readFile(path.join(__dirname, 'brand', bf[1]), (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': BRAND_TYPES[bf[2]], 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      res.end(buf);
    });
    if (p.startsWith('/portal/api/')) return await portal(req, res, p, origin);
    const cookie = p === '/write-access-check' && String(req.headers.cookie || '').match(/(?:^|;\s*)nb_auth_token_main=([^;]+)/);
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '') || (cookie ? decodeURIComponent(cookie[1]) : '');
    if (p === '/mobile-push/call' && req.method === 'POST') {
      const secret = env.CRM_CALL_PUSH_SECRET || '';
      const digest = value => crypto.createHash('sha256').update(value).digest();
      if (secret.length < 32 || !crypto.timingSafeEqual(digest(token), digest(secret))) {
        throw new ApiError(403, 'Доступ запрещён');
      }
      if (!mobilePush) throw new ApiError(503, 'Системные уведомления пока недоступны');
      const body = await readJson(req, 4096);
      if (!['ring', 'stop'].includes(body?.kind) || typeof body.id !== 'string' ||
          !/^[a-zA-Z0-9_-]{1,64}$/.test(body.id) || !Array.isArray(body.users) ||
          body.users.length > 20 || !body.users.every(id => Number.isSafeInteger(id) && id > 0) ||
          !Number.isSafeInteger(body.expires) || body.expires > Date.now() + 65000) {
        throw new ApiError(400, 'Неверное событие вызова');
      }
      if (body.expires > Date.now()) await mobilePush.call(body.users, body);
      return send(res, 200, {ok:true}, origin);
    }
    if (p === '/mobile-push/device' && ['PUT', 'DELETE'].includes(req.method)) {
      if (!mobilePush) throw new ApiError(503, 'Системные уведомления пока недоступны');
      const user = req.method === 'PUT' ? await whoami(token) : null;
      if (req.method === 'PUT' && !user) throw new ApiError(401, 'Войдите в CRM заново');
      if (user) limit('mobile-push:' + user.id, 30, 60000);
      const body = await readJson(req, 2048);
      if (typeof body?.token !== 'string' || !tokenPattern.test(body.token)) {
        throw new ApiError(400, 'Неверный идентификатор устройства');
      }
      if (user) mobilePush.register(body.token, user.id);
      else mobilePush.remove(body.token);
      return send(res, 200, {ok:true}, origin);
    }
    const user = await whoami(token, p.startsWith('/paperwork/') || p === '/object-person' || p === '/portal-link' || p === '/meetings' || p.startsWith('/meetings/') || p === '/task-action' || p === '/messenger/group-call-members');
    if (!user) throw new ApiError(401, 'Войдите в CRM заново');
    if (p.startsWith('/paperwork/')) return await paperHttp(req,res,p,{user,token,origin});
    if (p === '/registry/counterparty-review' && req.method === 'POST') {
      limit('counterparty-review:' + user.id, 40, 60000);
      try {
        return send(res, 200, await reviewCounterparty({
          token, role:req.headers['x-role'], body:await readJson(req, 1024)
        }), origin);
      } catch (error) {
        if (error.status) throw new ApiError(error.status,error.message);
        throw error;
      }
    }
    if (p === '/registry/counterparty-affiliations' && req.method === 'POST') {
      limit('counterparty-affiliations:' + user.id, 12, 60000);
      try {
        return send(res, 200, await reviewAffiliations({
          token, role:req.headers['x-role'], userId:Number(user.id), body:await readJson(req, 512)
        }), origin);
      } catch (error) {
        if (error.status) throw new ApiError(error.status,error.message);
        throw error;
      }
    }
    if (p === '/registry/requisites' && req.method === 'POST') {
      limit('registry-requisites:' + user.id, 60, 60000);
      const body = await readJson(req, 1024);
      const patterns = { bik: /^04[0-9]{7}$/, inn: /^(?:[0-9]{10}|[0-9]{12})$/ };
      if (!Object.hasOwn(patterns, body?.kind) || typeof body.value !== 'string' || !patterns[body.kind].test(body.value)) {
        throw new ApiError(400, 'Неверный БИК или ИНН');
      }
      const menu = await fetch(NB_URL + '/api/desktopRoutes:listAccessible?paginate=false', {
        headers: { Authorization: 'Bearer ' + token, 'X-Authenticator': 'basic' }, signal: AbortSignal.timeout(6000)
      });
      if (!menu.ok) throw new ApiError(502, 'Не удалось проверить доступ к реестру');
      const hasRegistry = routes => Array.isArray(routes) && routes.some(route =>
        route.schemaUid === 'b5znz7yxpy3' || hasRegistry(route.children));
      if (!hasRegistry((await menu.json()).data)) throw new ApiError(403, 'Реестр договоров недоступен');
      if (!messengerDb) throw new ApiError(503, 'Справочники недоступны');
      if (body.kind === 'bik') {
        const { rows } = await messengerDb.query(
          'SELECT bank_name, corr_account, city FROM public.bik_directory WHERE bik = $1 LIMIT 1', [body.value]);
        return send(res, 200, rows[0] || null, origin);
      }
      const { rows } = await messengerDb.query('SELECT value FROM public.crm_registry_dadata_token LIMIT 1');
      const key = rows[0]?.value?.trim();
      if (!key) throw new ApiError(503, 'Поиск по ИНН недоступен');
      const upstream = await fetch('https://suggestions.dadata.ru/suggestions/api/4_1/rs/findById/party', {
        method: 'POST', signal: AbortSignal.timeout(6000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: 'Token ' + key },
        body: JSON.stringify({ query: body.value, count: 1, branch_type: 'MAIN' })
      });
      if (!upstream.ok) throw new ApiError(502, 'Поиск по ИНН недоступен');
      const suggestion = (await upstream.json()).suggestions?.[0];
      if (!suggestion?.data) return send(res, 200, null, origin);
      const { inn, type, kpp, ogrn, address, name, state, management } = suggestion.data;
      return send(res, 200, { value: suggestion.value, data: {
        inn, type, kpp, ogrn, address: { value: address?.value, unrestricted_value: address?.unrestricted_value },
        name: { short_with_opf: name?.short_with_opf }, state: { status: state?.status, liquidation_date: state?.liquidation_date },
        management: { name: management?.name, post: management?.post }
      } }, origin);
    }
    if (p === '/dashboard-pdf' && req.method === 'POST') {
      limit('dashboard-pdf:' + user.id, 10, 60000);
      const input = await readJson(req, MAX_DASHBOARD_PDF_BYTES);
      if (!validDashboardPdf(input)) throw new ApiError(400, 'Неверные данные отчёта');
      let pdf;
      try { pdf = await dashboardPdf(input); }
      catch (error) {
        if (error.code === 'DASHBOARD_PDF_LIMIT') throw new ApiError(413, 'Слишком большой отчёт. Сузьте период или фильтры.');
        throw error;
      }
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(pdf);
    }
    if (p === '/contract-pdf' && req.method === 'POST') {
      limit('contract-pdf:' + user.id, 15, 60000);
      const binary = req.headers['content-type'] === 'application/octet-stream';
      const payload = binary ? parseContractPdf(await readRaw(req, MAX_CONTRACT_PDF_BYTES))
        : { input: await readJson(req, MAX_CONTRACT_PDF_METADATA_BYTES) };
      if (!payload || !validContractPdf(payload.input)) throw new ApiError(400, 'Неверные данные карточки договора');
      const pdf = await contractPdf(payload.input, payload.files);
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment',
        'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(pdf);
    }
    if (p === '/knowledge/api' && ['GET', 'POST'].includes(req.method)) {
      const employees = user.isAdmin ? [] : await list('crm_employees',
        '&fields=id,status,fired_on&filter=' + q({user_id:user.id}));
      if (!user.isAdmin && !employees?.some(x => !x.fired_on && x.status !== 'fired')) {
        throw new ApiError(403, 'База знаний доступна сотрудникам компании');
      }
      knowledge ||= createKnowledge(env.KNOWLEDGE_DB || '/app/knowledge/knowledge.sqlite');
      const canEdit = user.isAdmin && !user.readOnly;
      if (req.method === 'POST') {
        if (!canEdit) throw new ApiError(403, 'Нужны права редактора');
        return send(res, 200, knowledge.save(user, await readJson(req, 256 * 1024)), origin);
      }
      const assignments = user.isAdmin || user.isCtl ? [] : await list('contract_objects',
        '&fields=id&filter=' + q({$or:[{manager_user_id:user.id},{senior_user_id:user.id}]}));
      const reader = {...user, knowledgeAudiences: [...user.knowledgeAudiences,
        ...(user.isCtl || assignments?.length ? ['managers'] : [])]};
      const params = new URL(req.url, 'http://x').searchParams;
      const id = Number(params.get('id'));
      if (params.has('id')) {
        if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(404, 'Статья не найдена');
        if (params.has('image')) {
          knowledge.read(reader,id);
          const filename = params.get('image');
          if (!/^[a-z0-9-]{1,64}\.png$/.test(filename)) throw new ApiError(404,'Скриншот не найден');
          const directory = path.dirname(env.KNOWLEDGE_DB || '/app/knowledge/knowledge.sqlite');
          const bytes = await fs.promises.readFile(path.join(directory,'screenshots',String(id),filename)).catch(error => {
            if (error.code === 'ENOENT') throw new ApiError(404,'Скриншот не найден');
            throw error;
          });
          res.writeHead(200, {'Content-Type':'image/png','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
          return res.end(bytes);
        }
        return send(res, 200, params.has('history') ? knowledge.history(reader,id) : knowledge.read(reader,id), origin);
      }
      return send(res, 200, {articles:knowledge.browse(reader,(params.get('q') || '').slice(0,200)), topics, audiences, canEdit}, origin);
    }
    if (p === '/write-access-check' && req.method === 'GET') return send(res, user.readOnly ? 403 : 200, { ok: !user.readOnly }, origin);
    if (p === '/payment-request/api' && ['GET', 'POST'].includes(req.method)) {
      if (user.readOnly) throw new ApiError(403, 'Доступ только для просмотра');
      const employees = await list('crm_employees', '&fields=full_name,status,fired_on&filter=' + q({ user_id: user.id }));
      const employee = employees?.find(x => !x.fired_on && x.status !== 'fired');
      if (!user.isAdmin && !employee) throw new ApiError(403, 'Форма доступна сотрудникам компании');
      if (req.method === 'GET') {
        limit('payment-form:' + user.id, 20, 600000);
        return send(res, 200, { objects: paymentStore().objects() }, origin);
      }
      limit('payment-submit:' + user.id, 6, 600000);
      if (paymentInFlight.has(user.id)) throw new ApiError(409, 'Предыдущая заявка ещё отправляется');
      paymentInFlight.add(user.id);
      try {
        const input = await readJson(req, Math.ceil(MAX_PAYMENT_FILE / 3) * 4 + 16384);
        const result = paymentStore().submit({...user, name:employee?.full_name || user.name}, input);
        await paymentNotice(result.pending, result.id, 'Заявка ждёт согласования', user.id);
        return send(res, 201, {id:result.id}, origin);
      } finally {
        paymentInFlight.delete(user.id);
      }
    }
    if (user.crmReadOnly && (p === '/object-person' || p === '/portal-link') && req.method === 'POST') {
      throw new ApiError(403, 'Доступ только для просмотра');
    }
    if (req.method === 'POST' && p.startsWith('/messenger/')) {
      if (!user.isAdmin && !(await refs()).activeEmployeeIds.has(user.id)) {
        if (p === '/messenger/unread') {
          const { conversationId } = (await readJson(req, 2048)) || {};
          if (conversationId == null) return send(res, 200, { count: 0, hasRead: false }, origin);
        }
        if (p === '/messenger/setup') return send(res, 200, { enabled: false }, origin);
        throw new ApiError(403, 'Мессенджер доступен сотрудникам компании');
      }
      switch (p) {
        case '/messenger/group-call-members':
          limit('group-call-members:' + user.id, 90, 60000);
          return send(res, 200, await messenger.groupCallMembers(user, await readJson(req, 1024)), origin);
        case '/messenger/setup': return send(res, 200, await messenger.setup(user), origin);
        case '/messenger/unread': return send(res, 200, await messenger.unread(user, await readJson(req, 2048)), origin);
        case '/messenger/read': return send(res, 200, await messenger.read(user, await readJson(req, 12288), token), origin);
        case '/messenger/reaction': return send(res, 200, await messenger.reaction(user, await readJson(req, 2048)), origin);
        case '/messenger/mark-read': return send(res, 200, await messenger.markRead(user, await readJson(req, 2048)), origin);
        case '/messenger/preferences': return send(res, 200, await messenger.preferences(user, await readJson(req, 2048)), origin);
        case '/messenger/members': return send(res, 200, await messenger.changeMembers(user, await readJson(req, 4096)), origin);
        case '/messenger/delete-own': return send(res, 200, await messenger.deleteOwn(user, await readJson(req, 4096)), origin);
        case '/messenger/send': return send(res, 200, await messenger.send(user, await readJson(req, 65536)), origin);
      }
    }
    if (!R.allowHttp(user, req.method, p)) throw new ApiError(403, 'Доступ только для просмотра');
    async function paymentEmployees() {
      const employees = await list('crm_employees', '&fields=user_id,full_name,status,fired_on');
      const people = new Map();
      for (const x of employees || []) {
        const id = Number(x.user_id);
        if (id > 0 && !x.fired_on && x.status !== 'fired' && x.full_name) people.set(id,{id,name:x.full_name});
      }
      return [...people.values()].sort((a,b)=>a.name.localeCompare(b.name,'ru'));
    }
    if (p === '/payment-routes' && ['GET','POST'].includes(req.method)) {
      if (!user.isAdmin || user.readOnly) throw new ApiError(403,'Ответственных настраивает администратор');
      if (req.method === 'GET') {
        return send(res,200,{routes:paymentStore().routes(user),employees:await paymentEmployees()},origin);
      }
      const input = await readJson(req,4096);
      const route = paymentStore().saveRoute(user,input,await paymentEmployees());
      console.info('payment route updated', {object:route.id,actor:user.id});
      return send(res,200,{route},origin);
    }
    const paymentPath = p.match(/^\/payments(?:\/([1-9]\d*)(?:\/files\/([1-9]\d*))?)?$/);
    if (paymentPath && ['GET', 'POST'].includes(req.method)) {
      if (user.readOnly && !user.directorReadOnly) throw new ApiError(403, 'Нет доступа к заявкам на оплату');
      const rf = await refs();
      const actor = {...user,isPaymentManager:rf.paymentManagers.has(user.id)};
      const id = Number(paymentPath[1]), fileId = Number(paymentPath[2]);
      if (req.method === 'GET') {
        if (fileId) {
          const file = paymentStore().file(id,fileId,actor);
          res.writeHead(200, {'Content-Type':'application/octet-stream', 'X-Content-Type-Options':'nosniff',
            'Content-Disposition':"attachment; filename*=UTF-8''" + encodeURIComponent(file.name), 'Cache-Control':'no-store'});
          return res.end(file.bytes);
        }
        if (id) {
          const {observerExclusions, ...record} = paymentStore().detail(id,actor);
          return send(res, 200, { record:{...record, awaiting:record.awaiting.map(x => ({...x,name:rf.names[x.id] || '—'})),
            subscribers:record.subscribers.map(id => ({id,name:rf.names[id] || 'Сотрудник № ' + id}))},
            statuses:PAYMENT_STATUS, fileLabels:PAYMENT_FILES, employees:record.canManage ? await paymentEmployees() : [],
            watchEmployees:record.canWatch ? rf.paymentObservers : [], observerExclusions }, origin);
        }
        const rows = paymentStore().browse(actor).map(({responsibleIds, ...row}) => responsibleIds
          ? {...row, responsible:responsibleIds.map(id => rf.names[id] || 'Сотрудник № ' + id)}
          : row);
        return send(res, 200, {rows, statuses:PAYMENT_STATUS,
          canViewDashboard:canViewPaymentDashboard(user), canEditRoutes:!!user.isAdmin, canSubmit:!user.readOnly && (!!user.isAdmin || rf.activeEmployeeIds.has(user.id))}, origin);
      }
      if (!id || fileId) throw new ApiError(404, 'Заявка не найдена');
      limit('payment-action:' + user.id, 30, 600000);
      const input = await readJson(req, 2 * Math.ceil(MAX_PAYMENT_FILE / 3) * 4 + 16384);
      if (['message','watch-add','watch-remove'].includes(input?.action)) {
        if (input.action !== 'message' && !user.isAdmin) throw new ApiError(403,'Наблюдающих меняет администратор');
        const result = paymentStore().discuss(actor,id,input,rf.paymentObservers);
        await paymentNotice(result.pending,id,result.message,user.id);
        return send(res,200,{id,status:result.status},origin);
      }
      if (input?.action && !user.isAdmin) throw new ApiError(403,'Управлять заявкой может администратор');
      const result = input?.action ? paymentStore().manage(actor,id,input,input.action === 'assign' ? await paymentEmployees() : [])
        : paymentStore().act(actor,id,input);
      await paymentNotice(result.pending, id, result.message || PAYMENT_STATUS[result.status], user.id);
      if (result.status === 6) await paymentNotice([result.authorId], id, PAYMENT_STATUS[6], user.id);
      return send(res, 200, {id,status:result.status,canRead:result.canRead}, origin);
    }
    if (p === '/object-route' && req.method === 'POST') {
      const route = await objectRoute(user, await readJson(req), async ids => {
        const r = await fetch(NB_URL + '/api/contract_objects:list?paginate=false&fields=id,map_location&filter=' + q({id:{$in:ids}}), {
          headers: {Authorization:'Bearer ' + token, 'X-Authenticator':'basic'}, signal:AbortSignal.timeout(10000)
        });
        if (!r.ok) throw new ApiError(r.status === 403 ? 403 : 502, 'Не удалось прочитать объекты CRM');
        const j = await r.json();
        if (!Array.isArray(j.data)) throw new ApiError(502, 'Не удалось прочитать объекты CRM');
        return j.data;
      });
      return send(res, 200, route, origin);
    }
    if (p === '/meetings/call-roster' && req.method === 'POST') {
      // Larger mesh: up to 14 peers with offer/answer and ICE bursts; each lookup still freshly scoped.
      limit('meeting-call-roster:' + user.id, 480, 60000);
      const body = await readJson(req, 1024);
      const conversationId = body?.conversationId;
      if (!Number.isSafeInteger(conversationId) || conversationId >= 0) throw new ApiError(404, 'Видеосовещание недоступно');
      return send(res, 200, meetingStore().callRoster(user, -conversationId), origin);
    }
    if (p === '/meetings' && req.method === 'GET') {
      limit('meetings-read:' + user.id, 120, 60000);
      return send(res, 200, await meetingStore().read(user, new URL(req.url, 'http://x').searchParams), origin);
    }
    const meetingFile = /^\/meetings\/([1-9]\d*)\/files\/([1-9]\d*)$/.exec(p);
    if (meetingFile && req.method === 'GET') {
      limit('meeting-file-download:' + user.id, 90, 60000);
      const file=meetingStore().download(user,meetingFile[1],meetingFile[2]);
      res.writeHead(200,{'Content-Type':file.mime,'Content-Length':file.size,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()),'X-Content-Type-Options':'nosniff','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; sandbox"});
      return res.end(Buffer.from(file.content));
    }
    if (p === '/meetings/comment-with-file' && req.method === 'POST') {
      if(user.readOnly || user.crmReadOnly) throw new ApiError(403,'Доступ только для чтения');
      limit('meeting-file-upload:' + user.id, 12, 60000);
      const values=await readJson(req,12*1024*1024);
      return send(res,200,await meetingStore().action(user,{...values,action:'commentWithFile'}),origin);
    }
    if (p === '/meetings' && req.method === 'POST') {
      limit('meetings-write:' + user.id, 30, 60000);
      const values = await readJson(req, 50000);
      if (values?.action === 'commentWithFile') throw new ApiError(400,'Используйте форму вложения');
      const result = await meetingStore().action(user, values, async task => {
        const response = await fetch(NB_URL + '/api/crm_tasks:create', {
          method: 'POST', headers: {'Content-Type': 'application/json', 'X-Authenticator': 'basic', Authorization: 'Bearer ' + token},
          body: JSON.stringify(task), signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) throw new ApiError(response.status === 403 ? 403 : 502, 'CRM не разрешила создать задачу');
        return (await response.json()).data;
      });
      // Dispatch immediately after commit; the 15-second worker remains retry fallback.
      if (['create','addParticipant','joinSelf','reschedule'].includes(values.action)) meetingStore().deliver().catch(error=>console.error('meeting notices unavailable',error.code||error.name));
      return send(res,200,result,origin);
    }
    if (p === '/task-action' && req.method === 'POST') {
      const input = await readJson(req);
      if (input?.action === 'series') limit('task-series:' + user.id, 12, 60000);
      return send(res, 200, await taskAction(user, input, async (method, path, values) => {
        const headers = {'Content-Type':'application/json', 'X-Authenticator':'basic', Authorization:'Bearer ' + token};
        if (input.role) {
          if (typeof input.role !== 'string' || !user.knowledgeAudiences.includes(input.role)) {
            throw new ApiError(403, 'Обновите активную роль');
          }
          headers['X-Role'] = input.role;
        }
        const response = await fetch(NB_URL + '/api/' + path, { method, headers,
          body:values && JSON.stringify(values), signal:AbortSignal.timeout(10000) });
        if (!response.ok) throw new ApiError([400,401,403,422].includes(response.status) ? response.status : 502,
          'CRM не разрешила изменить задачу');
        return (await response.json()).data;
      }), origin);
    }
    if (p === '/acts' && req.method === 'GET') return send(res, 200, await acts(user), origin);
    if (p === '/create' && req.method === 'POST') return send(res, 200, await create(user, await readJson(req)), origin);
    if (p === '/act' && req.method === 'POST') return send(res, 200, await act(user, await readJson(req)), origin);
    if (p === '/portal-link' && req.method === 'POST') return send(res, 200, await portalLink(user, await readJson(req)), origin);
    if (p === '/object-person' && req.method === 'POST') return send(res, 200, await objectPerson(user, await readJson(req)), origin);
    throw new ApiError(404, 'Нет такого адреса');
  } catch (e) {
    const expected = e instanceof ApiError || e instanceof RouteError || e instanceof PaymentError || e instanceof Paperwork.PaperError || e instanceof KnowledgeError;
    if (!expected) console.error(e);
    send(res, e.status || 500, { error: expected ? e.message : 'Ошибка сервиса заявок', field: e.field || null }, origin);
  }
}).listen(PORT, () => console.log('requests-service on', PORT));
