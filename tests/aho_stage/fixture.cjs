'use strict';
// This script can only run inside the synthetic no-ingress QA service. Never seed production.
const assert=require('node:assert/strict'), crypto=require('node:crypto'),fs=require('node:fs');
if(process.env.DB_DATABASE!=='aho_fixture'||process.env.DB_HOST!=='pg'||process.env.INIT_ROOT_EMAIL!=='qa-poa-owner@example.org')throw Error('Not the isolated AHO fixture');
const base='http://127.0.0.1/api/',mode=process.argv[2];let root;
async function request(action,opt={}){const headers={'X-Authenticator':'basic'};if(opt.token)headers.authorization='Bearer '+opt.token;if(opt.role)headers['X-Role']=opt.role;
 if(opt.body!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+action,{redirect:'error',headers,method:opt.body!==undefined?'POST':'GET',body:opt.body!==undefined?JSON.stringify(opt.body):undefined,signal:AbortSignal.timeout(10000)});return {status:r.status,...await r.json().catch(()=>({}))};}
async function api(action,opt={}){const r=await request(action,{token:root,...opt});if(r.status>=300)throw Error(action.split('?')[0]+' HTTP '+r.status+' '+JSON.stringify(r.errors?.map(x=>String(x.message).slice(0,200))));return r.data;}
async function login(account,password){return (await api('auth:signIn',{body:{account,password},token:null})).token;}
const pass=process.env.INIT_ROOT_PASSWORD;
(async()=>{for(let i=0;i<90;i++){try{root=await login('qa-poa-owner@example.org',pass);if(root)break;}catch{}await new Promise(r=>setTimeout(r,2000));}assert.ok(root,'root session');
 if(mode==='seed'){
 const mk=async(name,fields)=>api('collections:create',{body:{name,title:name,autoGenId:true,createdAt:true,updatedAt:true,fields:Object.entries(fields).map(([field,type])=>({name:field,type,interface:type==='integer'?'integer':type==='dateOnly'?'date':'input'}))}});
 await mk('crm_readonly_users',{user_id:'integer'}); // mirror the office read-only guard schema, without real accounts
 await mk('crm_aho_poa',{legal_entity_id:'integer',to_whom:'string',number:'string',purpose:'string',issued_on:'dateOnly',valid_until:'dateOnly',status:'string'});
 await mk('crm_legal_entities',{name:'string',inn:'string',kpp:'string',ogrn:'string',address:'string',director:'string'});
 await mk('crm_employees',{full_name:'string',first_name:'string',last_name:'string',position:'string',employment_type:'string',status:'string'});
 await mk('crm_hr_private',{employee_id:'integer',passport:'string'});const employees=[];
 for(const [name,status] of [['QA Person One','active'],['QA Person Two','active'],['QA Inactive','fired'],['QA Incomplete','active']]){
  const row=await api('crm_employees:create',{body:{full_name:name,position:'QA role',status,employment_type:'staff'}});employees.push(row.id);}
 fs.writeFileSync('/tmp/qa-poa-employees',JSON.stringify(employees),{mode:384});
 const co=await api('crm_legal_entities:create',{body:{name:'ООО Демо',inn:'0000000000',ogrn:'0000000000000',director:'Учебный Подписант'}});
 await api('roles:create',{body:{name:'aho',title:'QA office',strategy:{actions:[]},default:false,allowConfigure:false}});
 await api('users:create',{body:{username:'qa_aho',email:'qa-poa-aho@example.org',password:pass,nickname:'QA AHO',roles:['aho']}});
 fs.writeFileSync('/tmp/aho_qa_co',String(co.id));console.log('PASS: role AHO / representative issuer / empty registry created on synthetic CRM');return;}
 if(mode==='privacy'){
  const marker='POA-QA-SYNTHETIC-'+crypto.randomUUID(), aho=await login('qa-poa-aho@example.org',pass), entityId=Number(fs.readFileSync('/tmp/aho_qa_co','utf8'));
  const v={entityId,layoutKey:'fixture-only',title:marker,scope:marker,passport:marker};
  const doc=await api('crmAhoPoa:draft',{body:v,token:aho,role:'aho'});assert.ok(doc.base64.length>5000);
  assert.ok([401,403].includes((await request('crmAhoPoa:draft',{body:v})).status));
  assert.equal((await request('crmAhoPoa:approve',{token:aho,role:'aho',body:v})).status,403);
  const invalid=await request('crmAhoPoa:issue',{token:aho,role:'aho',body:v});assert.ok(invalid.status>=400);
  const bad=await fetch(base+'crmAhoPoa:issue',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+aho,'X-Role':'aho'},body:'{'+marker+':bad'});
  assert.equal(bad.status,400);assert.ok(!(await bad.text()).includes(marker));
  await api('crm_aho_poa:list?pageSize=1');
  fs.writeFileSync('/tmp/poa-synthetic-markers',JSON.stringify([marker,doc.base64.slice(4000,4240)]),{mode:0o600});
  console.log('PASS: control, valid, denied, malformed routes; inspect synthetic markers across logs');return;
 }
 if(mode!=='test')throw Error('usage seed|test|privacy');
 const aho=await login('qa-poa-aho@example.org',pass),uid=Number(fs.readFileSync('/tmp/aho_qa_co','utf8')),v={entityId:uid,layoutKey:'fixture-only',title:'Демо бланк',place:'Тестовый город',signer:'Синтетический подписант',basis:'Проверяемая тестовая формулировка основания',scope:'Демонстрационное полномочие для проверки формы',redelegation:'Синтетическое условие теста',approvalRef:'Демо № QA-1',issuerConfirmation:'ООО Демо',explicitIssuerMapping:true,confirmed:true,forApproval:true};
 const opts=await api('crmAhoPoa:options',{token:aho,role:'aho'});assert.equal(opts.canApprove,false);assert.equal(opts.templates.length,0);
 const draft=await api('crmAhoPoa:draft',{body:v,token:aho,role:'aho'});assert.equal(draft.proof,null);assert.ok(draft.title.includes('ЧЕРНОВИК'));assert.equal(Buffer.from(draft.base64,'base64').subarray(0,2).toString(),'PK');
 assert.equal((await request('crmAhoPoa:approve',{token:aho,role:'aho',body:v})).status,403);
 assert.ok([401,403].includes((await request('crmAhoPoa:options')).status));assert.equal((await api('crm_aho_poa:list?paginate=false')).length,0);
 const preview=await api('crmAhoPoa:draft',{body:v});assert.ok(preview.proof);assert.equal((await request('crmAhoPoa:approve',{token:root,body:{...v,scope:'Подменённый текст',proof:preview.proof}})).status,409);
 await api('crmAhoPoa:approve',{body:{...v,proof:preview.proof}});
 const forms=(await api('crmAhoPoa:options',{token:aho,role:'aho'})).templates;assert.equal(forms.length,1);const t=forms[0];
 const ids=JSON.parse(fs.readFileSync('/tmp/qa-poa-employees')),marker=fs.readFileSync('/tmp/poa-private-canary','utf8').trim();
 const issue={requestId:crypto.randomUUID(),entityId:uid,templateKey:t.key,templateVersion:t.version,employeeId:ids[0],kind:'staff',name:'QA Person One',position:'QA role',passport:'',issued:'2026-01-01T10:00',start:'2026-01-01T10:00',end:'2026-01-02T10:00'};
 const post=(body,token=aho,role='aho')=>request('crmAhoPoa:issue',{token,role,body});assert.ok([401,403].includes((await request('crm_hr_private:list',{token:aho,role:'aho'})).status));
 for(const [change,status] of [[{templateVersion:'bad'},409],[{entityId:uid+2},409],[{employeeId:ids[1]},409],[{employeeId:ids[2],name:'QA Inactive'},409],[{employeeId:ids[3],name:'QA Incomplete'},422],[{passport:'not accepted'},422]])assert.equal((await post({...issue,...change})).status,status);
 assert.equal((await post(issue,root,'root')).status,403);const prev=await api('crmAhoPoa:preview',{token:aho,role:'aho',body:issue});assert.ok(!JSON.stringify(prev).includes(marker));assert.ok(JSON.stringify(prev).includes('Только в зарегистрированном Word'));
 assert.equal((await api('crm_aho_poa:list?paginate=false')).length,0);
 const send=()=>api('crmAhoPoa:issue',{token:aho,role:'aho',body:issue});const results=await Promise.all([send(),send()]);assert.equal(results[0].id,results[1].id);
 const id=results[0].id,paper=await api('crmAhoPoa:document?filterByTk='+id,{token:aho,role:'aho'});assert.ok(!JSON.stringify(paper).includes(marker));assert.equal((await request('crmAhoPoa:download?filterByTk='+id,{token:aho,role:'aho'})).status,409);
 const download=(token,role)=>fetch(base+'crmAhoPoa:word?filterByTk='+id,{headers:{authorization:'Bearer '+token,'X-Role':role},redirect:'error'});assert.equal((await download(root,'root')).status,404);
 const bin=await download(aho,'aho');assert.equal(bin.status,200);assert.ok(bin.headers.get('content-type').includes('wordprocessingml'));assert.ok(bin.headers.get('content-disposition').includes('attachment'));const bytes=Buffer.from(await bin.arrayBuffer());assert.equal(bytes.subarray(0,2).toString(),'PK');
 const jszip=require(require.resolve('jszip',{paths:[require('path').dirname(require.resolve('@kn-crm/plugin-aho-poa/package.json',{paths:[process.cwd()]}))]}));const xml=await (await jszip.loadAsync(bytes)).file('word/document.xml').async('string');assert.ok(xml.includes(marker));assert.ok(!xml.includes('QA-DIFFERENT-NOT-SELECTED'));
 const list=await api('crm_aho_poa:list?paginate=false');assert.equal(list.length,1);assert.ok(list[0].poa_ends_at);assert.ok(!JSON.stringify(list[0]).includes(marker));
 await api('crmAhoPoa:revoke',{token:aho,role:'aho',body:{id}});assert.equal((await download(aho,'aho')).status,409);
 console.log('PASS real 2.2.7: role + roster, denied HR list, unapproved/wrong issuer/changed/fired/missing recipient refused, idempotent audited issue, actual Word-only canary, safe HTML/JSON, owner and revocation');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
