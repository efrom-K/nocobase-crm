'use strict';

const {createHash, createSign} = require('node:crypto');
const {readFileSync} = require('node:fs');
const {DatabaseSync} = require('node:sqlite');

const tokenPattern = /^[A-Za-z0-9_:\-]{32,512}(?![\s\S])/;
const day = 86400_000;
const lease = 30 * day;
const scope = 'https://www.googleapis.com/auth/firebase.messaging';
const oauth = 'https://oauth2.googleapis.com/token';

const channelLabels = new Map([
  ['messenger', 'Мессенджер'], ['mail', 'Почта'], ['tasks', 'Задачи'],
  ['requests', 'Заявки'], ['hr', 'Кадры'], ['aho', 'АХО'],
  ['deadlines', 'Договоры'], ['status', 'Договоры'], ['assigned', 'Договоры'],
  ['contract_chat', 'Чат по договору'],
]);

function pushMessage(notice) {
  const path = notice.url ?? (['status', 'deadlines', 'assigned'].includes(notice.channel)
    ? '/admin/b5znz7yxpy3' : null);
  const destination = typeof path === 'string' && path.length <= 1024 &&
    /^\/admin\/[\w-]+(?:\/[\w-]+)*\/?(?:[?#][^\s\\]*)?$/u.test(path) &&
    !/[\x00-\x1f\x7f]/u.test(path) ? path : null;
  const page = destination?.split(/[?#]/, 1)[0];
  const channel = page === '/admin/payreqpage1'
    ? 'Заявки на оплату' : page === '/admin/meetpage01' ? 'Совещания' : channelLabels.get(notice.channel);
  const clean = (value, limit) => [...String(value || '').replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim()].slice(0, limit).join('');
  const messenger = notice.channel === 'messenger';
  const sender = messenger ? clean(notice.sender, 120) : '';
  const preview = messenger ? clean(notice.preview, 160) : '';
  const title = sender || (channel ? 'КН CRM · ' + channel : 'КН CRM');
  const tag = destination
    ? 'crm-' + createHash('sha256').update(destination).digest('hex').slice(0, 24)
    : 'crm-' + (channel ? notice.channel : 'general');
  return {
    notification: {title, body:preview || (messenger ? 'Новое сообщение' : 'Новое уведомление в КН CRM')},
    ...(destination ? {data:{crm_path:destination}} : {}),
    android: {ttl:'3600s', ...(messenger ? {priority:'HIGH'} : {}),
      notification:{channel_id:'crm_live', tag, visibility:'PRIVATE'}},
  };
}

function openDevices(filename) {
  const db = new DatabaseSync(filename);
  db.exec(`CREATE TABLE IF NOT EXISTS devices (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL, cursor INTEGER NOT NULL,
    expires INTEGER NOT NULL
  )`);
  const register = db.prepare(`INSERT INTO devices VALUES (?, ?, ?, ?)
    ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id, expires=excluded.expires,
    cursor=CASE WHEN devices.user_id=excluded.user_id THEN devices.cursor ELSE excluded.cursor END`);
  const forUser = db.prepare('SELECT token FROM devices WHERE user_id=? AND expires>?');
  const remove = db.prepare('DELETE FROM devices WHERE token=?');
  const advance = db.prepare('UPDATE devices SET cursor=? WHERE token=? AND user_id=? AND cursor=?');
  const due = db.prepare('SELECT * FROM devices WHERE expires > ? ORDER BY cursor LIMIT 100');
  const prune = db.prepare('DELETE FROM devices WHERE expires <= ?');
  const current = db.prepare('SELECT user_id FROM devices WHERE token=?');
  return {register, forUser, remove, advance, due, prune, current};
}

function createMobilePush(env, filename = '/app/knowledge/mobile-push.sqlite') {
  if (!env.MOBILE_PUSH_FCM_KEY || !env.MOBILE_PUSH_PG_URL) return null;
  const key = JSON.parse(readFileSync(env.MOBILE_PUSH_FCM_KEY, 'utf8'));
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(key.project_id) || !key.client_email || !key.private_key) {
    throw new Error('Invalid mobile push configuration');
  }
  const {Pool} = require('pg');
  const pg = new Pool({connectionString: env.MOBILE_PUSH_PG_URL, max: 1, statement_timeout: 5000,
    connectionTimeoutMillis: 5000});
  pg.on('error', () => console.error('mobile push: database connection lost'));
  const {register, forUser, remove, advance, due, prune, current} = openDevices(filename);
  let accessToken, refreshAt = 0, running = false;

  async function bearer() {
    if (Date.now() < refreshAt) return accessToken;
    const iat = Math.floor(Date.now() / 1000);
    const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = encode({alg:'RS256', typ:'JWT'}) + '.' +
      encode({iss:key.client_email, scope, aud:oauth, iat, exp:iat+3600});
    const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url');
    const response = await fetch(oauth, {method:'POST', signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion:unsigned+'.'+signature})});
    if (!response.ok) throw new Error('FCM authorization failed: ' + response.status);
    const data = await response.json();
    if (!data.access_token || !data.expires_in) throw new Error('Invalid FCM authorization response');
    accessToken = data.access_token;
    refreshAt = Date.now() + (data.expires_in - 60) * 1000;
    return accessToken;
  }

  async function deliver(token, userId, payload, expires = Infinity) {
    const authorization = await bearer();
    if (current.get(token)?.user_id !== userId) return 'removed';
    if (Date.now() >= expires) return;
    const response = await fetch('https://fcm.googleapis.com/v1/projects/' + key.project_id + '/messages:send', {
      method:'POST', signal:AbortSignal.timeout(10000),
      headers:{Authorization:'Bearer '+authorization, 'Content-Type':'application/json'},
      body:JSON.stringify({message:{token, ...payload}}),
    });
    if (response.ok) return;
    const data = await response.json();
    if (data.error?.details?.some(item => item.errorCode === 'UNREGISTERED')) {
      if (current.get(token)?.user_id === userId) remove.run(token);
      return 'removed';
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('FCM send failed: ' + response.status);
    }
    console.error('mobile push: FCM send failed:', response.status);
  }

  async function tick() {
    if (running) return;
    running = true;
    try {
      const now = Date.now();
      prune.run(now);
      const upper = now-1000;
      const devices = due.all(now).filter(device => device.cursor < upper);
      if (!devices.length) return;
      const oldest = Math.max(now-day, Math.min(...devices.map(device => device.cursor)));
      const userIds = [...new Set(devices.map(device => device.user_id))];
      const {rows} = await pg.query(`SELECT DISTINCT ON (user_id, channel, url)
          user_id, EXTRACT(EPOCH FROM created_at) * 1000 AS latest, channel, sender, url, preview
        FROM public.crm_mobile_push_notices WHERE user_id=ANY($1::bigint[])
          AND created_at>$2 AND created_at<=$3 ORDER BY user_id, channel, url, created_at DESC, notice_id DESC`,
        [userIds, new Date(oldest), new Date(upper)]);
      const byUser = Map.groupBy(rows, row => Number(row.user_id));
      deliverDevice: for (const device of devices) {
        for (const notice of byUser.get(device.user_id) || []) {
          if (Number(notice.latest) <= device.cursor) continue;
          const status = await deliver(device.token, device.user_id, pushMessage(notice));
          if (status === 'removed') continue deliverDevice;
        }
        advance.run(upper, device.token, device.user_id, device.cursor);
      }
    } catch (error) {
      console.error('mobile push:', /^FCM /.test(error.message) ? error.message : 'delivery cycle failed');
    } finally {
      running = false;
    }
  }

  setInterval(tick, 4000).unref();
  return {
    async call(users, notice) {
      const now = Date.now();
      const payload = {
        data: {
          rtc_kind: notice.kind, rtc_id: notice.id, rtc_expires: String(notice.expires),
          rtc_video: notice.video ? '1' : '0',
        },
        android: {priority:'HIGH', ttl: Math.ceil(Math.max(0, notice.expires-now)/1000) + 's'},
      };
      for (const userId of new Set(users)) {
        const devices = forUser.all(userId, now);
        await Promise.all(devices.map(({token}) => deliver(token, userId, payload, notice.expires)));
      }
    },
    register(token, userId) { const now = Date.now(); register.run(token, userId, now, now+lease); },
    remove(token) { remove.run(token); },
  };
}

module.exports = {createMobilePush, openDevices, tokenPattern, pushMessage};
