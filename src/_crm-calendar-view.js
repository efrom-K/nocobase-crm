// Общая разметка и оформление месяца для календаря и совещаний.
function crmCalendarEsc(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function crmCalendarMonthHeading(month, today) {
  const name = new Date(month + '-01T00:00:00Z').toLocaleDateString('ru-RU', {month: 'long', year: 'numeric', timeZone: 'UTC'});
  return '<div class="cal-mh"><button type="button" data-act="mprev" aria-label="Предыдущий месяц">‹</button><b>'
    + name.charAt(0).toUpperCase() + name.slice(1) + '</b><button type="button" data-act="mnext" aria-label="Следующий месяц">›</button>'
    + (month !== today.slice(0, 7) ? '<button type="button" data-act="mnow" class="cal-link">Сегодня</button>' : '') + '</div>';
}

function crmCalendarMonthGrid({month, today, selected, byDate, dayTitle, color}) {
  const first = new Date(month + '-01T00:00:00Z');
  const start = first.getTime() - ((first.getUTCDay() + 6) % 7) * 86400000;
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const day = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const outside = day.slice(0, 7) !== month;
    if (i === 35 && outside) break;
    const entries = byDate[day] || [];
    cells += '<button type="button" class="cal-cell' + (outside ? ' out' : '') + (day === today ? ' today' : '') + (day === selected ? ' sel' : '')
      + '" data-day="' + day + '" aria-pressed="' + (day === selected) + '" aria-label="' + crmCalendarEsc(dayTitle(day) + ', событий: ' + entries.length) + '">'
      + '<span class="cal-cell-top"><span class="cal-n">' + Number(day.slice(8)) + '</span>'
      + (entries.length ? '<span class="cal-count">' + entries.length + '</span>' : '') + '</span>'
      + entries.slice(0, 2).map(item => '<span class="cal-dot" style="--c:' + color(item) + ';">' + crmCalendarEsc(item.title) + '</span>').join('')
      + '</button>';
  }
  return '<div class="cal-grid">' + ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(day => '<div class="cal-wd">' + day + '</div>').join('') + cells + '</div>';
}

