// Loopback-only disposable harness. Browser -> actual review() -> stub NocoBase ACL -> real SQLite index.
'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {createReview}=require('../requests-service/counterparty');
const src=fs.readFileSync(path.join(__dirname,'../src/contract-modals.js'),'utf8');
const panel=fs.readFileSync(path.join(__dirname,'../src/_counterparty-review.js'),'utf8');
const part=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)+1));
const script=`
const ctx={api:{auth:{role:'manager'}}}; const authToken=()=>'fixture';
const el=document.querySelector('main'),fixture={calls:0};
const rec={id:37,inn:'0000000018',tenant_type:'Юрлицо'};
async function registryRequisite(kind,inn){
  fixture.calls++;
  const status={'0000000018':'ACTIVE','0000000025':'LIQUIDATING','0000000032':'BANKRUPT','0000000040':'BANKRUPT','0000000057':'BANKRUPT'}[inn];
  if(!status) return null;
  return {value:'ООО Тест',data:{inn:inn==='0000000057'?'0000000018':inn,state:{status:status},type:'LEGAL',ogrn:'0000000000011',name:{short_with_opf:'ООО Тест'}}};
}
`+part('function innValid(', 'function accountChecksumOk(')+part('const PARTY_STATUS =','// самозанятый ли')+panel+`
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
window.fx={ctx,fixture,mount,viewMode};mount();
`;
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{font-family:Arial,sans-serif}.cm-stage-form,.cm-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.cm-stage-edit-actions{grid-column:1/-1}input,select{box-sizing:border-box;width:100%;min-width:0}.cm-bik-hint{font-size:12px}@media(max-width:700px){.cm-stage-form,.cm-grid{grid-template-columns:minmax(0,1fr)}}</style>
<main><div id="cm-body"><div class="cm-section" data-active-block="counterparty">
<div class="cm-grid" data-active-readonly style="display:none"><div class="cm-row">ИНН <span data-inn-ro="0000000018" data-inn-review-type="Юрлицо">0000000018</span></div><div class="cm-row">ОГРН <span data-review-ogrn="0000000000011">0000000000011</span></div></div>
<form class="cm-stage-form"><label>ИНН<input data-field="inn"></label>
<label>Тип контрагента <select data-field="tenant_type"><option>Юрлицо</option><option>ИП</option><option>Физлицо</option></select></label>
<label>ОГРН<input data-field="ogrn"></label><div class="cm-stage-edit-actions"><button type="button">Сохранить</button></div></form>
</div></div></main><script src="/fixture.js"></script>`;
let review,counts={};
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(html);}
 if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'application/javascript;charset=utf-8'});return res.end(script);}
 if(req.url==='/counts')return send(200,counts);
 if(req.url.startsWith('/api/rental_contracts:get?')){
   if(req.headers.authorization!=='Bearer fixture'||req.headers['x-role']!=='manager')return send(403,{});
   const id=Number(req.url.match(/filterByTk=(\d+)/)?.[1]);
   if(![37,38,39].includes(id))return send(404,{});
   return send(200,{data:{id,inn:'0000000018',tenant_type:'Юрлицо'}});
 }
 if(req.url==='/rqsvc/registry/counterparty-review'&&req.method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const body=JSON.parse(buf);counts[body.inn]=(counts[body.inn]||0)+1;
   try{
     const result=await review[body.id===38?1:body.id===39?2:0]({token:req.headers.authorization?.slice(7),role:req.headers['x-role'],body});
     if(body.inn==='0000000032') await new Promise(resolve=>setTimeout(resolve,1100));
     return send(200,result);
   }catch(e){return send(e.status||500,{error:e.message});}
 }
 send(404,{});
});
server.listen(0,'127.0.0.1',()=>{const port=server.address().port;
 review=[process.argv[2],process.argv[3],'/nonexistent-fixture-index'].map(indexFile=>createReview({nbUrl:'http://127.0.0.1:'+port,indexFile}));
 console.log(port);
});
