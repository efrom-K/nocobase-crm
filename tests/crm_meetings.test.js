'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {createMeetings, monthlyDate, occurrenceDate} = require('../requests-service/meetings');

test('monthly meetings preserve the original day after a shorter month', () => {
  assert.equal(monthlyDate('2030-01-31', 1), '2030-02-28');
  assert.equal(monthlyDate('2030-01-31', 2), '2030-03-31');
  assert.equal(monthlyDate('2032-01-31', 1), '2032-02-29');
});

test('recurrences cross month boundaries and retain the original date for quarters', () => {
  assert.equal(occurrenceDate('2032-02-28', 2, 'daily'), '2032-03-01');
  assert.equal(occurrenceDate('2030-01-31', 1, 'weekly'), '2030-02-07');
  assert.equal(occurrenceDate('2030-01-31', 1, 'biweekly'), '2030-02-14');
  assert.equal(occurrenceDate('2030-01-31', 1, 'quarterly'), '2030-04-30');
  assert.equal(occurrenceDate('2030-01-31', 2, 'quarterly'), '2030-07-31');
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

test('administrators manage every meeting while other roles keep their scoped access and statistics', async () => {
  class ApiError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  const notices = [];
  const store = createMeetings({file: ':memory:', ApiError, q: JSON.stringify,
    list: async (_collection, suffix) => {
      const ids = !suffix.includes('filter=') ? [2, 3] : suffix.includes('2,3') ? [2, 3] : suffix.includes('3') ? [3] : [2];
      return ids.map(id => ({id, nickname: id === 2 ? 'Employee' : 'Other director'}));
    }, nb: async (_method, _path, values) => notices.push(values)
  });
  const director = {id: 1, name: 'Director', isDirector: true};
  const admin = {id: 9, name: 'Admin', isAdmin: true};
  const otherDirector = {id: 8, name: 'Other director', isDirector: true};
  const employee = {id: 2, name: 'Employee'};
  const year = new Date().getUTCFullYear() + 1;
  const day = year + '-04-15';
  const range = new URLSearchParams({from: year + '-01-01', to: year + '-12-31'});
  const created = await store.action(director, {action: 'create', title: 'Director meeting', people: [2], day, start: '11:00', end: '12:00'});
  assert.equal((await store.read(admin, range)).meetings.length, 1);
  assert.equal((await store.read(admin, new URLSearchParams({people: '1'}))).people.length, 2);
  const protocol = await store.action(admin, {action: 'protocol', id: created.id, progress: 'Discussed', decisions: 'Decided', present: [2]});
  assert.equal(protocol.meeting.status, 'done');
  assert.equal(protocol.canManage, true);
  await assert.rejects(store.action(otherDirector, {action: 'protocol', id: created.id, present: []}), {status: 404});
  await assert.rejects(store.action({...admin, readOnly: true}, {action: 'cancel', id: created.id}), {status: 403});
  const directorPlan = await store.action(director, {action: 'create', title: 'Director follow-up', people: [2], day, start: '12:00', end: '13:00', months: 2});
  assert.equal((await store.action(admin, {action: 'cancel', id: directorPlan.id, series: true})).meeting.status, 'cancelled');
  assert.deepEqual((await store.read(admin, range)).meetings.map(meeting => meeting.status), ['done', 'cancelled', 'cancelled']);
  const adminMeeting = await store.action(admin, {action: 'create', title: 'Admin meeting', people: [2, 3], day, start: '13:00', end: '14:00'});
  assert.equal((await store.action(admin, {action: 'cancel', id: adminMeeting.id})).meeting.status, 'cancelled');
  const future = new Date(Date.parse(day + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10);
  await store.action(admin, {action: 'create', title: 'Future admin meeting', people: [3], day: future, start: '13:00', end: '14:00'});
  await assert.rejects(store.action(director, {action: 'cancel', id: adminMeeting.id}), {status: 404});
  assert.equal((await store.read(otherDirector, range)).meetings.length, 0);
  assert.equal((await store.read(employee, range)).meetings.length, 4);
  const adminStats = (await store.read(admin, new URLSearchParams({stats: '1', to: day}))).stats;
  assert.deepEqual([adminStats.total, adminStats.planned, adminStats.done, adminStats.cancelled, adminStats.upcoming], [3, 0, 1, 2, 1]);
  assert.equal(adminStats.responses.pending + adminStats.responses.yes + adminStats.responses.maybe + adminStats.responses.no, 4);
  assert.equal(adminStats.weeks.reduce((sum, week) => sum + week.total, 0), 3);
  const directorStats = (await store.read(director, new URLSearchParams({stats: '1', from: year + '-01-01', to: day}))).stats;
  assert.deepEqual([directorStats.total, directorStats.done, directorStats.cancelled], [2, 1, 1]);
  const outsiderStats = (await store.read(otherDirector, new URLSearchParams({stats: '1', to: day}))).stats;
  assert.equal(outsiderStats.total, 0);
  await store.deliver();
  assert.equal(notices.filter(notice => notice.title === 'Совещание отменено' && notice.user_id === director.id).length, 1);
});
