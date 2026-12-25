'use strict';
const fs=require('node:fs'), crypto=require('node:crypto'), D=require('./domain');
const {Problem}=D;
const {validateProfiles}=require('./unified'),{unifiedService}=require('./unified-service');
const {word,mime}=require('./word'),Direct=require('./direct');
const {catalog,published,sandboxLayouts}=require('./catalog');
const path=require('node:path');
const KEY=/^[A-Za-z0-9+/]{43}=$/;
function config(env=process.env) {
 const root=path.join(process.cwd(),'storage','kn-aho-poa');
 const protectedFile=(name,isJson=false)=>{const f=path.join(root,name);if(!fs.existsSync(f))return null;const st=fs.lstatSync(f);if(!st.isFile()||(st.mode&0o077)!==0)throw new Error('Invalid private file permissions');const body=fs.readFileSync(f,'utf8').trim();return isJson?JSON.parse(body):body;};
 const key=env.AHO_POA_SEAL_KEY||protectedFile('seal.key')||'';
 const layouts=protectedFile('layouts.json',true)||(env.DB_DATABASE==='aho_fixture'?sandboxLayouts():[]);
 if(!Array.isArray(layouts))throw new Error('Invalid layout catalog');
 const catalog=env.AHO_POA_FORMS ? JSON.parse(fs.readFileSync(env.AHO_POA_FORMS,'utf8')):[];
 if(!Array.isArray(catalog)) throw new Error('Invalid template catalog');
 const templates=catalog.filter(t=>t?.approvalState==='approved');
 if(!Array.isArray(templates)) throw new Error('Invalid template catalog');
 const keys=new Set(); for(const t of templates){D.validateForm(t);
  if(!t.lines.some(l=>l.includes('{{scope}}')))throw new Error('Production template must declare a reviewed scope');D.text(t.approvedBy,'Ответственный за бланк');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(t.approvedOn||'')) throw new Error('Template requires approval date');const id=t.entityId+':'+t.key;if(keys.has(id))throw new Error('Duplicate template per issuer');keys.add(id);}
 const profiles=protectedFile('issuer-profiles.json',true);
 return {layouts,templates,issuerProfiles:profiles===null?null:validateProfiles(profiles),key:KEY.test(key)?Buffer.from(key,'base64'):null};
}
function service({db,templates,key,layouts,issuerProfiles=null}) {
 const sql=async(q,b=[],tx)=> (await db.sequelize.query(q,{bind:b,transaction:tx,logging:false}))[0];
 const approvals=catalog({sql,key,layouts});
 const fixed=(layouts||[]).map(Direct.derive).filter(Boolean);
 const forms=async()=>fixed.length?fixed:[...templates,...await published(sql)];
 const hrAssigned=async(uid,tx)=>(await sql("SELECT 1 FROM roles r JOIN \"rolesUsers\" ru ON ru.\"roleName\"=r.name WHERE r.name='hr' AND ru.\"userId\"=$1 LIMIT 1",[uid],tx)).length>0;
 // Director has only explicit resource grants. Never rely on HR's global
 // fallback or AHO's grant when this role is selected, and fail closed for
 // absent/duplicate/scoped or field-restricted view actions.
 const directorRosterAllowed=async(ctx,tx)=>(await sql(`SELECT 1 FROM roles r
  JOIN "rolesUsers" ru ON ru."roleName"=r.name
  JOIN "dataSourcesRoles" ds ON ds."roleName"=r.name AND ds."dataSourceKey"='main'
  WHERE r.name='company_director' AND ru."userId"=$1
   AND coalesce(r.strategy::jsonb->'actions','[]'::jsonb)='[]'::jsonb
   AND coalesce(ds.strategy::jsonb->'actions','[]'::jsonb)='[]'::jsonb
   AND (SELECT count(*)=2 AND count(DISTINCT rr.name)=2 AND bool_and(rr."usingActionsConfig" IS TRUE AND a."scopeId" IS NULL AND
       CASE rr.name WHEN 'crm_employees' THEN a.fields::jsonb @> '["id","full_name","first_name","last_name","position","employment_type","status","phone"]'::jsonb
       WHEN 'crm_hr_private' THEN a.fields::jsonb @> '["employee_id","passport","reg_address"]'::jsonb ELSE false END IS TRUE)
     FROM "dataSourcesRolesResources" rr JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=rr.id
     WHERE rr."dataSourceKey"='main' AND rr."roleName"=r.name AND rr.name IN ('crm_employees','crm_hr_private') AND a.name='view')
  LIMIT 1`,[D.id(ctx.state.currentUser.id)],tx)).length>0;
 const directorOnly=ctx=>ctx.state.currentRoles?.includes('company_director')&&!ctx.state.currentRoles.some(r=>['root','admin','aho','hr'].includes(r));
 const guard=async ctx=>{
  const uid=ctx.state?.currentUser?.id;if(!uid)throw new Problem(401,'Войдите в CRM');
  if(!D.supports(ctx.state.currentRoles)||(!unified&&!ctx.state.currentRoles.some(r=>['root','admin','aho'].includes(r))))throw new Problem(403,'Недостаточно прав');
  if(ctx.state.currentRoles.includes('hr')&&!ctx.state.currentRoles.some(r=>['root','admin','aho'].includes(r))&&!await hrAssigned(uid))throw new Problem(403,'Недостаточно действующих прав');
  if((await sql('SELECT 1 FROM crm_readonly_users WHERE user_id=$1',[uid])).length)throw new Problem(403,'Доступ только для просмотра');
  if(directorOnly(ctx)&&(!unified||ctx.state.currentRoles.some(r=>['crm_readonly','company_director_readonly'].includes(r))||!await directorRosterAllowed(ctx)))throw new Problem(403,'Недостаточно действующих прав руководителя для оформления доверенностей');
  return D.id(uid);
 };
 const rosterAllowed=async tx=>(await sql(`SELECT 1 FROM "dataSourcesRolesResources" r JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id WHERE r."dataSourceKey"='main' AND r."roleName"='aho' AND r.name='crm_employees' AND r."usingActionsConfig" AND a.name='view' AND a."scopeId" IS NULL AND (a.fields IS NULL OR a.fields::jsonb ? 'id')`,[],tx)).length>0;
 // HR already has a global roster VIEW strategy. Verify its live membership
 // and both strategy sources; a new resource-level field/scope override fails
 // closed rather than treating a global strategy as an override of the native ACL.
 const hrRosterAllowed=async(ctx,tx)=>(await sql(`SELECT 1 FROM roles r JOIN "rolesUsers" ru ON ru."roleName"=r.name
  JOIN "dataSourcesRoles" ds ON ds."roleName"=r.name AND ds."dataSourceKey"='main'
  WHERE r.name='hr' AND ru."userId"=$1 AND coalesce(r.strategy::jsonb->'actions','[]'::jsonb) ? 'view'
   AND coalesce(ds.strategy::jsonb->'actions','[]'::jsonb) ? 'view'
   AND NOT EXISTS (SELECT 1 FROM "dataSourcesRolesResources" z WHERE z."dataSourceKey"='main' AND z."roleName"='hr' AND z.name IN ('crm_employees','crm_hr_private') AND z."usingActionsConfig" IS TRUE)
  LIMIT 1`,[D.id(ctx.state.currentUser.id)],tx)).length>0;
 // Admin permission is local to this module and still subject to the ordinary
 // guard (authenticated active role, not a read-only user). No HR resource ACL
 // is widened. AHO retains its explicit roster view; HR uses its existing verified global VIEW.
 const canUseRosterPassport=async(ctx,tx)=>ctx.state.currentRoles?.includes('admin')||!!(ctx.state.currentRoles?.includes('aho')&&await rosterAllowed(tx))||!!(unified&&ctx.state.currentRoles?.includes('hr')&&await hrRosterAllowed(ctx,tx))||!!(unified&&ctx.state.currentRoles?.includes('company_director')&&await directorRosterAllowed(ctx,tx));
 const roster=async(ctx,employeeId)=>{
  await guard(ctx);
  if(!await canUseRosterPassport(ctx))throw new Problem(403,'Недостаточно прав на справочник доверенностей');
  if(employeeId!=null&&employeeId!==''){
   const [e]=await sql("SELECT id,phone FROM crm_employees WHERE id=$1 AND status='active'",[D.id(employeeId)]);
   if(!e)throw new Problem(404,'Сотрудник недоступен');
   return {id:e.id,phone:typeof e.phone==='string'?e.phone.trim():''};
  }
  const rows=await sql("SELECT id,full_name,first_name,last_name,position,employment_type FROM crm_employees WHERE status='active' ORDER BY last_name,first_name,id LIMIT 5001");
  if(rows.length>5000)throw new Problem(503,'Слишком большой справочник. Обратитесь к администратору');
  return {rows:rows.map(e=>({id:e.id,full_name:e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' '),position:e.position||'',employment_type:e.employment_type||'staff'}))};
 };

 const prepare=async(v,t,tx,ctx)=>{
  if(t.direct){
   Direct.allowInput(v);const [row]=await sql('SELECT id,name,inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=$1',[D.id(v.entityId)],tx);
   if(!row)throw new Problem(404,'Юрлицо не найдено');const {form,co,missing}=Direct.forCompany(t,row);let name=v.name,position=v.position,kind=v.kind||'external';
   if(v.employeeId){if(ctx?.state.currentRoles?.includes('aho')&&!await rosterAllowed(tx))throw new Problem(403,'Недостаточно доступа к справочнику сотрудников');const [e]=await sql("SELECT full_name,first_name,last_name,position,employment_type FROM crm_employees WHERE id=$1 AND status='active'",[D.id(v.employeeId)],tx);
    if(!e)throw new Problem(409,'Сотрудник недоступен. Обновите список');const actual=(e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')).trim();
    if(v.name&&v.name!==actual||v.position&&v.position!==e.position||v.kind&&v.kind!==(e.employment_type||'staff'))throw new Problem(409,'Карточка сотрудника изменилась');
    name=actual;position=e.position;kind=e.employment_type||'staff';}
   const required=k=>t.lines.some(l=>l.includes('{{'+k+'}}'));if(!name)throw new Problem(422,'Выберите представителя или укажите его имя');
   if(required('position')&&!position){position='[Должность представителя]';missing.push('Должность представителя');}
   if(t.termMonths&&(v.issued!==v.start||Direct.monthEnd(v.start,t.termMonths)!==v.end))missing.push('Срок отличается от периода исходного бланка');
   if(required('passport')&&!v.employeeId)missing.push('Удостоверяющий документ представителя');
   const p=D.input({...v,name,position,kind,passport:required('passport')?'[Только в зарегистрированном Word]':''},form);
   return {p,co,renderForm:form,missing,wordOnly:!!v.employeeId&&required('passport')};}
  const wordOnly=!!v?.employeeId&&t.lines.some(l=>l.includes('{{passport}}'));
  if(wordOnly&&v.passport)throw new Problem(422,'Для выбранного сотрудника не передавайте паспорт в форму');
  const p=D.input(wordOnly?{...v,passport:'[Только в зарегистрированном Word]'}:v,t),[co]=await sql('SELECT id,name,inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=$1',[p.entityId],tx);
  if(!co) throw new Problem(404,'Юрлицо не найдено');
  if(p.employeeId) {
   const [e]=await sql("SELECT full_name,first_name,last_name,position,employment_type FROM crm_employees WHERE id=$1 AND status IS DISTINCT FROM 'fired'",[p.employeeId],tx);
   if(!e)throw new Problem(409,'Сотрудник недоступен. Обновите список');
   const name=(e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')).trim();
   if(name!==p.name||e.employment_type && e.employment_type!==p.kind) throw new Problem(409,'Карточка сотрудника изменилась');
   if(t.lines.some(l=>l.includes('{{position}}')) && e.position && e.position!==p.position)throw new Problem(409,'Должность в карточке изменилась');
  }
  return {p,co,wordOnly,renderForm:t,missing:[]};
 };
 const template=async v=>{
  const t=(await forms()).find(x=>Number(x.entityId)===Number(v?.entityId)&&x.key===v?.templateKey&&x.version===v?.templateVersion);
  if(!t)throw new Problem(409,'Для юридического лица нет выбранной утверждённой версии бланка');
  return t;
 };
 const info=async ctx=>{const uid=await guard(ctx);if(unified)return {ready:!!key,canIssue:true,missingEmployeeData:true,canSign:ctx.state.currentRoles.some(r=>['admin','aho','hr','company_director'].includes(r)),canUseRosterPassport:await canUseRosterPassport(ctx),layouts:[],canApprove:false,templates:await unified.options()};return {ready:!!key,canSign:ctx.state.currentRoles.some(r=>['admin','aho','hr','company_director'].includes(r)),layouts:approvals.info(),canApprove:!fixed.length&&await approvals.canApprove(uid,ctx.state.currentRoles),templates:(await forms()).map(t=>({entityId:t.entityId,key:t.key,version:t.version,title:t.title,...(t.direct?{direct:true,incomplete:t.incomplete,...(t.termMonths?{termMonths:t.termMonths}:{}),sampleOnly:!!t.review?.sourceDraftOnly}:{}),passport:t.lines.some(l=>l.includes('{{passport}}')),position:t.lines.some(l=>l.includes('{{position}}'))}))};};
 const preview=async(ctx,v)=>{await guard(ctx);if(directorOnly(ctx))throw new Problem(403,'Недоступно для этой роли');const t=await template(v),{p,co,renderForm}=await prepare(v,t,undefined,ctx);return D.render(renderForm,{...p,passport:'[Только в зарегистрированном Word]'},co,'ПРЕДПРОСМОТР');};
 // Special-purpose permission is intentionally narrower than general HR read. No lookup during preview.
 const attempts=new Map();const throttle=uid=>{const now=Date.now(),ttl=15*60*1000;for(const [id,b] of attempts)if(b.until<=now)attempts.delete(id);
  const b=attempts.get(uid)||{until:now+ttl,n:0};attempts.set(uid,b);if(++b.n>20)throw new Problem(429,'Слишком много попыток. Повторите позднее');};
 const budget=async(uid,tx)=>{throttle(uid);await sql('SELECT pg_advisory_xact_lock(hashtext($1))',['kn-poa-word:'+uid],tx);
  const [cap]=await sql("SELECT count(*)::int AS n FROM kn_poa_documents WHERE owner_id=$1 AND recorded_at>now()-interval '15 minutes'",[uid],tx);
  if(Number(cap.n)>=10)throw new Problem(429,'Слишком много документов за короткое время');};
 const scopedPassport=async(ctx,uid,t,p,tx)=>{
  if(!ctx.state.currentRoles?.includes('aho')||!t.employeeWordPassport||(!t.direct&&t.approvalState!=='approved'))throw new Problem(403,'Для этого бланка нужна роль АХО и утверждённая версия для выбранного юрлица');
  const verified=t.direct?fixed.filter(f=>f===t&&f.employeeWordPassport&&!f.incomplete):await sql("SELECT 1 FROM kn_poa_template_versions WHERE issuer_id=$1 AND form_key=$2 AND version::text=$3 AND form->>'employeeWordPassport'='true'",[p.entityId,t.key,t.version],tx);
  if(!verified.length)throw new Problem(403,'Шаблон не утверждён для этой операции');
  // Require the existing explicit unscoped roster-view grant; an unexpected scope/field policy fails closed.
  if(!await rosterAllowed(tx))throw new Problem(403,'Нет подтверждённого доступа к выбранному сотруднику');
  if(!t.direct)await budget(uid,tx);
  const needsAddress=t.direct&&t.wordRegistrationAddress;
  const row=await sql("SELECT h.passport"+(needsAddress?',h.reg_address':'')+" FROM crm_hr_private h JOIN crm_employees e ON e.id=h.employee_id WHERE h.employee_id=$1 AND e.status='active' LIMIT 2",[p.employeeId],tx);
  if(row.length!==1||typeof row[0].passport!=='string'||!row[0].passport.trim()||row[0].passport.length>600||needsAddress&&(typeof row[0].reg_address!=='string'||!row[0].reg_address.trim()||row[0].reg_address.length>600)){if(t.direct)return null;throw new Problem(422,'Для выбранного сотрудника нет пригодных реквизитов для этого бланка. Обратитесь в кадры');}
  return {passport:row[0].passport.trim(),address:needsAddress?row[0].reg_address.trim():null};
 };
 const unified=issuerProfiles===null?null:unifiedService({db,sql,guard,key,profiles:validateProfiles(issuerProfiles),fixed,budget,canUseRosterPassport});
 const issue=async(ctx,v)=>{
  if(unified){if(v?.templateKey!=='letterhead'){await guard(ctx);throw new Problem(409,'Форма обновлена. Откройте её заново');}return unified.issue(ctx,v);}
  const uid=await guard(ctx);if(!key)throw new Problem(503,'Хранилище документов не настроено');
  const t=await template(v);
  return db.sequelize.transaction(async tx=>{
   const {p,co,wordOnly,renderForm,missing}=await prepare(v,t,tx,ctx);
   const finger=crypto.createHmac('sha256',key).update(JSON.stringify(p)).digest('hex');
   // Serialize competing attempts before even allocating the registry record.
   await sql('SELECT pg_advisory_xact_lock(hashtext($1))',[String(uid)+':'+p.requestId],tx);
   const [old]=await sql('SELECT d.registry_id,d.document_no,d.fingerprint,p.status FROM kn_poa_documents d JOIN crm_aho_poa p ON p.id=d.registry_id WHERE d.owner_id=$1 AND d.request_id=$2',[uid,p.requestId],tx);
   if(old){if(old.fingerprint!==finger)throw new Problem(409,'Повторный запрос с изменёнными данными');return {id:String(old.registry_id),number:old.document_no,...(t.direct?{status:old.status}:{})};}
   if(t.direct)await budget(uid,tx);
   let registration='[Адрес регистрации не подставлен]',pass=t.direct?'[Удостоверяющий документ представителя не подставлен]':p.passport;
   if(wordOnly&&(!t.direct||!missing.length)){const val=await scopedPassport(ctx,uid,t,p,tx);if(val){pass=val.passport;if(val.address)registration=val.address;}else missing.push(t.wordRegistrationAddress?'Обязательные паспортные данные и адрес регистрации представителя':'Удостоверяющий документ представителя');}
   const status=t.direct?(missing.length?'draft_incomplete':'awaiting_signature'):'active';
   const registry=db.getRepository('crm_aho_poa');
   const publicFields={legal_entity_id:p.entityId,to_whom:p.name,purpose:t.title,issued_on:v.issued.slice(0,10),valid_until:v.end.slice(0,10),status};
   const created=await registry.create({values:publicFields,transaction:tx,context:ctx});
   const rid=String(created.id),number='АХО-Д/'+v.issued.slice(0,4)+'/'+rid;
   if((await sql('SELECT 1 FROM crm_aho_poa WHERE number=$1 AND id<>$2',[number,rid],tx)).length)throw new Problem(409,'Такой номер уже есть в реестре');
   await registry.update({filterByTk:created.id,values:{number},transaction:tx,context:ctx});
   const marked={...renderForm,title:status==='draft_incomplete'?'ЧЕРНОВИК · ТРЕБУЕТСЯ ДОПОЛНЕНИЕ · '+t.title:t.title};
   const result=D.render(marked,{...p,passport:'[Паспортные данные не отображаются]'},co,number),final=D.render(marked,{...p,passport:pass,regaddress:registration},co,number);
   if(status==='draft_incomplete'){const why='Для завершения: '+[...new Set(missing)].join('; ')+'.';result.lines.push(why);final.lines.push(why);}
   const layout=status==='draft_incomplete'?{...t.layout,blocks:[...t.layout.blocks,final.lines.length-1]}:t.layout;
   const file=await word(final,layout);
   const sealed=D.seal(key,{result,safeMetadata:true,selectedPrivateWord:wordOnly&&status!=='draft_incomplete',wordOnly:t.lines.some(l=>l.includes('{{passport}}')),word64:file.toString('base64'),employeeId:p.employeeId,kind:p.kind,approvalRef:t.approvalRef},uid+':'+rid);
   await sql('INSERT INTO kn_poa_documents (registry_id,owner_id,request_id,document_no,issued_at,starts_at,ends_at,template_key,template_version,fingerprint,sealed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[rid,uid,p.requestId,number,p.issued,p.start,p.end,t.key,t.version,finger,sealed],tx);
   return {id:rid,number,...(t.direct?{status}: {})};
  });
 };
 const read=async(ctx,id,download=false,binary=false)=>{
  const uid=await guard(ctx);if(!key)throw new Problem(503,'Хранилище документов не настроено');
  const [r]=await sql('SELECT d.registry_id,d.sealed,d.starts_at,d.ends_at,p.status,m.signed_at,m.signed_by FROM kn_poa_documents d JOIN crm_aho_poa p ON p.id=d.registry_id LEFT JOIN kn_poa_signature_marks m ON m.registry_id=d.registry_id WHERE d.registry_id=$1 AND d.owner_id=$2',[D.id(id),uid]);
  if(!r)throw new Problem(404,'Документ недоступен');
  const snap=D.unseal(key,r.sealed,uid+':'+r.registry_id),status=D.state(r);
  if(download){if(snap.selectedPrivateWord&&!(unified?await canUseRosterPassport(ctx):ctx.state.currentRoles?.includes('aho')))throw new Problem(403,'Недостаточно действующих прав на ранее сформированный документ');if(!binary&&(snap.wordOnly||!snap.safeMetadata))throw new Problem(409,'Используйте скачивание Word');if(status==='revoked')throw new Problem(409,'Доверенность отозвана');return {name:'Доверенность-'+snap.result.number.replace(/[^а-яА-ЯёЁa-zA-Z0-9-]/g,'-')+'.docx',mime,base64:snap.word64};}
  return snap.safeMetadata?{...snap.result,status,wordOnly:snap.wordOnly,...(r.signed_at?{signedAt:r.signed_at,signedBy:r.signed_by}:{})}:{title:'Сформированная доверенность',number:snap.result.number,lines:['Полный оригинал доступен только в файле Word.'],wordOnly:true,status};
 };
 const sign=async(ctx,v)=>{
  const uid=await guard(ctx);
  if(!ctx.state.currentRoles.some(r=>['admin','aho','hr','company_director'].includes(r)))throw new Problem(403,'Недостаточно прав для отметки подписи');
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['id','confirmed'].includes(k))||v.confirmed!==true)throw new Problem(422,'Подтвердите фактическое подписание бумажного документа');
  const rid=D.id(v.id);if(!key)throw new Problem(503,'Хранилище документов не настроено');
  return db.sequelize.transaction(async tx=>{
   // Same document-first lock order as revoke; serialize parallel confirmations.
   const [d]=await sql('SELECT registry_id,owner_id,sealed,starts_at,ends_at,revoked_at FROM kn_poa_documents WHERE registry_id=$1 AND owner_id=$2 FOR UPDATE',[rid,uid],tx);
   if(!d)throw new Problem(404,'Документ недоступен');
   const [p]=await sql('SELECT status FROM crm_aho_poa WHERE id=$1 FOR UPDATE',[rid],tx);
   const snap=D.unseal(key,d.sealed,uid+':'+rid);
   if(snap.selectedPrivateWord&&!(unified?await canUseRosterPassport(ctx,tx):ctx.state.currentRoles.includes('aho')))throw new Problem(403,'Недостаточно действующих прав на ранее сформированный документ');
   if(!p||p.status==='revoked'||d.revoked_at)throw new Problem(409,'Доверенность отозвана или недоступна');
   const [old]=await sql('SELECT signed_at,signed_by FROM kn_poa_signature_marks WHERE registry_id=$1',[rid],tx);
   if(old&&p.status==='active')return {id:rid,status:D.state({...d,status:'active'}),signedAt:old.signed_at,signedBy:old.signed_by};
   if(old||p.status!=='awaiting_signature')throw new Problem(409,'Отметить можно только доверенность, ожидающую подписи');
   const [valid]=await sql('SELECT clock_timestamp() < $1::timestamptz AS valid',[d.ends_at],tx);
   if(!valid?.valid)throw new Problem(409,'Срок доверенности истёк');
   await sql("SELECT set_config('kn_poa.sign_id',$1,true)",[String(rid)],tx);
   const [m]=await sql('INSERT INTO kn_poa_signature_marks(registry_id,signed_by) VALUES($1,$2) RETURNING signed_at,signed_by',[rid,uid],tx);
   await db.getRepository('crm_aho_poa').update({filterByTk:rid,values:{status:'active'},transaction:tx,context:ctx});
   return {id:rid,status:D.state({...d,status:'active'}),signedAt:m.signed_at,signedBy:m.signed_by};
  });
 };
 const revoke=async(ctx,id)=>{
  const uid=await guard(ctx),rid=D.id(id);
  return db.sequelize.transaction(async tx=>{
   const [r]=await sql('SELECT registry_id FROM kn_poa_documents WHERE registry_id=$1 AND owner_id=$2 FOR UPDATE',[rid,uid],tx);
   if(!r)throw new Problem(404,'Документ недоступен');
   await sql("SELECT set_config('kn_poa.revoke_id',$1,true)",[String(rid)],tx);
   await db.getRepository('crm_aho_poa').update({filterByTk:rid,values:{status:'revoked'},transaction:tx,context:ctx});
   await sql('UPDATE kn_poa_documents SET revoked_at=coalesce(revoked_at,now()),revoked_by=coalesce(revoked_by,$2) WHERE registry_id=$1',[rid,uid],tx);
   return {id:rid,status:'revoked'};
  });
 };
 return {info,roster,requirements:async(ctx,id)=>{if(!unified)throw new Problem(404,'Функция недоступна');return unified.requirements(ctx,id);},preview,issue,draft:async(ctx,v)=>{const uid=await guard(ctx);if(directorOnly(ctx))throw new Problem(403,'Недоступно для этой роли');if(v.defaultsOnly===true)return approvals.defaults(v);return approvals.demo(v,uid,!!v.forApproval&&await approvals.canApprove(uid,ctx.state.currentRoles));},approve:async(ctx,v)=>{const uid=await guard(ctx);if(directorOnly(ctx))throw new Problem(403,'Недоступно для этой роли');if(fixed.length)throw new Problem(403,'Выдача использует встроенный каталог бланков');return approvals.approve(ctx,uid,v);},document:(ctx,id)=>read(ctx,id),download:(ctx,id)=>read(ctx,id,true),attachment:(ctx,id)=>read(ctx,id,true,true),sign,revoke};
}
module.exports={service,config};
