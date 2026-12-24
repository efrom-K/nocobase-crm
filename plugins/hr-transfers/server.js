'use strict';
const {Plugin}=require('@nocobase/server'),{service,Problem,allowed,id}=require('./service');
module.exports=class HrTransfers extends Plugin{
 async load(){
  const db=this.app.db,svc=service({db});
  // Repository's before hooks run inside its own transaction. A DB trigger
  // observes the committed real values; attribution comes from authenticated context.
  const actorHook=async(instance,options)=>{
   if(!options?.transaction)return;
   const uid=options.context?.state?.currentUser?.id;
   let actor='';try{if(uid)actor=String(id(uid));}catch{}
   await db.sequelize.query("SELECT set_config('kn_hr.actor_id',$1,true)",{bind:[actor],transaction:options.transaction,logging:false});
  };
  for(const collection of ['crm_employees','crm_hr_private'])for(const event of ['beforeCreate','beforeUpdate','beforeDestroy'])db.on(collection+'.'+event,actorHook);
  const protectedPath=/^\/(?:api\/)?crmHrTransfer:(options|history|issue)\/?$/;
  this.app.use(async(ctx,next)=>{
   if(!protectedPath.test(ctx.path))return next();
   try{await next();}catch(e){if(e.status===400&&(e.type==='entity.parse.failed'||e instanceof SyntaxError||e.body!==undefined))ctx.throw(400,'Некорректный формат запроса');throw e;}
   finally{if(ctx.action?.resourceName==='crmHrTransfer')ctx.action.params={};if(ctx.request){ctx.request.body=undefined;delete ctx.request.rawBody;}}
  },{tag:'hrTransferBody',after:'logger',before:'bodyParser'});
  this.app.auditManager.registerAction({name:'crmHrTransfer:*',getMetaData:()=>({request:{body:null,query:null,params:null},response:{body:null}})});
  const route=fn=>async ctx=>{
   ctx.set('Cache-Control','no-store, private');ctx.set('X-Content-Type-Options','nosniff');
   try{ctx.body=await fn(ctx);}catch(e){if(e instanceof Problem)ctx.throw(e.status,e.message);ctx.throw(503,'Сервис кадровых переводов временно недоступен');}
  };
  this.app.resourceManager.define({name:'crmHrTransfer',actions:{options:route(ctx=>svc.options(ctx,ctx.action.params.filterByTk)),history:route(ctx=>svc.history(ctx,ctx.action.params.filterByTk)),issue:route(ctx=>svc.issue(ctx,ctx.action.params.values))}});
  this.app.acl.allow('crmHrTransfer',['options','history','issue'],ctx=>allowed(ctx.state.currentRoles)&&!!ctx.state.currentUser?.id);
 }
};
