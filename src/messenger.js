// @include src/_crm-permissions.js
// @include src/_crm-loading-shapes.js
// плавающая кнопка «Открыть ИИ-чат» плагина AI не используется — прячем (выключать сам плагин нельзя: на нём держится клиент NocoBase)
// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-mobile.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-stories.js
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
if (!document.getElementById('cm-hide-ai-chat')) {
  const aiSt = document.createElement('style');
  aiSt.id = 'cm-hide-ai-chat';
  aiSt.textContent = '[role="button"][aria-label="Открыть ИИ-чат"], [role="button"][aria-label="Open AI chat"] { display: none !important; }';
  document.head.appendChild(aiSt);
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

(async function () {
// фоновые опросы не ходят в API, когда пользователь не вошёл (страница входа, сессия истекла):
// иначе NocoBase на каждый такой запрос показывает «Пожалуйста, войдите, чтобы продолжить»
function nbSessionAlive() {
  if (/\/signin|\/signup/.test(location.pathname)) return false;
  try { return !!localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return false; }
}

function authToken() { return localStorage.getItem('NOCOBASE_TOKEN'); }

function esc(s) {
  if (s == null) return '';
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function msgrLinkedText(value) {
  const text = String(value);
  const links = /\bhttps?:\/\/[^\s<>"'`]+/gi;
  let result = '', end = 0;
  for (const match of text.matchAll(links)) {
    let url = match[0].replace(/[.,;:!?]+$/, '');
    for (const [left, right] of [['(', ')'], ['[', ']']]) {
      while (url.endsWith(right) && url.split(right).length > url.split(left).length) url = url.slice(0, -1);
    }
    result += esc(text.slice(end, match.index))
      + '<a class="msgr-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(url) + '</a>'
      + esc(match[0].slice(url.length));
    end = match.index + match[0].length;
  }
  return result + esc(text.slice(end));
}

function initials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(name).slice(0, 2).toUpperCase();
}

const AVATAR_GRADIENTS = [
  ['#7c5cff', '#5b8cff'], ['#3ba55c', '#2fd18f'], ['#ff6a5c', '#ff9a5c'],
  ['#3b9ce0', '#5cd0ff'], ['#f0a93b', '#ffd15c'], ['#e0539c', '#ff7ac7'],
  ['#2fb8b8', '#5ce0d8'], ['#8a6de0', '#b18aff']
];
function gradientFor(id) {
  const n = Math.abs(Number(id) || 0);
  return AVATAR_GRADIENTS[n % AVATAR_GRADIENTS.length];
}

// The CRM uses a fixed Russian 24-hour format. Do not construct an ICU date
// formatter per row on an already busy WebView during first paint or polling.
function fmtTime(iso, now = new Date()) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const sameDate = other => d.getDate() === other.getDate() && d.getMonth() === other.getMonth() && d.getFullYear() === other.getFullYear();
  const pad = n => String(n).padStart(2, '0');
  if (sameDate(now)) return pad(d.getHours()) + ':' + pad(d.getMinutes());
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (sameDate(yesterday)) return 'вчера';
  const y = d.getFullYear() === now.getFullYear() ? '' : '.' + String(d.getFullYear()).slice(-2);
  return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + y;
}

// статус собеседника в личном чате — серым после имени
function statusText(c) {
  const s = !c.is_group && c.others[0] && window.crmStatus && window.crmStatus(c.others[0].user_id);
  return s ? ' <span style="font-weight:400;color:#5b6478;font-size:12.5px;">' + esc((s.emoji + ' ' + s.text).trim()) + '</span>' : '';
}

function participantCount(n) {
  const unit = n % 10, teens = n % 100 >= 11 && n % 100 <= 14;
  return n + (teens ? ' участников' : unit === 1 ? ' участник' : unit >= 2 && unit <= 4 ? ' участника' : ' участников');
}

function userLabel(u) {
  if (!u) return 'Пользователь';
  return u.nickname || u.username || ('#' + u.id);
}

function listPayload(res) {
  const d = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : res;
  return Array.isArray(d) ? d : [];
}

function formatBytes(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' Б';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' КБ';
  return (n / 1024 / 1024).toFixed(1) + ' МБ';
}

function isImageMime(mt) { return !!mt && mt.indexOf('image/') === 0; }

async function fetchBlobUrl(url) {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('Вложение недоступно');
  return URL.createObjectURL(await res.blob());
}

async function uploadFile(file) {
  const boundary = '----msgrBoundary' + Date.now() + Math.random().toString(16).slice(2);
  const header = '--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + file.name.replace(/[\\"\r\n]/g, '_') + '"\r\nContent-Type: ' + (file.type || 'application/octet-stream') + '\r\n\r\n';
  const footer = '\r\n--' + boundary + '--\r\n';
  const blob = new Blob([header, file, footer]);
  const headers = { Authorization: 'Bearer ' + authToken(), 'Content-Type': 'multipart/form-data; boundary=' + boundary };
  const role = ctx.api.auth?.role;
  if (role) headers['X-Role'] = role;
  const res = await fetch('/api/attachments:upload', {
    method: 'POST', headers: headers,
    body: blob
  });
  if (!res.ok) throw Error('Не удалось загрузить файл');
  const data = await res.json();
  return data && data.data;
}

function presenceLabel(iso) {
  if (!iso) return 'нет данных';
  const diffSec = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diffSec < 40) return 'в сети';
  return 'был(а) в сети ' + fmtTime(iso);
}

async function upsertPresence() {
  await messengerRequest('preferences', { operation: 'presence-touch' }).catch(function () {});
}

async function loadPresenceMap(conversationId) {
  return messengerRequest('preferences', { operation: 'presence-list', conversationId }).catch(function () { return {}; });
}

const state = {
  currentUser: null,
  users: [],
  conversations: [],
  folders: [],
  activeFolderId: null, // null = "Все"
  activeConvId: null,
  listTimer: null,
  msgTimer: null,
  thread: null,
};

function injectStyle() {
  if (document.getElementById('msgr-style')) return;
  const style = document.createElement('style');
  style.id = 'msgr-style';
  style.textContent = `
    .msgr-root { --msgr-accent:#1c2d58; --msgr-accent2:#2f4a8a; --msgr-bg:#ffffff; --msgr-panel:#f3f5f9;
      font-family: inherit;
      border:1px solid #dfe3ec; border-radius:8px; overflow:hidden; background:#fff; }
    .msgr-head { padding:12px 16px; display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .msgr-head h3 { margin:0; font:650 20px/1.25 var(--kn-tilda,"Tilda Sans","Segoe UI",sans-serif); color:#1c2d58; }
    .msgr-new-btn { width:38px; height:38px; border-radius:6px; background:#1c2d58; color:#fff; border:none; cursor:pointer; font-size:19px; line-height:1; display:flex; align-items:center; justify-content:center; flex:none; }
    .msgr-new-btn:hover { background:#2f4a8a; }
    .msgr-search-wrap { margin:2px 18px 10px; position:relative; }
    .msgr-search-wrap svg { position:absolute; left:11px; top:50%; transform:translateY(-50%); color:#8a92a3; pointer-events:none; }
    .msgr-search-wrap input { width:100%; box-sizing:border-box; padding:9px 12px 9px 32px; border-radius:6px; border:1px solid #dfe3ec; background:#f3f5f9; font-size:13.5px; outline:none; transition:border-color .15s, background .15s; }
    .msgr-search-wrap input:focus { border-color:#1c2d58; background:#fff; }
    .msgr-folders { display:flex; gap:6px; padding:0 18px 10px; overflow-x:auto; scrollbar-width:none; }
    .msgr-folders::-webkit-scrollbar { display:none; }
    .msgr-folder-pill { flex-shrink:0; padding:6px 12px; min-height:36px; border-radius:6px; font-size:13px; font-family:inherit; font-weight:600; cursor:pointer; background:#f3f5f9; color:#5b6478; white-space:nowrap; transition:all .15s; border:1px solid transparent; display:flex; align-items:center; gap:5px; }
    .msgr-folder-pill:hover { background:#eef2f9; }
    .msgr-folder-pill.active { background:#1c2d58; color:#fff; }
    .msgr-folder-pill.add { background:transparent; border:1px dashed #c3cad8; color:#8a92a3; }
    .msgr-conv-list { max-height:560px; overflow-y:auto; padding:2px 8px 10px; }
    .msgr-rejoin-strip { display:flex; flex-wrap:wrap; flex:none; gap:4px 8px; align-items:center; padding:4px 10px; background:#edf5ef; color:#214c32; font-size:13px; }
    .msgr-rejoin-strip[hidden],.msgr-rejoin-strip button[hidden],.msgr-chat-head [data-call-go][hidden] { display:none !important; }
    .msgr-rejoin-strip span { flex:1 1 98px; }
    .msgr-rejoin-strip button { min-height:44px; padding:6px 10px; background:transparent; color:inherit; font:inherit; font-weight:650; border:0; border-radius:8px; cursor:pointer; }
    .msgr-rejoin-strip button:focus-visible { outline:2px solid currentColor; }
    .msgr-conv-item { display:flex; align-items:center; gap:8px; padding:8px 12px; cursor:pointer; border-radius:8px; position:relative; transition:background .12s; }
    .msgr-conv-item:hover { background:#f3f5f9; }
    .msgr-conv-item:is(:hover,:focus-within) .msgr-kebab { opacity:1; }
    .msgr-avatar { width:46px; height:46px; border-radius:50%; flex-shrink:0; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:700; font-size:16px; box-shadow: inset 0 -6px 10px rgba(0,0,0,.08); }
    .msgr-conv-meta { flex:1; min-width:0; }
    .msgr-conv-top { display:flex; justify-content:space-between; align-items:baseline; gap:6px; }
    .msgr-conv-name { font-weight:600; font-size:14px; color:#1f2433; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-conv-time { font-size:11px; color:#8a92a3; flex-shrink:0; }
    .msgr-conv-bottom { display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:2px; }
    .msgr-conv-preview { font-size:12.5px; color:#5b6478; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-badge { background:#1c2d58; color:#fff; font-size:11px; font-weight:700; min-width:19px; height:19px; border-radius:10px; display:flex; align-items:center; justify-content:center; padding:0 5px; flex-shrink:0; }
    .msgr-kebab { border:0; background:transparent; padding:0; opacity:0; transition:opacity .12s; width:32px; height:32px; border-radius:6px; display:flex; align-items:center; justify-content:center; color:#8a92a3; font-size:15px; cursor:pointer; flex-shrink:0; }
    .msgr-kebab:hover { background:#dfe3ec; color:#3a4256; }
    .msgr-root .msgr-empty, .msgr-modal-mask .msgr-empty { margin:12px; padding:12px 16px; color:#505d74; font-size:13px; text-align:left; background:#f3f5f9; border:1px solid #dfe3ec; border-radius:8px; }

    @media (pointer:coarse) {
      .msgr-new-btn,.msgr-kebab { width:44px; height:44px; }
      .msgr-kebab { opacity:1; }
      .msgr-folder-pill { min-height:44px; }
    }
    .msgr-folder-menu { position:absolute; background:#fff; border-radius:10px; box-shadow:0 8px 28px rgba(20,30,60,.18); border:1px solid #dfe3ec; z-index:2500; min-width:200px; padding:6px; }
    .msgr-folder-menu-item { padding:8px 10px; border-radius:7px; font-size:13px; cursor:pointer; display:flex; align-items:center; justify-content:space-between; }
    .msgr-folder-menu-item:hover { background:#e9edf5; }
    .msgr-folder-menu-sep { height:1px; background:#e9edf5; margin:4px 2px; }

    .msgr-modal-mask { position:fixed; inset:0; background:rgba(15,20,35,.5); backdrop-filter:blur(1px); z-index:3000; opacity:0; transition:opacity .22s; }
    .msgr-modal-mask.open { opacity:1; }
    .msgr-chat-window { position:fixed; top:50%; left:50%; transform:translate(-50%,-48%) scale(.97); background:#fff; border-radius:16px; width:560px; max-width:94vw; height:640px; max-height:88vh; z-index:3001; opacity:0; transition:opacity .22s, transform .22s cubic-bezier(.2,.9,.3,1), width .18s; display:flex; flex-direction:row; overflow:hidden; box-shadow:0 24px 60px rgba(10,15,30,.28); }
    .msgr-chat-window.open { transform:translate(-50%,-50%) scale(1); opacity:1; }
    .msgr-chat-window.with-info { width:880px; }
    .msgr-chat-main { flex:1; min-width:0; display:flex; flex-direction:column; }
    .msgr-chat-head { padding:13px 16px; border-bottom:1px solid #dfe3ec; display:flex; align-items:center; gap:11px; background:#fff; cursor:pointer; }
    .msgr-chat-head-info { flex:1; min-width:0; }
    .msgr-chat-title { font-family:var(--kn-tilda,"Tilda Sans","Segoe UI",sans-serif); font-weight:650; font-size:16px; color:#1c2d58; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-chat-sub { font-size:11.5px; color:#8a92a3; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-chat-close { border:0; background:transparent; padding:0; margin-left:auto; width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center; cursor:pointer; color:#8a92a3; font-size:18px; transition:background .12s; flex-shrink:0; }
    .msgr-chat-close:hover { background:#f3f5f9; color:#3a4256; }
    .msgr-info-panel { width:320px; flex-shrink:0; border-left:1px solid #dfe3ec; display:none; flex-direction:column; background:#f3f5f9; }
    .msgr-chat-window.with-info .msgr-info-panel { display:flex; }
    .msgr-info-head { padding:13px 16px; border-bottom:1px solid #dfe3ec; display:flex; align-items:center; justify-content:space-between; }
    .msgr-info-head b { font-size:14px; }
    .msgr-info-close { cursor:pointer; color:#8a92a3; font-size:18px; width:26px; height:26px; border-radius:50%; display:flex; align-items:center; justify-content:center; }
    .msgr-info-close:hover { background:#dfe3ec; }
    .msgr-info-tabs { display:flex; padding:8px 12px 0; gap:4px; }
    .msgr-info-tab { flex:1; text-align:center; padding:8px 6px; font-size:12.5px; font-weight:600; color:#8a92a3; cursor:pointer; border-bottom:2px solid transparent; }
    .msgr-info-tab.active { color:#1c2d58; border-bottom-color:#1c2d58; }
    .msgr-info-body { flex:1; min-height:0; overflow-y:auto; padding:8px 10px 14px; }
    .msgr-add-member-btn { display:block; width:100%; text-align:left; background:#eef2f9; color:#1c2d58; border:none; border-radius:9px; padding:9px 10px; font-size:13px; font-weight:600; cursor:pointer; margin-bottom:8px; }
    .msgr-add-member-btn:hover { background:#eef2f9; }
    .msgr-del-chat-btn { display:block; width:100%; margin-top:14px; background:#f9e6e6; color:#c23b3b; border:none; border-radius:9px; padding:9px 10px; font-size:13px; font-weight:600; cursor:pointer; }
    .msgr-del-chat-btn:hover { background:#f9e6e6; }
    .msgr-del-confirm { margin-top:14px; background:#f9e6e6; border-radius:9px; padding:10px; font-size:13px; color:#c23b3b; line-height:1.4; }
    .msgr-del-actions { display:flex; gap:8px; margin-top:8px; }
    .msgr-del-actions button { flex:1; border:none; border-radius:7px; padding:7px 0; font-size:13px; font-weight:600; cursor:pointer; }
    .msgr-del-yes { background:#c23b3b; color:#fff; }
    .msgr-del-yes:disabled { opacity:.6; cursor:default; }
    .msgr-del-no { background:#fff; color:#1f2433; box-shadow:inset 0 0 0 1px #dfe3ec; }
    .msgr-member-row { display:flex; align-items:center; gap:10px; padding:8px 6px; border-radius:10px; }
    .msgr-member-row:hover { background:#e9edf5; }
    .msgr-member-meta { flex:1; min-width:0; }
    .msgr-member-name { font-size:13px; font-weight:600; color:#1f2433; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-member-status { font-size:11.5px; display:flex; align-items:center; gap:5px; margin-top:1px; }
    .msgr-status-dot { width:7px; height:7px; border-radius:50%; background:#c3cad8; flex-shrink:0; }
    .msgr-status-dot.online { background:#2f7d4f; box-shadow:0 0 0 2px rgba(59,165,92,.18); }
    .msgr-member-status.online-text { color:#2f7d4f; }
    .msgr-member-status.offline-text { color:#8a92a3; }
    .msgr-media-search { margin:2px 4px 10px; position:relative; }
    .msgr-media-search svg { position:absolute; left:9px; top:50%; transform:translateY(-50%); color:#8a92a3; }
    .msgr-media-search input { width:100%; box-sizing:border-box; padding:7px 10px 7px 28px; border-radius:16px; border:1px solid #dfe3ec; background:#fff; font-size:12.5px; outline:none; }
    .msgr-media-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; padding:0 4px; }
    .msgr-media-thumb { width:100%; aspect-ratio:1; border-radius:8px; background:#dfe3ec center/cover no-repeat; cursor:pointer; display:flex; align-items:center; justify-content:center; color:#c3cad8; }
    .msgr-file-row { display:flex; align-items:center; gap:10px; padding:8px 6px; border-radius:10px; }
    .msgr-file-row:hover { background:#e9edf5; }
    .msgr-file-icon { width:36px; height:36px; border-radius:9px; background:#1c2d58; color:#fff; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .msgr-file-meta { flex:1; min-width:0; }
    .msgr-file-name { font-size:12.5px; font-weight:600; color:#1f2433; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-file-size { font-size:11px; color:#8a92a3; }
    .msgr-file-dl { color:#1c2d58; flex-shrink:0; }

    .msgr-attach-btn { width:38px; height:38px; border-radius:50%; background:#f3f5f9; border:1px solid #dfe3ec; color:#5b6478; cursor:pointer; flex-shrink:0; display:flex; align-items:center; justify-content:center; transition:background .12s; }
    .msgr-attach-btn:hover { background:#eef2f9; color:#1c2d58; }
    .msgr-att-image { width:100%; height:100%; object-fit:contain; border-radius:12px; display:block; cursor:pointer; background:#dfe3ec; }
    .msgr-image-button { padding:0; border:0; background:none; cursor:zoom-in; max-width:100%; }
    .msgr-image-button img { max-width:min(220px, 100%); cursor:inherit; }
    .msgr-inline-image { position:relative; width:clamp(128px, 48vw, 200px); aspect-ratio:4/3; }
    .msgr-inline-image img { position:absolute; inset:0; }
    .msgr-image-view { position:fixed; inset:0; box-sizing:border-box; width:100%; height:100dvh; max-width:none; max-height:none; margin:0; border:0; padding:12px; background:#101522; color:#fff; }
    .msgr-image-view[open] { display:grid; grid-template-rows:auto minmax(0,1fr); gap:12px; }
    .msgr-image-view header { display:flex; align-items:center; justify-content:space-between; gap:8px; }
    .msgr-image-view header div { display:flex; gap:8px; }
    .msgr-image-view img { width:100%; height:100%; object-fit:contain; }
    .msgr-image-view a,.msgr-image-view button { padding:8px 12px; border:0; border-radius:8px; color:#1c2d58; background:#fff; cursor:pointer; font:inherit; }
    .msgr-modal-box.msgr-action-dialog { position:fixed; inset:0; margin:auto; height:fit-content; transform:none; opacity:1; color:#1f2433; border:0; padding:0; }
    .msgr-action-dialog:not([open]) { display:none; }
    .msgr-action-dialog::backdrop { background:rgba(10,15,30,.4); }
    .msgr-action-dialog select { width:100%; padding:8px; color:#1f2433; background:#fff; }
    .msgr-more,.msgr-quote { border:0; font:inherit; cursor:pointer; }
    .msgr-more { flex:none; align-self:center; min-width:32px; min-height:32px; color:#1c2d58; background:transparent; }
    .msgr-msg-row.own .msgr-more { order:-1; }
    .msgr-quote,.msgr-forward-label { display:block; max-width:100%; margin-bottom:5px; padding:4px 8px; border-radius:5px; background:#e9edf5; color:#1c2d58; text-align:left; font-size:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .msgr-reply-draft { display:flex; gap:8px; align-items:center; padding:6px 12px; background:#fff; }
    .msgr-reply-draft[hidden] { display:none; }
    .msgr-reply-draft span { flex:1; min-width:0; margin:0; }
    .msgr-message-highlight { outline:2px solid #2f4a8a; outline-offset:2px; border-radius:10px; }
    .msgr-att-file { display:flex; align-items:center; gap:9px; padding:8px 10px; border-radius:12px; background:rgba(255,255,255,.15); min-width:180px; }
    .msgr-msg-row:not(.own) .msgr-att-file { background:#f3f5f9; }
    .msgr-att-file-icon { width:32px; height:32px; border-radius:8px; background:rgba(255,255,255,.25); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
    .msgr-msg-row:not(.own) .msgr-att-file-icon { background:#1c2d58; color:#fff; }
    .msgr-att-file-meta { min-width:0; }
    .msgr-att-file-name { font-size:12.5px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:150px; }
    .msgr-att-file-size { font-size:10.5px; opacity:.75; }
    .msgr-thread { flex:1; min-height:0; overflow-y:auto; padding:18px 18px 8px; display:flex; flex-direction:column; gap:3px;
      background: repeating-linear-gradient(135deg, #f3f5f9 0 40px, #f3f5f9 40px 80px); }
    .msgr-history-more { align-self:center; padding:6px 12px; border:1px solid #c3cad8; border-radius:8px; background:#fff; color:#1c2d58; cursor:pointer; }
    .msgr-msg-row { display:flex; margin-bottom:4px; }
    .msgr-msg-row.msgr-live-arrival { animation:msgrFadeIn .15s ease; }
    .msgr-msg-row.own { justify-content:flex-end; }
    @keyframes msgrFadeIn { from { opacity:0; transform:translateY(4px);} to { opacity:1; transform:translateY(0);} }
    .msgr-bubble { max-width:72%; padding:9px 13px; border-radius:16px; font-size:13.5px; line-height:1.42; word-wrap:break-word; white-space:pre-wrap; position:relative; box-shadow:0 1px 2px rgba(20,30,60,.06); }
    .msgr-msg-row.own .msgr-bubble { background:#1c2d58; color:#fff; border-bottom-right-radius:5px; }
    .msgr-msg-row:not(.own) .msgr-bubble { background:#fff; color:#1f2433; border-bottom-left-radius:5px; }
    .msgr-bubble .msgr-link { color:#1c2d58; text-decoration:underline; overflow-wrap:anywhere; }
    .msgr-msg-row.own .msgr-bubble .msgr-link { color:#fff; }
    .msgr-bubble .msgr-author { font-size:11px; font-weight:700; color:#1c2d58; display:block; margin-bottom:2px; }
    .msgr-bubble .msgr-time { font-size:10px; opacity:.65; margin-left:10px; float:right; margin-top:5px; }
    .msgr-ticks { display:inline-flex; vertical-align:-2px; margin-left:3px; }
    .msgr-ticks i { display:none; font-style:normal; }
    .msgr-ticks .t1 { display:inline-flex; }
    .msgr-ticks.read .t1 { display:none; }
    .msgr-ticks.read .t2 { display:inline-flex; color:#7fd3ff; }
    .msgr-msg-row.own .msgr-bubble .msgr-time { opacity:.85; }
    .msgr-composer { border-top:1px solid #dfe3ec; padding:10px 14px; display:flex; gap:9px; align-items:flex-end; background:#fff; }
    .msgr-composer textarea { box-sizing:border-box; min-width:0; flex:1; resize:none; border:1px solid #dfe3ec; border-radius:14px; padding:9px 14px; font-size:13.5px; font-family:inherit; outline:none; height:38px; max-height:110px; background:#f3f5f9; transition:border-color .15s; }
    .msgr-tools { display:contents; }
    .msgr-composer textarea:focus { border-color:#1c2d58; background:#fff; }
    .msgr-send-btn { width:38px; height:38px; border-radius:50%; background:#1c2d58; border:none; color:#fff; cursor:pointer; flex-shrink:0; display:flex; align-items:center; justify-content:center; box-shadow:0 3px 10px rgba(28,45,88,.35); transition:transform .12s; }
    .msgr-send-btn:not(:disabled):hover { background:#2f4a8a; }
    .msgr-send-btn:disabled { opacity:.5; cursor:default; transform:none; }

    .msgr-modal-box { position:fixed; top:50%; left:50%; transform:translate(-50%,-46%) scale(.96); background:#fff; border-radius:14px; width:380px; max-width:92vw; max-height:80vh; z-index:3001; opacity:0; transition:opacity .16s ease, transform .16s ease; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 24px 60px rgba(10,15,30,.28); }
    .msgr-modal-box.open { transform:translate(-50%,-50%) scale(1); opacity:1; }
    .msgr-modal-head { padding:14px 16px; border-bottom:1px solid #dfe3ec; font-weight:700; font-size:15px; display:flex; justify-content:space-between; align-items:center; }
    .msgr-modal-close { cursor:pointer; color:#8a92a3; font-size:18px; }
    .msgr-modal-body { padding:12px 16px; overflow-y:auto; flex:1; min-height:0; }
    .msgr-user-row { display:flex; align-items:center; gap:10px; padding:8px 4px; cursor:pointer; border-radius:9px; }
    .msgr-user-row:hover { background:#e9edf5; }
    .msgr-user-row input { margin-left:auto; }
    .msgr-group-name-input, .msgr-folder-name-input { width:100%; box-sizing:border-box; padding:9px 11px; border-radius:9px; border:1px solid #dfe3ec; font-size:13px; margin-bottom:10px; display:none; }
    .msgr-modal-foot { padding:12px 16px; border-top:1px solid #dfe3ec; display:flex; justify-content:flex-end; gap:8px; }
    .msgr-modal-foot button { background:#1c2d58; color:#fff; border:none; border-radius:9px; padding:8px 16px; font-size:13px; cursor:pointer; font-weight:600; }
    .msgr-modal-foot button:disabled { opacity:.5; cursor:default; }
    /* телефон: чат на весь экран над клавиатурой (--crm-vvh из _crm-mobile.js), участники/файлы — поверх чата */
    @media (max-width: 700px) {
      .msgr-chat-window, .msgr-chat-window.open, .msgr-chat-window.with-info { top:var(--crm-vvt, 0); left:0; transform:none; width:100%; max-width:none; height:var(--crm-vvh, 100dvh); max-height:none; border-radius:0; transition:opacity .15s; }
      .msgr-chat-window.with-info .msgr-chat-main { display:none; }
      .msgr-chat-window.with-info .msgr-info-panel { width:100%; border-left:none; }
      .msgr-chat-head { padding:8px 6px 8px 12px; gap:6px; }
      .msgr-chat-close { width:44px; height:44px; font-size:24px; }
      .msgr-thread { padding:10px 10px 6px; }
      .msgr-bubble { max-width:84%; font-size:15px; }
      .msgr-composer { display:grid; grid-template-columns:auto minmax(0, 1fr); gap:5px 8px; padding:7px 10px calc(7px + env(safe-area-inset-bottom)); }
      .msgr-composer textarea { grid-area:1 / 1 / 2 / -1; width:100%; min-height:48px; max-height:clamp(48px, calc(var(--crm-vvh, 100dvh) * .28), 110px); padding:11px 16px; border-radius:24px; font-size:16px; line-height:24px; }
      .msgr-composer textarea::placeholder { color:#657083; opacity:1; }
      .msgr-composer .msgr-attach-btn { grid-area:2 / 1; }
      .msgr-composer .msgr-tools { grid-area:2 / 2; display:flex; justify-content:flex-end; align-items:center; gap:4px; }
      .msgr-composer .msgr-tools button, .msgr-composer .msgr-attach-btn { width:44px; height:44px; }
      .msgr-composer .msgr-send-btn { box-shadow:none; }
      .msgr-modal-box { width:100%; max-width:none; top:auto; bottom:0; left:0; transform:none; border-radius:14px 14px 0 0; max-height:85vh; }
      .msgr-modal-box.open { transform:none; }
      .msgr-composer .msgr-stk-panel { left:6px; right:6px; width:auto; height:min(380px, 42dvh); }
    }
    /* шапка панели «Информация» как в Telegram: фото, название (у группы — правка и смена фото), статус собеседника */
    .msgr-hero { padding:20px 16px 14px; text-align:center; border-bottom:1px solid #dfe3ec; background:#fff; }
    .msgr-hero-ava { position:relative; display:inline-block; }
    .msgr-hero-ava .msgr-avatar, .msgr-hero-ava .crmp-ava { box-shadow:0 4px 14px rgba(0,0,0,.12); }
    .msgr-hero-cam { position:absolute; right:-2px; bottom:0; width:30px; height:30px; border-radius:50%; background:#2f4a8a; color:#fff; border:2.5px solid #fff;
      display:flex; align-items:center; justify-content:center; cursor:pointer; }
    .msgr-hero-title { margin-top:10px; font-size:17px; font-weight:700; color:#1f2433; display:flex; align-items:center; justify-content:center; gap:6px; word-break:break-word; }
    .msgr-hero-edit { border:0; background:none; color:#5b6478; cursor:pointer; padding:3px; border-radius:6px; display:flex; }
    .msgr-hero-edit:hover { background:#eef2f9; color:#2f4a8a; }
    .msgr-hero-title input { font-size:16px; font-weight:600; border:0; border-bottom:2px solid #2f4a8a; outline:0; text-align:center; width:100%; padding:2px 4px; }
    .msgr-hero-sub { font-size:13px; color:#5b6478; margin-top:3px; }
    .msgr-hero-st { display:inline-block; margin-top:7px; padding:3px 10px; border-radius:14px; background:#eef2f9; font-size:12.5px; color:#1f2433; }
    .msgr-hero-rows { text-align:left; margin-top:10px; }
    .msgr-hero-row { display:flex; gap:12px; align-items:center; padding:7px 8px; border-radius:10px; font-size:13.5px; color:#1f2433; }
    .msgr-hero-row svg { color:#5b6478; flex:none; }
    .msgr-hero-row small { display:block; color:#5b6478; font-size:11.5px; }
    .msgr-hero-btn { margin-top:8px; border:0; background:#eef2f9; color:#2f4a8a; border-radius:10px; padding:7px 14px; font-size:13px; font-weight:600; cursor:pointer; }
    .msgr-hero-btn:hover { background:#eef2f9; }
    /* голосовые и кружочки */
    .msgr-rec-btn { width:38px; height:38px; border-radius:50%; background:none; border:none; color:#5b6478; cursor:pointer; flex-shrink:0; display:flex; align-items:center; justify-content:center; touch-action:none; user-select:none; -webkit-user-select:none; }
    .msgr-rec-btn:hover { color:#2f4a8a; background:#eef2f9; }
    .msgr-rec-btn.rec { background:#c23b3b; color:#fff; transform:scale(1.25); box-shadow:0 0 0 8px rgba(229,72,77,.18); transition:transform .15s; }
    .msgr-composer { position:relative; }
    .msgr-rec-ui { position:absolute; left:10px; right:110px; top:8px; bottom:8px; background:#fff; display:flex; align-items:center; gap:10px; padding:0 12px; border-radius:14px; z-index:3; font-size:14px; }
    .msgr-rec-ui.desk { left:0; right:0; top:0; bottom:0; border-radius:0; padding:0 14px; gap:12px; }
    .msgr-rec-x { width:38px; height:38px; border-radius:50%; border:0; background:#f9e6e6; color:#c23b3b; cursor:pointer; display:flex; align-items:center; justify-content:center; flex:none; }
    .msgr-rec-x:hover { background:#f9e6e6; }
    .msgr-rec-send { width:38px; height:38px; border-radius:50%; border:0; background:#1c2d58; color:#fff; cursor:pointer; display:flex; align-items:center; justify-content:center; flex:none; margin-left:auto; box-shadow:0 3px 10px rgba(28,45,88,.35); }
    .msgr-rec-wave { flex:1; height:28px; display:flex; align-items:center; gap:2px; overflow:hidden; }
    .msgr-rec-wave i { flex:1; max-width:4px; min-width:2px; border-radius:2px; background:#2f4a8a; transition:height .1s; }
    .msgr-rec-ui.desk .msgr-rec-hint { margin-left:0; flex:1; }
    .msgr-rec-ui.sending { opacity:.7; pointer-events:none; }
    .msgr-rec-camt { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); background:rgba(0,0,0,.5); color:#fff; font-size:12px; padding:1px 8px; border-radius:8px; }
    .msgr-rec-dot { width:10px; height:10px; border-radius:50%; background:#c23b3b; animation:msgrBlink 1s infinite; }
    @keyframes msgrBlink { 50% { opacity:.25; } }
    .msgr-rec-t { font-variant-numeric:tabular-nums; font-weight:600; color:#1f2433; }
    .msgr-rec-hint { color:#5b6478; margin-left:auto; }
    .msgr-rec-ui.cancel .msgr-rec-hint { color:#c23b3b; font-weight:600; }
    .msgr-rec-ui.cancel .msgr-rec-hint::after { content:' — отпустите'; }
    .msgr-rec-cam { position:absolute; left:50%; bottom:70px; transform:translateX(-50%); width:240px; height:240px; border-radius:50%; overflow:hidden; box-shadow:0 0 0 4px #fff, 0 0 0 7px #c23b3b, 0 12px 40px rgba(0,0,0,.3); background:#1f2433; }
    .msgr-rec-cam video { width:100%; height:100%; object-fit:cover; transform:scaleX(-1); }
    .msgr-rec-toast { position:absolute; left:50%; bottom:70px; transform:translateX(-50%); background:rgba(30,34,44,.92); color:#fff; padding:8px 14px; border-radius:10px; font-size:13px; z-index:6; }
    .msgr-voice { display:flex; align-items:center; gap:10px; min-width:220px; padding:2px 0; }
    .msgr-vplay { width:38px; height:38px; border-radius:50%; border:0; background:#2f4a8a; color:#fff; display:flex; align-items:center; justify-content:center; cursor:pointer; flex:none; }
    .msgr-msg-row.own .msgr-vplay { background:#fff; color:#1c2d58; }
    .msgr-vwave { flex:1; height:30px; display:flex; align-items:center; gap:2px; cursor:pointer; }
    .msgr-vwave i { flex:1; min-width:2px; border-radius:2px; background:#dde5f3; }
    .msgr-vwave i.on { background:#2f4a8a; }
    .msgr-msg-row.own .msgr-vwave i { background:rgba(255,255,255,.45); }
    .msgr-msg-row.own .msgr-vwave i.on { background:#fff; }
    .msgr-vdur { font-size:12px; opacity:.75; font-variant-numeric:tabular-nums; min-width:32px; }
    .msgr-vtr { border:0; border-radius:8px; padding:3px 6px; font-size:12px; font-weight:700; cursor:pointer; background:rgba(47,111,237,.12); color:#2f4a8a; }
    .msgr-msg-row.own .msgr-vtr { background:rgba(255,255,255,.2); color:#fff; }
    .msgr-vtr.on { outline:1.5px solid currentColor; }
    .msgr-vtext { font-size:13.5px; margin-top:6px; padding-top:6px; border-top:1px solid rgba(127,127,127,.25); white-space:pre-wrap; }
    .msgr-circle { position:relative; width:200px; height:200px; border-radius:50%; overflow:hidden; cursor:pointer; background:#1f2433; }
    .msgr-circle video { width:100%; height:100%; object-fit:cover; }
    .msgr-circle svg { position:absolute; inset:0; width:100%; height:100%; transform:rotate(-90deg); pointer-events:none; }
    .msgr-circle circle { fill:none; stroke:#fff; stroke-width:3; stroke-dasharray:305; stroke-dashoffset:305; opacity:0; transition:stroke-dashoffset .2s linear; }
    .msgr-circle.play circle { opacity:.9; }
    .msgr-cdur { position:absolute; left:50%; bottom:10px; transform:translateX(-50%); background:rgba(0,0,0,.45); color:#fff; font-size:11.5px; padding:1px 7px; border-radius:8px; }
    .msgr-circle.play .msgr-cdur { display:none; }
    /* стикеры */
    .msgr-stk-btn { width:38px; height:38px; border-radius:50%; background:none; border:none; color:#5b6478; cursor:pointer; flex-shrink:0; display:flex; align-items:center; justify-content:center; }
    .msgr-stk-btn:hover, .msgr-stk-btn.on { color:#2f4a8a; background:#eef2f9; }
    .msgr-chat-main { position:relative; }
    .msgr-stk-panel { position:absolute; right:12px; bottom:calc(100% + 6px); width:380px; height:380px; background:#fff; border-radius:16px; box-shadow:0 12px 40px rgba(0,0,0,.22); z-index:5;
      display:flex; flex-direction:column; overflow:hidden; animation:msgrStk .16s ease-out; }
    @keyframes msgrStk { from { opacity:0; transform:translateY(8px); } to { opacity:1; transform:none; } }
    .msgr-stk-tabs { display:flex; gap:4px; padding:8px; border-bottom:1px solid #dfe3ec; overflow-x:auto; flex:none; }
    .msgr-stk-tab { width:40px; height:40px; border-radius:10px; flex:none; cursor:pointer; display:flex; align-items:center; justify-content:center; border:0; background:none; padding:4px; }
    .msgr-stk-tab img, .msgr-stk-tab video { width:32px; height:32px; object-fit:contain; pointer-events:none; }
    .msgr-stk-tab.on, .msgr-stk-tab:hover { background:#eef2f9; }
    .msgr-stk-title { font-size:12px; font-weight:600; color:#5b6478; padding:8px 12px 2px; text-transform:uppercase; letter-spacing:.04em; flex:none; }
    .msgr-stk-grid { flex:1; overflow-y:auto; display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; padding:6px 8px 10px; align-content:start; }
    .msgr-stk-grid button { aspect-ratio:1; border:0; background:none; border-radius:12px; cursor:pointer; padding:6px; transition:background .1s, transform .1s; }
    .msgr-stk-grid button:hover { background:#e9edf5; transform:scale(1.06); }
    .msgr-stk-grid img, .msgr-stk-grid video { width:100%; height:100%; object-fit:contain; pointer-events:none; }
    .msgr-sticker { position:relative; max-width:170px; }
    .msgr-sticker img, .msgr-sticker video { width:170px; height:170px; object-fit:contain; display:block; }
    .msgr-sticker .msgr-time { position:absolute; right:4px; bottom:4px; background:rgba(0,0,0,.4); color:#fff; padding:1px 6px; border-radius:8px; }
    .msgr-sticker .msgr-author { display:block; font-size:12px; font-weight:600; color:#2f4a8a; margin-bottom:2px; }
    .msgr-modal-box.msgr-action-dialog {
      box-sizing:border-box; width:min(402px,94vw); max-height:calc(var(--crm-vvh,100dvh) - 24px);
      border-radius:22px; background:#fff; font:inherit; padding:8px;
      box-shadow:0 12px 36px rgba(10,25,55,.2); transition:none;
    }
    .msgr-action-dialog[open] { animation:msgrSheetIn .18s cubic-bezier(.15,.7,.25,1); }
    @keyframes msgrSheetIn { from { opacity:0; transform:translateY(14px); } }
    .msgr-action-dialog [hidden] { display:none !important; }
    .msgr-action-dialog button {
      font:inherit; font-size:16px; border:0; background:none; color:inherit; cursor:pointer;
      display:flex; align-items:center; gap:14px; padding:0 12px; border-radius:14px;
      width:100%; min-height:50px; text-align:left; -webkit-tap-highlight-color:transparent;
    }
    .msgr-action-dialog button:disabled { opacity:.48; cursor:default; }
    .msgr-action-dialog button:enabled:is(:hover,:active), .msgr-action-dialog button[aria-pressed=true] { background:#edf3fc; }
    .msgr-action-dialog svg { color:#3268a8; flex:none; }
    .msgr-action-dialog header { display:flex; align-items:center; padding:6px 2px 10px 12px; gap:8px; border-bottom:1px solid #e8ebf1; }
    .msgr-action-dialog header div { flex:1; min-width:0; border-left:3px solid #508bca; padding-left:10px; }
    .msgr-action-dialog header b,.msgr-action-dialog header small,.msgr-targets button span { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-action-dialog header b { color:#22568d; font-size:14px; }
    .msgr-action-dialog header small { color:#53657c; margin-top:2px; font-size:14px; }
    .msgr-action-dialog header [data-close] { width:44px; min-height:44px; padding:11px; }
    .msgr-action-dialog form { display:flex; flex-direction:column; min-height:0; padding:8px 4px 4px; gap:8px; }
    .msgr-action-dialog input { box-sizing:border-box; width:100%; border:0; background:#f0f3f8; border-radius:15px; color:#142545; padding:12px 14px; font:inherit; font-size:16px; }
    .msgr-targets { overflow:auto; overscroll-behavior:contain; min-height:0; padding:2px; max-height:min(350px,40dvh); color:#53657c; }
    .msgr-targets button { color:#142545; padding:3px 6px; gap:10px; }
    .msgr-targets button span { flex:1; }
    .msgr-targets button[aria-pressed=false] svg { visibility:hidden; }
    .msgr-action-dialog form [type=submit] { display:block; min-height:46px; text-align:center; color:#fff; background:#255493; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .msgr-action-dialog form [type=submit]:enabled:is(:hover,:active) { background:#1b3e70; }
    .msgr-action-dialog [role=status]:not(:empty) { font-size:13px; padding:5px 12px; color:#5c6981; }
    .msgr-reaction-picker { display:flex; flex-wrap:wrap; justify-content:center; gap:3px; border-bottom:1px solid #e8ebf1; padding:5px 0; }
    .msgr-action-dialog .msgr-reaction-picker button { justify-content:center; width:44px; min-height:44px; padding:0; border-radius:14px; font-size:22px; }
    .msgr-action-dialog button[data-delete], .msgr-action-dialog button[data-delete-confirm] { color:#a2353a; }
    .msgr-action-dialog button[data-delete] svg { color:currentColor; }
    .msgr-delete-confirmation { padding:8px 8px 2px; }
    .msgr-delete-confirmation p { margin:2px 6px 6px; color:#425370; font-size:14px; line-height:1.45; }
    .msgr-reactions { clear:both; display:flex; flex-wrap:wrap; gap:3px; }
    .msgr-reactions:empty { display:none; }
    .msgr-reactions :is(button,span.msgr-reaction-chip) { font:inherit; font-size:12px; font-weight:600; line-height:1.1; min-height:32px; min-width:32px; display:inline-flex; align-items:center; justify-content:center; gap:4px; box-sizing:border-box; padding:2px 7px; border:1px solid #d6e0ef; border-radius:15px; background:#edf2f9; color:#25476e; }
    .msgr-reactions button { cursor:pointer; }
    .msgr-reactions button[aria-pressed=true] { border-color:#2863a4; background:#d5e7fb; color:#163c69; }
    .msgr-reactions button:focus-visible,.msgr-action-dialog button:focus-visible { outline:2px solid #2567ab; outline-offset:1px; }
    .msgr-deleted { color:#596982; font-style:italic; }
    .msgr-msg-row.own .msgr-deleted { color:#e4ecfc; }
    .msgr-sticker .msgr-reactions { padding-top:5px; }
    .msgr-sticker:has(.msgr-reactions:not(:empty)) .msgr-time { bottom:auto; top:4px; }
    @media (pointer:coarse) { .msgr-reactions :is(button,span.msgr-reaction-chip) { min-width:44px; min-height:44px; } }
    .msgr-thread .msgr-empty.msgr-loading { align-self:stretch; margin:4px 0 auto; padding:0; border:0; background:none; }
    .msgr-root .msgr-empty.msgr-loading, .msgr-modal-mask .msgr-empty.msgr-loading { padding:0; border:0; background:none; }
    .msgr-thread .msgr-empty { margin:auto; align-self:center; font-size:14px; color:#556883; text-align:center; }
    .msgr-reply-draft .msgr-quote { border-left:3px solid #3872b7; border-radius:4px 9px 9px 4px; font-size:14px; line-height:22px; }
    .msgr-reply-draft .msgr-more { width:44px; height:44px; font-size:21px; }
    .msgr-msg-row .msgr-quote { border-left:3px solid #6797cd; }
    .msgr-attachment-draft {
      display:flex; gap:8px; align-items:center; background:#f4f7fb; border-bottom:1px solid #dfe3ec;
      padding:4px 8px; min-height:47px; font-size:14px; color:#213c61; flex:none;
    }
    .msgr-attachment-draft[hidden] { display:none !important; }
    .msgr-attachment-draft span { flex:1; min-width:0; overflow-wrap:anywhere; }
    .msgr-attachment-draft button {
      background:none; color:inherit; border:0; border-radius:8px; padding:7px; min-height:44px;
      min-width:44px; cursor:pointer; font:inherit;
    }
    .msgr-attachment-draft button:disabled { opacity:.48; }
    .msgr-stk-panel [data-stk-status] { padding:12px 16px; color:#465670; }
    .msgr-stk-panel [data-stk-status]:empty,.msgr-stk-panel [hidden] { display:none !important; }
    .msgr-stk-panel img { aspect-ratio:1; object-fit:contain; }
    .msgr-stk-panel [data-stk-retry] { min-height:44px; border:0; cursor:pointer; color:#23548f; background:#eef4fc; }
    .msgr-stk-panel button:disabled { opacity:.5; cursor:default; }
    @supports (field-sizing:content) {
      .msgr-chat-window .msgr-composer textarea { field-sizing:content; height:auto; }
    }
    .msgr-chat-person {
      border:0; padding:0; background:none; color:inherit; font:inherit; cursor:pointer; display:flex;
      align-items:center; gap:8px; flex:1; min-width:0; text-align:left; height:44px;
    }
    .msgr-chat-person .msgr-chat-title,.msgr-chat-person .msgr-chat-sub {
      display:block; min-width:0; overflow:hidden; white-space:nowrap; text-overflow:ellipsis;
    }
    .msgr-chat-close .msgr-back-icon,#msgr-chat-options,.msgr-head-options[hidden],.msgr-search-thread[hidden] { display:none !important; }
    .msgr-chat-head { flex:none; position:relative; }
    .msgr-head-options {
      position:absolute; top:calc(100% + 4px); right:8px; z-index:12; display:grid;
      min-width:min(215px,calc(100% - 16px)); padding:5px; background:#fff; border:1px solid #e3eaf3;
      border-radius:14px; box-shadow:0 6px 24px rgba(10,25,55,.16); animation:msgrStk .14s ease-out;
    }
    .msgr-head-options button,.msgr-search-thread button {
      background:none; border:0; border-radius:10px; padding:8px; font:inherit; color:#1e4270;
      text-align:left; min-height:44px; cursor:pointer;
    }
    .msgr-head-options button:enabled:hover { background:#edf3fb; }
    .msgr-search-thread {
      display:grid; grid-template-columns:minmax(0,1fr) repeat(3,36px); gap:3px; align-items:center;
      padding:3px 8px; flex:none; background:#fff; border-bottom:1px solid #e4eaf3;
    }
    .msgr-search-thread input {
      min-width:0; min-height:38px; border:0; border-radius:12px; background:#edf2f8;
      font:inherit; font-size:16px; padding:4px 8px; color:#142545;
    }
    .msgr-search-thread button { min-width:36px; text-align:center; }
    .msgr-search-thread button:disabled { opacity:.45; }
    .msgr-search-thread output { grid-column:1/-1; padding-left:8px; font-size:12px; color:#53657c; }
    .msgr-chat-window button:focus-visible { outline:2px solid #488bde; outline-offset:1px; }
    @media (pointer:coarse) {
      .msgr-msg-row .msgr-bubble,.msgr-msg-row .msgr-sticker { -webkit-touch-callout:none; -webkit-user-select:none; user-select:none; }
      .msgr-msg-row .msgr-more:not(:focus) {
        position:absolute; width:1px; height:1px; min-width:0; min-height:0;
        clip-path:inset(50%); overflow:hidden; padding:0;
      }
    }
    @media (max-width:700px) {
      .msgr-modal-box.msgr-action-dialog {
        inset:auto 0 6px 0; width:calc(100% - 12px);
        bottom:calc(max(6px,env(safe-area-inset-bottom)) + max(0px,100% - var(--crm-vvh,100dvh) - var(--crm-vvt,0px)));
        margin:0 auto; max-height:calc(var(--crm-vvh,100dvh) - 28px - env(safe-area-inset-bottom));
      }
      .msgr-action-dialog::before { content:""; display:block; width:36px; height:4px; border-radius:4px; background:#dbe1ea; margin:0 auto 4px; flex:none; }
      .msgr-conv-list { max-height:var(--crm-vvh,100dvh); padding:0 4px; }
      .msgr-conv-item { padding:10px; gap:11px; border-radius:14px; }
      .msgr-conv-name { font-size:16px; }
      .msgr-conv-preview { font-size:14px; }
      .msgr-search-wrap { margin:2px 12px 8px; }
      .msgr-search-wrap input { border:0; border-radius:16px; font-size:16px; }
      .msgr-folders { padding:0 12px 8px; gap:5px; }
      .msgr-folder-pill { border-radius:22px; min-height:36px; padding:6px 14px; }
      .msgr-new-btn { border-radius:50%; }
      .msgr-chat-head {
        padding:calc(3px + env(safe-area-inset-top)) max(4px, env(safe-area-inset-right)) 3px max(3px, env(safe-area-inset-left));
        gap:2px; min-height:50px;
      }
      .msgr-chat-head .msgr-chat-close {
        order:-1; margin:0; color:#254a7b; width:42px; height:44px;
      }
      .msgr-chat-close .msgr-close-text { display:none; }
      .msgr-chat-close .msgr-back-icon { display:block !important; }
      #msgr-chat-options {
        display:inline-flex !important; align-items:center; justify-content:center;
        width:38px; height:44px; flex:none; color:#234a77; border:0; padding:0;
        border-radius:10px; background:none; font-size:21px; cursor:pointer;
      }
      .msgr-chat-head .msgr-call-btn { width:42px; height:44px; color:#234a77; }
      .msgr-chat-head .msgr-call-btn:disabled { opacity:.45; }
      .msgr-chat-head .msgr-chat-person { gap:7px; }
      .msgr-chat-head .msgr-chat-person > :is(.msgr-avatar,.crmp-ava) {
        width:35px !important; height:35px !important; flex:none;
      }
      .msgr-chat-head .msgr-chat-title { font-size:15px; line-height:19px; }
      .msgr-chat-head .msgr-chat-sub { font-size:11.5px; line-height:15px; }
      html .msgr-modal-mask { backdrop-filter:none; -webkit-backdrop-filter:none; }
      .msgr-chat-window .msgr-thread { overscroll-behavior:contain; background:#e9f0f7; }
      .msgr-msg-row { min-width:0; margin-bottom:2px; flex:none; }
      .msgr-msg-row .msgr-bubble { box-sizing:border-box; min-width:0; max-width:88%; padding:8px 12px; overflow-wrap:anywhere; }
      .msgr-msg-row.own .msgr-bubble { background:#23548f; }
      .msgr-msg-row .msgr-att-file { min-width:0; }
      .msgr-chat-window .msgr-stk-panel { height:min(322px, max(120px, calc(var(--crm-vvh, 100dvh) - 154px))); }
      .msgr-info-panel { animation:msgrStk .16s ease-out; }
      .msgr-msg-row .msgr-voice { min-width:min(210px,60vw); }
      .msgr-vwave { overflow:hidden; min-width:24px; }
      .msgr-chat-main .msgr-composer { display:flex; flex-wrap:nowrap; align-items:flex-end; padding:7px 6px calc(7px + env(safe-area-inset-bottom)); gap:2px; }
      .msgr-composer .msgr-tools { gap:0; }
      .msgr-composer textarea { flex:1; min-height:44px; height:44px; border:none; padding:10px 12px; }
      .msgr-composer .msgr-attach-btn { border:none; background:none; }
      .msgr-composer .msgr-attach-btn svg { width:21px; height:21px; }
      .msgr-composer #msgr-send-btn:disabled { opacity:.48; }
      .msgr-composer:not(.has-draft):not(.has-file) #msgr-send-btn,
      .msgr-composer:is(.has-draft,.has-file) #msgr-rec-btn:not(.rec) { display:none; }
      .msgr-chat-window .msgr-quote { font-size:13px; }
    }
    .msgr-sheet-selected { display:flex; align-items:center; gap:9px; margin:8px 8px 0; }
    .msgr-sheet-selected img { border-radius:9px; object-fit:cover; }
    .msgr-sheet-selected span { min-width:0; }
    .msgr-sheet-selected small,.msgr-sheet-selected b { display:block; text-overflow:ellipsis; overflow:hidden; white-space:nowrap; }
    .msgr-sheet-selected small { color:#5b6478; }
    .msgr-attach-sheet header { touch-action:none; justify-content:space-between; padding-left:12px; }
    .msgr-attach-sheet header strong { font-size:17px; }
    .msgr-attach-sheet [data-close] { justify-content:center; font-size:24px; }
    .msgr-attach-tiles { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:4px; padding:8px 0; }
    .msgr-attach-sheet [data-pick] { display:flex; flex-direction:column; align-items:center; gap:5px; padding:9px 2px; min-width:0; text-align:center; }
    .msgr-attach-sheet [data-pick] i { width:42px; height:42px; border-radius:50%; display:grid; place-items:center; background:#e9e3fc; color:#61419b; }
    .msgr-attach-sheet [data-pick=camera] i { background:#e1f3eb; color:#287758; }
    .msgr-attach-sheet [data-pick=files] i { background:#e0edfc; color:#315d99; }
    .msgr-attach-sheet [data-pick] svg { width:23px; height:23px; color:inherit; }
    .msgr-attach-sheet [data-pick] small { font-size:11px; line-height:1.2; color:#5b6478; white-space:normal; }
    .msgr-attachment-draft img { width:36px; height:36px; border-radius:7px; object-fit:cover; flex:none; }
    /* Animate close without deferring native dialog.close(), keyboard focus,
       Android Back or the transient activation needed for a file picker. */
    @supports (transition-behavior:allow-discrete) {
      @media (prefers-reduced-motion:no-preference) {
        .msgr-modal-box.msgr-attach-sheet {
          opacity:0; transform:translateY(12px);
          transition:transform .15s ease-out,opacity .12s,display .15s allow-discrete,overlay .15s allow-discrete;
        }
        .msgr-modal-box.msgr-attach-sheet[open] { opacity:1; transform:none; animation:none; }
        @starting-style { .msgr-modal-box.msgr-attach-sheet[open] { opacity:0; transform:translateY(12px); } }
      }
    }
    @media (prefers-reduced-motion:reduce) {
      .msgr-action-dialog[open],.msgr-msg-row.msgr-live-arrival,.msgr-msg-row,.msgr-chat-window,.msgr-modal-mask,.msgr-stk-panel,.msgr-info-panel,.msgr-head-options { animation:none; transition:none; }
    }
  `;
  document.head.appendChild(style);
}

// uid — пользователь: фото и эмодзи статуса из профиля (_crm-profile.js); card — клик открывает карточку человека
function avatarHtml(label, id, size, uid, card) {
  if (uid && window.crmPhoto && (window.crmPhoto(uid) || window.crmStatus(uid) || card)) return window.crmAvatar(uid, size || 46, label, card);
  const g = gradientFor(id);
  const s = size ? ('width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.36) + 'px;') : '';
  return '<div class="msgr-avatar" style="background:linear-gradient(135deg,' + g[0] + ',' + g[1] + ');' + s + '">' + esc(initials(label)) + '</div>';
}

// аватар чата: у группы — своё фото (chat_conversations.avatar), у личного — фото собеседника из профиля
function convAvatar(c, size, card) {
  if (c.is_group && c.photo) return '<div class="msgr-avatar" style="width:' + size + 'px;height:' + size + 'px;background:#dfe3ec url(&quot;' + esc(c.photo) + '&quot;) center/cover;"></div>';
  return avatarHtml(c.title, c.id, size, c.is_group ? null : c.others[0] && c.others[0].user_id, card);
}

// The previous summary is local to this mounted block and token/role pair.
let msgrSummary;
async function messengerRequest(action, params, signal) {
  const token = authToken();
  const role = ctx.api.auth?.role;
  const summary = action === 'read' && Object.keys(params).length === 0;
  if (summary && (msgrSummary?.token !== token || msgrSummary?.role !== role)) msgrSummary = null;
  const previous = summary ? msgrSummary : null;
  if (summary) params = { summaryShape: 'preview-v1', summaryCursor: previous?.snapshot.summaryCursor || '' };
  const base = location.port ? location.protocol + '//' + location.hostname + ':8097' : '/rqsvc';
  const response = await fetch(base + '/messenger/' + action, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(params), signal: signal
  });
  if (!response.ok) { const error = new Error('Не удалось выполнить действие в мессенджере'); error.status = response.status; throw error; }
  const data = await response.json();
  if (!summary) return data;
  if (token !== authToken() || role !== ctx.api.auth?.role) throw new Error('Сеанс мессенджера изменился');
  if (data.unchanged === true) {
    if (!previous || previous.snapshot.summaryCursor !== data.summaryCursor) throw new Error('Не удалось обновить список диалогов');
    return previous.snapshot;
  }
  // Old servers return the full snapshot without a validator.
  msgrSummary = data.summaryCursor ? { token, role, snapshot: data } : null;
  return data;
}

async function loadMyConversations(initial) {
  const meId = state.currentUser.id;
  const snapshot = await (initial || messengerRequest('read', {}));
  if (state.loadedSummary === snapshot) return false;
  const { conversations, members: allMembers, messages: msgs } = snapshot;

  const lastReadByConv = new Map(conversations.map(function (c) {
    const mem = c.membership;
    return [mem.conversation_id, mem.last_read_at ? Date.parse(mem.last_read_at) : 0];
  }));
  const lastMsgByConv = {};
  const unreadByConv = new Map();
  for (const msg of msgs) {
    const cid = msg.conversation_id;
    if (!lastMsgByConv[cid]) lastMsgByConv[cid] = msg;
    if (msg.message !== '::deleted:' && msg.author_id !== meId && Date.parse(msg.created_at) > lastReadByConv.get(cid)) {
      unreadByConv.set(cid, (unreadByConv.get(cid) || 0) + 1);
    }
  }

  const membersByConv = new Map();
  for (const member of allMembers) {
    const cid = member.conversation_id;
    if (!membersByConv.has(cid)) membersByConv.set(cid, []);
    membersByConv.get(cid).push(member);
  }

  state.conversations = conversations.map(function (conv) {
    const mem = conv.membership;
    const cid = mem.conversation_id;
    const members = membersByConv.get(cid) || [];
    const others = members.filter(function (x) { return x.user_id !== meId; });
    let title;
    if (conv.is_group) {
      title = conv.name || 'Группа';
    } else {
      title = others.length ? userLabel(others[0].user) : 'Личный чат';
    }
    return {
      id: cid,
      title: title,
      is_group: conv.is_group,
      photo: conv.avatar ? conv.avatar.url : null,
      members: members,
      others: others,
      lastMessage: lastMsgByConv[cid],
      lastReadAt: mem.last_read_at,
      unread: unreadByConv.get(cid) || 0
    };
  }).sort(function (a, b) {
    const ta = a.lastMessage ? new Date(a.lastMessage.created_at).getTime() : 0;
    const tb = b.lastMessage ? new Date(b.lastMessage.created_at).getTime() : 0;
    return tb - ta;
  });
  if (state.thread?.current()) {
    syncCallHeader(state.thread, state.conversations.find(function (c) { return c.id === state.activeConvId; }));
  }
  state.loadedSummary = snapshot;
  return true;
}

function closeFolderMenu() {
  const m = document.getElementById('msgr-folder-menu');
  if (m) m.remove();
  document.removeEventListener('click', closeFolderMenuOutside, true);
}
function closeFolderMenuOutside(e) {
  const m = document.getElementById('msgr-folder-menu');
  if (m && !m.contains(e.target)) closeFolderMenu();
}

function openFolderMenu(root, anchorEl, convId) {
  closeFolderMenu();
  const menu = document.createElement('div');
  menu.className = 'msgr-folder-menu';
  menu.id = 'msgr-folder-menu';
  const inFolders = state.folders.filter(function (f) { return (f.convIds || []).indexOf(convId) !== -1; }).map(function (f) { return f.id; });
  menu.innerHTML = (state.folders.length ? state.folders.map(function (f) {
    const checked = inFolders.indexOf(f.id) !== -1;
    return '<div class="msgr-folder-menu-item" data-folder="' + f.id + '"><span>' + esc(f.name) + '</span><span>' + (checked ? '✓' : '') + '</span></div>';
  }).join('') + '<div class="msgr-folder-menu-sep"></div>' : '') +
    '<div class="msgr-folder-menu-item" id="msgr-new-folder-item"><span><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Новая папка…</span></div>';
  document.body.appendChild(menu);
  const rect = anchorEl.getBoundingClientRect();
  menu.style.top = (rect.bottom + 4) + 'px';
  menu.style.left = Math.min(rect.left, window.innerWidth - 220) + 'px';

  menu.querySelectorAll('[data-folder]').forEach(function (el) {
    el.addEventListener('click', async function (e) {
      e.stopPropagation();
      const folderId = Number(el.getAttribute('data-folder'));
      const folder = state.folders.find(function (f) { return f.id === folderId; });
      const already = (folder.convIds || []).indexOf(convId) !== -1;
      await messengerRequest('preferences', { operation: 'folder-set', folderId, conversationId: convId, add: !already });
      folder.convIds = already ? folder.convIds.filter(function (id) { return id !== convId; }) : folder.convIds.concat(convId);
      closeFolderMenu();
      renderFolders(root);
      renderConvList(root, currentSearchValue(root));
    });
  });
  menu.querySelector('#msgr-new-folder-item').addEventListener('click', function (e) {
    e.stopPropagation();
    closeFolderMenu();
    promptNewFolder(root, convId);
  });
  setTimeout(function () { document.addEventListener('click', closeFolderMenuOutside, true); }, 10);
}

function promptNewFolder(root, convIdToAdd) {
  const mask = document.createElement('div');
  mask.className = 'msgr-modal-mask';
  const box = document.createElement('div');
  box.className = 'msgr-modal-box';
  box.style.width = '320px';
  box.innerHTML =
    '<div class="msgr-modal-head"><span>Новая папка</span><span class="msgr-modal-close" id="msgr-nf-x">&times;</span></div>' +
    '<div class="msgr-modal-body"><input class="msgr-folder-name-input" id="msgr-nf-input" style="display:block" placeholder="Название папки" autofocus></div>' +
    '<div class="msgr-modal-foot"><button id="msgr-nf-create">Создать</button></div>';
  document.body.appendChild(mask);
  document.body.appendChild(box);
  setTimeout(function () { mask.classList.add('open'); box.classList.add('open'); }, 20);
  function close() {
    mask.classList.remove('open'); box.classList.remove('open');
    setTimeout(function () { mask.remove(); box.remove(); }, 200);
  }
  mask.addEventListener('click', close);
  box.querySelector('#msgr-nf-x').addEventListener('click', close);
  box.querySelector('#msgr-nf-create').addEventListener('click', async function () {
    const name = box.querySelector('#msgr-nf-input').value.trim();
    if (!name) return;
    const folder = await messengerRequest('preferences', { operation: 'folder-create', name, conversationId: convIdToAdd ?? null });
    state.folders.push(folder);
    close();
    renderFolders(root);
    renderConvList(root, currentSearchValue(root));
  });
}

function currentSearchValue(root) {
  const el = root.querySelector('#msgr-search-input');
  return el ? el.value : '';
}

function renderFolders(root) {
  const wrap = root.querySelector('#msgr-folders');
  const allActive = state.activeFolderId === null;
  let html = '<button type="button" class="msgr-folder-pill' + (allActive ? ' active' : '') + '" aria-pressed="' + allActive + '" data-folder="all">Все</button>';
  html += state.folders.map(function (f) {
    const active = state.activeFolderId === f.id;
    return '<button type="button" class="msgr-folder-pill' + (active ? ' active' : '') + '" aria-pressed="' + active + '" data-folder="' + Number(f.id) + '">' + esc(f.name) + '</button>';
  }).join('');
  wrap.innerHTML = html;
  wrap.querySelectorAll('.msgr-folder-pill').forEach(function (el) {
    el.addEventListener('click', function () {
      const v = el.getAttribute('data-folder');
      state.activeFolderId = v === 'all' ? null : Number(v);
      renderFolders(root);
      wrap.querySelector('[aria-pressed=true]')?.focus();
      renderConvList(root, currentSearchValue(root));
    });
  });
}

function renderConvList(root, filterText) {
  const listEl = root.querySelector('#msgr-conv-list');
  let items = state.conversations;
  if (state.activeFolderId !== null) {
    const folder = state.folders.find(function (f) { return f.id === state.activeFolderId; });
    const ids = folder ? (folder.convIds || []) : [];
    items = items.filter(function (c) { return ids.indexOf(c.id) !== -1; });
  }
  if (filterText) {
    items = items.filter(function (c) { return c.title.toLowerCase().indexOf(filterText.toLowerCase()) !== -1; });
  }
  if (!items.length) {
    const html = '<div class="msgr-empty">' + (state.conversations.length ? 'Нет чатов в этой папке' : 'Нет бесед. Нажмите «+», чтобы начать переписку.') + '</div>';
    if (listEl.__msgrRendered !== html) { listEl.innerHTML = html; listEl.__msgrRendered = html; listEl.__msgrNodes?.clear(); }
    return;
  }
  function rowHtml(c) {
    const preview = c.lastMessage
      ? ((c.lastMessage.author_id === state.currentUser.id ? 'Вы: ' : '') + esc(msgPreview(c.lastMessage.message).slice(0, 42)))
      : 'Нет сообщений';
    const time = c.lastMessage ? fmtTime(c.lastMessage.created_at) : '';
    return '<div class="msgr-conv-item" role="group" tabindex="0" aria-label="' + esc(c.title) + '" data-id="' + c.id + '">' +
      convAvatar(c, 46) +
      '<div class="msgr-conv-meta">' +
        '<div class="msgr-conv-top"><span class="msgr-conv-name">' + esc(c.title) + statusText(c) + '</span><span class="msgr-conv-time">' + time + '</span></div>' +
        '<div class="msgr-conv-bottom"><span class="msgr-conv-preview">' + preview + '</span>' +
          (c.unread ? '<span class="msgr-badge">' + c.unread + '</span>' : '') +
        '</div>' +
      '</div>' +
      '<button type="button" class="msgr-kebab" data-kebab="' + c.id + '" aria-label="Папки беседы">&#8942;</button>' +
    '</div>';
  }
  if (listEl.__msgrRendered !== null) {
    listEl.replaceChildren();
    listEl.__msgrRendered = null;
  }
  const known = listEl.__msgrNodes || (listEl.__msgrNodes = new Map());
  const ids = new Set(items.map(function (c) { return c.id; }));
  for (const [id, row] of known) {
    if (!ids.has(id)) { row.node.remove(); known.delete(id); }
  }
  let before = null;
  for (let i = items.length - 1; i >= 0; i--) {
    const conv = items[i], html = rowHtml(conv);
    let entry = known.get(conv.id);
    let focusItem = false, focusFolder = false;
    if (!entry || entry.html !== html) {
      focusItem = entry?.node === document.activeElement;
      focusFolder = entry?.node.querySelector('.msgr-kebab') === document.activeElement;
      const box = document.createElement('div');
      box.innerHTML = html;
      entry?.node.remove();
      entry = { node: box.firstElementChild, html: html };
      known.set(conv.id, entry);
    }
    if (entry.node.parentNode !== listEl || entry.node.nextSibling !== before) listEl.insertBefore(entry.node, before);
    if (focusItem) entry.node.focus({ preventScroll: true });
    if (focusFolder) entry.node.querySelector('.msgr-kebab')?.focus({ preventScroll: true });
    before = entry.node;
  }
  if (!listEl.__msgrBound) {
    listEl.__msgrBound = true;
    listEl.addEventListener('click', function (e) {
      const folder = e.target.closest('.msgr-kebab');
      if (folder) { e.stopPropagation(); openFolderMenu(root, folder, Number(folder.getAttribute('data-kebab'))); return; }
      const row = e.target.closest('.msgr-conv-item');
      if (row) openChatWindow(root, Number(row.getAttribute('data-id')));
    });
    listEl.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.msgr-conv-item')) {
        e.preventDefault();
        openChatWindow(root, Number(e.target.getAttribute('data-id')));
      }
    });
  }
}

