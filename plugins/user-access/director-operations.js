'use strict';

// Only the two confirmed business workflows. No raw collection or attachment
// grants, no payment execution, no reader settings, no generic SQL input.
const dayNow = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Moscow'}).format(new Date());
const positive = value => (typeof value==='number' || typeof value==='string' && /^[1-9]\d*$/.test(value)) && Number.isSafeInteger(Number(value)) && Number(value)>0 ? Number(value) : null;
class OperationError extends Error { constructor(status, message) { super(message); this.status=status; } }
const fail = (status, message) => { throw new OperationError(status,message); };
const only = (input, keys) => input && typeof input === 'object' && !Array.isArray(input) && Object.keys(input).every(k=>keys.includes(k));
function isDirectorSession(state) {
  const roles=state?.currentRoles;
  return !!positive(state?.currentUser?.id) && Array.isArray(roles) && roles.length===1 && roles[0]==='company_director';
}
function expenseTransition(status, step, {canApprove,hasInvoice,approver,reason,day,actorName}) {
  const s=status || 'new';
  if (step==='send' && ['new','rejected'].includes(s)) {
    if (!approver) fail(409,'Согласующий не назначен');
    if (!hasInvoice) fail(409,'Сначала прикрепите счёт в PDF через АХО');
    return {status:'approval',sent_on:day,decision_note:null};
  }
  if (['approve','reject'].includes(step) && s==='approval') {
    if (!canApprove) fail(403,'Согласовать может только назначенный согласующий');
    if (step==='reject' && (!reason || reason.length>2000)) fail(400,'Укажите причину отклонения');
    return {status:step==='approve'?'approved':'rejected',approved_on:day,approved_by:actorName,decision_note:step==='reject'?reason:null};
  }
  if (step==='paid' && s==='approved') return {status:'paid',paid_on:day};
  if (step==='docs' && s==='paid') return {status:'docs',docs_on:day};
  if (step==='handed' && s==='docs') return {status:'handed',handed_on:day};
  fail(409,'Статус изменился или переход недоступен');
}
const ATT_FIELDS=['time','comment','excused','remote'];
function dayValid(day,today) {
  if (typeof day!=='string' || !/^20\d\d-\d\d-\d\d$/.test(day) || day>today) return false;
  const d=new Date(day+'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10)===day;
}
function markInput(input,today) {
  if (!only(input,['employeeId','day','changes']) || !positive(input.employeeId) || !dayValid(input.day,today)
      || !only(input.changes,ATT_FIELDS) || Object.keys(input.changes).length===0) fail(400,'Некорректная отметка');
  const changes={};
  for(const [k,v] of Object.entries(input.changes)) {
    if (k==='time' && !(v===null || typeof v==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))) fail(400,'Некорректное время');
    if (k==='comment' && !(v===null || typeof v==='string' && v.length<=2000)) fail(400,'Некорректный комментарий');
    if ((k==='excused'||k==='remote') && typeof v!=='boolean') fail(400,'Некорректная отметка');
    changes[k]=v;
  }
  return {employeeId:positive(input.employeeId),day:input.day,changes};
}
function createDirectorOperations(db, now=dayNow) {
  const query=async (sql,bind,transaction)=>(await db.sequelize.query(sql,{bind,transaction}))[0];
  async function authorized(state,transaction) {
    if (!isDirectorSession(state)) fail(403,'Недостаточно прав');
    const id=positive(state.currentUser.id);
    const rows=await query('SELECT 1 FROM "rolesUsers" WHERE "userId"=$1 AND "roleName"=\'company_director\' AND NOT EXISTS (SELECT 1 FROM crm_readonly_users WHERE user_id=$1)',[id],transaction);
    if (rows.length!==1) fail(403,'Доступ только для просмотра');
    return id;
  }
  const expenseViewFields=['id','status','author_id','title','sent_on','approved_on','approved_by','decision_note','paid_on','docs_on','handed_on'];
  const markViewFields=['id','employee_id','day','time','comment','excused','remote'];
  async function explicitView(collection, fields, transaction) {
    const rows=await query(`SELECT r."usingActionsConfig",a.fields,a."scopeId" FROM "dataSourcesRolesResources" r
      JOIN "dataSourcesRolesResourcesActions" a ON a."rolesResourceId"=r.id
      WHERE r."dataSourceKey"='main' AND r."roleName"='company_director' AND r.name=$1 AND a.name='view'`,[collection],transaction);
    // Never use service SQL to work around future native ACL changes, scoped
    // views, partial field projections, implicit fallback or duplicate grants.
    return rows.length===1 && rows[0].usingActionsConfig===true && rows[0].scopeId==null && Array.isArray(rows[0].fields) && fields.every(k=>rows[0].fields.includes(k));
  }
  async function expenseView(transaction) { return explicitView('crm_aho_expenses',expenseViewFields,transaction); }
  async function skudView(transaction) { return await explicitView('crm_skud_marks',markViewFields,transaction) && await explicitView('crm_employees',['id','status'],transaction); }
  async function approver(transaction) {
    const rows=await query("SELECT value FROM app_settings WHERE name='aho_approver_user_id' FOR SHARE",[],transaction);
    return rows.length===1 && positive(rows[0].value) || null;
  }
  const snapshot=(row,fields)=>Object.fromEntries(fields.map(k=>[k,row?.[k]??null]));
  const audit=(transaction,entity,id,actor,action,before,after)=>query('INSERT INTO crm_director_aho_audit(entity,entity_id,actor_id,action,before_state,after_state) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb)',[entity,id,actor,action,JSON.stringify(before),JSON.stringify(after)],transaction);
  async function options(state) {
    return db.sequelize.transaction(async transaction=>{
      const actor=await authorized(state,transaction), assigned=await approver(transaction);
      const [r]=await query("SELECT to_regclass('crm_director_aho_audit') IS NOT NULL AS ready",[],transaction);
      // All mutating endpoints require the audit migration; no options exposure
      // besides capability booleans. Assigned approver identity remains private.
      const expenseWorkflow=r?.ready===true && await expenseView(transaction), skudCorrection=r?.ready===true && await skudView(transaction);
      return {expenseWorkflow,skudCorrection,canApprove:expenseWorkflow && actor===assigned};
    });
  }
  async function expenseStep(state,input) {
    if (!only(input,['id','step','expectedStatus','reason']) || !positive(input.id) || !['send','approve','reject','paid','docs','handed'].includes(input.step)
        || !['new','rejected','approval','approved','paid','docs','handed'].includes(input.expectedStatus) || (input.reason!=null && (typeof input.reason!=='string'||input.reason.length>2000))) fail(400,'Некорректный переход');
    const work=await db.sequelize.transaction(async transaction=>{
      const actor=await authorized(state,transaction), id=positive(input.id);
      if (!await expenseView(transaction)) fail(403,'Недостаточно прав');
      const [row]=await query('SELECT id,status,author_id,title,sent_on,approved_on,approved_by,decision_note,paid_on,docs_on,handed_on FROM crm_aho_expenses WHERE id=$1 FOR UPDATE',[id],transaction);
      if (!row) fail(404,'Счёт не найден');
      if ((row.status||'new')!==input.expectedStatus) fail(409,'Статус изменился. Обновите карточку');
      const assigned=await approver(transaction);
      let hasInvoice=false;
      if (input.step==='send') {
        const [invoice]=await query("SELECT EXISTS(SELECT 1 FROM crm_aho_files f JOIN attachments a ON a.id=f.file_id WHERE f.entity='exp' AND f.record_id=$1 AND f.doc='Счёт' AND (lower(a.mimetype)='application/pdf' OR lower(a.extname) IN ('pdf','.pdf'))) AS present",[id],transaction);
        hasInvoice=invoice?.present===true;
      }
      const actorName=String(state.currentUser.nickname||state.currentUser.username||'#'+actor).slice(0,255);
      const changes=expenseTransition(row.status,input.step,{canApprove:assigned===actor,hasInvoice,approver:assigned,reason:(input.reason||'').trim(),day:now(),actorName});
      // Keys in changes are fixed literals from the transition function, not user input.
      const keys=Object.keys(changes), bind=[id,...keys.map(k=>changes[k])];
      await query('UPDATE crm_aho_expenses SET '+keys.map((k,i)=>'"'+k+'"=$'+(i+2)).join(',')+',"updatedAt"=now() WHERE id=$1',bind,transaction);
      await audit(transaction,'expense',id,actor,input.step,snapshot(row,keys),changes);
      const recipient=input.step==='send'?assigned:['approve','reject'].includes(input.step)?positive(row.author_id):null;
      return {id,status:changes.status,recipient,title:String(row.title||'Счёт').slice(0,180)};
    });
    // Existing workflow notices, only its own participants and its own record.
    if(work.recipient) try {
      await db.getRepository('task_notifications').create({values:{user_id:work.recipient,title:{send:'Счёт на согласование',approve:'Счёт согласован',reject:'Счёт отклонён'}[input.step],text:work.title,url:'/admin/dashpage01/tab/hometabaho1?open=exp:'+work.id}});
    } catch { /* Notification failure must not undo the committed status/audit. */ }
    return {id:work.id,status:work.status};
  }
  async function skudMark(state,input) {
    const data=markInput(input,now());
    return db.sequelize.transaction(async transaction=>{
      const actor=await authorized(state,transaction), {employeeId,day,changes}=data;
      if (!await skudView(transaction)) fail(403,'Недостаточно прав');
      // Lock the active employee even when the unique employee/day mark is absent.
      // Raw SKUD events, identity mappings and staff schedule are never changed.
      const employees=await query("SELECT id FROM crm_employees WHERE id=$1 AND status='active' FOR UPDATE",[employeeId],transaction);
      if (employees.length!==1) fail(404,'Сотрудник недоступен');
      const existing=await query('SELECT id,employee_id,day,time,comment,excused,remote FROM crm_skud_marks WHERE employee_id=$1 AND day=$2 FOR UPDATE',[employeeId,day],transaction);
      if(existing.length>1) fail(409,'Дублирующиеся отметки. Обратитесь к администратору');
      const [old]=existing;
      const keys=Object.keys(changes), before=snapshot(old,keys);
      if (old && keys.every(k=>before[k]===changes[k])) return old;
      let rows;
      if(old) rows=await query('UPDATE crm_skud_marks SET '+keys.map((k,i)=>'"'+k+'"=$'+(i+2)).join(',')+',"updatedAt"=now() WHERE id=$1 RETURNING id,employee_id,day,time,comment,excused,remote',[old.id,...keys.map(k=>changes[k])],transaction);
      else rows=await query('INSERT INTO crm_skud_marks(employee_id,day,"createdAt","updatedAt",'+keys.map(k=>'"'+k+'"').join(',')+') VALUES($1,$2,now(),now(),'+keys.map((_,i)=>'$'+(i+3)).join(',')+') RETURNING id,employee_id,day,time,comment,excused,remote',[employeeId,day,...keys.map(k=>changes[k])],transaction);
      if (rows.length!==1) fail(409,'Не удалось сохранить отметку');
      await audit(transaction,'skud_mark',rows[0].id,actor,old?'update':'create',{employee_id:employeeId,day,...before},{employee_id:employeeId,day,...changes});
      return rows[0];
    });
  }
  return {options,expenseStep,skudMark};
}
module.exports={OperationError,isDirectorSession,expenseTransition,markInput,createDirectorOperations};
