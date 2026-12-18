// @include src/_crm-loading-shapes.js
// @include src/_crm-permissions.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// «Пароли» (/admin/vaultpage01, блок vaultblock01) — Vaultwarden внутри CRM: /vault/ на том же домене.
// Caddy (svc /opt/crm-gateway/caddy/Caddyfile) требует входа в NocoBase для /vault/, панель /vault/admin закрыта.
// В офисе по адресу :13000 пути /vault/ нет — ведём на домен.
if (location.port) {
  ctx.render('<section data-crm-vault aria-label="Пароли"><h2 class="ws-title">Пароли</h2><p class="ws-empty">Из этого адреса офиса хранилище открывается в новой вкладке. <a href="https://crm.ykinvest.ru/vault/" target="_blank" rel="noopener">Открыть хранилище ↗</a></p></section>');
} else {
  ctx.render('<div class="vw-wrap"></div>');
  // iframe — через createElement: строковый HTML в ctx.render вырезает <iframe>
  const vwFrame = document.createElement('iframe');
  vwFrame.src = '/vault/'; vwFrame.title = 'Пароли';
  vwFrame.style.cssText = 'width:100%;border:0;display:block;background:#fff;';
  const vwWrap = ctx.element && ctx.element.querySelector('.vw-wrap');
  if (vwWrap) vwWrap.appendChild(vwFrame);
  const vwFit = function() { if (vwFrame) vwFrame.style.height = Math.max(480, window.innerHeight - vwFrame.getBoundingClientRect().top - 24) + 'px'; };
  vwFit(); setTimeout(vwFit, 300);
  window.addEventListener('resize', vwFit);
}
// @include src/_crm-workspace-ui.js
