# -*- coding: utf-8 -*-
"""Сверка логики «Дополнительных расчётов аренды»: карточка (JS, contract-modals.js) против ночного скрипта (Python, apply_price_schedule.py)
и против ожидаемых значений, посчитанных вручную. Запуск: python3 tests/price_logic_test.py (нужен node). Выполняется в CI."""
import ast, json, subprocess, sys, os, random
from datetime import date, timedelta
from calendar import monthrange

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.environ.get('PY', os.path.join(HERE, '..', 'scripts', 'apply_price_schedule.py'))
src = open(SCRIPT, encoding='utf-8').read()
tree = ast.parse(src)
keep = {'r2', 'mul_money', 'fmt', 'dmy', 'prange', 'comp_label', 'base_text', 'target', 'lines_of', 'lines_totals', 'lines_utility', 'effective_area', 'period_monthly_value'}
nodes = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in keep) or
         (isinstance(n, ast.Assign) and any(getattr(t, 'id', None) == 'COMPONENTS' for t in n.targets))]
ns = {'periods': {}, 'json': json, 'date': date, 'monthrange': monthrange}
exec(compile(ast.Module(body=nodes, type_ignores=[]), 'py', 'exec'), ns)

def py_values(contract, plist, iso):
    ns['periods'].clear()
    ns['periods'][contract['id']] = sorted(plist, key=lambda p: (p['date_from'], p['id']))
    t = ns['target'](contract, iso)
    return t[1] if t else {}