async function markRead(conv, lastMessage, receivedBefore, current) {
  const credential = authToken();
  try {
    if (!current()) return;
    // Метка начала загрузки учитывает сообщения БД с точностью выше миллисекунд.
    const readAt = lastMessage && new Date(Math.max(receivedBefore, Date.parse(lastMessage.created_at) || 0)).toISOString();
    if (readAt && Date.parse(readAt) > (Date.parse(conv.lastReadAt) || 0)) {
      await messengerRequest('mark-read', { conversationId: conv.id, readAt });
      if (!current()) return;
      conv.lastReadAt = readAt;
    }
    conv.unread = 0;
    window.crmRefreshMenuBadges?.();

    const filter = encodeURIComponent(JSON.stringify({
      channelName: 'messenger',
      status: 'unread',
      'options.url': '/admin/msgspage01?openConv=' + conv.id,
      receiveTimestamp: { $lte: receivedBefore }
    }));
    const response = await fetch('/api/notificationInAppMessages:updateMyOwn?filter=' + filter, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + credential, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'read' })
    });
    if (response.ok && current()) window.crmDismissReadChatPopups?.(conv.id, receivedBefore);
  } catch (e) {}
}

function closeChatWindow(immediate) {
  if (state.msgTimer) { clearInterval(state.msgTimer); state.msgTimer = null; }
  const previous = state.thread;
  state.thread = null;
  if (previous) {
    previous.stop?.();
    if (state.player && previous.win.contains(state.player.el)) {
      state.player.a.pause(); state.player = null;
    }
  }
  const previousId = state.activeConvId;
  state.activeConvId = null;
  const mask = document.getElementById('msgr-chat-mask');
  const win = document.getElementById('msgr-chat-window');
  if (!mask || !win) return;
  if (immediate === true) { mask.remove(); win.remove(); return; }
  mask.classList.remove('open');
  win.classList.remove('open');
  const restoreFocus = win.contains(document.activeElement);
  setTimeout(function () {
    if (mask.parentNode) mask.remove();
    if (win.parentNode) win.remove();
    if (restoreFocus && state.activeConvId === null && document.activeElement === document.body && previousId != null)
      state.rootEl?.querySelector('.msgr-conv-item[data-id="' + previousId + '"]')?.focus({ preventScroll: true });
  }, 220);
}

