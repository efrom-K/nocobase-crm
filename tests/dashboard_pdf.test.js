'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {execFileSync}=require('node:child_process');
process.env.CONTRACT_PDF_BRAND_DIR=path.join(__dirname,'..','brand');
const {dashboardPdf,validDashboardPdf}=require('../requests-service/dashboard-pdf');
const base={template:'ceo',title:'Сводка руководителя',meta:['Период: декабрь 2026','Объект: синтетический'],sections:[
  {title:'Договоры',headers:['Договор','Значение'],rows:Array.from({length:100},(_,i)=>['Договор '+(i+1),'Синтетическое значение '+(i+1)])},
  {title:'Длинная запись',rows:[['Начало '+ 'длинная запись '.repeat(225) + ' конец записи']]},
  {title:'Заявки',rows:[]}
]};
test('rejects invalid snapshots and foreign diagram templates',()=>{
  assert.equal(validDashboardPdf(base),true);
  assert.equal(validDashboardPdf({...base,template:'unknown'}),false);
  assert.equal(validDashboardPdf({...base,html:'not a report field'}),false);
  for (const diagram of [null,{width:Number.MIN_VALUE,height:20,rooms:[{points:[[0,0],[0,20],[Number.MIN_VALUE,0]],label:'Тест',state:'Общее'}]},{width:500,height:20,rooms:[{points:[[0,0],[20,20],[501,0]],label:'Тест',state:'Общее'}]}])
    assert.equal(validDashboardPdf({...base,template:'manager',sections:[{title:'План',rows:[],diagram}]}),false);
  assert.equal(validDashboardPdf({...base,sections:[{title:'Неравные столбцы',headers:['А'],rows:[['А','Б']]}]}),false);
});
test('accepts fixed report blocks and rejects foreign or unbounded vector charts', async () => {
  const block = {template:'payments', title:'Блоки', meta:[], sections:[
    {title:'Показатели',kind:'cards',rows:[['Заявки','12','За месяц'],['Открыто','5','Сегодня']]},
    {title:'Суммы',kind:'bars',rows:[['Оплата','150 ₽','100%'],['На согласовании','50 ₽','33.3%']]},
    {title:'Примечание',kind:'notes',rows:[['В утверждённом периоде']]}
  ]};
  assert.equal(validDashboardPdf(block),true);
  assert.equal(validDashboardPdf({...block,template:'requests'}),false);
  for(const width of ['-2%','200%','Infinity%','100px','1e3%'])
    assert.equal(validDashboardPdf({...block,sections:[{title:'Проверка',kind:'bars',rows:[['Сумма','15 ₽',width]]}]}),false);
  assert.equal((await dashboardPdf(block)).subarray(0,5).toString(),'%PDF-');
});
test('only Company accepts object groups and scoped occupancy charts', async () => {
  const section={object:'Синтетический объект',title:'Заполнение площади',kind:'bars',rows:[['Занятость','55%','55%']]};
  const company={template:'company',title:'Компания',meta:[],sections:[section]};
  assert.equal(validDashboardPdf(company),true);
  assert.equal(validDashboardPdf({...company,sections:Array(250).fill(section)}),true);
  assert.equal(validDashboardPdf({...company,sections:Array(251).fill(section)}),false);
  assert.equal(validDashboardPdf({...company,template:'ceo',sections:Array(31).fill({title:'Контроль',rows:[['Значение']]})}),false);
  assert.equal(validDashboardPdf({...company,template:'ceo'}),false);
  assert.equal(validDashboardPdf({...company,sections:[{...section,object:''}]}),false);
  assert.equal(validDashboardPdf({...company,sections:[{...section,object:undefined}]}),false);
  assert.equal((await dashboardPdf(company)).subarray(0,5).toString(),'%PDF-');
});
test('Cyrillic, repeated headers, long records, A4 floor and empty states render as real PDF',async()=>{
  const output=process.env.DASHBOARD_PDF_TEST_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(),'dashboard-pdf-'));
  const floor={template:'manager',title:'Управляющие',meta:['Объект: синтетический'],sections:[{title:'План этажа',headers:['№','Помещение','Статус'],rows:[['1','Комната А','Свободно'],['2','Комната Б','Сдано']],diagram:{width:200,height:100,rooms:[
    {points:[[0,0],[100,0],[100,100],[0,100]],label:'Комната А',state:'Свободно'},
    {points:[[100,0],[200,0],[200,100],[100,100]],label:'Комната Б',state:'Сдано'}
  ]}}]};
  for(const [name,input] of [['summary',base],['floor',floor]]) {
    const file=path.join(output,name+'.pdf');
    const pdf=await dashboardPdf(input);
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    fs.writeFileSync(file,pdf);
    const plain=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
    assert.match(plain,/КОНСАЛТ НЕДВИЖИМОСТЬ/);
    if(name==='summary') {
      assert.match(plain,/Договор 100/);
      assert.match(plain,/конец записи/);
      assert.match(plain,/Нет данных для выбранного представления/);
      assert.ok(plain.match(/Договор\s+Значение/g).length>2);
      assert.equal(plain.split("\f").filter(page=>page.trim()).length, plain.match(/КОНСАЛТ НЕДВИЖИМОСТЬ/g).length);
    } else assert.match(plain,/Комната Б\s+Сдано/);
  }
});

