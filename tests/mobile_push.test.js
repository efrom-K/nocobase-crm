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

test('push shows the messenger sender and keeps the conversation destination', () => {
  const {pushMessage} = require('../requests-service/mobile-push');
  const notice = {channel:'messenger', sender:'Тестовая группа · Иван', preview:'Проверка сообщения', url:'/admin/msgspage01?openConv=42'};
  const push = pushMessage(notice);
  assert.deepEqual(push.notification, {title:'Тестовая группа · Иван', body:'Проверка сообщения'});
  assert.equal(push.data.crm_path, notice.url);
  assert.equal(push.android.priority, 'HIGH');
  assert.equal(push.android.notification.visibility, 'PRIVATE');
  assert.notEqual(push.android.notification.tag,
    pushMessage({...notice, url:'/admin/msgspage01?openConv=43'}).android.notification.tag);
  for (const url of ['//example.org/admin/chat', '/admin/../signout', '/admin/%2e%2e/signout',
    '/admin/chat\\other', 'https://crm.ykinvest.ru/admin/chat', '/admin/chat?bad=\n']) {
    assert.equal(pushMessage({...notice, url}).data, undefined, url);
  }
  assert.deepEqual(pushMessage({channel:'requests',preview:'Служебное содержание'}).notification,
    {title:'КН CRM · Заявки', body:'Новое уведомление в КН CRM'});
});

test('meeting notifications identify their module and retain exact private deep link', () => {
  const {pushMessage}=require('../requests-service/mobile-push');
  const notice={channel:'tasks',url:'/admin/meetpage01?meeting=123',preview:'Not visible on lock screen'};
  const push=pushMessage(notice);
  assert.deepEqual(push.notification,{title:'КН CRM · Совещания',body:'Новое уведомление в КН CRM'});
  assert.equal(push.data.crm_path,notice.url);
  assert.equal(push.android.notification.visibility,'PRIVATE');
  assert.notEqual(push.android.notification.tag,pushMessage({...notice,url:'/admin/meetpage01?meeting=124'}).android.notification.tag);
});
