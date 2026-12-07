// «Планирование» на дашборде: посуточное начисление и цена по «Дополнительным расчётам». Запуск: node tests/plan.test.js (идёт в CI)
const fs=require('fs'); const rd=f=>fs.readFileSync(require('path').join(__dirname, '../src/'+f),'utf8'), src=rd('dashboard.js')+'\n'+rd('_crm-plan.js');
const grab=n=>{const i=src.indexOf('function '+n+'('); let d=0,j=src.indexOf('{',i); for(let k=j;;k++){if(src[k]=='{')d++; if(src[k]=='}'&&--d==0) return src.slice(i,k+1);} };
eval(['dKop','dDate','dDateTxt','plKop','plDate','plDateTxt','plIso','planExtraTxt','planLines','planLinesArea','planMul','planLineAmount','planPeriodMonthlyValue','planPrice','planContractMonth'].map(grab).join('\n'));
const assert=require('assert');
const oct={dim:31,iso:d=>'2026-10-'+('0'+d).slice(-2)}, nov={dim:30,iso:d=>'2026-11-'+('0'+d).slice(-2)};
// въезд 15-го: 17/31 от 100 000
let r={date_act:'2026-10-15',rent_amount:100000,utility_amount:null};
let m=planContractMonth(r,'active',[],oct); assert.strictEqual(m.rent,Math.round(10000000*17/31)); assert.strictEqual(m.days,17); assert.strictEqual(m.note,'с 15.10.2026');
// полный месяц
m=planContractMonth(r,'active',[],nov); assert.strictEqual(m.total,10000000); assert.strictEqual(m.note,'');
// расторжение 15.10 (архив)
assert.strictEqual(planContractMonth({date_act:'2026-02-01',termination_date:'2026-10-15',rent_amount:53760,utility_amount:6720},'completed',[],oct),null);
assert.strictEqual(planContractMonth({date_act:'2026-02-01',rent_amount:53760},'completed',[],oct),null);
// доп. расчёт: с 11.11 цена 200 000 (fixed), до этого основная 100 000
const per=[{date_from:'2026-11-11',date_to:'2099-12-31',basis:'fixed',amount:200000,rent_on:true,unit:'month'}];
m=planContractMonth({date_act:'2025-01-01',base_rent_amount:100000,rent_amount:200000},'active',per,nov);
assert.strictEqual(m.rent,Math.round((10*10000000+20*20000000)/30)); assert.strictEqual(m.note,'доп. расчёт');
// ставка за м²
m=planContractMonth({date_act:'2025-01-01',base_area_sqm:10,base_rent_amount:0},'active',[{date_from:'2026-11-01',date_to:'2026-11-30',basis:'per_sqm',amount:500,unit:'month'}],nov); assert.strictEqual(m.rent,500000);
assert.strictEqual(planContractMonth({date_act:'2026-12-01',rent_amount:1},'active',[],nov),null);
console.log('ok');
// выгрузка: лист «Общая» + по листу на объект, доп. расчёты — оранжевым; файл собирается
{ const xs=fs.readFileSync(require('path').join(__dirname, '../src/_crm-xlsx.js'),'utf8'); global.window={};
  const blob=eval(xs.slice(xs.indexOf('const CRM_XLSX_T'), xs.indexOf('function crmXlsx('))+';crmXlsxBlob');
  let spec; const crmXlsx=(n,s)=>{spec=s;}, dashState={kind:''}, DASH_KINDS=[];
  const M3=[{name:'сентябрь 2026',rel:'прошлый'},{name:'октябрь 2026',rel:'текущий'},{name:'ноябрь 2026',rel:'следующий'}], mm={rent:100,util:50,total:150,days:30,note:''};
  const planData=()=>({months:M3,list:[{name:'Правдинский',sum:[150,150,150],rows:[{r:{contract_number:'Пр 1',tenant_name:'ИП'},typ:'active',extra:true,per:[{date_from:'2026-11-11',date_to:'2099-12-31',rent_on:true,basis:'fixed',amount:200000,note:'скидка на ремонт'}],ms:[mm,mm,null]}]}]});
  eval(grab('planExportXlsx')+';planExportXlsx()');
  assert.deepStrictEqual(spec.sheets.map(s=>s.name),['Общая','Правдинский']);
  assert.strictEqual(spec.sheets[1].rows[0][2].paint,'orange'); assert.strictEqual(spec.sheets[1].rows[0][2].v,'с 11.11.2026, без даты окончания: аренда 200\u00a0000 ₽ в месяц. Комментарий: скидка на ремонт'); assert.strictEqual(spec.sheets[0].rows[0][2],1);
  assert.ok(blob(spec)); }

