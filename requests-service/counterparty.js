'use strict';
const fs = require('node:fs');
const collections = new Set(['rental_contracts', 'forming_contracts', 'draft_contracts', 'completed_contracts']);
const passport = 'https://www.nalog.gov.ru/rn77/opendata/7707329152-debtam/';
const archiveUrl = /^https:\/\/(?:file|data)\.nalog\.ru\/opendata\/7707329152-debtam\/data-\d{8}-structure-20181201\.zip$/;
function validInn(s) {
  if (typeof s !== 'string' || !/^(?:[0-9]{10}|[0-9]{12})$/.test(s) || /^0+$/.test(s)) return false;
  const check = weights => weights.reduce((n, w, i) => n + w * Number(s[i]), 0) % 11 % 10 === Number(s[weights.length]);
  return s.length === 10 ? check([2,4,10,3,5,9,4,6,8]) :
    check([7,2,4,10,3,5,9,4,6,8]) && check([3,7,2,4,10,3,5,9,4,6,8]);
}
function httpError(status, message) { return Object.assign(new Error(message), {status}); }
function localSnapshot(inn, filename, now = Date.now()) {
  const base = {source:passport, status:'unavailable'};
  if (inn.length !== 10) return {...base,status:'not_applicable'};
  let db;
  try {
    if (!filename || !fs.statSync(filename).isFile()) return base;
    // Open by name for each indexed lookup: atomic replacements are visible without restart.
    const {DatabaseSync} = require('node:sqlite');
    db = new DatabaseSync(filename, {readOnly:true, allowExtension:false});
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
    const m = Object.fromEntries(db.prepare('SELECT k,v FROM meta LIMIT 12').all().map(row=>[row.k,row.v]));
    if (m.dataset !== '7707329152-debtam' || !archiveUrl.test(m.source) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(m.as_of) || !/^\d{4}-\d{2}-\d{2}$/.test(m.published) ||
        !/^[a-f0-9]{64}$/.test(m.sha256) || !(Number(m.rows)>0)) return base;
    const ageDays = (now - Date.parse(m.as_of+'T00:00:00Z')) / 86400000;
    if (!Number.isFinite(ageDays) || ageDays < -1) return base;
    const row = db.prepare('SELECT as_of,rub FROM debts WHERE inn=?').get(inn);
    if (row && (row.as_of !== m.as_of || !/^\d+\.\d{2}$/.test(row.rub))) return base;
    return {...base, status:row?'record':'not_listed', amount:row?.rub ?? null,
      asOf:m.as_of, published:m.published, sha256:m.sha256, archive:m.source,
      stale:ageDays>120}; // human-review cue, not a verdict about the organization
  } catch { return base; } finally { if (db) db.close(); }
}

function createReader(nbUrl, fetchImpl) {
  return async function read({token, role, collection, id}) {
    if (!token) throw httpError(401,'Войдите в CRM заново');
    if (!collections.has(collection) || !Number.isSafeInteger(id) || id<1)
      throw httpError(400,'Проверьте карточку контрагента');
    const headers={Authorization:'Bearer '+token,'X-Authenticator':'basic'};
    if (role) headers['X-Role']=role;
    // The user's NocoBase token AND active role govern record & field visibility.
    let response, rec;
    try {
      response=await fetchImpl(nbUrl+'/api/'+collection+':get?filterByTk='+id+'&fields=id,inn,tenant_type',
        {headers,redirect:'error',signal:AbortSignal.timeout(6000)});
      if (response.ok) rec=(await response.json()).data;
    } catch { throw httpError(503,'Не удалось проверить доступ к карточке'); }
    if (!response.ok && ![401,403,404].includes(response.status))
      throw httpError(503,'Не удалось проверить доступ к карточке');
    if (!response.ok || Number(rec?.id)!==id || !Object.hasOwn(rec,'inn') || !Object.hasOwn(rec,'tenant_type'))
      throw httpError(403,'Карточка недоступна');
    return rec;
  };
}
function supportsAffiliation(rec) {
  return ['ИП','Самозанятый'].includes(rec.tenant_type) && validInn(rec.inn) && rec.inn.length===12;
}
function createReview({nbUrl, indexFile, fetchImpl=fetch, readIndex=localSnapshot, affiliationsEnabled=false}) {
  const read=createReader(nbUrl,fetchImpl);
  return async function review({token, role, body}) {
    if (!token) throw httpError(401,'Войдите в CRM заново');
    const {collection,id,inn,partyType} = body || {};
    if (!validInn(inn) || !['Юрлицо','ИП','Самозанятый'].includes(partyType) ||
        (inn.length===12)!==(partyType!=='Юрлицо')) throw httpError(400,'Проверьте тип контрагента и ИНН');
    const rec=await read({token,role,collection,id});
    const saved=String(rec.inn || '')===inn && rec.tenant_type===partyType;
    const result={saved};
    if (affiliationsEnabled && saved && supportsAffiliation(rec)) result.affiliationsAvailable=true;
    if (partyType!=='Самозанятый') result.fns=readIndex(inn,indexFile);
    return result;
  };
}
function createAffiliationReview({nbUrl,enabled=false,lookup,fetchImpl=fetch}) {
  const read=createReader(nbUrl,fetchImpl);
  return async function affiliationReview({token, role, userId, body}) {
    if (!token) throw httpError(401,'Войдите в CRM заново');
    if (!enabled) return {status:'disabled'};
    if (!body || Object.keys(body).some(k=>!['collection','id'].includes(k)))
      throw httpError(400,'Для проверки нужна только карточка контрагента');
    const rec=await read({token,role,collection:body.collection,id:body.id});
    // Deliberately never accept a personal INN, name or supposed manager from the browser.
    if (!supportsAffiliation(rec)) return {status:'not_applicable'};
    return lookup({inn:rec.inn,userId,session:token,role});
  };
}
module.exports={validInn,localSnapshot,createReview,createAffiliationReview,passport};