def js_values(cases):
    here = HERE
    code = """
const L = require('%s/price_logic_extract.js');
const assert = require('node:assert/strict');
const lines = [{area:100,rate:100,utility_rate:30},{area:45,rate:50,utility_rate:10}];
assert.deepEqual(L.areaLinesUpdates({area_lines:lines},'rental_contracts'),{area_sqm:145,base_rent_amount:12250,base_rent_per_sqm:null,base_utility_amount:3450,base_utility_per_sqm:null});
assert.deepEqual(L.areaLinesUpdates({area_lines:lines},'draft_contracts'),{area_sqm:145,rent_amount:12250,rent_per_sqm:null,utility_amount:3450,utility_per_sqm:null});
assert.equal('utility_amount' in L.areaLinesUpdates({area_lines:[{area:100,rate:10}]},'draft_contracts'),false);
assert.equal(L.areaLinesUpdates({area_lines:[{area:100,rate:10,utility_rate:0}]},'draft_contracts').utility_amount,0);
const base = {area_sqm: 10, base_area_sqm: 10, base_rent_amount: 1000, base_utility_amount: 200};
const periods = [
  {id: 1, date_from: '2026-11-01', date_to: '2099-12-31', amount: 90},
  {id: 2, date_from: '2026-11-10', date_to: '2026-11-20', basis: 'fixed', amount: 750},
  {id: 3, date_from: '2026-11-12', date_to: '2026-11-30', utility_on: true, utility_basis: 'fixed', utility_value: 120},
  {id: 4, date_from: '2026-12-01', date_to: '2026-12-15', basis: 'period', amount: 1500}
];
const [current, standard, next, extras] = L.contractPdfBilling(base, 'active', periods, '2026-11-15');
assert.match(current.title, /15.11.2026/);
assert.match(Object.fromEntries(current.rows)['Итого в месяц'], /870,00/);
assert.match(Object.fromEntries(standard.rows)['Арендная плата'], /1.000,00/);
assert.match(Object.fromEntries(next.rows)['Арендная плата'], /21.11.2026: 900,00/);
assert.match(extras.rows[0][0], /без даты окончания/);
assert.match(extras.rows[0][1], /применяется другой период/);
assert.match(extras.rows[2][1], /120,00.*действует/);
assert.match(extras.rows[3][1], /за весь период/);
assert.match(Object.fromEntries(L.contractPdfBilling(base, 'active', periods, '2026-12-10')[0].rows)['Арендная плата'], /3.100,00.*в пересчёте/);
const manual = {area_sqm: 100, base_area_sqm: 100, base_rent_amount: 100000,
  rent_amount: 100000, base_utility_per_sqm: 100, base_utility_amount: 12000, utility_amount: 12000, total_amount: 112000};
const areaPeriod = {date_from: '2026-11-01', date_to: '2026-11-15', rent_on: true, basis: 'fixed', amount: 25000,
  rent_lines: [{area: 50, rate: 500}]};
const manualTarget = L.scheduleTarget([areaPeriod], manual, '2026-11-10').values;
assert.equal(manualTarget.utility_amount, 12000);
assert.deepEqual(L.totalUpdate('rental_contracts', manual, manualTarget), {total_amount: 37000});
const [manualCurrent] = L.contractPdfBilling(manual, 'active', [areaPeriod], '2026-11-10');
assert.match(Object.fromEntries(manualCurrent.rows)['Итого в месяц'], /37.000,00/);
const stale = {...manual, base_utility_amount: null, base_utility_per_sqm: null, utility_amount: 30000, total_amount: 130000};
const removed = {date_from: '2026-11-01', date_to: '2026-11-15', rent_on: false, utility_on: true,
  utility_basis: 'fixed', utility_value: 30000};
const removalTarget = L.scheduleTarget([], stale, '2026-11-10', removed).values;
assert.equal(removalTarget.utility_amount, null);
assert.deepEqual(L.totalUpdate('rental_contracts', stale, removalTarget), {total_amount: 100000});
assert.equal(L.scheduleTarget([], stale, '2026-10-31', removed).values.utility_amount, undefined);
assert.equal(L.scheduleTarget([{...removed, utility_value: 40000}], stale, '2026-11-10', removed).values.utility_amount, 40000);
assert.equal(L.scheduleTarget([{...removed, utility_on: false}], stale, '2026-11-10', removed).values.utility_amount, null);
const noArea = {...base, area_sqm: null, base_area_sqm: null, rent_amount: 1000, utility_amount: 200, total_amount: 1200};
const ratePeriod = {date_from: '2026-12-01', date_to: '2026-12-31', amount: 100};
const noAreaTarget = L.scheduleTarget([ratePeriod], noArea, '2026-12-02').values;
assert.deepEqual(L.totalUpdate('rental_contracts', noArea, noAreaTarget), {total_amount: 200});
const noAreaPdf = Object.fromEntries(L.contractPdfBilling(noArea, 'active', [ratePeriod], '2026-12-02')[0].rows);
assert.match(noAreaPdf['Арендная плата'], /^100,00 ₽[/]м² в месяц/);
assert.match(noAreaPdf['Итого в месяц'], /200,00/);
const periodWithArea = {...areaPeriod, utility_on: true, utility_basis: 'per_sqm', utility_value: 50};
const laterPeriod = {date_from: '2026-12-01', date_to: '2026-12-31', utility_on: true, utility_basis: 'per_sqm', utility_value: 50};
const periodRows = L.contractPdfBilling({...manual, area_sqm: 50}, 'active', [periodWithArea, laterPeriod], '2026-11-10').at(-1).rows;
assert.match(periodRows[0][1], /2.500,00 ₽ в месяц при 50,00 м²/);
assert.match(periodRows[1][1], /5.000,00 ₽ в месяц при 100,00 м²/);
const futureRows = L.contractPdfBilling(manual, 'active', [periodWithArea], '2026-10-25').at(-1).rows;
assert.match(futureRows[0][1], /2.500,00 ₽ в месяц при 50,00 м²/);
for (const field of ['rent_amount', 'utility_amount']) {
  const total = {date_from: '2026-12-01', date_to: '2027-02-28',
    ...(field === 'rent_amount' ? {basis: 'period', amount: 9000} : {utility_on: true, utility_basis: 'period', utility_value: 9000})};
  const rec = {base_rent_amount: 3100, base_utility_amount: 3100};
  for (const date of ['2026-11-25', '2026-12-15']) {
    const next = L.nextFieldChange([total], rec, date, field);
    assert.deepEqual([next?.date, next?.value], ['2027-02-01', 2800]);
  }
}
const tempArea = {id: 1, date_from: '2026-12-01', date_to: '2026-12-10', amount: 20000, basis: 'fixed', rent_lines: [{area: 200, rate: 100}]};
const followingRate = {id: 2, date_from: '2026-12-11', date_to: '2026-12-20', amount: 120};
const duringArea = {...noArea, ...L.scheduleTarget([tempArea], noArea, '2026-12-05').values};
assert.equal(duringArea.area_sqm, 200);
assert.equal(L.scheduleTarget([], duringArea, '2026-12-05', tempArea).values.area_sqm, null);
assert.equal(L.scheduleTarget([{...tempArea, rent_lines: null}], duringArea, '2026-12-05', tempArea).values.area_sqm, null);
const afterArea = L.scheduleTarget([tempArea, followingRate], duringArea, '2026-12-11').values;
assert.equal(afterArea.area_sqm, null);
assert.equal(afterArea.rent_amount, null);
const afterAreaPdf = L.contractPdfBilling(duringArea, 'active', [tempArea, followingRate], '2026-12-05').at(-1).rows;
assert.doesNotMatch(afterAreaPdf[1][1], /24.000,00/);
const cases = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const out = cases.map(c => {
  const t = L.scheduleTarget(c.periods, c.rec, c.iso);
  const next = {};
  ['rent_per_sqm','rent_amount','utility_per_sqm','utility_amount','deposit_amount'].forEach(f => { const ch = L.nextFieldChange(c.periods, c.rec, c.iso, f); next[f] = ch ? [ch.date, ch.value] : null; });
  return { values: t.values, active: Object.fromEntries(Object.entries(t.active).map(([k, p]) => [k, p ? p.id : null])), next };
});
process.stdout.write(JSON.stringify(out));
""" % here
    r = subprocess.run(['node', '-e', code], input=json.dumps(cases).encode(), capture_output=True)
    if r.returncode: sys.exit(r.stderr.decode())
    return json.loads(r.stdout)