// Конечная сумма за период не уменьшается второй раз; остальной месяц — основная ставка.
{
  const jan = { dim: 31, iso: d => '2027-01-' + ('0' + d).slice(-2) };
  const rec = { date_act: '2026-09-16', base_rent_amount: 31000, base_utility_amount: 3100 };
  const p = { id: 1, date_from: '2027-01-01', date_to: '2027-01-15', basis: 'period', amount: 7500, rent_on: true };
  const m = planContractMonth(rec, 'active', [p], jan);
  assert.strictEqual(m.rent, 2350000);
  assert.strictEqual(m.total, 2660000);
  assert.strictEqual(planContractMonth(rec, 'active', [Object.assign({}, p, { basis: 'fixed' })], jan).rent, Math.round((750000 * 15 + 3100000 * 16) / 31));
  // Переход через месяц, високосный февраль, частичный срок договора и нулевая сумма.
  const feb = { dim: 29, iso: d => '2028-02-' + ('0' + d).slice(-2) };
  const span = { date_from: '2028-01-16', date_to: '2028-02-15', basis: 'period', amount: 31000, rent_on: true };
  assert.strictEqual(planContractMonth({ date_act: '2028-02-01', base_rent_amount: 29000 }, 'active', [span], feb).rent, 2900000);
  assert.strictEqual(planContractMonth({ date_act: '2027-01-06', termination_date: '2027-01-10' }, 'active', [p], jan).rent, Math.round(750000 / 3));
  assert.strictEqual(planContractMonth(rec, 'active', [Object.assign({}, p, { amount: 0 })], jan).rent, Math.round(3100000 * 16 / 31));
  assert.throws(() => planPeriodMonthlyValue(Object.assign({}, p, { date_to: '2099-12-31' }), 1, '2027-01-01'));
}

// Эталон Sheets: площадь × ставка × доля дней, округление в конце.
{
  const rate = 150.13, area = 1.12;
  const rec = { date_act: '2026-11-12', area_sqm: area, rent_amount: 168.15, rent_per_sqm: rate };
  const period = { date_from: nov.iso(1), date_to: nov.iso(30), rent_on: true, basis: 'per_sqm', amount: rate };
  assert.strictEqual(planContractMonth(rec, 'active', [period], nov).rent, 10649);
  assert.strictEqual(planContractMonth(rec, 'active', [], nov).rent, 10649);
  assert.strictEqual(planContractMonth({ ...rec, rent_amount: 169 }, 'active', [], nov).rent, 10703);
  const lines = [{ area, rate }];
  assert.strictEqual(planContractMonth({ ...rec, area_lines: lines }, 'active', [], nov).rent, 10649);
  assert.strictEqual(planContractMonth({ ...rec, area_lines: lines, rent_amount: 169 }, 'active', [], nov).rent, 10703);
  assert.strictEqual(planContractMonth({ ...rec, area_lines: lines, base_rent_amount: null, base_rent_per_sqm: null, rent_amount: 169 }, 'active', [], nov).rent, 10649);
}

// При изменении арендуемой площади базовый сбор за метр следует за площадью.
{
  const rec = { date_act: nov.iso(1), base_area_sqm: 100, base_utility_per_sqm: 100, base_utility_amount: 10000 };
  const period = { date_from: nov.iso(1), date_to: nov.iso(15), rent_on: true, basis: 'fixed',
    amount: 25000, rent_lines: [{ area: 50, rate: 500 }] };
  assert.strictEqual(planContractMonth(rec, 'active', [period], nov).util, 750000);
  assert.strictEqual(planContractMonth({ ...rec, base_utility_per_sqm: null }, 'active', [period], nov).util, 1000000);
  assert.strictEqual(planContractMonth({ ...rec, base_utility_amount: 12000 }, 'active', [period], nov).util, 1200000);
  const utility = { ...period, utility_on: true, utility_basis: 'fixed', utility_value: 1000,
    rent_lines: [{ area: 50, rate: 500, utility_rate: 20 }] };
  assert.strictEqual(planContractMonth(rec, 'active', [utility], nov).util, 550000);
}

// Временный сбор без основной цены начисляется только за дни своего периода.
{
  const rec = { date_act: nov.iso(1), base_rent_amount: 100000, rent_amount: 100000,
    base_utility_amount: null, base_utility_per_sqm: null, utility_amount: 30000 };
  const periods = [{ date_from: nov.iso(6), date_to: nov.iso(20), utility_on: true,
    utility_basis: 'fixed', utility_value: 30000 }];
  const m = planContractMonth(rec, 'active', periods, nov);
  assert.strictEqual(m.rent, 10000000);
  assert.strictEqual(m.util, 1500000);
  assert.strictEqual(planContractMonth(rec, 'active', [], nov).util, 3000000);
}

// После временных площадей следующая ставка не использует оставшуюся в записи площадь.
{
  const rec = { date_act: nov.iso(1), area_sqm: 200, base_area_sqm: null };
  const temporary = { date_from: nov.iso(1), date_to: nov.iso(15), amount: 20000, basis: 'fixed',
    rent_lines: [{ area: 200, rate: 100 }] };
  const subsequent = { date_from: nov.iso(16), date_to: nov.iso(30), amount: 120, basis: 'per_sqm' };
  assert.strictEqual(planContractMonth(rec, 'active', [temporary, subsequent], nov).rent, 1000000);
  assert.strictEqual(planContractMonth(rec, 'active', [subsequent], nov).rent, 1200000);
}
