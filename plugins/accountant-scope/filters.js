'use strict';

const contracts = {
  active: 'rental_contracts',
  forming: 'forming_contracts',
  draft: 'draft_contracts',
  completed: 'completed_contracts',
};
const byObject = new Set([...Object.values(contracts), 'crm_floor_plans', 'crm_rooms']);
const children = new Set(['contract_addendums', 'contract_contacts', 'contract_history', 'contract_price_periods']);

async function scopedFilter(resource, objects, contractIds) {
  if (resource === 'contract_objects') return { id: { $in: objects } };
  if (byObject.has(resource)) return { object_id: { $in: objects } };
  if (resource === 'completed_contract_closing_files') {
    return { contract_id: { $in: await contractIds(contracts.completed, objects) } };
  }
  if (children.has(resource)) {
    const groups = await Promise.all(Object.entries(contracts).map(async ([type, collection]) => ({
      contract_type: type,
      contract_ref_id: { $in: await contractIds(collection, objects) },
    })));
    return { $or: groups };
  }
}

module.exports = { scopedFilter };
