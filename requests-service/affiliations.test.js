'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {summarize,createAffiliated}=require('./affiliations');
const {createReview,createAffiliationReview}=require('./counterparty');
const inn='000000000184'; // synthetic, never transmitted to real upstream
const session='fixture';
const input={inn,userId:2,session,role:'lawyer'};
const local=(data,status=200)=>new Response(JSON.stringify(data),{status});
function legal(n,state) {
  const p=String(n).padStart(12,'0');
  return {value:'Not a retained company name',data:{type:'LEGAL',ogrn:p+String(n%11%10),state:{status:state}}};
}
test('per-role counts are distinct active vs unknown; a cap is not an exact total',()=>{
  assert.deepEqual(summarize([legal(1,'ACTIVE'),legal(1,'ACTIVE'),legal(2,'LIQUIDATED'),
    legal(3,undefined),legal(4,'ACTIVE'),legal(4,'BANKRUPT'),{data:{type:'INDIVIDUAL'}}]),
    {organizations:4,active:1,unknownStatus:2,incomplete:false});
  assert.equal(summarize(Array.from({length:300},(_,i)=>legal(i+1,'ACTIVE'))).incomplete,true);
  assert.equal(summarize([{data:{type:'LEGAL',ogrn:'invalid'}}]).incomplete,true);
  assert.equal(summarize(null),null);
});
test('default-off and invalid subjects do not access the provider or secrets',async()=>{
  let calls=0;
  const getToken=async()=>{calls++;return 'mock';};
  const fetchImpl=async()=>{calls++;throw Error('not expected');};
  assert.deepEqual(await createAffiliated({getToken,fetchImpl})(input),{status:'disabled'});
  assert.equal((await createAffiliated({enabled:true,getToken,fetchImpl})({...input,inn:'0000000018'})).status,'unavailable');
  assert.equal(calls,0);
});
test('two scopes, aggregate-only output, session/role scope, coalescing, quota and no retries',async()=>{
  let calls=0, stop=false, clock=Date.parse('2026-01-03T08:00:00Z');
  const getToken=async()=> 'mock';
  const fetchImpl=async(url,opts)=>{
    calls++;
    assert.equal(url,'https://suggestions.dadata.ru/suggestions/api/4_1/rs/findAffiliated/party');
    assert.equal(opts.redirect,'error');assert.equal(opts.signal instanceof AbortSignal,true);
    assert.deepEqual(opts.headers.Authorization,'Token mock');
    const {query,scope,count}=JSON.parse(opts.body);
    assert.equal(query,inn);assert.equal(count,300);
    if(scope[0]==='FOUNDERS') return local({suggestions:[legal(1,'ACTIVE'),legal(1,'ACTIVE')]});
    assert.deepEqual(scope,['MANAGERS']);
    return stop ? local({},429) : local({suggestions:[legal(1,'LIQUIDATED'),legal(2,'UNKNOWN')]});
  };
  const lookup=createAffiliated({enabled:true,getToken,fetchImpl,now:()=>clock});
  const [a,b]=await Promise.all([lookup(input),lookup(input)]);
  assert.deepEqual(a,b);assert.equal(calls,2);
  assert.deepEqual(a,{status:'ok',source:'DaData',checkedAt:'2026-01-03T08:00:00.000Z',
    founder:{status:'ok',organizations:1,active:1,unknownStatus:0,incomplete:false},
    manager:{status:'ok',organizations:2,active:0,unknownStatus:1,incomplete:false}});
  await lookup({...input,role:'accounting'});assert.equal(calls,4);
  await lookup({...input,session:'another'});assert.equal(calls,6);
  stop=true;
  const failed=await lookup({...input,userId:3});assert.equal(calls,8);assert.equal(failed.manager.status,'limited');
  assert.equal((await lookup({...input,userId:4})).status,'limited');assert.equal(calls,8);
  clock+=61000;
  await lookup({...input,userId:4});assert.equal(calls,10);
});
test('requires row/field ACL and exact persisted type and subject; rejects supplied identifiers',async()=>{
  const body={collection:'rental_contracts',id:38};
  let calls=0, status=200, record={id:38,inn,tenant_type:'ИП'};
  const fetchImpl=async(url,opts)=>{
    assert.match(url,/filterByTk=38&fields=id,inn,tenant_type$/);assert.equal(opts.headers['X-Role'],'lawyer');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    return local({data:record},status);
  };
  const lookup=async(args)=>{calls++;assert.equal(args.inn,inn);return {status:'ok'};};
  const base={nbUrl:'https://fixture.invalid',lookup,fetchImpl};
  const request={token:session,userId:2,role:'lawyer',body};
  assert.deepEqual(await createAffiliationReview(base)(request),{status:'disabled'});
  const check=createAffiliationReview({...base,enabled:true});
  await assert.rejects(check({...request,token:''}),e=>e.status===401);
  await assert.rejects(check({...request,body:{...body,inn}}),e=>e.status===400);
  status=403;await assert.rejects(check(request),e=>e.status===403);
  status=200;record={id:38,tenant_type:'ИП'};await assert.rejects(check(request),e=>e.status===403);
  record={id:38,inn,tenant_type:'Физлицо'};
  assert.deepEqual(await check(request),{status:'not_applicable'});
  record={id:38,inn:'0000000018',tenant_type:'Юрлицо',director_inn:inn};
  assert.deepEqual(await check(request),{status:'not_applicable'});
  assert.equal(calls,0);
  record={id:38,inn,tenant_type:'ИП'};
  assert.deepEqual(await check(request),{status:'ok'});assert.equal(calls,1);
  const review=createReview({...base,affiliationsEnabled:true,readIndex:()=>({status:'not_applicable'})});
  assert.equal((await review({...request,body:{...body,inn,partyType:'ИП'}})).affiliationsAvailable,true);
  assert.equal((await review({...request,body:{...body,inn:'000000000258',partyType:'ИП'}})).affiliationsAvailable,undefined);
});
