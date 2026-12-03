const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../src/_crm-payment-stats.js'), 'utf8');
const paymentStats = vm.runInNewContext(source + '\npaymentStats');
const now = new Date('2026-12-02T18:00:00Z');
const rows = [
  { id: 1, created: '2026-11-25T21:00:00Z', due: '2026-12-01', status: 4, amount: 0.1, object: 'A', needsAction: true },
  { id: 2, created: '2026-12-01', due: '2026-12-01', status: 5, amount: 0.2, object: 'A' },
  { id: 3, created: '2026-11-25T20:59:59Z', due: '2026-12-01', status: 2, amount: 1 },
  { id: 4, created: '2026-12-02', due: '2026-12-02', status: 3, amount: null },
  { id: 5, created: null, status: 6, amount: 10 },
];
const { groups, objects } = paymentStats(rows, 7, now);
assert.equal(groups.get('all').rows.length, 3);
assert.equal(groups.get('all').cents, 30n);
assert.equal(groups.get('overdue').rows.map((row) => row.id).join(','), '1');
assert.equal(groups.get('mine').rows[0].id, 1);
assert.equal(groups.get('stage:5').cents, 20n);
assert.equal(objects.get('A').cents, 30n);
assert.equal(objects.get('Без объекта').rows[0].id, 4);
assert.equal(paymentStats(rows, 0, now).groups.get('all').rows.length, 5);

const paymentStatsExport = vm.runInNewContext(source + '\npaymentStatsExport');
const report = paymentStats(rows, 7, now);
assert.equal(report.months.get('2026-11').cents, 10n);
assert.equal(report.months.get('2026-12').cents, 20n);
assert.equal(report.groups.get('unpaid').rows.length, 2);
const workbook = paymentStatsExport(report, { 3: 'Согласование', 4: 'Оплата', 5: 'Документы' });
assert.equal(workbook.sheets.map((sheet) => sheet.name).join('|'), 'Сводка|По этапам|По объектам|Динамика|Реестр');
const detail = workbook.sheets[4].rows;
assert.equal(detail.length, 3);
assert.equal(detail[0][5], '2026-11-26');
assert.equal(detail[0][7], 0.1);
assert.equal(detail[2][7], null);
assert.equal(workbook.sheets[2].rows[0].join('|'), 'A|2|0.3|1|1|0');

const paymentSummary = vm.runInNewContext(source + '\npaymentSummary');
const summaryRows = [
  { id: 11, status: 4, amount: 10, created: '2026-10-01', due: '2026-11-25', responsible: ['A', 'B'] },
  { id: 12, status: 6, amount: 20, created: '2026-11-20', closed: '2026-12-01',
    initialStage: 2, transitions: [{fromStage: 2, stage: 6, date: '2026-12-01'}] },
  { id: 13, status: 3, amount: 30, created: '2026-12-01', due: '2026-12-05' },
];
const customReport = paymentStats(summaryRows, 30, now, {start:'2026-11-30', end:'2026-12-01'});
const summary = paymentSummary(summaryRows, customReport);
assert.equal(summary.groups.has('current'), false);
assert.equal(summary.stages.get('stage:4').rows.length, 1);
assert.equal(summary.groups.get('late').rows[0].id, 11);
assert.equal(summary.deadlines.get('6–10 дней').rows[0].id, 11);
assert.equal(summary.groups.get('all').rows[0].id, 13);
assert.equal(summary.groups.get('completed').rows[0].id, 12);
assert.equal(summary.groups.get('near').rows[0].id, 13);
assert.equal(summary.byApprover.get(4).size, 2);
assert.equal(summary.duration.get(2)[0], 264);
