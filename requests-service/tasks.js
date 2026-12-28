'use strict';

function positiveId(value) {
  return Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;
}

const TASK_AUTHOR_ROLES = new Set(['root','admin','staff_basic','object_manager','chief_manager',
  'object_accountant','chief_accountant','document_clerk','property_agency','financial_accounting',
  'it_staff','company_director','company_director_readonly','crm_readonly','hr','aho','crm_test',
  'accounting_dept','legal_dept','rental_dept','n_safina_clerk','member','requests_control']);
function staffTaskAuthor(user) {
  return positiveId(user.id) && user.knowledgeAudiences?.some(role => TASK_AUTHOR_ROLES.has(role));
}

function participants(task) {
  return [task.author_id, task.executor_id, task.controller_id].map(positiveId);
}

function createTaskActions({nb, list, q, ApiError, seriesFile = '/app/knowledge/task-series.sqlite'}) {
  let series;

  async function event(user, task, kind, text, fileId) {
    await nb('POST', 'crm_task_events:create', {
      task_id: task.id, author_id: user.id, author_name: user.name,
      kind, text, file_id: fileId || null
    });
  }
  async function notify(user, task, ids, text) {
    await Promise.allSettled([...new Set(ids.map(positiveId))].filter(id => id && id !== Number(user.id)).map(id =>
      nb('POST', 'task_notifications:create', {
        user_id: id, title: 'Задача №' + task.id, text, url: '/admin/tskpage01?open=task:' + task.id
      })
    ));
  }
  return async function taskAction(user, input, asActor) {
    // Read-only roles gain only new task creation and its initial history/notice.
    if (user.readOnly && !(staffTaskAuthor(user) && (input?.action === 'series' ||
        (input?.action === 'event' && input.kind === 'create' && input.notifyCreated === true)))) {
      throw new ApiError(403, 'Доступ только для просмотра');
    }
    // Series creation and reopening use the active user's own NocoBase ACL, not
    // service-account write grants. The service records history and notices.
    if (['series', 'reopen'].includes(input?.action)) {
      // crmReadOnly protects the register, not tasks (see docs/deploy.md).
      // The active role and native collection ACL still apply.
      if (!positiveId(user.id) || (input.action === 'series' && !staffTaskAuthor(user)) || typeof asActor !== 'function') {
        throw new ApiError(403, 'Нет прав на изменение задачи');
      }
      if (input.action === 'series') {
        series ||= createSeries({file: seriesFile, list, q, ApiError, event, notify});
        return series(user, input, asActor);
      }
    }
    const id = positiveId(input?.id);
    if (!id || !['assign', 'observe', 'comment', 'event', 'close', 'reopen'].includes(input?.action)) throw new ApiError(400, 'Некорректное действие');
    const [task] = (await list('crm_tasks', '&filter=' + q({id}) + '&appends=observers')) || [];
    if (!task) throw new ApiError(404, 'Задача не найдена');
    const actor = Number(user.id), people = participants(task);
    const observers = (task.observers || []).map(person => positiveId(person.id));
    if (input.action === 'reopen') {
      const admin = user.isAdmin && (!input.role || ['admin','root'].includes(input.role));
      if (!admin && ![positiveId(task.author_id), positiveId(task.controller_id)].includes(actor)) {
        throw new ApiError(403, 'Вернуть задачу может постановщик или проверяющий');
      }
      const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
      if (!reason || reason.length > 2000) throw new ApiError(400, 'Укажите причину возврата (до 2000 знаков)');
      if (!['done', 'closed', 'cancelled'].includes(task.status) || input.status !== task.status) {
        throw new ApiError(409, 'Статус изменился. Обновите задачу');
      }
      const values = {status: 'in_work', closed_at: null, done_at: null, wait_reason: null};
      const filter = {id, status: task.status};
      if (!admin) filter[positiveId(task.author_id) === actor ? 'author_id' : 'controller_id'] = actor;
      const updated = await asActor('POST', 'crm_tasks:update?filter=' + q(filter), values);
      if (!updated?.some(row => Number(row.id) === id && row.status === values.status)) {
        throw new ApiError(409, 'Статус изменился. Обновите задачу');
      }
      await event(user, task, 'status', 'Вернул в работу: ' + reason);
      await notify(user, task, [task.executor_id], 'Вернули в работу: ' + reason);
      return values;
    }
    if (input.action === 'close') {
      if (!user.isDirector) throw new ApiError(403, 'Закрыть задачу этим действием может директор');
      if (!['new', 'in_work', 'waiting', 'done'].includes(task.status)) {
        throw new ApiError(409, 'Задача уже закрыта');
      }
      const now = new Date().toISOString();
      const values = {status: 'closed', closed_at: now, done_at: task.done_at || now, wait_reason: null};
      const updated = await nb('POST', 'crm_tasks:update?filterByTk=' + id + '&filter=' + q({status: task.status}), values);
      if (!updated?.some(row => row.status === 'closed')) throw new ApiError(409, 'Не удалось закрыть задачу');
      await event(user, task, 'status', 'Закрыл задачу');
      await notify(user, task, [...people, ...observers], 'Задача закрыта: ' + task.title);
      return values;
    }
    if (input.action === 'comment' || input.action === 'event') {
      const comment = input.action === 'comment';
      if (!people.includes(actor) && !(comment && observers.includes(actor)) && !user.isAdmin) {
        throw new ApiError(403, 'Нет доступа к задаче');
      }
      const kind = comment ? 'comment' : input.kind;
      if (!comment && !['create', 'status', 'due', 'edit'].includes(kind)) throw new ApiError(400, 'Некорректное событие');
      const notifyCreated = input.notifyCreated === true;
      if (notifyCreated && (kind !== 'create' || !staffTaskAuthor(user) || positiveId(task.author_id) !== actor || task.status !== 'new')) {
        throw new ApiError(403, 'Уведомить о новой задаче может только её постановщик');
      }
      const text = typeof input.text === 'string' ? input.text.trim() : '';
      const file = input.fileId == null ? null : positiveId(input.fileId);
      if ((!text && !file) || text.length > 16000 || (input.fileId != null && !file)) throw new ApiError(400, 'Некорректное сообщение');
      if (file) {
        const owned = await list('attachments', '&fields=id&filter=' + q({id: file, createdById: actor}));
        if (!owned?.length) throw new ApiError(403, 'Файл недоступен');
      }
      await event(user, task, kind, text || 'Файл', file);
      if (comment) await notify(user, task, [...people, ...observers], user.name + ': ' + (text || 'приложил файл').slice(0, 300));
      if (notifyCreated) {
        const executor = positiveId(task.executor_id), controller = positiveId(task.controller_id);
        await notify(user, task, [executor], 'Новая задача: ' + task.title);
        if (controller !== executor) await notify(user, task, [controller], 'Вы проверяете: ' + task.title);
        await notify(user, task, observers.filter(id => id !== executor && id !== controller), 'Вы наблюдаете: ' + task.title);
      }
      return {};
    }
    if (positiveId(task.author_id) !== actor) throw new ApiError(403, 'Изменить участников может только постановщик');
    if (['closed', 'cancelled'].includes(task.status)) throw new ApiError(409, 'Задача уже закрыта');
    if (input.action === 'observe') {
      if (!Array.isArray(input.users) || input.users.length > 50 || input.users.some(value => !positiveId(value))) {
        throw new ApiError(400, 'Некорректный список наблюдателей');
      }
      const ids = [...new Set(input.users.map(positiveId))].filter(id => !observers.includes(id));
      if (!ids.length) return {};
      const users = await list('users', '&fields=id,nickname,username&filter=' + q({id: {$in: ids}}));
      if (!users || users.length !== ids.length) throw new ApiError(400, 'Наблюдатель не найден');
      await nb('POST', 'crm_tasks/' + task.id + '/observers:add', ids);
      await event(user, task, 'edit', 'Добавил наблюдателей: ' + users.map(u => u.nickname || u.username).join(', '));
      await notify(user, task, ids, 'Вас добавили наблюдателем: ' + task.title);
      return {};
    }
    const key = typeof input.person === 'string' && /^([ue])([1-9]\d*)$/.exec(input.person);
    const personId = key && positiveId(key[2]);
    if (!personId) throw new ApiError(400, 'Выберите исполнителя');
    let executorId = null, name;
    if (key[1] === 'e') {
      const [employee] = (await list('crm_employees', '&filter=' + q({id: personId}))) || [];
      if (employee && employee.status !== 'fired') {
        executorId = positiveId(employee.user_id);
        name = employee.full_name;
      }
    } else {
      const [account] = (await list('users', '&fields=id,nickname,username&filter=' + q({id: personId}))) || [];
      if (account) {
        executorId = personId;
        name = account.nickname || account.username;
      }
    }
    if (!name) throw new ApiError(400, 'Исполнитель не найден');
    if (executorId === positiveId(task.executor_id) && (executorId || name === task.executor_name)) return {};
    await nb('POST', 'crm_tasks:update?filterByTk=' + task.id, {executor_id: executorId, executor_name: name});
    await event(user, task, 'assign', 'Передал: ' + (task.executor_name || '—') + ' → ' + name);
    await notify(user, task, [executorId], 'Вам передана задача: ' + task.title);
    return {};
  };
}

