'use strict';
const {DatabaseSync} = require('node:sqlite');
const {attachment} = require('./payments');
class PaperError extends Error { constructor(status, message){ super(message); this.status=status; } }
const fail=(s,m)=>{throw new PaperError(s,m);};
const id=x=>Number.isSafeInteger(Number(x)) && Number(x)>0 ? Number(x) : 0;
const inp=(x,n,required=false)=>{ if(x==null&&!required)return ''; if(typeof x!=='string'||x.length>n||(required&&!x.trim()))fail(400,'Проверьте обязательные поля'); return x.trim(); };
const identity=s=>s.trim().normalize('NFC').toLowerCase();
// Journal reservation is global across objects; do not apply this key to letters or searches.
const journalNumberKey=s=>identity(s).replace(/\s+/gu,' ').replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/gu,'-');
const stages={active:'rental_contracts',forming:'forming_contracts',completed:'completed_contracts'};
const tabs={journal:'paperjrntab1',outgoing:'paperouttab1'};
function findRoute(list,uid){
 if(!Array.isArray(list))return null;
 for(const route of list){if(route?.schemaUid===uid)return route;const child=findRoute(route?.children,uid);if(child)return child;}
 return null;
}
const registryPage='b5znz7yxpy3',registryTab='n3u0ryxmh0a',layoutUid='admin-layout-model';
async function routesAllowed(get,kind){
 // Same route lookup and layout as native client-v2 RouteRepository.
 const menu=await get('desktopRoutes:listAccessible?tree=true&sort=sort&layout='+layoutUid);
 const page=findRoute(menu.data,registryPage);
 const old=page&&findRoute(page.children,registryTab),next=page&&findRoute(page.children,tabs[kind]);
 if(page&&old&&next)return {journalVisible:!!findRoute(page.children,tabs.journal)};
 // Native list can return an incomplete tree. Require three independent positive
 // getAccessible decisions, by the same caller and selected role, and exact ancestry.
 // A missing child, denied route, incorrect UID, or wrong parent NEVER grants access.
 const exact=async uid=>{
  try{
   const q=new URLSearchParams({filter:JSON.stringify({schemaUid:uid}),layout:layoutUid});
   const row=(await get('desktopRoutes:getAccessible?'+q)).data;
   return row&&row.schemaUid===uid?row:null;
  }catch(e){if([403,404].includes(e.status))return null;throw e;}
 };
 const [base,legacy,target]=await Promise.all([registryPage,registryTab,tabs[kind]].map(exact));
 const childOf=row=>row?.type==='tabs'&&base?.id!=null&&row.parentId!=null&&String(row.parentId)===String(base.id);
 if(!base||!['page','flowPage'].includes(base.type)||!childOf(legacy)||!childOf(target))return null;
 return {journalVisible:kind==='journal'||!!(page&&findRoute(page.children,tabs.journal))};
}
const globalRoles=new Set(['root','admin','document_clerk','company_director','chief_manager','chief_accountant','contract_editor','financial_accounting','property_agency']);
const writerRoles=new Set(['root','admin','document_clerk','company_director','contract_editor']);
const fields=['tenant_name','inn','kpp','ogrn','legal_address','director_post','director','tenant_type'];
function day(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||new Date(s+'T12:00Z').toJSON()?.slice(0,10)!==s) fail(400,'Укажите существующую дату');return s;}
function qs(resource,filter,fields,page=1,size=100){
 const q=new URLSearchParams({filter:JSON.stringify(filter),page:String(page),pageSize:String(size),sort:'id'});
 for(const field of fields)q.append('fields[]',field);
 return resource+':list?'+q;
}
// All directory/contract data is obtained with the caller's token AND active role.
// Never resolve a reference under the requests-service account.
async function access({user,role,kind,get,report=()=>{}}){
 const deny=(stage,message)=>{report(stage,403);fail(403,message);};
 if(!Object.hasOwn(tabs,kind)||!role||!user.knowledgeAudiences?.includes(role))deny('role','Обновите активную роль');
 const route=await routesAllowed(get,kind);
 if(!route)deny('routes','Вкладка недоступна для текущей роли');
 const objects=new Map();
 for(let p=1;p<=1000;p++){
  const result=await get(qs('contract_objects',{},['id','name'],p)),rows=result.data;
  if(!Array.isArray(rows)){report('objects',503);fail(503,'Справочник объектов недоступен');}
  for(const row of rows){if(id(row.id))objects.set(id(row.id),String(row.name||''));}
  if(!rows.length || (result.meta?.totalPage!=null?p>=result.meta.totalPage:rows.length<100))break;
  if(p===1000){report('objects',503);fail(503,'Слишком большой справочник объектов');}
 }
 const acl=(await get('roles:check')).data||{};
 const permitted=(resource,action)=>{const verb=acl.actionAlias?.[action]||action;return acl.allowAll===true||Object.hasOwn(acl.actions||{},resource+':'+verb)||(!acl.resources?.includes(resource)&&acl.strategy?.actions?.includes(verb));};
 if(!Object.values(stages).some(c=>permitted(c,'view')||permitted(c,'list')))deny('registry-data','Нет доступа к данным реестра');
 // Native NocoBase RoleResourceActionModel writes scope as an action's own/filter.
 // Built-in scope "all" serializes to {}, whereas NULL scope omits filter.
 // Interpret only those exact unscoped cases; never widen a nonempty or unknown scope.
 const unrestricted=resource=>{
  if(acl.allowAll===true)return true;
  const key=resource+':'+(acl.actionAlias?.view||'view'),actions=acl.actions||{};
  if(Object.hasOwn(actions,key)){
   const rule=actions[key];if(!rule||typeof rule!=='object'||Array.isArray(rule)||rule.own===true)return false;
   if(!Object.hasOwn(rule,'filter'))return true;
   const f=rule.filter;return !!f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).length===0;
  }
  return !acl.resources?.includes(resource)&&!!acl.strategy?.actions?.includes('view');
 };
 const global=globalRoles.has(role)&&['contract_objects',...Object.values(stages)].every(unrestricted);
 const write=writerRoles.has(role)&&!user.readOnly&&!user.crmReadOnly&&['draft_contracts','forming_contracts'].some(c=>permitted(c,'create')||permitted(c,'update'));
 // Own companies are loaded under the same native user/role, not the service account.
 // The object boundary is unchanged; issuer is a classification dimension, not a grant.
 const entities=new Map();let entitiesReady=false;
 if(kind==='outgoing'&&(permitted('crm_legal_entities','view')||permitted('crm_legal_entities','list'))){
  try{
   for(let p=1;p<=1000;p++){
    const result=await get(qs('crm_legal_entities',{},['id','name'],p)),rows=result.data;
    if(!Array.isArray(rows))throw Error('invalid directory');
    for(const row of rows)if(id(row.id)&&typeof row.name==='string'&&row.name.trim())entities.set(id(row.id),row.name);
    if(!rows.length||(result.meta?.totalPage!=null?p>=result.meta.totalPage:rows.length<100)){entitiesReady=true;break;}
   }
  }catch{report('native-legal-entities',503);}
  if(!entitiesReady)entities.clear();
 }
 return {userId:user.id,journalVisible:route.journalVisible,objects,entities,entitiesReady,global,write,remove:write&&permitted('forming_contracts','destroy'),get,
  can:oid=>oid===null?global:objects.has(oid)};
}
function normParty(v){const dest={}; for(const key of fields)dest[key]=inp(v?.[key],key==='legal_address'?1024:300,key==='tenant_name');
 if(dest.inn&&!/^(?:\d{10}|\d{12})$/.test(dest.inn))fail(400,'ИНН должен состоять из 10 или 12 цифр');return dest;
}
function createStore(path){
 const db=new DatabaseSync(path);
 db.exec(`PRAGMA busy_timeout=5000;PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS paperwork(
 id INTEGER PRIMARY KEY,kind TEXT NOT NULL CHECK(kind IN ('journal','outgoing')),object_id INTEGER,
 day TEXT NOT NULL,number TEXT NOT NULL,number_key TEXT NOT NULL,party TEXT NOT NULL,summary TEXT NOT NULL,
 contract_stage TEXT,contract_id INTEGER,scan_name TEXT,scan BLOB,version INTEGER NOT NULL DEFAULT 1,
 created_by INTEGER NOT NULL,updated_by INTEGER NOT NULL,
 CHECK(kind!='journal' OR object_id IS NOT NULL),
 CHECK(kind!='outgoing' OR (scan_name IS NOT NULL AND scan IS NOT NULL AND length(scan)>0)));
 -- Keep the legacy constraint in place; migration is additive, not a row rewrite.
 CREATE UNIQUE INDEX IF NOT EXISTS journal_reserved ON paperwork(object_id,number_key) WHERE kind='journal';
 CREATE INDEX IF NOT EXISTS paperwork_group ON paperwork(kind,object_id,day,id);`);
 // Upgrade an existing volume without rewriting or inferring any historic issuer.
 db.exec('BEGIN IMMEDIATE');
 try{
  if(!db.prepare('PRAGMA table_info(paperwork)').all().some(col=>col.name==='sender_entity_id'))
   db.exec('ALTER TABLE paperwork ADD COLUMN sender_entity_id INTEGER');
  db.exec("CREATE INDEX IF NOT EXISTS paperwork_sender ON paperwork(kind,sender_entity_id,day,id);COMMIT");
 }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 const base='id,kind,object_id,sender_entity_id,day,number,party,summary,contract_stage,contract_id,scan_name,version';
 const expand=row=>({...row,party:JSON.parse(row.party)});
 function get(id0,kind,a){const row=db.prepare('SELECT '+base+' FROM paperwork WHERE id=? AND kind=?').get(id0,kind);if(!row||!a.can(row.object_id))fail(404,'Запись не найдена');return expand(row);}
 function browse(kind,a,params){
  const oid=params.get('object'),search=(params.get('q')||'').trim().slice(0,200),page=Math.max(1,Math.min(100000,Number(params.get('page'))||1)),size=[10,20,50,100].includes(+params.get('size'))?+params.get('size'):20;
  const objectKeys=[...a.objects.keys()],s=['kind=?','(object_id IN (SELECT value FROM json_each(?)) OR (object_id IS NULL AND ?))'],v=[kind,JSON.stringify(objectKeys),+a.global];
  if(oid){if(oid==='none')s.push('object_id IS NULL');else{s.push('object_id=?');v.push(id(oid));}}
  const sender=params.get('sender'),entities=a.entities||new Map();
  if(kind==='outgoing'&&sender){
   if(sender==='none')s.push('sender_entity_id IS NULL');
   else {const key=id(sender);if(!key||!entities.has(key))fail(403,'Юрлицо недоступно');s.push('sender_entity_id=?');v.push(key);}
  }
  if(search){s.push("instr(search_text(number || ' ' || party || ' ' || summary), ?) > 0");v.push(identity(search));}
  const keys={object:"COALESCE((SELECT value FROM json_each(?) WHERE key=CAST(object_id AS TEXT)), '') COLLATE NOCASE",sender:"COALESCE((SELECT value FROM json_each(?) WHERE key=CAST(sender_entity_id AS TEXT)), '') COLLATE NOCASE",day:'day',number:'number_key',party:"json_extract(party,'$.tenant_name') COLLATE NOCASE",inn:"json_extract(party,'$.inn')",summary:'summary'};
  const key=Object.hasOwn(keys,params.get('sort'))?params.get('sort'):'object',dir=params.get('dir')==='desc'?'DESC':'ASC',where=s.join(' AND ');
  const total=db.prepare('SELECT count(*) AS n FROM paperwork WHERE '+where).get(...v).n;
  const rows=db.prepare('SELECT '+base+' FROM paperwork WHERE '+where+' ORDER BY '+keys[key]+' '+dir+',day DESC,id DESC LIMIT ? OFFSET ?').all(...v,...(key==='object'?[JSON.stringify(Object.fromEntries(a.objects))]:key==='sender'?[JSON.stringify(Object.fromEntries(entities))]:[]),size,(page-1)*size).map(expand);
  return {rows,total,page,size};
 }
 db.function('search_text',{deterministic:true},s=>identity(String(s)));
 db.function('journal_number_key',{deterministic:true},journalNumberKey);
 function save(kind,a,input,userId,prior){
  if(!a.write)fail(403,'Доступ только для просмотра');
  const oid=input.object_id==null||input.object_id===''?null:id(input.object_id);
  if(!a.can(oid)||(!oid&&kind==='journal'))fail(403,'Выберите доступный объект');
  const date=day(input.day),number=inp(input.number,100,true),party=normParty(input.party),summary=inp(input.summary,2000,kind==='outgoing');
  if(kind==='journal'&&!party.inn)fail(400,'Укажите ИНН контрагента');
  let file=null;if(input.scan)file=attachment(input.scan,0);
  if(kind==='outgoing'&&!prior&&!file)fail(400,'Приложите скан письма');
  if(kind==='journal'&&file)fail(400,'Скан относится только к исходящему письму');
  let sender=null;
  if(kind==='outgoing'){
   // An older UI or an editor who cannot view the issuer keeps the existing value.
   if(!Object.hasOwn(input,'sender_entity_id'))sender=prior?.sender_entity_id??null;
   else if(input.sender_entity_id!=null&&input.sender_entity_id!==''){
    if(typeof input.sender_entity_id!=='number'&&!(typeof input.sender_entity_id==='string'&&/^[1-9]\d*$/.test(input.sender_entity_id)))fail(400,'Проверьте юрлицо-отправитель');
    sender=id(input.sender_entity_id);
    if(!sender||!a.entities?.has(sender))fail(403,'Выберите доступное юрлицо-отправитель');
   }
  }else if(input.sender_entity_id!=null)fail(400,'Юрлицо-отправитель относится только к письму');
  const numberKey=kind==='journal'?journalNumberKey(number):identity(number);
  let storageKey=numberKey;
  function write(){
   const vals=[oid,sender,date,number,storageKey,JSON.stringify(party),summary,input.contract?.stage??null,input.contract?.id??null,file?.name??null,file?.bytes??null,userId];
   if(prior){
    const changed=db.prepare('UPDATE paperwork SET object_id=?,sender_entity_id=?,day=?,number=?,number_key=?,party=?,summary=?,contract_stage=?,contract_id=?,scan_name=COALESCE(?,scan_name),scan=COALESCE(?,scan),updated_by=?,version=version+1 WHERE id=? AND version=?').run(...vals,prior.id,input.version);
    if(!changed.changes)fail(409,'Запись изменилась. Обновите таблицу');return prior.id;
   }
   return Number(db.prepare('INSERT INTO paperwork(object_id,sender_entity_id,day,number,number_key,party,summary,contract_stage,contract_id,scan_name,scan,updated_by,created_by,kind) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...vals,userId,kind).lastInsertRowid);
  }
  if(kind!=='journal')return write();
  // Serialize the global check and write across SQLite connections/processes. Compare the
  // original number, not the older stored key, to include rows written before this rule.
  db.exec('BEGIN IMMEDIATE');
  try{
   const current=prior?get(prior.id,kind,a):null;
   if(current&&current.version!==input.version)fail(409,'Запись изменилась. Обновите таблицу');
   if(!current||journalNumberKey(current.number)!==numberKey){
    const occupied=db.prepare("SELECT 1 FROM paperwork WHERE kind='journal' AND id!=? AND journal_number_key(number)=? LIMIT 1").get(current?.id??0,numberKey);
    if(occupied)fail(409,'Номер договора уже занят');
   }
   // Preserve the historical raw storage key when the actual normalized number is unchanged.
   // That permits editing canonically equivalent legacy rows without colliding with the old index.
   if(current && journalNumberKey(current.number)===numberKey)
    storageKey=db.prepare("SELECT number_key FROM paperwork WHERE id=? AND kind='journal'").get(current.id).number_key;
   const result=write();
   db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');if(String(e.message).includes('UNIQUE constraint'))fail(409,'Номер договора уже занят');throw e;}
 }
 function file(key,a){const row=get(key,'outgoing',a);return {name:row.scan_name,bytes:Buffer.from(db.prepare('SELECT scan FROM paperwork WHERE id=?').get(key).scan)};}
 function del(key,kind,a,version){if(!a.remove)fail(403,'Доступ только для просмотра');get(key,kind,a);if(!db.prepare('DELETE FROM paperwork WHERE id=? AND version=?').run(key,version).changes)fail(409,'Запись изменилась. Обновите таблицу');}
 function parties(a,term,oid){
  if(term.trim().length<2)return [];
  return db.prepare(`SELECT DISTINCT json_extract(party,'$.tenant_name') AS tenant_name,json_extract(party,'$.inn') AS inn
   FROM paperwork WHERE (kind='outgoing' OR (kind='journal' AND ?))
   AND (object_id IN (SELECT value FROM json_each(?)) OR (object_id IS NULL AND ?))
   AND (?=0 OR object_id=?) AND (instr(search_text(json_extract(party,'$.tenant_name')),?)>0 OR json_extract(party,'$.inn') LIKE ?)
   ORDER BY tenant_name LIMIT 40`).all(+!!a.journalVisible,JSON.stringify([...a.objects.keys()]),+a.global,oid,oid,identity(term),/^\d+$/.test(term)?term+'%':'!no-inn!');
 }
 return {get,browse,save,file,del,parties,close:()=>db.close()};
}
const route=(stage,key)=>'/admin/b5znz7yxpy3?open='+stage+':'+key;
async function available(a,resource,filter,cols,page=1,size=100){
 try{return await a.get(qs(resource,filter,cols,page,size));}catch(e){if(e.status===403)return {data:[],meta:{totalPage:0}};throw e;}
}
async function links(a,rows){
 const journals=rows.filter(x=>x.kind==='journal'),bucket=new Map();
 if(!journals.length)return;
 const filter={$and:[{object_id:{$in:[...new Set(journals.map(r=>r.object_id))]}},{contract_number:{$in:[...new Set(journals.map(r=>r.number))]}}]};
 for(const [stage,resource] of Object.entries(stages))for(let page=1;page<=100;page++){
  const {data,meta}=await available(a,resource,filter,['id','contract_number','object_id'],page);
  for(const row of data){if(!id(row.id)||!row.contract_number||!a.can(id(row.object_id)))continue;const k=JSON.stringify([id(row.object_id),row.contract_number.trim()]);bucket.set(k,bucket.has(k)?null:route(stage,row.id));}
  if(!data.length||(meta?.totalPage!=null?page>=meta.totalPage:data.length<100))break;
  if(page===100)return; // Cannot prove uniqueness.
 }
 for(const r of journals)r.href=bucket.get(JSON.stringify([r.object_id,r.number]))||null;
}
const partyFilter=p=>p.inn?{inn:p.inn}:{tenant_name:p.tenant_name};
async function choices(a,party,oid){
 const output=[];
 for(const [stage,resource] of Object.entries(stages))for(let page=1;page<=100;page++){
  const filter={...partyFilter(party),...(oid?{object_id:oid}:{})}, {data,meta}=await available(a,resource,filter,['id','contract_number','object_id','tenant_name','inn'],page);
  for(const row of data)if(a.can(id(row.object_id))&&row.contract_number)output.push({id:id(row.id),stage,number:row.contract_number,object_id:id(row.object_id),href:route(stage,id(row.id))});
  if(!data.length||(meta?.totalPage!=null?page>=meta.totalPage:data.length<100))break;
  if(page===100)fail(503,'Уточните объект для подбора договора');
 }return output;
}
async function searchParty(a,term,oid){
 if(term.length<2)return [];
 const out=new Map();for(const resource of Object.values(stages)){
  const filter={$or:[{tenant_name:{$includes:term}},{inn:{$startsWith:term}}],...(oid?{object_id:oid}:{})};
  const {data}=await available(a,resource,filter,['object_id','tenant_name','inn'],1,40);
  for(const r of data)if(r.tenant_name&&a.can(id(r.object_id)))out.set(r.inn||r.tenant_name,{tenant_name:r.tenant_name,inn:r.inn||''});
 }return [...out.values()].slice(0,40);
}
module.exports={access,createStore,links,choices,searchParty,normParty,inp,id,stages,tabs,PaperError,fail,route};
