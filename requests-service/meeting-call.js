'use strict';

// A virtual room belongs to the existing meeting ACL, not a persistent messenger conversation.
// Negative conversation ids never alias positive messenger conversation ids.
const LIMIT = 15; // existing WebRTC mesh's enforced scope limit
const valid = n => Number.isSafeInteger(n) && n > 0;
function meetingCallRoster(user, detail, ApiError) {
  const denied = () => new ApiError(404, 'Видеосовещание недоступно');
  if (!user || user.readOnly || user.crmReadOnly || !detail?.canWrite || detail.meeting?.status !== 'planned') throw denied();
  const meeting = detail.meeting;
  const names = new Map([[Number(meeting.organizer), meeting.organizer_name]]);
  for (const person of detail.people || []) names.set(Number(person.user_id), person.name);
  const members = [...names.keys()].sort((a,b) => a-b);
  // Admin visibility alone is not consent or meeting membership.
  if (!valid(Number(meeting.id)) || members.some(n => !valid(n)) || !members.includes(Number(user.id))) throw denied();
  if (members.length > LIMIT) throw new ApiError(409, 'Групповой видеозвонок поддерживает до 15 участников');
  if (members.length < 2) throw new ApiError(409, 'Для звонка нужны минимум два участника');
  return {conversationId: -Number(meeting.id), members, names:Object.fromEntries(names), title:meeting.title,
    recording:{available:false}, ai:{available:false}};
}
module.exports = { meetingCallRoster };