async function openChatWindow(rootPage, convId) {
  const conv = state.conversations.find(function (c) { return c.id === convId; });
  if (!conv || state.activeConvId === convId) return;
  if (state.activeConvId !== null) closeChatWindow(true);
  state.activeConvId = convId;
  const mask = document.createElement('div');
  mask.className = 'msgr-modal-mask';
  mask.id = 'msgr-chat-mask';
  const win = document.createElement('div');
  win.className = 'msgr-chat-window';
  win.id = 'msgr-chat-window';
  win.innerHTML =
    '<div class="msgr-chat-main">' +
      '<div class="msgr-chat-head" id="msgr-chat-head">' +
        '<button type="button" class="msgr-chat-person" aria-label="Информация о чате">' +
          convAvatar(conv, 40) +
          '<span class="msgr-chat-head-info"><span class="msgr-chat-title">' + esc(conv.title) + statusText(conv) + '</span>' +
          '<span class="msgr-chat-sub" id="msgr-chat-sub">' + (conv.is_group ? participantCount(conv.members.length) : 'Личная переписка') + '</span></span></button>' +
        crmCallButtons(conv.others.map(function (m) { return m.user_id; }), conv.is_group ? conv.title : '', conv.others.reduce(function (o, m) { o[m.user_id] = userLabel(m.user); return o; }, {}), conv.id) +
        '<button type="button" id="msgr-chat-options" aria-label="Действия чата" aria-expanded="false">⋮</button>' +
        '<div class="msgr-head-options" hidden><button type="button" data-chat-search>Поиск в переписке</button>' +
          '<button type="button" data-chat-info="media">Медиа и файлы</button><button type="button" data-chat-info="members">Участники</button></div>' +
        '<button type="button" class="msgr-chat-close" id="msgr-chat-close" aria-label="Закрыть переписку"><span class="msgr-close-text">&times;</span>' +
          '<svg class="msgr-back-icon" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5m7-7-7 7 7 7"/></svg></button>' +
      '</div>' +
      '<div class="msgr-rejoin-strip" hidden><span>Групповой звонок идёт</span><button type="button" data-call-rejoin>Вернуться в звонок</button><button type="button" data-call-rejoin-video hidden>С видео</button></div>' +
      '<div class="msgr-search-thread" hidden><input type="search" aria-label="Поиск по загруженным сообщениям" placeholder="Поиск по загруженным">' +
        '<button type="button" data-search-prev aria-label="Предыдущий результат" disabled>‹</button>' +
        '<button type="button" data-search-next aria-label="Следующий результат" disabled>›</button>' +
        '<button type="button" data-search-close aria-label="Закрыть поиск">×</button><output role="status"></output></div>' +
      '<div class="msgr-thread" id="msgr-thread">' + msgrLoading('Загрузка переписки') + '</div>' +
      '<div class="msgr-reply-draft" hidden><span class="msgr-quote"></span><button type="button" class="msgr-more" aria-label="Отменить ответ">×</button></div>' +
      '<div class="msgr-attachment-draft" hidden><span role="status"></span><button type="button" data-clear-file aria-label="Убрать вложение">×</button></div>' +
      '<div class="msgr-composer">' +
        '<input type="file" id="msgr-file-input" hidden><input type="file" id="msgr-photo-input" accept="image/*" hidden><input type="file" id="msgr-camera-input" accept="image/*" capture="environment" hidden>' +
        '<button class="msgr-attach-btn" id="msgr-attach-btn" aria-haspopup="dialog" aria-expanded="false" title="Прикрепить файл"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.44 11.05l-9.19 9.19a5 5 0 01-7.07-7.07l9.19-9.19a3.5 3.5 0 014.95 4.95l-9.19 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg></button>' +
        '<textarea id="msgr-input" aria-label="Сообщение" placeholder="Написать сообщение…" rows="1"></textarea>' +
        '<div class="msgr-tools">' +
        '<button class="msgr-stk-btn" id="msgr-stk-btn" title="Стикеры"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h9.5L21 14.5V5a2 2 0 0 0-2-2z" fill="none"/><path d="M15 21v-4a2 2 0 0 1 2-2h4"/><path d="M8 13s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/></svg></button>' +
        '<button class="msgr-rec-btn" id="msgr-rec-btn"></button>' +
        '<button class="msgr-send-btn" id="msgr-send-btn" title="Отправить"><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 21.5L23 12 2.5 2.5 2.5 10 17 12 2.5 14z"/></svg></button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<div class="msgr-info-panel" id="msgr-info-panel"></div>';

  document.body.appendChild(mask);
  document.body.appendChild(win);
  const lease = installMsgrThread(rootPage, win, convId);
  bindChatCall(lease, conv);
  setTimeout(function () { mask.classList.add('open'); win.classList.add('open'); }, 20);

  mask.addEventListener('click', closeChatWindow);
  win.querySelector('#msgr-chat-close').addEventListener('click', function (e) { e.stopPropagation(); closeChatWindow(); });
  win.querySelector('#msgr-chat-head').addEventListener('click', function (e) {
    if (!e.target.closest('[data-call-go],#msgr-chat-options,#msgr-chat-close,.msgr-head-options')) toggleInfoPanel(win, convId);
  });
  bindChatHeader(lease, convId);
  win.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !document.querySelector('dialog.msgr-action-dialog[open], dialog.msgr-image-view[open]')) {
      if (lease.closePanel?.()) return;
      if (win.__replyTo) setReply(win, null);
      else closeChatWindow();
    }
  });

  const textarea = win.querySelector('#msgr-input');
  win.querySelector('.msgr-reply-draft button').onclick = function () { setReply(win, null); };
  const sendBtn = win.querySelector('#msgr-send-btn');
  if (!canCompose(lease)) {
    win.querySelectorAll('.msgr-composer button, .msgr-composer textarea').forEach(function (el) { el.disabled = true; });
    textarea.placeholder = 'Только чтение';
  }
  sendBtn.addEventListener('click', function () { sendMessage(rootPage, win, convId); });
  const touch = window.matchMedia('(pointer: coarse)').matches;
  textarea.addEventListener('keydown', function (e) {
    // на телефоне Enter — новая строка (как в мессенджерах), отправка — кнопкой
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !touch) { e.preventDefault(); sendMessage(rootPage, win, convId); }
  });
  // нажатие «Отправить» не забирает фокус у поля — клавиатура телефона не прячется после каждого сообщения
  sendBtn.addEventListener('pointerdown', function (e) { e.preventDefault(); });
  bindComposer(lease, textarea);
  // на телефоне не открываем клавиатуру сама по себе — она закрывала бы переписку
  if (!touch) textarea.focus();

  win.querySelector('#msgr-stk-btn').addEventListener('click', function (e) { e.stopPropagation(); toggleStickers(rootPage, win, convId); });
  if (canCompose(lease)) attachRecorder(rootPage, win, convId, lease);
  else win.querySelector('#msgr-rec-btn').remove();

  bindAttachmentSheet(lease);
  win.querySelector('[data-clear-file]').addEventListener('click', function () {
    if (!lease.sending) setPendingFile(lease, null);
  });

  await loadAndRenderMessages(win, convId, 'initial');
  if (lease.current()) renderConvList(rootPage, currentSearchValue(rootPage));
}