// Dates are dateOnly values just like crm_tasks.due_date. Every monthly
// occurrence is calculated from the original day, not the shortened February.
function createSeries({file, list, q, ApiError, event, notify}) {
  const {DatabaseSync} = require('node:sqlite');
  const {createHash} = require('node:crypto');
  const {occurrenceDate} = require('./meetings');
  const db = new DatabaseSync(file);
  // Only opaque request IDs, hashes and progress go here, never the task text,
  // user credentials or attachment contents. Same persistent volume as meetings.
  db.exec(`
    PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS task_series (
      actor INTEGER NOT NULL, request TEXT NOT NULL, digest TEXT NOT NULL,
      completed INTEGER NOT NULL DEFAULT 0, pending INTEGER, first_id INTEGER,
      notified INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(actor,request)
    );
  `);
  const query = sql => db.prepare(sql);
  const active = new Set();
  return async function series(user, input, asActor) {
    const {repeat, count, key, task, fileId} = input;
    const owner = Number(user.id);
    const day = task?.due_date;
    if (typeof key !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(key) ||
        !['daily','weekly','biweekly','monthly','quarterly'].includes(repeat) ||
        !Number.isInteger(count) || count < 2 || count > 24 ||
        typeof day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        new Date(day + 'T00:00:00Z').toISOString().slice(0, 10) !== day || occurrenceDate(day, count - 1, repeat) > '2099-12-31') {
      throw new ApiError(400, 'Проверьте срок и число задач (от 2 до 24), последний срок не позже 31.12.2099', 'seriesInput');
    }
    if (typeof task.title !== 'string' || !task.title.trim() || task.title.length > 255 ||
        typeof task.executor_name !== 'string' || !task.executor_name.trim() ||
        !positiveId(task.controller_id) || !Array.isArray(task.observers) || task.observers.length > 50 ||
        task.observers.some(id => !positiveId(id)) || (fileId != null && !positiveId(fileId)) ||
        [task.executor_id, task.contract_id, task.employee_id].some(id => id != null && !positiveId(id)) ||
        ['description','kind','urgency','controller_name','object_name'].some(field => task[field] != null && typeof task[field] !== 'string')) {
      throw new ApiError(400, 'Проверьте поля задачи', 'seriesInput');
    }
    const values = {
      title:task.title.trim(), description:task.description, kind:task.kind, urgency:task.urgency,
      status:'new', due_moved:0, author_id:owner, author_name:user.name,
      executor_id:positiveId(task.executor_id), executor_name:task.executor_name,
      controller_id:positiveId(task.controller_id), controller_name:task.controller_name,
      object_name:task.object_name, contract_id:positiveId(task.contract_id), employee_id:positiveId(task.employee_id),
      observers:[...new Set(task.observers.map(positiveId))]
    };
    const pair = [owner, key];
    const mutex = owner + ':' + key;
    if (active.has(mutex)) throw new ApiError(409, 'Серия уже сохраняется. Повторите через минуту');
    active.add(mutex);
    try {
      if (fileId && !(await list('attachments', '&fields=id&filter=' + q({id:fileId, createdById:owner})))?.length) {
        throw new ApiError(403, 'Файл недоступен');
      }
      const digest = createHash('sha256').update(JSON.stringify([input.role, values, day, repeat, count, fileId])).digest('hex');
      query('INSERT OR IGNORE INTO task_series(actor,request,digest) VALUES (?,?,?)').run(...pair, digest);
      const read = () => query('SELECT * FROM task_series WHERE actor=? AND request=?').get(...pair);
      if (read().digest !== digest) throw new ApiError(409, 'Параметры уже отправленной серии изменились');
      for (let state = read(); state.completed < count; state = read()) {
        const pos = state.completed + 1;
        const source = 'crm:series:' + repeat + ':' + pos + ':' + count + ':' + key;
        const due_date = occurrenceDate(day, pos - 1, repeat);
        let id = state.pending;
        if (id === null) {
          // Reserve the slot BEFORE requesting a create. A lost response must
          // not turn a retry into a second insert, even across a service restart.
          const lock = query('UPDATE task_series SET pending=0 WHERE actor=? AND request=? AND pending IS NULL AND completed=?')
            .run(...pair, state.completed);
          if (!lock.changes) throw new ApiError(409, 'Серия уже сохраняется');
          try {
            const row = await asActor('POST', 'crm_tasks:create', {...values, due_date, source});
            id = positiveId(row?.id);
            if (!id) throw new ApiError(502, 'CRM не подтвердила создание задачи');
          } catch (error) {
            // A definite refusal did not commit. Ambiguous results are reconciled
            // against the actor's visible rows on retry instead of blindly posting.
            if ([400,401,403,422].includes(error.status)) {
              query('UPDATE task_series SET pending=NULL WHERE actor=? AND request=? AND pending=0').run(...pair);
            }
            throw new ApiError(error.status || 502, 'Создано ' + state.completed + ' из ' + count + '. Проверьте доступ и повторите отправку из этой формы');
          }
        } else if (id === 0) {
          const rows = await asActor('GET', 'crm_tasks:list?paginate=false&fields=id,source,author_id&filter=' + q({source,author_id:owner}));
          if (rows?.length !== 1 || rows[0].source !== source || Number(rows[0].author_id) !== owner || !positiveId(rows[0].id)) {
            throw new ApiError(409, 'Не удалось подтвердить задачу ' + pos + ' из ' + count + '. Проверьте серию в списке, не создавайте её повторно');
          }
          id = Number(rows[0].id);
        }
        const checkpoint = query('UPDATE task_series SET pending=?,first_id=COALESCE(first_id,?) WHERE actor=? AND request=? AND completed=? AND pending IN (0,?)')
          .run(id,id,...pair,state.completed,id);
        if (!checkpoint.changes) throw new ApiError(409, 'Серия уже сохраняется');
        const text = 'Поставил задачу · ' + pos + ' из ' + count + (fileId ? ', приложил файл' : '');
        // If a write to the timeline was interrupted, first check if it landed.
        const existing = state.pending != null && await asActor('GET', 'crm_task_events:list?fields=id&filter=' +
          q({task_id:id,author_id:owner,kind:'create'}));
        if (!existing?.length) await event(user, {id}, 'create', text, fileId);
        query('UPDATE task_series SET pending=NULL, completed=? WHERE actor=? AND request=? AND pending=?').run(pos, ...pair, id);
      }
      const first = read().first_id;
      if (query('UPDATE task_series SET notified=1 WHERE actor=? AND request=? AND notified=0').run(...pair).changes) {
        await notify(user, {id:first}, [values.executor_id, values.controller_id, ...values.observers],
          'Новая серия задач (' + count + '): ' + values.title);
      }
      return {id:first, count};
    } finally { active.delete(mutex); }
  };
}

module.exports = { createTaskActions };
