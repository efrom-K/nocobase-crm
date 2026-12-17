const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {join} = require('node:path');
const src = fs.readFileSync(join(__dirname, '../src/messenger.js'), 'utf8');
const body = src.slice(src.indexOf('function fmtTime('), src.indexOf('// статус собеседника'));
const fmt = Function(body + ';return fmtTime')();
test('Russian messenger timestamps preserve device-local 24h time, yesterday and year boundary', () => {
  const d = (y,m,day,h=12,min=0)=>new Date(y,m-1,day,h,min);
  const now=d(2026,1,1);
  assert.equal(fmt(d(2026,1,1,0,4),now),'00:04');
  assert.equal(fmt(d(2025,12,31),now),'вчера');
  assert.equal(fmt(d(2025,12,29),now),'29.12.25');
  assert.equal(fmt(d(2026,2,3),d(2026,3,3)),'03.02');
  assert.equal(fmt('',now),'');assert.equal(fmt('invalid',now),'');
});
