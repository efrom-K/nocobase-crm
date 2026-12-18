// @include src/_crm-permissions.js
// @include src/_crm-loading-shapes.js
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
// @include src/_crm-screen-runtime.js
// The NocoBase embedded block lives longer than a React tab unless cleaned up.
function registryIdentity() {
  if (/\/signin|\/signup/.test(location.pathname)) return '';
  try {
    const token = localStorage.getItem('NOCOBASE_TOKEN');
    return token ? JSON.stringify([token, ctx.api.auth?.role || '']) : '';
  } catch (e) { return ''; }
}
window.__cmEngine = ctx.model.flowEngine;

// вкладки реестра спрятаны через style.display (applyVisibility) — сразу видно, какая таблица сейчас на экране.
// Enrichment and remote refresh belong only to the active native table.
function cmVisibleUid() {
  const uid = window.__cmRegistryTableUid(window.__activeRegistryTable || TABLES[0]);
  return TABLES.indexOf(uid) !== -1 ? uid : null;
}

ctx.render('<div class="cm-reg-navigation"><div id="registry-local-tabs" role="group" aria-label="Разделы реестра"><div class="registry-local-tab ant-tabs-tab ant-tabs-tab-active" data-table="ozazmpm4o4v" role="button" tabindex="0"><div class="ant-tabs-tab-btn">Активные<span class="cm-tab-badge" aria-hidden="true"></span></div></div><div class="registry-local-tab ant-tabs-tab" data-table="formtbl000001" role="button" tabindex="0"><div class="ant-tabs-tab-btn">Формирующиеся<span class="cm-tab-badge" aria-hidden="true"></span></div></div><div class="registry-local-tab ant-tabs-tab" data-table="cm-closing-tab" role="button" tabindex="0"><div class="ant-tabs-tab-btn">Завершение документов<span class="cm-closing-count" title="Количество загружается">…</span></div></div><div class="registry-local-tab ant-tabs-tab" data-table="ipb7gfluldk" role="button" tabindex="0"><div class="ant-tabs-tab-btn">Архив<span class="cm-tab-badge" aria-hidden="true"></span></div></div><div class="registry-local-tab ant-tabs-tab" data-table="cm-drafts-tab" role="button" tabindex="0"><div class="ant-tabs-tab-btn">Черновики</div></div></div><div class="cm-reg-tools" role="group" aria-label="Настройки таблицы"><button id="cm-extra-btn" type="button" title="Поднять наверх договоры с нестандартной ценой (есть дополнительные расчёты аренды)">Доп. расчёты сверху</button><button id="cm-cols-btn" type="button">Столбцы</button></div></div>');

const TABLES = ["ozazmpm4o4v", "formtbl000001", "ipb7gfluldk"];
const CLOSING_TAB = 'cm-closing-tab';
window.__cmRegistryTableUid = function(uid) { return uid === CLOSING_TAB ? 'ipb7gfluldk' : uid; };
let closureFilterState = null;
function applyClosureFilter(uid, reconcilePageSize) {
  const model = colTable('ipb7gfluldk');
  if (!model || !model.resource) return false;
  const state = uid === CLOSING_TAB ? 'pending' : 'archived';
  const changed = closureFilterState !== state;
  if (changed) {
    model.resource.addFilterGroup('closure', { closure_state: state });
    model.resource.removeFilterGroup('search');
    model.resource.setPage(1);
    closureFilterState = state;
  }
  const resized = reconcilePageSize && psPrepare('ipb7gfluldk', changed);
  if (changed || resized) model.resource.refresh();
  return true;
}
const DRAFTS_TAB = "cm-drafts-tab"; // не нативная NocoBase-таблица — личный список черновиков, рисуется contract-modals.js

function paintActive(uid) {
  document.querySelectorAll('.registry-local-tab').forEach(function(t) {
    const isActive = t.getAttribute('data-table') === uid;
    t.classList.toggle('ant-tabs-tab-active', isActive);
    t.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  });
}

function applyVisibility(uid, reconcilePageSize) {
  const target = window.__cmRegistryTableUid(uid);
  const completed = target === TABLES[2];
  let allFound = !completed || applyClosureFilter(uid, reconcilePageSize);
  if (reconcilePageSize && !completed && TABLES.includes(target) && psPrepare(target)) psRefresh(target);
  TABLES.forEach(function(t) {
    const el = document.querySelector('[data-uid="' + t + '"]');
    const card = el ? el.closest('.ant-card') : null;
    if (card) {
      card.style.display = (uid === DRAFTS_TAB) ? 'none' : ((t === window.__cmRegistryTableUid(uid)) ? '' : 'none');
    } else {
      allFound = false;
    }
  });
  if (window.__cmShowDraftsPanel) window.__cmShowDraftsPanel(uid === DRAFTS_TAB);
  return allFound;
}

function switchRegistryTable(uid) {
  window.__activeRegistryTable = uid;
  const ready = applyVisibility(uid, true);
  paintActive(uid);
  connectRegistryModels(50, ready);
  refreshRegistryDecorations();
  const search = document.getElementById('global-search-input');
  if (search) search.value = '';
  const colsPanel = document.getElementById('cm-cols-panel');
  if (colsPanel && colsPanel.style.display === 'block' && typeof renderColsPanel === 'function') renderColsPanel();
}
window.switchRegistryTable = switchRegistryTable;

document.querySelectorAll('.registry-local-tab').forEach(function(tab) {
  tab.addEventListener('click', function() {
    switchRegistryTable(tab.getAttribute('data-table'));
  });
  tab.setAttribute('aria-pressed', tab.classList.contains('ant-tabs-tab-active') ? 'true' : 'false');
  tab.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); switchRegistryTable(tab.getAttribute('data-table')); }
  });
});

if (location.hash === '#drafts') {
  window.__activeRegistryTable = DRAFTS_TAB;
} else if (!window.__activeRegistryTable) {
  window.__activeRegistryTable = "ozazmpm4o4v";
}
paintActive(window.__activeRegistryTable); // при первой загрузке страницы подсветку иначе никто не проставляет — она только по клику
// If a native model arrives late, the native resource activation below reconciles it.
applyVisibility(window.__activeRegistryTable);

// ---------- личная настройка столбцов таблиц ----------
// У каждого пользователя свой набор и порядок столбцов; хранится в user_table_settings (и дублируется в localStorage).
const COL_DEFAULT_HIDDEN = ['termination_date', 'rent_amount', 'deposit_amount', 'inn'];
const colDefaults = {};   // uid -> { order: [...], hidden: [...] } (как настроено администратором)
const colCfg = {};        // uid -> текущая конфигурация пользователя { order, hidden }
const colRowIds = {};     // uid -> id строки в user_table_settings
let colUserId = null, colRemote = true;
let colSync = true;
let colSaveTimers = {};

