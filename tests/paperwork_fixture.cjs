// Isolated HTTP entry point for browser smoke tests. No network path to NocoBase or live databases.
'use strict';
const http=require('node:http'), fs=require('node:fs'),path=require('node:path');
const P=require('../requests-service/paperwork'),make=require('../requests-service/paperwork-http');
const db=P.createStore(':memory:');
const routes=[{schemaUid:'b5znz7yxpy3',children:['n3u0ryxmh0a','paperjrntab1','paperouttab1'].map(schemaUid=>({schemaUid}))}];
const contracts={rental_contracts:[],forming_contracts:[],completed_contracts:[]};
const added={id:5,object_id:1,contract_number:'TEST-61',tenant_name:'Тестовая мастерская',inn:'0000000000'};
const known={...added,id:8,contract_number:'TEST-OLD'};
contracts.rental_contracts.push(known);
const roles={clerk:'document_clerk',viewer:'object_manager',guest:'staff_basic',restricted:'document_clerk'};
const users=Object.fromEntries(Object.entries(roles).map(([k,role],i)=>[k,{id:i+1,knowledgeAudiences:[role],readOnly:k==='restricted'}]));
function matches(row,f){return Object.entries(f||{}).every(([k,v])=>k==='$or'?v.some(x=>matches(row,x)):k==='$and'?v.every(x=>matches(row,x)):v&&typeof v==='object'?(v.$in?v.$in.includes(row[k]):v.$includes?String(row[k]).toLowerCase().includes(v.$includes.toLowerCase()):String(row[k]).startsWith(v.$startsWith)):row[k]===v);}
async function nb(url,opts){
 const {pathname,searchParams:s}=new URL(url);
 const token=opts.headers.Authorization.slice(7),actor=users[token],role=opts.headers['X-Role'];
 if(!actor||!actor.knowledgeAudiences.includes(role))return Response.json({}, {status:403});
 const objects=(token==='viewer'?[{id:2,name:'Тестовый склад'}]:[{id:1,name:'Тестовый двор'},{id:2,name:'Тестовый склад'}]);
 if(pathname.endsWith('/roles:check'))return Response.json({data:{resources:['forming_contracts'],actions:{'forming_contracts:view':{},...(token==='viewer'?{}:{'forming_contracts:create':{},'forming_contracts:destroy':{}})}}});
 if(pathname.endsWith('/desktopRoutes:listAccessible'))return Response.json({data:token==='guest'?[]:routes});
 const [name,act]=pathname.split('/').pop().split(':');
 if(name==='contract_objects')return Response.json({data:objects,meta:{totalPage:1}});
 if(!Object.hasOwn(contracts,name))throw Error('Unexpected synthetic request: '+name);
 let rows=contracts[name].filter(r=>objects.some(o=>o.id===r.object_id));
 if(act==='get')return Response.json({data:rows.find(r=>r.id===Number(s.get('filterByTk')))||null});
 rows=rows.filter(r=>matches(r,JSON.parse(s.get('filter'))));
 return Response.json({data:rows,meta:{totalPage:1}});
}
const send=(res,status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
const handler=make({nbUrl:'http://fixture.invalid',fetchImpl:nb,store:()=>db,globalGrant:async role=>role==='document_clerk',limit:()=>{},send,
 readJson:async req=>{const parts=[];for await(const p of req)parts.push(p);return JSON.parse(Buffer.concat(parts));}});
const src=fs.readFileSync(path.join(__dirname,'../src/_crm-paperwork.js'),'utf8');
const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://fixture'),user=String(req.headers.authorization||'').slice(7);
 try{
  if(u.pathname==='/fixture/contract'&&req.method==='POST'){contracts.forming_contracts.push({...added});return send(res,200,{});}
  if(u.pathname==='/fixture/duplicate'&&req.method==='POST'){contracts.completed_contracts.push({...added,id:19});return send(res,200,{});}
  if(u.pathname==='/rqsvc/registry/requisites'){let parts=[];for await(const p of req)parts.push(p);const {value}=JSON.parse(Buffer.concat(parts));
   return send(res,value==='0000000000'?200:503,{value:'Тестовая мастерская',data:{name:{short_with_opf:'Тестовая мастерская'},inn:value,ogrn:'TEST',address:{value:'Тестовый адрес'}}});}
  if(u.pathname.startsWith('/rqsvc/paperwork/'))return await handler(req,res,u.pathname.slice(6),{user:users[user]||{},token:user});
  if(u.pathname==='/block'){res.writeHead(200,{'Content-Type':'application/javascript'});return res.end(src);}
  const kind=u.searchParams.get('tab')==='outgoing'?'outgoing':'journal',as=Object.hasOwn(roles,u.searchParams.get('as'))?u.searchParams.get('as'):'clerk';
  res.writeHead(200,{'Content-Type':'text/html;charset=UTF-8'});res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><h1>Делопроизводство</h1><nav><a href="?tab=registry&as=${as}">Реестр договоров</a> · <a href="?tab=journal&as=${as}">Журнал учета</a> · <a href="?tab=outgoing&as=${as}">Исходящая корреспонденция</a></nav><main></main><script>localStorage.setItem('NOCOBASE_TOKEN','${as}');const ctx={element:document.querySelector('main'),render:h=>document.querySelector('main').innerHTML=h,api:{auth:{role:'${roles[as]}'}}},paperworkKind='${kind}';</script><script src="/block"></script>`);
 }catch(e){if(!res.headersSent)send(res,e.status||500,{error:e.message});else res.end();}
});
server.listen(0,'127.0.0.1',()=>console.log(server.address().port));
