'use strict';

const assert = require('node:assert/strict');
const { isProtectedWrite } = require('./guard');

for (const resource of ['rental_contracts', 'contract_objects', 'completed_contracts.files', 'crm_floor_plans', 'crm_it_work', 'crm_aho_expenses', 'crm_hr_private']) {
  for (const action of ['list', 'get', 'count', 'export']) assert.equal(isProtectedWrite(resource, action), false);
  for (const action of ['create', 'update', 'destroy', 'approve', 'set']) assert.equal(isProtectedWrite(resource, action), true);
}
for (const resource of ['crm_tasks', 'crm_task_events', 'chat_messages', 'personal_vault_items', 'payment_requests', 'user_table_settings']) {
  assert.equal(isProtectedWrite(resource, 'update'), false);
}
