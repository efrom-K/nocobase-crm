// Shared by the two native records-office tabs. All result text is DOM text, not markup.
(async function(){
 const kind=paperworkKind, journal=kind==='journal',title=journal?'Журнал учета':'Исходящая корреспонденция';
 ctx.render('<section class="pw-root" aria-label="Делопроизводство"></section>');
 const root=ctx.element.querySelector('.pw-root');if(!root)return;
 function el(tag,props={},...kids){const n=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(v!==false&&v!=null)n.setAttribute(k,v===true?'':v);}n.append(...kids.filter(k=>k!==null&&k!==undefined));return n;}
 const token=localStorage.getItem('NOCOBASE_TOKEN'),role=ctx.api.auth?.role,alive=()=>root.isConnected&&role===ctx.api.auth?.role&&token===localStorage.getItem('NOCOBASE_TOKEN');
 const btn=(label,fn,primary=false)=>el('button',{type:'button',class:'ant-btn '+(primary?'ant-btn-primary':'ant-btn-default'),onclick:fn},label);
 function input(type='text',opts={}){return el('input',{type,class:'ant-input',...opts});}
 function opt(value,label){return el('option',{value},label);}
 const control=(name,field)=>{field.setAttribute('aria-label',name);return el('label',{},el('span',{},name),field);};
 const objectSelect=()=>el('select',{class:'ant-input'},...objects.map(o=>opt(String(o.id),o.name)));
 async function req(path='',data,raw=false){if(!alive())throw Error('Обновите вкладку');const r=await fetch('/rqsvc/paperwork/'+kind+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'X-Role':role,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});if(!alive()){root.replaceChildren();throw Error('Активная роль изменилась');}if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Не удалось выполнить запрос');return raw?r.blob():r.json();}
 const query=v=>Object.entries(v).map(([k,val])=>encodeURIComponent(k)+'='+encodeURIComponent(val)).join('&');
 const css=el('style',{},`.pw-root{color:inherit}.pw-root .pw-tools,.pw-actions,.pw-page{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pw-tools{margin:8px 0 16px}.pw-root .pw-tools input,.pw-root .pw-tools select{width:auto;min-width:8rem;max-width:100%}.pw-root .ant-btn{cursor:pointer;min-height:32px}.pw-grid{overflow:auto;max-width:100%}.pw-grid table{width:100%;border-spacing:0}.pw-grid th,.pw-grid td{text-align:left;padding:10px 12px;border-bottom:1px solid var(--ant-color-border-secondary,#eee);vertical-align:top}.pw-grid th{font-weight:600;background:var(--ant-table-header-bg,#fafafa);white-space:nowrap}.pw-grid th button,.pw-link{background:none;border:0;color:inherit;cursor:pointer;font:inherit;padding:0}.pw-link,.pw-grid a{color:var(--ant-color-link,#245391);text-decoration:underline}.pw-page{justify-content:flex-end;margin-top:12px}.pw-root dialog{border:1px solid #d5d9df;border-radius:9px;padding:20px;max-width:min(660px,94vw);max-height:85vh;width:100%;overflow:auto;color:inherit;background:var(--ant-color-bg-elevated,white)}.pw-root dialog::backdrop{background:#0005}.pw-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.pw-fields label{display:grid;gap:4px}.pw-fields .ant-input,.pw-fields textarea,.pw-fields select{width:100%;min-width:0}.pw-wide{grid-column:1/-1}.pw-actions{margin-top:16px;justify-content:flex-end}.pw-note{color:#656e7a}.pw-error{color:#a72929;min-height:1em}.pw-root details{margin:8px 0}.pw-root details label{display:inline-flex;gap:6px;margin:6px}.pw-root h2{margin:2px 0 8px}.pw-root a:focus-visible,.pw-root button:focus-visible{outline:2px solid currentColor}@media(max-width:650px){.pw-fields{grid-template-columns:1fr}.pw-root .pw-tools input,.pw-root .pw-tools select{width:100%}.pw-grid table{min-width:690px}.pw-root dialog{box-sizing:border-box}}`);
 let page=1,sort='object',dir='asc',sequence=0,objects=[],global=false,write=false,remove=false,timer,rows=[],pageSize=20;
 const state=el('p',{'role':'status'},'Загрузка…'),grid=el('div',{class:'pw-grid ant-table-wrapper'}),tools=el('div',{class:'pw-tools'}),pages=el('div',{class:'pw-page ant-pagination'}),cols=el('details',{},el('summary',{},'Столбцы'));
 root.append(css,el('h2',{},title),tools,cols,state,grid,pages);
 const headings=journal?{object:'Объект',day:'Дата',number:'Номер договора',inn:'ИНН',party:'Контрагент'}:{object:'Объект',number:'Номер',day:'Дата',party:'Организация / адресат',summary:'Содержание',contract:'Договор',scan:'Скан письма'};
 let storage,order=Object.keys(headings),hidden=new Set();
 const savePrefs=()=>{try{localStorage.setItem(storage,JSON.stringify({order,hidden:[...hidden],pageSize}));}catch{}};
 function columnControls(){cols.replaceChildren(el('summary',{},'Столбцы'));
  for(const [idx,k] of order.entries()){const box=input('checkbox');box.checked=!hidden.has(k);
   box.onchange=()=>{if(!box.checked&&hidden.size>=order.length-1){box.checked=true;return;}if(box.checked)hidden.delete(k);else hidden.add(k);savePrefs();refresh();};
   const move=step=>{[order[idx],order[idx+step]]=[order[idx+step],order[idx]];savePrefs();columnControls();refresh();};
   const prev=btn('↑',()=>move(-1)),next=btn('↓',()=>move(1));prev.setAttribute('aria-label','Переместить выше: '+headings[k]);next.setAttribute('aria-label','Переместить ниже: '+headings[k]);prev.disabled=idx===0;next.disabled=idx===order.length-1;
   cols.append(el('div',{},control(headings[k],box),prev,next));}
 }
 const filter=input('search',{placeholder:'Поиск', 'aria-label':'Поиск'}),obj=el('select',{class:'ant-input','aria-label':'Фильтр по объекту'},opt('','Все объекты'));
 const refresh=async()=>{let seq=++sequence;state.textContent='Загрузка…';try{const params=query({q:filter.value,object:obj.value,sort,dir,page,size:pageSize}),result=await req('?'+params);if(seq!==sequence||!alive())return;rows=result.rows;
 if(!rows.length&&page>1){page--;return refresh();}
 grid.replaceChildren();pages.replaceChildren();state.textContent=rows.length?'':'Записей нет';
 const keys=order.filter(k=>!hidden.has(k)),thead=el('tr');
 for(const k of keys){const h=el('th',{scope:'col'});if(['contract','scan'].includes(k))h.append(headings[k]);else{const b=btn(headings[k]+(sort===k?(dir==='asc'?' ↑':' ↓'):''),()=>{dir=sort===k&&dir==='asc'?'desc':'asc';sort=k;page=1;refresh();});h.append(b);}thead.append(h);}
 if(write)thead.append(el('th',{scope:'col'},'Действия'));
 const tb=el('tbody',{class:'ant-table-tbody'});for(const r of rows){const row=el('tr',{class:'ant-table-row'});for(const k of keys){const td=el('td',{}),value={object:objects.find(o=>o.id===r.object_id)?.name||'Общеофисное',number:r.number,day:r.day.split('-').reverse().join('.'),inn:r.party.inn,party:r.party.tenant_name,summary:r.summary,contract:r.contract_label}[k]||'';
 if(k==='scan'){td.append(btn('Скачать',async()=>{try{const b=await req('/'+r.id+'/scan',undefined,true),url=URL.createObjectURL(b),anchor=el('a',{href:url,download:r.scan_name});anchor.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(e){state.textContent=e.message;}}));}
 else if(r.href&&((k==='number'&&journal)||k==='contract'))td.append(el('a',{href:r.href},value||r.number));else td.append(value||'—');row.append(td);}
 if(write)row.append(el('td',{},btn('Изменить',()=>editor(r))));tb.append(row);}
 const table=el('table',{'aria-label':title},el('thead',{class:'ant-table-thead'},thead),tb);grid.append(el('div',{class:'ant-table ant-table-small'},el('div',{class:'ant-table-container'},table)));
 const prev=btn('Назад',()=>{page--;refresh();}),next=btn('Далее',()=>{page++;refresh();});prev.disabled=page<=1;next.disabled=page*pageSize>=result.total;
 const size=el('select',{'aria-label':'Строк на странице'},...[10,20,50,100].map(n=>opt(n,String(n))));size.value=String(pageSize);size.onchange=()=>{pageSize=+size.value;savePrefs();page=1;refresh();};pages.append('Всего: '+result.total,prev,'Стр. '+page,next,size);
 }catch(e){if(seq===sequence){grid.replaceChildren();pages.replaceChildren();state.textContent=e.message;}}};
 function editor(r){
  const dialog=el('dialog'),f=el('form'),fields=el('div',{class:'pw-fields'}),err=el('p',{class:'pw-error',role:'alert'}),note=el('p',{class:'pw-note','aria-live':'polite'});
  const o=objectSelect();o.prepend(opt('',!journal&&global?'Общеофисное (без объекта)':'Выберите объект'));o.required=journal||!global;o.value=r?.object_id||obj.value||'';
  const date=input('date',{required:true}),n=input('text',{required:true,maxlength:100}),inn=input('text',{maxlength:12,inputmode:'numeric',pattern:journal?'[0-9]{10}|[0-9]{12}':'([0-9]{10}|[0-9]{12})?',required:journal}),name=input('text',{required:true,maxlength:300,autocomplete:'off'});
  const iso=new Date();iso.setMinutes(iso.getMinutes()-iso.getTimezoneOffset());date.value=r?.day||iso.toISOString().slice(0,10);n.value=r?.number||'';inn.value=r?.party.inn||'';name.value=r?.party.tenant_name||'';
  fields.append(control('Объект',o),control('Дата',date),control(journal?'Номер договора':'Номер письма',n),control(journal?'ИНН':'ИНН (необязательно)',inn),control(journal?'Контрагент':'Организация / адресат',name));
  const more={},suggestions=el('div',{class:'pw-wide'}),contracts=el('select',{class:'ant-input'},opt('','Без договора')),summary=el('textarea',{class:'ant-input',rows:3,maxlength:2000}),scan=input('file',{accept:'.pdf,.png,.jpg,.jpeg'});
  let contractMap=new Map(),seq=0,it=0,lookupTimer,partyTimer,ct=0;
  if(journal){
   for(const [k,label] of Object.entries({kpp:'КПП',ogrn:'ОГРН / ОГРНИП',legal_address:'Юридический адрес',director:'Руководитель',director_post:'Должность руководителя',tenant_type:'Тип контрагента'})){const e=input('text',{maxlength:k==='legal_address'?1024:300});e.value=r?.party[k]||'';more[k]=e;fields.append(control(label,e));}
   // One lookup per completed INN. Never erase hand-entered data if the provider is offline.
   const autoValues=new Map();let sourceInn=inn.value;
   if(r){autoValues.set(name,name.value);for(const field of Object.values(more))autoValues.set(field,field.value);}
   inn.oninput=()=>{clearTimeout(lookupTimer);const num=inn.value,t=++it;
    if(num!==sourceInn){for(const [field,original] of autoValues)if(field.value===original)field.value='';autoValues.clear();sourceInn=num;note.textContent='';}if(!/^(?:\d{10}|\d{12})$/.test(num))return;const before=new Map([name,...Object.values(more)].map(e=>[e,e.value]));
    lookupTimer=setTimeout(async()=>{try{const response=await fetch('/rqsvc/registry/requisites',{method:'POST',headers:{Authorization:'Bearer '+token,'X-Role':role,'Content-Type':'application/json'},body:JSON.stringify({kind:'inn',value:num})});if(!response.ok)throw Error();const v=await response.json();if(!alive()||!dialog.open||t!==it)return;if(!v?.data)throw Error();const d=v.data,vals={tenant_name:d.name?.short_with_opf||v.value,kpp:d.kpp,ogrn:d.ogrn,legal_address:d.address?.unrestricted_value||d.address?.value,director:d.management?.name,director_post:d.management?.post,tenant_type:d.type==='INDIVIDUAL'?'ИП':'Юрлицо'};for(const [k,value] of Object.entries(vals)){const e=k==='tenant_name'?name:more[k];if(e.value===before.get(e)){e.value=value||'';autoValues.set(e,e.value);}}note.textContent='Реквизиты подставлены. Проверьте перед сохранением.';}catch{if(t===it)note.textContent='Не нашли реквизиты. Заполните их вручную.';}},300);};
  }else{
   summary.required=true;summary.value=r?.summary||'';scan.required=!r;
   const refreshContracts=async(keep)=>{const t=++ct;contractMap.clear();contracts.replaceChildren(opt('','Без договора'));if(!name.value.trim())return;
    try{const data=await req('/contracts?'+query({name:name.value,inn:inn.value,object:o.value}));if(t!==ct||!dialog.open)return;for(const item of data){const key=item.stage+':'+item.id;contractMap.set(key,item);contracts.append(opt(key,item.number+' · '+({active:'Активный',forming:'Формирующийся',completed:'Архив'}[item.stage])));}if(keep&&contractMap.has(keep))contracts.value=keep;}catch(e){if(t===ct)note.textContent='Договоры не загрузились. Письмо можно оформить без договора.';}};
   const find=()=>{clearTimeout(partyTimer);const version=++seq;++ct;contractMap.clear();contracts.replaceChildren(opt('','Без договора'));suggestions.replaceChildren();if(name.value.trim().length<2)return;partyTimer=setTimeout(async()=>{try{const results=await req('/parties?'+query({q:name.value,object:o.value}));if(version!==seq||!dialog.open)return;suggestions.replaceChildren(...results.map(p=>btn(p.tenant_name+(p.inn?' · '+p.inn:''),()=>{++seq;name.value=p.tenant_name;inn.value=p.inn;suggestions.replaceChildren();refreshContracts();})));}catch{if(version===seq)note.textContent='Введите адресата вручную.';}},220);};
   name.oninput=()=>{inn.value='';find();};inn.oninput=()=>{clearTimeout(lookupTimer);++ct;contractMap.clear();contracts.replaceChildren(opt('','Без договора'));lookupTimer=setTimeout(()=>refreshContracts(),300);};o.onchange=()=>{++seq;suggestions.replaceChildren();refreshContracts();};
   fields.append(suggestions,control('Договор (необязательно)',contracts),control('Содержание',summary),control(r?'Заменить скан ('+r.scan_name+')':'Скан письма · PDF, JPEG или PNG до 5 МБ',scan));
   if(r)setTimeout(()=>refreshContracts(r.contract_stage+':'+r.contract_id),0);
  }
  const save=el('button',{type:'submit',class:'ant-btn ant-btn-primary'},'Сохранить'),actions=el('div',{class:'pw-actions'});
  if(r&&remove)actions.append(btn('Удалить',async()=>{if(!confirm('Удалить запись № '+r.number+'?'))return;try{await req('/'+r.id+'/delete',{version:r.version});dialog.close();refresh();}catch(e){err.textContent=e.message;}}));
  actions.append(btn('Отмена',()=>dialog.close()),save);
  f.append(el('h3',{},r?'Изменить запись':journal?'Присвоить номер договору':'Зарегистрировать письмо'),fields,note,err,actions);dialog.append(f);root.append(dialog);
  dialog.addEventListener('close',()=>{clearTimeout(lookupTimer);clearTimeout(partyTimer);dialog.remove();},{once:true});dialog.showModal();
  f.onsubmit=async ev=>{ev.preventDefault();if(save.disabled)return;save.disabled=true;err.textContent='';
   try{const party={tenant_name:name.value,inn:inn.value};for(const [k,v] of Object.entries(more))party[k]=v.value;
    const c=contractMap.get(contracts.value),data={object_id:o.value?Number(o.value):null,day:date.value,number:n.value,party,summary:summary.value,contract:c?{stage:c.stage,id:c.id}:null,version:r?.version};
    const file=scan.files?.[0];if(file){if(file.size>5*1024*1024)throw Error('Скан больше 5 МБ');const base64=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=()=>no(Error('Не удалось прочитать скан'));reader.readAsDataURL(file);});data.scan={name:file.name,data:base64};}
    await req(r?'/'+r.id:'',data);dialog.close();page=1;await refresh();
   }catch(e){err.textContent=e.message;}finally{save.disabled=false;}
  };
 }
 try{const options=await req('/options');objects=options.objects;global=options.global;write=options.write;remove=options.remove;
 obj.append(...objects.map(o=>opt(o.id,o.name)));if(!journal&&global)obj.append(opt('none','Общеофисное'));
 tools.append(filter,obj);if(write)tools.append(btn(journal?'Присвоить номер':'Зарегистрировать письмо',()=>editor(),true));
 storage='crm.paperwork.settings.'+options.userId+'.'+kind;
 try{const saved=JSON.parse(localStorage.getItem(storage)||'{}');
  if(Array.isArray(saved.order))order=[...new Set([...saved.order.filter(k=>Object.hasOwn(headings,k)),...order])];
  if(Array.isArray(saved.hidden))hidden=new Set(saved.hidden.filter(k=>Object.hasOwn(headings,k)));if(hidden.size>=order.length)hidden.clear();
  if([10,20,50,100].includes(saved.pageSize))pageSize=saved.pageSize;
 }catch{}columnControls();
 tools.append(btn('Обновить',()=>refresh()));
 const monitor=setInterval(()=>{if(!alive()){clearInterval(monitor);root.replaceChildren();return;}
  if(journal&&!document.hidden&&!root.querySelector('dialog[open]')&&rows.some(r=>!r.href))refresh();},45000);
 filter.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{page=1;refresh();},200);};obj.onchange=()=>{page=1;refresh();};await refresh();
 }catch(e){state.textContent=e.message;}
})();
