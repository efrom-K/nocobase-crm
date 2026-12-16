// Тесты загрузки данных вкладок (этап 2): мессенджер, дашборд, реестр.
// Проверяют:
//  1. Синтаксис messenger.js (vm.Script).
//  2. loadMyConversations: идентичность результатов старого (двойной filter) и нового
//     (один проход) алгоритмов на синтетических данных реальной формы API + структурные
//     инварианты (members/others/unread/lastMessage/порядок).
//  3. dashboard.js: crmCanRequest-гейт и Promise.all сохранены (нет новых сетевых вызовов).
//  4. registry-tabs.js: initColumnSettings опрашивает models с задержкой 50ms,
//     но не более 300 попыток (ограничение сохранено).
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');

let failures = 0;
function check(name, cond, info) {
  if (cond) console.log('OK   ' + name);
  else { console.log('FAIL ' + name + (info ? ' — ' + info : '')); failures++; }
}

// ---------- 1. синтаксис ----------
const src = fs.readFileSync(path.join(ROOT, 'src/messenger.js'), 'utf8');
try {
  new vm.Script(src, { filename: 'messenger.js' });
  check('messenger.js: синтаксис', true);
} catch (e) {
  check('messenger.js: синтаксис', false, e.message);
}
for (const f of ['dashboard.js', 'registry-tabs.js', '_crm-permissions.js', '_crm-mobile.js']) {
  const s = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
  try {
    new vm.Script(s, { filename: f });
    check(f + ': синтаксис', true);
  } catch (e) {
    check(f + ': синтаксис', false, e.message);
  }
}

// ---------- 2. loadMyConversations: старый vs новый ----------
const fnSrc = src.match(/async function loadMyConversations\([^)]*\) \{[\s\S]*?\n\}\n/);
check('messenger.js: loadMyConversations найден', !!fnSrc);

function makeData(C, N, M) {
  const users = Array.from({ length: N }, (_, i) => ({ id: i + 1, user_name: 'user' + i, photo: i % 3 === 0 ? '/a' + i + '.png' : null }));
  const me = users[0];
  const conversations = [];
  const members = [];
  const messages = [];
  let mid = 1;
  for (let c = 1; c <= C; c++) {
    const K = 1 + (c % Math.max(1, N - 1));
    const uniq = [me];
    for (let k = 0; k < K; k++) uniq.push(users[2 + ((c * 7 + k * 3) % Math.max(1, N - 2))]);
    const set = [...new Set(uniq)];
    for (const u of set) members.push({ conversation_id: c, user_id: u.id, user: u });
    conversations.push({
      membership: { conversation_id: c, last_read_at: '2026-01-0' + (1 + (c % 5)) + 'T00:00:00.000Z' },
      is_group: c % 3 === 0,
      name: 'Group ' + c,
      avatar: c % 7 === 0 ? { url: '/av' + c + '.png' } : null,
    });
    for (let i = 0; i < Math.floor(M / C); i++) {
      messages.push({
        id: mid++, conversation_id: c, author_id: set[(i + c) % set.length].id,
        created_at: '2026-06-' + String(1 + ((c + i) % 28)).padStart(2, '0') + 'T' + String(i % 24).padStart(2, '0') + ':00:00.000Z',
      });
    }
  }
  for (let i = 0; i < Math.max(1, Math.floor(M * 0.05)); i++) {
    messages.push({ id: mid++, conversation_id: 1 + (i % C), author_id: 2 + (i % (N - 1)), created_at: '2026-12-15T10:00:00.000Z' });
  }
  return { conversations, members, messages, me };
}

