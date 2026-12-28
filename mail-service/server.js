'use strict';
// Почтовый сервис вкладки «Почта» в NocoBase.
// Сотрудник входит только в NocoBase: сервис проверяет его сессию (токен NocoBase) и открывает ящик
// по его рабочему адресу. Пароль от ящика вводится один раз и хранится зашифрованным (AES-256-GCM) в DATA_DIR.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const MailComposer = require('nodemailer/lib/mail-composer');
const { simpleParser } = require('mailparser');
const iconv = require('iconv-lite');
const libqp = require('libqp');
const { convert: htmlToText } = require('html-to-text');
const { ZipArchive } = require('archiver');
const { createGroupCalls, LIMIT: GROUP_CALL_LIMIT } = require('./group-calls');

const env = process.env;
const PORT = Number(env.PORT) || 8096;
const NB_URL = (env.NB_URL || '').replace(/\/$/, '');
const ORIGINS = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const DOMAIN = (env.MAIL_DOMAIN || '').toLowerCase();
const USERS = (env.MAIL_USERS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);   // пилот: пусто — все адреса домена
const IMAP_HOST = env.IMAP_HOST, IMAP_PORT = Number(env.IMAP_PORT) || 993;
const SMTP_HOST = env.SMTP_HOST || env.IMAP_HOST, SMTP_PORT = Number(env.SMTP_PORT) || 465;
const KEY = Buffer.from(env.MAIL_KEY || '', 'hex');
const DATA_DIR = env.DATA_DIR || '/data';
const PAGE_SIZE = 50;
const MAX_UPLOAD = 25 * 1024 * 1024;
if (!NB_URL || !IMAP_HOST || KEY.length !== 32) { console.error('Нужны NB_URL, IMAP_HOST и MAIL_KEY (64 hex-символа)'); process.exit(1); }

// ---------- пароли от ящиков ----------
const CREDS_FILE = path.join(DATA_DIR, 'creds.json');
function loadCreds() { try { return JSON.parse(fs.readFileSync(CREDS_FILE, 'utf8')); } catch (e) { return {}; } }
function saveCreds(all) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = CREDS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, CREDS_FILE);
}
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function decrypt(o) {
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(o.iv, 'base64'));
  d.setAuthTag(Buffer.from(o.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(o.data, 'base64')), d.final()]).toString('utf8');
}
function getPassword(email) { const o = loadCreds()[email]; if (!o) return null; try { return decrypt(o); } catch (e) { return null; } }
function setPassword(email, pass) { const all = loadCreds(); all[email] = encrypt(pass); saveCreds(all); }

// ---------- несколько ящиков у одного человека ----------
// Основной ящик — почта учётки NocoBase, ключ = адрес (как было всегда). Дополнительные — data/accounts.json { userId: [{ email, imapHost, … }] },
// ключ «userId|адрес»: пароль, настройки, состояние и соединение — свои у каждого человека, чужой ящик по ключу не открыть.
const ACCOUNTS_FILE = path.join(DATA_DIR, 'accounts.json');
function loadAccounts() { try { return JSON.parse(fs.readFileSync(ACCOUNTS_FILE, 'utf8')); } catch (e) { return {}; } }
function saveAccounts(all) { fs.mkdirSync(DATA_DIR, { recursive: true }); const tmp = ACCOUNTS_FILE + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 }); fs.renameSync(tmp, ACCOUNTS_FILE); }
function boxAddr(key) { const i = String(key).indexOf('|'); return i === -1 ? key : key.slice(i + 1); }
function boxHosts(key) {
  const i = String(key).indexOf('|');
  if (i === -1) return { imapHost: IMAP_HOST, imapPort: IMAP_PORT, smtpHost: SMTP_HOST, smtpPort: SMTP_PORT };
  const a = (loadAccounts()[key.slice(0, i)] || []).find(x => x.email === key.slice(i + 1));
  if (!a) throw new ApiError(404, 'NO_BOX', 'Ящик не найден');
  return a;
}
// известные почтовые службы: по домену или по MX
const MAIL_PRESETS = {
  mailru: { imapHost: 'imap.mail.ru', imapPort: 993, smtpHost: 'smtp.mail.ru', smtpPort: 465 },
  yandex: { imapHost: 'imap.yandex.ru', imapPort: 993, smtpHost: 'smtp.yandex.ru', smtpPort: 465 },
  gmail: { imapHost: 'imap.gmail.com', imapPort: 993, smtpHost: 'smtp.gmail.com', smtpPort: 465 },
  rambler: { imapHost: 'imap.rambler.ru', imapPort: 993, smtpHost: 'smtp.rambler.ru', smtpPort: 465 }
};
async function guessHosts(email) {
  const dom = String(email).split('@')[1] || '';
  if (dom === DOMAIN) return { imapHost: IMAP_HOST, imapPort: IMAP_PORT, smtpHost: SMTP_HOST, smtpPort: SMTP_PORT };
  if (/^(mail|bk|inbox|list|internet)\.ru$/.test(dom)) return MAIL_PRESETS.mailru;
  if (/^(yandex\.(ru|com|by|kz)|ya\.ru)$/.test(dom)) return MAIL_PRESETS.yandex;
  if (/^(gmail|googlemail)\.com$/.test(dom)) return MAIL_PRESETS.gmail;
  if (/^(rambler|lenta|ro|autorambler|myrambler)\.ru$/.test(dom)) return MAIL_PRESETS.rambler;
  try {
    const mx = (await require('dns').promises.resolveMx(dom)).map(x => x.exchange.toLowerCase()).join(' ');
    if (/mail\.ru/.test(mx)) return MAIL_PRESETS.mailru;
    if (/yandex/.test(mx)) return MAIL_PRESETS.yandex;
    if (/google/.test(mx)) return MAIL_PRESETS.gmail;
    if (/1gb\.ru/.test(mx)) return { imapHost: IMAP_HOST, imapPort: IMAP_PORT, smtpHost: SMTP_HOST, smtpPort: SMTP_PORT };
  } catch (e) { /* нет MX — спросим серверы у человека */ }
  return null;
}
// ящик из запроса (?box=…): основной или один из своих дополнительных
function boxKey(user, box) {
  const b = String(box || '').trim().toLowerCase();
  if (!b || b === user.email) return user.email;
  if ((loadAccounts()[user.userId] || []).some(x => x.email === b)) return user.userId + '|' + b;
  throw new ApiError(403, 'NO_BOX', 'Этот ящик не подключён к вашей учётной записи');
}
async function boxesAdd(user, b) {
  const email = String(b.email || '').trim().toLowerCase(), pass = String(b.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) throw new ApiError(400, 'BAD_EMAIL', 'Проверьте адрес');
  if (!pass) throw new ApiError(400, 'NO_PASSWORD', 'Введите пароль');
  if (email === user.email) throw new ApiError(400, 'PRIMARY', 'Это ваш основной ящик — он уже подключён');
  const all = loadAccounts(), mine = all[user.userId] || [];
  if (mine.some(x => x.email === email)) throw new ApiError(400, 'EXISTS', 'Этот ящик уже подключён');
  if (mine.length >= 10) throw new ApiError(400, 'TOO_MANY', 'Можно подключить до 10 ящиков');
  let h = b.imapHost ? { imapHost: String(b.imapHost).trim(), imapPort: Number(b.imapPort) || 993, smtpHost: String(b.smtpHost || b.imapHost).trim(), smtpPort: Number(b.smtpPort) || 465 } : await guessHosts(email);
  if (!h) throw new ApiError(422, 'NEED_HOSTS', 'Не знаем серверы этой почты — укажите их вручную');
  // Пользователь не должен превращать проверку почты в доступ к внутренним службам.
  const allowed = Object.values(MAIL_PRESETS).concat({ imapHost: IMAP_HOST, imapPort: IMAP_PORT, smtpHost: SMTP_HOST, smtpPort: SMTP_PORT });
  if (!allowed.some(a => a.imapHost === h.imapHost && a.imapPort === h.imapPort && a.smtpHost === h.smtpHost && a.smtpPort === h.smtpPort)) {
    throw new ApiError(422, 'HOST_NOT_ALLOWED', 'Этот почтовый сервер не разрешён. Обратитесь к администратору');
  }
  // проверить вход до сохранения: IMAP и SMTP
  const c = new ImapFlow({ host: h.imapHost, port: h.imapPort, secure: true, auth: { user: email, pass: pass }, logger: false, emitLogs: false });
  c.on('error', () => {});
  try { await c.connect(); await c.logout(); }
  catch (err) { throw isAuthError(err) ? new ApiError(412, 'BAD_PASSWORD', 'Почта не приняла пароль. Для Mail.ru, Яндекса и Gmail нужен «пароль для внешних приложений» из настроек ящика') : new ApiError(502, 'IMAP_DOWN', 'Не удалось подключиться к ' + h.imapHost); }
  try { await nodemailer.createTransport({ host: h.smtpHost, port: h.smtpPort, secure: h.smtpPort === 465, auth: { user: email, pass: pass } }).verify(); }
  catch (err) { throw new ApiError(412, 'SMTP_FAIL', 'Входящие работают, а отправка (' + h.smtpHost + ') не приняла пароль или недоступна'); }
  mine.push({ email: email, imapHost: h.imapHost, imapPort: h.imapPort, smtpHost: h.smtpHost, smtpPort: h.smtpPort, added: new Date().toISOString() });
  all[user.userId] = mine; saveAccounts(all);
  setPassword(user.userId + '|' + email, pass);
  patchState(user.userId + '|' + email, { userId: user.userId });
  return boxesList(user);
}
function boxesRemove(user, b) {
  const email = String(b.email || '').trim().toLowerCase(), all = loadAccounts(), mine = all[user.userId] || [];
  if (!mine.some(x => x.email === email)) throw new ApiError(404, 'NO_BOX', 'Ящик не найден');
  all[user.userId] = mine.filter(x => x.email !== email); saveAccounts(all);
  const key = user.userId + '|' + email;
  const cr = loadCreds(); delete cr[key]; saveCreds(cr);
  const st = loadState(); delete st[key]; saveState(st);
  const e = pool.get(key); if (e && e.client) e.client.logout().catch(() => {}); pool.delete(key);
  unreadNow.delete(key);
  schedList(key).forEach(j => schedDelete(j.id));
  return boxesList(user);
}
function boxesList(user) {
  const u = function(k) { const x = unreadNow.get(k); return x ? x.unseen : null; };
  return { boxes: [{ email: user.email, primary: true, configured: !!getPassword(user.email), unseen: u(user.email) }]
    .concat((loadAccounts()[user.userId] || []).map(a => ({ email: a.email, primary: false, host: a.imapHost, configured: !!getPassword(user.userId + '|' + a.email), unseen: u(user.userId + '|' + a.email) }))) };
}

