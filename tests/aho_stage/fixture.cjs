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
 await mk('crm_employees',{full_name:'string',first_name:'string',last_name:'string',position:'string',employment_type:'string',status:'string',phone:'string'});
 await mk('crm_hr_private',{employee_id:'integer',passport:'string',reg_address:'string'});const employees=[];
 for(const [name,status] of [['QA Person One','active'],['QA Person Two','active'],['QA Inactive','fired'],['QA Incomplete','active'],['QA No Position','active'],['QA No Address','active']]){
  const row=await api('crm_employees:create',{body:{full_name:name,position:name==='QA No Position'?'':'QA role',status,employment_type:'staff',phone:name==='QA Person One'?'+7 000 000 00 01':''}});employees.push(row.id);}
 fs.writeFileSync('/tmp/qa-poa-employees',JSON.stringify(employees),{mode:384});
 const co=await api('crm_legal_entities:create',{body:{name:'ООО Демо',inn:'0000000000',ogrn:'0000000000000',director:'Учебный Подписант'}});
 await api('roles:create',{body:{name:'aho',title:'QA office',strategy:{actions:[]},default:false,allowConfigure:false}});
 await api('users:create',{body:{username:'qa_aho',email:'qa-poa-aho@example.org',password:pass,nickname:'QA AHO',roles:['aho']}});
 await api('users:create',{body:{username:'qa_aho_other',email:'qa-poa-other@example.org',password:pass,nickname:'QA other AHO',roles:['aho']}});
 await api('users:create',{body:{username:'qa_admin',email:'qa-poa-admin@example.org',password:pass,nickname:'QA admin',roles:['admin']}});
 fs.writeFileSync('/tmp/aho_qa_co',String(co.id));console.log('PASS: role AHO / representative issuer / empty registry created on synthetic CRM');return;}
 const aho=await login('qa-poa-aho@example.org',pass),other=await login('qa-poa-other@example.org',pass),uid=Number(fs.readFileSync('/tmp/aho_qa_co','utf8'));
 const opts=await api('crmAhoPoa:options',{token:aho,role:'aho'});assert.equal(opts.canApprove,false);
 const forms=opts.templates;
 const t=forms.find(f=>f.direct&&f.title==='Учебная форма'), incomplete=forms.find(f=>f.direct&&f.title==='Учебный неполный макет');
 assert.ok(t,'direct issuer-bound form in server catalog');assert.ok(incomplete,'incomplete direct form in server catalog');
 assert.equal(Number(t.entityId),uid);assert.equal(t.passport,true);assert.ok(t.key&&t.version);
 const ids=JSON.parse(fs.readFileSync('/tmp/qa-poa-employees')),marker=fs.readFileSync('/tmp/poa-private-canary','utf8').trim();
 const issue={requestId:crypto.randomUUID(),entityId:uid,templateKey:t.key,templateVersion:t.version,employeeId:ids[0],kind:'staff',name:'QA Person One',position:'QA role',issued:'2026-01-01T10:00',start:'2026-01-01T10:00',end:'2026-01-02T10:00'};
 const post=(body,token=aho,role='aho')=>request('crmAhoPoa:issue',{token,role,body});
 const send=body=>api('crmAhoPoa:issue',{token:aho,role:'aho',body});
 const list=()=>api('crm_aho_poa:list?paginate=false');
 const download=(id,token=aho,role='aho')=>fetch(base+'crmAhoPoa:word?filterByTk='+encodeURIComponent(id),{headers:{authorization:'Bearer '+token,'X-Role':role},redirect:'error'});
 const jszip=require(require.resolve('jszip',{paths:[require('path').dirname(require.resolve('@kn-crm/plugin-aho-poa/package.json',{paths:[process.cwd()]}))]}));
 const readWord=async id=>{const bin=await download(id);assert.equal(bin.status,200);assert.ok(bin.headers.get('content-type').includes('wordprocessingml'));assert.ok(bin.headers.get('content-disposition').includes('attachment'));const bytes=Buffer.from(await bin.arrayBuffer());assert.equal(bytes.subarray(0,2).toString(),'PK');
  const xml=await (await jszip.loadAsync(bytes)).file('word/document.xml').async('string');return {bytes,xml};};
 const address='QA-REG-ADDRESS-SELECTED',otherAddress='QA-REG-ADDRESS-OTHER',canaries=[marker,'QA-DIFFERENT-NOT-SELECTED','QA-POSITION-CANARY','QA-NO-ADDRESS-PASS-CANARY',address,otherAddress,'QA-REG-ADDRESS-NO-POSITION'];
 const noPrivate=v=>{const json=JSON.stringify(v);for(const m of canaries)assert.ok(!json.includes(m));assert.ok(!json.includes('base64'));};
 const noCanary=xml=>{for(const m of canaries)assert.ok(!xml.includes(m));};
 if(mode==='privacy'){
  const malicious='POA-QA-SYNTHETIC-'+crypto.randomUUID();
  const valid=await send({...issue,employeeId:ids[1],name:'QA Person Two'}),{bytes,xml}=await readWord(valid.id);assert.ok(xml.includes(otherAddress));assert.ok(xml.includes('QA-DIFFERENT-NOT-SELECTED'));assert.ok(!xml.includes(address));assert.ok(!xml.includes(marker));
  const v={...issue,title:malicious,scope:malicious,signer:malicious,passport:malicious,reg_address:malicious,regaddress:malicious};
  assert.ok([401,403].includes((await request('crmAhoPoa:issue',{body:v})).status));assert.equal((await request('crmAhoPoa:approve',{token:aho,role:'aho',body:v})).status,403);
  const invalid=await post(v);assert.ok(invalid.status>=400);assert.ok(!JSON.stringify(invalid).includes(malicious));
  const bad=await fetch(base+'crmAhoPoa:issue',{method:'POST',headers:{'Content-Type':'application/json',authorization:'Bearer '+aho,'X-Role':'aho'},body:'{'+malicious+':bad'});
  assert.equal(bad.status,400);assert.ok(!(await bad.text()).includes(malicious));
  await api('crm_aho_poa:list?pageSize=1');fs.writeFileSync('/tmp/poa-synthetic-markers',JSON.stringify([malicious,bytes.toString('base64').slice(4000,4240)]),{mode:0o600});
  console.log('PASS: control, valid, denied, malformed routes; inspect synthetic markers across logs');return;
 }
 if(mode!=='test')throw Error('usage seed|test|privacy');
 noPrivate(opts);
 const admin=await login('qa-poa-admin@example.org',pass);
 for(const [token,role] of [[aho,'aho'],[admin,'admin']]){
  const payload=await api('crmAhoPoa:roster',{token,role}),roster=Array.isArray(payload)?payload:payload?.rows;assert.ok(Array.isArray(roster),'NocoBase roster response must contain rows');assert.equal(roster.length,5);noPrivate(roster);
  for(const person of roster){assert.deepEqual(Object.keys(person).sort(),['employment_type','full_name','id','position']);}
  const phone=await api('crmAhoPoa:roster?filterByTk='+ids[0],{token,role});assert.equal(String(phone.id),String(ids[0]));assert.equal(phone.phone,'+7 000 000 00 01');noPrivate(phone);
  assert.equal((await request('crmAhoPoa:roster?filterByTk='+ids[2],{token,role})).status,404);
 }
 assert.equal((await request('crmAhoPoa:roster',{token:root,role:'root'})).status,403);
 assert.ok([401,403].includes((await request('crmAhoPoa:roster')).status));
 assert.ok([401,403].includes((await request('crmAhoPoa:options')).status));
 for(const action of ['crm_hr_private:list','crm_hr_private:get?filterByTk=8801','crm_hr_private:count']){const denied=await request(action,{token:aho,role:'aho'});assert.ok(denied.status>=400);noPrivate(denied);}
 assert.equal((await list()).length,0);
 for(const [change,status] of [[{templateVersion:'bad'},409],[{entityId:uid+2},409],[{employeeId:ids[1]},409],[{employeeId:ids[2],name:'QA Inactive'},409],[{scope:'not accepted'},422],[{signer:'not accepted'},422],[{passport:'not accepted'},422],[{reg_address:'not accepted'},422],[{regaddress:'not accepted'},422]])assert.equal((await post({...issue,...change})).status,status);
 assert.equal((await post(issue,root,'root')).status,403);
 const prev=await api('crmAhoPoa:preview',{token:aho,role:'aho',body:issue});noPrivate(prev);
 assert.equal((await list()).length,0);
 // No draft or approval exists. One operator action creates the final, unsigned Word.
 const results=await Promise.all([send(issue),send(issue)]);assert.equal(results[0].id,results[1].id);
 const id=results[0].id;assert.equal((await post({...issue,end:'2026-01-03T10:00'})).status,409);noPrivate(results);noPrivate(await api('crmAhoPoa:document?filterByTk='+id,{token:aho,role:'aho'}));
 assert.equal((await request('crmAhoPoa:download?filterByTk='+id,{token:aho,role:'aho'})).status,409);
 assert.equal((await download(id,root,'root')).status,404);assert.equal((await download(id,other,'aho')).status,404);
 assert.ok((await download(id+',1')).status>=400);assert.ok((await download('')).status>=400);
 const {xml}=await readWord(id);assert.ok(xml.includes(marker));assert.ok(xml.includes(address));for(const m of canaries.filter(m=>m!==marker&&m!==address))assert.ok(!xml.includes(m));assert.ok(xml.includes('Учебный Подписант'));assert.ok(xml.includes('Демонстрационное полномочие исключительно для испытания.'));
 let rows=await list();assert.equal(rows.length,1);assert.equal(rows[0].status,'awaiting_signature');assert.ok(rows[0].poa_ends_at);noPrivate(rows);
 // A missing catalog clause must never trigger the passport lookup/embedding even with a passport slot.
 const drafts=[
  {...issue,requestId:crypto.randomUUID(),templateKey:incomplete.key,templateVersion:incomplete.version},
  {...issue,requestId:crypto.randomUUID(),employeeId:ids[3],name:'QA Incomplete'},
  {...issue,requestId:crypto.randomUUID(),employeeId:ids[4],name:'QA No Position',position:''},
  {...issue,requestId:crypto.randomUUID(),employeeId:ids[5],name:'QA No Address'}
 ];
 for(const draft of drafts){
  const out=await send(draft);noPrivate(out);
  const {xml}=await readWord(out.id);noCanary(xml);assert.match(xml,/ЧЕРНОВИК|НЕПОЛН|НЕ ЗАПОЛН|НЕ ДЛЯ ПРЕДЪЯВЛЕНИЯ/i);
  const row=(await list()).find(r=>String(r.id)===String(out.id));assert.equal(row?.status,'draft_incomplete');
 }
 rows=await list();assert.equal(rows.length,5);noPrivate(rows);
 await api('crmAhoPoa:revoke',{token:aho,role:'aho',body:{id}});assert.equal((await download(id)).status,409);
 assert.equal((await list()).find(r=>String(r.id)===String(id)).status,'revoked');
 // A fresh time-valid fixture verifies the actual installed NocoBase route and list metadata.
 const now=Date.now(),date=x=>new Date(x+10800000).toISOString().slice(0,16),day=86400000;
 const fresh=await send({...issue,requestId:crypto.randomUUID(),issued:date(now-day),start:date(now-day),end:date(now+day)});
 const original=await readWord(fresh.id),signBody={id:fresh.id,confirmed:true},sign=(token,role,body=signBody)=>request('crmAhoPoa:sign',{token,role,body});
 assert.equal((await sign(aho,'aho',{id:fresh.id})).status,422);
 assert.equal((await sign(other,'aho')).status,404);
 assert.equal((await sign(root,'root')).status,403);
 assert.ok([401,403].includes((await sign(undefined,undefined)).status));
 const signed=await api('crmAhoPoa:sign',{token:aho,role:'aho',body:signBody});assert.equal(signed.status,'active');assert.ok(signed.signedAt);noPrivate(signed);
 assert.deepEqual(await api('crmAhoPoa:sign',{token:aho,role:'aho',body:signBody}),signed);
 const signedRow=(await list()).find(r=>String(r.id)===String(fresh.id));assert.equal(signedRow.status,'active');assert.ok(signedRow.poa_signed_at);noPrivate(signedRow);
 assert.ok(original.bytes.equals((await readWord(fresh.id)).bytes));
 console.log('PASS real 2.2.7: direct immutable issuer form, roles/roster, Word-only selected passport and registration address, transparent incomplete draft, idempotency, registry states, owner and revocation');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