const MSGR_THREAD_PAGE = 48;
const MSGR_THREAD_MAX = 500;
const MSGR_DELETED = '::deleted:';
const MSGR_REACTION_LABELS = new Map([
  ['👍','Нравится'], ['❤️','Сердце'], ['😂','Смешно'], ['😮','Удивление'], ['😢','Грусть'], ['🔥','Огонь']
]);
const msgrThreadCache = new Map();
function bindChatHeader(lease, convId) {
  const { win } = lease;
  const more = win.querySelector('#msgr-chat-options'), options = win.querySelector('.msgr-head-options');
  const search = win.querySelector('.msgr-search-thread'), input = search.querySelector('input'), output = search.querySelector('output');
  const prev = search.querySelector('[data-search-prev]'), next = search.querySelector('[data-search-next]');
  let timer = 0, hits = [], pos = -1;
  function showMenu(open) { options.hidden = !open; more.setAttribute('aria-expanded', String(open)); }
  function outside(e) { if (!options.hidden && !options.contains(e.target) && !more.contains(e.target)) showMenu(false); }
  document.addEventListener('pointerdown', outside, true);
  more.onclick = function () { if (!lease.blocked) showMenu(options.hidden); };
  options.onclick = function (e) {
    const info = e.target.closest('[data-chat-info]');
    if (!info && !e.target.closest('[data-chat-search]')) return;
    showMenu(false);
    if (!lease.current() || lease.blocked) return;
    if (info) {
      win.classList.add('with-info');
      renderInfoPanel(win, convId, info.dataset.chatInfo);
    } else {
      lease.closeStickers?.();
      search.hidden = false;
      input.focus();
    }
  };
  function closeSearch() {
    if (search.hidden) return false;
    clearTimeout(timer);
    lease.nodes.get(hits[pos])?.node.classList.remove('msgr-message-highlight');
    hits = []; pos = -1;
    search.hidden = true;
    input.blur(); input.value = '';
    output.textContent = ''; prev.disabled = next.disabled = true;
    return true;
  }
  function displayHit(index, jump) {
    const n = hits.length;
    lease.nodes.get(hits[pos])?.node.classList.remove('msgr-message-highlight');
    pos = n ? (index + n) % n : -1;
    const node = lease.nodes.get(hits[pos])?.node;
    if (node) {
      node.classList.add('msgr-message-highlight');
      if (jump) node.scrollIntoView({ block:'center' });
    }
    output.textContent = n ? (pos + 1) + ' из ' + n + ' · загруженные сообщения' :
      input.value.trim() ? 'В загруженных сообщениях ничего не найдено' : '';
    prev.disabled = next.disabled = n < 2;
  }
  function find(jump) {
    if (search.hidden || !lease.current() || lease.blocked) return;
    const term = input.value.trim().toLowerCase();
    const previous = hits[pos];
    lease.nodes.get(previous)?.node.classList.remove('msgr-message-highlight');
    hits = term ? Array.from(lease.byId.entries()).filter(function ([id, message]) {
      return (msgPreview(message.message) + ' ' + (message.attachment ? attachmentName(message.attachment) : '')).toLowerCase().includes(term);
    }).map(function ([id]) { return id; }) : [];
    pos = -1;
    displayHit(jump ? hits.length - 1 : Math.max(0, hits.indexOf(previous)), jump);
  }
  input.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { find(true); }, 140); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); displayHit(pos + (e.shiftKey ? -1 : 1), true); }
  });
  prev.onclick = function () { displayHit(pos - 1, true); };
  next.onclick = function () { displayHit(pos + 1, true); };
  search.querySelector('[data-search-close]').onclick = closeSearch;
  lease.refreshSearch = function () { if (!search.hidden && input.value.trim()) find(false); };
  lease.closeSearch = closeSearch;
  lease.closePanel = function () {
    if (!options.hidden) { showMenu(false); return true; }
    if (lease.closeStickers?.()) return true;
    if (win.classList.contains('with-info')) { win.classList.remove('with-info'); return true; }
    return closeSearch();
  };
  function androidBack() {
    if (!lease.current()) return false;
    const dialog = Array.from(win.querySelectorAll('dialog[open]')).pop();
    if (dialog) {
      if (dialog.dispatchEvent(new Event('cancel', { cancelable:true }))) dialog.close();
      return true;
    }
    if (lease.closePanel()) return true;
    closeChatWindow(); return true;
  }
  window.__knMessengerBack = androidBack;
  lease.cleanup.push(function () {
    clearTimeout(timer);
    document.removeEventListener('pointerdown', outside, true);
    if (window.__knMessengerBack === androidBack) delete window.__knMessengerBack;
  });
}

function bindComposer(lease, textarea) {
  const thread = lease.thread, vv = window.visualViewport;
  const nativeSizing = window.CSS?.supports?.('field-sizing', 'content');
  let resize = 0, grow = 0, scrollTick = 0, pinned = true;
  let previousHeight = vv?.height, previousTop = vv?.offsetTop;
  const updatePinned = function () {
    scrollTick = 0;
    if (resize || !lease.current()) return;
    pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 48;
  };
  const settleViewport = function () {
    if (previousHeight === vv.height && previousTop === vv.offsetTop) return;
    previousHeight = vv.height;
    previousTop = vv.offsetTop;
    clearTimeout(resize);
    clearTimeout(scrollTick); scrollTick = 0;
    // Let the scrolling viewport and native keyboard finish resizing. While
    // reading older messages, leave the browser's scroll anchor intact.
    resize = setTimeout(function () {
      resize = 0;
      if (lease.current() && pinned) thread.scrollTop = Number.MAX_SAFE_INTEGER;
    }, 85);
  };
  const onInput = function () {
    textarea.closest('.msgr-composer').classList.toggle('has-draft', !!textarea.value.trim());
    if (nativeSizing || grow) return;
    grow = setTimeout(function () {
      grow = 0;
      if (!lease.current()) return;
      textarea.style.height = '';
      textarea.style.height = (textarea.scrollHeight + 2) + 'px';
    }, 16);
  };
  textarea.addEventListener('input', onInput);
  textarea.addEventListener('focus', function () { lease.closeStickers?.(); clearTimeout(scrollTick); updatePinned(); });
  thread.addEventListener('scroll', function () {
    if (!resize && !scrollTick) scrollTick = setTimeout(updatePinned, 32);
  }, { passive:true });
  vv?.addEventListener('resize', settleViewport);
  lease.cleanup.push(function () {
    clearTimeout(resize); clearTimeout(grow); clearTimeout(scrollTick);
    vv?.removeEventListener('resize', settleViewport);
  });
}

let msgrThreadScope = null;
function msgrScope() { return JSON.stringify([authToken(), ctx.api.auth?.role || '', state.currentUser?.id]); }
function resetMsgrThreadScope() {
  const key = msgrScope();
  if (key !== msgrThreadScope) { msgrThreadCache.clear(); msgrThreadScope = key; }
  return key;
}
// The call engine also serves profile cards. Only a conversation header needs
// this preflight: /messenger/read validates the session and current membership.
function callRoster(conv) {
  const names = {};
  for (const m of conv.others) {
    if (Number.isSafeInteger(m.user_id) && m.user_id > 0) names[m.user_id] = userLabel(m.user);
  }
  return { ids:Object.keys(names).map(Number), names:names, title:conv.is_group ? conv.title : '' };
}

function syncCallHeader(lease, conv) {
  const head = lease.win.querySelector('#msgr-chat-head');
  const buttons = head.querySelectorAll('[data-call-go]');
  const roster = conv && !lease.blocked ? callRoster(conv) : null;
  buttons.forEach(function (b) {
    const disabled = !roster?.ids.length || roster.ids.length > 14 || !!lease.checkingCall;
    if (roster?.ids.length > 14) b.title = 'Групповой звонок поддерживает до 15 участников';
    else if (b.title === 'Групповой звонок поддерживает до 15 участников') b.title = b.hasAttribute('data-call-video') ? 'Видеозвонок' : 'Позвонить';
    if (b.disabled !== disabled) b.disabled = disabled;
  });
  if (!roster) { lease.roster = null; return; }
  if (JSON.stringify(roster) === JSON.stringify(lease.roster)) return;
  lease.roster = roster;
  head.querySelector('.msgr-chat-title').innerHTML = esc(conv.title) + statusText(conv);
  head.querySelector('#msgr-chat-sub').textContent = conv.is_group ? participantCount(conv.members.length) : '';
  buttons.forEach(function (b) {
    b.dataset.callIds = roster.ids.join(',');
    b.dataset.callNames = JSON.stringify(roster.names);
    b.dataset.callTitle = roster.title;
  });
}

function bindChatCall(lease, conv) {
  const head = lease.win.querySelector('#msgr-chat-head');
  syncCallHeader(lease, conv);
  const strip = lease.win.querySelector('.msgr-rejoin-strip');
  let activeRoom = null, seq = 0, lookup = null;
  const canResume = () => lease.current() && !lease.blocked && lease.roster?.ids.length && lease.roster.ids.length <= 14 && conv.is_group && typeof window.crmRejoinGroupCall === 'function';
  function paintRoom(room) {
    activeRoom = room && typeof room.call === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(room.call) ? room : null;
    strip.hidden = !activeRoom;
    strip.querySelector('[data-call-rejoin-video]').hidden = !activeRoom?.video;
    head.querySelectorAll('[data-call-go]').forEach(b => { b.hidden = !!activeRoom; });
  }
  async function queryRoom() {
    const n = ++seq;
    lookup?.abort(); lookup = null;
    if (!canResume() || document.hidden) { paintRoom(null); return; }
    const token = authToken();
    const ctrl = window.AbortController ? new window.AbortController() : null;
    lookup = ctrl;
    const timeout = setTimeout(() => ctrl?.abort(), 4000);
    try {
      const base = location.port ? location.protocol + '//' + location.hostname + ':8096' : '/mailsvc';
      const r = await fetch(base + '/rtc/group/status', { method:'POST', headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},
        body: JSON.stringify({conversationId:conv.id}), signal:ctrl?.signal });
      const data = r.ok ? await r.json() : null;
      if (n === seq && token === authToken() && canResume()) paintRoom(data?.active);
    } catch (e) { if (n === seq) paintRoom(null); }
    finally { clearTimeout(timeout); }
  }
  const onRoomChange = () => { if (!document.hidden) queryRoom(); };
  window.addEventListener('crm-group-call-change', onRoomChange);
  window.addEventListener('focus', onRoomChange);
  document.addEventListener('visibilitychange', onRoomChange);
  if (canResume()) queryRoom();
  lease.cleanup.push(() => {
    ++seq; lookup?.abort();
    window.removeEventListener('crm-group-call-change', onRoomChange);
    window.removeEventListener('focus', onRoomChange);
    document.removeEventListener('visibilitychange', onRoomChange);
  });
  // Capture before the shared document handler, without touching other entry points.
  async function check(e) {
    const button = e.target.closest?.('[data-call-go],[data-call-rejoin],[data-call-rejoin-video]');
    if (!button || (!head.contains(button) && !strip.contains(button))) return;
    const resume = strip.contains(button), room = activeRoom;
    if (resume && (!room || !canResume())) return;
    e.preventDefault(); e.stopPropagation();
    if (lease.checkingCall || !lease.current() || lease.blocked || !lease.roster || button.disabled) return;
    const shown = lease.roster;
    lease.checkingCall = true;
    const buttons = lease.win.querySelectorAll('[data-call-go],[data-call-rejoin],[data-call-rejoin-video]');
    buttons.forEach(function (b) { b.disabled = true; });
    const ctrl = window.AbortController ? new window.AbortController() : null;
    const timer = setTimeout(function () { ctrl?.abort(); }, 8000);
    try {
      const fresh = await messengerRequest('read', { conversationId:conv.id, limit:1 }, ctrl?.signal);
      if (!lease.current() || lease.blocked || !lease.roster || document.hidden) return;
      const group = fresh.conversations.find(function (c) { return c.id === conv.id; });
      const me = state.currentUser.id;
      const members = fresh.members.filter(function (m) { return m.conversation_id === conv.id; });
      if (group?.membership?.user_id !== me || !members.some(function (m) { return m.user_id === me; })) throw Error('membership');
      const others = members.filter(function (m) { return m.user_id !== me; });
      const title = group.is_group ? group.name || 'Группа' : userLabel(others[0]?.user);
      const current = { title, is_group:group.is_group, members, others };
      const roster = callRoster(current);
      if (!roster.ids.length || roster.ids.length > 14 || shown.ids.join(',') !== roster.ids.join(',') ||
          lease.roster.ids.join(',') !== roster.ids.join(',') || roster.title !== shown.title) {
        syncCallHeader(lease, current);
        toastRec(lease.win, 'Состав или название чата изменились. Проверьте участников.');
        await refreshLoop(root).catch(function () {});
        return;
      }
      const options = { video:button.hasAttribute('data-call-video') || button.hasAttribute('data-call-rejoin-video'),
        title:roster.title, names:roster.names, conv:conv.id, freshChat:true, isGroup:!!group.is_group,
        isCurrent:() => lease.current() && !lease.blocked };
      if (resume) {
        if (group.is_group && activeRoom?.call === room.call) {
          options.call = room.call;
          await window.crmRejoinGroupCall(roster.ids, options);
          if (lease.current()) await queryRoom();
        }
      } else {
        await window.crmCall(roster.ids, options);
      }
    } catch (error) {
      if (!lease.current() || lease.blocked) return;
      toastRec(lease.win, 'Не удалось проверить участников. Повторите звонок.');
      if ([401,403,404].includes(error.status)) loadAndRenderMessages(lease.win, conv.id, 'retry');
    } finally {
      clearTimeout(timer);
      lease.checkingCall = false;
      buttons.forEach(function (b) { b.disabled = lease.blocked || !lease.roster?.ids.length || lease.roster.ids.length > 14; });
    }
  }
  window.addEventListener('click', check, true);
  lease.cleanup.push(function () { window.removeEventListener('click', check, true); });
}