// старый алгоритм (эталон, скопирован из git-истории до правки)
function oldAlgo(d, meId) {
  const { conversations, members: allMembers, messages: msgs } = d;
  const lastMsgByConv = {};
  msgs.forEach(function (m) {
    if (!lastMsgByConv[m.conversation_id]) lastMsgByConv[m.conversation_id] = m;
  });
  return conversations.map(function (conv) {
    const mem = conv.membership;
    const members = allMembers.filter(function (x) { return x.conversation_id === mem.conversation_id; });
    const others = members.filter(function (x) { return x.user_id !== meId; });
    let title;
    if (conv.is_group) title = conv.name || 'Группа';
    else title = others.length ? userLabel(others[0].user) : 'Личный чат';
    const last = lastMsgByConv[mem.conversation_id];
    const lastReadAt = mem.last_read_at ? new Date(mem.last_read_at) : new Date(0);
    const unread = msgs.filter(function (m) {
      return m.conversation_id === mem.conversation_id && m.author_id !== meId && new Date(m.created_at) > lastReadAt;
    }).length;
    return { id: mem.conversation_id, title, is_group: conv.is_group, photo: conv.avatar ? conv.avatar.url : null, members, others, lastMessage: last, lastReadAt: mem.last_read_at, unread };
  });
}
// новый алгоритм — исполняем код из messenger.js (то же тело, что и в файле)
function newAlgo(d, meId, userLabelFn) {
  const fn = new Function('state', 'messengerRequest', 'userLabel', fnSrc[0] + '\nreturn loadMyConversations;');
  const state = { currentUser: { id: meId }, conversations: [] };
  const load = fn(state, async () => d, userLabelFn);
  // синхронный прогон: подменяем messengerRequest на resolve
  const p = load();
  // await не может быть синхронным — используем обёртку
  return p.then(() => state.conversations);
}
function userLabel(u) { return u ? u.user_name : ''; }
function canon(list) {
  return list.slice().sort((a, b) => a.id - b.id).map(c => ({
    id: c.id, title: c.title, is_group: c.is_group, photo: c.photo,
    members: c.members.map(m => m.user_id).sort((a, b) => a - b),
    others: c.others.map(o => o.user_id).sort((a, b) => a - b),
    last: c.lastMessage && c.lastMessage.id,
    lastReadAt: c.lastReadAt, unread: c.unread,
  }));
}

(async () => {
  for (const [C, N, M] of [[5, 10, 50], [50, 20, 2000], [200, 50, 20000]]) {
    const d = makeData(C, N, M);
    const meId = d.me.id;
    const oldList = oldAlgo(JSON.parse(JSON.stringify(d)), meId);
    const newList = await newAlgo(JSON.parse(JSON.stringify(d)), meId, userLabel);
    const a = JSON.stringify(canon(oldList));
    const b = JSON.stringify(canon(newList));
    check(`loadMyConversations идентичен (C=${C},N=${N},M=${M})`, a === b, a.slice(0, 150) + ' vs ' + b.slice(0, 150));

    // инварианты нового списка
    const byId = new Map(newList.map(c => [c.id, c]));
    let okInv = true;
    for (const c of newList) {
      const conv = d.conversations.find(x => x.membership.conversation_id === c.id);
      if (!conv) { okInv = false; break; }
      if (c.members.length !== d.members.filter(m => m.conversation_id === c.id).length) { okInv = false; break; }
      if (c.others.some(o => o.user_id === meId)) { okInv = false; break; }
      if (c.lastMessage && !c.lastMessage.conversation_id) { okInv = false; break; }
      // unread: все сообщения других после last_read_at
      const expected = d.messages.filter(m => m.conversation_id === c.id && m.author_id !== meId && new Date(m.created_at) > new Date(conv.membership.last_read_at || 0)).length;
      if (c.unread !== expected) { okInv = false; break; }
    }
    check(`инварианты списка (C=${C})`, okInv);
    // порядок: по убыванию lastMessage.created_at
    const times = newList.map(c => c.lastMessage ? new Date(c.lastMessage.created_at).getTime() : 0);
    const sorted = times.every((t, i) => i === 0 || times[i - 1] >= t);
    check(`порядок по убыванию времени (C=${C})`, sorted);
  }

  // ---------- 3. dashboard: без новых сетевых вызовов ----------
  const dash = fs.readFileSync(path.join(ROOT, 'src/dashboard.js'), 'utf8');
  check('dashboard: crmCanRequest-гейт сохранён', /crmCanRequest\(/.test(dash));
  const overview = dash.slice(dash.indexOf('async function loadDashData('), dash.indexOf('function dashIds('));
  check('dashboard: параллельны четыре чтения обзора, без дополнительных цен и участников', /Promise\.all/.test(overview)
    && (overview.match(/dashList\(/g) || []).length === 4 && !/contract_price_periods|contract_members/.test(overview));
  check('dashboard: refreshDashboard с флагом loading', /dashState\.loading/.test(dash));

  // ---------- 4. registry: ограничение опроса моделей ----------
  const reg = fs.readFileSync(path.join(ROOT, 'src/registry-tabs.js'), 'utf8');
  check('registry: опрос моделей ≤300 попыток', /300/.test(reg) && /colModels/.test(reg));
  check('registry: crmCanRequest в initColumnSettings', /crmCanRequest\('user_table_settings'/.test(reg));

  console.log(failures ? 'ИТОГ: ' + failures + ' провалов' : 'ИТОГ: все проверки пройдены');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error('ИТОГ: ошибка — ' + e.message); process.exit(1); });