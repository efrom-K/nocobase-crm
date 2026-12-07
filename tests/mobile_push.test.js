'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {createMobilePush, openDevices, tokenPattern} = require('../requests-service/mobile-push');

test('device registration preserves progress and resets it on account change', () => {
  const store = openDevices(':memory:');
  const token = 'a'.repeat(32);
  assert(tokenPattern.test(token));
  assert(!tokenPattern.test(token + '\n'));
  store.register.run(token, 1, 100, 1000);
  store.advance.run(200, token, 1, 100);
  store.register.run(token, 1, 250, 1100);
  assert.equal(store.due.get(250).cursor, 200);
  store.register.run(token, 2, 300, 1200);
  store.advance.run(250, token, 1, 200);
  assert.equal(store.due.get(300).cursor, 300);
  assert.equal(store.current.get(token).user_id, 2);
  store.remove.run(token);
  assert.equal(store.current.get(token), undefined);
  assert.equal(createMobilePush({}), null);
});
