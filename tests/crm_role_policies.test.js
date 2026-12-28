'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function middleware(plugin, fixtures) {
  const filename = path.resolve(__dirname, '../plugins', plugin, 'server.js');
  const mod = {exports: {}};
  const source = fs.readFileSync(filename, 'utf8');
  const operations = [];
  class Plugin {
    constructor() {
      this.app = {
        db: {
          on() {}, // repository hooks tested separately with a transaction in registry_number_plugin.test.cjs
          sequelize: {async query(sql, {bind}) {
            operations.push({sql, bind});
            if (sql.includes('crm_accountant_objects')) {
              return [fixtures.objects.map(object_id => ({object_id}))];
            }
            if (sql.includes('crm_readonly_users')) return [fixtures.readOnly ? [{}] : []];
            throw Error('Unexpected database query in test');
          }},
          getRepository(name) {
            assert.ok(['rental_contracts', 'forming_contracts', 'completed_contracts', 'draft_contracts'].includes(name));
            const records = name === 'rental_contracts' ? fixtures.contracts : [];
            return {
              collection: {getField: () => ({target: 'contract_contacts'})},
              async findOne({filterByTk, filter, fields}) {
                assert.deepEqual(JSON.parse(JSON.stringify(fields)), ['id']);
                const object = records.find(row => row.id === filterByTk);
                return object && filter.object_id.$in.includes(object.object_id) ? {id: object.id} : null;
              },
              async find({filter}) {
                return records.filter(row => filter.object_id.$in.includes(row.object_id));
              },
            };
          }},
        resourceManager: {use: fn => {
          const previous = this.handle;
          this.handle = previous ? (ctx, next) => previous(ctx, () => fn(ctx, next)) : fn;
        }, define: () => {}},
        acl: {allow: () => {}},
      };
    }
  }
  vm.runInNewContext(source, {
    module: mod,
    require(name) {
      if (name === '@nocobase/server') return {Plugin};
      if (name === './filters' || name === './guard' || name === './director-operations' || name === './registry-numbers') return require(path.resolve(path.dirname(filename), name));
      throw new Error('Unexpected fixture dependency');
    },
  }, {filename});
  const instance = new mod.exports();
  await instance.load();
  return {handle: instance.handle, operations};
}
const contracts = [{id: 101, object_id: 11}, {id: 202, object_id: 22}];

async function action(handle, {roles, resourceName, actionName = 'list', sourceId, returnBody}) {
  const params = {};
  let allowed = false;
  const ctx = {
    get: () => '',
    state: {currentUser: {id: 808}, currentRoles: roles},
    action: {resourceName, actionName, sourceId, mergeParams: data => Object.assign(params, data)},
    throw(status, message) { throw Object.assign(new Error(message), {status}); },
  };
  await handle(ctx, async () => { allowed = true; ctx.body = returnBody; });
  return {params: JSON.parse(JSON.stringify(params)), allowed, body: ctx.body};
}

test('object accountant list returns only explicitly assigned objects in the scoped fixture', async () => {
  const {handle, operations} = await middleware('accountant-scope', {objects: [11], contracts});
  const result = await action(handle, {roles: ['object_accountant'], resourceName: 'rental_contracts'});
  assert.equal(result.allowed, true);
  assert.deepEqual(result.params.filter, {object_id: {$in: [11]}});
  assert.deepEqual(contracts.filter(row => result.params.filter.object_id.$in.includes(row.object_id)).map(row => row.id), [101]);
  assert.deepEqual(JSON.parse(JSON.stringify(operations[0].bind)), [808]);
});

test('object accountant contract contact association permits own object and not an unassigned parent', async () => {
  const {handle} = await middleware('accountant-scope', {objects: [11], contracts});
  const allowed = await action(handle, {roles: ['object_accountant'], resourceName: 'rental_contracts.contacts', sourceId: 101});
  assert.equal(allowed.allowed, true);
  assert.ok(allowed.params.filter);
  await assert.rejects(action(handle, {roles: ['object_accountant'], resourceName: 'rental_contracts.contacts', sourceId: 202}), {status: 404});
});

