'use strict';
const {createHash}=require('node:crypto');
class Problem extends Error {constructor(status,message){super(message);this.status=status;}}
const id=v=>{const n=typeof v==='string'&&/^[1-9][0-9]*$/.test(v)?Number(v):v;if(!Number.isSafeInteger(n)||n<=0)throw new Problem(400,'Не указан сотрудник');return n;};
const allowed=roles=>Array.isArray(roles)&&roles.some(r=>r==='hr'||r==='admin');
const text=(v,max,label,required=false)=>{if(typeof v!=='string'||v.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)||required&&(!v.trim()||/[\r\n\t]/.test(v)))throw new Problem(422,label);return v.trim();};
const cleanPosition=v=>text(v,160,'Введите новую должность (до 160 знаков)',true);
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const fields=['employeeId','expectedVersion','entityId','newPosition','comment','requestId'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const extraCheck=v=>{
 if(typeof v==='string'){try{v=JSON.parse(v);}catch{return false;}}
 return v==null||Array.isArray(v)&&v.length===0;
};
function eligibility(e){
 if(e.status!=='active')return 'Перевод доступен только действующему сотруднику';
 if(e.legal_entity_id!=null&&(!Number(e.legal_entity_id)||!e.entity_name))return 'В карточке некорректная ссылка на юрлицо';
 return null;
}
function version(e){return hash([String(e.id),e.position??null,e.department??null,String(e.legal_entity_id),e.extra_le_ids??null,e.status??null,e.employment_type??null,e.revision??null]);}
function service({db}){
 const sql=async(q,b=[],tx)=> (await db.sequelize.query(q,{bind:b,transaction:tx,logging:false}))[0];
 const guard=async(ctx,write=false,tx)=>{
  const user=ctx.state?.currentUser;
  if(!user?.id)throw new Problem(401,'Войдите в CRM');
  const current=(ctx.state.currentRoles||[]).filter(r=>r==='hr'||r==='admin');
  if(!current.length)throw new Problem(403,'Недостаточно прав');
  const actor=id(user.id);
  // Match current live global employee permissions, fail closed for newly introduced
  // field/scope overrides rather than bypassing them. Never change the native ACL.
  const [permission]=await sql(`SELECT 1 FROM roles r JOIN "rolesUsers" ru ON ru."roleName"=r.name
    WHERE ru."userId"=$1 AND r.name=ANY($2::text[]) AND coalesce(r.strategy::jsonb->'actions','[]'::jsonb) ? 'view'
      AND (NOT $3::boolean OR coalesce(r.strategy::jsonb->'actions','[]'::jsonb) ? 'update')
      AND NOT EXISTS (SELECT 1 FROM "dataSourcesRolesResources" z WHERE z."dataSourceKey"='main' AND z."roleName"=r.name AND z.name='crm_employees' AND z."usingActionsConfig" IS TRUE)
    LIMIT 1`,[actor,current,write],tx);
  if(!permission)throw new Problem(403,'Недостаточно действующих прав на кадровую карточку');
  if(write&&(await sql('SELECT 1 FROM crm_readonly_users WHERE user_id=$1',[actor],tx)).length)throw new Problem(403,'Доступ только для просмотра');
  return actor;
 };
 const person=async(employeeId,tx,lock=false)=>{
  const [e]=await sql(`SELECT e.id,e.position,e.department,e.legal_entity_id,e.extra_le_ids,e.status,e.employment_type,e.hired_on::text AS hired_on,e.started_on::text AS started_on,e.fired_on::text AS fired_on,e."updatedAt"::text AS revision,l.name AS entity_name
    FROM crm_employees e LEFT JOIN crm_legal_entities l ON l.id=e.legal_entity_id WHERE e.id=$1 ${lock?'FOR UPDATE OF e':''}`,[employeeId],tx);
  if(!e)throw new Problem(404,'Сотрудник не найден');return e;
 };
 const options=async(ctx,employeeId)=>{
  const actor=await guard(ctx),e=await person(id(employeeId));
  let reason=eligibility(e);
  try{await guard(ctx,true);}catch(err){if(!(err instanceof Problem))throw err;reason=reason||err.message;}
  const scope=!extraCheck(e.extra_le_ids)?'shared':e.legal_entity_id==null?'unassigned':'single';
  const suggestions=reason||scope!=='single'?[]:(await sql(`SELECT DISTINCT btrim(position) AS position FROM crm_employees WHERE legal_entity_id=$1 AND status='active' AND position IS NOT NULL AND btrim(position)<>'' AND length(btrim(position))<=160
    UNION SELECT DISTINCT btrim(position) AS position FROM crm_staff_positions WHERE legal_entity_id=$1 AND position IS NOT NULL AND btrim(position)<>'' AND length(btrim(position))<=160 ORDER BY position LIMIT 250`,[e.legal_entity_id])).map(x=>x.position);
  return {allowTransfer:!reason,reason,currentPosition:e.position||'',entityId:e.legal_entity_id,entityName:e.entity_name,scope,version:version(e),suggestions: suggestions.filter(x=>x!==e.position)};
 };
 const history=async(ctx,employeeId)=>{
  await guard(ctx);const e=await person(id(employeeId));
  const rows=await sql(`SELECT h.kind,h.recorded_at,h.effective_on::text AS effective_on,h.changes,h.comment,h.actor_id,coalesce(u.nickname,u.username) AS author_name
    FROM kn_hr_employee_history h LEFT JOIN users u ON u.id=h.actor_id WHERE h.employee_id=$1 ORDER BY h.recorded_at DESC,h.id DESC LIMIT 501`,[e.id]);
  const facts=[['hired_on','Дата приёма'],['started_on','Фактический выход'],['fired_on','Дата увольнения']].filter(([k])=>e[k]).map(([k,label])=>({label,date:String(e[k]).slice(0,10)}));
  return {events:rows.slice(0,500),truncated:rows.length>500,facts};
 };
 const issue=async(ctx,v)=>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!fields.includes(k)))throw new Problem(422,'Проверьте поля перевода');
  const employeeId=id(v.employeeId),entityId=v.entityId===null?null:id(v.entityId),next=cleanPosition(v.newPosition),comment=text(v.comment??'',1000,'Комментарий до 1000 знаков');
  if(typeof v.expectedVersion!=='string'||!/^[0-9a-f]{64}$/.test(v.expectedVersion)||typeof v.requestId!=='string'||!uuid.test(v.requestId))throw new Problem(422,'Откройте карточку перевода заново');
  const req=v.requestId.toLowerCase(),fingerprint=hash([employeeId,entityId,v.expectedVersion,next,comment]);
  return db.sequelize.transaction(async tx=>{
   const actor=await guard(ctx,true,tx),e=await person(employeeId,tx,true);
   const [prior]=await sql('SELECT employee_id,actor_id,request_hash,effective_on::text AS effective_on FROM kn_hr_employee_history WHERE request_id=$1::uuid',[req],tx);
   if(prior){if(String(prior.employee_id)!==String(employeeId)||String(prior.actor_id)!==String(actor)||prior.request_hash!==fingerprint)throw new Problem(409,'Запрос уже зарегистрирован');return {ok:true,effectiveOn:prior.effective_on};}
   const reason=eligibility(e);if(reason)throw new Problem(409,reason);
   if(String(e.legal_entity_id)!==String(entityId)||version(e)!==v.expectedVersion)throw new Problem(409,'Карточка изменилась. Откройте её заново');
   if(next===(e.position||'').trim())throw new Problem(422,'Новая должность совпадает с текущей');
   for(const [k,val] of [['actor_id',actor],['employee_id',employeeId],['request_id',req],['request_hash',fingerprint],['comment',comment]])await sql("SELECT set_config('kn_hr."+k+"',$1,true)",[String(val)],tx);
   await sql('UPDATE crm_employees SET position=$1,"updatedAt"=clock_timestamp() WHERE id=$2 RETURNING id',[next,employeeId],tx);
   const [event]=await sql('SELECT effective_on::text AS effective_on FROM kn_hr_employee_history WHERE request_id=$1::uuid AND employee_id=$2 AND actor_id=$3',[req,employeeId,actor],tx);
   if(!event)throw new Problem(503,'История недоступна, перевод не сохранён');
   return {ok:true,effectiveOn:event.effective_on};
  });
 };
 return {options,history,issue};
}
module.exports={service,Problem,allowed,id,eligibility,version};
