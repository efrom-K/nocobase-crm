'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = process.env.CRM_PGLITE;

test('Postgres reaction migration: grants, membership, idempotency, privacy and tombstones', {skip:!engine}, async () => {
  const {PGlite} = require(engine);
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE crm_push_service;
      CREATE ROLE outside_role;
      CREATE TABLE users (id bigint PRIMARY KEY);
      CREATE TABLE chat_messages (id bigint PRIMARY KEY, conversation_id bigint NOT NULL, message text);
      CREATE TABLE chat_conversation_members (conversation_id bigint, user_id bigint);
      INSERT INTO users VALUES (1),(2),(3),(4);
      INSERT INTO chat_messages VALUES (101,10,'hello'),(102,10,'hidden'),(103,20,'other');
      INSERT INTO chat_conversation_members VALUES (10,1),(10,2),(20,1),(20,3);
    `);
    const migration = fs.readFileSync(path.join(__dirname,'../db/migrations/043_messenger_reactions.sql'),'utf8');
    await db.exec(migration);
    await db.exec(migration);
    await db.exec('SET ROLE outside_role');
    await assert.rejects(db.query('SELECT crm_messenger_reaction_state(1,10,ARRAY[101]::bigint[])'),{code:'42501'});
    await db.exec('SET ROLE crm_push_service');
    const set = async (actor,cid,id,choice) => (await db.query('SELECT crm_messenger_reaction_set($1,$2,$3,$4) AS value',[actor,cid,id,choice])).rows[0].value;
    const state = async (actor,cid,ids) => (await db.query('SELECT crm_messenger_reaction_state($1,$2,$3::bigint[]) AS value',[actor,cid,ids])).rows[0].value;
    const one = {mine:'👍',counts:[{emoji:'👍',count:1}]};
    assert.deepEqual(await set(1,10,101,'👍'),one);
    assert.deepEqual(await set(1,10,101,'👍'),one);
    assert.deepEqual(await set(2,10,101,'👍'),{mine:'👍',counts:[{emoji:'👍',count:2}]});
    assert.equal(await set(3,10,101,'👍'),null);
    assert.equal(await set(1,10,103,'👍'),null);
    assert.equal(await state(3,10,[101]),null);
    assert.deepEqual(await state(1,10,[101,103]),{'101':{mine:'👍',counts:[{emoji:'👍',count:2}]}});
    await assert.rejects(set(1,10,101,'💸'),{code:'22023'});
    assert.deepEqual(await set(1,10,101,null),{mine:null,counts:[{emoji:'👍',count:1}]});
    assert.deepEqual(await set(1,10,101,null),{mine:null,counts:[{emoji:'👍',count:1}]});
    assert.deepEqual(await set(1,10,101,'🔥'),{mine:'🔥',counts:[{emoji:'👍',count:1},{emoji:'🔥',count:1}]});
    await assert.rejects(db.query('SELECT * FROM crm_messenger_reactions'),{code:'42501'});
    assert.equal(await state(1,10,Array.from({length:501},(_,i)=>i+1)),null);
    await db.exec("RESET ROLE; UPDATE chat_messages SET message='::deleted:' WHERE id=101; SET ROLE crm_push_service");
    assert.deepEqual(await state(1,10,[101]),{});
    assert.equal(await set(1,10,101,'🔥'),null);
    await db.exec('RESET ROLE');
    assert.equal((await db.query('SELECT count(*) AS n FROM crm_messenger_reactions')).rows[0].n,0);
  } finally { await db.close(); }
});