FIELDS = ['rent_per_sqm', 'rent_amount', 'utility_per_sqm', 'utility_amount', 'deposit_amount', 'area_sqm']
def P(pid, a, b, rent=None, rent_basis='per_sqm', util=None, util_basis='per_sqm', dep=None, legacy=False, lines=None):
    """период: rent/util/dep = None — эта цена не меняется"""
    p = {'id': pid, 'date_from': a, 'date_to': b or '2099-12-31', 'unit': 'month',
         'rent_on': None if legacy else (rent is not None), 'basis': rent_basis if rent is not None else ('per_sqm' if not legacy else rent_basis),
         'amount': rent, 'utility_on': util is not None, 'utility_basis': util_basis if util is not None else None, 'utility_value': util,
         'deposit_on': dep is not None, 'deposit_value': dep, 'rent_lines': lines}
    if lines:   # аренда по нескольким площадям: в периоде хранится итог суммой (как сохраняет карточка)
        p.update(rent_on=True, basis='fixed', amount=sum(round(mul_tot(l) * 100) for l in lines) / 100)
    return p
def mul_tot(l): return ns['mul_money'](l['rate'], l['area'])
BASE = {'id': 1, 'area_sqm': 10, 'base_rent_per_sqm': 100, 'base_rent_amount': 1000, 'base_utility_per_sqm': 20, 'base_utility_amount': 200,
        'base_deposit_amount': 1000, 'rent_per_sqm': 100, 'rent_amount': 1000, 'utility_per_sqm': 20, 'utility_amount': 200, 'deposit_amount': 1000, 'total_amount': 1200}