function colAuthHeaders() {
  let t = null;
  try { t = localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { /* ignore */ }
  const headers = { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
  const role = ctx.api.auth?.role;
  if (role) headers['X-Role'] = role;
  return headers;
}
function colTable(uid) {
  const e = window.__cmEngine;
  return e && e.getModel ? e.getModel(window.__cmRegistryTableUid(uid)) : null;
}
function colModels(uid) {
  const t = colTable(uid);
  const cols = t && t.subModels && t.subModels.columns ? t.subModels.columns : [];
  return cols.filter(function(c) { return c && c.props && c.props.dataIndex; });
}
function colName(c) { return c.props.dataIndex; }

function captureColDefaults(uid) {
  if (colDefaults[uid]) return;
  const cols = colModels(uid).slice().sort(function(a, b) { return (a.sortIndex || 0) - (b.sortIndex || 0); });
  colDefaults[uid] = {
    order: cols.map(colName),
    hidden: cols.map(colName).filter(function(n) { return COL_DEFAULT_HIDDEN.indexOf(n) !== -1; })
  };
}
function effectiveCfg(uid) {
  return colCfg[uid] || colDefaults[uid] || { order: [], hidden: [] };
}
// применяет конфигурацию к столбцам таблицы (только в браузере, в настройки страницы ничего не пишется)
function applyColCfg(uid, cfg) {
  const cols = colModels(uid);
  if (!cols.length) return false;
  const def = colDefaults[uid] || { order: [] };
  const order = (cfg.order || []).filter(function(n) { return cols.some(function(c) { return colName(c) === n; }); });
  // столбцы, которых нет в сохранённом порядке пользователя (добавлены позже), встают после ближайшего предшествующего
  // им столбца по умолчанию, а не уезжают в конец таблицы
  (def.order || []).forEach(function(n, i) {
    if (order.indexOf(n) !== -1 || !cols.some(function(c) { return colName(c) === n; })) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) { const k = order.indexOf(def.order[j]); if (k !== -1) { at = k + 1; break; } }
    order.splice(at, 0, n);
  });
  const known = {};
  order.forEach(function(n, i) { known[n] = i; });
  const hidden = {};
  (cfg.hidden || []).forEach(function(n) { hidden[n] = true; });
  cols.forEach(function(c) {
    const n = colName(c);
    const idx = known.hasOwnProperty(n) ? known[n] : (order.length + Math.max(def.order.indexOf(n), 0));
    c.sortIndex = idx;
  });
  cols.forEach(function(c) { c.setHidden(!!hidden[colName(c)]); });
  cols.forEach(function(c) { if (c.rerender) c.rerender(); });
  const t = colTable(uid);
  if (t && t.rerender) t.rerender();
  return true;
}
function colLsKey(uid) { return 'cm-cols-' + colUserId + '-' + uid; }
function rememberCfg(uid, cfg) {
  colCfg[uid] = { order: (cfg.order || []).slice(), hidden: (cfg.hidden || []).slice() };
  try { localStorage.setItem(colLsKey(uid), JSON.stringify(colCfg[uid])); } catch (e) { /* ignore */ }
}
async function tableSettings(action, params, values) {
  if (action !== 'list' && !(await crmCanRequest('user_table_settings', action))) return null;
  return ctx.api.request({
    url: 'user_table_settings:' + action,
    method: action === 'list' ? 'GET' : 'POST',
    params: params,
    data: values,
    skipNotify: true
  });
}
function saveColCfgRemote(uid) {
  clearTimeout(colSaveTimers[uid]);
  const identity = registryIdentity(), owner = colUserId;
  colSaveTimers[uid] = setTimeout(async function() {
    if (colUserId === null || colUserId !== owner || !colRemote || registryIdentity() !== identity || !registryRoot?.isConnected) return;
    try {
      const values = { user_id: colUserId, table_uid: uid, config: colCfg[uid] };
      if (colRowIds[uid]) {
        await tableSettings('update', { filterByTk: colRowIds[uid] }, values);
      } else {
        const res = await tableSettings('create', {}, values);
        const rec = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : null;
        if (rec && rec.id) colRowIds[uid] = rec.id;
      }
    } catch (e) { /* нет прав или сеть: настройка остаётся в этом браузере (localStorage) */ }
  }, 500);
}
function setColCfg(uid, cfg, persist) {
  rememberCfg(uid, cfg);
  applyColCfg(uid, colCfg[uid]);
  if (persist) saveColCfgRemote(uid);
}

// ---------- сколько договоров на странице: личная настройка, общая для трёх вкладок ----------
// Выбрал 50/100 в пагинации — запоминается (user_table_settings, table_uid PS_UID — идёт за человеком на любой ПК; копия в localStorage)
// и применяется к «Активным», «Формирующимся» и «Архиву» сразу и при следующих заходах.
const PS_UID = 'registry:pageSize';
let psRowId = null, psCur = 0;
function psLsKey() { return 'cm-pagesize-' + colUserId; }
function psRes(uid) { const m = colTable(uid); return m && m.resource && m.resource.setPageSize ? m.resource : null; }
// A preference records one desired size; only the active initialized model
// receives a follow-up refresh. Hidden models apply it on activation.
let psApplied = new WeakMap();
const psBindings = new Map();
function psPrepare(uid, force) {
  const resource = psRes(uid);
  if (!resource || !psCur || psApplied.get(resource) === psCur) return false;
  if (!force && (resource.loading || (resource.getMeta && resource.getMeta('count') === undefined))) return false;
  psApplied.set(resource, psCur);
  if (Number(resource.getPageSize()) === psCur) return false;
  resource.__psSilent = true;
  try { resource.setPageSize(psCur); } finally { resource.__psSilent = false; }
  resource.setPage(1);
  return true;
}
function psRefresh(uid) {
  const resource = psRes(uid);
  try {
    const refresh = resource?.refresh();
    refresh?.catch?.(function() { psApplied.delete(resource); });
  } catch (e) { if (resource) psApplied.delete(resource); }
}
function psApply(n, except) {
  n = Number(n);
  if (!Number.isSafeInteger(n) || n < 1) return;
  psCur = n;
  const uid = cmVisibleUid();
  if (uid && uid !== except && registryRuntime.current() && psPrepare(uid)) psRefresh(uid);
}
async function psSave(n) {
  const identity = registryIdentity(), user = colUserId;
  if (user === null) return;
  const live = function() { return registryIdentity() === identity && colUserId === user && registryRoot?.isConnected; };
  try { localStorage.setItem(psLsKey(), String(n)); } catch (e) { /* ignore */ }
  if (colUserId === null || !colRemote) return;
  const values = { user_id: colUserId, table_uid: PS_UID, config: { pageSize: n } };
  const one = function(res) { const d = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : null; return Array.isArray(d) ? d[0] : d; };
  try {
    if (!psRowId) { const ex = one(await tableSettings('list', { filter: { user_id: colUserId, table_uid: PS_UID }, pageSize: 1 })); if (live() && ex && ex.id) psRowId = ex.id; }   // запись уже есть — обновляем, иначе сервер ругается «уже существует»
    if (!live()) return;
    if (psRowId) await tableSettings('update', { filterByTk: psRowId }, values);
    else { const rec = one(await tableSettings('create', {}, values)); if (live() && rec && rec.id) psRowId = rec.id; }
  } catch (e) { /* нет прав или сеть: остаётся в этом браузере */ }
}
// Observe the actual native page-size choice, not arbitrary asynchronous
// setPageSize calls caused by the model receiving metadata.
let psIntent = null;
function psObservePick(e) {
  const option = e.target.closest?.('.ant-select-item-option');
  const match = option && (option.textContent || '').match(/(\d+)\s*\/\s*стр/);
  if (match) psIntent = { size: Number(match[1]), at: Date.now() };
}
function psWrap() {
  TABLES.forEach(function(uid) {
    const resource = psRes(uid);
    if (!resource || psBindings.has(resource)) return;
    const original = resource.setPageSize;
    const wrapped = function(n) {
      const out = original.apply(resource, arguments);
      const size = Number(n);
      const picked = !resource.__psSilent && registryRuntime.current() && cmVisibleUid() === uid
        && psIntent && size === psIntent.size && Date.now() - psIntent.at < 3000;
      if (picked) {
        psIntent = null;
        psApplied.set(resource, size);
        if (psCur !== size) { psSave(size); psApply(size, uid); }
      }
      return out;
    };
    psBindings.set(resource, { original: original, wrapped: wrapped });
    resource.setPageSize = wrapped;
  });
}
async function initColumnSettings() {
  const scope = registryIdentity();
  const live = function() { return registryRoot?.isConnected && location.pathname === registryEntryPath && registryIdentity() === scope; };
  // ждём, пока модели таблиц и столбцы появятся
  let tries = 0;
  await new Promise(function(resolve) {
    const timer = setInterval(function() {
      tries++;
      const ready = TABLES.every(function(u) { return colModels(u).length > 0; });
      if (!live() || ready || tries > 300) { clearInterval(timer); resolve(); }
    }, 50);
  });
  if (!live()) return;
  TABLES.forEach(function(u) { captureColDefaults(u); });
  // настройка администратора: запасные столбцы скрыты сразу, до загрузки личных настроек
  TABLES.forEach(function(u) { applyColCfg(u, colDefaults[u]); });
  try {
    const r = await fetch('/api/auth:check', { headers: colAuthHeaders() });
    const j = await r.json();
    if (!live()) return;
    colUserId = j && j.data ? j.data.id : null;
    colRemote = await crmCanRequest('user_table_settings', 'list');
  } catch (e) { colUserId = null; }
  if (!live() || colUserId === null) return;
  try { colSync = localStorage.getItem('cm-cols-sync-' + colUserId) !== '0'; } catch (e) { /* ignore */ }
  // быстрый путь: копия из localStorage
  TABLES.forEach(function(u) {
    try {
      const raw = localStorage.getItem(colLsKey(u));
      if (raw) { colCfg[u] = JSON.parse(raw); applyColCfg(u, colCfg[u]); }
    } catch (e) { /* ignore */ }
  });
  psWrap();
  try { const ls = Number(localStorage.getItem(psLsKey())); if (ls) psApply(ls); } catch (e) { /* ignore */ }
  if (!colRemote) return;
  // основной источник: личные настройки из БД
  try {
    const res = await tableSettings('list', { filter: { user_id: colUserId }, pageSize: 20 });
    if (!live()) return;
    const rows = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
    (Array.isArray(rows) ? rows : []).forEach(function(row) {
      if (row.table_uid === PS_UID && row.config && row.config.pageSize) { psRowId = row.id; psApply(row.config.pageSize); return; }
      if (TABLES.indexOf(row.table_uid) === -1 || !row.config) return;
      colRowIds[row.table_uid] = row.id;
      const previous = JSON.stringify(effectiveCfg(row.table_uid));
      rememberCfg(row.table_uid, row.config);
      if (JSON.stringify(colCfg[row.table_uid]) !== previous) applyColCfg(row.table_uid, colCfg[row.table_uid]);
    });
  } catch (e) { /* остаёмся на localStorage/умолчаниях */ }
}

// ----- панель «Столбцы» -----
if (!document.getElementById('cm-cols-style')) {
  const st = document.createElement('style');
  st.id = 'cm-cols-style';
  st.textContent = `
    #cm-cols-btn { border: 1px solid #c3cad8; background: #fff; color: #1f2433; border-radius: 6px; padding: 4px 12px; font-size: 13px; cursor: pointer; }
    #cm-cols-btn:hover { border-color: #1c2d58; color: #1c2d58; }
    #cm-cols-panel { position: fixed; z-index: 1100; width: 340px; max-height: 70vh; overflow: auto; background: #fff; border-radius: 8px; box-shadow: 0 6px 20px rgba(0,0,0,0.18); padding: 14px 16px; display: none; }
    #cm-cols-panel .cm-cols-title { font-weight: 700; font-size: 14px; margin-bottom: 2px; }
    #cm-cols-panel .cm-cols-hint { color: #5b6478; font-size: 12px; margin-bottom: 10px; }
    #cm-cols-panel .cm-cols-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid #f3f5f9; font-size: 13px; }
    #cm-cols-panel .cm-cols-row label { flex: 1; cursor: pointer; display: flex; align-items: center; gap: 8px; }
    #cm-cols-panel .cm-cols-move { border: 1px solid #dfe3ec; background: #fff; border-radius: 4px; width: 24px; height: 24px; cursor: pointer; color: #3a4256; line-height: 1; }
    #cm-cols-panel .cm-cols-move:hover:not(:disabled) { border-color: #1c2d58; color: #1c2d58; }
    #cm-cols-panel .cm-cols-move:disabled { opacity: 0.3; cursor: default; }
    #cm-cols-panel .cm-cols-foot { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
    #cm-cols-panel .cm-cols-btns { display: flex; align-items: center; justify-content: flex-end; gap: 12px; }
    #cm-cols-panel .cm-cols-sync { font-size: 12px; color: #3a4256; display: flex; align-items: center; gap: 6px; cursor: pointer; }
    #cm-cols-panel button.cm-cols-act { border: 1px solid #c3cad8; background: #fff; border-radius: 6px; padding: 5px 16px; font-size: 13px; cursor: pointer; white-space: nowrap; }
    #cm-cols-panel button.cm-cols-act.primary { background: #1c2d58; border-color: #1c2d58; color: #fff; }
  `;
  document.head.appendChild(st);
}
function colTitleOf(c) { return c.props.title || colName(c); }
function currentOrderNames(uid) {
  const cols = colModels(uid).slice().sort(function(a, b) { return (a.sortIndex || 0) - (b.sortIndex || 0); });
  return cols.map(colName);
}
function tableTitle(uid) {
  const tab = document.querySelector('.registry-local-tab[data-table="' + uid + '"]');
  return tab ? tab.innerText.trim() : '';
}
function renderColsPanel() {
  const panel = document.getElementById('cm-cols-panel');
  if (!panel) return;
  const uid = window.__cmRegistryTableUid(window.__activeRegistryTable || TABLES[0]);
  const names = currentOrderNames(uid);
  const cfg = effectiveCfg(uid);
  const hidden = {};
  (cfg.hidden || []).forEach(function(n) { hidden[n] = true; });
  const models = {};
  colModels(uid).forEach(function(c) { models[colName(c)] = c; });
  const visibleCount = names.filter(function(n) { return !hidden[n]; }).length;
  panel.innerHTML = '<div class="cm-cols-title">Столбцы таблицы «' + tableTitle(uid) + '»</div>'
    + '<div class="cm-cols-hint">Отметьте нужные и расставьте порядок стрелками. Настройка личная, у других пользователей своя.</div>'
    + names.map(function(n, i) {
        const onlyOne = !hidden[n] && visibleCount <= 1;
        return '<div class="cm-cols-row"><label><input type="checkbox" data-col="' + n + '"' + (hidden[n] ? '' : ' checked') + (onlyOne ? ' disabled' : '') + '> ' + colTitleOf(models[n]) + '</label>'
          + '<button class="cm-cols-move" data-move="up" data-col="' + n + '"' + (i === 0 ? ' disabled' : '') + ' title="Выше">↑</button>'
          + '<button class="cm-cols-move" data-move="down" data-col="' + n + '"' + (i === names.length - 1 ? ' disabled' : '') + ' title="Ниже">↓</button></div>';
      }).join('')
    + '<div class="cm-cols-foot"><label class="cm-cols-sync"><input type="checkbox" id="cm-cols-sync"' + (colSync ? ' checked' : '') + '> Одинаково для всех вкладок</label>'
    + '<div class="cm-cols-btns"><button class="cm-cols-act" id="cm-cols-reset">Сбросить</button><button class="cm-cols-act primary" id="cm-cols-done">Готово</button></div></div>';

  function commit(newCfg) {
    const targets = colSync ? TABLES : [uid];
    targets.forEach(function(u) {
      // порядок и скрытые столбцы переносятся на другие вкладки по именам полей
      setColCfg(u, { order: newCfg.order.slice(), hidden: newCfg.hidden.slice() }, true);
    });
    renderColsPanel();
  }
  panel.querySelectorAll('input[data-col]').forEach(function(cb) {
    cb.addEventListener('change', function() {
      const n = cb.getAttribute('data-col');
      const h = (effectiveCfg(uid).hidden || []).filter(function(x) { return x !== n; });
      if (!cb.checked) h.push(n);
      commit({ order: currentOrderNames(uid), hidden: h });
    });
  });
  panel.querySelectorAll('button[data-move]').forEach(function(btn) {
    btn.addEventListener('click', function() {
      const n = btn.getAttribute('data-col');
      const order = currentOrderNames(uid);
      const i = order.indexOf(n);
      const j = btn.getAttribute('data-move') === 'up' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= order.length) return;
      const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
      commit({ order: order, hidden: (effectiveCfg(uid).hidden || []).slice() });
    });
  });
  panel.querySelector('#cm-cols-sync').addEventListener('change', function(e) {
    colSync = e.target.checked;
    try { localStorage.setItem('cm-cols-sync-' + colUserId, colSync ? '1' : '0'); } catch (err) { /* ignore */ }
    if (colSync) commit({ order: currentOrderNames(uid), hidden: (effectiveCfg(uid).hidden || []).slice() });
  });
  panel.querySelector('#cm-cols-reset').addEventListener('click', function() {
    (colSync ? TABLES : [uid]).forEach(function(u) {
      const d = colDefaults[u];
      setColCfg(u, { order: d.order.slice(), hidden: d.hidden.slice() }, true);
    });
    renderColsPanel();
  });
  panel.querySelector('#cm-cols-done').addEventListener('click', closeColsPanel);
}
function openColsPanel() {
  let panel = document.getElementById('cm-cols-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'cm-cols-panel';
    document.body.appendChild(panel);
  }
  const btn = document.getElementById('cm-cols-btn');
  const r = btn.getBoundingClientRect();
  panel.style.top = (r.bottom + 6) + 'px';
  panel.style.left = Math.max(8, Math.min(r.right - 340, window.innerWidth - 348)) + 'px';
  panel.style.display = 'block';
  renderColsPanel();
}
function closeColsPanel() {
  const panel = document.getElementById('cm-cols-panel');
  if (panel) panel.style.display = 'none';
}
(function bindColsButton() {
  const btn = document.getElementById('cm-cols-btn');
  if (!btn || btn.__cmBound) return;
  btn.__cmBound = true;
  btn.addEventListener('click', function(e) {
    e.stopPropagation();
    const panel = document.getElementById('cm-cols-panel');
    if (panel && panel.style.display === 'block') closeColsPanel(); else openColsPanel();
  });
})();
if (!window.__cmColsDocBound) {
  window.__cmColsDocBound = true;
  document.addEventListener('click', function(e) {
    const panel = document.getElementById('cm-cols-panel');
    if (!panel || panel.style.display !== 'block') return;
    // путь события считается в момент клика: кнопка внутри панели могла быть уже перерисована и оторвана от DOM
    const path = e.composedPath ? e.composedPath() : [];
    if (path.indexOf(panel) !== -1 || panel.contains(e.target) || (e.target.closest && e.target.closest('#cm-cols-btn'))) return;
    closeColsPanel();
  });
  document.addEventListener('keydown', function(e) { if (e.key === 'Escape') closeColsPanel(); });
}