test('explicit admin, root and chief accountant exceptions still use their own ACLs', async () => {
  const {handle, operations} = await middleware('accountant-scope', {objects: [], contracts});
  for (const role of ['chief_accountant', 'admin', 'root']) {
    const result = await action(handle, {roles: ['object_accountant', role], resourceName: 'rental_contracts'});
    assert.deepEqual(result.params, {});
  }
  assert.equal(operations.length, 0);
});

test('read-only mode permits protected list but denies writes for ordinary role', async () => {
  const {handle} = await middleware('user-access', {readOnly: true});
  const roles = ['object_manager'];
  assert.equal((await action(handle, {roles, resourceName: 'rental_contracts'})).allowed, true);
  for (const resourceName of ['rental_contracts', 'contract_objects', 'crm_employees', 'crm_it_work', 'completed_contracts.files']) {
    await assert.rejects(action(handle, {roles, resourceName, actionName: 'update'}), {status: 403});
  }
});

test('auth check reports private read-only mode without replacing the user profile', async () => {
  const {handle} = await middleware('user-access', {readOnly: true});
  const {body} = await action(handle, {
    roles: ['company_director'], resourceName: 'auth', actionName: 'check', returnBody: {id: 808},
  });
  assert.equal(body.id, 808);
  assert.equal(body.crmReadOnly, true);
});

test('ordinary accountant without payment-route assignment keeps the approved base ACL', async () => {
  const {handle, operations} = await middleware('accountant-scope', {objects: [], contracts});
  const result = await action(handle, {roles: ['object_accountant'], resourceName: 'rental_contracts'});
  assert.equal(result.allowed, true);
  assert.deepEqual(result.params, {});
  assert.equal(operations.length, 1);
});

test('office-only route is an existing assignment without a property and adds no object access', async () => {
  const {handle} = await middleware('accountant-scope', {objects: [null], contracts});
  const roles = ['object_accountant'];
  for (const resourceName of ['rental_contracts','forming_contracts','completed_contracts','draft_contracts','crm_floor_plans','crm_rooms']) {
    const result = await action(handle, {roles, resourceName});
    assert.deepEqual(result.params.filter, {object_id: {$in: []}});
  }
  const tasks = await action(handle, {roles, resourceName: 'crm_tasks'});
  assert.equal(tasks.allowed, true);
  assert.deepEqual(tasks.params, {});
});

test('object-manager reference ACL currently blocks the object-request entry gate', async () => {
  const permissions = fs.readFileSync(path.resolve(__dirname, '../src/_crm-permissions.js'), 'utf8');
  const source = fs.readFileSync(path.resolve(__dirname, '../src/crm-requests.js'), 'utf8');
  const start = source.slice(source.indexOf('async function rqStart() {'), source.indexOf('let rqLive ='));
  let loaded, rendered, role;
  const root = {innerHTML: ''};
  const context = vm.createContext({
    ctx: {api: {auth: {get role() {return role;}}, async request() {
      const current = role === 'crm_test'
        ? {strategy:{actions:['view']}, actions:{'object_requests:view':{}}}
        : {strategy:{actions:[]}, actions:{'rental_contracts:view':{}}};
      return {data:{data:{...current,actionAlias:{list:'view'}}}};
    }}},
    localStorage: {getItem: () => 'synthetic'},
    window: {}, location: {search: ''},
    rqRoot: () => root, rqLoad: async () => {loaded = true;},
    rqRender: () => {rendered = true;}, rqReload: () => {}, crmLive: () => {},
  });
  const startEntry = vm.runInContext(permissions + '\n' + start + '\nrqStart', context);
  role = 'crm_test'; loaded = false; rendered = false;
  await startEntry();
  assert.ok(loaded && rendered);
  role = 'object_manager'; loaded = false; rendered = false;
  await startEntry();
  assert.equal(loaded, false);
  assert.equal(rendered, false);
  assert.match(root.innerHTML, /Заявки по объектам недоступны/);
});

