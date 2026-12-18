// Loopback-only disposable harness. Browser -> actual review() -> stub NocoBase ACL -> real SQLite index.
'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {createReview,createAffiliationReview}=require('../requests-service/counterparty');
const {createAffiliated}=require('../requests-service/affiliations');
const src=fs.readFileSync(path.join(__dirname,'../src/contract-modals.js'),'utf8');
const panel=fs.readFileSync(path.join(__dirname,'../src/_counterparty-review.js'),'utf8');
const npd=fs.readFileSync(path.join(__dirname,'../src/_npd-status.js'),'utf8');
const part=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)+1));
const script=`
const ctx={api:{auth:{role:'manager'}}}; const authToken=()=>'fixture';
const el=document.querySelector('main'),fixture={calls:0,npd:[]};
const rec={id:37,inn:'0000000018',tenant_type:'Юрлицо'};
async function registryRequisite(kind,inn){
  fixture.calls++;
  if(inn==='000000000184' && el.querySelector('select').value==='ИП')
    return {value:'ИП Тест',data:{inn:inn,state:{status:'ACTIVE'},type:'INDIVIDUAL',ogrn:'000000000000011'}};
  const status={'0000000018':'ACTIVE','0000000025':'LIQUIDATING','0000000032':'BANKRUPT','0000000040':'BANKRUPT','0000000057':'BANKRUPT'}[inn];
  if(!status) return null;
  return {value:'ООО Тест',data:{inn:inn==='0000000057'?'0000000018':inn,state:{status:status},type:'LEGAL',ogrn:'0000000000011',name:{short_with_opf:'ООО Тест'}}};
}
`+part('function innValid(', 'function accountChecksumOk(')+part('const PARTY_STATUS =','// самозанятый ли')+npd+panel+`
function mount(id=37){wireCounterpartyReview(el,'rental_contracts',id,rec);}
function viewMode(mode) {
  el.querySelector('form').style.display=mode==='edit'?'':'none';
  el.querySelector('[data-active-readonly]').style.display=mode==='read'?'':'none';
  if(mode==='read') lookupParty(rec.inn);
  el.__counterpartyRefresh();
}
const f=el.querySelector('[data-field=inn]');
f.addEventListener('input',()=>{
  if(innValid(f.value) && f.value.length===10) lookupParty(f.value); // standard form starts lookup independently
});
function useNpdFixture() {
  const net=window.fetch;
  window.fetch=function(url, options) {
    if(url!==NPD_CHECK_URL) return net.apply(this,arguments);
    const payload=JSON.parse(options.body);fixture.npd.push({body:payload, options:options});
    const date=payload.requestDate;
    if(date==='2025-01-12') return Promise.resolve(new Response(JSON.stringify({code:'taxpayer.status.service.limited.error'}),{status:422}));
    if(date==='2025-01-13') return Promise.resolve(new Response(JSON.stringify({status:'unknown'})));
    if(date==='2025-01-14') return new Promise(resolve=>setTimeout(()=>resolve(new Response(JSON.stringify({status:true}))),1000));
    return Promise.resolve(new Response(JSON.stringify({status:['2025-01-10','2025-01-16'].includes(date)})));
  };
  const n=el.querySelector('[data-inn-ro]');
  n.setAttribute('data-inn-ro','000000000184');n.setAttribute('data-inn-review-type','Самозанятый');
  n.textContent='000000000184';
  el.querySelector('form [data-field=inn]').value='000000000184';
  el.querySelector('form select').value='Самозанятый';
  el.querySelector('form [data-field=date_signed]').value='2025-01-10';
  el.querySelector('[data-npd-signed-date]').setAttribute('data-npd-signed-date','2025-01-10');
  viewMode('read');mount(40);
}
el.querySelector('select').addEventListener('change',()=>{
  if(innValid(f.value) && el.querySelector('select').value==='ИП') lookupParty(f.value);
});
window.fx={ctx,fixture,mount,viewMode,useNpdFixture};mount();
`;
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font-family:Arial,sans-serif}.cm-stage-form,.cm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.cm-stage-edit-actions{grid-column:1/-1}input,select{box-sizing:border-box;width:100%;min-width:0}.cm-bik-hint{font-size:12px}@media(max-width:700px){.cm-stage-form,.cm-grid{grid-template-columns:minmax(0,1fr)}}</style>
<main><div id="cm-body"><span data-npd-signed-date="" hidden></span><div class="cm-section" data-active-block="counterparty">
<div class="cm-grid" data-active-readonly style="display:none"><div class="cm-row">ИНН <span data-inn-ro="0000000018" data-inn-review-type="Юрлицо">0000000018</span></div><div class="cm-row">ОГРН <span data-review-ogrn="0000000000011">0000000000011</span></div></div>
<form class="cm-stage-form"><label>ИНН<input data-field="inn"></label>
<label>Тип контрагента <select data-field="tenant_type"><option>Юрлицо</option><option>ИП</option><option>Физлицо</option><option>Самозанятый</option></select></label>
<label>ОГРН<input data-field="ogrn"></label><label>Дата договора<input type="date" data-field="date_signed"></label><div class="cm-stage-edit-actions"><button type="button">Сохранить</button></div></form>
</div></div></main><script src="/fixture.js"></script>`;
let review,affiliations,providerCalls=0,counts={};
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(html);}
 if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'application/javascript;charset=utf-8'});return res.end(script);}
 if(req.url==='/counts')return send(200,counts);
 if(req.url==='/affiliation-counts')return send(200,{providerCalls});
 if(req.url.startsWith('/api/rental_contracts:get?')){
   if(req.headers.authorization!=='Bearer fixture'||req.headers['x-role']!=='manager')return send(403,{});
   const id=Number(req.url.match(/filterByTk=(\d+)/)?.[1]);
   if(![37,38,39,40,41].includes(id))return send(404,{});
   return send(200,{data:{id,inn:id>=40?'000000000184':'0000000018',tenant_type:id>=40?'Самозанятый':'Юрлицо'}});
 }
 if(req.url==='/rqsvc/registry/counterparty-affiliations'&&req.method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const body=JSON.parse(buf);
   try{return send(200,await affiliations({token:req.headers.authorization?.slice(7),userId:1,role:req.headers['x-role'],body}));}
   catch(e){return send(e.status||500,{error:e.message});}
 }
 if(req.url==='/rqsvc/registry/counterparty-review'&&req.method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const body=JSON.parse(buf);counts[body.inn]=(counts[body.inn]||0)+1;
   try{
     const result=await review[body.id===38?1:body.id===39?2:body.id===41?3:0]({token:req.headers.authorization?.slice(7),role:req.headers['x-role'],body});
     if(body.inn==='0000000032') await new Promise(resolve=>setTimeout(resolve,1100));
     return send(200,result);
   }catch(e){return send(e.status||500,{error:e.message});}
 }
 send(404,{});
});
server.listen(0,'127.0.0.1',()=>{const port=server.address().port;
 const nbUrl='http://127.0.0.1:'+port;
 review=[process.argv[2],process.argv[3],'/nonexistent-fixture-index',process.argv[2]]
   .map((indexFile,i)=>createReview({nbUrl,indexFile,affiliationsEnabled:i===3}));
 affiliations=createAffiliationReview({nbUrl,enabled:true,lookup:createAffiliated({enabled:true,getToken:async()=> 'synthetic',fetchImpl:async(url,opts)=>{
   providerCalls++;
   const isFounder=JSON.parse(opts.body).scope[0]==='FOUNDERS';
   return new Response(JSON.stringify({suggestions:isFounder ? [
      {data:{type:'LEGAL',ogrn:'0000000000011',state:{status:'ACTIVE'}}},
      {data:{type:'LEGAL',ogrn:'0000000000011',state:{status:'ACTIVE'}}}
   ] : [{data:{type:'LEGAL',ogrn:'0000000000022'}}]}));
 }})});

 console.log(port);
});
