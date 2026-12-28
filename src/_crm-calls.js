// ===== Звонки мессенджера — общий фрагмент: подключается во все блоки CRM, чтобы входящий звонок был слышен на любой странице =====
// Сигнализация — почтовый сервис на svc (/mailsvc/rtc/*: поток событий, отправка, ключи TURN), медиа — WebRTC напрямую между браузерами
// (шифрование DTLS-SRTP), при необходимости через coturn на svc. Групповой звонок — «каждый с каждым» (до ~6 человек).
// Начать звонок: window.crmCall([userId, …], { video: true|false, title: 'Название', names: { id: 'Имя' } }).
// Работает только по https (crm.ykinvest.ru): по http браузер не даёт микрофон и камеру.
if (!document.getElementById('crm-call-style')) {
  const st = document.createElement('style');
  st.id = 'crm-call-style';
  st.textContent = `
    .rtc-in { position:fixed; top:18px; left:50%; transform:translateX(-50%); z-index:3200; background:#fff; border-radius:16px; box-shadow:0 12px 40px rgba(0,0,0,.25);
      padding:16px 18px; display:flex; align-items:center; gap:14px; min-width:340px; max-width:92vw; font-size:14px; color:#1f2433; animation:rtcDrop .25s ease-out; }
    @keyframes rtcDrop { from { transform:translate(-50%,-20px); opacity:0; } to { transform:translate(-50%,0); opacity:1; } }
    .rtc-ava { width:46px; height:46px; border-radius:50%; background:#1c2d58; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:600; flex:none; }
    .rtc-in .rtc-ava { animation:rtcPulse 1.4s infinite; }
    @keyframes rtcPulse { 0% { box-shadow:0 0 0 0 rgba(56,158,13,.5); } 70% { box-shadow:0 0 0 12px rgba(56,158,13,0); } 100% { box-shadow:0 0 0 0 rgba(56,158,13,0); } }
    .rtc-in-t { flex:1; min-width:0; } .rtc-in-t b { display:block; font-size:15px; } .rtc-in-t span { color:#5b6478; font-size:12.5px; }
    .rtc-b { border:none; border-radius:50%; width:42px; height:42px; cursor:pointer; color:#fff; display:inline-flex; align-items:center; justify-content:center; flex:none; }
    .rtc-b.ok { background:#2f7d4f; } .rtc-b.ok:hover { background:#2f7d4f; }
    .rtc-b.no { background:#c23b3b; } .rtc-b.no:hover { background:#c23b3b; }
    .rtc-b.tool { background:rgba(255,255,255,.14); } .rtc-b.tool:hover { background:rgba(255,255,255,.24); }
    .rtc-b.tool.off { background:#fff; color:#1f2433; }
    .rtc-win { position:fixed; right:18px; bottom:18px; z-index:3100; width:380px; max-width:94vw; background:#1f2433; color:#fff; border-radius:16px; box-shadow:0 14px 44px rgba(0,0,0,.35);
      display:flex; flex-direction:column; max-height:94vh; overflow:hidden; font-size:13.5px; }
    .rtc-win.big { right:3vw; bottom:3vh; width:94vw; height:90vh; }
    .rtc-top { display:flex; align-items:center; gap:10px; padding:10px 14px; background:rgba(255,255,255,.05); }
    .rtc-top b { font-weight:600; flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .rtc-top span { color:#8a92a3; font-variant-numeric:tabular-nums; }
    .rtc-ic { background:none; border:none; color:#8a92a3; cursor:pointer; width:28px; height:28px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; }
    .rtc-ic:hover { background:rgba(255,255,255,.1); color:#fff; }
    .rtc-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:6px; padding:6px; flex:1; min-height:0; overflow-y:auto; }
    .rtc-win.big .rtc-grid { grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); }
    .rtc-tile { position:relative; background:#121d3a; border-radius:10px; overflow:hidden; min-height:140px; display:flex; align-items:center; justify-content:center; }
    .rtc-tile video { width:100%; height:100%; object-fit:contain; position:absolute; inset:0; }
    .rtc-tile.screen video { object-fit:contain; }
    .rtc-tile.novideo video { opacity:0; }
    .rtc-tile .rtc-ava { position:relative; z-index:1; width:58px; height:58px; font-size:18px; }
    .rtc-tile:not(.novideo) .rtc-ava { display:none; }
    .rtc-name { position:absolute; left:8px; bottom:6px; z-index:2; font-size:12px; background:rgba(0,0,0,.45); padding:2px 8px; border-radius:8px; }
    .rtc-state { position:absolute; right:8px; top:6px; z-index:2; font-size:11.5px; color:#ffd666; }
    .rtc-me { position:absolute; right:12px; bottom:76px; width:110px; height:76px; border-radius:8px; overflow:hidden; background:#1f2433; z-index:3; box-shadow:0 2px 8px rgba(0,0,0,.4); }
    .rtc-me video { width:100%; height:100%; object-fit:cover; transform:scaleX(-1); }
    .rtc-me.screen video { transform:none; object-fit:contain; }
    .rtc-bar { display:flex; justify-content:center; gap:12px; padding:12px; }
    .rtc-msg { padding:18px; text-align:center; color:#8a92a3; }
    .msgr-call-btn { border:none; background:transparent; color:#1c2d58; width:34px; height:34px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex:none; }
    .msgr-call-btn:hover { background:#eef2f9; }
    /* окно звонка и входящий — поверх окна чата (z-index 3001) */
    /* телефон: окно звонка на весь экран (без «Развернуть»), крупные кнопки, входящий — во всю ширину */
    @media (max-width: 700px) {
      .rtc-win, .rtc-win.big { top:var(--crm-vvt, 0); left:0; right:0; bottom:auto; width:100%; max-width:none; height:var(--crm-vvh, 100dvh); border-radius:0; }
      .rtc-win [data-rtc="big"] { display:none; }
      .rtc-top { padding:calc(12px + env(safe-area-inset-top)) 16px 12px; font-size:15px; }
      .rtc-grid, .rtc-win.big .rtc-grid { grid-template-columns:1fr; }
      .rtc-tile .rtc-ava { width:96px; height:96px; font-size:30px; }
      .rtc-me { bottom:calc(100px + env(safe-area-inset-bottom)); width:96px; height:128px; }
      .rtc-bar { gap:22px; padding:16px 12px calc(20px + env(safe-area-inset-bottom)); }
      .rtc-bar .rtc-b { width:60px; height:60px; }
      .rtc-bar [data-rtc="screen"] { display:none; }
      .rtc-in { top:calc(10px + env(safe-area-inset-top)); min-width:0; width:calc(100vw - 20px); }
      .rtc-in .rtc-b { width:52px; height:52px; }
    }
  `;
  document.head.appendChild(st);
}

