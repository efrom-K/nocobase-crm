// The new sheet uses the existing АХО modal/form/button vocabulary. No PII in URL, storage, notifications or registry lists.
let poaOptions=null, poaAlarm=0, poaOptionsRevision=0;
// Non-secret per-form idempotency ID, not an access credential. The CRM sandbox may omit WebCrypto.
function poaUuid(){let a;try{a=crypto.getRandomValues(new Uint8Array(16));}catch(_){a=Array.from({length:16},()=>Math.floor(Math.random()*256));}
a[6]=(a[6]&15)|64;a[8]=(a[8]&63)|128;const h=Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');}
async function poaApi(action,data,id){
 const r=await ctx.api.request({url:'crmAhoPoa:'+action,method:data?'POST':'GET',params:id?{filterByTk:id}:undefined,data,skipNotify:true});
 return r.data?.data??r.data;
}
async function aPoaInit(){
 const revision=++poaOptionsRevision,role=ctx.api.auth?.role,token=hToken();
 poaOptions=null;
 try{const options=await poaApi('options');if(revision===poaOptionsRevision&&role===ctx.api.auth?.role&&token===hToken())poaOptions=options;}
 catch{/* Access denied, session changed or temporarily unavailable. */}
 return revision===poaOptionsRevision&&role===ctx.api.auth?.role&&token===hToken()?poaOptions:null;
}
function aPoaCreateBtn(){return poaOptions&&poaOptions.canIssue!==false&&(!aDirectorView()||aDirectorPoa())?'<button type="button" class="hr-new" data-act="newpoa">Сформировать доверенность</button>':'';}
function aPoaCalendar(p,now=Date.now()){
 if(p.status==='revoked')return 'revoked';
 if(p.poa_ends_at){if(Date.parse(p.poa_ends_at)<=now)return 'expired';if(Date.parse(p.poa_starts_at)>now)return 'future';return 'active';}
 const today=new Date(now+10800000).toISOString().slice(0,10);
 return p.valid_until&&hD(p.valid_until)<today?'expired':p.issued_on&&hD(p.issued_on)>today?'future':p.valid_until?'active':'unknown';
}
function aPoaStatus(p,now=Date.now()){
 if(p.status==='revoked')return 'revoked';
 if(p.status==='draft_incomplete')return 'draft_incomplete';
 if(p.status==='active'&&p.poa_signed_at)return aPoaCalendar(p,now);
 if(p.poa_ends_at&&Date.parse(p.poa_ends_at)<=now)return 'expired';
 if(p.status==='awaiting_signature'||p.poa_ends_at)return 'awaiting_signature';
 return aPoaCalendar(p,now);
}
function aPoaMatches(p,k){return !k||aPoaStatus(p)===k||(['expired','future'].includes(k)&&aPoaCalendar(p)===k);}
function aPoaFilters(list){return '<div class="hr-seg" aria-label="Статус доверенности">'+[['','Все'],['active','Действующие'],['awaiting_signature','Ожидают подписи'],['draft_incomplete','Черновики'],['expired','Истекшие'],['future','Будущие'],['revoked','Отозванные'],['unknown','Без срока']].map(([k,v])=>'<button type="button" data-act="poastatus" data-v="'+k+'" class="'+((ah.poaStatus||'')===k?'on':'')+'">'+v+' · '+list.filter(p=>aPoaMatches(p,k)).length+'</button>').join('')+'</div>';}
function aPoaArm(){clearTimeout(poaAlarm);const now=Date.now(),root=aRoot();const next=(ah.d.poa||[]).flatMap(p=>[p.poa_starts_at,p.poa_ends_at]).map(Date.parse).filter(n=>n>now);
 poaAlarm=setTimeout(()=>{if(root.isConnected&&root===aRoot()&&ah.tab==='poa')aRenderPoa();},Math.min(60000,...next.map(n=>n-now+10)));}
function aPoaChip(p){const status=aPoaStatus(p),caption={expired:'Истекла',future:'Ещё не действует',active:'Действует',revoked:'Отозвана',unknown:'Без срока'};
 if(!p.poa_ends_at&&!['awaiting_signature','draft_incomplete'].includes(status)){
  if(status==='active'){const today=new Date(Date.now()+10800000).toISOString().slice(0,10),days=Math.round((Date.parse(hD(p.valid_until)+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
   return '<span class="hr-chip '+(days<=30?'orange':'green')+'">до '+hEsc(hDate(p.valid_until))+(days<=30?' ('+days+' дн.)':'')+'</span>';}
  return '<span class="hr-chip '+(status==='expired'?'red':status==='future'?'orange':'grey')+'">'+caption[status]+(status==='expired'?' '+hEsc(hDate(p.valid_until)):'')+'</span>';
 }
 const stamp=p.poa_ends_at?new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(p.poa_ends_at))+' МСК':hDate(p.valid_until);
 const cal=aPoaCalendar(p),label=status==='revoked'?'Отозвана':status==='draft_incomplete'?'Черновик · требуется проверка':status==='expired'?'Истекла':status==='active'?'Действует':status==='future'?'Ещё не действует':'Ожидает подписи';
 return '<span class="hr-chip '+(status==='revoked'?'grey':cal==='expired'?'red':status==='active'?'green':'orange')+'">'+label+'</span><br><small class="hr-hint">'+(cal==='expired'?'Срок истёк · ':cal==='future'?'Срок ещё не начался · ':'До ')+hEsc(stamp)+'</small>';}
// Document previews are no longer part of the ordinary issue workflow.
async function aPoaDownload(id,number){
 const r=await ctx.api.request({url:'crmAhoPoa:word',params:{filterByTk:id},responseType:'blob',skipNotify:true});
 if(!aPdfCurrent())throw Error('Сессия изменилась');
 const blob=r.data;if(!blob||typeof blob.size!=='number'||blob.size<100||!String(blob.type).includes('wordprocessingml'))throw Error('Файл Word недоступен');
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Доверенность-'+String(number||id).replace(/[^а-яА-ЯёЁa-zA-Z0-9-]/g,'-')+'.docx';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
async function aPoaOpenGenerated(p){aPoaStyle();if(!p.poa_can_print)return hToast('Word доступен сотруднику, сформировавшему доверенность');
 const revoked=p.status==='revoked',state=aPoaStatus(p),signed=!!p.poa_signed_at,role=ctx.api.auth?.role,token=hToken();
 const canModify=!aDirectorView()||aDirectorPoa();
 const canSign=canModify&&poaOptions?.canSign===true&&p.status==='awaiting_signature'&&state!=='expired'&&!signed;
 const note=revoked?'Отозвана. Архивная запись.':p.status==='draft_incomplete'?'Черновик · требуется проверка до подписи.':signed?'Подпись отмечена '+new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(p.poa_signed_at))+' МСК. '+(state==='active'?'Действует.':state==='future'?'Срок ещё не начался.':'Срок истёк.'):state==='expired'?'Срок истёк.':'Ожидает подписи уполномоченного лица.';
 const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Доверенность '+hEsc(p.number||'')+'<small>'+hEsc(note)+'</small></div><button class="hr-x" aria-label="Закрыть">×</button></div><div class="hr-box-b"><div class="poa-footer"><button type="button" class="hr-btn pri" data-word '+(revoked?'disabled':'')+'>Скачать Word</button>'+(canSign?'<button type="button" class="hr-btn pri" data-sign>Отметить подписанной</button>':'')+(!revoked&&canModify?'<button type="button" class="hr-btn" data-revoke>Отметить отзыв</button>':'')+'</div><p class="hr-hint" data-sign-note role="status"></p></div>');
 const sign=m.querySelector('[data-sign]'),hint=m.querySelector('[data-sign-note]');
 if(sign)sign.onclick=()=>{hint.textContent='Подтвердите, что бумажный документ уже подписан уполномоченным лицом. Это только отметка в реестре, не электронная подпись.';sign.textContent='Подтвердить фактическую подпись';sign.onclick=async()=>{
  if(role!==ctx.api.auth?.role||token!==hToken()){sign.disabled=true;hint.textContent='Роль изменилась. Откройте карточку заново.';return;}
  sign.disabled=true;
  try{await poaApi('sign',{id:p.id,confirmed:true});m.remove();await aReload();hToast('Подпись отмечена в реестре');}
  catch(e){hint.textContent=e.response?.status===409?'Доверенность уже не ожидает подписи или срок истёк. Обновите реестр.':e.response?.status===403?'Недостаточно действующих прав для отметки подписи.':'Не удалось проверить результат. Повторите в этой карточке или обновите реестр.';sign.disabled=false;}
 };};
 const word=m.querySelector('[data-word]');word.onclick=async()=>{word.disabled=true;try{await aPoaDownload(p.id,p.number);}catch{hToast('Не удалось скачать Word');}finally{word.disabled=false;}};
 const revoke=m.querySelector('[data-revoke]');if(revoke)revoke.onclick=()=>{revoke.textContent='Подтвердить отметку об отзыве';revoke.onclick=async()=>{revoke.disabled=true;try{await poaApi('revoke',{id:p.id});m.remove();await aReload();hToast('Отзыв отмечен в реестре');}catch{hToast('Не удалось отметить отзыв');revoke.disabled=false;}};};}
function aPoaStyle(){
 if(document.getElementById('aho-poa-sheet-style'))return;const s=document.createElement('style');s.id='aho-poa-sheet-style';s.textContent=' .poa-sheet .hr-f{min-width:0}.poa-sheet textarea{min-height:110px;box-sizing:border-box;resize:vertical}.poa-sheet textarea,.poa-sheet input[type=datetime-local],.poa-sheet .poa-picker>button{width:100%;border:1px solid #c3cad8;border-radius:6px;padding:8px 10px;background:#fff;color:#1f2433;font:inherit;text-align:left}.poa-picker{position:relative}.poa-picker>button:after{content:"⌄";float:right}.poa-list{position:absolute;z-index:5;inset:auto 0;max-height:210px;overflow:auto;background:white;border:1px solid #dfe3ec;border-radius:8px;padding:4px;box-shadow:0 6px 16px #1f243326}.poa-list button{display:block;width:100%;padding:8px;text-align:left;background:transparent;border:0;color:inherit;font:inherit;border-radius:5px}.poa-list button:is(:hover,:focus-visible){background:#eef2f9}.poa-sheet .hr-form{margin:12px 0}.poa-footer{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px}.poa-paper{color:#222;background:#fff;padding:22px;border:1px solid #dfe3ec;border-radius:8px}.poa-paper p{white-space:pre-line;overflow-wrap:anywhere}.poa-paper h1{font-size:19px}.poa-err{color:#ab3029}.poa-sheet [hidden]{display:none!important}.poa-sheet button:focus-visible{outline:2px solid #40598c}.poa-hint{color:#545f72}.poa-sheet details>summary{cursor:pointer;color:#40598c}.poa-sheet details>.hr-form{margin:8px 0 0}.poa-sheet .poa-list input{width:100%;margin-bottom:4px}.poa-sheet .hr-box-b{overflow:visible}@media(max-width:600px){.poa-sheet .hr-form{grid-template-columns:1fr}}';document.head.appendChild(s);}
function poaPicker(host,rows,selected,onchange,label,searchable=false){
 host.innerHTML='';const b=document.createElement('button'),l=document.createElement('div');b.type='button';b.setAttribute('aria-label',label);b.setAttribute('aria-expanded','false');l.className='poa-list';l.hidden=true;host.append(b,l);
 const set=()=>{b.textContent=(rows.find(r=>String(r[0])===String(selected))||['','Выберите…'])[1];};set();
 const close=()=>{l.hidden=true;b.setAttribute('aria-expanded','false');};const sheet=host.closest('.poa-sheet');
 if(sheet&&!sheet.hasAttribute('data-poa-outside')){sheet.setAttribute('data-poa-outside','1');sheet.addEventListener('pointerdown',e=>{for(const menu of sheet.querySelectorAll('.poa-picker')){if(!menu.contains(e.target)){const list=menu.querySelector('.poa-list'),button=menu.querySelector('button');if(list)list.hidden=true;if(button)button.setAttribute('aria-expanded','false');}}});}
 if(!rows.length){b.disabled=true;b.textContent='Нет доступных вариантов';}

 let search=null;
 if(searchable){search=document.createElement('input');search.type='search';search.placeholder='Поиск по ФИО';search.setAttribute('aria-label','Поиск по ФИО');search.autocomplete='off';l.append(search);
  search.oninput=()=>{const q=search.value.trim().toLocaleLowerCase('ru');for(const opt of l.querySelectorAll('button'))opt.hidden=!opt.hasAttribute('data-manual')&&!opt.textContent.toLocaleLowerCase('ru').includes(q);};}
 for(const [id,title] of rows){const o=document.createElement('button');o.type='button';o.textContent=title;if(id==='manual')o.setAttribute('data-manual','');o.onclick=()=>{selected=id;set();close();b.focus();onchange(id);};l.append(o);}
 // Safari can dispatch focusout with relatedTarget=null as an option is pressed, before click.
 b.onclick=()=>{l.hidden=!l.hidden;if(!l.hidden&&search){search.value='';search.oninput();}b.setAttribute('aria-expanded',String(!l.hidden));};
 host.onfocusout=e=>{if(e.relatedTarget&&!host.contains(e.relatedTarget))close();};
 host.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();b.focus();}if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const opts=Array.from(l.children).filter(o=>!o.hidden);if(!opts.length)return;l.hidden=false;b.setAttribute('aria-expanded','true');const i=opts.indexOf(document.activeElement);opts[(i+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length]?.focus();}};
}
// The modern module exposes a narrow issuer roster. No generic HR resource or private fields.
async function poaEmployees(narrow=false) {
 if(narrow){
  const payload=await poaApi('roster'),rows=Array.isArray(payload)?payload:payload?.rows;
  if(!Array.isArray(rows))throw Error('Список сотрудников недоступен');
  return rows.map(e=>({id:e.id,full_name:e.full_name,position:e.position,employment_type:e.employment_type}));
 }
 // Compatibility with an older installed plugin; retain its existing pagination.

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
 aPoaStyle();const options=await aPoaInit();
 if(!options||options.canIssue===false||(aDirectorView()&&!aDirectorPoa()))return hToast('Нет доступа к формированию');
 const formRole=ctx.api.auth?.role,formToken=hToken(),rosterAllowed=options.canUseRosterPassport!==false,narrowRoster=options.templates?.some(t=>t.unified);
 const formCurrent=()=>formRole===ctx.api.auth?.role&&formToken===hToken();
 let directory=[],directoryError=false;if(rosterAllowed)try{directory=await poaEmployees(narrowRoster);}catch{directoryError=true;}
 if(!formCurrent())return hToast('Роль изменилась. Откройте форму заново.');
 const token=poaUuid(),now=new Date(Date.now()+10800000).toISOString().slice(0,16);
 const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Сформировать доверенность<small>Выберите компанию, человека и скачайте Word для подписи.</small></div><button class="hr-x" aria-label="Закрыть">×</button></div><div class="hr-box-b poa-sheet"><div class="hr-form"></div><p role="status" class="poa-hint"></p><div class="poa-footer"><button type="button" class="hr-btn pri" data-issue>Скачать Word</button></div></div>');
 const box=m.querySelector('.poa-sheet'),form=box.querySelector('.hr-form'),msg=box.querySelector('[role=status]'),save=box.querySelector('[data-issue]');
 const fields={},holders={}; let entityId=ah.poaLe||'',employeeId='',manual=!rosterAllowed,t=null,busy=false,uncertain=false,period=7,scopeId='',phoneRevision=0,phonePending=false,dataRevision=0,dataPending=false,dataError=false,requiredData=null;
 function field(k,title,picker=false,type='text'){const el=document.createElement('div');el.className='hr-f';const label=document.createElement('label');label.textContent=title;el.append(label);const node=document.createElement(picker?'div':type==='textarea'?'textarea':'input');if(picker){node.className='poa-picker';}else{if(type!=='textarea')node.type=type;node.id='poa-'+token+'-'+k;node.autocomplete='off';label.htmlFor=node.id;node.name=k;}el.append(node);form.append(el);fields[k]=node;holders[k]=el;}
 field('issuer','Компания',true);field('person','Кому выдать',true);field('tpl','Тип доверенности',true);holders.tpl.classList.add('full');field('name','ФИО');field('position','Должность (если есть)');
 field('manualPassport','Паспортные данные представителя',false,'textarea');holders.manualPassport.classList.add('full');fields.manualPassport.maxLength=600;fields.manualPassport.placeholder='Серия, номер, кем и когда выдан';
 field('missingPassport','Недостающие паспортные данные',false,'textarea');holders.missingPassport.classList.add('full');fields.missingPassport.maxLength=600;fields.missingPassport.placeholder='Серия, номер, кем и когда выдан';
 field('missingRegistrationAddress','Недостающий адрес регистрации',false,'textarea');holders.missingRegistrationAddress.classList.add('full');fields.missingRegistrationAddress.maxLength=600;
 for(const k of ['missingPassport','missingRegistrationAddress']){const hint=document.createElement('small');hint.className='hr-hint';hint.textContent='Только для этой доверенности; кадровая карточка не меняется.';holders[k].append(hint);holders[k].hidden=true;}
 field('phone','Телефон для связи',false,'tel');fields.phone.maxLength=64;fields.phone.placeholder='+7 …';holders.phone.classList.add('full');
 const phoneHint=document.createElement('small');phoneHint.className='hr-hint';phoneHint.textContent='При необходимости укажите другой контактный номер.';holders.phone.append(phoneHint);
 field('scope','Полномочия',true);holders.scope.classList.add('full');
 const scopeHint=document.createElement('small');scopeHint.className='hr-hint';holders.scope.append(scopeHint);
 field('scopeTarget','Организация / адресат');holders.scopeTarget.classList.add('full');fields.scopeTarget.maxLength=240;
 field('scopeSubject','По какому вопросу / документу');holders.scopeSubject.classList.add('full');fields.scopeSubject.maxLength=350;
 field('scopeText','Точная формулировка полномочий',false,'textarea');holders.scopeText.classList.add('full');fields.scopeText.maxLength=3000;fields.scopeText.placeholder='Введите предоставленный или согласованный текст полномочий.';
 const details=document.createElement('details');details.className='full';details.innerHTML='<summary>Изменить даты и время · МСК</summary>';form.append(details);
 field('issued','Дата выдачи',false,'datetime-local');field('start','Начало срока',false,'datetime-local');field('end','Окончание срока',false,'datetime-local');
 const dates=document.createElement('div');dates.className='hr-form';for(const k of ['issued','start','end'])dates.append(holders[k]);details.append(dates);
 fields.issued.value=fields.start.value=now;
 const periods=document.createElement('div');periods.className='full';periods.innerHTML='<label>Срок</label><div class="poa-footer" aria-label="Быстрый выбор срока"></div><small data-period class="hr-hint"></small>';form.insertBefore(periods,details);
 // The form dates are Moscow wall-clock values; using UTC arithmetic avoids browser-timezone/DST interference.
 function monthEnd(start){const d=new Date(start+'Z');if(!Number.isFinite(+d))return '';const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,16);}
 const scopeChoice=()=>t?.scopeChoices?.find(c=>c.id===scopeId);
 const multiScope=()=>!!t?.multiScope, scopeItems=new Map();
 const chosen=()=>multiScope()?(t?.scopeChoices||[]).filter(c=>scopeItems.get(c.id)?.check.checked):[scopeChoice()].filter(Boolean);
 const selectedPayload=()=>chosen().map(c=>{const r=scopeItems.get(c.id);return {id:c.id,...(c.requiresTarget?{target:r.target.value.trim()}:{}),...(c.requiresSubject?{subject:r.subject.value.trim()}:{}),...(c.id==='other'?{text:r.text.value.trim()}:{})};});
 const supplemental=()=>!!(t?.unified&&options.missingEmployeeData&&employeeId);
 const showPassport=()=>supplemental()&&requiredData?.passportMissing===true;
 const showAddress=()=>supplemental()&&requiredData?.addressMissing===true&&chosen().some(c=>c.addressRequired);
 const reviewScope=()=>chosen().some(c=>c.reviewRequired)||(chosen().length>1&&chosen().some(c=>c.id==='other'));
 const customScope=()=>t?.unified&&scopeChoice()&&(scopeChoice().id==='other'||!scopeChoice().available);
 const strictMonth=()=>Number(chosen().find(c=>c.termMonths)?.termMonths||t?.termMonths)===1;
 const mismatch=()=>strictMonth()&&(fields.issued.value!==fields.start.value||fields.end.value!==monthEnd(fields.start.value));
 const updatePeriod=()=>{periods.querySelector('[data-period]').textContent=fields.end.value?'До '+fields.end.value.slice(0,10).split('-').reverse().join('.')+', '+fields.end.value.slice(11,16)+' МСК':'';for(const btn of periods.querySelectorAll('button')){const active=btn.dataset.preset===String(period);btn.disabled=!!t?.unified&&strictMonth()&&btn.dataset.preset!=='month';btn.classList.toggle('pri',active);btn.setAttribute('aria-pressed',String(active));}};
 function setPeriod(value,alignIssued=false){period=value;if(value==='month'&&alignIssued)fields.issued.value=fields.start.value;const from=Date.parse(fields.start.value+'Z');if(Number.isFinite(from)){fields.end.value=value==='month'?monthEnd(fields.start.value):new Date(from+value*86400000).toISOString().slice(0,16);}updatePeriod();}
 for(const [value,caption] of [[1,'1 день'],[7,'7 дней'],[30,'30 дней'],[90,'90 дней'],[365,'1 год'],['month','1 месяц · по бланку']]){const btn=document.createElement('button');btn.type='button';btn.className='hr-btn';btn.dataset.preset=String(value);btn.textContent=caption;btn.onclick=()=>{setPeriod(value,true);status();};btn.hidden=value==='month';periods.querySelector('.poa-footer').append(btn);}
 function defaultTerm(){periods.querySelector('[data-preset="month"]').hidden=!strictMonth();setPeriod(strictMonth()?'month':7,true);}
 setPeriod(7);fields.start.oninput=()=>{if(period)setPeriod(period);status();};fields.end.oninput=()=>{period=strictMonth()&&!mismatch()?'month':0;updatePeriod();status();};fields.issued.oninput=fields.name.oninput=fields.position.oninput=()=>status();
 function status(){const unified=!!t?.unified,manualPass=unified&&manual&&t?.passport;
 holders.name.hidden=!manual;holders.position.hidden=!manual||!t?.position;
 holders.manualPassport.hidden=!manualPass;holders.phone.hidden=holders.scope.hidden=!unified;holders.scopeText.hidden=multiScope()||!customScope();holders.scopeTarget.hidden=multiScope()||!scopeChoice()?.requiresTarget;holders.scopeSubject.hidden=multiScope()||!scopeChoice()?.requiresSubject;scopeHint.textContent=multiScope()?'Выберите одно или несколько полномочий. Почту по прежнему бланку оформляют отдельно.':scopeChoice()?.description||'';
 if(multiScope()){const ids=chosen().map(c=>c.id),exclusive=chosen().some(c=>c.exclusive);for(const [id,r] of scopeItems){r.check.disabled=!r.check.checked&&((t.scopeChoices.find(c=>c.id===id)?.exclusive&&ids.length>0)||exclusive||(id==='representation'&&ids.includes('representationExtended'))||(id==='representationExtended'&&ids.includes('representation')));r.details.hidden=!r.check.checked;}}
 holders.missingPassport.hidden=!showPassport();holders.missingRegistrationAddress.hidden=!showAddress();
 if(!showPassport())fields.missingPassport.value='';if(!showAddress())fields.missingRegistrationAddress.value='';
 const needsExtraPassport=showPassport()&&!fields.missingPassport.value.trim(),needsExtraAddress=showAddress()&&!fields.missingRegistrationAddress.value.trim(),needsData=supplemental()&&(dataPending||dataError||!requiredData||needsExtraPassport||needsExtraAddress);
 const needsScope=unified&&(multiScope()?(!chosen().length||selectedPayload().some(c=>Object.values(c).some(v=>!v))):(!scopeChoice()||customScope()&&!fields.scopeText.value.trim()||scopeChoice()?.requiresTarget&&!fields.scopeTarget.value.trim()||scopeChoice()?.requiresSubject&&!fields.scopeSubject.value.trim())),needsPass=manualPass&&!fields.manualPassport.value.trim(),needsPhone=unified&&!fields.phone.value.trim(),issuerMissing=unified&&Array.isArray(t.needs)&&t.needs.length>0;
 save.disabled=busy||!entityId||!t||!options.ready||(!employeeId&&(!manual||!fields.name.value.trim()))||needsScope||needsPass||needsData||needsPhone||issuerMissing||(unified&&(phonePending||mismatch()));
 if(uncertain)return;
 if(issuerMissing){msg.textContent='В карточке компании не хватает реквизитов: '+t.needs.join(', ')+'.';return;}
 if(unified&&mismatch()){msg.textContent='Для выбранных полномочий установлен срок в один календарный месяц с даты выдачи.';return;}
 msg.textContent=!entityId?'Сначала выберите компанию.':!t?'Для компании нет доступного типа доверенности или тип ещё не выбран.':!options.ready?'Формирование Word временно недоступно.':mismatch()?'По этому бланку срок — 1 календарный месяц с даты выдачи. При другом сроке Word будет черновиком.':(!employeeId&&!manual)?'Выберите человека из справочника.':supplemental()&&dataPending?'Проверяем наличие обязательных данных…':supplemental()&&dataError?'Не удалось проверить кадровые данные. Выберите сотрудника повторно или обратитесь в кадровую службу.':needsExtraPassport?'Введите недостающие паспортные данные для этой доверенности.':needsExtraAddress?'Введите недостающий адрес регистрации для этой доверенности.':needsScope?'Выберите полномочия и заполните обязательные поля.':needsPass?'Укажите паспортные данные представителя вручную.':phonePending&&unified?'Подгружаем контактный телефон…':needsPhone?'Укажите телефон для связи.':reviewScope()?'Word будет скачан и внесён в реестр как черновик для проверки юристом до подписи.':(t.sampleOnly||t.incomplete||!unified&&manual&&t.passport)?'Word потребует дополнения перед подписью.':'Word будет внесён в реестр; подпись оформляется отдельно.';}
 fields.phone.oninput=()=>{phoneRevision++;phonePending=false;status();};fields.scopeTarget.oninput=fields.scopeSubject.oninput=fields.scopeText.oninput=fields.manualPassport.oninput=fields.missingPassport.oninput=fields.missingRegistrationAddress.oninput=status;
 async function checkRequirements(id){
  const revision=++dataRevision;if(!supplemental()||!formCurrent())return;
  dataPending=true;dataError=false;status();
  try{const r=await poaApi('requirements',undefined,id);if(formCurrent()&&revision===dataRevision&&String(employeeId)===String(id)){
   if(String(r?.id)!==String(id)||typeof r.passportMissing!=='boolean'||typeof r.addressMissing!=='boolean')throw Error('Неверный ответ');
   requiredData=r;}}
  catch{if(revision===dataRevision){requiredData=null;dataError=true;}}
  finally{if(revision===dataRevision){dataPending=false;status();}}
 }
 async function fill(id){
  const revision=++phoneRevision;manual=id==='manual';employeeId=manual?'':id;fields.name.value='';fields.position.value='';fields.manualPassport.value='';fields.phone.value='';fields.missingPassport.value='';fields.missingRegistrationAddress.value='';dataRevision++;requiredData=null;dataPending=false;dataError=false;
  phonePending=!!employeeId&&!!t?.unified;status();if(supplemental())checkRequirements(employeeId);
  if(!rosterAllowed||!employeeId||!t?.unified||!formCurrent())return;
  try{const e=narrowRoster?await poaApi('roster',undefined,employeeId):null;if(formCurrent()&&revision===phoneRevision&&!fields.phone.value&&String(e?.id)===String(id)&&typeof e?.phone==='string')fields.phone.value=e.phone.slice(0,64);
  }catch{/* Existing ACL denial or absent record: use a manually entered contact. */}
  finally{if(revision===phoneRevision){phonePending=false;status();}}
 }
 function scopes(){
 scopeId='';fields.scopeText.value=fields.scopeTarget.value=fields.scopeSubject.value='';scopeItems.clear();const choices=t?.scopeChoices||[];
 const changed=()=>{if(strictMonth())defaultTerm();else if(period==='month')defaultTerm();else {periods.querySelector('[data-preset="month"]').hidden=true;updatePeriod();}status();};
 if(!multiScope()){fields.scope.className='poa-picker';poaPicker(fields.scope,choices.map(c=>[c.id,c.title]),'',id=>{scopeId=id;fields.scopeText.value=fields.scopeTarget.value=fields.scopeSubject.value='';changed();},'Полномочия');return;}
 fields.scope.className='';fields.scope.replaceChildren();fields.scope.setAttribute('role','group');fields.scope.setAttribute('aria-label','Полномочия');
 for(const c of choices){
  const card=document.createElement('div');card.className='hr-f';card.style.cssText='padding:10px 12px;border:1px solid var(--border,#d9d9d9);border-radius:8px;margin-bottom:8px';
  const label=document.createElement('label');label.style.cssText='display:flex;align-items:center;gap:8px';const check=document.createElement('input');check.type='checkbox';check.name='scope-'+c.id;check.style.cssText='width:16px;flex-shrink:0;height:16px';label.append(check,document.createTextNode(c.title));card.append(label);
  const caption=document.createElement('small');caption.className='hr-hint';caption.textContent=c.description;card.append(caption);
  const details=document.createElement('div');details.hidden=true;details.style.cssText='padding-top:8px';const r={check,details};
  function scopedField(k,title,max,area=false){const wrapper=document.createElement('div');wrapper.className='hr-f';const label=document.createElement('label');label.textContent=title;const i=document.createElement(area?'textarea':'input');i.id='poa-'+token+'-'+c.id+'-'+k;i.name=c.id+'-'+k;i.maxLength=max;i.autocomplete='off';label.htmlFor=i.id;i.oninput=status;wrapper.append(label,i);details.append(wrapper);r[k]=i;}
  if(c.requiresTarget)scopedField('target',c.id==='goods'?'Поставщик':'Организации / адресаты',240);
  if(c.requiresSubject)scopedField('subject',c.id==='goods'?'Поставка / заказ':'Вопросы / документы',350);
  if(c.id==='other')scopedField('text','Точная формулировка полномочий',3000,true);
  check.onchange=()=>{if(!check.checked)for(const k of ['target','subject','text'])if(r[k])r[k].value='';changed();};
  card.append(details);fields.scope.append(card);scopeItems.set(c.id,r);
 }
 }

 function templates(){const ts=(options.templates||[]).filter(x=>x.direct&&String(x.entityId)===String(entityId));const unified=ts.find(x=>x.unified),complete=ts.filter(x=>!x.incomplete&&!x.sampleOnly);t=unified||(ts.length===1?ts[0]:complete.length===1?complete[0]:null);holders.tpl.hidden=!!unified||ts.length<2;poaPicker(fields.tpl,ts.map(x=>[x.key,x.title]),t?.key||'',key=>{t=ts.find(x=>x.key===key);defaultTerm();status();},'Тип доверенности');scopes();defaultTerm();if(t?.unified&&employeeId&&!fields.phone.value)fill(employeeId);else if(supplemental()&&!requiredData&&!dataPending)checkRequirements(employeeId);status();}
 const emps=directory.map(e=>[String(e.id),e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')]);
 poaPicker(fields.person,[...emps,['manual','Нет в справочнике · ввести вручную']],manual?'manual':'',fill,'Кому выдать',rosterAllowed);
 if(!rosterAllowed){fields.person.querySelector('button').disabled=true;const note=document.createElement('small');note.className='hr-hint';note.textContent='Для автозаполнения кадровых данных используйте доступную роль АХО или администратора. Сейчас можно ввести представителя вручную.';holders.person.append(note);}
 if(directoryError){const note=document.createElement('small');note.className='hr-hint';note.textContent='Не удалось загрузить справочник.';holders.person.append(note);}
 poaPicker(fields.issuer,ah.d.les.map(e=>[String(e.id),e.name]),entityId,id=>{entityId=id;templates();},'Компания');templates();
 save.onclick=async()=>{
 if(busy||!t||save.disabled)return;
 if(!formCurrent()){save.disabled=true;msg.textContent='Роль изменилась. Откройте форму заново.';return;}
 const e=directory.find(x=>String(x.id)===String(employeeId)),v={requestId:token,entityId,employeeId,kind:e?.employment_type||(manual&&t.unified?'external':'staff'),templateKey:t.key,templateVersion:t.version,issued:fields.issued.value,start:fields.start.value,end:fields.end.value};
 if(manual){v.name=fields.name.value.trim();if(t.position)v.position=fields.position.value.trim();}
 if(t.unified){if(multiScope())v.scopes=selectedPayload();else{v.scopeId=scopeId;if(customScope())v.scopeText=fields.scopeText.value.trim();if(scopeChoice()?.requiresTarget)v.scopeTarget=fields.scopeTarget.value.trim();if(scopeChoice()?.requiresSubject)v.scopeSubject=fields.scopeSubject.value.trim();}if(fields.phone.value.trim())v.phone=fields.phone.value.trim();if(manual&&t.passport)v.manualPassport=fields.manualPassport.value.trim();if(showPassport())v.missingPassport=fields.missingPassport.value.trim();if(showAddress())v.missingRegistrationAddress=fields.missingRegistrationAddress.value.trim();}
 if(!v.issued||!v.start||!v.end||v.start<v.issued||v.end<=v.start){msg.textContent='Проверьте даты: окончание должно быть позже начала.';details.open=true;return;}
 busy=true;form.inert=true;save.disabled=true;m.querySelector('.hr-x').disabled=true;msg.textContent='Формируем Word…';
 try{const out=await poaApi('issue',v);m.remove();ah.tab='poa';ah.poaStatus='';ah.poaLe='';try{await aPoaDownload(out.id,out.number);hToast(out.status==='draft_incomplete'?'Черновик Word скачан. Проверьте указанные основания до подписи.':'Word скачан. Запись внесена в реестр.');}catch{hToast('Запись сохранена. Повторите скачивание Word из реестра.');}await aReload();}
 catch(e){uncertain=!e.response;msg.textContent=uncertain?'Ответ не получен. Нажмите повторно в этом окне, чтобы проверить тот же запрос.':({403:'Недостаточно прав для оформления. Проверьте доступ к справочнику сотрудников.',409:'Данные или бланк изменились. Откройте форму заново.',422:'Проверьте указанные поля доверенности и обязательные реквизиты. Если кадровые данные изменились, откройте форму заново.',429:'Слишком много попыток. Повторите позднее.',503:'Формирование Word временно недоступно.'}[e.response?.status]||'Не удалось сформировать Word. Проверьте данные и повторите.');}
 finally{busy=false;form.inert=uncertain;m.querySelector('.hr-x').disabled=false;save.disabled=false;}
 };
}
