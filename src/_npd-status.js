// Public FNS status API; its only inputs are INN and the calendar date being verified.
const NPD_CHECK_URL='https://statusnpd.nalog.ru/api/v1/tracker/taxpayer_status';
const npdCache={token:null, role:null, entries:new Map()};
let npdRequests=[], npdBackoff=0;
function todayNpdMoscow(now=Date.now()) {
  return new Date(now+3*3600000).toISOString().slice(0,10);
}
function npdIsoDate(raw) {
  const match=String(raw || '').match(/^(\d{4}-\d{2}-\d{2})(?:T.*)?$/);
  if(!match) return '';
  const millis=Date.parse(match[1]+'T00:00:00Z');
  return Number.isFinite(millis) && new Date(millis).toISOString().startsWith(match[1]+'T') ? match[1] : '';
}
function lookupNpd(inn, date, now=Date.now()) {
  const token=authToken(), role=ctx.api.auth?.role || '';
  if (token!==npdCache.token || role!==npdCache.role) {
    npdCache.token=token; npdCache.role=role; npdCache.entries=new Map();
  }
  if (!token || !/^[0-9]{12}$/.test(inn) || /^0+$/.test(inn) || !innValid(inn) ||
      npdIsoDate(date)!==date || date<'2019-01-01' || date>todayNpdMoscow(now)) return Promise.resolve(null);
  const key=inn+':'+date, entries=npdCache.entries, previous=entries.get(key);
  if(previous && previous.until>now) return previous.promise;
  npdRequests=npdRequests.filter(time=>now-time<60000); // public API: maximum 2 requests per IP per minute
  if (npdBackoff>now || npdRequests.length>=2) return Promise.resolve(null);
  npdRequests.push(now);
  const record={until:now+65000};
  record.promise=(async function(){
    let timeout;
    try {
      const opts={method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
        body:JSON.stringify({inn:inn,requestDate:date})};
      try {
        if(typeof AbortController==='function') {
          const controller=new AbortController(); opts.signal=controller.signal;
          timeout=setTimeout(function(){controller.abort();},65000); // FNS requires at least 60 seconds
        }
      } catch { /* constructor can be absent in an embedded block */ }
      const res=await fetch(NPD_CHECK_URL,opts);
      if(res.status===429) { npdBackoff=Date.now()+60000;return null; }
      if(!res.ok){
        if(res.status===422) {
          const j=await res.json().catch(function(){return null;});
          if(j?.code==='taxpayer.status.service.limited.error') npdBackoff=Date.now()+60000;
        }
        return null;
      }
      const j=await res.json();
      return typeof j?.status==='boolean' ? j.status : null;
    } catch { return null; }
    finally { clearTimeout(timeout); }
  })().then(function(status){
    record.until=Date.now()+(status===null ? 15000 : 300000);
    return status;
  });
  if(entries.size>=100) entries.delete(entries.keys().next().value);
  entries.set(key,record);
  return record.promise;
}