const RTC_ICON = {
  speaker: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></svg>',

  phone: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  video: '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M15 8v8H5V8h10m1-2H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4V7a1 1 0 0 0-1-1z"/></svg>',
  hang: '<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><path d="M12 9c-1.6 0-3.15.25-4.6.72v3.1a1 1 0 0 1-.56.9 11.3 11.3 0 0 0-2.66 1.85 1 1 0 0 1-1.4-.02L.29 13.08a1 1 0 0 1 0-1.41C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67a1 1 0 0 1 0 1.41l-2.48 2.48a1 1 0 0 1-1.4.02 11.3 11.3 0 0 0-2.67-1.85 1 1 0 0 1-.56-.9v-3.1A15 15 0 0 0 12 9z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11z"/></svg>',
  screen: '<svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor"><path d="M20 3H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h6v2H8v2h8v-2h-2v-2h6a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 13H4V5h16zM12 7l-4 4h3v3h2v-3h3z"/></svg>',
  big: '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M7 14H5v5h5v-2H7zm-2-4h2V7h3V5H5zm12 7h-3v2h5v-5h-2zM14 5v2h3v3h2V5z"/></svg>'
};
function rtcEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function rtcIni(n) { const p = String(n || '?').trim().split(/\s+/); return (((p[0] || '')[0] || '') + ((p[1] || '')[0] || '')).toUpperCase() || '?'; }
function rtcToast(t) {
  const el = document.createElement('div'); el.textContent = t;
  el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1f2433;color:#fff;padding:9px 16px;border-radius:8px;font-size:13.5px;z-index:3300;max-width:90vw;';
  document.body.appendChild(el); setTimeout(function() { el.remove(); }, 4000);
}