function installMsgrThread(rootPage, win, convId) {
  const scope = resetMsgrThreadScope(), path = location.pathname;
  const thread = win.querySelector('#msgr-thread');
  const more = document.createElement('button');
  more.type = 'button'; more.className = 'msgr-history-more'; more.textContent = 'Показать более ранние сообщения';
  const notice = document.createElement('div');
  notice.className = 'msgr-empty'; notice.setAttribute('role', 'status');
  const lease = { win: win, scope: scope, limit: MSGR_THREAD_PAGE, cleanup: [], nodes: new Map(),
    byId: new Map(), time: 0, reactionCursor: '', reactions: new Map(), reactionBusy: new Set(),
    ownTombstones: new Set(), removedFromMedia: new Set(), actionRevision: 0, emoji: [],
    canDeleteOwn: state.canDeleteOwn === true, current: function () {
      return state.thread === lease && state.activeConvId === convId && win.isConnected && rootPage.isConnected &&
        location.pathname === path && nbSessionAlive() && resetMsgrThreadScope() === scope;
    } };
  state.thread = lease;
  function tick() {
    if (!lease.current()) { if (state.thread === lease) closeChatWindow(true); return; }
    if (!document.hidden && !lease.blocked) loadAndRenderMessages(win, convId, true);
  }
  const timer = setInterval(tick, 3000);
  lease.stop = function () {
    clearInterval(timer);
    lease.controller?.abort();
    lease.closeStickers?.();
    document.removeEventListener('visibilitychange', tick);
    window.removeEventListener('popstate', tick);
    window.removeEventListener('storage', tick);
    lease.cleanup.splice(0).forEach(function (fn) { fn(); });
    lease.nodes.clear(); lease.byId.clear();
  };
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('popstate', tick);
  window.addEventListener('storage', tick);
  more.onclick = function () {
    lease.limit = Math.min(MSGR_THREAD_MAX, lease.limit + MSGR_THREAD_PAGE);
    more.disabled = true;
    loadAndRenderMessages(win, convId, 'older');
  };
  notice.onclick = function (e) {
    if (e.target.closest('button')) loadAndRenderMessages(win, convId, 'retry');
  };
  thread.addEventListener('click', function (e) {
    const row = e.target.closest('[data-message]');
    if (!row) return;
    if (e.target.closest('[data-actions]')) {
      const item = lease.byId.get(row.getAttribute('data-message'));
      if (item) openMessageActions(win, item);
    }
    const reaction = e.target.closest('button[data-reaction-quick]');
    if (reaction) {
      const id = row.dataset.message;
      setMessageReaction(lease, id, reaction.dataset.reactionQuick).catch(function () {
        if (lease.current()) toastRec(win, 'Не удалось сохранить реакцию. Повторите.');
      });
      return;
    }
    const quote = e.target.closest('[data-quote]');
    if (!quote) return;
    const id = quote.getAttribute('data-quote');
    function jump() {
      const original = lease.nodes.get(id)?.node;
      if (!lease.current() || !original) return;
      original.scrollIntoView({ block: 'center' });
      if (!window.matchMedia('(pointer:coarse)').matches) original.querySelector('[data-actions]')?.focus({ preventScroll: true });
      original.classList.add('msgr-message-highlight');
      setTimeout(function () { original.classList.remove('msgr-message-highlight'); }, 1400);
    }
    if (!lease.nodes.has(id) && lease.limit < MSGR_THREAD_MAX) {
      lease.limit = MSGR_THREAD_MAX;
      loadAndRenderMessages(win, convId, 'older').then(jump);
    } else jump();
  });
  lease.thread = thread; lease.more = more; lease.notice = notice;
  bindMessageHold(lease);
  return lease;
}
function loadAndRenderMessages(win, convId, mode) {
  const lease = state.thread;
  if (!lease || lease.win !== win || !lease.current() || document.hidden) return Promise.resolve();
  if (lease.request) {
    if (mode === true) return lease.request;
    if (mode === 'older' || !lease.queued) lease.queued = mode || 'manual';
    if (!lease.trailing) lease.trailing = lease.request.then(function () {
      const next = lease.queued;
      lease.trailing = lease.queued = null;
      if (lease.current()) return loadAndRenderMessages(win, convId, next);
    });
    return lease.trailing;
  }
  const limit = lease.limit, receivedBefore = Date.now(), actionRevision = lease.actionRevision;
  const controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
  lease.controller = controller;
  const task = (async function () {
    try {
      // Keep at most four small exact snapshots within this mounted authenticated page;
      // returning to a thread always reauthorizes before rendering any content.
      const saved = limit === MSGR_THREAD_PAGE ? msgrThreadCache.get(convId) : null;
      const previous = lease.snapshotLimit === limit ? lease.snapshot : saved;
      const tracked = win.classList.contains('with-info') && win.querySelector('#msgr-media-list')
        ? (lease.trackedMediaIds || []).filter(function (id) { return !lease.byId.has(String(id)) && !lease.removedFromMedia.has(String(id)); }) : [];
      const reply = await messengerRequest('read', { conversationId: convId, limit: limit,
        threadCursor: previous?.threadCursor || '', reactionCursor: lease.reactionCursor,
        ...(tracked.length ? { trackedMessageIds:tracked } : {}) }, controller?.signal);
      if (!lease.current() || document.hidden) return;
      let snapshot = reply;
      if (snapshot.unchanged === true) {
        if (!previous || previous.threadCursor !== snapshot.threadCursor) throw Error('Не удалось подтвердить переписку');
        snapshot = previous;
      }
      if (!Array.isArray(snapshot.messages) || !Array.isArray(snapshot.members)) throw Error('Не удалось прочитать переписку');
      // Keep stock cached thread shape separate from reactions. An older response
      // arriving after our write must not redraw private deleted content or roll back a chip.
      if (snapshot === reply && ('reactions' in reply || 'reactionCursor' in reply || 'reactionCapability' in reply)) {
        const { reactions: _a, reactionCursor: _b, reactionCapability: _c, ...thread } = reply;
        snapshot = thread;
      }
      if (lease.ownTombstones.size) {
        let needsProjection = false;
        for (const message of snapshot.messages) {
          if (!lease.ownTombstones.has(String(message.id))) continue;
          if (reply.unchanged !== true && message.message === MSGR_DELETED) lease.ownTombstones.delete(String(message.id));
          else if (message.message !== MSGR_DELETED) needsProjection = true;
        }
        if (needsProjection) snapshot = { ...snapshot, messages: snapshot.messages.map(function (m) {
          return lease.ownTombstones.has(String(m.id)) ? { ...m, message: MSGR_DELETED, attachment: null, attachment_id: null } : m;
        }) };
      }
      const reactionChanges = actionRevision === lease.actionRevision ? acceptMessageReactions(lease, reply) : null;
      lease.snapshot = snapshot; lease.snapshotLimit = limit;
      if (limit === MSGR_THREAD_PAGE && snapshot.threadCursor) {
        msgrThreadCache.delete(convId);
        msgrThreadCache.set(convId, snapshot);
        if (msgrThreadCache.size > 4) msgrThreadCache.delete(msgrThreadCache.keys().next().value);
      }
      lease.notice.remove();
      const lastMessage = snapshot.messages[0];
      const firstPaint = !lease.painted;
      if (firstPaint || snapshot !== lease.painted || limit !== lease.paintedLimit) {
        paintThreadSnapshot(lease, convId, snapshot, limit, mode);
        lease.painted = snapshot; lease.paintedLimit = limit;
      }
      repaintReactions(lease, reactionChanges);
      if (tracked.length && Array.isArray(reply.deletedMessageIds)) {
        reply.deletedMessageIds.forEach(function (id) { if (tracked.includes(id)) lease.removedFromMedia.add(String(id)); });
        closeDeletedMedia(lease, lease.byId);
      }
      const conv = state.conversations.find(function (c) { return c.id === convId; });
      const hasNewUnread = snapshot.messages.some(function (m) {
        return m.message !== MSGR_DELETED && m.author_id !== state.currentUser.id && Date.parse(m.created_at) > (Date.parse(conv?.lastReadAt) || 0);
      });
      if (conv && lease.current() && !document.hidden && (firstPaint || (hasNewUnread && mode !== 'older')))
        await markRead(conv, lastMessage, receivedBefore, lease.current);
    } catch (e) {
      if (!lease.current()) return;
      if (e.status === 401 || e.status === 403 || e.status === 404) {
        msgrThreadCache.delete(convId);
        lease.blocked = true;
        syncCallHeader(lease, null);
        lease.cancelRecording?.();
        lease.closeStickers?.();
        setPendingFile(lease, null);
        lease.closeSearch?.();
        lease.win.querySelectorAll('dialog[open]').forEach(function (dialog) { dialog.close(); });
        setReply(lease.win, null);
        if (state.player && lease.win.contains(state.player.el)) {
          state.player.a.pause(); state.player = null;
        }
        lease.win.querySelectorAll('.msgr-composer button, .msgr-composer textarea').forEach(function (el) { el.disabled = true; });
        lease.snapshot = lease.painted = null;
        lease.nodes.clear(); lease.byId.clear(); lease.reactions.clear(); lease.ownTombstones.clear();
        lease.win.querySelector('#msgr-info-panel').replaceChildren();
        lease.thread.replaceChildren();
        lease.notice.textContent = 'Переписка недоступна.';
      } else {
        lease.notice.innerHTML = 'Не удалось обновить переписку. <button type="button" class="msgr-history-more">Повторить</button>';
      }
      lease.thread.querySelector('.msgr-empty:not([data-ui-state])')?.remove();
      lease.notice.setAttribute('data-ui-state', '');
      lease.thread.prepend(lease.notice);
    } finally {
      if (lease.current()) lease.more.disabled = false;
    }
  })().finally(function () { if (lease.request === task) lease.request = null; });
  lease.request = task;
  return task;
}

function normalizedReactions(value, emoji) {
  const mine = emoji.includes(value?.mine) ? value.mine : null;
  const counts = [];
  if (Array.isArray(value?.counts)) for (const e of emoji) {
    const n = value.counts.find(function (item) { return item?.emoji === e; })?.count;
    if (Number.isSafeInteger(n) && n > 0) counts.push({ emoji:e, count:n });
  }
  return { mine, counts };
}
function acceptMessageReactions(lease, reply) {
  const capability = reply.reactionCapability;
  const allowed = Array.isArray(capability?.emoji) ? capability.emoji : [];
  const emoji = Array.from(MSGR_REACTION_LABELS.keys()).filter(function (e) { return allowed.includes(e); });
  const canReact = !!emoji.length && capability.canReact === true;
  const old = lease.reactions;
  let next = old;
  if (!emoji.length) next = new Map();
  else if (reply.reactions && typeof reply.reactions === 'object' && !Array.isArray(reply.reactions)) {
    next = new Map();
    Object.entries(reply.reactions).slice(0, MSGR_THREAD_MAX).forEach(function ([id, value]) {
      if (!/^[1-9]\d{0,18}$/.test(id)) return;
      const normalized = normalizedReactions(value, emoji);
      if (normalized.counts.length) next.set(id, normalized);
    });
  }
  const eligibilityChanged = canReact !== !!lease.canReact || emoji.join() !== lease.emoji.join();
  lease.reactions = next; lease.emoji = emoji; lease.canReact = canReact;
  lease.reactionCursor = emoji.length && typeof reply.reactionCursor === 'string' ? reply.reactionCursor : '';
  if (old === next && !eligibilityChanged) return null;
  const changed = new Set([...old.keys(), ...next.keys()]);
  if (!eligibilityChanged) changed.forEach(function (id) {
    if (JSON.stringify(old.get(id)) === JSON.stringify(next.get(id))) changed.delete(id);
  });
  return changed;
}
function paintMessageReactions(lease, id) {
  const slot = lease.nodes.get(id)?.node.querySelector('.msgr-reactions');
  if (!slot) return;
  const available = lease.reactions.get(id);
  const interactive = lease.canReact && canCompose(lease);
  const signature = JSON.stringify([interactive, available?.mine, available?.counts]);
  if (slot.__msgrReactions === signature) return;
  const focus = slot.contains(document.activeElement) ? document.activeElement?.dataset.reactionQuick : null;
  slot.__msgrReactions = signature;
  const fragment = document.createDocumentFragment();
  for (const { emoji, count } of available?.counts || []) {
    const chip = document.createElement(interactive ? 'button' : 'span');
    chip.className = 'msgr-reaction-chip';
    chip.textContent = emoji + ' ' + count;
    if (interactive) {
      chip.type = 'button'; chip.dataset.reactionQuick = emoji;
      chip.setAttribute('aria-label', MSGR_REACTION_LABELS.get(emoji) + ': ' + count);
      chip.setAttribute('aria-pressed', String(available.mine === emoji));
    }
    fragment.appendChild(chip);
  }
  slot.replaceChildren(fragment);
  if (focus) Array.from(slot.children).find(function (chip) { return chip.dataset.reactionQuick === focus; })?.focus({ preventScroll:true });
}
function repaintReactions(lease, changed) {
  if (!changed?.size) return;
  const thread = lease.thread;
  const pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
  changed.forEach(function (id) { paintMessageReactions(lease, id); });
  if (pinned) thread.scrollTop = thread.scrollHeight;
}
async function setMessageReaction(lease, id, emoji) {
  const item = lease.byId.get(id);
  const messageId = Number(id);
  if (!canCompose(lease) || !lease.canReact || !lease.emoji.includes(emoji) || !item || item.message === MSGR_DELETED ||
    !Number.isSafeInteger(messageId) || messageId <= 0 || lease.reactionBusy.has(id)) throw Error('unavailable');
  const next = lease.reactions.get(id)?.mine === emoji ? null : emoji;
  lease.reactionBusy.add(id);
  try {
    const result = await messengerRequest('reaction', { conversationId:item.conversation_id, messageId, emoji:next });
    if (String(result.messageId) !== id || !Array.isArray(result.reactions?.counts)) throw Error('unconfirmed');
    if (!lease.current() || lease.blocked) return;
    lease.actionRevision++; lease.reactionCursor = '';
    if (lease.byId.get(id)?.message !== MSGR_DELETED && lease.byId.has(id)) {
      const reaction = normalizedReactions(result.reactions, lease.emoji);
      if (reaction.counts.length) lease.reactions.set(id, reaction); else lease.reactions.delete(id);
      repaintReactions(lease, new Set([id]));
    }
  } finally { lease.reactionBusy.delete(id); }
}
function closeDeletedMedia(lease, messages) {
  lease.win.querySelectorAll('[data-media-message]').forEach(function (el) {
    const id = el.dataset.mediaMessage;
    if (!lease.removedFromMedia.has(id) && messages.get(id)?.message !== MSGR_DELETED) return;
    if (lease.trackedMediaIds?.includes(Number(id))) lease.removedFromMedia.add(id);
    if (el.tagName === 'DIALOG') { el.close(); return; }
    if (el.__msgrThumbnailUrl) URL.revokeObjectURL(el.__msgrThumbnailUrl);
    el.remove();
  });
}
function forgetDeletedMessage(lease, convId, id) {
  if (!lease.current() || !lease.snapshot) return;
  lease.actionRevision++; lease.reactionCursor = ''; lease.ownTombstones.add(id);
  lease.reactions.delete(id); msgrThreadCache.delete(convId);
  lease.snapshot = { ...lease.snapshot, messages: lease.snapshot.messages.map(function (m) {
    return String(m.id) === id ? { ...m, message:MSGR_DELETED, attachment:null, attachment_id:null } : m;
  }) };
  paintThreadSnapshot(lease, convId, lease.snapshot, lease.snapshotLimit, 'message-action');
  lease.painted = lease.snapshot;
}

function paintThreadSnapshot(lease, convId, snapshot, limit, mode) {
  const thread = lease.thread;
  const msgs = snapshot.messages.slice().reverse();
  const firstPaint = !lease.painted;
  const oldHeight = thread.scrollHeight, oldTop = thread.scrollTop;
  const wasAtBottom = oldTop + thread.clientHeight >= oldHeight - 40;
  const conv = state.conversations.find(function (c) { return c.id === convId; });
  const showAuthor = conv && conv.is_group;
  const me = state.currentUser.id;
  const readAt = snapshot.members.reduce(function (max, member) {
    return member.user_id === me ? max : Math.max(max, Date.parse(member.last_read_at) || 0);
  }, 0);

  const byId = new Map(msgs.map(function (m) { return [String(m.id), m]; }));
  const actions = !canCompose(lease) ? '' : '<button type="button" class="msgr-more" data-actions aria-label="Действия с сообщением">⋯</button>';
  const paintTime = new Date();
  const reactionSlot = '<div class="msgr-reactions"></div>';
  function messageHtml(m) {
    const own = m.author_id === me;
    if (m.message === MSGR_DELETED) return '<div class="msgr-msg-row' + (own ? ' own' : '') +
      '" data-message="' + esc(m.id) + '"><div class="msgr-bubble"><span class="msgr-deleted">Сообщение удалено</span>' +
      timeHtml(m, own, paintTime) + '</div></div>';
    const meta = messageMeta(m.message);
    const quoted = byId.get(meta.reply);
    const attributions =
      (meta.forward ? '<div class="msgr-forward-label">Переслано от ' + esc(meta.forward) + '</div>' : '') +
      (meta.reply ? (quoted
        ? '<button type="button" class="msgr-quote" data-quote="' + meta.reply + '">' + esc(quoteLabel(quoted)) + '</button>'
        : (msgs.length >= limit && limit < MSGR_THREAD_MAX
          ? '<button type="button" class="msgr-quote" data-quote="' + meta.reply + '">Загрузить исходное сообщение</button>'
          : '<div class="msgr-quote">Исходное сообщение недоступно</div>')) : '');
    const author = (showAuthor && !own ? '<span class="msgr-author">' + esc(userLabel(m.author)) + '</span>' : '') + attributions;
    const vn = noteInfo(meta.text);
    if (vn && m.attachment && vn.kind === 'circle') {
      return '<div class="msgr-msg-row' + (own ? ' own' : '') + '" data-message="' + esc(m.id) + '"><div class="msgr-sticker">' +
        author + circleHtml(m.attachment.url, vn) +
        timeHtml(m, own, paintTime) + reactionSlot + '</div>' + actions + '</div>';
    }
    if (vn && m.attachment) {
      return '<div class="msgr-msg-row' + (own ? ' own' : '') + '" data-message="' + esc(m.id) + '"><div class="msgr-bubble">' +
        author + voiceHtml(m.attachment.url, vn) +
        timeHtml(m, own, paintTime) + reactionSlot + '</div>' + actions + '</div>';
    }
    const stk = stickerPath(meta.text);
    if (stk && !m.attachment) {
      return '<div class="msgr-msg-row' + (own ? ' own' : '') + '" data-message="' + esc(m.id) + '"><div class="msgr-sticker">' +
        author + stickerMedia(stk, true) +
        timeHtml(m, own, paintTime) + reactionSlot + '</div>' + actions + '</div>';
    }
    const att = m.attachment;
    let attHtml = '';
    if (att) {
      if (isImageMime(att.mimetype)) {
        attHtml = '<button type="button" class="msgr-image-button msgr-inline-image" data-image-url="' + esc(att.url) + '" data-image-name="' + esc(attachmentName(att)) + '" aria-label="Открыть изображение"><img class="msgr-att-image" data-att-url="' + esc(att.url) + '" alt="' + esc(attachmentName(att)) + '"></button>';
      } else {
        attHtml = '<div class="msgr-att-file" data-att-url="' + esc(att.url) + '" data-att-name="' + esc((att.title || 'file') + (att.extname || '')) + '" style="cursor:pointer">' +
          '<div class="msgr-att-file-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg></div>' +
          '<div class="msgr-att-file-meta"><div class="msgr-att-file-name">' + esc((att.title || 'file') + (att.extname || '')) + '</div>' +
          '<div class="msgr-att-file-size">' + formatBytes(att.size) + '</div></div>' +
        '</div>';
      }
    }
    return '<div class="msgr-msg-row' + (own ? ' own' : '') + '" data-message="' + esc(m.id) + '">' +
      '<div class="msgr-bubble">' +
        author +
        attHtml +
        (meta.text ? '<div' + (att ? ' style="margin-top:5px"' : '') + '>' + msgrLinkedText(meta.text) + '</div>' : '') +
        timeHtml(m, own, paintTime) + reactionSlot +
      '</div>' + actions +
    '</div>';
  }
  lease.byId = byId;
  const actionable = id => byId.has(id) && byId.get(id).message !== MSGR_DELETED;
  if (lease.win.__replyTo && !actionable(String(lease.win.__replyTo.id))) setReply(lease.win, null);
  const menu = lease.win.querySelector('.msgr-action-dialog[open][data-message-id]');
  if (menu && !actionable(menu.dataset.messageId)) menu.close();
  closeDeletedMedia(lease, byId);
  lease.nodes.forEach(function (entry, id) {
    if (byId.has(id)) return;
    if (state.player && entry.node.contains(state.player.el)) { state.player.a.pause(); state.player = null; }
    entry.node.remove(); lease.nodes.delete(id);
  });
  thread.querySelectorAll(':scope > .msgr-empty').forEach(function (el) { el.remove(); });
  let before = null;
  const hydrated = [];
  // On first paint there are no live players or retained row nodes. Parse one
  // detached fragment, attach it once and wire its content in four scans total.
  // Refreshes and pagination still reconcile individual rows, retaining identity.
  const initialHtml = firstPaint && !lease.nodes.size && msgs.length ? msgs.map(messageHtml) : null;
  if (initialHtml) {
    const template = document.createElement('template');
    template.innerHTML = initialHtml.join('');
    Array.from(template.content.children).forEach(function (node, i) {
      lease.nodes.set(String(msgs[i].id), {node, html:initialHtml[i]});
    });
    thread.appendChild(template.content);
    hydrated.push(thread);
  }
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i], id = String(m.id);
    const html = initialHtml ? initialHtml[i] : messageHtml(m);
    let entry = lease.nodes.get(id);
    if (!entry || entry.html !== html) {
      const box = document.createElement('div');
      box.innerHTML = html;
      const node = box.firstElementChild;
      // Only animate a new tail message. Initial/history batches would otherwise
      // start dozens of simultaneous transforms under the opening window.
      if (!entry && !firstPaint && mode !== 'older' && i === msgs.length - 1 && wasAtBottom)
        node.classList.add('msgr-live-arrival');
      if (entry?.node.contains(state.player?.el)) {
        state.player.a.pause(); state.player = null;
      }
      entry?.node.remove();
      lease.nodes.set(id, entry = { node: node, html: html });
      hydrated.push(node);
    }
    if (entry.node.parentNode !== thread || entry.node.nextSibling !== before) thread.insertBefore(entry.node, before);
    before = entry.node;
    const ticks = entry.node.querySelector('.msgr-ticks[data-ts]');
    if (ticks) {
      const read = Number(ticks.getAttribute('data-ts')) <= readAt;
      if (ticks.classList.contains('read') !== read) ticks.classList.toggle('read', read);
      const label = read ? 'Прочитано' : 'Отправлено';
      if (ticks.title !== label) ticks.title = label;
    }
  }
  if (!msgs.length) {
    const empty = document.createElement('div');
    empty.className = 'msgr-empty'; empty.textContent = 'Сообщений пока нет — напишите первым';
    thread.appendChild(empty);
  }
  if (msgs.length >= limit && limit < MSGR_THREAD_MAX) thread.prepend(lease.more); else lease.more.remove();
  for (const node of hydrated) {
    if (node === thread) lease.reactions.forEach(function (_, id) { paintMessageReactions(lease, id); });
    else paintMessageReactions(lease, node.dataset.message);
    hydrateAttachments(node);
    wireImageOpen(node, lease.win);
    wireFileOpen(node);
    wireNotes(node);
  }
  lease.refreshSearch?.();
  if (mode === 'older') thread.scrollTop = oldTop + thread.scrollHeight - oldHeight;
  else if (firstPaint || mode === 'manual' || !mode || wasAtBottom) thread.scrollTop = thread.scrollHeight;
}

const TICK1 = '<svg width="15" height="11" viewBox="0 0 16 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6l3.2 3.2L11 2"/></svg>';
const TICK2 = '<svg width="18" height="11" viewBox="0 0 19 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6l3.2 3.2L11 2"/><path d="M8.3 8.6l.6.6L15.2 2"/></svg>';
// время сообщения + у своих ✓ (отправлено) / ✓✓ (прочитано), как в Telegram
function timeHtml(m, own, now) {
  if (!own) return '<span class="msgr-time">' + fmtTime(m.created_at, now) + '</span>';
  const ts = new Date(m.created_at).getTime();
  return '<span class="msgr-time">' + fmtTime(m.created_at, now) + '<span class="msgr-ticks" data-ts="' + ts + '" title="Отправлено">' +
    '<i class="t1">' + TICK1 + '</i><i class="t2">' + TICK2 + '</i></span></span>';
}

function attachmentName(att) {
  return (att.title || 'Вложение') + (att.extname || '');
}

// Reply IDs are resolved only against messages already loaded in this conversation.
function messageMeta(text) {
  text = text || '';
  const reply = /^::reply:([1-9]\d{0,18})\n/.exec(text);
  if (reply) return { text: text.slice(reply[0].length), reply: reply[1] };
  const forward = /^::forward:([^\r\n]{1,160})\n/.exec(text);
  if (forward) return { text: text.slice(forward[0].length), forward: forward[1] };
  if (text.startsWith('\u200b')) text = text.slice(1);
  return { text: text };
}


function quoteLabel(message) {
  return userLabel(message.author) + ' · ' + (msgPreview(message.message).trim() ||
    (message.attachment ? attachmentName(message.attachment) : 'Сообщение')).slice(0, 120);
}

function setReply(win, message) {
  const thread = win.querySelector('#msgr-thread');
  const pinned = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 40;
  win.__replyTo = message;
  const draft = win.querySelector('.msgr-reply-draft');
  draft.hidden = !message;
  draft.querySelector('span').textContent = message ? 'Ответ · ' + quoteLabel(message) : '';
  if (pinned) thread.scrollTop = thread.scrollHeight;
}

async function createChatMessage(win, convId, text, attachmentId) {
  if (state.thread?.win !== win || state.activeConvId !== convId || !canCompose(state.thread)) throw Error('Чат недоступен');
  const reply = win.__replyTo;
  if (!reply && /^(?:::reply:|::forward:|::deleted:$|\u200b)/.test(text)) text = '\u200b' + text;
  await messengerRequest('send', {
    conversationId: convId,
    message: reply ? '::reply:' + reply.id + '\n' + text : text,
    attachmentId
  });
  if (reply && win.__replyTo === reply) setReply(win, null);
}

// One gesture recognizer per thread. Pointer capture is left to the WebView:
// scrolling, pinch zoom and native link/voice controls keep their normal behavior.
function bindMessageHold(lease) {
  const thread = lease.thread;
  let hold = null, suppress = null;
  function cancel() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }
  function show() {
    if (!hold) return;
    const { row } = hold;
    cancel();
    if (!lease.current() || lease.blocked || document.hidden || !thread.contains(row)) return;
    const item = lease.byId.get(row.dataset.message);
    if (!item || item.message === MSGR_DELETED || lease.win.querySelector('dialog[open]')) return;
    suppress = { row, until: Date.now() + 850 };
    openMessageActions(lease.win, item, true);
  }
  thread.addEventListener('pointerdown', function (e) {
    cancel();
    suppress = null;
    if (e.pointerType === 'mouse' || !e.isPrimary || e.button !== 0 || !canCompose(lease)) return;
    const target = e.target;
    if (target.closest('a:not(.msgr-link), [data-actions], [data-reaction-quick], .msgr-vwave, input, video[controls]')) return;
    const bubble = target.closest('.msgr-bubble, .msgr-sticker');
    const row = bubble?.closest('[data-message]');
    if (!row) return;
    hold = { row, id:e.pointerId, x:e.clientX, y:e.clientY, timer:setTimeout(show, 430) };
  }, { passive:true });
  thread.addEventListener('pointermove', function (e) {
    if (hold && (hold.id !== e.pointerId || Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10)) cancel();
  }, { passive:true });
  for (const name of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) {
    thread.addEventListener(name, cancel, { passive:true });
  }
  thread.addEventListener('contextmenu', function (e) {
    const row = e.target.closest('[data-message]');
    if (!row || e.target.closest('a:not(.msgr-link)')) return;
    if (hold?.row === row || (suppress?.row === row && Date.now() < suppress.until)) {
      e.preventDefault();
      if (hold?.row === row) show();
    }
  });
  thread.addEventListener('click', function (e) {
    if (suppress && Date.now() < suppress.until && suppress.row.contains(e.target) && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
      suppress = null;
    }
  }, true);
  document.addEventListener('visibilitychange', cancel);
  lease.cleanup.push(function () {
    cancel();
    document.removeEventListener('visibilitychange', cancel);
    lease.win.querySelector('.msgr-action-dialog[open]')?.close();
  });
}