// ---------- настройки ящика: имя отправителя и подпись ----------
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
function loadSettings() { try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); } catch (e) { return {}; } }
function settingsOf(email) { return loadSettings()[email] || {}; }
function publicMailSettings(email, name) {
  const stt = settingsOf(email);
  return { name: stt.name || name || '', signature: stt.signature || '', sigOnReply: stt.sigOnReply !== false, threads: stt.threads !== false };
}
function publicMailSchedule(email) {
  return schedList(email).map(j => ({ id: j.id, sendAt: j.sendAt, subject: j.subject, to: j.to, attempts: j.attempts || 0, lastError: j.lastError || '' }));
}
function saveSettings(email, v) {
  const all = loadSettings();
  all[email] = { name: String(v.name || '').slice(0, 120), signature: String(v.signature || '').slice(0, 20000), sigOnReply: v.sigOnReply !== false, threads: v.threads !== false };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, SETTINGS_FILE);
  return all[email];
}

// ---------- кто пришёл: проверка сессии NocoBase ----------
const tokenCache = new Map();
async function whoami(token) {
  if (!token) return null;
  const c = tokenCache.get(token);
  if (c && c.exp > Date.now()) return c;
  let u = null;
  try {
    const r = await fetch(NB_URL + '/api/auth:check', { headers: { Authorization: 'Bearer ' + token, 'X-Authenticator': 'basic' } });
    if (r.ok) { const j = await r.json(); u = j && j.data; }
  } catch (e) { u = null; }
  if (!u || !u.id) { tokenCache.delete(token); return null; }
  await refreshMailUsers(token);
  const v = { userId: u.id, readOnly: (u.roles || []).some(r => ['crm_readonly', 'company_director_readonly'].includes(r.name)), email: String(u.email || '').trim().toLowerCase(), name: u.nickname || u.username || '', exp: Date.now() + 60000 };
  tokenCache.set(token, v);
  if (tokenCache.size > 500) for (const [k, x] of tokenCache) if (x.exp < Date.now()) tokenCache.delete(k);
  return v;
}
// кому включена почта: список со страницы «Настройки CRM» (crm_config, ключ mail.users); нет записи — MAIL_USERS из .env.
// Читаем служебной учёткой, не чаще раза в минуту.
const cfgMail = { at: 0, list: null };
async function refreshMailUsers(token) {
  if (Date.now() - cfgMail.at < 60000) return;
  cfgMail.at = Date.now();
  try {
    const path = 'crm_config:list?filter=' + encodeURIComponent(JSON.stringify({ key: 'mail.users' }));
    let j;
    if (env.NB_SERVICE_USER && env.NB_SERVICE_PASSWORD) {
      j = await nbServiceCall(path, undefined, 'GET');
    } else {
      const r = await fetch(NB_URL + '/api/' + path, { headers: { Authorization: 'Bearer ' + token, 'X-Authenticator': 'basic' } });
      if (r.ok) j = await r.json();
    }
    if (!j || !Array.isArray(j.data)) return;   // нет коллекции, прав или сети — остаётся прежний список
    const row = j.data[0];
    cfgMail.list = row && Array.isArray(row.value) ? row.value.map(x => String(x).trim().toLowerCase()).filter(Boolean) : null;
  } catch (e) { /* сеть — остаётся прежний список */ }
}
function mailEnabled(email) {
  if (!email || !email.includes('@')) return false;
  if (DOMAIN && !email.endsWith('@' + DOMAIN)) return false;
  if (cfgMail.list) return cfgMail.list.includes(email);   // из настроек: пустой список — почта выключена у всех
  return !USERS.length || USERS.includes(email);           // из .env: пусто — все адреса домена (пилот)
}

class ApiError extends Error { constructor(status, code, message) { super(message || code); this.status = status; this.code = code; } }

// ---------- IMAP: одно соединение на ящик, операции по очереди ----------
const pool = new Map();
function isAuthError(e) { return !!(e && (e.authenticationFailed || /AUTHENTICATIONFAILED|authentication failed|Invalid credentials|LOGIN failed/i.test(String(e.responseText || e.message || '')))); }
function newClient(email, pass) {
  const h = boxHosts(email);
  const c = new ImapFlow({ host: h.imapHost, port: h.imapPort, secure: true, auth: { user: boxAddr(email), pass: pass }, logger: false, emitLogs: false });
  c.on('error', () => {});
  return c;
}
async function getClient(email) {
  let e = pool.get(email);
  if (!e) { e = { client: null, q: Promise.resolve(), timer: null }; pool.set(email, e); }
  if (e.client && e.client.usable) return e;
  const pass = getPassword(email);
  if (!pass) throw new ApiError(412, 'NO_PASSWORD', 'Пароль от почты ещё не введён');
  const c = newClient(email, pass);
  try { await c.connect(); }
  catch (err) { if (isAuthError(err)) throw new ApiError(412, 'BAD_PASSWORD', 'Пароль от почты не подошёл'); throw new ApiError(502, 'IMAP_DOWN', 'Почтовый сервер не отвечает'); }
  c.on('close', () => { if (e.client === c) e.client = null; });
  e.client = c;
  return e;
}
function withImap(email, fn) {
  let e = pool.get(email);
  if (!e) { e = { client: null, q: Promise.resolve(), timer: null }; pool.set(email, e); }
  const run = e.q.then(async () => {
    const entry = await getClient(email);
    clearTimeout(entry.timer);
    try { return await fn(entry.client); }
    finally {
      entry.timer = setTimeout(() => { if (entry.client) entry.client.logout().catch(() => {}); entry.client = null; }, 5 * 60 * 1000);
    }
  });
  e.q = run.catch(() => {});
  return run;
}

// ---------- папки ----------
const SPECIAL = [
  ['\\Inbox', 'Входящие', /^inbox$/i],
  ['\\Sent', 'Отправленные', /^(sent|sent items|sent messages|отправленные)$/i],
  ['\\Drafts', 'Черновики', /^(drafts|черновики)$/i],
  ['\\Junk', 'Спам', /^(spam|junk|junk e-?mail|спам)$/i],
  ['\\Trash', 'Корзина', /^(trash|deleted|deleted items|deleted messages|корзина|удаленные|удалённые)$/i],
  ['\\Archive', 'Архив', /^(archive|архив)$/i]
];
async function listFolders(client, counts) {
  const raw = await client.list(counts ? { statusQuery: { unseen: true, messages: true } } : {});
  const list = raw.filter(f => !(f.flags && f.flags.has('\\Noselect')));
  const depthOf = f => (f.delimiter ? f.path.split(f.delimiter).length - 1 : 0);
  // системные папки: сначала то, что объявил сам почтовый сервер (SPECIAL-USE);
  // по названию угадываем только верхнего уровня и только то, чего сервер не объявил — иначе «Черновики»/«Удаленные»
  // от старой почтовой программы превращаются во вторые «Черновики»/«Корзину»
  const special = new Map();
  const taken = new Set();
  list.forEach(f => { if (f.specialUse && SPECIAL.some(x => x[0] === f.specialUse) && !taken.has(f.specialUse)) { special.set(f.path, f.specialUse); taken.add(f.specialUse); } });
  list.forEach(f => {
    if (special.has(f.path) || depthOf(f) > 0) return;
    const g = SPECIAL.find(x => !taken.has(x[0]) && (x[2].test(f.name) || x[2].test(f.path)));
    if (g) { special.set(f.path, g[0]); taken.add(g[0]); }
  });
  const reserved = new Set(SPECIAL.map(x => x[1].toLowerCase()));
  const out = list.map(f => {
    const sp = special.get(f.path) || null;
    const sd = SPECIAL.find(x => x[0] === sp);
    const parent = f.parentPath || (f.delimiter && f.path.indexOf(f.delimiter) !== -1 ? f.path.slice(0, f.path.lastIndexOf(f.delimiter)) : '');
    return { path: f.path, name: sd ? sd[1] : f.name, special: sp, depth: depthOf(f), parent: parent,
      // своя папка с тем же названием, что у системной, — помечаем, чтобы их не путали
      own: !sp && reserved.has(String(f.name).toLowerCase()),
      unseen: (f.status && f.status.unseen) || 0, total: (f.status && f.status.messages) || 0 };
  });
  // порядок: системные, затем свои по алфавиту; вложенные — сразу под родительской
  const order = SPECIAL.map(x => x[0]);
  const rank = f => (f.special ? order.indexOf(f.special) : 99);
  const children = new Map();
  out.forEach(f => { const k = out.some(x => x.path === f.parent) ? f.parent : ''; if (!children.has(k)) children.set(k, []); children.get(k).push(f); });
  const sorted = [];
  const walk = (k, depth) => {
    (children.get(k) || []).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'ru')).forEach(f => { f.depth = depth; sorted.push(f); walk(f.path, depth + 1); });
  };
  walk('', 0);
  return sorted;
}
const folderCache = new Map();   // email -> { at, list }
async function foldersOf(client, email, fresh) {
  const c = folderCache.get(email);
  if (!fresh && c && Date.now() - c.at < 60000) return c.list;
  // Internal thread discovery needs paths/SPECIAL-USE, not per-folder STATUS.
  // The actual sidebar passes fresh=true, retaining exact unread counts.
  const list = await listFolders(client, fresh === true);
  folderCache.set(email, { at: Date.now(), list });
  return list;
}
async function specialPath(client, email, sp) {
  const f = (await foldersOf(client, email)).find(x => x.special === sp);
  return f ? f.path : null;
}