// ---------- подсветка договоров, по которым есть непрочитанные уведомления ----------
// Ссылка в сообщении вида ...?open=<active|forming|completed>:<id> показывает, к какому договору оно относится;
// строка договора в таблице подсвечивается, на вкладке видно число таких договоров. Пока сообщение не прочитано в колокольчике.
const NOTIF_TABLE_BY_SOURCE = { active: 'ozazmpm4o4v', forming: 'formtbl000001', completed: 'ipb7gfluldk' };
window.__cmNotifRows = window.__cmNotifRows || {};
if (!document.getElementById('cm-notif-style')) {
  const nst = document.createElement('style');
  nst.id = 'cm-notif-style';
  nst.textContent = `
    .ant-table-tbody > tr.cm-notif-row > td { background: #f6eedb !important; }
    .main-registry-clickable-rows .ant-table-tbody > tr.cm-notif-row:hover > td { background: #f1e4c7 !important; }
    .ant-table-tbody > tr.cm-notif-row > td:first-child { box-shadow: inset 3px 0 #8a5a00; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody .ant-tag { border-radius: 6px; padding: 3px 12px; margin: 0; font-size: 12px; line-height: 18px; font-weight: 500; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody .ant-tag-green { background: #e5f1ea; border-color: #b9d9c5; color: #2f7d4f; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody .ant-tag-gold { background: #f6eedb; border-color: #e8d3a6; color: #8a5a00; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody .ant-tag-red { background: #f9e6e6; border-color: #e7b9b9; color: #c23b3b; }
    .cm-tab-badge, .cm-closing-count { display:inline-block; box-sizing:border-box; width:4ch; flex:none; margin-left:6px; font-size:11px; line-height:18px; font-weight:600; text-align:center; font-variant-numeric:tabular-nums; white-space:nowrap; vertical-align:1px; }
    .cm-tab-badge { border-radius:9px; background:#c23b3b; color:#fff; }
    .cm-tab-badge:empty { visibility:hidden; }
    .cm-closing-count { color:inherit; }

  `;
  document.head.appendChild(nst);
}
// вид таблиц реестра — как в статистике и на дашбордах (уведомления .cm-notif-row важнее: у них свой фон)
if (!document.getElementById('cm-reg-look-style')) {
  const lst = document.createElement('style');
  lst.id = 'cm-reg-look-style';
  lst.textContent = `
    .cm-table-loading-host { position:relative; }
    .cm-table-loading-shape { position:absolute; z-index:1; top:42px; inset-inline:12px; pointer-events:none; max-height:160px; overflow:hidden; }
    .cm-reg-navigation { display:flex; flex-direction:column; gap:8px; }
    #registry-local-tabs { display:flex; flex-wrap:wrap; gap:4px 6px; align-items:center; width:100%; padding:5px 6px; background:#f3f5f9; border:1px solid #dfe3ec; border-radius:8px; }
    #registry-local-tabs .registry-local-tab { display:inline-flex; align-items:center; cursor:pointer; margin:0; padding:6px 10px; border-radius:6px; color:#3a4256; white-space:nowrap; }
    #registry-local-tabs .registry-local-tab:hover { background:#eef2f9; color:#1c2d58; }
    #registry-local-tabs .registry-local-tab.ant-tabs-tab-active { background:#dde5f3; color:#1c2d58; font-weight:600; }
    #registry-local-tabs .registry-local-tab.ant-tabs-tab-active .ant-tabs-tab-btn { color:inherit; text-shadow:none; }
    .cm-reg-tools { display:flex; flex-wrap:wrap; gap:8px; justify-content:flex-end; }
    .cm-reg-tools button { min-height:34px; }
    .cm-reg-navigation :focus-visible { outline:2px solid #2f4a8a; outline-offset:2px; }
    @media (max-width:700px) {
      .cm-reg-tools { justify-content:flex-start; }
      .cm-reg-tools button, #registry-local-tabs .registry-local-tab { min-height:40px; }
      #registry-local-tabs .registry-local-tab { white-space:normal; overflow-wrap:anywhere; }
    }
    [data-uid="ozazmpm4o4v"] .ant-table-thead > tr > th, [data-uid="formtbl000001"] .ant-table-thead > tr > th, [data-uid="ipb7gfluldk"] .ant-table-thead > tr > th { background:#e9edf5 !important; color:#1f2433 !important; font-weight:600 !important; font-size:12.5px; border-bottom:1px solid #c3cad8 !important; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody > tr.ant-table-row > td, [data-uid="formtbl000001"] .ant-table-tbody > tr.ant-table-row > td, [data-uid="ipb7gfluldk"] .ant-table-tbody > tr.ant-table-row > td { color:#1f2433; font-size:13.5px; border-bottom-color:#dfe3ec !important; }
    [data-uid="ozazmpm4o4v"] .ant-table-tbody > tr.ant-table-row:nth-child(odd):not(.cm-notif-row) > td, [data-uid="formtbl000001"] .ant-table-tbody > tr.ant-table-row:nth-child(odd):not(.cm-notif-row) > td, [data-uid="ipb7gfluldk"] .ant-table-tbody > tr.ant-table-row:nth-child(odd):not(.cm-notif-row) > td { background:#f8f9fc; }
    .main-registry-clickable-rows .ant-table-tbody > tr.ant-table-row:not(.cm-notif-row):hover > td { background:#eef2f9 !important; }
      /* телефон: в карточках реестра — только главное, остальное в карточке договора */
    @media (max-width: 700px) {
      .ant-table tbody > tr.ant-table-row.cm-notif-row { background:#f6eedb; }
      .ant-layout-content .ant-table tbody > tr > td[data-l="Электронная почта"]:not(.crm-m-title), .ant-layout-content .ant-table tbody > tr > td[data-l="Фамилия, имя, отчество по договору"]:not(.crm-m-title), .ant-layout-content .ant-table tbody > tr > td[data-l="Дата подписания акта приёма-передачи"]:not(.crm-m-title) { display:none !important; }
    }
  `;
  document.head.appendChild(lst);
}
// Договоры с непрочитанными уведомлениями всегда наверху — при любой сортировке, фильтре, поиске и странице.
// Делается на уровне данных: ответ сервера на список договоров перехватывается, на первую страницу подставляются
// эти договоры (отдельным запросом по id, в обход фильтров), а их дубли убираются со всех страниц.
// Ниже — страховочная перестановка уже отрисованных строк (на случай, если таблица перерисовалась из кэша).
const PIN_TABLE_BY_COLLECTION = { rental_contracts: 'ozazmpm4o4v', forming_contracts: 'formtbl000001', completed_contracts: 'ipb7gfluldk' };
function pinnedIdsFor(uid) {
  return Object.keys((window.__cmNotifRows || {})[uid] || {}).map(Number).filter(function(n) { return n > 0; }).sort(function(a, b) { return b - a; });
}
// договоры с «Дополнительными расчётами аренды» — наверх, только если включена кнопка «Доп. расчёты сверху»
function extraFirstIdsFor(uid) {
  if (!window.__cmExtraFirst) return [];
  return Object.keys((window.__cmExtraRows || {})[uid] || {}).map(Number).filter(function(n) { return n > 0; });
}
function pinKey(uid) { return pinnedIdsFor(uid).join(',') + '|' + extraFirstIdsFor(uid).join(','); }
// The native page already contains authorized rows with the exact requested
// projection. Reuse those rows instead of putting a second read on the
// critical path. For a partially present custom-price set, let the server
// sort the whole set (NULL order/collation can't be reconstructed in JS).
async function cmResolvePinnedRows(rows, ids, extra, sort, fetchIds) {
  const byId = new Map(rows.map(function(row) { return [Number(row.id), row]; }));
  const missing = ids.filter(function(id) { return !byId.has(id); });
  const extrasHere = extra.every(function(id) { return byId.has(id); });
  const extraSet = new Set(extra);
  const [unread, special] = await Promise.all([
    missing.length ? fetchIds(missing, false) : [],
    !extrasHere ? fetchIds(extra, true) : sort
      ? rows.filter(function(row) { return extraSet.has(Number(row.id)); })
      : [...extra].sort(function(a, b) { return b - a; }).map(function(id) { return byId.get(id); })
  ]);
  const unreadById = new Map(unread.map(function(row) { return [Number(row.id), row]; }));
  return ids.map(function(id) { return byId.get(id) || unreadById.get(id); }).filter(Boolean).concat(special);
}
function installPinInterceptor() {
  const api = window.__cmEngine && window.__cmEngine.context && window.__cmEngine.context.api;
  if (!api || !api.axios) return false;
  if (pinInterceptor) return true;
  pinInterceptor = { api: api, id: api.axios.interceptors.response.use(async function(resp) {
    try {
      const cfg = resp && resp.config;
      if (!cfg || cfg.__cmPinned || String(cfg.method || '').toLowerCase() !== 'get') return resp;
      const m = String(cfg.url || '').match(/^\/?(?:api\/)?(rental_contracts|forming_contracts|completed_contracts):list$/);
      if (!m || !resp.data || !Array.isArray(resp.data.data)) return resp;
      const uid = PIN_TABLE_BY_COLLECTION[m[1]], params0 = cfg.params || {};
      // Live native tables are paginated; never alter dashboards, exports or JSON lookups.
      if (!registryRuntime.current() || cmVisibleUid() !== uid || params0.paginate === false ||
          params0.filterByTk != null || !Number.isInteger(Number(params0.pageSize)) || Number(params0.pageSize) < 1) return resp;
      const requestScope = registryIdentity(), requestTab = window.__activeRegistryTable;
      const currentToken = localStorage.getItem('NOCOBASE_TOKEN');
      const reqHeaders = cfg.headers || {};
      const authorization = typeof reqHeaders.get === 'function' ? reqHeaders.get('Authorization') :
        reqHeaders.Authorization || reqHeaders.authorization;
      const requestRole = typeof reqHeaders.get === 'function' ? reqHeaders.get('X-Role') :
        reqHeaders['X-Role'] || reqHeaders['x-role'];
      if (authorization !== 'Bearer ' + currentToken || (requestRole || '') !== (ctx.api.auth?.role || '')) return resp;
      const ids = pinnedIdsFor(uid);
      const extra = extraFirstIdsFor(uid).filter(function(i) { return ids.indexOf(i) === -1; });
      window.__cmPinSeen[uid] = pinKey(uid);
      if (!ids.length && !extra.length) return resp;
      let userFilter = params0.filter;
      if (typeof userFilter === 'string') { try { userFilter = JSON.parse(userFilter); } catch (e) { userFilter = null; } }
      // уведомления — в обход фильтров; доп. расчёты — только те, что подходят под текущий поиск/фильтр, в текущей сортировке
      async function fetchIds(list, keepFilter) {
        if (!list.length) return [];
        const byId = { id: { $in: list } };
        let filter = keepFilter && userFilter && Object.keys(userFilter).length ? { $and: [userFilter, byId] } : byId;
        if (m[1] === 'completed_contracts' && userFilter) filter = { $and: [filter, userFilter] };
        const params = Object.assign({}, params0, { filter: filter, page: 1, pageSize: list.length, sort: keepFilter && params0.sort ? params0.sort : ['-id'] });
        const pr = await api.axios.request({ url: cfg.url, method: 'get', params: params, headers: cfg.headers, __cmPinned: true });
        return (pr && pr.data && Array.isArray(pr.data.data)) ? pr.data.data : [];
      }
      const pinned = {};
      ids.concat(extra).forEach(function(i) { pinned[i] = true; });
      const rest = resp.data.data.filter(function(r) { return !pinned[r.id]; });
      if (Number(params0.page || 1) !== 1) { resp.data.data = rest; return resp; }
      const top = await cmResolvePinnedRows(resp.data.data, ids, extra, params0.sort, fetchIds);
      if (registryRuntime.current() && registryIdentity() === requestScope && window.__activeRegistryTable === requestTab)
        resp.data.data = top.concat(rest);
    } catch (e) { /* при любой ошибке — обычный ответ без закрепления */ }
    return resp;
  }) };
  return true;
}
// Refresh only the visible model. Hidden tabs reconcile when activated.
function refreshPinnedTables() {
  const uid = cmVisibleUid();
  if (!registryRuntime.current() || !uid || !pinInterceptor) return;
  const now = pinKey(uid), seen = window.__cmPinSeen || {};
  const old = seen[uid] || '|';
  if (old === now) return;
  const model = colTable(uid);
  if (!model || !model.resource || !model.resource.refresh || model.resource.loading) return;
  seen[uid] = now;
  function failed() { if (window.__cmPinSeen === seen && seen[uid] === now) delete seen[uid]; }
  try {
    const refresh = model.resource.refresh();
    refresh?.catch?.(failed);
  } catch (e) { failed(); }
}
function reorderNotifRows(uid) {
  const tbody = document.querySelector('[data-uid="' + uid + '"] .ant-table-tbody');
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr[data-row-key]'));
  if (!rows.length) return;
  const flagged = rows.filter(function(tr) { return tr.classList.contains('cm-notif-row'); });
  if (!flagged.length) return;
  const alreadyOnTop = rows.slice(0, flagged.length).every(function(tr, i) { return tr === flagged[i]; });
  if (alreadyOnTop) return;
  const rest = rows.filter(function(tr) { return !tr.classList.contains('cm-notif-row'); });
  flagged.concat(rest).forEach(function(tr) { tbody.appendChild(tr); });
}
function paintNotifRows() {
  const map = window.__cmNotifRows || {};
  const uid = cmVisibleUid();
  if (uid) {
    const ids = map[uid] || {};
    document.querySelectorAll('[data-uid="' + uid + '"] .ant-table-tbody > tr[data-row-key]').forEach(function(tr) {
      const msgs = ids[tr.getAttribute('data-row-key')];
      if (msgs) {
        if (!tr.classList.contains('cm-notif-row')) tr.classList.add('cm-notif-row');
        const tip = 'Непрочитанные уведомления по этому договору:\n' + msgs.slice(0, 4).join('\n') + (msgs.length > 4 ? '\n…' : '');
        if (tr.title !== tip) tr.title = tip;
      } else if (tr.classList.contains('cm-notif-row')) {
        tr.classList.remove('cm-notif-row');
        tr.removeAttribute('title');
      }
    });
    reorderNotifRows(uid);
  }
  // счётчики на вкладках — не строки таблицы: рисуем для всех вкладок, иначе на скрытых вкладках
  // счётчик не появится, пока человек на них не переключится
  TABLES.forEach(function(uid) {
    const ids = map[uid] || {};
    const tab = document.querySelector('.registry-local-tab[data-table="' + uid + '"] .ant-tabs-tab-btn');
    if (tab) {
      const badge = tab.querySelector('.cm-tab-badge');
      if (!badge) return;
      const n = Object.keys(ids).filter(function(id) { return uid !== 'ipb7gfluldk' || (window.__cmCompletedNotifStates || {})[id] !== 'pending'; }).length;
      const count = n > 999 ? '999+' : n ? String(n) : '';
      if (badge.textContent !== count) badge.textContent = count;
      if (n) {
        badge.title = 'Договоров с непрочитанными уведомлениями: ' + n;
        badge.setAttribute('aria-hidden', 'false');
        badge.setAttribute('aria-label', badge.title);
      } else {
        badge.removeAttribute('title');
        badge.setAttribute('aria-hidden', 'true');
        badge.removeAttribute('aria-label');
      }
    }
  });
}
async function refreshClosingCount(signal, current) {
  try {
    if (!(await crmCanRequest('completed_contracts', 'list')) || !current()) return;
    const r = await fetch('/api/completed_contracts:list?pageSize=1&fields=id&filter=' + encodeURIComponent(JSON.stringify({ closure_state: 'pending' })), { headers: colAuthHeaders(), signal: signal });
    if (!r.ok) return;
    const j = await r.json();
    const count = j.meta && j.meta.count;
    if (!current() || !Number.isInteger(count) || count < 0) return;
    const tab = document.querySelector('.registry-local-tab[data-table="cm-closing-tab"] .cm-closing-count');
    if (tab) { tab.textContent = count > 999 ? '999+' : String(count); tab.title = 'Документов на завершении: ' + count; tab.setAttribute('aria-label', tab.title); }
  } catch (e) { /* сохраняем последнее полученное количество */ }
}
function refreshNotifRows() {
  return registryRuntime.read('notifications', async function(signal, current) {
    const closing = refreshClosingCount(signal, current);
    try {
      const r = await fetch('/api/myInAppMessages:list?filter[status]=unread&pageSize=200', { headers: colAuthHeaders(), signal: signal });
      if (!r.ok) return;
      const j = await r.json();
      const list = (j && j.data && j.data.messages) ? j.data.messages : [];
      const map = {};
      list.forEach(function(m) {
        const url = m.options && m.options.url ? String(m.options.url) : '';
        const mm = url.match(/[?&]open=(forming|active|completed):(\d+)/);
        if (!mm) return;
        const uid = NOTIF_TABLE_BY_SOURCE[mm[1]];
        map[uid] = map[uid] || {};
        map[uid][mm[2]] = (map[uid][mm[2]] || []).concat([(m.title ? m.title + ': ' : '') + (m.content || '')]);
      });
      const completedIds = Object.keys(map.ipb7gfluldk || {});
      const states = {};
      if (completedIds.length && await crmCanRequest('completed_contracts', 'list') && current()) {
        const rr = await fetch('/api/completed_contracts:list?paginate=false&fields=id,closure_state&filter=' + encodeURIComponent(JSON.stringify({ id: { $in: completedIds } })), { headers: colAuthHeaders(), signal: signal });
        if (rr.ok) {
          const jj = await rr.json();
          (jj.data || []).forEach(function(c) { states[c.id] = c.closure_state; });
        }
      }
      if (!current()) return;
      window.__cmCompletedNotifStates = states;
      window.__cmNotifRows = map;
      refreshPinnedTables();
      registryRuntime.schedule('paint', paintRegistryRows);
    } catch (e) { /* прежние данные только пока актуальна та же роль */ }
    finally { await closing; }
  });
}

