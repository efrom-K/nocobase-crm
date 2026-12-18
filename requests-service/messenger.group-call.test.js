'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createMessenger}=require('./messenger');
class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
const row=(uid,gid,isGroup=true)=>({user_id:uid,conversation_id:gid,conversation:{id:gid,is_group:isGroup,name:'should not leave service'}});
function fixture(rows) {
  const calls=[];
  const messenger=createMessenger({ApiError, q:JSON.stringify,list:async (...rest)=>(calls.push(rest),rows)});
  return {calls,read:messenger.groupCallMembers};
}
test('RTC membership projection is scoped and contains IDs only', async()=>{
  const {read,calls}=fixture([row(11,9),row(22,9),row(22,9),row(99,10)]);
  assert.deepEqual(await read({id:11},{conversationId:9}),{members:[11,22]});
  assert.deepEqual(calls, [['chat_conversation_members','&fields=user_id,conversation_id&filter={"conversation_id":9}&appends[]=conversation']]);
});
test('non-members, non-group and read-only user get indistinguishable no-access', async()=>{
  const allowed=fixture([row(11,9),row(22,9)]);
  const dm=fixture([row(11,9,false),row(22,9,false)]);
  const params={conversationId:9};
  await assert.rejects(allowed.read({id:33},params),{status:404});
  await assert.rejects(dm.read({id:11},params),{status:404});
  await assert.rejects(allowed.read({id:11,readOnly:true},params),{status:404});
  await assert.rejects(allowed.read({id:11,crmReadOnly:true},params),{status:404});
});
