'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),D=require('./domain'),{word,mime}=require('./word');
const sandboxLayouts=()=>[require('./synthetic-layout.json')];
const label=(t,i)=>'Макет '+(i+1)+' · '+t.layout.base.font+(t.layout.blocks.some(b=>b.table)?' · с таблицей':'');
const published=async sql=>(await sql('SELECT DISTINCT ON (issuer_id,form_key) form FROM kn_poa_template_versions ORDER BY issuer_id,form_key,seq DESC')).map(r=>r.form);
function catalog({sql,key,layouts=sandboxLayouts()}){
 const canApprove=async(uid,roles)=>{
  if(roles?.some(r=>r==='root'||r==='admin'))return true;
  return roles?.includes('aho')&&(await sql('SELECT 1 FROM kn_poa_approvers WHERE user_id=$1',[uid])).length>0;
 };
 const info=()=>layouts.map((t,i)=>({key:t.key,label:t.review?.displayTitle||label(t,i),entityId:t.entityId||null,
   source:t.review?.sourceMatched===true?'sample':t.entityId?'neutral':null,
   // Only the nonpersonal purpose label goes to the picker; do not send document contents or source paths.
   ...(t.review?.sourceDraftOnly?{sampleOnly:true}:{}),title:t.review?.purposeTitle||'',missing:t.review?.missingRequisites||[]}));
 const issuer=async id=>(await sql('SELECT id,name,inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=$1',[D.id(id)]))[0];
 const normalize=s=>String(s||'').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/^(общество с ограниченной ответственностью|ооо|ао|пао)\s*/,'').replace(/[^a-zа-я0-9]/g,'');
 const val=(v,n,max)=>{const s=D.text(v,n,max);if(/[{}\[\]⟦⟧]|(^|\s)(TODO|ЧЕРНОВИК|ЗАПОЛНИТЬ)(\s|$)/i.test(s))throw new D.Problem(422,'Заполните «'+n+'» без маркеров макета');return s;};
 const build=async(v,requireFull=false)=>{
  const t=layouts.find(t=>t.key===v.layoutKey);if(!t)throw new D.Problem(422,'Выберите макет');
  const co=await issuer(v.entityId);if(!co)throw new D.Problem(422,'Выберите юрлицо');
  if(requireFull&&t.review?.sourceDraftOnly)throw new D.Problem(422,'Исходный образец доступен для ознакомления. Требуется отдельная проверенная версия для выдачи.');
  if(t.entityId&&Number(t.entityId)!==Number(co.id))throw new D.Problem(422,'Этот черновик относится к другому юрлицу');
  const verified=t.review?.issuerLegalForm||'',hasForm=/^(ООО|АО|ПАО|ИП)\s|^(Общество с ограниченной ответственностью|Индивидуальный предприниматель)\s/i.test(co.name);
  const suggested=hasForm?co.name:verified?verified+' «'+co.name+'»':co.name;
  const issuerLabel=v.issuerLabel?D.text(v.issuerLabel,'Полное наименование доверителя',300):suggested;
  if(requireFull&&t.review?.enforceFullIssuer&&!/^(ООО|АО|ПАО|ИП)\s|^(Общество с ограниченной ответственностью|Индивидуальный предприниматель)\s/i.test(issuerLabel))throw new D.Problem(422,'Сверьте организационно-правовую форму и название доверителя');
  if(normalize(issuerLabel)!==normalize(co.name))throw new D.Problem(422,'Полное наименование не совпадает с выбранным юрлицом');
  const values={issuerLabel};
  for(const [k,n,limit] of [['title','Название и назначение',160],['scope','Полномочия',5000],['basis','Основание полномочий подписанта',1000],['redelegation','Условие передоверия',1000],['place','Место составления',180],['signer','ФИО и должность подписанта',250],['approvalRef','Реквизиты согласованного образца',240]])
  {const supplied=v[k]||(!requireFull&&(t.review?.preset?.[k]||(k==='title'?t.review?.purposeTitle:null)));values[k]=requireFull?val(supplied,n,limit):supplied?D.text(supplied,n,limit):'['+n+']';}
  // One version per issuer, layout and operator-selected purpose; a different purpose does not overwrite the old one.
  const slug=crypto.createHash('sha256').update(values.title.toLowerCase().trim()).digest('hex').slice(0,20);
  return {co,t:{...t,...values,key:t.key+'-'+slug,entityId:D.id(co.id),version:'preview',approvalState:'draft'},layout:t};
 };
 // Curated non-personal suggestions for the selected issuer/layout only. No raw Word or employee/issuer person records.
 const defaults=async v=>{
  const {layout,t}=await build(v,false),r=layout.review||{},preset=r.preset||{},fields={issuerLabel:t.issuerLabel};
  for(const k of ['place','basis','scope','redelegation','approvalRef'])if(typeof preset[k]==='string'&&preset[k].trim())fields[k]=preset[k];
  fields.title=r.purposeTitle||'Доверенность';return {fields,signerRole:r.signerRole||'',individual:r.individual===true};
 };
 const material=(uid,t)=>JSON.stringify([uid,t.key,t.entityId,t.title,t.scope,t.basis,t.redelegation,t.place,t.signer,t.issuerLabel,t.approvalRef,t.layout,t.lines]);
 const proof=(uid,t)=>crypto.createHmac('sha256',key).update('template-preview:v1:'+material(uid,t)).digest('hex');
 const demo=async(v,uid,full)=>{
  const {co,t}=await build(v,full);
  const values={entityId:t.entityId,templateKey:t.key,templateVersion:t.version,requestId:crypto.randomUUID(),kind:'external',name:'[Имя представителя]',position:'[Должность]',passport:'[Паспорт — без персональных данных]',issued:'2000-01-01T10:00',start:'2000-01-01T10:00',end:'2000-01-01T12:00'};
  const doc=D.render(t,D.input(values,t),{...co,inn:co.inn||'[ИНН]',ogrn:co.ogrn||'[ОГРН]',kpp:co.kpp||'[КПП]',address:co.address||'[Адрес]'},'ОБРАЗЕЦ');
  doc.title='ЧЕРНОВИК · НЕ ДЛЯ ПРЕДЪЯВЛЕНИЯ · '+t.title;
  const bytes=await word(doc,t.layout);return {title:doc.title,lines:doc.lines,name:'Черновик-бланка-АХО.docx',mime,base64:bytes.toString('base64'),proof:full&&key?proof(uid,t):null,issuer:co.name};
 };
 const approve=async(ctx,uid,v)=>{
  if(!(await canApprove(uid,ctx.state.currentRoles)))throw new D.Problem(403,'Недостаточно прав для утверждения');
  if(!key)throw new D.Problem(503,'Хранилище не настроено');const {co,t,layout}=await build(v,true);
  if(!v.confirmed||v.confirmed!==true||normalize(v.issuerConfirmation)!==normalize(co.name)||!normalize(co.name)||v.proof!==proof(uid,t))throw new D.Problem(409,'Сверьте название юрлица и просмотрите актуальную версию перед утверждением');
  const candidates=layout.review?.verifiedIssuerName||[];if(candidates.length&&!candidates.some(x=>normalize(x)===normalize(co.name))&&v.explicitIssuerMapping!==true)throw new D.Problem(409,'Подтвердите проверку применимости макета к выбранному юрлицу');
  if(!candidates.length && v.explicitIssuerMapping!==true)throw new D.Problem(409,'Не подтверждено сопоставление юридического лица');
  for(const k of ['name','inn','ogrn'])if(!String(co[k]||'').trim())throw new D.Problem(422,'В карточке юрлица не заполнены реквизиты: '+k);
  // Approval belongs to a verified signed-in human role, never to a user-provided approver ID.
  const fingerprint=crypto.createHash('sha256').update(material(uid,t)).digest('hex');t.version=crypto.randomUUID();t.approvalState='approved';t.approvedBy=String(uid);t.approvedOn=new Date().toISOString().slice(0,10);
  t.employeeWordPassport=Number(layout.entityId)===Number(t.entityId)&&layout.approvalState==='draft'&&t.lines.some(l=>l.includes('{{passport}}'));delete t.review;D.validateForm(t);
  const [rec]=await sql('INSERT INTO kn_poa_template_versions(issuer_id,form_key,version,fingerprint,approver_id,form) VALUES($1,$2,$3,$4,$5,$6::jsonb) ON CONFLICT(fingerprint) DO NOTHING RETURNING version',[t.entityId,t.key,t.version,fingerprint,uid,JSON.stringify(t)]);
  if(!rec){const [current]=await sql('SELECT version FROM kn_poa_template_versions WHERE fingerprint=$1',[fingerprint]);return {version:current.version,already:true};}return {version:rec.version};
 };
 return {info,canApprove,demo,approve,defaults};
}
module.exports={catalog,published,sandboxLayouts};