// ---------- список писем ----------
function addrList(a) { return (a || []).map(x => ({ name: x.name || '', address: (x.address || '').toLowerCase() })); }
function findTextPart(node, prefer) {
  if (!node) return null;
  const t = String(node.type || '').toLowerCase();
  const isAtt = node.disposition && String(node.disposition).toLowerCase() === 'attachment';
  if (!node.childNodes && t === prefer && !isAtt) return node;
  for (const ch of node.childNodes || []) { const r = findTextPart(ch, prefer); if (r) return r; }
  return null;
}
function hasAttachments(node) {
  if (!node) return false;
  const d = String(node.disposition || '').toLowerCase();
  if (d === 'attachment') return true;
  if (!node.childNodes && d !== 'inline' && !String(node.type || '').startsWith('text/') && !String(node.type || '').startsWith('multipart/') && node.type !== 'message/delivery-status') return !!(node.dispositionParameters && node.dispositionParameters.filename) || !!(node.parameters && node.parameters.name);
  return (node.childNodes || []).some(hasAttachments);
}
const ZW = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u206A-\u206F\u3164\uFEFF\uFFA0\uFFFD]/g;
function decodePart(buf, part, complete) {
  let b = buf;
  const enc = String(part.encoding || '').toLowerCase();
  if (enc === 'base64') { const t = b.toString('ascii').replace(/[^A-Za-z0-9+/]/g, ''); b = Buffer.from(t.slice(0, t.length - (t.length % 4)), 'base64'); }
  else if (enc === 'quoted-printable') b = libqp.decode(b.toString('ascii').replace(/=[0-9A-Fa-f]?$/, ''));
  const cs = (part.parameters && part.parameters.charset) || 'utf-8';
  let text;
  try { text = iconv.encodingExists(cs) ? iconv.decode(b, cs) : b.toString('utf8'); } catch (e) { text = b.toString('utf8'); }
  if (String(part.type).toLowerCase() === 'text/html') {
    if (!complete) text = text.replace(/<[^>]*$/, '');   // оборванный на границе среза тег
    try {
      text = htmlToText(text, { wordwrap: false, selectors: [
        { selector: 'img', format: 'skip' }, { selector: 'a', options: { ignoreHref: true } },
        { selector: 'h1', options: { uppercase: false } }, { selector: 'h2', options: { uppercase: false } }, { selector: 'h3', options: { uppercase: false } },
        { selector: 'table', format: 'block' }, { selector: 'tr', format: 'block' }, { selector: 'td', format: 'inline' }, { selector: 'th', format: 'inline' }
      ] });
    } catch (e) { text = text.replace(/<[^>]*>/g, ' '); }
  }
  return text.replace(ZW, '').replace(/\s+/g, ' ').trim().slice(0, 200);
}
const snippetCache = new Map();
function mailSnippetKey(email, mailbox, uid) {
  return JSON.stringify([email, mailbox.path, String(mailbox.uidValidity), uid]);
}
const SNIPPET_BYTES = 65536;   // обычно текстовая часть целиком — без обрывков тегов и кодировки на границе среза
const FILTERS = { unread: { seen: false }, flagged: { flagged: true }, attachments: { header: { 'content-type': 'multipart/mixed' } } };
async function listMessages(client, email, folder, page, q, filter) {
  const lock = await client.getMailboxLock(folder, { readOnly: true });
  try {
    const mb = client.mailbox;
    let uids;
    const crit = Object.assign({}, FILTERS[filter] || {});
    if (q) { const s = String(q).slice(0, 100); crit.or = [{ subject: s }, { from: s }, { to: s }, { body: s }]; }
    if (!mb.exists) uids = [];
    else uids = await client.search(Object.keys(crit).length ? crit : { all: true }, { uid: true });
    uids = (uids || []).sort((a, b) => b - a);
    const total = uids.length;
    const pageUids = uids.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
    const items = [];
    if (pageUids.length) {
      for await (const m of client.fetch(pageUids.join(','), { uid: true, envelope: true, flags: true, bodyStructure: true, internalDate: true, size: true, headers: ['x-priority', 'importance', 'priority'] }, { uid: true })) {
        const env = m.envelope || {};
        const hdr = m.headers ? m.headers.toString() : '';
        const part = findTextPart(m.bodyStructure, 'text/plain') || findTextPart(m.bodyStructure, 'text/html');
        items.push({
          uid: m.uid, subject: env.subject || '', from: addrList(env.from), to: addrList(env.to),
          date: (env.date || m.internalDate || new Date()).toISOString(),
          seen: m.flags.has('\\Seen'), flagged: m.flags.has('\\Flagged'), answered: m.flags.has('\\Answered'), draft: m.flags.has('\\Draft'),
          attachments: hasAttachments(m.bodyStructure), size: m.size, __part: part,
          important: /x-priority:\s*[12]\b|importance:\s*high|priority:\s*urgent/i.test(hdr)
        });
      }
      // превью текста: начало текстовой части, одним запросом на группу писем с одинаковым номером части
      const key = uid => mailSnippetKey(email, mb, uid);
      const groups = new Map();
      items.forEach(it => {
        const cached = snippetCache.get(key(it.uid));
        if (cached !== undefined) { it.snippet = cached; return; }
        if (!it.__part) { it.snippet = ''; return; }
        const k = it.__part.part || '1';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      });
      for (const [k, list] of groups) {
        const byUid = new Map(list.map(it => [it.uid, it]));
        try {
          for await (const m of client.fetch(list.map(it => it.uid).join(','), { uid: true, bodyParts: [{ key: k, start: 0, maxLength: SNIPPET_BYTES }] }, { uid: true })) {
            const it = byUid.get(m.uid);
            if (!it || !m.bodyParts) continue;
            const buf = m.bodyParts.values().next().value;
            it.snippet = buf ? decodePart(buf, it.__part, buf.length < SNIPPET_BYTES) : '';
            snippetCache.set(key(it.uid), it.snippet);
          }
        } catch (e) { /* без превью */ }
      }
      if (snippetCache.size > 20000) snippetCache.clear();
      items.forEach(it => { delete it.__part; if (it.snippet === undefined) it.snippet = ''; });
      items.sort((a, b) => b.uid - a.uid);
    }
    return { total, page, pageSize: PAGE_SIZE, items };
  } finally { lock.release(); }
}

// ---------- письмо целиком ----------
async function fetchParsed(client, folder, uid) {
  const lock = await client.getMailboxLock(folder);
  try {
    const dl = await client.download(String(uid), undefined, { uid: true });
    if (!dl || !dl.content) throw new ApiError(404, 'NOT_FOUND', 'Письмо не найдено');
    const parsed = await simpleParser(dl.content, { skipTextToHtml: false });
    return parsed;
  } finally { lock.release(); }
}
function parsedAddr(a) { return a && a.value ? a.value.map(x => ({ name: x.name || '', address: (x.address || '').toLowerCase() })) : []; }
async function readMessage(client, folder, uid) {
  const p = await fetchParsed(client, folder, uid);
  let html = p.html || p.textAsHtml || '';
  const atts = [];
  (p.attachments || []).forEach((a, i) => {
    if (a.contentId && a.content && a.content.length < 3 * 1024 * 1024 && html) {
      const cid = a.contentId.replace(/^<|>$/g, '');
      if (html.includes('cid:' + cid)) {
        html = html.split('cid:' + cid).join('data:' + (a.contentType || 'application/octet-stream') + ';base64,' + a.content.toString('base64'));
        return;   // картинка показана в тексте письма — отдельным вложением её не выводим
      }
    }
    atts.push({ idx: i, filename: a.filename || ('вложение-' + (i + 1)), contentType: a.contentType, size: a.size || (a.content ? a.content.length : 0) });
  });
  // прочитано — ставим отдельно, чтобы открытие письма не зависело от прав на запись
  const lock = await client.getMailboxLock(folder);
  try { await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); }
  return {
    uid, subject: p.subject || '', from: parsedAddr(p.from), to: parsedAddr(p.to), cc: parsedAddr(p.cc), replyTo: parsedAddr(p.replyTo),
    date: (p.date || new Date()).toISOString(), html, text: p.text || '', attachments: atts, important: p.priority === 'high',
    messageId: p.messageId || '', references: [].concat(p.references || [])
  };
}

