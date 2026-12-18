// @include src/_crm-loading-shapes.js
// @include src/_crm-permissions.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-objects.js

if (!document.getElementById('obj-list-style')) {
  const style = document.createElement('style');
  style.id = 'obj-list-style';
  style.textContent = `
    .obj-item { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:9px 10px; border-radius:6px; cursor:pointer; font-size:15px; font-weight:500; color:#1f2433; margin:1px 0; transition:background .12s; }
    .obj-item:hover { background:#f3f5f9; }
    .obj-item.active { background:#eef2f9; color:#1c2d58; font-weight:700; }
    .obj-name { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .obj-count { color:#5b6478; font-size:13px; font-weight:600; flex-shrink:0; }
    .obj-item.active .obj-count { color:#1c2d58; }
    #obj-filters { border:1px solid #dfe3ec; border-radius:8px; background:#fff; }
    #obj-filters summary { padding:10px 12px; color:#1c2d58; font-weight:600; cursor:pointer; overflow-wrap:anywhere; }
    #obj-filter-selection { color:#3a4256; font-size:12px; font-weight:400; }
    .obj-filter-content { padding:2px 10px 10px; }
    .obj-filter-title { margin:4px 6px 6px; color:#3a4256; font-size:12px; font-weight:600; }
    #obj-kind-filter { display:flex; flex-wrap:wrap; gap:4px; padding:0 6px 10px; }
    .obj-kind { border:1px solid #c3cad8; background:#fff; color:#3a4256; border-radius:12px; padding:2px 10px; font-size:12.5px; cursor:pointer; font-family:inherit; }
    .obj-kind.active { border-color:#1c2d58; background:#eef2f9; color:#1c2d58; font-weight:600; }
    @media (min-width:701px) {
      .obj-filter-content { padding-inline:0; }
      #obj-filters .obj-name { white-space:normal; overflow-wrap:anywhere; }
    }
    #obj-filters :focus-visible { outline:2px solid #2f4a8a; outline-offset:2px; }
    @media (max-width: 700px) {
      #obj-filters summary { min-height:42px; }
      #obj-kind-filter .obj-kind { min-height:34px; }
      #obj-list-root { display:flex; flex-direction:row; overflow-x:auto; gap:6px; padding:2px 2px 8px; -webkit-overflow-scrolling:touch; }
      #obj-list-root .obj-item { flex:0 0 auto; flex-direction:row; background:#f3f5f9; border-radius:16px; padding:6px 12px; margin:0; white-space:nowrap; }
      #obj-list-root .obj-item.active { background:#1c2d58; color:#fff; }
      #obj-list-root .obj-item.active .obj-count { color:#fff; }
      #obj-list-root .obj-name { max-width:120px; }
      #obj-list-root .obj-count { margin-left:6px; }
    }
  `;
  document.head.appendChild(style);
}

const card = ctx.element && ctx.element.closest ? ctx.element.closest('.ant-card') : null;
if (card) {
  card.style.border = 'none';
  card.style.boxShadow = 'none';
  card.style.background = 'transparent';
}

function listLoading() { return crmLoadingShape('list', 'Загрузка объектов…'); }

ctx.render('<div><div id="obj-status-filter"></div><details id="obj-filters"' + (window.innerWidth > 700 ? ' open' : '') + '><summary>Фильтры по объектам <span id="obj-filter-selection"></span></summary><div class="obj-filter-content"><div class="obj-filter-title">Вид объекта</div><div id="obj-kind-filter" role="group" aria-label="Вид объекта"></div><div class="obj-filter-title">Объекты</div><div id="obj-list-root">' + listLoading() + '</div><button type="button" id="obj-add-button" style="display:none;margin:10px 0 0;padding:8px 10px;border:1px solid #c3cad8;border-radius:6px;background:#fff;color:#1c2d58;cursor:pointer;font:inherit;font-size:13px;width:100%;text-align:left;">＋ Добавить объект</button></div></details></div>');

const root = ctx.element ? ctx.element.querySelector('#obj-list-root') : document.getElementById('obj-list-root');

