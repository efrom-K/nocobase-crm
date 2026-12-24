'use strict';
const crypto=require('node:crypto'),U=require('./unified'),D=require('./domain');
// Shares the existing row-level registry, unique numbering, sealed Word storage and ACLs.
// No HR record is read during list, preview or reprint. Only the selected representative is resolved.
function unifiedService({sql,db,guard,key,profiles,fixed,budget,rosterAllowed}){
 const rowSql='SELECT id,name,inn,kpp,ogrn,address,director FROM crm_legal_entities';
 const options=async()=> (await sql(rowSql+' ORDER BY id')).map(co=>U.companyForm(co,profiles,fixed).public);
 async function issue(ctx,v){
  const uid=await guard(ctx);if(!key)throw new D.Problem(503,'Хранилище документов не настроено');
  const p=U.checked(v);
  if(p.employeeId&&!ctx.state.currentRoles?.includes('aho'))throw new D.Problem(403,'Для заполнения данных из кадровой карточки нужна активная роль АХО');
  // Fingerprint the submitted record, not today's employee/issuer row: retries remain idempotent.
  const finger=crypto.createHmac('sha256',key).update(JSON.stringify(p)).digest('hex');
  return db.sequelize.transaction(async tx=>{
   await sql('SELECT pg_advisory_xact_lock(hashtext($1))',[String(uid)+':'+p.requestId],tx);
   const [old]=await sql('SELECT d.registry_id,d.document_no,d.fingerprint,p.status FROM kn_poa_documents d JOIN crm_aho_poa p ON p.id=d.registry_id WHERE d.owner_id=$1 AND d.request_id=$2',[uid,p.requestId],tx);
   if(old){if(old.fingerprint!==finger)throw new D.Problem(409,'Повторный запрос с изменёнными данными');return {id:String(old.registry_id),number:old.document_no,status:old.status};}
   const [co]=await sql(rowSql+' WHERE id=$1 FOR SHARE',[p.entityId],tx);
   if(!co)throw new D.Problem(404,'Юрлицо не найдено');const f=U.companyForm(co,profiles,fixed);
   if(f.public.version!==p.templateVersion)throw new D.Problem(409,'Реквизиты изменились. Откройте форму заново');
   if(f.public.needs.length)throw new D.Problem(422,'В карточке доверителя не подтверждено: '+f.public.needs.join(', '));
   if(f.company.management&&p.display.issued.slice(0,10)<f.company.management.effectiveOn)throw new D.Problem(422,'Дата выдачи раньше начала полномочий управляющей организации по ЕГРЮЛ');
   const g=U.grant(f,p);if(g.addressRequired&&!p.employeeId)throw new D.Problem(422,'Для этого вида доверенности необходим адрес регистрации из карточки выбранного сотрудника');
   await budget(uid,tx);let employee=null,passport=p.manualPassport,regaddress='';
   if(p.employeeId){if(!await rosterAllowed(tx))throw new D.Problem(403,'Нет доступа к справочнику сотрудников');
    const es=await sql("SELECT full_name,first_name,last_name,position,employment_type FROM crm_employees WHERE id=$1 AND status='active' FOR SHARE",[p.employeeId],tx);
    if(es.length!==1)throw new D.Problem(409,'Сотрудник недоступен. Обновите список');employee=es[0];
    const priv=await sql("SELECT passport"+(g.addressRequired?',reg_address':'')+" FROM crm_hr_private WHERE employee_id=$1 LIMIT 2",[p.employeeId],tx);
    if(priv.length!==1||!priv[0].passport?.trim()||g.addressRequired&&!priv[0].reg_address?.trim())throw new D.Problem(422,'В карточке представителя не хватает данных для выбранной доверенности. Уточните их у кадровой службы');
    passport=D.text(priv[0].passport,'Документ представителя',600);if(g.addressRequired)regaddress=D.text(priv[0].reg_address,'Адрес регистрации',600);}
   const rep=employee?D.text(employee.full_name||[employee.last_name,employee.first_name].filter(Boolean).join(' '),'ФИО'):p.name;
   const title=U.choices[p.scopeId],registry=db.getRepository('crm_aho_poa'),status='awaiting_signature';
   const created=await registry.create({values:{legal_entity_id:p.entityId,to_whom:rep,purpose:title,issued_on:p.display.issued.slice(0,10),valid_until:p.display.end.slice(0,10),status},transaction:tx,context:ctx});
   const rid=String(created.id),year=Number(p.display.issued.slice(0,4)),prefix=U.prefixes[p.entityId],head=prefix+'/'+String(year).slice(-2)+'/';
   // Guard against historical/manual numbers already occupying the range. Keep increments transactional:
   // if Word construction fails, neither a number nor a registry entry is committed.
   const [counter]=await sql(`INSERT INTO kn_poa_issue_counters(issuer_id,issue_year,prefix,last_no)
    SELECT $1,$2,$3,coalesce(max(n),0)+1 FROM (
     SELECT substring(number from char_length($4::text)+1)::bigint n FROM crm_aho_poa WHERE number ~ $5
     UNION ALL SELECT substring(number from char_length($4::text)+1)::bigint FROM kn_poa_new_numbers WHERE number ~ $5
    ) occupied ON CONFLICT(issuer_id,issue_year) DO UPDATE SET last_no=greatest(kn_poa_issue_counters.last_no+1,excluded.last_no)
      WHERE kn_poa_issue_counters.prefix=excluded.prefix RETURNING last_no`,[p.entityId,year,prefix,head,'^'+head+'[0-9]{1,15}$'],tx);
   if(!counter)throw new D.Problem(409,'Изменён закреплённый префикс юрлица');
   const number=head+String(counter.last_no).padStart(2,'0');
   await registry.update({filterByTk:created.id,values:{number},transaction:tx,context:ctx});
   const file=await require('./letterhead').renderLetterhead({company:f.company,place:f.place,name:rep,position:employee?.position||p.position,passport,regaddress,phone:p.phone,scope:g.text,redelegation:g.redelegation||'Без права передоверия.',...p.display,number});
   const sealed=D.seal(key,{result:{title,number,lines:[]},safeMetadata:true,selectedPrivateWord:!!p.employeeId,wordOnly:true,word64:file.toString('base64')},uid+':'+rid);
   await sql('INSERT INTO kn_poa_documents(registry_id,owner_id,request_id,document_no,issued_at,starts_at,ends_at,template_key,template_version,fingerprint,sealed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[rid,uid,p.requestId,number,p.issued,p.start,p.end,'letterhead',f.public.version,finger,sealed],tx);
   return {id:rid,number,status};
  });
 }
 return {options,issue};
}
module.exports={unifiedService};