function crmCalendarInstallStyles() {
  if (document.getElementById('crm-cal-style')) return;
  const st = document.createElement('style');
  st.id = 'crm-cal-style';
  st.textContent = `
    .cal { color:#1f2433; font-size:14px; }
    [aria-label="Открыть ИИ-чат"] { display:none !important; }
    .cal-head, .cal-tools, .cal-heading { display:flex; align-items:center; flex-wrap:wrap; gap:8px; }
    .cal-head { justify-content:space-between; margin-bottom:12px; }
    .cal-tools { padding:0 0 16px; margin-bottom:16px; border-bottom:1px solid #dfe3ec; gap:8px 16px; }
    .cal-title { margin:0; color:#1c2d58; font-size:20px; font-weight:700; line-height:1.35; }
    .cal-chips { display:flex; gap:8px; flex-wrap:wrap; }
    .cal-chip, .cal-seg button, .cal-mh button { min-height:36px; border:1px solid #c3cad8; background:#fff; border-radius:6px; padding:4px 12px; font:inherit; font-size:13px; cursor:pointer; color:#3a4256; }
    .cal-chip.on { background:#f3f5f9; color:#1c2d58; font-weight:600; }
    .cal-chip[data-group]::before { content:''; display:inline-block; width:8px; height:8px; margin-right:6px; border-radius:50%; background:var(--c); vertical-align:1px; }
    .cal-chip[data-group]:not(.on)::before { opacity:.35; }
    .cal-refresh:disabled { opacity:.65; cursor:default; }
    .cal-mine { color:#3a4256; display:flex; align-items:center; gap:8px; min-height:36px; cursor:pointer; }
    .cal-mine input { accent-color:#1c2d58; }
    .cal-seg { display:flex; gap:4px; background:#f3f5f9; border-radius:8px; padding:4px; }
    .cal-seg button { background:transparent; border-color:transparent; }
    .cal-seg button.on { background:#fff; color:#1c2d58; font-weight:600; border-color:#dfe3ec; }
    .cal-days, .cal-late { max-width:1100px; }
    .cal-day { display:grid; grid-template-columns:144px minmax(0,1fr); align-items:start; gap:12px; min-width:0; padding:12px 0; border-top:1px solid #dfe3ec; }
    .cal-days .cal-day:first-child { border-top:0; padding-top:0; }
    .cal-day-h { font-size:15px; font-weight:700; color:#1c2d58; margin:8px 0 0; }
    .cal-day-events { display:grid; gap:8px; min-width:0; }
    .cal-more-b { justify-self:start; border:none; background:none; color:#1c2d58; font:inherit; font-size:13px; cursor:pointer; min-height:36px; padding:4px 8px; text-decoration:underline; }
    .cal-it { display:flex; align-items:flex-start; gap:12px; min-width:0; padding:8px 12px; border:1px solid #e7ebf3; border-left:3px solid var(--c); border-radius:6px; cursor:pointer; background:#f8f9fc; color:inherit; text-decoration:none; }
    .cal-it:hover { background:#eef2f9; color:#1c2d58; }
    .cal-copy { display:grid; gap:4px; min-width:0; }
    .cal-d { font-variant-numeric:tabular-nums; color:#a83232; font-size:13px; min-width:40px; }
    .cal-t { font-weight:600; line-height:1.4; overflow-wrap:anywhere; }
    .cal-s { color:#505d74; font-size:13px; line-height:1.35; overflow-wrap:anywhere; }
    .cal-late { margin-bottom:16px; }
    .cal-late .cal-it { margin-bottom:8px; }
    .cal-late-h { min-height:36px; border:1px solid #e7b9b9; background:#f9eded; color:#a83232; border-radius:6px; padding:4px 12px; font:inherit; font-size:13px; font-weight:700; cursor:pointer; margin-bottom:8px; }
    .cal-late-h span { font-weight:500; text-decoration:underline; margin-left:8px; }
    .cal-empty { color:#505d74; padding:16px 0; text-align:center; }
    .cal-mh { display:flex; align-items:center; gap:8px; margin-bottom:12px; color:#1c2d58; }
    .cal-mh button { min-width:36px; }
    .cal-mh .cal-link { border:none; color:#1c2d58; text-decoration:underline; }
    .cal-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); border-top:1px solid #dfe3ec; border-left:1px solid #dfe3ec; }
    .cal-wd { font-size:13px; font-weight:600; color:#505d74; padding:8px; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; background:#f3f5f9; }
    .cal-cell { min-height:88px; padding:4px 8px; display:flex; flex-direction:column; gap:4px; border:0; border-right:1px solid #dfe3ec; border-bottom:1px solid #dfe3ec; background:#fff; cursor:pointer; min-width:0; text-align:left; color:#1f2433; font:inherit; }
    .cal-cell.out { background:#f8f9fc; color:#68748a; }
    .cal-cell:hover, .cal-cell.sel { background:#eef2f9; }
    .cal-cell-top { display:flex; width:100%; align-items:center; justify-content:space-between; gap:4px; }
    .cal-cell.today .cal-n { background:#1c2d58; color:#fff; border-radius:6px; }
    .cal-n { font-size:13px; font-weight:700; padding:2px 4px; }
    .cal-count { font-size:12px; color:#505d74; background:#e9edf5; border-radius:4px; padding:0 4px; }
    .cal-dot { width:100%; font-size:12px; line-height:16px; border-left:2px solid var(--c); padding-left:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#3a4256; box-sizing:border-box; }
    .cal-month-day { max-width:1100px; margin-top:16px; }
    .cal button:focus-visible, .cal a:focus-visible, .cal input:focus-visible { outline:2px solid #2f4a8a; outline-offset:2px; }
    @media (max-width:700px) {
      .cal-head { align-items:flex-start; }
      .cal-title { font-size:18px; }
      .cal-chip, .cal-seg button, .cal-mh button { min-height:44px; }
      .cal-day { grid-template-columns:minmax(0,1fr); gap:8px; }
      .cal-day-h { margin:0; }
      .cal-wd { padding:4px; text-align:center; }
      .cal-cell { min-height:52px; padding:4px; }
      .cal-cell-top { flex-direction:column; gap:2px; }
      .cal-dot { display:none; }
    }
  `;
  document.head.appendChild(st);
}
