'use strict';
const fs=require('node:fs'),path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {service}=require('../plugins/aho-poa/service'), base=path.join(__dirname,'../plugins/aho-poa');
const template={key:'fixture',version:'1',entityId:1,title:'Проверка формы',signer:'Синтетический подписант',approvalRef:'FIXTURE — NOT APPROVED',lines:[
 '№ {{number}} · {{issued}}','Условное юрлицо: {{issuer}} (ИНН {{inn}}).','Представитель: {{representative}}, {{position}}.','Документ: {{passport}}.','Только для проверки макета; полномочий не предоставляет.',
 'Срок: с {{start}} до {{end}}.','Подпись: _________________ / {{signer}} /']};
async function setup({protectedWord=false}={}){const pg=new PGlite(), ctx={state:{currentUser:{id:5},currentRoles:['aho']}};
 await pg.exec("CREATE TABLE crm_aho_poa(id bigserial PRIMARY KEY,legal_entity_id bigint,number text,to_whom text,purpose text,issued_on date,valid_until date,status text); CREATE TABLE crm_readonly_users(user_id int);CREATE TABLE crm_legal_entities(id int,name text,inn text,kpp text,ogrn text,address text,director text);CREATE TABLE crm_employees(id int,full_name text,first_name text,last_name text,position text,employment_type text,status text);INSERT INTO crm_legal_entities VALUES(1,'Демо организация','0000000000','','0000000000000','','Демо Подписант'),(2,'Без бланка','','','','',''); INSERT INTO crm_employees VALUES(8,'Демо Сотрудник','','','Специалист','staff','active'),(9,'Демо Подрядчик','','','Консультант','external','active');");
 await pg.exec(fs.readFileSync(path.join(base,'up.sql'),'utf8'));
 const db={sequelize:{query:async(q,{bind,transaction})=>[(await (transaction||pg).query(q,bind)).rows], transaction:cb=>pg.transaction(cb)},getRepository:()=>({
 create:async({values:v,transaction:t})=>(await t.query('INSERT INTO crm_aho_poa(legal_entity_id,to_whom,purpose,issued_on,valid_until,status) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[v.legal_entity_id,v.to_whom,v.purpose,v.issued_on,v.valid_until,v.status])).rows[0],
 update:async({filterByTk:id,values,transaction:t})=>t.query('UPDATE crm_aho_poa SET '+(values.number?'number':'status')+'=$1 WHERE id=$2',[values.number||values.status,id])})};
 if(protectedWord){
  await pg.exec(`CREATE TABLE crm_hr_private(employee_id int,passport text);INSERT INTO crm_hr_private VALUES (8,'QA-PASSPORT-ONLY-WORD'),(9,'QA-OTHER-NO-DISCLOSURE');
  CREATE TABLE roles(name text,strategy jsonb);CREATE TABLE "rolesUsers"("roleName" text,"userId" int);CREATE TABLE "dataSourcesRoles"("dataSourceKey" text,"roleName" text,strategy jsonb);
  INSERT INTO roles VALUES('hr','{"actions":["view","create","update","destroy"]}');
  INSERT INTO "rolesUsers" VALUES('hr',5);INSERT INTO "dataSourcesRoles" VALUES('main','hr','{"actions":["view","create","update","destroy"]}');
  CREATE TABLE "dataSourcesRolesResources"(id int,"dataSourceKey" text,"roleName" text,name text,"usingActionsConfig" boolean);
  CREATE TABLE "dataSourcesRolesResourcesActions"("rolesResourceId" int,name text,"scopeId" int,fields jsonb);
  INSERT INTO "dataSourcesRolesResources" VALUES(1,'main','aho','crm_employees',true);INSERT INTO "dataSourcesRolesResourcesActions" VALUES(1,'view',null,'["id"]')`);
  const granted={...template,version:'11111111-1111-4111-8111-111111111111',employeeWordPassport:true,approvalState:'approved'};
  await pg.query('INSERT INTO kn_poa_template_versions(issuer_id,form_key,version,fingerprint,approver_id,form) VALUES(1,$1,$2,$3,5,$4)',[granted.key,granted.version,'synthetic',JSON.stringify(granted)]);
 }
 const svc=service({db,templates:protectedWord?[]:[template],key:require('node:crypto').randomBytes(32)});
 return {pg,ctx,svc,db};
}
const v=()=>({entityId:1,requestId:require('node:crypto').randomUUID(),templateKey:'fixture',templateVersion:'1',employeeId:8,kind:'staff',name:'Демо Сотрудник',position:'Специалист',passport:'Только синтетические данные',issued:'2026-12-01T10:00',start:'2026-12-01T10:10',end:'2026-12-01T10:20'});
module.exports={setup,template,v,base};
