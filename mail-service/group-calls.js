'use strict';

const LIMIT = 7; // one caller and six invitees; WebRTC mesh
const TTL_MS = 8 * 60 * 60 * 1000;
const RING_MS = 65_000;
const LEAVE_GRACE_MS = 25_000;
const MAX_ROOMS = 250;
const validId = n => Number.isSafeInteger(n) && n > 0;
const validCall = s => typeof s === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s);
const sort = a => [...a].sort((a,b) => a-b);

function createGroupCalls({ ApiError, members, push, enabled, now = Date.now }) {
  const calls = new Map(), conversations = new Map(), recentlyEnded = new Map();
  const unavailable = () => new ApiError(404, 'GROUP_CALL_UNAVAILABLE');
  const gone = () => new ApiError(409, 'GROUP_CALL_ENDED');

  function finish(r) {
    calls.delete(r.call);
    if (conversations.get(r.conv) === r) conversations.delete(r.conv);
    recentlyEnded.set(r.call, now() + 120_000);
    if (recentlyEnded.size > 2 * MAX_ROOMS) recentlyEnded.delete(recentlyEnded.keys().next().value);
    // Generic invalidation only: no room ID, name or participant identity.
    if (r.established) for (const uid of r.joined)
      if (r.invited.has(uid) && !r.active.has(uid)) push(uid, {type:'group-state'});
  }
  function announceLeave(r, uid, name = '') {
    for (const other of r.active.keys()) push(other, {type:'hangup', call:r.call, from:uid, fromName:name, data:null});
  }
  function remove(r, uid, notify = false) {
    if (!r.active.delete(uid)) return false;
    r.offline.delete(uid);
    if (notify) announceLeave(r, uid);
    if (!r.active.size || (r.established && r.active.size < 2)) finish(r);
    return true;
  }
  function sweep() {
    const t = now();
    for (const [id, until] of recentlyEnded) if (until <= t) recentlyEnded.delete(id);
    for (const r of calls.values()) {
      if (r.expiry <= t || (!r.established && r.ringUntil <= t)) { finish(r); continue; }
      for (const [uid, deadline] of r.offline) if (deadline <= t && calls.has(r.call)) remove(r, uid, true);
    }
  }
  function reserved(call) {
    if (!enabled) return false;
    sweep();
    return calls.has(call) || recentlyEnded.has(call);
  }
  function connection(uid, online) {
    if (!enabled) return;
    sweep();
    for (const r of calls.values()) if (r.active.has(uid)) {
      if (online) r.offline.delete(uid);
      else r.offline.set(uid, now() + LEAVE_GRACE_MS);
    }
  }
  async function current(user, conv, token) {
    if (!Number.isSafeInteger(conv) || conv === 0 || user.readOnly) throw unavailable();
    const roster = await members(user, conv, token);
    if (!Array.isArray(roster) || roster.length < 2 || roster.some(n => !validId(n)) || !roster.includes(Number(user.userId))) throw unavailable();
    return new Set(roster);
  }
  function reconcile(r, roster) {
    for (const uid of r.invited) if (!roster.has(uid)) {
      r.invited.delete(uid);
      remove(r, uid, true);
    }
    return calls.get(r.call) === r;
  }
  function mayReturn(r, uid) {
    return r && r.established && r.active.size >= 2 && r.invited.has(uid) &&
      (r.conv < 0 || r.joined.has(uid)) && !r.active.has(uid) && [...r.active.values()].every(Boolean);
  }
  async function ring(user, call, to, data, token) {
    if (!enabled || data?.groupRejoinV !== 1) return null;
    const conv = data.groupConvId, uid = Number(user.userId);
    const roster = await current(user, conv, token);
    // Initial invitations must match an authoritative group, never a partial or forged roster.
    if (to.some(n => !roster.has(n))) throw unavailable();
    if (roster.size > LIMIT) {
      if (conv < 0) throw unavailable(); // never fall back to unscoped signaling for meetings
      return {...data, members:sort([uid,...to]), groupConvId:null, groupRejoinV:0};
    }
    if (sort(roster).join(',') !== sort([uid, ...to]).join(',')) throw unavailable();
    sweep();
    if (calls.has(call) || recentlyEnded.has(call) || conversations.has(conv) || calls.size >= MAX_ROOMS)
      throw new ApiError(409, 'GROUP_CALL_BUSY');
    const t = now();
    const r = { call, conv, host:uid, invited:roster, active:new Map([[uid,true]]), joined:new Set([uid]),
      offline:new Map(), established:false, expiry:t+TTL_MS, ringUntil:t+RING_MS, video:data.video === true,
      title:typeof data.title === 'string' ? data.title.slice(0,200) : '' };
    calls.set(call,r); conversations.set(conv,r);
    const names = Object.fromEntries([...roster].map(id => [id, data.names?.[id]])
      .filter(([,name]) => typeof name === 'string').map(([id,name]) => [id,name.slice(0,200)]));
    names[uid] = user.name;
    return {title:r.title, names, video:r.video, members:sort(roster), groupConvId:conv, groupRejoinV:1};
  }
  async function signal(user, call, to, type, data, token) {
    if (!enabled) return null;
    sweep();
    const r = calls.get(call);
    if (!r) {
      // Ignore late signaling after the group ended, not a new conversation.
      if (recentlyEnded.has(call)) return {to:[], data:null};
      return null;
    }
    const uid = Number(user.userId);
    if (!r.invited.has(uid)) throw unavailable();
    if (r.conv < 0 && !['join','hangup','cancel'].includes(type)) {
      const roster = await current(user, r.conv, token);
      sweep();
      if (calls.get(call) !== r || !reconcile(r, roster) || !r.invited.has(uid)) throw gone();
    }
    if (type === 'join') {
      // A regular join is for someone answering the first ring, never a rejoin.
      if (r.joined.has(uid) || now() >= r.ringUntil) throw gone();
      const roster = await current(user, r.conv, token);
      sweep();
      if (calls.get(call) !== r || !reconcile(r, roster) || !r.invited.has(uid) || r.joined.has(uid) || now() >= r.ringUntil) throw gone();
      const peers = sort(r.active.keys());
      r.active.set(uid, data?.groupRejoinV === 1);
      r.joined.add(uid);
      r.established = r.active.size >= 2;
      return {to:peers, data:{ members:sort(r.invited), video:data?.video === true, groupConvId:r.conv }};
    }
    if (type === 'hangup' || type === 'cancel') {
      if (!r.active.has(uid)) return {to:[],data:null};
      const peers = sort([...r.active.keys()].filter(n => n !== uid));
      remove(r, uid);
      return {to:peers, data:null, type:type === 'cancel' && peers.length ? 'hangup' : type};
    }
    if (type === 'decline' || type === 'busy')
      return {to:to.filter(n => n === r.host && r.active.has(n)), data:null};
    if (!r.active.has(uid)) throw unavailable();
    return {to:to.filter(n => r.active.has(n)), data};
  }
  async function status(user, conv, token) {
    if (!enabled) return {supported:false,active:null};
    const roster = await current(user, conv, token);
    sweep();
    const r = conversations.get(conv), uid = Number(user.userId);
    const live = r && reconcile(r, roster);
    return {supported:true,active:live && mayReturn(r, uid) ? {call:r.call,video:r.video} : null, ...(conv < 0 ? {inProgress:!!live} : {})};
  }
  async function rejoin(user, conv, call, token) {
    if (!enabled || !validCall(call)) throw unavailable();
    const roster = await current(user, conv, token);
    sweep();
    const r = conversations.get(conv), uid = Number(user.userId);
    if (!r || r.call !== call || !reconcile(r, roster) || !mayReturn(r, uid)) throw gone();
    const peers = sort(r.active.keys());
    r.active.set(uid,true);
    if (r.conv < 0) r.joined.add(uid);
    const payload = {groupConvId:conv, members:sort(r.active.keys()), video:r.video};
    for (const other of peers) push(other, {type:'rejoin', call, from:uid, fromName:user.name, data:payload});
    return {call,...payload,title:r.title};
  }
  return {ring, signal, status, rejoin, connection, sweep, reserved};
}

module.exports = { createGroupCalls };