// ---------- договоры с нестандартной ценой («Дополнительные расчёты аренды») ----------
// Признак — есть хотя бы один незакончившийся период в contract_price_periods. Только чтение: договоры и их таблицы не меняются.
// Рядом с ценой — плашка «с 01.02.27: 420 554 ₽»: в «Сумме договора» — будущая сумма (аренда + сбор), в «Арендной плате в месяц» — аренда
// (ближайшее изменение считает карточка — window.__cmNextFieldChange из contract-modals.js). Нет будущих изменений — «по периоду».
// Кнопка «Доп. расчёты сверху» поднимает такие договоры наверх (выбор запоминается в браузере).
const EXTRA_TABLE_BY_TYPE = { active: 'ozazmpm4o4v', forming: 'formtbl000001', completed: 'ipb7gfluldk' };
const EXTRA_PRICE_COLS = /^(Сумма договора|Арендная плата в месяц)/;
try { window.__cmExtraFirst = localStorage.getItem('cm-extra-first') === '1'; } catch (e) { window.__cmExtraFirst = false; }
if (!document.getElementById('cm-extracalc-style')) {
  const est = document.createElement('style');
  est.id = 'cm-extracalc-style';
  est.textContent = `
    .cm-xc-badge { display:table; margin-top:3px; font-size:11px; line-height:17px; color:#8a5a00; background:#f6eedb; border:1px solid #e8d3a6; border-radius:4px; padding:0 6px; font-weight:500; white-space:nowrap; }
    #cm-extra-btn { border:1px solid #c3cad8; background:#fff; color:#1f2433; border-radius:6px; padding:4px 12px; font-size:13px; cursor:pointer; }
    #cm-extra-btn:hover { border-color:#1c2d58; color:#1c2d58; }
    #cm-extra-btn.on { background:#1c2d58; border-color:#1c2d58; color:#fff; }
  `;
  document.head.appendChild(est);
}
function xcMoney(v) { return Number(v).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ₽'; }
// в ячейке — коротко: «с 01.02.27: 420 554 ₽» (копейки, если есть); полный текст — в подсказке
function xcMoneyShort(v) { const n = Number(v); return n.toLocaleString('ru-RU', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }) + ' ₽'; }
function xcDateShort(iso) { const m = String(iso || '').match(/^\d{2}(\d{2})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : String(iso || ''); }
function xcDate(iso) { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : String(iso || ''); }
function xcToday() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function paintExtraBtn() {
  const b = document.getElementById('cm-extra-btn');
  if (!b) return;
  b.classList.toggle('on', !!window.__cmExtraFirst);
  b.textContent = (window.__cmExtraFirst ? '✓ ' : '') + 'Доп. расчёты сверху';
}
// плашки для договора (как в карточке): в «Сумме договора» — сумма (аренда + сбор) с даты ближайшего изменения любой из них,
// в «Арендной плате в месяц» — ближайшее изменение аренды; без будущих изменений — «по периоду»
function xcNum(v) { return v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v); }
function xcBadgeFor(uid, id) {
  const info = ((window.__cmExtraRows || {})[uid] || {})[id];
  if (!info) return null;
  const plain = { text: 'по периоду', title: 'Нестандартная цена: в договоре есть дополнительные расчёты аренды' };
  const out = { total: plain, rent: plain };
  const fn = window.__cmNextFieldChange;
  if (uid === EXTRA_TABLE_BY_TYPE.active && info.rec && typeof fn === 'function') {
    const today = xcToday(), ch = {};
    ['rent_amount', 'utility_amount'].forEach(function(f) { try { ch[f] = fn(info.periods, info.rec, today, f); } catch (e) { ch[f] = null; } });
    const r = ch.rent_amount;
    if (r && xcNum(r.value) !== null)
      out.rent = { text: 'с ' + xcDateShort(r.date) + ': ' + xcMoneyShort(r.value), title: 'Арендная плата с ' + xcDate(r.date) + ' — ' + xcMoney(r.value) + ' в месяц (дополнительные расчёты аренды)' };
    const dates = [r, ch.utility_amount].filter(function(c) { return c && c.date; }).map(function(c) { return c.date; }).sort();
    if (dates.length) {
      const d = dates[0];
      const at = function(f) { return xcNum(ch[f] && ch[f].date === d ? ch[f].value : info.rec[f]); };
      const rent = at('rent_amount'), util = at('utility_amount');
      if (rent !== null || util !== null) {
        const total = Math.round(((rent || 0) + (util || 0)) * 100) / 100;
        out.total = { text: 'с ' + xcDateShort(d) + ': ' + xcMoneyShort(total),
                      title: 'Сумма договора с ' + xcDate(d) + ' — ' + xcMoney(total) + ' в месяц: арендная плата ' + xcMoney(rent || 0) + ' + эксплуатационный сбор ' + xcMoney(util || 0) + ' (дополнительные расчёты аренды)' };
      }
    }
  }
  return out;
}
// столбцы для плашки: [{ i, kind: 'total' | 'rent' }]
function extraCols(uid) {
  const ths = Array.from(document.querySelectorAll('[data-uid="' + uid + '"] .ant-table-thead > tr:first-child > th'));
  const idx = [];
  ths.forEach(function(th, i) { const m = (th.textContent || '').trim().match(EXTRA_PRICE_COLS); if (m) idx.push({ i: i, kind: m[1] === 'Сумма договора' ? 'total' : 'rent' }); });
  if (idx.length) return idx;
  const n = ths.findIndex(function(th) { return /^Номер договора/.test((th.textContent || '').trim()); });   // столбцы цены скрыты — у номера
  return n !== -1 ? [{ i: n, kind: 'total' }] : [];
}
function paintExtraRows() {
  const uid = cmVisibleUid();
  if (uid) {
    const prefix = '[data-uid="' + uid + '"] .ant-table-tbody';
    const extraRows = window.__cmExtraRows[uid];
    if (!extraRows || !Object.keys(extraRows).length) {
      document.querySelectorAll(prefix + ' td > .cm-xc-badge').forEach(function(tag) { tag.remove(); });
      return;
    }
    const cols = extraCols(uid);
    document.querySelectorAll(prefix + ' > tr[data-row-key]').forEach(function(tr) {
      const bs = xcBadgeFor(uid, tr.getAttribute('data-row-key'));
      if (!bs) {
        tr.querySelectorAll('td > .cm-xc-badge').forEach(function(tag) { tag.remove(); });
        return;
      }
      Array.from(tr.children).forEach(function(td, i) {
        const tag = td.querySelector(':scope > .cm-xc-badge');
        const col = cols.find(function(c) { return c.i === i; });
        const b = bs && col ? bs[col.kind] : null;
        const want = !!b;
        if (!want) { if (tag) tag.remove(); return; }
        if (tag && tag.textContent === b.text) return;
        if (tag) tag.remove();
        const t = document.createElement('span');
        t.className = 'cm-xc-badge';
        t.textContent = b.text;
        t.title = b.title;
        td.appendChild(t);
      });
    });
  }
}
async function xcGet(url, signal, legacyUrl, current) {
  const options = { headers: colAuthHeaders(), signal: signal };
  let r = await fetch(url, options);
  // A backend without the date operator can use the previous read path.
  // Never retry on access denial, across scopes, or after a stopped read.
  if (legacyUrl && (r.status === 400 || r.status === 422) && current()) {
    r = await fetch(legacyUrl, options);
  }
  if (!r.ok) return null;
  const j = await r.json();
  return j && Array.isArray(j.data) ? j.data : null;
}
function xcPeriodUrl(type, today) {
  const filter = { contract_type: type };
  if (today) filter.$or = [
    { date_to: { $dateNotBefore: today + 'T00:00:00.000Z' } },
    { date_to: { $empty: true } }
  ];
  return '/api/contract_price_periods:list?paginate=false&sort=date_from&sort=id&filter=' + encodeURIComponent(JSON.stringify(filter));
}
const extraFreshAt = {};
function refreshExtraRows(force) {
  const uid = cmVisibleUid();
  const type = Object.keys(EXTRA_TABLE_BY_TYPE).find(function(t) { return EXTRA_TABLE_BY_TYPE[t] === uid; });
  if (!type || (!force && Date.now() - (extraFreshAt[uid] || 0) < 60000)) return;
  return registryRuntime.read('periods:' + uid, async function(signal, current) {
    try {
      if (!(await crmCanRequest('contract_price_periods', 'list')) || !current()) return;
      // Only a date predicate: the global pin candidates still span every
      // accessible contract, including those absent from the native page.
      const cutoff = xcToday();
      const legacyUrl = xcPeriodUrl(type);
      let periods = await xcGet(xcPeriodUrl(type, cutoff), signal, legacyUrl, current);
      if (!periods || !current()) return;
      const map = {}, today = xcToday();
      if (today < cutoff) {
        periods = await xcGet(legacyUrl, signal);
        if (!periods || !current()) return;
      }
      periods.forEach(function(p) {
        if (p.contract_type !== type || !p.contract_ref_id || String(p.date_to || '9999').slice(0, 10) < today) return;
        const x = map[p.contract_ref_id] || (map[p.contract_ref_id] = { periods: [] });
        x.periods.push(p);
      });
      // Read only the active contracts with periods. The shared price engine needs its complete inputs.
      const act = Object.keys(map).map(Number);
      if (type === 'active' && act.length && await crmCanRequest('rental_contracts', 'list') && current()) {
        const recs = await xcGet('/api/rental_contracts:list?paginate=false&filter=' + encodeURIComponent(JSON.stringify({ id: { $in: act } })), signal);
        (recs || []).forEach(function(r) { if (map[r.id]) map[r.id].rec = r; });
      }
      if (!current()) return;
      extraFreshAt[uid] = Date.now();
      window.__cmExtraRows[uid] = map;
      refreshPinnedTables();
      registryRuntime.schedule('paint', paintRegistryRows);
    } catch (e) { /* reuse previous same-session snapshot */ }
  });
}
(function initExtraBtn() {
  const b = document.getElementById('cm-extra-btn');
  if (!b || b.__cmBound) return;
  b.__cmBound = true;
  b.addEventListener('click', function() {
    window.__cmExtraFirst = !window.__cmExtraFirst;
    try { localStorage.setItem('cm-extra-first', window.__cmExtraFirst ? '1' : '0'); } catch (e) { /* ignore */ }
    paintExtraBtn();
    refreshPinnedTables();
  });
  paintExtraBtn();
})();
// Lease the interceptor and network work to this actual DOM mount.
let pinInterceptor;
if (window.__cmRegistryCleanup) window.__cmRegistryCleanup();
const registryEntryPath = location.pathname;
const registryRoot = (ctx.element && ctx.element.querySelector('.cm-reg-navigation')) || document.querySelector('.cm-reg-navigation');
const closingLabel = '.registry-local-tab[data-table="cm-closing-tab"] .cm-closing-count';
function clearRegistryDecorations() {
  window.__cmNotifRows = {};
  window.__cmCompletedNotifStates = {};
  window.__cmExtraRows = {};
  window.__cmPinSeen = {};
  Object.keys(extraFreshAt).forEach(function(uid) { delete extraFreshAt[uid]; });
  if (registryRoot?.isConnected) {
    paintRegistryRows();
    const label = registryRoot.querySelector(closingLabel);
    if (label) { label.textContent = '…'; label.title = 'Количество загружается'; label.removeAttribute('aria-label'); }
  }
}
function paintRegistryRows() {
  paintNotifRows();
  paintExtraRows();
}
function refreshRegistryDecorations() {
  if (!registryRuntime.current()) return;
  registryRuntime.schedule('paint', paintRegistryRows);
  registryRuntime.schedule('activate', function() { refreshPinnedTables(); refreshExtraRows(false); });
}
function invalidateRegistryScope() {
  psCur = 0;
  psRowId = null;
  psApplied = new WeakMap();
  psIntent = null;
  colUserId = null;
  colRemote = false;
  Object.values(colSaveTimers).forEach(function(timer) { clearTimeout(timer); });
  colSaveTimers = {};
  clearRegistryDecorations();
}
const registryRuntime = crmScreenRuntime(registryRoot, registryIdentity, invalidateRegistryScope);
window.__cmRegistryCleanup = registryRuntime.stop;
clearRegistryDecorations();
installPinInterceptor();
window.__cmRefreshNotifRows = refreshNotifRows;
const boundResources = new Map();
let modelSetupTimer, postRenderTimer;
let registryLoading;
function clearRegistryTableLoading() {
  if (!registryLoading) return;
  clearTimeout(registryLoading.timeout);
  registryLoading.host.classList.remove('cm-table-loading-host');
  registryLoading.el.remove();
  registryLoading = null;
}
function syncRegistryTableLoading() {
  const uid = cmVisibleUid();
  const host = uid ? document.querySelector('[data-uid="' + uid + '"]') : null;
  const resource = uid ? colTable(uid)?.resource : null;
  const realRow = host?.querySelector('.ant-table-tbody tr[data-row-key]');
  if (!registryRuntime.current() || !host || !resource?.loading || realRow || typeof crmLoadingShape !== 'function') {
    clearRegistryTableLoading(); return;
  }
  if (registryLoading?.host === host) return;
  clearRegistryTableLoading();
  const el = document.createElement('div');
  el.className = 'cm-table-loading-shape';
  el.innerHTML = crmLoadingShape('table', 'Загрузка договоров', false);
  host.classList.add('cm-table-loading-host');
  host.appendChild(el);
  registryLoading = {host, el, timeout:setTimeout(clearRegistryTableLoading, 2500)};
}
function postModelPaint() {
  if (!registryRuntime.current()) return;
  registryRuntime.schedule('paint', paintRegistryRows);
  clearTimeout(postRenderTimer);
  // One bounded follow-up after the native component commits; not an idle repaint loop.
  postRenderTimer = setTimeout(function() { registryRuntime.schedule('paint', paintRegistryRows); }, 100);
}
function connectRegistryModels(delay, alreadyApplied) {
  if (!registryRuntime.current()) return;
  let missing = false;
  TABLES.forEach(function(uid) {
    const model = colTable(uid), resource = model && model.resource;
    if (!resource) { missing = true; return; }
    const previous = boundResources.get(uid);
    if (previous?.resource === resource) return;
    if (previous?.resource.off) previous.resource.off('refresh', previous.refresh);
    const refresh = function() {
      if (cmVisibleUid() !== uid) return;
      clearRegistryTableLoading();
      postModelPaint();
      registryRuntime.schedule('after-native', function() {
        if (cmVisibleUid() !== uid) return;
        if (psPrepare(uid)) psRefresh(uid);
        else refreshPinnedTables();
      });
    };
    if (typeof resource.on === 'function' && typeof resource.off === 'function') resource.on('refresh', refresh);
    boundResources.set(uid, { resource: resource, refresh: refresh });
  });
  psWrap();
  const ready = typeof alreadyApplied === 'boolean' ? alreadyApplied : applyVisibility(window.__activeRegistryTable, true);
  const hooked = installPinInterceptor();
  syncRegistryTableLoading();
  postModelPaint();
  clearTimeout(modelSetupTimer);
  if ((missing || !ready || !hooked) && delay < 3200)
    modelSetupTimer = setTimeout(function() { connectRegistryModels(delay * 2); }, delay);
}
function checkRegistryNavigation() {
  registryRuntime.current();
}
function registryResume() {
  if (document.hidden) { registryRuntime.suspend(); return; }
  if (!registryRuntime.current()) return;
  connectRegistryModels(50);
  refreshNotifRows();
  refreshRegistryDecorations();
}
document.addEventListener('click', psObservePick, true);
document.addEventListener('visibilitychange', registryResume);
window.addEventListener('focus', registryResume);
window.addEventListener('storage', registryResume);
window.addEventListener('popstate', checkRegistryNavigation);
const notifTimer = setInterval(refreshNotifRows, 8000);
const periodsTimer = setInterval(function() { refreshExtraRows(true); }, 60000);
registryRuntime.cleanup(function() {
  clearInterval(notifTimer);
  clearInterval(periodsTimer);
  clearTimeout(modelSetupTimer);
  clearTimeout(postRenderTimer);
  clearRegistryTableLoading();
  boundResources.forEach(function(item) { if (item.resource.off) item.resource.off('refresh', item.refresh); });
  boundResources.clear();
  psBindings.forEach(function(binding, resource) {
    if (resource.setPageSize === binding.wrapped) resource.setPageSize = binding.original;
  });
  psBindings.clear();
  document.removeEventListener('click', psObservePick, true);
  document.removeEventListener('visibilitychange', registryResume);
  window.removeEventListener('focus', registryResume);
  window.removeEventListener('storage', registryResume);
  window.removeEventListener('popstate', checkRegistryNavigation);
  if (pinInterceptor) pinInterceptor.api.axios.interceptors.response.eject(pinInterceptor.id);
  if (window.__cmRegistryCleanup === registryRuntime.stop) {
    delete window.__cmRegistryCleanup;
    delete window.__cmRefreshNotifRows;
    window.__cmNotifRows = {};
    window.__cmCompletedNotifStates = {};
    window.__cmExtraRows = {};
    window.__cmPinSeen = {};
  }
});
registryResume();
initColumnSettings();
