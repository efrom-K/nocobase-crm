// Canonical workspace surfaces are based on Главная → Компания / Сводка and the contract register.
// Opt in via the specific component selectors below. Never style anonymous controls or external iframes.
(function installWorkspaceUi() {
  if (typeof document === 'undefined' || !document.head || document.getElementById('crm-workspace-ui')) return;
  const style = document.createElement('style');
  style.id = 'crm-workspace-ui';
  style.textContent = `
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,#ml-root,[data-it-work],[data-crm-vault],
    .rq-modal,.tk-modal,.hr-modal,.cs-drawer,.cs-modal,.cs-panel,.ml-modal-wrap,.ml-compose,.msgr-modal-mask,.msgr-chat-window,.msgr-root) {
  --ws-ink:#1f2433; --ws-muted:#505d74; --ws-accent:#1c2d58; --ws-hover:#eef2f9;
  --ws-surface:#fff; --ws-tint:#f3f5f9; --ws-line:#dfe3ec; --ws-strong:#c3cad8;
  --ws-focus:#2f4a8a; --ws-danger:#a83232; --ws-danger-bg:#faeeee;
  --ws-title:650 20px/1.25 var(--kn-tilda,"Tilda Sans","Segoe UI",sans-serif);
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work],[data-crm-vault])
  :is(.rq-head,.tk-head,.hr-head,.op-head,.cal-head,.it-head) {
  gap:8px 12px; margin-bottom:16px; flex-wrap:wrap;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work],[data-crm-vault])
  :is(.rq-title,.tk-title,.hr-title,.op-title,.cal-title,[data-it-title],.ws-title) {
  font:var(--ws-title); color:var(--ws-accent); min-width:0; overflow-wrap:anywhere; margin:0;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work])
  :is(.rq-new,.tk-new,.hr-new,.it-primary,.ws-primary) {
  min-height:38px; box-sizing:border-box; border:1px solid var(--ws-accent);
  border-radius:6px; padding:6px 12px; background:var(--ws-accent); color:#fff;
  text-align:center; font-size:13.5px; font-weight:600; white-space:normal;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work])
  :is(.rq-new,.tk-new,.hr-new,.it-primary,.ws-primary):hover:not(:disabled) {
  background:var(--ws-focus); border-color:var(--ws-focus);
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-objplan,[data-it-work])
  :is(.rq-filters,.tk-filters,.hr-filters,.op-toolbar,.it-bar) {
  gap:8px; max-width:100%; min-width:0;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,[data-it-work])
  :is(.rq-card,.tk-card,.hr-card,.it-card,.pay-stats-card) {
  min-width:0; border-color:var(--ws-line); border-radius:8px; background:var(--ws-surface);
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work],.cs-panel,[data-crm-vault])
  :is(.rq-empty,.tk-empty,.hr-empty,.cal-empty,.it-empty,.cs-empty,.ws-empty) {
  color:var(--ws-muted); background:var(--ws-tint); border:1px solid var(--ws-line);
  border-radius:8px; padding:12px 16px; text-align:left; overflow-wrap:anywhere;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work],.cs-panel,[data-crm-vault])
  :is(.rq-empty,.tk-empty,.hr-empty,.cal-empty,.it-empty,.cs-empty,.ws-empty)[role=alert] {
  color:var(--ws-danger); background:var(--ws-danger-bg); border-color:#edc4c4;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,#ml-root,[data-it-work],
    .rq-modal,.tk-modal,.hr-modal,.cs-panel,.cs-modal,.ml-modal-wrap,.ml-compose,.msgr-modal-mask,.msgr-chat-window,.msgr-root,[data-crm-vault])
  :is(button,a[href],input,select,textarea,summary,[tabindex="0"]):focus-visible {
  outline:2px solid var(--ws-focus); outline-offset:2px;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,[data-it-work])
  :is(.rq-card,.tk-card,.hr-card,.it-table,.pay-stats-scroll):has(table) {
  overflow-x:auto; min-width:0; overscroll-behavior-inline:contain;
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,[data-it-work])
  :is(.rq-card,.tk-card,.hr-card,.it-table,.pay-stats-scroll) th {
  background:#e9edf5; border-bottom:2px solid var(--ws-strong); color:var(--ws-ink);
}
:is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,[data-it-work])
  :is(.rq-card,.tk-card,.hr-card,.it-table,.pay-stats-scroll) :is(td.n,th.n,td.num,th.num) { font-variant-numeric:tabular-nums; }
:is(.rq-modal,.tk-modal,.hr-modal,.cs-panel,.cs-modal,.ml-modal-wrap,.ml-compose,.msgr-modal-mask)
  :is(.rq-actions,.tk-actions,.hr-actions,.cs-actions,.ml-modal-foot,.ml-member-actions,.msgr-modal-foot) { gap:8px; flex-wrap:wrap; }


/* List/board tracks must not consume the whole viewport when a panel is narrow. */
:is(#crm-req,#crm-tasks,#crm-payments-page) .kb { min-width:0; overflow-x:auto; overscroll-behavior-inline:contain; }
:is(#crm-req,#crm-tasks,#crm-payments-page) .kb-col-h { overflow-wrap:anywhere; }
:is(#crm-req,#crm-tasks,#crm-payments-page) :is(.rq-row,.tk-row,.kb-card)[role=button]:focus-visible { outline-offset:-2px; }
@media (min-width:701px) {
  :is(#crm-req,#crm-tasks,#crm-payments-page) .kb { grid-template-columns:repeat(var(--n,5),minmax(152px,1fr)); }
}
@media (max-width:700px) {
  :is(#crm-req,#crm-tasks,#crm-payments-page) :is(.rq-row-title,.rq-row-sub,.tk-row-title,.tk-row-meta span,.tk-row-side) {
    white-space:normal; overflow-wrap:anywhere;
  }
  :is(#crm-req,#crm-tasks,#crm-payments-page) :is(.rq-row,.tk-row) { padding:8px 12px; }
}
/* Action rows only: leave inline editor, icon-only and destructive control variants intact. */
:is(.rq-modal,.tk-modal,.hr-modal,.cs-modal,.cs-panel) :is(.rq-box-t,.tk-box-t,.hr-box-t,.cs-title) {
  min-width:0; overflow-wrap:anywhere; color:var(--ws-accent);
}
:is(.rq-modal,.tk-modal,.hr-modal,.cs-modal,.cs-panel) :is(.rq-actions,.tk-actions,.hr-actions,.cs-actions)
  > :is(.rq-btn,.tk-btn,.hr-btn,.cs-btn):not(.sm) {
  min-height:36px; box-sizing:border-box; max-width:100%; overflow-wrap:anywhere;
}
:is(.rq-modal,.hr-modal) :is(.rq-form,.hr-form) :is(input:not([type=checkbox],[type=radio]),select,textarea) {
  box-sizing:border-box; min-width:0; max-width:100%;
}
.rq-modal :is(.rq-desc,.rq-meta,.rq-ev) { overflow-wrap:anywhere; }
.rq-modal .rq-comment textarea { min-width:0; }
@media (max-width:700px) {
  :is(.rq-modal,.tk-modal,.hr-modal,.cs-modal,.cs-panel) :is(.rq-actions,.tk-actions,.hr-actions,.cs-actions)
    > :is(.rq-btn,.tk-btn,.hr-btn,.cs-btn):not(.sm) { min-height:44px; }
  .rq-modal .rq-comment { flex-wrap:wrap; }
  .rq-modal .rq-comment textarea { flex:1 1 100%; }
  .rq-modal .rq-ev { flex-wrap:wrap; gap:4px 8px; }

  :is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work])
    :is(.rq-new,.tk-new,.hr-new,.it-primary,.ws-primary) { min-height:44px; }
  :is(#crm-req,#crm-tasks,#crm-hr,#crm-aho,#crm-payments-page,#crm-cal,#crm-objplan,[data-it-work])
    :is(.rq-filters,.tk-filters,.hr-filters,.op-toolbar,.it-bar) > :is(input,select) { max-width:100%; }
}
`;
  document.head.appendChild(style);
})();

// Only custom row-buttons use this; native buttons and nested controls handle their own keys.
function crmWorkspaceRowKey(event) {
  if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
      (event.key !== 'Enter' && event.key !== ' ')) return;
  const row = event.target;
  if (!row.matches?.('[data-open][role="button"][tabindex="0"]')) return;
  event.preventDefault();
  row.click();
}
