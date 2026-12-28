'use strict';
const P=require('./paperwork'), { MAX_FILE }=require('./payments');
module.exports=function handler({nbUrl,store,send,readJson,limit,fetchImpl=fetch,report=()=>{}}){
 return async function(req,res,path,{user,token,origin}){
  const m=path.match(/^\/paperwork\/(journal|outgoing)(?:\/(options|parties|contracts|\d+)(?:\/(scan|delete))?)?$/);
  if(!m)P.fail(404,'Неизвестный адрес');
  const [,kind,action,op]=m,role=req.headers['x-role'],params=new URL(req.url,'http://local').searchParams;
  const get=async path=>{
   const r=await fetchImpl(nbUrl+'/api/'+path,{headers:{Authorization:'Bearer '+token,'X-Role':role,'X-Authenticator':'basic'},signal:AbortSignal.timeout(7000)});
   if(r.status===204&&path.startsWith('desktopRoutes:getAccessible'))return {data:null};
   if(!r.ok){
    const status=[401,403,404].includes(r.status)?r.status:503;
    const stage=path.startsWith('desktopRoutes:')?'native-routes':path.startsWith('contract_objects:list')?'native-objects':path==='roles:check'?'native-role-acl':null;
    if(stage)report(stage,r.status);
    P.fail(status,stage==='native-routes'?'Не удалось проверить доступ к вкладке':stage==='native-objects'?'Справочник объектов недоступен для текущей роли':stage==='native-role-acl'?'Не удалось проверить права текущей роли':'Справочник CRM недоступен');
   }return r.json();
  };
  const a=await P.access({user,role,kind,get,report});
  const reply=obj=>send(res,200,obj,origin);
  if(req.method==='GET'){
   if(action==='options')return reply({userId:a.userId,objects:[...a.objects].map(([id,name])=>({id,name})),global:a.global,write:a.write,remove:a.remove,entities:[...a.entities].map(([id,name])=>({id,name})),entitiesReady:a.entitiesReady});
   if(action==='parties'||action==='contracts'){
    const oid=P.id(params.get('object'));if(oid&&!a.can(oid))P.fail(403,'Объект недоступен');
    if(action==='parties'){
     const term=P.inp(params.get('q'),100),found=new Map();
     for(const party of [...store().parties(a,term,oid),...await P.searchParty(a,term,oid)])found.set(party.inn||party.tenant_name,party);
     return reply([...found.values()].slice(0,40));
    }
    const party=P.normParty({tenant_name:params.get('name'),inn:params.get('inn')});
    return reply(await P.choices(a,party,oid));
   }
   if(!action){
    const page=store().browse(kind,a,params);
    await P.links(a,page.rows);
    // Re-check the historical reference as the CURRENT reader before revealing a link/number.
    const distinct=new Map();
    for(const row of page.rows)if(row.contract_id&&Object.hasOwn(P.stages,row.contract_stage)){
     const key=row.contract_stage+':'+row.contract_id;
     if(!distinct.has(key))distinct.set(key,await resolve(a,get,row.contract_stage,row.contract_id));
     const ref=distinct.get(key);
     row.contract_label=ref?.contract_number||'';row.href=ref?P.route(row.contract_stage,row.contract_id):null;
     if(!ref){delete row.contract_stage;delete row.contract_id;}
    }
    if(kind==='outgoing')for(const row of page.rows){
     const key=row.sender_entity_id;
     if(key!=null){
      if(a.entities.has(key))row.sender_label=a.entities.get(key);
      else{delete row.sender_entity_id;row.sender_hidden=true;}
     }else row.sender_label='Не указано';
    }
    return reply(page);
   }
   if(kind==='outgoing'&&op==='scan'&&P.id(action)){
    const doc=store().file(P.id(action),a);res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(doc.name)});return res.end(doc.bytes);
   }
  }
  if(req.method==='POST'&&(!action||P.id(action))&&(!op||op==='delete')){
   if(!a.write)P.fail(403,'Доступ только для просмотра');limit('paperwork:'+user.id,75,60000);
   const input=await readJson(req,Math.ceil(MAX_FILE/3)*4+32768);
   if(!input||typeof input!=='object'||Array.isArray(input))P.fail(400,'Проверьте форму');
   const prior=action?store().get(P.id(action),kind,a):null;
   if(prior&&!Number.isSafeInteger(input.version))P.fail(409,'Обновите запись');
   if(op==='delete'){store().del(prior.id,kind,a,input.version);return reply({ok:true});}
   if(input.contract!=null){
    const stage=input.contract.stage,key=P.id(input.contract.id);
    if(kind!=='outgoing'||!Object.hasOwn(P.stages,stage)||!key)P.fail(400,'Проверьте договор');
    const party=P.normParty(input.party),rec=await resolve(a,get,stage,key);
    if(!rec||(input.object_id!=null&&P.id(input.object_id)!==P.id(rec.object_id))||
       (party.inn?rec.inn!==party.inn:rec.tenant_name!==party.tenant_name))P.fail(400,'Договор не относится к выбранному адресату или объекту');
    input.contract={stage,id:key};
   }
   return reply({id:store().save(kind,a,input,user.id,prior)});
  }
  P.fail(404,'Нет такого действия');
 };
};
async function resolve(a,get,stage,id){
 const q=new URLSearchParams({filterByTk:String(id)});for(const field of ['id','object_id','contract_number','tenant_name','inn'])q.append('fields[]',field);
 try{const row=(await get(P.stages[stage]+':get?'+q)).data;return row&&P.id(row.id)===id&&a.can(P.id(row.object_id))?row:null;}
 catch(e){if([403,404].includes(e.status))return null;throw e;}
}
