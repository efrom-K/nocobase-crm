// @include src/_crm-loading-shapes.js
// @include src/_crm-permissions.js
// @include src/_crm-objects.js
// @include src/_crm-plan.js
// @include src/_crm-config.js
// @include src/_crm-closing.js

// фоновые опросы не ходят в API, когда пользователь не вошёл (страница входа, сессия истекла):
// иначе NocoBase на каждый такой запрос показывает «Пожалуйста, войдите, чтобы продолжить»
// единый вид выпадающих списков и кнопок «Выберите файл» во всех блоках CRM — тот же фрагмент в каждом блоке, где они есть
// (не в branding/global.css: его браузеры кэшируют на год, правка дошла бы только после Ctrl+F5)
if (!document.getElementById('crm-controls-style')) {
  const st = document.createElement('style');
  st.id = 'crm-controls-style';
  st.textContent = `
    select:not([multiple]):not([size]) { -webkit-appearance:none; -moz-appearance:none; appearance:none; cursor:pointer;
      background-color:#fff; border:1px solid #c3cad8; border-radius:6px; color:#1f2433; font-family:inherit; line-height:1.4;
      padding-right:30px !important; text-overflow:ellipsis; transition:border-color .2s, box-shadow .2s;
      background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' fill='none' stroke='%238c8c8c' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") !important;
      background-repeat:no-repeat !important; background-position:right 10px center !important; background-size:12px 12px !important; }
    select:not([multiple]):not([size]):hover { border-color:#2f4a8a; }
    select:not([multiple]):not([size]):focus { outline:none; border-color:#1c2d58; box-shadow:0 0 0 2px rgba(28,45,88,.12); }
    select:not([multiple]):not([size]):disabled { background-color:#f3f5f9 !important; color:#8a92a3; cursor:not-allowed; border-color:#c3cad8; }
    select option { color:#1f2433; background:#fff; }
    select option:disabled { color:#8a92a3; }
    input[type=file] { font-family:inherit; font-size:13px; color:#3a4256; max-width:100%; }
    input[type=file]::file-selector-button { font:inherit; font-size:13px; color:#1c2d58; background:#fff; border:1px solid #c3cad8; border-radius:6px;
      padding:5px 12px; margin-right:10px; cursor:pointer; transition:border-color .2s, color .2s, background .2s; }
    input[type=file]::file-selector-button:hover { border-color:#1c2d58; background:#e9edf5; }
  `;
  document.head.appendChild(st);
}
function nbSessionAlive() {
  if (/\/signin|\/signup/.test(location.pathname)) return false;
  try { return !!localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return false; }
}
// плавающая кнопка «Открыть ИИ-чат» плагина AI не используется — прячем (выключать сам плагин нельзя: на нём держится клиент NocoBase)
if (!document.getElementById('cm-hide-ai-chat')) {
  const aiSt = document.createElement('style');
  aiSt.id = 'cm-hide-ai-chat';
  aiSt.textContent = '[role="button"][aria-label="Открыть ИИ-чат"], [role="button"][aria-label="Open AI chat"] { display: none !important; }';
  document.head.appendChild(aiSt);
}
// @include src/_crm-bell.js
ctx.render('');

function esc(v) {
  if (v === null || v === undefined || v === '') return '—';
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function formatNum(v) {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  if (!isFinite(n)) return esc(v);
  // деньги и площади — всегда ровно до сотых (65,00), даже целые
  try { return n.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } catch (e) { return n.toFixed(2).replace('.', ','); }
}
// значение числового поля для ввода: «65,00» (без пробелов-разделителей тысяч, чтобы проходило проверку формата)
function fixed2Input(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(String(v).replace(/[\s\u00a0]/g, '').replace(',', '.'));
  return isFinite(n) ? n.toFixed(2).replace('.', ',') : String(v);
}
function money(v) {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return isFinite(n) ? formatNum(n) + ' ₽' : esc(v) + ' ₽';
}
function fmtSize(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024*1024) return (n/1024).toFixed(1) + ' KB';
  return (n/1024/1024).toFixed(1) + ' MB';
}
function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const pad = function(n) { return n < 10 ? '0' + n : '' + n; };
  return pad(d.getDate()) + '.' + pad(d.getMonth()+1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts[1] ? parts[1][0] : '')).toUpperCase();
}
const AVATAR_COLORS = ['#1c2d58', '#722ed1', '#13a8a8', '#d4380d', '#08979c', '#c41d7f', '#2f4373', '#389e0d'];
function avatarColor(id) {
  const n = Number(id) || 0;
  return AVATAR_COLORS[n % AVATAR_COLORS.length];
}

// счётчик непрочитанных писем на пункте «Почта» верхнего меню (видно с любой страницы, где есть наши блоки)
if (!window.__mlBadgeTimer) {
  window.__mlBadgeTimer = true;
  (function() {
    const MAIL_API = (location.port ? location.protocol + '//' + location.hostname + ':8096' : location.origin + '/mailsvc') + '/api';
    let off = false;
    function menuItem() {
      const els = document.querySelectorAll('.ant-menu-item, .ant-menu-submenu-title');
      for (let i = 0; i < els.length; i++) { const t = (els[i].innerText || '').replace(/\d+\s*$/, '').trim(); if (t === 'Почта') return els[i]; }
      return null;
    }
    function paint(n) {
      window.__mlUnread = n;
      const it = menuItem();
      if (!it) return;
      let b = it.querySelector('.ml-menu-badge');
      if (!n) { if (b) b.remove(); return; }
      if (!b) {
        b = document.createElement('span');
        b.className = 'ml-menu-badge';
        // кружок в углу пункта меню (как у колокольчика): не меняет ширину пункта и не ломает строку меню
        b.style.cssText = 'position:absolute;top:5px;right:2px;min-width:16px;height:16px;line-height:16px;padding:0 4px;border-radius:8px;background:#c23b3b;color:#fff;font-size:10.5px;font-weight:600;text-align:center;box-sizing:border-box;pointer-events:none;z-index:1;';
        it.style.position = 'relative';   // getComputedStyle в песочнице блоков недоступен
        it.appendChild(b);
      }
      const txt = n > 99 ? '99+' : String(n);
      if (b.textContent !== txt) b.textContent = txt;
    }
    async function poll() {
      if (off || /\/signin|\/signup/.test(location.pathname)) return;
      let token = null;
      try { token = localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { token = null; }
      if (!token) return;
      try {
        const r = await fetch(MAIL_API + '/unread', { headers: { Authorization: 'Bearer ' + token } });
        if (r.status === 403) { off = true; return; }   // почта для этой учётной записи не подключена
        if (!r.ok) return;
        const j = await r.json();
        paint(j.unseen || 0);
      } catch (e) { /* сервис недоступен — попробуем позже */ }
    }
    window.__mlBadgePoll = poll;
    window.__mlBadgePaint = paint;
    poll();
    setInterval(poll, 60000);
    // меню перерисовывается при переходах — возвращаем значок на место без запросов
    setInterval(function() { if (window.__mlUnread) paint(window.__mlUnread); }, 1500);
  })();
}

if (!document.getElementById('contract-modal-style')) {
  const style = document.createElement('style');
  style.id = 'contract-modal-style';
  style.textContent = `
    /* каждый блок карточки — отдельная «плашка» на сером фоне колонки данных */
    .cm-data-col { background: #f3f5f9; }
    .cm-section { margin-bottom: 14px !important; background: #fff; border: 1px solid #dfe3ec; border-radius: 10px; padding: 0 16px 14px; box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04); }
    .cm-section:last-child { margin-bottom: 0 !important; }
    .cm-section-title { font-weight: 600; font-size: 14.5px; margin-bottom: 10px; color: #1f2433; }
    .cm-section > .cm-section-title, .cm-section > .cm-section-title-row { margin: 0 -16px 12px !important; padding: 11px 16px; background: #f3f5f9; border-bottom: 1px solid #dfe3ec; border-radius: 10px 10px 0 0; min-height: 22px; }
    .cm-section > .cm-section-title::before, .cm-section > .cm-section-title-row > .cm-section-title::before { content: ''; display: inline-block; width: 3px; height: 14px; background: #1c2d58; border-radius: 2px; margin-right: 9px; vertical-align: -2px; }
    .cm-stage-form > .cm-section { box-shadow: none; }
    .cm-section > .cm-save-status:empty, .cm-stage-content > .cm-save-status:empty { min-height: 0; margin: 0; }
    /* этапы оформления: у свёрнутых и будущих этапов — только шапка, без пустой полосы под ней */
    .cm-section[data-stage-section] { padding-bottom: 0; }
    .cm-section[data-stage-section] > .cm-section-title-row { margin-bottom: 0 !important; border-bottom: none; border-radius: 9px; }
    .cm-section[data-stage-section] > .cm-stage-content { margin: 0 -16px; padding: 12px 16px 10px; border-top: 1px solid #dfe3ec; }
    .cm-section[data-stage-section] > .cm-stage-content:not(:has(> .cm-grid, > .cm-stage-form:not([style*="none"]))) { display: none !important; }
    .cm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 4px 24px; }
    .cm-row { padding: 6px 0; border-bottom: 1px solid #f3f5f9; }
    .cm-row.full { grid-column: 1 / -1; }
    .cm-label { color: #5b6478; font-size: 12px; margin-bottom: 2px; }
    .cm-value { color: #1f2433; font-size: 14px; }
    .cm-file-row { display:flex; align-items:center; gap:10px; padding:7px 10px; border-bottom:1px solid #dfe3ec; }
    .cm-file-row:nth-child(even) { background:#f8f9fb; }   /* зебра: длинный список файлов не сливается */
    .cm-file-row:hover { background:#eaf0ff; }
    .cm-file-row:last-child { border-bottom: none; }
    .cm-section[data-active-block="areas"] { border:0; border-radius:0; box-shadow:none; padding:0; margin-bottom:14px !important; }
    .cm-section[data-active-block="areas"] > .cm-section-title-row { background:none; border:0; border-radius:0; margin:0 0 8px !important; padding:0; }
    .cm-section[data-active-block="areas"] .cm-section-title { font-size:13px; color:#5b6478; }
    .cm-areas-scroll { overflow-x:auto; border:1px solid #dfe3ec; border-radius:8px; }
    .cm-areas-table { width:100%; min-width:320px; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; }
    .cm-areas-table th, .cm-areas-table td { padding:9px 12px; text-align:right; white-space:nowrap; }
    .cm-areas-table th:first-child, .cm-areas-table td:first-child { text-align:left; }
    .cm-areas-table thead { background:#f8f9fb; color:#5b6478; font-size:12px; }
    .cm-areas-table thead th { font-weight:500; }
    .cm-areas-table tbody tr { border-top:1px solid #f3f5f9; }
    .cm-areas-table tfoot { background:#f8f9fb; border-top:1px solid #dfe3ec; font-weight:600; }
    .cm-al { grid-column: 1 / -1; }
    .cm-al-table { display:grid; grid-template-columns: 140px 170px 150px 24px; gap:6px 12px; align-items:center; margin-top:8px; }
    .cm-al-table.cm-al-utility { grid-template-columns:140px 150px 140px 150px 140px 24px; min-width:800px; }
    .cm-al-table input.cm-field-input { text-align:right; width:100% !important; min-width:0; max-width:none; box-sizing:border-box; margin:0; }   /* в периоде поля иначе 200px */
    .cm-al-line { grid-column: 1 / -1; border-top:1px solid #dfe3ec; height:0; margin-top:2px; }
    .cm-al-row, .cm-al-entry { display:contents; }
    .cm-al-head { font-size:12px; color:#5b6478; }
    .cm-al-head.num, .cm-al-sum { text-align:right; }
    .cm-al-sum { font-size:13px; color:#1f2433; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .cm-al-del { color:#8a92a3; cursor:pointer; text-align:center; font-size:15px; line-height:1; text-decoration:none; }
    .cm-al-del:hover { color:#c23b3b; }
    .cm-al-foot { font-size:13px; font-weight:600; color:#1f2433; font-variant-numeric:tabular-nums; white-space:nowrap; }
    .cm-al-foot.num { text-align:right; }
    #contract-modal-root .ant-modal-mask { opacity: 0; transition: opacity .22s cubic-bezier(0.36,0.66,0.04,1); }
    #contract-modal-root .ant-modal { transform: scale(0.82) translateY(-8px); opacity: 0; transition: transform .25s cubic-bezier(0.34,1.56,0.64,1), opacity .2s ease; }
    #contract-modal-root.cm-open .ant-modal-mask { opacity: 1; }
    #contract-modal-root.cm-open .ant-modal { transform: scale(1) translateY(0); opacity: 1; }

    .cm-body-flex { display: flex; align-items: stretch; min-height: 0; }
    .cm-chat-col { width: clamp(320px, 34vw, 560px); flex: 0 0 clamp(320px, 34vw, 560px); border-right: 1px solid #dfe3ec; display: flex; flex-direction: column; min-height: 0; background: #f3f5f9; }
    .cm-chat-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 14px 16px; color: #1f2433; border-bottom: 1px solid #dfe3ec; background: #fff; cursor: pointer; transition: background .12s; flex-shrink: 0; }
    .cm-chat-head:hover { background: #eef2f9; }
    .cm-chat-title { font-weight: 700; font-size: 14px; }
    .cm-chat-head-hint { font-size: 11px; color: #8a92a3; white-space: nowrap; }
    .cm-info-panel { width: 300px; flex: 0 0 300px; border-right: 1px solid #dfe3ec; display: none; flex-direction: column; background: #f3f5f9; min-height: 0; }
    .cm-info-panel.open { display: flex; }
    .cm-info-head { padding: 13px 16px; border-bottom: 1px solid #dfe3ec; display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
    .cm-info-head b { font-size: 14px; }
    .cm-info-close { cursor: pointer; color: #8a92a3; font-size: 18px; width: 26px; height: 26px; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
    .cm-info-close:hover { background: #dfe3ec; }
    .cm-info-tabs { display: flex; padding: 8px 12px 0; gap: 4px; flex-shrink: 0; }
    .cm-info-tab { flex: 1; text-align: center; padding: 8px 6px; font-size: 12.5px; font-weight: 600; color: #8a92a3; cursor: pointer; border-bottom: 2px solid transparent; }
    .cm-info-tab.active { color: #1c2d58; border-bottom-color: #1c2d58; }
    .cm-info-body { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 10px 14px; }
    .cm-member-row { display: flex; align-items: center; gap: 10px; padding: 8px 6px; border-radius: 10px; }
    .cm-member-row:hover { background: #e9edf5; }
    .cm-member-row-meta { flex: 1; min-width: 0; }
    .cm-member-row-name { font-size: 13px; font-weight: 600; color: #1f2433; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cm-member-row-status { font-size: 11.5px; display: flex; align-items: center; gap: 5px; margin-top: 1px; }
    .cm-status-dot { width: 7px; height: 7px; border-radius: 50%; background: #c3cad8; flex-shrink: 0; }
    .cm-status-dot.online { background: #2f7d4f; box-shadow: 0 0 0 2px rgba(59,165,92,.18); }
    .cm-status-online-text { color: #2f7d4f; }
    .cm-status-offline-text { color: #8a92a3; }
    .cm-media-search { margin: 2px 4px 10px; position: relative; }
    .cm-media-search svg { position: absolute; left: 9px; top: 50%; transform: translateY(-50%); color: #8a92a3; }
    .cm-media-search input { width: 100%; box-sizing: border-box; padding: 7px 10px 7px 28px; border-radius: 16px; border: 1px solid #dfe3ec; background: #fff; font-size: 12.5px; outline: none; }
    .cm-media-grid { display: grid; grid-template-columns: repeat(3,1fr); gap: 6px; padding: 0 4px; }
    .cm-media-thumb { width: 100%; aspect-ratio: 1; border-radius: 8px; background: #dfe3ec center/cover no-repeat; cursor: pointer; }
    .cm-info-file-row { display: flex; align-items: center; gap: 10px; padding: 8px 6px; border-radius: 10px; cursor: pointer; }
    .cm-info-file-row:hover { background: #e9edf5; }
    .cm-info-file-icon { width: 36px; height: 36px; border-radius: 9px; background: #1c2d58; color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .cm-info-file-meta { flex: 1; min-width: 0; }
    .cm-info-file-name { font-size: 12.5px; font-weight: 600; color: #1f2433; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cm-info-file-size { font-size: 11px; color: #8a92a3; }
    .cm-chat-messages { flex: 1; overflow-y: auto; padding: 12px 16px; min-height: 200px; }
    .cm-chat-msg-row { display: flex; margin-bottom: 6px; animation: cmFadeIn .15s ease; }
    .cm-chat-msg-row.own { justify-content: flex-end; }
    @keyframes cmFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
    .cm-bubble-wrap { display: flex; gap: 6px; max-width: 88%; align-items: flex-end; }
    .cm-chat-msg-row.own .cm-bubble-wrap { flex-direction: row-reverse; }
    .cm-chat-msg-avatar { width: 24px; height: 24px; border-radius: 50%; color: #fff; font-size: 10px; font-weight: 700; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .cm-bubble { padding: 7px 10px; border-radius: 13px; font-size: 12.5px; line-height: 1.42; word-wrap: break-word; white-space: pre-wrap; position: relative; box-shadow: 0 1px 2px rgba(20,30,60,.06); }
    .cm-chat-msg-row.own .cm-bubble { background: #1c2d58; color: #fff; border-bottom-right-radius: 4px; }
    .cm-chat-msg-row:not(.own) .cm-bubble { background: #fff; color: #1f2433; border: 1px solid #dfe3ec; border-bottom-left-radius: 4px; }
    .cm-bubble-author { font-size: 10px; font-weight: 700; color: #1c2d58; display: block; margin-bottom: 2px; }
    .cm-chat-msg-row.own .cm-bubble-author { color: rgba(255,255,255,.85); }
    .cm-bubble-time { font-size: 9px; opacity: .65; margin-left: 8px; float: right; margin-top: 4px; }
    .cm-att-image { max-width: 170px; max-height: 170px; border-radius: 9px; display: block; cursor: pointer; background: #dfe3ec; }
    .cm-att-file { display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 9px; background: rgba(255,255,255,.18); min-width: 140px; cursor: pointer; }
    .cm-chat-msg-row:not(.own) .cm-att-file { background: #f3f5f9; }
    .cm-att-file-icon { width: 26px; height: 26px; border-radius: 7px; background: rgba(255,255,255,.25); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .cm-chat-msg-row.own .cm-att-file-icon { background: rgba(255,255,255,.3); color: #fff; }
    .cm-chat-msg-row:not(.own) .cm-att-file-icon { background: #1c2d58; color: #fff; }
    .cm-att-file-name { font-size: 10.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100px; }
    .cm-att-file-size { font-size: 9px; opacity: .75; }
    .cm-chat-empty { color: #8a92a3; font-size: 13px; text-align: center; padding: 24px 8px; }
    .cm-chat-input-wrap { border-top: 1px solid #dfe3ec; padding: 10px 12px; display: flex; gap: 8px; align-items: flex-end; background: #fff; }
    .cm-attach-btn { width: 32px; height: 32px; border-radius: 50%; background: #f3f5f9; border: 1px solid #dfe3ec; color: #5b6478; cursor: pointer; flex-shrink: 0; display: flex; align-items: center; justify-content: center; transition: background .12s; }
    .cm-attach-btn:hover { background: #eef2f9; color: #1c2d58; }
    .cm-chat-textarea { flex: 1; resize: none; border: 1px solid #c3cad8; border-radius: 16px; padding: 7px 12px; font-size: 13px; font-family: inherit; min-height: 34px; max-height: 90px; background: #f3f5f9; }
    .cm-chat-textarea:focus { outline: none; border-color: #2f4a8a; background: #fff; }
    .cm-chat-send { border: none; background: #1c2d58; color: #fff; border-radius: 50%; width: 34px; height: 34px; cursor: pointer; flex-shrink: 0; display: flex; align-items: center; justify-content: center; font-size: 13px; flex-shrink: 0; }
    .cm-chat-send:disabled { background: #8a92a3; cursor: default; }
    .cm-chat-readonly { padding: 14px 16px; font-size: 12.5px; color: #8a5a00; background: #f6eedb; border-top: 1px solid #e8d3a6; text-align: center; }

    .cm-data-col { flex: 1; padding: 20px 24px; overflow-y: auto; min-width: 0; }

    .cm-members-footer { border-top: 1px solid #dfe3ec; padding: 14px 24px; flex-shrink: 0; }
    .cm-members-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; position: relative; }
    .cm-members-title { font-weight: 700; font-size: 14px; color: #1f2433; }
    .cm-members-add-btn { width: 26px; height: 26px; border-radius: 50%; border: 1px solid #1c2d58; background: #fff; color: #1c2d58; font-size: 16px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: background .15s, color .15s; }
    .cm-members-add-btn:hover { background: #1c2d58; color: #fff; }
    .cm-members-add-btn:disabled { border-color: #dfe3ec; color: #c3cad8; cursor: default; background: #fff; }
    .cm-members-list { display: flex; flex-wrap: wrap; gap: 8px; }
    .cm-member-chip { display: inline-flex; align-items: center; gap: 6px; background: #f3f5f9; border-radius: 16px; padding: 4px 8px 4px 4px; font-size: 13px; color: #1f2433; }
    .cm-member-avatar { width: 22px; height: 22px; border-radius: 50%; color: #fff; font-size: 10px; font-weight: 600; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .cm-member-remove { border: none; background: transparent; cursor: pointer; color: #5b6478; font-size: 12px; padding: 0 2px; line-height: 1; margin-left: 2px; }
    .cm-member-remove:hover { color: #c23b3b; }
    .cm-members-empty { color: #8a92a3; font-size: 13px; }

    .cm-add-popover { position: absolute; bottom: calc(100% + 8px); top: auto; right: 0; width: 250px; max-height: min(320px, 60vh); display: flex; flex-direction: column; background: #fff; border-radius: 10px; box-shadow: 0 8px 24px rgba(0,0,0,0.14); border: 1px solid #dfe3ec; z-index: 10; overflow: hidden; opacity: 0; transform: translateY(6px); pointer-events: none; transition: opacity .15s ease, transform .15s ease; }
    .cm-add-popover.open { opacity: 1; transform: translateY(0); pointer-events: auto; }
    .cm-add-popover-title { font-size: 12px; color: #5b6478; padding: 10px 12px 6px; flex-shrink: 0; }
    .cm-add-popover-list { flex: 1; min-height: 0; overflow-y: auto; padding: 4px; }
    .cm-add-popover-item { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 6px; cursor: pointer; font-size: 13px; color: #1f2433; }
    .cm-add-popover-item:hover { background: #eef2f9; }
    .cm-add-popover-empty { padding: 16px 12px; text-align: center; color: #8a92a3; font-size: 13px; }

    .cm-modal-toolbar { position: absolute; top: 12px; right: 14px; display: flex; align-items: center; gap: 8px; z-index: 2; }

    @media (max-width: 900px) {
      #draft-modal-root .cm-modal-toolbar:has(.cm-contract-pdf) { position: static; justify-content: flex-end; flex-wrap: wrap; padding: 8px 12px 0; }
      .cm-body-flex { flex-direction: column; }
      .cm-chat-col { width: 100%; flex-basis: auto; border-right: none; border-bottom: 1px solid #dfe3ec; max-height: 300px; }
      .cm-info-panel { width: 100%; flex-basis: auto; border-right: none; border-bottom: 1px solid #dfe3ec; max-height: 300px; }
    }

    @media (max-width: 560px) {
      #contract-modal-root .ant-modal-wrap, #forming-modal-root .ant-modal-wrap { padding: 10px 6px !important; }
      #contract-modal-root .cm-modal-toolbar, #forming-modal-root .cm-modal-toolbar { position: static !important; justify-content: flex-end; padding: 8px 12px 0; flex-wrap: wrap; }
      #contract-modal-root .ant-modal-header, #forming-modal-root .ant-modal-header { padding: 10px 16px !important; }
      #contract-modal-root .cm-data-col, #forming-modal-root .cm-data-col { padding: 14px 14px !important; }
      #contract-modal-root .cm-members-footer, #forming-modal-root .cm-members-footer { padding: 12px 14px !important; }
    }
    /* телефон: карточка на весь экран одной прокруткой — сначала данные договора, под ними переписка и сотрудники */
    @media (max-width: 700px) {
      #contract-modal-root .ant-modal-wrap, #forming-modal-root .ant-modal-wrap { padding: 0 !important; }
      #contract-modal-root .ant-modal, #forming-modal-root .ant-modal { max-width: none !important; }
      #contract-modal-root .ant-modal-content, #forming-modal-root .ant-modal-content { max-height: none !important; min-height: 100vh; border-radius: 0 !important; }
      #contract-modal-root .cm-body-flex, #forming-modal-root .cm-body-flex { display: flex; flex-direction: column; }
      #contract-modal-root .cm-data-col, #forming-modal-root .cm-data-col { order: 1; overflow: visible !important; max-height: none !important; }
      #contract-modal-root .cm-info-panel, #forming-modal-root .cm-info-panel { order: 2; }
      #contract-modal-root .cm-chat-col, #forming-modal-root .cm-chat-col { order: 3; max-height: 70vh; border-bottom: none; border-top: 1px solid #dfe3ec; }
      #contract-modal-root .cm-modal-toolbar, #forming-modal-root .cm-modal-toolbar { position: sticky !important; top: 0; background: #fff; z-index: 5; padding: 8px 12px !important; }
    }

    @media (max-width: 700px) {
      .cm-addendums-section > .cm-section-title-row { flex-direction: column; align-items: stretch; }
      .cm-addendums-section .cm-addendum-add {
        width: 100%; min-width: 0; min-height: 44px; padding: 8px 10px; white-space: normal; overflow-wrap: anywhere;
      }
      .cm-addendums-section .cm-addendum-files { flex-wrap: wrap; overflow-wrap: anywhere; }
      #draft-modal-root .ant-modal-wrap { inset: var(--crm-vvt, 0px) 0 auto !important; height: var(--crm-vvh, 100dvh); padding: 0 !important; overflow: hidden !important; }
      #draft-modal-root .ant-modal { width: 100%; max-width: none !important; height: 100%; margin: 0; padding: 0; }
      #draft-modal-root .ant-modal-content { height: 100%; max-height: none !important; border-radius: 0 !important; }
      #draft-modal-root .ant-modal-header { padding: 12px 56px 10px 12px !important; border-radius: 0 !important; }
      #draft-modal-root .ant-modal-title span { display: block; margin-top: 3px; }
      #draft-modal-root .cm-modal-toolbar { top: 4px; right: 4px; }
      #draft-modal-root .cm-modal-toolbar:has(.cm-contract-pdf) { padding: 4px 8px; }
      #draft-modal-root #cm-close-btn { min-width: 44px; min-height: 44px; }
      #draft-modal-root .cm-data-col { padding: 12px; overscroll-behavior: contain; }
      #draft-modal-root .cm-stage-bar { margin-bottom: 12px; }
      #draft-modal-root .cm-stage-pill { white-space: normal; }
      #draft-modal-root .cm-section-title-row { flex-wrap: wrap; }
      #draft-modal-root .cm-section-title-row > .cm-section-title { min-width: min(100%, 150px); overflow-wrap: anywhere; }
      #draft-modal-root .cm-grid { grid-template-columns: minmax(0, 1fr); overflow-wrap: anywhere; }
      #draft-modal-root .cm-field-input { min-width: 0; min-height: 42px; font-size: 16px; }
      #draft-modal-root .cm-field-row > .cm-label { align-self: stretch; }
      #draft-modal-root .cm-field-row, #draft-modal-root .cm-field-checkbox, #draft-modal-root .cm-combo-item {
        min-width: 0; white-space: normal; overflow-wrap: anywhere;
      }
      #draft-modal-root .cm-field-checkbox { align-items: flex-start; }
      #draft-modal-root .cm-field-checkbox > input { flex: none; }
      #draft-modal-root [data-scan-name] { overflow-wrap: anywhere; }
      #draft-modal-root .cm-field-row > div:has([data-scan-name]) { flex-wrap: wrap; }
      #draft-modal-root :is(.cm-al-table, .cm-al-table.cm-al-utility) {
        grid-template-columns: minmax(0, 1fr); min-width: 0; margin: 0; padding: 8px; overflow-wrap: anywhere;
      }
      #draft-modal-root .cm-al-head, #draft-modal-root .cm-al-row > div:empty, #draft-modal-root .cm-al-table > div:empty:not(.cm-al-line) { display: none; }
      #draft-modal-root .cm-al-row {
        display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; border-bottom: 1px solid #dfe3ec; padding: 4px 0 8px;
      }
      #draft-modal-root .cm-al-entry { display: block; min-width: 0; }
      #draft-modal-root [data-al-label]::before { content: attr(data-al-label); display: block; font-size: 12px; color: #5b6478; }
      #draft-modal-root :is(.cm-al-sum, .cm-al-foot) { text-align: left; white-space: normal; }
      #draft-modal-root .cm-al-del { justify-self: end; padding: 8px; }
      #draft-modal-root .cm-stage-actions > button, #draft-modal-root .cm-stage-edit-actions > button {
        min-width: 0; flex: 1 1 100%; height: auto; min-height: 44px; padding: 8px 12px; line-height: 1.35; white-space: normal;
      }
      body:has(#draft-modal-root) #crm-notice-bell { display: none; }
    }

    .cm-stage-bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 20px; }
    .cm-stage-pill { font-size: 11.5px; padding: 4px 10px; border-radius: 12px; background: #f3f5f9; color: #5b6478; white-space: nowrap; }
    .cm-stage-pill.done { background: #e5f1ea; color: #2f7d4f; }
    .cm-stage-pill.active { background: #1c2d58; color: #fff; font-weight: 600; }
    .cm-stage-done-badge { font-size: 11px; font-weight: 400; color: #2f7d4f; background: #e5f1ea; padding: 2px 8px; border-radius: 10px; margin-left: 8px; }
    /* формы редактирования: везде одна сетка в две равные колонки, поля одной высоты и ширины, строки выровнены по полю ввода */
    .cm-stage-form:not([style*="none"]) { display: grid !important; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; align-items: stretch; }
    .cm-stage-form > :not(.cm-field-row), .cm-stage-form > .cm-field-row:has(textarea), .cm-field-row.full { grid-column: 1 / -1; }
    .cm-quick-flow { display: flex; flex-direction: column; }
    .cm-quick-flow > * { order: 20; }
    .cm-quick-flow > .cm-stage-form { display: contents !important; }
    .cm-quick-flow > .cm-stage-form > .cm-section { margin-bottom: 14px !important; }
    .cm-quick-flow #cm-forming-prices-section { order: 3; }
    .cm-quick-flow > #cm-forming-contacts-section { order: 5; }
    .cm-quick-flow > #cm-forming-addendums-section { order: 7; }
    .cm-quick-flow > #cm-forming-files-section { order: 6; }
    .cm-stage-form > .cm-section { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; }
    .cm-stage-form > .cm-section > :not(.cm-field-row), .cm-stage-form > .cm-section > .cm-field-row:has(textarea) { grid-column: 1 / -1; }
    .cm-field-row { margin-bottom: 12px; display: flex; flex-direction: column; min-width: 0; }
    .cm-field-row .cm-label { margin-bottom: 4px; line-height: 1.35; }
    /* в сетке форм у каждой строки три общих ряда: подпись (прижата к полю) / поле / подсказки — поля соседних колонок всегда на одной линии */
    .cm-stage-form > .cm-field-row, .cm-stage-form > .cm-section > .cm-field-row, .cm-price-form-grid > .cm-field-row, .cm-contact-form-grid > .cm-field-row { display: grid; grid-row: span 3; grid-template-rows: subgrid; row-gap: 0; }
    .cm-field-row > .cm-label { align-self: end; }
    .cm-field-foot:empty { display: none; }
    .cm-field-input { width: 100%; height: 34px; border: 1px solid #c3cad8; border-radius: 6px; padding: 0 10px; font-size: 13.5px; line-height: 32px; font-family: inherit; box-sizing: border-box; background: #fff; color: #1f2433; margin: 0; }
    select.cm-field-input { padding-right: 6px; }
    textarea.cm-field-input { height: auto; min-height: 60px; line-height: 1.45; padding: 6px 10px; resize: vertical; }
    .cm-field-input.cm-field-calc { background: #f3f5f9; color: #1f2433; font-weight: 600; cursor: default; }
    .cm-field-input:focus { outline: none; border-color: #2f4a8a; }
    .cm-field-input.cm-field-calc:focus { border-color: #c3cad8; }
    @media (max-width: 700px) { .cm-stage-form:not([style*="none"]), .cm-stage-form > .cm-section, .cm-price-form-grid, .cm-contact-form-grid { grid-template-columns: minmax(0, 1fr) !important; } }
    .cm-field-checkbox { display: flex; align-items: center; gap: 8px; font-size: 13.5px; margin-bottom: 10px; cursor: pointer; }
    .cm-stage-actions { display: flex; gap: 10px; margin-top: 16px; align-items: center; flex-wrap: wrap; }
    .cm-btn-save { border: 1px solid #c3cad8; background: #fff; color: #1f2433; border-radius: 6px; padding: 0 16px; height: 34px; font-size: 13px; line-height: 32px; cursor: pointer; font-family: inherit; }
    .cm-btn-save:hover:not(:disabled) { border-color: #2f4a8a; color: #1c2d58; }
    .cm-btn-save:disabled { color: #c3cad8; cursor: default; }
    /* все кнопки «Сохранить» — одинаковые синие */
    .cm-btn-save.cm-btn-primary { background: #1c2d58; border-color: #1c2d58; color: #fff; font-weight: 600; }
    .cm-btn-save.cm-btn-primary:hover:not(:disabled) { background: #2f4a8a; border-color: #2f4a8a; color: #fff; }
    .cm-btn-save.cm-btn-primary:disabled { background: #c3cad8; border-color: #c3cad8; color: #fff; }
    .cm-btn-advance { border: none; background: #2f7d4f; color: #fff; border-radius: 6px; padding: 0 16px; height: 34px; font-size: 13px; cursor: pointer; font-weight: 600; font-family: inherit; }
    .cm-btn-advance:disabled { background: #c3cad8; cursor: not-allowed; }
    .cm-btn-finalize { background: #1c2d58; }
    .cm-role-hint { font-size: 12px; color: #5b6478; }
    .cm-upload-row { display: flex; align-items: center; gap: 10px; padding: 8px 0; }
    .cm-upload-btn { border: 1px dashed #c3cad8; background: #f3f5f9; color: #3a4256; border-radius: 6px; padding: 6px 14px; font-size: 12.5px; cursor: pointer; }
    .cm-upload-btn:disabled { color: #c3cad8; cursor: default; }
    .cm-combo-list { position: absolute; top: 100%; left: 0; right: 0; margin-top: 4px; background: #fff; border: 1px solid #c3cad8; border-radius: 6px; max-height: 220px; overflow-y: auto; box-shadow: 0 6px 18px rgba(0,0,0,0.14); z-index: 20; }
    .cm-combo-item { padding: 7px 12px; cursor: pointer; font-size: 13.5px; color: #1f2433; }
    .cm-combo-item:hover { background: #eef2f9; }
    .cm-section-title-row { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .cm-stage-collapse-btn { border: none; background: transparent; cursor: pointer; font-size: 12px; color: #5b6478; padding: 2px 4px; flex-shrink: 0; }
    .cm-stage-collapse-btn:hover { color: #1c2d58; }
    .cm-stage-edit-toggle { border: 1px solid #c3cad8; background: #fff; color: #3a4256; border-radius: 6px; padding: 3px 10px; font-size: 12px; cursor: pointer; flex-shrink: 0; }
    .cm-stage-edit-toggle:hover { border-color: #1c2d58; color: #1c2d58; }
    .cm-save-status { font-size: 11.5px; color: #8a92a3; margin-top: 6px; min-height: 15px; }
    .cm-stage-edit-actions { display: flex; gap: 8px; margin-top: 4px; align-items: center; flex-wrap: wrap; }
    .cm-file-delete { color: #5b6478; text-decoration: none; margin-left: 4px; }
    .cm-file-delete:hover { color: #c23b3b; }
  `;
  document.head.appendChild(style);
}

// These are per-card, per-role requests. Side-panel failures must not
// block another section or leave stale controls in a replaced contract card.
let cmLatestCard;
function cmStartCard(overlay) {
  cmLatestCard = overlay;
  const token = authToken(), role = ctx.api.auth?.role;
  overlay.__cmCardLive = function() {
    return cmLatestCard === overlay && overlay.isConnected && !overlay.__cmClosing
      && token === authToken() && role === ctx.api.auth?.role;
  };
}
function cmCardLive(overlay) { return !overlay.__cmCardLive || overlay.__cmCardLive(); }
function cmSidePanel(overlay, selector, load, message) {
  return Promise.resolve().then(function() {
    if (cmCardLive(overlay)) return load();
  }).catch(function() {
    if (!cmCardLive(overlay)) return;
    const target = overlay.querySelector(selector);
    if (target) {
      target.setAttribute('role', 'status');
      target.textContent = message;
    }
  });
}
function cmLoadCardPanels(overlay, prefix, type, id, user, canEdit, r) {
  cmSidePanel(overlay, '#' + prefix + '-addendums-list', function() {
    return wireAddendums(overlay, prefix, type, id, user);
  }, 'Не удалось загрузить дополнительные соглашения');
  cmSidePanel(overlay, '#' + prefix + '-contacts-list', function() {
    return wireContacts(overlay, prefix, type, id, canEdit);
  }, 'Не удалось загрузить контакты');
  const prices = cmSidePanel(overlay, '#' + prefix + '-price-list', function() {
    return wirePrices(overlay, prefix, type, id, canEdit, r);
  }, 'Не удалось загрузить дополнительные расчёты');
  overlay.__cmInitialPrices = prices;
  prices.then(function(ready) {
    if (!cmCardLive(overlay)) return;
    overlay.__cmPricesSettled = ready === true;
    overlay.querySelectorAll('[data-cm-price-wait]').forEach(function(btn) {
      if (!ready) { btn.setAttribute('title', 'Не удалось проверить условия оплаты. Откройте карточку заново.'); return; }
      btn.disabled = false;
      btn.removeAttribute('data-cm-price-wait');
      btn.removeAttribute('title');
    });
  });
}

function closeContractModal() {
  const root = document.getElementById('contract-modal-root');
  if (!root) return;
  root.__cmClosing = true;
  root.__counterpartyCleanup?.();
  if (cmLatestCard === root) cmLatestCard = null;
  root.classList.remove('cm-open');
  setTimeout(function() { if (root && root.parentNode) root.remove(); }, 220);
  document.removeEventListener('keydown', onModalEscape);
}
function onModalEscape(e) {
  if (e.key === 'Escape') closeContractModal();
}

function row(label, value, full) {
  return '<div class="cm-row' + (full ? ' full' : '') + '"><div class="cm-label">' + label + '</div><div class="cm-value">' + value + '</div></div>';
}

function fileDisplayName(f) { return f.title ? (f.title + (f.extname || '')) : f.filename; }
// scans (только в активной карточке): { contract, act } — имена файлов-сканов; у файла пометка или ссылки «это скан …»
function renderFilesList(files, currentUser, scans) {
  if (!files.length) return '<span style="color:#5b6478;">Файлы не загружены</span>';
  return files.map(function(f) {
    const raw = fileDisplayName(f);
    const name = esc(raw);
    let scanHtml = '';
    if (scans) {
      const isC = scans.contract === raw, isA = scans.act === raw;
      const tag = function(t, color) { return '<span style="font-size:11px;color:' + color + ';border:1px solid ' + color + '55;border-radius:8px;padding:0 6px;white-space:nowrap;">' + t + '</span>'; };
      scanHtml = (isC ? tag('скан договора', '#2f7d4f') : '') + (isA ? tag('скан акта', '#2f7d4f') : '')
        + (scans.canEdit ? '<a href="#" class="cm-scan-mark" data-scan-kind="contract" data-scan-name="' + escAttr(raw) + '" title="' + (isC ? 'Снять отметку' : 'Отметить как скан подписанного договора') + '" style="font-size:11.5px;white-space:nowrap;">' + (isC ? 'не скан договора' : 'это скан договора') + '</a>'
          + '<a href="#" class="cm-scan-mark" data-scan-kind="act" data-scan-name="' + escAttr(raw) + '" title="' + (isA ? 'Снять отметку' : 'Отметить как скан подписанного акта') + '" style="font-size:11.5px;white-space:nowrap;">' + (isA ? 'не скан акта' : 'это скан акта') + '</a>' : '');
    }
    const canDelete = !!(currentUser && (currentUser.__isAdmin || canManageContractLifecycle(currentUser) || currentUser.id === f.createdById));
    return '<div class="cm-file-row" data-file-id="' + f.id + '"><span style="flex:1;">' + name + '</span>' + scanHtml
      + '<span style="color:#5b6478;font-size:12px;">' + fmtSize(f.size) + '</span>'
      + '<a href="#" class="cm-file-open" data-url="' + esc(f.url) + '">Открыть</a>'
      + '<a href="' + esc(f.url) + '" download="' + name + '">Скачать</a>'
      + (canDelete ? '<a href="#" class="cm-file-delete" data-file-id="' + f.id + '" title="Удалить файл">✕</a>' : '')
      + '</div>';
  }).join('');
}

function activeScans(r, currentUser) { return { contract: r.contract_scan_url || '', act: r.act_scan_url || '', canEdit: canEditActiveBlocks(currentUser) }; }
function recScans(r, canEdit) { return { contract: (r && r.contract_scan_url) || '', act: (r && r.act_scan_url) || '', canEdit: !!canEdit }; }
// записать/снять отметку скана: в договор и в поле формы, если оно есть (финальный этап оформления)
async function setScanField(root, collectionName, contractId, r, field, value) {
  const vals = {}; vals[field] = value || null;
  await updateWithHistory(collectionName, contractId, vals);
  if (r) r[field] = vals[field];
  const el = root.querySelector('[data-field="' + field + '"]');
  if (el) {
    el.value = value || '';
    const nameEl = root.querySelector('[data-scan-name="' + field + '"]'); if (nameEl) nameEl.textContent = value || 'не загружен';
    const upBtn = root.querySelector('[data-scan-upload="' + field + '"]'); if (upBtn) upBtn.innerHTML = value ? 'Заменить файл' : '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Загрузить файл';
  }
}
function bindScanMarks(root, contractId, r, onDone, collectionName) {
  root.querySelectorAll('.cm-scan-mark').forEach(function(a) {
    if (a.__cmBound) return;
    a.__cmBound = true;
    a.addEventListener('click', async function(e) {
      e.preventDefault();
      const field = a.getAttribute('data-scan-kind') === 'act' ? 'act_scan_url' : 'contract_scan_url';
      const nm = a.getAttribute('data-scan-name');
      try { await setScanField(root, collectionName || 'rental_contracts', contractId, r, field, r[field] === nm ? null : nm); if (onDone) await onDone(); }
      catch (err) { cmToast('Не удалось сохранить отметку'); }
    });
  });
}

function bindFileOpenLinks(root) {
  root.querySelectorAll('.cm-file-open').forEach(function(a) {
    if (a.__cmBound) return;
    a.__cmBound = true;
    a.addEventListener('click', async function(e) {
      e.preventDefault();
      const url = a.getAttribute('data-url');
      const original = a.textContent;
      a.textContent = 'Открытие…';
      try {
        const res2 = await fetch(url, { credentials: 'include' });
        const blob = await res2.blob();
        window.open(URL.createObjectURL(blob), '_blank');
      } catch (err) {
        window.open(url, '_blank');
      } finally {
        a.textContent = original;
      }
    });
  });
}

function bindFileDeleteLinks(root, contractId, collectionName, onDone, relation) {
  root.querySelectorAll('.cm-file-delete').forEach(function(a) {
    if (a.__cmBound) return;
    a.__cmBound = true;
    a.addEventListener('click', async function(e) {
      e.preventDefault();
      if (!(await cmConfirm('Удалить этот файл?'))) return;
      const fileId = Number(a.getAttribute('data-file-id'));
      const fileRow = a.closest('.cm-file-row');
      const fileName = fileRow && fileRow.firstElementChild ? fileRow.firstElementChild.textContent : '';
      try {
        const detached = await fetch('/api/' + collectionName + '/' + contractId + '/' + (relation || 'contract_files') + ':remove', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
          body: JSON.stringify([fileId])
        });
        if (!detached.ok) throw new Error('attachment detach failed');
        try {
          if (relation !== 'closing_files' && await crmCanRequest('attachments', 'destroy')) {
            await fetch('/api/attachments:destroy?filterByTk=' + fileId, { method: 'POST', headers: { Authorization: 'Bearer ' + authToken() } });
          }
        } catch (e2) { /* best-effort, ownership scope may block this — detach still succeeded */ }
        logHistory(HIST_TYPE_BY_COLL[collectionName] || 'active', contractId, [{ action: 'file', text: 'Удалён файл: ' + fileName }]);
        try {
          if (relation === 'closing_files') { if (onDone) await onDone(); return; }
          const rec = histPayload(await ctx.api.resource(collectionName).get({ filterByTk: contractId }));
          const clear = {};
          if (rec && rec.contract_scan_url === fileName) clear.contract_scan_url = null;
          if (rec && rec.act_scan_url === fileName) clear.act_scan_url = null;
          if (Object.keys(clear).length) await updateWithHistory(collectionName, contractId, clear);
        } catch (e3) { /* отметка скана останется — её можно снять вручную */ }
        if (onDone) await onDone();
      } catch (e2) {
        cmToast('Не удалось удалить файл');
      }
    });
  });
}

function authToken() {
  try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
}

function escAttr(v) {
  if (v === null || v === undefined) return '';
  return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function cmToast(msg) {
  let el = document.getElementById('cm-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'cm-toast';
    el.style.cssText = 'position:fixed;top:20px;left:50%;transform:translateX(-50%);background:#1f2433;color:#fff;padding:10px 20px;border-radius:6px;font-size:13px;z-index:3000;box-shadow:0 4px 16px rgba(0,0,0,0.25);max-width:80vw;text-align:center;';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(el.__cmToastTimer);
  el.__cmToastTimer = setTimeout(function() { el.style.display = 'none'; }, 3500);
}

const CM_DUPLICATE_NUMBER = 'Этот номер договора уже используется. Укажите другой номер.';
function cmDuplicateNumber(err) {
  const data = err && err.response && err.response.data;
  const entries = [err, data].concat(data && Array.isArray(data.errors) ? data.errors : []);
  return entries.some(function(e) {
    return e && (e.code === 'KN_CONTRACT_NUMBER_EXISTS' || e.message === CM_DUPLICATE_NUMBER || e === CM_DUPLICATE_NUMBER);
  });
}
function cmSaveFailure(err, statusEl, fallback) {
  const duplicate = cmDuplicateNumber(err);
  if (statusEl) {
    statusEl.textContent = duplicate ? CM_DUPLICATE_NUMBER : 'Не удалось сохранить';
    statusEl.style.color = '#c23b3b';
  }
  if (duplicate) cmToast(CM_DUPLICATE_NUMBER);
  else if (fallback) cmToast(fallback);
}
function cmConfirm(msg) {
  return new Promise(function(resolve) {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:3001;display:flex;align-items:center;justify-content:center;';
    overlay.innerHTML = '<div style="background:#fff;border-radius:8px;padding:22px;max-width:380px;box-shadow:0 8px 28px rgba(0,0,0,0.22);">'
      + '<div style="font-size:14px;color:#1f2433;margin-bottom:20px;line-height:1.5;">' + esc(msg) + '</div>'
      + '<div style="display:flex;gap:10px;justify-content:flex-end;">'
      + '<button id="cm-confirm-no" style="border:1px solid #c3cad8;background:#fff;color:#1f2433;border-radius:6px;padding:6px 16px;font-size:13px;cursor:pointer;">Отмена</button>'
      + '<button id="cm-confirm-yes" style="border:none;background:#1c2d58;color:#fff;border-radius:6px;padding:6px 16px;font-size:13px;cursor:pointer;">Да</button>'
      + '</div></div>';
    document.body.appendChild(overlay);
    overlay.querySelector('#cm-confirm-yes').addEventListener('click', function() { overlay.remove(); resolve(true); });
    overlay.querySelector('#cm-confirm-no').addEventListener('click', function() { overlay.remove(); resolve(false); });
  });
}

// выбор варианта: resolve(value) или null при «Отмена»
function cmChoice(msg, options) {
  return new Promise(function(resolve) {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:3001;display:flex;align-items:center;justify-content:center;padding:16px;';
    overlay.innerHTML = '<div style="background:#fff;border-radius:8px;padding:22px;max-width:420px;width:100%;box-shadow:0 8px 28px rgba(0,0,0,0.22);">'
      + '<div style="font-size:14px;color:#1f2433;margin-bottom:16px;line-height:1.5;">' + esc(msg) + '</div>'
      + '<div style="display:flex;flex-direction:column;gap:8px;">' + options.map(function(o, i) {
          return '<button data-i="' + i + '" style="border:1px solid ' + (i === 0 ? '#1c2d58' : '#c3cad8') + ';background:' + (i === 0 ? '#1c2d58' : '#fff') + ';color:' + (i === 0 ? '#fff' : '#1f2433') + ';border-radius:6px;padding:8px 14px;font-size:13.5px;cursor:pointer;text-align:left;">' + esc(o.label) + '</button>';
        }).join('')
      + '<button data-i="-1" style="border:none;background:transparent;color:#5b6478;padding:6px;font-size:13px;cursor:pointer;">Отмена</button></div></div>';
    document.body.appendChild(overlay);
    overlay.querySelectorAll('[data-i]').forEach(function(b) {
      b.addEventListener('click', function() { const i = Number(b.getAttribute('data-i')); overlay.remove(); resolve(i < 0 ? null : options[i].value); });
    });
  });
}
const SCAN_CHOICES = [{ value: 'contract_scan_url', label: 'Скан подписанного договора' }, { value: 'act_scan_url', label: 'Скан подписанного акта' }, { value: '', label: 'Другой документ' }];
// обычный договор в оформлении (черновик/формирующийся, не срочный) — документы как в форме Pyrus «Новый Договор Аренды/Субаренды»:
// сканы пишутся в поле договора, остальные — меткой в начале имени файла
const PYRUS_DOC_CHOICES = [SCAN_CHOICES[0], SCAN_CHOICES[1],
  { value: 'doc:Таблица комнат', label: 'Таблица комнат' }, { value: 'doc:Контур помещения', label: 'Контур помещения' },
  { value: 'doc:Реквизиты арендатора', label: 'Реквизиты арендатора' }, { value: 'doc:Финальный договор', label: 'Финальный договор (DOC / PDF)' },
  { value: 'doc:Финальный акт', label: 'Финальный акт (DOC / PDF)' }, { value: 'doc:Счёт', label: 'Выставленный счёт' },
  { value: '', label: 'Другой документ' }];

async function createNotification(userId, contractId, title, text, source, channel) {
  try {
    if (!(await crmCanRequest('contract_notifications', 'create'))) return;
    await ctx.api.request({
      url: 'contract_notifications:create',
      method: 'post',
      skipNotify: true,
      data: {
        user_id: userId,
        contract_id: contractId,
        title: title,
        text: text,
        is_read: false,
        source: source || 'active',
        channel: channel || 'status',
        created_at: new Date().toISOString()
      }
    });
  } catch (e) { /* best-effort, notification failure must not block the main action */ }
}

// Открытие карточки договора = прочитано: гасим подсветку и соответствующие уведомления в колокольчике,
// не дожидаясь, пока пользователь сам откроет и прочитает их там.
async function markContractNotificationsRead(source, id) {
  try {
    const r = await fetch('/api/myInAppMessages:list?filter[status]=unread&pageSize=200', {
      headers: { Authorization: 'Bearer ' + authToken() }
    });
    const j = await r.json();
    const list = (j && j.data && j.data.messages) ? j.data.messages : [];
    const re = new RegExp('[?&]open=' + source + ':' + id + '(?:&|$)');
    const mine = list.filter(function(m) { return re.test((m.options && m.options.url) || ''); });
    for (const m of mine) {
      await fetch('/api/notificationInAppMessages:updateMyOwn?filterByTk=' + encodeURIComponent(m.id), {
        method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'read' })
      });
    }
    if (mine.length && window.__cmRefreshNotifRows) window.__cmRefreshNotifRows();
  } catch (e) { /* best-effort: подсветка сама снимется, когда прочитают в колокольчике */ }
}

let __cmCurrentUser = null;
async function getCurrentUser() {
  if (__cmCurrentUser) return __cmCurrentUser;
  try {
    const res = await fetch('/api/auth:check', { headers: { Authorization: 'Bearer ' + authToken() } });
    const data = await res.json();
    const u = (data && data.data) ? data.data : null;
    if (u) {
      const roleNames = (u.roles || []).map(function(r) { return r.name; });
      u.__isAdmin = roleNames.indexOf('admin') !== -1 || roleNames.indexOf('root') !== -1;
    }
    __cmCurrentUser = u;
  } catch (e) { __cmCurrentUser = null; }
  return __cmCurrentUser;
}

async function loadChatMessages(contractId, source) {
  const res = await ctx.api.request({ url: 'contract_chat_messages:list', skipNotify: true, params: {
    filter: { owner_contract_id: contractId, source: source || 'active' },
    appends: ['author', 'attachment'],
    sort: ['-created_at','-id'],
    pageSize: 200
  } });
  const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
  return Array.isArray(payload) ? payload.slice().reverse() : [];
}

function renderChatMessages(container, list, currentUser) {
  if (!list.length) {
    container.innerHTML = '<div class="cm-chat-empty">Пока нет сообщений.<br>Начните переписку по договору.</div>';
    return;
  }
  const meId = currentUser && currentUser.id;
  container.innerHTML = list.map(function(m) {
    const authorName = (m.author && (m.author.nickname || m.author.username)) || 'Пользователь';
    const own = m.author_id === meId;
    const att = m.attachment;
    let attHtml = '';
    if (att) {
      if (isImageMime(att.mimetype)) {
        attHtml = '<img class="cm-att-image" data-att-url="' + esc(att.url) + '" style="min-height:60px;min-width:90px">';
      } else {
        attHtml = '<div class="cm-att-file" data-att-url="' + esc(att.url) + '" data-att-name="' + esc((att.title || 'file') + (att.extname || '')) + '">'
          + '<div class="cm-att-file-icon"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg></div>'
          + '<div><div class="cm-att-file-name">' + esc((att.title || 'file') + (att.extname || '')) + '</div>'
          + '<div class="cm-att-file-size">' + formatBytes(att.size) + '</div></div>'
        + '</div>';
      }
    }
    return '<div class="cm-chat-msg-row' + (own ? ' own' : '') + '">'
      + '<div class="cm-bubble-wrap">'
      + '<div class="cm-chat-msg-avatar" style="background:' + avatarColor(m.author_id) + '">' + esc(initials(authorName)) + '</div>'
      + '<div class="cm-bubble">'
      + (!own ? '<span class="cm-bubble-author">' + esc(authorName) + '</span>' : '')
      + attHtml
      + (m.message ? '<div' + (att ? ' style="margin-top:4px"' : '') + '>' + linkifyText(m.message) + '</div>' : '')
      + '<span class="cm-bubble-time">' + esc(fmtDateTime(m.created_at)) + '</span>'
      + '</div></div></div>';
  }).join('');
  cmHydrateChatImages(container);
  cmWireChatFileOpen(container);
  container.scrollTop = container.scrollHeight;
}

async function loadContractPresenceMap(userIds) {
  if (!userIds || !userIds.length) return {};
  try {
    const res = await ctx.api.resource('chat_presence').list({ filter: { user_id: { '$in': userIds } }, pageSize: 500 });
    const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
    const map = {};
    (Array.isArray(payload) ? payload : []).forEach(function(r) { map[r.user_id] = r.last_seen_at; });
    return map;
  } catch (e) { return {}; }
}
function presenceLabelCM(iso) {
  if (!iso) return 'нет данных';
  const diffSec = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diffSec < 40) return 'в сети';
  return 'был(а) в сети ' + fmtDateTime(iso);
}

function toggleChatInfoPanel(root, contractId, source, members, currentUser) {
  const panel = root.querySelector('#cm-info-panel');
  if (!panel) return;
  if (panel.classList.contains('open')) {
    panel.classList.remove('open');
    return;
  }
  panel.classList.add('open');
  renderChatInfoPanel(root, contractId, source, members, currentUser, 'members');
}

async function renderChatInfoPanel(root, contractId, source, members, currentUser, tab) {
  const panel = root.querySelector('#cm-info-panel');
  if (!panel) return;
  panel.innerHTML = '<div class="cm-info-head"><b>Информация по договору</b><span class="cm-info-close" id="cm-info-close">&times;</span></div>'
    + '<div class="cm-info-tabs">'
    + '<div class="cm-info-tab" data-cm-info-tab="members">Участники</div>'
    + '<div class="cm-info-tab" data-cm-info-tab="media">Медиа</div>'
    + '</div>'
    + '<div class="cm-info-body" id="cm-info-body"></div>';
  panel.querySelector('#cm-info-close').addEventListener('click', function(e) {
    e.stopPropagation();
    panel.classList.remove('open');
  });
  panel.querySelectorAll('[data-cm-info-tab]').forEach(function(el) {
    el.addEventListener('click', function(e) {
      e.stopPropagation();
      renderChatInfoPanel(root, contractId, source, members, currentUser, el.getAttribute('data-cm-info-tab'));
    });
  });
  const activeTabEl = panel.querySelector('[data-cm-info-tab="' + tab + '"]');
  if (activeTabEl) activeTabEl.classList.add('active');

  const body = panel.querySelector('#cm-info-body');
  if (tab === 'media') {
    body.innerHTML = '<div class="cm-media-search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>'
      + '<input id="cm-media-search-input" placeholder="Поиск по файлам"></div>'
      + '<div id="cm-media-list">' + crmLoadingShape('list', 'Загрузка файлов переписки…') + '</div>';
    let withMedia = [];
    try {
      const res = await ctx.api.resource('contract_chat_messages').list({
        filter: { owner_contract_id: contractId, source: source || 'active', attachment_id: { '$ne': null } },
        appends: ['attachment'], sort: ['-created_at'], pageSize: 300
      });
      const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
      withMedia = (Array.isArray(payload) ? payload : []).filter(function(m) { return m.attachment; });
    } catch (e) {}

    function draw(filterText) {
      const listEl = body.querySelector('#cm-media-list');
      if (!listEl) return;
      let items = withMedia;
      if (filterText) {
        items = items.filter(function(m) {
          return ((m.attachment.title || '') + (m.attachment.extname || '')).toLowerCase().indexOf(filterText.toLowerCase()) !== -1;
        });
      }
      if (!items.length) { listEl.innerHTML = '<div class="cm-chat-empty">Файлов не найдено</div>'; return; }
      const images = items.filter(function(m) { return isImageMime(m.attachment.mimetype); });
      const files = items.filter(function(m) { return !isImageMime(m.attachment.mimetype); });
      let html = '';
      if (images.length) {
        html += '<div class="cm-media-grid">' + images.map(function(m) {
          return '<div class="cm-media-thumb" data-att-url="' + esc(m.attachment.url) + '"></div>';
        }).join('') + '</div>';
      }
      if (files.length) {
        html += (images.length ? '<div style="height:10px"></div>' : '') + files.map(function(m) {
          return '<div class="cm-info-file-row" data-att-url="' + esc(m.attachment.url) + '" data-att-name="' + esc((m.attachment.title || 'file') + (m.attachment.extname || '')) + '">'
            + '<div class="cm-info-file-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg></div>'
            + '<div class="cm-info-file-meta"><div class="cm-info-file-name">' + esc((m.attachment.title || 'file') + (m.attachment.extname || '')) + '</div>'
            + '<div class="cm-info-file-size">' + formatBytes(m.attachment.size) + '</div></div>'
          + '</div>';
        }).join('');
      }
      listEl.innerHTML = html;
      listEl.querySelectorAll('.cm-media-thumb[data-att-url]').forEach(async function(el) {
        const url = el.getAttribute('data-att-url');
        try { el.style.backgroundImage = 'url(' + (await cmFetchBlobUrl(url)) + ')'; } catch (e) {}
      });
      listEl.querySelectorAll('.cm-info-file-row, .cm-media-thumb').forEach(function(el) {
        el.addEventListener('click', async function() {
          const url = el.getAttribute('data-att-url');
          const name = el.getAttribute('data-att-name') || 'file';
          try {
            const blobUrl = await cmFetchBlobUrl(url);
            const a = document.createElement('a');
            a.href = blobUrl; a.download = name; a.target = '_blank';
            document.body.appendChild(a); a.click(); a.remove();
          } catch (e) {}
        });
      });
    }
    draw('');
    const searchInput = body.querySelector('#cm-media-search-input');
    if (searchInput) searchInput.addEventListener('input', function(e) { draw(e.target.value); });
  } else {
    body.innerHTML = crmLoadingShape('list', 'Загрузка участников…');
    const list = members || [];
    const memberIds = list.map(function(m) { return m.id; });
    const presence = await loadContractPresenceMap(memberIds);
    body.innerHTML = list.length ? list.map(function(m) {
      const name = m.nickname || m.username || ('#' + m.id);
      const iso = presence[m.id];
      const online = iso && (Date.now() - new Date(iso).getTime()) / 1000 < 40;
      const label = (currentUser && m.id === currentUser.id) ? 'это вы' : presenceLabelCM(iso);
      return '<div class="cm-member-row"><div class="cm-chat-msg-avatar" style="width:38px;height:38px;font-size:13px;background:' + avatarColor(m.id) + '">' + esc(initials(name)) + '</div>'
        + '<div class="cm-member-row-meta"><div class="cm-member-row-name">' + esc(name) + '</div>'
        + '<div class="cm-member-row-status"><span class="cm-status-dot' + (online ? ' online' : '') + '"></span>'
        + '<span class="' + (online ? 'cm-status-online-text' : 'cm-status-offline-text') + '">' + esc(label) + '</span></div></div>'
      + '</div>';
    }).join('') : '<div class="cm-chat-empty">Сотрудники ещё не назначены</div>';
  }
}

async function initChat(contractId, root, currentUser, isMember, contractNumber, state, source) {
  source = source || 'active';
  const chatCol = root.querySelector('#cm-chat-col');
  const messagesEl = root.querySelector('#cm-chat-messages');
  if (!(await crmCanRequest('contract_chat_messages', 'list'))) {
    messagesEl.textContent = 'Переписка недоступна для текущей роли';
    return;
  }
  const canWrite = !!(currentUser && (currentUser.__isAdmin || canManageContractLifecycle(currentUser) || isMember))
    && await crmCanRequest('contract_chat_messages', 'create');

  const chatHead = root.querySelector('#cm-chat-head');
  if (chatHead) {
    chatHead.addEventListener('click', function() {
      toggleChatInfoPanel(root, contractId, source, state.members || [], currentUser);
    });
  }

  const inputWrap = root.querySelector('#cm-chat-input-area');
  if (canWrite) {
    inputWrap.innerHTML = '<div class="cm-chat-input-wrap">'
      + '<input type="file" id="cm-chat-file-input" style="display:none;">'
      + '<button id="cm-chat-attach" class="cm-attach-btn" title="Прикрепить файл"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a5 5 0 01-7.07-7.07l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.19 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg></button>'
      + '<textarea id="cm-chat-textarea" class="cm-chat-textarea" placeholder="Написать сообщение…" rows="1"></textarea>'
      + '<button id="cm-chat-send" class="cm-chat-send" title="Отправить"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 21.5L23 12 2.5 2.5 2.5 10 17 12 2.5 14z"/></svg></button>'
      + '</div>';
  } else {
    inputWrap.innerHTML = '<div class="cm-chat-readonly">Писать могут только сотрудники, добавленные к этому договору</div>';
  }

  let lastThread = null;
  const live = window.crmThreadLive(chatCol, () => loadChatMessages(contractId, source), list => {
    const signature = JSON.stringify(list);
    if (signature === lastThread) return;
    const stick = lastThread === null || messagesEl.scrollHeight - messagesEl.clientHeight - messagesEl.scrollTop < 36;
    const scroll = messagesEl.scrollTop;
    renderChatMessages(messagesEl, list, currentUser);
    messagesEl.scrollTop = stick ? messagesEl.scrollHeight : scroll;
    lastThread = signature;
  }, {failed() {
    if (lastThread === null) messagesEl.textContent = 'Ошибка загрузки чата';
  }});
  function refresh() { return live.refresh(); }

  function notifyOthers(preview) {
    const authorName = currentUser.nickname || currentUser.username || 'Пользователь';
    (state.members || []).forEach(function(m) {
      if (m.id === currentUser.id) return;
      createNotification(m.id, contractId, 'Договор ' + contractNumber, 'Новое сообщение от ' + authorName + ': ' + preview, source, 'contract_chat');
    });
  }

  if (canWrite) {
    const textarea = root.querySelector('#cm-chat-textarea');
    const sendBtn = root.querySelector('#cm-chat-send');
    const attachBtn = root.querySelector('#cm-chat-attach');
    const fileInput = root.querySelector('#cm-chat-file-input');

    async function send() {
      const text = textarea.value.trim();
      if (!text) return;
      sendBtn.disabled = true;
      try {
        await ctx.api.resource('contract_chat_messages').create({
          values: {
            message: text,
            owner_contract_id: contractId,
            author_id: currentUser.id,
            source: source,
            created_at: new Date().toISOString()
          }
        });
        textarea.value = '';
        textarea.style.height = '34px';
        await refresh();
        notifyOthers(text.length > 80 ? text.slice(0, 80) + '…' : text);
      } catch (e) {
        cmToast('Не удалось отправить сообщение');
      } finally {
        sendBtn.disabled = false;
      }
    }

    async function sendFile(file) {
      attachBtn.disabled = true; sendBtn.disabled = true;
      try {
        const attId = await uploadFileGetId(file);
        const caption = textarea.value.trim();
        await ctx.api.resource('contract_chat_messages').create({
          values: {
            message: caption,
            attachment_id: attId,
            owner_contract_id: contractId,
            author_id: currentUser.id,
            source: source,
            created_at: new Date().toISOString()
          }
        });
        textarea.value = ''; textarea.style.height = '34px';
        await refresh();
        notifyOthers(caption || ('📎 ' + file.name));
      } catch (e) {
        cmToast('Не удалось отправить файл');
      } finally {
        attachBtn.disabled = false; sendBtn.disabled = false;
      }
    }

    sendBtn.addEventListener('click', send);
    attachBtn.addEventListener('click', function() { fileInput.click(); });
    fileInput.addEventListener('change', function() {
      if (fileInput.files && fileInput.files[0]) {
        sendFile(fileInput.files[0]);
        fileInput.value = '';
      }
    });
    textarea.addEventListener('keydown', function(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
    textarea.addEventListener('input', function() {
      textarea.style.height = '34px';
      textarea.style.height = Math.min(textarea.scrollHeight, 90) + 'px';
    });
  }

  await refresh();
}

async function loadAllUsers() {
  if (!(await crmCanRequest('users', 'list'))) return [];
  // служебная учётка почтового сервиса — не сотрудник, в списках её не показываем
  const res = await ctx.api.resource('users').list({ fields: ['id', 'nickname', 'username'], pageSize: 100, filter: { username: { $ne: 'mail-service' } } });
  const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
  return Array.isArray(payload) ? payload : [];
}

// ---------- кому слать уведомление по договору ----------
// Только прикреплённым к договору сотрудникам; для «ролевых» событий — только прикреплённым с нужной ролью
// (цена → бухгалтерия, этап → роль следующего этапа). Если нужной роли среди прикреплённых нет — всем прикреплённым.
let cmUserRolesPromise = null;
function userRolesMap() {
  if (!cmUserRolesPromise) {
    cmUserRolesPromise = ctx.api.request({ url: 'users:list', params: { appends: ['roles'], pageSize: 500 }, skipNotify: true }).then(function(res) {
      const map = {};
      (histPayload(res) || []).forEach(function(u) { map[u.id] = (u.roles || []).map(function(r) { return r.name; }); });
      return map;
    }).catch(function() { cmUserRolesPromise = null; return {}; });
  }
  return cmUserRolesPromise;
}
async function membersForRole(members, roleName) {
  members = members || [];
  const map = await userRolesMap();
  const withRole = members.filter(function(m) { return (map[m.id] || []).indexOf(roleName) !== -1; });
  return withRole.length ? withRole : members;
}

function closeAddPopover(root) {
  const pop = root.querySelector('#cm-add-popover');
  if (pop) pop.classList.remove('open');
}

function renderMembers(root, contractId, members, directory, isAdmin, contractNumber, state, collectionName, notifSource) {
  collectionName = collectionName || 'rental_contracts';
  notifSource = notifSource || 'active';
  const listEl = root.querySelector('#cm-members-list');
  const addBtn = root.querySelector('#cm-members-add-btn');
  const popoverList = root.querySelector('#cm-add-popover-list');

  if (!members.length) {
    listEl.innerHTML = '<div class="cm-members-empty">Ответственные сотрудники ещё не назначены</div>';
  } else {
    listEl.innerHTML = members.map(function(u) {
      const name = u.nickname || u.username || ('#' + u.id);
      return '<span class="cm-member-chip" data-user-id="' + u.id + '">'
        + '<span class="cm-member-avatar" style="background:' + avatarColor(u.id) + '">' + esc(initials(name)) + '</span>'
        + esc(name)
        + (isAdmin ? '<button class="cm-member-remove" data-remove-id="' + u.id + '" title="Убрать из договора">✕</button>' : '')
        + '</span>';
    }).join('');
  }

  if (!isAdmin) {
    addBtn.style.display = 'none';
    return;
  }
  addBtn.style.display = '';

  const memberIds = members.map(function(m) { return m.id; });
  const allUsers = directory.users;
  const available = allUsers ? allUsers.filter(function(u) { return memberIds.indexOf(u.id) === -1; }) : [];
  addBtn.disabled = false;

  if (!allUsers) {
    popoverList.innerHTML = crmLoadingShape('list', 'Загрузка сотрудников…');
  } else if (!available.length) {
    popoverList.innerHTML = '<div class="cm-add-popover-empty">Все сотрудники уже добавлены</div>';
  } else {
    popoverList.innerHTML = available.map(function(u) {
      const name = u.nickname || u.username || ('#' + u.id);
      return '<div class="cm-add-popover-item" data-add-id="' + u.id + '">'
        + '<span class="cm-member-avatar" style="background:' + avatarColor(u.id) + '">' + esc(initials(name)) + '</span>'
        + esc(name) + '</div>';
    }).join('');
  }

  listEl.querySelectorAll('.cm-member-remove').forEach(function(btn) {
    btn.addEventListener('click', async function(e) {
      e.stopPropagation();
      const uid = btn.getAttribute('data-remove-id');
      btn.disabled = true;
      try {
        // The same directory supplies audit names, but only a real remove
        // action pays for this lookup if the picker was never opened.
        const users = await directory.read().catch(function() { return []; });
        if (!cmCardLive(root)) return;
        await fetch('/api/' + collectionName + '/' + contractId + '/contract_members:remove', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
          body: JSON.stringify([Number(uid)])
        });
        logHistory(HIST_TYPE_BY_COLL[collectionName] || 'active', contractId, [{ action: 'member', text: 'Сотрудник убран из договора: ' + userNameById(users, uid) }]);
        await refreshMembers(root, contractId, directory, isAdmin, contractNumber, state, collectionName, notifSource);
      } catch (e2) {
        cmToast('Не удалось убрать сотрудника');
        btn.disabled = false;
      }
    });
  });

  popoverList.querySelectorAll('.cm-add-popover-item').forEach(function(item) {
    item.addEventListener('click', async function() {
      const uid = item.getAttribute('data-add-id');
      if (!cmCardLive(root)) return;
      try {
        await fetch('/api/' + collectionName + '/' + contractId + '/contract_members:add', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
          body: JSON.stringify([Number(uid)])
        });
        createNotification(Number(uid), contractId, 'Договор ' + contractNumber, 'Вас добавили к договору ' + contractNumber, notifSource, 'assigned');
        logHistory(HIST_TYPE_BY_COLL[collectionName] || 'active', contractId, [{ action: 'member', text: 'Сотрудник добавлен к договору: ' + userNameById(allUsers, uid) }]);
        await refreshMembers(root, contractId, directory, isAdmin, contractNumber, state, collectionName, notifSource);
        closeAddPopover(root);      // список не должен оставаться открытым поверх карточки
      } catch (e2) {
        cmToast('Не удалось добавить сотрудника');
      }
    });
  });
}

async function refreshMembers(root, contractId, directory, isAdmin, contractNumber, state, collectionName, notifSource) {
  collectionName = collectionName || 'rental_contracts';
  const res = await ctx.api.resource(collectionName).get({ filterByTk: contractId, appends: ['contract_members'] });
  const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  if (!cmCardLive(root)) return [];
  if (state) state.members = r.contract_members || [];
  renderMembers(root, contractId, r.contract_members || [], directory, isAdmin, contractNumber, state, collectionName, notifSource);
  return r.contract_members || [];
}

function cmMemberDirectory(root, currentUser) {
  let pending = null;
  const directory = { users: null, read: function() {
    if (!cmCardLive(root)) return Promise.resolve([]);
    if (directory.users) return Promise.resolve(directory.users);
    if (pending) return pending;
    const job = Promise.resolve().then(async function() {
      if (!cmCardLive(root)) return [];
      let users;
      if (canManageContractLifecycle(currentUser)) {
        const employees = histPayload(await ctx.api.resource('crm_employees').list({
          fields: ['user_id', 'full_name'], filter: { status: { $ne: 'fired' }, user_id: { $ne: null } }, paginate: false, sort: ['full_name']
        }));
        users = employees.map(function(employee) { return { id: Number(employee.user_id), nickname: employee.full_name }; });
      } else {
        users = await loadAllUsers();
      }
      if (!cmCardLive(root)) return [];
      directory.users = users;
      return users;
    }).finally(function() { if (pending === job) pending = null; });
    pending = job;
    return job;
  } };
  return directory;
}

function initMembers(contractId, root, initialMembers, isAdmin, contractNumber, state, collectionName, notifSource, currentUser) {
  const directory = cmMemberDirectory(root, currentUser);
  renderMembers(root, contractId, initialMembers, directory, isAdmin, contractNumber, state, collectionName, notifSource);

  const addBtn = root.querySelector('#cm-members-add-btn');
  const popover = root.querySelector('#cm-add-popover');
  if (!isAdmin) return;

  addBtn.addEventListener('click', async function(e) {
    e.stopPropagation();
    if (!cmCardLive(root) || !popover.classList.toggle('open')) return;
    const popoverList = root.querySelector('#cm-add-popover-list');
    if (!directory.users && !popoverList.querySelector('[data-kn-sk]')) popoverList.innerHTML = crmLoadingShape('list', 'Загрузка сотрудников…');
    try {
      await directory.read();
      if (!cmCardLive(root) || !popover.classList.contains('open')) return;
      renderMembers(root, contractId, (state && state.members) || initialMembers, directory, isAdmin, contractNumber, state, collectionName, notifSource);
    } catch (e2) {
      if (cmCardLive(root) && popover.classList.contains('open')) {
        popoverList.textContent = 'Не удалось загрузить сотрудников. Закройте и откройте список снова.';
      }
    }
  });
  root.addEventListener('click', function(e) {
    if (!popover.contains(e.target) && e.target !== addBtn) {
      popover.classList.remove('open');
    }
  });
}


// ---------- правила ввода, нормализация и валидация ----------
const FIELD_RULES = {
  area_sqm: { kind: 'decimal' },
  rent_per_sqm: { kind: 'money' }, utility_per_sqm: { kind: 'money' },
  base_rent_per_sqm: { kind: 'money' }, base_rent_amount: { kind: 'money' },
  base_utility_per_sqm: { kind: 'money' }, base_utility_amount: { kind: 'money' }, base_deposit_amount: { kind: 'money' },
  deposit_amount: { kind: 'money' }, rent_amount: { kind: 'money' }, utility_amount: { kind: 'money' }, total_amount: { kind: 'money' },
  inn: { kind: 'inn' }, bank_account: { kind: 'account' }, corr_account: { kind: 'account' }, bik: { kind: 'bik' },
  phone: { kind: 'phone' }, email: { kind: 'email' },
  passport: { kind: 'passport' }, passport_issued: { kind: 'passport_issued' },
  tenant_fio: { kind: 'fio' }, contact_person: { kind: 'fio' },
  avito_url: { kind: 'url' }, cian_url: { kind: 'url' }, other_url: { kind: 'url' }
};

function digitsOnly(s) { return String(s === null || s === undefined ? '' : s).replace(/\D/g, ''); }
function escRaw(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function sanitizeFio(v) { return String(v).replace(/[^A-Za-zА-Яа-яЁё .'’-]/g, ''); }

function normalizeValue(name, raw) {
  const rule = FIELD_RULES[name];
  let v = (raw === null || raw === undefined) ? '' : String(raw);
  if (!rule) return v;
  switch (rule.kind) {
    case 'decimal': case 'money': return v.replace(/[\s ]/g, '').replace(/\./g, ',');
    case 'inn': case 'bik': case 'account': return digitsOnly(v);
    case 'phone': {
      const d = digitsOnly(v);
      if (d.length <= 1) return '';
      if (d.length === 11 && (d[0] === '7' || d[0] === '8')) return '+7' + d.slice(1);
      if (d.length === 10) return '+7' + d;
      return v.trim();
    }
    case 'email': return v.trim().toLowerCase();
    case 'url': { v = v.trim(); return (v && !/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) ? 'https://' + v : v; }
    case 'fio': return v.trim().replace(/\s+/g, ' ');
    case 'passport': { const d = digitsOnly(v); return d.length === 10 ? d.slice(0, 4) + ' ' + d.slice(4) : v.trim(); }
    case 'passport_issued': return v.trim().replace(/\s+/g, ' ');
  }
  return v;
}

function isContractNumber(name) {
  const rule = FIELD_RULES[name];
  return rule && (rule.kind === 'decimal' || rule.kind === 'money');
}

// значение поля для API: пустое число — null, очищенное пользователем — 0
function toApiValue(name, el) {
  const v = normalizeValue(name, el.value);
  if (name === 'area_lines') { const l = areaLinesOf(v); return l && l.length ? l : null; }   // в форме — JSON строкой, в базе — массив
  if (isContractNumber(name)) {
    if (v === '') return el.__cmClearedNumber ? 0 : null;
    const n = Number(String(v).replace(',', '.'));
    return isFinite(n) ? n : null;
  }
  return v;
}

function innValid(d) {
  const n = function(coef, len) { let s = 0; for (let i = 0; i < len; i++) s += Number(d[i]) * coef[i]; return (s % 11) % 10; };
  if (d.length === 10) return n([2, 4, 10, 3, 5, 9, 4, 6, 8], 9) === Number(d[9]);
  if (d.length === 12) return n([7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 10) === Number(d[10]) && n([3, 7, 2, 4, 10, 3, 5, 9, 4, 6, 8], 11) === Number(d[11]);
  return false;
}
function accountChecksumOk(prefix, account) {
  const s = prefix + account;
  const w = [7, 1, 3];
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += (Number(s[i]) * w[i % 3]) % 10;
  return sum % 10 === 0;
}
function formatPhoneDisplay(v) {
  const n = normalizeValue('phone', v);
  if (!/^\+7\d{10}$/.test(n)) return v;
  return '+7 (' + n.slice(2, 5) + ') ' + n.slice(5, 8) + '-' + n.slice(8, 10) + '-' + n.slice(10, 12);
}

// возвращает текст ошибки или '' (значение уже нормализовано)
function validateValue(name, val, el) {
  const rule = FIELD_RULES[name];
  if (!rule || val === '' || val === null || val === undefined) return '';
  switch (rule.kind) {
    case 'decimal': case 'money':
      return /^\d{1,9}(,\d{1,2})?$/.test(val) ? '' : 'только цифры, дробная часть через запятую (не более 2 знаков)';
    case 'inn':
      if (!/^(\d{10}|\d{12})$/.test(val)) return 'ИНН — это 10 или 12 цифр';
      return innValid(val) ? '' : 'некорректный ИНН: не сходится контрольная сумма';
    case 'bik':
      if (!/^\d{9}$/.test(val)) return 'БИК — ровно 9 цифр';
      if (val.slice(0, 2) !== '04') return 'БИК российского банка начинается с 04';
      if (el && el.__bikState === 'bad') return 'БИК не найден в справочнике ЦБ';
      return '';
    case 'account': {
      if (!/^\d{20}$/.test(val)) return 'счёт — ровно 20 цифр';
      const scope = el ? (el.closest('.cm-stage-form') || el.closest('form')) : null;
      const bikEl = scope ? scope.querySelector('[data-field="bik"]') : null;
      const bik = bikEl ? digitsOnly(bikEl.value) : '';
      if (bik.length === 9 && bik.slice(0, 2) === '04') {
        const isCorr = name === 'corr_account';
        const prefix = isCorr ? ('0' + bik.slice(4, 6)) : bik.slice(6, 9);
        if (!accountChecksumOk(prefix, val)) return 'счёт не соответствует указанному БИК: не сходится контрольный ключ';
      }
      return '';
    }
    case 'phone': return /^\+7\d{10}$/.test(val) ? '' : 'введите номер полностью: +7 (XXX) XXX-XX-XX';
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(val) ? '' : 'некорректный адрес почты';
    case 'url': {
      let u = null;
      try { u = new URL(val); } catch (e) { u = null; }
      return (u && (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.indexOf('.') > 0) ? '' : 'некорректная ссылка (нужен адрес вида https://…)';
    }
    case 'fio':
      return /^[A-Za-zА-Яа-яЁё][A-Za-zА-Яа-яЁё .'’-]*$/.test(val) ? '' : 'только буквы, без цифр и символов';
    case 'passport': return /^\d{4} \d{6}$/.test(val) ? '' : 'серия и номер — 10 цифр: 0000 000000';
    case 'passport_issued': {
      const m = /^(\d{2})\.(\d{2})\.(\d{4}), (.+)$/.exec(val);
      if (!m) return 'сначала дата выдачи дд.мм.гггг, затем через запятую — кем выдан';
      const d = new Date(+m[3], +m[2] - 1, +m[1]);
      if (d.getDate() !== +m[1] || d.getMonth() !== +m[2] - 1 || +m[3] < 1900) return 'некорректная дата выдачи';
      if (d > new Date()) return 'дата выдачи в будущем';
      return m[4].trim().length < 3 ? 'укажите, кем выдан' : '';
    }
  }
  return '';
}

const FIELD_LABEL_EXTRA = { closure_termination_mode: 'Вид завершения', closure_documents: 'Закрывающие документы и даты подписания', closure_deposit_action: 'Решение по обеспечительному платежу', closure_deposit_remainder: 'Распределение остатка', closure_deposit_amount: 'Обеспечительный платёж к распределению', closure_deposit_refund: 'Сумма возврата обеспечительного платежа', closure_state: 'Этап закрытия', tenant_fio: 'Контактное лицо', contact_person: 'Контактное лицо', phone: 'Телефон', email: 'Электронная почта', rent_per_sqm: 'Текущая арендная плата за 1 квадратный метр', rent_amount: 'Текущая арендная плата' };
function fieldLabel(name) {
  let label = FIELD_LABEL_EXTRA[name] || name;
  const scan = function(defs) { (defs || []).forEach(function(d) { (d.fields || []).forEach(function(f) { if (f.name === name) label = f.label; }); }); };
  try { scan(STAGE_DEFS); scan(ACTIVE_BLOCK_DEFS); } catch (e) { /* ignore */ }
  return label;
}

function sanitizeInput(el, kind) {
  let v = el.value;
  if (kind === 'decimal' || kind === 'money') {
    v = v.replace(/[^\d.,]/g, '').replace(/\./g, ',');
    const i = v.indexOf(',');
    let ip = i >= 0 ? v.slice(0, i) : v;
    let fp = i >= 0 ? v.slice(i + 1).replace(/,/g, '').slice(0, 2) : '';
    ip = ip.slice(0, 9);
    v = i >= 0 ? ip + ',' + fp : ip;
  } else if (kind === 'inn') v = v.replace(/\D/g, '').slice(0, 12);
  else if (kind === 'fio') v = sanitizeFio(v);
  else if (kind === 'email' || kind === 'url') v = v.replace(/\s/g, '');
  if (v !== el.value) el.value = v;
}

const DATE_ATTRS = ' min="1900-01-01" max="2099-12-31"';
function dateProblem(v) {
  if (!v) return '';
  const m = /^(\d{4})-\d{2}-\d{2}$/.exec(v);
  return m && +m[1] >= 1900 && +m[1] <= 2099 ? '' : 'некорректная дата — год из 4 цифр, от 1900 до 2099';
}
function validateElement(el, strict) {
  const name = el.getAttribute('data-field');
  if (el.type === 'date') { const dp = dateProblem(el.value); if (dp) { el.style.borderColor = '#c23b3b'; return dp; } el.style.borderColor = ''; }
  if (name === 'object_name') {
    const value = String(el.value || '').trim();
    if (!value) return !strict && el.closest('#draft-modal-root') ? '' : 'выберите объект из списка';
    if (el.__cmObjectState !== 'ready') return el.__cmObjectState === 'error' ? 'справочник не загружен — нажмите на поле, чтобы повторить' : 'дождитесь загрузки списка объектов';
    return (el.__cmObjectNames || []).indexOf(value) !== -1 ? '' : 'выберите объект из списка или добавьте через «＋ Добавить объект»';
  }
  if (!FIELD_RULES[name]) return '';
  const norm = normalizeValue(name, el.value);
  if (!strict && norm === el.__origNorm) return '';
  return validateValue(name, norm, el);
}
function showFieldState(el) {
  const err = validateElement(el, false);
  el.__cmErr = err;
  el.style.borderColor = err ? '#c23b3b' : (el.__bikState === 'ok' ? '#2f7d4f' : '');
  if (el.__cmMsg && el.getAttribute('data-field') !== 'bik') el.__cmMsg.textContent = err ? '✗ ' + err : '';
}
function revalidateAccounts(scope) {
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('[data-field="bank_account"],[data-field="corr_account"]').forEach(function(a) { if (a.__cmRules) showFieldState(a); });
}
function validateForm(formEl, strict) {
  if (!formEl) return null;
  const invalidAreas = formEl.querySelector('[data-al-invalid="1"]');
  if (invalidAreas) return { el: invalidAreas.querySelector('[data-al-area]') || invalidAreas, name: 'area_lines', msg: 'Проверьте площади и ставки: некорректную строку нельзя сохранить' };
  const els = formEl.querySelectorAll('[data-field]');
  for (let i = 0; i < els.length; i++) {
    const err = validateElement(els[i], strict);
    if (err) {
      const name = els[i].getAttribute('data-field');
      showFieldState(els[i]);
      return { el: els[i], name: name, msg: fieldLabel(name) + ': ' + err };
    }
  }
  return null;
}
function invalidFieldNames(formEl) {
  const names = [];
  if (!formEl) return names;
  if (formEl.querySelector('[data-al-invalid="1"]')) names.push('area_lines');
  formEl.querySelectorAll('[data-field]').forEach(function(el) { if (validateElement(el, false)) names.push(el.getAttribute('data-field')); });
  return names;
}

// всё, что под полем ввода (ошибки, подсказки), — в один общий блок: строка формы остаётся из трёх рядов сетки
function tidyFieldRows(scope) {
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll('.cm-field-row').forEach(function(row) {
    const input = row.querySelector(':scope > .cm-field-input');
    if (!input) return;
    let foot = row.querySelector(':scope > .cm-field-foot');
    let n = input.nextElementSibling;
    while (n) {
      const next = n.nextElementSibling;
      if (n !== foot && !n.classList.contains('cm-combo-list')) {
        if (!foot) { foot = document.createElement('div'); foot.className = 'cm-field-foot'; row.appendChild(foot); }
        foot.appendChild(n);
      }
      n = next;
    }
  });
}
// таблица строк «площадь × ставка» (форма договора и период «Дополнительных расчётов»):
// body — контейнер, initial — строки, onChange(строки) — после каждого изменения. В расчёт идут только правильно введённые числа (до сотых)
function mountAreaLinesEditor(body, initial, onChange) {
  let utility = (initial || []).some(function(l) { return l.utility_rate !== undefined && l.utility_rate !== null; });
  let lines = (initial || []).map(function(l) { return { area: fixed2Input(l.area), rate: fixed2Input(l.rate), utility_rate: fixed2Input(l.utility_rate) }; });
  if (!lines.length) lines = [{ area: '', rate: '', utility_rate: '' }];
  const okNum = function(v) { return /^\d{1,9}(,\d{1,2})?$/.test(String(v)); };
  function valid() {
    const entered = lines.filter(function(l) { return l.area || l.rate || (utility && l.utility_rate); });
    if (entered.some(function(l) { return !okNum(l.area) || !(numOf(l.area) > 0) || (l.rate && !okNum(l.rate)) || (utility && l.utility_rate && !okNum(l.utility_rate)); })) return [];
    return entered.map(function(l) { const row = { area: numOf(l.area), rate: numOf(l.rate) || 0 }; if (utility) row.utility_rate = numOf(l.utility_rate) || 0; return row; });
  }
  function sum(l, key) { return okNum(l.area) && numOf(l.area) > 0 && (!l[key] || okNum(l[key])) ? formatNum(mulMoney(numOf(l[key]) || 0, numOf(l.area))) + ' ₽' : '—'; }
  function commit() {
    const v = valid(), t = areaLinesTotals(v);
    const fa = body.querySelector('[data-al-foot="area"]'), fr = body.querySelector('[data-al-foot="rent"]'), fu = body.querySelector('[data-al-foot="utility"]');
    if (fa) fa.textContent = v.length ? 'Итого ' + formatNum(t.area) + ' м²' : 'Итого —';
    if (fr) fr.textContent = v.length ? formatNum(t.rent) + ' ₽' : '—';
    if (fu) fu.textContent = v.length ? formatNum(t.utility || 0) + ' ₽' : '—';
    if (onChange) onChange(v, !v.length);
  }
  function render() {
    body.innerHTML = '<label class="cm-field-checkbox" style="margin-top:10px;"><input type="checkbox" data-al-utility-on' + (utility ? ' checked' : '') + '> Эксплуатационный сбор отдельно по каждой площади</label><div class="cm-areas-scroll"><div class="cm-al-table' + (utility ? ' cm-al-utility' : '') + '">'
      + '<div class="cm-al-head">Площадь, м²</div><div class="cm-al-head">Аренда, ₽/м² в месяц</div><div class="cm-al-head num">Аренда в месяц</div>'
      + (utility ? '<div class="cm-al-head">Эксплуатация, ₽/м² в месяц</div><div class="cm-al-head num">Сбор в месяц</div>' : '') + '<div></div>'
      + lines.map(function(l, i) {
        return '<div class="cm-al-row"><label class="cm-al-entry" data-al-label="Площадь, м²">'
          + '<input type="text" aria-label="Площадь строки ' + (i + 1) + '" class="cm-field-input" inputmode="decimal" data-al-area="' + i + '" placeholder="0,00" value="' + escAttr(l.area) + '"></label>'
          + '<label class="cm-al-entry" data-al-label="Аренда, ₽/м² в месяц"><input type="text" aria-label="Ставка аренды строки ' + (i + 1) + '" class="cm-field-input" inputmode="decimal" data-al-rate="' + i + '" placeholder="0,00" value="' + escAttr(l.rate) + '"></label>'
          + '<div class="cm-al-sum" data-al-label="Аренда в месяц" data-al-sum="' + i + '">' + esc(sum(l, 'rate')) + '</div>'
          + (utility ? '<label class="cm-al-entry" data-al-label="Эксплуатационный сбор, ₽/м² в месяц"><input type="text" aria-label="Ставка эксплуатации строки ' + (i + 1) + '" class="cm-field-input" inputmode="decimal" data-al-utility="' + i + '" placeholder="0,00" value="' + escAttr(l.utility_rate) + '"></label><div class="cm-al-sum" data-al-label="Сбор в месяц" data-al-usum="' + i + '">' + esc(sum(l, 'utility_rate')) + '</div>' : '')
          + (lines.length > 1 ? '<a href="#" class="cm-al-del" data-al-del="' + i + '" title="Убрать площадь" aria-label="Убрать площадь ' + (i + 1) + '">✕</a>' : '<div></div>') + '</div>';
      }).join('') + '<div class="cm-al-line"></div><div class="cm-al-foot" data-al-foot="area"></div><div></div><div class="cm-al-foot num" data-al-label="Всего аренда в месяц" data-al-foot="rent"></div>'
      + (utility ? '<div></div><div class="cm-al-foot num" data-al-label="Всего сбор в месяц" data-al-foot="utility"></div>' : '') + '<div></div></div></div><div class="cm-derived-hint">Пустая ставка означает 0. Для сохранения укажите корректную площадь и неотрицательные ставки во всех заполненных строках.</div>'
      + '<button type="button" class="cm-upload-btn" data-al-add style="margin-top:8px;font-size:12px;">＋ Площадь</button>';
    body.querySelector('[data-al-utility-on]').addEventListener('change', function(e) { utility = e.target.checked; render(); });
    body.querySelectorAll('[data-al-area],[data-al-rate],[data-al-utility]').forEach(function(inp) {
      const i = Number(inp.getAttribute('data-al-area') || inp.getAttribute('data-al-rate') || inp.getAttribute('data-al-utility')), k = inp.hasAttribute('data-al-area') ? 'area' : inp.hasAttribute('data-al-rate') ? 'rate' : 'utility_rate';
      inp.addEventListener('input', function() {
        lines[i][k] = inp.value.replace(/[\s ]/g, '').replace(/\./g, ',');
        inp.style.borderColor = lines[i][k] && !okNum(lines[i][k]) ? '#c23b3b' : '';
        body.querySelector('[data-al-sum="' + i + '"]').textContent = sum(lines[i], 'rate');
        const u = body.querySelector('[data-al-usum="' + i + '"]'); if (u) u.textContent = sum(lines[i], 'utility_rate');
        commit();
      });
      inp.addEventListener('blur', function() { if (okNum(lines[i][k])) { lines[i][k] = fixed2Input(lines[i][k]); inp.value = lines[i][k]; } });
    });
    body.querySelectorAll('[data-al-del]').forEach(function(a) { a.addEventListener('click', function(e) { e.preventDefault(); lines.splice(Number(a.getAttribute('data-al-del')), 1); render(); }); });
    body.querySelector('[data-al-add]').addEventListener('click', function(e) { e.preventDefault(); lines.push({ area: '', rate: '', utility_rate: '' }); render(); });
    commit();
  }
  render();
  return { valid: valid };
}
// «Несколько площадей» в форме договора: галочка заменяет поля площади и ставки таблицей строк.
// Итог (площадь, арендная плата) пишется при сохранении (areaLinesUpdates); здесь — ввод и показ итога.
function wireAreaLines(scope) {
  scope.querySelectorAll('[data-al]').forEach(function(box) {
    if (box.__cmAl) return;
    box.__cmAl = true;
    const hidden = box.querySelector('[data-field="area_lines"]'), on = box.querySelector('[data-al-on]'), body = box.querySelector('[data-al-body]');
    const form = box.closest('.cm-stage-form') || box.parentNode;
    const modal = box.closest('#contract-modal-root') || box.closest('#forming-modal-root') || form;
    const quick = form.getAttribute('data-stage') === 'quick';
    function rowOf(name, scopeEl) { const el = scopeEl.querySelector('[data-field="' + name + '"]') || (form.getAttribute('data-active-form') === 'areas' ? modal.querySelector('[data-field="' + name + '"]') : null); return el ? { el: el, row: el.closest('.cm-field-row') } : null; }
    function setMode(multi) {
      // площадь и ставка за метр — заменяются таблицей; в быстром договоре сумму можно поправить вручную
      ['area_sqm', 'rent_per_sqm', 'base_rent_per_sqm'].forEach(function(n) { const x = rowOf(n, form); if (x && x.row) x.row.style.display = multi ? 'none' : ''; });
      ['rent_amount', 'base_rent_amount'].forEach(function(n) {
        modal.querySelectorAll('[data-field="' + n + '"]').forEach(function(el) {
          el.readOnly = multi && !quick; el.classList.toggle('cm-field-calc', multi && !quick);
          const row = el.closest('.cm-field-row'); if (!row) return;
          let h = row.querySelector('.cm-al-hint');
          if (multi && !h) { h = document.createElement('div'); h.className = 'cm-derived-hint cm-al-hint'; h.textContent = quick ? 'Сумма рассчитана по площадям, её можно изменить' : 'Считается по площадям'; row.appendChild(h); }
          if (!multi && h) h.remove();
        });
      });
      body.style.display = multi ? '' : 'none';
    }
    function changed(v, invalid) {
      box.setAttribute('data-al-invalid', on.checked && invalid ? '1' : '0');
      if (on.checked && invalid) return;
      hidden.value = on.checked && v.length ? JSON.stringify(v) : '';
      fireInput(hidden); fireChange(hidden);
      const utility = on.checked && areaLinesTotals(v).utility !== null;
      ['utility_per_sqm', 'base_utility_per_sqm'].forEach(function(n) { const x = rowOf(n, form); if (x && x.row) x.row.style.display = utility ? 'none' : ''; });
      ['utility_amount', 'base_utility_amount'].forEach(function(n) { modal.querySelectorAll('[data-field="' + n + '"]').forEach(function(el) { el.readOnly = utility; el.classList.toggle('cm-field-calc', utility); }); });
      if (!on.checked || !v.length) return;
      // сразу показать итог в полях договора (сохраняется он всё равно из площадей)
      const t = areaLinesTotals(v), a = rowOf('area_sqm', form);
      if (a) a.el.value = fixed2Input(t.area);
      ['rent_amount', 'base_rent_amount'].forEach(function(n) { modal.querySelectorAll('[data-field="' + n + '"]').forEach(function(el) { el.value = fixed2Input(t.rent); }); });
      ['rent_per_sqm', 'base_rent_per_sqm'].forEach(function(n) { const x = rowOf(n, form); if (x) x.el.value = ''; });
      if (t.utility !== null) {
        ['utility_amount', 'base_utility_amount'].forEach(function(n) { modal.querySelectorAll('[data-field="' + n + '"]').forEach(function(el) { el.value = fixed2Input(t.utility); }); });
        ['utility_per_sqm', 'base_utility_per_sqm'].forEach(function(n) { const x = rowOf(n, form); if (x) x.el.value = ''; });
      }
    }
    on.addEventListener('change', function() {
      let init = areaLinesOf(hidden.value) || [];
      if (on.checked && !init.length) {
        // первая строка — из текущих площади и ставки
        const a = rowOf('area_sqm', form), p = rowOf('rent_per_sqm', form) || rowOf('base_rent_per_sqm', form);
        init = [{ area: a && a.el.value ? a.el.value : '', rate: p && p.el.value ? p.el.value : '' }, { area: '', rate: '' }];
      }
      setMode(on.checked);
      if (on.checked) mountAreaLinesEditor(body, init, changed); else changed([]);
    });
    setMode(on.checked);
    if (on.checked) mountAreaLinesEditor(body, areaLinesOf(hidden.value) || [], changed);
  });
}
// паспорт: «0000 000000»; «когда и кем выдан»: «дд.мм.гггг, кем выдан» — точки и запятая после года ставятся сами
// (при стирании запятую не возвращаем, иначе её не удалить); правим значение, только пока вводится дата, — курсор в тексте не прыгает
function formatPassportInput(el, kind, inserting) {
  let nv;
  if (kind === 'passport') {
    const d = el.value.replace(/\D/g, '').slice(0, 10);
    nv = d.length > 4 ? d.slice(0, 4) + ' ' + d.slice(4) : d;
  } else {
    const m = /^([\d.\s,]*)([\s\S]*)$/.exec(el.value);
    const d = m[1].replace(/\D/g, '').slice(0, 8), rest = m[2].replace(/^\s+/, '');
    if (!d) return;
    let date = d.slice(0, 2) + (d.length > 2 ? '.' + d.slice(2, 4) : '') + (d.length > 4 ? '.' + d.slice(4) : '');
    if (d.length === 2 && inserting && !rest) date += '.';
    if (d.length === 4 && inserting && !rest) date += '.';
    nv = d.length === 8 && (rest || inserting) ? date + ', ' + rest : date + (rest ? ' ' + rest : '');
  }
  if (nv !== el.value) el.value = nv;
}
function wireFieldRules(formEl) {
  if (!formEl) return;
  wireAreaLines(formEl);
  formEl.querySelectorAll('[data-field]').forEach(function(el) {
    const name = el.getAttribute('data-field');
    const rule = FIELD_RULES[name];
    if (!rule || el.__cmRules) return;
    el.__cmRules = true;
    if ((rule.kind === 'decimal' || rule.kind === 'money') && el.value.trim()) el.value = fixed2Input(el.value);
    el.__origNorm = normalizeValue(name, el.value);
    const kind = rule.kind;
    el.setAttribute('autocomplete', 'off');
    el.spellcheck = false;
    if (kind === 'decimal' || kind === 'money') el.setAttribute('inputmode', 'decimal');
    else if (kind === 'inn' || kind === 'bik' || kind === 'account') el.setAttribute('inputmode', 'numeric');
    else if (kind === 'phone') el.setAttribute('inputmode', 'tel');
    if (kind === 'phone' && el.value) el.value = formatPhoneDisplay(el.value);
    if (el.getAttribute('data-mask') === 'bankaccount' && el.value) formatBankAccountInput(el);
    if (kind === 'passport' || kind === 'passport_issued') {
      el.setAttribute('inputmode', kind === 'passport' ? 'numeric' : 'text');
      if (el.value) formatPassportInput(el, kind, true);
      el.addEventListener('input', function(e) { formatPassportInput(el, kind, !e.inputType || e.inputType.indexOf('insert') === 0); });
    }
    const msg = document.createElement('div');
    msg.className = 'cm-field-msg';
    el.parentNode.appendChild(msg);
    el.__cmMsg = msg;
    el.addEventListener('input', function() {
      const wasEmpty = el.value === '';
      sanitizeInput(el, kind);
      if (isContractNumber(name)) {
        const value = normalizeValue(name, el.value);
        if (value && !validateValue(name, value, el)) el.__cmHadNumber = true;
        el.__cmClearedNumber = wasEmpty && (el.__cmHadNumber || !!el.__origNorm);
      }
      showFieldState(el);
    });
    el.addEventListener('blur', function() {
      if (el.value === '' && el.__cmClearedNumber) el.value = '0';
      if (kind === 'url' && el.value.trim()) el.value = normalizeValue(name, el.value);
      if ((kind === 'decimal' || kind === 'money') && /^\d+(,\d{0,2})?$/.test(el.value.trim())) el.value = fixed2Input(el.value);
      showFieldState(el);
    });
  });
  tidyFieldRows(formEl);
}

function linkHtml(v) {
  if (v === null || v === undefined || v === '') return '—';
  const s = String(v).trim();
  let u = null;
  try { u = new URL(s); } catch (e) { u = null; }
  if (u && (u.protocol === 'http:' || u.protocol === 'https:')) {
    return '<a href="' + escAttr(s) + '" target="_blank" rel="noopener noreferrer" style="color:#1c2d58;word-break:break-all;">' + escRaw(s) + '</a>';
  }
  return esc(v);
}
function linkifyText(v) {
  if (v === null || v === undefined || v === '') return '—';
  const s = String(v);
  const re = /https?:\/\/[^\s<>"']+/g;
  let out = '', last = 0, m;
  while ((m = re.exec(s))) {
    let url = m[0], tail = '';
    const t = url.match(/[.,;:!?)\]]+$/);
    if (t) { tail = t[0]; url = url.slice(0, url.length - tail.length); }
    out += escRaw(s.slice(last, m.index))
      + '<a href="' + escAttr(url) + '" target="_blank" rel="noopener noreferrer" style="color:#1c2d58;word-break:break-all;">' + escRaw(url) + '</a>'
      + escRaw(tail);
    last = m.index + m[0].length;
  }
  return out + escRaw(s.slice(last));
}


// ---------- история изменений ----------
const HIST_TYPE_BY_COLL = { rental_contracts: 'active', forming_contracts: 'forming', completed_contracts: 'completed', draft_contracts: 'draft' };
const HIST_SKIP = { current_stage: 1, id: 1, last_activity_at: 1, total_amount_manual: 1 };
function histPayload(res) {
  const p = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  return p;
}
function histVal(v, field) {
  if (field === 'closure_termination_mode') return { unilateral: 'Одностороннее', bilateral: 'Двустороннее' }[v] || '';
  if (field === 'closure_deposit_remainder') return { retain: 'Не возвращается', rent: 'В счёт аренды' }[v] || '';
  if (field === 'closure_deposit_action') { const action = CLOSING_DEPOSIT_ACTIONS.find(function(a) { return a[0] === v; }); return action ? action[1] : ''; }
  if (field === 'closure_state') return { pending: 'Закрытие документов', archived: 'Архив' }[v] || '';
  if (field === 'closure_documents') return (v || []).map(function(d) { const kind = CLOSING_DOC_KINDS.find(function(k) { return k[0] === d.kind; }); return (kind ? kind[1] : d.kind || 'Документ') + ' #' + d.file_id + ' · ' + (d.signed_on || 'без даты подписания'); }).join('; ');
  if (v === null || v === undefined) return '';
  if (v === true) return 'Да';
  if (v === false) return 'Нет';
  if (Array.isArray(v)) return areaLinesText(v);   // площади и ставки
  return String(v);
}
function userNameById(users, uid) {
  const u = (users || []).find(function(x) { return String(x.id) === String(uid); });
  return u ? (u.nickname || u.username || ('#' + uid)) : ('#' + uid);
}
function contactSummary(c) {
  return [c.name, c.position, c.phone ? formatPhoneDisplay(c.phone) : '', c.email].filter(function(x) { return x; }).join(', ') || 'без данных';
}

// запись в журнал; сбой журнала не должен ломать сохранение договора
async function logHistory(type, id, entries) {
  try {
    const u = await getCurrentUser();
    for (let i = 0; i < entries.length; i++) await histWriteOne(type, id, u, entries[i]);
  } catch (e) { /* history is best-effort */ }
}
async function histWriteOne(type, id, u, e) {
  const uid = u ? u.id : null;
  const nowIso = new Date().toISOString();
  if (e.action === 'field' && uid) {
    // серия правок одного поля тем же автором за 10 минут схлопывается в одну запись
    try {
      const lr = await ctx.api.resource('contract_history').list({
        filter: { contract_type: type, contract_ref_id: id, field: e.field, author_id: uid, action: 'field' }, sort: ['-id'], pageSize: 1
      });
      const arr = histPayload(lr);
      const last = Array.isArray(arr) ? arr[0] : null;
      if (last && (Date.now() - new Date(last.created_at).getTime()) < 600000 && String(last.new_value || '') === e.old) {
        if (String(last.old_value || '') === e.new) await ctx.api.resource('contract_history').destroy({ filterByTk: last.id });
        else await ctx.api.resource('contract_history').update({ filterByTk: last.id, values: { new_value: e.new, created_at: nowIso } });
        return;
      }
    } catch (err) { /* fall through to a plain insert */ }
  }
  await ctx.api.resource('contract_history').create({ values: {
    contract_type: type, contract_ref_id: id, author_id: uid, action: e.action,
    field: e.field || null, old_value: e.old === undefined ? null : e.old, new_value: e.new === undefined ? null : e.new,
    text: e.text || null, created_at: nowIso
  } });
}
async function logFieldChanges(type, id, oldRec, values) {
  const entries = [];
  Object.keys(values).forEach(function(k) {
    if (HIST_SKIP[k]) return;
    const a = histVal(oldRec[k], k), b = histVal(values[k], k);
    if (a === b) return;
    entries.push({ action: 'field', field: k, old: a, new: b });
  });
  if (entries.length) await logHistory(type, id, entries);
}
// update + запись «что было → что стало»
async function updateWithHistory(collection, id, values, opts) {
  let old = null;
  try { old = histPayload(await ctx.api.resource(collection).get({ filterByTk: id })); } catch (e) { old = null; }
  let derived = areaLinesUpdates(values, collection, !!(old && old.is_quick));
  if (Object.keys(derived).length) values = Object.assign({}, values, derived);
  // цены по графику ставятся точными значениями — основные суммы от смены текущей площади не пересчитываем
  if (old && DERIVED_COLLECTIONS[collection] && !(opts && opts.schedule)) {
    const d = derivedUpdates(old, values);
    if (Object.keys(d).length) { values = Object.assign({}, values, d); derived = Object.assign({}, derived, d); }
  }
  // ручная правка текущей цены активного договора = правка основного значения, если сегодня для этой цены не действует период
  if (collection === 'rental_contracts' && !(opts && opts.schedule)) {
    const touched = PRICE_COMPONENTS.filter(function(c) { return [c.perField, c.amtField].some(function(k) { return k && hasKey(values, k); }); });
    if (touched.length) {
      let periods = [];
      try { periods = await loadPricePeriods('active', id); } catch (e) { periods = []; }
      values = Object.assign({}, values);
      touched.forEach(function(c) {
        if (periodFor(periods, todayIsoLocal(), c)) return;
        if (c.perField && hasKey(values, c.perField)) values[c.basePer] = values[c.perField];
        if (hasKey(values, c.amtField)) values[c.baseAmt] = values[c.amtField];
      });
    }
  }
  // площадь, введённая в карточке активного, — основная (к ней договор возвращается после периода со своими площадями)
  if (collection === 'rental_contracts' && !(opts && opts.schedule) && hasKey(values, 'area_sqm')) values = Object.assign({}, values, { base_area_sqm: values.area_sqm });
  // «Сумма договора» = арендная плата + эксплуатационный сбор (в месяц), всегда считается сама
  if (old) {
    const tot = totalUpdate(collection, old, values);
    if (tot) { values = Object.assign({}, values, tot); derived = Object.assign({}, derived, tot); }
  }
  const res = await ctx.api.resource(collection).update({ filterByTk: id, values: values });
  if (old) await logFieldChanges(HIST_TYPE_BY_COLL[collection] || 'active', id, old, values);
  if (Object.keys(derived).length) syncDerivedDom(derived);
  try { res.__cmDerived = derived; } catch (e) { /* ignore */ }
  return res;
}
async function moveHistory(fromType, fromId, toType, toId) {
  try {
    await fetch('/api/contract_history:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: fromType, contract_ref_id: fromId })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: toType, contract_ref_id: toId })
    });
  } catch (e) { /* best-effort */ }
}

function parseAnyDate(v) {
  if (!v) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return null;
}
// бейдж рядом с датой расторжения: сколько дней осталось
function expiryBadge(terminationVal) {
  const d = parseAnyDate(terminationVal);
  if (!d) return '';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((d.getTime() - today.getTime()) / 86400000);
  let text, bg, fg;
  if (days < 0) { text = 'расторгнут ' + (-days) + ' дней назад'; bg = '#f3f5f9'; fg = '#5b6478'; }
  else if (days === 0) { text = 'расторжение сегодня'; bg = '#f9e6e6'; fg = '#c23b3b'; }
  else if (days <= 30) { text = 'до расторжения ' + days + ' дней'; bg = '#f9e6e6'; fg = '#c23b3b'; }
  else { text = 'до расторжения ' + days + ' дней'; bg = '#f6eedb'; fg = '#8a5a00'; }
  return ' <span style="display:inline-block;margin-left:6px;padding:1px 8px;border-radius:10px;font-size:12px;background:' + bg + ';color:' + fg + ';">' + text + '</span>';
}

function renderHistorySection(prefix) {
  return '<div class="cm-section" id="' + prefix + '-history-section" style="margin-bottom:0;">'
    + '<div class="cm-section-title-row"><div class="cm-section-title" style="margin-bottom:0;flex:1;">История изменений</div>'
    + '<button class="cm-stage-edit-toggle" id="' + prefix + '-history-toggle">Показать</button></div>'
    + '<div id="' + prefix + '-history-list" style="display:none;margin-top:6px;"></div></div>';
}
function histShort(v, field) {
  if (field && STATUS_OPTIONS[field]) { const o = STATUS_OPTIONS[field].find(function(x) { return x.value === String(v); }); if (o) return o.label; }
  if (field && VALUE_LABELS[field] && VALUE_LABELS[field][String(v)]) return VALUE_LABELS[field][String(v)];
  const s = /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? fromISODateDisplay(v) : String(v);
  return s.length > 140 ? s.slice(0, 140) + '…' : s;
}
function renderHistoryList(items) {
  if (!items.length) return '<div style="color:#8a92a3;font-size:12px;">Изменений пока нет</div>';
  return items.map(function(h) {
    const who = h.author ? (h.author.nickname || h.author.username) : 'Система';
    let body;
    if (h.action === 'field') {
      body = '<b>' + esc(fieldLabel(h.field)) + '</b>: '
        + '<span style="color:#5b6478;">' + (h.old_value ? esc(histShort(h.old_value, h.field)) : 'пусто') + '</span>'
        + ' → <span style="color:#1f2433;">' + (h.new_value ? esc(histShort(h.new_value, h.field)) : 'пусто') + '</span>'
        + (h.text ? '<div style="color:#5b6478;font-size:12px;">' + esc(h.text) + '</div>' : '');   // автоматическая смена статуса — с причиной
    } else {
      body = esc(h.text || h.action);
    }
    return '<div class="cm-hist-row"><div class="cm-hist-meta">' + esc(nbFmtDateTimeLocal(h.created_at)) + ' · ' + esc(who) + '</div><div class="cm-hist-body">' + body + '</div></div>';
  }).join('');
}
async function loadHistory(type, id) {
  const res = await ctx.api.resource('contract_history').list({
    filter: { contract_type: type, contract_ref_id: id }, appends: ['author'], sort: ['-created_at', '-id'], pageSize: 200
  });
  const p = histPayload(res);
  return Array.isArray(p) ? p : [];
}
function wireHistory(overlay, prefix, type, id) {
  const btn = overlay.querySelector('#' + prefix + '-history-toggle');
  const listEl = overlay.querySelector('#' + prefix + '-history-list');
  if (!btn || !listEl) return;
  let loaded = false;
  btn.addEventListener('click', async function() {
    const open = listEl.style.display !== 'none';
    if (open) { listEl.style.display = 'none'; btn.textContent = 'Показать'; return; }
    listEl.style.display = 'block'; btn.textContent = 'Скрыть';
    if (loaded) return;
    listEl.innerHTML = crmLoadingShape('list', 'Загрузка истории…');
    try { listEl.innerHTML = renderHistoryList(await loadHistory(type, id)); loaded = true; }
    catch (e) { listEl.innerHTML = '<span style="color:#c23b3b;font-size:12px;">Не удалось загрузить историю</span>'; }
  });
}

// ---------- связанные поля и график цены аренды ----------
function numOf(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(/[\s ]/g, '').replace(',', '.'));
  return isFinite(n) ? n : null;
}
// до копеек, половина копейки — вверх (как в scripts/apply_price_schedule.py: round(x + 1e-9, 2))
function round2(n) { return Math.round((n + 1e-9) * 100) / 100; }
// ставка × площадь — точно, в целых единицах (обе величины — до сотых), без погрешностей дробных чисел:
// 1,005 × 1 = 1,01, а не 1,00. Та же формула — mul_money в scripts/apply_price_schedule.py
function mulMoney(rate, area) {
  const a = Math.round(Number(rate) * 100), b = Math.round(Number(area) * 100);
  return Math.floor((a * b + 50) / 100) / 100;
}
// area_lines договора / rent_lines периода = [{ area, rate, utility_rate? }]; без utility_rate сохраняется общий сбор.
// Площадь договора = сумма площадей, арендная плата = сумма «площадь × ставка» (каждая строка до копейки), ставки за метр нет.
// Та же логика — lines_* в scripts/apply_price_schedule.py
function areaLinesOf(v) {
  if (typeof v === 'string') { if (!v.trim()) return null; try { v = JSON.parse(v); } catch (e) { return null; } }
  return Array.isArray(v) ? v : null;
}
function areaLinesTotals(lines) {
  let area = 0, rent = 0, utility = null;
  (lines || []).forEach(function(l) {
    const a = numOf(l.area), r = numOf(l.rate);
    if (!(a > 0)) return;
    area += Math.round(a * 100);
    if (l.utility_rate !== undefined && l.utility_rate !== null) utility = (utility || 0) + Math.round(mulMoney(numOf(l.utility_rate) || 0, a) * 100);
    if (r > 0) rent += Math.round(mulMoney(r, a) * 100);
  });
  return { area: area / 100, rent: rent / 100, utility: utility === null ? null : utility / 100 };
}
function areaLinesText(lines) {
  return (lines || []).filter(function(l) { return numOf(l.area) > 0; }).map(function(l) {
    return formatNum(l.area) + ' м² × ' + formatNum(l.rate) + ' ₽ = ' + formatNum(mulMoney(numOf(l.rate) || 0, numOf(l.area))) + ' ₽' + (l.utility_rate !== undefined && l.utility_rate !== null ? '; эксплуатация ' + formatNum(l.utility_rate) + ' ₽/м² = ' + formatNum(mulMoney(numOf(l.utility_rate) || 0, numOf(l.area))) + ' ₽' : '');
  }).join('; ');
}
// площадь договора на дату: { area, lines } — по площадям периода аренды, иначе по основным площадям договора,
// иначе основная площадь (base_area_sqm, у активных); null — площадь договора как есть.
// lines: площадь задана строками — тогда основные цены «за 1 квадратный метр» считаются от неё
function effectiveArea(rec, rentPeriod) {
  const pl = rentPeriod && areaLinesOf(rentPeriod.rent_lines);
  if (pl && pl.length) return { area: areaLinesTotals(pl).area, lines: true };
  const bl = areaLinesOf(rec.area_lines);
  if (bl && bl.length) return { area: areaLinesTotals(bl).area, lines: true };
  const b = numOf(rec.base_area_sqm);
  return b !== null ? { area: b, lines: false } : null;
}
function pricePeriodArea(rec, period, periods, iso) {
  const effective = effectiveArea(rec, period);
  if (effective) return effective.area;
  return expiredRentArea(periods, iso) ? null : numOf(rec.area_sqm);
}
const DERIVED_COLLECTIONS = { rental_contracts: true, forming_contracts: true };
const DERIVED_SOURCES = ['area_sqm', 'rent_per_sqm', 'utility_per_sqm', 'rent_amount', 'utility_amount', 'base_rent_per_sqm', 'base_utility_per_sqm'];
const DERIVED_PAIRS = [{ target: 'rent_amount', per: 'rent_per_sqm' }, { target: 'utility_amount', per: 'utility_per_sqm' }, { target: 'base_rent_amount', per: 'base_rent_per_sqm' }, { target: 'base_utility_amount', per: 'base_utility_per_sqm' }];
function derivedTol(area) { return Math.max(1, (area || 0) * 0.005); }
function hasKey(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

// Мягкий пересчёт: что изменится в БД вместе с сохранением. Сумма пересчитывается только если она пустая
// или совпадала с прежним расчётом (то есть не правилась вручную); ставка — только если пустая.
// несколько площадей: площадь = сумма площадей, арендная плата = сумма «площадь × ставка», ставки за метр нет.
// У активного это основная цена (base_*), текущую затем выставляет «Дополнительные расчёты аренды»
function areaLinesUpdates(values, collection, allowManualRent) {
  const upd = {};
  const lines = hasKey(values, 'area_lines') ? areaLinesOf(values.area_lines) : null;
  if (!lines || !lines.length) return upd;
  const t = areaLinesTotals(lines), act = collection === 'rental_contracts';
  upd.area_sqm = t.area;
  const rentField = act ? 'base_rent_amount' : 'rent_amount';
  if (!allowManualRent || !hasKey(values, rentField)) upd[rentField] = t.rent;
  upd[act ? 'base_rent_per_sqm' : 'rent_per_sqm'] = null;
  if (t.utility !== null) { upd[act ? 'base_utility_amount' : 'utility_amount'] = t.utility; upd[act ? 'base_utility_per_sqm' : 'utility_per_sqm'] = null; }
  return upd;
}
function derivedUpdates(oldRec, values) {
  const upd = {};
  if (!DERIVED_SOURCES.some(function(k) { return hasKey(values, k); })) return upd;
  const nr = Object.assign({}, oldRec, values);
  const areaOld = numOf(oldRec.area_sqm), areaNew = numOf(nr.area_sqm);
  DERIVED_PAIRS.forEach(function(p) {
    const perOld = numOf(oldRec[p.per]), perNew = numOf(nr[p.per]);
    const tgtOld = numOf(oldRec[p.target]);
    const hasTarget = hasKey(values, p.target), hasPer = hasKey(values, p.per);
    if (!hasTarget && areaNew > 0 && perNew > 0) {
      const expNew = mulMoney(perNew, areaNew);
      const expOld = (areaOld > 0 && perOld > 0) ? mulMoney(perOld, areaOld) : null;
      const untouched = tgtOld === null || (expOld !== null && Math.abs(tgtOld - expOld) <= derivedTol(areaOld));
      if (untouched && (tgtOld === null || Math.abs(tgtOld - expNew) > 0.004)) upd[p.target] = expNew;
    }
    // ставку из «АП ÷ площадь» не выводим никогда: деление даёт приблизительное число, а в договоре должны быть только точные
  });
  return upd;
}
function totalRentKey(collection) { return 'rent_amount'; }   // у активного — текущая цена (с учётом дополнительных расчётов)
function calcTotal(rent, utility) {
  const a = numOf(rent), b = numOf(utility);
  return a === null && b === null ? null : round2((a || 0) + (b || 0));
}
function totalUpdate(collection, oldRec, values) {
  const rk = totalRentKey(collection);
  const nr = Object.assign({}, oldRec, values);
  const t = calcTotal(nr[rk], nr.utility_amount), cur = numOf(oldRec.total_amount);
  if (t === cur || (t !== null && cur !== null && Math.abs(t - cur) < 0.005)) return null;
  return { total_amount: t };
}
function syncDerivedDom(derived, root) {
  Object.keys(derived || {}).forEach(function(name) {
    const field = '[data-field="' + name + '"]';
    (root || document).querySelectorAll(root ? field : '#contract-modal-root ' + field + ', #forming-modal-root ' + field).forEach(function(el) {
      if (document.activeElement === el) return;
      const txt = fixed2Input(derived[name]);
      el.value = txt;
      if (FIELD_RULES[name]) { el.__origNorm = normalizeValue(name, txt); showFieldState(el); }
    });
  });
}
function renderAllActiveReadonly(root, r) {
  ACTIVE_BLOCK_DEFS.forEach(function(block) {
    const el = root.querySelector('[data-active-readonly="' + block.key + '"]');
    if (!el) return;
    el.innerHTML = block.readonlyRenderer ? block.readonlyRenderer(r)
      : '<div class="cm-grid">' + partyFields(block.fields, r).map(function(f) { return row(f.label, readonlyFieldValue(f, r), f.full); }).join('') + '</div>';
  });
  paintInnStatus(root, r);
  root.__counterpartyRefresh?.();
}
// подсказки под полями АП/ЭС: «По ставке × площади = … — подставить»
function wireDerivedHints(root) {
  if (!root || root.__cmDerivedHints) return;
  root.__cmDerivedHints = true;
  function valueOf(n) { const el = root.querySelector('[data-field="' + n + '"]'); return el ? numOf(el.value) : null; }
  function refresh() {
    DERIVED_PAIRS.forEach(function(p) {
      const el = root.querySelector('[data-field="' + p.target + '"]');
      if (!el || !el.parentNode) return;
      let h = el.parentNode.querySelector('.cm-derived-hint');
      if (!h) { h = document.createElement('div'); h.className = 'cm-derived-hint'; el.parentNode.appendChild(h); }
      const area = valueOf('area_sqm'), per = valueOf(p.per);
      if (!(area > 0 && per > 0)) { h.textContent = ''; return; }
      const exp = mulMoney(per, area), cur = numOf(el.value);
      if (cur !== null && Math.abs(cur - exp) <= derivedTol(area)) { h.textContent = ''; return; }
      h.innerHTML = 'По ставке ' + escRaw(formatNum(per)) + ' × площадь ' + escRaw(formatNum(area)) + ' = <a href="#" class="cm-derived-apply">' + escRaw(formatNum(exp)) + '</a> — подставить';
      h.querySelector('a').addEventListener('click', function(e) {
        e.preventDefault();
        el.value = fixed2Input(exp);
        fireInput(el);
        refresh();
      });
    });
    // ОП: подсказка «= 1 месяц АП»
    const depEl = root.querySelector('[data-field="base_deposit_amount"]') || root.querySelector('[data-field="deposit_amount"]');
    const rentMonth = valueOf('base_rent_amount') !== null ? valueOf('base_rent_amount') : valueOf('rent_amount');
    if (depEl && depEl.parentNode) {
      let h = depEl.parentNode.querySelector('.cm-derived-hint');
      if (!h) { h = document.createElement('div'); h.className = 'cm-derived-hint'; depEl.parentNode.appendChild(h); }
      if (rentMonth > 0 && numOf(depEl.value) !== rentMonth) {
        h.innerHTML = 'Арендная плата за 1 месяц = <a href="#">' + escRaw(formatNum(rentMonth)) + '</a> — подставить';
        h.querySelector('a').addEventListener('click', function(e) { e.preventDefault(); depEl.value = fixed2Input(rentMonth); fireInput(depEl); refresh(); });
      } else h.textContent = '';
    }
    // Сумма договора (только чтение): арендная плата + эксплуатационный сбор прямо по мере ввода
    root.querySelectorAll('[data-calc-total]').forEach(function(totEl) {
      const form = totEl.closest('.cm-stage-form') || root;
      const pick = function(n) { const el = form.querySelector('[data-field="' + n + '"]') || root.querySelector('[data-field="' + n + '"]'); return el ? el.value : (totEl.__cmRec ? totEl.__cmRec[n] : null); };
      // у активного договора во время периода дополнительных расчётов сумма считается от текущей цены периода
      const rec = root.__cmActiveRec;
      // у активного договора во время периода берём текущую цену периода, иначе — то, что вводят в форме
      const act = (rec && rec.__schedActive) || {};
      const rent = form.querySelector('[data-field="base_rent_amount"]') ? (act.rent ? rec.rent_amount : pick('base_rent_amount')) : pick('rent_amount');
      const util = form.querySelector('[data-field="base_utility_amount"]') ? (act.utility ? rec.utility_amount : pick('base_utility_amount')) : pick('utility_amount');
      const t = calcTotal(rent, util);
      totEl.value = t === null ? '' : formatNum(t) + ' ₽';
    });
  }
  root.addEventListener('input', function() { refresh(); tidyFieldRows(root); });
  refresh();
  tidyFieldRows(root);
  root.__cmRefreshDerivedHints = refresh;
}

async function moveSide(collection, fromType, fromId, toType, toId) {
  try {
    await fetch('/api/' + collection + ':update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: fromType, contract_ref_id: fromId })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: toType, contract_ref_id: toId })
    });
  } catch (e) { /* best-effort */ }
}

// ----- график цены -----
function isoToDate(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}
function dateToIso(d) {
  const p = function(n) { return n < 10 ? '0' + n : '' + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function fmtDate(iso) { return fromISODateDisplay(iso); }
// период без даты окончания хранится с date_to = OPEN_END (ночной скрипт и проверки работают как с обычной датой)
const OPEN_END = '2099-12-31';
function isOpenEnd(iso) { return !iso || String(iso).slice(0, 10) >= OPEN_END; }
function periodRange(p) { return 'с ' + fmtDate(p.date_from) + (isOpenEnd(p.date_to) ? ', без даты окончания' : ' по ' + fmtDate(p.date_to)); }
function todayIsoLocal() { return dateToIso(new Date()); }

// Период «Дополнительных расчётов» может менять любую из трёх цен — арендную плату, эксплуатационный сбор, обеспечительный платёж.
// Для каждой цены действует тот период, что начался позже всех из покрывающих дату; вне периодов — основное значение договора (base_*).
// Та же логика — в scripts/apply_price_schedule.py (ночная подстановка).
const PRICE_COMPONENTS = [
  { key: 'rent', title: 'Арендная плата', lower: 'арендная плата', perField: 'rent_per_sqm', amtField: 'rent_amount', basePer: 'base_rent_per_sqm', baseAmt: 'base_rent_amount',
    on: function(p) { return p.rent_on === true || (p.rent_on !== false && p.amount !== null && p.amount !== undefined); },
    basis: function(p) { return p.basis || 'per_sqm'; }, value: function(p) { return p.amount; } },
  { key: 'utility', title: 'Эксплуатационный сбор', lower: 'эксплуатационный сбор', perField: 'utility_per_sqm', amtField: 'utility_amount', basePer: 'base_utility_per_sqm', baseAmt: 'base_utility_amount',
    on: function(p) { return !!p.utility_on; }, basis: function(p) { return p.utility_basis || 'per_sqm'; }, value: function(p) { return p.utility_value; } },
  { key: 'deposit', title: 'Обеспечительный платёж', lower: 'обеспечительный платёж', perField: null, amtField: 'deposit_amount', basePer: null, baseAmt: 'base_deposit_amount',
    on: function(p) { return !!p.deposit_on; }, basis: function() { return 'fixed'; }, value: function(p) { return p.deposit_value; } }
];
const COMPONENT_BY_FIELD = {};
PRICE_COMPONENTS.forEach(function(c) { [c.perField, c.amtField, c.basePer, c.baseAmt].forEach(function(f) { if (f) COMPONENT_BY_FIELD[f] = c; }); });
// период, который в дату iso задаёт цену comp (если пересекаются — начавшийся позже)
function periodFor(periods, iso, comp) {
  const cov = (periods || []).filter(function(p) { return p.date_from && p.date_to && p.date_from <= iso && iso <= p.date_to && (p.unit || 'month') === 'month' && comp.on(p); });
  cov.sort(function(a, b) { return String(a.date_from).localeCompare(String(b.date_from)) || (a.id - b.id); });
  return cov.length ? cov[cov.length - 1] : null;
}
// что поставить в поля цены comp (период p или основное значение). Ключа нет — поле не трогать:
// не задано основное значение. Ставка периода без площади очищает прежнюю сумму. Так же — target() в apply_price_schedule.py
function compValues(comp, p, rec, iso) {
  const out = {};
  if (comp.key === 'utility') {
    const lines = areaLinesOf(p ? p.rent_lines : rec.area_lines), utility = areaLinesTotals(lines).utility;
    if (utility !== null) { out[comp.perField] = null; out[comp.amtField] = utility; return out; }
  }
  if (!p) {
    const per = comp.basePer ? numOf(rec[comp.basePer]) : null, amt = numOf(rec[comp.baseAmt]);
    if (per === null && amt === null) {
      const lines = comp.key === 'rent' && areaLinesOf(rec.area_lines);
      if (lines && lines.length) return { rent_per_sqm: null, rent_amount: areaLinesTotals(lines).rent };
      return out;
    }
    if (comp.perField) out[comp.perField] = per;
    out[comp.amtField] = amt;
    return out;
  }
  const v = Number(comp.value(p)), area = numOf(rec.area_sqm);
  if (comp.perField && comp.basis(p) === 'per_sqm') { out[comp.perField] = v; out[comp.amtField] = area > 0 ? mulMoney(v, area) : null; }
  else { if (comp.perField) out[comp.perField] = null; out[comp.amtField] = comp.basis(p) === 'period' ? round2(planPeriodMonthlyValue(p, v, iso)) : v; }   // ставку делением суммы на площадь не выводим — только точные числа
  return out;
}
function rentPeriodHasArea(p) {
  return (p.unit || 'month') === 'month' && PRICE_COMPONENTS[0].on(p) && (areaLinesOf(p.rent_lines) || []).length > 0;
}
function expiredRentArea(periods, iso) {
  return (periods || []).some(function(p) { return p.date_to && p.date_to < iso && rentPeriodHasArea(p); });
}
// текущие цены договора на дату: { values: {поле: значение}, active: {rent|utility|deposit: период|null} }
function scheduleTarget(periods, rec, iso, previousPeriod) {
  const values = {}, active = {};
  // несколько площадей: площадь на дату (её берут ставки «за 1 квадратный метр», например сбор) — по периоду аренды или основным площадям
  const ea = effectiveArea(rec, periodFor(periods, iso, PRICE_COMPONENTS[0])), area = ea ? ea.area : null;
  const restoreEmptyArea = !ea && (expiredRentArea(periods, iso) || (previousPeriod && rentPeriodHasArea(previousPeriod) &&
    previousPeriod.date_from <= iso && iso <= previousPeriod.date_to));
  const base = effectiveArea(rec, null), baseArea = base ? base.area : restoreEmptyArea ? null : numOf(rec.area_sqm);
  const r = ea || restoreEmptyArea ? Object.assign({}, rec, { area_sqm: area }) : rec;
  PRICE_COMPONENTS.forEach(function(c) {
    const p = periodFor(periods, iso, c), v = compValues(c, p, r, iso), per = c.basePer ? numOf(rec[c.basePer]) : null;
    const baseAmount = numOf(rec[c.baseAmt]);
    // Сумма, отличающаяся от ставки на основной площади, задана вручную.
    if (!p && ea && ea.lines && per !== null && area > 0 && v[c.perField] !== null &&
        (baseAmount === null || (baseArea > 0 && round2(baseAmount) === mulMoney(per, baseArea)))) {
      v[c.amtField] = mulMoney(per, area);
    }
    // Завершённый, удалённый или изменённый период без основной цены больше не задаёт текущую сумму.
    if (!p && !hasKey(v, c.amtField) && (periodFor(previousPeriod ? [previousPeriod] : [], iso, c) ||
        (periods || []).some(function(prev) {
          return prev.date_from && prev.date_to && prev.date_to < iso && (prev.unit || 'month') === 'month' && c.on(prev);
        }))) {
      if (c.perField) v[c.perField] = null;
      v[c.amtField] = null;
    }
    active[c.key] = p; Object.assign(values, v);
  });
  if (ea || restoreEmptyArea) values.area_sqm = area;
  return { values: values, active: active };
}
function compLabel(comp, p) {
  const v = formatNum(comp.value(p)) + ' ₽';
  if (comp.basis(p) === 'period') return v + ' за весь период';
  const pl = comp.key === 'rent' ? areaLinesOf(p.rent_lines) : null;
  if (pl && pl.length) return v + ' в месяц (' + areaLinesText(pl) + ')';
  return comp.basis(p) === 'per_sqm' && comp.perField ? v + ' за 1 квадратный метр в месяц' : (comp.key === 'deposit' ? v : v + ' в месяц');
}
function priceLabel(p) {
  return PRICE_COMPONENTS.filter(function(c) { return c.on(p); }).map(function(c) { return c.lower + ' ' + compLabel(c, p); }).join('; ');
}
function baseLabel(comp, rec) {
  if (comp.key === 'rent' && numOf(rec.base_rent_per_sqm) === null && numOf(rec.base_rent_amount) === null) {
    const lines = areaLinesOf(rec.area_lines);
    if (lines && lines.length) return formatNum(areaLinesTotals(lines).rent) + ' ₽ в месяц (по площадям)';
  }
  if (comp.key === 'utility') { const u = areaLinesTotals(areaLinesOf(rec.area_lines)).utility; if (u !== null) return formatNum(u) + ' ₽ в месяц (по площадям)'; }
  const per = comp.basePer ? numOf(rec[comp.basePer]) : null, amt = numOf(rec[comp.baseAmt]);
  if (per !== null) return formatNum(per) + ' ₽ за 1 квадратный метр в месяц';
  if (amt !== null) return formatNum(amt) + ' ₽' + (comp.key === 'deposit' ? '' : ' в месяц');
  return 'не задан';
}
// ближайшее изменение поля после iso: { date, value, period } или null
function nextFieldChange(periods, rec, iso, field) {
  const comp = COMPONENT_BY_FIELD[field];
  if (!comp) return null;
  const curT = scheduleTarget(periods, rec, iso).values;
  const cur = hasKey(curT, field) ? curT[field] : numOf(rec[field]);
  const dates = [];
  (periods || []).forEach(function(p) {
    // период аренды со своими площадями меняет площадь — а с ней цены «за 1 квадратный метр»
    if (!comp.on(p) && !(areaLinesOf(p.rent_lines) || []).length) return;
    if (p.date_from && p.date_from > iso) dates.push(String(p.date_from).slice(0, 10));
    if (comp.basis(p) === 'period' && p.date_from && !isOpenEnd(p.date_to)) {
      const d = isoToDate(p.date_from > iso ? p.date_from : iso);
      if (d) {
        d.setMonth(d.getMonth() + 1, 1);
        while (dateToIso(d) <= p.date_to) {
          dates.push(dateToIso(d));
          d.setMonth(d.getMonth() + 1, 1);
        }
      }
    }
    if (p.date_to && !isOpenEnd(p.date_to)) { const d = addDays(isoToDate(p.date_to), 1); if (d) { const di = dateToIso(d); if (di > iso) dates.push(di); } }
  });
  dates.sort();
  for (let k = 0; k < dates.length; k++) {
    const t = scheduleTarget(periods, rec, dates[k]);
    const v = hasKey(t.values, field) ? t.values[field] : cur;
    const same = (v === null && (cur === null || cur === undefined)) || (v !== null && cur !== null && cur !== undefined && Math.abs(v - cur) < 0.005);
    if (!same) return { date: dates[k], value: v, period: t.active[comp.key] };
  }
  return null;
}
// реестр (registry-tabs.js) показывает ту же плашку «с даты: цена» рядом с ценой в таблице — расчёт один на оба места
window.__cmNextFieldChange = nextFieldChange;

function renderPricesSection(prefix, areaFields) {
  const comp = function(c) {
    return '<div class="cm-price-comp" data-comp="' + c.key + '"><label class="cm-price-check"><input type="checkbox" data-comp-on="' + c.key + '"> ' + esc(c.title) + '</label>'
      + '<div class="cm-price-comp-fields" style="display:none;">'
      + (c.key === 'rent' ? '<label class="cm-field-checkbox" style="width:100%;margin:0;"><input type="checkbox" data-comp-multi="rent"> Несколько площадей с разными ставками</label>' : '')
      + (c.perField ? '<div class="cm-price-comp-field"><div class="cm-label">Способ расчёта</div><select class="cm-field-input" data-comp-basis="' + c.key + '"><option value="per_sqm">За 1 квадратный метр в месяц</option><option value="fixed">Фиксированная сумма в месяц</option><option value="period">Фиксированная сумма за весь период</option></select></div>' : '')
      + '<div class="cm-price-comp-field"><div class="cm-label" data-comp-label="' + c.key + '">' + (c.perField ? 'Новая ставка, ₽' : 'Новая сумма, ₽') + '</div>'
      + '<input type="text" class="cm-field-input" data-comp-value="' + c.key + '" inputmode="decimal" placeholder="0,00"></div>'
      + '<div class="cm-price-comp-calc" data-comp-calc="' + c.key + '"></div>'
      + (c.key === 'rent' ? '<div data-comp-lines="rent" style="display:none;width:100%;"></div>' : '') + '</div></div>';
  };
  return '<div class="cm-section" id="' + prefix + '-prices-section">'
    + '<div class="cm-section-title-row"><div class="cm-section-title" style="margin-bottom:0;flex:1;">Дополнительные расчёты аренды</div>'
    + '<button class="cm-stage-edit-toggle" id="' + prefix + '-price-add-btn" style="display:none;"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Период</button></div>'
    + (areaFields || '')
    + '<div id="' + prefix + '-price-summary" class="cm-price-summary" style="display:none;"></div>'
    + '<div id="' + prefix + '-price-list">' + crmLoadingShape('table', 'Загрузка расчётов аренды…') + '</div>'
    + '<div class="cm-price-form" id="' + prefix + '-price-form" style="display:none;">'
    + '<div class="cm-price-form-grid">'
    + '<div class="cm-field-row"><div class="cm-label">Начало периода</div><input type="date" class="cm-field-input"' + DATE_ATTRS + ' id="' + prefix + '-price-from"></div>'
    + '<div class="cm-field-row"><div class="cm-label">Окончание периода</div><input type="date" class="cm-field-input"' + DATE_ATTRS + ' id="' + prefix + '-price-to"><div class="cm-derived-hint">Если не указать, изменение действует бессрочно</div></div>'
    + '<div class="cm-field-row full"><div class="cm-label">Какие цены меняются в этом периоде</div><div class="cm-price-comps">' + PRICE_COMPONENTS.map(comp).join('') + '</div></div>'
    + '<div class="cm-field-row full"><div class="cm-label">Комментарий</div><input type="text" class="cm-field-input" id="' + prefix + '-price-note" placeholder="Например: скидка на время ремонта"></div>'
    + '</div>'
    + '<div class="cm-stage-edit-actions"><button class="cm-btn-save cm-btn-primary" id="' + prefix + '-price-save">Сохранить</button>'
    + '<button class="cm-btn-save" id="' + prefix + '-price-cancel">Отмена</button>'
    + '<span id="' + prefix + '-price-status" style="font-size:12px;color:#5b6478;align-self:center;"></span></div>'
    + '</div>'
    + '</div>';
}

async function loadPricePeriods(type, id) {
  const res = await ctx.api.resource('contract_price_periods').list({
    filter: { contract_type: type, contract_ref_id: id }, sort: ['date_from', 'id'], pageSize: 200
  });
  const p = histPayload(res);
  return Array.isArray(p) ? p : [];
}

async function wirePrices(overlay, prefix, type, id, canEdit, r) {
  const q = function(s) { return overlay.querySelector('#' + prefix + s); };
  const listEl = q('-price-list');
  if (!listEl) return;
  const summaryEl = q('-price-summary'), addBtn = q('-price-add-btn'), formEl = q('-price-form');
  const fromEl = q('-price-from'), toEl = q('-price-to'), noteEl = q('-price-note');
  const saveBtn = q('-price-save'), cancelBtn = q('-price-cancel'), statusEl = q('-price-status');
  const coll = type === 'forming' ? 'forming_contracts' : (type === 'completed' ? 'completed_contracts' : 'rental_contracts');
  canEdit = canEdit && await crmCanRequest(coll, 'update');
  if (!cmCardLive(overlay)) return;
  const compEl = function(key, what) { return formEl.querySelector('[data-comp-' + what + '="' + key + '"]'); };
  let items = [];
  let editId = null;

  function recVal(name) {
    const el = overlay.querySelector('[data-field="' + name + '"]');
    if (el) return el.value;
    return r ? r[name] : null;
  }
  function today() { const t = new Date(); return new Date(t.getFullYear(), t.getMonth(), t.getDate()); }
  // для формирующихся основной цены нет — «основное» значение = текущее поле договора
  function baseRec() {
    const b = Object.assign({}, r || {}, { area_sqm: recVal('area_sqm'), area_lines: recVal('area_lines') });
    if (type !== 'active') PRICE_COMPONENTS.forEach(function(c) { if (c.basePer) b[c.basePer] = recVal(c.perField); b[c.baseAmt] = recVal(c.amtField); });
    return b;
  }

  function renderSummary() {
    const iso = todayIsoLocal();
    const tgt = scheduleTarget(items, baseRec(), iso);
    const lines = [];
    const act = PRICE_COMPONENTS.filter(function(c) { return tgt.active[c.key]; });
    if (type === 'active') {
      if (act.length) act.forEach(function(c) { const p = tgt.active[c.key]; lines.push(escRaw(c.title) + ' по периоду: <b>' + escRaw(compLabel(c, p)) + '</b>' + (isOpenEnd(p.date_to) ? '' : ' до ' + escRaw(fmtDate(p.date_to)))); });
      else lines.push('Сейчас действуют <b>основные цены</b>');
      // ближайшее изменение любой из цен
      let best = null;
      PRICE_COMPONENTS.forEach(function(c) { const ch = nextFieldChange(items, baseRec(), iso, c.amtField); if (ch && (!best || ch.date < best.ch.date)) best = { c: c, ch: ch }; });
      if (best) lines.push('Ближайшее изменение: с ' + escRaw(fmtDate(best.ch.date)) + ' — ' + escRaw(best.c.lower) + ' ' + (best.ch.period ? '<b>' + escRaw(compLabel(best.c, best.ch.period)) + '</b>' : 'вернётся к основному значению'));
    } else if (act.length) lines.push('Сегодня по периоду: ' + act.map(function(c) { return escRaw(c.lower) + ' <b>' + escRaw(compLabel(c, tgt.active[c.key])) + '</b>'; }).join(', '));
    summaryEl.innerHTML = lines.join('<br>');
    summaryEl.style.display = (type === 'active' || items.length) && lines.length ? 'block' : 'none';
    if ((type === 'active' || type === 'completed') && r) {
      r.__schedActive = type === 'active' ? tgt.active : null;
      if (type === 'active') { overlay.__cmActiveRec = r; if (overlay.__cmRefreshDerivedHints) overlay.__cmRefreshDerivedHints(); }   // сумма в форме «Характеристик» — от текущих цен периода
      r.__schedNow = type === 'active' ? (act.length ? tgt.active[act[0].key] : null) : null;
      const next = {};
      if (type === 'active') PRICE_COMPONENTS.forEach(function(c) { [c.perField, c.amtField].forEach(function(f) { if (f) next[f] = nextFieldChange(items, baseRec(), iso, f); }); });
      r.__schedNextField = next;
      renderAllActiveReadonly(overlay, r);
    }
  }

  function renderList() {
    if (!items.length) { listEl.innerHTML = '<div style="color:#8a92a3;font-size:12px;">Периодов пока нет' + (canEdit ? ' — добавьте кнопкой «+ Период»' : '') + '</div>'; return; }
    const t = today(), rec = baseRec();
    listEl.innerHTML = items.map(function(p) {
      const a0 = pricePeriodArea(rec, p, items, p.date_from);
      const a = isoToDate(p.date_from), b = isoToDate(p.date_to);
      const now = a && b && a.getTime() <= t.getTime() && t.getTime() <= b.getTime();
      const lines = PRICE_COMPONENTS.filter(function(c) { return c.on(p); }).map(function(c) {
        const mo = c.perField && c.basis(p) === 'per_sqm' && a0 > 0 ? mulMoney(c.value(p), a0) : null;
        return '<div class="cm-price-line">' + escRaw(c.title) + ': ' + escRaw(compLabel(c, p)) + (mo !== null ? ' · <span class="cm-price-total">' + escRaw(formatNum(mo)) + ' ₽ в месяц</span>' : '') + '</div>';
      }).join('');
      return '<div class="cm-price-row' + (now ? ' now' : '') + '"><div class="cm-price-main">'
        + '<div class="cm-price-dates">' + escRaw(periodRange(p)) + (now ? ' <span style="color:#2f7d4f;font-weight:400;font-size:12px;">· сейчас</span>' : '') + '</div>'
        + lines + (p.note ? '<div class="cm-price-line" style="color:#5b6478;">' + escRaw(p.note) + '</div>' : '')
        + '</div>'
        + (canEdit ? '<div class="cm-contact-actions"><a data-price-edit="' + p.id + '" title="Изменить">✎</a><a data-price-del="' + p.id + '" title="Удалить">✕</a></div>' : '')
        + '</div>';
    }).join('');
    if (!canEdit) return;
    listEl.querySelectorAll('[data-price-edit]').forEach(function(a) {
      a.addEventListener('click', function() { const p = items.find(function(x) { return String(x.id) === a.getAttribute('data-price-edit'); }); if (p) openForm(p); });
    });
    listEl.querySelectorAll('[data-price-del]').forEach(function(a) {
      a.addEventListener('click', async function() {
        const p = items.find(function(x) { return String(x.id) === a.getAttribute('data-price-del'); });
        if (!p) return;
        if (!(await cmConfirm('Удалить период ' + periodRange(p) + '?'))) return;
        try {
          await ctx.api.resource('contract_price_periods').destroy({ filterByTk: p.id });
          logHistory(type, id, [{ action: 'price', text: 'Удалён период ' + periodRange(p) + ': ' + priceLabel(p) }]);
          if (await refresh()) await applySchedule(p);
        } catch (e) { cmToast('Не удалось удалить период'); }
      });
    });
  }
  async function refresh() {
    try { items = await loadPricePeriods(type, id); }
    catch (e) { if (cmCardLive(overlay)) listEl.textContent = 'Не удалось загрузить дополнительные расчёты'; return; }
    if (!cmCardLive(overlay)) return;
    renderList(); renderSummary();
    if (overlay.__cmRefreshStatus) overlay.__cmRefreshStatus();
    return true;
  }
  overlay.__cmPricePeriods = function() { return items; };
  const loaded = await refresh();
  if (!loaded || !cmCardLive(overlay)) return;
  if (type === 'active') await applySchedule();   // карточку открыли в день смены периода раньше ночного скрипта
  if (!cmCardLive(overlay)) return;
  overlay.__cmAfterPriceChange = async function() { await applySchedule(); if (cmCardLive(overlay)) renderSummary(); };
  overlay.addEventListener('input', function(e) { if (items.length && !(e.target && e.target.closest && e.target.closest('.cm-price-form'))) { renderList(); renderSummary(); } });
  if (!canEdit || !addBtn) return true;
  addBtn.style.display = '';

  // три галочки: какие цены меняет период; поля появляются только у отмеченных
  function compCalc(c, rentLines) {
    const out = compEl(c.key, 'calc');
    if (!out) return;
    const basis = compEl(c.key, 'basis'), v = numOf(compEl(c.key, 'value').value);
    const lines = rentMulti() && compEl('rent', 'on').checked && (rentLines || (rentLinesEd && rentLinesEd.valid()));
    const a0 = pricePeriodArea(baseRec(), lines ? { rent_lines: lines } : null);
    const perSqm = c.perField && basis && basis.value === 'per_sqm';
    const lab = compEl(c.key, 'label');
    if (lab) lab.textContent = perSqm ? 'Новая ставка за 1 квадратный метр, ₽' : (basis && basis.value === 'period' ? 'Сумма за весь период, ₽' : (c.perField ? 'Новая сумма в месяц, ₽' : 'Новая сумма, ₽'));
    out.textContent = perSqm && v > 0 && a0 > 0 ? 'Итого в месяц: ' + formatNum(mulMoney(v, a0)) + ' ₽ (площадь ' + formatNum(a0) + ' квадратных метров)' : '';
  }
  function setComp(c, on) {
    compEl(c.key, 'on').checked = on;
    formEl.querySelector('[data-comp="' + c.key + '"] .cm-price-comp-fields').style.display = on ? 'flex' : 'none';
    formEl.querySelector('[data-comp="' + c.key + '"]').classList.toggle('on', on);
    if (c.key === 'rent') showRentMode();
    if (c.key === 'utility') syncUtilityMode();
  }
  // аренда периода: одна ставка/сумма или своя таблица «площадь × ставка» — независимо от режима договора
  function rentMulti() { return compEl('rent', 'multi').checked; }
  function showRentMode() {
    const m = rentMulti(), on = compEl('rent', 'on').checked;
    formEl.querySelectorAll('[data-comp="rent"] .cm-price-comp-field, [data-comp="rent"] .cm-price-comp-calc').forEach(function(el) { el.style.display = m ? 'none' : ''; });
    compEl('rent', 'lines').style.display = on && m ? '' : 'none';
    syncUtilityMode();
    compCalc(PRICE_COMPONENTS[1]);
  }
  let rentLinesEd = null;
  function syncUtilityMode() {
    const utility = rentLinesEd && rentMulti() && compEl('rent', 'on').checked && compEl('utility', 'on').checked && areaLinesTotals(rentLinesEd.valid()).utility !== null;
    compEl('utility', 'value').readOnly = !!utility; compEl('utility', 'basis').disabled = !!utility;
  }
  function mountRentLines(init, activateUtility) {
    let mounted = false;
    rentLinesEd = mountAreaLinesEditor(compEl('rent', 'lines'), init, function(v) {
      const t = areaLinesTotals(v);
      if (t.utility !== null) {
        compEl('utility', 'basis').value = 'fixed'; compEl('utility', 'value').value = fixed2Input(t.utility);
        if (activateUtility || mounted) setComp(PRICE_COMPONENTS[1], true);
      }
      compCalc(PRICE_COMPONENTS[1], v);
      compEl('utility', 'value').readOnly = t.utility !== null; compEl('utility', 'basis').disabled = t.utility !== null;
    });
    mounted = true;
  }
  // строки по умолчанию — основные площади договора, а у договора с одной площадью — она и основная ставка
  function defaultRentLines() {
    const bl = areaLinesOf(recVal('area_lines'));
    if (bl && bl.length) return bl;
    const b = baseRec(), a = numOf(b.base_area_sqm !== undefined && b.base_area_sqm !== null ? b.base_area_sqm : b.area_sqm);
    return a > 0 ? [{ area: a, rate: numOf(b.base_rent_per_sqm !== undefined ? b.base_rent_per_sqm : b.rent_per_sqm) || '' }] : [];
  }
  compEl('rent', 'multi').addEventListener('change', function() {
    if (rentMulti() && !rentLinesEd) mountRentLines(defaultRentLines(), true);
    showRentMode();
  });
  // значение по умолчанию — основное значение договора
  function prefill(c) {
    const b = baseRec();
    const per = c.basePer ? numOf(b[c.basePer]) : null, amt = numOf(b[c.baseAmt]);
    const basis = compEl(c.key, 'basis');
    if (basis) basis.value = per !== null ? 'per_sqm' : 'fixed';
    const v = per !== null ? per : amt;
    compEl(c.key, 'value').value = v !== null && v > 0 ? fixed2Input(v) : '';
    compCalc(c);
  }
  PRICE_COMPONENTS.forEach(function(c) {
    compEl(c.key, 'on').addEventListener('change', function(e) {
      setComp(c, e.target.checked);
      if (c.key === 'rent' && e.target.checked) {   // режим по умолчанию — как у договора
        compEl('rent', 'multi').checked = (areaLinesOf(recVal('area_lines')) || []).length > 0;
        if (rentMulti() && !rentLinesEd) mountRentLines(defaultRentLines(), true);
        showRentMode();
        if (rentMulti()) return;
      }
      if (e.target.checked && !compEl(c.key, 'value').value) prefill(c);
      if (e.target.checked) compEl(c.key, 'value').focus();
    });
    const val = compEl(c.key, 'value');
    val.addEventListener('input', function() { sanitizeInput(val, 'money'); compCalc(c); });
    val.addEventListener('blur', function() { if (/^\d+(,\d{0,2})?$/.test(val.value.trim())) val.value = fixed2Input(val.value); });
    const basis = compEl(c.key, 'basis');
    if (basis) basis.addEventListener('change', function() { compCalc(c); });
  });
  function openForm(p) {
    editId = p ? p.id : null;
    rentLinesEd = null; compEl('rent', 'lines').innerHTML = ''; compEl('rent', 'multi').checked = false;
    PRICE_COMPONENTS.forEach(function(c) { setComp(c, false); compEl(c.key, 'value').value = ''; compCalc(c); });
    if (p) {
      fromEl.value = p.date_from || ''; toEl.value = isOpenEnd(p.date_to) ? '' : p.date_to; noteEl.value = p.note || '';
      PRICE_COMPONENTS.forEach(function(c) {
        if (!c.on(p)) return;
        setComp(c, true);
        const basis = compEl(c.key, 'basis'); if (basis) basis.value = c.basis(p);
        compEl(c.key, 'value').value = fixed2Input(c.value(p));
        compCalc(c);
        if (c.key === 'rent' && (areaLinesOf(p.rent_lines) || []).length) { compEl('rent', 'multi').checked = true; mountRentLines(areaLinesOf(p.rent_lines)); showRentMode(); }
      });
    } else { fromEl.value = dateToIso(today()); toEl.value = ''; noteEl.value = ''; }
    formEl.style.display = 'block';
    fromEl.focus();
  }
  function closeForm() { formEl.style.display = 'none'; editId = null; statusEl.textContent = ''; }
  addBtn.addEventListener('click', function() { if (formEl.style.display === 'none') openForm(null); else closeForm(); });
  cancelBtn.addEventListener('click', closeForm);
  saveBtn.addEventListener('click', async function() {
    if (!fromEl.value) { cmToast('Укажите дату начала периода'); fromEl.focus(); return; }
    for (const el of [fromEl, toEl]) { const dp = dateProblem(el.value); if (dp) { cmToast((el === fromEl ? 'Начало' : 'Окончание') + ' периода: ' + dp); el.focus(); return; } }
    if (toEl.value && toEl.value < fromEl.value) { cmToast('Окончание периода раньше начала'); toEl.focus(); return; }
    // периоды одного договора не пересекаются (без окончания — бессрочный, до OPEN_END)
    const newTo = toEl.value || OPEN_END;
    const clash = items.find(function(p) { return p.id !== editId && p.date_from <= newTo && fromEl.value <= (p.date_to || OPEN_END); });
    if (clash) { cmToast('Период пересекается с уже добавленным: ' + periodRange(clash) + '. Измените даты или сначала поправьте тот период'); fromEl.focus(); return; }
    const chosen = PRICE_COMPONENTS.filter(function(c) { return compEl(c.key, 'on').checked; });
    if (!chosen.length) { cmToast('Отметьте хотя бы одну цену, которая меняется в этом периоде'); return; }
    const rentLines = rentMulti() && chosen.some(function(c) { return c.key === 'rent'; }) ? (rentLinesEd ? rentLinesEd.valid() : []) : null;
    if (rentLines && !rentLines.length) { cmToast('Арендная плата: укажите площади и ставки'); return; }
    for (const c of chosen) { if (c.key === 'rent' && rentLines) continue; const nv = numOf(compEl(c.key, 'value').value); if (nv === null || nv < 0) { cmToast(c.title + ': укажите новое значение (можно 0)'); compEl(c.key, 'value').focus(); return; } }   // 0 — например, арендные каникулы
    const on = function(key) { return chosen.some(function(c) { return c.key === key; }); };
    const val = function(key) { return on(key) ? numOf(compEl(key, 'value').value) : null; };
    const bas = function(key) { const b = compEl(key, 'basis'); return on(key) && b ? b.value : null; };
    if (chosen.some(function(c) { return !(c.key === 'rent' && rentLines) && bas(c.key) === 'period'; }) && isOpenEnd(newTo)) { cmToast('Для суммы за весь период укажите дату окончания'); toEl.focus(); return; }
    // «по» не указана — период без даты окончания
    const values = { contract_type: type, contract_ref_id: id, date_from: fromEl.value, date_to: newTo, unit: 'month', note: noteEl.value.trim(),
      rent_on: on('rent'), basis: bas('rent') || 'per_sqm', amount: val('rent'), rent_lines: null,
      utility_on: on('utility'), utility_basis: bas('utility'), utility_value: val('utility'),
      deposit_on: on('deposit'), deposit_value: val('deposit') };
    // аренда по площадям: в периоде — строки и итог суммой в месяц (ставки за метр на всю площадь нет)
    if (rentLines) {
      const t = areaLinesTotals(rentLines); Object.assign(values, { rent_lines: rentLines, basis: 'fixed', amount: t.rent });
      if (t.utility !== null && values.utility_on) Object.assign(values, { utility_basis: 'fixed', utility_value: t.utility });
    }
    const previousPeriod = items.find(function(p) { return p.id === editId; });
    saveBtn.disabled = true; statusEl.textContent = 'Сохранение…';
    try {
      if (editId) await ctx.api.resource('contract_price_periods').update({ filterByTk: editId, values: values });
      else await ctx.api.resource('contract_price_periods').create({ values: values });
      logHistory(type, id, [{ action: 'price', text: (editId ? 'Изменён период ' : 'Добавлен период ') + periodRange(values) + ': ' + priceLabel(values) }]);
      closeForm();
      if (await refresh()) await applySchedule(previousPeriod);
    } catch (e) { cmToast('Не удалось сохранить период'); statusEl.textContent = ''; }
    finally { saveBtn.disabled = false; }
  });

  async function applyToContract(updates, opts) {
    const resp = await updateWithHistory(coll, id, updates, opts);
    const all = Object.assign({}, updates, (resp && resp.__cmDerived) || {});
    if (r) Object.assign(r, all);
    if (!cmCardLive(overlay)) return all;
    syncDerivedDom(all, overlay);
    if (type === 'active' && r) renderAllActiveReadonly(overlay, r);
    return all;
  }
  // Текущие цены договора = периоды на сегодня, иначе основные значения (та же логика, что у ночного scripts/apply_price_schedule.py).
  // При смене — запись в историю и уведомление прикреплённой бухгалтерии (кроме того, кто сменил).
  async function applySchedule(previousPeriod) {
    if (type !== 'active' || !r || !canEdit || !cmCardLive(overlay)) return;
    const tgt = scheduleTarget(items, Object.assign({}, r, { area_sqm: recVal('area_sqm'), area_lines: recVal('area_lines') }), todayIsoLocal(), previousPeriod);
    const upd = {}, changed = [];
    // несколько площадей: площадь договора — на сегодня (по периоду аренды или основным площадям)
    if (hasKey(tgt.values, 'area_sqm')) {
      const currentArea = numOf(r.area_sqm), nextArea = tgt.values.area_sqm;
      if (currentArea === null || nextArea === null ? currentArea !== nextArea : Math.abs(currentArea - nextArea) >= 0.005) upd.area_sqm = nextArea;
    }
    PRICE_COMPONENTS.forEach(function(c) {
      let touched = false;
      [c.perField, c.amtField].forEach(function(k) {
        if (!k || !hasKey(tgt.values, k)) return;   // ключа нет — поле не трогаем
        const nv = tgt.values[k], cv = numOf(r[k]);
        if (nv === null && cv === null) return;
        if (nv !== null && cv !== null && Math.abs(nv - cv) < 0.005) return;
        upd[k] = nv; touched = true;
      });
      if (touched) changed.push(c);
    });
    if (!changed.length) {   // сменилась только площадь (цены те же) — тихо, без уведомлений
      if (hasKey(upd, 'area_sqm')) { try { await applyToContract(upd, { schedule: true }); } catch (e) { /* ignore */ } }
      return;
    }
    const text = changed.map(function(c) { const p = tgt.active[c.key]; return p ? c.title + ' по периоду ' + periodRange(p) + ': ' + compLabel(c, p) : c.title + ': основное значение ' + baseLabel(c, r); }).join('; ');
    try {
      await applyToContract(upd, { schedule: true });
      if (!cmCardLive(overlay)) return;
      logHistory(type, id, [{ action: 'price', text: text }]);
      const me = await getCurrentUser();
      const title = 'Договор ' + (r.contract_number || r.object_name || ('#' + id));
      (await membersForRole(r.contract_members || [], 'accounting_dept')).forEach(function(m) {
        if (me && m.id === me.id) return;
        createNotification(m.id, id, title, 'Изменились цены. ' + text, 'active', 'status');
      });
      cmToast('Цены в договоре обновлены. ' + text);
      renderSummary();
    } catch (e) { cmToast('Не удалось обновить цены договора'); }
  }
  return true;
}

// ---------- статусы-светофоры (только активные договоры) ----------
const STATUS_TONES = {
  green: { bg: '#e5f1ea', border: '#b9d9c5', fg: '#2f7d4f' },
  amber: { bg: '#f6eedb', border: '#e8d3a6', fg: '#8a5a00' },
  red: { bg: '#f9e6e6', border: '#e7b9b9', fg: '#c23b3b' },
  blue: { bg: '#eef2f9', border: '#dde5f3', fg: '#121d3a' },
  purple: { bg: '#f9f0ff', border: '#d3adf7', fg: '#531dab' }
};
// значения имеют числовой префикс, чтобы при сортировке по столбцу проблемные («красные») шли первыми
const STATUS_OPTIONS = {
  contract_status: [
    { value: '3_ok', label: 'В порядке', tone: 'green' },
    { value: '2_attention', label: 'Требует внимания', tone: 'amber' },
    { value: '2_changes', label: 'Изменения', tone: 'blue' },
    { value: '2_docs', label: 'Не хватает документов', tone: 'blue' },
    { value: '2_terminating', label: 'На расторжении', tone: 'purple' },   // ставится сам за 90 дней до даты расторжения
    { value: '1_problem', label: 'Проблема', tone: 'red' }
  ]
};
function statusPill(name, value) {
  if (!value) return '<span style="color:#8a92a3;">Не задан</span>';
  const o = (STATUS_OPTIONS[name] || []).find(function(x) { return x.value === value; });
  if (!o) return escRaw(value);
  const t = STATUS_TONES[o.tone];
  return '<span class="cm-pill" style="background:' + t.bg + ';border-color:' + t.border + ';color:' + t.fg + ';">' + escRaw(o.label) + '</span>';
}

// ---------- допстили: банк по БИК, контакты ----------
if (!document.getElementById('cm-extra-style')) {
  const st = document.createElement('style');
  st.id = 'cm-extra-style';
  st.textContent = `
    .cm-bik-hint { font-size: 12px; margin-top: 3px; min-height: 0; }
    .cm-field-msg { font-size: 12px; color: #c23b3b; margin-top: 3px; }
    .cm-pill { display: inline-block; border: 1px solid; border-radius: 6px; padding: 4px 12px; font-size: 12px; line-height: 18px; font-weight: 500; white-space: nowrap; }
    .cm-derived-hint { font-size: 12px; color: #5b6478; margin-top: 3px; }
    .cm-derived-hint a { color: #1c2d58; text-decoration: none; font-weight: 600; }
    .cm-price-hint { font-size: 12px; color: #5b6478; margin: 0 0 8px; }
    .cm-price-summary { background: #f3f5f9; border: 1px solid #dfe3ec; border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 8px; line-height: 1.6; }
    .cm-price-summary b { color: #1f2433; }
    .cm-price-base { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; background: #eef2f9; border: 1px solid #dde5f3; border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 8px; }
    .cm-sched-badge { display: inline-block; font-size: 11px; color: #8a5a00; background: #f6eedb; border: 1px solid #e8d3a6; border-radius: 4px; padding: 0 6px; margin-left: 6px; font-weight: 500; }
    .cm-price-summary .warn { color: #8a5a00; }
    .cm-price-row { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; border-bottom: 1px solid #f3f5f9; }
    .cm-price-row.now { background: #e5f1ea; margin: 0 -8px; padding-left: 8px; padding-right: 8px; border-radius: 4px; }
    .cm-price-main { flex: 1; min-width: 0; }
    .cm-price-dates { font-weight: 600; font-size: 13.5px; color: #1f2433; }
    .cm-price-line { font-size: 13px; color: #3a4256; margin-top: 2px; }
    .cm-price-total { color: #1f2433; font-weight: 600; }
    .cm-price-form { margin-top: 10px; padding: 12px; border: 1px solid #dfe3ec; border-radius: 6px; background: #f3f5f9; }
    .cm-price-comps { display: flex; flex-direction: column; gap: 8px; }
    .cm-price-comp { border: 1px solid #dfe3ec; border-radius: 8px; background: #fff; padding: 8px 12px; }
    .cm-price-comp.on { border-color: #dde5f3; background: #eef2f9; }
    .cm-price-check { display: flex; align-items: center; gap: 8px; font-size: 14px; cursor: pointer; user-select: none; font-weight: 500; }
    .cm-price-check input { width: 16px; height: 16px; cursor: pointer; }
    .cm-price-comp-fields { display: flex; align-items: flex-end; gap: 12px; margin: 10px 0 2px 24px; flex-wrap: wrap; }
    .cm-price-comp-field .cm-label { margin-bottom: 4px; }
    .cm-price-comp-fields select.cm-field-input { width: 280px; }
    .cm-price-comp-fields input.cm-field-input { width: 200px; }
    .cm-price-comp-calc { font-size: 12.5px; color: #3a4256; padding-bottom: 9px; }
    .cm-price-form-grid, .cm-contact-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; }
    .cm-hist-row { padding: 6px 0; border-bottom: 1px solid #f3f5f9; font-size: 13px; }
    .cm-hist-meta { color: #5b6478; font-size: 11.5px; margin-bottom: 1px; }
    .cm-hist-body { color: #1f2433; word-break: break-word; }
    .cm-completed-banner { background: #e5f1ea; border: 1px solid #b9d9c5; color: #2f7d4f; border-radius: 6px; padding: 8px 12px; font-size: 13px; margin-bottom: 16px; }
    .cm-contact-card { display: flex; align-items: flex-start; gap: 10px; padding: 8px 0; border-bottom: 1px solid #f3f5f9; }
    .cm-contact-main { flex: 1; min-width: 0; }
    .cm-contact-name { font-weight: 600; font-size: 13.5px; color: #1f2433; }
    .cm-contact-pos { font-weight: 400; color: #5b6478; font-size: 12.5px; }
    .cm-contact-lines { display: flex; flex-wrap: wrap; gap: 4px 16px; margin-top: 2px; font-size: 13px; }
    .cm-contact-lines a { color: #1c2d58; text-decoration: none; }
    .cm-contact-lines a:hover { text-decoration: underline; }
    .cm-contact-actions { display: flex; gap: 10px; flex-shrink: 0; }
    .cm-contact-actions a { color: #5b6478; text-decoration: none; cursor: pointer; }
    .cm-contact-actions a:hover { color: #1c2d58; }
    .cm-contact-form { margin-top: 10px; padding: 12px; border: 1px solid #dfe3ec; border-radius: 6px; background: #f3f5f9; }
    /* доп. соглашение — отдельная карточка с номером, файлы внутри — своим списком */
    .cm-contact-card.cm-add-card { border: 1px solid #dfe3ec; border-left: 3px solid #1c2d58; border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; background: #fff; }
    .cm-add-num { display: inline-block; min-width: 22px; padding: 0 6px; margin-right: 8px; border-radius: 10px; background: #1c2d58; color: #fff; font-size: 11.5px; font-weight: 600; text-align: center; line-height: 20px; }
    .cm-add-files { margin-top: 8px; border: 1px solid #eef1f6; border-radius: 4px; font-size: 12.5px; }
    .cm-add-files .cm-file-row { padding: 5px 8px; }
  `;
  document.head.appendChild(st);
}

async function registryRequisite(kind, value) {
  const r = await fetch('/rqsvc/registry/requisites', {
    method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: kind, value: value })
  });
  if (!r.ok) throw new Error('Справочник недоступен');
  return r.json();
}
const bikCache = {};
async function lookupBik(bik) {
  if (Object.prototype.hasOwnProperty.call(bikCache, bik)) return bikCache[bik];
  const rec = await registryRequisite('bik', bik);
  bikCache[bik] = rec;
  return rec;
}
// в песочнице NocoBase конструктора Event нет (new Event падает) — старый document.createEvent работает;
// без события автосохранение этапа не видит программно подставленное значение
function makeDomEvent(type) {
  try { return new Event(type, { bubbles: true }); } catch (e) { /* песочница */ }
  try { const ev = document.createEvent('Event'); ev.initEvent(type, true, true); return ev; } catch (e) { return null; }
}
function fireInput(el) {
  const ev = makeDomEvent('input');
  if (ev) el.dispatchEvent(ev);
}
function fireChange(el) {
  const ev = makeDomEvent('change');
  if (ev) el.dispatchEvent(ev);
}
function attachBikLookup(el) {
  if (el.__cmBikLookup) return;
  el.__cmBikLookup = true;
  const scope = el.closest('.cm-stage-form') || el.closest('form') || el.parentNode;
  const hint = document.createElement('div');
  hint.className = 'cm-bik-hint';
  el.parentNode.appendChild(hint);
  let auto = null;
  let seq = 0;
  function setHint(color, text) { hint.style.color = color; hint.textContent = text; }
  function bankFields() {
    return { bn: scope.querySelector('[data-field="bank_name"]'), ca: scope.querySelector('[data-field="corr_account"]') };
  }
  function lock(inp, on) {
    if (!inp) return;
    inp.readOnly = !!on;
    inp.style.background = on ? '#f3f5f9' : '';
  }
  function unlockBank() { const f = bankFields(); lock(f.bn, false); lock(f.ca, false); }
  function clearAuto() {
    unlockBank();
    if (!auto) return;
    const f = bankFields();
    if (f.bn && f.bn.value === auto.bank) { f.bn.value = ''; fireInput(f.bn); }
    if (f.ca && f.ca.value === auto.corr) { f.ca.value = ''; fireInput(f.ca); }
    auto = null;
  }
  function paint() {
    el.style.borderColor = el.__bikState === 'ok' ? '#2f7d4f' : (el.__bikState === 'bad' ? '#c23b3b' : '');
    if (typeof revalidateAccounts === 'function') revalidateAccounts(scope);
  }
  async function run() {
    const my = ++seq;
    const v = el.value;
    if (!v) { el.__bikState = ''; setHint('#5b6478', ''); clearAuto(); paint(); return; }
    if (v.length !== 9) { el.__bikState = 'partial'; setHint('#5b6478', 'Введите 9 цифр БИК (ещё ' + (9 - v.length) + ')'); clearAuto(); paint(); return; }
    if (v.slice(0, 2) !== '04') { el.__bikState = 'bad'; setHint('#c23b3b', '✗ Некорректный БИК: у российских банков он начинается с 04'); clearAuto(); paint(); return; }
    el.__bikState = 'pending'; setHint('#5b6478', 'Проверяю БИК…'); paint();
    let rec = null;
    try { rec = await lookupBik(v); }
    catch (e) { if (my !== seq) return; el.__bikState = 'unknown'; setHint('#8a5a00', 'Справочник БИК сейчас недоступен — данные банка введите вручную'); paint(); return; }
    if (my !== seq || el.value !== v) return;
    if (!rec) { el.__bikState = 'bad'; clearAuto(); setHint('#c23b3b', '✗ Некорректный БИК — банка с таким БИК нет в справочнике ЦБ'); paint(); return; }
    el.__bikState = 'ok';
    setHint('#2f7d4f', '✓ БИК корректен · ' + rec.bank_name + (rec.city ? ' · ' + rec.city : ''));
    const f = bankFields();
    auto = { bank: rec.bank_name || '', corr: rec.corr_account || '' };
    if (f.bn) { if (f.bn.value !== auto.bank) { f.bn.value = auto.bank; fireInput(f.bn); } lock(f.bn, !!auto.bank); }
    if (f.ca) { if (f.ca.value !== auto.corr) { f.ca.value = auto.corr; fireInput(f.ca); } lock(f.ca, !!auto.corr); }
    paint();
  }
  el.addEventListener('input', run);
  if (el.value) run();
}

// ---------- реквизиты арендатора по ИНН из DaData (findById/party) ----------
// Сервис реестра выполняет запрос DaData и возвращает реквизиты.
const PARTY_STATUS = { LIQUIDATING: 'ликвидируется', LIQUIDATED: 'ликвидирована', BANKRUPT: 'банкротство', REORGANIZING: 'реорганизация' };
function tenantTypeShowsRegistryStatus(type, registryType) {
  return !type || ((type === 'ИП' || type === 'Юрлицо') && (!registryType || type === registryType));
}
// Keep only recent observations for the active identity/role. An in-flight lookup is shared between
// the existing requisite hint/badge and the fact panel. The panel cannot trigger an external lookup.
const partyStore = {context:'', entries:new Map()};
function partyEntries() {
  const identity=String(authToken() || '')+'|'+String(ctx.api.auth && ctx.api.auth.role || '');
  if (partyStore.context!==identity) { partyStore.context=identity;partyStore.entries=new Map(); }
  return partyStore.entries;
}
function existingPartyLookup(inn) {
  const current=partyEntries().get(inn);
  return current && current.until>Date.now() ? current.promise : null;
}
function lookupParty(inn) {
  const current=existingPartyLookup(inn);
  if(current) return current;
  const entries=partyEntries();
  const promise=fetchParty(inn).then(function(value){
    if (!value && entries.get(inn)?.promise===promise) entries.delete(inn);
    return value;
  });
  if(entries.size>=200)entries.delete(entries.keys().next().value);
  entries.set(inn,{until:Date.now()+3600000,promise:promise});
  return promise;
}
async function fetchParty(inn) {
  let sug;
  try { sug = await registryRequisite('inn', inn); }
  catch (e) { return null; }
  let out;
  if (!sug) out = { found: false };
  else {
    const d = sug.data || {};
    const st = (d.state && d.state.status) || '';
    const liq = d.state && d.state.liquidation_date ? fromISODateDisplay(dateToIso(new Date(d.state.liquidation_date))) : '';
    const mgmtName = (d.management && d.management.name) || '';
    const mgmtPost = d.management && d.management.post ? d.management.post.charAt(0) + d.management.post.slice(1).toLowerCase() : '';
    out = { found: true, inn: String(d.inn || ''), name: sug.value, status: st, statusText: PARTY_STATUS[st] ? PARTY_STATUS[st] + (st === 'LIQUIDATED' && liq ? ' ' + liq : '') : '',
      values: d.type === 'INDIVIDUAL'
        ? { tenant_type: 'ИП', tenant_name: sug.value || '', ogrn: d.ogrn || '',
            legal_address: (d.address && (d.address.unrestricted_value || d.address.value)) || '' }
        : { tenant_type: 'Юрлицо', tenant_name: (d.name && d.name.short_with_opf) || sug.value || '', kpp: d.kpp || '', ogrn: d.ogrn || '',
            legal_address: (d.address && (d.address.unrestricted_value || d.address.value)) || '', director_post: mgmtPost, director: mgmtName } };
  }
  out.checkedAt = new Date().toISOString();
  return out;
}
// самозанятый ли (плательщик НПД) — официальный статус показывается ниже блока контрагента.
// @include src/_npd-status.js
function partyStatusBadge(p) {
  if (!p || !p.statusText) return '';
  const style = p.status === 'REORGANIZING' ? 'color:#785000;background:#f6eedb;border-color:#e8d3a6;' : 'color:#9c2534;background:#f9e6e6;border-color:#e7b9b9;';
  return '<span class="cm-sched-badge" style="' + style + '">⚠ ' + escRaw(p.statusText) + '</span>';
}
function attachInnLookup(el) {
  if (el.__cmInnLookup) return;
  el.__cmInnLookup = true;
  const scope = el.closest('.cm-stage-form') || el.closest('[data-active-form]') || el.parentNode;
  const hint = document.createElement('div');
  hint.className = 'cm-bik-hint';
  el.parentNode.appendChild(hint);
  let seq = 0;
  function typeSel() { return scope.querySelector('[data-field="tenant_type"]'); }
  function currentType() {
    const t = typeSel();
    if (t) return t.value;
    const root = el.closest('#contract-modal-root');
    return root && root.__cmActiveRec ? root.__cmActiveRec.tenant_type || '' : '';
  }
  // значения, которые пишем в договор: для каждого типа — только его реквизиты
  async function saveOutside(extra) {
    const root = el.closest('#contract-modal-root');
    if (!Object.keys(extra).length || !root || !root.__cmActiveId || !root.__cmActiveRec) return;
    const rec = root.__cmActiveRec;
    Object.keys(extra).forEach(function(k) { if (rec[k] === extra[k]) delete extra[k]; });
    if (!Object.keys(extra).length) return;
    try { await updateWithHistory(root.__cmActiveColl || 'rental_contracts', root.__cmActiveId, extra); Object.assign(rec, extra); renderAllActiveReadonly(root, rec); }
    catch (err) { cmToast('Не удалось сохранить название арендатора'); }
  }
  async function applyValues(val) {
    const extra = {};
    Object.keys(val).forEach(function(n) {
      if (val[n] === undefined || val[n] === null) return;
      const f = scope.querySelector('[data-field="' + n + '"]');
      if (f) { if (f.value !== val[n]) { f.value = val[n]; fireInput(f); if (f.tagName === 'SELECT') fireChange(f); } }
      else if (val[n] !== '') extra[n] = val[n];
    });
    applyTenantTypeToForm(scope, val.tenant_type);
    await saveOutside(extra);
  }
  function link(text, cls) { return ' <a href="#" class="' + cls + '" style="color:#1c2d58;font-weight:600;text-decoration:none;">' + text + '</a>'; }
  // реквизиты, найденные по последнему ИНН: стёрли или изменили ИНН — поля с этими же значениями очищаются (как у БИК);
  // исправленное вручную не трогаем, поля из других блоков карточки — тоже (они сохраняются сразу, а правку ИНН можно отменить)
  let found = null;
  function clearFound() {
    if (!found) return;
    const vals = found.values;
    found = null;   // смена типа арендатора снова запускает run() — без этого очистка пошла бы по кругу
    Object.keys(vals).forEach(function(n) {
      const f = n !== 'inn' && vals[n] && scope.querySelector('[data-field="' + n + '"]');
      if (!f || f.value !== vals[n]) return;
      f.value = ''; fireInput(f); if (f.tagName === 'SELECT') fireChange(f);
    });
    applyTenantTypeToForm(scope);
  }
  async function run() {
    const my = ++seq;
    const v = String(el.value || '').replace(/\D/g, '');
    if (found && v !== found.inn) clearFound();
    if (!/^(\d{10}|\d{12})$/.test(v) || !innValid(v)) { hint.innerHTML = ''; return; }
    if ((currentType() === 'Физлицо' || currentType() === 'Самозанятый') && v.length === 12) {
      hint.style.color = '#5b6478'; hint.textContent = currentType()==='Самозанятый'
        ? 'Самозанятый: паспорт и адрес регистрации заполните вручную'
        : 'Частное лицо: реквизиты из реестров не подставляются — заполните паспорт и адрес регистрации';
      const card=el.closest('#contract-modal-root,#forming-modal-root,#draft-modal-root');
      if(currentType()==='Физлицо' && !/^0+$/.test(v) && card?.__counterpartyPromptNpd) {
        hint.insertAdjacentHTML('beforeend',link('Проверить НПД', 'cm-party-npd-manual'));
        hint.querySelector('.cm-party-npd-manual').addEventListener('click',function(e) {
          e.preventDefault();
          if(my===seq) card.__counterpartyPromptNpd(v,async function(){ await applyValues({tenant_type:'Самозанятый'});run(); });
        });
      }
      return;
    }
    hint.style.color = '#5b6478'; hint.textContent = v.length === 10 ? 'Ищу организацию по ИНН…' : 'Ищу индивидуального предпринимателя по ИНН…';
    let p = null;
    try { p = await lookupParty(v); } catch (e) { p = null; }
    if (my !== seq) return;
    if (!p) { hint.style.color = '#5b6478'; hint.textContent = 'Сервис проверки ИНН сейчас недоступен — реквизиты введите вручную'; return; }
    if (!p.found) {
      if (v.length === 12) {
        // 12 цифр и нет в реестре ИП — это ИНН частного лица
        hint.style.color = '#5b6478';
        hint.innerHTML = 'ИНН физического лица: в реестре индивидуальных предпринимателей не найден.' + (currentType() !== 'Физлицо' && currentType() !== 'Самозанятый' ? link('Арендатор — частное лицо', 'cm-party-person') : '');
        const a = hint.querySelector('.cm-party-person');
        if (a) a.addEventListener('click', async function(e) { e.preventDefault(); await applyValues({ tenant_type: 'Физлицо' }); run(); });
      } else { hint.style.color = '#8a5a00'; hint.textContent = 'Организация с таким ИНН не найдена в ЕГРЮЛ'; }
      return;
    }
    const val = p.values;
    found = { inn: v, values: val };
    const differs = Object.keys(val).some(function(n) {
      if (!val[n]) return false;
      const f = scope.querySelector('[data-field="' + n + '"]');
      if (f) return f.value !== val[n];
      const root = el.closest('#contract-modal-root');
      return !(root && root.__cmActiveRec && root.__cmActiveRec[n] === val[n]);
    });
    hint.style.color = p.status === 'ACTIVE' ? '#1f693f' : '#465269';
    hint.innerHTML = (p.status === 'ACTIVE' ? '✓ ' : '') + escRaw(p.name) + partyStatusBadge(p)
      + '<div style="color:#5b6478;margin-top:2px;">' + escRaw([val.kpp && 'КПП ' + val.kpp, val.ogrn && (val.tenant_type === 'ИП' ? 'ОГРНИП ' : 'ОГРН ') + val.ogrn, val.legal_address, [val.director_post, val.director].filter(Boolean).join(' ')].filter(Boolean).join(' · ')) + '</div>'
      + (differs ? link('Подставить реквизиты', 'cm-party-apply') : '');
    const a = hint.querySelector('.cm-party-apply');
    if (a) a.addEventListener('click', async function(e) {
      e.preventDefault();
      await applyValues(val);
      cmToast('Реквизиты подставлены из ' + (val.tenant_type === 'ИП' ? 'ЕГРИП' : 'ЕГРЮЛ') + ' — проверьте и сохраните');
      run();
    });
  }
  el.__cmInnRun = run;
  el.addEventListener('input', run);
  if (el.value) run();
}
// @include src/_counterparty-review.js

// метка «ликвидирована / банкротство» у ИНН в режиме просмотра карточки
async function paintInnStatus(root, rec) {
  const cells = root.querySelectorAll('[data-inn-ro]');
  for (let i = 0; i < cells.length; i++) {
    const inn = cells[i].getAttribute('data-inn-ro');
    if (!/^(\d{10}|\d{12})$/.test(inn) || cells[i].__cmPainted === inn) continue;
    const typeEl = root.querySelector('[data-field="tenant_type"]');
    const type = (typeEl && typeEl.value) || (rec && rec.tenant_type) || (root.__cmActiveRec && root.__cmActiveRec.tenant_type) || '';
    if (!tenantTypeShowsRegistryStatus(type)) continue;
    let p = null;
    try { p = await lookupParty(inn); } catch (e) { p = null; }
    const currentTypeEl = root.querySelector('[data-field="tenant_type"]');
    const currentType = (currentTypeEl && currentTypeEl.value) || (rec && rec.tenant_type) || (root.__cmActiveRec && root.__cmActiveRec.tenant_type) || '';
    if (!p || !p.found || !tenantTypeShowsRegistryStatus(currentType, p.values.tenant_type)) continue;
    cells[i].__cmPainted = inn;
    cells[i].insertAdjacentHTML('beforeend', partyStatusBadge(p));
  }
}

async function purgeContractSideData(type, id) {
  const q = '?filter=' + encodeURIComponent(JSON.stringify({ contract_type: type, contract_ref_id: id }));
  const names = ['contract_contacts', 'contract_addendums', 'contract_history', 'contract_price_periods'];
  for (let i = 0; i < names.length; i++) {
    try { await fetch('/api/' + names[i] + ':destroy' + q, { method: 'POST', headers: { Authorization: 'Bearer ' + authToken() } }); }
    catch (e) { /* best-effort */ }
  }
}

function renderContactsSection(prefix) {
  return '<div class="cm-section" id="' + prefix + '-contacts-section">'
    + '<div class="cm-section-title-row"><div class="cm-section-title" style="margin-bottom:0;flex:1;">Контактные данные</div>'
    + '<button class="cm-stage-edit-toggle" id="' + prefix + '-contact-add-btn" style="display:none;"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Контакт</button></div>'
    + '<div id="' + prefix + '-contacts-list">' + crmLoadingShape('list', 'Загрузка контактов…') + '</div>'
    + '<div class="cm-contact-form" id="' + prefix + '-contact-form" style="display:none;">'
    + '<div class="cm-contact-form-grid">'
    + '<div class="cm-field-row"><div class="cm-label">Фамилия, имя, отчество</div><input type="text" class="cm-field-input" id="' + prefix + '-contact-name"></div>'
    + '<div class="cm-field-row"><div class="cm-label">Должность или комментарий</div><input type="text" class="cm-field-input" id="' + prefix + '-contact-position"></div>'
    + '<div class="cm-field-row"><div class="cm-label">Телефон</div><input type="tel" class="cm-field-input" id="' + prefix + '-contact-phone" placeholder="+7 (___) ___-__-__"></div>'
    + '<div class="cm-field-row"><div class="cm-label">Электронная почта</div><input type="email" class="cm-field-input" id="' + prefix + '-contact-email" placeholder="name@example.com"></div>'
    + '</div>'
    + '<div class="cm-stage-edit-actions"><button class="cm-btn-save cm-btn-primary" id="' + prefix + '-contact-save">Сохранить</button>'
    + '<button class="cm-btn-save" id="' + prefix + '-contact-cancel">Отмена</button>'
    + '<span id="' + prefix + '-contact-status" style="font-size:12px;color:#5b6478;align-self:center;"></span></div>'
    + '</div></div>';
}

function renderContactsList(items, canEdit) {
  if (!items.length) return '<div style="color:#8a92a3;font-size:12px;">Контактов нет' + (canEdit ? ' — добавьте кнопкой «+ Контакт»' : '') + '</div>';
  return items.map(function(c) {
    const lines = (c.phone ? '<a href="tel:' + escAttr(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(formatPhoneDisplay(c.phone)) + '</a>' : '')
      + (c.email ? '<a href="mailto:' + escAttr(c.email) + '">' + esc(c.email) + '</a>' : '');
    return '<div class="cm-contact-card" data-contact-id="' + c.id + '"><div class="cm-contact-main">'
      + '<div class="cm-contact-name">' + (c.name ? esc(c.name) : '<span style="color:#5b6478;">Без имени</span>')
      + (c.position ? '<span class="cm-contact-pos"> · ' + esc(c.position) + '</span>' : '') + '</div>'
      + (lines ? '<div class="cm-contact-lines">' + lines + '</div>' : '')
      + '</div>'
      + (canEdit ? '<div class="cm-contact-actions"><a data-contact-edit="' + c.id + '" title="Изменить">✎</a><a data-contact-del="' + c.id + '" title="Удалить">✕</a></div>' : '')
      + '</div>';
  }).join('');
}

async function loadContacts(contractType, contractId) {
  const res = await ctx.api.resource('contract_contacts').list({
    filter: { contract_type: contractType, contract_ref_id: contractId }, sort: ['id'], pageSize: 200
  });
  const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
  const list = Array.isArray(payload) ? payload : [];
  // «Основной контакт» — первым
  return list.filter(function(c) { return c.position === MAIN_CONTACT; }).concat(list.filter(function(c) { return c.position !== MAIN_CONTACT; }));
}
const MAIN_CONTACT = 'Основной контакт';
const CONTACT_COLL = { active: 'rental_contracts', forming: 'forming_contracts', draft: 'draft_contracts' };
// контактные данные (ФИО, телефон, почта) вводятся только в блоке «Контактные данные» — первый контакт
// дублируется в поля договора, чтобы колонки «Ф.И.О. по Договору» / «Телефон» / «Эл. почта» в реестре и поиск по ним работали
async function syncMainContact(contractType, contractId, items) {
  const coll = CONTACT_COLL[contractType];
  if (!coll) return;
  const main = items[0] || {};
  const values = { tenant_fio: main.name || null, phone: main.phone || null, email: main.email || null };
  if (contractType === 'active') values.contact_person = main.name || null;
  try {
    const cur = histPayload(await ctx.api.resource(coll).get({ filterByTk: contractId }));
    Object.keys(values).forEach(function(k) { if ((cur && (cur[k] || null)) === values[k]) delete values[k]; });
    if (Object.keys(values).length) await updateWithHistory(coll, contractId, values);
  } catch (e) { /* best-effort */ }
}

async function wireContacts(overlay, prefix, contractType, contractId, canEdit) {
  const listEl = overlay.querySelector('#' + prefix + '-contacts-list');
  if (!listEl) return;
  const addBtn = overlay.querySelector('#' + prefix + '-contact-add-btn');
  const formEl = overlay.querySelector('#' + prefix + '-contact-form');
  const nameEl = overlay.querySelector('#' + prefix + '-contact-name');
  const posEl = overlay.querySelector('#' + prefix + '-contact-position');
  const phoneEl = overlay.querySelector('#' + prefix + '-contact-phone');
  const emailEl = overlay.querySelector('#' + prefix + '-contact-email');
  const saveBtn = overlay.querySelector('#' + prefix + '-contact-save');
  const cancelBtn = overlay.querySelector('#' + prefix + '-contact-cancel');
  const statusEl = overlay.querySelector('#' + prefix + '-contact-status');
  let items = [];
  let editId = null;

  async function refresh(changed) {
    try { items = await loadContacts(contractType, contractId); }
    catch (e) { if (cmCardLive(overlay)) listEl.textContent = 'Не удалось загрузить контакты'; return; }
    if (!cmCardLive(overlay)) return;
    if (changed) syncMainContact(contractType, contractId, items);
    listEl.innerHTML = renderContactsList(items, canEdit);
    if (!canEdit) return;
    listEl.querySelectorAll('[data-contact-edit]').forEach(function(a) {
      a.addEventListener('click', function() {
        const c = items.find(function(x) { return String(x.id) === a.getAttribute('data-contact-edit'); });
        if (c) openForm(c);
      });
    });
    listEl.querySelectorAll('[data-contact-del]').forEach(function(a) {
      a.addEventListener('click', async function() {
        const c = items.find(function(x) { return String(x.id) === a.getAttribute('data-contact-del'); });
        if (!c) return;
        if (!(await cmConfirm('Удалить контакт «' + (c.name || c.phone || c.email || 'без имени') + '»?'))) return;
        try { await ctx.api.resource('contract_contacts').destroy({ filterByTk: c.id }); logHistory(contractType, contractId, [{ action: 'contact', text: 'Удалён контакт: ' + contactSummary(c) }]); await refresh(true); }
        catch (e) { cmToast('Не удалось удалить контакт'); }
      });
    });
  }
  await refresh();
  if (!cmCardLive(overlay) || !canEdit || !addBtn) return;

  addBtn.style.display = '';
  phoneEl.addEventListener('input', function() { formatPhoneInput(phoneEl); });
  nameEl.addEventListener('input', function() { const v = sanitizeFio(nameEl.value); if (v !== nameEl.value) nameEl.value = v; });
  emailEl.addEventListener('input', function() { const v = emailEl.value.replace(/\s/g, ''); if (v !== emailEl.value) emailEl.value = v; });

  function openForm(c) {
    editId = c ? c.id : null;
    nameEl.value = c ? (c.name || '') : '';
    posEl.value = c ? (c.position || '') : '';
    phoneEl.value = c ? (c.phone ? formatPhoneDisplay(c.phone) : '') : '';
    emailEl.value = c ? (c.email || '') : '';
    formEl.style.display = 'block';
    nameEl.focus();
  }
  function closeForm() { formEl.style.display = 'none'; editId = null; statusEl.textContent = ''; }

  addBtn.addEventListener('click', function() { if (formEl.style.display === 'none') openForm(null); else closeForm(); });
  cancelBtn.addEventListener('click', closeForm);
  saveBtn.addEventListener('click', async function() {
    const values = {
      contract_type: contractType, contract_ref_id: contractId,
      name: normalizeValue('tenant_fio', nameEl.value), position: posEl.value.trim(),
      phone: normalizeValue('phone', phoneEl.value), email: normalizeValue('email', emailEl.value)
    };
    if (!values.name && !values.phone && !values.email) { cmToast('Заполните хотя бы фамилию, телефон или почту'); return; }
    const cErr = validateValue('tenant_fio', values.name, null) || validateValue('phone', values.phone, null) || validateValue('email', values.email, null);
    if (cErr) { cmToast(cErr); return; }
    saveBtn.disabled = true;
    statusEl.textContent = 'Сохранение…';
    try {
      if (editId) await ctx.api.resource('contract_contacts').update({ filterByTk: editId, values: values });
      else await ctx.api.resource('contract_contacts').create({ values: values });
      logHistory(contractType, contractId, [{ action: 'contact', text: (editId ? 'Изменён контакт: ' : 'Добавлен контакт: ') + contactSummary(values) }]);
      closeForm();
      await refresh(true);
    } catch (e) {
      cmToast('Не удалось сохранить контакт');
      statusEl.textContent = '';
    } finally {
      saveBtn.disabled = false;
    }
  });
}

function canArchiveContract(user) {
  return !!(user && !user.crmReadOnly && !(user.roles || []).some(function(role) { return role.name === 'crm_readonly'; }) && (user.__isAdmin || canManageContractLifecycle(user) || hasRole(user, 'accounting_dept')));
}

function contractPdfSections(r, collection, billing) {
  const published = collection === 'rental_contracts' || collection === 'completed_contracts';
  const blocks = published ? ACTIVE_BLOCK_DEFS.filter(function(b) { return !b.activeOnly || collection === 'rental_contracts'; })
    : r.is_quick ? QUICK_BLOCK_DEFS : STAGE_DEFS.slice(0, (r.current_stage || 0) + 1);
  const details = [
    { name: 'end_date', label: 'Дата окончания договора', type: 'date' },
    { name: 'rooms_list', label: 'Помещения', type: 'text' },
    { name: 'payment_status', label: 'Статус оплаты', type: 'status' }
  ];
  if (published || r.is_quick) details.push(
    { name: 'actual_start_date', label: 'Дата фактического начала аренды', type: 'date' },
    { name: 'signing_method', label: 'Способ подписания', type: 'select' }
  );
  const cell = document.createElement('div');
  return blocks.flatMap(function(block, index) {
    const rows = [];
    const activePay = block.key === 'pay' && collection === 'rental_contracts';
    let fields = activePay ? block.fields.filter(function(f) { return f.name === 'calc_comment'; }) : block.fields;
    if (block.key === 'data' || (!published && !r.is_quick && index === 0)) fields = fields.concat(details);
    partyFields(fields, r).forEach(function(f) {
      const raw = r[f.name];
      if (f.type === 'scan' || f.type === 'url') {
        if (raw) rows.push([f.label, String(raw)]);
        return;
      }
      if (f.type !== 'arealines' && f.name !== 'total_amount' &&
          (raw === null || raw === undefined || raw === '') &&
          (!COMPONENT_BY_FIELD[f.name] || r[f.name.replace(/^base_/, '')] == null)) return;
      cell.innerHTML = readonlyFieldValue(f, r);
      if (f.type === 'arealines') {
        const headings = Array.from(cell.querySelectorAll('thead th')).map(function(el) { return el.textContent; });
        cell.querySelectorAll('tbody tr').forEach(function(tr, index) {
          const parts = Array.from(tr.querySelectorAll('td')).map(function(td, i) { return headings[i] + ': ' + td.textContent; });
          rows.push(['Площадь ' + (index + 1), parts.join(' · ')]);
        });
        const total = cell.querySelector('tfoot');
        if (total) {
          const cells = Array.from(total.querySelectorAll('td'));
          rows.push([total.querySelector('th').textContent, [cells[0].textContent + ' ₽ аренда в месяц',
            cells[2] ? cells[2].textContent + ' ₽ сбор в месяц' : ''].filter(Boolean).join(' · ')]);
        }
      } else {
        const value = (f.type === 'textarea' ? String(raw) : cell.textContent).trim();
        if (value && value !== '—') rows.push([f.label, value]);
      }
    });
    if (block.key === 'status' && r.contract_status && r.status_manual != null) {
      rows.push(['Установка статуса', r.status_manual ? 'Вручную' : 'Автоматически']);
    }
    if (activePay) return billing.concat({ title: 'Комментарий к расчётам', rows: rows });
    const section = { title: block.title, rows: rows };
    return block.key === 'pay' || block.title === 'Оплата счетов' ? [section].concat(billing) : [section];
  }).filter(function(section) { return section.rows.length; });
}

function contractPdfBilling(r, type, prices, iso) {
  const sections = [];
  const active = type === 'active' ? scheduleTarget(prices, r, iso) : null;
  if (active) {
    const base = scheduleTarget([], r, iso).values;
    const current = Object.assign({}, r, active.values);
    function rows(values, periods) {
      const present = function(v) { return v == null ? '' : money(v); };
      const result = values.area_sqm == null ? [] : [['Площадь', formatNum(values.area_sqm) + ' м²']];
      PRICE_COMPONENTS.forEach(function(c) {
        const p = periods && periods[c.key];
        const amount = present(values[c.amtField]);
        const rate = c.perField && present(values[c.perField]);
        const lines = [amount && amount + (c.perField ? ' в месяц' : '') + (p && c.basis(p) === 'period' ? ' (в пересчёте)' : ''),
          rate && rate + '/м² в месяц',
          periods && (p ? 'По периоду ' + periodRange(p) : 'Основные условия договора')].filter(Boolean);
        if (amount || rate) result.push([c.title, lines.join('\n')]);
      });
      const total = calcTotal(values.rent_amount, values.utility_amount);
      if (total !== null) result.push(['Итого в месяц', money(total)]);
      return result;
    }
    sections.push({ title: 'Характеристики и расчёты · на ' + fmtDate(iso), rows: rows(current, active.active) },
      { title: 'Основные условия договора', rows: rows(base) });
    const next = PRICE_COMPONENTS.flatMap(function(c) {
      const ch = nextFieldChange(prices, r, iso, c.amtField);
      if (!ch) return [];
      const amount = ch.value === null ? 'сумма не задана' : money(ch.value) + (c.perField ? ' в месяц' : '');
      return [[c.title, 'С ' + fmtDate(ch.date) + ': ' + amount + '\n' +
        (ch.period ? compLabel(c, ch.period) + ' · ' + periodRange(ch.period) : 'Основные условия договора')]];
    });
    if (next.length) sections.push({ title: 'Ближайшие изменения', rows: next });
  }
  if (prices.length) sections.push({ title: 'Дополнительные расчёты аренды', rows: prices.map(function(p) {
    const area = pricePeriodArea(r, p, prices, p.date_from);
    const components = PRICE_COMPONENTS.filter(function(c) { return c.on(p); });
    const appliesNow = active && p.date_from <= iso && (isOpenEnd(p.date_to) || iso <= p.date_to);
    const values = components.map(function(c) {
      const winner = appliesNow && active.active[c.key];
      const status = winner ? (winner === p ? ' · действует' : ' · применяется другой период') : '';
      const monthly = c.perField && c.basis(p) === 'per_sqm' && area > 0
        ? ' · ' + money(mulMoney(c.value(p), area)) + ' в месяц при ' + formatNum(area) + ' м²' : '';
      return c.title + ': ' + compLabel(c, p) + monthly + status;
    });
    const dates = periodRange(p);
    const status = active ? (iso < p.date_from ? '\nПредстоящий' : !isOpenEnd(p.date_to) && p.date_to < iso ? '\nЗавершён' : '') : '';
    return [dates + status, values.concat(p.note ? ['Комментарий: ' + p.note] : []).join('\n') || '—'];
  }) });
  return sections;
}

async function contractPdfRecord(collection, id) {
  const type = HIST_TYPE_BY_COLL[collection];
  const appends = type === 'draft' ? ['contract_files'] : ['contract_files', 'contract_members'];
  if (type === 'completed') appends.push('closing_files');
  const r = histPayload(await ctx.api.resource(collection).get({ filterByTk: id, appends: appends }));
  if (!r || !r.id) throw new Error('Договор недоступен');
  const filter = { contract_type: type, contract_ref_id: id };
  async function rows(name, sort, relations, scope) {
    if (!(await crmCanRequest(name, 'list'))) return [];
    try {
      const list = histPayload(await ctx.api.request({ url: name + ':list', skipNotify: true, params: {
        filter: scope || filter, sort: sort, appends: relations, paginate: false
      } }));
      if (!Array.isArray(list)) throw new Error('Некорректный ответ CRM');
      return list;
    } catch (error) {
      if (error && error.response && error.response.status === 403) return [];
      throw error;
    }
  }
  const [contacts, prices, addendums, chat] = await Promise.all([
    rows('contract_contacts', ['id']),
    rows('contract_price_periods', ['date_from', 'id']),
    rows('contract_addendums', ['created_at', 'id'], ['files']),
    type === 'draft' ? [] : rows('contract_chat_messages', ['created_at', 'id'], ['author', 'attachment'], { owner_contract_id: id, source: type })
  ]);

  const billing = contractPdfBilling(r, type, prices, todayIsoLocal());
  const sections = contractPdfSections(r, collection, billing);
  // A draft in its early stages may have a price period before the payment section exists.
  billing.forEach(function(section) {
    if (section.rows.length && sections.indexOf(section) === -1) sections.push(section);
  });
  const files = new Map();
  const add = function(title, items) {
    const present = items.filter(function(row) { return row[1] != null && row[1] !== ''; });
    if (present.length) sections.push({ title: title, rows: present });
  };
  const text = function(values) { return values.filter(Boolean).join(' · '); };
  const author = function(u, fallback) { return u && (u.nickname || u.username) || fallback; };
  const attach = function(f) {
    const name = fileDisplayName(f) || 'Файл';
    const key = f.id || f.url;
    if (!files.has(key)) files.set(key, { name: name, url: f.url, size: f.size });
    return name;
  };

  const orderedContacts = contacts.filter(function(c) { return c.position === MAIN_CONTACT; })
    .concat(contacts.filter(function(c) { return c.position !== MAIN_CONTACT; }));
  add('Контактные данные', orderedContacts.length ? orderedContacts.map(function(c) {
    return ['Контакт', text([c.name, c.position, c.phone && formatPhoneDisplay(c.phone), c.email])];
  }) : [['Контакт', text([r.tenant_fio || r.contact_person, r.phone && formatPhoneDisplay(r.phone), r.email])]]);
  add('Файлы договора', (r.contract_files || []).map(function(f) {
    const name = fileDisplayName(f);
    return ['Файл', text([attach(f), r.contract_scan_url === name ? 'Скан договора' : '', r.act_scan_url === name ? 'Скан акта' : ''])];
  }));
  add('Дополнительные соглашения', addendums.map(function(a, index) {
    return ['Соглашение ' + (index + 1), [text([a.title || 'Дополнительное соглашение', a.date_signed && fmtDate(a.date_signed)]),
      a.description].concat((a.files || []).map(attach)).filter(Boolean).join('\n')];
  }));
  if (type === 'completed') {
    const amount = r.closure_deposit_amount == null && r.closure_state === 'pending' ? r.deposit_amount : r.closure_deposit_amount;
    const action = CLOSING_DEPOSIT_ACTIONS.find(function(a) { return a[0] === r.closure_deposit_action; });
    const settlement = closingSettlement(Object.assign({}, r, { closure_deposit_amount: amount }));
    add('Завершение договора', [
      ['Порядок завершения', histVal(r.closure_termination_mode, 'closure_termination_mode')],
      ['Обеспечительный платёж', amount == null ? '' : money(amount)],
      ['Решение по платежу', action && action[1]],
      ['Возврат', settlement && money(closingAmount(settlement.refund))],
      ['Удержано', settlement && money(closingAmount(settlement.retained))],
      ['В счёт аренды', settlement && money(closingAmount(settlement.rent))]
    ]);
    add('Документы о завершении', (r.closing_files || []).map(function(f) {
      const doc = (r.closure_documents || []).find(function(d) { return String(d.file_id) === String(f.id); });
      const kind = CLOSING_DOC_KINDS.find(function(k) { return k[0] === (doc && doc.kind || 'other'); });
      return [kind ? kind[1] : 'Документ', text([attach(f), doc && doc.signed_on && fmtDate(doc.signed_on)])];
    }));
  }
  add('Сотрудники по договору', (r.contract_members || []).map(function(u) { return ['Участник', author(u, '#' + u.id)]; }));
  add('Переписка по договору', chat.map(function(m) {
    return [text([nbFmtDateTimeLocal(m.created_at), author(m.author, 'Пользователь')]).slice(0, 160),
      [m.message, m.attachment && attach(m.attachment)].filter(Boolean).join('\n')];
  }));
  return { r: r, sections: sections, files: Array.from(files.values()) };
}

const CONTRACT_PDF_MAX_BYTES = 25 * 1024 * 1024;
async function contractPdfRequest(data, kind) {
  const parts = [], attachments = [];
  let size = 0;
  for (const f of data.files) {
    if (size + (Number(f.size) || 0) > CONTRACT_PDF_MAX_BYTES) throw new Error('Объём выгрузки превышает 25 МБ');
    if (!f.url) throw new Error('Вложение недоступно: ' + f.name);
    const response = await fetch(f.url, { credentials: 'include' });
    if (!response.ok) throw new Error('Не удалось скачать вложение: ' + f.name);
    const blob = await response.blob();
    if (f.size != null && Number(f.size) !== blob.size) throw new Error('Не удалось прочитать вложение целиком: ' + f.name);
    size += blob.size;
    if (size > CONTRACT_PDF_MAX_BYTES) throw new Error('Объём выгрузки превышает 25 МБ');
    attachments.push({ name: f.name, size: blob.size });
    parts.push(blob);
  }
  const body = new Blob([JSON.stringify({ kind: kind, sections: data.sections, attachments: attachments }), '\n'].concat(parts));
  if (body.size > CONTRACT_PDF_MAX_BYTES) throw new Error('Объём выгрузки превышает 25 МБ');
  return body;
}

function wireContractPdf(root, collection, id, kind) {
  if (root.querySelector('.cm-contract-pdf')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cm-btn-save cm-contract-pdf';
  button.textContent = 'Скачать PDF';
  const toolbar = root.querySelector('.cm-modal-toolbar');
  toolbar.insertBefore(button, toolbar.querySelector('#cm-close-btn'));
  button.addEventListener('click', async function() {
    button.disabled = true;
    button.textContent = 'Готовим PDF…';
    try {
      const data = await contractPdfRecord(collection, id);
      if (!data.sections.length) {
        cmToast('В сохранённой карточке пока нет данных');
        return;
      }
      const response = await fetch('/rqsvc/contract-pdf', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/octet-stream' },
        body: await contractPdfRequest(data, kind)
      });
      if (response.status === 413) throw new Error('Объём выгрузки превышает лимит сервера');
      if (!response.ok) throw new Error('Не удалось сформировать PDF');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Карточка договора ' + String(data.r.contract_number || id).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) + '.pdf';
      document.body.appendChild(link);
      try { link.click(); } finally {
        link.remove();
        setTimeout(function() { URL.revokeObjectURL(url); }, 3000);
      }
    } catch (e) {
      cmToast(e && e.message ? e.message : 'Не удалось выгрузить карточку договора');
    } finally {
      button.disabled = false;
      button.textContent = 'Скачать PDF';
    }
  });
}

async function openManagerContract(collection, id) {
  const overlay = document.createElement('div');
  overlay.id = 'contract-modal-root';
  overlay.className = 'cm-open';
  overlay.innerHTML = `
    <div class="ant-modal-mask" style="position:fixed;inset:0;background:#0007;z-index:1000;"></div>
    <div class="ant-modal-wrap" style="position:fixed;inset:0;z-index:1001;overflow:auto;padding:24px 16px;">
      <div class="ant-modal" role="dialog" aria-modal="true" aria-labelledby="cm-manager-title" style="width:100%;max-width:680px;margin:auto;">
        <div class="ant-modal-content" style="position:relative;background:#fff;border-radius:8px;padding:24px;">
          <div class="cm-modal-toolbar"><button type="button" class="ant-btn" aria-label="Закрыть карточку">✕</button></div>
          <h2 class="ant-modal-title" id="cm-manager-title">Карточка договора</h2>
          <div class="cm-section" aria-live="polite">${crmLoadingShape('detail', 'Загрузка договора…', false)}</div>
        </div>
      </div>
    </div>`;
  document.getElementById(overlay.id)?.remove();
  document.body.appendChild(overlay);
  const close = overlay.querySelector('button');
  close.addEventListener('click', closeContractModal);
  document.addEventListener('keydown', onModalEscape);
  close.focus();

  const body = overlay.querySelector('.cm-section');
  try {
    const appends = collection === 'completed_contracts' ? ['contract_files', 'closing_files'] : ['contract_files'];
    const response = await ctx.api.request({
      url: collection + ':get', params: { filterByTk: id, appends: appends }, skipNotify: true
    });
    const contract = histPayload(response);
    if (!contract?.id) {
      body.textContent = 'Договор недоступен';
      return;
    }
    const fields = [
      ['Номер договора', contract.contract_number], ['Объект', contract.object_name],
      ['Арендатор', contract.tenant_name], ['Назначение', contract.purpose],
      ['Площадь, м²', contract.area_sqm], ['Начало аренды', contract.actual_start_date],
      ['Окончание аренды', contract.end_date], ['Дата расторжения', contract.termination_date],
      ['Арендная плата', money(contract.rent_amount)], ['Эксплуатационный сбор', money(contract.utility_amount)],
      ['Обеспечительный платёж', money(contract.deposit_amount)], ['Сумма договора', money(contract.total_amount)]
    ];
    body.innerHTML = fields.map(function(field) {
      return row(field[0], esc(String(field[1] ?? '—')));
    }).join('')
      + row('Файлы договора', renderFilesList(contract.contract_files || []))
      + (collection === 'completed_contracts' ? row('Закрывающие документы', renderFilesList(contract.closing_files || [])) : '');
    body.querySelectorAll('.cm-file-open').forEach(function(link) {
      link.href = link.dataset.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    });
  } catch (error) {
    body.textContent = [403, 404].includes(error.response?.status)
      ? 'Договор недоступен' : 'Не удалось загрузить договор';
  }
}

async function openCompletedContractModal(id) {
  if (ctx.api.auth?.role === 'object_manager') return openManagerContract('completed_contracts', id);
  const overlay = document.createElement('div');
  overlay.id = 'contract-modal-root';
  overlay.innerHTML = `
    <div class="ant-modal-mask" style="position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;"></div>
    <div class="ant-modal-wrap" style="position:fixed;inset:0;z-index:1001;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;">
      <div class="ant-modal" style="width:100%;max-width:min(1800px, 96vw);">
        <div class="ant-modal-content" style="position:relative;background:#fff;border-radius:8px;box-shadow:0 6px 16px rgba(0,0,0,0.12);display:flex;flex-direction:column;max-height:92vh;">
          <div class="cm-modal-toolbar">
            <button id="cm-restore-btn" style="display:none;border:1px solid #b9c6e0;background:#eaf0ff;color:#1c2d58;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Вернуть из архива</button>
            <button id="cm-delete-btn" style="display:none;border:1px solid #e7b9b9;background:#f9e6e6;color:#c23b3b;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Удалить договор</button>
            <button id="cm-close-btn" class="ant-modal-close" style="border:none;background:transparent;cursor:pointer;font-size:18px;line-height:1;color:rgba(0,0,0,0.45);padding:4px;">✕</button>
          </div>
          <div class="ant-modal-header" style="padding:16px 24px;border-bottom:1px solid #dfe3ec;border-radius:8px 8px 0 0;flex-shrink:0;">
            <div class="ant-modal-title" style="font-weight:600;font-size:16px;">Договор в архиве</div>
          </div>
          <div class="cm-body-flex" style="flex:1;min-height:0;">
            <div class="cm-chat-col" id="cm-chat-col">
              <div class="cm-chat-head" id="cm-chat-head" title="Участники и медиафайлы по договору">
                <div class="cm-chat-title">Переписка по договору</div>
                <div class="cm-chat-head-hint">Участники · Медиа ›</div>
              </div>
              <div class="cm-chat-messages" id="cm-chat-messages">${crmLoadingShape('list', 'Загрузка переписки…')}</div>
              <div id="cm-chat-input-area"></div>
            </div>
            <div class="cm-info-panel" id="cm-info-panel"></div>
            <div class="cm-data-col" id="cm-body" style="color:#5b6478;">${crmLoadingShape('detail', 'Загрузка договора…')}</div>
          </div>
          <div class="cm-members-footer" id="cm-members-footer">
            <div class="cm-members-head">
              <div class="cm-members-title">Сотрудники по договору</div>
              <button id="cm-members-add-btn" class="cm-members-add-btn" title="Добавить сотрудника" style="display:none;"><svg class=nb-plus viewBox=0,0,12,12 width=.8em height=.8em style=flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg></button>
              <div class="cm-add-popover" id="cm-add-popover">
                <div class="cm-add-popover-title">Добавить сотрудника</div>
                <div class="cm-add-popover-list" id="cm-add-popover-list">Загрузка…</div>
              </div>
            </div>
            <div id="cm-members-list"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  cmStartCard(overlay);
  markContractNotificationsRead('completed', id);
  overlay.querySelector('.ant-modal-mask').addEventListener('click', closeContractModal);
  overlay.querySelector('#cm-close-btn').addEventListener('click', closeContractModal);
  document.addEventListener('keydown', onModalEscape);
  setTimeout(function() { overlay.classList.add('cm-open'); }, 20);

  const body = overlay.querySelector('#cm-body');
  try {
    const [currentUser, res] = await Promise.all([
      getCurrentUser(),
      ctx.api.resource('completed_contracts').get({ filterByTk: id, appends: ['contract_files', 'contract_members', 'closing_files'] })
    ]);
    if (!cmCardLive(overlay)) return;
    const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
    const pending = r.closure_state === 'pending';
    const canManage = !!(currentUser && (currentUser.__isAdmin || canManageContractLifecycle(currentUser)));
    const canCloseDocs = pending && canArchiveContract(currentUser);
    overlay.querySelector('.ant-modal-title').textContent = pending ? 'Закрытие документов' : 'Договор в архиве';
    const members = r.contract_members || [];
    const isMember = !!(currentUser && members.some(function(m) { return m.id === currentUser.id; }));
    const contractNumber = r.contract_number || ('#' + id);
    const state = { members: members };

    if (canManage) {
      const delBtn = overlay.querySelector('#cm-delete-btn');
      delBtn.style.display = '';
      delBtn.addEventListener('click', async function() {
        if (!(await cmConfirm('Удалить договор из архива «' + contractNumber + '» безвозвратно? Это действие нельзя отменить.'))) return;
        delBtn.disabled = true;
        try {
          await ctx.api.resource('completed_contracts').destroy({ filterByTk: id });
          await purgeContractSideData('completed', id);
          try {
            await fetch('/api/contract_chat_messages:destroy?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: 'completed' })), {
              method: 'POST', headers: { Authorization: 'Bearer ' + authToken() }
            });
          } catch (e) { /* best-effort */ }
          closeContractModal();
          cmToast('Договор удалён');
          setTimeout(function() { location.reload(); }, 400);
        } catch (e) {
          cmToast('Не удалось удалить договор');
          delBtn.disabled = false;
        }
      });
    }

    if (canManage && closingCanRestore(r)) {
      const resBtn = overlay.querySelector('#cm-restore-btn');
      resBtn.style.display = '';
      resBtn.textContent = 'Вернуть в активные';
      resBtn.addEventListener('click', async function() {
        if (Array.from(overlay.querySelectorAll('[data-active-form]')).some(function(f) { return f.style.display !== 'none'; })) { cmToast('Сначала сохраните или отмените изменения в договоре'); return; }
        resBtn.disabled = true;
        try { await restoreContract(id, contractNumber); }
        catch (e) { cmSaveFailure(e, null, 'Не удалось вернуть договор из архива'); }
        resBtn.disabled = false;
      });
    }

    initChat(id, overlay, currentUser, isMember || canCloseDocs, contractNumber, state, 'completed');

    let html = '<div class="cm-completed-banner">' + (pending ? 'Договор завершён · закрывающие документы в работе' : canManage ? 'Договор в архиве · изменения доступны' : 'Договор в архиве · только просмотр') + '</div>';
    html += ACTIVE_BLOCK_DEFS.filter(function(b) { return !b.activeOnly && b.key !== 'areas'; }).map(function(block) { return renderActiveBlockSection(block, r) + (block.key === 'pay' ? renderPricesSection('cm-completed', renderActiveBlockSection(ACTIVE_BLOCK_DEFS.find(function(b) { return b.key === 'areas'; }), r)) : '') + (block.key === 'counterparty' ? renderContactsSection('cm-completed') : ''); }).join('');
    const files = r.contract_files || [];
    html += '<div class="cm-section" id="cm-completed-files-section" style="margin-bottom:0;"><div class="cm-section-title">Файлы</div>'
      + '<div id="cm-completed-files-list">' + renderFilesList(files, canManage ? currentUser : null) + '</div>'
      + (canManage ? '<div class="cm-upload-row"><input type="file" id="cm-completed-file-input" style="display:none;">'
        + '<button class="cm-upload-btn" id="cm-completed-upload-btn"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Прикрепить файл</button>'
        + '<span id="cm-completed-upload-status" style="font-size:12px;color:#5b6478;"></span></div>' : '')
      + '</div>'
      + renderAddendumsSection('cm-completed')
      + renderHistorySection('cm-completed');

    body.style.color = '';
    body.innerHTML = html;
    wireCounterpartyReview(overlay, 'completed_contracts', id, r);
    wireContractPdf(overlay, 'completed_contracts', id, pending ? 'Закрытие документов' : 'Договор в архиве');
    cmSidePanel(overlay, '[data-closing-list]', function() {
      return wireClosingDocuments(overlay, id, r, currentUser, canCloseDocs);
    }, 'Не удалось загрузить документы о завершении');
    paintInnStatus(overlay, r);
    const addAddBtn = overlay.querySelector('#cm-completed-addendum-add-btn');
    if (addAddBtn && !canManage) addAddBtn.style.display = 'none';
    cmLoadCardPanels(overlay, 'cm-completed', 'completed', id, currentUser, canManage, r);
    wireHistory(overlay, 'cm-completed', 'completed', id);
    wireActiveBlockEdits(overlay, id, r, currentUser, 'completed_contracts');
    if (canManage) {
      wireDerivedHints(overlay);
      const refreshCompletedFiles = async function() {
        const r2 = histPayload(await ctx.api.resource('completed_contracts').get({ filterByTk: id, appends: ['contract_files'] }));
        const listEl = overlay.querySelector('#cm-completed-files-list');
        if (listEl) listEl.innerHTML = renderFilesList((r2 && r2.contract_files) || [], currentUser);
        bindFileOpenLinks(overlay);
        bindFileDeleteLinks(overlay, id, 'completed_contracts', refreshCompletedFiles);
      };
      bindFileDeleteLinks(overlay, id, 'completed_contracts', refreshCompletedFiles);
      bindFileUpload(overlay, id, 'completed_contracts', { input: 'cm-completed-file-input', btn: 'cm-completed-upload-btn', status: 'cm-completed-upload-status' }, refreshCompletedFiles, r);
    }
    bindFileOpenLinks(overlay);

    initMembers(id, overlay, members, canManage, contractNumber, state, 'completed_contracts', 'completed', currentUser);
  } catch (e) {
    body.innerHTML = '<span style="color:#c23b3b;">Ошибка загрузки договора: ' + esc(e && e.message ? e.message : e) + '</span>';
  }
}

async function openContractModal(id) {
  if (ctx.api.auth?.role === 'object_manager') return openManagerContract('rental_contracts', id);
  const overlay = document.createElement('div');
  overlay.id = 'contract-modal-root';
  overlay.innerHTML = `
    <div class="ant-modal-mask" style="position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;"></div>
    <div class="ant-modal-wrap" style="position:fixed;inset:0;z-index:1001;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;">
      <div class="ant-modal" style="width:100%;max-width:min(1800px, 96vw);">
        <div class="ant-modal-content" style="position:relative;background:#fff;border-radius:8px;box-shadow:0 6px 16px rgba(0,0,0,0.12);display:flex;flex-direction:column;max-height:92vh;">
          <div class="cm-modal-toolbar">
            <button id="cm-complete-btn" style="display:none;border:1px solid #b9d9c5;background:#e5f1ea;color:#2f7d4f;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Завершить договор</button>
            <button id="cm-delete-btn" style="display:none;border:1px solid #e7b9b9;background:#f9e6e6;color:#c23b3b;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Удалить договор</button>
            <button id="cm-close-btn" class="ant-modal-close" style="border:none;background:transparent;cursor:pointer;font-size:18px;line-height:1;color:rgba(0,0,0,0.45);padding:4px;">✕</button>
          </div>
          <div class="ant-modal-header" style="padding:16px 24px;border-bottom:1px solid #dfe3ec;border-radius:8px 8px 0 0;flex-shrink:0;">
            <div class="ant-modal-title" style="font-weight:600;font-size:16px;">Карточка договора</div>
          </div>
          <div class="cm-body-flex" style="flex:1;min-height:0;">
            <div class="cm-chat-col" id="cm-chat-col">
              <div class="cm-chat-head" id="cm-chat-head" title="Участники и медиафайлы по договору">
                <div class="cm-chat-title">Переписка по договору</div>
                <div class="cm-chat-head-hint">Участники · Медиа ›</div>
              </div>
              <div class="cm-chat-messages" id="cm-chat-messages">${crmLoadingShape('list', 'Загрузка переписки…')}</div>
              <div id="cm-chat-input-area"></div>
            </div>
            <div class="cm-info-panel" id="cm-info-panel"></div>
            <div class="cm-data-col" id="cm-body" style="color:#5b6478;">${crmLoadingShape('detail', 'Загрузка договора…')}</div>
          </div>
          <div class="cm-members-footer" id="cm-members-footer">
            <div class="cm-members-head">
              <div class="cm-members-title">Сотрудники по договору</div>
              <button id="cm-members-add-btn" class="cm-members-add-btn" title="Добавить сотрудника" style="display:none;"><svg class=nb-plus viewBox=0,0,12,12 width=.8em height=.8em style=flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg></button>
              <div class="cm-add-popover" id="cm-add-popover">
                <div class="cm-add-popover-title">Добавить сотрудника</div>
                <div class="cm-add-popover-list" id="cm-add-popover-list">Загрузка…</div>
              </div>
            </div>
            <div id="cm-members-list"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  cmStartCard(overlay);
  markContractNotificationsRead('active', id);
  overlay.querySelector('.ant-modal-mask').addEventListener('click', closeContractModal);
  overlay.querySelector('#cm-close-btn').addEventListener('click', closeContractModal);
  document.addEventListener('keydown', onModalEscape);
  setTimeout(function() { overlay.classList.add('cm-open'); }, 20);

  const body = overlay.querySelector('#cm-body');
  try {
    const [currentUser, res] = await Promise.all([
      getCurrentUser(),
      ctx.api.resource('rental_contracts').get({ filterByTk: id, appends: ['contract_files', 'contract_members'] })
    ]);
    if (!cmCardLive(overlay)) return;
    const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
    r.__kind = 'active';
    const members = r.contract_members || [];
    const isMember = !!(currentUser && members.some(function(m) { return m.id === currentUser.id; }));
    const contractNumber = r.contract_number || ('#' + id);
    const state = { members: members };

    if (canCloseContract(currentUser)) {
      const delBtn = overlay.querySelector('#cm-delete-btn');
      delBtn.style.display = '';
      delBtn.addEventListener('click', async function() {
        if (!(await cmConfirm('Удалить договор «' + contractNumber + '» безвозвратно? Это действие нельзя отменить.'))) return;
        delBtn.disabled = true;
        try {
          await ctx.api.resource('rental_contracts').destroy({ filterByTk: id });
          await purgeContractSideData('active', id);
          try {
            await fetch('/api/contract_chat_messages:destroy?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: 'active' })), {
              method: 'POST', headers: { Authorization: 'Bearer ' + authToken() }
            });
          } catch (e) { /* best-effort */ }
          closeContractModal();
          cmToast('Договор удалён');
          setTimeout(function() { location.reload(); }, 400);
        } catch (e) {
          cmToast('Не удалось удалить договор');
          delBtn.disabled = false;
        }
      });

      const compBtn = overlay.querySelector('#cm-complete-btn');
      compBtn.style.display = '';
      compBtn.addEventListener('click', async function() {
        if (Array.from(overlay.querySelectorAll('[data-active-form]')).some(function(f) { return f.style.display !== 'none'; })) { cmToast('Сначала сохраните или отмените изменения в договоре'); return; }
        compBtn.disabled = true;
        try { await completeContract(id, members, contractNumber); }
        catch (e) { cmSaveFailure(e, null, 'Не удалось завершить договор'); }
        finally { compBtn.disabled = false; }
      });
    }

    initChat(id, overlay, currentUser, isMember, contractNumber, state);

    let html = '';
    html += ACTIVE_BLOCK_DEFS.filter(function(b) { return b.key !== 'areas'; }).map(function(block) { return renderActiveBlockSection(block, r) + (block.key === 'pay' ? renderPricesSection('cm-active', renderActiveBlockSection(ACTIVE_BLOCK_DEFS.find(function(b) { return b.key === 'areas'; }), r)) : '') + (block.key === 'counterparty' ? renderContactsSection('cm-active') : ''); }).join('');

    const files = r.contract_files || [];
    html += '<div class="cm-section" id="cm-active-files-section" style="margin-bottom:0;"><div class="cm-section-title">Файлы</div>'
      + '<div id="cm-active-files-list">' + renderFilesList(files, currentUser, activeScans(r, currentUser)) + '</div>'
      + '<div class="cm-upload-row"><input type="file" id="cm-active-file-input" style="display:none;">'
      + '<button class="cm-upload-btn" id="cm-active-upload-btn"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Прикрепить файл</button>'
      + '<span id="cm-active-upload-status" style="font-size:12px;color:#5b6478;"></span></div></div>'
      + renderAddendumsSection('cm-active')
      + renderHistorySection('cm-active');

    body.style.color = '';
    body.innerHTML = html;
    wireCounterpartyReview(overlay, 'rental_contracts', id, r);
    wireContractPdf(overlay, 'rental_contracts', id, 'Активный договор');
    paintInnStatus(overlay, r);
    cmLoadCardPanels(overlay, 'cm-active', 'active', id, currentUser, canEditActiveBlocks(currentUser), r);
    wireDerivedHints(overlay);
    wireHistory(overlay, 'cm-active', 'active', id);
    wireActiveBlockEdits(overlay, id, r, currentUser);

    async function refreshActiveFiles() {
      const res2 = await ctx.api.resource('rental_contracts').get({ filterByTk: id, appends: ['contract_files'] });
      const r2 = (res2 && res2.data && res2.data.data) ? res2.data.data : (res2 && res2.data) ? res2.data : res2;
      const listEl = overlay.querySelector('#cm-active-files-list');
      r.contract_scan_url = r2.contract_scan_url; r.act_scan_url = r2.act_scan_url;
      if (listEl) listEl.innerHTML = renderFilesList(r2.contract_files || [], currentUser, activeScans(r, currentUser));
      bindFileOpenLinks(overlay);
      bindFileDeleteLinks(overlay, id, 'rental_contracts', refreshActiveFiles);
      bindScanMarks(overlay, id, r, refreshActiveFiles);
      await overlay.__cmRefreshStatus();
    }
    // статус считает база — после любых изменений договора (поля, файлы, доп. соглашения, периоды цены) перечитываем его
    overlay.__cmRefreshStatus = async function() {
      try {
        const s = histPayload(await ctx.api.resource('rental_contracts').get({ filterByTk: id }));
        if (!s) return;
        ['contract_status', 'status_reason', 'status_manual', 'status_auto_key'].forEach(function(k) { r[k] = s[k]; });
        const el = overlay.querySelector('[data-active-readonly="status"]');
        const block = ACTIVE_BLOCK_DEFS.find(function(b) { return b.key === 'status'; });
        if (el && block) el.innerHTML = block.readonlyRenderer(r);
      } catch (e) { /* покажем при следующем открытии */ }
    };
    bindScanMarks(overlay, id, r, refreshActiveFiles);

    bindFileOpenLinks(overlay);
    bindFileDeleteLinks(overlay, id, 'rental_contracts', refreshActiveFiles);
    bindFileUpload(overlay, id, 'rental_contracts', { input: 'cm-active-file-input', btn: 'cm-active-upload-btn', status: 'cm-active-upload-status' }, refreshActiveFiles, r);

    initMembers(id, overlay, members, !!(currentUser && (currentUser.__isAdmin || canManageContractLifecycle(currentUser))), contractNumber, state, 'rental_contracts', 'active', currentUser);
  } catch (e) {
    body.innerHTML = '<span style="color:#c23b3b;">Ошибка загрузки договора: ' + esc(e && e.message ? e.message : e) + '</span>';
  }
}
window.openContractModal = openContractModal;

// ---------- тип арендатора: юрлицо / ИП / физлицо — от него зависит набор реквизитов ----------
// ОГРН бывает только у юрлица; у ИП свой номер — ОГРНИП; у физлица ни того, ни другого, зато паспорт.
const OBJECT_KINDS = ['Помещение', 'Земельный участок', 'Машино-место'];   // вид объекта договора; значения в базе = подписи
const TENANT_TYPES = ['Юрлицо', 'ИП', 'Самозанятый', 'Физлицо'];   // значения в базе; показываем полными словами (VALUE_LABELS)
function tenantTypeChanges(type, current) {
  if (TENANT_TYPES.indexOf(type) === -1) return {};
  const clear = type === 'Юрлицо' ? ['passport', 'passport_issued']
    : type === 'ИП' ? ['kpp', 'director', 'director_post', 'passport', 'passport_issued']
    : ['kpp', 'ogrn', 'director', 'director_post'];
  const changes = {};
  clear.forEach(function(name) { if (current[name]) changes[name] = ''; });
  if ((type === 'Самозанятый' || type === 'Физлицо') && current.tenant_name) {
    const name = current.tenant_name.replace(/^ИП\s+/i, '');
    if (name !== current.tenant_name) changes.tenant_name = name;
  }
  return changes;
}
const VALUE_LABELS = {
  tenant_type: { 'Юрлицо': 'Юридическое лицо', 'ИП': 'Индивидуальный предприниматель', 'Самозанятый': 'Самозанятый', 'Физлицо': 'Физическое лицо' },
  signing_method: { 'ЭДО': 'Электронный документооборот', 'Лично': 'Лично' }
};
function valueLabel(field, v) { const m = VALUE_LABELS[field]; return m && m[v] ? m[v] : v; }
const TENANT_FIELD_RULES = {
  kpp: { show: ['Юрлицо'] },
  director: { show: ['Юрлицо'] },
  director_post: { show: ['Юрлицо'] },
  ogrn: { show: ['Юрлицо', 'ИП'], label: { 'ИП': 'ОГРНИП' } },
  legal_address: { label: { 'ИП': 'Адрес регистрации', 'Самозанятый': 'Адрес регистрации', 'Физлицо': 'Адрес регистрации' } },
  passport: { show: ['Физлицо', 'Самозанятый'] },
  passport_issued: { show: ['Физлицо', 'Самозанятый'] },
  tenant_name: { label: { 'Юрлицо': 'Наименование арендатора', 'ИП': 'Фамилия, имя, отчество индивидуального предпринимателя', 'Самозанятый': 'Фамилия, имя, отчество самозанятого', 'Физлицо': 'Фамилия, имя, отчество арендатора' } }
};
// тип не выбран (старые договоры) — показываем реквизиты юрлица/ИП как раньше, паспорт прячем
function tenantFieldVisible(name, type) {
  const rule = TENANT_FIELD_RULES[name];
  if (!rule || !rule.show) return true;
  if (!type) return name !== 'passport' && name !== 'passport_issued';
  return rule.show.indexOf(type) !== -1;
}
function tenantFieldLabel(f, type) {
  const rule = TENANT_FIELD_RULES[f.name];
  return (rule && rule.label && type && rule.label[type]) || f.label;
}
// поля блока для режима просмотра: без лишних для этого типа, с подписями под тип
function partyFields(fields, r) {
  const type = r && r.tenant_type;
  const multi = !!(r && (areaLinesOf(r.area_lines) || []).length);
  return fields.filter(function(f) {
    if (f.type === 'arealines') return multi;
    if (multi && (f.name === 'rent_per_sqm' || f.name === 'base_rent_per_sqm')) return false;
    return tenantFieldVisible(f.name, type);
  })
    .map(function(f) { const l = tenantFieldLabel(f, type); return l === f.label ? f : Object.assign({}, f, { label: l }); });
}
// форма: прячем/подписываем строки по выбранному в ней типу (или по типу из договора, если выбора в форме нет)
function applyTenantTypeToForm(scope, fallbackType) {
  if (!scope) return;
  const sel = scope.querySelector('[data-field="tenant_type"]');
  const type = sel ? sel.value : (fallbackType || '');
  Object.keys(TENANT_FIELD_RULES).forEach(function(name) {
    const el = scope.querySelector('[data-field="' + name + '"]');
    const rowEl = el && el.closest('.cm-field-row');
    if (!rowEl) return;
    rowEl.style.display = tenantFieldVisible(name, type) ? '' : 'none';
    const lab = rowEl.querySelector('.cm-label');
    if (lab) {
      if (!lab.__cmBaseLabel) lab.__cmBaseLabel = lab.textContent;
      lab.textContent = tenantFieldLabel({ name: name, label: lab.__cmBaseLabel }, type);
    }
  });
}
function wireTenantType(scope, fallbackType) {
  if (!scope || scope.__cmTenantType) { applyTenantTypeToForm(scope, fallbackType); return; }
  scope.__cmTenantType = true;
  const sel = scope.querySelector('[data-field="tenant_type"]');
  if (sel) sel.addEventListener('change', function() {
    const current = {};
    scope.querySelectorAll('[data-field]').forEach(function(el) { current[el.getAttribute('data-field')] = el.value; });
    const changes = tenantTypeChanges(sel.value, current);
    Object.keys(changes).forEach(function(name) {
      const el = scope.querySelector('[data-field="' + name + '"]');
      if (el) { el.value = changes[name]; fireInput(el); }
    });
    applyTenantTypeToForm(scope);
    const inn = scope.querySelector('[data-field="inn"]'); if (inn && inn.__cmInnRun) inn.__cmInnRun();
  });
  applyTenantTypeToForm(scope, fallbackType);
}

const STAGE_DEFS = [
  { title: 'Заявка на аренду', role: 'rental_dept', fields: [
      { name: 'object_name', label: 'Объект', type: 'combo', listId: 'cm-object-datalist' },
      { name: 'object_kind', label: 'Вид объекта', type: 'select', options: OBJECT_KINDS },
      { name: 'area_lines', label: 'Площади и ставки', type: 'arealines' },
      { name: 'area_sqm', label: 'Площадь, м²', type: 'decimal' },
      { name: 'rent_per_sqm', label: 'Аренда, ₽/м² в месяц', type: 'money' },
      { name: 'utility_per_sqm', label: 'Эксплуатационный сбор, ₽/м² в месяц', type: 'money' },
      { name: 'comment_stage0', label: 'Комментарий по заявке', type: 'textarea' }
  ]},
  { title: 'Размещение объявления', role: 'rental_dept', fields: [
      { name: 'avito_url', label: 'Ссылка Авито', type: 'url' },
      { name: 'cian_url', label: 'Ссылка Циан', type: 'url' },
      { name: 'other_url', label: 'Ссылка ещё где-то', type: 'url' }
  ]},
  { title: 'Согласование условий', role: 'legal_dept', fields: [
      { name: 'date_signed', label: 'Дата подписания Договора', type: 'date' },
      { name: 'date_act', label: 'Дата подписания Акта', type: 'date' },
      { name: 'purpose', label: 'Назначение по Договору', type: 'text' },
      { name: 'comment_stage2', label: 'Комментарий по условиям', type: 'textarea' }
  ]},
  { title: 'Подписание договора / Данные контрагента', role: 'accounting_dept', fields: [
      { name: 'contract_number', label: 'Номер Договора', type: 'text' },
      { name: 'inn', label: 'ИНН', type: 'text' },
      { name: 'tenant_type', label: 'Тип арендатора', type: 'select', options: TENANT_TYPES },
      { name: 'tenant_name', label: 'Арендатор', type: 'text' },
      { name: 'kpp', label: 'КПП', type: 'text' },
      { name: 'legal_address', label: 'Юридический адрес', type: 'text' },
      { name: 'ogrn', label: 'ОГРН', type: 'text' },
      { name: 'director_post', label: 'Должность руководителя', type: 'text' },
      { name: 'bik', label: 'БИК', type: 'text', mask: 'bik' },
      { name: 'passport', label: 'Паспорт: серия и номер', type: 'text', placeholder: '0000 000000' },
      { name: 'passport_issued', label: 'Паспорт: когда и кем выдан', type: 'text', placeholder: 'дд.мм.гггг, кем выдан' },
      { name: 'director', label: 'Фамилия, имя, отчество руководителя', type: 'text' },
      { name: 'bank_account', label: 'Расчётный счёт', type: 'text', mask: 'bankaccount' },
      { name: 'bank_name', label: 'Банк', type: 'text' },
      { name: 'corr_account', label: 'Корреспондентский счёт', type: 'text', mask: 'bankaccount' },
      { name: 'signing_method', label: 'Способ подписания', type: 'select', options: ['ЭДО', 'Лично'] },
      { name: 'notes', label: 'Примечания', type: 'textarea' }
  ]},
  { title: 'Оплата счетов', role: 'legal_dept', fields: [
      { name: 'rent_amount', label: 'Арендная плата в месяц', type: 'money' },
      { name: 'utility_amount', label: 'Эксплуатационный сбор в месяц', type: 'money' },
      { name: 'total_amount', label: 'Сумма договора', type: 'calc', hint: 'Арендная плата + эксплуатационный сбор, считается сама' },
      { name: 'deposit_amount', label: 'Обеспечительный платёж', type: 'money' },
      { name: 'comment_stage4', label: 'Комментарий по счетам или изменяющейся АП', type: 'textarea' }
  ]},
  { title: 'Финал (Акт и Скан)', role: 'legal_dept', fields: [
      { name: 'actual_start_date', label: 'Дата фактического начала аренды', type: 'date' },
      { name: 'contract_scan_url', label: 'Скан подписанного договора', type: 'scan' },
      { name: 'act_scan_url', label: 'Скан подписанного акта', type: 'scan' }
  ]}
];
const STAGE_ROLE_TITLES = { rental_dept: 'Отдел Аренды', legal_dept: 'Юридический отдел — Договоры', accounting_dept: 'Бухгалтерия' };

function hasRole(user, roleName) {
  if (!user) return false;
  if (user.__isAdmin) return true;
  const names = (user.roles || []).map(function(r) { return r.name; });
  return names.indexOf(roleName) !== -1;
}

function readonlyFieldValue(f, r) {
  if (f.type === 'arealines') {
    const l = (areaLinesOf(r.area_lines) || []).filter(function(x) { return numOf(x.area) > 0; });
    if (!l.length) return '<div class="cm-derived-hint">Площади с разными ставками не заданы</div>';
    const totals = areaLinesTotals(l), utility = totals.utility !== null;
    return '<div class="cm-areas-scroll"><table class="cm-areas-table" aria-label="Основные площади и ставки"><thead><tr><th scope="col">Площадь, м²</th><th scope="col">Аренда, ₽/м²</th><th scope="col">Аренда в месяц, ₽</th>' + (utility ? '<th scope="col">Эксплуатация, ₽/м²</th><th scope="col">Сбор в месяц, ₽</th>' : '') + '</tr></thead><tbody>'
      + l.map(function(x) { return '<tr><td>' + esc(formatNum(x.area)) + '</td><td>' + esc(formatNum(x.rate)) + '</td><td>' + esc(formatNum(mulMoney(numOf(x.rate) || 0, numOf(x.area)))) + '</td>' + (utility ? '<td>' + esc(formatNum(x.utility_rate || 0)) + '</td><td>' + esc(formatNum(mulMoney(numOf(x.utility_rate) || 0, numOf(x.area)))) + '</td>' : '') + '</tr>'; }).join('')
      + '</tbody><tfoot><tr><th scope="row" colspan="2">Итого: ' + esc(formatNum(totals.area)) + ' м²</th><td>' + esc(formatNum(totals.rent)) + '</td>' + (utility ? '<td></td><td>' + esc(formatNum(totals.utility)) + '</td>' : '') + '</tr></tfoot></table></div>';
  }
  let v = r[f.name];
  // в архиве нет отдельных «основных» значений — показываем текущие
  if (v === undefined && COMPONENT_BY_FIELD[f.name] && /^base_/.test(f.name)) v = r[f.name.replace('base_', '')];
  if (f.type === 'checkbox') return v ? 'Да' : 'Нет';
  if (f.name === 'termination_date' && r.__kind === 'active') return esc(fromISODateDisplay(v)) + expiryBadge(v);
  if (f.name === 'date_signed' && v) return '<span data-npd-signed-date="' + escAttr(v) + '">' + esc(fromISODateDisplay(v)) + '</span>';
  if (f.type === 'date') return esc(fromISODateDisplay(v));
  // активный договор: в поле — цена, действующая сегодня; в приписке — следующая цена и с какого числа
  if (/^base_/.test(f.name) && COMPONENT_BY_FIELD[f.name] && r.__kind === 'active') {
    const comp = COMPONENT_BY_FIELD[f.name];
    const curName = f.name.replace('base_', '');
    const underPeriod = r.__schedActive && r.__schedActive[comp.key];
    // во время периода — строго цена периода (у фиксированной суммы ставки за 1 квадратный метр нет)
    const cur = underPeriod ? r[curName] : (r[curName] !== undefined && r[curName] !== null ? r[curName] : v);
    const ch = r.__schedNextField && r.__schedNextField[curName];
    let badge = '';
    if (ch && ch.value !== null && ch.value !== undefined)
      badge = '<span class="cm-sched-badge" title="' + escAttr(ch.period ? 'Период ' + periodRange(ch.period) : 'Основное значение договора') + '">с ' + esc(fmtDate(ch.date)) + ': ' + escRaw(formatNum(ch.value)) + ' ₽</span>';
    return money(cur) + (underPeriod && comp.basis(underPeriod) === 'period' && f.name === comp.baseAmt ? ' <span class="cm-derived-hint">в пересчёте на месяц</span>' : '') + badge;
  }
  if (f.name === 'total_amount') {
    const t = calcTotal(r.rent_amount, r.utility_amount);
    return money(t === null ? v : t);
  }
  if (VALUE_LABELS[f.name] && v) return esc(valueLabel(f.name, v));
  if (f.name === 'inn' && v) return '<span data-inn-ro="' + escAttr(String(v).replace(/\D/g, ''))
    + '" data-inn-review-type="' + escAttr(r.tenant_type || '') + '">' + esc(v) + '</span>';
  if (f.name === 'ogrn' && v && ['Юрлицо','ИП'].includes(r.tenant_type)) return '<span data-review-ogrn="' + escAttr(v) + '">' + esc(v) + '</span>';
  if (f.type === 'money') return money(v);
  if (f.type === 'status') return statusPill(f.name, v);
  if (f.type === 'url') return linkHtml(v);
  if (f.type === 'textarea') return linkifyText(v);
  if (f.name === 'area_sqm' || f.type === 'decimal') return formatNum(v);
  return esc(v);
}

function renderEditableField(f, value, rec) {
  if (f.type === 'arealines') {
    // галочка + таблица «площадь × ставка» прямо в форме; при галочке поля площади и ставки заменяются таблицей (wireAreaLines)
    const lines = areaLinesOf(value) || [];
    return '<div class="cm-field-row cm-al" data-al>'
      + '<label class="cm-field-checkbox" style="margin:0;"><input type="checkbox" data-al-on' + (lines.length ? ' checked' : '') + '> Несколько площадей с разными ставками</label>'
      + '<input type="hidden" data-field="area_lines" value="' + escAttr(lines.length ? JSON.stringify(lines) : '') + '">'
      + '<div data-al-body></div></div>';
  }
  if (f.type === 'scan') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><div style="display:flex;align-items:center;gap:8px;">'
      + '<input type="hidden" data-field="' + f.name + '" value="' + escAttr(value) + '">'
      + '<button type="button" class="cm-upload-btn" data-scan-upload="' + f.name + '">' + (value ? 'Заменить файл' : '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Загрузить файл') + '</button>'
      + '<span data-scan-name="' + f.name + '" style="font-size:12px;color:#3a4256;">' + esc(value || 'не загружен') + '</span></div></div>';
  }
  if (f.type === 'calc') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="text" class="cm-field-input cm-field-calc" data-calc-total="1" readonly tabindex="-1" value="' + escAttr(f.name === 'total_amount' && rec ? readonlyTotalText(rec) : '') + '">'
      + (f.hint ? '<div class="cm-derived-hint">' + esc(f.hint) + '</div>' : '') + '</div>';
  }
  if (f.type === 'checkbox') {
    return '<label class="cm-field-checkbox"><input type="checkbox" data-field="' + f.name + '" ' + (value ? 'checked' : '') + '> ' + esc(f.label) + '</label>';
  }
  if (f.type === 'textarea') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><textarea class="cm-field-input" data-field="' + f.name + '" rows="2">' + escAttr(value) + '</textarea></div>';
  }
  if (f.type === 'combo') {
    return '<div class="cm-field-row" style="position:relative;"><div class="cm-label">' + esc(f.label) + '</div>'
      + '<input type="text" class="cm-field-input" data-field="' + f.name + '" data-combo="1" autocomplete="off" placeholder="Выберите объект" value="' + escAttr(value) + '">'
      + '<div class="cm-combo-list" id="cm-combo-list-' + f.name + '" style="display:none;"></div></div>';
  }
  if (f.type === 'date') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="date" class="cm-field-input"' + DATE_ATTRS + ' data-field="' + f.name + '" value="' + escAttr(toISODate(value)) + '"></div>';
  }
  if (f.type === 'tel') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="tel" class="cm-field-input" data-field="' + f.name + '" data-mask="phone" placeholder="+7 (___) ___-__-__" value="' + escAttr(value) + '"></div>';
  }
  if (f.type === 'email') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="email" class="cm-field-input" data-field="' + f.name + '" placeholder="name@example.com" value="' + escAttr(value) + '"></div>';
  }
  if (f.type === 'select') {
    const opts = (f.options || []).map(function(o) {
      return '<option value="' + escAttr(o) + '"' + (value === o ? ' selected' : '') + '>' + esc(valueLabel(f.name, o)) + '</option>';
    }).join('');
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><select class="cm-field-input" data-field="' + f.name + '"><option value=""' + (!value ? ' selected' : '') + '>Не выбрано</option>' + opts + '</select></div>';
  }
  if (f.type === 'status') {
    const opts = (STATUS_OPTIONS[f.name] || []).map(function(o) {
      return '<option value="' + escAttr(o.value) + '"' + (value === o.value ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    }).join('');
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><select class="cm-field-input" data-field="' + f.name + '"><option value=""' + (!value ? ' selected' : '') + '>Автоматически</option>' + opts + '</select></div>';
  }
  if (f.type === 'url') {
    return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="url" class="cm-field-input" data-field="' + f.name + '" placeholder="https://…" value="' + escAttr(value) + '"></div>';
  }
  const maskAttr = f.mask ? ' data-mask="' + f.mask + '"' : '';
  const maskPlaceholder = f.placeholder ? ' placeholder="' + escAttr(f.placeholder) + '"' : f.mask === 'bankaccount' ? ' placeholder="0000 0000 0000 0000 0000"' : f.mask === 'bik' ? ' placeholder="000000000"' : isContractNumber(f.name) ? ' placeholder="—"' : '';
  return '<div class="cm-field-row"><div class="cm-label">' + esc(f.label) + '</div><input type="text" class="cm-field-input" data-field="' + f.name + '"' + maskAttr + maskPlaceholder + ' value="' + escAttr(value) + '"></div>';
}

function readonlyTotalText(r) {
  const t = calcTotal(r.rent_amount, r.utility_amount);
  return t === null ? '' : formatNum(t) + ' ₽';
}

function toISODate(v) {
  if (!v) return '';
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return '';
}
function fromISODateDisplay(v) {
  if (!v) return '';
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return m[3] + '.' + m[2] + '.' + m[1];
  return s;
}
function formatPhoneInput(el) {
  let digits = el.value.replace(/\D/g, '');
  if (!digits) { el.value = ''; return; }
  if (digits.charAt(0) === '8') digits = '7' + digits.slice(1);
  if (digits.charAt(0) !== '7') digits = '7' + digits;
  digits = digits.slice(0, 11);
  let out = '+7';
  if (digits.length > 1) out += ' (' + digits.slice(1, 4);
  if (digits.length >= 4) out += ')';
  if (digits.length > 4) out += ' ' + digits.slice(4, 7);
  if (digits.length > 7) out += '-' + digits.slice(7, 9);
  if (digits.length > 9) out += '-' + digits.slice(9, 11);
  el.value = out;
}
function formatBankAccountInput(el) {
  const digits = el.value.replace(/\D/g, '').slice(0, 20);
  el.value = (digits.match(/.{1,4}/g) || []).join(' ');
}
function formatBikInput(el) {
  el.value = el.value.replace(/\D/g, '').slice(0, 9);
}
function wireFieldMasks(root, stageIndex) {
  const formEl = root.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
  if (!formEl) return;
  formEl.querySelectorAll('[data-mask="phone"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatPhoneInput(el); });
  });
  formEl.querySelectorAll('[data-mask="bankaccount"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatBankAccountInput(el); });
  });
  formEl.querySelectorAll('[data-mask="bik"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatBikInput(el); });
    attachBikLookup(el);
  });
  wireTenantType(formEl);
  formEl.querySelectorAll('[data-field="inn"]').forEach(attachInnLookup);
  wireFieldRules(formEl);
  bindComboField(formEl, 'object_name');
}

function bindComboField(root, fieldName) {
  const input = root.querySelector('[data-field="' + fieldName + '"][data-combo="1"]');
  const listEl = root.querySelector('#cm-combo-list-' + fieldName);
  if (!input || !listEl || input.__cmObjectBound) return;
  input.__cmObjectBound = true;
  input.__cmObjectState = 'loading';
  let options = [], canCreate = false, sequence = 0, opened = false;
  const hint = document.createElement('div');
  hint.style.cssText = 'font-size:12px;color:#5b6478;margin-top:4px;';
  hint.setAttribute('aria-live', 'polite');
  input.parentNode.appendChild(hint);
  function state() {
    const err = validateElement(input, false);
    input.style.borderColor = err ? '#c23b3b' : '';
    hint.textContent = err || (input.value.trim() ? 'Объект выбран из общего справочника' : 'Найдите объект или добавьте новый через «＋»');
  }
  function choose(name) {
    input.value = name;
    state();
    fireInput(input); fireChange(input);
    listEl.style.display = 'none';
    opened = false;
  }
  function renderOptions() {
    const f = window.__crmObjects.normalize(input.value);
    const matches = options.filter(function(n) { return window.__crmObjects.normalize(n).indexOf(f) !== -1; });
    listEl.innerHTML = matches.map(function(n) { return '<button type="button" class="cm-combo-item" data-object-choice style="display:block;width:100%;text-align:left;border:0;background:transparent;font-family:inherit;">' + esc(n) + '</button>'; }).join('')
      + (!matches.length ? '<div style="padding:8px 12px;font-size:13px;color:#5b6478;">' + (input.__cmObjectState === 'loading' ? 'Загрузка…' : input.__cmObjectState === 'error' ? 'Нажмите на поле, чтобы повторить загрузку' : 'Объект не найден') + '</div>' : '')
      + (canCreate ? '<button type="button" class="cm-combo-item" data-object-add style="display:block;width:100%;text-align:left;border:0;border-top:1px solid #e5e8ef;background:transparent;color:#1c2d58;font-family:inherit;">＋ Добавить объект</button>' : '');
    listEl.style.display = 'block';
    listEl.querySelectorAll('[data-object-choice]').forEach(function(item) {
      item.addEventListener('mousedown', function(e) { e.preventDefault(); });
      item.addEventListener('click', function() { choose(item.textContent); });
    });
    const add = listEl.querySelector('[data-object-add]');
    if (add) {
      add.addEventListener('mousedown', function(e) { e.preventDefault(); });
      add.addEventListener('click', async function() {
        listEl.style.display = 'none';
        const object = await window.__crmObjects.open(input.value);
        if (!object || !input.isConnected) return;
        if (options.indexOf(object.name) === -1) options.push(object.name);
        input.__cmObjectNames = options;
        input.__cmObjectState = 'ready';
        choose(object.name);
      });
    }
  }
  async function refresh() {
    const my = ++sequence;
    try {
      const result = await Promise.all([window.__crmObjects.list(), window.__crmObjects.canCreate()]);
      if (!input.isConnected || my !== sequence) return;
      options = result[0].map(function(o) { return o.name; }).filter(Boolean);
      canCreate = result[1];
      input.__cmObjectNames = options;
      input.__cmObjectState = 'ready';
    } catch (err) {
      if (!input.isConnected || my !== sequence) return;
      input.__cmObjectState = 'error';
    }
    state();
    if (opened) renderOptions();
  }
  function openOptions() { opened = true; renderOptions(); refresh(); }
  input.addEventListener('focus', openOptions);
  input.addEventListener('click', openOptions); // autofocus can happen before binding; clicking must still open the list
  input.addEventListener('input', function() { state(); if (opened) renderOptions(); });
  input.addEventListener('keydown', function(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); const first = listEl.querySelector('button'); if (first) first.focus(); }
    if (e.key === 'Escape' && listEl.style.display !== 'none') { e.preventDefault(); e.stopPropagation(); opened = false; listEl.style.display = 'none'; }
  });
  input.parentNode.addEventListener('focusout', function() { setTimeout(function() { if (!listEl.contains(document.activeElement) && !input.matches(':focus')) { opened = false; listEl.style.display = 'none'; } }, 150); });
  refresh();
}

const ACTIVE_BLOCK_DEFS = [
  // статус считает база (db/migrations/002_contract_status_auto.sql); вручную — любой, «Проблема» только с причиной
  { key: 'status', title: 'Статусы', activeOnly: true, fields: [
      { name: 'contract_status', label: 'Статус договора', type: 'status' },
      { name: 'status_reason', label: 'Причина (для «Проблемы» обязательна)', type: 'textarea', full: true }
  ], readonlyRenderer: function(r) {
      return '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">' + statusPill('contract_status', r.contract_status)
        + (r.status_reason ? '<span style="font-size:13px;color:#3a4256;">' + esc(r.status_reason) + '</span>' : '')
        + (r.contract_status ? '<span style="font-size:11.5px;color:#5b6478;">' + (r.status_manual ? 'поставлен вручную' : 'автоматически') + '</span>' : '')
        + '</div>';
  } },
  { key: 'data', title: 'Блок Данных по договору', fields: [
      { name: 'object_name', label: 'Объект', type: 'combo' },
      { name: 'contract_number', label: 'Номер договора', type: 'text' },
      { name: 'object_kind', label: 'Вид объекта', type: 'select', options: OBJECT_KINDS },
      { name: 'tenant_name', label: 'Арендатор', type: 'text' },
      { name: 'purpose', label: 'Назначение по договору', type: 'text' },
      { name: 'date_signed', label: 'Дата заключения договора', type: 'date' },
      { name: 'date_act', label: 'Дата подписания акта приёма-передачи', type: 'date' },
      // необязательное: заполняют уже у действующего договора; за 90 дней — статус «На расторжении», за 90/60/30 дней уведомления
      { name: 'termination_date', label: 'Дата расторжения договора', type: 'date' }
  ]},
  // основная цена (на весь срок) — base_*; текущая цена договора (rent_*) считается по «Графику цены аренды»
  { key: 'areas', title: 'Основные площади', readonlyRenderer: function(r) { return readonlyFieldValue({ type: 'arealines' }, r); }, fields: [
      { name: 'area_lines', label: 'Площади и ставки', type: 'arealines' }
  ]},
  { key: 'pay', title: 'Характеристики и расчёты', fields: [
      { name: 'area_sqm', label: 'Площадь, м²', type: 'decimal' },
      { name: 'base_rent_per_sqm', label: 'Аренда, ₽/м² в месяц', type: 'money' },
      { name: 'base_rent_amount', label: 'Арендная плата в месяц', type: 'money' },
      { name: 'base_utility_per_sqm', label: 'Эксплуатационный сбор, ₽/м² в месяц', type: 'money' },
      { name: 'base_utility_amount', label: 'Эксплуатационный сбор в месяц', type: 'money' },
      { name: 'total_amount', label: 'Сумма договора', type: 'calc', hint: 'Арендная плата + эксплуатационный сбор, считается сама' },
      { name: 'base_deposit_amount', label: 'Обеспечительный платёж', type: 'money' },
      { name: 'calc_comment', label: 'Комментарий', type: 'textarea', full: true }
  ]},
  { key: 'counterparty', title: 'Блок Контрагента', fields: [
      { name: 'inn', label: 'ИНН', type: 'text' },
      { name: 'tenant_type', label: 'Тип арендатора', type: 'select', options: TENANT_TYPES },
      { name: 'kpp', label: 'КПП', type: 'text' },
      { name: 'legal_address', label: 'Юридический адрес', type: 'text', full: true },
      { name: 'ogrn', label: 'ОГРН', type: 'text' },
      { name: 'director_post', label: 'Должность руководителя', type: 'text' },
      { name: 'bik', label: 'БИК', type: 'text', mask: 'bik' },
      { name: 'passport', label: 'Паспорт: серия и номер', type: 'text', placeholder: '0000 000000' },
      { name: 'passport_issued', label: 'Паспорт: когда и кем выдан', type: 'text', placeholder: 'дд.мм.гггг, кем выдан' },
      { name: 'director', label: 'Фамилия, имя, отчество руководителя', type: 'text' },
      { name: 'bank_account', label: 'Расчётный счёт', type: 'text', mask: 'bankaccount' },
      { name: 'bank_name', label: 'Банк', type: 'text' },
      { name: 'corr_account', label: 'Корреспондентский счёт', type: 'text', mask: 'bankaccount' }
  ]},
  { key: 'notes', title: 'Примечания', fields: [
      { name: 'notes', label: 'Текст примечания', type: 'textarea', full: true }
  ], readonlyRenderer: function(r) {
      return '<div style="white-space:pre-wrap;color:#1f2433;font-size:14px;">' + linkifyText(r.notes) + '</div>';
  } }
];

function canManageContractLifecycle(user) {
  return !!(user && !user.crmReadOnly && (user.roles || []).some(function(role) { return role.name === 'document_clerk'; }));
}
function canCloseContract(user) { return !!(user && !user.crmReadOnly && (user.__isAdmin || hasRole(user, 'legal_dept') || canManageContractLifecycle(user))); }
function canAdvanceContractStage(user, role) {
  return !!(user && !user.crmReadOnly && (hasRole(user, role) || canManageContractLifecycle(user)));
}
function canEditContracts(user) {
  return !!(user && !user.crmReadOnly && (user.roles || []).some(function(role) { return ['document_clerk','company_director','contract_editor'].includes(role.name); }));
}
function canEditActiveBlocks(user) {
  return !!(user && !user.crmReadOnly && (user.__isAdmin || hasRole(user, 'rental_dept') || hasRole(user, 'legal_dept') || hasRole(user, 'accounting_dept') || canEditContracts(user)));
}

function renderActiveBlockSection(block, r) {
  const readonlyHtml = block.readonlyRenderer
    ? block.readonlyRenderer(r)
    : '<div class="cm-grid">' + partyFields(block.fields, r).map(function(f) { return row(f.label, readonlyFieldValue(f, r), f.full); }).join('') + '</div>';
  return '<div class="cm-section" data-active-block="' + block.key + '">'
    + '<div class="cm-section-title-row">'
    + '<div class="cm-section-title" style="margin-bottom:0;flex:1;">' + esc(block.title) + '</div>'
    + '<button class="cm-stage-edit-toggle" data-active-edit-toggle="' + block.key + '" style="display:none;">✎ Редактировать</button>'
    + '</div>'
    + '<div data-active-readonly="' + block.key + '">' + readonlyHtml + '</div>'
    + '<div class="cm-stage-form" data-active-form="' + block.key + '" style="display:none;">'
    + block.fields.map(function(f) { return renderEditableField(f, r[f.name], r); }).join('')
    + '<div class="cm-stage-edit-actions"><button class="cm-btn-save cm-btn-primary" data-active-save="' + block.key + '">Сохранить</button>'
    + '<button class="cm-btn-save" data-active-cancel="' + block.key + '">Отмена</button></div>'
    + '</div>'
    + '<div class="cm-save-status" id="cm-active-save-status-' + block.key + '"></div>'
    + '</div>';
}

function wireGenericFieldMasks(formEl) {
  if (!formEl) return;
  formEl.querySelectorAll('[data-mask="phone"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatPhoneInput(el); });
  });
  formEl.querySelectorAll('[data-mask="bankaccount"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatBankAccountInput(el); });
  });
  formEl.querySelectorAll('[data-mask="bik"]').forEach(function(el) {
    if (el.__cmMaskBound) return;
    el.__cmMaskBound = true;
    el.addEventListener('input', function() { formatBikInput(el); });
    attachBikLookup(el);
  });
  wireTenantType(formEl);
  formEl.querySelectorAll('[data-field="inn"]').forEach(attachInnLookup);
  wireFieldRules(formEl);
  bindComboField(formEl, 'object_name');
}

function collectFormValues(formEl, fieldTypes) {
  const values = {};
  if (!formEl) return values;
  formEl.querySelectorAll('[data-field]').forEach(function(el) {
    const name = el.getAttribute('data-field');
    if (el.type === 'checkbox') {
      values[name] = el.checked;
    } else if (fieldTypes[name] === 'date') {
      values[name] = el.value ? el.value : null;
    } else if (fieldTypes[name] === 'status') {
      values[name] = el.value ? el.value : null;
    } else {
      values[name] = toApiValue(name, el);
    }
  });
  return values;
}

// coll: rental_contracts (активный) или completed_contracts (архив — правит только администратор)
function wireActiveBlockEdits(root, id, r, currentUser, coll) {
  coll = coll || 'rental_contracts';
  root.__cmActiveId = id;      // для подстановки реквизитов по ИНН в блок «Данные по договору»
  root.__cmActiveRec = r;
  root.__cmActiveColl = coll;
  if (coll === 'completed_contracts' ? !(currentUser && (currentUser.__isAdmin || canEditContracts(currentUser))) : !canEditActiveBlocks(currentUser)) return;
  root.querySelectorAll('[data-active-edit-toggle]').forEach(function(btn) {
    btn.style.display = '';
    if (root.__cmInitialPrices && !root.__cmPricesSettled && ['areas', 'pay'].includes(btn.getAttribute('data-active-edit-toggle'))) {
      btn.disabled = true;
      btn.setAttribute('data-cm-price-wait', '');
      btn.setAttribute('title', 'Загружаем действующие условия оплаты');
    }
  });

  root.querySelectorAll('[data-active-edit-toggle]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', function() {
      if (!cmCardLive(root)) return;
      const key = btn.getAttribute('data-active-edit-toggle');
      const readonly = root.querySelector('[data-active-readonly="' + key + '"]');
      const form = root.querySelector('[data-active-form="' + key + '"]');
      readonly.style.display = 'none';
      form.style.display = 'block';
      btn.style.display = 'none';
      wireGenericFieldMasks(form);
      root.__counterpartyRefresh?.();
      if (key === 'status') {
        // статус от системы показываем как «Автоматически», причину — только у ручного статуса (иначе в поле остаётся автоматическая)
        const sel = form.querySelector('[data-field="contract_status"]'), rs = form.querySelector('[data-field="status_reason"]');
        if (sel) sel.value = r.status_manual ? (r.contract_status || '') : '';
        if (rs) rs.value = r.status_manual ? (r.status_reason || '') : '';
      }
    });
  });

  root.querySelectorAll('[data-active-cancel]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', function() {
      if (!cmCardLive(root)) return;
      const key = btn.getAttribute('data-active-cancel');
      const readonly = root.querySelector('[data-active-readonly="' + key + '"]');
      const form = root.querySelector('[data-active-form="' + key + '"]');
      const toggleBtn = root.querySelector('[data-active-edit-toggle="' + key + '"]');
      form.style.display = 'none';
      readonly.style.display = '';
      if (toggleBtn) toggleBtn.style.display = '';
      root.__counterpartyRefresh?.();
    });
  });

  root.querySelectorAll('[data-active-save]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', async function() {
      if (!cmCardLive(root)) return;
      const key = btn.getAttribute('data-active-save');
      const block = ACTIVE_BLOCK_DEFS.find(function(b) { return b.key === key; });
      const form = root.querySelector('[data-active-form="' + key + '"]');
      const readonly = root.querySelector('[data-active-readonly="' + key + '"]');
      const toggleBtn = root.querySelector('[data-active-edit-toggle="' + key + '"]');
      const statusEl = root.querySelector('#cm-active-save-status-' + key);
      const fieldTypes = {};
      block.fields.forEach(function(f) { fieldTypes[f.name] = f.type; });
      const values = collectFormValues(form, fieldTypes);
      const badField = validateForm(form, false);
      if (badField) { cmToast(badField.msg); if (badField.el) badField.el.focus(); return; }
      // отправляем только изменённые поля: иначе неизменённая сумма выглядит как «введена вручную»
      // и мешает мягкому пересчёту «ставка × площадь» (например, при смене площади)
      const isEmpty = function(x) { return x === null || x === undefined || x === ''; };
      Object.keys(values).forEach(function(k) {
        const nv = values[k], ov = r[k];
        if (isEmpty(nv) && isEmpty(ov)) delete values[k];
        else if (typeof nv === 'number' && numOf(ov) !== null && Math.abs(nv - numOf(ov)) < 0.005) delete values[k];
        else if (fieldTypes[k] === 'date' && !isEmpty(nv) && toISODate(ov) === nv) delete values[k];
        else if (fieldTypes[k] === 'arealines') { if (JSON.stringify(nv || null) === JSON.stringify(areaLinesOf(ov) || null)) delete values[k]; }
        else if (!isEmpty(nv) && !isEmpty(ov) && String(nv) === String(ov)) delete values[k];
      });
      btn.disabled = true;
      if (statusEl) { statusEl.style.color = ''; statusEl.textContent = 'Сохранение…'; }
      try {
        if (!Object.keys(values).length) { form.style.display = 'none'; readonly.style.display = ''; if (toggleBtn) toggleBtn.style.display = ''; if (statusEl) statusEl.textContent = ''; btn.disabled = false; root.__counterpartyRefresh?.(); return; }
        if (key === 'status') {
          // «Автоматически» при автоматическом статусе — ничего не меняли
          if (hasKey(values, 'contract_status') && !values.contract_status && !r.status_manual) delete values.contract_status;
          if (hasKey(values, 'status_reason') && !r.status_manual && !values.status_reason) delete values.status_reason;
          if (!Object.keys(values).length) { form.style.display = 'none'; readonly.style.display = ''; if (toggleBtn) toggleBtn.style.display = ''; if (statusEl) statusEl.textContent = ''; btn.disabled = false; root.__counterpartyRefresh?.(); return; }
        }
        const becameProblem = values.contract_status === '1_problem' && r.contract_status !== '1_problem';
        if (key === 'status') {
          const reasonEl = form.querySelector('[data-field="status_reason"]');
          const reason = reasonEl ? reasonEl.value.trim() : '';
          if ((hasKey(values, 'contract_status') ? values.contract_status : r.contract_status) === '1_problem' && !reason) {
            cmToast('Для статуса «Проблема» укажите причину'); if (reasonEl) reasonEl.focus();
            btn.disabled = false; if (statusEl) statusEl.textContent = ''; return;
          }
          if (becameProblem) values.status_reason = reason;
          // причину ручного статуса, кроме «Проблемы», база подставит сама
          if (hasKey(values, 'contract_status') && values.contract_status !== '1_problem' && !hasKey(values, 'status_reason')) values.status_reason = null;
        }
        const upResp = await updateWithHistory(coll, id, values);
        if (becameProblem) {
          const me = await getCurrentUser();
          (r.contract_members || []).forEach(function(m) {
            if (me && m.id === me.id) return;
            createNotification(m.id, id, 'Договор ' + (r.contract_number || r.object_name || '#' + id), 'Статус «Проблема»: ' + (values.status_reason || ''), 'active', 'status');
          });
        }
        Object.assign(r, values, (upResp && upResp.__cmDerived) || {});
        if (root.__cmPricesSettled && root.__cmAfterPriceChange) await root.__cmAfterPriceChange();
        if (root.__cmRefreshStatus) await root.__cmRefreshStatus();
        renderAllActiveReadonly(root, r);
        readonly.innerHTML = block.readonlyRenderer
          ? block.readonlyRenderer(r)
          : '<div class="cm-grid">' + partyFields(block.fields, r).map(function(f) { return row(f.label, readonlyFieldValue(f, r), f.full); }).join('') + '</div>';
        form.style.display = 'none';
        readonly.style.display = '';
        if (toggleBtn) toggleBtn.style.display = '';
        if (statusEl) statusEl.textContent = '';
        root.__counterpartyRefresh?.();
        cmToast('Сохранено');
      } catch (e) {
        cmSaveFailure(e, statusEl, 'Не удалось сохранить изменения');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function renderFormingBody(r, currentUser) {
  const cur = r.current_stage || 0;
  let html = '<div class="cm-stage-bar">' + STAGE_DEFS.map(function(s, i) {
    const state = i < cur ? 'done' : (i === cur ? 'active' : '');
    return '<div class="cm-stage-pill ' + state + '">' + (i + 1) + '. ' + esc(s.title) + '</div>';
  }).join('') + '</div>';

  STAGE_DEFS.forEach(function(stage, i) {
    if (i > cur) return;
    const isCurrent = i === cur;
    const isDone = i < cur;
    const canEdit = isDone && !!(currentUser && (currentUser.__isAdmin || canEditContracts(currentUser) || hasRole(currentUser, stage.role)));

    html += '<div class="cm-section" data-stage-section="' + i + '">';
    html += '<div class="cm-section-title-row">';
    if (isDone) {
      html += '<button class="cm-stage-collapse-btn" data-stage-collapse="' + i + '" title="Свернуть/развернуть">▸</button>';
    }
    html += '<div class="cm-section-title" style="margin-bottom:0;flex:1;">' + (i + 1) + '. ' + esc(stage.title)
      + (isDone ? '<span class="cm-stage-done-badge">пройден</span>' : '') + '</div>';
    if (canEdit) {
      html += '<button class="cm-stage-edit-toggle" data-stage-edit-toggle="' + i + '">✎ Редактировать</button>';
    }
    html += '</div>';

    html += '<div class="cm-stage-content" data-stage-content="' + i + '" style="display:' + (isDone ? 'none' : 'block') + ';">';
    if (isDone) {
      html += '<div class="cm-grid" data-stage-readonly="' + i + '">' + partyFields(stage.fields, r).map(function(f) {
        return row(f.label, readonlyFieldValue(f, r));
      }).join('') + '</div>';
    }
    html += '<div class="cm-stage-form" data-stage="' + i + '" style="display:' + (isCurrent ? 'block' : 'none') + ';">'
      + stage.fields.map(function(f) { return renderEditableField(f, r[f.name], r); }).join('');
    if (isDone) {
      html += '<div class="cm-stage-edit-actions"><button class="cm-btn-save cm-btn-primary" data-edit-save="' + i + '">Сохранить</button>'
        + '<button class="cm-btn-save" data-edit-cancel="' + i + '">Готово</button></div>';
    }
    html += '</div>';
    html += '<div class="cm-save-status" id="cm-save-status-' + i + '"></div>';
    html += '</div>';
    html += '</div>';
  });

  html += renderFormingSideSections(r, currentUser);
  return html;
}

// beforeHistory — разметка между доп. соглашениями и историей (кнопки срочного договора стоят в самом низу)
function renderFormingSideSections(r, currentUser, beforeHistory, pricesInForm) {
  const files = r.contract_files || [];
  return (pricesInForm ? '' : renderPricesSection('cm-forming')) + renderContactsSection('cm-forming')
    + '<div class="cm-section" id="cm-forming-files-section"><div class="cm-section-title">Файлы</div>'
    + '<div id="cm-forming-files-list">' + renderFilesList(files, currentUser, recScans(r, true)) + '</div>'
    + '<div class="cm-upload-row"><input type="file" id="cm-forming-file-input" style="display:none;">'
    + '<button class="cm-upload-btn" id="cm-forming-upload-btn"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Прикрепить файл</button>'
    + '<span id="cm-forming-upload-status" style="font-size:12px;color:#5b6478;"></span></div></div>'
    + renderAddendumsSection('cm-forming')
    + (beforeHistory || '')
    + renderHistorySection('cm-forming');
}

// «Срочный договор»: те же блоки, что в карточке активного договора (без «Статусов»), но поля черновика:
// цены — текущие rent_*/utility_*/deposit_amount (при публикации становятся base_*), комментарий — comment_stage4 (→ calc_comment).
// Ссылки, комментарии этапов, способ подписания и сканы в карточке не показываются — в срочной форме их тоже нет.
// Дата расторжения есть (14.10, владелец): forming_contracts.termination_date → переносится в rental_contracts при публикации.
const QUICK_FIELD_MAP = { base_rent_per_sqm: 'rent_per_sqm', base_rent_amount: 'rent_amount', base_utility_per_sqm: 'utility_per_sqm',
  base_utility_amount: 'utility_amount', base_deposit_amount: 'deposit_amount', calc_comment: 'comment_stage4' };
const QUICK_BLOCK_DEFS = ACTIVE_BLOCK_DEFS.filter(function(b) { return !b.activeOnly && b.key !== 'areas'; }).map(function(b) {
  return { key: b.key, title: b.title, fields: (b.key === 'pay' ? ACTIVE_BLOCK_DEFS.find(function(x) { return x.key === 'areas'; }).fields.concat(b.fields) : b.fields).map(function(f) {
    if (f.name === 'object_name') return Object.assign({}, f, { type: 'combo' });   // объект — выбор из справочника, как в «Создать договор»
    return QUICK_FIELD_MAP[f.name] ? Object.assign({}, f, { name: QUICK_FIELD_MAP[f.name] }) : f;
  }) };
});
// «Срочный договор»: одна форма без этапов и ролевого гейтинга.
// порядок блоков срочного договора задаётся CSS order в .cm-quick-flow (DOM не трогаем — форма "quick" должна остаться одной обёрткой)
const QUICK_BLOCK_ORDER = { data: 1, pay: 2, counterparty: 4, notes: 8 };
function renderQuickFormingBody(r, currentUser) {
  let html = '<div style="order:0;background:#f6eedb;border:1px solid #e8d3a6;color:#8a5a00;border-radius:6px;'
    + 'padding:8px 12px;margin-bottom:14px;font-size:12.5px;font-weight:600;">⚡ Срочный договор — сразу вся карточка договора, без этапов оформления</div>';
  html += '<div class="cm-stage-form" data-stage="quick">' + QUICK_BLOCK_DEFS.map(function(block) {
    return '<div class="cm-section" style="order:' + (QUICK_BLOCK_ORDER[block.key] || 9) + '"><div class="cm-section-title">' + esc(block.title) + '</div>'
      + block.fields.filter(function(f) { return f.name !== 'area_lines'; }).map(function(f) { return renderEditableField(f, r[f.name], r); }).join('') + '</div>'
      + (block.key === 'pay' ? renderPricesSection('cm-forming', renderEditableField({ type: 'arealines' }, r.area_lines, r)) : '');
  }).join('') + '</div>';
  const actions = '<div class="cm-save-status" id="cm-save-status-quick" style="margin-top:0;min-height:0;"></div>'
    + '<div class="cm-stage-actions" style="margin:0 0 14px;">'
    + '<button class="cm-btn-save cm-btn-primary" id="cm-quick-save">Сохранить</button>'
    + '<button class="cm-btn-advance cm-btn-finalize" id="cm-quick-publish">Опубликовать → Активные</button>'
    + '</div>';
  html += renderFormingSideSections(r, currentUser, actions, true);
  return '<div class="cm-quick-flow">' + html + '</div>';
}

function wireAutoSave(root, id, stageIndex, statusElId, collectionName) {
  const formEl = root.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
  const statusEl = root.querySelector('#' + statusElId);
  if (!formEl || formEl.__cmFlush) return;
  let timer = null;
  let queue = Promise.resolve();
  function doSave() {
    // Serialize writes so a slow duplicate rejection cannot overwrite a later successful correction.
    const run = queue.then(async function() {
      const values = collectStageValues(root, stageIndex);
      const badNames = invalidFieldNames(formEl);
      badNames.forEach(function(n) { delete values[n]; });
      if (collectionName === 'draft_contracts') values.last_activity_at = new Date().toISOString();
      if (statusEl) { statusEl.style.color = ''; statusEl.textContent = 'Сохранение…'; }
      try {
        await updateWithHistory(collectionName || 'forming_contracts', id, values);
        if (badNames.length) {
          if (statusEl) statusEl.textContent = 'Не сохранено, исправьте: ' + badNames.map(fieldLabel).join(', ');
          return false;
        }
        if (statusEl) {
          statusEl.textContent = 'Сохранено';
          setTimeout(function() { if (statusEl.textContent === 'Сохранено') statusEl.textContent = ''; }, 1500);
        }
        return true;
      } catch (err) {
        cmSaveFailure(err, statusEl);
        return false;
      }
    });
    queue = run.catch(function() {});
    return run;
  }
  function scheduleSave() {
    clearTimeout(timer);
    timer = setTimeout(doSave, 700);
  }
  formEl.querySelectorAll('[data-field]').forEach(function(el) {
    const evt = (el.type === 'checkbox') ? 'change' : 'input';
    el.addEventListener(evt, scheduleSave);
  });
  formEl.__cmFlush = function() { clearTimeout(timer); return doSave(); };
  formEl.__cmCancelTimer = function() { clearTimeout(timer); };
}

function wireStageCollapseToggles(root) {
  root.querySelectorAll('[data-stage-collapse]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', function() {
      const i = btn.getAttribute('data-stage-collapse');
      const content = root.querySelector('[data-stage-content="' + i + '"]');
      const collapsed = content.style.display === 'none';
      content.style.display = collapsed ? 'block' : 'none';
      btn.textContent = collapsed ? '▾' : '▸';
      root.__counterpartyRefresh?.();
    });
  });
}

function wireStageEditToggles(root, id) {
  root.querySelectorAll('[data-stage-edit-toggle]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', function() {
      const i = btn.getAttribute('data-stage-edit-toggle');
      const content = root.querySelector('[data-stage-content="' + i + '"]');
      const readonly = root.querySelector('[data-stage-readonly="' + i + '"]');
      const form = root.querySelector('.cm-stage-form[data-stage="' + i + '"]');
      content.style.display = 'block';
      const collapseBtn = root.querySelector('[data-stage-collapse="' + i + '"]');
      if (collapseBtn) collapseBtn.textContent = '▾';
      if (readonly) readonly.style.display = 'none';
      form.style.display = 'block';
      btn.style.display = 'none';
      wireAutoSave(root, id, Number(i), 'cm-save-status-' + i);
      wireFieldMasks(root, Number(i));
      root.__counterpartyRefresh?.();
    });
  });

  root.querySelectorAll('[data-edit-cancel]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', async function() {
      const i = btn.getAttribute('data-edit-cancel');
      const form = root.querySelector('.cm-stage-form[data-stage="' + i + '"]');
      if (form.__cmFlush && !(await form.__cmFlush())) return;
      const res2 = await ctx.api.resource('forming_contracts').get({ filterByTk: id });
      const r2 = (res2 && res2.data && res2.data.data) ? res2.data.data : (res2 && res2.data) ? res2.data : res2;
      const stage = STAGE_DEFS[Number(i)];
      const readonly = root.querySelector('[data-stage-readonly="' + i + '"]');
      readonly.innerHTML = partyFields(stage.fields, r2).map(function(f) {
        return row(f.label, readonlyFieldValue(f, r2));
      }).join('');
      readonly.style.display = 'block';
      form.style.display = 'none';
      const editBtn = root.querySelector('[data-stage-edit-toggle="' + i + '"]');
      if (editBtn) editBtn.style.display = '';
      paintInnStatus(root, r2);
      root.__counterpartyRefresh?.();
    });
  });

  root.querySelectorAll('[data-edit-save]').forEach(function(btn) {
    if (btn.__cmBound) return;
    btn.__cmBound = true;
    btn.addEventListener('click', async function() {
      const i = btn.getAttribute('data-edit-save');
      const form = root.querySelector('.cm-stage-form[data-stage="' + i + '"]');
      if (form.__cmFlush && !(await form.__cmFlush())) return;
      cmToast('Сохранено');
    });
  });
}

function collectStageValues(root, stageIndex) {
  const formEl = root.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
  const values = {};
  if (!formEl) return values;
  const fieldTypes = {};
  if (stageIndex === 'quick') {
    QUICK_BLOCK_DEFS.forEach(function(s) { s.fields.forEach(function(f) { fieldTypes[f.name] = f.type; }); });
  } else {
    const stage = STAGE_DEFS[Number(stageIndex)];
    if (stage) stage.fields.forEach(function(f) { fieldTypes[f.name] = f.type; });
  }
  formEl.querySelectorAll('[data-field]').forEach(function(el) {
    const name = el.getAttribute('data-field');
    if (el.type === 'checkbox') {
      values[name] = el.checked;
    } else if (fieldTypes[name] === 'date') {
      values[name] = el.value ? el.value : null;
    } else {
      values[name] = toApiValue(name, el);
    }
  });
  return values;
}

function isImageMime(mt) { return !!mt && mt.indexOf('image/') === 0; }
function formatBytes(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' Б';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' КБ';
  return (n / 1024 / 1024).toFixed(1) + ' МБ';
}
async function cmFetchBlobUrl(url) {
  const res = await fetch(url, { credentials: 'include' });
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
function cmHydrateChatImages(scope) {
  scope.querySelectorAll('img.cm-att-image[data-att-url]').forEach(async function(img) {
    const url = img.getAttribute('data-att-url');
    img.removeAttribute('data-att-url');
    try { img.src = await cmFetchBlobUrl(url); } catch (e) {}
  });
}
function cmWireChatFileOpen(scope) {
  scope.querySelectorAll('.cm-att-file[data-att-url]').forEach(function(el) {
    if (el.__wired) return;
    el.__wired = true;
    el.addEventListener('click', async function() {
      try {
        const blobUrl = await cmFetchBlobUrl(el.getAttribute('data-att-url'));
        const a = document.createElement('a');
        a.href = blobUrl; a.download = el.getAttribute('data-att-name'); a.target = '_blank';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
    });
  });
}

async function uploadFileGetId(file) {
  const boundary = '----addBoundary' + Math.random().toString(16).slice(2);
  const parts = [];
  parts.push('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + file.name + '"\r\nContent-Type: ' + (file.type || 'application/octet-stream') + '\r\n\r\n');
  const tail = '\r\n--' + boundary + '--\r\n';
  const blob = new Blob([parts.join(''), file, tail]);
  const res = await fetch('/api/attachments:upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'multipart/form-data; boundary=' + boundary },
    body: blob
  });
  const data = await res.json();
  const attId = data && data.data && data.data.id;
  if (!attId) throw new Error('upload failed');
  return attId;
}

function renderAddendumsSection(prefix) {
  return '<div class="cm-section cm-addendums-section" id="' + prefix + '-addendums-section" style="margin-bottom:0;">'
    + '<div class="cm-section-title-row"><div class="cm-section-title" style="margin-bottom:0;flex:1;">Дополнительные соглашения</div>'
    + '<button type="button" class="cm-stage-edit-toggle cm-addendum-add" id="' + prefix + '-addendum-add-btn"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Дополнительное соглашение</button></div>'
    + '<div id="' + prefix + '-addendums-list" style="margin-top:6px;">' + crmLoadingShape('list', 'Загрузка допсоглашений…') + '</div>'
    + '<div class="cm-contact-form" id="' + prefix + '-addendum-form" style="display:none;">'
    + '<div class="cm-contact-form-grid">'
    + '<div class="cm-field-row"><div class="cm-label">Название</div><input type="text" class="cm-field-input" id="' + prefix + '-addendum-title" placeholder="Например, соглашение № 1"></div>'
    + '<div class="cm-field-row"><div class="cm-label">Дата заключения</div><input type="date" class="cm-field-input"' + DATE_ATTRS + ' id="' + prefix + '-addendum-date"></div>'
    + '<div class="cm-field-row full"><div class="cm-label">Описание и условия</div><textarea class="cm-field-input" id="' + prefix + '-addendum-desc" rows="2"></textarea></div>'
    + '</div>'
    + '<div class="cm-addendum-files" style="display:flex;align-items:flex-start;gap:8px;">'
    + '<input type="file" multiple id="' + prefix + '-addendum-file" style="display:none;">'
    + '<button class="cm-upload-btn" id="' + prefix + '-addendum-pick-btn" style="font-size:12px;white-space:nowrap;"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Файлы</button>'
    + '<div id="' + prefix + '-addendum-filename" style="font-size:12px;color:#5b6478;align-self:center;">Файлы не выбраны</div>'
    + '</div>'
    + '<div class="cm-stage-edit-actions">'
    + '<button class="cm-btn-save cm-btn-primary" id="' + prefix + '-addendum-save-btn">Сохранить</button>'
    + '<button class="cm-btn-save" id="' + prefix + '-addendum-cancel-btn">Отмена</button>'
    + '<span id="' + prefix + '-addendum-status" style="font-size:12px;color:#5b6478;align-self:center;"></span>'
    + '</div></div></div>';
}

function renderAddendumsList(items, canEdit) {
  if (!items.length) return '<div style="color:#8a92a3;font-size:12px;">Пока нет дополнительных соглашений</div>';
  return items.map(function(a, i) {
    return '<div class="cm-contact-card cm-add-card" data-addendum="' + a.id + '"><div class="cm-contact-main">'
      + '<div style="font-weight:600;font-size:13px;"><span class="cm-add-num">' + (i + 1) + '</span>' + esc(a.title || 'Дополнительное соглашение') + (a.date_signed ? ' <span style="font-weight:400;color:#3a4256;">от ' + esc(fmtDate(a.date_signed)) + '</span>' : '') + '</div>'
      + (a.description ? '<div style="font-size:12.5px;color:#3a4256;margin-top:2px;">' + esc(a.description) + '</div>' : '')
      // файлы ДС — как в разделе «Файлы»: имя, размер, «Открыть», «Скачать» (удаление — через ✎)
      + ((a.files || []).length ? '<div class="cm-add-files">' + renderFilesList(a.files, null) + '</div>' : '')
      + '</div>' + (canEdit ? '<div class="cm-contact-actions"><a data-addendum-edit="' + a.id + '" title="Изменить">✎</a><a data-addendum-del="' + a.id + '" title="Удалить">✕</a></div>' : '')
      + '</div>';
  }).join('');
}

function attName(f) { return (f.title || 'file') + (f.extname || ''); }

function nbFmtDateTimeLocal(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = function(n) { return n < 10 ? '0' + n : '' + n; };
  return pad(d.getDate()) + '.' + pad(d.getMonth()+1) + '.' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

async function loadAddendums(contractType, contractId) {
  const res = await ctx.api.resource('contract_addendums').list({
    filter: { contract_type: contractType, contract_ref_id: contractId }, appends: ['files'], sort: ['created_at']
  });
  const payload = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
  return Array.isArray(payload) ? payload : [];
}

async function wireAddendums(overlay, prefix, contractType, contractId, currentUser) {
  const listEl = overlay.querySelector('#' + prefix + '-addendums-list');
  const addBtn = overlay.querySelector('#' + prefix + '-addendum-add-btn');
  const formEl = overlay.querySelector('#' + prefix + '-addendum-form');
  const titleInput = overlay.querySelector('#' + prefix + '-addendum-title');
  const descInput = overlay.querySelector('#' + prefix + '-addendum-desc');
  const dateInput = overlay.querySelector('#' + prefix + '-addendum-date');
  const fileInput = overlay.querySelector('#' + prefix + '-addendum-file');
  const pickBtn = overlay.querySelector('#' + prefix + '-addendum-pick-btn');
  const filenameSpan = overlay.querySelector('#' + prefix + '-addendum-filename');
  const saveBtn = overlay.querySelector('#' + prefix + '-addendum-save-btn');
  const cancelBtn = overlay.querySelector('#' + prefix + '-addendum-cancel-btn');
  const statusSpan = overlay.querySelector('#' + prefix + '-addendum-status');
  if (!listEl || !addBtn) return;

  // изменять и удалять — те же, кто работает с карточкой (в архиве — только администратор)
  const canEdit = contractType === 'completed' ? !!(currentUser && (currentUser.__isAdmin || canEditContracts(currentUser))) : (contractType === 'draft' || canEditActiveBlocks(currentUser));
  let items = [], editId = null;
  let keepFiles = [], newFiles = [];   // уже прикреплённые (при изменении) и выбранные сейчас
  function renderChosen() {
    const rows = keepFiles.map(function(f, i) { return { name: attName(f), k: 'keep', i: i }; })
      .concat(newFiles.map(function(f, i) { return { name: f.name, k: 'new', i: i }; }));
    filenameSpan.innerHTML = rows.length ? rows.map(function(r) {
      return '<div style="color:#3a4256;">' + esc(r.name) + ' <a data-chosen-del="' + r.k + ':' + r.i + '" title="Убрать" style="color:#5b6478;cursor:pointer;">✕</a></div>';
    }).join('') : 'Файлы не выбраны';
    filenameSpan.querySelectorAll('[data-chosen-del]').forEach(function(el) {
      el.addEventListener('click', function() {
        const kv = el.getAttribute('data-chosen-del').split(':');
        (kv[0] === 'keep' ? keepFiles : newFiles).splice(+kv[1], 1);
        renderChosen();
      });
    });
  }
  function resetForm() {
    editId = null;
    titleInput.value = ''; descInput.value = ''; dateInput.value = ''; fileInput.value = '';
    keepFiles = []; newFiles = []; renderChosen();
    saveBtn.textContent = 'Сохранить';
  }
  async function refresh(updateStatus) {
    items = await loadAddendums(contractType, contractId);
    if (!cmCardLive(overlay)) return;
    listEl.innerHTML = renderAddendumsList(items, canEdit);
    if (updateStatus !== false && overlay.__cmRefreshStatus) overlay.__cmRefreshStatus();
    bindFileOpenLinks(listEl);
    if (!canEdit) return;
    listEl.querySelectorAll('[data-addendum-edit]').forEach(function(el) {
      el.addEventListener('click', function() {
        const a = items.find(function(x) { return String(x.id) === el.getAttribute('data-addendum-edit'); });
        if (!a) return;
        editId = a.id;
        titleInput.value = a.title || ''; descInput.value = a.description || ''; dateInput.value = toISODate(a.date_signed) || ''; fileInput.value = '';
        keepFiles = (a.files || []).slice(); newFiles = []; renderChosen();
        saveBtn.textContent = 'Сохранить изменения';
        formEl.style.display = 'block';
        titleInput.focus();
      });
    });
    listEl.querySelectorAll('[data-addendum-del]').forEach(function(el) {
      el.addEventListener('click', async function() {
        const a = items.find(function(x) { return String(x.id) === el.getAttribute('data-addendum-del'); });
        if (!a || !(await cmConfirm('Удалить дополнительное соглашение «' + (a.title || 'без названия') + '»?' + ((a.files || []).length ? ' Прикреплённые файлы тоже будут удалены.' : '')))) return;
        try {
          await ctx.api.resource('contract_addendums').destroy({ filterByTk: a.id });
          for (const f of (a.files || [])) { try { await ctx.api.resource('attachments').destroy({ filterByTk: f.id }); } catch (e) { /* файл мог быть удалён раньше */ } }
          logHistory(contractType, contractId, [{ action: 'addendum', text: 'Удалено дополнительное соглашение: ' + (a.title || 'без названия') }]);
          if (editId === a.id) { resetForm(); formEl.style.display = 'none'; }
          await refresh();
          cmToast('Дополнительное соглашение удалено');
        } catch (e) { cmToast('Не удалось удалить дополнительное соглашение'); }
      });
    });
  }
  await refresh(false); // The core GET already supplied current status when opening.
  if (!cmCardLive(overlay)) return;

  addBtn.addEventListener('click', function() {
    if (formEl.style.display !== 'none' && !editId) { formEl.style.display = 'none'; return; }
    resetForm();
    formEl.style.display = 'block';
  });
  cancelBtn.addEventListener('click', function() {
    formEl.style.display = 'none';
    resetForm();
  });
  pickBtn.addEventListener('click', function() { fileInput.click(); });
  fileInput.addEventListener('change', function() {
    newFiles = newFiles.concat(Array.from(fileInput.files));
    fileInput.value = '';   // тот же файл можно выбрать снова, выбор добавляется к уже выбранным
    renderChosen();
  });
  saveBtn.addEventListener('click', async function() {
    const title = titleInput.value.trim();
    if (!title) { cmToast('Укажите название'); return; }
    const dp = dateProblem(dateInput.value);
    if (dp) { cmToast('Дата заключения: ' + dp); dateInput.focus(); return; }
    // без скана ДС договор получит статус «Не хватает документов» — предупреждаем, а не молча сохраняем
    if (!keepFiles.length && !newFiles.length && !(await cmConfirm('Скан дополнительного соглашения не выбран — договор получит статус «Не хватает документов», пока скан не загрузят. Сохранить без файла?'))) return;
    saveBtn.disabled = true;
    statusSpan.textContent = 'Сохранение…';
    try {
      const fileIds = keepFiles.map(function(f) { return f.id; });
      for (let i = 0; i < newFiles.length; i++) {
        statusSpan.textContent = 'Загрузка файлов… ' + (i + 1) + ' из ' + newFiles.length;
        fileIds.push(await uploadFileGetId(newFiles[i]));
      }
      if (editId) {
        const old = items.find(function(x) { return x.id === editId; }) || {};
        const upd = { title: title, description: descInput.value.trim(), date_signed: dateInput.value || null, files: fileIds };
        await ctx.api.resource('contract_addendums').update({ filterByTk: editId, values: upd });
        // убранные из списка файлы удаляем совсем
        const removed = (old.files || []).filter(function(f) { return fileIds.indexOf(f.id) < 0; });
        for (const f of removed) { try { await ctx.api.resource('attachments').destroy({ filterByTk: f.id }); } catch (e) { /* ignore */ } }
        const what = [];
        if ((old.title || '') !== title) what.push('название «' + (old.title || '') + '» → «' + title + '»');
        if ((old.description || '') !== upd.description) what.push('описание');
        if ((toISODate(old.date_signed) || '') !== (upd.date_signed || '')) what.push('дата заключения ' + (upd.date_signed ? fmtDate(upd.date_signed) : '— удалена'));
        if (newFiles.length) what.push('добавлено файлов: ' + newFiles.length);
        if (removed.length) what.push('удалено файлов: ' + removed.length);
        logHistory(contractType, contractId, [{ action: 'addendum', text: 'Изменено дополнительное соглашение «' + title + '»' + (what.length ? ': ' + what.join(', ') : '') }]);
      } else {
        await ctx.api.resource('contract_addendums').create({
          values: {
            contract_type: contractType, contract_ref_id: contractId,
            title: title, description: descInput.value.trim(), date_signed: dateInput.value || null,
            files: fileIds, author_id: currentUser.id, created_at: new Date().toISOString()
          }
        });
        logHistory(contractType, contractId, [{ action: 'addendum', text: 'Добавлено дополнительное соглашение: ' + title + (dateInput.value ? ' от ' + fmtDate(dateInput.value) : '') }]);
      }
      resetForm();
      formEl.style.display = 'none';
      statusSpan.textContent = '';
      await refresh();
    } catch (e) {
      cmToast('Не удалось сохранить дополнительное соглашение');
      statusSpan.textContent = '';
    } finally {
      saveBtn.disabled = false;
    }
  });
}

async function uploadContractFile(file, contractId, collectionName, fileName, relation) {
  const boundary = '----cmBoundary' + Math.random().toString(16).slice(2);
  const parts = [];
  parts.push('--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + (fileName || file.name) + '"\r\nContent-Type: ' + (file.type || 'application/octet-stream') + '\r\n\r\n');
  const tail = '\r\n--' + boundary + '--\r\n';
  const blob = new Blob([parts.join(''), file, tail]);
  const res = await fetch('/api/attachments:upload', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'multipart/form-data; boundary=' + boundary },
    body: blob
  });
  const data = await res.json();
  const attId = data && data.data && data.data.id;
  if (!attId) throw new Error('upload failed');
  const linked = await fetch('/api/' + collectionName + '/' + contractId + '/' + (relation || 'contract_files') + ':add', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
    body: JSON.stringify([attId])
  });
  if (!linked.ok) throw new Error('attachment link failed');
}

function bindFileUpload(root, contractId, collectionName, ids, onDone, rec) {
  const input = root.querySelector('#' + ids.input);
  const btn = root.querySelector('#' + ids.btn);
  const status = root.querySelector('#' + ids.status);
  if (!input || !btn) return;
  btn.addEventListener('click', function() { root.__cmScanField = null; input.click(); });
  // кнопки «Загрузить файл» у сканов финального этапа: тот же файл уходит в «Файлы», имя — в поле скана
  root.querySelectorAll('[data-scan-upload]').forEach(function(b) {
    b.addEventListener('click', function() { root.__cmScanField = b.getAttribute('data-scan-upload'); input.click(); });
  });
  input.addEventListener('change', async function() {
    const file = input.files[0];
    if (!file) return;
    let scanField = root.__cmScanField; root.__cmScanField = null;
    // «+ Прикрепить файл»: спрашиваем, что это за документ — сканы договора и акта нужны для статуса «Не хватает документов»
    if (!scanField && ids.relation !== 'closing_files') {
      const regularForming = collectionName !== 'rental_contracts' && collectionName !== 'completed_contracts' && !(rec && rec.is_quick);
      const kind = await cmChoice('Что это за файл «' + file.name + '»?', regularForming ? PYRUS_DOC_CHOICES : SCAN_CHOICES);
      if (kind === null) { input.value = ''; return; }
      scanField = kind;
    }
    const docKind = scanField && scanField.indexOf('doc:') === 0 ? scanField.slice(4) : '';
    if (docKind) scanField = '';
    const fileName = docKind && file.name.indexOf(docKind + ' — ') !== 0 ? docKind + ' — ' + file.name : file.name;
    btn.disabled = true;
    status.textContent = 'Загрузка…';
    try {
      await uploadContractFile(file, contractId, collectionName, fileName, ids.relation);
      logHistory(HIST_TYPE_BY_COLL[collectionName] || 'active', contractId, [{ action: 'file', text: 'Загружен файл: ' + fileName }]);
      status.textContent = 'Готово';
      if (scanField) {
        await setScanField(root, collectionName, contractId, rec, scanField, file.name);
        if (root.__cmRefreshStatus) await root.__cmRefreshStatus();
      }
      if (onDone) await onDone();
    } catch (e) {
      status.textContent = '';
      cmToast('Не удалось загрузить файл');
    } finally {
      btn.disabled = false;
      input.value = '';
    }
  });
}

async function saveStage(id, stageIndex, root, collectionName) {
  const values = collectStageValues(root, stageIndex);
  try {
    await updateWithHistory(collectionName || 'forming_contracts', id, values);
    return true;
  } catch (err) {
    cmSaveFailure(err, root.querySelector('#cm-save-status-' + stageIndex), 'Не удалось сохранить');
    return false;
  }
}

async function cmFlushOtherOpenStages(root, currentFormEl) {
  const others = Array.from(root.querySelectorAll('.cm-stage-form')).filter(function(f) {
    return f !== currentFormEl && f.__cmFlush && f.style.display !== 'none';
  });
  const result = await Promise.all(others.map(function(f) { return f.__cmFlush(); }));
  return result.every(Boolean);
}

async function advanceStage(id, root, currentUser) {
  const res = await ctx.api.resource('forming_contracts').get({ filterByTk: id, appends: ['contract_members'] });
  const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  const stageIndex = r.current_stage || 0;
  const stage = STAGE_DEFS[stageIndex];
  if (!canAdvanceContractStage(currentUser, stage.role)) {
    cmToast('Подтвердить этот этап может только роль «' + STAGE_ROLE_TITLES[stage.role] + '»');
    return;
  }
  const currentFormEl = root.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
  if (!(await cmFlushOtherOpenStages(root, currentFormEl))) return;
  const badAdv = currentFormEl ? validateForm(currentFormEl, true) : null;
  if (badAdv) { cmToast(badAdv.msg); if (badAdv.el) badAdv.el.focus(); return; }
  if (currentFormEl && currentFormEl.__cmFlush) {
    if (!(await currentFormEl.__cmFlush())) return;
  } else {
    if (!(await saveStage(id, stageIndex, root))) return;
  }
  const contractNumber = r.contract_number || r.object_name || ('#' + id);
  const members = r.contract_members || [];

  if (stageIndex === STAGE_DEFS.length - 1) {
    await finalizeContract(id, members, contractNumber);
    return;
  }

  await ctx.api.resource('forming_contracts').update({ filterByTk: id, values: { current_stage: stageIndex + 1 } });
  await logHistory('forming', id, [{ action: 'stage', text: 'Этап «' + stage.title + '» подтверждён, переход на этап «' + STAGE_DEFS[stageIndex + 1].title + '»' }]);
  // «твоя очередь»: прикреплённым с ролью, которая отвечает за следующий этап
  (await membersForRole(members, STAGE_DEFS[stageIndex + 1].role)).forEach(function(m) {
    createNotification(m.id, id, 'Договор ' + contractNumber, 'Этап «' + stage.title + '» пройден, договор переходит на этап «' + STAGE_DEFS[stageIndex + 1].title + '»', 'forming', 'status');
  });
  closeFormingModal(true);
  await openFormingContractModal(id);
}

async function publishQuickContract(id, root) {
  const formEl = root.querySelector('.cm-stage-form[data-stage="quick"]');
  const bad = formEl ? validateForm(formEl, false) : null;
  if (bad) { cmToast(bad.msg); if (bad.el) bad.el.focus(); return; }
  if (formEl && formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
  else if (!(await saveStage(id, 'quick', root))) return;
  const res = await ctx.api.resource('forming_contracts').get({ filterByTk: id, appends: ['contract_members'] });
  const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  const contractNumber = r.contract_number || r.object_name || ('#' + id);
  const members = r.contract_members || [];
  await finalizeContract(id, members, contractNumber);
}

// поля, которые переезжают вместе с договором «Действующие» ⇄ «Архив» (у обеих коллекций они одинаковые)
function contractMovePayload(f) {
  return {
    contract_number: f.contract_number, date_signed: f.date_signed, date_act: f.date_act,
    object_name: f.object_name, object_kind: f.object_kind, tenant_name: f.tenant_name, area_sqm: f.area_sqm, area_lines: f.area_lines || null,
    email: f.email, phone: f.phone, tenant_fio: f.tenant_fio,
    end_date: f.end_date, termination_date: f.termination_date, purpose: f.purpose,
    rooms_list: f.rooms_list, room_ids: f.room_ids,
    rent_per_sqm: f.rent_per_sqm, utility_per_sqm: f.utility_per_sqm,
    deposit_amount: f.deposit_amount, rent_amount: f.rent_amount, utility_amount: f.utility_amount, total_amount: f.total_amount,
    deposit_invoiced: f.deposit_invoiced, deposit_paid: f.deposit_paid, rent_invoiced: f.rent_invoiced, rent_paid: f.rent_paid,
    calc_comment: f.calc_comment, comment_stage0: f.comment_stage0, comment_stage2: f.comment_stage2,
    avito_url: f.avito_url, cian_url: f.cian_url, other_url: f.other_url, actual_start_date: f.actual_start_date, signing_method: f.signing_method,
    inn: f.inn, contact_person: f.contact_person, bank_account: f.bank_account, bik: f.bik, bank_name: f.bank_name, corr_account: f.corr_account,
    kpp: f.kpp, ogrn: f.ogrn, legal_address: f.legal_address, director: f.director, director_post: f.director_post, tenant_type: f.tenant_type, passport: f.passport, passport_issued: f.passport_issued,
    contract_scan_url: f.contract_scan_url, act_scan_url: f.act_scan_url, notes: f.notes
  };
}

async function cmMoveSource(source, id, target, appends) {
  const res = await ctx.api.request({
    url: source + ':get', params: { filterByTk: id, appends: appends },
    headers: { 'X-KN-Move-To': target }, skipNotify: true
  });
  const record = histPayload(res);
  const headers = res && res.headers;
  const ticket = headers && (typeof headers.get === 'function' ? headers.get('x-kn-move-ticket') : headers['x-kn-move-ticket']);
  if (!record || !record.id || !Object.prototype.hasOwnProperty.call(record, 'contract_number')) throw new Error('Не удалось проверить номер исходного договора');
  if (String(record.contract_number == null ? '' : record.contract_number).trim() && !ticket) {
    throw new Error('Не удалось подтвердить перенос договора. Повторите попытку.');
  }
  return { record: record, ticket: ticket };
}
async function cmMoveCreate(target, payload, move) {
  const headers = move.ticket ? { 'X-KN-Move-Ticket': move.ticket } : {};
  return ctx.api.request({ method: 'post', url: target + ':create', data: payload, headers: headers, skipNotify: true });
}

async function completeContract(id, members, contractNumber) {
  if (!(await cmConfirm('Завершить договор «' + contractNumber + '» и перенести в «Закрытие документов»?'))) return;
  const move = await cmMoveSource('rental_contracts', id, 'completed_contracts', ['contract_files', 'contract_members']);
  const f = move.record;
  const payload = contractMovePayload(f);
  const createRes = await cmMoveCreate('completed_contracts', payload, move);
  const newRec = (createRes && createRes.data && createRes.data.data) ? createRes.data.data : createRes.data;
  const newId = newRec.id;

  const fileIds = (f.contract_files || []).map(function(x) { return x.id; });
  if (fileIds.length) {
    await fetch('/api/completed_contracts/' + newId + '/contract_files:add', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(fileIds)
    });
  }
  const memberIds = (f.contract_members || []).map(function(x) { return x.id; });
  if (memberIds.length) {
    await fetch('/api/completed_contracts/' + newId + '/contract_members:add', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(memberIds)
    });
  }
  try {
    await fetch('/api/contract_chat_messages:update?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: 'active' })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ owner_contract_id: newId, source: 'completed' })
    });
  } catch (e) { /* best-effort */ }

  try {
    await fetch('/api/contract_addendums:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: 'active', contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'completed', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }
  try {
    await fetch('/api/contract_contacts:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: 'active', contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'completed', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }

  await moveSide('contract_price_periods', 'active', id, 'completed', newId);
  await moveHistory('active', id, 'completed', newId);
  await logHistory('completed', newId, [{ action: 'status', text: 'Договор завершён и перенесён в «Закрытие документов»' }]);
  memberIds.forEach(function(uid) {
    createNotification(uid, newId, 'Договор ' + (f.contract_number || f.object_name || contractNumber), 'Договор завершён и перенесён в раздел «Закрытие документов»', 'completed', 'status');
  });

  try {
    await ctx.api.resource('rental_contracts').destroy({ filterByTk: id });
  } catch (e) {
    cmToast('Договор перенесён, но исходная запись не удалилась — уберите вручную');
  }
  closeContractModal();
  cmToast('Готово: договор перенесён в «Закрытие документов»');
  setTimeout(function() { location.reload(); }, 400);
}

// обратно из «Архива» в «Действующие»
async function restoreContract(id, contractNumber) {
  const me = await getCurrentUser();
  if (!(me && (me.__isAdmin || canManageContractLifecycle(me)))) return;
  if (!(await cmConfirm('Вернуть договор «' + contractNumber + '» из «Архива» в действующие?'))) return;
  const move = await cmMoveSource('completed_contracts', id, 'rental_contracts', ['contract_files', 'contract_members', 'closing_files']);
  const f = move.record;
  if (!closingCanRestore(f)) { cmToast('Возврат в активные недоступен: в архиве зафиксирован расчёт обеспечительного платежа'); return; }
  const createRes = await cmMoveCreate('rental_contracts', contractMovePayload(f), move);
  const newRec = (createRes && createRes.data && createRes.data.data) ? createRes.data.data : createRes.data;
  const newId = newRec.id;
  const post = function(url, body) {
    return fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  };
  const fileIds = (f.contract_files || []).concat(f.closing_files || []).map(function(x) { return x.id; });
  if (fileIds.length) await post('/api/rental_contracts/' + newId + '/contract_files:add', fileIds);
  const memberIds = (f.contract_members || []).map(function(x) { return x.id; });
  if (memberIds.length) await post('/api/rental_contracts/' + newId + '/contract_members:add', memberIds);
  try { await post('/api/contract_chat_messages:update?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: 'completed' })), { owner_contract_id: newId, source: 'active' }); }
  catch (e) { /* best-effort */ }
  await moveSide('contract_addendums', 'completed', id, 'active', newId);
  await moveSide('contract_contacts', 'completed', id, 'active', newId);
  await moveSide('contract_price_periods', 'completed', id, 'active', newId);
  await moveHistory('completed', id, 'active', newId);
  await logHistory('active', newId, [{ action: 'status', text: 'Договор возвращён из «Архива» в действующие' }]);
  memberIds.forEach(function(uid) {
    if (uid === me.id) return;
    createNotification(uid, newId, 'Договор ' + (f.contract_number || f.object_name || contractNumber), 'Договор возвращён из «Архива» в действующие', 'active', 'status');
  });
  try {
    await ctx.api.resource('completed_contracts').destroy({ filterByTk: id });
  } catch (e) {
    cmToast('Договор возвращён, но запись в архиве не удалилась — уберите вручную');
  }
  closeContractModal();
  cmToast('Готово: договор возвращён в действующие');
  setTimeout(function() { location.reload(); }, 400);
}

// у активного договора своих полей для данных этапов нет (форма утверждена) — дописываем их в «Примечания»
function formingNotes(f) {
  const extra = [
    ['Комментарий по заявке', f.comment_stage0], ['Комментарий по условиям', f.comment_stage2],
    ['Ссылка Авито', f.avito_url], ['Ссылка Циан', f.cian_url], ['Ссылка ещё где-то', f.other_url],
    ['Способ подписания', f.signing_method && valueLabel('signing_method', f.signing_method)],
    ['Дата фактического начала аренды', f.actual_start_date && fromISODateDisplay(f.actual_start_date)]
  ].filter(function(x) { return x[1]; }).map(function(x) { return x[0] + ': ' + x[1]; });
  return [f.notes].concat(extra).filter(Boolean).join('\n') || null;
}

// перевод в «Активные»: из «Формирующихся» (последний этап / срочная форма) или прямо из срочного черновика
async function finalizeContract(id, members, contractNumber, fromDraft) {
  const srcColl = fromDraft ? 'draft_contracts' : 'forming_contracts', srcType = fromDraft ? 'draft' : 'forming';
  if (!(await cmConfirm(fromDraft ? 'Опубликовать срочный договор сразу в «Активные»?' : 'Завершить оформление и перевести договор в «Активные»?'))) return;
  const move = await cmMoveSource(srcColl, id, 'rental_contracts', fromDraft ? ['contract_files'] : ['contract_files', 'contract_members']);
  const f = move.record;
  const payload = {
    contract_number: f.contract_number, date_signed: f.date_signed, date_act: f.date_act,
    object_name: f.object_name, object_kind: f.object_kind, tenant_name: f.tenant_name, area_sqm: f.area_sqm, area_lines: f.area_lines || null,
    email: f.email, phone: f.phone, tenant_fio: f.tenant_fio,
    end_date: f.end_date, termination_date: f.termination_date || null, purpose: f.purpose, rent_per_sqm: f.rent_per_sqm, utility_per_sqm: f.utility_per_sqm,
    base_rent_per_sqm: f.rent_per_sqm, base_rent_amount: f.rent_amount, base_area_sqm: f.area_sqm,
    base_utility_per_sqm: f.utility_per_sqm, base_utility_amount: f.utility_amount, base_deposit_amount: f.deposit_amount,
    calc_comment: f.comment_stage4, comment_stage0: f.comment_stage0, comment_stage2: f.comment_stage2,
    avito_url: f.avito_url, cian_url: f.cian_url, other_url: f.other_url, actual_start_date: f.actual_start_date, signing_method: f.signing_method,
    deposit_amount: f.deposit_amount, rent_amount: f.rent_amount, utility_amount: f.utility_amount, total_amount: calcTotal(f.rent_amount, f.utility_amount),
    inn: f.inn, contact_person: f.tenant_fio, bank_account: f.bank_account, bik: f.bik, bank_name: f.bank_name, corr_account: f.corr_account,
    kpp: f.kpp, ogrn: f.ogrn, legal_address: f.legal_address, director: f.director, director_post: f.director_post, tenant_type: f.tenant_type, passport: f.passport, passport_issued: f.passport_issued,
    contract_scan_url: f.contract_scan_url, act_scan_url: f.act_scan_url, notes: formingNotes(f)
  };
  const createRes = await cmMoveCreate('rental_contracts', payload, move);
  const newRec = (createRes && createRes.data && createRes.data.data) ? createRes.data.data : createRes.data;
  const newId = newRec.id;

  const fileIds = (f.contract_files || []).map(function(x) { return x.id; });
  if (fileIds.length) {
    await fetch('/api/rental_contracts/' + newId + '/contract_files:add', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(fileIds)
    });
  }
  // у черновика сотрудников нет — ответственным становится его автор (чтобы получал уведомления по договору)
  const memberIds = fromDraft ? (f.created_by_id ? [f.created_by_id] : []) : (f.contract_members || []).map(function(x) { return x.id; });
  if (memberIds.length) {
    await fetch('/api/rental_contracts/' + newId + '/contract_members:add', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(memberIds)
    });
  }
  try {
    await fetch('/api/contract_chat_messages:update?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: srcType })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ owner_contract_id: newId, source: 'active' })
    });
  } catch (e) { /* best-effort */ }

  try {
    await fetch('/api/contract_addendums:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: srcType, contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'active', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }
  try {
    await fetch('/api/contract_contacts:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: srcType, contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'active', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }

  await moveSide('contract_price_periods', srcType, id, 'active', newId);
  await moveHistory(srcType, id, 'active', newId);
  await logHistory('active', newId, [{ action: 'status', text: fromDraft ? 'Срочный договор опубликован из черновика сразу в «Активные»' : 'Оформление завершено, договор переведён в «Активные»' }]);
  memberIds.forEach(function(uid) {
    createNotification(uid, newId, 'Договор ' + (f.contract_number || f.object_name || contractNumber), 'Договор полностью оформлен и переведён в раздел «Активные»', 'active', 'status');
  });

  try {
    await ctx.api.resource(srcColl).destroy({ filterByTk: id });
  } catch (e) {
    cmToast('Договор перенесён, но черновик не удалился — уберите вручную');
  }
  if (fromDraft) { closeDraftModal(true); if (window.refreshDraftsList) window.refreshDraftsList(); }
  else closeFormingModal(true);
  cmToast('Готово: договор переведён в «Активные»');
  setTimeout(function() { location.reload(); }, 400);
}

async function closeFormingModal(immediate) {
  const root = document.getElementById('forming-modal-root');
  if (!root || root.__cmClosing || root.__cmCheckingClose) return;
  immediate = immediate === true;
  const forms = Array.from(root.querySelectorAll('.cm-stage-form')).filter(function(f) { return f.__cmFlush; });
  if (!immediate) {
    root.__cmCheckingClose = true;
    try {
      const results = await Promise.all(forms.filter(function(f) { return f.style.display !== 'none'; }).map(function(f) { return f.__cmFlush(); }));
      if (!results.every(Boolean) && !(await cmConfirm('Изменения не сохранены. Закрыть карточку без них?'))) return;
    } finally { root.__cmCheckingClose = false; }
  }
  forms.forEach(function(f) { f.__cmCancelTimer?.(); });
  root.__cmClosing = true;
  root.__counterpartyCleanup?.();
  if (cmLatestCard === root) cmLatestCard = null;
  document.removeEventListener('keydown', onFormingModalEscape);
  const draftId = root.__cmContractId;
  if (draftId) {
    Promise.resolve().then(function() { return purgeIfEmptyDraft(draftId); }).catch(function() {});
  }
  if (immediate) {
    root.remove();
    return;
  }
  root.classList.remove('cm-open');
  setTimeout(function() { if (root && root.parentNode) root.remove(); }, 220);
}
// Закрыли карточку без единого реального значения (не считая служебной записи о создании) — значит,
// кнопку «Создать договор»/«Срочный договор» нажали случайно; чистим фантомный черновик, чтобы он
// не оставался мусором в «Формирующихся».
async function purgeIfEmptyDraft(id) {
  try {
    const res = await ctx.api.resource('forming_contracts').get({ filterByTk: id, appends: ['contract_files', 'contract_members'] });
    const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
    if (!r || !r.id) return;
    const fieldsEmpty = STAGE_DEFS.every(function(s) {
      return s.fields.every(function(f) {
        const v = r[f.name];
        return v === null || v === undefined || v === '';
      });
    });
    if (!fieldsEmpty) return;
    if ((r.contract_members || []).length) return;
    if ((r.contract_files || []).length) return;
    const histRes = await ctx.api.resource('contract_history').list({ filter: { contract_type: 'forming', contract_ref_id: id }, pageSize: 1 });
    const histCount = (histRes && histRes.data && histRes.data.meta && histRes.data.meta.count) || 0;
    if (histCount > 1) return;
    await purgeContractSideData('forming', id);
    await ctx.api.resource('forming_contracts').destroy({ filterByTk: id });
  } catch (e) { /* best-effort: пустой черновик просто останется в базе, ничего не ломаем */ }
}
function onFormingModalEscape(e) {
  if (e.key === 'Escape') closeFormingModal();
}

// ---------- личные черновики (до публикации в «Формирующиеся» никто кроме автора их не видит) ----------

async function purgeIfEmptyDraftRecord(id) {
  try {
    const res = await ctx.api.resource('draft_contracts').get({ filterByTk: id, appends: ['contract_files'] });
    const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
    if (!r || !r.id) return;
    const fieldsEmpty = STAGE_DEFS.every(function(s) {
      return s.fields.every(function(f) {
        const v = r[f.name];
        return v === null || v === undefined || v === '';
      });
    });
    if (!fieldsEmpty) return;
    if ((r.contract_files || []).length) return;
    // у черновика нет служебной записи «создан» (создаётся тихо, без лога) — любая история = реальная активность
    const histRes = await ctx.api.resource('contract_history').list({ filter: { contract_type: 'draft', contract_ref_id: id }, pageSize: 1 });
    const histCount = (histRes && histRes.data && histRes.data.meta && histRes.data.meta.count) || 0;
    if (histCount > 0) return;
    await purgeContractSideData('draft', id);
    await ctx.api.resource('draft_contracts').destroy({ filterByTk: id });
    if (window.refreshDraftsList) window.refreshDraftsList();
  } catch (e) { /* best-effort: пустой черновик просто останется в базе, ничего не ломаем */ }
}

async function closeDraftModal(immediate) {
  const root = document.getElementById('draft-modal-root');
  if (!root || root.__cmClosing || root.__cmCheckingClose) return;
  immediate = immediate === true;
  const forms = Array.from(root.querySelectorAll('.cm-stage-form')).filter(function(f) { return f.__cmFlush; });
  if (!immediate) {
    root.__cmCheckingClose = true;
    try {
      const results = await Promise.all(forms.filter(function(f) { return f.style.display !== 'none'; }).map(function(f) { return f.__cmFlush(); }));
      if (!results.every(Boolean) && !(await cmConfirm('Изменения не сохранены. Закрыть карточку без них?'))) return;
    } finally { root.__cmCheckingClose = false; }
  }
  forms.forEach(function(f) { f.__cmCancelTimer?.(); });
  root.__cmClosing = true;
  root.__counterpartyCleanup?.();
  if (cmLatestCard === root) cmLatestCard = null;
  document.removeEventListener('keydown', onDraftModalEscape);
  const draftId = root.__cmContractId;
  if (draftId) {
    Promise.resolve().then(function() { return purgeIfEmptyDraftRecord(draftId); }).then(function() {
      const panel = document.getElementById('cm-drafts-panel');
      if (!immediate && panel && panel.style.display !== 'none') refreshDraftsList();
    }).catch(function() {});
  }
  if (immediate) { root.remove(); return; }
  root.classList.remove('cm-open');
  setTimeout(function() { if (root && root.parentNode) root.remove(); }, 220);
}
function onDraftModalEscape(e) {
  if (e.key === 'Escape') closeDraftModal();
}

// Автосохранение для НЕсуществующего пока черновика: копится в debounce как обычно, но первое
// реальное (непустое) сохранение СОЗДАЁТ запись в draft_contracts, дальше модалка перерисовывается
// полноценно (появляются доп.секции) и дальше работает как обычный wireAutoSave.
function wireAutoSaveDraftLazy(root, stageOrQuick, statusElId, isQuick, currentUserId, onCreated) {
  const formEl = root.querySelector('.cm-stage-form[data-stage="' + stageOrQuick + '"]');
  const statusEl = root.querySelector('#' + statusElId);
  if (!formEl || formEl.__cmFlush) return;
  let timer = null;
  let creating = null;
  function doSave() {
    if (creating) return creating;
    const values = collectStageValues(root, stageOrQuick);
    const badNames = invalidFieldNames(formEl);
    badNames.forEach(function(n) { delete values[n]; });
    const hasAny = Object.keys(values).some(function(k) { return values[k] !== null && values[k] !== '' && values[k] !== false; });
    if (!hasAny) { if (statusEl) statusEl.textContent = ''; return Promise.resolve(true); }
    if (statusEl) { statusEl.style.color = ''; statusEl.textContent = 'Сохранение…'; }
    creating = ctx.api.resource('draft_contracts').create({ values: Object.assign({}, values, areaLinesUpdates(values, 'draft_contracts', isQuick), { is_quick: !!isQuick, created_by_id: currentUserId, last_activity_at: new Date().toISOString() }) })
      .then(function(res) {
        const rec = (res && res.data && res.data.data) ? res.data.data : res.data;
        if (statusEl) {
          statusEl.textContent = 'Сохранено';
          setTimeout(function() { if (statusEl.textContent === 'Сохранено') statusEl.textContent = ''; }, 1500);
        }
        return Promise.resolve(onCreated(rec.id)).then(function() { return true; });
      })
      .catch(function(err) {
        creating = null;
        cmSaveFailure(err, statusEl);
        return false;
      });
    return creating;
  }
  function scheduleSave() {
    clearTimeout(timer);
    timer = setTimeout(doSave, 700);
  }
  // запись создаётся, когда поле заполнено (ушли из поля / выбрали значение), а не на каждый символ;
  // программные подстановки (список объектов, DaData, БИК) шлют input без isTrusted — их тоже считаем заполнением
  formEl.querySelectorAll('[data-field]').forEach(function(el) {
    el.addEventListener('change', scheduleSave);
    el.addEventListener('input', function(e) { if (!e.isTrusted) scheduleSave(); });
  });
  formEl.__cmFlush = function() { clearTimeout(timer); return doSave(); };
  formEl.__cmCancelTimer = function() { clearTimeout(timer); };
}

// перерисовка модалки после создания черновика не должна мешать вводу: запоминаем значения, фокус, курсор и прокрутку
function snapshotDraftForm(root) {
  const vals = {};
  root.querySelectorAll('.cm-stage-form [data-field]').forEach(function(el) { vals[el.getAttribute('data-field')] = el.type === 'checkbox' ? el.checked : el.value; });
  const a = document.activeElement, wrap = root.querySelector('.ant-modal-wrap');
  return { vals: vals, focus: a && root.contains(a) ? a.getAttribute('data-field') : null,
    sel: a && typeof a.selectionStart === 'number' ? [a.selectionStart, a.selectionEnd] : null, scroll: wrap ? wrap.scrollTop : 0 };
}
function restoreDraftForm(root, snap) {
  let changed = false;
  root.querySelectorAll('.cm-stage-form [data-field]').forEach(function(el) {
    const n = el.getAttribute('data-field');
    if (!(n in snap.vals)) return;
    if (el.type === 'checkbox') { if (el.checked !== snap.vals[n]) { el.checked = snap.vals[n]; changed = true; } }
    else if (el.value !== snap.vals[n]) { el.value = snap.vals[n]; changed = true; }
  });
  const wrap = root.querySelector('.ant-modal-wrap');
  if (wrap) wrap.scrollTop = snap.scroll;
  const f = snap.focus && root.querySelector('.cm-stage-form [data-field="' + snap.focus + '"]');
  if (f) { f.focus({ preventScroll: true }); if (snap.sel) { try { f.setSelectionRange(snap.sel[0], snap.sel[1]); } catch (e) { /* select/date */ } } }
  // то, что успели ввести, пока создавалась запись, — сохранить уже в созданный черновик
  if (changed) root.querySelectorAll('.cm-stage-form').forEach(function(fm) { if (fm.__cmFlush) fm.__cmFlush(); });
  if (changed) root.__counterpartyRefresh?.();
}

async function advanceDraftStage(id, root) {
  const res = await ctx.api.resource('draft_contracts').get({ filterByTk: id });
  const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  const stageIndex = r.current_stage || 0;
  const stage = STAGE_DEFS[stageIndex];
  const currentFormEl = root.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
  if (!(await cmFlushOtherOpenStages(root, currentFormEl))) return;
  const badAdv = currentFormEl ? validateForm(currentFormEl, true) : null;
  if (badAdv) { cmToast(badAdv.msg); if (badAdv.el) badAdv.el.focus(); return; }
  if (currentFormEl && currentFormEl.__cmFlush) { if (!(await currentFormEl.__cmFlush())) return; }
  else if (!(await saveStage(id, stageIndex, root, 'draft_contracts'))) return;
  // подтверждение этапа в черновике = публикация: договор уходит в «Формирующиеся» и продолжает со следующего этапа
  const nextStage = Math.min(stageIndex + 1, STAGE_DEFS.length - 1);
  await publishDraftContract(id, root, nextStage, stage.title);
}

// кнопка «Опубликовать → Формирующиеся» в срочном черновике (рядом с «→ Активные»)
function ensureQuickFormingButton(root) {
  const pub = root.querySelector('#cm-quick-publish');
  if (!pub) return null;
  let b = root.querySelector('#cm-quick-publish-forming');
  if (!b) {
    b = document.createElement('button');
    b.id = 'cm-quick-publish-forming';
    b.className = 'cm-btn-save';
    b.textContent = 'Опубликовать → Формирующиеся';
    b.title = 'Продолжить работу над договором вместе с коллегами';
    pub.parentNode.insertBefore(b, pub);
  }
  return b;
}
// срочный договор заполняется целиком в черновике и публикуется сразу в «Активные», минуя «Формирующиеся»
async function publishQuickDraftToActive(id, root) {
  const formEl = root && root.querySelector('.cm-stage-form[data-stage="quick"]');
  if (formEl) {
    const bad = validateForm(formEl, false);
    if (bad) { cmToast(bad.msg); if (bad.el) bad.el.focus(); return; }
    if (formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
    else if (!(await saveStage(id, 'quick', root, 'draft_contracts'))) return;
  }
  const res = await ctx.api.resource('draft_contracts').get({ filterByTk: id });
  const f = histPayload(res) || {};
  await finalizeContract(id, [], f.contract_number || f.object_name || ('#' + id), true);
}

async function publishDraftContract(id, root, nextStage, doneStageTitle) {
  // только для «срочного» режима — обычный этапный вызывается уже после flush/валидации в advanceDraftStage
  const formEl = root && root.querySelector('.cm-stage-form[data-stage="quick"]');
  if (formEl) {
    const bad = validateForm(formEl, false);
    if (bad) { cmToast(bad.msg); if (bad.el) bad.el.focus(); return; }
    if (formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
    else if (!(await saveStage(id, 'quick', root, 'draft_contracts'))) return;
  }
  const confirmText = doneStageTitle
    ? 'Этап «' + doneStageTitle + '» подтверждён. Перевести договор в «Формирующиеся»? Он станет виден коллегам, оформление продолжится с этапа «' + STAGE_DEFS[nextStage || 0].title + '».'
    : 'Перевести договор в «Формирующиеся»? Он станет виден коллегам, работу над ним можно продолжить вместе.';
  if (!(await cmConfirm(confirmText))) return;
  const move = await cmMoveSource('draft_contracts', id, 'forming_contracts', ['contract_files']);
  const f = move.record;
  const contractNumber = f.contract_number || f.object_name || ('#' + id);
  const payload = {
    contract_number: f.contract_number, date_signed: f.date_signed, date_act: f.date_act,
    object_name: f.object_name, object_kind: f.object_kind, tenant_name: f.tenant_name, area_sqm: f.area_sqm, area_lines: f.area_lines || null,
    email: f.email, phone: f.phone, tenant_fio: f.tenant_fio, current_stage: nextStage || 0,
    avito_url: f.avito_url, cian_url: f.cian_url, other_url: f.other_url, purpose: f.purpose,
    comment_stage0: f.comment_stage0, comment_stage2: f.comment_stage2, comment_stage4: f.comment_stage4,
    end_date: f.end_date, rent_per_sqm: f.rent_per_sqm, utility_per_sqm: f.utility_per_sqm,
    deposit_amount: f.deposit_amount, deposit_invoiced: f.deposit_invoiced, deposit_paid: f.deposit_paid,
    rent_amount: f.rent_amount, rent_invoiced: f.rent_invoiced, rent_paid: f.rent_paid,
    utility_amount: f.utility_amount, utility_invoiced: f.utility_invoiced, utility_paid: f.utility_paid,
    total_amount: f.total_amount, inn: f.inn, bank_account: f.bank_account, bik: f.bik,
    bank_name: f.bank_name, corr_account: f.corr_account, signing_method: f.signing_method,
    actual_start_date: f.actual_start_date, contract_scan_url: f.contract_scan_url, act_scan_url: f.act_scan_url,
    notes: f.notes, is_quick: f.is_quick, kpp: f.kpp, ogrn: f.ogrn, legal_address: f.legal_address, director: f.director, director_post: f.director_post, tenant_type: f.tenant_type, passport: f.passport, passport_issued: f.passport_issued,
  };
  const createRes = await cmMoveCreate('forming_contracts', payload, move);
  const newRec = (createRes && createRes.data && createRes.data.data) ? createRes.data.data : createRes.data;
  const newId = newRec.id;

  const fileIds = (f.contract_files || []).map(function(x) { return x.id; });
  if (fileIds.length) {
    await fetch('/api/forming_contracts/' + newId + '/contract_files:add', {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' }, body: JSON.stringify(fileIds)
    });
  }
  try {
    await fetch('/api/contract_addendums:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: 'draft', contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'forming', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }
  try {
    await fetch('/api/contract_contacts:update?filter=' + encodeURIComponent(JSON.stringify({ contract_type: 'draft', contract_ref_id: id })), {
      method: 'POST', headers: { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ contract_type: 'forming', contract_ref_id: newId })
    });
  } catch (e) { /* best-effort */ }

  await moveSide('contract_price_periods', 'draft', id, 'forming', newId);
  await moveHistory('draft', id, 'forming', newId);
  await logHistory('forming', newId, [{ action: 'status', text: 'Опубликовано из личного черновика' + (doneStageTitle ? ': этап «' + doneStageTitle + '» подтверждён, дальше — «' + STAGE_DEFS[nextStage].title + '»' : '') }]);

  try {
    await ctx.api.resource('draft_contracts').destroy({ filterByTk: id });
  } catch (e) {
    cmToast('Договор опубликован, но черновик не удалился — уберите вручную');
  }
  closeDraftModal(true);
  cmToast('Готово: договор «' + contractNumber + '» опубликован в «Формирующиеся»');
  if (window.refreshDraftsList) window.refreshDraftsList();
  setTimeout(function() { location.reload(); }, 400);
}

function cmDraftCreateIdentity() {
  const token = authToken();
  return token ? JSON.stringify([token, ctx.api.auth?.role || '']) : '';
}

async function cmCanCreateDraft() {
  const identity = cmDraftCreateIdentity();
  if (!identity || ctx.api.auth?.role === 'object_manager') return false;
  try {
    const [response, profile] = await Promise.all([
      ctx.api.request({ url: 'roles:check', skipNotify: true }),
      ctx.api.request({ url: 'auth:check', skipNotify: true })
    ]);
    const user = profile?.data?.data;
    if (identity !== cmDraftCreateIdentity() || !user?.id || user.crmReadOnly) return false;
    const acl = response?.data?.data;
    if (!acl) return false; // Mutating controls must not fall back to allowed.
    if (acl.allowAll === true) return true;
    const create = acl.actionAlias?.create || 'create';
    if (Object.prototype.hasOwnProperty.call(acl.actions || {}, 'draft_contracts:' + create)) return true;
    return !acl.resources?.includes('draft_contracts') && !!acl.strategy?.actions?.includes(create);
  } catch (error) { return false; }
}

async function openDraftModal(id, isQuickHint) {
  if (!id) {
    const identity = cmDraftCreateIdentity();
    if (!(await cmCanCreateDraft())) {
      if (identity === cmDraftCreateIdentity()) cmRemoveDraftCreateButtons(window.__cmDraftCreateMount?.actions);
      return;
    }
  }
  if (ctx.api.auth?.role === 'object_manager') return openManagerContract('draft_contracts', id);
  const overlay = document.createElement('div');
  overlay.id = 'draft-modal-root';
  overlay.innerHTML = `
    <div class="ant-modal-mask" style="position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;"></div>
    <div class="ant-modal-wrap" style="position:fixed;inset:0;z-index:1001;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;">
      <div class="ant-modal" style="width:100%;max-width:min(1200px, 96vw);">
        <div class="ant-modal-content" style="position:relative;background:#fff;border-radius:8px;box-shadow:0 6px 16px rgba(0,0,0,0.12);display:flex;flex-direction:column;max-height:92vh;">
          <div class="cm-modal-toolbar">
            <button id="cm-discard-btn" style="display:none;border:1px solid #e7b9b9;background:#f9e6e6;color:#c23b3b;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Удалить черновик</button>
            <button id="cm-close-btn" type="button" aria-label="Закрыть черновик" class="ant-modal-close" style="border:none;background:transparent;cursor:pointer;font-size:18px;line-height:1;color:rgba(0,0,0,0.45);padding:4px;">✕</button>
          </div>
          <div class="ant-modal-header" style="padding:16px 24px;border-bottom:1px solid #dfe3ec;border-radius:8px 8px 0 0;flex-shrink:0;">
            <div class="ant-modal-title" style="font-weight:600;font-size:16px;">Черновик договора <span style="font-weight:400;font-size:12px;color:#5b6478;">— виден только вам, пока не опубликован</span></div>
          </div>
          <div class="cm-body-flex" style="flex:1;min-height:0;">
            <div class="cm-data-col" id="cm-body" style="color:#5b6478;flex:1;">${crmLoadingShape('detail', 'Загрузка черновика…')}</div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  cmStartCard(overlay);
  overlay.__cmContractId = id || null;
  overlay.querySelector('.ant-modal-mask').addEventListener('click', closeDraftModal);
  overlay.querySelector('#cm-close-btn').addEventListener('click', closeDraftModal);
  document.addEventListener('keydown', onDraftModalEscape);
  setTimeout(function() { overlay.classList.add('cm-open'); }, 20);

  const body = overlay.querySelector('#cm-body');
  const currentUser = await getCurrentUser();
  if (!cmCardLive(overlay)) return;

  async function wireLoadedDraft(r, realId) {
    if (!cmCardLive(overlay)) return;
    overlay.__cmContractId = realId;
    body.style.color = '';
    body.innerHTML = r.is_quick ? renderQuickFormingBody(r, currentUser) : renderFormingBody(r, currentUser);
    wireCounterpartyReview(overlay, 'draft_contracts', realId, r);
    wireContractPdf(overlay, 'draft_contracts', realId, 'Черновик договора');
    paintInnStatus(overlay, r);
    cmLoadCardPanels(overlay, 'cm-forming', 'draft', realId, currentUser, canEditActiveBlocks(currentUser), r);
    wireDerivedHints(overlay);
    wireHistory(overlay, 'cm-forming', 'draft', realId);
    if (r.is_quick || (r.current_stage || 0) === 0) {
      bindComboField(body, 'object_name');
    }

    async function refreshDraftFiles() {
      const res2 = await ctx.api.resource('draft_contracts').get({ filterByTk: realId, appends: ['contract_files'] });
      const r2 = (res2 && res2.data && res2.data.data) ? res2.data.data : (res2 && res2.data) ? res2.data : res2;
      const listEl = overlay.querySelector('#cm-forming-files-list');
      r.contract_scan_url = r2.contract_scan_url; r.act_scan_url = r2.act_scan_url;
      if (listEl) listEl.innerHTML = renderFilesList(r2.contract_files || [], currentUser, recScans(r2, true));
      bindFileOpenLinks(overlay);
      bindFileDeleteLinks(overlay, realId, 'draft_contracts', refreshDraftFiles);
      bindScanMarks(overlay, realId, r, refreshDraftFiles, 'draft_contracts');
    }
    bindFileOpenLinks(overlay);
    bindFileDeleteLinks(overlay, realId, 'draft_contracts', refreshDraftFiles);
    bindScanMarks(overlay, realId, r, refreshDraftFiles, 'draft_contracts');
    bindFileUpload(overlay, realId, 'draft_contracts', { input: 'cm-forming-file-input', btn: 'cm-forming-upload-btn', status: 'cm-forming-upload-status' }, refreshDraftFiles, r);

    wireStageCollapseToggles(overlay);
    wireStageEditToggles(overlay, realId);

    const discardBtn = overlay.querySelector('#cm-discard-btn');
    discardBtn.style.display = '';
    discardBtn.onclick = async function() {
      const contractNumber = r.contract_number || r.object_name || ('#' + realId);
      if (!(await cmConfirm('Удалить черновик «' + contractNumber + '» безвозвратно?'))) return;
      discardBtn.disabled = true;
      try {
        await ctx.api.resource('draft_contracts').destroy({ filterByTk: realId });
        await purgeContractSideData('draft', realId);
        closeDraftModal(true);
        cmToast('Черновик удалён');
        if (window.refreshDraftsList) window.refreshDraftsList();
      } catch (e) {
        cmToast('Не удалось удалить черновик');
        discardBtn.disabled = false;
      }
    };

    if (r.is_quick) {
      wireAutoSave(overlay, realId, 'quick', 'cm-save-status-quick', 'draft_contracts');
      wireFieldMasks(overlay, 'quick');
      const pubBtn = overlay.querySelector('#cm-quick-publish');
      if (pubBtn) { pubBtn.textContent = 'Опубликовать → Активные'; pubBtn.disabled = false; }
      // вариант: доработать с коллегами — в «Формирующиеся» той же единой формой
      const pubFormBtn = ensureQuickFormingButton(overlay);
      if (pubFormBtn) {
        pubFormBtn.disabled = false;
        pubFormBtn.addEventListener('click', async function(e) {
          e.target.disabled = true;
          try { await publishDraftContract(realId, overlay); }
          catch (err) { cmSaveFailure(err, null, 'Не удалось опубликовать договор'); }
          finally { if (document.getElementById('draft-modal-root')) e.target.disabled = false; }
        });
      }
      const saveBtn = overlay.querySelector('#cm-quick-save');
      if (saveBtn) saveBtn.textContent = 'Сохранить → В черновики';   // разметка общая с «Формирующимися» — подпись меняем только в черновике
      if (saveBtn) saveBtn.addEventListener('click', async function(e) {
        const btn = e.target; btn.disabled = true;
        try {
          const formEl = overlay.querySelector('.cm-stage-form[data-stage="quick"]');
          if (formEl && formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
          else if (!(await saveStage(realId, 'quick', overlay, 'draft_contracts'))) return;
          cmToast('Сохранено');
        } catch (err) { cmSaveFailure(err, null, 'Не удалось сохранить'); } finally { btn.disabled = false; }
      });
      if (pubBtn) pubBtn.addEventListener('click', async function(e) {
        e.target.disabled = true;
        try { await publishQuickDraftToActive(realId, overlay); }
        catch (err) { cmSaveFailure(err, null, 'Не удалось опубликовать договор'); }
        finally { if (document.getElementById('draft-modal-root')) e.target.disabled = false; }
      });
    } else {
      const stageIndex = r.current_stage || 0;
      const isLast = stageIndex === STAGE_DEFS.length - 1;
      const actionsHtml = '<div class="cm-stage-actions">'
        + '<button class="cm-btn-save cm-btn-primary" id="cm-stage-save">Сохранить → В черновики</button>'
        + '<button class="cm-btn-advance' + (isLast ? ' cm-btn-finalize' : '') + '" id="cm-stage-advance">'
        + 'Подтвердить этап → в «Формирующиеся»' + '</button>'
        + '</div>';
      const currentContent = overlay.querySelector('[data-stage-content="' + stageIndex + '"]');
      if (currentContent) currentContent.insertAdjacentHTML('beforeend', actionsHtml);

      wireAutoSave(overlay, realId, stageIndex, 'cm-save-status-' + stageIndex, 'draft_contracts');
      wireFieldMasks(overlay, stageIndex);

      const saveBtn = overlay.querySelector('#cm-stage-save');
      if (saveBtn) saveBtn.addEventListener('click', async function(e) {
        const btn = e.target; btn.disabled = true;
        try {
          const formEl = overlay.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
          if (formEl && formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
          else await saveStage(realId, stageIndex, overlay, 'draft_contracts');
        } catch (err) { cmSaveFailure(err, null, 'Не удалось сохранить'); } finally { btn.disabled = false; }
      });
      const advBtn = overlay.querySelector('#cm-stage-advance');
      if (advBtn) advBtn.addEventListener('click', async function(e) {
        e.target.disabled = true;
        try { await advanceDraftStage(realId, overlay); }
        catch (err) { cmSaveFailure(err, null, 'Не удалось перейти дальше'); }
        finally { if (document.getElementById('draft-modal-root')) e.target.disabled = false; }
      });
    }
  }

  try {
    if (id) {
      const res = await ctx.api.resource('draft_contracts').get({ filterByTk: id, appends: ['contract_files'] });
      const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
      await wireLoadedDraft(r, id);
    } else {
      // ленивое создание: пока пользователь не заполнит хоть одно поле — записи в базе нет вовсе
      const placeholder = { is_quick: !!isQuickHint, current_stage: 0 };
      body.style.color = '';
      body.innerHTML = placeholder.is_quick ? renderQuickFormingBody(placeholder, currentUser) : renderFormingBody(placeholder, currentUser);
      wireDerivedHints(overlay);
      const stageOrQuick = placeholder.is_quick ? 'quick' : 0;
      wireFieldMasks(overlay, stageOrQuick);
      if (placeholder.is_quick || (placeholder.current_stage || 0) === 0) {
        bindComboField(body, 'object_name');
      }
      const pubBtnId = placeholder.is_quick ? 'cm-quick-publish' : 'cm-stage-advance';
      if (!placeholder.is_quick) {
        const isLast = false;
        const actionsHtml = '<div class="cm-stage-actions">'
          + '<button class="cm-btn-save cm-btn-primary" id="cm-stage-save" disabled>Сохранить → В черновики</button>'
          + '<button class="cm-btn-advance" id="cm-stage-advance" disabled>Подтвердить этап → в «Формирующиеся»</button>'
          + '</div>';
        const currentContent = overlay.querySelector('[data-stage-content="0"]');
        if (currentContent) currentContent.insertAdjacentHTML('beforeend', actionsHtml);
      } else {
        const pubBtn = overlay.querySelector('#cm-quick-publish');
        const saveBtnQ = overlay.querySelector('#cm-quick-save');
        if (saveBtnQ) saveBtnQ.textContent = 'Сохранить → В черновики';
        if (pubBtn) { pubBtn.disabled = true; pubBtn.textContent = 'Опубликовать → Активные'; }
        const pubFormBtnQ = ensureQuickFormingButton(overlay);
        if (pubFormBtnQ) pubFormBtnQ.disabled = true;
        if (saveBtnQ) saveBtnQ.disabled = true;
      }
      const hintEl = document.createElement('div');
      hintEl.style.cssText = 'font-size:12px;color:#5b6478;margin-bottom:10px;';
      hintEl.textContent = 'Черновик сохранится сам, как только вы заполните хоть одно поле.';
      body.insertBefore(hintEl, body.firstChild);

      wireAutoSaveDraftLazy(overlay, stageOrQuick, placeholder.is_quick ? 'cm-save-status-quick' : 'cm-save-status-0', placeholder.is_quick, currentUser.id, async function(realId) {
        const res = await ctx.api.resource('draft_contracts').get({ filterByTk: realId, appends: ['contract_files'] });
        const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
        const snap = snapshotDraftForm(overlay);
        await wireLoadedDraft(r, realId);
        restoreDraftForm(overlay, snap);
        cmToast('Договор сохранён во вкладку «Черновики» — он виден только вам, пока не опубликуете');
        if (window.refreshDraftsList) window.refreshDraftsList();
      });
    }
  } catch (e) {
    body.innerHTML = '<span style="color:#c23b3b;">Ошибка загрузки черновика: ' + esc(e && e.message ? e.message : e) + '</span>';
  }
}
window.openDraftModal = openDraftModal;

// ---------- список личных черновиков (вкладка «Черновики», не нативная таблица NocoBase) ----------

function ensureDraftsPanel() {
  let panel = document.getElementById('cm-drafts-panel');
  if (panel) return panel;
  const anchor = document.querySelector('[data-uid="ipb7gfluldk"]');
  const card = anchor ? anchor.closest('.ant-card') : null;
  panel = document.createElement('div');
  panel.id = 'cm-drafts-panel';
  panel.style.display = 'none';
  panel.innerHTML = '<div id="cm-drafts-list" style="padding:4px 0;color:#5b6478;font-size:13px;">' + crmLoadingShape('list', 'Загрузка черновиков…') + '</div>';
  if (card && card.parentNode) card.parentNode.insertBefore(panel, card.nextSibling);
  else document.body.appendChild(panel);
  return panel;
}
const DRAFT_DAY_MS = 86400000;
const DRAFT_MAX_EXTENSION_DAYS = 10;
const DRAFT_EXTENSION_ACTION = 'draft_expiry_extended';
// Сверено с cron purge_stale_drafts.py: 03:15 МСК = 00:15 UTC.
const DRAFT_PURGE_OFFSET_MS = 15 * 60000;

function draftPurgeAt(activity, days, now) {
  const cutoff = Math.max(activity + days * DRAFT_DAY_MS, now);
  return (Math.floor((cutoff - DRAFT_PURGE_OFFSET_MS) / DRAFT_DAY_MS) + 1) * DRAFT_DAY_MS + DRAFT_PURGE_OFFSET_MS;
}
function draftPurgeLabel(at, now) {
  if (!at) return 'Срок автоудаления недоступен';
  const minutes = Math.ceil((at - now) / 60000);
  if (minutes <= 0) return 'Срок истёк · ожидает автоудаления';
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes / 60) % 24;
  return 'До автоудаления: ' + (days ? days + ' д ' : '') + (hours ? hours + ' ч ' : '') + minutes % 60 + ' мин';
}
async function draftPurgeTimes(items) {
  const times = new Map();
  if (!items.length) return times;
  const key = 'contracts.draftPurgeDays';
  const value = (await crmCfgLoad())[key];
  const days = typeof value === 'number' && value >= 0 ? Math.max(1, Math.floor(value)) : CRM_SETTINGS[key].v;
  const now = Date.now();
  const drafts = new Map(items.map(d => [String(d.id), {
    owner: String(d.created_by_id), activity: Date.parse(d.last_activity_at) || 0, extendedUntil: 0
  }]));
  const res = await ctx.api.resource('contract_history').list({
    filter: { contract_type: 'draft', contract_ref_id: { '$in': items.map(d => d.id) },
      '$or': [{ action: DRAFT_EXTENSION_ACTION }, { created_at: { '$gte': new Date(now - days * DRAFT_DAY_MS).toISOString() } }] },
    fields: ['contract_ref_id', 'created_at', 'action', 'author_id', 'old_value', 'new_value'], paginate: false
  });
  for (const h of histPayload(res)) {
    const draft = drafts.get(String(h.contract_ref_id));
    if (!draft) continue;
    if (h.action === DRAFT_EXTENSION_ACTION) {
      const extraDays = (Number(h.new_value) - Number(h.old_value)) / DRAFT_DAY_MS;
      if (String(h.author_id) === draft.owner && /^\d{13}$/.test(h.old_value) && /^\d{13}$/.test(h.new_value) &&
          Number.isInteger(extraDays) && extraDays >= 1 && extraDays <= DRAFT_MAX_EXTENSION_DAYS) {
        draft.extendedUntil = Math.max(draft.extendedUntil, Number(h.new_value));
      }
    } else {
      draft.activity = Math.max(draft.activity, Date.parse(h.created_at) || 0);
    }
  }
  for (const [id, d] of drafts) {
    times.set(id, Math.max(draftPurgeAt(d.activity, days, now), d.extendedUntil));
  }
  return times;
}
const DRAFT_EXTENSION_OPTIONS = Array.from({ length: DRAFT_MAX_EXTENSION_DAYS }, function(_, i) {
  return '<option value="' + (i + 1) + '">' + (i + 1) + ' дн.</option>';
}).join('');
function draftCardHtml(d, purgeAt) {
  const title = d.contract_number || d.object_name || d.tenant_name || ('Черновик #' + d.id);
  const sub = [d.object_name, d.tenant_name].filter(Boolean).join(' · ') || 'Пока без данных';
  return '<div class="cm-draft-card" data-draft-id="' + d.id + '" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 14px;border:1px solid #dfe3ec;border-radius:8px;margin-bottom:8px;cursor:pointer;background:#fff;">'
    + '<div><div style="font-weight:600;font-size:14px;">' + esc(title)
    + (d.is_quick ? ' <span style="font-size:11px;color:#8a5a00;background:#f6eedb;border:1px solid #e8d3a6;border-radius:4px;padding:1px 6px;margin-left:6px;">срочный</span>' : '')
    + '</div><div style="font-size:12px;color:#5b6478;margin-top:2px;">' + esc(sub) + '</div>'
    + '<div data-draft-purge-at="' + (purgeAt || '') + '" style="font-size:12px;color:#5b6478;margin-top:2px;">'
    + draftPurgeLabel(purgeAt, Date.now()) + '</div></div>'
    + '<div style="display:flex;align-items:flex-start;gap:6px;margin-left:auto;">'
    + '<details data-draft-extend style="color:#1c2d58;"><summary style="cursor:pointer;padding:4px 0;">Продлить</summary>'
    + '<form style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding-top:4px;">'
    + '<select aria-label="На сколько дней продлить черновик">' + DRAFT_EXTENSION_OPTIONS + '</select>'
    + '<button type="submit" class="cm-stage-edit-toggle">Применить</button></form></details>'
    + '<button type="button" class="cm-draft-discard" data-draft-discard="' + d.id + '" title="Удалить черновик" aria-label="Удалить черновик" style="border:none;background:transparent;color:#8a92a3;font-size:16px;cursor:pointer;padding:4px 8px;">✕</button></div>'
    + '</div>';
}
// ---------- индикатор у вкладки «Черновики»: счётчик + пульсация, когда туда падает новый договор ----------

if (!document.getElementById('cm-drafts-badge-style')) {
  const st = document.createElement('style');
  st.id = 'cm-drafts-badge-style';
  st.textContent = '#cm-drafts-badge{display:inline-block;min-width:18px;height:18px;line-height:18px;padding:0 6px;margin-left:6px;border-radius:9px;background:#8a5a00;color:#fff;font-size:11px;font-weight:600;text-align:center;vertical-align:middle;}'
    + '@keyframes cmDraftPulse{0%{box-shadow:0 0 0 0 rgba(250,140,22,0.7);transform:scale(1)}50%{transform:scale(1.25)}100%{box-shadow:0 0 0 10px rgba(250,140,22,0);transform:scale(1)}}'
    + '#cm-drafts-badge.cm-pulse{animation:cmDraftPulse 0.9s ease-out 4;}';
  document.head.appendChild(st);
}
function paintDraftsBadge() {
  const btn = document.querySelector('.registry-local-tab[data-table="cm-drafts-tab"] .ant-tabs-tab-btn');
  if (!btn) return false;
  const n = window.__cmDraftsCount || 0;
  let b = document.getElementById('cm-drafts-badge');
  if (!n) { if (b) b.remove(); return true; }
  if (!b || !btn.contains(b)) {
    if (b) b.remove();
    b = document.createElement('span');
    b.id = 'cm-drafts-badge';
    btn.appendChild(b);
  }
  if (b.textContent !== String(n)) b.textContent = String(n);
  b.title = 'Черновиков: ' + n + ' (видны только вам)';
  if (window.__cmDraftsPulse) {
    window.__cmDraftsPulse = false;
    b.classList.remove('cm-pulse');
    void b.offsetWidth;
    b.classList.add('cm-pulse');
  }
  return true;
}
function setDraftsCount(n) {
  const prev = window.__cmDraftsCount;
  window.__cmDraftsCount = n;
  if (prev !== undefined && n > prev) window.__cmDraftsPulse = true;
  paintDraftsBadge();
}
async function loadDraftsCount() {
  try {
    const currentUser = await getCurrentUser();
    const res = await ctx.api.resource('draft_contracts').list({ filter: { created_by_id: currentUser.id }, fields: ['id'], pageSize: 1 });
    const meta = res && res.data && res.data.meta;
    if (meta && typeof meta.count === 'number') setDraftsCount(meta.count);
  } catch (e) { /* индикатор не критичен */ }
}
loadDraftsCount();
// вкладки рисует другой блок и может перерисовать их — держим бейдж на месте (только DOM, без запросов)
if (!window.__cmDraftsBadgeInterval) window.__cmDraftsBadgeInterval = setInterval(paintDraftsBadge, 700);
if (!window.__cmDraftsPurgeInterval) window.__cmDraftsPurgeInterval = setInterval(function() {
  const panel = document.getElementById('cm-drafts-panel');
  if (!panel || panel.style.display === 'none') return;
  const now = Date.now();
  panel.querySelectorAll('[data-draft-purge-at]').forEach(function(el) {
    const label = draftPurgeLabel(Number(el.getAttribute('data-draft-purge-at')), now);
    if (el.textContent !== label) el.textContent = label;
  });
}, 1000);

async function refreshDraftsList() {
  const panel = ensureDraftsPanel();
  const listEl = panel.querySelector('#cm-drafts-list');
  try {
    const currentUser = await getCurrentUser();
    const [res, canCreate] = await Promise.all([
      ctx.api.resource('draft_contracts').list({ filter: { created_by_id: currentUser.id }, sort: ['-id'], pageSize: 100 }),
      cmCanCreateDraft()
    ]);
    const items = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : [];
    const purgeTimes = await draftPurgeTimes(items).catch(function() { return new Map(); });
    setDraftsCount(items.length);
    listEl.innerHTML = items.length ? items.map(d => draftCardHtml(d, purgeTimes.get(String(d.id)))).join('')
      : '<div style="color:#8a92a3;font-size:13px;">Черновиков нет'
        + (canCreate ? ' — нажмите «+ Создать договор» или «+ Срочный договор»' : '') + '</div>';
    listEl.querySelectorAll('.cm-draft-card').forEach(function(card) {
      card.addEventListener('click', function(e) {
        if (e.target.closest('[data-draft-discard], [data-draft-extend]')) return;
        openDraftModal(Number(card.getAttribute('data-draft-id')));
      });
      const form = card.querySelector('[data-draft-extend] form');
      form.addEventListener('submit', async function(e) {
        e.preventDefault();
        const days = Number(form.querySelector('select').value);
        if (!Number.isInteger(days) || days < 1 || days > DRAFT_MAX_EXTENSION_DAYS) return;
        const btn = form.querySelector('button');
        if (btn.disabled) return;
        btn.disabled = true;
        const id = Number(card.getAttribute('data-draft-id'));
        try {
          const draft = histPayload(await ctx.api.resource('draft_contracts').get({ filterByTk: id,
            fields: ['id', 'created_by_id', 'last_activity_at'] }));
          if (!draft || String(draft.created_by_id) !== String(currentUser.id)) throw new Error('Черновик недоступен');
          const at = (await draftPurgeTimes([draft])).get(String(id));
          await histWriteOne('draft', id, currentUser, { action: DRAFT_EXTENSION_ACTION, old: String(at),
            new: String(at + days * DRAFT_DAY_MS), text: 'Срок автоудаления продлён на ' + days + ' дн.' });
          await refreshDraftsList();
          const summary = listEl.querySelector('[data-draft-id="' + id + '"] summary');
          if (summary && panel.style.display !== 'none') summary.focus();
          cmToast('Срок продлён на ' + days + ' дн.');
        } catch (err) {
          cmToast('Не удалось продлить черновик');
        } finally {
          btn.disabled = false;
        }
      });
    });
    listEl.querySelectorAll('[data-draft-discard]').forEach(function(btn) {
      btn.addEventListener('click', async function(e) {
        e.stopPropagation();
        const did = Number(btn.getAttribute('data-draft-discard'));
        if (!(await cmConfirm('Удалить черновик безвозвратно?'))) return;
        try {
          await ctx.api.resource('draft_contracts').destroy({ filterByTk: did });
          await purgeContractSideData('draft', did);
          refreshDraftsList();
        } catch (e2) { cmToast('Не удалось удалить'); }
      });
    });
  } catch (e) {
    listEl.innerHTML = '<span style="color:#c23b3b;">Не удалось загрузить черновики</span>';
  }
}
window.refreshDraftsList = refreshDraftsList;
window.__cmShowDraftsPanel = function(show) {
  const panel = ensureDraftsPanel();
  panel.style.display = show ? '' : 'none';
  if (show) refreshDraftsList();
};

async function openFormingContractModal(id) {
  if (ctx.api.auth?.role === 'object_manager') return openManagerContract('forming_contracts', id);
  const overlay = document.createElement('div');
  overlay.id = 'forming-modal-root';
  overlay.innerHTML = `
    <div class="ant-modal-mask" style="position:fixed;inset:0;background:rgba(0,0,0,0.45);z-index:1000;"></div>
    <div class="ant-modal-wrap" style="position:fixed;inset:0;z-index:1001;overflow:auto;display:flex;align-items:flex-start;justify-content:center;padding:24px 16px;">
      <div class="ant-modal" style="width:100%;max-width:min(1800px, 96vw);">
        <div class="ant-modal-content" style="position:relative;background:#fff;border-radius:8px;box-shadow:0 6px 16px rgba(0,0,0,0.12);display:flex;flex-direction:column;max-height:92vh;">
          <div class="cm-modal-toolbar">
            <button id="cm-delete-btn" style="display:none;border:1px solid #e7b9b9;background:#f9e6e6;color:#c23b3b;border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;">Удалить договор</button>
            <button id="cm-close-btn" class="ant-modal-close" style="border:none;background:transparent;cursor:pointer;font-size:18px;line-height:1;color:rgba(0,0,0,0.45);padding:4px;">✕</button>
          </div>
          <div class="ant-modal-header" style="padding:16px 24px;border-bottom:1px solid #dfe3ec;border-radius:8px 8px 0 0;flex-shrink:0;">
            <div class="ant-modal-title" style="font-weight:600;font-size:16px;">Оформление договора</div>
          </div>
          <div class="cm-body-flex" style="flex:1;min-height:0;">
            <div class="cm-chat-col" id="cm-chat-col">
              <div class="cm-chat-head" id="cm-chat-head" title="Участники и медиафайлы по договору">
                <div class="cm-chat-title">Переписка по договору</div>
                <div class="cm-chat-head-hint">Участники · Медиа ›</div>
              </div>
              <div class="cm-chat-messages" id="cm-chat-messages">${crmLoadingShape('list', 'Загрузка переписки…')}</div>
              <div id="cm-chat-input-area"></div>
            </div>
            <div class="cm-info-panel" id="cm-info-panel"></div>
            <div class="cm-data-col" id="cm-body" style="color:#5b6478;">${crmLoadingShape('detail', 'Загрузка договора…')}</div>
          </div>
          <div class="cm-members-footer" id="cm-members-footer">
            <div class="cm-members-head">
              <div class="cm-members-title">Сотрудники по договору</div>
              <button id="cm-members-add-btn" class="cm-members-add-btn" title="Добавить сотрудника" style="display:none;"><svg class=nb-plus viewBox=0,0,12,12 width=.8em height=.8em style=flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg></button>
              <div class="cm-add-popover" id="cm-add-popover">
                <div class="cm-add-popover-title">Добавить сотрудника</div>
                <div class="cm-add-popover-list" id="cm-add-popover-list">Загрузка…</div>
              </div>
            </div>
            <div id="cm-members-list"></div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  cmStartCard(overlay);
  overlay.__cmContractId = id;
  markContractNotificationsRead('forming', id);
  overlay.querySelector('.ant-modal-mask').addEventListener('click', closeFormingModal);
  overlay.querySelector('#cm-close-btn').addEventListener('click', closeFormingModal);
  document.addEventListener('keydown', onFormingModalEscape);
  setTimeout(function() { overlay.classList.add('cm-open'); }, 20);

  const body = overlay.querySelector('#cm-body');
  try {
    const [currentUser, res] = await Promise.all([
      getCurrentUser(),
      ctx.api.resource('forming_contracts').get({ filterByTk: id, appends: ['contract_files', 'contract_members'] })
    ]);
    if (!cmCardLive(overlay)) return;
    const r = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
    const members = r.contract_members || [];
    const isMember = !!(currentUser && members.some(function(m) { return m.id === currentUser.id; }));
    const contractNumber = r.contract_number || r.object_name || ('#' + id);
    const state = { members: members };

    if (canCloseContract(currentUser)) {
      const delBtn = overlay.querySelector('#cm-delete-btn');
      delBtn.style.display = '';
      delBtn.addEventListener('click', async function() {
        if (!(await cmConfirm('Удалить договор «' + contractNumber + '» безвозвратно? Это действие нельзя отменить.'))) return;
        delBtn.disabled = true;
        try {
          await ctx.api.resource('forming_contracts').destroy({ filterByTk: id });
          await purgeContractSideData('forming', id);
          try {
            await fetch('/api/contract_chat_messages:destroy?filter=' + encodeURIComponent(JSON.stringify({ owner_contract_id: id, source: 'forming' })), {
              method: 'POST', headers: { Authorization: 'Bearer ' + authToken() }
            });
          } catch (e) { /* best-effort */ }
          closeFormingModal(true);
          cmToast('Черновик удалён');
          setTimeout(function() { location.reload(); }, 400);
        } catch (e) {
          cmToast('Не удалось удалить договор');
          delBtn.disabled = false;
        }
      });
    }

    initChat(id, overlay, currentUser, isMember, contractNumber, state, 'forming');

    body.style.color = '';
    body.innerHTML = r.is_quick ? renderQuickFormingBody(r, currentUser) : renderFormingBody(r, currentUser);
    wireCounterpartyReview(overlay, 'forming_contracts', id, r);
    wireContractPdf(overlay, 'forming_contracts', id, 'Договор в оформлении');
    paintInnStatus(overlay, r);
    cmLoadCardPanels(overlay, 'cm-forming', 'forming', id, currentUser, canEditActiveBlocks(currentUser), r);
    wireDerivedHints(overlay);
    wireHistory(overlay, 'cm-forming', 'forming', id);

    if (r.is_quick || (r.current_stage || 0) === 0) {
      bindComboField(body, 'object_name');
    }

    async function refreshFormingFiles() {
      const res2 = await ctx.api.resource('forming_contracts').get({ filterByTk: id, appends: ['contract_files'] });
      const r2 = (res2 && res2.data && res2.data.data) ? res2.data.data : (res2 && res2.data) ? res2.data : res2;
      const listEl = overlay.querySelector('#cm-forming-files-list');
      r.contract_scan_url = r2.contract_scan_url; r.act_scan_url = r2.act_scan_url;
      if (listEl) listEl.innerHTML = renderFilesList(r2.contract_files || [], currentUser, recScans(r2, true));
      bindFileOpenLinks(overlay);
      bindFileDeleteLinks(overlay, id, 'forming_contracts', refreshFormingFiles);
      bindScanMarks(overlay, id, r, refreshFormingFiles, 'forming_contracts');
    }
    bindFileOpenLinks(overlay);
    bindFileDeleteLinks(overlay, id, 'forming_contracts', refreshFormingFiles);
    bindScanMarks(overlay, id, r, refreshFormingFiles, 'forming_contracts');
    bindFileUpload(overlay, id, 'forming_contracts', { input: 'cm-forming-file-input', btn: 'cm-forming-upload-btn', status: 'cm-forming-upload-status' }, refreshFormingFiles, r);

    wireStageCollapseToggles(overlay);
    wireStageEditToggles(overlay, id);

    if (r.is_quick) {
      wireAutoSave(overlay, id, 'quick', 'cm-save-status-quick');
      wireFieldMasks(overlay, 'quick');

      overlay.querySelector('#cm-quick-save').addEventListener('click', async function(e) {
        const btn = e.target;
        btn.disabled = true;
        try {
          const formEl = overlay.querySelector('.cm-stage-form[data-stage="quick"]');
          if (formEl && formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
          else if (!(await saveStage(id, 'quick', overlay))) return;
          cmToast('Сохранено');
        } catch (err) {
          cmSaveFailure(err, null, 'Не удалось сохранить');
        } finally {
          btn.disabled = false;
        }
      });
      overlay.querySelector('#cm-quick-publish').addEventListener('click', async function(e) {
        e.target.disabled = true;
        try {
          await publishQuickContract(id, overlay);
          e.target.disabled = false;
        } catch (err) {
          cmSaveFailure(err, null, 'Не удалось опубликовать договор');
          e.target.disabled = false;
        }
      });
    } else {
      const stageIndex = r.current_stage || 0;
      const stage = STAGE_DEFS[stageIndex];
      const canAdvance = canAdvanceContractStage(currentUser, stage.role);
      const isLast = stageIndex === STAGE_DEFS.length - 1;
      const actionsHtml = '<div class="cm-stage-actions">'
        + '<button class="cm-btn-save cm-btn-primary" id="cm-stage-save">Сохранить</button>'
        + '<button class="cm-btn-advance' + (isLast ? ' cm-btn-finalize' : '') + '" id="cm-stage-advance"' + (canAdvance ? '' : ' disabled') + '>'
        + (isLast ? 'Завершить оформление → Активные' : 'Подтвердить этап и перейти дальше') + '</button>'
        + (canAdvance ? '' : '<span class="cm-role-hint">Подтверждает роль «' + esc(STAGE_ROLE_TITLES[stage.role]) + '»</span>')
        + '</div>';
      const currentContent = overlay.querySelector('[data-stage-content="' + stageIndex + '"]');
      currentContent.insertAdjacentHTML('beforeend', actionsHtml);

      wireAutoSave(overlay, id, stageIndex, 'cm-save-status-' + stageIndex);
      wireFieldMasks(overlay, stageIndex);

      overlay.querySelector('#cm-stage-save').addEventListener('click', async function(e) {
        const btn = e.target;
        btn.disabled = true;
        try {
          const formEl = overlay.querySelector('.cm-stage-form[data-stage="' + stageIndex + '"]');
          if (formEl && formEl.__cmFlush) { if (!(await formEl.__cmFlush())) return; }
          else await saveStage(id, stageIndex, overlay);
        } catch (err) {
          cmSaveFailure(err, null, 'Не удалось сохранить');
        } finally {
          btn.disabled = false;
        }
      });
      overlay.querySelector('#cm-stage-advance').addEventListener('click', async function(e) {
        e.target.disabled = true;
        try {
          await advanceStage(id, overlay, currentUser);
          e.target.disabled = false;
        } catch (err) {
          cmSaveFailure(err, null, 'Не удалось перейти на следующий этап');
          e.target.disabled = false;
        }
      });
    }

    initMembers(id, overlay, members, !!(currentUser && (currentUser.__isAdmin || canManageContractLifecycle(currentUser))), contractNumber, state, 'forming_contracts', 'forming', currentUser);
  } catch (e) {
    body.innerHTML = '<span style="color:#c23b3b;">Ошибка загрузки договора: ' + esc(e && e.message ? e.message : e) + '</span>';
  }
}
window.openFormingContractModal = openFormingContractModal;
window.openCompletedContractModal = openCompletedContractModal;

function cmRemoveDraftCreateButtons(actions) {
  actions?.querySelectorAll('#cm-create-btn, #cm-create-quick-btn').forEach(button => button.remove());
}
async function injectCreateContractButton() {
  const actions = document.querySelector('.cm-reg-create');
  const identity = cmDraftCreateIdentity();
  const previous = window.__cmDraftCreateMount;
  if (!actions || !identity) {
    cmRemoveDraftCreateButtons(previous?.actions);
    window.__cmDraftCreateMount = null;
    return;
  }
  if (previous?.actions === actions && previous.identity === identity) return;
  cmRemoveDraftCreateButtons(previous?.actions);
  cmRemoveDraftCreateButtons(actions);
  const mount = window.__cmDraftCreateMount = { actions, identity };
  if (!(await cmCanCreateDraft()) || window.__cmDraftCreateMount !== mount || !actions.isConnected || cmDraftCreateIdentity() !== identity) return;

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'cm-create-btn';
  btn.innerHTML = '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Создать договор';
  btn.addEventListener('click', async function() {
    await openDraftModal(null, false);
  });
  actions.appendChild(btn);

  const quickBtn = document.createElement('button');
  quickBtn.type = 'button';
  quickBtn.id = 'cm-create-quick-btn';
  quickBtn.innerHTML = '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Срочный договор';
  quickBtn.title = 'Экстренное оформление: все данные одной формой, без этапов';
  quickBtn.addEventListener('click', async function() {
    await openDraftModal(null, true);
  });
  actions.appendChild(quickBtn);
}

// таблицы реестра — по uid блока (раньше искали столбец «Номер договора»: скрыли или переставили его — карточки не открывались)
const REGISTRY_TABLE_KIND = { ozazmpm4o4v: 'active', formtbl000001: 'forming', ipb7gfluldk: 'completed' };
function registryKind(table) { const b = table && table.closest('[data-uid]'); return b ? REGISTRY_TABLE_KIND[b.getAttribute('data-uid')] || null : null; }
// числа в таблицах реестра — как в карточке: тысячи пробелом (формат NocoBase «100.000,00» другого не умеет:
// вариант с пробелом ставит точку в дробной части). Меняем только текст ячеек-чисел вида 12.584,97 / 12.584,97 ₽
const DOT_THOUSANDS = /^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?(?:\s?₽)?$/;
function spaceThousands(table) {
  table.querySelectorAll('tbody td *').forEach(function(el) {
    const n = el.firstChild;
    if (el.childNodes.length !== 1 || !n || n.nodeType !== 3) return;
    const t = n.data.trim();
    if (DOT_THOUSANDS.test(t)) n.data = n.data.replace(/\.(?=\d{3})/g, '\u00a0');
  });
}
function markTables() {
  injectCreateContractButton();
  document.querySelectorAll('table').forEach(table => {
    const isMain = !!registryKind(table);
    if (isMain) spaceThousands(table);
    const card = table.closest('.ant-card');
    if (card) {
      card.classList.toggle('main-registry-clickable-rows', isMain);
    }
  });
}
function openFromUrl() {
  const m = location.search.match(/[?&]open=(forming|active|completed):(\d+)/);
  if (!m) { window.__cmOpenedKey = null; return; }
  const key = m[1] + ':' + m[2];
  if (window.__cmOpenedKey === key) return;
  window.__cmOpenedKey = key;
  try { history.replaceState(history.state, '', location.pathname); } catch (e) { /* ignore */ }
  if (m[1] === 'forming') openFormingContractModal(m[2]);
  else if (m[1] === 'completed') openCompletedContractModal(m[2]);
  else openContractModal(m[2]);
}
openFromUrl();
if (!window.__cmOpenFromUrlInterval) window.__cmOpenFromUrlInterval = setInterval(function() { if (nbSessionAlive()) openFromUrl(); }, 700);

markTables();
if (!window.__mainRegistryMarkInterval) {
  window.__mainRegistryMarkInterval = setInterval(markTables, 500);
}
if (!document.getElementById('main-registry-row-style')) {
  const style = document.createElement('style');
  style.id = 'main-registry-row-style';
  style.textContent = '.main-registry-clickable-rows .ant-table-tbody > tr:hover > td { cursor: pointer; background: #f3f5f9 !important; }';
  document.head.appendChild(style);
}
if (!window.__mainRowClickBound) {
  window.__mainRowClickBound = true;
  document.addEventListener('click', (e) => {
    const row = e.target.closest ? e.target.closest('.ant-table-tbody > tr') : null;
    if (!row) return;
    if (e.target.closest('button, a, .ant-btn, .edit-icon, .ant-select, .ant-popover, .ant-select-dropdown')) return;
    const table = row.closest('table');
    if (!table) return;
    const kind = registryKind(table);
    if (!kind) return;
    const key = row.getAttribute('data-row-key');
    if (!key) return;
    if (kind === 'forming') openFormingContractModal(key);
    else if (kind === 'completed') openCompletedContractModal(key);
    else openContractModal(key);
  });
}
