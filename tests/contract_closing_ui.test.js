const assert = require('assert');
const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync('src/registry-tabs.js', 'utf8');
const calls = [], cards = {};
const resource = {
  addFilterGroup: (name, filter) => calls.push([name, filter.closure_state]),
  removeFilterGroup: name => calls.push(['remove', name]), setPage: n => calls.push(['page', n]),
  refresh: () => calls.push(['refresh'])
};
const context = {
  ctx: { render() {}, model: { flowEngine: {} } }, window: {}, localStorage: { getItem() {} },
  location: { pathname: '/admin' }, setInterval() {}, clearInterval() {},
  colTable: () => ({ resource }), psPrepare() { return false; }, connectRegistryModels() {}, refreshRegistryDecorations() {},
  document: {
    querySelectorAll: () => [],
    querySelector: selector => ({ closest: () => ({ style: cards[selector] = {} }) }),
    getElementById: () => null
  }
};
vm.createContext(context);
vm.runInContext(source.split('// ---------- личная настройка столбцов таблиц ----------')[0], context);
vm.runInContext("switchRegistryTable('cm-closing-tab')", context);
assert(calls.some(x => x[0] === 'closure' && x[1] === 'pending'));
assert.strictEqual(cards['[data-uid="ipb7gfluldk"]'].display, '');
assert.strictEqual(cards['[data-uid="ozazmpm4o4v"]'].display, 'none');
assert.strictEqual(context.window.__cmRegistryTableUid('cm-closing-tab'), 'ipb7gfluldk');
vm.runInContext("switchRegistryTable('ipb7gfluldk')", context);
assert(calls.some(x => x[0] === 'closure' && x[1] === 'archived'));
const n = calls.length;
vm.runInContext("applyVisibility('ipb7gfluldk')", context);
assert.strictEqual(calls.length, n, 'visibility retry must not refetch unchanged state');
context.psPrepare = (uid, forced) => {
  assert.strictEqual(uid, 'ipb7gfluldk');
  assert.strictEqual(forced, true);
  calls.push(['resize']);
  return true;
};
vm.runInContext("switchRegistryTable('cm-closing-tab')", context);
assert.strictEqual(calls.slice(n).filter(([a]) => a === 'refresh').length, 1, 'closure and page-size update must share a native refresh');
assert(calls.slice(n).some(([a]) => a === 'resize'));
const closingHeading = source.indexOf('>Завершение документов<span class="cm-closing-count"');
const archiveHeading = source.indexOf('>Архив<');
assert(closingHeading >= 0 && archiveHeading > closingHeading, 'closing must retain a static heading before archive and a separate count');
console.log('Contract closing tabs passed');

const countStart = source.indexOf('async function refreshClosingCount(');
const countEnd = source.indexOf('function refreshNotifRows()', countStart);
const tab = {textContent:'…',attrs:{},setAttribute(k,v) {this.attrs[k]=v;}};
let countResponse = {ok:true,json:async()=>({data:[{id:1}],meta:{count:137}})}, countUrl;
let canCount = true;
context.crmCanRequest = async () => canCount;
context.colAuthHeaders = () => ({});
context.fetch = async url => {countUrl=url;return countResponse;};
context.document.querySelector = selector => {assert(selector.endsWith(' .cm-closing-count'));return tab;};
vm.runInContext(source.slice(countStart,countEnd),context);
(async()=>{
  await context.refreshClosingCount(undefined, () => true);
  assert.strictEqual(tab.textContent,'137');
  assert.strictEqual(tab.title,'Документов на завершении: 137');
  assert.strictEqual(tab.attrs['aria-label'],tab.title);
  assert.deepStrictEqual(JSON.parse(decodeURIComponent(countUrl.split('filter=')[1])),{closure_state:'pending'});
  assert(countUrl.includes('pageSize=1'), 'counter should not download every contract');
  countResponse={ok:true,json:async()=>({data:[],meta:{count:0}})};
  await context.refreshClosingCount(undefined, () => true);
  assert.strictEqual(tab.textContent,'0');
  countResponse={ok:false};await context.refreshClosingCount(undefined, () => true);
  assert.strictEqual(tab.textContent,'0','failed request must keep the last count');
  countResponse = {ok:true,json:async()=>({data:[],meta:{count:17}})};
  await context.refreshClosingCount(undefined, () => false);
  assert.strictEqual(tab.textContent,'0','old scope cannot repaint the closing count');
  canCount = false;
  countUrl = undefined;
  await context.refreshClosingCount(undefined, () => true);
  assert.strictEqual(countUrl, undefined, 'counter must skip collections the role cannot read');
  canCount = true;
  countResponse = {ok:true,json:async()=>({data:[],meta:{count:1265}})};
  await context.refreshClosingCount(undefined, () => true);
  assert.strictEqual(tab.textContent,'999+','visible count must fit its stable footprint');
  assert.strictEqual(tab.attrs['aria-label'],'Документов на завершении: 1265','full count remains accessible');
  console.log('Closing tab total count passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
