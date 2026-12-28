'use strict';

const {DatabaseSync} = require('node:sqlite');

const PAGE = '/admin/meetpage01';
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 86400000;
const FILE_MAX = 8 * 1024 * 1024;
const MEETING_FILE_QUOTA = 128 * 1024 * 1024;
function validateMeetingFile(raw, ApiError) {
  const fail=(status,message)=>{throw new ApiError(status,message);};
  if (!raw || typeof raw.name !== 'string' || raw.name.length > 180 || !raw.name.trim() || /[\x00-\x1f\x7f/\\]/.test(raw.name)) fail(400,'Недопустимое имя файла');
  try {encodeURIComponent(raw.name);} catch {fail(400,'Недопустимое имя файла');}
  if (typeof raw.base64 !== 'string' || raw.base64.length > 4*Math.ceil(FILE_MAX/3)) fail(413,'Файл больше 8 МБ');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.base64) || raw.base64.length%4) fail(400,'Некорректное вложение');
  const bytes=Buffer.from(raw.base64,'base64');
  if (!bytes.length || bytes.length>FILE_MAX || bytes.toString('base64')!==raw.base64) fail(400,'Некорректное вложение');
  const ext=raw.name.split('.').pop().toLowerCase(), b=bytes, starts=h=>b.subarray(0,h.length/2).toString('hex')===h;
  const zip=starts('504b0304') || starts('504b0506');
  const picture={png:starts('89504e470d0a1a0a'),jpg:starts('ffd8ff'),jpeg:starts('ffd8ff'),gif:starts('47494638'),webp:starts('52494646')&&b.subarray(8,12).toString()==='WEBP'};
  let plain=false;
  if (['txt','csv'].includes(ext)) try{new TextDecoder('utf-8',{fatal:true}).decode(b);plain=!b.includes(0);}catch{}
  if (!(picture[ext]===true || ext==='pdf'&&starts('255044462d') || ['docx','xlsx','pptx','zip'].includes(ext)&&zip || plain)) fail(415,'Тип вложения не поддерживается');
  const mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}[ext]||'application/octet-stream';
  return {name:raw.name,bytes,mime};
}


function dateValue(value) {
  const ms = DAY.test(value || '') ? Date.parse(value + 'T00:00:00Z') : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : NaN;
}

function monthlyDate(start, offset) {
  const [year, month, day] = start.split('-').map(Number);
  const end = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + offset, Math.min(day, end))).toISOString().slice(0, 10);
}
function occurrenceDate(start, offset, repeat) {
  if (repeat === 'daily') return new Date(dateValue(start) + offset * DAY_MS).toISOString().slice(0, 10);
  if (repeat === 'weekly' || repeat === 'biweekly') return new Date(dateValue(start) + offset * (repeat === 'weekly' ? 7 : 14) * DAY_MS).toISOString().slice(0, 10);
  const months = repeat === 'quarterly' ? offset * 3 : offset;
  return monthlyDate(start, months);
}

