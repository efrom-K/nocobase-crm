const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.join(__dirname, '../src/', name), 'utf8');
const apiData = data => ({data: {data}});
const calls = [];
const denied = [];
let meetingFixtures = [];
const collections = {
  rental_contracts: [{id: 1, tenant_name: 'Tenant', end_date: '2099-01-02'}],
  contract_price_periods: [{contract_ref_id: 1, date_from: '2099-01-01'}, {contract_ref_id: 9, date_from: '2099-01-03'}],
  contract_objects: [{name: 'Own', manager_user_id: 42}],
  object_requests: [
    {id: 2, object_name: 'Own', due_date: '2099-01-01'},
    {id: 3, object_name: 'Other', dept: 'Allowed', dept_due: '2099-01-02', status: 'dept'},
    {id: 4, object_name: 'Other', dept: 'Hidden', due_date: '2099-01-03'},
  ],
  crm_tasks: [{id: 5, due_date: '2099-01-01', executor_id: 42}],
};
const routes = ['j3a32zo1jzo', 'tskpage01', 'payreqpage1'];
const calendar = source('calendar.js').split('// ---------- запуск ----------')[0];
const context = {
  ctx: {
    api: {
      request: async ({url, skipNotify}) => {
        if (url === 'roles:check') return apiData({ strategy: { actions: ['view'] }, actionAlias: { list: 'view' }, resources: denied });
        if (url === 'auth:check') return apiData({id:42});
        if (url === 'desktopRoutes:listAccessible') return apiData(routes.map(schemaUid => ({schemaUid})));
        assert.equal(skipNotify, true);
        const name = url.replace(/:list$/, '');
        calls.push(name);
        return apiData(collections[name] || []);
      },
    },
  },
  cfg: () => 30,
  crmSettingsGear: () => "",
  window: {},
  localStorage: {getItem: key => key === 'NOCOBASE_TOKEN' ? 'test-token' : null},
  fetch: async url => ({ok:true, json:async () => url.includes('/meetings?') ? {meetings:meetingFixtures} : url.endsWith('/acts') ? {me:{depts:['Allowed']}} : {rows:[
    {id:6, status:4, due:'2099-01-01', needsAction:true}, {id:7, status:5, due:'2099-01-01'},
    {id:8, status:3, due:'2099-01-01', isAuthor:true},
    {id:9, status:4, due:'2099-01-01'},
  ]}}),
};
const app = vm.runInNewContext(source('_crm-calendar-view.js') + source('_crm-permissions.js') + source('_crm-object-request-visibility.js') + calendar + '\n({cLoad, cal, cVisible, cRender})', context);
(async () => {
  await app.cLoad();
  assert.equal(app.cal.mine, true);
  assert.ok(!calls.includes('rental_contracts'));
  assert.ok(!calls.includes('crm_employees'));
  assert.deepEqual(Array.from(app.cal.items, event => event.url), [
    '/admin/j3a32zo1jzo?open=req:2', '/admin/j3a32zo1jzo?open=req:3',
    '/admin/tskpage01?open=task:5', '/admin/payreqpage1?payments=6',
    '/admin/payreqpage1?payments=8', '/admin/payreqpage1?payments=9',
  ]);
  assert.equal(app.cal.items[1].date, '2099-01-02');
  assert.equal(app.cVisible().length, 5);
  const slot = {};
  app.cRender(slot);
  assert.match(slot.innerHTML, /<h2 class="cal-title">Мои события/);
  assert.match(slot.innerHTML, /aria-pressed="true"/);
  app.cal.view = 'month';
  app.cal.month = '2099-01';
  app.cal.day = '2099-01-01';
  app.cRender(slot);
  assert.match(slot.innerHTML, /<button type="button" class="cal-cell sel"/);
  assert.match(slot.innerHTML, /payreqpage1\?payments=6/);
  assert.ok(!app.cVisible().some(event => event.url.endsWith("payments=9")));
  app.cal.mine = false;
  assert.equal(app.cVisible().length, 6);
  routes.push('b5znz7yxpy3');
  await app.cLoad();
  assert.equal(app.cal.items.filter(event => event.group === 'contracts').length, 2);
  assert.ok(!app.cal.items.some(event => event.url.endsWith('active:9')));
  denied.push('rental_contracts');
  calls.length = 0;
  await app.cLoad();
  assert.ok(!calls.includes('rental_contracts'));
  assert.ok(!app.cal.avail.contracts);
  meetingFixtures = [
    {id:71, organized:1}, {id:72, organized:0, response:'pending'},
    {id:73, organized:0, response:null}, {id:74, organized:1,status:'cancelled'},
  ].map(m => ({status:'planned',day:'2099-01-03',start:'10:00',end:'11:00',title:'Fixture', ...m}));
  await app.cLoad();
  const meetingLinks = () => Array.from(app.cVisible()).filter(e => e.group === 'meetings').map(e => e.url);
  app.cal.mine = true;
  assert.deepEqual(meetingLinks(), ['/admin/meetpage01?meeting=71','/admin/meetpage01?meeting=72']);
  app.cal.mine = false;
  assert.deepEqual(meetingLinks(), ['/admin/meetpage01?meeting=71','/admin/meetpage01?meeting=72','/admin/meetpage01?meeting=73']);
})().catch(error => { console.error(error); process.exitCode = 1; });