function canCompose(lease) {
  return !!lease && !lease.blocked && lease.current() && !state.currentUser.crmReadOnly &&
    ctx.api.auth?.role !== 'crm_readonly';
}

function openMessageActions(win, message, held) {
  const lease = state.thread;
  const id = String(message.id);
  if (!canCompose(lease) || lease.win !== win || message.message === MSGR_DELETED || win.querySelector('.msgr-action-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'msgr-modal-box msgr-action-dialog';
  dialog.dataset.messageId = id;
  dialog.setAttribute('aria-label', 'Действия с сообщением');
  const svg = function (path) {
    return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
  };
  dialog.innerHTML =
    '<header><div><b></b><small></small></div><button type="button" aria-label="Закрыть" data-close>' + svg('M6 6l12 12M18 6L6 18') + '</button></header>' +
    '<div class="msgr-actions"><button type="button" data-reply>' + svg('M10 5 3 12l7 7v-4c5 0 8 1 11 5-1-8-5-11-11-11Z') + 'Ответить</button>' +
    '<button type="button" data-forward>' + svg('m14 5 7 7-7 7v-4c-5 0-8 1-11 5 1-8 5-11 11-11Z') + 'Переслать</button></div>' +
    '<form hidden><input type="search" aria-label="Поиск чата" placeholder="Поиск по чатам" autocomplete="off">' +
    '<div class="msgr-targets"></div><button type="submit" disabled>Переслать</button></form><div role="status"></div>';
  const header = dialog.querySelector('b');
  header.textContent = userLabel(message.author);
  dialog.querySelector('small').textContent = msgPreview(message.message) || (message.attachment ? attachmentName(message.attachment) : 'Сообщение');
  const close = dialog.querySelector('[data-close]');
  const form = dialog.querySelector('form');
  const search = form.querySelector('input');
  const list = form.querySelector('.msgr-targets');
  const submit = form.querySelector('button[type="submit"]');
  const status = dialog.querySelector('[role="status"]');
  let selected = null, busy = false, copyId;
  function current() {
    const item = lease.byId.get(id);
    return dialog.open && canCompose(lease) && item && item.message === message.message &&
      item.attachment?.id === message.attachment?.id && item.attachment?.url === message.attachment?.url;
  }
  const actions = dialog.querySelector('.msgr-actions');
  const picker = document.createElement('div');
  picker.className = 'msgr-reaction-picker';
  picker.setAttribute('role','group'); picker.setAttribute('aria-label','Реакции');
  if (lease.canReact && lease.emoji.length) {
    const mine = lease.reactions.get(id)?.mine;
    lease.emoji.forEach(function (emoji) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.reactionPick = emoji; button.textContent = emoji;
      button.setAttribute('aria-label', MSGR_REACTION_LABELS.get(emoji));
      button.setAttribute('aria-pressed', String(mine === emoji));
      button.onclick = async function () {
        if (!current() || busy) return;
        busy = true; close.disabled = true;
        picker.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        try {
          await setMessageReaction(lease, id, emoji);
          if (dialog.open) dialog.close();
        } catch (e) {
          if (!current()) { dialog.close(); return; }
          status.textContent = 'Не удалось сохранить реакцию. Повторите.';
          picker.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
        } finally { busy = false; close.disabled = false; }
      };
      picker.appendChild(button);
    });
    actions.before(picker);
  }
  if (lease.canDeleteOwn && message.author_id === state.currentUser.id && Number.isSafeInteger(Number(id)) && Number(id) > 0) {
    const del = document.createElement('button');
    del.type = 'button'; del.dataset.delete = '';
    del.innerHTML = svg('M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7') + 'Удалить сообщение';
    actions.appendChild(del);
    del.onclick = function () {
      if (!current() || busy || !lease.canDeleteOwn) return;
      const confirmation = document.createElement('section');
      confirmation.className = 'msgr-delete-confirmation';
      confirmation.innerHTML = '<p>Сообщение исчезнет у всех участников. Отменить нельзя.</p>' +
        '<button type="button" data-cancel-delete>Отмена</button><button type="button" data-delete-confirm>Удалить у всех</button>';
      header.textContent = 'Удалить сообщение?';
      actions.hidden = picker.hidden = true;
      status.textContent = '';
      actions.after(confirmation);
      const cancel = confirmation.querySelector('[data-cancel-delete]');
      const confirm = confirmation.querySelector('[data-delete-confirm]');
      cancel.onclick = function () {
        if (busy) return;
        confirmation.remove();
        header.textContent = userLabel(message.author);
        actions.hidden = picker.hidden = false;
        status.textContent = '';
        del.focus();
      };
      cancel.focus();
      confirm.onclick = async function () {
        if (!current() || busy || !lease.canDeleteOwn) return;
        busy = close.disabled = cancel.disabled = confirm.disabled = true;
        status.textContent = 'Удаляю…';
        try {
          const result = await messengerRequest('delete-own', { conversationId: message.conversation_id, messageIds: [Number(id)] });
          if (!Array.isArray(result.deleted) || !result.deleted.some(function (value) { return String(value) === id; })) throw Error('unconfirmed');
          if (!lease.current() || lease.blocked) return;
          forgetDeletedMessage(lease, message.conversation_id, id);
          if (dialog.open) dialog.close();
          toastRec(win, 'Сообщение удалено');
          void refreshLoop(root).catch(function () {});
          void loadAndRenderMessages(win, message.conversation_id, 'message-action');
        } catch (e) {
          if (!current()) { dialog.close(); return; }
          if (e.status === 503) {
            state.canDeleteOwn = lease.canDeleteOwn = false;
            dialog.close();
            toastRec(win, 'Удаление сейчас недоступно');
          } else status.textContent = 'Не удалось подтвердить удаление. Обновите чат или повторите.';
        } finally { busy = close.disabled = cancel.disabled = confirm.disabled = false; }
      };
    };
  }
  const text = messageMeta(message.message).text;
  if (text.trim() && !stickerPath(text) && !noteInfo(text) && navigator.clipboard?.writeText) {
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.innerHTML = svg('M8 9a1 1 0 0 1 1-1h11v13H8ZM4 16H3V3h12v1') + 'Скопировать';
    copy.onclick = async function () {
      if (busy || !current()) { dismiss(); return; }
      try {
        await navigator.clipboard.writeText(text);
        if (current() && !busy) { dismiss(); toastRec(win, 'Текст скопирован'); }
      } catch (e) { status.textContent = 'Не удалось скопировать текст'; }
    };
    const del = actions.querySelector('[data-delete]');
    actions.insertBefore(copy, del);
  }
  function dismiss() { if (!busy) dialog.close(); }
  win.appendChild(dialog);
  dialog.addEventListener('close', function () { dialog.remove(); });
  dialog.addEventListener('cancel', function (e) { if (busy) e.preventDefault(); });
  close.onclick = dismiss;
  dialog.onclick = function (e) {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dismiss();
  };
  dialog.querySelector('[data-reply]').onclick = function () {
    if (busy || !current()) { dismiss(); return; }
    dismiss();
    setReply(win, message);
    win.querySelector('#msgr-input').focus();
  };
  function renderTargets() {
    selected = null;
    submit.disabled = true;
    submit.textContent = 'Переслать';
    status.textContent = '';
    const query = search.value.trim().toLowerCase();
    const matches = state.conversations.filter(function (c) { return c.title.toLowerCase().includes(query); });
    list.innerHTML = matches.map(function (c) {
      return '<button type="button" data-dest="' + c.id + '" aria-pressed="false">' + convAvatar(c, 36) +
        '<span>' + esc(c.title) + '</span>' + svg('m5 12 4 4L19 6') + '</button>';
    }).join('');
    if (!matches.length) list.textContent = 'Чаты не найдены';
  }
  search.oninput = renderTargets;
  list.onclick = function (e) {
    const button = e.target.closest('[data-dest]');
    if (!button || busy || !current()) return;
    const dest = state.conversations.find(function (c) { return String(c.id) === button.dataset.dest; });
    if (!dest) { renderTargets(); return; }
    list.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    selected = dest;
    status.textContent = '';
    submit.disabled = false;
    submit.textContent = 'Переслать в «' + dest.title + '»';
  };
  dialog.querySelector('[data-forward]').onclick = function () {
    if (busy || !current()) { dismiss(); return; }
    header.textContent = 'Переслать сообщение';
    actions.hidden = picker.hidden = true;
    form.hidden = false;
    renderTargets();
    if (!window.matchMedia('(pointer:coarse)').matches) search.focus();
  };
  form.onsubmit = async function (event) {
    event.preventDefault();
    if (busy || !selected || !current()) return;
    const dest = selected;
    const valid = function () {
      return current() && state.conversations.some(function (c) { return c.id === dest.id && c.title === dest.title; });
    };
    if (!valid()) { renderTargets(); status.textContent = 'Выберите чат заново'; return; }
    busy = submit.disabled = search.disabled = close.disabled = true;
    status.textContent = 'Пересылаю…';
    const meta = messageMeta(message.message);
    const source = (meta.forward || userLabel(message.author)).replace(/[\r\n]+/g, ' ').slice(0, 160);
    try {
      // Re-read the same visible source page, including membership validation.
      // Never send a quoted chat ID, a private attachment URL or the source file ID.
      const snapshot = await messengerRequest('read', { conversationId: message.conversation_id, limit: lease.limit });
      const fresh = snapshot.messages?.find(function (m) { return String(m.id) === id; });
      if (!valid() || !fresh || fresh.message !== message.message || fresh.attachment?.id !== message.attachment?.id ||
        fresh.attachment?.url !== message.attachment?.url) throw Error('stale');
      if (fresh.attachment && !copyId) {
        const link = document.createElement('a');
        link.href = fresh.attachment.url;
        if (!fresh.attachment.url || link.origin !== location.origin) throw Error('attachment');
        const response = await fetch(link.href, { credentials: 'same-origin', redirect: 'error' });
        if (!response.ok) throw Error('attachment');
        const content = await response.blob();
        if (!valid()) throw Error('stale');
        const blob = new Blob([content], { type: fresh.attachment.mimetype || content.type });
        blob.name = attachmentName(fresh.attachment);
        const copy = await uploadFile(blob);
        if (!copy?.id || copy.id === fresh.attachment.id) throw Error('attachment');
        copyId = copy.id;
      }
      if (!valid()) throw Error('stale');
      await messengerRequest('send', {
        conversationId: dest.id,
        message: '::forward:' + source + '\n' + meta.text,
        attachmentId: copyId
      });
    } catch (e) {
      if (!current()) { dialog.close(); return; }
      status.textContent = 'Не удалось переслать. Проверьте доступ и повторите.';
      busy = submit.disabled = search.disabled = close.disabled = false;
      return;
    }
    dialog.close();
    if (!lease.current()) return;
    toastRec(win, 'Сообщение переслано');
    if (state.activeConvId === dest.id) await loadAndRenderMessages(win, dest.id);
    await refreshLoop(root).catch(function () {});
  };
  // A mobile WebView can deliver the release click to whichever action
  // appeared under the finger. Require a *new* pointerdown for that tap.
  if (held) {
    dialog.addEventListener('pointerdown', function () { held = false; }, true);
    dialog.addEventListener('click', function (e) {
      if (held && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  }
  dialog.showModal();
}

function wireImageOpen(scope, win) {
  scope.querySelectorAll('[data-image-url]').forEach(function (button) {
    button.onclick = async function () {
      const dialog = document.createElement('dialog');
      const name = button.getAttribute('data-image-name');
      dialog.className = 'msgr-image-view';
      dialog.setAttribute('aria-label', name);
      const messageId = button.closest('[data-message]')?.dataset.message || button.dataset.mediaMessage;
      if (messageId) dialog.dataset.mediaMessage = messageId;
      dialog.innerHTML = '<header><span role="status">Загрузка…</span><div>' +
        '<a hidden>Скачать</a><button type="button">Закрыть</button></div></header>';
      win.appendChild(dialog);
      const close = dialog.querySelector('button');
      const download = dialog.querySelector('a');
      const status = dialog.querySelector('[role="status"]');
      let url;
      close.onclick = function () { dialog.close(); };
      dialog.addEventListener('close', function () {
        dialog.remove();
        if (url) setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      });
      dialog.showModal();
      close.focus();
      try {
        url = await fetchBlobUrl(button.getAttribute('data-image-url'));
        if (!dialog.open || !dialog.isConnected) { URL.revokeObjectURL(url); return; }
        const img = document.createElement('img');
        img.alt = name;
        img.onerror = function () { status.textContent = 'Не удалось показать изображение'; };
        img.src = url;
        dialog.appendChild(img);
        download.href = url;
        download.download = name;
        download.hidden = false;
        status.textContent = '';
      } catch (e) {
        status.textContent = 'Не удалось загрузить изображение';
      }
    };
  });
}

function msgrLoading(label, kind) {
  const shape = typeof crmLoadingShape === 'function' ? crmLoadingShape(kind || 'list', label) : label;
  return '<div class="msgr-empty msgr-loading">' + shape + '</div>';
}

function hydrateAttachments(scope) {
  scope.querySelectorAll('img.msgr-att-image[data-att-url]').forEach(async function (img) {
    const url = img.getAttribute('data-att-url');
    img.removeAttribute('data-att-url');
    try {
      img.src = await fetchBlobUrl(url);
    } catch (e) {}
  });
}

function wireFileOpen(scope) {
  scope.querySelectorAll('.msgr-att-file[data-att-url]').forEach(function (el) {
    if (el.__wired) return;
    el.__wired = true;
    el.addEventListener('click', async function () {
      const url = el.getAttribute('data-att-url');
      const name = el.getAttribute('data-att-name');
      try {
        const blobUrl = await fetchBlobUrl(url);
        const a = document.createElement('a');
        a.href = blobUrl; a.download = name; a.target = '_blank';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
    });
  });
}

// ===== Стикеры: файлы паков в storage/uploads/stickers/<пак>/ (копия — deploy/stickers, сборка — scripts/make_stickers.py),
// список — packs.json. Стикер — обычное сообщение «::sticker:<пак>/<файл>».
const STK_BASE = '/storage/uploads/stickers/';
function stickerPath(text) { const mm = /^::sticker:([\w.-]+\/[\w.-]+)$/.exec(text || ''); return mm ? mm[1] : null; }
function msgPreview(text) {
  if ((text || '') === '::deleted:') return 'Сообщение удалено';
  text = messageMeta(text).text;
  const vn = noteInfo(text);
  if (vn) return vn.kind === 'circle' ? '⭕ Видеосообщение' : '🎤 Голосовое ' + fmtDur(vn.sec);
  return stickerPath(text) ? 'Стикер' : (text || '');
}
// видеостикеры (.webm VP9 с прозрачностью) Safari/iOS не показывает — рядом лежит анимированный .webp (scripts/webm2webp.py), рисуем его
function stickerMedia(path) {
  return '<img src="' + esc(STK_BASE + path.replace(/\.webm$/, '.webp')) + '" loading="lazy" decoding="async" alt="">';
}
async function loadPacks() {
  if (state.packs) return state.packs;
  if (!state.packsRequest) {
    state.packsRequest = fetch(STK_BASE + 'packs.json?v=' + Math.floor(Date.now() / 3600e3)).then(function (r) {
      if (!r.ok) throw Error('stickers');
      return r.json();
    }).then(function (result) {
      if (!Array.isArray(result.packs)) throw Error('stickers');
      return state.packs = result.packs.filter(function (p) {
        return typeof p.key === 'string' && Array.isArray(p.stickers);
      });
    }).finally(function () { state.packsRequest = null; });
  }
  return state.packsRequest;
}
function toggleStickers(rootPage, win, convId) {
  const lease = state.thread;
  if (!canCompose(lease) || lease.win !== win) return;
  if (lease.closeStickers?.()) return;
  const btn = win.querySelector('#msgr-stk-btn');
  if (window.matchMedia('(pointer:coarse)').matches) win.querySelector('#msgr-input').blur();
  btn.classList.add('on');
  btn.setAttribute('aria-expanded', 'true');
  const panel = document.createElement('div');
  panel.className = 'msgr-stk-panel';
  panel.setAttribute('aria-label', 'Стикеры');
  panel.innerHTML = '<div role="status" data-stk-status></div><div class="msgr-stk-tabs" hidden></div>' +
    '<div class="msgr-stk-title" hidden></div><div class="msgr-stk-grid" hidden></div>';
  const status = panel.querySelector('[data-stk-status]'), tabs = panel.querySelector('.msgr-stk-tabs');
  const title = panel.querySelector('.msgr-stk-title'), grid = panel.querySelector('.msgr-stk-grid');
  const close = function () {
    if (!panel.isConnected) return false;
    document.removeEventListener('pointerdown', outside, true);
    lease.closeStickers = null;
    panel.remove();
    btn.classList.remove('on');
    btn.setAttribute('aria-expanded', 'false');
    return true;
  };
  const outside = function (e) {
    if (!panel.contains(e.target) && !btn.contains(e.target)) close();
  };
  lease.closeStickers = close;
  win.querySelector('.msgr-composer').appendChild(panel);
  document.addEventListener('pointerdown', outside, true);
  let packs = [], sending = false, cur = 0;
  const active = function () { return panel.isConnected && canCompose(lease); };
  function draw() {
    const p = packs[cur];
    tabs.hidden = title.hidden = grid.hidden = !p;
    status.textContent = p ? '' : 'Стикеров пока нет';
    if (!p) return;
    tabs.innerHTML = packs.map(function (item, i) {
      const pack = Number(i);
      return '<button type="button" class="msgr-stk-tab' + (pack === cur ? ' on' : '') + '" data-pack="' + pack +
        '" title="' + esc(item.title) + '" aria-pressed="' + (pack === cur) + '">' + stickerMedia(item.key + '/' + item.cover) + '</button>';
    }).join('');
    title.textContent = p.title;
    grid.innerHTML = p.stickers.map(function (st) {
      const path = p.key + '/' + st.file;
      if (!stickerPath('::sticker:' + path)) return '';
      return '<button type="button" data-stk="' + esc(path) + '" aria-label="' + esc(st.alt || 'Отправить стикер') +
        '">' + stickerMedia(path) + '</button>';
    }).join('');
    grid.scrollTop = 0;
  }
  async function load() {
    if (!active()) return;
    status.textContent = 'Загружаю стикеры…';
    try {
      packs = await loadPacks();
      if (!active()) return;
      try { cur = Math.max(0, packs.findIndex(function (p) { return p.key === localStorage.getItem('msgr-stk-pack'); })); } catch (e) { /* без localStorage */ }
      draw();
    } catch (e) {
      if (!active()) return;
      status.innerHTML = 'Не удалось загрузить стикеры. <button type="button" data-stk-retry>Повторить</button>';
    }
  }
  panel.addEventListener('click', async function (e) {
    if (!active() || sending) return;
    if (e.target.closest('[data-stk-retry]')) { load(); return; }
    const pack = e.target.closest('[data-pack]');
    if (pack) {
      cur = Number(pack.dataset.pack);
      try { localStorage.setItem('msgr-stk-pack', packs[cur].key); } catch (x) { /* без localStorage */ }
      draw(); return;
    }
    const sticker = e.target.closest('[data-stk]');
    if (!sticker || lease.sending) return;
    sending = sticker.disabled = true;
    status.textContent = 'Отправляю…';
    try {
      await createChatMessage(win, convId, '::sticker:' + sticker.dataset.stk);
    } catch (error) {
      if (active()) {
        status.textContent = 'Не удалось отправить стикер. Нажмите ещё раз.';
        sending = sticker.disabled = false;
      }
      return;
    }
    close();
    await loadAndRenderMessages(win, convId);
    await refreshLoop(rootPage).catch(function () {});
  });
  load();
}

// ===== Голосовые и кружочки (как в Telegram) =====
// Кнопка у поля ввода: удерживать — запись, отпустить — отправить, увести влево — отмена; короткое нажатие — микрофон ↔ камера.
// Сообщение = вложение + текст «::voice:<сек>:<волна 0–9>» (с новой строки — расшифровка) или «::circle:<сек>».
// Расшифровка — распознавание речи браузера во время записи (Chrome/Edge — через Google, Safari — Apple), ru-RU.
const REC_ICONS = {
  mic: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
  cam: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/></svg>',
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>',
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>'
};
function fmtDur(sec) { sec = Math.round(Number(sec) || 0); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function noteInfo(text) {
  const mm = /^::(voice|circle):(\d+)(?::([0-9]*))?(?:\n([\s\S]*))?$/.exec(text || '');
  return mm ? { kind: mm[1], sec: Number(mm[2]), peaks: mm[3] || '', text: (mm[4] || '').trim() } : null;
}
function voiceHtml(url, vn) {
  const pk = vn.peaks || '3'.repeat(40);
  const bars = pk.split('').map(function (d) { return '<i style="height:' + (18 + Number(d) * 9) + '%"></i>'; }).join('');
  return '<div class="msgr-voice" data-src="' + esc(url) + '" data-sec="' + vn.sec + '"><button class="msgr-vplay">' + REC_ICONS.play + '</button>' +
    '<div class="msgr-vwave">' + bars + '</div><span class="msgr-vdur">' + fmtDur(vn.sec) + '</span>' +
    (vn.text ? '<button class="msgr-vtr" title="Расшифровка">Аа</button>' : '') + '</div>' +
    (vn.text ? '<div class="msgr-vtext" style="display:none">' + esc(vn.text) + '</div>' : '');
}
function circleHtml(url, vn) {
  return '<div class="msgr-circle" data-src="' + esc(url) + '"><video src="' + esc(url) + '" muted loop autoplay playsinline preload="metadata"></video>' +
    '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48.5"/></svg><span class="msgr-cdur">' + fmtDur(vn.sec) + '</span></div>';
}
// один плеер на всё окно: новое голосовое останавливает предыдущее
function wireNotes(scope) {
  scope.querySelectorAll('.msgr-voice').forEach(function (v) {
    if (v.__wired) return; v.__wired = true;
    const btn = v.querySelector('.msgr-vplay'), bars = v.querySelectorAll('.msgr-vwave i'), dur = v.querySelector('.msgr-vdur'), sec = Number(v.getAttribute('data-sec'));
    const paint = function (p) { bars.forEach(function (b, i) { b.classList.toggle('on', i / bars.length < p); }); };
    btn.onclick = function () {
      const P = state.player;
      if (P && P.el === v) { if (P.a.paused) P.a.play(); else P.a.pause(); return; }
      if (P) { P.a.pause(); P.reset(); }
      const a = document.createElement('audio'); a.src = v.getAttribute('data-src');
      const reset = function () { btn.innerHTML = REC_ICONS.play; paint(0); dur.textContent = fmtDur(sec); };
      state.player = { el: v, a: a, reset: reset };
      a.onplay = function () { btn.innerHTML = REC_ICONS.pause; };
      a.onpause = function () { btn.innerHTML = REC_ICONS.play; };
      a.ontimeupdate = function () { const d = isFinite(a.duration) ? a.duration : sec; paint(a.currentTime / d); dur.textContent = fmtDur(a.currentTime); };
      a.onended = function () { reset(); state.player = null; };
      a.play().catch(function () { reset(); });
    };
    v.querySelector('.msgr-vwave').onclick = function (e) {
      const P = state.player; if (!P || P.el !== v) return;
      const r = this.getBoundingClientRect(), d = isFinite(P.a.duration) ? P.a.duration : sec;
      P.a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
    };
    const tr = v.querySelector('.msgr-vtr');
    if (tr) tr.onclick = function () { const t = v.nextElementSibling; t.style.display = t.style.display === 'none' ? '' : 'none'; tr.classList.toggle('on'); };
  });
  scope.querySelectorAll('.msgr-circle').forEach(function (c) {
    if (c.__wired) return; c.__wired = true;
    const vid = c.querySelector('video'), ring = c.querySelector('circle');
    c.onclick = function () {
      if (c.classList.contains('play')) { vid.muted = true; vid.loop = true; c.classList.remove('play'); ring.style.strokeDashoffset = ''; return; }
      if (state.player) { state.player.a.pause(); state.player.reset(); state.player = null; }
      vid.muted = false; vid.loop = false; vid.currentTime = 0; c.classList.add('play'); vid.play().catch(function () {});
    };
    vid.ontimeupdate = function () { if (c.classList.contains('play') && vid.duration) ring.style.strokeDashoffset = String(305 * (1 - vid.currentTime / vid.duration)); };
    vid.onended = function () { c.classList.remove('play'); vid.muted = true; vid.loop = true; ring.style.strokeDashoffset = ''; vid.play().catch(function () {}); };
  });
}
function recMime(video) {
  const c = video ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  if (!window.MediaRecorder) return null;
  for (let i = 0; i < c.length; i++) if (window.MediaRecorder.isTypeSupported(c[i])) return c[i];
  return '';
}
function attachRecorder(rootPage, win, convId, lease) {
  const btn = win.querySelector('#msgr-rec-btn'), composer = win.querySelector('.msgr-composer');
  if (!navigator.mediaDevices || recMime(false) === null) { btn.remove(); return; }
  // десктоп: две кнопки (голосовое / кружок), клик — запись, на панели «Отменить» / «Отправить», Enter / Esc;
  // телефон: одна кнопка как в Telegram — удерживать для записи, увести влево — отмена, нажатие — сменить голосовое/кружок
  const touch = window.matchMedia('(pointer: coarse)').matches;
  let mode = 'voice', R = null, holdT = null;
  lease.cancelRecording = function () {
    clearTimeout(holdT); holdT = null;
    if (R) { R.cancel = true; finish(); }
  };
  lease.cleanup.push(lease.cancelRecording);
  if (!touch) {
    btn.innerHTML = REC_ICONS.mic; btn.title = 'Записать голосовое';
    const cb = document.createElement('button');
    cb.className = 'msgr-rec-btn'; cb.innerHTML = REC_ICONS.cam; cb.title = 'Записать кружок (видеосообщение)';
    btn.after(cb);
    btn.addEventListener('click', function () { if (R) finish(); else { mode = 'voice'; start(); } });
    cb.addEventListener('click', function () { if (R) finish(); else { mode = 'circle'; start(); } });
  } else {
    try { mode = localStorage.getItem('msgr-rec-mode') || 'voice'; } catch (e) { /* без localStorage */ }
    const icon = function () {
      btn.innerHTML = mode === 'voice' ? REC_ICONS.mic : REC_ICONS.cam;
      btn.title = (mode === 'voice' ? 'Голосовое' : 'Кружок') + ': удерживайте, чтобы записать. Нажмите — ' + (mode === 'voice' ? 'кружок' : 'голосовое');
    };
    icon();
    let downX = 0;
    btn.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || holdT || R || !canCompose(lease)) return;
      e.preventDefault(); downX = e.clientX;
      try { btn.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      holdT = setTimeout(function () { holdT = null; start(); }, 220);
    });
    btn.addEventListener('pointermove', function (e) { if (R && downX - e.clientX > 90) { R.cancel = true; R.ui.classList.add('cancel'); } });
    btn.addEventListener('pointerup', function () {
      if (holdT) { clearTimeout(holdT); holdT = null; mode = mode === 'voice' ? 'circle' : 'voice'; try { localStorage.setItem('msgr-rec-mode', mode); } catch (x) { /* */ } icon(); return; }
      if (R) finish();
    });
    btn.addEventListener('pointercancel', lease.cancelRecording);
  }
  const onKey = function (e) {
    if (!R) { document.removeEventListener('keydown', onKey, true); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); R.cancel = true; finish(); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); finish(); }
  };

  async function start() {
    if (!canCompose(lease) || R) return;
    const video = mode === 'circle';
    R = { cancel: false, chunks: [], peaks: [], text: '', video: video, released: false };
    const my = R;
    my.ui = document.createElement('div');
    my.ui.className = 'msgr-rec-ui' + (video ? ' video' : '');
    my.ui.innerHTML = (video ? '<div class="msgr-rec-cam"><video muted playsinline autoplay></video><span class="msgr-rec-camt">0:00</span></div>' : '') +
      (touch ? '' : '<button class="msgr-rec-x" title="Отменить (Esc)">' + REC_ICONS.x + '</button>') +
      '<span class="msgr-rec-dot"></span><span class="msgr-rec-t">0:00</span>' +
      (video ? '<span class="msgr-rec-hint">' + (touch ? '‹ влево — отмена' : 'Запись кружка · до 1 мин') + '</span>' : '<span class="msgr-rec-wave"></span>' + (touch ? '<span class="msgr-rec-hint">‹ влево — отмена</span>' : '')) +
      (touch ? '' : '<button class="msgr-rec-send" title="Отправить (Enter)"><svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 21.5L23 12 2.5 2.5 2.5 10 17 12 2.5 14z"/></svg></button>');
    my.ui.classList.toggle('desk', !touch);
    composer.appendChild(my.ui);
    btn.classList.add('rec');
    if (!touch) {
      my.ui.querySelector('.msgr-rec-x').onclick = function () { my.cancel = true; finish(); };
      my.ui.querySelector('.msgr-rec-send').onclick = function () { finish(); };
      document.addEventListener('keydown', onKey, true);
    }
    try {
      my.stream = await navigator.mediaDevices.getUserMedia(video ? { audio: true, video: { width: 480, height: 480, facingMode: 'user' } } : { audio: true });
    } catch (x) { if (R !== my) return; cleanup(my); my.ui.remove(); toastRec(win, video ? 'Нет доступа к камере или микрофону' : 'Нет доступа к микрофону'); R = null; return; }
    if (R !== my) { cleanup(my); return; }            // отпустили, пока браузер спрашивал разрешение
    if (video) my.ui.querySelector('video').srcObject = my.stream;
    const mime = recMime(video);
    try {
      my.rec = new window.MediaRecorder(my.stream, mime ? { mimeType: mime } : undefined);
      my.rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) my.chunks.push(ev.data); };
      my.rec.start(250);
    } catch (x) {
      R = null; cleanup(my); my.ui.remove();
      toastRec(win, 'Не удалось начать запись'); return;
    }
    my.t0 = Date.now();
    try {   // волна для плеера
      my.actx = new (window.AudioContext || window.webkitAudioContext)();
      const an = my.actx.createAnalyser(); an.fftSize = 512; my.actx.createMediaStreamSource(my.stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const wave = my.ui.querySelector('.msgr-rec-wave');
      my.peakT = setInterval(function () {
        an.getByteTimeDomainData(buf); let mx = 0; for (let i = 0; i < buf.length; i++) mx = Math.max(mx, Math.abs(buf[i] - 128)); my.peaks.push(mx);
        if (wave) {   // живая волна: последние ~40 замеров
          const last = my.peaks.slice(-40), top = Math.max(8, Math.max.apply(null, last));
          wave.innerHTML = last.map(function (v) { return '<i style="height:' + Math.max(12, Math.round(v / top * 100)) + '%"></i>'; }).join('');
        }
      }, 100);
    } catch (x) { /* без волны */ }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR && !video) {
      try {
        my.sr = new SR(); my.sr.lang = 'ru-RU'; my.sr.continuous = true; my.sr.interimResults = false;
        my.sr.onresult = function (ev) { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) my.text += ev.results[i][0].transcript + ' '; };
        my.sr.onerror = function () { /* без расшифровки */ };
        my.sr.start();
      } catch (x) { my.sr = null; }
    }
    my.tick = setInterval(function () {
      const sec = (Date.now() - my.t0) / 1000;
      my.ui.querySelector('.msgr-rec-t').textContent = fmtDur(sec);
      const ct = my.ui.querySelector('.msgr-rec-camt'); if (ct) ct.textContent = fmtDur(sec);
      if (sec >= (video ? 60 : 300)) finish();
    }, 200);
  }
  function cleanup(my) {
    clearInterval(my.tick); clearInterval(my.peakT);
    if (my.stream) my.stream.getTracks().forEach(function (t) { t.stop(); });
    if (my.actx) my.actx.close().catch(function () {});
    if (!R || R === my) { btn.classList.remove('rec'); document.removeEventListener('keydown', onKey, true); }
  }
  function finish() {
    const my = R; R = null;
    if (!my) return;
    if (!my.rec) { my.ui.remove(); cleanup(my); return; }
    const sec = Math.round((Date.now() - my.t0) / 1000);
    my.rec.onstop = async function () {
      cleanup(my);
      const wait = my.sr ? new Promise(function (res) { my.sr.onend = res; setTimeout(res, 1500); try { my.sr.stop(); } catch (x) { res(); } }) : Promise.resolve();
      if (my.cancel || sec < 1) { my.ui.remove(); try { if (my.sr) my.sr.abort(); } catch (x) { /* */ } return; }
      my.ui.classList.add('sending');
      my.ui.querySelector('.msgr-rec-t').textContent = 'Отправляю…';
      await wait;
      if (!canCompose(lease)) { my.ui.remove(); return; }
      const type = (my.rec.mimeType || (my.video ? 'video/webm' : 'audio/webm')).split(';')[0];
      const blob = new Blob(my.chunks, { type: type });
      blob.name = (my.video ? 'circle-' : 'voice-') + Date.now() + (/mp4/.test(type) ? '.mp4' : '.webm');
      let peaks = '';
      if (my.peaks.length) {
        const n = 40, mx = Math.max.apply(null, my.peaks) || 1;
        for (let i = 0; i < n; i++) { const a = my.peaks[Math.floor(i * my.peaks.length / n)] || 0; peaks += Math.min(9, Math.round(a / mx * 9)); }
      }
      try {
        const att = await uploadFile(blob);
        if (!att || !att.id) throw new Error('upload');
        const text = my.video ? '::circle:' + sec : '::voice:' + sec + ':' + peaks + (my.text.trim() ? '\n' + my.text.trim() : '');
        await createChatMessage(win, convId, text, att.id);
        await loadAndRenderMessages(win, convId);
        await reloadMyConversations();
        renderConvList(rootPage, currentSearchValue(rootPage));
      } catch (x) { toastRec(win, 'Не удалось отправить запись'); }
      my.ui.remove();
    };
    try { my.rec.stop(); } catch (x) { my.ui.remove(); cleanup(my); }
  }
}
function toastRec(win, t) {
  const d = document.createElement('div'); d.setAttribute('role', 'status'); d.className = 'msgr-rec-toast'; d.textContent = t;
  win.querySelector('.msgr-chat-main').appendChild(d); setTimeout(function () { d.remove(); }, 2500);
}