test('native HTTP renderer rejects anonymous calls and reads only the caller session', async () => {
  const net = require('node:net');
  const http = require('node:http');
  const { spawn } = require('node:child_process');
  const { once } = require('node:events');
  const paths = [];
  const auth = http.createServer((request,response) => {
    paths.push(request.url);
    if (request.url === '/api/auth:check' && request.headers.authorization === 'Bearer synthetic-scope') {
      response.writeHead(200, {'Content-Type':'application/json'});
      response.end(JSON.stringify({data:{id:5,roles:[{name:'object_manager'}]}}));
    } else { response.writeHead(401); response.end(); }
  }).listen(0,'127.0.0.1');
  await once(auth,'listening');
  const reserved = net.createServer().listen(0,'127.0.0.1');
  await once(reserved,'listening');
  const port = reserved.address().port;
  await new Promise(resolve => reserved.close(resolve));
  const process = spawn(global.process.execPath,['server.js'],{
    cwd:path.join(__dirname,'..','requests-service'),
    env:{NODE_PATH:global.process.env.NODE_PATH || '', PORT:String(port), NB_URL:'http://127.0.0.1:'+auth.address().port,
      NB_SERVICE_USER:'offline-unused', NB_SERVICE_PASSWORD:'offline-unused',
      CONTRACT_PDF_BRAND_DIR:global.process.env.CONTRACT_PDF_BRAND_DIR},
    stdio:['ignore','pipe','ignore']
  });
  const ready = new Promise((resolve,reject) => {
    const timeout=setTimeout(()=>reject(new Error('local renderer did not start')),4000);
    process.stdout.on('data',data=>{if(data.toString().includes('requests-service on')){clearTimeout(timeout);resolve();}});
    process.once('exit',()=>{clearTimeout(timeout);reject(new Error('local renderer exited'));});
  });
  try {
    await ready;
    const url='http://127.0.0.1:'+port+'/dashboard-pdf';
    const opts={method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
      template:'manager',title:'Тестовый отчёт',meta:[],sections:[{title:'Пустой раздел',rows:[]}]
    })};
    assert.equal((await fetch(url,opts)).status,401);
    const rejected=await fetch(url,{...opts,headers:{...opts.headers,Authorization:'Bearer not-approved'}});
    assert.equal(rejected.status,401);
    const result=await fetch(url,{...opts,headers:{...opts.headers,Authorization:'Bearer synthetic-scope'}});
    assert.equal(result.status,200);
    assert.equal(result.headers.get('content-type'),'application/pdf');
    assert.equal(result.headers.get('cache-control'),'no-store');
    assert.equal(Buffer.from(await result.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
    assert.deepEqual(paths,['/api/auth:check','/api/auth:check']);
  } finally { process.kill(); auth.closeAllConnections(); auth.close(); }
});
