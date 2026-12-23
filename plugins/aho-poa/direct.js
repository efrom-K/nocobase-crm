'use strict';
// Direct release is deliberately a closed set of versioned, operator-supplied forms.
// No document text, designation, organization, employee details or field map comes from the client.
const crypto=require('node:crypto'),D=require('./domain');
const unresolved=s=>typeof s!=='string'||!s.trim()||/[{}\[\]⟦⟧]/.test(s);
const slots=t=>[...new Set(t.lines.flatMap(s=>Array.from(s.matchAll(/\{\{([a-z]+)\}\}/g),m=>m[1])))];
const cap=(s,n)=>typeof s==='string'&&s.trim()?s.trim().slice(0,n):'';
function derive(layout) {
 const r=layout.review||{};if(!(Number(layout.entityId)>0)||!layout.review||layout.approvalState!=='draft')return null;
 const a=r.directProfile||{},preset={...r.preset,...a},s=slots(layout);
 const missing=[],values={};const f=(k,label,max=1000)=>{const v=cap(preset[k],max);if(unresolved(v))missing.push(label);return v||'['+label+']';};
 const title=cap(r.purposeTitle||r.displayTitle||'Доверенность',160);for(const [k,n,max] of [['place','Место составления',180],['scope','Объём полномочий',5000],['basis','Основание полномочий',1000],['redelegation','Условие о передоверии',1000]])if(s.includes(k))values[k]=f(k,n,max);
 const src=cap(a.sourceRef||r.sourceRef,128),role=cap(a.signerRole||r.signerRole,100);
 if(!role&&!r.individual)missing.push('Должность подписанта');if(!src||!r.sourceMatched)missing.push('Оформленный образец этого доверителя');
 if(a.complete!==true)missing.push('Проверенный объём и ограничения полномочий');
 if(Array.isArray(r.incompleteFields))for(const item of r.incompleteFields){const label=cap(item,160);if(label)missing.push(label);}else if(r.sourceDraftOnly)missing.push('Ограничения исходного образца');
 const wantsAddress=s.includes('regaddress');if(wantsAddress&&(a.addressInWord!=='registration'||!s.includes('passport')))missing.push('Подтверждённое назначение адресного поля');
 const hash=crypto.createHash('sha256').update('fixed-poa:v1:'+JSON.stringify(layout)).digest('hex');
 const form={...layout,...values,key:'fixed-'+layout.key,version:hash,title,approvalRef:src||'Черновая основа',direct:true,incomplete:!!missing.length,needs:[...new Set(missing)],directRole:role,wordRegistrationAddress:wantsAddress&&a.addressInWord==='registration'&&!missing.length,termMonths:Number.isInteger(a.termMonths)&&a.termMonths>0&&a.termMonths<=24?a.termMonths:null,employeeWordPassport:s.includes('passport')&&!missing.length,signer:'[Уполномоченный подписант]',legalForm:r.issuerLegalForm||'',individual:r.individual===true};
 D.validateForm(form);return form;
}
function forCompany(t,co){const missing=[...t.needs],values={...co};
 const org=/^(ООО|АО|ПАО|ИП)\s|^(Общество с ограниченной ответственностью|Индивидуальный предприниматель)\s/i.test(co.name)?co.name:t.legalForm?t.legalForm+' «'+co.name+'»':co.name;
 if(org===co.name&&!/^(ООО|АО|ПАО|ИП|Общество|Индивидуальный)\s/i.test(org))missing.push('Полное наименование доверителя');
 for(const [k,n] of [['inn','ИНН'],['ogrn','ОГРН / ОГРНИП'],['kpp','КПП'],['address','Юридический адрес']])if(slots(t).includes(k)&&!cap(co[k],600)){values[k]='['+n+']';missing.push(n);}
 const normalized=name=>String(name||'').trim().toLowerCase().replace(/ё/g,'е').replace(/^(общество с ограниченной ответственностью|ооо|ао|пао)\s*/,'').replace(/[^a-zа-я0-9]/g,'');
 const reviewed=t.review?.verifiedIssuerName;if(Array.isArray(reviewed)&&reviewed.length&&!reviewed.some(s=>normalized(s)===normalized(co.name)))missing.push('Совпадение наименования доверителя с исходным бланком');
 const director=cap(co.director,190);if(!t.individual&&!director)missing.push('Подписант доверителя');
 const signer=t.individual&&/^ИП\s|^Индивидуальный предприниматель\s/i.test(co.name)?co.name:[t.directRole,director].filter(Boolean).join(' ')||'[Подписант]';
 return {form:{...t,issuerLabel:org,signer,signerSource:undefined},co:values,missing};
}
function allowInput(v){const keys=new Set(['requestId','entityId','templateKey','templateVersion','employeeId','kind','name','position','passport','issued','start','end']);
 if(Object.keys(v||{}).some(k=>!keys.has(k))||v.passport)throw new D.Problem(422,'Выберите готовую форму и представителя. Содержимое бланка изменить через выдачу нельзя');}
// Moscow civil input contains no offset. Use UTC only as civil arithmetic to avoid host timezone/DST.
function monthEnd(start,n) {
 const d=new Date(start+'Z');if(!Number.isFinite(+d))return null;const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n);
 const max=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,max));return d.toISOString().slice(0,16);
}
module.exports={derive,forCompany,allowInput,monthEnd};
