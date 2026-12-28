// Existing CRM group call: no second media engine or recording side effect.
function mtMeetingCallHtml(data) {
  const meeting = data.meeting, count = new Set([Number(meeting.organizer), ...data.people.map(p => Number(p.user_id))]).size;
  const member = Number(meeting.organizer) === Number(data.currentUserId) || data.people.some(p => Number(p.user_id) === Number(data.currentUserId));
  const allowed = data.canWrite && member && meeting.status === 'planned' && count >= 2 && count <= 7;
  if (!member || !data.canWrite) return '';
  const hint = meeting.status !== 'planned' ? 'Звонок доступен для запланированных совещаний.' : count > 7 ? 'Текущий групповой звонок поддерживает до 7 участников.' : count < 2 ? 'Добавьте участников.' : 'Звонок участникам совещания в CRM. Камера и микрофон включаются только после вашего действия.';
  return '<section class="tk-card-section"><h3>Видеосовещание</h3><div class="tk-hint">' + hint + '</div>'
    + '<div class="tk-actions"><button type="button" class="tk-btn pri" data-mt-call="'+(-Number(meeting.id))+'"'+(allowed?'':' disabled')+'>Видеозвонок</button></div>'
    + '<div class="tk-hint" role="status" data-mt-call-status></div><div class="tk-hint">Запись и автоматическая обработка ИИ не настроены. Аудио и видео не записываются.</div></section>';
}
function mtBindMeetingCall(root, data) {
  const button = root.querySelector('[data-mt-call]');
  if (!button || button.disabled) return;
  const status = root.querySelector('[data-mt-call-status]'), meeting = data.meeting;
  const conv = -Number(meeting.id), me = Number(data.currentUserId);
  const token = localStorage.getItem('NOCOBASE_TOKEN');
  const shown = [...new Set([Number(meeting.organizer), ...data.people.map(p => Number(p.user_id))])].sort((a,b)=>a-b);
  const live = () => button.isConnected && localStorage.getItem('NOCOBASE_TOKEN') === token && !!root.closest('dialog')?.open;
  const mailboxBase = location.port ? location.protocol+'//'+location.hostname+':8096' : '/mailsvc';
  const post = async (path, body) => {
    const response = await fetch(path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!response.ok) throw new Error('call '+response.status);
    return response.json();
  };
  button.onclick = async () => {
    if (button.disabled || !live() || typeof window.crmCall !== 'function') return;
    button.disabled = true;
    status.textContent = 'Проверяем участников…';
    try {
      const room = await post('/rqsvc/meetings/call-roster',{conversationId:conv});
      if (!live()) return;
      if (room.conversationId !== conv || !Array.isArray(room.members) || !room.members.includes(me) || room.members.slice().sort((a,b)=>a-b).join(',') !== shown.join(',')) {
        status.textContent = 'Состав изменился. Откройте карточку заново.';
        return;
      }
      const state = await post(mailboxBase+'/rtc/group/status',{conversationId:conv});
      if (!live()) return;
      if (!state.supported) {status.textContent = 'Групповой звонок пока недоступен.'; return;}
      if (state.inProgress && !state.active) {status.textContent = 'Звонок уже начат. Дождитесь входящего вызова или повторите попытку.'; return;}
      const ids = room.members.filter(n => n !== me), options = {conv,video:true,names:room.names,title:room.title,isGroup:true,freshChat:true,isCurrent:live};
      status.textContent = '';
      if (state.active?.call) await window.crmRejoinGroupCall(ids,{...options,call:state.active.call});
      else await window.crmCall(ids,options);
      if (live() && window.__crmRtc?.call?.conv === conv) root.closest('dialog').close();
    } catch (e) { if (live()) status.textContent = 'Не удалось начать звонок. Проверьте доступ и список участников.'; }
    finally {if (live()) button.disabled = false;}
  };
}
