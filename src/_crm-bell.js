// В колокольчике используем штатный фильтр: прочитанное исчезает из списка сразу.
if (!document.getElementById('nb-bell-tabs-style')) {
  const style = document.createElement('style');
  style.id = 'nb-bell-tabs-style';
  style.textContent = '.ant-tabs:has(> .ant-tabs-nav [data-node-key="unread"].ant-tabs-tab-active):has(> .ant-tabs-nav [data-node-key="read"]) > .ant-tabs-nav { display:none !important; }';
  document.head.appendChild(style);
}
if (!window.__nbBellUnreadTimer) {
  // MutationObserver недоступен в песочнице JS-блоков.
  window.__nbBellUnreadTimer = setInterval(function () {
    document.querySelectorAll('.ant-tabs-tab-active:is([data-node-key="all"], [data-node-key="read"])').forEach(active => {
      const nav = active.closest('.ant-tabs-nav');
      if (!nav?.querySelector('.ant-tabs-tab[data-node-key="read"]')) return;
      nav.querySelector('.ant-tabs-tab[data-node-key="unread"] .ant-tabs-tab-btn')?.click();
    });
  }, 250);
}

// A single owner of our tab prefix. The regular bell gives the exact count;
// the existing background list can only confirm whether something is unread.
if (!window.crmTabNoticeTitle) {
  (function () {
    let scope, unread = 0, pageTitle, temporary, lastTitle, baseTitle;
    function currentScope() {
      if (!/^\/admin(?:\/|$)/.test(location.pathname) || /\/(?:signin|signup)(?:\/|$)/.test(location.pathname)) return null;
      try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
    }
    function sync() {
      const token = currentScope();
      if (token !== scope) {
        scope = token;
        unread = 0;
        pageTitle = temporary = null;
      }
      if (pageTitle && pageTitle.path !== location.pathname) pageTitle = null;
      try {
        const title = document.title;
        if (typeof title !== 'string') return;
        if (title !== lastTitle) baseTitle = title;
        const base = (scope && pageTitle?.name) || baseTitle || '';
        const prefix = unread === 'dot' ? '• ' : unread > 0 ? '(' + (unread > 99 ? '99+' : unread) + ') ' : '';
        const next = scope && (temporary || (prefix && prefix + (base || 'КН CRM'))) || base;
        if (title !== next) document.title = next;
        lastTitle = next;
      } catch (e) { /* hide only the tab badge if title writing is unavailable */ }
    }
    function sameRequest(token) {
      sync();
      return !!scope && token === scope;
    }
    window.crmTabNoticeTitle = {
      sync: sync,
      setCount: function (count, token) {
        if (!sameRequest(token)) return;
        if (Number.isSafeInteger(count) && count >= 0) unread = count;
        else if (count === null) unread = 0;
        else return;
        sync();
      },
      setBackgroundHint: function (hasUnread, token) {
        if (!document.hidden || !sameRequest(token) || typeof hasUnread !== 'boolean') return;
        unread = hasUnread ? 'dot' : 0;
        sync();
      },
      setMailTitle: function () {
        sync();
        if (!scope) return;
        pageTitle = {path: location.pathname, name: 'Почта'};
        sync();
      },
      setTemporary: function (text, token) {
        if (!sameRequest(token)) return;
        temporary = text || null;
        sync();
      }
    };
    window.addEventListener('storage', function (e) {
      if (!e.key || e.key === 'NOCOBASE_TOKEN') sync();
    });
    window.addEventListener('popstate', sync);
    window.addEventListener('pageshow', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  })();
}

async function messengerUnread(token, conversationId) {
  const base = location.port ? location.protocol + '//' + location.hostname + ':8097' : '/rqsvc';
  const response = await fetch(base + '/messenger/unread', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId })
  });
  if (!response.ok) throw new Error('Messenger badge unavailable');
  return response.json();
}

