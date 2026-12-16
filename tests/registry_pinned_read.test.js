'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../src/registry-tabs.js'),'utf8');
const read=vm.runInNewContext(source.slice(source.indexOf('async function cmResolvePinnedRows'),source.indexOf('function installPinInterceptor'))
  +'\ncmResolvePinnedRows');
const ids=rows=>Array.from(rows,row=>row.id);
test('native page can supply all pinned rows with no supplementary round trip',async()=>{
  const rows=[{id:7},{id:4},{id:8},{id:10},{id:5}];
  const noFetch=()=>{throw Error('unexpected network fallback');};
  assert.deepEqual(ids(await read(rows,[10,7],[8,4],['tenant_name'],noFetch)),[10,7,4,8]);
  assert.deepEqual(ids(await read(rows,[10,7],[4,8],null,noFetch)),[10,7,8,4]);
});
test('missing unread IDs use scoped transport; incomplete sorted extra set stays server sorted',async()=>{
  const rows=[{id:7},{id:4},{id:8},{id:10}],calls=[];
  const fetch=async (wanted,sorted)=>{
    calls.push({wanted:Array.from(wanted),sorted});
    return sorted ? [{id:12},{id:4}] : [{id:9}]; // id 11 omitted by ACL
  };
  assert.deepEqual(ids(await read(rows,[11,10,9,7],[4,12],['tenant_name'],fetch)),[10,9,7,12,4]);
  assert.deepEqual(calls,[{wanted:[11,9],sorted:false},{wanted:[4,12],sorted:true}]);
});