function esc(v) {
  return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// на вкладке «Черновики» своей таблицы нет — фильтр ставится на «Активные»
function getActiveTable() { const t = window.__cmRegistryTableUid ? window.__cmRegistryTableUid(window.__activeRegistryTable) : window.__activeRegistryTable; return ['ozazmpm4o4v', 'formtbl000001', 'ipb7gfluldk'].indexOf(t) !== -1 ? t : 'ozazmpm4o4v'; }

async function applyFilter(name, refresh = true, uid = getActiveTable()) {
  const target = ctx.model.flowEngine.getModel(uid);
  if (!target || !target.resource) return;
  target.resource.removeFilterGroup('search');
  if (name) {
    target.resource.addFilterGroup('objFilter', {object_name: name});
  } else {
    target.resource.removeFilterGroup('objFilter');
  }
  target.resource.setPage(1);
  if (refresh) await target.resource.refresh();
  const search = document.getElementById('global-search-input');
  if (search) search.value = '';
  window.__activeObjectFilter = name || '';
  paintActive();
}

function paintFilterSelection() {
  const selection = document.getElementById('obj-filter-selection');
  if (!selection) return;
  const kind = KIND_CHIPS.find(function(k) { return k[0] && k[0] === window.__activeKindFilter; });
  const labels = [window.__activeObjectFilter, kind && kind[1]].filter(Boolean);
  selection.textContent = labels.length ? '· ' + labels.join(' · ') : '';
}

function paintActive() {
  paintFilterSelection();
  if (!root) return;
  root.querySelectorAll('.obj-item').forEach(function(el) {
    el.classList.toggle('active', el.getAttribute('data-obj') === (window.__activeObjectFilter || ''));
  });
}

const OBJ_TABLES = ['ozazmpm4o4v', 'formtbl000001', 'ipb7gfluldk'];
function sidebarIdentity() {
  try { return JSON.stringify([localStorage.getItem('NOCOBASE_TOKEN'), ctx.api.auth?.role]); }
  catch (e) { return ''; }
}
async function refreshObjectTables(uids) {
  const active = getActiveTable();
  const ordered = [...new Set([active, ...uids])].filter(uid => uids.includes(uid));
  await Promise.all(ordered.map(function(uid) {
    const target = ctx.model.flowEngine.getModel(uid);
    return target?.resource?.refresh();
  }));
}
const sidebarPath = location.pathname;
const sidebarDetails = ctx.element ? ctx.element.querySelector('#obj-filters') : document.getElementById('obj-filters');
let objectLoadSequence = 0, objectRead = null, sidebarTimer = null, sidebarStarted = false,
    initialFiltersDone = false, initialFilterRefreshPending = false, sidebarPaintedScope = null;
function sidebarLive() { return !!root?.isConnected && location.pathname === sidebarPath; }
function sidebarOpen() { return !sidebarDetails || sidebarDetails.open; }
function load(reuse) {
  if (!sidebarLive() || !sidebarOpen()) return Promise.resolve();
  clearTimeout(sidebarTimer); sidebarTimer = null;
  sidebarStarted = true;
  const identity = sidebarIdentity();
  if (sidebarPaintedScope !== null && sidebarPaintedScope !== identity) {
    root.innerHTML = listLoading();
    sidebarPaintedScope = null;
  }
  // A focus event can share the same in-flight snapshot. Explicit reloads
  // (including object changes) still read after the action, not before it.
  if (reuse === true && objectRead?.identity === identity) return objectRead.promise;
  syncAddObjectButton(identity);
  const job = { identity: identity };
  job.promise = readObjects(identity).finally(function() {
    if (objectRead === job) objectRead = null;
  });
  objectRead = job;
  return job.promise;
}
async function readObjects(identity) {
  const sequence = ++objectLoadSequence;
  const current = function() { return sidebarLive() && sidebarOpen() && sequence === objectLoadSequence && identity === sidebarIdentity(); };
  try {
    // число активных договоров считается вживую по rental_contracts (поле count в contract_objects больше не используется)
    const [directory, contracts] = await Promise.all([
      crmCanRequest('contract_objects', 'list').then(function(allowed) {
        return allowed && current() ? window.__crmObjects.list() : null;
      }),
      crmCanRequest('rental_contracts', 'list').then(function(allowed) {
        return allowed && current() ? ctx.api.resource('rental_contracts').list({ paginate: false, fields: ['id', 'object_name'] }) : null;
      })
    ]);
    if (!current()) return;
    if (!directory && !contracts) { root.innerHTML = ''; sidebarPaintedScope = identity; return; }
    const rows = contracts?.data?.data || contracts?.data || [];
    const counts = Object.create(null);
    if (Array.isArray(rows)) rows.forEach(function(r) {
      const n = (r.object_name || '').trim();
      if (n) counts[n] = (counts[n] || 0) + 1;
    });
    const names = directory ? directory.map(function(o) { return o.name; }) : Object.keys(counts);
    const list = names.map(function(name) { return { name: name, count: counts[name] || 0 }; })
      .sort(function(a, b) { return b.count - a.count || String(a.name).localeCompare(String(b.name), 'ru'); });
    const total = list.reduce(function(sum, o) { return sum + (Number(o.count) || 0); }, 0);
    let html = '<div class="obj-item" data-obj="">'
      + '<span class="obj-name">Все объекты</span><span class="obj-count">' + total + '</span></div>';
    html += list.map(function(o) {
      return '<div class="obj-item" data-obj="' + esc(o.name) + '">'
        + '<span class="obj-name">' + esc(o.name) + '</span><span class="obj-count">' + esc(o.count) + '</span></div>';
    }).join('');
    root.innerHTML = html;
    sidebarPaintedScope = identity;
    if (root) root.querySelectorAll('.obj-item').forEach(function(el) {
      el.addEventListener('click', function() { applyFilter(el.getAttribute('data-obj')); });
    });
    paintActive();
  } catch (e) {
    if (current()) {
      root.innerHTML = '<button type="button" style="color:#c23b3b;border:0;background:none;cursor:pointer;font:inherit;">Ошибка загрузки объектов · Повторить</button>';
      root.querySelector('button').addEventListener('click', load);
    }
  }
}
// Deep links do not depend on either sidebar dataset. Apply their groups
// as soon as the target model exists, before waiting for a sidebar read.
async function applySidebarDeepLink() {
  const identity = sidebarIdentity(), search = location.search;
  function param(key) {
    const m = search.match(new RegExp('[?&]' + key + '=([^&]*)'));
    if (!m) return '';
    try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { return ''; }
  }
  const kind = param('kind'), name = param('obj'), status = param('status'), stage = param('stage');
  if (!(kind || name || status || stage)) return;
  const uid = stage ? OBJ_TABLES[1] : OBJ_TABLES[0];
  const current = function() { return sidebarLive() && identity === sidebarIdentity() && search === location.search; };
  function ready() {
    // Don't race an older native response that lacks the deep-link groups.
    const resource = ctx.model.flowEngine.getModel(uid)?.resource;
    return !!resource && !resource.loading && (!stage || typeof window.switchRegistryTable === 'function');
  }
  for (let tries = 0; current() && !ready() && tries < 100; tries++) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (!current() || !ready()) return;
  if (window.switchRegistryTable) window.switchRegistryTable(uid);
  if (kind) applyKindFilter(kind, false);
  if (status) applyStatusFilter(status, false);
  if (stage) applyStageFilter(stage, false);
  if (name) applyFilter(name, false, uid);
  const affected = kind ? OBJ_TABLES : [
    ...(status ? [OBJ_TABLES[0]] : []), ...(stage ? [OBJ_TABLES[1]] : []), ...(name ? [uid] : [])
  ];
  initialFilterRefreshPending = true;
  refreshObjectTables(affected).catch(function() { /* native resource reports errors */ }).finally(function() {
    initialFilterRefreshPending = false;
  });
  try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* sandbox */ }
}
function scheduleInitialSidebar() {
  if (!initialFiltersDone || sidebarStarted || sidebarTimer !== null || !sidebarLive() || !sidebarOpen()) return;
  let checks = 0;
  function afterTable() {
    sidebarTimer = null;
    if (sidebarStarted || !sidebarLive() || !sidebarOpen()) return;
    const r = ctx.model.flowEngine.getModel(getActiveTable())?.resource;
    // The active model has data or an authoritative empty result. If it is
    // absent/denied/slow, don't hold the independent filter panel forever.
    if ((!initialFilterRefreshPending && r && !r.loading && r.getMeta?.('count') !== undefined) || ++checks >= 30) { load(true); return; }
    sidebarTimer = setTimeout(afterTable, 50);
  }
  sidebarTimer = setTimeout(afterTable, 0);
}
const addObjectButton = ctx.element ? ctx.element.querySelector('#obj-add-button') : document.getElementById('obj-add-button');
let addObjectScope = null;
function syncAddObjectButton(identity) {
  if (!addObjectButton?.isConnected || addObjectScope === identity) return;
  addObjectScope = identity;
  addObjectButton.style.display = 'none';
  window.__crmObjects.canCreate().then(function(allowed) {
    if (addObjectButton.isConnected && sidebarLive() && sidebarIdentity() === identity && addObjectScope === identity)
      addObjectButton.style.display = allowed ? '' : 'none';
  }).catch(function() { /* keep the button hidden */ });
}
if (addObjectButton) addObjectButton.addEventListener('click', async function() {
  addObjectButton.disabled = true;
  try { const object = await window.__crmObjects.open(''); if (object) await load(); }
  finally { addObjectButton.disabled = false; }
});
window.__crmObjectsSidebarRefresh = function(reuse) {
  if (reuse === true && !sidebarStarted) { scheduleInitialSidebar(); return; }
  return load(reuse);
};
let sidebarWasOpen = sidebarDetails?.open;
sidebarDetails?.addEventListener('toggle', function() {
  const opening = sidebarDetails.open && !sidebarWasOpen;
  sidebarWasOpen = sidebarDetails.open;
  if (opening) load(true);
  else if (!sidebarDetails.open && root?.isConnected && sidebarPaintedScope !== null) {
    // The next open should not show a previous role's counts while fetching.
    root.innerHTML = listLoading();
    sidebarPaintedScope = null;
  }
});
if (!window.__crmObjectsSidebarBound) {
  window.__crmObjectsSidebarBound = true;
  window.addEventListener('crm-objects-changed', function() { window.__crmObjectsSidebarRefresh?.(); });
  window.addEventListener('focus', function() { window.__crmObjectsSidebarRefresh?.(true); });
}

