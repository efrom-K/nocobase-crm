/**
 * Staged native NocoBase 2.2.7 ACL change. No memberships or defaults.
 * Default is preview. --apply requires the exact preview digest. Target
 * must be loopback, e.g. an isolated Docker app or an approved admin tunnel.
 * Never remove an association through this workflow: it might own its FK.
 */
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const policyUrl = new URL('./role-fixtures/object-manager-workspace-policy.json', import.meta.url);
const ROLE = 'object_manager';
const relationType = 'belongsTo';
const q = (value) => encodeURIComponent(JSON.stringify(value));
function requireTrue(ok, detail) {if(!ok) throw Error(detail);}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function ordered(value){
  if (Array.isArray(value)) return value.map(ordered);
  if (!value || typeof value!=='object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,ordered(value[key])]));
}
function sameScope(actual,expected){
  const decoded=typeof actual==='string'?JSON.parse(actual):actual;
  return same(ordered(decoded),ordered(expected));
}

export async function makePlan(api, policy) {
  requireTrue(policy.role===ROLE, 'wrong scoped policy role');
  const existing = await api('roles/' + ROLE + '/resources:list?paginate=false&appends=actions');
  requireTrue(Array.isArray(existing), 'missing role resources');
  const assigned = await api('roles/' + ROLE + '/users:list?paginate=false&fields=id');
  requireTrue(Array.isArray(assigned) && assigned.length===0, 'stage before role membership changes');
  const reads = Object.entries(policy.views).map(([name,value]) => ({name,...value}));
  requireTrue(reads.every(r=>!existing.some(x=>x.name===r.name)), 'existing manager workspace grant; manual review required');
  const relations = [];
  for(const [key,value] of Object.entries(policy.candidateRelations)) {
    const [collection,name] = key.split('.');
    requireTrue(Boolean(collection && name),'invalid relationship');
    const fields = await api('collections/'+collection+'/fields:list?paginate=false');
    requireTrue(Array.isArray(fields), 'collection has no metadata: '+collection);
    requireTrue(fields.some(f=>f.name===value.foreignKey),'missing existing foreign key: '+key);
    const previous = fields.find(f=>f.name===name);
    if(previous){
      const o={...(previous.options || {}),...previous};
      requireTrue(previous.type===relationType && ['target','foreignKey','targetKey','constraints'].every(k=>o[k]===value[k]),
        'existing relationship differs: '+key);
    }
    relations.push({collection,name,already:Boolean(previous),options:value});
  }
  for(const r of reads){
    const target = await api('collections/'+r.name+'/fields:list?paginate=false');
    requireTrue(Array.isArray(target),'source fields missing');
    const allowable = new Set([...target.map(f=>f.name),'id','createdAt','updatedAt']);
    requireTrue(r.fields.every(f=>allowable.has(f)),'view references unavailable fields for '+r.name);
    const label='CRM Manager Workspace · '+r.name;
    const duplicate = await api('dataSourcesRolesResourcesScopes:list?paginate=false&filter='+q({dataSourceKey:'main',resourceName:r.name,name:label}));
    requireTrue(Array.isArray(duplicate) && duplicate.length<=1, 'ambiguous workspace scope; manual review required');
    if(duplicate.length) requireTrue(sameScope(duplicate[0].scope,r.scope),'existing workspace filter differs');
    r.scopeId=duplicate[0]?.id ?? null;
    r.label=label;
  }
  const plan={role:ROLE,relations,reads};
  return {plan,sha:createHash('sha256').update(JSON.stringify(plan)).digest('hex')};
}

export async function applyPlan(api, expected) {
  const policy=JSON.parse(await readFile(policyUrl,'utf8'));
  const {plan,sha}=await makePlan(api,policy);
  requireTrue(expected===sha,'preview digest mismatch; no write');
  const created={role:ROLE,scopes:[],resources:[]};
  try {
    for(const relation of plan.relations) {
      if(relation.already) continue;
      await api('collections/'+relation.collection+'/fields:create',{
        name:relation.name,type:relationType,interface:'m2o',...relation.options,
      });
    }
    for(const spec of plan.reads){
      const s=spec.scopeId==null ? await api('dataSourcesRolesResourcesScopes:create',{
        dataSourceKey:'main',resourceName:spec.name,name:spec.label,scope:spec.scope,
      }) : {id:spec.scopeId};
      requireTrue(Number(s?.id)>0,'scope not created: '+spec.name);
      created.scopes.push(s.id);
      const r=await api('roles/'+ROLE+'/resources:create',{
        name:spec.name,usingActionsConfig:true,actions:[{name:'view',fields:spec.fields,scopeId:s.id}],
      });
      requireTrue(Number(r?.id)>0,'grant not created: '+spec.name);
      created.resources.push(r.id);
    }
    const readback=await api('roles/'+ROLE+'/resources:list?paginate=false&appends=actions');
    for(const [i,spec] of plan.reads.entries()) {
      const row=readback.find(r=>r.name===spec.name);
      const action=row?.actions?.[0];
      requireTrue(row?.actions?.length===1 && action.name==='view'
        && String(action.scopeId)===String(created.scopes[i]) &&
        same([...action.fields].sort(),[...spec.fields].sort()),'grant verification failed: '+spec.name);
    }
  } catch(error) {
    // Restore prior permissions. Keep inert scope definitions and relation
    // metadata: removing those is unnecessary and can be unsupported.
    for(const id of created.resources.reverse()) await api('roles/'+ROLE+'/resources:destroy?filterByTk='+encodeURIComponent(id),{});
    throw error;
  }
  return created;
}

export async function rollbackPlan(api, manifest) {
  const policy=JSON.parse(await readFile(policyUrl,'utf8'));
  const specs=Object.entries(policy.views);
  requireTrue(manifest?.role===ROLE && Array.isArray(manifest.resources) && Array.isArray(manifest.scopes)
    && manifest.resources.length===specs.length && manifest.scopes.length===specs.length,
    'bad rollback manifest');
  const assigned=await api('roles/'+ROLE+'/users:list?paginate=false&fields=id');
  requireTrue(Array.isArray(assigned) && assigned.length===0,'restore membership snapshot before ACL rollback');
  const current=await api('roles/'+ROLE+'/resources:list?paginate=false&appends=actions');
  for(const [i,[name,spec]] of specs.entries()) {
    const row=current.find(x=>x.name===name);
    const action=row?.actions?.[0];
    requireTrue(row?.actions?.length===1 && String(row.id)===String(manifest.resources[i])
      && action.name==='view' && String(action.scopeId)===String(manifest.scopes[i]) &&
      same([...action.fields].sort(),[...spec.fields].sort()),'rollback refused: current grant differs for '+name);
    const scopes=await api('dataSourcesRolesResourcesScopes:list?paginate=false&filter='+q({
      dataSourceKey:'main',resourceName:name,name:'CRM Manager Workspace · '+name,
    }));
    requireTrue(scopes.length===1 && String(scopes[0].id)===String(manifest.scopes[i]) && sameScope(scopes[0].scope,spec.scope),
      'rollback refused: current scope differs for '+name);
  }
  for(const id of [...manifest.resources].reverse()) await api('roles/'+ROLE+'/resources:destroy?filterByTk='+encodeURIComponent(id),{});
  const after=await api('roles/'+ROLE+'/resources:list?paginate=false');
  requireTrue(!specs.some(([name])=>after.some(row=>row.name===name)), 'staged grants still present');
}

async function main(){
  const url = new URL(process.env.CRM_ACL_LOOPBACK_API || 'http://127.0.0.1/api/');
  requireTrue(url.hostname==='127.0.0.1' && url.protocol==='http:' && url.pathname==='/api/'
    && !url.search && !url.hash && !url.username && !url.password,'expected isolated loopback API');
  const token=process.env.CRM_ACL_ADMIN_TOKEN;
  requireTrue(token,'authorized admin token must be provided outside the repo');
  const api=async (route,body)=>{
    const dest=new URL('./'+route,url);
    requireTrue(dest.origin===url.origin && dest.pathname.startsWith('/api/'),'refusing non-fixture destination');
    const resp=await fetch(dest,{method:body===undefined?'GET':'POST',redirect:'error',
      headers:{'X-Authenticator':'basic','Authorization':'Bearer '+token,'Content-Type':'application/json'},
      body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    requireTrue(resp.ok,'ACL metadata request failed '+route.split('?')[0]+' HTTP '+resp.status);
    return (await resp.json()).data;
  };
  if(process.argv.length===2){
    const policy=JSON.parse(await readFile(policyUrl,'utf8'));
    const {plan,sha}=await makePlan(api,policy);
    console.log(JSON.stringify({mode:'metadata preview',role:ROLE,resources:plan.reads.map(r=>r.name),relations:plan.relations.map(r=>r.collection+'.'+r.name),sha}));
    return;
  }
  if(process.argv.length===4 && process.argv[2]==='--rollback'){
    const manifest=JSON.parse(await readFile(process.argv[3],'utf8'));
    await rollbackPlan(api,manifest.rollback || manifest);
    console.log(JSON.stringify({mode:'ACL metadata rolled back',role:ROLE}));
    return;
  }
  requireTrue(process.argv.length===4 && process.argv[2]==='--apply','use preview, --apply <preview-sha>, or --rollback <saved-manifest>');
  const created=await applyPlan(api,process.argv[3]);
  console.log(JSON.stringify({mode:'ACL metadata updated',role:ROLE,rollback:created}));
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) main().catch(error=>{
  console.error(error.message);process.exitCode=1;
});
