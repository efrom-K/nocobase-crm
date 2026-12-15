'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createMeetings, monthlyDate} = require('../requests-service/meetings');

test('monthly meetings preserve the original day after a shorter month', () => {
  assert.equal(monthlyDate('2030-01-31', 1), '2030-02-28');
  assert.equal(monthlyDate('2030-01-31', 2), '2030-03-31');
  assert.equal(monthlyDate('2032-01-31', 1), '2032-02-29');
});

test('meeting visibility, invitations, protocol and tasks follow CRM roles', async () => {
  const events = [];
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const store = createMeetings({file: ':memory:', ApiError, q: JSON.stringify,
    list: async () => [{id: 2, nickname: 'Employee'}, {id: 3, nickname: 'Other director'}],
    nb: async (method, path, values) => { events.push({path, values}); }
  });
  const director = {id: 1, name: 'Director', isDirector: true};
  const employee = {id: 2, name: 'Employee'};
  const guestDirector = {id: 3, name: 'Other director', isDirector: true};
  const outsider = {id: 4, name: 'Outsider', isDirector: true};
  const readonly = {...director, readOnly: true};
  const year = new Date().getUTCFullYear() + 1;
  const day = year + '-01-31';
  const dateRange = new URLSearchParams({from: year + '-01-01', to: year + '-03-31'});
  const data = {action: 'create', title: 'Planning', people: [2, 3], day, start: '11:00', end: '12:00', months: 3};
  await assert.rejects(store.action(employee, data), {status: 403});
  await assert.rejects(store.action(readonly, data), {status: 403});
  await assert.rejects(store.action(director, {...data, day: year + '-02-31'}), {status: 400});
  const {id} = await store.action(director, data);
  const own = (await store.read(director, dateRange)).meetings;
  assert.equal(own.length, 3);
  assert.equal(own[2].day, year + '-03-31');
  assert.equal((await store.read(employee, dateRange)).meetings.length, 3);
  assert.equal((await store.read(guestDirector, dateRange)).meetings.length, 3);
  assert.equal((await store.read(outsider, dateRange)).meetings.length, 0);
  await assert.rejects(store.read(outsider, new URLSearchParams({id})), {status: 404});
  await assert.rejects(store.action(outsider, {action: 'comment', id, body: 'Unauthorized'}), {status: 404});
  await assert.rejects(store.action(guestDirector, {action: 'protocol', id, present: []}), {status: 403});
  await assert.rejects(store.action(director, {action: 'task', id, person: 2, title: 'Follow up'}), {status: 400});
  assert.equal((await store.action(employee, {action: 'response', id, response: 'yes'})).people.find(row => row.user_id === 2).response, 'yes');
  await store.action(employee, {action: 'comment', id, body: 'Agenda item'});
  const protocol = await store.action(director, {action: 'protocol', id, progress: 'Reviewed', decisions: 'Approve', present: [2]});
  assert.equal(protocol.meeting.status, 'done');
  assert.equal(protocol.meeting.decisions, 'Approve');
  assert.equal(protocol.entries[0].author, employee.name);
  await assert.rejects(store.action(director, {action: 'task', id, person: 3, title: 'Follow up'}), {status: 400});
  const task = await store.action(director, {action: 'task', id, person: 2, title: 'Follow up'}, async values => {
    assert.equal(values.executor_id, 2);
    assert.equal(values.author_id, 1);
    return {id: 144};
  });
  assert.equal(task.entries[1].task_id, 144);
  await store.action(director, {action: 'cancel', id: own[1].id, series: true});
  assert.deepEqual((await store.read(employee, dateRange)).meetings.map(row => row.status), ['done', 'cancelled', 'cancelled']);
  await store.deliver();
  assert.ok(events.some(entry => entry.path === 'task_notifications:create' && entry.values.user_id === 2));
  assert.ok(!events.some(entry => entry.values.user_id === 4));
  const delivered = events.length;
  await store.deliver();
  assert.equal(events.length, delivered);
});