# (название, договор, периоды, дата, ожидаемые значения; None — «ключ отсутствует / не трогать»)
S = []
def case(name, rec, periods, iso, exp): S.append((name, rec, periods, iso, exp))
B = dict(BASE)
case('сумма за 1–15 января: месячный эквивалент ставки', B, [P(1, '2027-01-01', '2027-01-15', rent=7500, rent_basis='period')], '2027-01-05', {'rent_amount': 15500, 'rent_per_sqm': None})
case('сумма за период через месяцы: февраль', B, [P(1, '2027-01-16', '2027-02-15', rent=31000, rent_basis='period')], '2027-02-05', {'rent_amount': 28000})
case('после суммы за период — основная', B, [P(1, '2027-01-01', '2027-01-15', rent=7500, rent_basis='period')], '2027-01-16', {'rent_amount': 1000})
case('без периодов — основные значения', B, [], '2026-10-01', {'rent_per_sqm': 100, 'rent_amount': 1000, 'utility_per_sqm': 20, 'utility_amount': 200, 'deposit_amount': 1000})
case('аренда за метр 90', B, [P(1, '2026-10-01', None, rent=90)], '2026-10-01', {'rent_per_sqm': 90, 'rent_amount': 900, 'utility_amount': 200, 'deposit_amount': 1000})
case('аренда суммой 950 — ставка пустая', B, [P(1, '2026-10-01', None, rent=950, rent_basis='fixed')], '2026-10-05', {'rent_per_sqm': None, 'rent_amount': 950, 'utility_amount': 200})
case('день до начала периода — основные', B, [P(1, '2026-10-01', None, rent=90)], '2026-09-30', {'rent_per_sqm': 100, 'rent_amount': 1000})
case('последний день периода включительно', B, [P(1, '2026-10-01', '2026-10-31', rent=90)], '2026-10-31', {'rent_amount': 900})
case('день после окончания — возврат к основной', B, [P(1, '2026-10-01', '2026-10-31', rent=90)], '2026-11-01', {'rent_per_sqm': 100, 'rent_amount': 1000})
case('сбор суммой 300 + платёж 1500, аренда не трогается', B, [P(1, '2026-10-01', None, util=300, util_basis='fixed', dep=1500)], '2026-10-02',
     {'rent_per_sqm': 100, 'rent_amount': 1000, 'utility_per_sqm': None, 'utility_amount': 300, 'deposit_amount': 1500})
case('сбор за метр 25', B, [P(1, '2026-10-01', None, util=25)], '2026-10-02', {'utility_per_sqm': 25, 'utility_amount': 250})
case('все три сразу', B, [P(1, '2026-10-01', None, rent=110, util=30, dep=2000)], '2026-10-02',
     {'rent_per_sqm': 110, 'rent_amount': 1100, 'utility_per_sqm': 30, 'utility_amount': 300, 'deposit_amount': 2000})
ov = [P(1, '2026-10-01', None, rent=90), P(2, '2026-10-10', '2026-10-20', rent=80)]
case('пересечение аренды: до вложенного — первый', B, ov, '2026-10-05', {'rent_amount': 900})
case('пересечение аренды: вложенный начался позже — он', B, ov, '2026-10-15', {'rent_amount': 800})
case('пересечение аренды: вложенный кончился — снова первый', B, ov, '2026-10-21', {'rent_amount': 900})
dif = [P(1, '2026-10-01', '2026-12-31', rent=90), P(2, '2026-11-01', None, util=300, util_basis='fixed')]
case('разные цены одновременно: только аренда', B, dif, '2026-10-15', {'rent_amount': 900, 'utility_amount': 200})
case('разные цены одновременно: обе', B, dif, '2026-11-15', {'rent_amount': 900, 'utility_amount': 300})
case('разные цены: аренда кончилась, сбор идёт', B, dif, '2027-01-01', {'rent_amount': 1000, 'utility_amount': 300})
case('старый период без галочки (rent_on пусто) = аренда', B, [P(1, '2026-10-01', None, rent=95, legacy=True)], '2026-10-02', {'rent_amount': 950})
case('период только сбора не трогает аренду из старого периода', B, [P(1, '2026-10-01', None, rent=95, legacy=True), P(2, '2026-10-05', None, util=40)], '2026-10-06',
     {'rent_amount': 950, 'utility_amount': 400})
NA = dict(BASE, area_sqm=None)
case('без площади новые ставки очищают прежние суммы', NA,
     [P(1, '2026-10-01', '2026-10-31', rent=90, util=30)], '2026-10-02',
     {'rent_per_sqm': 90, 'rent_amount': None, 'utility_per_sqm': 30, 'utility_amount': None})
case('после периода без площади возвращаются основные суммы', dict(NA, rent_amount=None, utility_amount=None),
     [P(1, '2026-10-01', '2026-10-31', rent=90, util=30)], '2026-11-01',
     {'rent_amount': 1000, 'utility_amount': 200})
