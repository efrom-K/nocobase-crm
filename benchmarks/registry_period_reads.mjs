/* Controlled synthetic transport: exact old and new period reader, same rows. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
const base = process.argv[2] || 'HEAD^';
const p = 'src/registry-tabs.js';
const before = execFileSync('git', ['show', base + ':' + p], {encoding:'utf8'});
const after = fs.readFileSync(p, 'utf8');
const read = s=>s.slice(s.indexOf('async function xcGet'),s.indexOf('(function initExtraBtn'));
const uid='ozazmpm4o4v', today='2026-12-17';
function fixture(total, current) {
  return Array.from({length:total},(_,i)=>({id:i+1,contract_type:'active',contract_ref_id:1+i%300,
    date_from:'2026-12-01',date_to:i<current ? (i%2===0 ? today : null):'2026-12-16',
    utility_basis:'fixed',utility_value:i*4,area_lines:[{sqm:28,rate:1540}],extra:'synthetic'.repeat(14)}));
}
function adapter(source, periods) {
  let stats;
  const window={__cmExtraRows:{}};
  const get=vm.runInNewContext(read(source)+'\nrefreshExtraRows',{
    window,EXTRA_TABLE_BY_TYPE:{active:uid},cmVisibleUid:()=>uid,crmCanRequest:()=>Promise.resolve(true),
    colAuthHeaders:()=>({}),xcToday:()=>today,
    registryRuntime:{read:(_,fn)=>fn({},()=>true),schedule(){}},
    refreshPinnedTables(){},paintRegistryRows(){},
    async fetch(input){
      stats.requests++;
      const url=new URL(input,'http://127.0.0.1'), f=JSON.parse(url.searchParams.get('filter'));
      if (url.pathname==='/api/rental_contracts:list') {
        return {ok:true,status:200,json:async()=>({data:f.id.$in.map(id=>({id,rent_amount:id*100}))})};
      }
      const cutoff=f.$or?.[0].date_to.$dateNotBefore.slice(0,10);
      const data=f.$or ? periods.filter(r=>!r.date_to||r.date_to>=cutoff) : periods;
      const body=JSON.stringify({data});
      stats.periods=data.length; stats.bytes=Buffer.byteLength(body);
      return {ok:true,status:200,json:async()=>JSON.parse(body)};
    }
  });
  return async()=>{
    stats={requests:0,periods:0,bytes:0};
    const t=performance.now();await get(true);stats.ms=performance.now()-t;
    return {stats,map:JSON.stringify(window.__cmExtraRows[uid])};
  };
}
for (const [total,active,runs] of [[41,17,100],[8000,800,40]]) {
  const fixtures=fixture(total,active), run=[adapter(before,fixtures),adapter(after,fixtures)];
  const samples=[[],[]];let results=[];
  for(let i=0;i<runs+5;i++) {
    for(const j of [i%2,1-(i%2)]) {
      results[j]=await run[j]();
      if(i>=5)samples[j].push(results[j].stats.ms);
    }
    assert.equal(results[0].map,results[1].map,'global pin/calculation inputs differ');
  }
  for(const [j,label] of ['before','after'].entries()) {
    const s=results[j].stats;const a=samples[j].toSorted((x,y)=>x-y);
    console.log(JSON.stringify({fixtureRows:total,currentRows:active,variant:label,periodRows:s.periods,periodJsonBytes:s.bytes,requests:s.requests,p50ms:+a[a.length>>1].toFixed(3),p95ms:+a[Math.ceil(a.length*.95)-1].toFixed(3),runs}));
  }
}
