// Read-only layout drafts may be previewed; only a verified approver can activate a version.
function poaSaveBase64(f){const bytes=Uint8Array.from(atob(f.base64),c=>c.charCodeAt(0)),u=URL.createObjectURL(new Blob([bytes],{type:f.mime}));const a=document.createElement('a');a.href=u;a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
async function poaDraftPanel(initialCompany,after){
 await aPoaInit();if(!poaOptions)return;
 const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Бланки доверенностей<small>Макет не является доверенностью и не вносится в реестр</small></div><button class="hr-x" aria-label="Закрыть">×</button></div><div class="hr-box-b poa-sheet"><div class="hr-form"></div><p role="status" class="poa-hint"></p><div data-paper></div><div class="poa-footer"><button class="hr-btn" data-sample>Скачать черновик Word</button><button class="hr-btn pri" data-check>Проверить версию</button><button class="hr-btn pri" disabled data-approve>Утвердить версию для юрлица</button></div></div>',true);
 const box=m.querySelector('.poa-sheet'),form=box.querySelector('.hr-form'),msg=box.querySelector('[role=status]'),paper=box.querySelector('[data-paper]'),sample=box.querySelector('[data-sample]'),check=box.querySelector('[data-check]'),approve=box.querySelector('[data-approve]'),fields={};
 let entityId=initialCompany||'',layoutKey='',proof=null,locked=false,serial=0,pending=null,preset={};
 const reset=()=>{proof=null;approve.disabled=true;paper.replaceChildren();msg.textContent='';};
 const add=(k,label,type)=>{const f=document.createElement('div');f.className='hr-f'+(type==='area'?' full':'');const l=document.createElement('label');l.textContent=label;const n=document.createElement(type==='picker'?'div':type==='area'?'textarea':'input');if(type==='picker'){n.className='poa-picker';}else{n.id='poa-approve-'+k;n.autocomplete='off';l.htmlFor=n.id;if(type==='check')n.type='checkbox';else if(type!=='area')n.type='text';}f.append(l,n);form.append(f);fields[k]=n;return n;};
 poaPicker(add('company','Юрлицо','picker'),ah.d.les.map(x=>[String(x.id),x.name]),String(entityId),v=>{entityId=v;renderLayouts();},'Юрлицо бланка');
 const layoutHolder=add('template','Основа оформления','picker');
 function updateDraft(changed){
  const ticket=++serial;preset={};pending=null;reset();const entry=(poaOptions.layouts||[]).find(x=>x.key===layoutKey);
  const sampleOnly=!!entry?.sampleOnly;check.hidden=approve.hidden=sampleOnly||!poaOptions.canApprove;for(const k of [...labels.map(row=>row[0]),'confirmed','explicitIssuerMapping'])if(fields[k])fields[k].parentElement.hidden=sampleOnly;
  if(changed){for(const [k] of labels)if(fields[k])fields[k].value='';for(const k of ['confirmed','explicitIssuerMapping'])if(fields[k])fields[k].checked=false;if(entry?.title&&fields.title)fields.title.value=entry.title;}
  if(!entityId){msg.textContent='Выберите юрлицо, чтобы увидеть его бланки.';return;}
  if(!entry){msg.textContent='Для этого юрлица пока нет заготовок.';return;}
  const co=ah.d.les.find(x=>String(x.id)===String(entityId));
  const missing=[['inn','ИНН'],['ogrn','ОГРН / ОГРНИП']].filter(([k])=>co&&Object.prototype.hasOwnProperty.call(co,k)&&!String(co[k]||'').trim()).map(([,s])=>s);
  msg.textContent=(entry.source==='neutral'?'Нейтральный черновик: оформленный образец этого юрлица не подтверждён. ':entry.source==='sample'?'По оформленному образцу этого юрлица. ':'')+
  (missing.length?'В карточке не заполнены '+missing.join(', ')+'. ':'')+'Черновик можно скачать. Для выдачи АХО сверяет полномочия, подписанта и утверждает версию.';
  pending=poaApi('draft',{entityId,layoutKey,defaultsOnly:true}).then(res=>{
   if(ticket!==serial||!m.isConnected)return;
   // Director is taken ONLY from the regular list available under this user's active role, never from an admin lookup.
   const own=res?.fields||{},director=typeof co?.director==='string'?co.director.trim():'';
   const signer=res.individual&&/^ИП\s|^Индивидуальный предприниматель\s/i.test(co?.name||'')?co.name:
    director?((res.signerRole?res.signerRole+' ':'')+director):'';
   preset={...own,signer,issuerConfirmation:co?.name||''};
   for(const [k,val] of Object.entries(preset))if(fields[k]&&!fields[k].value)fields[k].value=val;
   const unresolved=labels.filter(([k])=>k!=='issuerConfirmation'&&(!String(fields[k]?.value||preset[k]||'').trim()||/[\[\]⟦⟧]/.test(String(fields[k]?.value||preset[k]||'')))).map(([,label])=>label);
   if(sampleOnly){msg.textContent='Очищенный образец из реестра. Исходные ограничения относятся к конкретному случаю и требуют отдельной сверки. Эта версия не выдаётся. Можно скачать Word.';return;}
   msg.textContent+=' '+(signer?'Подписант предложен из карточки CRM: сверьте должность и полномочия. ':'')+
    (unresolved.length?'Нужно сверить и дополнить: '+unresolved.join('; ')+'.':'Доступные данные подставлены. Сверьте текст перед утверждением.');
  }).catch(()=>{if(ticket===serial)msg.textContent+=' Автозаполнение недоступно; обновите форму.';});
 }
 function renderLayouts(){
  const rows=(poaOptions.layouts||[]).filter(l=>!l.entityId||String(l.entityId)===String(entityId));
  layoutKey=rows[0]?.key||'';poaPicker(layoutHolder,rows.map(x=>[x.key,x.label]),layoutKey,v=>{layoutKey=v;updateDraft(true);},'Основа оформления');
  updateDraft(true);
 }
 const labels=[['issuerLabel','Полное наименование доверителя'],['title','Название и назначение бланка'],['place','Место составления'],['signer','ФИО и должность проверенного подписанта'],['basis','Основание полномочий подписанта'],['scope','Точный объём полномочий представителя (дословно из согласованного бланка)'],['redelegation','Условие о передоверии из согласованного бланка'],['approvalRef','Ссылка или обозначение проверяемого образца'],['issuerConfirmation','Юрлицо для подтверждения']];
 if(poaOptions.canApprove){
  for(const [k,l] of labels)add(k,l,['basis','scope','redelegation'].includes(k)?'area':'text');
  add('explicitIssuerMapping','Проверено: этот макет и полномочия относятся к выбранному юрлицу','check');
  add('confirmed','Утверждаю этот текст, сроковые поля и подписанта для оформления новых документов','check');
 }else{check.hidden=true;approve.hidden=true;msg.textContent='Доступен ознакомительный черновик. Утверждение выполняет уполномоченный АХО или администратор.';}
 renderLayouts();form.oninput=reset;
 function values(){const v={entityId,layoutKey};for(const [k] of labels)v[k]=fields[k]?fields[k].value:(preset[k]||'');v.explicitIssuerMapping=!!fields.explicitIssuerMapping?.checked;v.confirmed=!!fields.confirmed?.checked;return v;}
 const run=async mode=>{if(locked||!entityId||!layoutKey){if(!entityId)msg.textContent='Выберите юрлицо.';return;}locked=true;form.inert=true;sample.disabled=check.disabled=approve.disabled=true;
 try{await pending;const v=values();if(mode==='approve'){if(!v.confirmed||!v.explicitIssuerMapping||!proof)throw Error('Сначала подтвердите сверку и проверьте версию.');await poaApi('approve',{...v,proof});m.remove();await aPoaInit();await after?.();hToast('Версия бланка утверждена для выбранного юрлица');return;}
 const result=await poaApi('draft',{...v,forApproval:mode==='check'});paper.innerHTML=aPoaDocMarkup(result,true);if(mode==='download')poaSaveBase64(result);
 proof=result.proof;msg.textContent=proof?'Текст проверен. Теперь версию можно утвердить.':'Черновик. Реестр не менялся.';}
 catch(e){proof=null;msg.textContent=e?.response?.data?.errors?.[0]?.message||e.message||'Не удалось выполнить операцию.';}finally{locked=false;form.inert=false;sample.disabled=check.disabled=false;approve.disabled=!proof;}};sample.onclick=()=>run('download');check.onclick=()=>run('check');approve.onclick=()=>run('approve');
}
