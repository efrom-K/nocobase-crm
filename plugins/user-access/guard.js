'use strict';

const directory = /^(?:rental_contracts|forming_contracts|completed_contracts|draft_contracts|contract_(?:addendums|contacts|history|price_periods|objects|files|members|chat_messages)|crm_(?:floor_plans|rooms|it_work|aho_[a-z_]+|skud_[a-z_]+|hr_[a-z_]+|employees|departments|staff_positions|legal_entities|le_owners|candidates|vacancies|vacations|lna|sick_leaves|sick_leave_files|safety|sout))$/;
const readActions = new Set(['get', 'list', 'count', 'export', 'exportXlsx']);

function isProtectedWrite(resourceName, actionName) {
  return !readActions.has(actionName) && resourceName.split('.').some(name => directory.test(name));
}

module.exports = { isProtectedWrite };