// вид объекта: фильтр сразу на все три таблицы реестра (переключение вкладок его не сбрасывает); ?kind=<значение> с дашборда
const KIND_CHIPS = [['', 'Все виды'], ['Помещение', 'Помещения'], ['Земельный участок', 'Земельные участки'], ['Машино-место', 'Машино-места'], ['none', 'Вид не указан']];
function paintKinds() {
  const box = document.getElementById('obj-kind-filter');
  if (!box) return;
  const cur = window.__activeKindFilter || '';
  paintFilterSelection();
  box.innerHTML = KIND_CHIPS.map(function(k) { return '<button class="obj-kind' + (k[0] === cur ? ' active' : '') + '" data-kind="' + esc(k[0]) + '">' + esc(k[1]) + '</button>'; }).join('');
  box.querySelectorAll('[data-kind]').forEach(function(b) { b.addEventListener('click', function() { applyKindFilter(b.getAttribute('data-kind'), true); }); });
}
async function applyKindFilter(v, refresh) {
  window.__activeKindFilter = v || '';
  paintKinds();
  const f = !v ? null : v === 'none' ? { object_kind: { $empty: true } } : { object_kind: v };
  for (const uid of ['ozazmpm4o4v', 'formtbl000001', 'ipb7gfluldk']) {
    const target = ctx.model.flowEngine.getModel(uid);
    if (!target || !target.resource) continue;
    if (f) target.resource.addFilterGroup('kindFilter', f); else target.resource.removeFilterGroup('kindFilter');
    target.resource.setPage(1);
  }
  if (refresh) await refreshObjectTables(OBJ_TABLES);
}
paintKinds();

