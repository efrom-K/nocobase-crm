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
async function registryRequisite(){fixture.calls++;return {value:'ООО Тест',data:{state:{status:'ACTIVE'},type:'LEGAL',name:{short_with_opf:'ООО Тест'}}};}
`+part('function innValid(', 'function accountChecksumOk(')+part('const PARTY_STATUS =','// самозанятый ли')+panel+`
function mount(){wireCounterpartyReview(el,'rental_contracts',37,rec);}
window.fx={ctx,fixture,mount};lookupParty(rec.inn); mount();
`;
const html='<!doctype html><meta charset="utf-8"><main><div id="cm-body"><form class="cm-stage-form"><label>ИНН<input data-field="inn" value="0000000018"></label><select data-field="tenant_type"><option>Юрлицо</option><option>ИП</option><option>Физлицо</option></select></form></div></main><script src="/fixture.js"></script>';
let review,counts={};
const server=http.createServer(async(req,res)=>{
 const send=(status,obj)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(obj));};
 if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});return res.end(html);}
 if(req.url==='/fixture.js'){res.writeHead(200,{'Content-Type':'application/javascript;charset=utf-8'});return res.end(script);}
 if(req.url==='/counts')return send(200,counts);
 if(req.url.startsWith('/api/rental_contracts:get?')){
   if(req.headers.authorization!=='Bearer fixture'||req.headers['x-role']!=='manager')return send(403,{});
   return send(200,{data:{id:37,inn:'0000000018',tenant_type:'Юрлицо'}});
 }
 if(req.url==='/rqsvc/registry/counterparty-review'&&req.method==='POST'){
   let buf='';for await(const chunk of req)buf+=chunk;
   const body=JSON.parse(buf);counts[body.inn]=(counts[body.inn]||0)+1;
   try{const result=await review({token:req.headers.authorization?.slice(7),role:req.headers['x-role'],body});return send(200,result);}
   catch(e){return send(e.status||500,{error:e.message});}
 }
 send(404,{});
});
server.listen(0,'127.0.0.1',()=>{const port=server.address().port;
 review=createReview({nbUrl:'http://127.0.0.1:'+port,indexFile:process.argv[2]});
 console.log(port);
});
