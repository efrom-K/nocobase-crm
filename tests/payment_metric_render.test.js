const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '../src/_crm-payment-stats.js'), 'utf8');
function panelFixture() {
  let writes = 0, text, controls, chartSlots;
  return {
    get html(){return text;}, get writes(){return writes;}, get charts(){return chartSlots;},
    set innerHTML(html) {
      writes++; text=html; controls=new Map();
      chartSlots=Array.from(html.matchAll(/data-pay-chart="(\d+)"/g), () => ({innerHTML:''}));
    },
    querySelector(selector) {
      if (!controls.has(selector)) controls.set(selector,{focus(){}});
      return controls.get(selector);
    },
    querySelectorAll(selector) { return selector==='[data-pay-chart]' ? chartSlots : []; },
  };
}

test('payment metric changes only charts and uses a new view after model re-mount', () => {
  const panel = panelFixture();
  const app = vm.runInNewContext(src + '\npaymentStatsDashboard()', {document:{getElementById(){return true;}}});
  const first = {id:1,amount:123.45,status:4,object:'Fixture A',created:new Date().toISOString()};
  const model = {rows:[first],statuses:{4:'Оплата'},refresh(){},back(){}};
  app(panel,model);
  const control=panel.querySelector('[data-pay-metric]');
  const back=panel.querySelector('[data-pay-back]');
  assert.match(panel.html,/123,45 ₽/);
  control.onchange({target:{value:'count'}});
  assert.equal(panel.writes,1);
  assert.equal(panel.querySelector('[data-pay-back]'),back);
  assert.ok(panel.charts.some(chart=>chart.innerHTML.includes('<b>1</b>')));
  assert.ok(panel.charts.every(chart=>!chart.innerHTML.includes('₽')));
  control.onchange({target:{value:'sum'}});
  assert.ok(panel.charts.some(chart=>chart.innerHTML.includes('123,45 ₽')));
  panel.querySelector('[data-pay-object]').onchange({target:{value:'Fixture A'}});
  assert.equal(panel.writes,2);
  app(panel,{...model,rows:[{...first,id:2,amount:7.89}]});
  panel.querySelector('[data-pay-metric]').onchange({target:{value:'count'}});
  panel.querySelector('[data-pay-metric]').onchange({target:{value:'sum'}});
  assert.ok(panel.charts.some(chart=>chart.innerHTML.includes('7,89 ₽')));
  assert.ok(panel.charts.every(chart=>!chart.innerHTML.includes('123,45 ₽')));
});

if (process.env.PAYMENT_METRIC_BASE) test('report mounted metric benchmark (synthetic, no actual DOM)', () => {
  const base=fs.readFileSync(process.env.PAYMENT_METRIC_BASE,'utf8');
  const current=new Date().toISOString();
  const rows=Array.from({length:8000},(_,i)=>({id:i,amount:i/10,status:4,object:'Object '+(i%35),
    created:current,responsible:['Approver '+(i%30)],initialStage:3,
    transitions:[{stage:4,fromStage:3,date:current}],due:current}));
  const model={rows,statuses:{3:'Согласование',4:'Оплата'},refresh(){},back(){}};
  const measure=code=>{
    const panel=panelFixture(), app=vm.runInNewContext(code+'\npaymentStatsDashboard()',{document:{getElementById(){return true;}}});
    app(panel,model);
    for(let i=0;i<4;i++) panel.querySelector('[data-pay-metric]').onchange({target:{value:i%2?'sum':'count'}});
    const before=panel.writes,start=performance.now();
    for(let i=0;i<20;i++) panel.querySelector('[data-pay-metric]').onchange({target:{value:i%2?'sum':'count'}});
    return {ms:Math.round(performance.now()-start),panelWrites:panel.writes-before};
  };
  const old=measure(base), next=measure(src);
  assert.deepEqual([old.panelWrites,next.panelWrites],[20,0]);
  console.log({rows:rows.length,toggles:20,old,next});
});