test('dashboard only trusts projected object rows for sole object_manager or pre-existing global profiles', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/_crm-dashboard-floor.js'), 'utf8');
  const selection = vm.runInNewContext(source + '\ncrmFloorObjectSelection');
  const projected = {id: 11, name: 'Synthetic object'}; // no identity fields by ACL
  const allowed = {id: 21, manager_user_id: 808};
  const senior = {id: 22, senior_user_id: 808};
  const foreign = {id: 23, manager_user_id: 807};
  for (const activeRole of [undefined, 'object_manager']) {
    const sole = selection(808, activeRole, ['object_manager'], false);
    assert.deepEqual(Object.keys(sole.filter), []);
    for (const assignedCount of [0, 1, 2, 4]) {
      const fixture = Array.from({length:assignedCount}, (_, index) => ({...projected, id:index+1}));
      assert.equal(fixture.filter(sole.keep).length, assignedCount);
    }
  }
  for (const [activeRole, roles] of [
    ['crm_test',['crm_test']], ['crm_test',['crm_test','object_manager']], ['object_manager',['crm_test','object_manager']],
    ['__union__',['object_manager']], [undefined,['object_manager','crm_test']],
  ]) {
    const local = selection(808, activeRole, roles, false);
    assert.ok(local.filter.$or);
    assert.deepEqual([projected, allowed, senior, foreign].filter(local.keep).map(o=>o.id), [21, 22]);
  }
  const global = selection(808, 'chief_manager', ['chief_manager'], true);
  assert.deepEqual([projected, allowed, senior, foreign].filter(global.keep).map(o=>o.id), [11,21,22,23]);
});

test('draft request-scope contract permits assigned shapes and does not widen history', () => {
  const scheme = require('../scripts/role-fixtures/object-manager-workspace-policy.json');
  assert.equal(scheme.role, 'object_manager');
  assert.deepEqual(Object.keys(scheme.views).sort(), ['crm_floor_plans','crm_rooms','object_requests','request_events']);
  const lists = scheme.views.object_requests;
  const history = scheme.views.request_events;
  assert.ok(!lists.fields.some(name => /contact_(email|phone|name)/.test(name)));
  assert.ok(!history.fields.includes('file_id'));
  function match(row, scope, user) {
    return Object.entries(scope).every(([key, val]) => {
      if (key === '$or') return val.some(child => match(row, child, user));
      if (key === '$and') return val.every(child => match(row, child, user));
      if (key === '$eq') { assert.equal(val, '{{ ctx.state.currentUser.id }}'); return row === user; }
      return row != null && match(row[key], val, user);
    });
  }
  for (const [index, count] of [1,2,4].entries()) {
    const actor = 100 + index;
    const records = Array.from({length:count}, (_, k) => ({
      crm_request_object: k % 2 ? {senior_user_id:actor} : {manager_user_id:actor},
      responsible_id:actor,
    }));
    const foreign = {crm_request_object:{manager_user_id:800},responsible_id:actor};
    const unknownObject = {crm_request_object:null,responsible_id:actor};
    const scopedNonParticipant = {crm_request_object:{manager_user_id:actor},author_id:801};
    assert.equal(records.filter(row => match(row,lists.scope,actor)).length,count);
    assert.ok(records.every(row => match({crm_request_parent:row},history.scope,actor)));
    assert.ok(match(scopedNonParticipant,lists.scope,actor));
    assert.ok(!match({crm_request_parent:scopedNonParticipant},history.scope,actor));
    for (const row of [foreign,unknownObject]) {
      assert.ok(!match(row,lists.scope,actor));
      assert.ok(!match({crm_request_parent:row},history.scope,actor));
    }
    assert.ok(records.every(row => !match(row,lists.scope,900)));
  }
});