// ===== Шапка панели «Информация» (как в Telegram) =====
const HERO_ICONS = {
  cam: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
  pen: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
  phone: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
  mail: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>'
};
function renderHero(win, conv) {
  const hero = win.querySelector('#msgr-hero');
  if (!hero) return;
  if (conv.is_group) {
    hero.innerHTML = '<div class="msgr-hero-ava">' + convAvatar(conv, 84) + '<span class="msgr-hero-cam" id="msgr-hero-cam" title="Сменить фото группы">' + HERO_ICONS.cam + '</span></div>' +
      '<div class="msgr-hero-title" id="msgr-hero-title"><span>' + esc(conv.title) + '</span><button class="msgr-hero-edit" id="msgr-hero-edit" title="Переименовать">' + HERO_ICONS.pen + '</button></div>' +
      '<div class="msgr-hero-sub">' + participantCount(conv.members.length) + '</div>';
    hero.querySelector('#msgr-hero-edit').addEventListener('click', function (e) { e.stopPropagation(); renameGroup(win, conv); });
    hero.querySelector('#msgr-hero-cam').addEventListener('click', function (e) {
      e.stopPropagation();
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async function () {
        const f = inp.files && inp.files[0]; if (!f) return;
        try {
          const att = await uploadFile(f);
          if (!att || !att.id) return;
          await messengerRequest('preferences', { operation: 'group-update', conversationId: conv.id, attachmentId: att.id });
          await refreshConvUi(win, conv.id);
        } catch (x) { /* нет прав */ }
      };
      inp.click();
    });
    return;
  }
  const o = conv.others[0], uid = o && o.user_id;
  const u = (window.__crmProf && window.__crmProf.byId[uid]) || (o && o.user) || {};
  const s = window.crmStatus ? window.crmStatus(uid) : null;
  const fp = window.crmFmtPhone || function (x) { return x; };
  hero.innerHTML = '<div class="msgr-hero-ava">' + convAvatar(conv, 84, true) + '</div>' +
    '<div class="msgr-hero-title">' + esc(conv.title) + '</div>' +
    (u.position ? '<div class="msgr-hero-sub">' + esc(u.position) + '</div>' : '') +
    (s ? '<div class="msgr-hero-st">' + esc(((s.emoji || '') + ' ' + (s.text || '')).trim()) + '</div>' : '') +
    '<div class="msgr-hero-rows">' +
      (u.phone ? '<div class="msgr-hero-row">' + HERO_ICONS.phone + '<div>' + esc(fp(u.phone)) + '<small>Телефон</small></div></div>' : '') +
      (u.email ? '<div class="msgr-hero-row">' + HERO_ICONS.mail + '<div>' + esc(u.email) + '<small>Почта</small></div></div>' : '') +
    '</div>' +
    (window.crmProfileCard ? '<button class="msgr-hero-btn" id="msgr-hero-prof">Открыть профиль</button>' : '');
  const pb = hero.querySelector('#msgr-hero-prof');
  if (pb) pb.addEventListener('click', function (e) { e.stopPropagation(); window.crmProfileCard(uid); });
}
function renameGroup(win, conv) {
  const t = win.querySelector('#msgr-hero-title');
  t.innerHTML = '<input maxlength="60" value="' + esc(conv.title) + '">';
  const inp = t.querySelector('input');
  inp.focus(); inp.select();
  let done = false;
  const save = async function (ok) {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v && v !== conv.title) {
      try { await messengerRequest('preferences', { operation: 'group-update', conversationId: conv.id, name: v }); } catch (x) { /* нет прав */ }
    }
    await refreshConvUi(win, conv.id);
  };
  inp.addEventListener('click', function (e) { e.stopPropagation(); });
  inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') save(true); if (e.key === 'Escape') save(false); });
  inp.addEventListener('blur', function () { save(true); });
}
// после переименования / смены фото: список чатов, шапка окна и панель
async function refreshConvUi(win, convId) {
  await reloadMyConversations();
  if (state.rootEl) renderConvList(state.rootEl, currentSearchValue(state.rootEl));
  const conv = state.conversations.find(function (c) { return c.id === convId; });
  if (!conv) return;
  const head = win.querySelector('#msgr-chat-head');
  if (head) {
    const ti = head.querySelector('.msgr-chat-title'); if (ti) ti.innerHTML = esc(conv.title) + statusText(conv);
    const av = head.querySelector('.msgr-avatar, .crmp-ava'); if (av) av.outerHTML = convAvatar(conv, 40);
  }
  renderHero(win, conv);
}

// Keep the conversation mounted when the sheet opens. File access is never requested
// until the corresponding tile is activated. Each selection is only a local draft.
function bindAttachmentSheet(lease) {
  const { win } = lease;
  const trigger = win.querySelector('#msgr-attach-btn');
  const inputs = new Map([
    ['photos', win.querySelector('#msgr-photo-input')], ['camera', win.querySelector('#msgr-camera-input')],
    ['files', win.querySelector('#msgr-file-input')]
  ]);
  let dialog;
  const allowed = () => canCompose(lease) && !lease.sending;
  const svg = path => '<svg fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  const graphic = {
    photos:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M3 17l5-5 4 4 4-6 5 7 M8 9h.01',
    camera:'M3 8h4l2-3h6l2 3h4v12H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    files:'M5 3h9l5 5v13H5z M14 3v6h5 M8 14h8 M8 17h5'
  };
  const labels = [['photos','Фото','Из галереи'],['camera','Камера','Сделать снимок'],['files','Файл','Из документов']];
  function create() {
    const d = document.createElement('dialog');
    d.className = 'msgr-modal-box msgr-action-dialog msgr-attach-sheet';
    d.setAttribute('aria-label','Вложение');
    d.innerHTML = '<header><strong>Вложение</strong><button type="button" aria-label="Закрыть" data-close>×</button></header>' +
      '<div class="msgr-sheet-selected" hidden><img alt="" width="44" height="44" decoding="async"><span><small>В черновике</small><b></b></span></div>' +
      '<div class="msgr-attach-tiles">' + labels.map(([key,title,detail]) =>
        '<button type="button" data-pick="' + key + '"><i>' + svg(graphic[key]) + '</i><b>' + title + '</b><small>' + detail + '</small></button>').join('') + '</div>';
    d.onclick = e => {
      if (e.target.closest('[data-close]')) { d.close(); return; }
      if (e.target === d) {
        const r = d.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
        return;
      }
      const input = inputs.get(e.target.closest('[data-pick]')?.dataset.pick);
      if (!input || !allowed()) return;
      d.close();
      input.click(); // Synchronous user gesture is required by Android WebView and Safari.
    };
    const header = d.querySelector('header');
    let swipe = null;
    header.onpointerdown = e => {
      if (e.pointerType === 'mouse' || !e.isPrimary || e.target.closest('button')) return;
      swipe = {id:e.pointerId, y:e.clientY}; header.setPointerCapture(e.pointerId);
    };
    header.onpointerup = e => {
      if (swipe?.id === e.pointerId && e.clientY - swipe.y > 55) d.close();
      swipe = null;
    };
    header.onlostpointercapture = () => { swipe = null; };
    d.addEventListener('close', () => {
      trigger.setAttribute('aria-expanded', String(d.open));
      if (!d.open) d.querySelector('.msgr-sheet-selected img').removeAttribute('src');
    });
    win.appendChild(d); return d;
  }
  trigger.onclick = () => {
    if (!allowed()) return;
    lease.closeStickers?.();
    if (!dialog) dialog = create();
    if (dialog.open) return;
    const selected = dialog.querySelector('.msgr-sheet-selected');
    selected.hidden = !lease.draftPreview;
    if (lease.draftPreview) {
      selected.querySelector('img').src = lease.draftPreview;
      selected.querySelector('b').textContent = lease.pendingFile.file.name;
    }
    trigger.focus({preventScroll:true}); // Do not restore the keyboard when the sheet closes.
    dialog.showModal();
    trigger.setAttribute('aria-expanded','true');
  };
  inputs.forEach(input => input.onchange = () => {
    const file = input.files?.[0];
    input.value = '';
    if (file && allowed()) setPendingFile(lease, {file, id:null});
  });
  lease.cleanup.push(() => {
    dialog?.remove();
    if (lease.draftPreview) URL.revokeObjectURL(lease.draftPreview);
    lease.draftPreview = null; lease.pendingFile = null;
  });
}

function setPendingFile(lease, pending) {
  if (lease.draftPreview) URL.revokeObjectURL(lease.draftPreview);
  lease.draftPreview = null;
  lease.pendingFile = pending;
  const pane = lease.win.querySelector('.msgr-attachment-draft');
  pane.querySelector('img')?.remove();
  if (pending && /^image\/(jpeg|png|webp|gif|avif)$/i.test(pending.file.type) && pending.file.size <= 16 * 1024 * 1024) {
    const preview = document.createElement('img');
    preview.alt = ''; preview.width = preview.height = 36; preview.decoding = 'async';
    lease.draftPreview = URL.createObjectURL(pending.file);
    preview.src = lease.draftPreview; pane.prepend(preview);
  }
  const label = pane.querySelector('span');
  label.textContent = pending ? pending.file.name + ' · ' + formatBytes(pending.file.size) : '';
  pane.hidden = !pending;
  lease.win.querySelector('.msgr-composer').classList.toggle('has-file', !!pending);
}

function clearSentDraft(textarea, original) {
  if (textarea.value !== original) return;
  textarea.value = '';
  textarea.style.height = '';
  textarea.closest('.msgr-composer').classList.remove('has-draft');
}

async function sendMessage(rootPage, win, convId) {
  const lease = state.thread;
  if (!canCompose(lease) || lease.win !== win || lease.sending) return;
  const textarea = win.querySelector('#msgr-input');
  const original = textarea.value, pending = lease.pendingFile;
  const text = original.trim(), reply = win.__replyTo;
  if (!text && !pending) return;
  const send = win.querySelector('#msgr-send-btn'), attach = win.querySelector('#msgr-attach-btn');
  const clear = win.querySelector('[data-clear-file]');
  const label = win.querySelector('.msgr-attachment-draft span');
  lease.sending = send.disabled = attach.disabled = clear.disabled = true;
  try {
    if (pending && !pending.id) {
      label.textContent = 'Загружаю ' + pending.file.name + '…';
      const file = await uploadFile(pending.file);
      if (!file?.id) throw Error('upload');
      pending.id = file.id;
    }
    if (!canCompose(lease) || win.__replyTo !== reply) {
      if (canCompose(lease)) toastRec(win, 'Цитата изменилась. Проверьте и отправьте снова.');
      return;
    }
    await createChatMessage(win, convId, text, pending?.id);
    clearSentDraft(textarea, original);
    if (lease.pendingFile === pending && pending) setPendingFile(lease, null);
    await loadAndRenderMessages(win, convId);
    await refreshLoop(rootPage).catch(function () {});
  } catch (e) {
    if (!lease.current()) return;
    if (pending) label.textContent = pending.file.name + ' · Ошибка, нажмите «Отправить» для повтора';
    toastRec(win, pending ? 'Вложение не отправлено. Файл сохранён для повтора.' : 'Не удалось отправить. Попробуйте ещё раз.');
  } finally {
    lease.sending = false;
    if (canCompose(lease)) {
      send.disabled = attach.disabled = clear.disabled = false;
      if (pending && lease.pendingFile === pending && !label.textContent.includes('Ошибка')) setPendingFile(lease, pending);
    }
  }
}

function closeNewChatModal() {
  const mask = document.getElementById('msgr-modal-mask');
  const box = document.getElementById('msgr-modal-box');
  if (!mask) return;
  mask.classList.remove('open'); box.classList.remove('open');
  setTimeout(function () { if (mask.parentNode) mask.remove(); if (box.parentNode) box.remove(); }, 200);
}

