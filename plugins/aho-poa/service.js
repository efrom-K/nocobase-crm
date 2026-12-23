'use strict';
const fs=require('node:fs'), crypto=require('node:crypto'), D=require('./domain');
const {Problem}=D;
const {word,mime}=require('./word');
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
 return {layouts,templates,key:KEY.test(key)?Buffer.from(key,'base64'):null};
}
function service({db,templates,key,layouts}) {
 const sql=async(q,b=[],tx)=> (await db.sequelize.query(q,{bind:b,transaction:tx,logging:false}))[0];
 const approvals=catalog({sql,key,layouts});
 const forms=async()=>[...templates,...await published(sql)];
 const guard=async ctx=>{
  const uid=ctx.state?.currentUser?.id;if(!uid)throw new Problem(401,'Войдите в CRM');
  if(!D.supports(ctx.state.currentRoles))throw new Problem(403,'Недостаточно прав');
  if((await sql('SELECT 1 FROM crm_readonly_users WHERE user_id=$1',[uid])).length)throw new Problem(403,'Доступ только для просмотра');
  return D.id(uid);
 };
 const prepare=async(v,t,tx)=>{
  const p=D.input(v,t),[co]=await sql('SELECT id,name,inn,kpp,ogrn,address,director FROM crm_legal_entities WHERE id=$1',[p.entityId],tx);
  if(!co) throw new Problem(404,'Юрлицо не найдено');
  if(p.employeeId) {
   const [e]=await sql("SELECT full_name,first_name,last_name,position,employment_type FROM crm_employees WHERE id=$1 AND status IS DISTINCT FROM 'fired'",[p.employeeId],tx);
   if(!e)throw new Problem(409,'Сотрудник недоступен. Обновите список');
   const name=(e.full_name||[e.last_name,e.first_name].filter(Boolean).join(' ')).trim();
   if(name!==p.name||e.employment_type && e.employment_type!==p.kind) throw new Problem(409,'Карточка сотрудника изменилась');
   if(t.lines.some(l=>l.includes('{{position}}')) && e.position && e.position!==p.position)throw new Problem(409,'Должность в карточке изменилась');
  }
  return {p,co};
 };
 const template=async v=>{
  const t=(await forms()).find(x=>Number(x.entityId)===Number(v?.entityId)&&x.key===v?.templateKey&&x.version===v?.templateVersion);
  if(!t)throw new Problem(409,'Для юридического лица нет выбранной утверждённой версии бланка');
  return t;
 };
 const info=async ctx=>{const uid=await guard(ctx);return {ready:!!key,layouts:approvals.info(),canApprove:await approvals.canApprove(uid,ctx.state.currentRoles),templates:(await forms()).map(t=>({entityId:t.entityId,key:t.key,version:t.version,title:t.title,passport:t.lines.some(l=>l.includes('{{passport}}')),position:t.lines.some(l=>l.includes('{{position}}'))}))};};
 const preview=async(ctx,v)=>{await guard(ctx);const t=await template(v),{p,co}=await prepare(v,t);return D.render(t,p,co,'ПРЕДПРОСМОТР');};
 const issue=async(ctx,v)=>{
  const uid=await guard(ctx);if(!key)throw new Problem(503,'Хранилище документов не настроено');
  const t=await template(v);
  return db.sequelize.transaction(async tx=>{
   const {p,co}=await prepare(v,t,tx);
   const finger=crypto.createHmac('sha256',key).update(JSON.stringify(p)).digest('hex');
   // Serialize competing attempts before even allocating the registry record.
   await sql('SELECT pg_advisory_xact_lock(hashtext($1))',[String(uid)+':'+p.requestId],tx);
   const [old]=await sql('SELECT registry_id,document_no,fingerprint FROM kn_poa_documents WHERE owner_id=$1 AND request_id=$2',[uid,p.requestId],tx);
   if(old){if(old.fingerprint!==finger)throw new Problem(409,'Повторный запрос с изменёнными данными');return {id:String(old.registry_id),number:old.document_no};}
   const registry=db.getRepository('crm_aho_poa');
   const publicFields={legal_entity_id:p.entityId,to_whom:p.name,purpose:t.title,issued_on:v.issued.slice(0,10),valid_until:v.end.slice(0,10),status:'active'};
   const created=await registry.create({values:publicFields,transaction:tx,context:ctx});
   const rid=String(created.id),number='АХО-Д/'+v.issued.slice(0,4)+'/'+rid;
   if((await sql('SELECT 1 FROM crm_aho_poa WHERE number=$1 AND id<>$2',[number,rid],tx)).length)throw new Problem(409,'Такой номер уже есть в реестре');
   await registry.update({filterByTk:created.id,values:{number},transaction:tx,context:ctx});
   const result=D.render(t,p,co,number),file=await word(result,t.layout);
   const sealed=D.seal(key,{result,word64:file.toString('base64'),employeeId:p.employeeId,kind:p.kind,approvalRef:t.approvalRef},uid+':'+rid);
   await sql('INSERT INTO kn_poa_documents (registry_id,owner_id,request_id,document_no,issued_at,starts_at,ends_at,template_key,template_version,fingerprint,sealed) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[rid,uid,p.requestId,number,p.issued,p.start,p.end,t.key,t.version,finger,sealed],tx);
   return {id:rid,number};
  });
 };
 const read=async(ctx,id,download=false)=>{
  const uid=await guard(ctx);if(!key)throw new Problem(503,'Хранилище документов не настроено');
  const [r]=await sql('SELECT d.registry_id,d.sealed,d.starts_at,d.ends_at,p.status FROM kn_poa_documents d JOIN crm_aho_poa p ON p.id=d.registry_id WHERE d.registry_id=$1 AND d.owner_id=$2',[D.id(id),uid]);
  if(!r)throw new Problem(404,'Документ недоступен');
  const snap=D.unseal(key,r.sealed,uid+':'+r.registry_id),status=D.state(r);
  if(download){if(status==='revoked')throw new Problem(409,'Доверенность отозвана');return {name:'Доверенность-'+snap.result.number.replace(/[^а-яА-ЯёЁa-zA-Z0-9-]/g,'-')+'.docx',mime,base64:snap.word64};}
  return {...snap.result,status};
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
 return {info,preview,issue,draft:async(ctx,v)=>{const uid=await guard(ctx);if(v.defaultsOnly===true)return approvals.defaults(v);return approvals.demo(v,uid,!!v.forApproval&&await approvals.canApprove(uid,ctx.state.currentRoles));},approve:async(ctx,v)=>approvals.approve(ctx,await guard(ctx),v),document:(ctx,id)=>read(ctx,id),download:(ctx,id)=>read(ctx,id,true),revoke};
}
module.exports={service,config};
