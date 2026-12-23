// The new sheet uses the existing АХО modal/form/button vocabulary. No PII in URL, storage, notifications or registry lists.
let poaOptions=null, poaAlarm=0;
// Non-secret per-form idempotency ID, not an access credential. The CRM sandbox may omit WebCrypto.
function poaUuid(){let a;try{a=crypto.getRandomValues(new Uint8Array(16));}catch(_){a=Array.from({length:16},()=>Math.floor(Math.random()*256));}
a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
async function poaApi(action,data,id){
 const r=await ctx.api.request({url:'crmAhoPoa:'+action,method:data?'POST':'GET',params:id?{filterByTk:id}:undefined,data,skipNotify:true});
 return r.data?.data??r.data;
}
async function aPoaInit(){try{poaOptions=await poaApi('options');}catch{poaOptions=null;}}
function aPoaCreateBtn(){return poaOptions&&!aDirectorView()?'<button type="button" class="hr-new" data-act="newpoa">Сформировать доверенность</button>':'';}
function aPoaStatus(p,now=Date.now()){
 if(p.status==='revoked')return 'revoked';
 if(p.poa_ends_at){if(Date.parse(p.poa_ends_at)<=now)return 'expired';if(Date.parse(p.poa_starts_at)>now)return 'future';return 'active';}
 const today=new Date(now+10800000).toISOString().slice(0,10);
 return p.valid_until&&hD(p.valid_until)<today?'expired':p.issued_on&&hD(p.issued_on)>today?'future':p.valid_until?'active':'unknown';
}
function aPoaFilters(list){return '<div class="hr-seg" aria-label="Статус доверенности">'+[['','Все'],['active','Действующие'],['expired','Истекшие'],['future','Будущие'],['revoked','Отозванные'],['unknown','Без срока']].map(([k,v])=>'<button type="button" data-act="poastatus" data-v="'+k+'" class="'+((ah.poaStatus||'')===k?'on':'')+'">'+v+' · '+list.filter(p=>!k||aPoaStatus(p)===k).length+'</button>').join('')+'</div>';}
function aPoaArm(){clearTimeout(poaAlarm);const now=Date.now(),root=aRoot();const next=(ah.d.poa||[]).flatMap(p=>[p.poa_starts_at,p.poa_ends_at]).map(Date.parse).filter(n=>n>now);
 poaAlarm=setTimeout(()=>{if(root.isConnected&&root===aRoot()&&ah.tab==='poa')aRenderPoa();},Math.min(60000,...next.map(n=>n-now+10)));}
function aPoaChip(p){const status=aPoaStatus(p),caption={expired:'Истекла',future:'Ещё не действует',active:'Действует',revoked:'Отозвана',unknown:'Без срока'};
 if(!p.poa_ends_at){
  if(status==='active'){const today=new Date(Date.now()+10800000).toISOString().slice(0,10),days=Math.round((Date.parse(hD(p.valid_until)+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
   return '<span class="hr-chip '+(days<=30?'orange':'green')+'">до '+hEsc(hDate(p.valid_until))+(days<=30?' ('+days+' дн.)':'')+'</span>';}
  return '<span class="hr-chip '+(status==='expired'?'red':status==='future'?'orange':'grey')+'">'+caption[status]+(status==='expired'?' '+hEsc(hDate(p.valid_until)):'')+'</span>';
 }
 const stamp=p.poa_ends_at?new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(p.poa_ends_at))+' МСК':'';
 return '<small class="hr-hint">Сформирована · подписание не подтверждено</small><br><span class="hr-chip '+({expired:'red',active:'green',revoked:'grey',future:'orange'}[status]||'')+'">'+caption[status]+'</span> '+hEsc(stamp);}
function aPoaDocMarkup(doc,preview){
 return '<article class="poa-paper" lang="ru">'+(preview?'<small>ПРЕДПРОСМОТР · НЕ ЗАРЕГИСТРИРОВАНО</small>':'')+'<h1>'+hEsc(doc.title)+'</h1>'+doc.lines.map(l=>'<p>'+hEsc(l)+'</p>').join('')+'</article>';
}
function aPoaPrint(doc){
 const f=document.createElement('iframe');f.title='Печать доверенности';f.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';document.body.appendChild(f);
 f.onload=()=>{const w=f.contentWindow;w.addEventListener('afterprint',()=>f.remove(),{once:true});w.focus();w.print();};
 f.srcdoc='<!doctype html><html lang="ru"><meta charset="utf-8"><title>Доверенность</title><style>@page{size:A4;margin:20mm 18mm 20mm 24mm}body{margin:0;color:#171717;font:12pt/1.45 Georgia,"Times New Roman",serif}h1{text-align:center;font-size:17pt;margin:0 0 8mm}p{white-space:pre-line;overflow-wrap:anywhere;orphans:3;widows:3;margin:0 0 3mm}p:last-child{break-inside:avoid}</style>'+aPoaDocMarkup(doc,false)+'</html>';
}
async function aPoaDownload(id){
 const f=await poaApi('download',null,id);if(!aPdfCurrent())throw Error('Сессия изменилась');
 const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:f.mime}));const a=document.createElement('a');a.href=url;a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function aPoaOpenGenerated(p){if(!p.poa_can_print)return hToast('Печатная копия доступна сотруднику, сформировавшему доверенность');
 try{const d=await poaApi('document',null,p.id);const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Доверенность '+hEsc(d.number)+'<small>Сформирована · подписание не подтверждено. Печатный оригинал подписывает уполномоченное лицо.</small></div><button class="hr-x" aria-label="Закрыть">×</button></div><div class="hr-box-b">'+aPoaDocMarkup(d,false)+'<div class="poa-footer"><button class="hr-btn pri" data-word>Скачать Word</button><button class="hr-btn" data-print>Печать / PDF</button></div></div>');
 m.querySelector('[data-print]').onclick=()=>aPoaPrint(d);m.querySelector('[data-word]').onclick=()=>aPoaDownload(p.id).catch(()=>hToast('Не удалось скачать Word'));
 if(d.status!=='revoked'){const revoke=document.createElement('button');revoke.type='button';revoke.className='hr-btn';revoke.textContent='Отметить отзыв';m.querySelector('.hr-box-b').append(revoke);revoke.onclick=()=>{revoke.textContent='Подтвердить отметку об отзыве';revoke.onclick=async()=>{revoke.disabled=true;try{await poaApi('revoke',{id:p.id});m.remove();await aReload();hToast('Отзыв отмечен в реестре');}catch{hToast('Не удалось отметить отзыв');revoke.disabled=false;}};};}
 else{const notice=document.createElement('p');notice.textContent='Отозвана. Архивная копия.';m.querySelector('.hr-box-b').prepend(notice);m.querySelector('[data-print]').disabled=true;m.querySelector('[data-word]').disabled=true;}}catch{hToast('Документ недоступен');}}
function aPoaStyle(){
 if(document.getElementById('aho-poa-sheet-style'))return;const s=document.createElement('style');s.id='aho-poa-sheet-style';s.textContent=' .poa-sheet .hr-f{min-width:0}.poa-sheet input[type=datetime-local],.poa-sheet .poa-picker>button{width:100%;border:1px solid #c3cad8;border-radius:6px;padding:8px 10px;background:#fff;color:#1f2433;font:inherit;text-align:left}.poa-picker{position:relative}.poa-picker>button:after{content:"⌄";float:right}.poa-list{position:absolute;z-index:5;inset:auto 0;max-height:210px;overflow:auto;background:white;border:1px solid #dfe3ec;border-radius:8px;padding:4px;box-shadow:0 6px 16px #1f243326}.poa-list button{display:block;width:100%;padding:8px;text-align:left;background:transparent;border:0;color:inherit;font:inherit;border-radius:5px}.poa-list button:is(:hover,:focus-visible){background:#eef2f9}.poa-sheet .hr-form{margin:12px 0}.poa-footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}.poa-paper{color:#222;background:#fff;padding:22px;border:1px solid #dfe3ec;border-radius:8px}.poa-paper p{white-space:pre-line;overflow-wrap:anywhere}.poa-paper h1{font-size:19px}.poa-err{color:#ab3029}.poa-sheet [hidden]{display:none!important}.poa-sheet button:focus-visible{outline:2px solid #40598c}.poa-hint{color:#545f72}.poa-sheet .hr-box-b{overflow:visible}@media(max-width:600px){.poa-sheet .hr-form{grid-template-columns:1fr}}';document.head.appendChild(s);}
function poaPicker(host,rows,selected,onchange,label,searchable=false){
 host.innerHTML='';const b=document.createElement('button'),l=document.createElement('div');b.type='button';b.setAttribute('aria-label',label);b.setAttribute('aria-expanded','false');l.className='poa-list';l.hidden=true;host.append(b,l);
 const set=()=>{b.textContent=(rows.find(r=>String(r[0])===String(selected))||['','Выберите…'])[1];};set();
 const close=()=>{l.hidden=true;b.setAttribute('aria-expanded','false');};const sheet=host.closest('.poa-sheet');
 if(sheet&&!sheet.hasAttribute('data-poa-outside')){sheet.setAttribute('data-poa-outside','1');sheet.addEventListener('pointerdown',e=>{for(const menu of sheet.querySelectorAll('.poa-picker')){if(!menu.contains(e.target)){const list=menu.querySelector('.poa-list'),button=menu.querySelector('button');if(list)list.hidden=true;if(button)button.setAttribute('aria-expanded','false');}}});}
 if(!rows.length){b.disabled=true;b.textContent='Нет доступных вариантов';}

 let search=null;
 if(searchable){search=document.createElement('input');search.type='search';search.placeholder='Поиск по ФИО';search.setAttribute('aria-label','Поиск по ФИО');search.autocomplete='off';l.append(search);
  search.oninput=()=>{const q=search.value.trim().toLocaleLowerCase('ru');for(const opt of l.querySelectorAll('button'))opt.hidden=!opt.textContent.toLocaleLowerCase('ru').includes(q);};}
 for(const [id,title] of rows){const o=document.createElement('button');o.type='button';o.textContent=title;o.onclick=()=>{selected=id;set();close();b.focus();onchange(id);};l.append(o);}
 // Safari can dispatch focusout with relatedTarget=null as an option is pressed, before click.
 b.onclick=()=>{l.hidden=!l.hidden;if(!l.hidden&&search){search.value='';search.oninput();}b.setAttribute('aria-expanded',String(!l.hidden));};
 host.onfocusout=e=>{if(e.relatedTarget&&!host.contains(e.relatedTarget))close();};
 host.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();b.focus();}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const opts=Array.from(l.children).filter(o=>!o.hidden);l.hidden=false;b.setAttribute('aria-expanded','true');const i=opts.indexOf(document.activeElement);opts[(i+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length]?.focus();}};
}
async function aPoaPassportAccess(){
 try {const response=await ctx.api.request({url:'roles:check',skipNotify:true}),acl=response?.data?.data;if(!acl)return false;if(acl.allowAll)return true;
 const action=acl.actions?.['crm_hr_private:'+(acl.actionAlias?.list||'list')];if(!action)return false;
 return !Array.isArray(action.fields)||action.fields.includes('passport');} catch{return false;}
}
// Ask the normal role-scoped HR resource for each page, not a separate admin directory.
async function poaEmployees() {
 const rows=[],seen=new Set(),size=50;
 for(let page=1;;page++){
  const res=await ctx.api.request({url:'crm_employees:list',params:{page,pageSize:size,filter:{status:{$ne:'fired'}},sort:['last_name','first_name','id'],fields:['id','full_name','last_name','first_name','position','employment_type']},skipNotify:true});
  const part=hRows(res),meta=res?.data?.meta||{},before=seen.size;
  for(const emp of part){const id=String(emp.id);if(!seen.has(id)){seen.add(id);rows.push(emp);}}
  const total=Number(meta.count),known=meta.count!=null&&Number.isFinite(total)&&total>=0;
  if(known&&seen.size>=total||!known&&(part.length===0||part.length<size&&!meta.totalPage))break;
  if(seen.size===before)throw new Error('Список сотрудников не загрузился полностью');
  if(!known&&Number(meta.totalPage)>0&&page>=Number(meta.totalPage))break;
 }
 return rows;
}
async function aPoaWizard(){
 aPoaStyle();await aPoaInit();if(!poaOptions)return hToast('Нет доступа к формированию');
 let directory=[],directoryError=false;try{directory=await poaEmployees();}catch{directoryError=true;}
 const token=poaUuid(),now=new Date(Date.now()+10800000).toISOString().slice(0,16);
 const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Сформировать доверенность<small>Одна запись в реестре и готовый бланк для подписи</small></div><button class="hr-x" aria-label="Закрыть">×</button></div><div class="hr-box-b poa-sheet"><div class="hr-form"></div><p role="status" class="poa-hint"></p><div data-preview></div><div class="poa-footer"><button type="button" class="hr-btn" data-templates>Бланки и черновики</button><button type="button" class="hr-btn" data-peek>Предпросмотр</button><button type="button" class="hr-btn pri" data-issue>Сформировать и внести в реестр</button></div></div>');
 const box=m.querySelector('.poa-sheet'),form=box.querySelector('.hr-form'),msg=box.querySelector('[role=status]'),prev=box.querySelector('[data-preview]'),save=box.querySelector('[data-issue]'),peek=box.querySelector('[data-peek]');
 const fields={},holders={}; let entityId=ah.poaLe||'',employeeId='',mode='all',kind='staff',t=null,seq=0,busy=false,trust=false,uncertain=false;
 function field(k,title,picker=false,type='text'){const el=document.createElement('div');el.className='hr-f';const label=document.createElement('label');label.textContent=title;el.append(label);const node=document.createElement(picker?'div':'input');if(picker){node.className='poa-picker';}else{node.type=type;node.id='poa-'+token+'-'+k;node.autocomplete='off';label.htmlFor=node.id;node.name=k;}el.append(node);form.append(el);fields[k]=node;holders[k]=el;}
 field('issuer','Юрлицо',true);field('tpl','Бланк',true);field('kind','Представитель',true);field('person','Сотрудник / ручной ввод',true);field('name','ФИО');field('position','Должность');field('passport','Паспортные данные');field('issued','Дата выдачи · МСК',false,'datetime-local');field('start','Начало действия · МСК',false,'datetime-local');field('end','Окончание действия · МСК',false,'datetime-local');
 fields.issued.value=fields.start.value=now;
 const periods=document.createElement('div');periods.className='poa-footer';periods.setAttribute('aria-label','Быстрый выбор срока');
 for(const [days,caption] of [[1,'На 1 день'],[7,'На 7 дней'],[30,'На 30 дней']]){const btn=document.createElement('button');btn.type='button';btn.className='hr-btn';btn.textContent=caption;btn.onclick=()=>{const from=Date.parse(fields.start.value+'Z');if(Number.isFinite(from)){fields.end.value=new Date(from+days*86400000).toISOString().slice(0,16);reset();}};periods.append(btn);}holders.end.append(periods);
 function reset(){prev.replaceChildren();if(!uncertain)msg.textContent='';}
 form.oninput=reset;
 function status(){save.disabled=busy||!t||!poaOptions.ready;peek.disabled=busy||!t;holders.passport.hidden=!t?.passport;holders.position.hidden=!t?.position;fields.passport.disabled=!t?.passport;
 msg.textContent=!entityId?'Сначала выберите юрлицо.':!t?'У юрлица пока нет выбранного утверждённого бланка. Откройте «Бланки и черновики», чтобы посмотреть или согласовать макет. Запись не создаётся.':!poaOptions.ready?'Хранилище не настроено. Доступен только предпросмотр.':'Полномочия и подписант берутся из утверждённого бланка.';}
 async function fill(id){
  const n=++seq;employeeId=id;fields.passport.value='';const e=directory.find(x=>String(x.id)===String(id));kind=e?(e.employment_type||'staff'):(mode==='all'?'staff':mode);fields.name.value=e?(e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')):'';fields.position.value=e?.position||'';fields.name.readOnly=!!e;fields.position.readOnly=!!e?.position;reset();
  if(!id||!t?.passport||!(await aPoaPassportAccess()))return;
  try{const r=hRows(await ctx.api.request({url:'crm_hr_private:list',params:{filter:{employee_id:Number(id)},fields:['passport'],pageSize:1},skipNotify:true}));if(n===seq&&m.isConnected&&!fields.passport.value)fields.passport.value=r[0]?.passport||'';}catch{/* use manual entry: no expanded HR grants */}}
 function people(){const emps=directory.filter(e=>mode==='all'||(e.employment_type||'staff')===mode);
 poaPicker(fields.person,[['','Ввести вручную'],...emps.map(e=>[String(e.id),e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')])],'',fill,'Сотрудник или ручной ввод',true);const count=document.createElement('small');count.className='hr-hint';count.textContent=directoryError?'Не удалось загрузить доступный справочник. Можно ввести данные вручную.':'В списке: '+emps.length;holders.person.querySelector('[data-poa-count]')?.remove();count.setAttribute('data-poa-count','');holders.person.append(count);fill('');}
 function templates(){const drafts=(poaOptions.layouts||[]).filter(l=>!l.entityId||String(l.entityId)===String(entityId));
 box.querySelector('[data-templates]').textContent=entityId&&drafts.length?'Бланки и черновики · '+drafts.length:'Бланки и черновики';
 const ts=poaOptions.templates.filter(x=>String(x.entityId)===String(entityId));t=ts.length===1?ts[0]:null;poaPicker(fields.tpl,ts.map(x=>[x.key,x.title]),t?.key||'',key=>{t=ts.find(x=>x.key===key);fill(employeeId);status();},'Утверждённый бланк');if(entityId&&!ts.length&&drafts.length){const action=fields.tpl.querySelector('button');action.disabled=false;action.textContent='Открыть черновики · '+drafts.length;action.onclick=()=>box.querySelector('[data-templates]').click();}fill(employeeId);status();}
 poaPicker(fields.issuer,ah.d.les.map(e=>[String(e.id),e.name]),entityId,id=>{entityId=id;reset();templates();},'Юрлицо');poaPicker(fields.kind,[['all','Все сотрудники'],['staff','Штат'],['external','Аутсорс'],['self','Самозанятый']],mode,id=>{mode=id;people();},'Тип представителя');people();templates();
 async function run(issue){
 if(busy||!t)return;
 const v={requestId:token,entityId,employeeId,kind,templateKey:t.key,templateVersion:t.version};for(const k of ['name','position','passport','issued','start','end'])v[k]=fields[k].value;
 if(!v.name.trim()||!v.issued||!v.start||!v.end||v.start<v.issued||v.end<=v.start||t.passport&&!v.passport.trim()||t.position&&!v.position.trim()){msg.textContent=!v.name.trim()?'Выберите сотрудника или заполните ФИО.':!v.end?'Выберите срок кнопкой или укажите окончание.':!v.issued||!v.start||v.start<v.issued||v.end<=v.start?'Проверьте даты: окончание должно быть позже начала.':t.passport&&!v.passport.trim()?'Для этого бланка нужны паспортные данные. Их нет среди доступных вам реквизитов сотрудника.':'Для этого бланка нужна должность; в карточке сотрудника она не заполнена.';return;}
 busy=true;form.inert=true;peek.disabled=save.disabled=true;msg.textContent=issue?'Регистрируем…':'Подготавливаем…';
 try{if(issue){const out=await poaApi('issue',v);trust=true;m.remove();ah.tab='poa';ah.poaStatus='';ah.poaLe='';await aReload();hToast('В реестр внесена доверенность '+out.number);await aPoaOpenGenerated({id:out.id,poa_can_print:true});try{await aPoaDownload(out.id);}catch{hToast('Запись сохранена. Повторите скачивание Word из реестра.');}}
 else{const d=await poaApi('preview',v);prev.innerHTML=aPoaDocMarkup(d,true);msg.textContent='Предпросмотр. Записи в реестре пока нет.';}}
 catch(e){uncertain=!!issue&&!e.response;msg.textContent=uncertain?'Ответ не получен. Нажмите повторно в этом окне, чтобы проверить тот же запрос.':(e?.response?.data?.errors?.[0]?.message||'Операция не подтверждена. Проверьте данные и повторите.');}
 finally{busy=false;if(!trust){form.inert=uncertain;save.disabled=!t||!poaOptions.ready;peek.disabled=uncertain||!t;}}}
 box.querySelector('[data-templates]').onclick=()=>poaDraftPanel(entityId,async()=>{await aPoaInit();templates();}).catch(()=>hToast('Не удалось открыть список бланков'));save.onclick=()=>run(true);peek.onclick=()=>run(false);
}