function createMeetings({file, nb, list, q, ApiError}) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS meeting (
      id INTEGER PRIMARY KEY, series INTEGER, organizer INTEGER NOT NULL, organizer_name TEXT NOT NULL,
      day TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, title TEXT NOT NULL, place TEXT NOT NULL,
      agenda TEXT NOT NULL, progress TEXT NOT NULL DEFAULT '', decisions TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'planned'
    );
    CREATE INDEX IF NOT EXISTS meeting_day_idx ON meeting(day);
    CREATE TABLE IF NOT EXISTS meeting_person (
      meeting_id INTEGER REFERENCES meeting(id), user_id INTEGER, name TEXT NOT NULL,
      response TEXT NOT NULL DEFAULT 'pending', present INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (meeting_id,user_id)
    );
    CREATE INDEX IF NOT EXISTS meeting_person_user_idx ON meeting_person(user_id, meeting_id);
    CREATE TABLE IF NOT EXISTS meeting_entry (
      id INTEGER PRIMARY KEY, meeting_id INTEGER REFERENCES meeting(id), author TEXT NOT NULL,
      body TEXT NOT NULL, created TEXT NOT NULL, task_id INTEGER
    );
    CREATE INDEX IF NOT EXISTS meeting_entry_meeting_idx ON meeting_entry(meeting_id,id);
    CREATE TABLE IF NOT EXISTS meeting_notice (
      id INTEGER PRIMARY KEY, meeting_id INTEGER REFERENCES meeting(id), user_id INTEGER NOT NULL,
      title TEXT NOT NULL, body TEXT NOT NULL, due INTEGER NOT NULL, reminder INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS meeting_notice_due_idx ON meeting_notice(due);
  `);
  // Existing deployments use this service-owned SQLite database. Add only
  // additive schema and preserve the organizer's historic protocol permissions.
  if (!db.prepare('PRAGMA table_info(meeting)').all().some(column => column.name === 'protocol_owner')) {
    db.exec('ALTER TABLE meeting ADD COLUMN protocol_owner INTEGER');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS meeting_personal_protocol (
      meeting_id INTEGER NOT NULL REFERENCES meeting(id), author_id INTEGER NOT NULL,
      author_name TEXT NOT NULL, body TEXT NOT NULL, updated TEXT NOT NULL,
      PRIMARY KEY (meeting_id, author_id)
    );
    CREATE TABLE IF NOT EXISTS meeting_protocol_audit (
      id INTEGER PRIMARY KEY, meeting_id INTEGER NOT NULL REFERENCES meeting(id),
      actor_id INTEGER NOT NULL, actor_name TEXT NOT NULL, action TEXT NOT NULL,
      previous_owner INTEGER, new_owner INTEGER, created TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS meeting_protocol_audit_idx ON meeting_protocol_audit(meeting_id,id);
  `);
  if (!db.prepare('PRAGMA table_info(meeting_notice)').all().some(column => column.name === 'entry_id')) db.exec('ALTER TABLE meeting_notice ADD COLUMN entry_id INTEGER');
  if (!db.prepare('PRAGMA table_info(meeting_notice)').all().some(column => column.name === 'slot_at')) db.exec('ALTER TABLE meeting_notice ADD COLUMN slot_at INTEGER');
  let sendingReminderMeeting = null;
  db.exec(`CREATE TABLE IF NOT EXISTS meeting_attachment (
    entry_id INTEGER PRIMARY KEY REFERENCES meeting_entry(id), name TEXT NOT NULL, mime TEXT NOT NULL,
    size INTEGER NOT NULL, content BLOB NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS meeting_reminder_slot (
    meeting_id INTEGER NOT NULL REFERENCES meeting(id), user_id INTEGER NOT NULL, scheduled_at INTEGER NOT NULL,
    PRIMARY KEY(meeting_id,user_id,scheduled_at)
  ); CREATE TABLE IF NOT EXISTS meeting_notice_migration (version INTEGER PRIMARY KEY);`);
  const query = sql => db.prepare(sql);
  const fail = (status, message) => { throw new ApiError(status, message); };
  const id = value => Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
  const ownerId = value => (typeof value === 'number' || (typeof value === 'string' && /^[1-9]\d*$/.test(value))) ? id(value) : 0;
  const canCreate = user => (user.isDirector || user.isAdmin) && !user.readOnly && !user.crmReadOnly;
  const canWrite = user => !user.readOnly && !user.crmReadOnly;
  const canManage = (user, meeting) => !!(canCreate(user) && (user.isAdmin || Number(user.id) === meeting.organizer));
  const protocolOwner = meeting => meeting.protocol_owner || meeting.organizer;
  const canProtocol = (user, meeting) => canManage(user, meeting) || Number(user.id) === meeting.protocol_owner;
  const canTask = (user, meeting, roster) => user.isAdmin || Number(user.id) === meeting.organizer || roster.some(person => person.user_id === Number(user.id));
  const canPersonal = (user, meeting, roster) => Number(user.id) === meeting.organizer || roster.some(person => person.user_id === Number(user.id));
  function audit(meeting, user, action, previous = null, next = null) {
    query('INSERT INTO meeting_protocol_audit(meeting_id,actor_id,actor_name,action,previous_owner,new_owner,created) VALUES (?,?,?,?,?,?,?)')
      .run(meeting.id, Number(user.id), user.name, action, previous, next, new Date().toISOString());
  }
  function text(value, max, required = false) {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) fail(400, 'Проверьте заполнение полей');
    return value.trim();
  }
  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  const people = meetingId => query('SELECT user_id,name,response,present FROM meeting_person WHERE meeting_id=? ORDER BY name').all(meetingId);
  function visible(user, meetingId) {
    const meeting = query(`SELECT m.* FROM meeting m WHERE m.id=? AND (?=1 OR m.organizer=? OR EXISTS
      (SELECT 1 FROM meeting_person p WHERE p.meeting_id=m.id AND p.user_id=?))`).get(id(meetingId), Number(user.isAdmin), Number(user.id), Number(user.id));
    if (!meeting) fail(404, 'Совещание не найдено');
    return meeting;
  }
  function enqueue(meeting, ids, title, body, due = Date.now(), reminder = 0, entryId = null) {
    const insert = query('INSERT INTO meeting_notice(meeting_id,user_id,title,body,due,reminder,entry_id,slot_at) VALUES (?,?,?,?,?,?,?,?)');
    for (const recipient of new Set(ids)) insert.run(meeting.id, recipient, title, body, due, reminder, entryId, reminder ? due : null);
  }
  // Slot reservation and queued delivery are committed together; the durable
  // slot is retained after successful delivery, preventing replay on restart.
  function reminders(meeting, ids, now = Date.now()) {
    const starts = Date.parse(meeting.day+'T'+meeting.start+':00+03:00');
    const morning = Date.parse(meeting.day+'T09:00:00+03:00');
    const hour = starts-60*60000;
    const slots = new Map([[morning,'Совещание сегодня'],[hour,'Совещание через час']]);
    for (const [at,title] of slots) {
      if (!Number.isFinite(at) || at<=now || at>=starts) continue;
      for (const recipient of new Set(ids)) {
        const reserved = query('INSERT OR IGNORE INTO meeting_reminder_slot(meeting_id,user_id,scheduled_at) VALUES (?,?,?)').run(meeting.id,recipient,at);
        if (reserved.changes) enqueue(meeting,[recipient],title,meeting.title+' · '+meeting.day+' '+meeting.start+' МСК',at,1);
      }
    }
  }
  // One migration switches old 30-minute queues to future 09:00/60-minute slots.
  // Do not generate any historical or creation alert while upgrading.
  transaction(() => {
    if (!query('SELECT version FROM meeting_notice_migration WHERE version=2').get()) {
      query('DELETE FROM meeting_notice WHERE reminder=1').run();
      query('INSERT INTO meeting_notice_migration(version) VALUES(2)').run();
    }
    // Older v2 rows have no immutable slot timestamp; infer it from the stored
    // reminder title and the occurrence date (retry due may have moved).
    for (const row of query(`SELECT n.id,n.title,m.day,m.start FROM meeting_notice n JOIN meeting m ON m.id=n.meeting_id WHERE n.reminder=1 AND n.slot_at IS NULL`).all()) {
      const slot = row.title === 'Совещание сегодня' ? Date.parse(row.day+'T09:00:00+03:00') : Date.parse(row.day+'T'+row.start+':00+03:00')-3600000;
      if (Number.isFinite(slot)) query('UPDATE meeting_notice SET slot_at=? WHERE id=?').run(slot,row.id);
    }
    const now=Date.now();
    for (const meeting of query("SELECT id,organizer,title,day,start FROM meeting WHERE status='planned' AND day>=?").all(new Date(now+3*3600000).toISOString().slice(0,10))) {
      reminders(meeting,[meeting.organizer,...people(meeting.id).map(p=>p.user_id)],now);
    }
  });
  function detail(user, meetingId) {
    const meeting = visible(user, meetingId);
    const roster = people(meeting.id);
    const permittedProtocol = canProtocol(user, meeting);
    meeting.protocol_owner = protocolOwner(meeting);
    return {
      protocolOwnerName: meeting.protocol_owner === meeting.organizer ? meeting.organizer_name : roster.find(p => p.user_id === meeting.protocol_owner)?.name,
      canTask: !!canTask(user, meeting, roster), canProtocol: permittedProtocol, canPersonal: canPersonal(user, meeting, roster),
      personalProtocols: query('SELECT author_id,author_name,body,updated FROM meeting_personal_protocol WHERE meeting_id=? ORDER BY author_name,author_id').all(meeting.id),
      protocolAudit: query('SELECT * FROM (SELECT id,actor_id,actor_name,action,previous_owner,new_owner,created FROM meeting_protocol_audit WHERE meeting_id=? ORDER BY id DESC LIMIT 200) ORDER BY id').all(meeting.id),
      meeting, currentUserId: Number(user.id), people: roster, canManage: canManage(user, meeting), canWrite: canWrite(user),
      entries: query(`SELECT e.*,a.name AS file_name,a.size AS file_size FROM (SELECT id,author,body,created,task_id FROM meeting_entry
        WHERE meeting_id=? ORDER BY id DESC LIMIT 200) e LEFT JOIN meeting_attachment a ON a.entry_id=e.id ORDER BY e.id`).all(meeting.id)
        .map(({file_name,file_size,...entry})=>({...entry,...(file_name?{file:{name:file_name,size:file_size,url:'/rqsvc/meetings/'+meeting.id+'/files/'+entry.id}}:{})}))
    };
  }
  async function create(user, input) {
    if (!canCreate(user)) fail(403, 'Назначать совещания может директор или администратор');
    const title = text(input.title, 180, true), place = text(input.place || '', 500), agenda = text(input.agenda || '', 8000);
    const {day, start, end} = input;
    const count = input.months == null ? 1 : Number(input.months);
    const repeat = input.repeat ?? (count > 1 ? 'monthly' : 'no');
    const repeats = ['no', 'daily', 'weekly', 'biweekly', 'monthly', 'quarterly'];
    if (!Number.isFinite(dateValue(day)) || !TIME.test(start || '') || !TIME.test(end || '') || start >= end ||
        !Number.isInteger(count) || count < 1 || count > 24 || !repeats.includes(repeat) || (repeat === 'no' && count !== 1)) fail(400, 'Проверьте дату, время и число повторений');
    if (Date.parse(day + 'T' + start + ':00+03:00') <= Date.now()) fail(400, 'Выберите время в будущем');
    if (!Array.isArray(input.people) || !input.people.length || input.people.length > 50 || input.people.some(value => !id(value))) {
      fail(400, 'Выберите от одного до 50 участников');
    }
    const ids = [...new Set(input.people.map(id))];
    // Pre-existing mobile clients do not include protocolOwner. Only omission
    // uses the authenticated organizer, never explicit empty/invalid values.
    const owner = Object.hasOwn(input, 'protocolOwner') ? ownerId(input.protocolOwner) : Number(user.id);
    if (!owner || (owner !== Number(user.id) && !ids.includes(owner))) fail(400, 'Выберите ответственного за протокол из участников или организатора');
    const users = await list('users', '&fields=id,nickname,username&filter=' + q({id: {$in: ids}}));
    if (!Array.isArray(users) || users.length !== ids.length) fail(400, 'Один из участников недоступен');
    return transaction(() => {
      let first;
      for (let offset = 0; offset < count; offset++) {
        const occurrence = occurrenceDate(day, offset, repeat);
        const result = query(`INSERT INTO meeting(series,organizer,organizer_name,day,start,end,title,place,agenda,protocol_owner)
          VALUES (?,?,?,?,?,?,?,?,?,?)`).run(count > 1 ? first || null : null, Number(user.id), user.name, occurrence, start, end, title, place, agenda, owner);
        const meeting = {id: Number(result.lastInsertRowid)};
        audit(meeting, user, 'assign', null, owner);
        if (!first) {
          first = meeting.id;
          if (count > 1) query('UPDATE meeting SET series=? WHERE id=?').run(first, first);
        }
        const add = query('INSERT INTO meeting_person(meeting_id,user_id,name) VALUES (?,?,?)');
        for (const person of users) add.run(meeting.id, id(person.id), person.nickname || person.username || '#' + person.id);
        const scheduled = {...meeting,title,day:occurrence,start};
        const recipients = [...ids,Number(user.id)];
        if (offset === 0) enqueue(scheduled, recipients, count > 1 ? 'Новая серия совещаний' : 'Новое совещание', title+' · '+occurrence+' '+start+' МСК');
        reminders(scheduled,recipients);
      }
      return {id: first};
    });
  }
  async function action(user, input, createTask) {
    if (!input || typeof input !== 'object') fail(400, 'Некорректный запрос');
    if (!canWrite(user) && !['task','protocol','personalProtocol'].includes(input.action)) fail(403, 'Доступ только для чтения');
    if (input.action === 'create') return create(user, input);
    const meeting = visible(user, input.id);
    const actor = Number(user.id);
    const roster = people(meeting.id);
    const addEntry = (body, taskId = null) => query('INSERT INTO meeting_entry(meeting_id,author,body,created,task_id) VALUES (?,?,?,?,?)')
      .run(meeting.id, user.name, body, new Date().toISOString(), taskId);
    if (input.action === 'comment' || input.action === 'commentWithFile') {
      const file=input.action === 'commentWithFile'?validateMeetingFile(input.file,ApiError):null;
      const body = text(input.body, 8000, !file);
      transaction(() => {
        if (file) {
          const used=query('SELECT COALESCE(SUM(a.size),0) AS size FROM meeting_attachment a JOIN meeting_entry e ON e.id=a.entry_id WHERE e.meeting_id=?').get(meeting.id).size;
          if (used+file.bytes.length>MEETING_FILE_QUOTA) fail(409,'Лимит вложений совещания исчерпан');
        }
        const entryId = Number(addEntry(body).lastInsertRowid);
        if(file) query('INSERT INTO meeting_attachment(entry_id,name,mime,size,content) VALUES (?,?,?,?,?)').run(entryId,file.name,file.mime,file.bytes.length,file.bytes);
        enqueue(meeting, [meeting.organizer, ...roster.map(person => person.user_id)].filter(value => value !== actor),
          'Обсуждение совещания', meeting.title + ' · ' + user.name + ': ' + (body || 'Вложение: '+file.name).slice(0, 200), Date.now(), 0, entryId);
      });
    } else if (input.action === 'response') {
      if (!['yes', 'no', 'maybe'].includes(input.response) || meeting.status !== 'planned') fail(400, 'Ответ недоступен');
      const member = roster.find(person => person.user_id === actor);
      if (!member) fail(403, 'Ответить могут приглашённые');
      if (member.response !== input.response) transaction(() => {
        query('UPDATE meeting_person SET response=? WHERE meeting_id=? AND user_id=?').run(input.response, meeting.id, actor);
        const responses = {yes:'Приду', no:'Не приду', maybe:'Под вопросом'};
        if (actor !== meeting.organizer) enqueue(meeting, [meeting.organizer], 'Ответ на приглашение',
          meeting.title + ' · ' + user.name + ': ' + responses[input.response]);
      });
    } else if (input.action === 'personalProtocol') {
      if (!canPersonal(user, meeting, roster)) fail(403, 'Личный протокол доступен участникам и организатору');
      if (meeting.status === 'cancelled') fail(409, 'Совещание отменено');
      const body = text(input.body ?? '', 8000);
      if (input.author_id != null || input.authorId != null) fail(400, 'Можно редактировать только свой протокол');
      transaction(() => {
        const previous = query('SELECT body FROM meeting_personal_protocol WHERE meeting_id=? AND author_id=?').get(meeting.id, actor);
        if (previous?.body === body || (!previous && !body)) return;
        query(`INSERT INTO meeting_personal_protocol(meeting_id,author_id,author_name,body,updated) VALUES (?,?,?,?,?)
          ON CONFLICT(meeting_id,author_id) DO UPDATE SET body=excluded.body,author_name=excluded.author_name,updated=excluded.updated`)
          .run(meeting.id, actor, user.name, body, new Date().toISOString());
        audit(meeting, user, 'personal');
      });
    } else {
      if (input.action === 'task' ? !canTask(user, meeting, roster) : input.action === 'protocol' ? !canProtocol(user, meeting) : !canManage(user, meeting)) fail(403, 'Изменять совещание может организатор или администратор');
      if (meeting.status === 'cancelled') fail(409, 'Совещание отменено');
      if (input.action === 'joinSelf') {
        if (meeting.status !== 'planned') fail(409, 'Добавиться можно только к запланированному совещанию');
        if (input.person != null || input.user_id != null) fail(400, 'Можно добавить только себя');
        transaction(() => {
          const members = people(meeting.id);
          if (members.some(person => person.user_id === actor)) return;
          if (members.length >= 50) fail(409, 'Можно выбрать до 50 участников');
          query('INSERT INTO meeting_person(meeting_id,user_id,name) VALUES (?,?,?)').run(meeting.id, actor, user.name);
          if (actor !== meeting.organizer) enqueue(meeting,[actor],'Новое совещание',meeting.title+' · '+meeting.day+' '+meeting.start+' МСК');
          reminders(meeting,[actor]);
        });
      } else if (input.action === 'addParticipant') {
        if (meeting.status !== 'planned') fail(409, 'Добавлять участников можно только к запланированному совещанию');
        const participant = ownerId(input.person);
        if (!participant) fail(400, 'Выберите сотрудника');
        if (roster.some(person => person.user_id === participant)) return detail(user, meeting.id);
        const users = await list('users', '&fields=id,nickname,username&filter=' + q({id:{$in:[participant]}}));
        const person = Array.isArray(users) && users.find(row => id(row.id) === participant);
        if (!person) fail(400, 'Сотрудник недоступен');
        transaction(() => {
          const fresh = visible(user, meeting.id);
          if (!canManage(user, fresh)) fail(403, 'Изменять совещание может организатор или администратор');
          if (fresh.status !== 'planned') fail(409, 'Совещание больше не запланировано');
          const members = people(meeting.id);
          if (members.some(row => row.user_id === participant)) return;
          if (members.length >= 50) fail(409, 'Можно выбрать до 50 участников');
          query('INSERT INTO meeting_person(meeting_id,user_id,name) VALUES (?,?,?)').run(meeting.id, participant, person.nickname || person.username || '#' + participant);
          if (participant !== fresh.organizer) enqueue(fresh,[participant],'Новое совещание',fresh.title+' · '+fresh.day+' '+fresh.start+' МСК');
          reminders(fresh,[participant]);
        });
      } else if (input.action === 'reschedule') {
        if (meeting.status !== 'planned') fail(409, 'Перенести можно только запланированное совещание');
        const {day,start,end}=input;
        if (!Number.isFinite(dateValue(day)) || !TIME.test(start || '') || !TIME.test(end || '') || start>=end) fail(400,'Проверьте дату и время');
        if (meeting.day===day && meeting.start===start && meeting.end===end) return detail(user,meeting.id);
        if (Date.parse(day+'T'+start+':00+03:00')<=Date.now()) fail(400,'Выберите время в будущем');
        if (sendingReminderMeeting===meeting.id) fail(409,'Отправляется напоминание. Повторите перенос через несколько секунд');
        transaction(() => {
          // Release the reserved slots of unsent pending queue rows only. A sent
          // slot stays in the ledger if the meeting returns to its former time.
          query(`DELETE FROM meeting_reminder_slot WHERE meeting_id=? AND EXISTS (SELECT 1 FROM meeting_notice n WHERE n.meeting_id=meeting_reminder_slot.meeting_id AND n.user_id=meeting_reminder_slot.user_id AND n.slot_at=meeting_reminder_slot.scheduled_at AND n.reminder=1)`).run(meeting.id);
          query('DELETE FROM meeting_notice WHERE meeting_id=? AND reminder=1').run(meeting.id);
          query('UPDATE meeting SET day=?,start=?,end=? WHERE id=?').run(day,start,end,meeting.id);
          const updated={...meeting,day,start,end}, recipients=[meeting.organizer,...roster.map(p=>p.user_id)];
          reminders(updated,recipients);
          enqueue(updated,recipients,'Совещание перенесено',meeting.title+' · '+meeting.day+' '+meeting.start+'–'+meeting.end+' → '+day+' '+start+'–'+end+' МСК');
        });
      } else if (input.action === 'protocolOwner') {
        const owner = ownerId(input.protocolOwner);
        if (!owner || (owner !== meeting.organizer && !roster.some(person => person.user_id === owner))) fail(400, 'Выберите ответственного за протокол из участников или организатора');
        transaction(() => {
          if (owner === meeting.protocol_owner) return;
          query('UPDATE meeting SET protocol_owner=? WHERE id=?').run(owner, meeting.id);
          audit(meeting, user, 'assign', protocolOwner(meeting), owner);
        });
      } else if (input.action === 'protocol') {
        const progress = text(input.progress || '', 8000), decisions = text(input.decisions || '', 8000);
        if (!Array.isArray(input.present) || input.present.length > 50 || input.present.some(value => !roster.some(person => person.user_id === id(value)))) {
          fail(400, 'Проверьте список присутствовавших');
        }
        transaction(() => {
          query("UPDATE meeting SET progress=?,decisions=?,status='done' WHERE id=?").run(progress, decisions, meeting.id);
          const update = query('UPDATE meeting_person SET present=? WHERE meeting_id=? AND user_id=?');
          for (const person of roster) update.run(Number(input.present.some(value => id(value) === person.user_id)), meeting.id, person.user_id);
          query('DELETE FROM meeting_notice WHERE meeting_id=? AND reminder=1').run(meeting.id);
          const attendanceChanged = roster.some(person => Boolean(person.present) !== input.present.some(value => id(value) === person.user_id));
          if (meeting.status !== 'done' || progress !== meeting.progress || decisions !== meeting.decisions || attendanceChanged) {
            audit(meeting, user, 'master');
            enqueue(meeting, [meeting.organizer, ...roster.map(person => person.user_id)].filter(value => value !== actor), 'Итоги совещания', meeting.title);
          }
        });
      } else if (input.action === 'cancel') {
        if (meeting.status !== 'planned') fail(409, 'Совещание уже проведено');
        transaction(() => {
          const wholeSeries = input.series === true && meeting.series;
          const occurrences = wholeSeries ? query(`SELECT * FROM meeting WHERE series=? AND organizer=?
            AND day>=? AND status='planned' ORDER BY day,start,id`).all(meeting.series, meeting.organizer, meeting.day) : [meeting];
          const recipients = new Set([actor]);
          for (const occurrence of occurrences) {
            query("UPDATE meeting SET status='cancelled' WHERE id=?").run(occurrence.id);
            query('DELETE FROM meeting_notice WHERE meeting_id=? AND reminder=1').run(occurrence.id);
            // Each recipient gets the earliest cancelled occurrence they can actually open.
            for (const recipient of [occurrence.organizer, ...people(occurrence.id).map(person => person.user_id)]) {
              if (recipients.has(recipient)) continue;
              recipients.add(recipient);
              enqueue(occurrence, [recipient], 'Совещание отменено', occurrence.title +
                (wholeSeries ? ' · отменены встречи серии с ' : ' · ') + occurrence.day + ' ' + occurrence.start + ' МСК');
            }
          }
        });
      } else if (input.action === 'task') {
        const person = roster.find(row => row.user_id === id(input.person) && row.present);
        if (!person || meeting.status !== 'done') fail(400, 'Сначала отметьте присутствовавших в протоколе');
        const title = text(input.title, 180, true), due = input.due || null;
        if (due && !Number.isFinite(dateValue(due))) fail(400, 'Проверьте срок задачи');
        const task = await createTask({
          title, description: 'По итогам совещания «' + meeting.title + '» · ' + meeting.day + '\n' + PAGE + '?meeting=' + meeting.id,
          kind: 'Общая', urgency: 'normal', due_date: due, status: 'new', due_moved: 0, source: 'crm',
          author_id: actor, author_name: user.name, controller_id: actor, controller_name: user.name,
          executor_id: person.user_id, executor_name: person.name
        });
        if (!id(task?.id)) fail(502, 'CRM не вернула номер задачи');
        await nb('POST', 'crm_task_events:create', {
          task_id: task.id, author_id: actor, author_name: user.name, kind: 'create',
          text: 'Поставил задачу по итогам совещания «' + meeting.title + '»'
        }).catch(() => console.error('meeting task history unavailable'));
        transaction(() => {
          addEntry('Задача для ' + person.name + ': ' + title, task.id);
          if (person.user_id !== actor) enqueue(meeting, [person.user_id], 'Задача по совещанию', title);
        });
      } else {
        fail(400, 'Неизвестное действие');
      }
    }
    return detail(user, meeting.id);
  }
  async function read(user, params) {
    if (params.get('id')) return detail(user, params.get('id'));
    if (params.has('people')) {
      if (!canCreate(user)) fail(403, 'Список участников доступен директору или администратору');
      const users = await list('users', '&fields=id,nickname,username');
      return {currentUserId: Number(user.id), people: users.map(person => ({
        id: person.id, name: person.nickname || person.username || '#' + person.id
      })).sort((a, b) => a.name.localeCompare(b.name, 'ru'))};
    }
    if (params.has('stats')) {
      const from = params.get('from') || '', to = params.get('to');
      if (!Number.isFinite(dateValue(to)) || (from && (!Number.isFinite(dateValue(from)) || from > to))) fail(400, 'Некорректный период');
      const visibility = `( ?=1 OR m.organizer=? OR EXISTS (SELECT 1 FROM meeting_person p WHERE p.meeting_id=m.id AND p.user_id=?) )`;
      const range = `m.day<=?${from ? ' AND m.day>=?' : ''}`;
      const args = [Number(user.isAdmin), Number(user.id), Number(user.id), to];
      if (from) args.push(from);
      const counts = query(`SELECT COUNT(*) AS total,
        SUM(CASE WHEN m.status='planned' THEN 1 ELSE 0 END) AS planned,
        SUM(CASE WHEN m.status='done' THEN 1 ELSE 0 END) AS done,
        SUM(CASE WHEN m.status='cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM meeting m WHERE ${visibility} AND ${range}`).get(...args);
      const upcoming = query(`SELECT COUNT(*) AS count FROM meeting m WHERE ${visibility} AND m.status='planned' AND m.day>=?`)
        .get(Number(user.isAdmin), Number(user.id), Number(user.id), to);
      const responses = query(`SELECT p.response,COUNT(*) AS count FROM meeting m JOIN meeting_person p ON p.meeting_id=m.id
        WHERE ${visibility} AND ${range} GROUP BY p.response`).all(...args);
      const days = query(`SELECT m.day,COUNT(*) AS total,
        SUM(CASE WHEN m.status='done' THEN 1 ELSE 0 END) AS done,
        SUM(CASE WHEN m.status='cancelled' THEN 1 ELSE 0 END) AS cancelled
        FROM meeting m WHERE ${visibility} AND ${range} GROUP BY m.day`).all(...args);
      const byDay = Object.fromEntries(days.map(row => [row.day, row]));
      const end = dateValue(to), monday = new Date(end);
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      const weeks = [];
      for (let i = 7; i >= 0; i--) {
        const start = new Date(monday); start.setUTCDate(start.getUTCDate() - i * 7);
        const weekFrom = start.toISOString().slice(0, 10), weekTo = new Date(start.getTime() + 6 * DAY_MS).toISOString().slice(0, 10);
        const totals = {total: 0, done: 0, cancelled: 0};
        for (let offset = 0; offset < 7; offset++) {
          const row = byDay[new Date(start.getTime() + offset * DAY_MS).toISOString().slice(0, 10)];
          if (row) for (const key of Object.keys(totals)) totals[key] += Number(row[key]) || 0;
        }
        weeks.push({from: weekFrom, to: weekTo, ...totals});
      }
      return {stats: {
        total: Number(counts.total) || 0, planned: Number(counts.planned) || 0, upcoming: Number(upcoming.count) || 0,
        done: Number(counts.done) || 0, cancelled: Number(counts.cancelled) || 0,
        responses: Object.fromEntries(['pending', 'yes', 'maybe', 'no'].map(key => [key, Number(responses.find(row => row.response === key)?.count) || 0])),
        weeks
      }};
    }
    const from = params.get('from'), to = params.get('to');
    const span = dateValue(to) - dateValue(from);
    if (!Number.isFinite(span) || span < 0 || span > 760 * DAY_MS) fail(400, 'Некорректный период');
    const rows = query(`SELECT m.id,m.series,m.day,m.start,m.end,m.title,m.place,m.status,p.response,m.organizer=?
      AS organized FROM meeting m LEFT JOIN meeting_person p ON p.meeting_id=m.id AND p.user_id=?
      WHERE m.day BETWEEN ? AND ? AND (?=1 OR m.organizer=? OR p.user_id IS NOT NULL) ORDER BY m.day,m.start,m.id`)
      .all(Number(user.id), Number(user.id), from, to, Number(user.isAdmin), Number(user.id));
    return {meetings: rows, canCreate: canCreate(user)};
  }
  let sending = false;
  async function deliver() {
    if (sending) return;
    sending = true;
    try {
      const notices = query(`SELECT n.* FROM meeting_notice n JOIN meeting m ON m.id=n.meeting_id
        WHERE n.due<=? ORDER BY n.due,n.id LIMIT 50`).all(Date.now());
      for (const selected of notices) {
        const notice=query('SELECT * FROM meeting_notice WHERE id=? AND due<=?').get(selected.id,Date.now());
        if (!notice) continue;
        if (notice.reminder) {
          const meeting = query('SELECT status,day,start,organizer FROM meeting WHERE id=?').get(notice.meeting_id);
          const member = query('SELECT response FROM meeting_person WHERE meeting_id=? AND user_id=?').get(notice.meeting_id,notice.user_id);
          const starts = Date.parse(meeting.day + 'T' + meeting.start + ':00+03:00');
          if (meeting.status !== 'planned' || starts <= Date.now() ||
              (notice.user_id !== meeting.organizer && !member)) {
            query('DELETE FROM meeting_notice WHERE id=?').run(notice.id);
            continue;
          }
          if (notice.title === 'Совещание через час' && starts-Date.now()<59*60000) notice.title='Совещание через '+Math.ceil((starts-Date.now())/60000)+' мин.';
        }
        try {
          if (notice.reminder) sendingReminderMeeting=notice.meeting_id;
          await nb('POST', 'task_notifications:create', {
            user_id: notice.user_id, title: notice.title, text: notice.body,
            url: PAGE + '?meeting=' + notice.meeting_id + (notice.entry_id ? '&comment=' + notice.entry_id : '')
          });
          query('DELETE FROM meeting_notice WHERE id=?').run(notice.id);
        } catch (error) {
          query('UPDATE meeting_notice SET due=? WHERE id=?').run(Date.now() + 60000, notice.id);
        } finally {sendingReminderMeeting=null;}
      }
    } finally { sending = false; }
  }
  // RTC probes repeat during negotiation. Never load messages, notes or the audit trail here.
  function callRoster(user, meetingId) {
    const actor = Number(user.id);
    if (!canWrite(user)) fail(404, 'Видеосовещание недоступно');
    const meeting = query(`SELECT id,organizer,organizer_name,title,status FROM meeting m WHERE id=? AND
      (organizer=? OR EXISTS (SELECT 1 FROM meeting_person p WHERE p.meeting_id=m.id AND p.user_id=?))`).get(id(meetingId), actor, actor);
    if (!meeting) fail(404, 'Видеосовещание недоступно');
    const roster = query('SELECT user_id,name FROM meeting_person WHERE meeting_id=?').all(meeting.id);
    return require('./meeting-call').meetingCallRoster(user,{meeting,people:roster,canWrite:true},ApiError);
  }
  function download(user, meetingId, entryId) {
    const meeting=visible(user,meetingId);
    const file=query('SELECT a.name,a.mime,a.size,a.content FROM meeting_attachment a JOIN meeting_entry e ON e.id=a.entry_id WHERE e.meeting_id=? AND e.id=?').get(meeting.id,id(entryId));
    if (!file) fail(404,'Вложение не найдено');
    return file;
  }
  return {read, action, deliver, callRoster, download};
}
module.exports = {createMeetings, monthlyDate, occurrenceDate};
