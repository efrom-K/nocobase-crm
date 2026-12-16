/**
 * Isolated query experiment, no network/production. Dependency is runner-only:
 * npm install --prefix /tmp/crm-registry-pg @electric-sql/pglite@0.3.15
 * CRM_PGLITE_DIST=/tmp/crm-registry-pg/node_modules/@electric-sql/pglite/dist node benchmarks/registry_sql_search.mjs
 */
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const lib = process.env.CRM_PGLITE_DIST;
if (!lib) throw new Error('Provide disposable CRM_PGLITE_DIST directory');
const { PGlite } = await import(pathToFileURL(join(lib,'index.js')));
const { pg_trgm } = await import(pathToFileURL(join(lib,'contrib','pg_trgm.js')));
const db = await PGlite.create({ extensions: { pg_trgm } });
const fields = ['contract_number','object_name','object_kind','tenant_name','email','phone','tenant_fio'];
const n = Number(process.env.CRM_SYNTH_ROWS || 60000);
assert(Number.isSafeInteger(n) && n >= 1000 && n <= 200000);
await db.exec(`
CREATE EXTENSION pg_trgm;
CREATE TABLE contracts (
  id bigint PRIMARY KEY, contract_number varchar(255), object_name varchar(255), object_kind varchar(255),
  tenant_name varchar(255), email varchar(255), phone varchar(255), tenant_fio varchar(255),
  closure_state text, area numeric, notes text);
INSERT INTO contracts SELECT
  i, 'CONTRACT-' || lpad(i::text,9,'0'), 'Object ' || (i % 68), CASE WHEN i % 2 = 0 THEN 'Office' ELSE 'Storage' END,
  CASE WHEN i % 401 = 0 THEN 'RareNeedle ' || i WHEN i % 191 = 0 THEN 'Lease %_ literal ' || i ELSE 'Synthetic tenant ' || i % 3100 END,
  'person' || i || CHR(64) || 'example.com', 'phone-' || lpad((9454000+i)::text,9,'0'),
  CASE WHEN i % 17 = 0 THEN NULL ELSE 'Synthetic contact ' || i % 900 END,
  CASE WHEN i % 3 = 0 THEN 'pending' ELSE 'archived' END,
  (i % 1700) * 0.81, repeat(md5(i::text),5)
FROM generate_series(1,${n}) i;
ANALYZE contracts;
`);
const f = fields.map(field=>`CAST("${field}" AS TEXT) ILIKE $1`).join(' OR ');
const filter = `WHERE (${f}) AND ($2::text[] IS NULL OR object_name = ANY($2)) AND ($3::text IS NULL OR closure_state=$3)`;
const exact = {
  count: `SELECT count(*)::int AS total FROM contracts ${filter}`,
  page: `SELECT id,contract_number,tenant_name,area FROM contracts ${filter} ORDER BY id DESC LIMIT 50 OFFSET $4`,
  sort: `SELECT id,contract_number,tenant_name,area FROM contracts ${filter} ORDER BY tenant_name ASC,id DESC LIMIT 50 OFFSET $4`,
};
const objectScope = Array.from({length:14},(_,i)=>'Object '+i);
const test = [
 ['selective-unscoped','%RareNeedle%',null,null,0],
 ['selective-scoped','%RareNeedle%',objectScope,null,0],
 ['selective-one-object','%RareNeedle%',['Object 7'],null,0],
 ['selective-page2','%RareNeedle%',null,null,50],
 ['selective-custom-sort','%RareNeedle%',objectScope,'archived',0,'sort'],
 ['common-scoped','%CONTRACT%',objectScope,null,50],
 ['two-character','%87%',objectScope,'pending',0],
 ['escaped-literal','%\\%\\_%',objectScope,null,0],
];
const median = (a)=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
async function sample() {
 const results={};
 for(const [name,q,scope,stage,offset,variant='page'] of test) {
  const count=[],page=[]; let rows, totals;
  const countArgs=[q,scope,stage], pageArgs=[...countArgs,offset];
  for(let i=0;i<8;i++){
   let t=performance.now(); totals=(await db.query(exact.count,countArgs)).rows; if(i)count.push(performance.now()-t);
   t=performance.now(); rows=(await db.query(exact[variant],pageArgs)).rows; if(i)page.push(performance.now()-t);
  }
  const plan=(await db.query('EXPLAIN (FORMAT JSON) '+exact.count,countArgs)).rows[0]['QUERY PLAN'];
  const planString=JSON.stringify(plan);
  results[name]={total:totals[0].total,rows,countMs:+median(count).toFixed(2),pageMs:+median(page).toFixed(2),
    trigramPlan:/registry_search_trgm/.test(planString),scopePlan:/registry_search_scope/.test(planString)};
 }
 return results;
}
const variants={baseline:await sample()};
await db.exec('CREATE INDEX registry_search_scope ON contracts (object_name, closure_state, id DESC); ANALYZE contracts;');
variants.btree=await sample();
await db.exec('DROP INDEX registry_search_scope;');
await db.exec(`CREATE INDEX registry_search_trgm ON contracts USING gin (${fields.map(f=>`(CAST("${f}" AS TEXT)) gin_trgm_ops`).join(',')}); ANALYZE contracts;`);
variants.trigram=await sample();
await db.exec('CREATE INDEX registry_search_scope ON contracts (object_name, closure_state, id DESC); ANALYZE contracts;');
variants.combined=await sample();
for (const name of Object.keys(variants.baseline)) {
 for(const [variant,rows] of Object.entries(variants)){
  assert.equal(rows[name].total,variants.baseline[name].total,variant+' '+name+': total changed');
  assert.deepEqual(rows[name].rows,variants.baseline[name].rows,variant+' '+name+': order, scope or amounts changed');
 }
}
console.log(JSON.stringify({
 engine:(await db.query('SHOW server_version')).rows[0].server_version,
 rows:n, size:(await db.query("SELECT pg_relation_size('registry_search_trgm') AS trigram_bytes,pg_relation_size('registry_search_scope') AS btree_bytes")).rows[0],
 scenarios:Object.fromEntries(Object.keys(variants.baseline).map(name=>[name,{
   total:variants.baseline[name].total,
   variants:Object.fromEntries(Object.entries(variants).map(([v,o])=>[v,{
      countMs:o[name].countMs,pageMs:o[name].pageMs,trigramPlan:o[name].trigramPlan,scopePlan:o[name].scopePlan
   }]))
 }]))
},null,2));
await db.close();