function openNewChatModal(root) {
  const mask = document.createElement('div');
  mask.className = 'msgr-modal-mask';
  mask.id = 'msgr-modal-mask';
  const box = document.createElement('div');
  box.className = 'msgr-modal-box';
  box.id = 'msgr-modal-box';

  const others = state.users.filter(function (u) { return u.id !== state.currentUser.id; });
  box.innerHTML =
    '<div class="msgr-modal-head"><span>Новая переписка</span><span class="msgr-modal-close" id="msgr-modal-x">&times;</span></div>' +
    '<div class="msgr-modal-body">' +
      '<input class="msgr-group-name-input" id="msgr-group-name" placeholder="Название группы">' +
      others.map(function (u) {
        return '<label class="msgr-user-row">' + avatarHtml(userLabel(u), u.id, 34, u.id) +
          '<span>' + esc(userLabel(u)) + '</span>' +
          '<input type="checkbox" data-uid="' + u.id + '"></label>';
      }).join('') +
    '</div>' +
    '<div class="msgr-modal-foot"><button id="msgr-modal-create" disabled>Создать</button></div>';

  document.body.appendChild(mask);
  document.body.appendChild(box);
  setTimeout(function () { mask.classList.add('open'); box.classList.add('open'); }, 20);

  mask.addEventListener('click', closeNewChatModal);
  box.querySelector('#msgr-modal-x').addEventListener('click', closeNewChatModal);

  const groupNameInput = box.querySelector('#msgr-group-name');
  const createBtn = box.querySelector('#msgr-modal-create');
  const checkboxes = box.querySelectorAll('input[type=checkbox]');

  function refreshFoot() {
    const checked = Array.from(checkboxes).filter(function (c) { return c.checked; });
    createBtn.disabled = checked.length === 0;
    groupNameInput.style.display = checked.length > 1 ? 'block' : 'none';
  }
  checkboxes.forEach(function (cb) { cb.addEventListener('change', refreshFoot); });

  createBtn.addEventListener('click', async function () {
    const checked = Array.from(checkboxes).filter(function (c) { return c.checked; }).map(function (c) { return Number(c.getAttribute('data-uid')); });
    if (!checked.length) return;
    createBtn.disabled = true;
    try {
      const convId = await getOrCreateConversation(checked, groupNameInput.value.trim());
      closeNewChatModal();
      await reloadMyConversations();
      renderConvList(root, '');
      await openChatWindow(root, convId);
    } catch (e) {
      createBtn.disabled = false;
    }
  });
}

function closeAddMemberModal() {
  const mask = document.getElementById('msgr-addmember-mask');
  const box = document.getElementById('msgr-addmember-box');
  if (!mask) return;
  mask.classList.remove('open'); box.classList.remove('open');
  setTimeout(function () { if (mask.parentNode) mask.remove(); if (box.parentNode) box.remove(); }, 200);
}

function openAddMemberModal(convId) {
  const conv = state.conversations.find(function (c) { return c.id === convId; });
  if (!conv) return;
  const memberIds = conv.members.map(function (m) { return m.user_id; });
  const candidates = state.users.filter(function (u) { return memberIds.indexOf(u.id) === -1; });

  const mask = document.createElement('div');
  mask.className = 'msgr-modal-mask';
  mask.id = 'msgr-addmember-mask';
  const box = document.createElement('div');
  box.className = 'msgr-modal-box';
  box.id = 'msgr-addmember-box';

  box.innerHTML =
    '<div class="msgr-modal-head"><span>Добавить участника</span><span class="msgr-modal-close" id="msgr-addmember-x">&times;</span></div>' +
    '<div class="msgr-modal-body">' +
      (candidates.length ? candidates.map(function (u) {
        return '<label class="msgr-user-row">' + avatarHtml(userLabel(u), u.id, 34, u.id) +
          '<span>' + esc(userLabel(u)) + '</span>' +
          '<input type="checkbox" data-uid="' + u.id + '"></label>';
      }).join('') : '<div class="msgr-empty">Все сотрудники уже в этом чате</div>') +
    '</div>' +
    '<div class="msgr-modal-foot"><button id="msgr-addmember-confirm" disabled>Добавить</button></div>';

  document.body.appendChild(mask);
  document.body.appendChild(box);
  setTimeout(function () { mask.classList.add('open'); box.classList.add('open'); }, 20);

  mask.addEventListener('click', closeAddMemberModal);
  box.querySelector('#msgr-addmember-x').addEventListener('click', closeAddMemberModal);

  const confirmBtn = box.querySelector('#msgr-addmember-confirm');
  const checkboxes = box.querySelectorAll('input[type=checkbox]');
  checkboxes.forEach(function (cb) {
    cb.addEventListener('change', function () {
      confirmBtn.disabled = Array.from(checkboxes).filter(function (c) { return c.checked; }).length === 0;
    });
  });

  confirmBtn.addEventListener('click', async function () {
    const checked = Array.from(checkboxes).filter(function (c) { return c.checked; }).map(function (c) { return Number(c.getAttribute('data-uid')); });
    if (!checked.length) return;
    confirmBtn.disabled = true;
    try {
      await messengerRequest('members', { conversationId: convId, userIds: checked });
      closeAddMemberModal();
      await reloadMyConversations();
      renderConvList(root, currentSearchValue(root));
      const win = document.getElementById('msgr-chat-window');
      if (win) {
        const updated = state.conversations.find(function (c) { return c.id === convId; });
        if (updated) {
          const titleEl = win.querySelector('.msgr-chat-title');
          const subEl = win.querySelector('#msgr-chat-sub');
          if (titleEl) titleEl.textContent = updated.title;
          if (subEl) subEl.textContent = updated.is_group ? participantCount(updated.members.length) : 'Личная переписка';
        }
        renderInfoPanel(win, convId, 'members');
      }
    } catch (e) {
      confirmBtn.disabled = false;
    }
  });
}

async function getOrCreateConversation(otherUserIds, groupName) {
  const isGroup = otherUserIds.length > 1;

  if (!isGroup) {
    const existing = state.conversations.find(function (c) {
      return !c.is_group && c.others.length === 1 && c.others[0].user_id === otherUserIds[0];
    });
    if (existing) return existing.id;
  }

  const { conversationId: convId } = await messengerRequest('members', {
    userIds: otherUserIds, name: groupName || ''
  });
  return convId;
}

// Keep user-triggered refreshes fresh after mutations, without overlapping the
// background list read. The separate message/thread polling is unchanged.
let msgrListTail = Promise.resolve();
let msgrListQueued = 0;
let msgrListWaiting = null;
function reloadMyConversations() {
  const scope = msgrScope();
  // Only join a read which has not started: a mutation must not be
  // refreshed from a snapshot requested before that mutation completed.
  if (msgrListWaiting?.scope === scope) {
    return msgrListWaiting.done.catch(function (error) {
      // Preserve the queued caller's own opportunity to refresh on failure.
      if (!authToken() || scope !== msgrScope()) throw error;
      return reloadMyConversations();
    });
  }
  const job = { scope };
  msgrListQueued++;
  const done = msgrListTail.then(async function () {
    if (msgrListWaiting === job) msgrListWaiting = null;
    if (!authToken() || scope !== msgrScope()) return;
    return loadMyConversations();
  }).finally(function () { msgrListQueued--; });
  job.done = done;
  msgrListWaiting = job;
  msgrListTail = done.catch(function () {});
  return done;
}

async function refreshLoop(root) {
  const scope = msgrScope(), path = location.pathname;
  const changed = await reloadMyConversations();
  if (!root.isConnected || location.pathname !== path || !authToken() || scope !== msgrScope()) return;
  if (changed !== false) renderConvList(root, currentSearchValue(root));
  openLinkedConversation(root);
}

function installMsgrListRefresh(root) {
  window.__msgrStopListRefresh?.();
  const token = authToken();
  const role = ctx.api.auth?.role, path = location.pathname;
  function active() {
    return root.isConnected && location.pathname === path && nbSessionAlive() && token === authToken() && role === ctx.api.auth?.role;
  }
  function tick() {
    if (!active()) {
      if (root.isConnected && location.pathname === path && (token !== authToken() || role !== ctx.api.auth?.role)) {
        msgrThreadCache.clear(); msgrSummary = null;
        state.conversations = []; state.users = []; state.folders = []; state.loadedSummary = null;
        closeChatWindow(true);
        const list = root.querySelector('#msgr-conv-list');
        if (list) list.textContent = 'Сеанс изменился. Откройте мессенджер заново.';
        const folders = root.querySelector('#msgr-folders');
        if (folders) folders.replaceChildren();
      }
      return stop();
    }
    if (document.hidden || msgrListQueued) return;
    refreshLoop(root).catch(function () { /* retry on next visible poll */ });
  }
  function paintProfile() {
    if (active()) renderConvList(root, currentSearchValue(root));
  }
  const timer = setInterval(tick, 4000);
  function stop() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
    window.removeEventListener('storage', tick);
    window.removeEventListener('popstate', tick);
    window.removeEventListener('crm-profiles', paintProfile);
    if (window.__msgrStopListRefresh === stop) delete window.__msgrStopListRefresh;
  }
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('storage', tick);
  window.addEventListener('popstate', tick);
  window.addEventListener('crm-profiles', paintProfile);
  window.__msgrStopListRefresh = stop;
}

function fileSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/></svg>';
}
function downloadSvg() {
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 21h16"/></svg>';
}

function toggleInfoPanel(win, convId) {
  const isOpen = win.classList.contains('with-info');
  if (isOpen) {
    win.classList.remove('with-info');
    return;
  }
  win.classList.add('with-info');
  renderInfoPanel(win, convId, 'members');
}

// Только для админа: чат удаляется у всех участников вместе с перепиской (файлы-вложения остаются в хранилище).
// Подтверждение — прямо в панели: confirm() в блоках NocoBase не работает.
function askDeleteConversation(conv, btn) {
  const box = document.createElement('div');
  box.className = 'msgr-del-confirm';
  box.innerHTML = '<div>Удалить ' + 'чат «' + esc(conv.title) + '»' +
    ' у всех участников вместе с перепиской? Отменить нельзя.</div>' +
    '<div class="msgr-del-actions"><button class="msgr-del-yes">Удалить</button><button class="msgr-del-no">Отмена</button></div>';
  btn.replaceWith(box);
  box.addEventListener('click', function (e) { e.stopPropagation(); });
  box.querySelector('.msgr-del-no').addEventListener('click', function () { box.replaceWith(btn); });
  box.querySelector('.msgr-del-yes').addEventListener('click', function () { deleteConversation(conv, box); });
}

async function deleteConversation(conv, box) {
  const yes = box.querySelector('.msgr-del-yes');
  yes.disabled = true;
  yes.textContent = 'Удаляю…';
  try {
    const byConv = { filter: { conversation_id: conv.id } };
    for (const r of ['chat_messages', 'chat_folder_items', 'chat_notifications', 'chat_conversation_members']) {
      await ctx.api.resource(r).destroy(byConv);
    }
    await ctx.api.resource('chat_conversations').destroy({ filterByTk: conv.id });
  } catch (err) {
    yes.disabled = false;
    yes.textContent = 'Ещё раз';
    yes.title = (err && err.message) || String(err);
    return;
  }
  closeChatWindow();
  await reloadMyConversations();
  renderConvList(root, currentSearchValue(root));
}

async function renderInfoPanel(win, convId, tab) {
  const conv = state.conversations.find(function (c) { return c.id === convId; });
  if (!conv) return;
  const panel = win.querySelector('#msgr-info-panel');
  panel.innerHTML =
    '<div class="msgr-info-head"><b>Информация</b><span class="msgr-info-close" id="msgr-info-close">&times;</span></div>' +
    '<div class="msgr-hero" id="msgr-hero"></div>' +
    '<div class="msgr-info-tabs">' +
      '<div class="msgr-info-tab" data-tab="members">Участники</div>' +
      '<div class="msgr-info-tab" data-tab="media">Медиа</div>' +
    '</div>' +
    '<div class="msgr-info-body" id="msgr-info-body"></div>';
  renderHero(win, conv);
  panel.querySelector('#msgr-info-close').addEventListener('click', function (e) {
    e.stopPropagation();
    win.classList.remove('with-info');
  });
  panel.querySelectorAll('.msgr-info-tab').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      renderInfoPanel(win, convId, el.getAttribute('data-tab'));
    });
  });
  panel.querySelector('.msgr-info-tab[data-tab="' + tab + '"]').classList.add('active');

  const body = panel.querySelector('#msgr-info-body');
  if (tab === 'members') {
    body.innerHTML = msgrLoading('Загрузка участников');
    const presence = await loadPresenceMap(convId);
    body.innerHTML = '<button class="msgr-add-member-btn" id="msgr-add-member-btn"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Добавить участника</button>' +
      conv.members.map(function (m) {
      const iso = presence[m.user_id];
      const online = iso && (Date.now() - new Date(iso).getTime()) / 1000 < 40;
      const label = m.user_id === state.currentUser.id ? 'это вы' : presenceLabel(iso);
      return '<div class="msgr-member-row">' + avatarHtml(userLabel(m.user), m.user_id, 38, m.user_id, true) +
        '<div class="msgr-member-meta"><div class="msgr-member-name">' + esc(userLabel(m.user)) + '</div>' +
        '<div class="msgr-member-status"><span class="msgr-status-dot' + (online ? ' online' : '') + '"></span>' +
        '<span class="' + (online ? 'online-text' : 'offline-text') + '">' + esc(label) + '</span></div></div>' +
      '</div>';
    }).join('') +
      (state.currentUser.__isAdmin ? '<button class="msgr-del-chat-btn" id="msgr-del-chat-btn">Удалить чат</button>' : '');
    body.querySelector('#msgr-add-member-btn').addEventListener('click', function (e) {
      e.stopPropagation();
      openAddMemberModal(convId);
    });
    const delBtn = body.querySelector('#msgr-del-chat-btn');
    if (delBtn) delBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      askDeleteConversation(conv, delBtn);
    });
  } else {
    body.innerHTML =
      '<div class="msgr-media-search"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>' +
      '<input id="msgr-media-search-input" placeholder="Поиск по файлам"></div>' +
      '<div id="msgr-media-list">' + msgrLoading('Загрузка файлов', 'cards') + '</div>';
    const { messages } = await messengerRequest('read', { conversationId: convId, media: true, limit: 300 });
    if (!body.isConnected || state.thread?.win !== win || state.activeConvId !== convId) return;
    const withMedia = messages.filter(function (m) { return m.attachment && m.message !== MSGR_DELETED; });
    const lease = state.thread;
    lease.trackedMediaIds = withMedia.map(m => Number(m.id)).filter(id => Number.isSafeInteger(id) && id > 0).slice(0, 300);
    lease.removedFromMedia.clear();
    function draw(filterText) {
      const listEl = body.querySelector('#msgr-media-list');
      if (!listEl || !body.isConnected) return;
      let items = withMedia.filter(function (m) {
        const id = String(m.id);
        return lease.current() && !lease.removedFromMedia.has(id) && lease.byId.get(id)?.message !== MSGR_DELETED;
      });
      if (filterText) {
        items = items.filter(function (m) {
          return ((m.attachment.title || '') + (m.attachment.extname || '')).toLowerCase().indexOf(filterText.toLowerCase()) !== -1;
        });
      }
      if (!items.length) { listEl.innerHTML = '<div class="msgr-empty">Файлов не найдено</div>'; return; }
      const images = items.filter(function (m) { return isImageMime(m.attachment.mimetype); });
      const files = items.filter(function (m) { return !isImageMime(m.attachment.mimetype); });
      let html = '';
      if (images.length) {
        html += '<div class="msgr-media-grid">' + images.map(function (m) {
          return '<button type="button" class="msgr-media-thumb msgr-image-button" data-media-message="' + esc(m.id) + '" data-image-url="' + esc(m.attachment.url) + '" data-image-name="' + esc(attachmentName(m.attachment)) + '" aria-label="Открыть ' + esc(attachmentName(m.attachment)) + '"></button>';
        }).join('') + '</div>';
      }
      if (files.length) {
        html += (images.length ? '<div style="height:10px"></div>' : '') + files.map(function (m) {
          return '<div class="msgr-file-row" data-media-message="' + esc(m.id) + '" data-att-url="' + esc(m.attachment.url) + '" data-att-name="' + esc((m.attachment.title || 'file') + (m.attachment.extname || '')) + '">' +
            '<div class="msgr-file-icon">' + fileSvg() + '</div>' +
            '<div class="msgr-file-meta"><div class="msgr-file-name">' + esc((m.attachment.title || 'file') + (m.attachment.extname || '')) + '</div>' +
            '<div class="msgr-file-size">' + formatBytes(m.attachment.size) + '</div></div>' +
            '<span class="msgr-file-dl">' + downloadSvg() + '</span>' +
          '</div>';
        }).join('');
      }
      listEl.querySelectorAll('.msgr-media-thumb').forEach(function (el) { if (el.__msgrThumbnailUrl) URL.revokeObjectURL(el.__msgrThumbnailUrl); });
      listEl.innerHTML = html;
      wireImageOpen(listEl, win);
      listEl.querySelectorAll('.msgr-media-thumb[data-image-url]').forEach(async function (el) {
        const url = el.getAttribute('data-image-url');
        try {
          const blobUrl = await fetchBlobUrl(url);
          if (!el.isConnected) { URL.revokeObjectURL(blobUrl); return; }
          el.__msgrThumbnailUrl = blobUrl;
          el.style.backgroundImage = 'url(' + blobUrl + ')';
        } catch (e) {}
      });
      listEl.querySelectorAll('.msgr-file-row').forEach(function (el) {
        el.addEventListener('click', async function () {
          const url = el.getAttribute('data-att-url');
          const name = el.getAttribute('data-att-name') || 'file';
          try {
            const blobUrl = await fetchBlobUrl(url);
            if (!el.isConnected) { URL.revokeObjectURL(blobUrl); return; }
            const a = document.createElement('a');
            a.href = blobUrl; a.download = name; a.target = '_blank';
            setTimeout(function () { URL.revokeObjectURL(blobUrl); }, 60000);
            document.body.appendChild(a); a.click(); a.remove();
          } catch (e) {}
        });
      });
    }
    draw('');
    body.querySelector('#msgr-media-search-input').addEventListener('input', function (e) { draw(e.target.value); });
  }
}

// ---- init ----
injectStyle();

const shellHtml =
  '<div class="msgr-root">' +
    '<div class="msgr-head"><h3>Сообщения</h3><button type="button" class="msgr-new-btn" id="msgr-new-btn" aria-label="Новая беседа"><svg class=nb-plus viewBox=0,0,12,12 width=.8em height=.8em style=flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg></button></div>' +
    '<div id="msgr-stories"></div>' +
    '<div class="msgr-search-wrap"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg><input id="msgr-search-input" aria-label="Поиск бесед" placeholder="Поиск бесед"></div>' +
    '<div class="msgr-folders" id="msgr-folders" role="group" aria-label="Папки бесед"></div>' +
    '<div class="msgr-conv-list" id="msgr-conv-list">' + msgrLoading('Загрузка списка бесед') + '</div>' +
  '</div>';

ctx.render(shellHtml);
const root = ctx.element;
state.rootEl = root;

root.querySelector('#msgr-new-btn').addEventListener('click', function () { openNewChatModal(root); });
root.querySelector('#msgr-search-input').addEventListener('input', function (e) {
  renderConvList(root, e.target.value);
});

const bootToken = authToken(), bootRole = ctx.api.auth?.role, mountedPath = location.pathname;
const bootCurrent = function () {
  return root.isConnected && location.pathname === mountedPath && bootToken && authToken() === bootToken && ctx.api.auth?.role === bootRole;
};
if (!bootToken) { root.querySelector('#msgr-conv-list').textContent = 'Войдите, чтобы открыть мессенджер.'; return; }
const bootSetup = messengerRequest('setup', {}).then(function (value) { return { value: value }; }, function () { return {}; });
const bootSummary = messengerRequest('read', {}).then(function (value) { return { value: value }; }, function () { return {}; });
try {
  const res = await fetch('/api/auth:check', { headers: { Authorization: 'Bearer ' + authToken() } });
  const data = await res.json();
  if (!bootCurrent()) return;
  state.currentUser = data && data.data;
  if (state.currentUser) { const rn = (state.currentUser.roles || []).map(function (r) { return r.name; }); state.currentUser.__isAdmin = rn.indexOf('admin') !== -1 || rn.indexOf('root') !== -1; }
} catch (e) {}
if (!state.currentUser) {
  root.querySelector('#msgr-conv-list').innerHTML = '<div class="msgr-empty">Не удалось определить пользователя</div>';
  return;
}

// сторис над списком чатов; ответ на сторис — личным сообщением автору
window.__msgrSendDm = async function (userId, text) {
  const convId = await getOrCreateConversation([userId]);
  await messengerRequest('send', { conversationId: convId, message: text });
  await reloadMyConversations();
  if (root.isConnected) renderConvList(root, currentSearchValue(root));
};

const bootData = await bootSetup;
if (!bootCurrent()) return;
const setup = bootData.value;
if (!setup) { root.querySelector('#msgr-conv-list').textContent = 'Не удалось загрузить мессенджер. Обновите страницу.'; return; }
if (setup.enabled === false) {
  root.innerHTML = '<div class="msgr-empty">Мессенджер доступен сотрудникам компании.</div>';
  return;
}
if (window.crmStoriesMount) window.crmStoriesMount(root.querySelector('#msgr-stories'), state.currentUser);
state.canDeleteOwn = setup.canDeleteOwn === true;
state.users = setup.users;
state.folders = setup.folders;
renderFolders(root);
const firstSummary = await bootSummary;
if (!bootCurrent()) return;
if (firstSummary.value) {
  await loadMyConversations(Promise.resolve(firstSummary.value));
  if (!bootCurrent()) return;
  renderConvList(root, currentSearchValue(root));
} else {
  const list = root.querySelector('#msgr-conv-list');
  list.innerHTML = '<div class="msgr-empty">Не удалось загрузить список бесед. <button type="button" class="msgr-history-more">Повторить</button></div>';
  list.querySelector('button').onclick = function () { refreshLoop(root).catch(function () {}); };
}
// фото и статусы приходят из профилей позже первой отрисовки
installMsgrListRefresh(root);

upsertPresence();
if (window.__msgrPresenceTimer) clearInterval(window.__msgrPresenceTimer);
const presence = setInterval(function () {
  if (!bootCurrent() || location.pathname !== mountedPath) {
    clearInterval(presence);
    if (window.__msgrPresenceTimer === presence) delete window.__msgrPresenceTimer;
  } else if (!document.hidden) upsertPresence();
}, 20000);
window.__msgrPresenceTimer = presence;

window.__msgrOpenConversation = function (convId) {
  const doOpen = function () {
    if (location.pathname.indexOf('msgspage01') === -1) {
      location.href = '/admin/msgspage01?openConv=' + convId;
      return;
    }
    openChatWindow(root, Number(convId));
  };
  doOpen();
};

// ссылки из структуры сотрудников: ?dm=<id пользователя> — личный чат, ?group=<id,id…>&name=<отдел> — чат отдела (тот же, если уже есть)
const dmMatch = location.search.match(/[?&]dm=(\d+)/), grpMatch = location.search.match(/[?&]group=([\d,]+)/);
if ((dmMatch || grpMatch) && window.__msgrLinkKey !== location.search) {
  window.__msgrLinkKey = location.search;
  (async function () {
    try {
      const me = state.currentUser.id;
      const ids = (dmMatch ? dmMatch[1] : grpMatch[1]).split(',').map(Number).filter(function (x, i, a) { return x && x !== me && a.indexOf(x) === i; });
      if (!ids.length) return;
      let nm = 'Группа';
      try { nm = decodeURIComponent(((location.search.match(/[?&]name=([^&]*)/) || [])[1] || '').replace(/\+/g, ' ')) || nm; } catch (e) { /* оставить «Группа» */ }
      const same = ids.length > 1 && state.conversations.find(function (c) {
        return c.is_group && c.title === nm && c.others.length === ids.length && ids.every(function (id) { return c.others.some(function (o) { return o.user_id === id; }); });
      });
      const convId = same ? same.id : await getOrCreateConversation(ids, nm);
      try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ }
      await reloadMyConversations();
      renderConvList(root, '');
      openChatWindow(root, convId);
    } catch (e) { /* нет прав на чат */ }
  })();
}

function openLinkedConversation(rootPage) {
  if (!rootPage.isConnected || location.pathname !== '/admin/msgspage01') return;
  const match = /[?&]openConv=(\d+)(?:&|$)/.exec(location.search);
  if (!match) return;
  const convId = Number(match[1]);
  if (!state.conversations.some(function (c) { return c.id === convId; })) return;
  if (location.search === match[0]) {
    try { window.history.replaceState(window.history.state, '', location.pathname + location.hash); } catch (e) { /* песочница */ }
  }
  openChatWindow(rootPage, convId);
}
openLinkedConversation(root);

})();
// @include src/_crm-workspace-ui.js