// ---------- отправка ----------
const uploads = new Map();   // id -> { owner, filename, contentType, content, exp }
function cleanUploads() { const now = Date.now(); for (const [k, u] of uploads) if (u.exp < now) uploads.delete(k); }
let pendingUploadBytes = 0;
const pendingUploads = new Map();
async function storeUpload(req, owner) {
  cleanUploads();
  let total = pendingUploadBytes, own = pendingUploads.get(owner) || 0;
  for (const u of uploads.values()) { total += u.content.length; if (u.owner === owner) own += u.content.length; }
  // Резервируем размер до чтения тела: параллельные запросы тоже входят в лимит.
  if (total + MAX_UPLOAD > MAX_UPLOAD * 10 || own + MAX_UPLOAD > MAX_UPLOAD * 4) {
    throw new ApiError(429, 'UPLOAD_LIMIT', 'Слишком много вложений. Отправьте письмо или попробуйте позже');
  }
  pendingUploadBytes += MAX_UPLOAD;
  pendingUploads.set(owner, (pendingUploads.get(owner) || 0) + MAX_UPLOAD);
  try {
    const content = await readBody(req, MAX_UPLOAD);
    const id = crypto.randomBytes(12).toString('hex');
    let filename = 'file';
    try { filename = decodeURIComponent(String(req.headers['x-filename'] || 'file')); } catch (e) { /* ignore */ }
    uploads.set(id, { owner, filename: filename.slice(0, 200), contentType: req.headers['content-type'] || 'application/octet-stream', content, exp: Date.now() + 3600 * 1000 });
    return { id, size: content.length };
  } finally {
    pendingUploadBytes -= MAX_UPLOAD;
    const left = pendingUploads.get(owner) - MAX_UPLOAD;
    if (left) pendingUploads.set(owner, left); else pendingUploads.delete(owner);
  }
}
function transportFor(email) {
  const h = boxHosts(email);
  return nodemailer.createTransport({ host: h.smtpHost, port: h.smtpPort, secure: h.smtpPort === 465, auth: { user: boxAddr(email), pass: getPassword(email) } });
}
function cleanAddrs(v) {
  const list = Array.isArray(v) ? v : String(v || '').split(/[,;]/);
  return list.map(x => (typeof x === 'string' ? x : (x && x.address) || '').trim()).filter(Boolean);
}
async function composeMail(user, body, client) {
  const to = cleanAddrs(body.to), cc = cleanAddrs(body.cc), bcc = cleanAddrs(body.bcc);
  const attachments = [];
  for (const id of body.attachments || []) {
    const u = uploads.get(id);
    if (u && u.owner === user.email) attachments.push({ filename: u.filename, contentType: u.contentType, content: u.content });
  }
  if (body.forward && body.forward.folder && body.forward.uid && client) {
    const orig = await fetchParsed(client, body.forward.folder, body.forward.uid);
    const skip = new Set((body.forward.skip || []).map(Number));
    (orig.attachments || []).forEach((a, i) => {
      if (skip.has(i) || (a.contentDisposition === 'inline' && a.contentId)) return;
      attachments.push({ filename: a.filename || ('вложение-' + (i + 1)), contentType: a.contentType, content: a.content });
    });
  }
  // картинки, вставленные в текст письма (data:), уходят вложениями с cid — так их видят все почтовые программы
  let html = String(body.html || '');
  let n = 0;
  html = html.replace(/(<img[^>]+src=["'])data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)(["'])/gi, function(m, pre, type, data, post) {
    const cid = 'img' + (++n) + '.' + crypto.randomBytes(6).toString('hex') + '@mail';
    attachments.push({ filename: 'image' + n + '.' + (type.split('/')[1] || 'png').replace('jpeg', 'jpg'), contentType: type, content: Buffer.from(data.replace(/\s/g, ''), 'base64'), cid: cid, contentDisposition: 'inline' });
    return pre + 'cid:' + cid + post;
  });
  const st = settingsOf(user.email);
  const opts = {
    from: { name: st.name || user.name || '', address: boxAddr(user.email) }, to, cc, bcc,
    subject: String(body.subject || ''), html: html, text: body.text ? String(body.text) : undefined,
    attachments, date: body.sendAt ? new Date(body.sendAt) : new Date(), headers: {}
  };
  if (body.important) Object.assign(opts.headers, { 'X-Priority': '1 (Highest)', 'X-MSMail-Priority': 'High', 'Importance': 'High' });
  if (body.readReceipt) opts.headers['Disposition-Notification-To'] = boxAddr(user.email);
  if (body.inReplyTo) { opts.inReplyTo = body.inReplyTo; opts.references = [].concat(body.references || [], body.inReplyTo).filter(Boolean).join(' '); }
  const raw = await new MailComposer(opts).compile().build();
  return { raw, rcpt: [...to, ...cc, ...bcc], opts };
}


// ---------- состояние сервиса: кто есть кто в NocoBase, последнее известное письмо ----------
const STATE_FILE = path.join(DATA_DIR, 'state.json');
function loadState() { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch (e) { return {}; } }
function saveState(all) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = STATE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(all, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, STATE_FILE);
}
function patchState(email, patch) { const all = loadState(); all[email] = Object.assign({}, all[email] || {}, patch); saveState(all); return all[email]; }

// ---------- цепочки писем ----------
const metaCache = new Map();   // email|path|uidValidity -> Map(uid -> meta)
function normSubject(s) {
  let t = String(s || '').trim(), prev;
  do { prev = t; t = t.replace(/^\s*((re|fwd?|fw|aw|wg|sv|ответ|отв|пересл|переслать)(\[\d+\])?\s*:\s*)/i, '').trim(); } while (t !== prev);
  return t.toLowerCase().replace(/\s+/g, ' ');
}
function hasReplyPrefix(s) { return /^\s*(re|fwd?|fw|aw|wg|sv|ответ|отв|пересл)(\[\d+\])?\s*:/i.test(String(s || '')); }
function parseRefs(hdr) {
  const m = String(hdr || '').match(/<[^<>\s]+>/g);
  return m ? m.map(x => x.toLowerCase()) : [];
}
async function folderMeta(client, email, pathName) {
  const lock = await client.getMailboxLock(pathName, { readOnly: true });
  try {
    const mb = client.mailbox;
    const key = email + '|' + mb.path + '|' + mb.uidValidity;
    let cache = metaCache.get(key);
    if (!cache) { cache = new Map(); metaCache.set(key, cache); }
    const uids = mb.exists ? await client.search({ all: true }, { uid: true }) : [];
    const alive = new Set(uids);
    for (const u of Array.from(cache.keys())) if (!alive.has(u)) cache.delete(u);
    const missing = uids.filter(u => !cache.has(u));
    for (let i = 0; i < missing.length; i += 500) {
      const chunk = missing.slice(i, i + 500);
      for await (const m of client.fetch(chunk.join(','), { uid: true, envelope: true, bodyStructure: true, internalDate: true, size: true, headers: ['references', 'x-priority', 'importance', 'priority'] }, { uid: true })) {
        const env = m.envelope || {};
        const hdr = m.headers ? m.headers.toString() : '';
        const refsLine = (hdr.match(/^references:([\s\S]*?)(?:\r?\n\S|$)/im) || [])[1] || '';
        cache.set(m.uid, {
          uid: m.uid, subject: env.subject || '', from: addrList(env.from), to: addrList(env.to).concat(addrList(env.cc)),
          date: (env.date || m.internalDate || new Date()).toISOString(), messageId: String(env.messageId || '').toLowerCase(),
          inReplyTo: String(env.inReplyTo || '').toLowerCase(), refs: parseRefs(refsLine),
          attachments: hasAttachments(m.bodyStructure), size: m.size,
          part: findTextPart(m.bodyStructure, 'text/plain') || findTextPart(m.bodyStructure, 'text/html'),
          important: /x-priority:\s*[12]\b|importance:\s*high|priority:\s*urgent/i.test(hdr)
        });
      }
    }
    // флаги меняются — берём свежие одним запросом
    const flags = new Map();
    if (uids.length) for await (const m of client.fetch('1:*', { uid: true, flags: true })) flags.set(m.uid, m.flags);
    return uids.map(u => {
      const x = Object.assign({}, cache.get(u));
      const f = flags.get(u) || new Set();
      x.folder = mb.path; x.seen = f.has('\\Seen'); x.flagged = f.has('\\Flagged'); x.answered = f.has('\\Answered'); x.draft = f.has('\\Draft');
      return x;
    }).filter(x => x.uid);
  } finally { lock.release(); }
}
function buildThreads(msgs) {
  // объединение по ссылкам Message-ID (In-Reply-To, References), затем — по теме без «Re:» при общих участниках
  const parent = new Map();
  const find = k => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  const union = (a, b) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const node = m => m.folder + '#' + m.uid;
  const byMsgId = new Map();
  msgs.forEach(m => { parent.set(node(m), node(m)); if (m.messageId) { if (byMsgId.has(m.messageId)) union(node(m), byMsgId.get(m.messageId)); else byMsgId.set(m.messageId, node(m)); } });
  msgs.forEach(m => { [m.inReplyTo].concat(m.refs || []).forEach(id => { if (id && byMsgId.has(id)) union(node(m), byMsgId.get(id)); }); });
  const bySubj = new Map();
  msgs.forEach(m => { const s = normSubject(m.subject); if (s.length < 3) return; if (!bySubj.has(s)) bySubj.set(s, []); bySubj.get(s).push(m); });
  const people = m => new Set((m.from || []).concat(m.to || []).map(a => a.address).filter(Boolean));
  bySubj.forEach(list => {
    if (list.length < 2 || !list.some(m => hasReplyPrefix(m.subject) || m.inReplyTo)) return;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = people(list[i]), b = people(list[j]);
      let common = 0; a.forEach(x => { if (b.has(x)) common++; });
      if (common >= 2 || (common >= 1 && (hasReplyPrefix(list[i].subject) || hasReplyPrefix(list[j].subject)))) union(node(list[i]), node(list[j]));
    }
  });
  const groups = new Map();
  msgs.forEach(m => { const r = find(node(m)); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(m); });
  return Array.from(groups.values()).map(list => list.sort((a, b) => a.date.localeCompare(b.date) || a.uid - b.uid));
}
const THREAD_EXTRA = { '\\Inbox': true, '\\Archive': true, null: true };
async function threadsOf(client, email, folder) {
  const own = await folderMeta(client, email, folder);
  const folders = await foldersOf(client, email);
  const cur = folders.find(f => f.path === folder) || {};
  let extra = [];
  // в цепочки входящих добавляем свои ответы из «Отправленных» (как в веб-почте)
  const sent = folders.find(f => f.special === '\\Sent');
  if (sent && sent.path !== folder && (THREAD_EXTRA[cur.special] || !cur.special)) { try { extra = await folderMeta(client, email, sent.path); } catch (e) { extra = []; } }
  return buildThreads(own.concat(extra));
}
async function snippetsFor(client, email, folder, metas) {
  // превью для писем одной папки (та же логика, что в списке)
  const lock = await client.getMailboxLock(folder, { readOnly: true });
  try {
    const mb = client.mailbox;
    const key = uid => mailSnippetKey(email, mb, uid);
    const groups = new Map();
    metas.forEach(it => {
      const cached = snippetCache.get(key(it.uid));
      if (cached !== undefined) { it.snippet = cached; return; }
      if (!it.part) { it.snippet = ''; return; }
      const k = it.part.part || '1';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    });
    for (const [k, list] of groups) {
      const byUid = new Map(list.map(it => [it.uid, it]));
      try {
        for await (const m of client.fetch(list.map(it => it.uid).join(','), { uid: true, bodyParts: [{ key: k, start: 0, maxLength: SNIPPET_BYTES }] }, { uid: true })) {
          const it = byUid.get(m.uid);
          if (!it || !m.bodyParts) continue;
          const buf = m.bodyParts.values().next().value;
          it.snippet = buf ? decodePart(buf, it.part, buf.length < SNIPPET_BYTES) : '';
          snippetCache.set(key(it.uid), it.snippet);
        }
      } catch (e) { /* без превью */ }
    }
    if (snippetCache.size > 20000) snippetCache.clear();
    metas.forEach(it => { if (it.snippet === undefined) it.snippet = ''; });
  } finally { lock.release(); }
}
async function listThreads(client, email, folder, page, q, filter) {
  const threads = await threadsOf(client, email, folder);
  let match = null;
  const crit = Object.assign({}, FILTERS[filter] || {});
  if (q) { const s = String(q).slice(0, 100); crit.or = [{ subject: s }, { from: s }, { to: s }, { body: s }]; }
  if (Object.keys(crit).length) {
    const lock = await client.getMailboxLock(folder, { readOnly: true });
    try { match = new Set(client.mailbox.exists ? await client.search(crit, { uid: true }) : []); } finally { lock.release(); }
  }
  const mine = me => (me || []).map(a => a.address);
  let rows = threads.map(list => {
    const inFolder = list.filter(m => m.folder === folder);
    if (!inFolder.length) return null;
    if (match && !inFolder.some(m => match.has(m.uid))) return null;
    const lastHere = inFolder[inFolder.length - 1], last = list[list.length - 1];
    const senders = [];
    list.forEach(m => { const a = (m.from || [])[0]; if (!a) return; const nm = a.address === email ? 'я' : (a.name || a.address); if (senders.indexOf(nm) === -1) senders.push(nm); });
    return {
      uid: lastHere.uid, uids: inFolder.map(m => m.uid), count: list.length, subject: last.subject || lastHere.subject,
      from: lastHere.from, to: lastHere.to, participants: senders, date: last.date,
      seen: inFolder.every(m => m.seen), flagged: inFolder.some(m => m.flagged), answered: list.some(m => m.answered) || list.some(m => m.folder !== folder),
      attachments: list.some(m => m.attachments), important: list.some(m => m.important), draft: lastHere.draft, __meta: lastHere
    };
  }).filter(Boolean);
  rows.sort((a, b) => b.date.localeCompare(a.date) || b.uid - a.uid);
  const total = rows.length;
  rows = rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  await snippetsFor(client, email, folder, rows.map(r => r.__meta));
  rows.forEach(r => { r.snippet = r.__meta.snippet || ''; delete r.__meta; });
  return { total, page, pageSize: PAGE_SIZE, items: rows, threads: true };
}
async function threadMembers(client, email, folder, uid) {
  const threads = await threadsOf(client, email, folder);
  const list = threads.find(l => l.some(m => m.folder === folder && m.uid === uid)) || [];
  const byFolder = new Map();
  list.forEach(m => { if (!byFolder.has(m.folder)) byFolder.set(m.folder, []); byFolder.get(m.folder).push(m); });
  for (const [f, ms] of byFolder) await snippetsFor(client, f, ms);
  return list.map(m => ({ folder: m.folder, uid: m.uid, subject: m.subject, from: m.from, to: m.to, date: m.date, seen: m.seen, flagged: m.flagged,
    attachments: m.attachments, important: m.important, snippet: m.snippet || '', sent: m.folder !== folder }));
}

