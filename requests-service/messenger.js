'use strict';

const { createHmac } = require('node:crypto');
const reactionEmoji = Object.freeze(['👍','❤️','😂','😮','😢','🔥']);

const memberFields = ['id', 'user_id', 'conversation_id', 'last_read_at', 'joined_at'];
const messageFields = ['id', 'conversation_id', 'author_id', 'message', 'attachment_id', 'created_at'];
const personFields = ['id', 'nickname', 'username'];
const attachmentFields = ['id', 'url', 'title', 'filename', 'extname', 'mimetype', 'size'];
const TOMBSTONE = '::deleted:';
const conversationFields = ['id', 'name', 'is_group', 'created_by_id', 'created_at', 'avatar_id'];

function pick(row, fields) {
  return Object.fromEntries(fields.filter(field => Object.hasOwn(row, field)).map(field => [field, row[field]]));
}

function validId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function createMessenger({nb, list, q, ApiError, query}) {
  async function deleteOwnEnabled(user) {
    return !user.readOnly && !user.crmReadOnly && !!query &&
      await query("SELECT coalesce(has_function_privilege(current_user,to_regprocedure('public.crm_messenger_delete_own(bigint,bigint,bigint[])'),'EXECUTE'),false) AS enabled", [])
        .then(result => result.rows[0]?.enabled === true).catch(() => false);
  }

  async function read(user, body, sessionToken) {
    const { conversationId, media = false, limit = 500 } = body || {};
    if ((conversationId != null && !validId(conversationId))
      || typeof media !== 'boolean' || (media && conversationId == null)
      || !Number.isInteger(limit) || limit < 1 || limit > 500) {
      throw new ApiError(400, 'Неверные параметры диалога');
    }

    const tracked = body?.trackedMessageIds;
    const actions = body?.messageActions === true;
    if ((actions || tracked !== undefined) && (conversationId == null || media)
      || (tracked !== undefined && (!Array.isArray(tracked) || tracked.length > 500 || tracked.some(id => !validId(id))))) {
      throw new ApiError(400, 'Неверный список сообщений');
    }

    const preview = conversationId == null && !media && body?.summaryShape === 'preview-v1';
    // Opt in independently for summaries and normal threads; media keeps its
    // original contract. The validator describes the freshly evaluated view.
    const validCursor = value => value === '' || (typeof value === 'string' && /^[a-f0-9]{64}$/.test(value));
    const key = conversationId == null ? 'summaryCursor' : 'threadCursor';
    const cursor = body?.[key];
    const conditional = !media && typeof sessionToken === 'string' && validCursor(cursor);
    function result(snapshot) {
      if (!conditional) return snapshot;
      // Preserve existing summary validators for clients that do not opt in to
      // the new projection. Bind a thread validator to its conversation.
      const identity = conversationId == null
        ? [preview ? 'messenger-summary-preview-v1' : 'messenger-summary-v1']
        : ['messenger-thread-v1', conversationId];
      const next = createHmac('sha256', sessionToken).update(JSON.stringify([
        ...identity, user.id, [...(user.knowledgeAudiences || [])].sort(), limit, snapshot
      ])).digest('hex');
      return next === cursor ? { [key]: next, unchanged: true } : { ...snapshot, [key]: next };
    }

    const ownFilter = { user_id: user.id };
    if (conversationId != null) ownFilter.conversation_id = conversationId;
    const own = await list('chat_conversation_members', '&filter=' + q(ownFilter)
      + '&appends[]=conversation&appends[]=conversation.avatar');
    if (!Array.isArray(own)) throw new ApiError(502, 'Не удалось прочитать список диалогов');
    const ids = [...new Set(own.filter(row => row.user_id === user.id).map(row => row.conversation_id).filter(validId))];
    if (conversationId != null && !ids.includes(conversationId)) {
      throw new ApiError(404, 'Диалог недоступен');
    }
    if (!ids.length) return result({ conversations: [], members: [], messages: [] });

    const scope = { conversation_id: { $in: ids } };
    const messages = media ? { ...scope, attachment_id: { $ne: null } } : scope;
    const [otherMembers, page, canDeleteOwn, deletedMessageIds] = await Promise.all([
      list('chat_conversation_members', '&filter=' + q(scope) + '&appends[]=user'),
      nb('GET', 'chat_messages:list?filter=' + q(messages) + '&sort[]=-created_at&sort[]=-id&pageSize=' + limit
        + (preview ? '&fields=' + messageFields.join(',') : conversationId == null ? '&appends[]=author' : '&appends[]=author&appends[]=attachment')),
      actions ? deleteOwnEnabled(user) : false,
      tracked?.length && query ? query('SELECT public.crm_messenger_deleted_ids($1,$2,$3) AS ids',
        [user.id, conversationId, [...new Set(tracked)]])
        .then(result => Array.isArray(result.rows[0]?.ids) ? result.rows[0].ids : [])
        .catch(error => {
          if (error.code === '42883' || error.code === '42501') return [];
          throw error;
        }) : []
    ]);
    if (!Array.isArray(otherMembers) || !Array.isArray(page)) throw new ApiError(502, 'Не удалось прочитать диалог');
    const snapshot = {
      ...(actions ? { messageActions: { deleteOwn: canDeleteOwn } } : {}),
      ...(tracked !== undefined ? { deletedMessageIds } : {}),
      conversations: own.filter(row => row.conversation && ids.includes(row.conversation.id)).map(row => ({
        ...pick(row.conversation, conversationFields),
        avatar: row.conversation.avatar ? pick(row.conversation.avatar, attachmentFields) : null,
        membership: pick(row, memberFields)
      })),
      members: otherMembers.filter(row => ids.includes(row.conversation_id)).map(row => ({
        ...pick(row, memberFields), user: row.user ? pick(row.user, personFields) : null
      })),
      messages: page.filter(row => ids.includes(row.conversation_id) && (!media || row.message !== TOMBSTONE)).map(row => ({
        ...pick(row, messageFields),
        author: !preview && row.author ? pick(row.author, personFields) : null,
        ...(row.message === TOMBSTONE ? { attachment_id: null } : {}),
        attachment: row.message !== TOMBSTONE && row.attachment ? pick(row.attachment, attachmentFields) : null
      }))
    };
    const response = result(snapshot);
    if (conversationId == null || media || typeof sessionToken !== 'string' || !validCursor(body?.reactionCursor) || !query) return response;
    const messageIds = [...new Set(snapshot.messages.slice(0, limit).map(row => row.id).filter(validId))];
    const { rows } = await query('SELECT public.crm_messenger_reaction_state($1,$2,$3) AS result',
      [user.id, conversationId, messageIds]).catch(error => {
      if (['42883','42501'].includes(error.code)) return { rows: [] }; // rolling deploy before migration
      throw error;
    });
    if (!rows.length) return response;
    const reactions = rows[0].result;
    if (reactions == null) throw new ApiError(404, 'Диалог недоступен');
    const reactionCursor = createHmac('sha256', sessionToken).update(JSON.stringify([
      'messenger-reactions-v1', user.id, conversationId, messageIds, reactions
    ])).digest('hex');
    return { ...response, reactionCapability: { emoji: reactionEmoji, canReact: !user.readOnly && !user.crmReadOnly }, reactionCursor,
      ...(reactionCursor !== body.reactionCursor ? { reactions } : {}) };
  }

  async function reaction(user, body) {
    const { conversationId, messageId, emoji } = body || {};
    if (!validId(conversationId) || !validId(messageId) || (emoji !== null && !reactionEmoji.includes(emoji))) {
      throw new ApiError(400, 'Неверная реакция');
    }
    if (user.readOnly || user.crmReadOnly) throw new ApiError(403, 'Доступ только для просмотра');
    if (!query) throw new ApiError(503, 'Реакции пока недоступны');
    const { rows } = await query('SELECT public.crm_messenger_reaction_set($1,$2,$3,$4) AS result',
      [user.id, conversationId, messageId, emoji]).catch(error => {
      if (['42883','42501'].includes(error.code)) throw new ApiError(503, 'Реакции пока недоступны');
      throw error;
    });
    if (!rows[0]?.result) throw new ApiError(404, 'Сообщение недоступно');
    return { messageId, reactions: rows[0].result };
  }

  async function groupCallMembers(user, body) {
    const { conversationId } = body || {};
    const notFound = () => new ApiError(404, 'Групповой звонок недоступен');
    if (!validId(conversationId) || user.readOnly || user.crmReadOnly) throw notFound();
    const rows = await list('chat_conversation_members', '&fields=user_id,conversation_id&filter='
      + q({ conversation_id: conversationId }) + '&appends[]=conversation');
    if (!Array.isArray(rows)) throw new ApiError(502, 'Не удалось прочитать список участников');
    const exact = rows.filter(row => row?.conversation_id === conversationId && validId(row.user_id));
    if (!exact.some(row => row.user_id === user.id && row.conversation?.id === conversationId
      && row.conversation.is_group === true)) throw notFound();
    return { members: [...new Set(exact.map(row => row.user_id))] };
  }

  async function unread(user, body) {
    const { conversationId = null } = body || {};
    if (conversationId !== null && !validId(conversationId)) throw new ApiError(400, 'Неверный диалог');
    const filter = { user_id: user.id };
    if (conversationId !== null) filter.conversation_id = conversationId;
    const rows = await list('chat_conversation_members', '&fields=conversation_id,user_id,last_read_at&filter=' + q(filter));
    const own = rows.filter(row => row.user_id === user.id && (conversationId === null || row.conversation_id === conversationId));
    if (conversationId !== null && !own.length) throw new ApiError(404, 'Диалог недоступен');
    let count = 0;
    for (let i = 0; i < own.length; i += 30) {
      const match = own.slice(i, i + 30).map(row => ({
        conversation_id: row.conversation_id, created_at: { $gt: row.last_read_at || '1970-01-01T00:00:00.000Z' }
      }));
      const result = await nb('GET', 'chat_messages:list?pageSize=1&fields=id&filter='
        + q({ $and: [{ author_id: { $ne: user.id } }, { $or: match },
          { $or: [{ message: null }, { message: { $ne: TOMBSTONE } }] }] }), undefined, true);
      count += result.meta.count;
    }
    return { count, hasRead: own.some(row => row.last_read_at) };
  }

  async function send(user, body) {
    const { conversationId, message, attachmentId } = body || {};
    if (!validId(conversationId) || typeof message !== 'string' || message.length > 16000
      || (attachmentId != null && !validId(attachmentId)) || (!message.trim() && attachmentId == null)) {
      throw new ApiError(400, 'Некорректное сообщение');
    }
    const members = await list('chat_conversation_members', '&filter='
      + q({ conversation_id: conversationId }) + '&appends[]=conversation');
    if (!Array.isArray(members)) throw new ApiError(502, 'Не удалось прочитать список участников');
    const own = members.find(member => member.user_id === user.id && member.conversation_id === conversationId);
    if (!own) throw new ApiError(404, 'Диалог недоступен');
    if (attachmentId != null) {
      const { rows } = await query('SELECT public.crm_messenger_owns_attachment($1, $2) AS owned', [user.id, attachmentId]);
      if (!rows[0].owned) throw new ApiError(403, 'Файл недоступен');
    }
    const stored = message === TOMBSTONE ? '\u200b' + message : message;
    await nb('POST', 'chat_messages:create', {
      conversation_id: conversationId, author_id: user.id, message: stored,
      attachment_id: attachmentId ?? null, created_at: new Date().toISOString()
    });
    const recipients = new Set(members.filter(member => member.conversation_id === conversationId
      && member.user_id !== user.id && validId(member.user_id)).map(member => member.user_id));
    const title = own.conversation?.is_group ? (own.conversation.name || 'Группа') + ' · ' + user.name : user.name;
    // Notification rows outlive individual message bodies. Keep them generic.
    const text = attachmentId ? 'Вложение' : 'Сообщение';
    await Promise.allSettled([...recipients].map(userId => nb('POST', 'chat_notifications:create', {
      user_id: userId, conversation_id: conversationId, title, text, is_read: false, created_at: new Date().toISOString()
    })));

    return {};
  }

  async function deleteOwn(user, body) {
    if (user.readOnly || user.crmReadOnly) throw new ApiError(403, 'Доступ только для просмотра');
    const { conversationId, messageIds } = body || {};
    if (!validId(conversationId) || !Array.isArray(messageIds)
      || messageIds.length < 1 || messageIds.length > 100 || messageIds.some(id => !validId(id))) {
      throw new ApiError(400, 'Некорректный выбор сообщений');
    }
    const ids = [...new Set(messageIds)];
    const { rows } = await query('SELECT public.crm_messenger_delete_own($1,$2,$3) AS result',
      [user.id, conversationId, ids]).catch(error => {
      if (error.code === '42883' || error.code === '42501') throw new ApiError(503, 'Удаление недоступно');
      if (error.code === '22023') throw new ApiError(400, 'Некорректный выбор сообщений');
      throw error;
    });
    if (!rows[0]?.result) throw new ApiError(404, 'Не все сообщения доступны для удаления');
    return rows[0].result;
  }

  async function markRead(user, body) {
    const { conversationId, readAt } = body || {};
    const timestamp = typeof readAt === 'string' ? Date.parse(readAt) : NaN;
    if (!validId(conversationId) || !Number.isFinite(timestamp) || timestamp > Date.now() + 5000) {
      throw new ApiError(400, 'Некорректная отметка прочтения');
    }
    const lastReadAt = new Date(timestamp).toISOString();
    await nb('POST', 'chat_conversation_members:update?filter=' + q({
      user_id: user.id, conversation_id: conversationId,
      $or: [{ last_read_at: null }, { last_read_at: { $lt: lastReadAt } }]
    }), { last_read_at: lastReadAt });
    return {};
  }

  async function setup(user) {
    const [people, folders] = await Promise.all([
      nb('GET', 'users:list?fields=id,nickname,username&pageSize=200&filter=' + q({ username: { $ne: 'mail-service' } })),
      nb('GET', 'chat_folders:list?pageSize=100&sort=sort_order&filter=' + q({ user_id: user.id }))
    ]);
    if (!Array.isArray(people) || !Array.isArray(folders)) throw new ApiError(502, 'Не удалось открыть мессенджер');
    const owned = folders.filter(folder => folder.user_id === user.id);
    const ids = owned.map(folder => folder.id).filter(validId);
    const items = ids.length ? await list('chat_folder_items', '&filter=' + q({ folder_id: { $in: ids } })) : [];
    if (!Array.isArray(items)) throw new ApiError(502, 'Не удалось прочитать папки мессенджера');
    const canDeleteOwn = await deleteOwnEnabled(user);
    return {
      canDeleteOwn,
      users: people.map(person => pick(person, personFields)),
      folders: owned.map(folder => ({
        ...pick(folder, ['id', 'name', 'sort_order']),
        convIds: items.filter(item => item.folder_id === folder.id).map(item => item.conversation_id)
      }))
    };
  }

  async function changeMembers(user, body) {
    const { conversationId = null, userIds, name = '' } = body || {};
    if ((conversationId !== null && !validId(conversationId)) || !Array.isArray(userIds)
      || !userIds.length || userIds.length > 100 || userIds.some(id => !validId(id) || id === user.id)
      || typeof name !== 'string' || name.length > 200) {
      throw new ApiError(400, 'Неверные параметры диалога');
    }
    const { rows } = await query('SELECT public.crm_messenger_members($1, $2, $3, $4) AS id',
      [user.id, conversationId, [...new Set(userIds)], name.trim()]).catch(error => {
      if (error.code === '22023') throw new ApiError(400, 'Неверные участники диалога');
      throw error;
    });
    if (!rows[0].id) throw new ApiError(404, 'Диалог недоступен');
    return { conversationId: Number(rows[0].id) };
  }

  async function preferences(user, body) {
    const { operation, conversationId = null, folderId = null, name = null, attachmentId = null, add = null } = body || {};
    const validName = typeof name === 'string' && name.trim() && name.length <= 200;
    const valid = operation === 'presence-touch'
      || (operation === 'presence-list' && validId(conversationId))
      || (operation === 'folder-create' && (conversationId === null || validId(conversationId)) && validName)
      || (operation === 'folder-set' && validId(conversationId) && validId(folderId) && typeof add === 'boolean')
      || (operation === 'group-update' && validId(conversationId)
        && ((validName && attachmentId === null) || (validId(attachmentId) && name === null)));
    if (!valid) throw new ApiError(400, 'Неверные параметры мессенджера');
    const { rows } = await query('SELECT public.crm_messenger_preferences($1,$2,$3,$4,$5,$6,$7) AS result', [
      user.id, operation, operation === 'presence-touch' ? null : conversationId, operation === 'folder-set' ? folderId : null,
      operation === 'folder-create' || operation === 'group-update' ? name?.trim() ?? null : null,
      operation === 'group-update' ? attachmentId : null, operation === 'folder-set' ? add : null
    ]).catch(error => {
      if (error.code === '42501') throw new ApiError(403, 'Файл недоступен');
      throw error;
    });
    if (!rows[0].result) throw new ApiError(404, 'Запись недоступна');
    return rows[0].result;
  }

  return { read, unread, send, deleteOwn, markRead, setup, changeMembers, preferences, reaction, groupCallMembers };
}

module.exports = { createMessenger };
