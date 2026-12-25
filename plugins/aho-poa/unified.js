'use strict';
// A single print layout. Issuer facts and reviewed grants are never supplied by the browser.
const crypto = require('node:crypto'), D = require('./domain'), Direct=require('./direct');
// Assigned once per immutable issuer PK; short names and historical stamps can change.
const prefixes=Object.freeze({1:'А',2:'БК',3:'ВШ',4:'ИБ',5:'КН',6:'КНИ',7:'КИ',8:'КНД',9:'МТ',10:'М',11:'НИ',12:'ТМ',13:'УКИ',14:'УКП'});
const choices = Object.freeze({goods:'Получение товара', mail:'Получение корреспонденции', representation:'Представление интересов', representationExtended:'Представление интересов компании (расширенное)', mailSource:'Почта · по прежнему бланку', other:'Другое'});
const norm = v=>String(v||'').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^а-яa-z0-9]/g,'');
const compact = v=>typeof v==='string'?v.trim():'';
function validateProfiles(profiles) {
 if(!Array.isArray(profiles))throw Error('Invalid verified issuer evidence');
 const seen=new Set();for(const p of profiles){const id=D.id(p.id);if(seen.has(id))throw Error('Duplicate issuer evidence');seen.add(id);
  D.text(p.sourceRef,'Источник',300);D.text(p.crmName,'Имя карточки',255);
  if(p.scopes!==undefined){if(typeof p.scopes!=='object'||!p.scopes||Array.isArray(p.scopes))throw Error('Invalid scopes');
   for(const [k,s] of Object.entries(p.scopes)){if(!['goods','mail','representation'].includes(k))throw Error('Invalid scope category');
    D.text(s.text,'Текст полномочий',3000);D.text(s.sourceRef,'Источник формулировки',300);if(s.termMonths!=null&&(!Number.isInteger(s.termMonths)||s.termMonths<1||s.termMonths>24))throw Error('Invalid source term');}}
 }return profiles;
}
// A managing company may act for the principal only if an explicit, independently
// verified EGRUL relationship and the manager's own acting director are recorded.
function managerEvidence(p,profiles){
 const m=p.management;
 if(!m||p.blockedReason||p.authoritative!==true||p.individual===true)return null;
 const matches=profiles.filter(x=>x.id===m.managerEntityId&&x!==p);
 if(matches.length!==1)return null;
 const mgr=matches[0];
 if(mgr.authoritative!==true||mgr.individual||mgr.management||mgr.managerOrganization||mgr.blockedReason)return null;
 if(!m.sourceRef||!mgr.sourceRef||!p.sourceRef||!/^\d{4}-\d{2}-\d{2}$/.test(m.effectiveOn||'')||
    !/^\d{10}$/.test(mgr.inn||'')||!/^\d{13}$/.test(mgr.ogrn||'')||
    mgr.inn!==m.inn||mgr.ogrn!==m.ogrn||norm(mgr.legalName)!==norm(p.managerOrganization)||
    !compact(mgr.director)||!compact(mgr.role)||!compact(mgr.legalName))return null;
 return {name:mgr.legalName,inn:mgr.inn,ogrn:mgr.ogrn,director:mgr.director,role:mgr.role,effectiveOn:m.effectiveOn,
  basis:'Статьи 40, 42 Федерального закона от 08.02.1998 № 14-ФЗ; сведения ЕГРЮЛ о праве управляющей организации действовать от имени доверителя без доверенности и о руководителе управляющей организации.'};
}
function companyForm(co,profiles,fixed){
 const id=Number(co.id),p=profiles.find(x=>Number(x.id)===id),needs=[];
 const company={name:'',inn:compact(co.inn),ogrn:compact(co.ogrn),kpp:compact(co.kpp),address:compact(co.address),director:compact(co.director),role:'',individual:false,basis:''};
 let place='', source=null;
 if(p&&norm(p.crmName)===norm(co.name)){
  source=p;company.name=compact(p.legalName);company.individual=p.individual===true;

  // INN and OGRN establish identity; exact official data may supersede stale *details*,
  // but no different entity is substituted. For cards with no IDs require independent binding.
  const official=p.authoritative===true, liveId=!!(company.inn||company.ogrn);
  let bound=liveId||p.bindingVerified===true;
  for(const k of ['inn','ogrn']){
   const live=company[k],e=compact(p[k]);if(live&&e&&live!==e){bound=false;needs.push('Сверить '+k.toUpperCase()+' по карточке и источнику');}
   if(!live&&e)company[k]=e;
  }
  if(official&&!bound)needs.push('Подтвердить соответствие карточки выписке');
  const preferOfficial=official&&bound;
  if(p.kpp&&company.kpp&&compact(p.kpp)!==company.kpp&&!preferOfficial)needs.push('Сверить КПП в карточке и источнике');
  if(p.director&&company.director&&norm(p.director)!==norm(company.director)&&!preferOfficial)needs.push('Сверить подписанта в карточке и источнике');
  for(const k of ['kpp','director','address'])company[k]=preferOfficial?(compact(p[k])||company[k]):(company[k]||compact(p[k]));
  if(company.individual){company.address='';company.kpp='';company.director=company.name;}
  company.role=compact(p.role);company.basis=compact(p.basis);place=compact(p.place);
  if(p.management||p.managerOrganization||p.blockedReason){
   const manager=bound?managerEvidence(p,profiles):null;
   if(!manager){company.director='';company.role='';needs.push('Подтвердить основание и конкретного подписанта управляющей организации');}
   else {company.management=manager;company.director=manager.director;company.role=manager.role;company.basis=manager.basis;}
  }
 }else needs.push('Подтверждённая карточка доверителя');
 if(!company.name)needs.push('Полное юридическое наименование');
 if(!new RegExp(company.individual?'^[0-9]{12}$':'^[0-9]{10}$').test(company.inn))needs.push('ИНН доверителя');
 if(!new RegExp(company.individual?'^[0-9]{15}$':'^[0-9]{13}$').test(company.ogrn))needs.push(company.individual?'ОГРНИП':'ОГРН');
 if(!company.individual&&!/^[0-9]{4}[0-9A-Z]{2}[0-9]{3}$/.test(company.kpp))needs.push('КПП');
 if(!company.address&&!company.individual)needs.push('Юридический адрес');
 if(!company.individual&&!company.role)needs.push('Должность подписанта');
 if(!company.individual&&!company.director)needs.push('ФИО подписанта');
 // Do not invent a place of execution or a charter clause when the source has none.
 // A verified registry extract attests authority, not the contents of its charter.
 if(!company.individual&&!company.basis&&source?.authoritative===true&&source?.director&&source?.role)company.basis='Право действовать от имени юридического лица без доверенности согласно сведениям ЕГРЮЛ.';
 const grants={...(source?.scopes||{})};
 // Only the two attested postal variants can be carried forward. Their scope/term/address restrictions travel together.
 const mail=fixed.filter(t=>Number(t.entityId)===id&&t.termMonths&&t.review?.directProfile?.complete===true&&!t.incomplete&&/корреспонденц/i.test(t.title));
 if(mail.length===1){const t=mail[0],x=Direct.forCompany(t,co);if(!x.missing.length)grants.mailSource={text:t.scope,sourceRef:t.approvalRef,termMonths:t.termMonths,addressRequired:!!t.wordRegistrationAddress,redelegation:t.redelegation};}
 if(!prefixes[id])needs.push('Префикс для нумерации юридического лица');
 const scopeChoices=Object.entries(choices).filter(([id])=>id!=='mailSource'||grants[id]).map(([id,title])=>{
  const generic=!grants[id],details=generic?standards[id]:null;
  return {id,title,available:id!=='other',description:generic?(details?.description||'Укажите точные действия и ограничения своим текстом.'):grants[id].text,
   requiresTarget:!!details?.context,requiresSubject:!!details?.context,...(id==='representationExtended'?{reviewRequired:true}:{}),...(grants[id]?.addressRequired?{addressRequired:true}:{}),...(grants[id]?.termMonths?{termMonths:grants[id].termMonths}:{}),...(grants[id]&&(grants[id].termMonths||grants[id].addressRequired||grants[id].redelegation||grants[id].sourceRef)?{exclusive:true}:{})};});
 const version=crypto.createHash('sha256').update(JSON.stringify(['letterhead/3',id,company,place,grants])).digest('hex');
 return {public:{entityId:id,key:'letterhead',version,title:'Доверенность',unified:true,direct:true,position:true,passport:true,needs:[...new Set(needs)],multiScope:true,scopeChoices},company,place,grants};
}
const fields=['requestId','employeeId','entityId','kind','name','position','manualPassport','missingPassport','missingRegistrationAddress','scopeId','scopeText','scopeTarget','scopeSubject','scopes','phone','issued','start','end','templateVersion','templateKey'];
function checked(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!fields.includes(k)))throw new D.Problem(422,'Проверьте поля формы доверенности');
 const text=(x,label,n)=>x?D.text(x,label,n):'';
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v.requestId||''))throw new D.Problem(422,'Откройте форму заново');
 const id=D.id(v.entityId),employee=v.employeeId?D.id(v.employeeId):null;
 if(employee&&(v.name||v.position||v.manualPassport))throw new D.Problem(422,'Данные выбранного сотрудника нельзя заменять');
 if(!employee&&(Object.hasOwn(v,'missingPassport')||Object.hasOwn(v,'missingRegistrationAddress')))throw new D.Problem(422,'Дополнение кадровых данных доступно только для выбранного сотрудника');
 const missing={};for(const [k,label] of [['missingPassport','Паспортные данные'],['missingRegistrationAddress','Адрес регистрации']])if(Object.hasOwn(v,k))missing[k]=D.text(v[k],label,600);
 if(v.templateKey!=='letterhead')throw new D.Problem(422,'Выберите категорию полномочий');
 const multi=Object.hasOwn(v,'scopes');
 if(multi&&['scopeId','scopeText','scopeTarget','scopeSubject'].some(k=>Object.hasOwn(v,k)))throw new D.Problem(422,'Нельзя смешивать форматы выбора полномочий');
 if(!multi&&!Object.hasOwn(choices,v.scopeId))throw new D.Problem(422,'Выберите категорию полномочий');
 const start=D.msk(v.start),end=D.msk(v.end),issued=D.msk(v.issued);if(start<issued||end<=start)throw new D.Problem(422,'Проверьте срок действия');
 const phone=D.text(v.phone,'Контактный телефон',64);if(!/^[+0-9() .\-добextх#]+$/iu.test(phone)||phone.replace(/\D/g,'').length<5||phone.replace(/\D/g,'').length>24)throw new D.Problem(422,'Укажите контактный телефон с кодом города или оператора');
 return {entityId:id,requestId:v.requestId,employeeId:employee,name:employee?'':D.text(v.name,'ФИО представителя'),position:text(v.position,'Должность',200),kind:employee?'staff':'external',manualPassport:employee?'':D.text(v.manualPassport,'Данные документа представителя',600),...missing,phone,...(multi?{scopes:checkedScopes(v.scopes)}:{scopeId:v.scopeId,scopeText:text(v.scopeText,'Полномочия',3000),scopeTarget:text(v.scopeTarget,'Организация',240),scopeSubject:text(v.scopeSubject,'Вопрос или поставка',350)}),templateVersion:D.text(v.templateVersion,'Версия',100),issued,start,end,display:{issued:v.issued,start:v.start,end:v.end}};
}
// Keep legacy fields byte-compatible for retry fingerprints.
function checkedScopes(scopes){
 if(!Array.isArray(scopes)||!scopes.length||scopes.length>Object.keys(choices).length)throw new D.Problem(422,'Выберите хотя бы одно полномочие');
 const seen=new Set(),out=[];
 for(const a of scopes){
  if(!a||typeof a!=='object'||Array.isArray(a)||Object.keys(a).some(k=>!['id','target','subject','text'].includes(k))||typeof a.id!=='string'||!Object.hasOwn(choices,a.id)||seen.has(a.id))throw new D.Problem(422,'Проверьте выбранные полномочия');
  seen.add(a.id);const c={id:a.id};
  for(const [k,label,max] of [['target','Организация',240],['subject','Вопрос или поставка',350],['text','Полномочия',3000]])if(Object.hasOwn(a,k))c[k]=D.text(a[k],label,max);
  out.push(c);
 }
 if(seen.has('mailSource')&&seen.size>1)throw new D.Problem(422,'Почту по прежнему бланку оформляют отдельной доверенностью');
 if(seen.has('representation')&&seen.has('representationExtended'))throw new D.Problem(422,'Выберите один вариант представления интересов');
 return out.sort((a,b)=>Object.keys(choices).indexOf(a.id)-Object.keys(choices).indexOf(b.id));
}
const standards={
 goods:{context:true,description:'Получить конкретную поставку, расписаться только в подтверждение фактического получения. Без заключения договоров, оплаты и распоряжения средствами.',
 text:(t,s)=>'Получить товары у указанного поставщика по указанной поставке и расписаться в товарной накладной только в подтверждение фактического получения. Поставщик: '+t+'. Поставка (заказ, договор или перечень товаров): '+s+'. Настоящее полномочие не включает заключение или изменение договоров, принятие денежных обязательств, оплату либо получение денежных средств.'},
 mail:{context:false,description:'Получать адресованную доверителю письменную корреспонденцию и расписываться за её получение. Без денежных переводов и ценных отправлений.',
 text:()=>'Получать в отделениях почтовой связи адресованную доверителю письменную корреспонденцию и расписываться за её получение. Получение денежных переводов, отправлений с объявленной ценностью и отправлений с наложенным платежом не поручается.'},
 representation:{context:true,description:'В указанной организации и по одному вопросу: подать документы, принять ответы и получить отметку о приёме. Без права заключать договоры, представлять в суде или распоряжаться деньгами.',
 text:(t,s)=>'Представлять интересы доверителя в указанной организации по указанному вопросу исключительно для подачи подписанных доверителем документов, получения письменных ответов и подтверждений их приёма. Организация: '+t+'. Вопрос: '+s+'. Представитель не уполномочен подписывать заявления от имени доверителя, заключать или изменять договоры, распоряжаться имуществом и денежными средствами либо представлять доверителя в суде.'},
 representationExtended:{context:true,description:'Расширенное взаимодействие с указанными организациями и контрагентами, переговоры и документооборот по указанным вопросам. Без сделок, финансов, суда и передоверия. Word будет черновиком для проверки юристом.',
 text:(t,s)=>'Представлять интересы доверителя при взаимодействии с указанными организациями и контрагентами по указанным вопросам; вести переговоры без принятия обязательств от имени доверителя, подавать подписанные доверителем документы, получать документы, письменные ответы и подтверждения их приёма. Организации и контрагенты: '+t+'. Вопросы: '+s+'. Настоящее полномочие не включает заключение, изменение или расторжение договоров и иных сделок, подписание заявлений от имени доверителя, принятие денежных обязательств, распоряжение имуществом и денежными средствами, получение денежных средств, представительство в суде или передоверие.'}
};
function singleGrant(f,p){
 const g=f.grants[p.scopeId];
 if(g){if(p.scopeText)throw new D.Problem(422,'Чтобы задать свой текст, выберите «Другое»');
  if(g.termMonths&&(p.display.start!==p.display.issued||Direct.monthEnd(p.display.start,g.termMonths)!==p.display.end))throw new D.Problem(422,'Срок выбранного бланка: '+g.termMonths+' мес. с момента выдачи');return g;}
 const base=standards[p.scopeId];
 if(base){
  if(p.scopeText)throw new D.Problem(422,'Чтобы задать свой текст, выберите «Другое»');
  if(base.context&&(!p.scopeTarget||!p.scopeSubject))throw new D.Problem(422,'Укажите организацию и конкретный вопрос или поставку');
  return {text:base.text(p.scopeTarget,p.scopeSubject)};
 }
 if(p.scopeId!=='other')throw new D.Problem(422,'Эта категория недоступна для доверителя');
 if(!p.scopeText)throw new D.Problem(422,'Введите точную формулировку полномочий');return {text:p.scopeText};

}
function grant(f,p){
 const selections=p.scopes||[{id:p.scopeId,target:p.scopeTarget,subject:p.scopeSubject,text:p.scopeText}];
 const active=selections.map(s=>{
  if(p.scopes){
   const c=f.public.scopeChoices.find(c=>c.id===s.id);
   if(!c)throw new D.Problem(422,'Эта категория недоступна для доверителя');
   if((s.target&&!c.requiresTarget)||(s.subject&&!c.requiresSubject)||(s.text&&s.id!=='other'))throw new D.Problem(422,'Проверьте поля выбранного полномочия');
  }
  return singleGrant(f,{...p,scopeId:s.id,scopeTarget:s.target||'',scopeSubject:s.subject||'',scopeText:s.text||''});
 });
 if(active.length>1&&active.some(g=>g.termMonths||g.addressRequired||g.redelegation||g.sourceRef))throw new D.Problem(422,'Полномочие по отдельному бланку нельзя объединять с другими');
 const title=selections.map(s=>choices[s.id]).join('; ');
 const parts=active.map((g,i)=>active.length>1?String(i+1)+'. '+choices[selections[i].id]+'.\n'+g.text:g.text);
 const scope=D.text(parts.join('\n'),'Полномочия представителя',5000);
 const draftReason=[];
 if(selections.some(s=>s.id==='representationExtended'))draftReason.push('Проверка расширенного представительства и конкретных полномочий юристом до подписи.');
 if(selections.length>1&&selections.some(s=>s.id==='other'))draftReason.push('Проверка непротиворечивости ручной формулировки и выбранных полномочий юристом до подписи.');
 return {...(active.length===1?active[0]:{}),title,text:scope,draftReason};
}
module.exports={prefixes,choices,validateProfiles,companyForm,checked,grant};
