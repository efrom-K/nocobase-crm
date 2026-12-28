'use strict';
const {randomUUID}=require('node:crypto');
const edges=new Map([
 ['draft_contracts',['forming_contracts','rental_contracts']],
 ['forming_contracts',['rental_contracts']], ['rental_contracts',['completed_contracts']],
 ['completed_contracts',['rental_contracts']]
]);
const duplicate='Этот номер договора уже используется. Укажите другой номер.';
const expired='Не удалось подтвердить перенос. Обновите карточку и попробуйте снова.';
const validToken=s=>typeof s==='string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
function identity(ctx){
 const id=Number(ctx?.state?.currentUser?.id);
 const roles=ctx?.state?.currentRoles?.length?ctx.state.currentRoles:[ctx?.state?.currentRole];
 return Number.isSafeInteger(id)&&id>0&&roles.every(r=>typeof r==='string'&&r.length)?[id,JSON.stringify([...new Set(roles)].sort())]:null;
}
function dbMarker(err,marker){
 return [err,err?.original,err?.parent,err?.cause].some(e=>e?.message===marker);
}
function install(app,readOnly){
 const db=app.db;
 const query=(sql,bind,transaction)=>db.sequelize.query(sql,{bind,transaction,logging:false});
 for(const stage of edges.keys())db.on(stage+'.beforeCreate',async(row,options)=>{
   const ctx=options?.context,ticket=ctx?.get?.('X-KN-Move-Ticket');
   if(!ticket)return;
   const actor=identity(ctx);
   if(!options.transaction||!validToken(ticket)||!actor||ctx.action?.resourceName!==stage||ctx.action?.actionName!=='create')
     throw new Error('KN_CONTRACT_MOVE_INVALID');
   await query("SELECT set_config('kn_registry.ticket',$1,true),set_config('kn_registry.actor',$2,true),set_config('kn_registry.roles',$3,true)",[ticket,String(actor[0]),actor[1]],options.transaction);
 });
 app.resourceManager.use(async(ctx,next)=>{
  const src=ctx.action?.resourceName,action=ctx.action?.actionName;
  if(!edges.has(src))return next();
  try{await next();}catch(e){
   if(dbMarker(e,'KN_CONTRACT_NUMBER_EXISTS'))ctx.throw(409,duplicate,{code:'KN_CONTRACT_NUMBER_EXISTS'});
   if(dbMarker(e,'KN_CONTRACT_MOVE_INVALID'))ctx.throw(409,expired,{code:'KN_CONTRACT_MOVE_INVALID'});
   throw e;
  }
  const dest=ctx.get('X-KN-Move-To');
  if(action!=='get'||!dest||!edges.get(src).includes(dest))return;
  const row=ctx.body?.toJSON?.()??ctx.body, id=Number(row?.id),actor=identity(ctx);
  // Never mint for a missing/mismatched row, stripped number field, read-only user, or an unauthorized move.
  // Source GET has already passed normal object/role filters including subordinate middleware.
  if(!actor||!Number.isSafeInteger(id)||id<1||String(id)!==String(ctx.action.params.filterByTk)||
     typeof row?.contract_number!=='string'||!row.contract_number.trim())return;
  if(await readOnly(actor[0]))ctx.throw(403,'Доступ только для просмотра');
  const sourcePermission=await ctx.acl.resolveActionParams(ctx,{resourceName:src,actionName:'destroy',params:{filterByTk:id}});
  if(!sourcePermission.can||!ctx.can({resource:dest,action:'create'}))ctx.throw(403,'Перенос недоступен');
  if(sourcePermission.mergedParams?.filter && !await db.getRepository(src).findOne({
     filterByTk:id,filter:sourcePermission.mergedParams.filter,fields:['id'],context:ctx
  }))ctx.throw(403,'Перенос недоступен');
  const ticket=randomUUID();
  await query('DELETE FROM public.kn_registry_number_tickets WHERE expires<=clock_timestamp()',[]);
  await query(`INSERT INTO public.kn_registry_number_tickets(token,actor,roles,src,src_id,dest,expires)
   VALUES($1,$2,$3,$4,$5,$6,clock_timestamp()+interval '2 minutes')
   ON CONFLICT(actor,roles,src,src_id,dest) DO UPDATE SET token=excluded.token,expires=excluded.expires`,[ticket,...actor,src,id,dest]);
  ctx.set('Cache-Control','private, no-store');ctx.set('X-KN-Move-Ticket',ticket);
 },{tag:'crmRegistryNumbers',after:'auth',before:'acl'});
}
module.exports={install,identity,dbMarker};