temp_area = P(1, '2026-12-01', '2026-12-10', lines=[{'area': 200, 'rate': 100}])
following_rate = P(2, '2026-12-11', '2026-12-20', rent=120)
during_area = dict(NA, base_area_sqm=None)
during_area.update(py_values(during_area, [temp_area], '2026-12-05'))
assert during_area['area_sqm'] == 200
temp_area_sig = ns['target'](during_area, '2026-12-05')[0]
ns['periods'].clear()
assert ns['target'](during_area, '2026-12-05', temp_area_sig)[1]['area_sqm'] is None
case('после площадей периода возвращается пустая основная площадь', during_area,
     [temp_area], '2026-12-11', {'area_sqm': None, 'rent_amount': 1000})
case('следующая ставка не использует площадь завершённого периода', during_area,
     [temp_area, following_rate], '2026-12-11', {'area_sqm': None, 'rent_per_sqm': 120, 'rent_amount': None})
case('площадь старого договора без периодов сохраняется', dict(NA, area_sqm=200),
     [following_rate], '2026-12-11', {'area_sqm': 'ABSENT', 'rent_amount': 24000})
NB = dict(BASE, base_utility_per_sqm=None, base_utility_amount=None, utility_per_sqm=None, utility_amount=None)
case('основной сбор не задан, периода нет — сбор не трогаем', NB, [], '2026-10-02', {'utility_amount': 'ABSENT', 'utility_per_sqm': 'ABSENT'})
temporary_utility = [P(1, '2026-11-01', '2026-11-15', util=30000, util_basis='fixed')]
stale_utility = dict(NB, utility_amount=30000)
ns['periods'][stale_utility['id']] = temporary_utility
applied_sig = ns['target'](stale_utility, '2026-11-10')[0]
ns['periods'].clear()
after_removal = ns['target'](stale_utility, '2026-11-10', applied_sig)[1]
assert 'utility_amount' in after_removal and after_removal['utility_amount'] is None

case('временный сбор действует по последний день', stale_utility, temporary_utility, '2026-11-15', {'utility_amount': 30000})
case('временный сбор без основной цены снимается после периода', stale_utility, temporary_utility, '2026-11-16',
     {'utility_amount': None, 'utility_per_sqm': None, 'rent_amount': 1000})
case('будущий период не очищает текущие поля', stale_utility, temporary_utility, '2026-10-31', {'utility_amount': 'ABSENT'})
temporary_prices = [P(1, '2026-11-01', '2026-11-15', rent=1000, util=30, dep=2000)]
case('с окончанием периода снимаются только цены без основных условий',
     dict(B, base_rent_per_sqm=None, base_rent_amount=None, base_deposit_amount=None, deposit_amount=2000),
     temporary_prices, '2026-11-16',
     {'rent_amount': None, 'rent_per_sqm': None, 'utility_amount': 200, 'deposit_amount': None})


case('копейки: 1073,19 м² × 32,18', dict(BASE, area_sqm=1073.19), [P(1, '2026-10-01', None, rent=32.18)], '2026-10-02', {'rent_amount': 34535.25})
case('копейки: 317,9 × 408,94', dict(BASE, area_sqm=317.9), [P(1, '2026-10-01', None, rent=408.94)], '2026-10-02', {'rent_amount': 130002.03})
case('копейки: 0,5 × 100,01 (половина копейки)', dict(BASE, area_sqm=0.5), [P(1, '2026-10-01', None, rent=100.01)], '2026-10-02', {'rent_amount': 50.01})
case('копейки: 26,75 × 0,1 = 2,675 → 2,68', dict(BASE, area_sqm=0.1), [P(1, '2026-10-01', None, rent=26.75)], '2026-10-02', {'rent_amount': 2.68})
case('копейки: 0,15 × 0,1 = 0,015 → 0,02', dict(BASE, area_sqm=0.1), [P(1, '2026-10-01', None, rent=0.15)], '2026-10-02', {'rent_amount': 0.02})
case('копейки: 408,94 × 317,9 = 130002,026 → 130002,03', dict(BASE, area_sqm=317.9), [P(1, '2026-10-01', None, util=408.94)], '2026-10-02', {'utility_amount': 130002.03})
case('копейки: 99,99 × 1234,56 = 123443,6544 → 123443,65', dict(BASE, area_sqm=1234.56), [P(1, '2026-10-01', None, rent=99.99)], '2026-10-02', {'rent_amount': 123443.65})

