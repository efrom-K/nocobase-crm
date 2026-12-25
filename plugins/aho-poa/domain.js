'use strict';
const crypto = require('node:crypto');
class Problem extends Error {constructor(status,message){super(message);this.status=status;}}
const bad = message => { throw new Problem(422,message); };
const text = (value, label, max=200) => {
 if(typeof value !== 'string' || value.length>max || !value.trim() || /[\u0000-\u0008\u000b-\u001f]/.test(value)) bad('Проверьте поле: '+label);
 return value.trim();
};
const id = value => { const i=Number(value); if(!Number.isSafeInteger(i)||i<1) bad('Проверьте выбранную запись'); return i; };
function msk(value){
 if(typeof value!=='string'|| !/^(?:19|20)\d\d-\d\d-\d\dT\d\d:\d\d$/.test(value)) bad('Укажите дату и время по Москве');
 const date=new Date(value+':00+03:00');
 if(!Number.isFinite(date.getTime()) || new Date(+date+3*3600000).toISOString().slice(0,16)!==value) bad('Несуществующая дата или время');
 return date.toISOString();
}
const fmt = value => value.slice(8,10)+'.'+value.slice(5,7)+'.'+value.slice(0,4)+' '+value.slice(11,16)+' МСК';
const slots = ['number','issuer','inn','kpp','ogrn','address','representative','position','passport','regaddress','issued','start','end','signer','scope','basis','redelegation','place'];
function validateForm(t){
 if(!t || typeof t!=='object' || !Array.isArray(t.lines)||!t.lines.length||t.lines.length>100) bad('Не настроен утверждённый бланк');
 id(t.entityId); for(const k of ['key','version','title','approvalRef']) text(t[k],k,256);
 if(t.signerSource!=='verifiedCompanyDirector')text(t.signer,'Уполномоченный подписант',256);
 const all=t.lines.map(l=>text(l,'текст шаблона',5000)).join('\n');
 if(all.replace(/\{\{([a-z]+)\}\}/g,(m,k)=>{if(!slots.includes(k)) bad('Неизвестное поле шаблона'); return '';}).match(/[{}]/)) bad('Ошибка в полях шаблона');
 for (const k of ['number','issuer','representative','issued','start','end','signer']) if(!all.includes('{{'+k+'}}')) bad('Не хватает поля шаблона: '+k);
 for(const k of ['scope','basis','redelegation','place'])if(all.includes('{{'+k+'}}'))text(t[k],k,5000);
 return t;
}
function input(v,t){
 validateForm(t);
 if(!v || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.requestId)) bad('Повторно откройте форму');
 const issued=msk(v.issued),start=msk(v.start),end=msk(v.end);
 if(issued>start||start>=end) bad('Начало не раньше оформления, окончание позже начала');
 if(!['staff','external','self'].includes(v.kind)) bad('Проверьте тип представителя');
 if(Number(t.entityId)!==id(v.entityId)||t.key!==v.templateKey||t.version!==v.templateVersion) bad('Шаблон изменился. Откройте форму заново');
 const needs=k=>t.lines.some(x=>x.includes('{{'+k+'}}'));
 return {requestId:v.requestId,entityId:id(v.entityId),employeeId:v.employeeId?id(v.employeeId):null,
 kind:v.kind,name:text(v.name,'ФИО'),position:needs('position')?text(v.position,'Должность'): '',passport:needs('passport')?text(v.passport,'Паспорт',600):'',
 issued,start,end,display:{issued:fmt(v.issued),start:fmt(v.start),end:fmt(v.end)},templateKey:t.key,templateVersion:t.version};
}
function render(t,p,company,number){
 const values={number,issuer:t.issuerLabel||company.name,inn:company.inn,kpp:company.kpp,ogrn:company.ogrn,address:company.address,
 scope:t.scope,basis:t.basis,redelegation:t.redelegation,place:t.place,representative:p.name,position:p.position,passport:p.passport,regaddress:p.regaddress||'[Адрес регистрации не отображается]',signer:t.signerSource==='verifiedCompanyDirector'?company.director:t.signer,...p.display};
 return {title:t.title,number,lines:t.lines.map(line=>line.replace(/\{\{([a-z]+)\}\}/g,(_,k)=>text(values[k],k,['scope','basis','redelegation'].includes(k)?5000:600)))};
}
function supports(roles){return Array.isArray(roles)&&roles.some(r=>['root','admin','aho','hr','company_director'].includes(r));}
function state(r,now=Date.now()){
 if(['revoked','draft_incomplete','awaiting_signature'].includes(r.status))return r.status;if(r.ends_at && +new Date(r.ends_at)<=now)return 'expired';
 if(r.starts_at && +new Date(r.starts_at)>now)return 'future';return 'active';
}
function seal(key,data,context){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(context));
 const body=Buffer.concat([c.update(JSON.stringify(data),'utf8'),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString('base64');}
function unseal(key,s,context){const b=Buffer.from(s,'base64'),c=crypto.createDecipheriv('aes-256-gcm',key,b.subarray(0,12));c.setAAD(Buffer.from(context));c.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([c.update(b.subarray(28)),c.final()]).toString('utf8'));}
module.exports={Problem,text,id,msk,input,render,supports,validateForm,state,seal,unseal};
