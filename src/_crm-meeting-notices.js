// Mark only the authenticated user's meeting discussion notices after a visible chat snapshot.
// A comment ID is a server-side watermark; legacy messages need a prefetch snapshot of exact IDs.
const mtNoticeTitle = 'Обсуждение совещания';
function mtNoticeMatch(message, meetingId) {
  if (message?.channelName !== 'tasks' || message.title !== mtNoticeTitle || !message.id) return null;
  const match = /^\/admin\/meetpage01\?meeting=(\d+)(?:&comment=(\d+))?$/.exec(message.options?.url || '');
  if (!match || Number(match[1]) !== Number(meetingId)) return null;
  const entry = match[2] == null ? null : Number(match[2]);
  if (entry !== null && (!Number.isSafeInteger(entry) || entry < 1)) return null;
  return {id:message.id,entry};
}
async function mtNoticeList(token, isCurrent, discussionOnly=true) {
  const filter = encodeURIComponent(JSON.stringify({channelName:'tasks',...(discussionOnly?{title:mtNoticeTitle}:{}),status:'unread'}));
  const messages = [];
  for (let offset=0; isCurrent(); offset+=100) {
    const response = await fetch('/api/myInAppMessages:list?filter='+filter+'&limit=100&offset='+offset,{headers:{Authorization:'Bearer '+token}, ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? {signal:AbortSignal.timeout(2500)} : {})});
    if (!response.ok || !isCurrent()) return [];
    const page=(await response.json()).data?.messages;
    if (!Array.isArray(page)) return [];
    messages.push(...page);
    if (page.length<100) return messages;
  }
  return [];
}
async function mtNoticeBefore(meetingId, token, current) {
  try {return (await mtNoticeList(token,current)).map(m=>mtNoticeMatch(m,meetingId)).filter(m=>m && m.entry===null).map(m=>String(m.id));}
  catch {return [];}
}
function mtBindNoticeReader(root, data, legacyIds=[]) {
  const token=localStorage.getItem('NOCOBASE_TOKEN'), role=ctx.api.auth?.role, meetingId=Number(data.meeting.id);
  const legacy=new Set(legacyIds.map(String));
  const current=()=>!!token && token===localStorage.getItem('NOCOBASE_TOKEN') && role===ctx.api.auth?.role && root.isConnected && root.closest('dialog')?.open && !document.hidden && root.getClientRects().length>0;
  let busy=false;
  return async function acknowledge(rows) {
    if (!Array.isArray(rows) || busy || !current()) return;
    const ids=rows.filter(row=>row.task_id==null && Number.isSafeInteger(Number(row.id)) && Number(row.id)>0).map(row=>Number(row.id));
    const watermark=ids.length?Math.max(...ids):0;
    // Legacy notifications are only acknowledged if captured before this chat's successful fetch.
    if (!watermark && !legacy.size) return;
    busy=true;
    try {
      const notices=(await mtNoticeList(token,current)).map(m=>mtNoticeMatch(m,meetingId)).filter(m=>m && (m.entry===null ? legacy.has(String(m.id)) : m.entry<=watermark));
      const read=[];
      for (let i=0; i<notices.length && current(); i+=100) {
        const batch=notices.slice(i,i+100).map(m=>m.id);
        const filter=encodeURIComponent(JSON.stringify({status:'unread',channelName:'tasks',title:mtNoticeTitle,id:{$in:batch}}));
        const response=await fetch('/api/notificationInAppMessages:updateMyOwn?filter='+filter,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({status:'read'})});
        if (response.ok && current()) {read.push(...batch);batch.forEach(id=>legacy.delete(String(id)));}
      }
      if (read.length && current()) {
        window.crmDismissReadMeetingPopups?.(read,token);
        window.crmRefreshMenuBadges?.();
        window.crmRefreshNotificationPopups?.();
      }
    } catch { /* Retry after the next visible successful chat snapshot. */ }
    finally {busy=false;}
  };
}

// Card notices have no comment watermark. Capture exact delivered inbox IDs
// before loading the card so a later reschedule/notice cannot be read by mistake.
const mtCardTitles=new Set(['Новое совещание','Новая серия совещаний','Совещание сегодня','Совещание через час','Совещание перенесено','Совещание отменено','Итоги совещания']);
function mtCardNoticeMatch(message,meetingId) {
  if (!message?.id || message.channelName!=='tasks' || !(mtCardTitles.has(message.title) || /^Совещание через (?:[1-9]|[1-5]\d|60) мин\.$/.test(message.title||''))) return false;
  return message.options?.url==='/admin/meetpage01?meeting='+Number(meetingId);
}
async function mtCardNoticeBefore(meetingId,token,current) {
  try {return (await mtNoticeList(token,current,false)).filter(m=>mtCardNoticeMatch(m,meetingId)).map(m=>({id:m.id,title:m.title}));}
  catch {return [];}
}
async function mtAcknowledgeCard(root, data, snapshot) {
  const token=localStorage.getItem('NOCOBASE_TOKEN'),role=ctx.api.auth?.role;
  const current=()=>!!token&&token===localStorage.getItem('NOCOBASE_TOKEN')&&role===ctx.api.auth?.role&&root.isConnected&&root.closest('dialog')?.open&&!document.hidden&&root.getClientRects().length>0;
  if (!snapshot?.length||!current()) return;
  try {
    const listed=(await mtNoticeList(token,current,false)).filter(m=>mtCardNoticeMatch(m,data.meeting.id));
    const selected=listed.filter(m=>snapshot.some(s=>String(s.id)===String(m.id)&&s.title===m.title));
    const read=[];
    for (const title of new Set(selected.map(m=>m.title))) {
      const ids=selected.filter(m=>m.title===title).map(m=>m.id);
      for(let i=0;i<ids.length&&current();i+=100) {
        const batch=ids.slice(i,i+100),filter=encodeURIComponent(JSON.stringify({status:'unread',channelName:'tasks',title,id:{$in:batch}}));
        const result=await fetch('/api/notificationInAppMessages:updateMyOwn?filter='+filter,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({status:'read'})});
        if(result.ok&&current())read.push(...batch);
      }
    }
    if(read.length&&current()) {window.crmDismissReadMeetingPopups?.(read,token);window.crmRefreshMenuBadges?.();window.crmRefreshNotificationPopups?.();}
  }catch{/* retry on next card open */}
}
