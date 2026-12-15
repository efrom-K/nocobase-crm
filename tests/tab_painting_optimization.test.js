// Тесты для этапов оптимизации вкладок CRM (Этап 1).
// Запуск: node tests/tab_painting_optimization.test.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');

// ---------- 1. Синтаксис изменённых файлов ----------
for (const f of ['src/registry-tabs.js', 'src/_crm-mobile.js']) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  new vm.Script(src); // бросает исключение при ошибке синтаксиса
}
console.log('Syntax passed');

// ---------- 2. registry-tabs.js: перекраска только видимой таблицы ----------
const rt = fs.readFileSync(path.join(ROOT, 'src/registry-tabs.js'), 'utf8');

assert.ok(/function cmVisibleUid\(\)/.test(rt), 'cmVisibleUid: хелпер не найден');
assert.ok(/__cmRegistryTableUid\(window\.__activeRegistryTable \|\| TABLES\[0\]\)/.test(rt),
  'cmVisibleUid: не берёт активную таблицу из __activeRegistryTable');
assert.ok(/return TABLES\.indexOf\(uid\) !== -1 \? uid : null;/.test(rt),
  'cmVisibleUid: должен возвращать null для чужого/виртуального uid');

// paintNotifRows: строки таблицы — только по видимой таблице
const paintStart = rt.indexOf('function paintNotifRows()');
const paintEnd = rt.indexOf('async function refreshClosingCount()');
assert.ok(paintStart !== -1 && paintEnd > paintStart, 'paintNotifRows: не найден в исходнике');
const paintFn = rt.slice(paintStart, paintEnd);
assert.ok(/const uid = cmVisibleUid\(\);\s+if \(uid\) \{/.test(paintFn),
  'paintNotifRows: строки должны перекрашиваться только для видимой вкладки');
// в цикле перекраски строк (до блока счётчиков) не должно быть перебора TABLES
const rowsLoop = paintFn.slice(0, paintFn.indexOf('TABLES.forEach'));
assert.ok(!/TABLES\.forEach/.test(rowsLoop),
  'paintNotifRows: в цикле строк не должно быть перебора по всем TABLES');

// счётчики на вкладках рисуются для всех вкладок (иначе счётчик не появится на скрытой вкладке)
assert.ok(/TABLES\.forEach\(function\(uid\) \{/.test(paintFn),
  'paintNotifRows: счётчики вкладок должны обходить все TABLES');

console.log('paintNotifRows passed');

// ---------- 3. _crm-mobile.js: пропуск скрытых таблиц ----------
const mob = fs.readFileSync(path.join(ROOT, 'src/_crm-mobile.js'), 'utf8');
const mTableBlock = mob.slice(mob.indexOf('window.__crmMTables = setInterval'), mob.length);
assert.ok(/if \(card && card\.style\.display === 'none'\) return;/.test(mTableBlock),
  '_crm-mobile: интервал таблиц должен пропускать карточки со style.display=none');
console.log('mobile passed');

console.log('All tab-optimization tests passed');