const meetingContent = {};
const meetingButtons = ['agenda', 'month'].map(view => ({
  dataset: {view}, classList: {toggle() {}}, setAttribute() {},
}));
const meetingRoot = {
  querySelector(selector) { return selector === '[data-meeting-content]' ? meetingContent : {}; },
  querySelectorAll() { return meetingButtons; },
};
let meetingShell;
const meetingSource = source('crm-meetings.js').split("mt.addEventListener('click'")[0];
const meetingApp = vm.runInNewContext(source('_crm-calendar-view.js') + source('_crm-loading-shapes.js') + meetingSource
  + '\n({mtState, mtRender})', {
  ctx: {element: {querySelector: () => meetingRoot}, render: html => { meetingShell = html; }},
  window: {crmTaskStyles() {}},
  document: {getElementById: () => true},
});
Object.assign(meetingApp.mtState, {month: '2099-01', day: '2099-01-01', meetings: [
  {id: 77, day: '2099-01-01', title: 'План <январь>', start: '11:00', end: '12:00', status: 'planned'},
]});
meetingApp.mtRender();
assert.match(meetingShell, /class="cal-head"/);
assert.match(meetingShell, /Ближайшие/);
assert.match(meetingContent.innerHTML, /class="cal-grid"/);
assert.match(meetingContent.innerHTML, /class="cal-cell sel"/);
assert.match(meetingContent.innerHTML, /class="cal-dot"[^>]*>План &lt;январь&gt;/);
assert.match(meetingContent.innerHTML, /class="cal-day cal-month-day"/);
assert.match(meetingContent.innerHTML, /data-meeting="77"/);
meetingApp.mtState.view = 'agenda';
meetingApp.mtRender();
assert.match(meetingContent.innerHTML, /class="cal-days"/);
assert.doesNotMatch(meetingContent.innerHTML, /class="cal-grid"/);
assert.match(meetingContent.innerHTML, /class="mt-time">11:00–12:00 МСК/);
assert.match(meetingContent.innerHTML, /data-tone="planned">Запланировано/);
meetingApp.mtState.meetings[0].status = 'cancelled';
meetingApp.mtRender();
assert.match(meetingContent.innerHTML, /В ближайшие 30 дней совещаний нет/);
assert.doesNotMatch(meetingContent.innerHTML, /data-meeting="77"/);
meetingApp.mtState.view = 'month';
meetingApp.mtRender();
assert.doesNotMatch(meetingContent.innerHTML, /data-meeting="77"/);
meetingApp.mtState.tab = 'archive';
meetingApp.mtRender();
assert.match(meetingContent.innerHTML, /data-tone="cancelled">Отменено/);
assert.match(meetingContent.innerHTML, /data-meeting="77"/);
Object.assign(meetingApp.mtState, {tab: 'stats', statsDays: 0, stats: {total: 1, responses: {yes: 1}}});
meetingApp.mtRender();
assert.doesNotMatch(meetingContent.innerHTML, /Ответы участников|Приду|Под вопросом|Не приду/);
assert.match(meetingContent.innerHTML, /за всё время/);
assert.match(meetingContent.innerHTML, /Данных за период нет/);
meetingApp.mtState.loading = true;
meetingApp.mtRender();
assert.match(meetingContent.innerHTML, /role="status" data-kn-sk="chart"><span class="knsk-reader">Загрузка статистики…/);
Object.assign(meetingApp.mtState, {loading: false, error: 'Ошибка <запроса>'});
meetingApp.mtRender();
assert.match(meetingContent.innerHTML, /role="alert">Ошибка &lt;запроса&gt;/);