function doReset() {
  const affected = window.__activeKindFilter ? OBJ_TABLES : [getActiveTable()];
  if (window.__activeKindFilter) applyKindFilter('', false);
  applyFilter('', false);
  refreshObjectTables(affected).catch(function() { /* native resource reports errors */ });
}
if (!window.__registryMenuResetBound) {
  window.__registryMenuResetBound = true;
  document.addEventListener('click', (e) => {
    const el = e.target.closest ? e.target.closest('.ant-menu-item, [role="menuitem"], a, button') : null;
    if (el && el.textContent && el.textContent.trim() === 'Реестр договоров') {
      doReset();
    }
  }, true);
  let lastPath = location.pathname;
  setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      if (lastPath === '/admin/b5znz7yxpy3' || lastPath === '/admin') {
        doReset();
      }
    }
  }, 300);
}

// фильтр по статусу (переход с дашборда «Требуют внимания»): метка над списком объектов, ✕ снимает
const STATUS_LABELS = { '1_problem': 'Проблема', '2_terminating': 'На расторжении', '2_changes': 'Изменения', '2_docs': 'Не хватает документов', '2_attention': 'Требует внимания', '3_ok': 'В порядке', 'none': 'Статус не задан', 'attention': 'Все, кроме «В порядке»' };
function applyStatusFilter(v, refresh) {
  const f = !v ? null : v === 'none' ? { contract_status: { $empty: true } }
    : v === 'attention' ? { contract_status: { $in: ['1_problem', '2_terminating', '2_changes', '2_docs', '2_attention'] } } : { contract_status: v };
  return applyExtraFilter('ozazmpm4o4v', f, 'Статус', STATUS_LABELS[v] || v, refresh);
}
const STAGE_LABELS = ['1. Заявка на аренду', '2. Размещение объявления', '3. Согласование условий', '4. Подписание договора', '5. Оплата счетов', '6. Финал (акт и скан)'];
function applyStageFilter(v, refresh) {
  const n = Number(v);
  const f = v === 'quick' ? { is_quick: { $isTruly: true } }
    : n === 0 ? { is_quick: { $isFalsy: true }, $or: [{ current_stage: 0 }, { current_stage: { $empty: true } }] }
    : { is_quick: { $isFalsy: true }, current_stage: n };
  return applyExtraFilter('formtbl000001', f, 'Этап', v === 'quick' ? 'срочные (одной формой)' : (STAGE_LABELS[n] || v), refresh);
}
// дополнительный фильтр (с дашборда) на одну таблицу: метка над списком объектов, ✕ снимает
async function applyExtraFilter(uid, filter, what, label, refresh) {
  const target = ctx.model.flowEngine.getModel(uid);
  const box = document.getElementById('obj-status-filter');
  if (!target || !target.resource) return;
  if (!filter) target.resource.removeFilterGroup('statusFilter');
  else target.resource.addFilterGroup('statusFilter', filter);
  if (box) {
    box.innerHTML = filter ? '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin:0 0 10px;padding:6px 10px;border:1px solid #dde5f3;background:#eef2f9;border-radius:6px;font-size:13px;color:#121d3a;">'
      + '<span>' + esc(what) + ': <b>' + esc(label) + '</b></span><a href="#" id="obj-status-clear" title="Снять фильтр" style="color:#121d3a;text-decoration:none;font-size:15px;">✕</a></div>' : '';
    const x = document.getElementById('obj-status-clear');
    if (x) x.addEventListener('click', function(e) { e.preventDefault(); applyExtraFilter(uid, null, '', '', true); });
  }
  target.resource.setPage(1);
  if (refresh) await target.resource.refresh();
}

applySidebarDeepLink().catch(function() { /* native resource reports errors */ }).finally(function() {
  initialFiltersDone = true;
  scheduleInitialSidebar();
});
