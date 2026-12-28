'use strict';
const assert=require('node:assert/strict');const {test}=require('node:test');const {createMeetings}=require('../requests-service/meetings');
class ApiError extends Error{constructor(status,message){super(message);this.status=status;}}
const user=(id,flags={})=>({id,name:'Synthetic '+id,...flags});
const owner=user(1,{isDirector:true}),member=user(2),readOnly=user(2,{readOnly:true}),outsider=user(3);
const pdf=Buffer.from('%PDF-1.6\nsynthetic attachment\n');
const file={name:'Контракт.pdf',base64:pdf.toString('base64')};
async function setup(){
 const notices=[];const s=createMeetings({file:':memory:',ApiError,q:JSON.stringify,list:async()=>[member],nb:async(_,__,n)=>notices.push(n)});
 const date=String(new Date().getUTCFullYear()+1)+'-03-01',base={action:'create',day:date,start:'11:00',end:'12:00',title:'Fixture',people:[2],protocolOwner:1};
 const a=(await s.action(owner,base)).id,b=(await s.action(owner,base)).id;return {s,a,b,notices};
}
test('attachment-only comment atomic, ACL-protected download, no raw bytes exposed in detail, notification watermark',async()=>{
 const {s,a,b,notices}=await setup();
 const r=await s.action(member,{action:'commentWithFile',id:a,body:'',file});const entry=r.entries.at(-1);
 assert.equal(entry.body,'');assert.equal(entry.file.name,file.name);assert.equal(entry.file.size,pdf.length);assert.equal(entry.file.url,`/rqsvc/meetings/${a}/files/${entry.id}`);
 assert.ok(!JSON.stringify(r).includes(file.base64));assert.deepEqual(Buffer.from(s.download(owner,a,entry.id).content),pdf);
 assert.deepEqual(Buffer.from(s.download(readOnly,a,entry.id).content),pdf);assert.throws(()=>s.download(outsider,a,entry.id),{status:404});
 assert.throws(()=>s.download(member,b,entry.id),{status:404});await s.deliver();
 assert.ok(notices.some(n=>n.user_id===owner.id&&n.url===`/admin/meetpage01?meeting=${a}&comment=${entry.id}`));
 assert.ok(!notices.some(n=>n.user_id===outsider.id));
});
test('invalid upload and unauthorized sender cannot create a comment or orphan file',async()=>{
 const {s,a}=await setup(),request={action:'commentWithFile',id:a,body:'Synthetic',file};
 await assert.rejects(s.action(outsider,request),{status:404});await assert.rejects(s.action(readOnly,request),{status:403});
 await assert.rejects(s.action(member,{...request,file:{...file,name:'../Contract.pdf'}}),{status:400});
 await assert.rejects(s.action(member,{...request,file:{...file,name:'Contract.html'}}),{status:415});
 await assert.rejects(s.action(member,{...request,file:{...file,base64:Buffer.from('<html>').toString('base64')}}),{status:415});
 await assert.rejects(s.action(member,{...request,file:{...file,base64:'!invalid'}}),{status:400});
 await assert.rejects(s.action(member,{...request,file:{...file,base64:'A'.repeat(12*1024*1024)}}),{status:413});
 assert.equal((await s.read(member,new URLSearchParams({id:a}))).entries.length,0);
});
