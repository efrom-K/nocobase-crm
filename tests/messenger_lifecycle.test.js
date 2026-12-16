const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {test} = require('node:test');
const src = fs.readFileSync(require('node:path').join(__dirname, '../src/messenger.js'), 'utf8');
const range = (start,end) => src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
const flush = () => new Promise(resolve=>setImmediate(resolve));

test('messenger: visible 4s polling, no overlap, no redundant list replacement', async () => {
  const sub = target => ({
    ...target,
    listeners: new Map(),
    addEventListener(name,fn) { this.listeners.set(name,fn); },
    removeEventListener(name,fn) { if (this.listeners.get(name)===fn) this.listeners.delete(name); },
  });
  const window = sub({});
  const document = sub({hidden:false,activeElement:null,createElement(){return {firstElementChild:{
    get nextSibling(){return null;},querySelector(){return null;},remove(){},focus(){}
  }};}});
  let timer, cleared, active=0, peak=0, reads=0, paints=0, links=0, finish;
  let token='synthetic';
  const state={activeFolderId:null,conversations:[],currentUser:{id:5}};
  const root={isConnected:true,querySelector(){return list;}};
  const list={set innerHTML(_){paints++;},querySelectorAll(){return [];},addEventListener(){},replaceChildren(){},
    insertBefore(node){node.parentNode=this;paints++;}};
  const read=()=>new Promise(resolve=>{
    reads++; active++; peak=Math.max(peak,active);
    finish=()=>{active--;resolve();};
  });
  const api=vm.runInNewContext(range('function renderConvList(', 'async function markRead')+
    range('let msgrListTail', 'function fileSvg()')+
    '\n({installMsgrListRefresh,reloadMyConversations,renderConvList})',{
      window,document,state,ctx:{api:{auth:{role:'test'}}},location:{pathname:'/m'},msgrThreadCache:new Map(),msgrSummary:null,closeChatWindow(){},msgrScope:()=>token,authToken:()=>token,nbSessionAlive:()=>!!token,
      setInterval:(fn,delay)=>{assert.equal(delay,4000);timer=fn;return 1;},
      clearInterval:(id)=>{assert.equal(id,1);cleared=true;},
      loadMyConversations:read,currentSearchValue:()=>'',openLinkedConversation:()=>{links++;},
      convAvatar:()=>'',statusText:()=>'',esc:x=>x,
    });
  api.installMsgrListRefresh(root);
  document.hidden=true; timer(); await flush();
  assert.equal(reads,0);
  document.hidden=false; document.listeners.get('visibilitychange')(); await flush();
  timer(); timer();
  const manual=api.reloadMyConversations();
  assert.equal(reads,1);
  finish(); await flush();
  assert.equal(reads,2); finish(); await manual;
  for(let i=0;i<5;i++){timer();await flush();finish();await flush();}
  assert.deepEqual({reads,peak,paints,links},{reads:7,peak:1,paints:1,links:6});
  state.conversations=[{id:7,title:'Synthetic'}];
  timer(); await flush(); finish(); await flush();
  assert.equal(paints,2);
  timer(); await flush(); token='different-session'; finish(); await flush();
  assert.equal(links,7);
  timer();
  assert.equal(cleared,true); assert.equal(document.listeners.size,0); assert.equal(window.listeners.size,0);
  assert.equal(reads,9);
});

test('fresh validation of identical conversation summary preserves model identity', async () => {
  const snapshot = { conversations: [{ id: 1, name: 'Synthetic', is_group: true,
    membership: { user_id: 5, conversation_id: 1 } }], members: [], messages: [] };
  const state = { currentUser: { id: 5 } };
  const api = vm.runInNewContext(range('async function loadMyConversations(', 'function closeFolderMenu()') +
    '\nloadMyConversations', { state, messengerRequest: async () => snapshot });
  assert.equal(await api(), true);
  const old = state.conversations[0];
  assert.equal(await api(), false);
  assert.equal(state.conversations[0], old);
});
