'use strict';
// On the isolated acceptance container, pipe "docker logs" on stdin. Never print log payloads.
const fs=require('node:fs'),path=require('node:path');
if(process.env.DB_DATABASE!=='aho_fixture'||process.env.DB_HOST!=='pg')throw Error('Use isolated fixture only');
const markers=[...JSON.parse(fs.readFileSync('/tmp/poa-synthetic-markers','utf8')),'Синтетические данные','QA-DIFFERENT-NOT-SELECTED','QA-POSITION-CANARY','QA-NO-ADDRESS-PASS-CANARY','QA-REG-ADDRESS-SELECTED','QA-REG-ADDRESS-OTHER','QA-REG-ADDRESS-NO-POSITION'];
if(fs.existsSync('/tmp/poa-private-canary'))markers.push(fs.readFileSync('/tmp/poa-private-canary','utf8').trim());
let leaks=0, protectedEvents=0, control=false,files=0;
function inspect(data){
 for(const l of data.split('\n')){if(!l)continue;
  if(markers.some(m=>l.includes(m)))leaks++;
  try{const j=JSON.parse(l);if(j.action?.resourceName==='crmAhoPoa'&&j.userId&&j.status)protectedEvents++;
   if(j.action?.resourceName==='crm_aho_poa'&&j.action?.actionName==='list'&&Object.keys(j.action.params||{}).length)control=true;}catch{}
 }}
function walk(dir){if(!fs.existsSync(dir))return;for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(e.isFile()&&fs.statSync(f).size<16000000){inspect(fs.readFileSync(f,'utf8'));files++;}}}
walk('storage/logs');walk('/var/log/nginx');inspect(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify({leaks,files,protectedEvents,unrelatedActionLogging:control}));if(leaks||!protectedEvents||!control)process.exit(1);
