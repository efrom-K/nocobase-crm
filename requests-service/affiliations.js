'use strict';
const {createHash}=require('node:crypto');
const {validInn}=require('./counterparty');
const URL='https://suggestions.dadata.ru/suggestions/api/4_1/rs/findAffiliated/party';
const MAX=300;
const statuses=new Set(['ACTIVE','LIQUIDATING','LIQUIDATED','BANKRUPT','REORGANIZING']);

function summarize(items) {
  if(!Array.isArray(items) || items.length>MAX) return null;
  const orgs=new Map();
  let incomplete=items.length===MAX;
  for(const item of items) {
    const d=item?.data;
    if(d?.type==='INDIVIDUAL') continue; // not a legal entity
    const n=d?.ogrn;
    if(d?.type!=='LEGAL' || typeof n!=='string' || !/^[0-9]{13}$/.test(n) ||
       /^0+$/.test(n) || Number(n.slice(0,12))%11%10!==Number(n[12])) {
      incomplete=true; continue;
    }
    const s=statuses.has(d.state?.status) ? d.state.status : null;
    const prev=orgs.get(n);
    orgs.set(n,prev===undefined || prev===s ? s : null); // conflicting status -> unknown
  }
  const known=[...orgs.values()].filter(Boolean);
  return {organizations:orgs.size, active:known.filter(s=>s==='ACTIVE').length,
    unknownStatus:orgs.size-known.length, incomplete};
}

function createAffiliated({enabled=false, getToken, fetchImpl=fetch, now=Date.now}={}) {
  const cache=new Map();
  let active=0, reserveUntil=0;
  async function one(inn, scope, token, signal) {
    try {
      const r=await fetchImpl(URL,{method:'POST',redirect:'error',signal,
        headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Token '+token},
        body:JSON.stringify({query:inn,scope:[scope],count:MAX})});
      if(!r.ok) {
        if([401,403,429].includes(r.status)) reserveUntil=now()+60000;
        return {status:r.status===429?'limited':'unavailable'};
      }
      const result=summarize((await r.json()).suggestions);
      return result ? {status:'ok',...result} : {status:'unavailable'};
    } catch { return {status:'unavailable'}; }
  }
  return async function lookup({inn,userId,session,role}={}) {
    if(!enabled) return {status:'disabled'};
    if(!session || !Number.isSafeInteger(userId) || userId<1 || !validInn(inn) || inn.length!==12)
      return {status:'unavailable'};
    const key=createHash('sha256').update(JSON.stringify([userId,session,role || '',inn])).digest('hex');
    const t=now(), cached=cache.get(key);
    if(cached && (cached.pending || cached.until>t)) return cached.promise;
    if(active>=4 || reserveUntil>t) return {status:'limited'};
    if(cache.size>=128) {
      for(const [k,v] of cache) if(!v.pending) { cache.delete(k);break; }
    }
    active++;
    const entry={pending:true};
    entry.promise=(async function(){
      try {
        const token=await getToken?.();
        if(typeof token!=='string' || !token.trim()) return {status:'unavailable'};
        const signal=AbortSignal.timeout(6000);
        const [founder,manager]=await Promise.all([one(inn,'FOUNDERS',token.trim(),signal),one(inn,'MANAGERS',token.trim(),signal)]);
        return {status:'ok',source:'DaData',checkedAt:new Date(now()).toISOString(), founder,manager};
      } catch { return {status:'unavailable'}; }
    })().then(function(result){
      active--;entry.pending=false;
      entry.until=now()+(result.founder?.status==='ok' && result.manager?.status==='ok' ? 3600000 : 60000);
      return result;
    });
    cache.set(key,entry);
    return entry.promise;
  };
}
module.exports={summarize,createAffiliated};