// Значки разделов используют те же непрочитанные уведомления, что колокольчик.
// У мессенджера свой статус прочтения: последнее прочитанное сообщение в беседе.
if (!window.crmRefreshMenuBadges) {
  (function () {
    const aliases = {
      tskpage01: 'Задачи', payreqpage1: 'Заявки на оплату', j3a32zo1jzo: 'Объекты',
      b5znz7yxpy3: 'Реестр договоров', hrdash01: 'Кадры', hometabhr01: 'Кадры',
      ahodash01: 'АХО', hometabaho1: 'АХО'
    };
    const counts = {};
    let account, busy;
    const style = document.createElement('style');
    style.textContent = '.crm-menu-badge{position:absolute;top:5px;right:2px;min-width:16px;height:16px;line-height:16px;padding:0 4px;border-radius:8px;background:#c23b3b;color:#fff;font-size:10.5px;font-weight:600;text-align:center;box-sizing:border-box;pointer-events:none;z-index:1}';
    document.head.appendChild(style);

    function paint() {
      window.crmTabNoticeTitle?.sync();
      document.querySelectorAll('.ant-menu-item, .ant-menu-submenu-title').forEach(function (item) {
        let badge = item.querySelector('.crm-menu-badge');
        const text = (item.innerText || '').trim();
        const label = badge && text.endsWith(badge.textContent) ? text.slice(0, -badge.textContent.length).trim() : text;
        const href = item.querySelector('a[href^="/admin/"]')?.getAttribute('href') || '';
        const count = counts[label] || counts[href.split(/[?#]/)[0]];
        if (!count) { if (badge) badge.remove(); return; }
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'crm-menu-badge';
          item.style.position = 'relative';
          item.appendChild(badge);
        }
        const value = count > 99 ? '99+' : String(count);
        if (badge.textContent !== value) badge.textContent = value;
        badge.setAttribute('aria-label', 'Непрочитанных: ' + count);
      });
    }

    async function refresh() {
      if (busy || /\/signin|\/signup/.test(location.pathname)) return;
      const token = localStorage.getItem('NOCOBASE_TOKEN');
      if (!token) {
        Object.keys(counts).forEach(function (key) { delete counts[key]; });
        paint();
        return;
      }
      busy = true;
      const get = async function (path) {
        const response = await fetch('/api/' + path, { headers: { Authorization: 'Bearer ' + token } });
        if (!response.ok) throw new Error('Notification query failed');
        return response.json();
      };
      try {
        if (!account || account.token !== token) {
          Object.keys(counts).forEach(function (key) { delete counts[key]; });
          account = { token: token, id: (await get('auth:check')).data.id };
        }
        await Promise.all([
          messengerUnread(token).then(function (result) { counts['Мессенджер'] = result.count; }).catch(function () {}),
          get('myInAppMessages:list?filter[status]=unread&pageSize=200').then(function (result) {
            const messages = result.data.messages;
            if (Array.isArray(messages)) window.crmTabNoticeTitle?.setBackgroundHint(messages.length > 0, token);
            Object.keys(counts).forEach(function (key) { if (key !== 'Мессенджер') delete counts[key]; });
            result.data.messages.forEach(function (message) {
              const path = String(message.options?.url || '').match(/^\/admin\/[\w/-]+/)?.[0];
              if (!path || path.startsWith('/admin/msgspage01') || path.startsWith('/admin/mailpage01')) return;
              const section = path.split('/').find(function (part) { return aliases[part]; });
              const key = aliases[section] || path;
              counts[key] = (counts[key] || 0) + 1;
            });
          }).catch(function () {})
        ]);
        paint();
      } catch (e) { /* следующий опрос повторит запрос */ }
      finally { busy = false; }
    }

    window.crmRefreshMenuBadges = refresh;
    refresh();
    setInterval(refresh, 15000);
    setInterval(paint, 1500);
    window.addEventListener('focus', refresh);
  })();
}

// Штатный колокольчик остаётся на широком экране. Общий опрос также видит
// уведомления, записанные плановыми заданиями без WebSocket-события.
if (!window.crmRefreshNotificationPopups) {
  (function () {
    const style = document.createElement('style');
    style.textContent = `
      .ant-notification-notice:has(.ant-notification-notice-message > div[style*="white-space: nowrap"][style*="text-overflow: ellipsis"]) { display:none !important; }
      #crm-notice-popup,#crm-notice-inbox { position:fixed; right:12px; width:min(384px,calc(100vw - 24px)); box-sizing:border-box; z-index:3200; color:#1f2433; background:#fff; border:1px solid #dfe3eb; border-radius:12px; box-shadow:0 6px 24px #151d3230; }
      #crm-notice-popup { top:calc(12px + env(safe-area-inset-top)); display:flex; align-items:flex-start; }
      #crm-notice-inbox { bottom:calc(64px + env(safe-area-inset-bottom)); max-height:60vh; overflow:auto; padding:8px; }
      #crm-notice-popup[hidden],#crm-notice-inbox[hidden],#crm-notice-bell[hidden],body:has(#msgr-chat-window.open) #crm-notice-bell { display:none; }
      .crm-notice-item,.crm-notice-close,#crm-notice-bell { font:inherit; color:inherit; border:0; cursor:pointer; }
      .crm-notice-item { background:transparent; min-width:0; flex:1; text-align:left; padding:12px; overflow-wrap:anywhere; }
      .crm-notice-item strong,.crm-notice-item span { display:block; }
      .crm-notice-item span { margin-top:4px; white-space:pre-wrap; }
      .crm-notice-close { background:transparent; width:44px; height:44px; font-size:22px; }
      #crm-notice-inbox .crm-notice-item { width:100%; border-bottom:1px solid #e8ebf0; }
      button[data-crm-notice-count] .ant-badge-count { visibility:hidden; }
      button[data-crm-notice-count]:not([data-crm-notice-count="0"])::after { content:attr(data-crm-notice-count); position:absolute; top:0; right:0; min-width:14px; padding:0 3px; border-radius:8px; background:#c23b3b; color:#fff; font-size:10px; line-height:14px; }
      #crm-notice-bell { position:fixed; right:12px; bottom:calc(12px + env(safe-area-inset-bottom)); z-index:3100; min-height:44px; padding:0 12px; border-radius:22px; background:#28395b; color:#fff; box-shadow:0 2px 10px #151d3240; }
    `;
    document.head.appendChild(style);

    const popup = document.createElement('div');
    popup.id = 'crm-notice-popup';
    popup.setAttribute('aria-live', 'polite');
    popup.hidden = true;
    const inbox = document.createElement('section');
    inbox.id = 'crm-notice-inbox';
    inbox.setAttribute('aria-label', 'Непрочитанные уведомления');
    inbox.hidden = true;
    const bell = document.createElement('button');
    bell.type = 'button';
    bell.id = 'crm-notice-bell';
    bell.setAttribute('aria-controls', inbox.id);
    bell.setAttribute('aria-expanded', 'false');
    document.body.append(popup, inbox, bell);

    const pending = new Map();
    let token, userId, cursor, active, timer, busy;
    const seen = new Map();
    let unreadCount = 0;
    async function api(path, body) {
      const headers = { Authorization: 'Bearer ' + token };
      if (body) headers['Content-Type'] = 'application/json';
      const response = await fetch('/api/' + path, body
        ? { headers: headers, method: 'POST', body: JSON.stringify(body) }
        : { headers: headers });
      if (!response.ok) {
        const error = new Error('Notification request failed');
        error.status = response.status;
        throw error;
      }
      return response.status === 204 ? null : response.json();
    }

    function notificationFilter(filter) {
      return 'filter=' + encodeURIComponent(JSON.stringify(filter));
    }

    async function list(filter, limit, offset = 0) {
      const result = await api('myInAppMessages:list?' + notificationFilter(filter) + '&limit=' + limit + '&offset=' + offset);
      return result.data.messages;
    }

    async function listAll(filter) {
      const messages = [];
      for (let offset = 0;; offset += 100) {
        const page = await list(filter, 100, offset);
        messages.push(...page);
        if (page.length < 100) return messages;
      }
    }

    function read(id) {
      return api('notificationInAppMessages:updateMyOwn?filterByTk=' + encodeURIComponent(id), { status: 'read' });
    }

    function closePopup() {
      clearTimeout(timer);
      if (active) pending.delete(active.id);
      active = null;
      popup.hidden = true;
      popup.replaceChildren();
    }

    function showNext() {
      if (active || document.hidden || !location.pathname.startsWith('/admin/') || localStorage.getItem('NOCOBASE_TOKEN') !== token) return;
      active = pending.values().next().value;
      if (!active) return;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'crm-notice-close';
      close.setAttribute('aria-label', 'Закрыть уведомление');
      close.textContent = '×';
      close.onclick = function () { closePopup(); showNext(); };
      popup.replaceChildren(item(active), close);
      popup.hidden = false;
      timer = setTimeout(function () { closePopup(); showNext(); }, 5000);
    }

    function toggleInbox(open) {
      inbox.hidden = !open;
      bell.setAttribute('aria-expanded', String(open));
      if (!open) inbox.replaceChildren();
    }

    function item(message) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'crm-notice-item';
      const title = document.createElement('strong');
      title.textContent = message.title;
      const content = document.createElement('span');
      content.textContent = String(message.content || '').slice(0, 100);
      button.append(title, content);
      button.onclick = async function () {
        button.disabled = true;
        try {
          await read(message.id);
          pending.delete(message.id);
          if (active?.id === message.id) closePopup();
          toggleInbox(false);
          const url = message.options?.url;
          if (/^\/admin\/[\w/-]+(?:[?#]|$)/.test(url || '')) location.assign(url);
          else { showNext(); refresh(); }
        } catch (e) { button.disabled = false; }
      };
      return button;
    }

    async function paintInbox() {
      const messages = await listAll({ status: 'unread' });
      if (inbox.hidden) return;
      inbox.replaceChildren(...messages.map(item));
      if (!messages.length) inbox.textContent = 'Нет непрочитанных уведомлений';
    }

    bell.onclick = function () {
      toggleInbox(inbox.hidden);
      if (!inbox.hidden) {
        inbox.textContent = 'Загрузка…';
        paintInbox().catch(function () { inbox.textContent = 'Не удалось загрузить уведомления'; });
      }
    };
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !inbox.hidden) {
        toggleInbox(false);
        bell.focus();
      }
    });

    // Уведомление может попасть в очередь после чтения. Сверяемся
    // с отметкой текущего участника и проверяем, есть ли новые входящие.
    async function alreadyRead(message, chatChecks) {
      if (message.channelName !== 'messenger') return false;
      const match = /^\/admin\/msgspage01\?openConv=(\d+)$/.exec(message.options?.url || '');
      if (!match) return false;
      if (!chatChecks.has(match[1])) {
        chatChecks.set(match[1], (async function () {
          const result = await messengerUnread(token, Number(match[1]));
          return result.hasRead && result.count === 0;
        })().catch(function () { return false; }));
      }
      return chatChecks.get(match[1]);
    }

    function paintBell() {
      const nativeBell = document.querySelector('button:has(.ant-badge .anticon-bell)');
      nativeBell?.setAttribute('data-crm-notice-count', unreadCount > 99 ? '99+' : String(unreadCount));
      nativeBell?.setAttribute('aria-label', 'Уведомления, непрочитанных: ' + unreadCount);
      bell.hidden = !userId || !location.pathname.startsWith('/admin/') || !!nativeBell?.getClientRects().length;
      bell.textContent = unreadCount ? 'Уведомления · ' + unreadCount : 'Уведомления';
      if (bell.hidden && !inbox.hidden) toggleInbox(false);
    }

    async function refresh() {
      window.crmTabNoticeTitle?.sync();
      if (busy || document.hidden) return;
      const nextToken = localStorage.getItem('NOCOBASE_TOKEN');
      if (token !== nextToken) {
        closePopup();
        pending.clear();
        toggleInbox(false);
        token = nextToken;
        userId = null;
        cursor = Date.now() - 4000;
        unreadCount = 0;
        seen.clear();
      }
      if (!token || !location.pathname.startsWith('/admin/')) { paintBell(); return; }
      busy = true;
      const requestToken = token;
      try {
        if (!userId) userId = (await api('auth:check')).data.id;
        const since = cursor;
        const fresh = await listAll({ status: 'unread', receiveTimestamp: { $gte: since } });
        const chatChecks = new Map();
        for (const message of fresh.reverse()) {
          if (seen.has(message.id)) continue;
          if (localStorage.getItem('NOCOBASE_TOKEN') !== token) return;
          if (await alreadyRead(message, chatChecks)) {
            await read(message.id).catch(function () {});
            continue;
          }
          pending.set(message.id, message);
          seen.set(message.id, Number(message.receiveTimestamp));
        }
        // Параллельная транзакция может сохранить уведомление чуть позднее,
        // хотя receiveTimestamp назначен до её завершения.
        cursor = Math.max(cursor, Date.now() - 30000);
        for (const [id, received] of seen) {
          if (received < cursor) seen.delete(id);
        }
        if (pending.size) {
          const ids = [...pending.keys()];
          for (let i = 0; i < ids.length; i += 100) {
            const batch = ids.slice(i, i + 100);
            const unread = new Set((await list({ status: 'unread', id: { $in: batch } }, 100)).map(m => m.id));
            batch.forEach(function (id) {
              if (unread.has(id)) return;
              pending.delete(id);
              if (active?.id === id) closePopup();
            });
          }
        }
        if (localStorage.getItem('NOCOBASE_TOKEN') !== token) return;
        showNext();
        const count = (await api('myInAppMessages:count')).data.count;
        if (localStorage.getItem('NOCOBASE_TOKEN') !== requestToken || !location.pathname.startsWith('/admin/')) return;
        if (Number.isSafeInteger(count) && count >= 0) {
          unreadCount = count;
          window.crmTabNoticeTitle?.setCount(count, requestToken);
        }
        paintBell();
      } catch (e) {
        if (e.status === 401 || e.status === 403) window.crmTabNoticeTitle?.setCount(null, requestToken);
        /* следующий опрос повторит запрос */
      }
      finally { busy = false; }
    }

    window.crmDismissReadChatPopups = function (convId, receivedBefore) {
      const url = '/admin/msgspage01?openConv=' + convId;
      pending.forEach(function (message, id) {
        if (message.channelName === 'messenger' && message.options?.url === url && Number(message.receiveTimestamp) <= receivedBefore) {
          pending.delete(id);
          if (active?.id === id) closePopup();
        }
      });
      showNext();
    };
    window.crmRefreshNotificationPopups = refresh;
    refresh();
    setInterval(refresh, 4000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
  })();
}