# несколько площадей: 100 м² × 100 + 45 м² × 50 = 12 250, сбор 30 за метр на всю площадь
ML = dict(BASE, area_sqm=145, area_lines=[{'area': 100, 'rate': 100}, {'area': 45, 'rate': 50}], base_rent_per_sqm=None, base_rent_amount=12250,
          base_utility_per_sqm=30, base_utility_amount=4350, rent_per_sqm=None, rent_amount=12250, utility_per_sqm=30, utility_amount=4350)
MU = dict(ML, area_lines=[{'area': 100, 'rate': 100, 'utility_rate': 30}, {'area': 45, 'rate': 50, 'utility_rate': 10}], base_utility_per_sqm=None, base_utility_amount=3450)
case('сбор по площадям: основная сумма', MU, [], '2026-10-02', {'utility_per_sqm': None, 'utility_amount': 3450})
case('сбор по площадям: период общей суммой приоритетнее', MU, [P(1, '2026-10-01', '2026-10-31', util=2000, util_basis='fixed')], '2026-10-02', {'utility_amount': 2000})
case('сбор по площадям: после периода возврат', MU, [P(1, '2026-10-01', '2026-10-31', util=2000, util_basis='fixed')], '2026-11-01', {'utility_amount': 3450})
case('сбор по площадям: ставки периода', MU, [P(1, '2026-10-01', None, util=999, util_basis='fixed', lines=[{'area': 100, 'rate': 100, 'utility_rate': 0}, {'area': 45, 'rate': 50, 'utility_rate': 20}])], '2026-10-02', {'utility_per_sqm': None, 'utility_amount': 900})
case('сбор по площадям: нулевые ставки', dict(MU, area_lines=[{'area': 100, 'rate': 100, 'utility_rate': 0}]), [], '2026-10-02', {'utility_amount': 0})
case('сбор по площадям: копейки по каждой строке', dict(MU, area_lines=[{'area': 10.05, 'rate': 1, 'utility_rate': 33.33}, {'area': 0.1, 'rate': 1, 'utility_rate': 26.75}]), [], '2026-10-02', {'utility_amount': 337.65})
legacy_lines = dict(ML, base_rent_amount=None, rent_amount=11000)
case('площади: пустая базовая сумма, устаревшая текущая', legacy_lines, [], '2026-10-02',
     {'rent_amount': 12250, 'rent_per_sqm': None})
case('площади: действующий период важнее бессрочных строк', legacy_lines,
     [P(1, '2026-10-01', '2026-10-31', rent=750, rent_basis='fixed')], '2026-10-02', {'rent_amount': 750})
case('площади: без периодов', ML, [], '2026-10-02', {'area_sqm': 145, 'rent_per_sqm': None, 'rent_amount': 12250, 'utility_amount': 4350})
case('площади: период вернул 45 м² — аренда и сбор от 100 м²', ML, [P(1, '2026-10-01', None, lines=[{'area': 100, 'rate': 100}])], '2026-10-02',
     {'area_sqm': 100, 'rent_amount': 10000, 'utility_amount': 3000})
case('площади: период кончился — снова 145 м²', ML, [P(1, '2026-10-01', '2026-10-31', lines=[{'area': 100, 'rate': 100}])], '2026-11-01',
     {'area_sqm': 145, 'rent_amount': 12250, 'utility_amount': 4350})
case('площади: добавили 20 м² × 70 по периоду, сбор периодом суммой', ML, [P(1, '2026-10-01', None, lines=[{'area': 100, 'rate': 100}, {'area': 45, 'rate': 50}, {'area': 20, 'rate': 70}], util=5000, util_basis='fixed')],
     '2026-10-02', {'area_sqm': 165, 'rent_amount': 13650, 'utility_per_sqm': None, 'utility_amount': 5000})