if (!window.__crmRtc) {
  const R = window.__crmRtc = { me: null, call: null, incoming: null, names: {}, ice: null, iceAt: 0 };
  const BASE = location.port ? location.protocol + '//' + location.hostname + ':8096' : '/mailsvc';
  const tok = function() { return localStorage.getItem('NOCOBASE_TOKEN') || ''; };
  const W = window, PC = W.RTCPeerConnection, MD = W.navigator && W.navigator.mediaDevices;
  const sleep = function(ms) { return new Promise(function(r) { setTimeout(r, ms); }); };
  const api = async function(path, body) {
    const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: Object.assign({ Authorization: 'Bearer ' + tok() }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error('rtc ' + r.status);
    return r.json();
  };
  const groupChanged = function() { W.dispatchEvent(new Event('crm-group-call-change')); };
  const sendCall = function(callId, to, type, data) { return api('/rtc/send', { to: to, type: type, call: callId, data: data }).catch(function() { return { delivered: {} }; }); };

  // ---------- звуки: гудки у звонящего и мелодия у вызываемого (WebAudio, без файлов) ----------
  let actx = null, toneTimer = null;
  const tone = function(kind) {
    stopTone();
    try { actx = actx || new (W.AudioContext || W.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) { return; }
    const beep = function(f, dur, at) {
      const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      const t = actx.currentTime + (at || 0); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18, t + .02); g.gain.setValueAtTime(.18, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur);
      o.start(t); o.stop(t + dur + .02);
    };
    const play = kind === 'ring' ? function() { beep(880, .18); beep(660, .18, .22); beep(880, .18, .5); beep(660, .18, .72); } : function() { beep(425, 1); };
    play(); toneTimer = setInterval(play, kind === 'ring' ? 2200 : 4000);
  };
  const stopTone = function() { if (toneTimer) clearInterval(toneTimer); toneTimer = null; };
  let titleTimer = null, titleWas = '', titleBadge, titleToken;
  const writeCallTitle = function(t) {
    if (titleBadge) titleBadge.setTemporary(t, titleToken);
    else document.title = t || titleWas || document.title;
  };
  const flashTitle = function(t) {
    stopFlash(); titleWas = document.title; titleBadge = W.crmTabNoticeTitle; titleToken = tok();
    let on = false;
    titleTimer = setInterval(function() { writeCallTitle((on = !on) ? t : null); }, 900);
  };
  const stopFlash = function() { if (titleTimer) { clearInterval(titleTimer); titleTimer = null; writeCallTitle(null); } };

  // ---------- медиа ----------
  const androidAudio = function(route) {
    if (W.crmAndroidCall) W.crmAndroidCall.postMessage(route);
  };
  const setSpeaker = function(c, speaker) {
    c.speaker = speaker;
    androidAudio(speaker ? 'speaker' : 'earpiece');
  };
  const getMedia = async function(video, largeGroup = false) {
    try { if (W.navigator.audioSession && !video) W.navigator.audioSession.type = 'play-and-record'; } catch (e) { /* */ }
    if (!MD || !PC) throw new Error('Браузер не поддерживает звонки' + (location.protocol !== 'https:' ? ' по http — откройте CRM по адресу https://crm.ykinvest.ru' : ''));
    // If camera acquisition fails, retry the same voice capture without video.
    const audio = Object.freeze({ echoCancellation: true, noiseSuppression: true });
    try { return await MD.getUserMedia({ audio: audio, video: video ? { facingMode: 'user', width: { ideal: largeGroup ? 640 : 1280, ...(largeGroup ? {max:640} : {}) }, height: { ideal: largeGroup ? 360 : 720, ...(largeGroup ? {max:360} : {}) }, ...(largeGroup ? { frameRate: { ideal: 15, max: 15 } } : {}) } : false }); }
    catch (e) {
      if (video) { try { const s = await MD.getUserMedia({ audio: audio, video: false }); rtcToast('Камера недоступна — звонок без видео'); return s; } catch (e2) { /* ниже */ } }
      throw new Error(e && e.name === 'NotAllowedError' ? (W.crmAndroidCall ? 'Разрешите микрофон в настройках приложения КН CRM' : 'Разрешите микрофон в настройках сайта') : 'Не найден микрофон');
    }
  };
  const iceServers = async function() {
    if (R.ice && Date.now() - R.iceAt < 6 * 3600 * 1000) return R.ice;
    try { R.ice = (await api('/rtc/ice')).iceServers; R.iceAt = Date.now(); } catch (e) { R.ice = []; }
    return R.ice;
  };

  // ---------- соединения «каждый с каждым» ----------
  // Browser implementations may reject sender hints. Never abort working negotiation.
  const limitLargeMeshVideo = async function(pc, count) {
    if (count <= 7) return;
    await Promise.all(pc.getSenders().filter(sender => sender.track?.kind === 'video').map(async sender => {
      try {
        const parameters=sender.getParameters();
        if (!parameters.encodings?.length) return;
        let changed=false;
        for (const encoding of parameters.encodings) {
          if (encoding.maxBitrate !== 250000 || encoding.maxFramerate !== 15) {
            encoding.maxBitrate=250000;encoding.maxFramerate=15;changed=true;
          }
        }
        if (changed) await sender.setParameters(parameters);
      } catch (e) { /* browser/negotiation does not accept a hint */ }
    }));
  };
  const peer = function(uid) {
    const c = R.call; if (!c) return null;
    if (c.peers[uid]) return c.peers[uid];
    const pc = new PC({ iceServers: c.ice });
    const p = c.peers[uid] = { pc: pc, q: [], stream: null, screenSender: null };
    c.local.getTracks().forEach(function(t) { pc.addTrack(t, c.local); });
    if (c.screen) {   // экран уже показывают — новому участнику сразу экран
      const st = c.screen.getVideoTracks()[0], cam = c.local.getVideoTracks()[0];
      if (cam) { const vs = pc.getSenders().find(function(x) { return x.track === cam; }); if (vs) vs.replaceTrack(st); } else p.screenSender = pc.addTrack(st, c.screen);
    }
    pc.onicecandidate = function(e) { if (e.candidate) sendCall(c.id, [uid], 'ice', e.candidate.toJSON ? e.candidate.toJSON() : e.candidate); };
    pc.ontrack = function(e) { p.stream = e.streams[0] || new W.MediaStream([e.track]); e.track.onunmute = render; e.track.onmute = render; render(); };
    pc.onsignalingstatechange = function() {if (pc.signalingState === 'stable') limitLargeMeshVideo(pc,c.members.length);};
    pc.onconnectionstatechange = function() {
      const s = pc.connectionState;
      if (s === 'connected') { limitLargeMeshVideo(pc,c.members.length); p.ok = true; if (!c.startedAt) { c.startedAt = Date.now(); stopTone(); } }
      if (s === 'failed') { try { pc.restartIce(); } catch (e) { /* */ } }
      render();
    };
    render();
    return p;
  };
  const offerTo = async function(uid) {
    const p = peer(uid); if (!p) return;
    const o = await p.pc.createOffer(); await p.pc.setLocalDescription(o);
    sendCall(R.call.id, [uid], 'offer', { sdp: p.pc.localDescription.sdp, type: 'offer' });
  };
  const flushIce = function(p) { const q = p.q.splice(0); q.forEach(function(x) { p.pc.addIceCandidate(x).catch(function() {}); }); };
  const dropPeer = function(uid) { const c = R.call, p = c && c.peers[uid]; if (!p) return; try { p.pc.close(); } catch (e) { /* */ } delete c.peers[uid]; };

  // ---------- звонок ----------
  W.crmCall = async function(ids, o) {
    o = o || {};
    if (R.call) { rtcToast('Уже идёт звонок'); return; }
    if (R.incoming) { rtcToast('Сначала ответьте на входящий звонок'); return; }
    ids = [...new Set((ids || []).map(Number).filter(function(x) { return Number.isSafeInteger(x) && x > 0 && x !== R.me; }))];
    if (ids.length > 14) { rtcToast('Групповой звонок поддерживает до 15 участников'); return; }
    if (!ids.length) return;
    Object.assign(R.names, o.names || {});
    if (R.acquiringMedia) return;
    R.acquiringMedia = true;
    try {
      await startOutgoing(ids, o);
    } finally {
      R.acquiringMedia = false;
    }
  };
  const startOutgoing = async function(ids, o) {
    let local;
    try { local = await getMedia(!!o.video, ids.length >= 7); } catch (e) { rtcToast(e.message); return; }
    const meetingRoom = o.isGroup === true && o.freshChat && Number.isSafeInteger(o.conv) && o.conv < 0;
    if (meetingRoom && !o.isCurrent?.()) { local.getTracks().forEach(t => t.stop()); return; }
    const id = (meetingRoom ? 'meeting-' : '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const ice = await iceServers();
    if (meetingRoom && !o.isCurrent?.()) { local.getTracks().forEach(t => t.stop()); return; }
    R.call = { id: id, title: o.title || '', video: !!o.video, members: [R.me].concat(ids), peers: {}, local: local, ice: ice, state: 'calling', startedAt: 0, out: true, left: {}, conv: o.conv || null };
    setSpeaker(R.call, !!local.getVideoTracks().length);
    render();
    if (meetingRoom) watchMeetingACL(R.call);
    tone('back');
    const enhanced = o.isGroup === true && o.freshChat && Number.isSafeInteger(o.conv) && o.conv !== 0;
    const ringData = { members:R.call.members, title:R.call.title, video:R.call.video, names:Object.assign({}, R.names, R.me ? { [R.me]:R.myName || '' } : {}),
      ...(enhanced ? {groupConvId:o.conv, groupRejoinV:1} : {}) };
    let res;
    try {
      res = enhanced ? await api('/rtc/send', {to:ids,type:'ring',call:id,data:ringData}) : await sendCall(id, ids, 'ring', ringData);
    } catch (e) {
      if (R.call?.id === id) end('Не удалось начать звонок. Проверьте участников и попробуйте снова.');
      groupChanged(); return;
    }
    if (!R.call || R.call.id !== id) return;
    const online = ids.filter(function(u) { return (res.delivered || {})[u]; });
    // CRM у человека сейчас не открыта — вызов всё равно ждёт минуту (придёт, как только откроет), потом — «пропущенный»
    if (!online.length) rtcToast((ids.length === 1 ? (R.names[ids[0]] || 'Собеседник') : 'Участники') + ' сейчас не в CRM — звоним минуту; если не ответит, увидит пропущенный звонок');
    R.call.ringTimer = setTimeout(function() {
      if (R.call && R.call.id === id && !Object.keys(R.call.peers).length) { sendCall(id, ids, 'cancel'); missed(R.call); end('Не ответили — увидят пропущенный звонок'); }
    }, 60000);
  };
  // A resume is *not* another ring. Wait for fresh server authorization before
  // sending media/SDP. Offers/ICE can arrive on SSE before the HTTP response.
  let pendingResume = null;
  W.crmRejoinGroupCall = async function(ids, o) {
    if (!o?.freshChat || !o.isGroup || !o.call || !R.me || R.call || R.incoming || R.acquiringMedia) return false;
    if (!Array.isArray(ids) || ids.length > 14) return false;
    const token = tok(), me = Number(R.me);
    const allowed = new Set(ids.map(Number).concat(me));
    const valid = () => token && tok() === token && Number(R.me) === me && o.isCurrent();
    if (!valid()) return false;
    const pending = { id:o.call, events:[] };
    R.acquiringMedia = true; pendingResume = pending;
    let local, approved, entered = false;
    try {
      local = await getMedia(!!o.video, ids.length >= 7);
      const ice = await iceServers();
      if (!valid() || R.call || R.incoming) return false;
      approved = await api('/rtc/group/rejoin', {conversationId:o.conv, call:o.call});
      const members = approved?.members;
      if (!valid() || approved?.call !== o.call || Number(approved?.groupConvId) !== Number(o.conv) || !Array.isArray(members) || !members.includes(me) ||
          members.length < 2 || members.length > 15 || members.some(n => !allowed.has(n)) || pending.overflow) return false;
      Object.assign(R.names, o.names || {});
      R.call = { id:o.call, title:o.title || '', video:!!o.video, conv:o.conv, members:members.slice(),
        peers:{}, local:local, ice:ice, state:'active', startedAt:0, out:false, left:{}, resuming:true };
      entered = true;
      if (R.call.conv < 0) watchMeetingACL(R.call);
      setSpeaker(R.call, !!local.getVideoTracks().length);
      render();
      // Keep buffering until the replay (including any subsequent ICE) drains.
      // All events are for this call and an approved interlocutor.
      while (pending.events.length && R.call?.id === o.call) {
        const event = pending.events.shift();
        if (members.includes(Number(event.from)) || event.type === 'rejoin' && allowed.has(Number(event.from))) await onMsg(event, true);
      }
      groupChanged();
      return true;
    } catch (e) {
      if (valid()) rtcToast('Не удалось вернуться. Проверьте, продолжается ли звонок.');
      return false;
    } finally {
      if (!entered && local) local.getTracks().forEach(t => t.stop());
      if (!entered && approved?.call === o.call && tok() === token && Array.isArray(approved.members)) {
        await sendCall(o.call, approved.members.filter(n => n !== me), 'hangup');
      }
      pendingResume = null; R.acquiringMedia = false;
    }
  };
  const accept = async function(video) {
    const m = R.incoming; if (!m || R.acquiringMedia) return;
    R.acquiringMedia = true;
    stopTone();
    try {
      await acceptIncoming(m, video);
    } finally {
      R.acquiringMedia = false;
    }
  };
  const acceptIncoming = async function(m, video) {
    let local;
    try { local = await getMedia(video, (m.data?.members?.length || 0) > 7); } catch (e) {
      if (R.incoming === m) {
        closeIncoming();
        rtcToast(e.message);
        sendCall(m.call, [m.from], 'decline');
      }
      return;
    }
    const ice = await iceServers();
    if (R.incoming !== m) {
      local.getTracks().forEach(function(t) { t.stop(); });
      return;
    }
    closeIncoming();
    Object.assign(R.names, (m.data && m.data.names) || {}); R.names[m.from] = m.fromName;
    const members = ((m.data && m.data.members) || [m.from, R.me]).map(Number);
    R.call = { id: m.call, title: (m.data && m.data.title) || m.fromName, video: video, members: members, peers: {}, local: local, ice: ice, state: 'active', startedAt: 0, out: false, left: {}, conv: Number(m.data?.groupConvId) || null };
    setSpeaker(R.call, !!local.getVideoTracks().length);
    render();
    const targets = members.filter(function(u) { return u !== R.me; });
    const join = {members,video,...(m.data?.groupRejoinV === 1 ? {groupRejoinV:1} : {})};
    if (R.call.conv < 0) {
      watchMeetingACL(R.call);
      try { await api('/rtc/send', {to:targets,type:'join',call:m.call,data:join}); }
      catch (e) { if (R.call?.id === m.call) end('Видеосовещание недоступно'); }
    } else sendCall(m.call, targets, 'join', join);
  };
  const watchMeetingACL = function(c) {
    const token = tok(); let checking = false;
    c.meetingACL = setInterval(async function() {
      if (R.call !== c || checking) return;
      checking = true;
      try {
        if (tok() !== token) throw new Error('session changed');
        const response = await fetch(BASE + '/rtc/group/status',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({conversationId:c.conv}),signal:AbortSignal.timeout(6000)});
        if (!response.ok || !(await response.json()).supported || tok() !== token) throw new Error('access revoked');
      } catch (e) { if (R.call === c) end('Доступ к видеосовещанию недоступен'); }
      finally { checking = false; }
    },20000);
  };
  const end = function(note) {
    const c = R.call; if (!c) return;
    clearTimeout(c.ringTimer); clearInterval(c.tick); clearInterval(c.meetingACL);
    Object.keys(c.peers).forEach(dropPeer);
    c.local.getTracks().forEach(function(t) { t.stop(); });
    if (c.screen) c.screen.getTracks().forEach(function(t) { t.stop(); });
    stopTone(); stopFlash();
    try { if (W.navigator.audioSession) W.navigator.audioSession.type = 'auto'; } catch (e) { /* */ }
    androidAudio('end');
    R.call = null;
    const w = document.querySelector('.rtc-win'); if (w) w.remove();
    if (note) rtcToast(note);
  };
  // никто не ответил — сообщение в чат (видно в списке чатов и с телефона), колокольчик шлёт сервер
  const missed = function(c) {
    if (!c || !c.conv || c.conv < 0 || !c.out) return;
    const base = location.port ? location.protocol + '//' + location.hostname + ':8097' : '/rqsvc';
    fetch(base + '/messenger/send', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tok(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: Number(c.conv), message: '📞 Пропущенный ' + (c.video ? 'видеозвонок' : 'звонок') })
    }).catch(function () {});
  };
  const hangup = function() {
    const c = R.call; if (!c) return;
    const others = c.members.filter(function(u) { return u !== R.me; });
    if (!Object.keys(c.peers).length && c.out) missed(c);
    sendCall(c.id, others, Object.keys(c.peers).length || !c.out ? 'hangup' : 'cancel').finally(groupChanged);
    end(c.startedAt ? 'Звонок завершён · ' + dur(c.startedAt) : null);
  };
  const dur = function(t0) { const s = Math.floor((Date.now() - t0) / 1000); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
  const toggleMic = function() { const c = R.call; if (!c) return; c.muted = !c.muted; c.local.getAudioTracks().forEach(function(t) { t.enabled = !c.muted; }); render(); };
  const toggleCam = function() { const c = R.call; if (!c) return; c.camOff = !c.camOff; c.local.getVideoTracks().forEach(function(t) { t.enabled = !c.camOff; }); render(); };
  const toggleScreen = async function() {
    const c = R.call; if (!c) return;
    if (c.screen) { stopScreen(); return; }
    let s; try { s = await MD.getDisplayMedia({ video: c.members.length>7 ? {width:{max:1280},height:{max:720},frameRate:{max:10}} : true, audio: false }); } catch (e) { return; }
    c.screen = s; const track = s.getVideoTracks()[0];
    track.onended = stopScreen;
    for (const uid of Object.keys(c.peers)) {
      const p = c.peers[uid], vs = p.pc.getSenders().find(function(x) { return x.track && x.track.kind === 'video'; });
      if (vs) {await vs.replaceTrack(track); limitLargeMeshVideo(p.pc,c.members.length);}
      else { p.screenSender = p.pc.addTrack(track, s); await offerTo(Number(uid)); }
    }
    render();
  };
  const stopScreen = async function() {
    const c = R.call; if (!c || !c.screen) return;
    c.screen.getTracks().forEach(function(t) { t.stop(); }); c.screen = null;
    const cam = c.local.getVideoTracks()[0];
    for (const uid of Object.keys(c.peers)) {
      const p = c.peers[uid];
      if (p.screenSender) { try { p.pc.removeTrack(p.screenSender); } catch (e) { /* */ } p.screenSender = null; await offerTo(Number(uid)); }
      else { const vs = p.pc.getSenders().find(function(x) { return x.track && x.track.kind === 'video'; }); if (vs && cam) await vs.replaceTrack(cam); }
    }
    render();
  };

  // ---------- окно звонка ----------
  const render = function() {
    const c = R.call; if (!c) return;
    let w = document.querySelector('.rtc-win');
    if (!w) {
      w = document.createElement('div'); w.className = 'rtc-win';
      w.addEventListener('click', function(e) {
        const b = e.target.closest && e.target.closest('[data-rtc]'); if (!b) return;
        const a = b.getAttribute('data-rtc');
        if (a === 'hang') hangup(); else if (a === 'mic') toggleMic(); else if (a === 'speaker' && R.call) { setSpeaker(R.call, !R.call.speaker); render(); } else if (a === 'cam') toggleCam(); else if (a === 'screen') toggleScreen(); else if (a === 'big') { w.classList.toggle('big'); }
      });
      document.body.appendChild(w);
      c.tick = setInterval(function() { const t = w.querySelector('[data-rtc-time]'); if (t && R.call) t.textContent = R.call.startedAt ? dur(R.call.startedAt) : (R.call.out ? 'вызов…' : 'соединение…'); }, 1000);
    }
    const others = c.members.filter(function(u) { return u !== R.me && !c.left[u]; });
    const tiles = others.map(function(u) {
      const p = c.peers[u], nm = R.names[u] || 'Участник', st = !p ? (c.out ? 'вызов…' : 'ждём…') : p.pc.connectionState === 'connected' ? '' : p.pc.connectionState === 'failed' ? 'нет связи' : 'соединение…';
      const hasVideo = p && p.stream && p.stream.getVideoTracks().some(function(t) { return t.readyState === 'live' && !t.muted; });
      return '<div class="rtc-tile' + (hasVideo ? '' : ' novideo') + '" data-tile="' + u + '"><video autoplay playsinline></video><div class="rtc-ava">' + rtcEsc(rtcIni(nm)) + '</div>'
        + '<div class="rtc-name">' + rtcEsc(nm) + '</div>' + (st ? '<div class="rtc-state">' + st + '</div>' : '') + '</div>';
    }).join('');
    const showMe = c.local.getVideoTracks().length || c.screen;
    w.innerHTML = '<div class="rtc-top">' + (c.video ? RTC_ICON.video : RTC_ICON.phone) + '<b>' + rtcEsc(c.title || others.map(function(u) { return R.names[u] || ''; }).join(', ')) + '</b><span data-rtc-time>' + (c.startedAt ? dur(c.startedAt) : c.out ? 'вызов…' : 'соединение…') + '</span>'
      + '<button class="rtc-ic" data-rtc="big" title="Развернуть / свернуть">' + RTC_ICON.big + '</button></div>'
      + '<div class="rtc-grid">' + (tiles || '<div class="rtc-msg">Все вышли</div>') + '</div>'
      + (showMe ? '<div class="rtc-me' + (c.screen ? ' screen' : '') + '"><video autoplay playsinline muted></video></div>' : '')
      + '<div class="rtc-bar"><button class="rtc-b tool' + (c.muted ? ' off' : '') + '" data-rtc="mic" title="' + (c.muted ? 'Включить микрофон' : 'Выключить микрофон') + '">' + RTC_ICON.mic + '</button>'
      + (W.crmAndroidCall ? '<button class="rtc-b tool' + (c.speaker ? ' off' : '') + '" data-rtc="speaker" aria-label="Громкая связь" title="Громкая связь" aria-pressed="' + Boolean(c.speaker) + '">' + RTC_ICON.speaker + '</button>' : '')
      + (c.local.getVideoTracks().length ? '<button class="rtc-b tool' + (c.camOff ? ' off' : '') + '" data-rtc="cam" title="Камера">' + RTC_ICON.video + '</button>' : '')
      + (MD && MD.getDisplayMedia ? '<button class="rtc-b tool' + (c.screen ? ' off' : '') + '" data-rtc="screen" title="' + (c.screen ? 'Остановить показ экрана' : 'Показать экран') + '">' + RTC_ICON.screen + '</button>' : '')
      + '<button class="rtc-b no" data-rtc="hang" title="Завершить">' + RTC_ICON.hang + '</button></div>';
    others.forEach(function(u) { const p = c.peers[u], v = w.querySelector('[data-tile="' + u + '"] video'); if (p && p.stream && v) { v.srcObject = p.stream; v.play().catch(function() {}); } });
    const mv = w.querySelector('.rtc-me video'); if (mv) { mv.srcObject = c.screen || c.local; mv.play().catch(function() {}); }
  };

  // ---------- входящий ----------
  const showIncoming = function(m) {
    R.incoming = m; R.names[m.from] = m.fromName;
    const d = m.data || {}, group = (d.members || []).length > 2;
    const el = document.createElement('div'); el.className = 'rtc-in';
    el.innerHTML = '<div class="rtc-ava">' + rtcEsc(rtcIni(m.fromName)) + '</div><div class="rtc-in-t"><b>' + rtcEsc(m.fromName) + '</b><span>' + (d.video ? 'Видеозвонок' : 'Звонок') + (group ? ' · ' + rtcEsc(d.title || 'группа') + ', ' + d.members.length + ' участн.' : '') + '</span></div>'
      + '<button class="rtc-b ok" data-a="audio" title="Ответить">' + RTC_ICON.phone + '</button>'
      + (d.video ? '<button class="rtc-b ok" data-a="video" title="Ответить с видео">' + RTC_ICON.video + '</button>' : '')
      + '<button class="rtc-b no" data-a="no" title="Отклонить">' + RTC_ICON.hang + '</button>';
    el.addEventListener('click', function(e) {
      const b = e.target.closest && e.target.closest('[data-a]'); if (!b) return;
      const a = b.getAttribute('data-a');
      if (a === 'no') { sendCall(m.call, [m.from], 'decline'); closeIncoming(); } else accept(a === 'video');
    });
    document.body.appendChild(el);
    tone('ring'); flashTitle('📞 ' + m.fromName);
    try { if (W.Notification && W.Notification.permission === 'granted' && document.hidden) new W.Notification('Звонок в CRM', { body: m.fromName + (d.video ? ' — видеозвонок' : ' — звонок') }); } catch (e) { /* */ }
    m.timer = setTimeout(function() { if (R.incoming === m) { closeIncoming(); rtcToast('Пропущенный звонок: ' + m.fromName); } }, 50000);
  };
  const closeIncoming = function() { const m = R.incoming; if (m) clearTimeout(m.timer); R.incoming = null; const el = document.querySelector('.rtc-in'); if (el) el.remove(); stopTone(); stopFlash(); };

  // ---------- события от сервера ----------
  const onMsg = async function(m, replay) {
    if (!replay && pendingResume && pendingResume.id === m.call && ['offer','ice','answer','hangup','cancel','rejoin'].includes(m.type)) {
      if (pendingResume.events.length < 512) pendingResume.events.push(m);
      else pendingResume.overflow = true;
      return;
    }
    if (m.type === 'group-state') { groupChanged(); return; }
    if (m.type === 'hello') { R.me = Number(m.me); return; }
    const c = R.call, mine = c && c.id === m.call;
    if (m.fromName) R.names[m.from] = m.fromName;
    try {
      if (m.type === 'ring') {
        if (R.incoming && R.incoming.call === m.call) return;
        if (c || R.incoming || R.acquiringMedia) { sendCall(m.call, [m.from], 'busy'); return; }
        showIncoming(m);
        if (m.data?.groupConvId < 0) {
          const detail = document.querySelector('#crm-meetings dialog[open] [data-mt-call]');
          if (detail && Number(detail.dataset.mtCall) === m.data.groupConvId) detail.closest('dialog').close();
        }
        return;
      }
      if (m.type === 'cancel') {
        if (R.incoming && R.incoming.call === m.call) { closeIncoming(); rtcToast('Пропущенный звонок: ' + m.fromName); }
        else if (mine && !Object.keys(c.peers).length) end(m.fromName + ' отменил звонок');
        return;
      }
      if (!mine) return;
      if (m.type === 'busy' || m.type === 'decline') {
        c.left[m.from] = true;
        const waiting = c.members.filter(function(u) { return u !== R.me && !c.left[u]; });
        if (!waiting.length && !Object.keys(c.peers).length) end(m.fromName + (m.type === 'busy' ? ' сейчас на другом звонке' : ' отклонил звонок'));
        else render();
        return;
      }
      if (m.type === 'rejoin') {
        // Reserved server event, never accepted as a client /rtc/send type.
        const members = m.data?.members;
        if (!c.conv || !Array.isArray(members) || !members.includes(Number(R.me)) || !members.includes(m.from)) return;
        dropPeer(m.from); delete c.left[m.from];
        if (!c.members.includes(m.from)) c.members.push(m.from);
        await offerTo(m.from); return;
      }
      if (m.type === 'join') {
        (m.data && m.data.members || []).map(Number).forEach(function(u) { if (c.members.indexOf(u) === -1) c.members.push(u); });
        if (c.members.indexOf(m.from) === -1) c.members.push(m.from);
        delete c.left[m.from];
        clearTimeout(c.ringTimer); c.state = 'active'; stopTone();
        await offerTo(m.from); return;
      }
      if (m.type === 'offer') {
        const p = peer(m.from); delete c.left[m.from];
        await p.pc.setRemoteDescription(m.data); flushIce(p);
        const a = await p.pc.createAnswer(); await p.pc.setLocalDescription(a);
        sendCall(c.id, [m.from], 'answer', { sdp: p.pc.localDescription.sdp, type: 'answer' }); return;
      }
      if (m.type === 'answer') { const p = c.peers[m.from]; if (p) { await p.pc.setRemoteDescription(m.data); flushIce(p); } return; }
      if (m.type === 'ice') { const p = c.peers[m.from]; if (!p) return; if (p.pc.remoteDescription) p.pc.addIceCandidate(m.data).catch(function() {}); else p.q.push(m.data); return; }
      if (m.type === 'hangup') {
        dropPeer(m.from); c.left[m.from] = true;
        if (!Object.keys(c.peers).length) end(c.members.length > 2 ? 'Все вышли из звонка' : m.fromName + ' завершил звонок · ' + (c.startedAt ? dur(c.startedAt) : '0:00'));
        else render();
      }
    } catch (e) { console.warn('call', m.type, e); }
  };

  // ---------- поток событий: держим, пока пользователь вошёл; переподключаемся ----------
  (async function loop() {
    const dec = W.TextDecoder ? new W.TextDecoder('utf-8') : null;
    let account = null;
    for (;;) {
      const token = tok();
      if (!token || /\/signin|\/signup/.test(location.pathname)) { account = null; await sleep(15000); continue; }
      try {
        const headers = { Authorization: 'Bearer ' + token };
        if (!account || account.token !== token || Date.now() >= account.until) {
          const session = await fetch('/api/auth:check', { headers: headers });
          const user = session.ok ? (await session.json()).data : null;
          if (!user?.id) { account = null; await sleep(60000); continue; }
          R.me = user.id;
          R.myName = user.nickname || user.username;
          account = {
            token: token, until: Date.now() + 60000,
            allowed: !(user.roles || []).some(function(role) {
              return role.name === 'crm_readonly' || role.name === 'company_director_readonly';
            })
          };
        }
        if (!account.allowed) { await sleep(60000); continue; }
        const r = await fetch(BASE + '/rtc/stream', { headers: headers });
        if (r.status === 401 || r.status === 403) { await sleep(60000); continue; }
        if (!r.ok || !r.body || !r.body.getReader || !dec) { await sleep(30000); continue; }
        const rd = r.body.getReader(); let buf = '';
        for (;;) {
          const x = await rd.read(); if (x.done) break;
          buf += dec.decode(x.value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) !== -1) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            chunk.split('\n').forEach(function(l) { if (l.indexOf('data: ') === 0) { try { onMsg(JSON.parse(l.slice(6))); } catch (e) { /* */ } } });
          }
        }
      } catch (e) { /* сеть — переподключимся */ }
      await sleep(3000);
    }
  })();
  // закрыли или обновили страницу посреди звонка — сообщить собеседникам (keepalive переживает выгрузку страницы)
  W.addEventListener('pagehide', function() { androidAudio('end'); });
  W.addEventListener('beforeunload', function() {
    const c = R.call; if (!c) return;
    try { fetch(BASE + '/rtc/send', { method: 'POST', keepalive: true, headers: { Authorization: 'Bearer ' + tok(), 'Content-Type': 'application/json' }, body: JSON.stringify({ to: c.members.filter(function(u) { return u !== R.me; }), type: 'hangup', call: c.id }) }); } catch (e) { /* */ }
  });
}
// кнопки «позвонить» для шапки чата: data-call-ids="1,2" data-call-video="1"
function crmCallButtons(ids, title, names, conv) {
  const d = ' data-call-ids="' + rtcEsc(ids.join(',')) + '" data-call-title="' + rtcEsc(title || '') + '" data-call-names="' + rtcEsc(JSON.stringify(names || {})) + '" data-call-conv="' + rtcEsc(conv || '') + '"';
  return '<button class="msgr-call-btn" title="Позвонить" data-call-go' + d + '>' + RTC_ICON.phone + '</button><button class="msgr-call-btn" title="Видеозвонок" data-call-go data-call-video="1"' + d + '>' + RTC_ICON.video + '</button>';
}
if (!window.__crmRtcBtn) {
  window.__crmRtcBtn = true;
  document.addEventListener('click', function(e) {
    const b = e.target.closest && e.target.closest('[data-call-go]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    let names = {}; try { names = JSON.parse(b.getAttribute('data-call-names') || '{}'); } catch (x) { /* */ }
    window.crmCall(b.getAttribute('data-call-ids').split(',').map(Number), { video: b.hasAttribute('data-call-video'), title: b.getAttribute('data-call-title'), names: names, conv: Number(b.getAttribute('data-call-conv')) || null });
  }, true);
}
// ===== конец фрагмента звонков =====
