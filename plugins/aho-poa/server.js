'use strict';
const {Plugin}=require('@nocobase/server'), {Problem,supports}=require('./domain'), {service,config}=require('./service');
module.exports=class AhoPoa extends Plugin{
 async load(){
  const svc=service({db:this.app.db,...config()});
  // The host's request logger serializes ctx.action.toJSON() AFTER the action. Remove only
  // this module's body/query parameters after authorization, delivery and persistence.
  const protectedPath=/^\/(?:api\/)?crmAhoPoa:(options|roster|requirements|draft|approve|preview|issue|document|download|word|sign|revoke)\/?$/;
  this.app.use(async(ctx,next)=>{
   if(!protectedPath.test(ctx.path))return next();
   try{await next();}catch(e){
    if(e.status===400&&(e.type==='entity.parse.failed'||e instanceof SyntaxError||e.body!==undefined))ctx.throw(400,'Некорректный формат запроса доверенности');
    throw e;
   }finally{
    if(ctx.action?.resourceName==='crmAhoPoa')ctx.action.params={};
    if(ctx.request){ctx.request.body=undefined;delete ctx.request.rawBody;}
   }
  },{tag:'ahoPoaPrivateBody',after:'logger',before:'bodyParser'});
  // The separate optional audit logger otherwise captures both the editable file and all fields.
  this.app.auditManager.registerAction({name:'crmAhoPoa:*',getMetaData:()=>({request:{body:null,query:null,params:null},response:{body:null}})});

  const route=fn=>async ctx=>{
   ctx.set('Cache-Control','no-store, private');ctx.set('X-Content-Type-Options','nosniff');
   try{ctx.body=await fn(ctx);}catch(e){if(e instanceof Problem)ctx.throw(e.status,e.message);ctx.throw(503,'Сервис доверенностей временно недоступен');}
  };
  // Enrich only rows already returned by the regular registry ACL. No passport or document body here.
  this.app.resourceManager.use(async(ctx,next)=>{
   if(ctx.action.resourceName!=='crm_aho_poa'||!['get','list'].includes(ctx.action.actionName))return next();
   await next();
   const root=ctx.body;if(!root||!ctx.state.currentUser)return;
   const items=Array.isArray(root)?root:Array.isArray(root.rows)?root.rows:root.id?[root]:[];
   const ids=items.map(x=>String(x.id)).filter(x=>/^\d+$/.test(x));if(!ids.length)return;
   const [meta]=await this.app.db.sequelize.query('SELECT d.registry_id,d.owner_id,d.starts_at,d.ends_at,m.signed_at FROM kn_poa_documents d LEFT JOIN kn_poa_signature_marks m ON m.registry_id=d.registry_id WHERE d.registry_id=ANY($1::bigint[])',{bind:[ids],logging:false});
   const map=new Map(meta.map(r=>[String(r.registry_id),r]));
   const rows=items.map(x=>{const r=map.get(String(x.id));if(!r)return x;return {...(x.toJSON?.()||x),poa_starts_at:r.starts_at,poa_ends_at:r.ends_at,poa_signed_at:r.signed_at,poa_can_print:supports(ctx.state.currentRoles)&&String(r.owner_id)===String(ctx.state.currentUser.id)};});
   ctx.body=Array.isArray(root)?rows:Array.isArray(root.rows)?{...root,rows}:rows[0];
  },{tag:'ahoPoaDates',after:'auth',before:'acl'});
  this.app.resourceManager.define({name:'crmAhoPoa',actions:{
   options:route(ctx=>svc.info(ctx)),roster:route(ctx=>svc.roster(ctx,ctx.action.params.filterByTk)),requirements:route(ctx=>svc.requirements(ctx,ctx.action.params.filterByTk)),draft:route(ctx=>svc.draft(ctx,ctx.action.params.values)),approve:route(ctx=>svc.approve(ctx,ctx.action.params.values)),preview:route(ctx=>svc.preview(ctx,ctx.action.params.values)),
   issue:route(ctx=>svc.issue(ctx,ctx.action.params.values)),document:route(ctx=>svc.document(ctx,ctx.action.params.filterByTk)),download:route(ctx=>svc.download(ctx,ctx.action.params.filterByTk)),word:route(async ctx=>{const f=await svc.attachment(ctx,ctx.action.params.filterByTk);ctx.withoutDataWrapping=true;ctx.attachment(f.name);ctx.type=f.mime;return Buffer.from(f.base64,'base64');}),sign:route(ctx=>svc.sign(ctx,ctx.action.params.values)),revoke:route(ctx=>svc.revoke(ctx,ctx.action.params.values?.id))
  }});
  this.app.acl.allow('crmAhoPoa',['options','roster','requirements','draft','approve','preview','issue','document','download','word','sign','revoke'],ctx=>supports(ctx.state.currentRoles)&&!!ctx.state.currentUser?.id);
 }
};