case('площади: копейки по строкам 10,05 × 33,33 + 0,1 × 26,75', dict(ML, base_utility_amount=None, area_lines=[{'area': 10.05, 'rate': 33.33}, {'area': 0.1, 'rate': 26.75}]), [], '2026-10-02',
     {'area_sqm': 10.15, 'utility_amount': 304.5})
case('площади: период «за метр» на всю площадь', ML, [P(1, '2026-10-01', None, rent=90)], '2026-10-02', {'area_sqm': 145, 'rent_per_sqm': 90, 'rent_amount': 13050})
# простая основная ставка + период по площадям (режимы независимы): основная площадь — base_area_sqm
SL = dict(BASE, area_sqm=145, base_area_sqm=145, base_rent_per_sqm=100, base_rent_amount=14500, base_utility_per_sqm=30, base_utility_amount=4350)
case('простой договор: без периодов — площадь основная', SL, [], '2026-10-02', {'area_sqm': 145, 'rent_amount': 14500, 'utility_amount': 4350})
case('простой договор + период по площадям: 100 × 100', SL, [P(1, '2026-10-01', '2026-10-31', lines=[{'area': 100, 'rate': 100}])], '2026-10-02',
     {'area_sqm': 100, 'rent_per_sqm': None, 'rent_amount': 10000, 'utility_amount': 3000})
case('простой договор: период по площадям кончился — снова 145 м²', SL, [P(1, '2026-10-01', '2026-10-31', lines=[{'area': 100, 'rate': 100}])], '2026-11-01',
     {'area_sqm': 145, 'rent_per_sqm': 100, 'rent_amount': 14500, 'utility_amount': 4350})
case('простой договор, сбор суммой вручную — не пересчитываем от площади', dict(SL, base_utility_amount=4000), [], '2026-10-02', {'utility_amount': 4000})
case('временная площадь не меняет заданный суммой основной сбор', dict(SL, base_utility_amount=4000),
     [P(1, '2026-10-01', '2026-10-31', lines=[{'area': 100, 'rate': 100}])],
     '2026-10-02', {'area_sqm': 100, 'rent_amount': 10000, 'utility_amount': 4000})


cases = [{'rec': rec, 'periods': periods, 'iso': iso} for (_, rec, periods, iso, _) in S]
js = js_values(cases)
fails = 0
for (name, rec, periods, iso, exp), j in zip(S, js):
    py = py_values(rec, periods, iso)
    problems = []
    for f, want in exp.items():
        jv = j['values'].get(f, 'ОТСУТСТВУЕТ')
        pv = py.get(f, 'ОТСУТСТВУЕТ')
        ok = lambda v: (want == 'ABSENT' and v == 'ОТСУТСТВУЕТ') or (want is None and v is None) or (want not in (None, 'ABSENT') and v not in (None, 'ОТСУТСТВУЕТ') and abs(v - want) < 0.005)
        if not ok(jv): problems.append('%s: карточка %s, нужно %s' % (f, jv, want))
        if not ok(pv): problems.append('%s: скрипт %s, нужно %s' % (f, pv, want))
    for f in FIELDS:   # карточка и скрипт должны совпадать и там, где ожидание не задано
        jv, pv = j['values'].get(f, 'ОТСУТСТВУЕТ'), py.get(f, 'ОТСУТСТВУЕТ')
        same = (jv == pv) or (isinstance(jv, (int, float)) and isinstance(pv, (int, float)) and abs(jv - pv) < 0.005)
        if not same: problems.append('%s: карточка %s ≠ скрипт %s' % (f, jv, pv))
    fails += bool(problems)
    print(('OK   ' if not problems else 'FAIL ') + name + ('' if not problems else '\n       ' + '\n       '.join(problems)))

# приписка «с ДД.ММ: X ₽» — ближайшее изменение
print('\n-- ближайшее изменение (приписка в карточке)')
nx = js_values([{'rec': B, 'periods': ov, 'iso': '2026-10-05'}, {'rec': B, 'periods': ov, 'iso': '2026-10-15'}, {'rec': B, 'periods': dif, 'iso': '2026-09-20'},
                {'rec': B, 'periods': [P(1, '2026-10-01', None, rent=100)], 'iso': '2026-09-20'},
                {'rec': stale_utility, 'periods': temporary_utility, 'iso': '2026-11-15'}])
