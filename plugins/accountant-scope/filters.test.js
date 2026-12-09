'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { scopedFilter } = require('./filters');

test('object scope constrains contracts, rooms and files but leaves tasks alone', async () => {
  const ids = [12];
  const contractIds = async (collection, objects) => {
    assert.equal(objects, ids);
    return collection === 'completed_contracts' ? [23] : [17];
  };
  assert.deepEqual(await scopedFilter('contract_objects', ids, contractIds), { id: { $in: ids } });
  assert.deepEqual(await scopedFilter('crm_rooms', ids, contractIds), { object_id: { $in: ids } });
  assert.deepEqual(await scopedFilter('completed_contract_closing_files', ids, contractIds), { contract_id: { $in: [23] } });
  const children = await scopedFilter('contract_contacts', ids, contractIds);
  assert.deepEqual(children.$or.find(row => row.contract_type === 'completed').contract_ref_id, { $in: [23] });
  assert.equal(await scopedFilter('crm_tasks', ids, contractIds), undefined);
});
