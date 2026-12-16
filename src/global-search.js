
if (!document.getElementById('cm-reg-search-style')) {
  const style = document.createElement('style');
  style.id = 'cm-reg-search-style';
  style.textContent = `
    .cm-reg-search { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; }
    #global-search-input { flex:1 1 240px; min-width:0; max-width:420px; min-height:38px; appearance:none; padding:6px 12px; border:1px solid #c3cad8; border-radius:6px; }
    .cm-reg-create { display:flex; flex-wrap:wrap; gap:8px; }
    .cm-reg-create button { min-height:38px; border:1px solid #c3cad8; background:#fff; color:#1c2d58; border-radius:6px; padding:6px 12px; font:inherit; font-size:13px; font-weight:600; cursor:pointer; }
    .cm-reg-create #cm-create-btn { border-color:#1c2d58; background:#1c2d58; color:#fff; }
    .cm-reg-create button:focus-visible { outline:2px solid #2f4a8a; outline-offset:2px; }
    @media (max-width:700px) {
      #global-search-input, .cm-reg-create { flex:1 1 100%; max-width:none; }
      #global-search-input { height:42px; }
      .cm-reg-create button { flex:1 1 120px; min-height:42px; padding-inline:6px; }
    }
  `;
  document.head.appendChild(style);
}
ctx.render(`<div class="cm-reg-search"><input id="global-search-input" type="search" aria-label="Поиск по договорам" title="Поиск по номеру, арендатору, объекту или контакту" placeholder="Поиск по договорам" class="ant-input"><div class="cm-reg-create" role="group" aria-label="Создание договоров"></div></div>`);
if (ctx.element && ctx.element.addEventListener) {
  let timeout;
  const FIELDS = ['contract_number','object_name','object_kind','tenant_name','email','phone','tenant_fio'];
  ctx.element.addEventListener('input', (e) => {
    const input = e.target;
    if (input?.id !== 'global-search-input') return;
    clearTimeout(timeout);
    const val = (input.value || '').trim();
    const uid = window.__activeRegistryTable || 'ozazmpm4o4v';
    const role = ctx.api.auth?.role;
    const token = localStorage.getItem('NOCOBASE_TOKEN');
    timeout = setTimeout(async () => {
      if (!input.isConnected || (input.value || '').trim() !== val ||
          uid !== (window.__activeRegistryTable || 'ozazmpm4o4v') ||
          role !== ctx.api.auth?.role || token !== localStorage.getItem('NOCOBASE_TOKEN')) return;
      const target = ctx.model.flowEngine.getModel(window.__cmRegistryTableUid ? window.__cmRegistryTableUid(uid) : uid);
      if (!target || !target.resource) return;
      if (!val) {
        target.resource.removeFilterGroup('search');
      } else {
        target.resource.addFilterGroup('search', {'$or': FIELDS.map(f => ({[f]: {'$includes': val}}))});
      }
      target.resource.setPage(1);
      try { await target.resource.refresh(); } catch (e) { /* native resource reports errors */ }
    }, 300);
  });
}