// ---------- связь с NocoBase: служебная учётка ----------
let nbServiceToken = null;
async function nbServiceCall(pathName, body, method = 'POST') {
  if (!env.NB_SERVICE_USER || !env.NB_SERVICE_PASSWORD) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!nbServiceToken) {
      const r = await fetch(NB_URL + '/api/auth:signIn', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Authenticator': 'basic' },
        body: JSON.stringify({ account: env.NB_SERVICE_USER, password: env.NB_SERVICE_PASSWORD }) });
      const j = await r.json().catch(() => null);
      nbServiceToken = j && j.data && j.data.token;
      if (!nbServiceToken) { console.error('nocobase service sign-in failed'); return null; }
    }
    const options = { method, headers: { 'X-Authenticator': 'basic', Authorization: 'Bearer ' + nbServiceToken } };
    if (method !== 'GET') { options.headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(body); }
    const r = await fetch(NB_URL + '/api/' + pathName, options);
    if (r.status === 401) { nbServiceToken = null; continue; }
    const nt = r.headers.get('x-new-token'); if (nt) nbServiceToken = nt;
    if (method === 'GET') return r.ok ? r.json().catch(() => null) : false;
    return r.ok;
  }
  return false;
}
async function notifyUser(userId, title, text, url) {
  try { await nbServiceCall('mail_notifications:create', { user_id: userId, title: title.slice(0, 250), text: text.slice(0, 1000), url: url }); }
  catch (e) { console.error('notify', e.message); }
}

// ---------- новые письма: раз в минуту проверяем «Входящие» подключённых ящиков ----------
const unreadNow = new Map();   // email -> { unseen, at }
async function checkInbox(email) {
  const st = loadState()[email] || {};
  if (!st.userId) return;
  await withImap(email, async c => {
    const inbox = (await foldersOf(c, email)).find(f => f.special === '\\Inbox');
    const p = inbox ? inbox.path : 'INBOX';
    const s = await c.status(p, { uidNext: true, uidValidity: true, unseen: true });
    unreadNow.set(email, { unseen: s.unseen || 0, at: Date.now() });
    // о новых письмах в колокольчик не пишем (10-07, решение владельца): только счётчик у пункта «Почта» через /unread
  });
}
async function inboxLoop() {
  for (const email of Object.keys(loadCreds())) {
    if (!mailEnabled(email)) continue;
    try { await checkInbox(email); } catch (e) { if (e.code !== 'BAD_PASSWORD') console.error('inbox check', email, e.code || e.message); }
  }
}
setInterval(inboxLoop, 60 * 1000);
setTimeout(inboxLoop, 10 * 1000);

