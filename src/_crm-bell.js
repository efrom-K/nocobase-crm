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
      tskpage01: 'Задачи', meetpage01: 'Совещания', payreqpage1: 'Заявки на оплату', j3a32zo1jzo: 'Объекты',
      b5znz7yxpy3: 'Реестр договоров', hrdash01: 'Кадры', hometabhr01: 'Кадры',
      ahodash01: 'АХО', hometabaho1: 'АХО'
    };
    const counts = {};
    let account, busy, menuRevision = 0;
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

    function renderMenuUnread(messages) {
      Object.keys(counts).forEach(function (key) { if (key !== 'Мессенджер') delete counts[key]; });
      messages.forEach(function (message) {
        const path = String(message.options?.url || '').match(/^\/admin\/[\w/-]+/)?.[0];
        if (!path || path.startsWith('/admin/msgspage01') || path.startsWith('/admin/mailpage01')) return;
        const section = path.split('/').find(function (part) { return aliases[part]; });
        const key = aliases[section] || path;
        counts[key] = (counts[key] || 0) + 1;
      });
    }

    window.crmShowNoticeReadSnapshot = function (messages, token) {
      if (!token || localStorage.getItem('NOCOBASE_TOKEN') !== token || !location.pathname.startsWith('/admin/')) return;
      menuRevision++;
      if (account?.token !== token) Object.keys(counts).forEach(function (key) { delete counts[key]; });
      if (!Array.isArray(messages)) return;
      renderMenuUnread(messages);
      paint();
    };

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
        const revision = menuRevision;
        function current() { return localStorage.getItem('NOCOBASE_TOKEN') === token && revision === menuRevision; }
        await Promise.all([
          messengerUnread(token).then(function (result) { if (current()) counts['Мессенджер'] = result.count; }).catch(function () {}),
          get('myInAppMessages:list?filter[status]=unread&pageSize=200').then(function (result) {
            if (!current()) return;
            const messages = result.data.messages;
            if (!Array.isArray(messages)) return;
            window.crmTabNoticeTitle?.setBackgroundHint(messages.length > 0, token);
            renderMenuUnread(messages);
          }).catch(function () {})
        ]);
        if (!current()) return;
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
      #crm-notice-inbox { bottom:calc(64px + env(safe-area-inset-bottom)); max-height:60vh; overflow:auto; overscroll-behavior:contain; padding:0 10px 8px; }
      #crm-notice-inbox.crm-native-trigger { top:calc(52px + env(safe-area-inset-top)); bottom:auto; }
      #crm-notice-inbox header { position:sticky; top:0; z-index:1; display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; padding:6px 0; border-bottom:1px solid #e8ebf0; background:#fff; }
      #crm-notice-inbox h2 { flex:1 1 98px; margin:0; padding-inline-start:4px; font-size:15px; line-height:1.3; }
      .crm-notice-all { border:1px solid #dce5f1; border-radius:9px; color:#254a7b; background:#edf3fb; font:inherit; font-weight:600; font-size:13px; padding:0 8px; min-height:44px; cursor:pointer; }
      .crm-notice-all:disabled { opacity:.62; cursor:default; }
      #crm-notice-inbox .crm-notice-close { flex:none; background:#f2f5fa; border-radius:9px; }
      #crm-notice-inbox .crm-notice-status:not(:empty) { display:block; padding:8px 4px; font-size:14px; color:#465670; }
      #crm-notice-inbox :is(.crm-notice-all,.crm-notice-close):focus-visible { outline:2px solid #346bb0; outline-offset:1px; }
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
    inbox.setAttribute('aria-labelledby', 'crm-notice-inbox-title');
    inbox.innerHTML = '<header><h2 id="crm-notice-inbox-title">Уведомления</h2>' +
      '<button class="crm-notice-all" type="button" disabled>Прочитать все</button>' +
      '<button class="crm-notice-close" type="button" aria-label="Закрыть уведомления">×</button></header>' +
      '<div class="crm-notice-status" role="status" aria-live="polite"></div><div class="crm-notice-list"></div>';
    const inboxStatus = inbox.querySelector('.crm-notice-status');
    const inboxList = inbox.querySelector('.crm-notice-list');
    const readAll = inbox.querySelector('.crm-notice-all');
    inbox.hidden = true;
    const bell = document.createElement('button');
    bell.type = 'button';
    bell.id = 'crm-notice-bell';
    bell.setAttribute('aria-controls', inbox.id);
    bell.setAttribute('aria-expanded', 'false');
    document.body.append(popup, inbox, bell);

    const pending = new Map();
    let token, userId, cursor, active, timer, busy, inboxTrigger;
    let inboxEpoch = 0, readRevision = 0, bulkLease = null;
    const nativeSelector = 'button:has(.ant-badge .anticon-bell)';
    const narrow = window.matchMedia('(max-width: 700px), (pointer: coarse)');
    const seen = new Map();
    let unreadCount = 0;
    function belongs(requestToken) {
      return !!requestToken && requestToken === token && requestToken === localStorage.getItem('NOCOBASE_TOKEN') &&
        location.pathname.startsWith('/admin/');
    }
    async function api(path, body, requestToken = token) {
      const headers = { Authorization: 'Bearer ' + requestToken };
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

    async function list(filter, limit, offset = 0, requestToken = token) {
      const result = await api('myInAppMessages:list?' + notificationFilter(filter) + '&limit=' + limit + '&offset=' + offset,
        undefined, requestToken);
      return result.data.messages;
    }

    async function listAll(filter, requestToken = token) {
      const messages = [];
      for (let offset = 0;; offset += 100) {
        if (!belongs(requestToken)) return [];
        const page = await list(filter, 100, offset, requestToken);
        messages.push(...page);
        if (page.length < 100) return messages;
      }
    }

    function read(id, requestToken = token) {
      return api('notificationInAppMessages:updateMyOwn?filterByTk=' + encodeURIComponent(id), { status: 'read' }, requestToken);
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

    function openInbox(trigger) {
      if (!belongs(token) || !userId) return;
      if (!inbox.hidden && inboxTrigger === trigger) { hideInbox(true); return; }
      if (inboxTrigger && inboxTrigger !== trigger) {
        inboxTrigger.setAttribute('aria-expanded', 'false');
        if (inboxTrigger !== bell) inboxTrigger.removeAttribute('aria-controls');
      }
      inboxTrigger = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      trigger.setAttribute('aria-controls', inbox.id);
      inbox.classList.toggle('crm-native-trigger', trigger !== bell);
      inbox.hidden = false;
      if (typeof crmLoadingShape === 'function') inboxStatus.innerHTML = crmLoadingShape('list','Загрузка уведомлений…', false);
      else inboxStatus.textContent = 'Загрузка…';
      inboxList.replaceChildren(); readAll.disabled = true;
      const requestToken = token, epoch = ++inboxEpoch, revision = readRevision;
      listAll({ status:'unread' }, requestToken).then(function (messages) {
        if (belongs(requestToken) && epoch === inboxEpoch && revision === readRevision && !inbox.hidden) renderInbox(messages, requestToken);
      }).catch(function () {
        if (belongs(requestToken) && epoch === inboxEpoch && revision === readRevision && !inbox.hidden) inboxStatus.textContent = 'Не удалось загрузить уведомления';
      });
    }
    function hideInbox(restoreFocus) {
      const trigger = inboxTrigger;
      inbox.hidden = true; inboxTrigger = null; inboxEpoch++;
      inboxList.replaceChildren(); inboxStatus.textContent = '';
      trigger?.setAttribute('aria-expanded', 'false');
      if (trigger !== bell) trigger?.removeAttribute('aria-controls');
      if (restoreFocus && trigger?.isConnected) trigger.focus();
    }

    function item(message, requestToken = token) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'crm-notice-item';
      button.dataset.noticeReceived = String(message.receiveTimestamp ?? '');
      button.dataset.noticeId = String(message.id);
      const title = document.createElement('strong');
      title.textContent = message.title;
      const content = document.createElement('span');
      content.textContent = String(message.content || '').slice(0, 100);
      button.append(title, content);
      button.onclick = async function () {
        if (!belongs(requestToken) || bulkLease?.token === requestToken) return;
        button.disabled = true;
        try {
          await read(message.id, requestToken);
          if (!belongs(requestToken)) return;
          pending.delete(message.id);
          if (active?.id === message.id) closePopup();
          hideInbox(false);
          const url = message.options?.url;
          if (/^\/admin\/[\w/-]+(?:[?#]|$)/.test(url || '')) location.assign(url);
          else { showNext(); refresh(); }
        } catch (e) { button.disabled = false; }
      };
      return button;
    }

    function renderInbox(messages, requestToken, detail = '') {
      inboxList.replaceChildren(...messages.map(function (message) { return item(message, requestToken); }));
      readAll.disabled = !messages.length || bulkLease?.token === requestToken;
      inboxStatus.textContent = detail || (messages.length ? '' : 'Нет непрочитанных уведомлений');
    }

    async function markAllRead() {
      const requestToken = token;
      if (!belongs(requestToken) || inbox.hidden || readAll.disabled || bulkLease) return;
      const lease = bulkLease = { token:requestToken, epoch:inboxEpoch, cutoff:Date.now() };
      readRevision++;
      const currentPane = () => belongs(requestToken) && !inbox.hidden && lease.epoch === inboxEpoch;
      readAll.disabled = true;
      inboxStatus.textContent = 'Отмечаю прочитанными…';
      try {
        // The standard NocoBase action adds userId from authentication and
        // only permits changing status. Not a DELETE and not Messenger receipts.
        await api('notificationInAppMessages:updateMyOwn?' + notificationFilter({
          status:'unread', receiveTimestamp:{ $lte:lease.cutoff }
        }), { status:'read' }, requestToken);
        if (!belongs(requestToken) || bulkLease !== lease) return;
        const renderEpoch = ++inboxEpoch; // reject a panel response captured before the write
        const refreshPane = () => belongs(requestToken) && !inbox.hidden && renderEpoch === inboxEpoch;
        readRevision++;
        window.crmShowNoticeReadSnapshot?.(null, requestToken); // invalidate in-flight old menu reads
        const wasRead = timestamp => timestamp !== '' && Number.isFinite(Number(timestamp)) && Number(timestamp) <= lease.cutoff;
        pending.forEach(function (message, id) { if (wasRead(message.receiveTimestamp ?? '')) pending.delete(id); });
        if (active && wasRead(active.receiveTimestamp ?? '')) closePopup();
        if (refreshPane()) {
          Array.from(inboxList.children).forEach(function (button) { if (wasRead(button.dataset.noticeReceived)) button.remove(); });
        }
        const [count, remaining] = await Promise.allSettled([
          api('myInAppMessages:count', undefined, requestToken),
          listAll({ status:'unread' }, requestToken)
        ]);
        if (!belongs(requestToken) || bulkLease !== lease) return;
        if (count.status === 'fulfilled' && Number.isSafeInteger(count.value?.data?.count) && count.value.data.count >= 0) {
          unreadCount = count.value.data.count;
          window.crmTabNoticeTitle?.setCount(unreadCount, requestToken);
          paintBell();
        }
        const fresh = remaining.status === 'fulfilled' && Array.isArray(remaining.value) ? remaining.value : null;
        if (fresh) window.crmShowNoticeReadSnapshot?.(fresh, requestToken);
        bulkLease = null;
        if (refreshPane()) {
          if (fresh) renderInbox(fresh, requestToken, fresh.length ? 'Отмечено. Появились новые уведомления.' : '');
          else inboxStatus.textContent = 'Отмечено прочитанным. Список обновится при следующем открытии.';
        }
        showNext();
      } catch (e) {
        if (currentPane() && bulkLease === lease) inboxStatus.textContent = 'Не удалось отметить уведомления. Попробуйте ещё раз.';
      } finally {
        if (bulkLease === lease) bulkLease = null;
        if (belongs(requestToken) && !inbox.hidden) readAll.disabled = !inboxList.childElementCount || !!bulkLease;
      }
    }

    bell.onclick = function () { openInbox(bell); };
    readAll.onclick = markAllRead;
    inbox.querySelector('.crm-notice-close').onclick = function () { hideInbox(true); };
    // Android is a WebView. Both the header bell and the floating fallback
    // open the same inbox on touch/narrow screens. Desktop still uses NocoBase.
    document.addEventListener('click', function (event) {
      if (!narrow.matches || !userId || !belongs(token)) return;
      const trigger = event.target.closest?.(nativeSelector);
      if (!trigger) return;
      event.preventDefault(); event.stopImmediatePropagation();
      openInbox(trigger);
    }, true);
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !inbox.hidden) { event.preventDefault(); hideInbox(true); }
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
      const nativeBell = document.querySelector(nativeSelector);
      nativeBell?.setAttribute('data-crm-notice-count', unreadCount > 99 ? '99+' : String(unreadCount));
      nativeBell?.setAttribute('aria-label', 'Уведомления, непрочитанных: ' + unreadCount);
      bell.hidden = !userId || !location.pathname.startsWith('/admin/') || !!nativeBell?.getClientRects().length;
      bell.textContent = unreadCount ? 'Уведомления · ' + unreadCount : 'Уведомления';
      if (!inbox.hidden && (!belongs(token) || (inboxTrigger !== bell && (!narrow.matches || !inboxTrigger?.isConnected)))) hideInbox(false);
    }

    async function refresh() {
      window.crmTabNoticeTitle?.sync();
      const nextToken = localStorage.getItem('NOCOBASE_TOKEN');
      if (token !== nextToken) {
        closePopup();
        pending.clear();
        hideInbox(false);
        readRevision++; bulkLease = null;
        token = nextToken;
        userId = null;
        cursor = Date.now() - 4000;
        unreadCount = 0;
        seen.clear();
        paintBell();
      }
      if (!belongs(token)) { paintBell(); return; }
      if (busy || document.hidden || bulkLease) return;
      busy = true;
      const requestToken = token, revision = readRevision;
      const current = () => belongs(requestToken) && revision === readRevision;
      try {
        if (!userId) {
          const id = (await api('auth:check', undefined, requestToken)).data.id;
          if (!current()) return;
          userId = id;
        }
        const since = cursor;
        const fresh = await listAll({ status:'unread', receiveTimestamp:{ $gte:since } }, requestToken);
        if (!current()) return;
        const chatChecks = new Map();
        for (const message of fresh.reverse()) {
          if (seen.has(message.id)) continue;
          const isRead = await alreadyRead(message, chatChecks);
          if (!current()) return;
          if (isRead) {
            await read(message.id, requestToken).catch(function () {});
            if (!current()) return;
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
            const unread = new Set((await list({ status:'unread', id:{ $in:batch } }, 100, 0, requestToken)).map(m => m.id));
            if (!current()) return;
            batch.forEach(function (id) {
              if (unread.has(id)) return;
              pending.delete(id);
              if (active?.id === id) closePopup();
            });
          }
        }
        if (!current()) return;
        showNext();
        const count = (await api('myInAppMessages:count', undefined, requestToken)).data.count;
        if (!current()) return;
        if (Number.isSafeInteger(count) && count >= 0) {
          unreadCount = count;
          window.crmTabNoticeTitle?.setCount(count, requestToken);
        }
        paintBell();
      } catch (e) {
        if (current() && (e.status === 401 || e.status === 403)) window.crmTabNoticeTitle?.setCount(null, requestToken);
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
    window.crmDismissReadMeetingPopups = function (ids, requestToken) {
      if (!belongs(requestToken)) return;
      const readIds = new Set(ids.map(String));
      readRevision++;
      pending.forEach(function (message, id) { if (readIds.has(String(id))) {pending.delete(id); if (active?.id === id) closePopup();} });
      if (!inbox.hidden) {
        Array.from(inboxList.children).forEach(button => {if (readIds.has(button.dataset.noticeId)) button.remove();});
        readAll.disabled = !inboxList.childElementCount || !!bulkLease;
        if (!inboxList.childElementCount) inboxStatus.textContent = 'Нет непрочитанных уведомлений';
      }
      window.crmShowNoticeReadSnapshot?.(null,requestToken);
      showNext();
    };
    window.crmRefreshNotificationPopups = refresh;
    refresh();
    setInterval(refresh, 4000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', function (event) { if (!event.key || event.key === 'NOCOBASE_TOKEN') refresh(); });
  })();
}