checks = [('в первом периоде — ждём вложенный 10.10 → 800', nx[0]['next']['rent_amount'], ['2026-10-10', 800]),
          ('во вложенном — ждём 21.10 → снова 900', nx[1]['next']['rent_amount'], ['2026-10-21', 900]),
          ('до всех периодов: аренда 01.10 → 900', nx[2]['next']['rent_amount'], ['2026-10-01', 900]),
          ('до всех периодов: сбор 01.11 → 300', nx[2]['next']['utility_amount'], ['2026-11-01', 300]),
          ('период с той же ценой — изменения нет', nx[3]['next']['rent_amount'], None),
          ('временный сбор закончится 16.11', nx[4]['next']['utility_amount'], ['2026-11-16', None])]
for name, got, want in checks:
    ok = got == want or (got and want and got[0] == want[0] and got[1] is not None and want[1] is not None and abs(got[1] - want[1]) < 0.005)
    fails += not ok
    print(('OK   ' if ok else 'FAIL ') + name + ('' if ok else '  получили %s' % got))

# случайные сценарии: карточка и скрипт должны совпадать всегда
print('\n-- случайные сценарии (карточка против скрипта)')
random.seed(7)
rc, bad = [], 0
for n in range(400):
    area = random.choice([None, 0, 1, 10, 57.3, 317.9, 1073.19, 0.5])
    rec = dict(BASE, area_sqm=area, base_rent_per_sqm=random.choice([None, 100, 32.18, 408.94]), base_rent_amount=random.choice([None, 1000, 34535.25]),
               base_utility_per_sqm=random.choice([None, 20]), base_utility_amount=random.choice([None, 200, 34535]), base_deposit_amount=random.choice([None, 1000]))
    ps = []
    for k in range(random.randint(0, 4)):
        a = date(2026, 10, 1) + timedelta(days=random.randint(0, 60))
        b = None if random.random() < 0.4 else (a + timedelta(days=random.randint(0, 40))).isoformat()
        ln = random.choice([None, None, [{'area': 100, 'rate': 100}], [{'area': 10.05, 'rate': 33.33}, {'area': 0.1, 'rate': 26.75}]])
        ps.append(P(k + 1, a.isoformat(), b, rent=random.choice([None, 90, 950.5, 1.005]), rent_basis=random.choice(['per_sqm', 'fixed']),
                    util=random.choice([None, 25, 300]), util_basis=random.choice(['per_sqm', 'fixed']), dep=random.choice([None, 1500]), lines=ln))
    if random.random() < 0.3: rec['base_area_sqm'] = random.choice([None, 145, 0.5])
    if random.random() < 0.4: rec['area_lines'] = random.choice([[{'area': 100, 'rate': 100}, {'area': 45, 'rate': 50}], [{'area': 317.9, 'rate': 408.94}], []])
    iso = (date(2026, 9, 25) + timedelta(days=random.randint(0, 110))).isoformat()
    rc.append((rec, ps, iso))
jsr = js_values([{'rec': r, 'periods': p, 'iso': i} for r, p, i in rc])
for (rec, ps, iso), j in zip(rc, jsr):
    py = py_values(rec, ps, iso)
    for f in FIELDS:
        jv, pv = j['values'].get(f, 'ОТСУТСТВУЕТ'), py.get(f, 'ОТСУТСТВУЕТ')
        if jv == pv or (isinstance(jv, (int, float)) and isinstance(pv, (int, float)) and abs(jv - pv) < 0.005): continue
        bad += 1
        if bad <= 8: print('  расхождение', f, 'карточка', jv, 'скрипт', pv, '| площадь', rec['area_sqm'], 'дата', iso, 'периоды', [(p['id'], p['date_from'], p['date_to'], p['amount'], p['basis'], p['utility_value'], p['utility_basis'], p['deposit_value']) for p in ps])
print('расхождений: %d из %d проверок' % (bad, len(rc) * len(FIELDS)))
fails += bool(bad)
print('\nИТОГ: %s' % ('всё сходится' if not fails else 'есть ошибки: %d' % fails))
sys.exit(1 if fails else 0)