// ---------- отложенная отправка ----------
const SCHED_DIR = path.join(DATA_DIR, 'scheduled');
function schedList(email) {
  let files = [];
  try { files = fs.readdirSync(SCHED_DIR).filter(f => f.endsWith('.json')); } catch (e) { return []; }
  return files.map(f => { try { return JSON.parse(fs.readFileSync(path.join(SCHED_DIR, f), 'utf8')); } catch (e) { return null; } })
    .filter(j => j && (!email || j.email === email)).sort((a, b) => a.sendAt.localeCompare(b.sendAt));
}
function schedSave(job) { fs.mkdirSync(SCHED_DIR, { recursive: true }); const f = path.join(SCHED_DIR, job.id + '.json'); fs.writeFileSync(f + '.tmp', JSON.stringify(job), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
function schedDelete(id) { try { fs.unlinkSync(path.join(SCHED_DIR, String(id).replace(/[^a-f0-9]/g, '') + '.json')); } catch (e) { /* уже нет */ } }
async function deliver(email, raw, rcpt, replyTo, forward) {
  await transportFor(email).sendMail({ envelope: { from: boxAddr(email), to: rcpt }, raw: raw });
  await withImap(email, async c => {
    const sent = await specialPath(c, email, '\\Sent');
    if (sent) { try { await c.append(sent, raw, ['\\Seen']); } catch (e) { /* письмо ушло, копия не сохранилась */ } }
    if (replyTo && replyTo.folder && replyTo.uid) {
      const lock = await c.getMailboxLock(replyTo.folder);
      try { await c.messageFlagsAdd(String(replyTo.uid), [forward ? '$Forwarded' : '\\Answered'], { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); }
    }
  });
}
let schedBusy = false;
async function schedLoop() {
  if (schedBusy) return;
  schedBusy = true;
  try {
    const now = new Date().toISOString();
    for (const job of schedList(null)) {
      if (job.sendAt > now) continue;
      try {
        await deliver(job.email, Buffer.from(job.raw, 'base64'), job.rcpt, job.replyTo, job.forward);
        schedDelete(job.id);
        console.log(new Date().toISOString(), 'scheduled sent', job.email, job.id);
      } catch (e) {
        job.attempts = (job.attempts || 0) + 1;
        job.lastError = String(e.response || e.message || e).slice(0, 300);
        if (job.attempts >= 5) {
          // не получилось — возвращаем в черновики и сообщаем
          try { await withImap(job.email, async c => { const d = await specialPath(c, job.email, '\\Drafts'); if (d) await c.append(d, Buffer.from(job.raw, 'base64'), ['\\Seen', '\\Draft']); }); } catch (e2) { /* ignore */ }
          schedDelete(job.id);
          const st = loadState()[job.email] || {};
          if (st.userId) await notifyUser(st.userId, 'Отложенное письмо не отправлено', '«' + (job.subject || 'без темы') + '» вернулось в черновики: ' + job.lastError, '/admin/' + (env.NB_MAIL_PAGE || 'mailpage01'));
        } else { job.sendAt = new Date(Date.now() + job.attempts * 2 * 60000).toISOString(); schedSave(job); }
        console.error('scheduled send failed', job.email, job.id, job.lastError);
      }
    }
  } finally { schedBusy = false; }
}
setInterval(schedLoop, 30 * 1000);

// ---------- звонки мессенджера: сигнализация и ключи TURN ----------
// Браузер держит поток /rtc/stream (text/event-stream, авторизация заголовком — токен не попадает в логи прокси),
// события звонка (вызов, ответ, SDP, ICE) шлёт POST /rtc/send адресатам-пользователям NocoBase. Медиа идёт напрямую
// между браузерами (WebRTC, шифруется DTLS-SRTP); если напрямую нельзя — через coturn на svc (/opt/coturn).
// Ключ TURN временный (12 ч): имя «срок:пользователь», пароль — HMAC-SHA1 общим секретом coturn (TURN_SECRET в .env).
const rtcStreams = new Map();   // userId → Set(res)
// Configured server-side origin only; user credentials are never sent through redirects.
function groupRequestsUrl() {
  const raw = env.CRM_GROUP_REQUESTS_URL || '';
  if (!raw) return null;
  try {
    const base = new URL(raw);
    if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) return null;
    return base.href.replace(/\/$/, '') + '/messenger/group-call-members';
  } catch { return null; }
}
const groupMembersUrl = groupRequestsUrl();
const groupCalls = createGroupCalls({
  ApiError, enabled: !!groupMembersUrl, push: rtcPush,
  async members(user, conversationId, token) {
    const url = conversationId < 0 ? groupMembersUrl.replace(/\/messenger\/group-call-members$/, '/meetings/call-roster') : groupMembersUrl;
    const response = await fetch(url, {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(3500),
      headers:{ Authorization:'Bearer ' + token, 'Content-Type':'application/json' },
      body:JSON.stringify({conversationId})
    }).catch(() => null);
    if (response && [401,403,404,409].includes(response.status)) return null;
    if (!response?.ok) throw new ApiError(503, 'GROUP_MEMBERS_UNAVAILABLE');
    const body = await response.json().catch(() => null);
    return body?.members;
  }
});
setInterval(groupCalls.sweep, 15000).unref();

const RTC_TYPES = ['ring', 'accept', 'decline', 'cancel', 'busy', 'join', 'offer', 'answer', 'ice', 'hangup', 'media'];
function rtcPush(uid, msg) {
  const set = rtcStreams.get(Number(uid)); if (!set || !set.size) return 0;
  const line = 'data: ' + JSON.stringify(msg) + '\n\n';
  for (const r of set) { try { r.write(line); } catch (e) { /* закрытый поток уберёт 'close' */ } }
  return set.size;
}
function rtcStream(req, res, user, origin, token) {
  res.writeHead(200, Object.assign({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' }, corsHeaders(origin)));
  res.write('retry: 3000\n\ndata: ' + JSON.stringify({ type: 'hello', me: user.userId }) + '\n\n');
  const uid = Number(user.userId);
  if (!rtcStreams.has(uid)) rtcStreams.set(uid, new Set());
  rtcStreams.get(uid).add(res);
  groupCalls.connection(uid, true);
  // открыл CRM, пока ему звонят — вызов приходит сразу
  for (const pr of rtcPending.values()) if (pr.to.get(uid) === 'ringing') {
    const replay = () => { if (!res.destroyed && pr.to.get(uid) === 'ringing' && rtcPending.get(pr.msg.call) === pr) {
      try { res.write('data: ' + JSON.stringify(pr.msg) + '\n\n'); } catch (e) { /* */ }
    }};
    if (pr.msg.data?.groupConvId < 0) groupCalls.status(user, pr.msg.data.groupConvId, token).then(replay).catch(() => {});
    else replay();
  }
  const ping = setInterval(function() { try { res.write(': ping\n\n'); } catch (e) { /* */ } }, 25000);
  req.on('close', function() { clearInterval(ping); const set = rtcStreams.get(uid); if (set) { set.delete(res); if (!set.size) { rtcStreams.delete(uid); groupCalls.connection(uid, false); } } });
}
// вызов ждёт человека до минуты: кто откроет CRM за это время — получит звонок; кто так и не ответил — «пропущенный» в колокольчик
const rtcPending = new Map();   // callId → { from, fromName, to: Map(uid → 'ringing'|'done'), msg, timer }
const RTC_RING_MS = 60000;
function mobileCallPush(pr, users, kind) {
  if (!env.CRM_CALL_PUSH_URL || (env.CRM_CALL_PUSH_SECRET || '').length < 32 || !users.length) return;
  const notice = {kind, users, id: pr.msg.call, video: Boolean(pr.msg.data?.video), expires: pr.expires};
  fetch(env.CRM_CALL_PUSH_URL, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
    headers: {Authorization: 'Bearer ' + env.CRM_CALL_PUSH_SECRET, 'Content-Type': 'application/json'},
    body: JSON.stringify(notice),
  }).then(response => {
    if (!response.ok) console.error('mobile call push HTTP', response.status);
  }).catch(() => console.error('mobile call push unavailable'));
}
function rtcFinish(callId) {
  const pr = rtcPending.get(callId); if (!pr) return;
  clearTimeout(pr.timer); rtcPending.delete(callId);
  mobileCallPush(pr, [...pr.to].filter(([, state]) => state === 'ringing').map(([uid]) => uid), 'stop');
  for (const [uid, st] of pr.to) if (st === 'ringing') {
    rtcPush(uid, { type: 'cancel', call: callId, from: pr.from, fromName: pr.fromName });
    notifyUser(uid, 'Пропущенный звонок', pr.fromName + (pr.msg.data && pr.msg.data.video ? ' — видеозвонок' : ' — звонок'), '/admin/msgspage01');
  }
}
const groupRingInFlight = new Set(), groupRingIdsInFlight = new Set();
async function rtcSend(user, b, token) {
  const type = String(b.type || '');
  if (RTC_TYPES.indexOf(type) === -1) throw new ApiError(400, 'BAD_TYPE');
  const me = Number(user.userId);
  let to = [...new Set(uidList(b.to))].filter(u => Number.isSafeInteger(u) && u !== me);
  if (to.length >= GROUP_CALL_LIMIT) throw new ApiError(400, 'GROUP_CALL_LIMIT');
  const call = String(b.call || '');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(call)) throw new ApiError(400, 'BAD_CALL');
  const pr = rtcPending.get(call);
  if (type === 'ring') {
    if (pr) return {delivered: {}};
    if (groupRingIdsInFlight.has(call) || groupCalls.reserved(call)) throw new ApiError(409, 'CALL_ID_IN_USE');
    if ([...rtcPending.values()].some(pending => pending.from === me)) throw new ApiError(429, 'CALL_PENDING');
  }
  let data = b.data == null ? null : b.data, signalType = type;
  if (type === 'ring') {
    // Meeting identifiers cannot silently downgrade to the legacy unscoped call path.
    const meetingRoom = Number.isSafeInteger(data?.groupConvId) && data.groupConvId < 0;
    if (call.startsWith('meeting-') !== meetingRoom || (meetingRoom && (!groupMembersUrl || data.groupRejoinV !== 1)))
      throw new ApiError(404, 'GROUP_CALL_UNAVAILABLE');
    if (groupRingInFlight.has(me)) throw new ApiError(429, 'CALL_PENDING');
    if (groupMembersUrl && data?.groupRejoinV === 1) {
      groupRingInFlight.add(me); groupRingIdsInFlight.add(call);
      try {
        const enhanced = await groupCalls.ring(user, call, to, data, token);
        data = enhanced || { ...data, groupConvId:null, groupRejoinV:0 };
      } finally { groupRingInFlight.delete(me); groupRingIdsInFlight.delete(call); }
    } else if (data?.groupRejoinV === 1 || data?.groupConvId != null) {
      data = { ...data, groupConvId:null, groupRejoinV:0 };
    }
  } else {
    const scoped = await groupCalls.signal(user, call, to, type, data, token);
    if (scoped) { to = scoped.to; data = scoped.data; signalType = scoped.type || type; }
    else if (call.startsWith('meeting-')) throw new ApiError(409, 'GROUP_CALL_ENDED');
  }
  const msg = { type:signalType, call, from:me, fromName:user.name, data };
  const delivered = {};
  to.forEach(function(u) { delivered[u] = rtcPush(u, msg); });
  if (type === 'ring') {
    const expires = Date.now() + RTC_RING_MS;
    const pending = {from: me, fromName: user.name, to: new Map(to.map(u => [u, 'ringing'])),
      msg, expires, timer: setTimeout(() => rtcFinish(call), RTC_RING_MS)};
    rtcPending.set(call, pending);
    mobileCallPush(pending, to, 'ring');
  } else if (pr && ['join', 'decline', 'busy'].includes(type) && pr.to.get(me) === 'ringing') {
    pr.to.set(me, 'done');
    mobileCallPush(pr, [me], 'stop');
    if ([...pr.to.values()].every(state => state === 'done')) {
      clearTimeout(pr.timer);
      rtcPending.delete(call);
    }
  }
  else if (pr && pr.from === me && (type === 'cancel' || type === 'hangup')) rtcFinish(call);
  return { delivered: delivered };
}
function rtcIce(user) {
  const host = env.TURN_HOST || 'crm.ykinvest.ru', servers = [{ urls: ['stun:' + host + ':3478'] }];
  if (env.TURN_SECRET) {
    const username = (Math.floor(Date.now() / 1000) + 12 * 3600) + ':' + user.userId;
    const credential = crypto.createHmac('sha1', env.TURN_SECRET).update(username).digest('base64');
    servers.push({ urls: ['turn:' + host + ':3478?transport=udp', 'turn:' + host + ':3478?transport=tcp'], username: username, credential: credential });
  }
  return { iceServers: servers };
}

// ---------- HTTP ----------
function send(res, status, obj, origin) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  Object.assign(headers, corsHeaders(origin));
  res.writeHead(status, headers);
  res.end(JSON.stringify(obj));
}
function corsHeaders(origin) {
  if (!origin || !ORIGINS.includes(origin)) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Filename', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600', 'Access-Control-Expose-Headers': 'Content-Disposition' };
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new ApiError(413, 'TOO_LARGE', 'Файл больше 25 МБ')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit = 8 * 1024 * 1024) { const b = await readBody(req, limit); try { return b.length ? JSON.parse(b.toString('utf8')) : {}; } catch (e) { throw new ApiError(400, 'BAD_JSON'); } }
function uidList(v) { return [].concat(v || []).map(Number).filter(n => n > 0); }

function requireMailboxAccess(user) { if (user.readOnly) throw new ApiError(403, 'READ_ONLY', 'Режим просмотра CRM не включает почту и переписки'); }

// Metadata for first paint, only after the same availability checks as
// the standalone routes. Never opens IMAP or returns credentials.
function mailBootstrap(user, requested) {
  requireMailboxAccess(user);
  const { boxes } = boxesList(user);
  const selected = boxes.find(b => !b.primary && b.email === requested);
  const box = selected?.email || '';
  const email = boxKey(user, box);
  if ((loadState()[email] || {}).userId !== user.userId) patchState(email, { userId: user.userId });
  const me = { email: boxAddr(email), name: user.name, configured: !!getPassword(email) };
  return { enabled: true, box, boxes, me, settings: me.configured ? publicMailSettings(email, user.name) : {},
    scheduled: me.configured ? publicMailSchedule(email) : [] };
}
const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders(origin)); return res.end(); }
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/health') return send(res, 200, { ok: true }, origin);
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    let user = await whoami(token);
    if (!user) throw new ApiError(401, 'NO_SESSION', 'Войдите в NocoBase заново');
    if ((p === '/api/availability' || p === '/api/bootstrap') && req.method === 'GET') {
      const code = user.readOnly ? 'READ_ONLY' : !mailEnabled(user.email) ? 'NOT_ENABLED' : null;
      if (p === '/api/availability' || code) return send(res, 200, { enabled: !code, code }, origin);
      return send(res, 200, mailBootstrap(user, url.searchParams.get('box')), origin);
    }
    if (p === '/api/unread' && req.method === 'GET' && !url.searchParams.has('box')
        && (user.readOnly || !mailEnabled(user.email))) {
      return send(res, 200, { unseen: 0, configured: false }, origin);
    }
    requireMailboxAccess(user);
    // звонки мессенджера — всем вошедшим (не только тем, кому включена почта)
    if (p === '/rtc/stream') return rtcStream(req, res, user, origin, token);
    if (p === '/rtc/send' && req.method === 'POST') return send(res, 200, await rtcSend(user, await readJson(req), token), origin);
    if (p === '/rtc/group/status' && req.method === 'POST') {
      const body = await readJson(req, 1024);
      return send(res, 200, await groupCalls.status(user, body?.conversationId, token), origin);
    }
    if (p === '/rtc/group/rejoin' && req.method === 'POST') {
      const body = await readJson(req, 1024);
      return send(res, 200, await groupCalls.rejoin(user, body?.conversationId, body?.call, token), origin);
    }
    if (p === '/rtc/ice') return send(res, 200, rtcIce(user), origin);
    if (!mailEnabled(user.email)) throw new ApiError(403, 'NOT_ENABLED', 'Почта для вашей учётной записи пока не подключена');
    if (p === '/api/boxes') {
      if (req.method === 'POST') { const b = await readJson(req); return send(res, 200, b.remove ? boxesRemove(user, b) : await boxesAdd(user, b), origin); }
      return send(res, 200, boxesList(user), origin);
    }
    const email = boxKey(user, url.searchParams.get('box'));
    user = Object.assign({}, user, { email: email });   // дальше «email» — ключ выбранного ящика (у основного — сам адрес)

    if ((loadState()[email] || {}).userId !== user.userId) patchState(email, { userId: user.userId });
    if (p === '/api/me') return send(res, 200, { email: boxAddr(email), name: user.name, configured: !!getPassword(email) }, origin);
    if (p === '/api/unread') {
      const u = unreadNow.get(email);
      if (u && Date.now() - u.at < 120000) return send(res, 200, { unseen: u.unseen }, origin);
      if (!getPassword(email)) return send(res, 200, { unseen: 0, configured: false }, origin);
      const n = await withImap(email, async c => { const inbox = (await foldersOf(c, email)).find(f => f.special === '\\Inbox'); const st = await c.status(inbox ? inbox.path : 'INBOX', { unseen: true }); return st.unseen || 0; });
      unreadNow.set(email, { unseen: n, at: Date.now() });
      return send(res, 200, { unseen: n }, origin);
    }
    if (p === '/api/threads') {
      const folder = url.searchParams.get('folder') || 'INBOX';
      const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
      const data = await withImap(email, c => listThreads(c, email, folder, page, url.searchParams.get('q') || '', url.searchParams.get('filter') || ''));
      return send(res, 200, data, origin);
    }
    if (p === '/api/thread') {
      const list = await withImap(email, c => threadMembers(c, email, url.searchParams.get('folder') || 'INBOX', Number(url.searchParams.get('uid'))));
      return send(res, 200, { members: list }, origin);
    }
    if (p === '/api/scheduled') return send(res, 200, { items: publicMailSchedule(email) }, origin);
    if ((p === '/api/scheduled/cancel' || p === '/api/scheduled/now') && req.method === 'POST') {
      const b = await readJson(req);
      const job = schedList(email).find(j => j.id === b.id);
      if (!job) throw new ApiError(404, 'NOT_FOUND', 'Письмо уже отправлено или отменено');
      if (p === '/api/scheduled/now') { job.sendAt = new Date().toISOString(); schedSave(job); setTimeout(schedLoop, 200); return send(res, 200, { ok: true }, origin); }
      schedDelete(job.id);
      const r = await withImap(email, async c => { const d = await specialPath(c, email, '\\Drafts'); return d ? c.append(d, Buffer.from(job.raw, 'base64'), ['\\Seen', '\\Draft']) : null; });
      return send(res, 200, { ok: true, draftUid: r && r.uid }, origin);
    }

    if (p === '/api/setup' && req.method === 'POST') {
      const b = await readJson(req);
      const pass = String(b.password || '');
      if (!pass) throw new ApiError(400, 'EMPTY', 'Введите пароль');
      const c = newClient(email, pass);
      try { await c.connect(); await c.logout(); }
      catch (e) { if (isAuthError(e)) throw new ApiError(401, 'BAD_PASSWORD', 'Пароль не подошёл'); throw new ApiError(502, 'IMAP_DOWN', 'Почтовый сервер не отвечает'); }
      setPassword(email, pass);
      const e = pool.get(email); if (e && e.client) { e.client.logout().catch(() => {}); e.client = null; }
      console.log(new Date().toISOString(), 'setup', email);
      return send(res, 200, { ok: true }, origin);
    }

    if (p === '/api/folders') {
      const list = await withImap(email, c => foldersOf(c, email, true));
      const ib = list.find(f => f.special === '\\Inbox');
      if (ib) unreadNow.set(email, { unseen: ib.unseen, at: Date.now() });   // счётчик в меню сразу видит прочитанные
      return send(res, 200, { folders: list }, origin);
    }
    if (p === '/api/messages') {
      const folder = url.searchParams.get('folder') || 'INBOX';
      const page = Math.max(0, Number(url.searchParams.get('page')) || 0);
      const data = await withImap(email, c => listMessages(c, email, folder, page, url.searchParams.get('q') || '', url.searchParams.get('filter') || ''));
      return send(res, 200, data, origin);
    }
    if (p === '/api/message') {
      const data = await withImap(email, c => readMessage(c, url.searchParams.get('folder') || 'INBOX', Number(url.searchParams.get('uid'))));
      return send(res, 200, data, origin);
    }
    if (p === '/api/attachment') {
      const idx = Number(url.searchParams.get('idx'));
      const parsed = await withImap(email, c => fetchParsed(c, url.searchParams.get('folder') || 'INBOX', Number(url.searchParams.get('uid'))));
      const a = (parsed.attachments || [])[idx];
      if (!a) throw new ApiError(404, 'NOT_FOUND', 'Вложение не найдено');
      const headers = Object.assign({ 'Content-Type': a.contentType || 'application/octet-stream', 'Content-Length': a.content.length,
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(a.filename || 'file'), 'Cache-Control': 'no-store' }, corsHeaders(origin));
      res.writeHead(200, headers);
      return res.end(a.content);
    }
    if (p === '/api/settings') {
      if (req.method === 'POST') { const b = await readJson(req); return send(res, 200, { settings: saveSettings(email, b) }, origin); }
      return send(res, 200, { settings: publicMailSettings(email, user.name) }, origin);
    }
    if (p === '/api/source') {
      const raw = await withImap(email, async c => {
        const lock = await c.getMailboxLock(url.searchParams.get('folder') || 'INBOX', { readOnly: true });
        try {
          const dl = await c.download(String(Number(url.searchParams.get('uid'))), undefined, { uid: true, maxBytes: 3 * 1024 * 1024 });
          if (!dl || !dl.content) throw new ApiError(404, 'NOT_FOUND', 'Письмо не найдено');
          const chunks = []; for await (const ch of dl.content) chunks.push(ch);
          return Buffer.concat(chunks);
        } finally { lock.release(); }
      });
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }, corsHeaders(origin)));
      return res.end(raw);
    }
    if (p === '/api/attachments.zip') {
      const parsed = await withImap(email, c => fetchParsed(c, url.searchParams.get('folder') || 'INBOX', Number(url.searchParams.get('uid'))));
      const atts = (parsed.attachments || []).filter(a => !(a.contentDisposition === 'inline' && a.contentId));
      if (!atts.length) throw new ApiError(404, 'NOT_FOUND', 'В письме нет вложений');
      res.writeHead(200, Object.assign({ 'Content-Type': 'application/zip', 'Cache-Control': 'no-store',
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent('Вложения.zip') }, corsHeaders(origin)));
      const zip = new ZipArchive({ zlib: { level: 6 } });
      zip.pipe(res);
      const used = new Set();
      atts.forEach((a, i) => {
        let name = (a.filename || ('вложение-' + (i + 1))).replace(/[\\/]/g, '_');
        while (used.has(name)) name = name.replace(/(\.[^.]*)?$/, ' (' + (i + 1) + ')$1');
        used.add(name);
        zip.append(a.content, { name: name });
      });
      await zip.finalize();
      return;
    }
    if (p === '/api/markall' && req.method === 'POST') {
      const b = await readJson(req);
      await withImap(email, async c => {
        const lock = await c.getMailboxLock(b.folder || 'INBOX');
        try { if (c.mailbox.exists) await c.messageFlagsAdd('1:*', ['\\Seen']); } finally { lock.release(); }
      });
      return send(res, 200, { ok: true }, origin);
    }
    if (p === '/api/empty' && req.method === 'POST') {
      // «Очистить» — только для корзины и спама, как в веб-почте
      const b = await readJson(req);
      await withImap(email, async c => {
        const f = (await foldersOf(c, email, true)).find(x => x.path === b.folder);
        if (!f || (f.special !== '\\Trash' && f.special !== '\\Junk')) throw new ApiError(400, 'NOT_ALLOWED', 'Очистить можно только корзину и спам');
        const lock = await c.getMailboxLock(f.path);
        try { if (c.mailbox.exists) await c.messageDelete('1:*'); } finally { lock.release(); }
      });
      return send(res, 200, { ok: true }, origin);
    }
    if (p.startsWith('/api/folder/') && req.method === 'POST') {
      const b = await readJson(req);
      await withImap(email, async c => {
        const folders = await foldersOf(c, email, true);
        const name = String(b.name || '').trim().replace(/[\/\\*%]/g, ' ').slice(0, 80);
        if (p === '/api/folder/create') {
          if (!name) throw new ApiError(400, 'EMPTY', 'Введите название папки');
          if (folders.some(f => f.name.toLowerCase() === name.toLowerCase())) throw new ApiError(400, 'EXISTS', 'Такая папка уже есть');
          await c.mailboxCreate(name);
        } else {
          const f = folders.find(x => x.path === b.path);
          if (!f) throw new ApiError(404, 'NOT_FOUND', 'Папка не найдена');
          if (f.special) throw new ApiError(400, 'SYSTEM', 'Системную папку нельзя ' + (p === '/api/folder/rename' ? 'переименовать' : 'удалить'));
          if (p === '/api/folder/rename') { if (!name) throw new ApiError(400, 'EMPTY', 'Введите название папки'); await c.mailboxRename(f.path, name); }
          else if (p === '/api/folder/delete') {
            // письма из удаляемой папки — в корзину, чтобы ничего не пропало
            const trash = await specialPath(c, email, '\\Trash');
            if (trash && f.total) { const lock = await c.getMailboxLock(f.path); try { await c.messageMove('1:*', trash); } finally { lock.release(); } }
            await c.mailboxDelete(f.path);
          } else throw new ApiError(404, 'NOT_FOUND', 'Нет такого адреса');
        }
        folderCache.delete(email);
      });
      return send(res, 200, { ok: true }, origin);
    }
    if (p === '/api/flags' && req.method === 'POST') {
      const b = await readJson(req);
      await withImap(email, async c => {
        const lock = await c.getMailboxLock(b.folder || 'INBOX');
        try {
          const set = uidList(b.uids).join(',');
          if (!set) return;
          if (b.add && b.add.length) await c.messageFlagsAdd(set, b.add, { uid: true });
          if (b.remove && b.remove.length) await c.messageFlagsRemove(set, b.remove, { uid: true });
        } finally { lock.release(); }
      });
      return send(res, 200, { ok: true }, origin);
    }
    if ((p === '/api/move' || p === '/api/delete' || p === '/api/spam') && req.method === 'POST') {
      const b = await readJson(req);
      await withImap(email, async c => {
        const set = uidList(b.uids).join(',');
        if (!set) return;
        let to = b.to;
        if (p === '/api/spam') to = await specialPath(c, email, '\\Junk');
        const trash = await specialPath(c, email, '\\Trash');
        const lock = await c.getMailboxLock(b.folder || 'INBOX');
        try {
          if (p === '/api/delete') {
            if (!trash || trash === b.folder) await c.messageDelete(set, { uid: true });
            else await c.messageMove(set, trash, { uid: true });
          } else {
            if (!to) throw new ApiError(400, 'NO_TARGET', 'Нет такой папки');
            await c.messageMove(set, to, { uid: true });
          }
        } finally { lock.release(); }
      });
      return send(res, 200, { ok: true }, origin);
    }
    if (p === '/api/upload' && req.method === 'POST') {
      return send(res, 200, await storeUpload(req, email), origin);
    }
    if ((p === '/api/send' || p === '/api/draft') && req.method === 'POST') {
      const b = await readJson(req);
      const result = await withImap(email, async c => {
        const m = await composeMail(user, b, c);
        if (p === '/api/send' && b.sendAt) {
          if (!m.rcpt.length) throw new ApiError(400, 'NO_RCPT', 'Укажите получателя');
          const at = new Date(b.sendAt);
          if (isNaN(at) || at.getTime() < Date.now() + 30000) throw new ApiError(400, 'BAD_TIME', 'Время отправки должно быть в будущем');
          const job = { id: crypto.randomBytes(10).toString('hex'), email: email, sendAt: at.toISOString(), raw: m.raw.toString('base64'), rcpt: m.rcpt,
            subject: String(b.subject || ''), to: cleanAddrs(b.to).concat(cleanAddrs(b.cc)), replyTo: b.replyTo || null, forward: !!b.forward, createdAt: new Date().toISOString() };
          schedSave(job);
          if (b.draftUid) { const drafts = await specialPath(c, email, '\\Drafts'); if (drafts) { const lock = await c.getMailboxLock(drafts); try { await c.messageDelete(String(b.draftUid), { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); } } }
          return { scheduled: job.id, sendAt: job.sendAt };
        }
        if (p === '/api/send') {
          if (!m.rcpt.length) throw new ApiError(400, 'NO_RCPT', 'Укажите получателя');
          try { await transportFor(email).sendMail({ envelope: { from: boxAddr(email), to: m.rcpt }, raw: m.raw }); }
          catch (e) { console.error('send', email, e.message); throw new ApiError(502, 'SMTP', 'Письмо не отправлено: ' + (e.response || e.message)); }
          const sent = await specialPath(c, email, '\\Sent');
          if (sent) { try { await c.append(sent, m.raw, ['\\Seen']); } catch (e) { /* письмо ушло, копия не сохранилась */ } }
          if (b.replyTo && b.replyTo.folder && b.replyTo.uid) {
            const lock = await c.getMailboxLock(b.replyTo.folder);
            try { await c.messageFlagsAdd(String(b.replyTo.uid), [b.forward ? '$Forwarded' : '\\Answered'], { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); }
          }
        } else {
          const drafts = await specialPath(c, email, '\\Drafts');
          if (!drafts) throw new ApiError(400, 'NO_DRAFTS', 'Нет папки «Черновики»');
          const r = await c.append(drafts, m.raw, ['\\Seen', '\\Draft']);
          if (b.draftUid) { const lock = await c.getMailboxLock(drafts); try { await c.messageDelete(String(b.draftUid), { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); } }
          return { draftUid: r && r.uid };
        }
        if (b.draftUid) {
          const drafts = await specialPath(c, email, '\\Drafts');
          if (drafts) { const lock = await c.getMailboxLock(drafts); try { await c.messageDelete(String(b.draftUid), { uid: true }); } catch (e) { /* ignore */ } finally { lock.release(); } }
        }
        return {};
      });
      (b.attachments || []).forEach(id => uploads.delete(id));
      return send(res, 200, Object.assign({ ok: true }, result), origin);
    }
    throw new ApiError(404, 'NOT_FOUND', 'Нет такого адреса');
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(new Date().toISOString(), p, e.code || '', e.message);
    if (!res.headersSent) send(res, status, { error: e.code || 'ERROR', message: e.status ? e.message : 'Ошибка почтового сервиса' }, origin);
  }
});
server.listen(PORT, () => console.log('mail service on', PORT));
