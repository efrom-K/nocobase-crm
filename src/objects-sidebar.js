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

ctx.render('<div><div id="obj-status-filter"></div><details id="obj-filters"' + (window.innerWidth > 700 ? ' open' : '') + '><summary>Фильтры по объектам <span id="obj-filter-selection"></span></summary><div class="obj-filter-content"><div class="obj-filter-title">Вид объекта</div><div id="obj-kind-filter" role="group" aria-label="Вид объекта"></div><div class="obj-filter-title">Объекты</div><div id="obj-list-root">Загрузка…</div><button type="button" id="obj-add-button" style="display:none;margin:10px 0 0;padding:8px 10px;border:1px solid #c3cad8;border-radius:6px;background:#fff;color:#1c2d58;cursor:pointer;font:inherit;font-size:13px;width:100%;text-align:left;">＋ Добавить объект</button></div></details></div>');

const root = ctx.element ? ctx.element.querySelector('#obj-list-root') : document.getElementById('obj-list-root');

function esc(v) {
  return String(v == null ? '' : v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// на вкладке «Черновики» своей таблицы нет — фильтр ставится на «Активные»
function getActiveTable() { const t = window.__cmRegistryTableUid ? window.__cmRegistryTableUid(window.__activeRegistryTable) : window.__activeRegistryTable; return ['ozazmpm4o4v', 'formtbl000001', 'ipb7gfluldk'].indexOf(t) !== -1 ? t : 'ozazmpm4o4v'; }

async function applyFilter(name, refresh = true) {
  const uid = getActiveTable();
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
let initialObjectLoad = true, objectLoadSequence = 0, objectRead = null;
function load(reuse) {
  if (!root || !root.isConnected) return Promise.resolve();
  const identity = sidebarIdentity();
  // A focus event can share the same in-flight snapshot. Explicit reloads
  // (including object changes) still read after the action, not before it.
  if (reuse === true && objectRead?.identity === identity) return objectRead.promise;
  const job = { identity: identity };
  job.promise = readObjects(identity).finally(function() {
    if (objectRead === job) objectRead = null;
  });
  objectRead = job;
  return job.promise;
}
async function readObjects(identity) {
  const sequence = ++objectLoadSequence;
  try {
    // число активных договоров считается вживую по rental_contracts (поле count в contract_objects больше не используется)
    const [directory, contracts] = await Promise.all([
      crmCanRequest('contract_objects', 'list').then(function(allowed) {
        return allowed ? window.__crmObjects.list() : null;
      }),
      crmCanRequest('rental_contracts', 'list').then(function(allowed) {
        return allowed ? ctx.api.resource('rental_contracts').list({ paginate: false, fields: ['id', 'object_name'] }) : null;
      })
    ]);
    if (!root.isConnected || sequence !== objectLoadSequence || identity !== sidebarIdentity()) return;
    if (!directory && !contracts) { root.innerHTML = ''; return; }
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
    if (root) root.innerHTML = html;
    if (root) root.querySelectorAll('.obj-item').forEach(function(el) {
      el.addEventListener('click', function() { applyFilter(el.getAttribute('data-obj')); });
    });
    paintActive();
    // переход с дашборда: ?obj=<название> и/или ?status=<значение> — сразу фильтр на «Активных» (таблица может ещё не прогрузиться)
    // ?stage=<0..5>|quick — «Формирующиеся» на этапе оформления (кружки этапов на дашборде)
    const applyInitialFilters = initialObjectLoad; initialObjectLoad = false;
    const mk = location.search.match(/[?&]kind=([^&]*)/);
    const m = location.search.match(/[?&]obj=([^&]*)/);
    const ms = location.search.match(/[?&]status=([^&]*)/);
    const mg = location.search.match(/[?&]stage=([^&]*)/);
    if (applyInitialFilters && (m || ms || mg || mk)) {
      const uid = mg ? 'formtbl000001' : 'ozazmpm4o4v';
      let tries = 0;
      const t = setInterval(function() {
        if (!root.isConnected || identity !== sidebarIdentity()) { clearInterval(t); return; }
        const target = ctx.model.flowEngine.getModel(uid);
        if (!(target && target.resource) && ++tries <= 50) return;
        clearInterval(t);
        if (window.switchRegistryTable) window.switchRegistryTable(uid);
        // All groups land on their native resource before its one refresh.
        if (mk) applyKindFilter(decodeURIComponent(mk[1].replace(/\+/g, ' ')), false);
        if (ms) applyStatusFilter(decodeURIComponent(ms[1]), false);
        if (mg) applyStageFilter(decodeURIComponent(mg[1]), false);
        if (m) applyFilter(decodeURIComponent(m[1].replace(/\+/g, ' ')), false);
        const affected = mk ? OBJ_TABLES : [
          ...(ms ? ['ozazmpm4o4v'] : []), ...(mg ? ['formtbl000001'] : []), ...(m ? [uid] : [])
        ];
        refreshObjectTables(affected).catch(function() { /* native resource reports errors */ });
        try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ }
      }, 200);
    }
  } catch (e) {
    if (root.isConnected && sequence === objectLoadSequence && identity === sidebarIdentity()) {
      root.innerHTML = '<button type="button" style="color:#c23b3b;border:0;background:none;cursor:pointer;font:inherit;">Ошибка загрузки объектов · Повторить</button>';
      root.querySelector('button').addEventListener('click', load);
    }
  }
}
load();
const addObjectButton = ctx.element ? ctx.element.querySelector('#obj-add-button') : document.getElementById('obj-add-button');
window.__crmObjects.canCreate().then(function(allowed) { if (addObjectButton && addObjectButton.isConnected) addObjectButton.style.display = allowed ? '' : 'none'; });
if (addObjectButton) addObjectButton.addEventListener('click', async function() {
  addObjectButton.disabled = true;
  try { const object = await window.__crmObjects.open(''); if (object) await load(); }
  finally { addObjectButton.disabled = false; }
});
window.__crmObjectsSidebarRefresh = load;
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
