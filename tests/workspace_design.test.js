const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const src = (file) => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');

test('workspace styles install once; no runtime stylesheet on non-browser paths', () => {
  const script = src('_crm-workspace-ui.js');
  vm.runInNewContext(script);
  let style, inserts = 0;
  const document = {
    createElement() { return {}; },
    getElementById(id) { return style?.id === id && style; },
    head: {appendChild(el) { style = el; inserts++; }},
  };
  vm.runInNewContext(script + '\n' + script, {document});
  assert.equal(inserts, 1);
  assert.match(style.textContent, /#crm-payments-page/);
  assert.doesNotMatch(style.textContent, /#cm-dash-panel|#ceo\b|#crm-meetings/);
});

test('custom card rows reuse pointer activation for Enter and Space, never intercept form keys', () => {
  const rowKey = vm.runInNewContext(src('_crm-workspace-ui.js') + '\ncrmWorkspaceRowKey');
  let open = 0, intercepted = 0;
  const row = {matches(selector) { return selector.includes('[data-open]'); }, click() { open++; }};
  const input = {matches() { return false; }, click() { assert.fail('nested input activated'); }};
  const e = {target:row, key:'Enter', preventDefault() { intercepted++; }};
  rowKey(e); rowKey({...e,key:' '});
  rowKey({...e,repeat:true}); rowKey({...e,ctrlKey:true}); rowKey({...e,target:input});
  rowKey({...e,key:'Escape'}); rowKey({...e,defaultPrevented:true});
  assert.equal(open, 2);
  assert.equal(intercepted, 2);
  for (const [file, root] of [['crm-requests.js','rqRoot'], ['crm-tasks.js','tkRoot']]) {
    assert.ok(src(file).includes(root + "().addEventListener('keydown', crmWorkspaceRowKey)"));
  }
});
