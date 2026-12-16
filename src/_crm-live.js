// One poll pipeline per mounted workspace. Modules continue owning their own data and UI.
// touch() realigns the signature after a local write so its own change won't cause a second reload.
function crmLive(name, colls, reload, root) {
  const key = '__crmLive_' + name;
  if (typeof window[key] === 'function') window[key]();
  else if (window[key]) clearInterval(window[key]);
  const element = typeof root === 'function' ? root() : root;
  const pathname = window.location.pathname;
  function identity() {
    try {
      const token = localStorage.getItem('NOCOBASE_TOKEN');
      return token ? JSON.stringify([token, ctx.api.auth?.role || '']) : '';
    } catch (e) { return ''; }
  }
  const scope = identity();
  let stopped = false, inFlight = false, last = null, generation = 0, realign = true;
  let timer = 0, queued = 0;
  function mounted() {
    if (stopped) return false;
    if (!scope || !element || !element.isConnected || window.location.pathname !== pathname || identity() !== scope) {
      stop();
      return false;
    }
    return true;
  }
  function visible() {
    if (!mounted() || document.hidden) return false;
    // Embedded workspace tabs can stay mounted but be hidden by NocoBase.
    return !element.getClientRects || element.getClientRects().length > 0;
  }
  async function signature() {
    const results = await Promise.all(colls.map(async function(c) {
      if (!(await crmCanRequest(c, 'list'))) return 'denied';
      if (!visible()) return null;
      try {
        const res = await ctx.api.request({ url: c + ':list', params: { fields: ['id', 'updatedAt'], sort: ['-updatedAt'], pageSize: 1 }, skipNotify: true });
        const d = res?.data, row = d?.data?.[0];
        if (!d || !Array.isArray(d.data)) return null;
        return ((d.meta || {}).count || 0) + '@' + (row?.updatedAt || '');
      } catch (err) {
        return err.response?.status === 403 ? 'denied' : null;
      }
    }));
    return results.includes(null) ? null : results.join('|');
  }
  function occupied() {
    const a = document.activeElement;
    return !!(document.querySelector('.tk-modal, .rq-modal, .hr-modal, .kb-form, .drag')
      || (a && a !== document.body && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable)));
  }
  function schedule() {
    if (!queued && visible()) queued = setTimeout(function() { queued = 0; poll(); }, 25);
  }
  async function poll() {
    if (inFlight || !visible()) return;
    inFlight = true;
    const pass = generation;
    try {
      const result = await signature();
      if (result === null || pass !== generation || !visible()) return;
      if (realign || last === null) { last = result; realign = false; }
      else if (result !== last && !occupied()) {
        await reload();
        if (pass === generation && visible()) last = result;
      }
    } catch (e) { /* transient fault: next real observation may retry */ }
    finally {
      inFlight = false;
      if (pass !== generation && realign) schedule();
    }
  }
  function touch() {
    if (!mounted()) return;
    generation++;
    realign = true;
    schedule();
  }
  function wake() {
    if (visible()) schedule();
  }
  function stop() {
    stopped = true;
    clearTimeout(queued);
    clearInterval(timer);
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('focus', wake);
    window.removeEventListener('popstate', wake);
    window.removeEventListener('storage', wake);
    if (window[key] === stop) delete window[key];
  }
  window[key] = stop;
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('popstate', wake);
  window.addEventListener('storage', wake);
  timer = setInterval(poll, 15000);
  schedule();
  return touch;
}
