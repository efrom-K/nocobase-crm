// Проверка перед необязательными запросами. Права на данные проверяет сервер.
async function crmCanRequest(resource, action) {
  const token = localStorage.getItem('NOCOBASE_TOKEN');
  if (!token) return false;
  const role = ctx.api.auth?.role;
  let cache = window.__crmPermissions;
  if (!cache || cache.token !== token || cache.role !== role || Date.now() - cache.at >= 60000) {
    const promise = ctx.api.request({ url: 'roles:check', skipNotify: true })
      .then(function(res) { return res.data?.data; })
      .catch(function() { return null; });
    cache = window.__crmPermissions = { token: token, role: role, at: Date.now(), promise: promise };
  }
  const acl = await cache.promise;
  if (!acl) return true;
  if (acl.allowAll) return true;
  const name = acl.actionAlias?.[action] || action;
  if (Object.prototype.hasOwnProperty.call(acl.actions || {}, resource + ':' + name)) return true;
  return !acl.resources?.includes(resource) && !!acl.strategy?.actions?.includes(name);
}
