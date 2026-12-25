// @include src/_crm-loading-shapes.js
// @include src/_crm-dashboard-pdf.js
// @include src/_crm-permissions.js
// Один код — две страницы (режим по адресу):
//  • «Сотрудники (тест)» (/admin/hrpage01, блок crmblock003) — общий раздел для всех: справочник, структура, отпуска; только просмотр.
//  • «Дашборд HR» — вкладка «Кадры» на «Главной» (/admin/dashpage01/tab/hometabhr01, блок crmblock007; старая /admin/hrdash01, crmblock004, оставлена для ссылок) — рабочее место HR-службы: без вкладок, главный экран = плитки разделов
//    + лента «Требует внимания»; клик по плитке открывает раздел, «← Дашборд HR» возвращает. Разделы: сотрудники (сводная таблица и структура), отпуска,
// охрана труда (обучение, инструктажи, пожарная безопасность, СОУТ), воинский учёт (по организациям и людям), документы и мероприятия
// (ЛНА, мотивация, корпоративы). Разделы повторяют рабочие папки HR: всё ведётся по юрлицам (их больше десятка, человек может быть в нескольких).
// Коллекции — scripts/setup_crm_hr.py. Закрытые данные (паспорт, воинский учёт, мотивация) — crm_hr_private: сервер отдаёт их
// только ролям admin и hr, поэтому «можно править» = «сервер отдал закрытые данные». Остальные видят справочник и отпуска.
// единый вид выпадающих списков и кнопок «Выберите файл» во всех блоках CRM — тот же фрагмент в каждом блоке, где они есть
// (не в branding/global.css: его браузеры кэшируют на год, правка дошла бы только после Ctrl+F5)
if (!document.getElementById('crm-controls-style')) {
  const st = document.createElement('style');
  st.id = 'crm-controls-style';
  st.textContent = `
    select:not([multiple]):not([size]) { -webkit-appearance:none; -moz-appearance:none; appearance:none; cursor:pointer;
      background-color:#fff; border:1px solid #c3cad8; border-radius:6px; color:#1f2433; font-family:inherit; line-height:1.4;
      padding-right:30px !important; text-overflow:ellipsis; transition:border-color .2s, box-shadow .2s;
      background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 4.5 6 8l3.5-3.5' fill='none' stroke='%238c8c8c' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") !important;
      background-repeat:no-repeat !important; background-position:right 10px center !important; background-size:12px 12px !important; }
    select:not([multiple]):not([size]):hover { border-color:#2f4a8a; }
    select:not([multiple]):not([size]):focus { outline:none; border-color:#1c2d58; box-shadow:0 0 0 2px rgba(28,45,88,.12); }
    select:not([multiple]):not([size]):disabled { background-color:#f3f5f9 !important; color:#8a92a3; cursor:not-allowed; border-color:#c3cad8; }
    select option { color:#1f2433; background:#fff; }
    select option:disabled { color:#8a92a3; }
    input[type=file] { font-family:inherit; font-size:13px; color:#3a4256; max-width:100%; }
    input[type=file]::file-selector-button { font:inherit; font-size:13px; color:#1c2d58; background:#fff; border:1px solid #c3cad8; border-radius:6px;
      padding:5px 12px; margin-right:10px; cursor:pointer; transition:border-color .2s, color .2s, background .2s; }
    input[type=file]::file-selector-button:hover { border-color:#1c2d58; background:#e9edf5; }
  `;
  document.head.appendChild(st);
}
if (!document.getElementById('crm-hr-style')) {
  const st = document.createElement('style');
  st.id = 'crm-hr-style';
  st.textContent = `
    .hr { color:#1f2433; font-size:14px; }
    [aria-label="Открыть ИИ-чат"] { display:none !important; }
    .hr-head { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:12px; }
    .hr-title { font-family:var(--kn-tilda,"Tilda Sans","Segoe UI",sans-serif); font-size:20px; font-weight:650; line-height:1.25; color:#1c2d58; }
    .hr-tabs { display:flex; gap:2px; border-bottom:1px solid #dfe3ec; margin-bottom:14px; flex-wrap:wrap; }
    .hr-tab { border:none; background:none; padding:9px 14px; font:inherit; font-size:14px; color:#3a4256; cursor:pointer; border-bottom:2px solid transparent; margin-bottom:-1px; }
    .hr-tab.on { color:#1c2d58; border-bottom-color:#1c2d58; font-weight:600; }
    .hr-tab b { font-weight:600; color:#5b6478; margin-left:4px; font-size:12.5px; }
    .hr-tab b.red { color:#c23b3b; }
    .hr-new { margin-left:auto; border:none; background:#1c2d58; color:#fff; border-radius:8px; padding:9px 18px; font:inherit; font-size:14px; font-weight:600; cursor:pointer; }
    .hr-new:hover { background:#2f4a8a; }
    .hr-bar { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; align-items:center; }
    .hr select, .hr input[type=text], .hr input[type=date], .hr input[type=number], .hr textarea,
    .hr-modal select, .hr-modal input[type=text], .hr-modal input[type=date], .hr-modal input[type=number], .hr-modal textarea {
      border:1px solid #c3cad8; border-radius:6px; padding:7px 10px; font:inherit; font-size:13.5px; background:#fff; color:#1f2433; box-sizing:border-box; }
    .hr-bar select { min-width:150px; }
    .hr-bar input[type=text] { flex:1; min-width:200px; }
    .hr-seg { display:inline-flex; border:1px solid #c3cad8; border-radius:6px; overflow:hidden; }
    .hr-seg button { border:none; background:#fff; padding:7px 12px; font:inherit; font-size:13px; cursor:pointer; color:#3a4256; }
    .hr-seg button.on { background:#1c2d58; color:#fff; font-weight:600; }
    .hr-only { display:flex; gap:10px; align-items:center; background:#eef2f9; border:1px solid #dde5f3; border-radius:8px; padding:8px 12px; margin-bottom:12px; font-size:13.5px; }
    .hr-tiles { display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:10px; margin-bottom:14px; }
    .hr-tile { border:1px solid #dfe3ec; border-radius:10px; padding:12px 14px; background:#fff; }
    .hr-tile[data-go], .hr-sect { cursor:pointer; }
    .hr-sect { display:flex; flex-direction:column; }
    .hr-sect { text-align:left; font:inherit; color:inherit; cursor:pointer; }
    .hr-att-jump { display:inline-block; margin:0 0 10px; color:#1c2d58; font-size:13px; font-weight:600; }
    .hr-sect:hover { border-color:#1c2d58; box-shadow:0 2px 8px rgba(28,45,88,.08); }
    .hr-tile-go { margin-top:auto; padding-top:6px; font-size:12.5px; color:#1c2d58; }
    .hr-sect .hr-tile-l { color:#1f2433; font-weight:600; font-size:13.5px; }
    .hr-tile[data-go]:hover { border-color:#dde5f3; }
    .hr-tile-l { font-size:12.5px; color:#5b6478; }
    .hr-tile-v { font-size:22px; font-weight:700; font-variant-numeric:tabular-nums; margin-top:2px; }
    .hr-tile-v.red { color:#c23b3b; }
    .hr-tile-n { font-size:12px; color:#5b6478; margin-top:2px; }
    .hr-cols { display:grid; grid-template-columns:minmax(0, 3fr) minmax(0, 2fr); gap:12px; align-items:start; }
    .hr-card { border:1px solid #dfe3ec; border-radius:8px; padding:12px 14px; background:#fff; min-width:0; overflow-x:auto; margin-bottom:12px; }
    .hr-card-t { font-weight:600; margin-bottom:8px; display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
    .hr-card-t .hr-btn { margin-left:auto; }
    .hr-card-t small { font-weight:400; color:#5b6478; }
    .hr-al { display:flex; gap:10px; align-items:flex-start; padding:8px 4px; border-bottom:1px solid #f3f5f9; cursor:pointer; font-size:13.5px; }
    .hr-al:hover { background:#eef2f9; }
    .hr-al:last-child { border-bottom:none; }
    .hr-dot { flex:none; width:8px; height:8px; border-radius:50%; margin-top:6px; }
    .hr-al-t { flex:1; min-width:0; }
    .hr-al-s { font-size:12px; color:#5b6478; }
    .hr table, .hr-modal table { width:100%; border-collapse:collapse; font-size:13px; }
    .hr th, .hr-modal th { text-align:left; font-weight:600; color:#3a4256; padding:6px 8px; border-bottom:1px solid #dfe3ec; white-space:nowrap; }
    .hr td, .hr-modal td { padding:6px 8px; border-bottom:1px solid #f3f5f9; font-variant-numeric:tabular-nums; }
    .hr th.n, .hr td.n { text-align:right; }
    .hr td .hr-none, .hr td .hr-ok, .hr td .hr-soon, .hr td .hr-late { white-space:nowrap; }
    .hr tr[data-emp], .hr tr[data-rec], .hr-modal tr[data-task] { cursor:pointer; }
    .hr tr[data-emp]:hover td, .hr tr[data-rec]:hover td, .hr-modal tr[data-task]:hover td { background:#eef2f9; }
    .hr-empty { color:#5b6478; padding:28px 12px; text-align:center; background:#f3f5f9; border-radius:8px; }
    .hr-empty b { display:block; color:#3a4256; font-size:15px; margin-bottom:4px; }
    .hr-hint { font-size:12px; color:#5b6478; margin-top:3px; }
    .hr-grp { display:flex; gap:10px; align-items:baseline; flex-wrap:wrap; font-weight:600; font-size:15px; margin:18px 0 8px; }
    .hr-grp span { font-weight:400; color:#5b6478; font-size:12.5px; }
    .hr-people { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:8px; }
    .hr-person { display:flex; gap:10px; align-items:flex-start; border:1px solid #dfe3ec; border-radius:10px; padding:10px 12px; background:#fff; cursor:pointer; min-width:0; }
    .hr-person:hover { border-color:#dde5f3; }
    .hr-list { padding:4px 8px; }
    .hr-list td { vertical-align:middle; }
    .hr-list td.nm { white-space:nowrap; }
    .hr-list td.nm .hr-ava { width:28px; height:28px; font-size:11px; display:inline-flex; vertical-align:middle; margin-right:10px; }
    .hr-list td.nm b { font-weight:600; margin-right:8px; }
    .hr-list td.nm .hr-chip { margin-right:4px; }
    .hr-list td.ph { white-space:nowrap; }
    .hr-list a { color:#1c2d58; text-decoration:none; }
    .hr-list tr.hr-dept td { background:#f3f5f9; font-weight:600; padding-top:10px; border-bottom:1px solid #dfe3ec; }
    .hr-list tr.hr-dept td span { color:#5b6478; font-weight:400; margin-left:6px; }
    .hr-list tr[data-emp] { cursor:pointer; }
    .hr-list tr[data-emp]:hover td { background:#eef2f9; }
    .hr-person.off { opacity:.55; }
    .hr-ava { flex:none; width:38px; height:38px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:700; font-size:13.5px; color:#fff; }
    .hr-person-b { min-width:0; flex:1; }
    .hr-person-n { font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .hr-person-p { font-size:12.5px; color:#3a4256; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .hr-chips { display:flex; gap:6px; flex-wrap:wrap; margin-top:4px; }
    .hr-chip { font-size:11.5px; padding:1px 7px; border-radius:10px; background:#f3f5f9; color:#3a4256; white-space:nowrap; }
    .hr-chip.blue { background:#eef2f9; color:#121d3a; }
    .hr-chip.orange { background:#f6eedb; color:#8a5a00; }
    .hr-chip.red { background:#f9e6e6; color:#c23b3b; }
    .hr-chip.green { background:#e5f1ea; color:#2f7d4f; }
    .hr-chip.purple { background:#f9f0ff; color:#722ed1; }
    /* оргструктура */
    .hr-le { display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:8px; margin-bottom:16px; }
    .hr-le-c { border:1px solid #dfe3ec; border-radius:10px; padding:10px 12px; background:#fff; }
    .hr-le-c[data-le] { cursor:pointer; }
    .hr-le-c[data-le]:hover { border-color:#dde5f3; }
    .hr-le-c b { display:block; color:#1f2433; }
    .hr-le-c a { color:#1c2d58; cursor:pointer; }
    .hr-org-top { display:flex; justify-content:center; }
    .hr-org-ceo-c { width:100%; max-width:560px; border:2px solid #1c2d58; border-radius:12px; background:#fff; padding:10px 14px; }
    .hr-org-board { border-top:1px solid #dfe3ec; margin-top:6px; padding-top:4px; }
    .hr-org-line { width:2px; height:18px; background:#dde5f3; margin:0 auto; }
    .hr-org-cols { display:grid; grid-template-columns:repeat(auto-fit, minmax(320px, 1fr)); gap:12px; align-items:start; }
    .hr-org-col { border:1px solid #dfe3ec; border-radius:12px; background:#f3f5f9; padding:10px; }
    .hr-dt { background:#fff; border:1px solid #dfe3ec; border-radius:10px; padding:8px 10px; }
    .hr-dt.sub { margin-top:8px; border-left:3px solid #dde5f3; }
    .hr-dt-h { display:flex; align-items:baseline; gap:8px; cursor:pointer; padding:2px 0 4px; }
    .hr-dt-h b { font-size:15px; color:#1f2433; }
    .hr-dt.sub .hr-dt-h b { font-size:14px; }
    .hr-dt-h span { margin-left:auto; font-size:12.5px; color:#1c2d58; white-space:nowrap; }
    .hr-dt-h:hover b { color:#1c2d58; text-decoration:underline; }
    .hr-dt-n { font-size:12.5px; color:#3a4256; padding:4px 0 2px; }
    .hr-dt-head .hr-pr { background:#eef2f9; border-radius:8px; }
    .hr-pr { display:flex; align-items:center; gap:10px; padding:5px 6px; border-radius:6px; cursor:pointer; min-width:0; }
    .hr-pr:hover { background:#eef2f9; }
    .hr-pr .hr-ava { width:30px; height:30px; font-size:11.5px; }
    .hr-pr-t { flex:1; min-width:0; }
    .hr-pr-t b { font-size:13.5px; color:#1f2433; font-weight:600; }
    .hr-pr-t span:not(.hr-chip) { display:block; font-size:12.5px; color:#3a4256; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .hr-cbs { display:inline-flex; gap:4px; flex:none; flex-wrap:wrap; }
    .hr-cb { display:inline-flex; align-items:center; gap:4px; height:28px; min-width:30px; justify-content:center; padding:0 8px; border:1px solid #c3cad8; border-radius:6px; background:#fff;
      color:#1c2d58 !important; font-size:13px; text-decoration:none !important; white-space:nowrap; }
    .hr-cb:hover { border-color:#1c2d58; background:#e9edf5; }
    .hr-sr { border:1px solid #dfe3ec; border-radius:10px; padding:8px 12px; margin-bottom:6px; cursor:pointer; background:#fff; font-size:13.5px; }
    .hr-sr:hover { border-color:#1c2d58; background:#f3f5f9; }
    .hr-obj { border:1px solid #dfe3ec; border-radius:10px; padding:6px 8px; margin-bottom:8px; }
    .hr-obj-h { font-weight:600; font-size:13.5px; padding:2px 6px 4px; color:#1f2433; }
    .hr-obj-h span { font-weight:400; color:#5b6478; font-size:12px; }
    .hr-crumbs { font-size:12.5px; font-weight:400; color:#5b6478; margin-bottom:4px; }
    .hr-crumbs a, a.hr-link { color:#1c2d58; cursor:pointer; }
    /* отпуска: годовая шкала */
    .hr-tl { width:100%; border-collapse:collapse; table-layout:fixed; }
    .hr-tl td { padding:3px 6px; border-bottom:1px solid #f3f5f9; }
    .hr-tl td.nm { width:210px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; cursor:pointer; }
    .hr-tl td.nm:hover { color:#1c2d58; }
    .hr-tl td.rest { width:96px; white-space:nowrap; text-align:right; font-size:12.5px; }
    .hr-track { position:relative; height:22px; display:flex; cursor:copy; }
    .hr-track > i { display:block; height:100%; border-left:1px solid #dfe3ec; box-sizing:border-box; }
    .hr-track > i.odd { background:#f3f5f9; }
    .hr-vb { position:absolute; top:3px; height:16px; border-radius:4px; cursor:pointer; font-size:10.5px; color:#fff; overflow:hidden; white-space:nowrap; padding:0 3px; box-sizing:border-box; line-height:16px; }
    .hr-vb.sched { background:#1c2d58; }
    .hr-vb.unsched { background:#8a5a00; color:#8a5a00; }
    .hr-vb.unpaid { background:#5b6478; }
    .hr-vb.other { background:#9254de; }
    .hr-vb.draft { opacity:.45; }
    .hr-vb.demo { outline:1px dashed #1f2433; outline-offset:-1px; }
    .hr-holiday { position:absolute; top:0; bottom:0; background:rgba(194,59,59,.14); border-left:1px solid rgba(194,59,59,.5); border-right:1px solid rgba(194,59,59,.5); box-sizing:border-box; pointer-events:none; }
    .hr-holiday-legend { display:inline-block; width:12px; height:12px; background:rgba(194,59,59,.14); border:1px solid rgba(194,59,59,.5); box-sizing:border-box; vertical-align:-2px; margin-right:4px; }
    .hr-now { position:absolute; top:0; bottom:0; width:2px; background:#c23b3b; opacity:.6; pointer-events:none; }
    .hr-months { display:flex; font-size:11.5px; color:#5b6478; }
    .hr-months > i { font-style:normal; text-align:center; }
    .hr-legend { display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; color:#3a4256; align-items:center; }
    .hr-legend i { display:inline-block; width:14px; height:10px; border-radius:3px; margin-right:5px; vertical-align:middle; }
    /* охрана труда: матрица */
    .hr-mx td.c { text-align:center; cursor:pointer; font-size:12px; white-space:nowrap; }
    .hr-mx td.c:hover { outline:2px solid #dde5f3; outline-offset:-2px; }
    .hr-mx th.c { text-align:center; white-space:normal; font-size:12px; min-width:80px; }
    .hr-ok { color:#2f7d4f; } .hr-soon { color:#8a5a00; font-weight:600; } .hr-late { color:#c23b3b; font-weight:600; } .hr-none { color:#8a92a3; }
    .hr-cls { display:inline-block; min-width:32px; text-align:center; padding:1px 6px; border-radius:4px; font-weight:600; font-size:12px; }
    /* окна */
    .hr-modal { position:fixed; inset:0; z-index:1000; background:rgba(0,0,0,.45); display:flex; align-items:flex-start; justify-content:center; padding:24px 12px; overflow:auto; }
    .hr-box { background:#fff; border-radius:12px; width:100%; max-width:720px; box-shadow:0 6px 16px rgba(0,0,0,.12); font-size:14px; color:#1f2433; }
    .hr-box.wide { max-width:980px; }
    .hr-box-h { display:flex; align-items:flex-start; gap:12px; padding:16px 20px 12px; border-bottom:1px solid #dfe3ec; }
    .hr-box-t { font-size:17px; font-weight:700; flex:1; min-width:0; }
    .hr-box-t small { display:block; margin-top:4px; font-size:13px; font-weight:400; color:#3a4256; }
    .hr-x { border:none; background:transparent; font-size:18px; color:#5b6478; cursor:pointer; padding:2px 6px; }
    .hr-box-b { padding:16px 20px 20px; }
    .hr-form { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px 16px; }
    .hr-form .full, .hr-f.full { grid-column:1 / -1; }
    .hr-f label { display:block; font-size:12.5px; color:#3a4256; margin-bottom:4px; }
    .hr-f label i { color:#c23b3b; font-style:normal; }
    .hr-f select, .hr-f input, .hr-f textarea { width:100%; }
    .hr-f textarea { min-height:64px; resize:vertical; }
    .hr-xls { background:#f6f8fb; }
    .hr-xls-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:14px; margin:16px 0; }
    .hr-xls-card { background:#fff; border:1px solid #dfe3ec; border-radius:12px; padding:16px; min-width:0; }
    .hr-xls-card h3 { margin:0 0 12px; font-size:14px; color:#1c2d58; }
    .hr-xls-check { display:flex; gap:8px; align-items:baseline; padding:6px 0; overflow-wrap:anywhere; }
    .hr-xls input[type="checkbox"], .hr-xls input[type="radio"] { accent-color:#1c2d58; flex:none; }
    .hr-xls-list { max-height:260px; overflow:auto; }
    .hr-xls-tools { display:flex; gap:8px; margin-bottom:8px; }
    .hr-xls-field { display:flex; flex-direction:column; gap:5px; margin:12px 0; font-size:13px; }
    .hr-xls-field select, .hr-xls-field input { width:100%; min-width:0; box-sizing:border-box; padding:8px; border:1px solid #dfe3ec; border-radius:7px; background:#fff; color:#1f2433; }
    .hr-xls-sheet { border-top:1px solid #e8ecf2; padding:10px 0; }
    .hr-xls-sheet summary { cursor:pointer; font-weight:600; padding:6px 0; }
    .hr-xls-editor { display:grid; grid-template-columns:minmax(230px,280px) minmax(0,1fr); gap:16px; align-items:start; }
    .hr-xls-cols { max-height:380px; overflow:auto; border:1px solid #e8ecf2; border-radius:8px; padding:6px; }
    .hr-xls-col { display:flex; align-items:center; gap:6px; padding:6px; border-radius:6px; background:#f6f8fb; margin:3px 0; }
    .hr-xls-col label { flex:1; min-width:0; overflow-wrap:anywhere; font-size:12px; }
    .hr-xls-drag { cursor:grab; border:0; background:transparent; color:#66738d; padding:4px; font-size:16px; }
    .hr-xls-move { display:flex; gap:2px; }
    .hr-xls-move button { border:0; border-radius:4px; background:#fff; color:#1c2d58; cursor:pointer; padding:3px 5px; }
    .hr-xls-col:focus-within, .hr-xls-drop { outline:2px solid #668ac5; outline-offset:-2px; }
    .hr-xls-preview { overflow:auto; max-height:380px; border:1px solid #dfe3ec; border-radius:8px; background:#fff; }
    .hr-xls-preview table { border-collapse:collapse; width:max-content; min-width:100%; font-size:12px; }
    .hr-xls-preview th, .hr-xls-preview td { padding:9px 12px; border:1px solid #e1e6ef; min-width:100px; max-width:240px; white-space:normal; overflow-wrap:anywhere; }
    .hr-xls-preview th { background:#1c2d58; color:#fff; position:sticky; top:0; cursor:grab; }
    .hr-xls-preview tbody tr:nth-child(even) { background:#f3f6fb; }
    .hr-xls-preview .hr-xls-num { text-align:right; font-variant-numeric:tabular-nums; }
    .hr-xls-preview caption { text-align:left; padding:10px 12px; background:#eef2f9; color:#1c2d58; font-weight:600; }
    .hr-xls-preview-note { padding:9px 12px; color:#66738d; font-size:12px; }
    .hr-xls-sheet summary { display:list-item; }
    @media(max-width:700px) { .hr-xls-editor { grid-template-columns:minmax(0,1fr); } .hr-xls-cols { max-height:240px; } }
    .hr-xls .hr-actions { position:sticky; bottom:0; padding:14px 0 0; background:#f6f8fb; }
    .hr-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:16px; align-items:center; }
    .hr-btn { border:1px solid #c3cad8; background:#fff; border-radius:6px; padding:6px 13px; font:inherit; font-size:13.5px; cursor:pointer; color:#1f2433; text-decoration:none; }
    .hr-btn:hover { border-color:#1c2d58; color:#1c2d58; }
    .hr-btn.pri { border-color:#1c2d58; background:#1c2d58; color:#fff; font-weight:600; }
    .hr-btn.warn { color:#c23b3b; border-color:#e7b9b9; margin-left:auto; }
    .hr-btn.sm { padding:2px 9px; font-size:12.5px; }
    .hr-btn:disabled { opacity:.5; cursor:default; }
    .hr-secs { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px; }
    .hr-sec { border:1px solid #dfe3ec; border-radius:10px; padding:12px 14px; min-width:0; }
    .hr-sec.full { grid-column:1 / -1; }
    .hr-sec-t { font-weight:600; margin-bottom:8px; display:flex; align-items:center; gap:8px; }
    .hr-sec-t .hr-btn { margin-left:auto; }
    .hr-kv { display:grid; grid-template-columns:minmax(0, 2fr) minmax(0, 3fr); gap:4px 12px; font-size:13.5px; }
    .hr-kv .k { color:#5b6478; font-size:12.5px; padding-top:1px; }
    .hr-kv .v { white-space:pre-wrap; overflow-wrap:anywhere; }
    .hr-lines > div { display:flex; gap:8px; align-items:baseline; padding:4px 0; border-bottom:1px solid #f3f5f9; font-size:13.5px; }
    .hr-lines > div:last-child { border-bottom:none; }
    .hr-lines > div > span:first-child { flex:1; min-width:0; }
    .hr-lines [data-rec], .hr-lines [data-task] { cursor:pointer; }
    .hr-lines [data-rec]:hover, .hr-lines [data-task]:hover { color:#1c2d58; }
    .hr-pick { max-height:260px; overflow:auto; border:1px solid #dfe3ec; border-radius:8px; padding:6px 10px; columns:2; }
    .hr-pick label { display:block; font-size:13px; padding:2px 0; break-inside:avoid; cursor:pointer; }
    .hr-lock { font-size:12.5px; color:#5b6478; }
    .hr-files { margin-top:14px; border-top:1px dashed #dfe3ec; padding-top:10px; }
    .hr-vac-pdfs .hr-files { margin-top:0; border-top:none; padding-top:0; }
    .hr-vac-pdfs .hr-lines > div { flex-wrap:wrap; }
    .hr-vac-pdfs .hr-flink { overflow-wrap:anywhere; }
    .hr-vac-pdfs .hr-files-h select { max-width:100%; }
    .hr-files-h { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px; }
    .hr-files-h b { font-size:13.5px; margin-right:auto; }
    .hr-files-h select { font-size:12.5px; padding:4px 8px; }
    .hr-flink { color:#1c2d58; text-decoration:none; font-size:13px; cursor:pointer; }
    .hr-fcell { display:inline-flex; gap:6px; align-items:center; flex-wrap:wrap; justify-content:flex-end; }
    .hr-fdel { border:none; background:none; color:#8a92a3; cursor:pointer; font-size:12px; padding:0 2px; }
    .hr-fdel:hover { color:#c23b3b; }
    /* подбор: воронка */
    .hr-kb { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; align-items:start; }
    .hr-kb-col { background:#f3f5f9; border-radius:10px; padding:8px; min-width:0; }
    .hr-kb-h { font-weight:600; font-size:13px; padding:2px 4px 8px; display:flex; gap:6px; }
    .hr-kb-h span { color:#5b6478; font-weight:400; }
    .hr-kb-c { background:#fff; border:1px solid #dfe3ec; border-radius:8px; padding:8px 10px; margin-bottom:6px; cursor:pointer; font-size:13px; }
    .hr-kb-c:hover { border-color:#dde5f3; }
    .hr-kb-c b { display:block; font-size:13.5px; }
    @media (max-width: 800px) {
      .hr-kb { grid-template-columns:1fr; }
      .hr-secs, .hr-form { grid-template-columns:1fr; }
      .hr-cols { grid-template-columns:minmax(0, 1fr); }
      #hr-attention { overflow-wrap:anywhere; }
      .hr-new { margin-left:0; width:100%; }
      .hr-bar select, .hr-bar input[type=text] { flex:1 1 100%; min-width:0; }
      .hr-vac-pdfs .hr-lines > div > span:first-child { flex-basis:100%; }
      .hr-modal { padding:0; }
      .hr-box { border-radius:0; min-height:100%; max-width:none; }
      .hr-tl td.nm { width:110px; }
      .hr-pick { columns:1; }
    }
    /* читаемость (как в статистике заявок): контрастные плитки, карточки и таблицы */
    .hr-tile { border-color:#dfe3ec; }
    .hr-tile[data-go]:hover { border-color:#1c2d58; box-shadow:0 2px 8px rgba(16,24,40,.08); }
    .hr-tile-l { color:#3a4256; font-weight:600; }
    .hr-tile-v { color:#1f2433; font-size:24px; }
    .hr-tile-n, .hr-hint, .hr-al-s, .hr-card-t small, .hr-grp span { color:#3a4256; }
    .hr-tile-go { font-weight:600; }
    .hr-home-groups { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px; margin-bottom:14px; }
    .hr-home-groups h2 { margin:0 0 8px; font-size:15px; font-weight:600; }
    .hr-dashboard-tiles { grid-template-columns:repeat(2, minmax(0, 1fr)); margin-bottom:0; }
    .hr-own-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:14px; align-items:start; }
    .hr-own-grid .hr-card { margin:0; }
    .hr-own-c .hr-card-t { display:flex; align-items:flex-start; gap:8px; flex-wrap:nowrap; }
    .hr-own-c .hr-card-t small { white-space:nowrap; margin-top:3px; }
    .hr-own-c .hr-card-t .hr-btn { margin-left:auto; white-space:nowrap; flex:none; }
    .hr-own-r { display:grid; grid-template-columns:1fr auto; gap:2px 10px; padding:7px 4px; border-top:1px solid #e9edf5; cursor:pointer; }
    .hr-own-r:hover { background:#eef2f9; }
    .hr-own-r.gone { color:#5b6478; }
    .hr-own-r.gone .hr-own-p { text-decoration:line-through; color:#5b6478; }
    .hr-own-n { font-size:14px; color:#1f2433; }
    .hr-own-p { font-size:15px; color:#1c2d58; white-space:nowrap; }
    .hr-own-bar { grid-column:1 / -1; height:6px; background:#e9edf5; border-radius:3px; overflow:hidden; }
    .hr-own-bar i { display:block; height:100%; background:#1c2d58; border-radius:3px; }
    .hr-own-sum { border-top:2px solid #c3cad8; margin-top:4px; padding-top:7px; font-size:14px; text-align:right; }
    @media (max-width: 1100px) { .hr-home-groups { grid-template-columns:1fr; } }
    .hr-card { border-color:#dfe3ec; padding:14px 16px; }
    .hr-card-t { font-size:15px; font-weight:700; color:#1f2433; margin-bottom:10px; }
    .hr-al { color:#1f2433; border-bottom-color:#dfe3ec; }
    .hr-al:hover { background:#eef2f9; }
    .hr table, .hr-modal table { font-size:13.5px; color:#1f2433; }
    .hr th, .hr-modal th { color:#1f2433; font-size:12.5px; background:#e9edf5; border-bottom:2px solid #c3cad8; padding:8px 10px; }
    .hr td, .hr-modal td { padding:8px 10px; border-bottom-color:#dfe3ec; }
    .hr tbody tr:nth-child(even) td, .hr-modal tbody tr:nth-child(even) td { background:#f3f5f9; }
    .hr tr[data-emp]:hover td, .hr tr[data-rec]:hover td, .hr tr[data-go]:hover td, .hr-modal tr[data-task]:hover td { background:#eef2f9; }
    .hr-empty { color:#3a4256; }
    /* Телефон: карточки сотрудников и прокрутка годовой шкалы внутри календаря. */
    @media (max-width: 700px) {
      .hr, .hr-box { min-width:0; overflow-wrap:anywhere; }
      .hr-org-cols, .hr-own-grid, .hr-people, .hr-le, .hr-xls-grid { grid-template-columns:minmax(0,1fr); }
      .hr-card, .hr-sec { padding:10px 12px; }
      .hr-box-h, .hr-box-b { padding:12px; }
      .hr-box.wide { max-width:none; }
      .hr-box :is(select, input, textarea), .hr select { max-width:100%; }
      .hr :is(select, input:not([type=checkbox]):not([type=radio]), textarea),
      .hr-modal :is(select, input:not([type=checkbox]):not([type=radio]), textarea) { font-size:16px; }
      .hr-bar :is(select, input[type=text]), .hr-btn, .hr-btn.sm, .hr-tab,
      .hr-seg button, .hr-x, .hr-cb { min-height:44px; box-sizing:border-box; }
      a.hr-btn, label.hr-btn { display:inline-flex; align-items:center; }
      .hr-x { min-width:44px; }
      .hr-seg { flex-wrap:wrap; max-width:100%; }
      .hr-only, .hr-own-c .hr-card-t, .hr-sec-t, .hr-lines > div, .hr-pr { flex-wrap:wrap; }
      .hr-pr { align-items:flex-start; }
      .hr-pr-t { flex-basis:calc(100% - 40px); }
      .hr-pr-t > b { display:block; }
      .hr-pr-t > .hr-chip { display:inline-block; margin:3px 0; max-width:100%; box-sizing:border-box; white-space:normal; }
      .hr-pr .hr-cbs { margin-left:40px; }
      .hr-pr-t span:not(.hr-chip), .hr-person-n, .hr-person-p { white-space:normal; }
      .hr-box :is(.hr-sec, .hr-box-b):has(> table) { overflow-x:auto; }
      .hr-list { padding:0; }
      .hr-list table, .hr-list tbody { display:block; }
      .hr-list thead { display:none; }
      .hr-list tr.hr-dept, .hr-list tr.hr-dept td { display:block; }
      .hr-list tr[data-emp] { display:flex; flex-wrap:wrap; align-items:center; column-gap:12px; row-gap:2px; padding:10px 12px 10px 50px; position:relative; border-bottom:1px solid #dfe3ec; }
      .hr-list tr[data-emp] td { display:block; padding:0 !important; border:none !important; background:none !important; }
      .hr-list td.nm { width:100%; white-space:normal; }
      .hr-list td.nm .hr-ava { position:absolute; left:12px; top:12px; margin:0; }
      .hr-list td.nm b { font-size:15px; }
      .hr-list tr[data-emp] td:nth-child(2) { width:100%; color:#3a4256; font-size:13.5px; }
      .hr-list tr[data-emp] td { min-width:0; max-width:100%; }
      .hr-list tr[data-emp] td:nth-child(3) { width:100%; color:#5b6478; }
      .hr-list tr[data-emp] td .hr-none { display:none; }
      .hr-list td.ph a { font-size:14.5px; }
      .hr-card:has(> .hr-tl) { overflow-x:auto; padding:10px 0; }
      .hr-tl { min-width:780px; }
      .hr-tl td.nm { width:120px; position:sticky; left:0; z-index:1; background:#fff; }
      .hr-tl td.rest { width:64px; }
      .hr-head { flex-wrap:wrap; gap:8px; }
      .hr-tab { flex:1 1 auto; padding-inline:8px; }
      .hr-tiles:not(.hr-dashboard-tiles) { grid-template-columns:repeat(2, minmax(0, 1fr)); }
    }
  `;
  document.head.appendChild(st);
}

// @include src/_crm-config.js
// @include src/_crm-settings-ui.js
// @include src/_crm-calls.js
// @include src/_crm-bell.js
// @include src/_crm-profile.js
// @include src/_crm-mobile.js
// @include src/_crm-xlsx.js
// @include src/_crm-live.js
const HR_TASKS_PAGE = '/admin/tskpage01';
// дашборд HR — вкладка «Кадры» на «Главной» (блок crmblock007); старая страница /admin/hrdash01 (crmblock004) открывается для ссылок из старых уведомлений
const HR_STAFF_PAGE = '/admin/hrpage01', HR_DASH_PAGE = '/admin/dashpage01/tab/hometabhr01';
const HR_MODE = ['crmblock004', 'crmblock007'].indexOf(ctx.model && ctx.model.uid) !== -1 || location.pathname.indexOf('/admin/hrdash01') !== -1 ? 'hr' : 'staff';
// на «Главной» ?sec= / ?open= читает только блок открытой вкладки (АХО на соседней вкладке)
const HR_OWN_URL = location.pathname.indexOf('/dashpage01') === -1 || location.pathname.indexOf('hometabhr01') !== -1;
const HR_DEPT = cfg('org.hrDept');
const HR_EMP_TYPE = cfg('hr.empType');
const HR_EMP_ST = { active: 'Работает', fired: 'Уволен' };
const HR_VAC_KINDS = cfg('hr.vacKinds');
const HR_VAC_ST = cfg('hr.vacStatus');
const HR_VAC_SCHED = { yes: 'По графику отпусков', no: 'Вне графика (внеплановый)' };
// цвет полосы: ежегодный по графику / вне графика, за свой счёт, прочие; пусто в in_schedule = по графику (так загружен утверждённый график)
function hVacCls(v) { return !v.kind || v.kind === HR_VAC_KINDS[0] ? (v.in_schedule === 'no' ? 'unsched' : 'sched') : v.kind === HR_VAC_KINDS[1] ? 'unpaid' : 'other'; }
const HR_VAC_CLS = { sched: 'ежегодный по графику', unsched: 'ежегодный вне графика', unpaid: 'за свой счёт', other: 'учебный, декретный, по уходу' };
// вид, раздел, период в месяцах (0 — однократно), подпись столбца. Периоды — типовые, дата «следующее» правится вручную.
// виды — как в таблице HR «Сроки прохождения обучения по ОТ и ПБ» + журналы инструктажей (повторный — раз в полгода)
const HR_SAFETY = [
  ['Вводный инструктаж (журнал)', 'ot', 0, 'Вводный'],
  ['Повторный инструктаж (журнал)', 'ot', 6, 'Повторный'],
  ['Общая охрана труда (ОТА)', 'ot', 36, 'ОТ'],
  ['Первая помощь (ОТБ ОПП)', 'ot', 36, 'Первая помощь'],
  ['Пожарная безопасность (МПБ)', 'pb', 36, 'ПБ'],
  ['Электробезопасность', 'ot', 12, 'Электро'],
  ['Экологическая безопасность', 'ot', 36, 'Экология']
];
const HR_FILE_DOCS = cfg('hr.fileDocs');
const HR_FILE_DOCS_SELF = cfg('hr.fileDocsSelf');
const HR_PB_COMMON = [['Проверка огнетушителей', 12], ['Тренировка по эвакуации', 12], ['Проверка пожарной сигнализации', 12], ['Проверка внутреннего противопожарного водопровода', 6], ['Обучение ответственного за пожарную безопасность', 36]];
const HR_SOUT_CLS = { '1': '#2f7d4f', '2': '#2f7d4f', '3.1': '#8a5a00', '3.2': '#8a5a00', '3.3': '#c23b3b', '3.4': '#c23b3b', '4': '#c23b3b' };
const HR_LNA_KINDS = cfg('hr.lnaKinds');
const HR_PROG_KINDS = cfg('hr.progKinds');
const HR_EVENT_KINDS = cfg('hr.eventKinds');
const HR_STAGES = cfg('hr.stages');
const HR_STAGE_C = { new: '', interview: 'blue', offer: 'orange', hired: 'green', rejected: '', declined: '' };
const HR_VACANCY_ST = cfg('hr.vacancyStatus');
const HR_COMPS = cfg('hr.comps');
const HR_SOURCES = cfg('hr.sources');
const HR_RANKS = ['рядовой', 'ефрейтор', 'младший сержант', 'сержант', 'старший сержант', 'старшина', 'прапорщик', 'старший прапорщик', 'лейтенант', 'старший лейтенант', 'капитан', 'майор', 'подполковник', 'полковник'];
const HR_AVA = ['#1c2d58', '#13a8a8', '#722ed1', '#d46b08', '#389e0d', '#c41d7f', '#2f4373', '#08979c'];
const HR_MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const hr = { d: null, me: null, myEmp: null, tab: '', staffView: 'list', le: '', type: '', dept: '', q: '', fired: false, only: null,
  vacView: 'calendar', vacPdfQ: '', year: new Date().getFullYear(), orgQ: '', mxLe: '', hireView: 'funnel', hireVac: '', ownView: 'le', ownHist: false };

// ---------- мелочи ----------
function hEsc(v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function hToken() { try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; } }
function hRows(res) { const d = (res && res.data && res.data.data) ? res.data.data : (res && res.data) ? res.data : []; return Array.isArray(d) ? d : (d ? [d] : []); }
function hIso(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function hToday() { return hIso(new Date()); }
function hD(v) { return String(v || '').slice(0, 10); }
function hDate(v) { const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + (m[1] === '1900' ? '' : '.' + m[1]) : ''; }
function hDays(a, b) { return Math.round((new Date(hD(b) + 'T00:00:00') - new Date(hD(a) + 'T00:00:00')) / 86400000); }
function hAddDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return hIso(d); }
function hAddMonths(iso, n) { const p = hD(iso).split('-').map(Number); return hIso(new Date(p[0], p[1] - 1 + n, p[2])); }
function hNoun(n, a, b, c) { const x = Math.abs(n) % 100, y = x % 10; return (x > 10 && x < 20) ? c : y === 1 ? a : (y >= 2 && y <= 4) ? b : c; }
function hPeople(n) { return n + ' ' + hNoun(n, 'сотрудник', 'сотрудника', 'сотрудников'); }
function hAva(n) {
  let h = 0; for (let i = 0; i < String(n).length; i++) h = (h * 31 + String(n).charCodeAt(i)) >>> 0;
  const p = String(n || '?').split(/\s+/);
  return '<span class="hr-ava" style="background:' + HR_AVA[h % HR_AVA.length] + ';">' + hEsc((((p[0] || '')[0] || '') + ((p[1] || '')[0] || '')).toUpperCase()) + '</span>';
}
function hToast(t) {
  const el = document.createElement('div');
  el.textContent = t;
  el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#1f2433;color:#fff;padding:9px 16px;border-radius:8px;font-size:13.5px;z-index:1100;max-width:90vw;';
  document.body.appendChild(el);
  setTimeout(function() { el.remove(); }, 2800);
}
function hModal(html, wide) {
  const m = document.createElement('div');
  m.className = 'hr-modal';
  m.innerHTML = '<div class="hr-box' + (wide ? ' wide' : '') + '">' + html + '</div>';
  // окно закрывается только крестиком/«Отмена»/после сохранения — клик по фону не закрывает (владелец 10-28: окна закрывались сами)
  m.addEventListener('click', function(e) { if (e.target.closest && e.target.closest('.hr-x')) m.remove(); });
  document.body.appendChild(m);
  return m;
}
async function hUpload(file) {
  if (!hCanHrAttach()) throw new Error('Вложения доступны через HR');
  const boundary = '----hrBoundary' + Math.random().toString(16).slice(2);
  const head = '--' + boundary + '\r\nContent-Disposition: form-data; name="file"; filename="' + file.name.replace(/"/g, '') + '"\r\nContent-Type: ' + (file.type || 'application/octet-stream') + '\r\n\r\n';
  const res = await fetch('/api/attachments:upload', { method: 'POST', headers: { Authorization: 'Bearer ' + hToken(), 'Content-Type': 'multipart/form-data; boundary=' + boundary },
    body: new Blob([head, file, '\r\n--' + boundary + '--\r\n']) });
  const data = ((await res.json()) || {}).data || {};
  if (!data.id) throw new Error('upload');
  return data;   // { id, url, title, filename, … }
}

// ---------- данные ----------
function hHasHr() { return !!(hr.d && hr.d.priv !== null); }   // сервер отдал закрытые данные → admin или hr
function hRoleNames() {
  const role = ctx.api.auth && ctx.api.auth.role;
  if (role && role !== '__union__') return [role];
  return (hr.me?.roles || []).map(function(r) { return r.name; });
}
function hHrEditor() {
  return hRoleNames().some(function(role) { return ['admin', 'root', 'hr'].includes(role) || (role === 'company_director' && hr.directorHrEnabled === true); });
}
function hDirectorDashboard() {
  return HR_MODE === 'hr' && hRoleNames().includes('company_director') && !hHrEditor();
}
function hAccountReadOnly() { return hr.me?.crmReadOnly === true; }
function hHrRead() { return HR_MODE === 'hr' && hHrEditor() && hHasHr(); }
function hCan() { return hHrRead() && !hAccountReadOnly(); }
function hCanHrAttach() { return hCan() && !hDirectorAccount(); }
function hDirectorAccount() { return hRoleNames().includes('company_director') && !hRoleNames().some(r => ['admin','root','hr'].includes(r)); }
function hEmp(id) { return hr.d.emps.find(function(e) { return e.id === Number(id); }) || null; }
function hActive() { return hr.d.emps.filter(function(e) { return e.status !== 'fired'; }); }
function hStaff() { return hActive().filter(function(e) { return (e.employment_type || 'staff') === 'staff'; }); }
function hLes(e) { return [e.legal_entity_id].concat(e.extra_le_ids || []).filter(Boolean).map(Number).filter(function(x, i, a) { return a.indexOf(x) === i; }); }
function hInLe(e, leId) { return hLes(e).indexOf(Number(leId)) !== -1; }
function hMonthName(ym) { return ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'][Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(0, 4); }
function hPrevMonth() { const d = new Date(); d.setDate(0); return hIso(d).slice(0, 7); }
function hLe(id) { return hr.d.les.find(function(x) { return x.id === Number(id); }) || null; }
function hPriv(empId) { return (hr.d.priv || []).find(function(p) { return Number(p.employee_id) === Number(empId); }) || null; }
function hSout(id) { return hr.d.sout.find(function(x) { return x.id === Number(id); }) || null; }
function hDeptNames() {
  const names = hr.d.depts.map(function(d) { return d.name; });
  hr.d.emps.forEach(function(e) { if (e.department && names.indexOf(e.department) === -1) names.push(e.department); });
  return names;
}
function hVacNow(e) {
  const t = hToday();
  return hr.d.vacs.find(function(v) { return Number(v.employee_id) === e.id && hD(v.start_date) <= t && hD(v.end_date) >= t; }) || null;
}
function hVacDeducts(v) { return v.kind === HR_VAC_KINDS[0] && (v.status === 'ordered' || v.status === 'ordered_fact'); }
function hVacUsed(e, year) {
  return hr.d.vacs.filter(function(v) { return Number(v.employee_id) === e.id && hVacDeducts(v) && hD(v.start_date).slice(0, 4) === String(year); })
    .reduce(function(a, v) { return a + hVacDays(v); }, 0);
}
// Остаток отпуска за всё время по ТК: рабочий год — от даты приёма; за неполный год — норма/12 за каждый месяц,
// хвост месяца от 15 дней — целый месяц (Правила об очередных отпусках, п. 35). Использованные дни списываются со старших лет.
// ponytail: продление рабочего года на отпуск без содержания сверх 14 дней (ст. 121 ТК) не учитывается — добавить, если такие отпуска появятся
function hAddM(iso, n) { const d = new Date(hD(iso) + 'T00:00:00'); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return hIso(d); }
function hR2(n) { return Math.round(n * 100) / 100; }
function hVacBalance(e, asOf) {
  if (!e || !e.hired_on) return null;
  const t = asOf || hToday(), norm = Number(e.vacation_days) || 28, years = [];
  let months = 0;   // отработано месяцев всего (с округлением хвоста)
  for (let k = 0; hAddM(e.hired_on, 12 * k) <= t; k++) {
    const from = hAddM(e.hired_on, 12 * k), next = hAddM(e.hired_on, 12 * (k + 1));
    let acc = norm, m = 12;
    if (next > t) {   // текущий рабочий год — начислено на сегодня
      m = 0;
      while (hAddM(from, m + 1) <= t) m++;
      if (hDays(hAddM(from, m), t) + 1 >= 15) m++;
      acc = hR2(norm * m / 12);
    }
    months += m;
    years.push({ from: from, to: hIso(new Date(new Date(next + 'T00:00:00') - 86400000)), acc: acc, full: next <= t, used: 0 });
  }
  let used = 0, planned = 0;
  hr.d.vacs.forEach(function(v) {
    if (Number(v.employee_id) !== e.id || !hVacDeducts(v) || hD(v.start_date) < hD(e.hired_on)) return;   // отпуска до даты приёма — прошлое оформление, долг не уменьшают
    if (hD(v.start_date) <= t) used += hVacDays(v); else planned += hVacDays(v);
  });
  let rest = used;
  years.forEach(function(y) { y.used = Math.min(y.acc, rest); rest = hR2(rest - y.used); });
  if (rest > 0 && years.length) years[years.length - 1].used = hR2(years[years.length - 1].used + rest);   // взят авансом
  years.forEach(function(y) { y.left = hR2(y.acc - y.used); });
  const acc = hR2(years.reduce(function(a, y) { return a + y.acc; }, 0));
  return { norm: norm, years: years, months: months, acc: acc, used: used, planned: planned, left: hR2(acc - used), afterPlan: hR2(acc - used - planned) };
}
function hN2(n) { return (hR2(n) || 0).toLocaleString('ru-RU', { maximumFractionDigits: 2 }); }
// ponytail: остаток = норма за год − запланированное в этом году; перенос с прошлых лет и начисление пропорционально стажу не считаются
function hVacLeft(e, year) { return (Number(e.vacation_days) || 28) - hVacUsed(e, year); }
// Последняя запись по сотруднику и виду обучения. Поле «Документ» — комментарий.
function hSafetyLast(empId, kind, from, to) {
  let last = null;
  hr.d.safety.forEach(function(s) {
    if (Number(s.employee_id || 0) !== Number(empId || 0) || s.kind !== kind) return;
    const done = hD(s.done_on), next = hD(s.next_on);
    if (from && to && !((done && done >= from && done <= to) || (next && next >= from && next <= to))) return;
    if (!last || done > hD(last.done_on) || (done === hD(last.done_on) && Number(s.id) > Number(last.id))) last = s;
  });
  return last;
}
// состояние записи: none | ok | soon (≤30 дней) | late
function hDue(next) {
  if (!next) return 'ok';
  const n = hDays(hToday(), next);
  return n < 0 ? 'late' : n <= 30 ? 'soon' : 'ok';
}
function hLnaFor(l) { return hStaff().filter(function(e) { return !l.legal_entity_id || hInLe(e, l.legal_entity_id); }); }
function hLnaMissing(l) { const a = l.acks || {}; return l.need_ack ? hLnaFor(l).filter(function(e) { return !a[e.id]; }) : []; }
function hSeniority(e) {
  if (!e.hired_on) return '';
  const to = e.status === 'fired' && e.fired_on ? hD(e.fired_on) : hToday();
  const a = hD(e.hired_on).split('-').map(Number), b = to.split('-').map(Number);
  let m = (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0);
  if (m < 0) return '';
  const y = Math.floor(m / 12); m %= 12;
  return (y ? y + ' ' + hNoun(y, 'год', 'года', 'лет') + ' ' : '') + (m || !y ? m + ' мес.' : '');
}

async function hMe() {
  const res = await fetch('/api/auth:check', { headers: { Authorization: 'Bearer ' + hToken() } });
  const body = (await res.json()) || {};
  return body.data ? Object.assign({},body.data,{crmReadOnly:body.crmReadOnly === true || body.data.crmReadOnly === true}) : null;
}
// Director views never request private fields, attachments or write actions.
const HR_DIRECTOR_FIELDS = Object.freeze({
  crm_employees: ['id','full_name','first_name','last_name','middle_name','position','department','legal_entity_id','extra_le_ids','object_name','status','work_schedule'],
  crm_departments: ['id','name','parent_name','head_employee_id','sort'],
  crm_legal_entities: ['id','name','director','egrul_checked_on','sort'],
  crm_vacations: ['id','employee_id','kind','start_date','end_date','days','status','in_schedule'],
  crm_safety: ['id','employee_id','area','kind','done_on','next_on'],
  crm_sout: ['id','workplace','legal_entity_id','assessed_on','next_on'],
  crm_hr_events: ['id','title','kind','event_date','place'],
  crm_vacancies: ['id','title','legal_entity_id','department','object_name','status','opened_on','due_on','closed_on']
});
async function hLoad() {
  const director = hDirectorDashboard();
  if (director) hr.directorAvailability = {};
  const L = async function(c, p) {
    if (director && !Object.prototype.hasOwnProperty.call(HR_DIRECTOR_FIELDS, c)) return c === 'crm_hr_private' || c === 'crm_sick_leaves' ? null : [];
    if (!(await crmCanRequest(c, 'list'))) {
      if (director) hr.directorAvailability[c] = 'restricted';
      return c === 'crm_hr_private' || c === 'crm_sick_leaves' ? null : [];
    }
    const params = Object.assign({ paginate: false }, p || {});
    if (director) { params.fields = HR_DIRECTOR_FIELDS[c]; delete params.appends; }
    try {
      const rows = await ctx.api.request({ url: c + ':list', params: params, skipNotify: true }).then(hRows);
      if (director) hr.directorAvailability[c] = 'ok';
      return rows;
    } catch (e) {
      if (!director) throw e;
      hr.directorAvailability[c] = 'error';
      return [];
    }
  };
  const r = await Promise.all([
    L('crm_employees', { sort: ['last_name', 'first_name'] }), L('crm_departments', { sort: ['sort', 'name'] }), L('crm_legal_entities', { sort: ['sort', 'name'] }),
    // охрана труда, ЛНА, программы и мероприятия сервер отдаёт только HR и администратору — остальным пусто
    L('crm_vacations', { sort: ['start_date'] }).catch(function(e) { if (HR_MODE === 'hr' && !hDirectorDashboard()) throw e; return []; }), L('crm_safety', { sort: ['done_on'] }).catch(function() { return []; }), L('crm_sout', { sort: ['workplace'] }).catch(function() { return []; }),
    L('crm_lna', { sort: ['title'], appends: ['file'] }).catch(function() { return []; }), L('crm_hr_programs', { sort: ['title'] }).catch(function() { return []; }), L('crm_hr_events', { sort: ['-event_date'] }).catch(function() { return []; }),
    L('crm_hr_private').catch(function() { return null; }),
    L('crm_hr_files', { appends: ['file'], sort: ['-id'] }).catch(function() { return []; }),
    L('contract_objects', { sort: ['name'], fields: ['id', 'name'] }).catch(function() { return []; }),
    L('crm_tasks', { filter: { status: { $in: ['new', 'in_work', 'waiting', 'done'] } }, fields: ['id', 'title', 'status', 'due_date', 'executor_id', 'executor_name', 'employee_id', 'kind'] }).catch(function() { return []; }),
    L('crm_staff_positions', { sort: ['department', 'position'] }).catch(function() { return []; }),   // подбор и штат — только admin и hr
    L('crm_vacancies', { sort: ['-opened_on'] }).catch(function() { return []; }),
    L('crm_candidates', { sort: ['interview_on', 'interview_time'] }).catch(function() { return []; }),
    (hDirectorAccount() ? Promise.resolve([]) : L('users', { fields: ['id', 'username'] }).catch(function() { return []; })),
    L('crm_le_owners', { sort: ['legal_entity_id', '-share_pct'] }).catch(function() { return []; }),
    HR_MODE === 'hr' ? L('crm_sick_leaves', { sort: ['start_date'] }).catch(function() { return null; }) : null   // учредители — только admin и hr
  ]);
  hr.d = { emps: r[0], depts: r[1], les: r[2], vacs: r[3], safety: r[4], sout: r[5], lna: r[6], progs: r[7], events: r[8], priv: r[9], files: r[10], objects: r[11], tasks: r[12], pos: r[13], vacancies: r[14], cands: r[15], users: r[16], owners: r[17], sick: r[18] };
  hr.myEmp = hr.d.emps.find(function(e) { return hr.me && Number(e.user_id) === Number(hr.me.id); }) || null;
}

// ---------- формы по описанию полей: [ключ, подпись, тип, варианты, обязательное] ----------
// типы: text | num | date | textarea | select (варианты: объект, массив или функция) | list (свободный ввод с подсказками)
function hOpts(o) {
  const v = typeof o === 'function' ? o() : o || [];
  return Array.isArray(v) ? v.map(function(x) { return Array.isArray(x) ? x : [x, x]; }) : Object.keys(v).map(function(k) { return [k, v[k]]; });
}
function hField(f, val) {
  const k = f[0], t = f[2], v = val == null ? '' : val;
  let inp;
  if (t === 'select') inp = '<select data-v="' + k + '">' + (hOpts(f[3]).some(function(p) { return p[1] === '—'; }) ? '' : '<option value="">—</option>') + hOpts(f[3]).map(function(p) { return '<option value="' + hEsc(p[0]) + '"' + (String(p[0]) === String(v) ? ' selected' : '') + '>' + hEsc(p[1]) + '</option>'; }).join('') + '</select>';
  else if (t === 'textarea') inp = '<textarea data-v="' + k + '">' + hEsc(v) + '</textarea>';
  else if (t === 'date') inp = '<input type="date" data-v="' + k + '" min="1900-01-01" max="2099-12-31" value="' + hEsc(hD(v)) + '">';
  else if (t === 'multi') { const cur = (Array.isArray(v) ? v : []).map(String); inp = '<div class="hr-pick" data-v="' + k + '" data-multi style="max-height:150px;">' + hOpts(f[3]).map(function(p) { return '<label><input type="checkbox" value="' + hEsc(p[0]) + '"' + (cur.indexOf(String(p[0])) !== -1 ? ' checked' : '') + '> ' + hEsc(p[1]) + '</label>'; }).join('') + '</div>'; }
  else if (t === 'list') inp = '<input type="text" list="hr-dl-' + k + '" data-v="' + k + '" value="' + hEsc(v) + '"><datalist id="hr-dl-' + k + '">' + hOpts(f[3]).map(function(p) { return '<option value="' + hEsc(p[1]) + '">'; }).join('') + '</datalist>';
  else inp = '<input type="' + (t === 'num' ? 'number' : 'text') + '" data-v="' + k + '" value="' + hEsc(v) + '">';
  return '<div class="hr-f' + (t === 'textarea' || t === 'multi' ? ' full' : '') + '" data-fk="' + k + '"><label>' + hEsc(f[1]) + (f[4] ? ' <i>*</i>' : '') + '</label>' + inp + '</div>';
}
function hForm(spec, rec) { return '<div class="hr-form">' + spec.map(function(f) { return hField(f, rec ? rec[f[0]] : null); }).join('') + '</div>'; }
// значения формы; ошибка — строкой
function hRead(box, spec) {
  const v = {};
  for (const f of spec) {
    const x = box.querySelector('[data-v="' + f[0] + '"]');
    if (!x) continue;
    if (f[2] === 'multi') { v[f[0]] = Array.prototype.map.call(x.querySelectorAll('input:checked'), function(c) { return isNaN(Number(c.value)) ? c.value : Number(c.value); }); continue; }
    let s = x.value.trim();
    if (s === '') { if (f[4]) return 'Заполните «' + f[1] + '»'; v[f[0]] = null; continue; }
    if (f[2] === 'date' && !/^(19|20)\d{2}-\d{2}-\d{2}$/.test(s)) return 'Проверьте дату «' + f[1] + '»';
    if (f[2] === 'num' || /_id$/.test(f[0])) { if (isNaN(Number(s))) return 'В «' + f[1] + '» нужно число'; s = Number(s); }
    v[f[0]] = s;
  }
  return v;
}
function hShow(f, v) {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '<span class="hr-none">—</span>';
  if (f[2] === 'multi') return hEsc(v.map(function(x) { const p = hOpts(f[3]).find(function(o) { return String(o[0]) === String(x); }); return p ? p[1] : x; }).join(', '));
  if (f[2] === 'date') return hEsc(hDate(v));
  if (f[2] === 'select') { const p = hOpts(f[3]).find(function(x) { return String(x[0]) === String(v); }); return hEsc(p ? p[1] : v); }
  return hEsc(v);
}
function hKv(spec, rec) { return '<div class="hr-kv">' + spec.map(function(f) { return '<div class="k">' + hEsc(f[1]) + '</div><div class="v">' + hShow(f, rec && rec[f[0]]) + '</div>'; }).join('') + '</div>'; }

// ---------- документы к записям (crm_hr_files → attachments; сервер отдаёт их только admin и hr) ----------
const HR_DOC_KINDS = {
  vac: cfg('hr.docKinds.vac'),
  safety: cfg('hr.docKinds.safety'),
  sout: cfg('hr.docKinds.sout'),
  le: cfg('hr.docKinds.le'),
  event: cfg('hr.docKinds.event'),
  prog: cfg('hr.docKinds.prog'),
  lna: cfg('hr.docKinds.lna'),
  cand: cfg('hr.docKinds.cand'),
  vacancy: cfg('hr.docKinds.vacancy'),
  emp: cfg('hr.docKinds.emp'),
  own: cfg('hr.docKinds.own')
};
function hFilesOf(entity, id, doc) {
  return (hr.d.files || []).filter(function(f) { return f.entity === entity && Number(f.record_id) === Number(id) && (doc === undefined || f.doc === doc); });
}
// файлы отдаются только с токеном — открываем через fetch (как в задачах), обработчик на document: окна живут вне блока
function hFileA(a, label, title) { return '<a class="hr-flink" data-hrfile="' + hEsc(a.url || '') + '" data-hrname="' + hEsc((a.title || 'файл') + (a.extname || '')) + '"' + (title ? ' title="' + hEsc(title) + '"' : '') + '>' + label + '</a>'; }
function hFileLink(f) { const a = f.file || {}; return hFileA(a, '📄 ' + hEsc(a.title || a.filename || 'файл')); }
if (!window.__hrFileOpen) {
  window.__hrFileOpen = true;
  document.addEventListener('click', async function(e) {
    const a = e.target.closest && e.target.closest('a[data-hrfile]'); if (!a) return;
    e.preventDefault();
    try {
      const res = await fetch(a.getAttribute('data-hrfile'), { headers: { Authorization: 'Bearer ' + hToken() } });
      if (!res.ok) throw new Error(res.status);
      const blob = await res.blob(), url = URL.createObjectURL(blob), l = document.createElement('a');
      l.href = url; l.target = '_blank';
      if (!/^(application\/pdf|image\/)/.test(blob.type)) l.download = a.getAttribute('data-hrname');   // docx/xlsx — скачать с именем
      document.body.appendChild(l); l.click(); l.remove();
      setTimeout(function() { URL.revokeObjectURL(url); }, 60000);
    } catch (err) { hToast('Не удалось открыть файл'); }
  });
}
function hFileRow(f) {
  return '<div><span>' + hFileLink(f) + '</span><span class="hr-hint" style="margin:0;">' + hEsc(f.doc || '') + (f.createdAt ? ' · ' + hDate(f.createdAt) : '') + '</span>'
    + (f.id && hCan() ? '<button type="button" class="hr-fdel" data-fdel="' + f.id + '" title="Открепить">✕</button>' : '') + '</div>';
}
async function hLoadFiles() { try { hr.d.files = hRows(await ctx.api.resource('crm_hr_files').list({ paginate: false, appends: ['file'], sort: ['-id'] })); } catch (e) { /* нет доступа */ } }
// skip — виды документов, которые показываются отдельно (пункты личного дела)
function hFilesBox(entity, id, skip) {
  const list = id ? hFilesOf(entity, id).filter(function(f) { return !skip || skip.indexOf(f.doc) === -1; }) : [];
  return '<div class="hr-files" data-files="' + entity + '"><div class="hr-files-h"><b>' + (skip ? 'Другие документы' : 'Документы') + '</b>'
    + (hCanHrAttach() ? '<select data-fkind' + (entity === 'vac_schedule' ? ' aria-label="Отдел"' : '') + '>' + HR_DOC_KINDS[entity].map(function(k) { return '<option>' + hEsc(k) + '</option>'; }).join('') + '</select>'
    + '<label class="hr-btn sm" style="cursor:pointer;">📎 Прикрепить<input type="file" multiple data-fup' + (entity === 'vac_schedule' ? ' accept=".pdf,application/pdf"' : '') + ' style="display:none;"></label>' : '') + '</div>'
    + '<div class="hr-lines" data-flist>' + (list.length ? list.map(hFileRow).join('') : '<div class="hr-hint" style="margin:0;">Файлов нет' + (id ? '' : ' — прикреплённые сейчас сохранятся вместе с записью') + '</div>') + '</div></div>';
}
// загрузить файлы и привязать к записи; у новой записи — отложить до сохранения (m.__pending)
async function hAttach(files, entity, id, doc, m) {
  if (!hCanHrAttach()) { hToast('Загрузка вложений доступна через HR'); return 0; }
  let n = 0;
  for (const f of files) {
    try {
      if (entity === 'vac_schedule' && (!/\.pdf$/i.test(f.name) || await f.slice(0, 5).text() !== '%PDF-')) { hToast('Выберите PDF: ' + f.name); continue; }
      const a = await hUpload(f);
      if (id) await ctx.api.resource('crm_hr_files').create({ values: { entity: entity, record_id: id, doc: doc, file_id: a.id } });
      else { m.__pending = m.__pending || []; m.__pending.push({ entity: entity, doc: doc, file_id: a.id, file: a }); }
      n++;
    } catch (e) { hToast('Не удалось загрузить: ' + f.name); }
  }
  if (id) await hLoadFiles();
  return n;
}
function hWireFiles(m, entity, getId, onChange) {
  const box = m.querySelector('[data-files="' + entity + '"]'); if (!box) return;
  const redraw = function() {
    const id = getId(), list = box.querySelector('[data-flist]');
    const rows = (id ? hFilesOf(entity, id) : []).concat((m.__pending || []).filter(function(x) { return x.entity === entity; }));
    list.innerHTML = rows.length ? rows.map(hFileRow).join('') : '<div class="hr-hint" style="margin:0;">Файлов нет</div>';
  };
  box.querySelector('[data-fup]')?.addEventListener('change', async function(ev) {
    const files = Array.prototype.slice.call(ev.target.files || []); ev.target.value = '';
    if (!files.length) return;
    const n = await hAttach(files, entity, getId(), box.querySelector('[data-fkind]').value, m);
    redraw(); if (n) hToast('Прикреплено: ' + n); if (onChange) onChange();
  });
  box.addEventListener('click', async function(ev) {
    const b = ev.target.closest && ev.target.closest('[data-fdel]'); if (!b) return;
    if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Открепить?'; return; }
    try { await ctx.api.resource('crm_hr_files').destroy({ filterByTk: Number(b.getAttribute('data-fdel')) }); await hLoadFiles(); redraw(); if (onChange) onChange(); } catch (e) { hToast('Не удалось открепить'); }
  });
}

// окно создания/правки записи. o: { coll, rec, spec, title, extra(rec) → html, wire(m, rec), prepare(vals, m, rec) → vals | 'ошибка', after(saved) }
function hEdit(o) {
  const rec = o.rec || null;
  if (hAccountReadOnly()) {
    if (!rec) return;
    const m = hModal('<div class="hr-box-h"><div class="hr-box-t">' + hEsc(o.title) + '</div><button class="hr-x">✕</button></div><div class="hr-box-b">' + hForm(o.spec,rec) + '</div>',o.wide);
    m.querySelectorAll('input,select,textarea').forEach(n => n.disabled = true); return m;
  }
  const m = hModal('<div class="hr-box-h"><div class="hr-box-t">' + hEsc(o.title) + '</div><button class="hr-x">✕</button></div><div class="hr-box-b">'
    + hForm(o.spec, rec || o.preset) + (o.extra ? o.extra(rec) : '') + (o.files && hCan() ? hFilesBox(o.files, rec && rec.id) : '')
    + '<div class="hr-actions"><button class="hr-btn pri" data-save>Сохранить</button><button class="hr-btn hr-x">Отмена</button>'
    + (rec && rec.id ? '<button class="hr-btn warn" data-del>Удалить</button>' : '') + '</div></div>', o.wide);
  if (o.wire) o.wire(m, rec);
  if (o.files && hCan()) hWireFiles(m, o.files, function() { return rec && rec.id; });
  const sv = m.querySelector('[data-save]');
  sv.addEventListener('click', async function() {
    let vals = hRead(m, o.spec);
    if (typeof vals === 'string') { hToast(vals); return; }
    if (o.prepare) { vals = await o.prepare(vals, m, rec); if (typeof vals === 'string') { hToast(vals); return; } }
    sv.disabled = true;
    try {
      const res = rec && rec.id ? await ctx.api.resource(o.coll).update({ filterByTk: rec.id, values: vals }) : await ctx.api.resource(o.coll).create({ values: vals });
      const saved = hRows(res)[0] || rec;
      for (const pf of (m.__pending || [])) {   // файлы, прикреплённые до первого сохранения
        await ctx.api.resource('crm_hr_files').create({ values: { entity: pf.entity, record_id: saved.id, doc: pf.doc, file_id: pf.file_id } }).catch(function() { hToast('Файл не привязался'); });
      }
      m.remove();
      await hReload();
      hToast('Сохранено');
      if (o.after) o.after(hRows(res)[0] || rec);
    } catch (e) { hToast('Не удалось сохранить'); sv.disabled = false; }
  });
  const del = m.querySelector('[data-del]');
  if (del) del.addEventListener('click', async function() {
    if (!del.dataset.sure) { del.dataset.sure = '1'; del.textContent = 'Точно удалить?'; return; }
    try { await ctx.api.resource(o.coll).destroy({ filterByTk: rec.id }); m.remove(); await hReload(); hToast('Удалено'); if (o.after) o.after(null); }
    catch (e) { hToast('Не удалось удалить'); }
  });
  return m;
}
// выбор сотрудников галочками (участники мероприятия, ознакомление с ЛНА)
function hPicker(list, checked, dates) {
  return '<div class="hr-actions" style="margin:14px 0 6px;"><b style="font-size:13.5px;">' + hEsc(dates ? 'Ознакомлены' : 'Участники') + '</b><button type="button" class="hr-btn sm" data-all>Отметить всех</button><button type="button" class="hr-btn sm" data-none>Снять всех</button></div>'
    + (list.length ? '<div class="hr-pick">' + list.map(function(e) {
      const on = checked(e);
      return '<label><input type="checkbox" data-pick="' + e.id + '"' + (on ? ' checked' : '') + '> ' + hEsc(e.full_name)
        + (dates ? ' <input type="date" data-pdate="' + e.id + '" value="' + hEsc(on && on !== true ? String(on).slice(0, 10) : '') + '" title="Дата ознакомления" style="font-size:12px;padding:1px 4px;margin-left:4px;">' : '') + '</label>';
    }).join('') + '</div>' : '<div class="hr-hint">Нет подходящих сотрудников</div>');
}
function hWirePicker(m) {
  const all = function(v) { m.querySelectorAll('[data-pick]').forEach(function(x) { x.checked = v; }); };
  const a = m.querySelector('[data-all]'), n = m.querySelector('[data-none]');
  if (a) a.addEventListener('click', function() { all(true); });
  if (n) n.addEventListener('click', function() { all(false); });
  // ознакомление: отметили — дата сегодня (можно поменять); поставили дату — отмечен
  m.querySelectorAll('[data-pdate]').forEach(function(d) {
    const cb = m.querySelector('[data-pick="' + d.getAttribute('data-pdate') + '"]');
    cb.addEventListener('change', function() { if (cb.checked && !d.value) d.value = hToday(); });
    d.addEventListener('change', function() { if (d.value) cb.checked = true; });
  });
}
function hPicked(m) { return Array.prototype.map.call(m.querySelectorAll('[data-pick]:checked'), function(x) { return Number(x.getAttribute('data-pick')); }); }

// ---------- описания полей ----------
const hLeOpts = function() { return hr.d.les.map(function(x) { return [x.id, x.name]; }); };
const hEmpOpts = function() { return hActive().map(function(e) { return [e.id, e.full_name]; }); };
const H_MAIN = [
  ['last_name', 'Фамилия', 'text', null, 1], ['first_name', 'Имя', 'text'], ['middle_name', 'Отчество', 'text'], ['position', 'Должность', 'text'],
  ['department', 'Отдел', 'select', function() { return hDeptNames(); }], ['legal_entity_id', 'Основное юрлицо', 'select', hLeOpts],
  ['employment_type', 'Тип занятости', 'select', HR_EMP_TYPE], ['rate', 'Ставка', 'select', ['1', '0.75', '0.5', '0.25']],
  ['object_name', 'Объект', 'list', function() { return (hr.d.objects || []).map(function(o) { return o.name; }); }], ['contract_until', 'Договор с внештатным / самозанятым до', 'date'],
  ['hired_on', 'Принят', 'date'], ['started_on', 'Фактический выход на работу', 'date'], ['fired_on', 'Уволен', 'date'], ['status', 'Статус', 'select', HR_EMP_ST],
  ['vacation_days', 'Дней отпуска в год', 'num'], ['sout_id', 'Рабочее место (СОУТ)', 'select', function() { return hr.d.sout.map(function(s) { return [s.id, s.workplace + (s.work_class ? ' — класс ' + s.work_class : '')]; }); }],
  ['phone', 'Телефон', 'text'], ['email', 'Почта', 'text'], ['work_schedule', 'График работы', 'text'], ['birthday', 'День рождения', 'date'],
  ['extra_le_ids', 'Также оформлен в юрлицах (совместительство, директор)', 'multi', hLeOpts], ['note', 'Заметки', 'textarea']
];
const H_PERSONAL = [['passport', 'Паспорт (серия, номер, кем и когда выдан)', 'text'], ['snils', 'СНИЛС', 'text'], ['inn', 'ИНН', 'text'],
  ['emergency', 'Экстренный контакт (кто, телефон)', 'text'], ['reg_address', 'Адрес регистрации', 'textarea']];
const H_MIL = [['mil_status', 'Воинский учёт', 'select', { liable: 'Военнообязанный, состоит на учёте', not: 'Не военнообязанный' }],
  ['mil_special', 'Учёт', 'select', ['общий', 'специальный (бронирование)']], ['mil_category', 'Категория запаса', 'select', ['1', '2']],
  ['mil_composition', 'Состав', 'select', ['солдаты, матросы, сержанты, старшины', 'прапорщики и мичманы', 'офицеры']],
  ['mil_rank', 'Воинское звание', 'list', HR_RANKS], ['mil_vus', 'ВУС (полное кодовое обозначение)', 'text'],
  ['mil_fitness', 'Категория годности', 'select', { 'А': 'А — годен', 'Б': 'Б — годен с незначительными ограничениями', 'В': 'В — ограниченно годен', 'Г': 'Г — временно не годен', 'Д': 'Д — не годен' }],
  ['mil_office', 'Военкомат', 'text'], ['mil_ticket', 'Военный билет (серия, номер)', 'text'],
  ['mil_sent_on', 'Сведения о приёме / увольнении отправлены в военкомат', 'date'], ['mil_note', 'Заметки', 'textarea']];
const H_MOT = [['program_id', 'Мотивационная программа', 'select', function() { return hr.d.progs.map(function(p) { return [p.id, p.title]; }); }],
  ['motivation', 'Мотивация: что важно сотруднику, чем мотивирован', 'textarea']];
// рабочий профиль: только то, что помогает работать с человеком; без здоровья, личной жизни и оценок личности — сотрудник вправе увидеть запись (ст. 89 ТК)
const H_WP = [['wp_strengths', 'Сильные стороны в работе', 'textarea'], ['wp_growth', 'Зоны развития', 'textarea'], ['wp_tasks', 'Как лучше ставить задачи и давать обратную связь', 'textarea'],
  ['wp_comm', 'Удобный канал связи', 'select', ['Лично', 'Мессенджер', 'Почта', 'Звонок']],
  ['wp_assessment', 'Формальная оценка: методика (если проводилась)', 'list', ['DISC', 'Оценка 360°', 'Тест профессиональных знаний', 'Ассессмент-центр']], ['wp_assessed_on', 'Дата оценки', 'date'],
  ['wp_consent_on', 'Письменное согласие на оценку получено', 'date'], ['wp_assessment_result', 'Результат оценки (кратко)', 'textarea']];
const H_LE_MIL = [['mil_office', 'Военкомат организации', 'text'], ['mil_check_on', 'Последняя ежегодная сверка', 'date'], ['mil_plan_year', 'План воинского учёта получен на год', 'num']];
const H_LE = [['name', 'Название', 'text', null, 1], ['inn', 'ИНН', 'text'], ['kpp', 'КПП', 'text'], ['ogrn', 'ОГРН', 'text'], ['director', 'Руководитель', 'text'], ['egrul_checked_on', 'Учредители сверены с ЕГРЮЛ', 'date']].concat(H_LE_MIL, [['address', 'Адрес', 'textarea'], ['note', 'Заметки', 'textarea']]);
const H_VAC = [['employee_id', 'Сотрудник', 'select', hEmpOpts, 1], ['kind', 'Вид отпуска', 'select', HR_VAC_KINDS, 1], ['start_date', 'С', 'date', null, 1], ['end_date', 'По (включительно)', 'date', null, 1],
  ['in_schedule', 'По графику? (для ежегодного; пусто — определится по дате)', 'select', HR_VAC_SCHED], ['status', 'Оформление', 'select', HR_VAC_ST, 1], ['note', 'Заметки', 'textarea']];
const H_SAFETY = [['employee_id', 'Сотрудник (пусто — общее мероприятие)', 'select', hEmpOpts], ['kind', 'Что', 'list', HR_SAFETY.map(function(x) { return x[0]; }).concat(HR_PB_COMMON.map(function(x) { return x[0]; })), 1],
  ['done_on', 'Проведено', 'date', null, 1], ['next_on', 'Следующее (пусто — посчитается само)', 'date'], ['doc', 'Документ / протокол / журнал', 'text'], ['note', 'Заметки', 'textarea']];
const H_SOUT = [['workplace', 'Рабочее место (должность)', 'text', null, 1], ['legal_entity_id', 'Юрлицо', 'select', hLeOpts], ['work_class', 'Класс условий труда', 'select', Object.keys(HR_SOUT_CLS)],
  ['card_no', 'Номер карты СОУТ', 'text'], ['assessed_on', 'Дата оценки', 'date'], ['next_on', 'Следующая оценка (пусто — через 5 лет)', 'date'], ['guarantees', 'Гарантии и компенсации', 'textarea'], ['note', 'Заметки', 'textarea']];
const H_LNA = [['title', 'Название', 'text', null, 1], ['kind', 'Вид', 'select', HR_LNA_KINDS], ['legal_entity_id', 'Юрлицо (пусто — все)', 'select', hLeOpts], ['number', 'Номер приказа', 'text'],
  ['approved_on', 'Утверждён', 'date'], ['review_on', 'Пересмотреть до', 'date'], ['need_ack', 'Ознакомление под подпись', 'select', [['1', 'нужно'], ['0', 'не нужно']]], ['note', 'Заметки', 'textarea']];
const H_PROG = [['title', 'Название', 'text', null, 1], ['kind', 'Вид', 'select', HR_PROG_KINDS], ['start_on', 'С', 'date'], ['end_on', 'По', 'date'], ['description', 'Условия: за что, сколько, как считается', 'textarea'], ['note', 'Заметки', 'textarea']];
const H_EVENT = [['title', 'Название', 'text', null, 1], ['kind', 'Вид', 'select', HR_EVENT_KINDS], ['event_date', 'Дата', 'date', null, 1], ['place', 'Место', 'text'], ['budget', 'Бюджет, ₽', 'num'], ['note', 'Заметки', 'textarea']];
const hVacancyOpts = function() { return hr.d.vacancies.map(function(v) { return [v.id, v.title + (hLe(v.legal_entity_id) ? ' — ' + hLe(v.legal_entity_id).name : '') + (v.status === 'open' ? '' : ' (' + (HR_VACANCY_ST[v.status] || '').toLowerCase() + ')')]; }); };
const H_POS = [['legal_entity_id', 'Юрлицо', 'select', hLeOpts, 1], ['department', 'Подразделение', 'list', function() { return hDeptNames(); }], ['position', 'Должность', 'text', null, 1],
  ['units', 'Ставок', 'num', null, 1], ['salary', 'Оклад, ₽', 'num'], ['note', 'Заметки', 'textarea']];
const H_VACANCY = [['title', 'Должность', 'text', null, 1], ['status', 'Статус', 'select', HR_VACANCY_ST, 1], ['legal_entity_id', 'Юрлицо', 'select', hLeOpts], ['department', 'Подразделение', 'list', function() { return hDeptNames(); }],
  ['object_name', 'Объект', 'list', function() { return (hr.d.objects || []).map(function(o) { return o.name; }); }], ['manager', 'Непосредственный руководитель', 'text'],
  ['opened_on', 'Открыта', 'date'], ['due_on', 'Закрыть до', 'date'], ['salary', 'Зарплата (вилка)', 'text'], ['schedule', 'График', 'text'],
  ['place', 'Место работы (адрес)', 'text'], ['sources', 'Где размещена', 'text'], ['duties', 'Обязанности (пойдут в оффер)', 'textarea'], ['requirements', 'Требования', 'textarea'], ['note', 'Заметки', 'textarea']];
const H_CAND = [['full_name', 'ФИО', 'text', null, 1], ['vacancy_id', 'Вакансия', 'select', hVacancyOpts, 1], ['stage', 'Этап', 'select', HR_STAGES, 1], ['source', 'Откуда', 'list', HR_SOURCES],
  ['phone', 'Телефон', 'text'], ['email', 'Почта', 'text'], ['interview_on', 'Собеседование', 'date'], ['interview_time', 'Время собеседования', 'text'],
  ['rating', 'Общее впечатление (1–5)', 'select', ['1', '2', '3', '4', '5']], ['offer_on', 'Оффер отправлен', 'date'],
  ['offer_salary', 'Оклад на испытательный срок, ₽ на руки', 'text'], ['offer_salary_after', 'Оклад после испытательного срока', 'text'],
  ['probation', 'Испытательный срок, мес.', 'num'], ['start_on', 'Выход на работу', 'date'], ['reject_reason', 'Причина отказа', 'text'], ['note', 'Заметки', 'textarea']];

// ---------- «требует внимания»: единая лента для дашборда ----------
// lvl: 0 — просрочено/срочно, 1 — скоро, 2 — к сведению. go: { emp } | { tab, ... } | { ids, title } (список сотрудников)
// ---------- учредители юрлиц: доли (crm_le_owners), владелец — сотрудник, наше юрлицо или другое лицо ----------
const HR_OWN_KIND = { emp: 'Сотрудник', le: 'Наше юрлицо', ext: 'Другое лицо или организация' };
const H_OWN = [['legal_entity_id', 'Юрлицо', 'select', hLeOpts, 1], ['owner_kind', 'Кто владеет', 'select', HR_OWN_KIND, 1],
  ['employee_id', 'Сотрудник', 'select', function() { return hr.d.emps.map(function(e) { return [e.id, e.full_name + (e.status === 'fired' ? ' (уволен)' : '')]; }); }],
  ['owner_le_id', 'Юрлицо-владелец', 'select', hLeOpts], ['owner_name', 'ФИО или название', 'text'], ['owner_inn', 'ИНН владельца', 'text'],
  ['share_pct', 'Доля, %', 'num', null, 1], ['share_nominal', 'Номинал доли, ₽', 'num'], ['since_on', 'Учредитель с', 'date'], ['until_on', 'Вышел из состава (пусто — сейчас учредитель)', 'date'],
  ['basis', 'Основание (решение, договор, запись ЕГРЮЛ)', 'textarea'], ['note', 'Заметки', 'textarea']];
function hOwnNow(o) { return !o.until_on || hD(o.until_on) > hToday(); }
function hOwnName(o) {
  if (o.owner_kind === 'emp') { const e = hEmp(o.employee_id); return e ? e.full_name : 'сотрудник удалён'; }
  if (o.owner_kind === 'le') { const l = hLe(o.owner_le_id); return l ? l.name : 'юрлицо удалено'; }
  return o.owner_name || '—';
}
// один и тот же владелец во всех компаниях: сотрудник по id, юрлицо по id, остальные — по ФИО/названию
function hOwnKey(o) { return o.owner_kind === 'emp' ? 'emp:' + o.employee_id : o.owner_kind === 'le' ? 'le:' + o.owner_le_id : 'ext:' + hNorm(o.owner_name); }
function hOwnersOf(leId, all) { return (hr.d.owners || []).filter(function(o) { return Number(o.legal_entity_id) === Number(leId) && (all || hOwnNow(o)); }); }
function hOwnSum(leId) { return Math.round(hOwnersOf(leId).reduce(function(n, o) { return n + (Number(o.share_pct) || 0); }, 0) * 100) / 100; }
function hPct(v) { return (Math.round((Number(v) || 0) * 100) / 100).toLocaleString('ru-RU') + ' %'; }
function hOwnRole(o) { return Number(o.share_pct) >= 100 ? 'единственный учредитель' : 'соучредитель'; }
// руководитель юрлица из поля «Должность: ФИО» — совпадает ли с владельцем-сотрудником
function hIsDirector(l, o) {
  if (!l || o.owner_kind !== 'emp') return false;
  const e = hEmp(o.employee_id), name = hNorm(String(l.director || '').replace(/^[^:]*:\s*/, ''));
  return !!(e && name && name.indexOf(hNorm(e.last_name + ' ' + e.first_name)) === 0);
}
function hOpenOwn(o, preset, after) {
  hEdit({ coll: 'crm_le_owners', rec: o, preset: preset, after: after, spec: H_OWN, files: 'own', title: o ? hOwnName(o) + ' — ' + ((hLe(o.legal_entity_id) || {}).name || '') : 'Учредитель',
    wire: function(m) {   // поля владельца — по виду
      const kind = m.querySelector('[data-v="owner_kind"]');
      const sync = function() {
        const k = kind.value;
        [['employee_id', 'emp'], ['owner_le_id', 'le'], ['owner_name', 'ext'], ['owner_inn', 'ext']].forEach(function(p) { const f = m.querySelector('[data-fk="' + p[0] + '"]'); if (f) f.style.display = k === p[1] ? '' : 'none'; });
      };
      kind.addEventListener('change', sync); sync();
    },
    prepare: function(v) {
      const k = v.owner_kind;
      if (k === 'emp' && !v.employee_id) return 'Выберите сотрудника';
      if (k === 'le' && !v.owner_le_id) return 'Выберите юрлицо-владельца';
      if (k === 'le' && Number(v.owner_le_id) === Number(v.legal_entity_id)) return 'Юрлицо не может владеть само собой';
      if (k === 'ext' && !v.owner_name) return 'Укажите ФИО или название владельца';
      if (!(v.share_pct > 0 && v.share_pct <= 100)) return 'Доля — от 0 до 100 %';
      if (v.since_on && v.until_on && v.until_on < v.since_on) return 'Дата выхода раньше даты входа';
      if (k !== 'emp') v.employee_id = null;
      if (k !== 'le') v.owner_le_id = null;
      if (k !== 'ext') { v.owner_name = null; v.owner_inn = null; }
      if (hOwnNow(v)) {
        const other = hOwnersOf(v.legal_entity_id).filter(function(x) { return !o || x.id !== o.id; }).reduce(function(n, x) { return n + (Number(x.share_pct) || 0); }, 0);
        if (other + v.share_pct > 100.001) return 'Сумма долей станет ' + hPct(other + v.share_pct) + ' — у остальных учредителей уже ' + hPct(other) + '. Сначала отметьте выход или уменьшите долю у них';
      }
      return v;
    } });
}

function hAlerts() {
  const d = hr.d, t = hToday(), out = [], staff = hStaff();
  let sec = 'safety';   // раздел дашборда, к которому относится пункт (счётчик на плитке)
  const add = function(lvl, text, sub, go, date) { out.push({ lvl: lvl, text: text, sub: sub || '', go: go, date: date || '', sec: sec }); };
  // охрана труда: последние записи с датой следующего
  staff.forEach(function(e) {
    HR_SAFETY.forEach(function(k) {
      const r = hSafetyLast(e.id, k[0]);
      if (!r || !r.next_on) return;
      const s = hDue(r.next_on);
      if (s === 'late') add(0, k[3] + ': просрочено — ' + e.full_name, 'нужно было до ' + hDate(r.next_on), { emp: e.id }, r.next_on);
      else if (s === 'soon') add(1, k[3] + ': ' + e.full_name + ' до ' + hDate(r.next_on), '', { emp: e.id }, r.next_on);
    });
  });
  HR_SAFETY.slice(0, 2).forEach(function(k) {
    const miss = staff.filter(function(e) { return !hSafetyLast(e.id, k[0]); });
    if (miss.length) add(2, k[0] + ': нет записи у ' + hPeople(miss.length), 'отметьте в «Охране труда»', { ids: miss.map(function(e) { return e.id; }), title: k[0] + ' — нет записи' });
  });
  const common = {};
  d.safety.filter(function(s) { return !s.employee_id && s.next_on; }).forEach(function(s) { if (!common[s.kind] || hD(s.done_on) >= hD(common[s.kind].done_on)) common[s.kind] = s; });
  Object.keys(common).forEach(function(k) {
    const s = hDue(common[k].next_on);
    if (s !== 'ok') add(s === 'late' ? 0 : 1, 'Пожарная безопасность: ' + k, (s === 'late' ? 'просрочено, ' : '') + 'до ' + hDate(common[k].next_on), { tab: 'safety' }, common[k].next_on);
  });
  sec = 'vac';
  // отпуска: уведомить сотрудника не позднее чем за 2 недели (ст. 123 ТК РФ) → напоминаем за 3 недели
  d.vacs.forEach(function(v) {
    const e = hEmp(v.employee_id); if (!e || e.status === 'fired') return;
    const n = hDays(t, v.start_date);
    if (v.status === 'plan' && hVacCls(v) !== 'sched' && n >= -3 && n <= 3) { add(0, 'Отпуск ' + e.full_name + ' (' + HR_VAC_CLS[hVacCls(v)] + ') с ' + hDate(v.start_date) + ' — оформить приказ', '', { vac: v.id }, v.start_date); return; }
    if (v.status === 'plan' && hVacCls(v) === 'sched' && n >= 0 && n <= 21) add(n <= 14 ? 0 : 1, 'Отпуск ' + e.full_name + ' с ' + hDate(v.start_date) + ' — уведомить и оформить приказ', 'уведомление — не позднее чем за 2 недели до начала', { vac: v.id }, v.start_date);
  });
  const y = new Date().getFullYear(), md = t.slice(5);
  if (md >= '11-01') {
    const noPlan = staff.filter(function(e) { return !d.vacs.some(function(v) { return Number(v.employee_id) === e.id && hD(v.start_date).slice(0, 4) === String(y + 1); }); });
    if (noPlan.length) add(md >= '12-10' ? 0 : 1, 'График отпусков на ' + (y + 1) + ': не запланировано у ' + hPeople(noPlan.length), 'график утверждается не позднее 17 декабря', { tab: 'vac', year: y + 1 });
  }
  sec = 'staff';
  // договоры ГПХ и самозанятых
  hActive().forEach(function(e) {
    if (!e.contract_until || (e.employment_type || 'staff') === 'staff') return;
    const n = hDays(t, e.contract_until);
    if (n <= 30) add(n < 0 ? 0 : 1, 'Договор ' + (HR_EMP_TYPE[e.employment_type] || '').toLowerCase() + ': ' + e.full_name, (n < 0 ? 'закончился ' : 'заканчивается ') + hDate(e.contract_until), { emp: e.id }, e.contract_until);
  });
  sec = 'safety';
  // СОУТ
  d.sout.forEach(function(s) {
    if (!s.next_on) return;
    const n = hDays(t, s.next_on);
    if (n <= 180) add(n < 0 ? 0 : 1, 'СОУТ: ' + s.workplace, (n < 0 ? 'срок оценки прошёл ' : 'повторная оценка до ') + hDate(s.next_on), { tab: 'safety' }, s.next_on);
  });
  if (!d.sout.length) add(2, 'СОУТ: рабочие места не заведены', 'добавьте в «Охране труда» → СОУТ', { tab: 'safety' });
  else { const ns = staff.filter(function(e) { return !e.sout_id; }); if (ns.length) add(2, 'СОУТ: рабочее место не указано у ' + hPeople(ns.length), '', { ids: ns.map(function(e) { return e.id; }), title: 'Не указано рабочее место СОУТ' }); }
  sec = 'docs';
  // ЛНА
  const lnaMiss = d.lna.filter(function(l) { return hLnaMissing(l).length; });
  if (lnaMiss.length) add(2, 'ЛНА: нет отметок об ознакомлении — ' + lnaMiss.length + ' ' + hNoun(lnaMiss.length, 'документ', 'документа', 'документов'),
    'отметьте, кто подписал лист ознакомления («Документы и мероприятия»)', { tab: 'docs' });
  d.lna.forEach(function(l) {
    if (l.review_on && hDays(t, l.review_on) <= 30) add(hDays(t, l.review_on) < 0 ? 0 : 1, '«' + l.title + '»: пересмотреть', 'до ' + hDate(l.review_on), { lna: l.id }, l.review_on);
  });
  sec = 'mil';
  // воинский учёт (только те, кому сервер отдал закрытые данные)
  if (d.priv) {
    const unknown = staff.filter(function(e) { const p = hPriv(e.id); return !p || !p.mil_status; });
    if (unknown.length) add(2, 'Воинский учёт: не указано, военнообязан ли, у ' + hPeople(unknown.length), '', { ids: unknown.map(function(e) { return e.id; }), title: 'Воинский учёт не заполнен' });
    const partial = staff.filter(function(e) { const p = hPriv(e.id); return p && p.mil_status === 'liable' && !(p.mil_office && p.mil_vus && p.mil_category && p.mil_fitness); });
    if (partial.length) add(1, 'Воинский учёт: неполные данные у ' + hPeople(partial.length), 'нужны военкомат, ВУС, категория запаса и годности', { ids: partial.map(function(e) { return e.id; }), title: 'Неполные данные воинского учёта' });
  }
  // воинский учёт организаций: ежегодная сверка, план на следующий год (забирают в военкомате)
  const noCheck = [];
  d.les.forEach(function(l) {
    const hasLiable = hActive().some(function(e) { const p = hPriv(e.id); return hInLe(e, l.id) && p && p.mil_status === 'liable'; });
    if (!hasLiable) return;   // сверка и план нужны, только если в организации есть военнообязанные
    if (!l.mil_check_on) noCheck.push(l.name);
    else if (hDays(l.mil_check_on, t) > 365) add(0, 'Воинский учёт «' + l.name + '»: ежегодная сверка просрочена', 'последняя ' + hDate(l.mil_check_on), { tab: 'mil' });
    if (md >= '10-01' && Number(l.mil_plan_year || 0) < y + 1) add(1, 'Воинский учёт «' + l.name + '»: план на ' + (y + 1) + ' год', 'подготовить приказ, план ВУ и карточку организации (форма 18)', { tab: 'mil' });
  });
  if (noCheck.length) add(2, 'Воинский учёт: не указана дата последней сверки у ' + noCheck.length + ' ' + hNoun(noCheck.length, 'организации', 'организаций', 'организаций'), noCheck.join(', '), { tab: 'mil' });
  if (d.priv) hr.d.emps.forEach(function(e) {   // приём и увольнение военнообязанного — сведения в военкомат в течение 2 недель
    const p = hPriv(e.id); if (!p || p.mil_status !== 'liable') return;
    const ev = e.status === 'fired' ? e.fired_on : e.hired_on; if (!ev) return;
    const n = hDays(ev, t);
    if (n >= 0 && n <= 60 && !(p.mil_sent_on && hD(p.mil_sent_on) >= hD(ev))) add(n > 10 ? 0 : 1, 'Военкомат: сообщить об ' + (e.status === 'fired' ? 'увольнении' : 'приёме') + ' — ' + e.full_name, 'в течение 2 недель с ' + hDate(ev), { emp: e.id }, ev);
  });
  sec = 'staff';
  // самозанятые: ежемесячные акты за прошлый месяц
  const pm = hPrevMonth(), noAct = hActive().filter(function(e) { return e.employment_type === 'self' && !(e.acts || {})[pm]; });
  if (noAct.length && t.slice(8) >= '03') add(t.slice(8) >= '10' ? 0 : 1, 'Акты самозанятых за ' + hMonthName(pm) + ': не подписано ' + noAct.length, 'отметьте на «Обзоре» → «Акты самозанятых»', { ids: noAct.map(function(e) { return e.id; }), title: 'Нет акта за ' + hMonthName(pm) });
  if (d.priv) {
    const inc = hStaff().filter(function(e) { const p = hPriv(e.id); return !p || (p.file_docs || []).length < HR_FILE_DOCS.length - 1; });
    if (inc.length) add(2, 'Личное дело не укомплектовано у ' + hPeople(inc.length), 'отметьте документы в карточке → «Личное дело»', { ids: inc.map(function(e) { return e.id; }), title: 'Личное дело не укомплектовано' });
  }
  const noLe = hActive().filter(function(e) { return !hLes(e).length; });
  if (noLe.length) add(2, 'Юрлицо не указано у ' + hPeople(noLe.length), d.les.length ? '' : 'сначала добавьте юрлица в «Сотрудники» → «Структура»', { ids: noLe.map(function(e) { return e.id; }), title: 'Без юрлица' });
  sec = 'hire';
  const vacName = function(c) { const v = hVacancy(c.vacancy_id); return v ? v.title : ''; };
  d.cands.forEach(function(c) {
    if (c.stage === 'interview' && c.interview_on) {
      const n = hDays(t, c.interview_on);
      if (n === 0 || n === 1) add(1, 'Собеседование ' + (n ? 'завтра' : 'сегодня') + (c.interview_time ? ' в ' + c.interview_time : '') + ' — ' + c.full_name, vacName(c), { cand: c.id }, c.interview_on);
    }
    if (c.stage === 'offer' && c.offer_on && hDays(c.offer_on, t) >= 3) add(1, 'Оффер без ответа ' + hDays(c.offer_on, t) + ' дн. — ' + c.full_name, vacName(c), { cand: c.id }, c.offer_on);
    if ((c.stage === 'offer' || c.stage === 'hired') && !c.employee_id && c.start_on && hDays(t, c.start_on) <= 7) add(hDays(t, c.start_on) <= 0 ? 0 : 1, 'Выход на работу ' + hDate(c.start_on) + ' — ' + c.full_name + ': оформить', vacName(c), { cand: c.id }, c.start_on);
  });
  const stale = d.cands.filter(function(c) { return c.stage === 'new' && c.createdAt && hDays(c.createdAt, t) > 3; });
  if (stale.length) add(1, 'Новые кандидаты без движения больше 3 дней: ' + stale.length, stale.map(function(c) { return c.full_name; }).join(', '), { tab: 'hire' });
  d.vacancies.forEach(function(v) { if (v.status === 'open' && v.due_on && hD(v.due_on) < t) add(0, 'Вакансия «' + v.title + '» не закрыта в срок', 'нужно было до ' + hDate(v.due_on), { vacancy: v.id }, v.due_on); });
  const free = d.pos.filter(function(p) { return hPosFree(p) > 0 && !d.vacancies.some(function(v) { return v.status === 'open' && Number(v.position_id) === p.id; }); });
  if (free.length) add(2, 'Свободные ставки без открытой вакансии: ' + free.length, free.map(function(p) { return p.position + (hLe(p.legal_entity_id) ? ' (' + hLe(p.legal_entity_id).name + ')' : ''); }).join(', '), { tab: 'hire', hire: 'pos' });
  sec = 'own';
  // учредители: сумма долей ≠ 100 %, не указаны, давно не сверяли с ЕГРЮЛ
  d.les.forEach(function(l) {
    const n = hOwnersOf(l.id).length, sum = hOwnSum(l.id);
    if (n && Math.abs(sum - 100) > 0.001) add(1, 'Доли учредителей «' + l.name + '» в сумме ' + hPct(sum), 'должно быть 100 % — проверьте доли или отметьте вышедших', { tab: 'own' });
  });
  const noOwn = d.les.filter(function(l) { return !hOwnersOf(l.id).length; });
  if (noOwn.length) add(2, 'Учредители не указаны: ' + noOwn.length + ' ' + hNoun(noOwn.length, 'юрлицо', 'юрлица', 'юрлиц'), noOwn.map(function(l) { return l.name; }).join(', '), { tab: 'own' });
  const oldEgrul = d.les.filter(function(l) { return hOwnersOf(l.id).length && (!l.egrul_checked_on || hDays(l.egrul_checked_on, t) > 365); });
  if (oldEgrul.length) add(2, 'Учредителей давно не сверяли с ЕГРЮЛ: ' + oldEgrul.length, oldEgrul.map(function(l) { return l.name; }).join(', ') + ' — больше года или ни разу', { tab: 'own' });
  sec = 'docs';
  // приятное: дни рождения и мероприятия
  hActive().forEach(function(e) {
    if (!e.birthday) return;
    let bd = y + hD(e.birthday).slice(4); if (bd < t) bd = (y + 1) + hD(e.birthday).slice(4);
    const n = hDays(t, bd);
    if (n <= 7) add(2, '🎂 ' + e.full_name + (n === 0 ? ' — сегодня день рождения' : ' — день рождения ' + hDate(bd).slice(0, 5)), '', { emp: e.id }, bd);
  });
  d.events.forEach(function(ev) { const n = hDays(t, ev.event_date); if (n >= 0 && n <= 14) add(2, '🎉 ' + ev.title + ' — ' + hDate(ev.event_date), ev.place || '', { ev: ev.id }, ev.event_date); });
  return out.sort(function(a, b) { return a.lvl - b.lvl || String(a.date || '9').localeCompare(String(b.date || '9')); });
}

// ---------- каркас ----------
ctx.render('<div id="crm-hr" class="hr">'+ crmLoadingShape(HR_MODE === 'hr' ? 'dashboard' : 'list', 'Загрузка кадрового модуля…') + '</div>');
function hRoot() { return (ctx.element && ctx.element.querySelector('#crm-hr')) || document.getElementById('crm-hr'); }
function hBody() { return hRoot().querySelector('[data-hr-body]'); }
async function hStart() {
  try {
    hr.me = await hMe();
    if (hDirectorAccount()) hr.directorHrEnabled = await crmCanRequest('crm_hr_private','list');
    await hLoad();
    if (hDirectorDashboard()) {
      hr.dirTab = 'home';
      hRenderDirectorOverview();
      return;
    }
    if (HR_MODE === 'hr' && !hHasHr()) { hRoot().innerHTML = '<div class="hr-empty"><b>Дашборд HR доступен HR-службе и администратору</b>Справочник сотрудников — в разделе «Сотрудники».</div>'; return; }
    hr.tab = HR_MODE === 'hr' ? 'home' : 'staff';
    if (HR_MODE === 'hr') hr.staffView = 'table';
    hRender();
    const liveCollections = ['crm_vacations', 'crm_employees'];
    if (HR_MODE === 'hr') liveCollections.push('crm_candidates');
    hLive = crmLive('hr-' + HR_MODE, liveCollections, hReload, hRoot);
    const sc = HR_OWN_URL && location.search.match(/[?&]sec=(\w+)/);
    if (sc && HR_MODE === 'hr' && HR_SECTIONS[sc[1]]) { hr.tab = sc[1]; hRender(); try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ } }
    const m = HR_OWN_URL && location.search.match(/[?&]open=emp:(\d+)/);
    if (m) {
      hOpenEmp(Number(m[1]));
      try { window.history.replaceState(null, '', location.pathname); } catch (e) { /* песочница */ }
    }
  } catch (e) {
    hRoot().innerHTML = '<div class="hr-empty" role="alert">Не удалось загрузить данные. Обновите страницу.</div>';
  }
}
let hLive = function() {};   // crmLive: отметить своё изменение, чтобы блок не перерисовался второй раз
async function hReload() { await hLoad(); hRender(); hLive(); }
hRoot().addEventListener('click', hOnClick);
hRoot().addEventListener('change', hOnChange);
hRoot().addEventListener('input', function(e) {
  if (hDirectorDashboard()) return;
  const f = e.target.getAttribute('data-f');
  if (f === 'q') { hr.q = e.target.value; hRenderStaffList(); }
  if (f === 'oq') { hr.orgQ = e.target.value; hRenderOrg(); }
  if (f === 'vacPdfQ') { hr.vacPdfQ = e.target.value; hFilterVacPdfs(); }
});
hStart();

const HR_SECTIONS = { staff: 'Сотрудники', hire: 'Подбор и штат', vac: 'Отпуска', sick: 'Больничные', safety: 'Охрана труда и СОУТ', mil: 'Воинский учёт', docs: 'Документы и мероприятия', own: 'Юрлица и учредители' };
function hPdfSessionToken() {
  try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
}
const hPdfToken = hPdfSessionToken(), hPdfRole = ctx?.api?.auth?.role;
function hPdfCurrent() {
  return Boolean(hPdfToken && hPdfToken === hPdfSessionToken() && hPdfRole === ctx?.api?.auth?.role);
}
function hWirePdf(report, meta, selectors) {
  const button = hRoot().querySelector('[data-hr-pdf]');
  if (!button || !report) return;
  button.disabled = !hPdfCurrent();
  button.addEventListener('click', function() {
    if (hPdfCurrent()) crmDashboardPdf(button, 'hr', 'Кадры', report, { sectionSelectors: selectors, meta: meta });
  });
}
function hRender() {
  if (hDirectorDashboard()) { hRenderDirectorOverview(); return; }
  let head;
  if (HR_MODE === 'staff') {   // общий раздел: три вкладки
    const t = [['staff', 'Список', '<b>' + hActive().length + '</b>'], ['org', 'Структура', ''], ['vac', 'Отпуска', '']];
    head = '<div class="hr-head"><h2 class="hr-title">Сотрудники</h2>' + (hDirectorAccount() ? '' : crmSettingsGear('Компания')) + '' + (hHasHr() ? '<a class="hr-btn" href="' + HR_DASH_PAGE + '" style="margin-left:auto;">Дашборд HR →</a>' : '') + '</div>'
      + '<div class="hr-tabs" role="group" aria-label="Разделы справочника">' + t.map(function(x) { return '<button class="hr-tab' + (hr.tab === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + x[2] + '</button>'; }).join('') + '</div>';
    hr.staffView = hr.tab === 'org' ? 'org' : 'list';
  } else {                     // дашборд HR: без вкладок, раздел открывается с главного экрана
    head = hr.tab === 'home'
      ? '<div class="hr-head"><h2 class="hr-title">Кадры</h2>' + (hDirectorAccount() ? '' : crmSettingsGear('HR')) + '<button type="button" class="hr-btn" data-hr-pdf>Скачать PDF</button>' + (hCan() ? '<button class="hr-btn" data-act="hrxlsx">⬇ Выгрузить в Excel</button><button class="hr-btn" data-act="hrxlsxle">⬇ Excel по юрлицам</button>' : '') + (hCan() ? '<button class="hr-new" data-act="newemp"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Сотрудник</button>' : '') + '</div>'
      : '<div class="hr-head"><button class="hr-btn" data-tab="home" aria-label="Назад к разделу Кадры">← Кадры</button><div class="hr-title">' + HR_SECTIONS[hr.tab] + '</div>'
        + (hr.tab === 'staff' && hCan() ? '<button class="hr-new" data-act="newemp"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Сотрудник</button>' : '') + '</div>';
  }
  hRoot().innerHTML = head + '<div data-hr-body></div>';
  ({ home: hRenderHome, staff: hRenderStaff, org: hRenderStaff, vac: hRenderVac, sick: function() { hRenderVacCalendar(hBody(), true); }, safety: hRenderSafety, mil: hRenderMil, docs: hRenderDocs, hire: hRenderHire, own: hRenderOwn })[hr.tab]();
  if (HR_MODE === 'hr' && hr.tab === 'home') {
    hWirePdf(hBody(), ['На дату: ' + hDate(hToday()), 'Отпуска: ближайший месяц'], '.hr-home-groups > section, .hr-cols .hr-card');
  }
}
function hGo(go) {
  if (go.emp) return hOpenEmp(go.emp);
  if (go.vac) return hOpenVac(hr.d.vacs.find(function(v) { return v.id === go.vac; }));
  if (go.lna) return hOpenLna(hr.d.lna.find(function(l) { return l.id === go.lna; }));
  if (go.ev) return hOpenEvent(hr.d.events.find(function(x) { return x.id === go.ev; }));
  if (go.cand) return hOpenCand(hr.d.cands.find(function(x) { return x.id === go.cand; }));
  if (go.vacancy) return hOpenVacancy(hr.d.vacancies.find(function(x) { return x.id === go.vacancy; }));
  if (go.hire) hr.hireView = go.hire;
  if (go.ids) { hr.only = { ids: go.ids, title: go.title }; hr.staffView = 'table'; hr.tab = 'staff'; }
  else { hr.tab = go.tab; if (go.tab === 'staff') hr.staffView = 'table'; if (go.year) hr.year = go.year; if (go.le !== undefined) hr.le = go.le; if (go.type !== undefined) hr.type = go.type; }
  hRender();
}
function hOnChange(e) {
  if (hDirectorDashboard()) return;
  const f = e.target.getAttribute('data-f');
  if (f === 'le' || f === 'type' || f === 'dept') { hr[f] = e.target.value; hRenderStaffList(); }
  if (f === 'fired') { hr.fired = e.target.checked; hRenderStaffList(); }
  if (f === 'mxLe') { hr.mxLe = e.target.value; hRenderSafety(); }
  if (f === 'hireVac') { hr.hireVac = e.target.value; hRenderHire(); }
  if (e.target.getAttribute('data-act') === 'ohist') { hr.ownHist = e.target.checked; hRenderOwn(); return; }
  if (hAccountReadOnly()) return;
  const au = e.target.getAttribute('data-act-up');
  if (au) {   // загруженный акт = акт подписан
    const p = au.split('|'), files = Array.prototype.slice.call(e.target.files || []); e.target.value = '';
    if (files.length) hAttach(files, 'act', Number(p[0]), p[1], null).then(function(n) { if (n) hSaveAct(Number(p[0]), p[1], true); });
    return;
  }
  const am = e.target.getAttribute('data-act-m');
  if (am) { const p = am.split('|'); hSaveAct(Number(p[0]), p[1], e.target.checked); return; }
}
// выгрузка дашборда HR в Excel: сотрудники, отпуска текущего года, охрана труда, подбор
// учредители в Excel: доли человека («Юрлицо 30 %»), листы «Учредители» (по компаниям) и «По учредителям» — одни и те же в обеих выгрузках
function hOwnSharesTxt(e) {
  return (hr.d.owners || []).filter(function(o) { return o.owner_kind === 'emp' && Number(o.employee_id) === e.id && hOwnNow(o); })
    .map(function(o) { return ((hLe(o.legal_entity_id) || {}).name || '?') + ' ' + hPct(o.share_pct); }).join(', ');
}
function hOwnSheets(leIds, schema, period) {
  const t = hToday(), out = [], rows = [];
  const inPeriod = function(o) { const start = hD(o.since_on), end = hD(o.until_on); return !period || ((!start || start <= period.to) && (!end || end >= period.from)); };
  const atPeriodEnd = function(o) { return !period ? hOwnNow(o) : (!o.since_on || hD(o.since_on) <= period.to) && (!o.until_on || hD(o.until_on) > period.to); };
  leIds.filter(Boolean).forEach(function(id) {
    const l = hLe(id) || {}, all = hOwnersOf(id, true).filter(inPeriod), sum = Math.round(all.filter(atPeriodEnd).reduce(function(n, o) { return n + (Number(o.share_pct) || 0); }, 0) * 100) / 100, eg = l.egrul_checked_on;
    const egTxt = eg ? (hDays(eg, t) > 365 ? 'больше года назад' : 'в порядке') : 'не сверяли';
    if (!all.length) { if (!period) rows.push([l.name || '', l.inn || '', 'не указаны', '', '', null, null, null, null, 'нет', l.director || '', hD(eg) || null, egTxt, '']); return; }
    all.forEach(function(x) {
      const now = atPeriodEnd(x);
      rows.push([l.name || '', l.inn || '', hOwnName(x), HR_OWN_KIND[x.owner_kind] || '', x.owner_kind === 'le' ? (hLe(x.owner_le_id) || {}).inn || '' : x.owner_inn || '',
        Number(x.share_pct) || 0, Number(x.share_nominal) || null, hD(x.since_on) || null, hD(x.until_on) || null,
        now ? (Math.abs(sum - 100) > 0.001 ? 'итого ' + hPct(sum) + ' — не 100 %' : 'да') : 'вышел', l.director || '', hD(eg) || null, egTxt, x.basis || '']);
    });
  });
  out.push({ name: 'Учредители', title: 'Учредители юрлиц', freezeCols: 1,
    cols: [{ h: 'Юрлицо', w: 30 }, { h: 'ИНН юрлица', w: 14 }, { h: 'Учредитель', w: 32 }, { h: 'Кто', w: 24 }, { h: 'ИНН учредителя', w: 14 }, { h: 'Доля, %', t: 'num', total: false }, { h: 'Номинал, ₽', t: 'money', total: false },
      { h: 'С', t: 'date' }, { h: 'Вышел', t: 'date' }, { h: 'Действующий / доли сходятся', w: 26 }, { h: 'Руководитель юрлица', w: 36 }, { h: 'Сверено с ЕГРЮЛ', t: 'date' }, { h: 'Сверка', w: 18 }, { h: 'Основание', w: 34 }],
    rows: rows });
  const g = {};
  (hr.d.owners || []).filter(function(o) { return atPeriodEnd(o) && leIds.indexOf(Number(o.legal_entity_id)) !== -1; }).forEach(function(o) {
    const k = hOwnKey(o);
    (g[k] = g[k] || { name: hOwnName(o), kind: o.owner_kind, emp: o.owner_kind === 'emp' ? hEmp(o.employee_id) : null, list: [] }).list.push(o);
  });
  const people = Object.keys(g).map(function(k) { return g[k]; }).sort(function(a, b) { return b.list.length - a.list.length || String(a.name).localeCompare(String(b.name), 'ru'); });
  if (people.length || schema) out.push({ name: 'По учредителям', title: 'Учредители: в каких юрлицах и с какой долей', freezeCols: 1,
    cols: [{ h: 'Учредитель', w: 32 }, { h: 'Кто', w: 24 }, { h: 'Компаний', t: 'int' }, { h: 'Доли', w: 70 }, { h: 'Единственный учредитель в', w: 40 }, { h: 'Руководитель в', w: 40 }],
    rows: people.map(function(p) {
      const nm = function(o) { return (hLe(o.legal_entity_id) || {}).name || '?'; };
    const dirIn = p.emp ? hr.d.les.filter(function(l) { return leIds.indexOf(l.id) !== -1 && (period ? hNorm(String(l.director || '').replace(/^[^:]*:/, '')).indexOf(hNorm(p.emp.last_name + ' ' + p.emp.first_name)) === 0 : hIsDirector(l, { owner_kind: 'emp', employee_id: p.emp.id })); }).map(function(l) { return l.name; }) : [];
      return [p.name, HR_OWN_KIND[p.kind] || '', p.list.length, p.list.map(function(o) { return nm(o) + ' ' + hPct(o.share_pct); }).join(', '),
        p.list.filter(function(o) { return Number(o.share_pct) >= 100; }).map(nm).join(', '), dirIn.join(', ')];
    }) });
  return out;
}
function hrExportXlsx() {
  const d = hr.d, y = new Date().getFullYear(), sheets = [];
  const emps = d.emps.slice().sort(function(a, b) { return (a.status === 'fired' ? 1 : 0) - (b.status === 'fired' ? 1 : 0) || String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
  if (emps.length) sheets.push({ name: 'Сотрудники', title: 'Сотрудники', freezeCols: 1,
    cols: [{ h: 'ФИО', w: 32 }, { h: 'Должность', w: 28 }, { h: 'Отдел', w: 24 }, { h: 'Юрлицо', w: 28 }, { h: 'Тип занятости' }, { h: 'Принят', t: 'date' }, { h: 'Фактический выход на работу', t: 'date', w: 28 }, { h: 'Статус' }, { h: 'Телефон' }, { h: 'Почта', w: 28 }].concat(hHasHr() ? [{ h: 'Учредитель в', w: 40 }] : []),
    rows: emps.map(function(e) {
      return [e.full_name || '', e.position || '', e.department || '', hLes(e).map(hLe).filter(Boolean).map(function(l) { return l.name; }).join(', '), HR_EMP_TYPE[e.employment_type || 'staff'] || '',
        hD(e.hired_on) || null, hD(e.started_on) || null, HR_EMP_ST[e.status] || HR_EMP_ST.active, e.phone || '', e.email || ''].concat(hHasHr() ? [hOwnSharesTxt(e)] : []);
    }) });
  const vacs = d.vacs.filter(function(v) { return hD(v.start_date).slice(0, 4) === String(y) && hEmp(v.employee_id); })
    .sort(function(a, b) { return hD(a.start_date).localeCompare(hD(b.start_date)); });
  if (vacs.length) sheets.push({ name: 'Отпуска', title: 'Отпуска ' + y + ' года', total: true, freezeCols: 1,
    cols: [{ h: 'Сотрудник', w: 32, total: 'Итого' }, { h: 'С', t: 'date' }, { h: 'По', t: 'date' }, { h: 'Дней', t: 'int' }, { h: 'Вид', w: 24 }, { h: 'Оформление' }],
    rows: vacs.map(function(v) { return [hEmp(v.employee_id).full_name, hD(v.start_date) || null, hD(v.end_date) || null, hVacDays(v), v.kind || HR_VAC_KINDS[0], HR_VAC_ST[v.status] || '']; }) });
  const ot = [], stL = { none: 'нет записи', ok: 'в порядке', soon: 'скоро', late: 'просрочено' };
  hStaff().sort(function(a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ru'); }).forEach(function(e) {
    HR_SAFETY.forEach(function(k) { const r = hSafetyLast(e.id, k[0]); ot.push([e.full_name, k[0], r ? hD(r.done_on) || null : null, r ? hD(r.next_on) || null : null, stL[r ? hDue(r.next_on) : 'none']]); });
  });
  if (ot.length && d.safety.length) sheets.push({ name: 'Охрана труда', title: 'Охрана труда и ПБ — штатные сотрудники', freezeCols: 1,
    cols: [{ h: 'Сотрудник', w: 32 }, { h: 'Инструктаж / обучение', w: 34 }, { h: 'Проведён', t: 'date' }, { h: 'Следующий до', t: 'date' }, { h: 'Состояние' }], rows: ot });
  if (d.vacancies.length) sheets.push({ name: 'Подбор', title: 'Подбор: вакансии', total: true, freezeCols: 1,
    cols: [{ h: 'Вакансия', w: 32, total: 'Итого' }, { h: 'Юрлицо', w: 24 }, { h: 'Отдел', w: 24 }, { h: 'Объект', w: 24 }, { h: 'Открыта', t: 'date' }, { h: 'Закрыть до', t: 'date' },
      { h: 'Кандидатов', t: 'int' }, { h: 'На собеседовании', t: 'int' }, { h: 'Оффер', t: 'int' }, { h: 'Статус' }],
    rows: d.vacancies.map(function(x) {
      const cs = d.cands.filter(function(c) { return c.vacancy_id === x.id; }), n = function(st) { return cs.filter(function(c) { return c.stage === st; }).length; };
      return [x.title || '', hLe(x.legal_entity_id) ? hLe(x.legal_entity_id).name : '', x.department || '', x.object_name || '', hD(x.opened_on) || null, hD(x.due_on) || null, cs.length, n('interview'), n('offer'), HR_VACANCY_ST[x.status] || x.status || ''];
    }) });
  if (hHasHr() && d.les.length) sheets.push.apply(sheets, hOwnSheets(d.les.map(function(l) { return l.id; })));
  if (!sheets.length) return;
  crmXlsx('Дашборд HR', {
    title: 'Дашборд HR', filters: [['Год', y]],
    notes: [['Сотрудники', 'Работающие сверху, уволенные ниже; юрлицо — основное и дополнительные'], ['Отпуска', 'Все отпуска, начавшиеся в ' + y + ' году; для ежегодного отпуска нерабочие федеральные праздники не входят в число дней к списанию'],
      ['Охрана труда', 'Только штатные работающие; по каждому виду — самая срочная запись; «скоро» — срок в ближайшие 30 дней'], ['Подбор', 'Кандидаты считаются по стадиям: все / собеседование / оффер'],
      ['Учредители', 'Все юрлица; вышедшие — с датой выхода; «По учредителям» — только действующие доли'], ['Учредитель в', 'Действующие доли сотрудника в юрлицах']],
    sheets: sheets
  });
}
// ---------- выгрузка в Excel по юрлицам: окно выбора (год, юрлица, разделы, типы занятости, один файл или по файлу на юрлицо) ----------
const HR_XLS_PARTS = [['sum', 'Сводная статистика по юрлицам'], ['emp', 'Сотрудники'], ['vac', 'Отпуска и остатки дней'], ['vacbalance', 'Остатки отпусков с даты приёма на сегодня'], ['ot', 'Охрана труда'],
  ['mil', 'Воинский учёт'], ['pos', 'Штатное расписание'], ['hire', 'Подбор (вакансии и кандидаты)'], ['own', 'Учредители'], ['le', 'Реквизиты юрлиц'], ['sout', 'СОУТ'], ['lna', 'Локальные акты'], ['prog', 'Мотивационные программы'], ['event', 'Мероприятия'], ['docs', 'Личные дела и документы'], ['acks', 'Ознакомления с ЛНА'], ['acts', 'Акты самозанятых']];
// Полные годовщины; незаполненная или будущая дата не превращается в нулевой стаж.
function hXlsYears(from, to) {
  from = hD(from); to = hD(to);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return null;
  return Number(to.slice(0, 4)) - Number(from.slice(0, 4)) - (to.slice(5) < from.slice(5) ? 1 : 0);
}
function hXlsBirthday(e) {
  const d = hD(e.birthday);
  return d && d.slice(0, 4) !== '1900' ? d : null;
}
function hXlsDocs(e) {
  const type = e.employment_type || 'staff', have = (hPriv(e.id) || {}).file_docs || [];
  const list = type === 'self' ? HR_FILE_DOCS_SELF : type === 'staff' ? HR_FILE_DOCS : ['Договор с внештатным сотрудником', 'Копия паспорта', 'СНИЛС и ИНН', 'Согласие на обработку персональных данных'];
  return list.map(function(doc) { const n = hFilesOf('emp', e.id, doc).length; return { doc: doc, manual: have.indexOf(doc) !== -1, files: n, present: have.indexOf(doc) !== -1 || n > 0 }; });
}
function hXlsAuto(e, asOf, year, period) {
  const end = e.status === 'fired' && e.fired_on && hD(e.fired_on) < asOf ? hD(e.fired_on) : asOf, hired = hD(e.hired_on), started = hD(e.started_on);
  const months = hXlsYears(hired, end) === null ? null : (Number(end.slice(0, 4)) - Number(hired.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(hired.slice(5, 7)) - (end.slice(8) < hired.slice(8) ? 1 : 0);
  let birthday = null;
  if (e.birthday) {
    const d = hD(e.birthday), next = function(y) { return hIso(new Date(y, Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)))); };
    birthday = next(Number(asOf.slice(0, 4))); if (birthday < asOf) birthday = next(Number(asOf.slice(0, 4)) + 1);
  }
  const out = [months, hXlsYears(hired, end) === null ? null : hDays(hired, end), hXlsYears(started, end) === null ? null : hDays(started, end), birthday ? hDays(asOf, birthday) : null]
    .concat((Array.isArray(year) ? year : [year]).map(function(y) {
      const employed = (!e.hired_on || hD(e.hired_on) <= y + '-12-31') && (!e.fired_on || hD(e.fired_on) >= y + '-01-01');
      return (e.employment_type || 'staff') === 'staff' && employed ? hVacLeft(e, y) : null;
    }));
  if (hHasHr()) {
    const cand = hr.d.cands.find(function(c) { return Number(c.employee_id) === e.id; }), begin = started || (cand && hD(cand.start_on)), trial = cand && begin && Number.isInteger(Number(cand.probation)) && Number(cand.probation) > 0 ? hAddM(begin, Number(cand.probation)) : null;
    const docs = hXlsDocs(e), missing = docs.filter(function(d) { return !d.present; });
    const inPeriod = function(v) { const date = hD(v); return !!date && date >= period.from && date <= period.to; };
    const overlaps = function(a, b) { a = hD(a); b = hD(b); return !!(a || b) && (!a || a <= period.to) && (!b || b >= period.from); };
    const lna = hr.d.lna.filter(function(l) { return l.need_ack && (!l.legal_entity_id || hInLe(e, l.legal_entity_id)) && (!period || overlaps(l.approved_on, l.review_on)) && !(l.acks || {})[e.id]; });
    const safety = (e.employment_type || 'staff') === 'staff' ? HR_SAFETY.map(function(k) {
      const r = period ? hSafetyLast(e.id, k[0], period.from, period.to) : hSafetyLast(e.id, k[0]);
      return r && r.next_on ? hDays(period ? period.to : asOf, r.next_on) : null;
    }) : [];
    out.push(trial, trial ? hDays(asOf, trial) : null, docs.length - missing.length, missing.length, missing.map(function(d) { return d.doc; }).join(', '),
      (e.employment_type || 'staff') === 'staff' ? lna.length : null, safety.filter(function(n) { return n !== null && n < 0; }).length, safety.filter(function(n) { return n !== null && n >= 0 && n <= 30; }).length);
  }
  return out;
}
function hXlsFields() {
  return H_MAIN.concat(hHasHr() ? H_PERSONAL.concat(H_MIL, H_MOT, H_WP, [['wp_reviewed_on', 'Рабочий профиль обновлён', 'date']]) : []).filter(function(f) {
    return ['position', 'department', 'employment_type', 'rate', 'hired_on', 'started_on', 'fired_on', 'status', 'object_name', 'contract_until', 'phone', 'email', 'birthday'].indexOf(f[0]) === -1;
  });
}
function hXlsLabel(f) {
  return (H_PERSONAL.indexOf(f) !== -1 ? 'Личное: ' : H_MIL.indexOf(f) !== -1 ? 'Воинский учёт: ' : H_MOT.indexOf(f) !== -1 ? 'Мотивация: ' : H_WP.indexOf(f) !== -1 ? 'Рабочий профиль: ' : '') + f[1];
}
function hXlsValue(data, f) {
  const v = data[f[0]];
  if (v == null || v === '') return null;
  if (f[2] === 'date') return hD(v) || null;
  if (f[2] === 'num') return Number(v);
  if (f[0] === 'position_id') { const pos = hr.d.pos.find(function(p) { return Number(p.id) === Number(v); }); return pos ? [pos.department, pos.position].filter(Boolean).join(' · ') : ''; }
  if (f[0] === 'participants') return (Array.isArray(v) ? v : []).map(function(id) { return (hEmp(id) || {}).full_name || 'Сотрудник #' + id; }).join(', ');
  if (f[0] === 'comp_scores') return Object.keys(v).map(function(k) { return k + ': ' + v[k]; }).join('; ');
  if (f[0] === 'employee_id') return (hEmp(v) || {}).full_name || '';
  if (f[0] === 'sout_id') return (hSout(v) || {}).workplace || '';
  if (f[2] === 'select' || f[2] === 'multi') {
    const opts = hOpts(f[3]);
    const label = function(k) { const x = opts.find(function(a) { return String(a[0]) === String(k); }); return x ? x[1] : String(k); };
    return Array.isArray(v) ? v.map(label).join(', ') : label(v);
  }
  return String(v);
}
function hXlsField(e, f) {
  const privateField = H_MAIN.indexOf(f) === -1;
  return hXlsValue(privateField ? (hHasHr() ? hPriv(e.id) || {} : {}) : e, f);
}
function hXlsSelect(spec, o) {
  if (!o.columns) return spec;
  spec.sheets = spec.sheets.filter(function(sh) {
    const chosen = o.columns[sh.name] || [], indices = chosen.map(function(h) { return sh.cols.findIndex(function(c) { return c.h === h; }); }).filter(function(i) { return i >= 0; });
    sh.cols = indices.map(function(i) { return sh.cols[i]; });
    sh.rows = sh.rows.map(function(r) { return indices.map(function(i) { return r[i]; }); });
    sh.freezeCols = Math.min(sh.freezeCols || 0, sh.cols.length);
    if (o.totals === false) sh.total = false;
    return sh.cols.length > 0;
  });
  if (o.notes === false) spec.notes = [];
  return spec;
}
function hXlsPreview(sh) {
  if (!sh.cols.length) return '<div class="hr-xls-preview-note">Выберите столбцы слева — здесь появится таблица.</div>';
  const cell = function(v, c) {
    if (v == null || v === '') return '';
    if (c.t === 'date') return hEsc(hDate(v));
    if (typeof v === 'number') return hEsc(v.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + (c.t === 'money' ? ' ₽' : c.t === 'pct' ? ' %' : ''));
    return hEsc(v);
  };
  return '<table><caption>' + hEsc(sh.title || sh.name) + '</caption><thead><tr>' + sh.cols.map(function(c) {
    return '<th scope="col" draggable="true" data-xdrag="' + hEsc(c.h) + '" title="Перетащите, чтобы изменить порядок">' + hEsc(c.h) + '</th>';
  }).join('') + '</tr></thead><tbody>' + sh.rows.slice(0, 5).map(function(r) {
    return '<tr>' + sh.cols.map(function(c, i) { return '<td' + (['int', 'num', 'money', 'pct'].indexOf(c.t) !== -1 ? ' class="hr-xls-num"' : '') + '>' + cell(r[i], c) + '</td>'; }).join('') + '</tr>';
  }).join('') + '</tbody></table><div class="hr-xls-preview-note">' + (sh.rows.length ? 'Показаны первые ' + Math.min(5, sh.rows.length) + ' из ' + sh.rows.length + ' строк.' : 'По выбранным фильтрам нет строк.') + ' В Excel сохранятся все строки; здесь показаны состав и порядок столбцов.</div>';
}
function hOpenExport() {
  const y = new Date().getFullYear(), d = hr.d;
  const parts = HR_XLS_PARTS.filter(function(p) { return ['mil', 'own', 'docs', 'acks', 'acts'].indexOf(p[0]) === -1 || hHasHr(); });
  const chk = function(attr, v, label, on) { return '<label class="hr-xls-check"><input type="checkbox" ' + attr + '="' + hEsc(v) + '"' + (on ? ' checked' : '') + '> <span>' + hEsc(label) + '</span></label>'; };
  const card = function(t, html) { return '<section class="hr-xls-card"><h3>' + t + '</h3>' + html + '</section>'; };
  const m = hModal('<div class="hr-box-h"><div class="hr-box-t">Excel по юрлицам</div><button class="hr-x" aria-label="Закрыть">✕</button></div><div class="hr-box-b hr-xls">'
    + '<p class="hr-hint">Настройте состав книги и столбцы каждого листа. Данные выгружаются с вашими текущими правами.</p><div class="hr-xls-grid">'
    + card('1. Юрлица', '<div class="hr-xls-tools"><button class="hr-btn sm" data-lall>Выбрать все</button><button class="hr-btn sm" data-lnone>Снять все</button></div><div class="hr-xls-list">'
      + d.les.map(function(l) { return chk('data-xle', l.id, l.name, true); }).join('') + chk('data-xle', 0, 'Без юрлица', false) + '</div>')
    + card('2. Состав книги', parts.map(function(p) { return chk('data-xpart', p[0], p[1], ['vacbalance', 'hire', 'le', 'sout', 'lna', 'prog', 'event', 'docs', 'acks', 'acts'].indexOf(p[0]) === -1); }).join(''))
    + card('3. Сотрудники', Object.keys(HR_EMP_TYPE).map(function(k) { return chk('data-xtype', k, HR_EMP_TYPE[k], true); }).join('')
      + '<label class="hr-xls-field">Статус<select data-xstatus><option value="current">Работающие + уволенные за период</option><option value="active">Только работающие</option><option value="fired">Только уволенные за период</option><option value="all">Все, работавшие в периоде</option></select></label>'
      + '<label class="hr-xls-field">Отдел<select data-xdept><option value="">Все отделы</option>' + hDeptNames().map(function(v) { return '<option>' + hEsc(v) + '</option>'; }).join('') + '</select></label>'
      + '<label class="hr-xls-field">Объект<select data-xobject><option value="">Все объекты</option>' + Array.from(new Set(d.emps.map(function(e) { return e.object_name; }).filter(Boolean))).sort().map(function(v) { return '<option>' + hEsc(v) + '</option>'; }).join('') + '</select></label>')
    + card('4. Период и оформление', '<div class="hr-xls-field"><label><input type="radio" name="xperiod" value="years" checked> Диапазон лет</label><div style="display:flex;gap:6px;align-items:center;"><input type="number" min="1900" max="2200" data-xfromyear aria-label="С какого года" value="' + y + '" style="width:90px;"> — <input type="number" min="1900" max="2200" data-xtoyear aria-label="По какой год" value="' + y + '" style="width:90px;"></div></div>'
      + '<div class="hr-xls-field"><label><input type="radio" name="xperiod" value="dates"> Диапазон дат</label><div style="display:flex;gap:6px;align-items:center;"><input type="date" data-xfromdate aria-label="Дата начала периода" value="' + y + '-01-01" style="min-width:0;"> — <input type="date" data-xtodate aria-label="Дата окончания периода" value="' + y + '-12-31" style="min-width:0;"></div></div>'
      + '<label class="hr-xls-field">Дата расчёта стажа, возраста и сроков<input type="date" data-xasof value="' + hToday() + '"></label>'
      + '<label class="hr-xls-check"><input type="radio" name="xmode" value="one" checked> Один файл на все юрлица</label><label class="hr-xls-check"><input type="radio" name="xmode" value="each"> Отдельный файл на юрлицо</label>'
      + chk('data-xtotals', 1, 'Итоги на листах', true) + chk('data-xnotes', 1, 'Пояснения к столбцам', true)
      + '<div class="hr-hint">Фильтры отдела и объекта относятся к сотрудникам и подбору. Программы и мероприятия общие для компании. Несколько файлов могут потребовать разрешение браузера. Сводка показывает текущий состав, а не исторический срез.</div>')
    + '</div><section class="hr-xls-card"><h3>5. Столбцы и порядок</h3><p class="hr-hint">Раскройте лист и отметьте поля. Перетаскивайте за ⠿ или за заголовки таблицы — порядок в файле будет таким же. Лист без выбранных столбцов не выгружается. Личные данные выключены по умолчанию.</p><div data-xcolumns></div></section>'
    + '<div class="hr-actions"><span class="hr-hint" data-xcount></span><button class="hr-btn pri" data-go-x>Скачать Excel</button><button class="hr-btn hr-x">Отмена</button></div></div>', true);
  const got = function(a) { return Array.prototype.map.call(m.querySelectorAll('[' + a + ']:checked'), function(x) { return x.getAttribute(a); }); };
  const options = function() {
    const dates = m.querySelector('[name="xperiod"]:checked').value === 'dates';
    const from = dates ? m.querySelector('[data-xfromdate]').value : m.querySelector('[data-xfromyear]').value + '-01-01';
    const to = dates ? m.querySelector('[data-xtodate]').value : m.querySelector('[data-xtoyear]').value + '-12-31';
    const period = from === to.slice(0, 4) + '-01-01' && to === to.slice(0, 4) + '-12-31' ? to.slice(0, 4) + ' год' : hDate(from) + ' – ' + hDate(to);
    return { year: Number(to.slice(0, 4)), from: from, to: to, period: period, asOf: m.querySelector('[data-xasof]').value,
    les: got('data-xle').map(Number), parts: got('data-xpart'), types: got('data-xtype'), status: m.querySelector('[data-xstatus]').value,
    department: m.querySelector('[data-xdept]').value, object: m.querySelector('[data-xobject]').value,
    fired: true, each: m.querySelector('[name="xmode"]:checked').value === 'each', totals: !!m.querySelector('[data-xtotals]:checked'), notes: !!m.querySelector('[data-xnotes]:checked') }; };
  const choices = {};
  let previewSpec = null;
  const saveColumns = function() { m.querySelectorAll('[data-xsheet]').forEach(function(box) {
    choices[box.getAttribute('data-xsheet')] = Array.prototype.map.call(box.querySelectorAll('[data-xcol]'), function(row, i) {
      return { h: row.getAttribute('data-xcol'), on: row.querySelector('input[type="checkbox"]').checked, order: i };
    });
  }); };
  const selectedColumns = function() {
    const columns = {};
    Object.keys(choices).forEach(function(k) { columns[k] = choices[k].filter(function(x) { return x.on; }).map(function(x) { return x.h; }); });
    return columns;
  };
  const preview = function(box) {
    saveColumns();
    const name = box.getAttribute('data-xsheet'), sh = previewSpec.sheets.find(function(s) { return s.name === name; });
    const spec = hXlsSelect({ sheets: [{ name: sh.name, title: sh.title, cols: sh.cols, rows: sh.rows }] }, { columns: selectedColumns() });
    const area = box.querySelector('[data-xpreview]'), left = area.scrollLeft, top = area.scrollTop;
    area.innerHTML = hXlsPreview(spec.sheets[0] || { cols: [], rows: [] });
    area.scrollLeft = left; area.scrollTop = top;
    box.querySelector('[data-xselected]').textContent = (choices[name] || []).filter(function(x) { return x.on; }).length + ' из ' + sh.cols.length + ' столбцов';
  };
  const refresh = function() {
    saveColumns(); const opened = Array.prototype.map.call(m.querySelectorAll('[data-xsheet][open]'), function(x) { return x.getAttribute('data-xsheet'); });
    const o = options(); previewSpec = hXlsSpec(Object.assign({}, o, { schema: true }), o.les.length ? o.les : [0]);
    m.querySelector('[data-xcolumns]').innerHTML = previewSpec.sheets.map(function(sh, si) {
      const saved = choices[sh.name], order = function(c) { const x = saved && saved.find(function(x) { return x.h === c.h; }); return x ? x.order : 1000 + sh.cols.indexOf(c); };
      return '<details class="hr-xls-sheet" data-xsheet="' + hEsc(sh.name) + '"' + (opened.indexOf(sh.name) !== -1 || (!opened.length && si === 0) ? ' open' : '') + '><summary>' + hEsc(sh.name) + ' <span class="hr-hint" data-xselected></span></summary><div class="hr-xls-tools"><button class="hr-btn sm" data-xall="1">Все поля</button><button class="hr-btn sm" data-xall="0">Снять все</button></div><div class="hr-xls-editor"><div class="hr-xls-cols">'
        + sh.cols.slice().sort(function(a, b) { return order(a) - order(b); }).map(function(c) { const prev = saved && saved.find(function(x) { return x.h === c.h; }), on = prev ? prev.on : c.optional !== true;
          return '<div class="hr-xls-col" data-xcol="' + hEsc(c.h) + '"><button class="hr-xls-drag" draggable="true" data-xdrag="' + hEsc(c.h) + '" aria-label="Перетащить: ' + hEsc(c.h) + '" title="Перетащите столбец">⠿</button><label><input type="checkbox"' + (on ? ' checked' : '') + '> ' + hEsc(c.h) + '</label><span class="hr-xls-move"><button data-xmove="-1" aria-label="Левее: ' + hEsc(c.h) + '" title="На столбец левее">←</button><button data-xmove="1" aria-label="Правее: ' + hEsc(c.h) + '" title="На столбец правее">→</button></span></div>';
        }).join('') + '</div><div class="hr-xls-preview" data-xpreview tabindex="0" role="region" aria-label="Предпросмотр: ' + hEsc(sh.name) + '"></div></div></details>';
    }).join('');
    m.querySelectorAll('[data-xsheet]').forEach(preview);
    m.querySelector('[data-xcount]').textContent = o.les.length + ' юрлиц · ' + o.parts.length + ' разделов';
  };
  m.querySelector('[data-lall]').addEventListener('click', function() { m.querySelectorAll('[data-xle]').forEach(function(x) { x.checked = x.getAttribute('data-xle') !== '0'; }); refresh(); });
  m.querySelector('[data-lnone]').addEventListener('click', function() { m.querySelectorAll('[data-xle]').forEach(function(x) { x.checked = false; }); refresh(); });
  m.addEventListener('change', function(e) { const box = e.target.closest('[data-xsheet]'); if (box) preview(box); else refresh(); });
  const editor = m.querySelector('[data-xcolumns]');
  const move = function(box, from, to) {
    const rows = Array.prototype.slice.call(box.querySelectorAll('[data-xcol]')), a = rows.findIndex(function(r) { return r.getAttribute('data-xcol') === from; }), b = rows.findIndex(function(r) { return r.getAttribute('data-xcol') === to; });
    if (a < 0 || b < 0 || a === b) return;
    rows[a].parentNode.insertBefore(rows[a], a < b ? rows[b].nextSibling : rows[b]);
    preview(box);
  };
  editor.addEventListener('click', function(e) {
    const all = e.target.closest('[data-xall]'), arrow = e.target.closest('[data-xmove]');
    if (all) { const box = all.closest('[data-xsheet]'); box.querySelectorAll('input[type="checkbox"]').forEach(function(x) { x.checked = all.getAttribute('data-xall') === '1'; }); preview(box); }
    if (arrow) {
      const box = arrow.closest('[data-xsheet]'), row = arrow.closest('[data-xcol]'), rows = Array.prototype.slice.call(box.querySelectorAll('[data-xcol]')).filter(function(x) { return !row.querySelector('input[type="checkbox"]').checked || x.querySelector('input[type="checkbox"]').checked; }), to = rows[rows.findIndex(function(x) { return x.getAttribute('data-xcol') === row.getAttribute('data-xcol'); }) + Number(arrow.getAttribute('data-xmove'))];
      if (to) move(box, row.getAttribute('data-xcol'), to.getAttribute('data-xcol'));
    }
  });
  let drag = null;
  const clearDrag = function() { editor.querySelectorAll('.hr-xls-drop').forEach(function(x) { x.classList.remove('hr-xls-drop'); }); };
  editor.addEventListener('dragstart', function(e) {
    const handle = e.target.closest('[data-xdrag]');
    if (!handle) return;
    drag = { box: handle.closest('[data-xsheet]'), name: handle.getAttribute('data-xdrag') };
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag.name);
  });
  editor.addEventListener('dragover', function(e) {
    const target = e.target.closest('[data-xdrag], [data-xcol]');
    if (!drag || !target || target.closest('[data-xsheet]').getAttribute('data-xsheet') !== drag.box.getAttribute('data-xsheet')) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; clearDrag(); target.classList.add('hr-xls-drop');
  });
  editor.addEventListener('drop', function(e) {
    const target = e.target.closest('[data-xdrag], [data-xcol]');
    if (drag && target && target.closest('[data-xsheet]').getAttribute('data-xsheet') === drag.box.getAttribute('data-xsheet')) { e.preventDefault(); move(drag.box, drag.name, target.getAttribute('data-xdrag') || target.getAttribute('data-xcol')); }
    drag = null; clearDrag();
  });
  editor.addEventListener('dragend', function() { drag = null; clearDrag(); });
  m.querySelector('[data-go-x]').addEventListener('click', function() {
    saveColumns(); const o = options(); o.columns = selectedColumns();
    if (!o.les.length) return hToast('Отметьте хотя бы одно юрлицо');
    if (!o.parts.length || !o.types.length) return hToast('Выберите разделы и типы занятости');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.from) || !/^\d{4}-\d{2}-\d{2}$/.test(o.to) || o.from > o.to || !Number.isInteger(o.year) || o.year < 1900 || o.year > 2200 || !/^\d{4}-\d{2}-\d{2}$/.test(o.asOf)) return hToast('Укажите корректный период и дату расчёта');
    try {
      const ids = o.each ? o.les.map(function(id) { return [id]; }) : [o.les];
      const books = ids.map(function(ls) { return { name: 'HR ' + (o.each ? (ls[0] ? hLe(ls[0]).name : 'без юрлица') : 'по юрлицам') + ' ' + o.period, spec: hXlsSelect(hXlsSpec(o, ls), o) }; }).filter(function(b) { return b.spec.sheets.length; });
      if (!books.length) return hToast('Выберите хотя бы один столбец');
      books.forEach(function(b, i) { setTimeout(function() { try { crmXlsx(b.name, b.spec); } catch (err) { console.error(err); hToast('Не удалось скачать ' + b.name); } }, i * 700); });
      m.remove();
    } catch (err) { console.error(err); hToast('Не удалось собрать файл'); }
  });
  refresh();
}
// одна книга: выбранные юрлица × выбранные разделы; человек в нескольких юрлицах попадает в каждое (совместительство, директор)
function hXlsSpec(o, leIds) {
  const d = hr.d, y = o.year, from = o.from || y + '-01-01', to = o.to || y + '-12-31', periodYears = [], sheets = [], one = leIds.length === 1;
  for (let py = Number(from.slice(0, 4)); py <= Number(to.slice(0, 4)); py++) periodYears.push(py);
  const leName = function(id) { return id ? (hLe(id) || {}).name || '' : 'Без юрлица'; };
  const inLe = function(e, id) { return id ? hInLe(e, id) : !hLes(e).length; };
  const asOf = o.asOf || hToday();
  const inPeriod = function(value) { const date = hD(value); return !!date && date >= from && date <= to; };
  const overlapsPeriod = function(start, end) { const a = hD(start), b = hD(end); return !!(a || b) && (!a || a <= to) && (!b || b >= from); };
  const employedInPeriod = function(e) { return (!e.hired_on || hD(e.hired_on) <= to) && (!e.fired_on || hD(e.fired_on) >= from); };
  const endOf = function(e) { return e.status === 'fired' && e.fired_on && hD(e.fired_on) < asOf ? hD(e.fired_on) : asOf; };
  const typ = function(e) { return e.employment_type || 'staff'; };
  const people = function(id) {   // работающие + уволенные за выбранный период
    return d.emps.filter(function(e) {
      const fired = e.status === 'fired', status = o.status || (o.fired ? 'current' : 'active');
      return inLe(e, id) && o.types.indexOf(typ(e)) !== -1 && (!o.department || e.department === o.department) && (!o.object || e.object_name === o.object)
        && employedInPeriod(e) && (status === 'all' || (status === 'active' && !fired) || (status === 'fired' && fired && inPeriod(e.fired_on)) || (status === 'current' && (!fired || inPeriod(e.fired_on))));
    }).sort(function(a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
  };
  const staffOf = function(id) { return people(id).filter(function(e) { return e.status !== 'fired' && typ(e) === 'staff'; }); };
  const lc = one ? [] : [{ h: 'Юрлицо', w: 28 }], lv = function(id) { return one ? [] : [leName(id)]; };
  const vacOf = function(e) { return d.vacs.filter(function(v) { return Number(v.employee_id) === e.id && hD(v.start_date) >= from && hD(v.start_date) <= to; }); };
  const employedInYear = function(e, year) { return (!e.hired_on || hD(e.hired_on) <= year + '-12-31') && (!e.fired_on || hD(e.fired_on) >= year + '-01-01'); };
  const vacYearOf = function(e, year) { return d.vacs.filter(function(v) { return Number(v.employee_id) === e.id && hD(v.start_date).slice(0, 4) === String(year); }); };
  const has = function(p) { return o.parts.indexOf(p) !== -1; };
  const otSt = { none: 'нет записи', ok: 'в порядке', soon: 'скоро', late: 'просрочено' };
  const safetyInPeriod = function(r) { return inPeriod(r.done_on) || inPeriod(r.next_on); };
  const otOf = function(e) { return HR_SAFETY.map(function(k) { const r = hSafetyLast(e.id, k[0], from, to); return { k: k[0], r: r, st: r ? hDue(r.next_on) : 'none' }; }); };
  const posOf = function(id) { return d.pos.filter(function(p) { return Number(p.legal_entity_id || 0) === id; }); };
  const liable = function(e) { const p = hPriv(e.id); return !!(p && p.mil_status === 'liable'); };
  const vacancyInPeriod = function(v) { return overlapsPeriod(v.opened_on, v.closed_on || ((v.status === 'open' || v.status === 'paused') ? asOf : v.due_on)) || inPeriod(v.due_on); };
  const candidateInPeriod = function(c) { return [c.createdAt, c.updatedAt, c.interview_on, c.offer_on, c.start_on].some(inPeriod); };

  if (has('sum')) {
    const cols = [{ h: 'Юрлицо', w: 30, total: 'Итого' }, { h: 'ИНН', w: 14 }, { h: 'Работает', t: 'int' }]
      .concat(Object.keys(HR_EMP_TYPE).filter(function(k) { return o.types.indexOf(k) !== -1; }).map(function(k) { return { h: HR_EMP_TYPE[k], t: 'int' }; }))
      .concat([{ h: 'Принято за период', t: 'int' }, { h: 'Уволено за период', t: 'int' }, { h: 'Средний стаж работающих, лет', t: 'num', total: false }, { h: 'Работают менее года', t: 'int' }, { h: 'Без фактической даты выхода', t: 'int' }, { h: 'Договор истёк', t: 'int' }, { h: 'Договор истекает за 30 дней', t: 'int' }]);
    periodYears.forEach(function(year) { cols.push({ h: 'Отпуск ' + year + ': норма, дн.', t: 'int' }, { h: 'Ежегодный ' + year + ', дн.', t: 'int' }, { h: 'Остаток ' + year + ', дн.', t: 'int' }, { h: 'За свой счёт ' + year + ', дн.', t: 'int' }, { h: 'Другие отпуска ' + year + ', дн.', t: 'int' }); });
    cols.push({ h: 'ОТ: просрочено', t: 'int' }, { h: 'ОТ: скоро (30 дн.)', t: 'int' }, { h: 'ОТ: нет записи', t: 'int' });
    if (hHasHr()) cols.push({ h: 'Военнообязанных', t: 'int' }, { h: 'Сверка с военкоматом', t: 'date', total: false });
    cols.push({ h: 'Ставок по штату', t: 'num' }, { h: 'Свободно ставок', t: 'num' });
    cols.push({ h: 'Открытых вакансий', t: 'int' });
    if (hHasHr()) cols.push({ h: 'Учредители', w: 50 }, { h: 'Сумма долей, %', t: 'num', total: false });
    const rows = leIds.map(function(id) {
      const all = people(id), act = all.filter(function(e) { return e.status !== 'fired'; }), st = staffOf(id), l = hLe(id) || {};
      const r = [leName(id), l.inn || '', act.length]
        .concat(Object.keys(HR_EMP_TYPE).filter(function(k) { return o.types.indexOf(k) !== -1; }).map(function(k) { return act.filter(function(e) { return typ(e) === k; }).length; }))
        .concat([all.filter(function(e) { return hD(e.hired_on) >= from && hD(e.hired_on) <= to; }).length, all.filter(function(e) { return e.status === 'fired' && hD(e.fired_on) >= from && hD(e.fired_on) <= to; }).length]);
      const years = act.map(function(e) { return hXlsYears(e.hired_on, asOf); }).filter(function(n) { return n !== null; });
      r.push(years.length ? years.reduce(function(n, v) { return n + v; }, 0) / years.length : null, years.filter(function(n) { return n === 0; }).length, act.filter(function(e) { return !e.started_on; }).length,
        act.filter(function(e) { return e.contract_until && hD(e.contract_until) < asOf; }).length, act.filter(function(e) { const n = e.contract_until ? hDays(asOf, hD(e.contract_until)) : null; return n !== null && n >= 0 && n <= 30; }).length);
      periodYears.forEach(function(year) {
        const yearly = all.filter(function(e) { return typ(e) === 'staff' && employedInYear(e, year); });
        const vs = [].concat.apply([], yearly.map(function(e) { return vacYearOf(e, year); })), sum = function(f) { return vs.filter(f).reduce(function(n, v) { return n + hVacDays(v); }, 0); };
        const norm = yearly.reduce(function(n, e) { return n + (Number(e.vacation_days) || 28); }, 0), used = sum(hVacDeducts);
        r.push(norm, used, yearly.reduce(function(n, e) { return n + Math.max(0, hVacLeft(e, year)); }, 0), sum(function(v) { return v.kind === HR_VAC_KINDS[1]; }), sum(function(v) { return v.kind && v.kind !== HR_VAC_KINDS[0] && v.kind !== HR_VAC_KINDS[1]; }));
      });
      { const a = [].concat.apply([], st.map(otOf)); r.push(a.filter(function(x) { return x.st === 'late'; }).length, a.filter(function(x) { return x.st === 'soon'; }).length, a.filter(function(x) { return x.st === 'none'; }).length); }
      if (hHasHr()) r.push(act.filter(liable).length, hD(l.mil_check_on) || null);
      { const ps = posOf(id); r.push(ps.reduce(function(n, p) { return n + (Number(p.units) || 0); }, 0), ps.reduce(function(n, p) { return n + Math.max(0, hPosFree(p)); }, 0)); }
      r.push(d.vacancies.filter(function(v) { return Number(v.legal_entity_id || 0) === id && v.status === 'open' && vacancyInPeriod(v); }).length);
      if (hHasHr()) { const ow = id ? hOwnersOf(id) : []; r.push(ow.map(function(o) { return hOwnName(o) + ' ' + hPct(o.share_pct); }).join(', '), ow.length ? hOwnSum(id) : null); }
      return r;
    });
    sheets.push({ name: 'Сводка', title: 'Сводка по юрлицам за ' + hDate(from) + ' – ' + hDate(to), total: !one, freezeCols: 1, cols: cols, rows: rows });
  }
  const rowsBy = function(f) { return [].concat.apply([], leIds.map(f)); };
  const extraFields = hXlsFields();
  const autoFields = [['Стаж от приёма, полных месяцев', 'int'], ['Стаж от приёма, дней', 'int'], ['От фактического выхода, дней', 'int'], ['До дня рождения, дней', 'int']]
    .concat(periodYears.map(function(year) { return ['Осталось запланировать отпусков ' + year + ', дней', 'int']; }))
    .concat(hHasHr() ? [['Плановое окончание испытания', 'date'], ['До окончания испытания, дней', 'int'], ['Личное дело: документов есть', 'int'], ['Личное дело: документов не хватает', 'int'], ['Личное дело: недостающие документы', 'text'], ['ЛНА: не ознакомлен', 'int'], ['ОТ: просрочено', 'int'], ['ОТ: скоро (30 дней)', 'int']] : []);
  if (has('emp')) sheets.push({ name: 'Сотрудники', title: 'Сотрудники', freezeCols: one ? 1 : 2,
    cols: lc.concat([{ h: 'ФИО', w: 32 }, { h: 'Дата рождения', t: 'date' }, { h: 'Возраст, полных лет', t: 'int', total: false }, { h: 'День и месяц рождения', optional: true }, { h: 'Должность', w: 28 }, { h: 'Отдел', w: 24 }, { h: 'Тип занятости' }, { h: 'Ставка', t: 'num', total: false }, { h: 'Принят', t: 'date' }, { h: 'Фактический выход на работу', t: 'date', w: 28 }, { h: 'Уволен', t: 'date' },
      { h: 'Статус' }, { h: 'Объект', w: 22 }, { h: 'Договор до', t: 'date' }, { h: 'Телефон' }, { h: 'Почта', w: 28 }, { h: 'Полных лет работает (от приёма)', t: 'int', total: false }, { h: 'Полных лет от фактического выхода', t: 'int', total: false }, { h: 'До конца договора, дней', t: 'int', total: false, optional: true }]
      .concat(autoFields.map(function(f) { return { h: f[0], t: f[1], total: false, optional: true, w: 28 }; })).concat(extraFields.map(function(f) { return { h: hXlsLabel(f), t: f[2] === 'date' ? 'date' : f[2] === 'num' ? 'num' : 'text', w: 28, total: false, optional: true }; })).concat(has('own') && hHasHr() ? [{ h: 'Учредитель в', w: 40 }] : [])),
    rows: rowsBy(function(id) { return people(id).map(function(e) {
      return lv(id).concat([e.full_name || '', hXlsBirthday(e), hXlsYears(hXlsBirthday(e), asOf), e.birthday ? hD(e.birthday).slice(8, 10) + '.' + hD(e.birthday).slice(5, 7) : '', e.position || '', e.department || '', HR_EMP_TYPE[typ(e)] || '', typ(e) === 'staff' ? Number(e.rate || 1) : null, hD(e.hired_on) || null, hD(e.started_on) || null, hD(e.fired_on) || null,
        HR_EMP_ST[e.status] || HR_EMP_ST.active, e.object_name || '', hD(e.contract_until) || null, e.phone || '', e.email || '', hXlsYears(e.hired_on, endOf(e)), hXlsYears(e.started_on, endOf(e)), e.contract_until ? hDays(asOf, hD(e.contract_until)) : null].concat(hXlsAuto(e, asOf, periodYears, { from: from, to: to })).concat(extraFields.map(function(f) { return hXlsField(e, f); })).concat(has('own') && hHasHr() ? [(d.owners || []).filter(function(o) { return o.owner_kind === 'emp' && Number(o.employee_id) === e.id && overlapsPeriod(o.since_on, o.until_on); }).map(function(o) { return (hLe(o.legal_entity_id) || {}).name + ' ' + hPct(o.share_pct); }).join(', ')] : []));
    }); }) });
  if (has('vacbalance')) {
    const today = hToday();
    sheets.push({ name: 'Отпуск с даты приёма', title: 'Остатки ежегодного отпуска с даты приёма на ' + hDate(today), total: true, freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32, total: 'Итого' }, { h: 'Отдел', w: 24 }, { h: 'Принят', t: 'date' }, { h: 'Дата расчёта', t: 'date' }, { h: 'Норма в год, дн.', t: 'int', total: false }, { h: 'Начислено, дн.', t: 'num' }, { h: 'Использовано по приказам, дн.', t: 'num' }, { h: 'Остаток, дн.', t: 'num' }, { h: 'Примечание', w: 40 }]),
      rows: rowsBy(function(id) { return people(id).filter(function(e) { return typ(e) === 'staff' && (!e.hired_on || hD(e.hired_on) <= today); }).map(function(e) {
        const date = e.status === 'fired' && e.fired_on && hD(e.fired_on) < today ? hD(e.fired_on) : today, b = hVacBalance(e, date);
        return lv(id).concat([e.full_name, e.department || '', hD(e.hired_on) || null, date, Number(e.vacation_days) || 28, b ? b.acc : null, b ? b.used : null, b ? b.left : null, !b ? 'Нет даты приёма — расчёт невозможен' : b.left < 0 ? 'Отпуск взят авансом' : '']);
      }); }) });
  }
  if (has('vac')) {
    sheets.push({ name: 'Остатки отпусков', title: 'Норма и остаток ежегодного отпуска за ' + hDate(from) + ' – ' + hDate(to) + ' (штатные)', total: true, freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32, total: 'Итого' }, { h: 'Год', t: 'int', total: false }, { h: 'Отдел', w: 24 }, { h: 'Норма, дн.', t: 'int' }, { h: 'Запланировано, дн.', t: 'int' }, { h: 'Осталось, дн.', t: 'int' }, { h: 'Остаток за весь период, дн.', t: 'int', total: false }]),
      rows: rowsBy(function(id) { return [].concat.apply([], people(id).filter(function(e) { return typ(e) === 'staff'; }).map(function(e) { const years = periodYears.filter(function(year) { return employedInYear(e, year); }), total = years.reduce(function(n, year) { return n + hVacLeft(e, year); }, 0); return years.map(function(year) { const n = Number(e.vacation_days) || 28, l = hVacLeft(e, year); return lv(id).concat([e.full_name, year, e.department || '', n, n - l, l, total]); }); })); }) });
    sheets.push({ name: 'Отпуска', title: 'Отпуска, начинающиеся с ' + hDate(from) + ' по ' + hDate(to), total: true, freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32, total: 'Итого' }, { h: 'С', t: 'date' }, { h: 'По', t: 'date' }, { h: 'Дней', t: 'int' }, { h: 'Вид', w: 24 }, { h: 'По графику' }, { h: 'Оформление' }]),
      rows: rowsBy(function(id) { return [].concat.apply([], people(id).map(function(e) { return vacOf(e).map(function(v) {
        return lv(id).concat([e.full_name, hD(v.start_date) || null, hD(v.end_date) || null, hVacDays(v), v.kind || HR_VAC_KINDS[0], hVacCls(v) === 'sched' ? 'да' : hVacCls(v) === 'unsched' ? 'нет' : '—', HR_VAC_ST[v.status] || '—']);
      }); })).sort(function(a, b) { return String(a[one ? 1 : 2]).localeCompare(String(b[one ? 1 : 2])); }); }) });
  }
  if (has('ot') && (d.safety.length || o.schema)) sheets.push({ name: 'Охрана труда', title: 'Охрана труда и ПБ — штатные сотрудники', freezeCols: one ? 1 : 2,
    cols: lc.concat([{ h: 'Сотрудник', w: 32 }, { h: 'Инструктаж / обучение', w: 34 }, { h: 'Проведён', t: 'date' }, { h: 'Следующий до', t: 'date' }, { h: 'Состояние' }]),
    rows: rowsBy(function(id) { return [].concat.apply([], staffOf(id).map(function(e) { return otOf(e).map(function(x) { return lv(id).concat([e.full_name, x.k, x.r ? hD(x.r.done_on) || null : null, x.r ? hD(x.r.next_on) || null : null, otSt[x.st]]); }); })); }) });
  if (has('mil') && hHasHr()) sheets.push({ name: 'Воинский учёт', title: 'Воинский учёт: военнообязанные', freezeCols: one ? 1 : 2,
    cols: lc.concat([{ h: 'Сотрудник', w: 32 }, { h: 'Звание', w: 18 }, { h: 'ВУС', w: 16 }, { h: 'Категория годности' }, { h: 'Категория запаса' }, { h: 'Военкомат', w: 28 }, { h: 'Сведения отправлены', t: 'date' }]),
    rows: rowsBy(function(id) { return people(id).filter(liable).map(function(e) { const p = hPriv(e.id); return lv(id).concat([e.full_name, p.mil_rank || '', p.mil_vus || '', p.mil_fitness || '', p.mil_category || '', p.mil_office || '', hD(p.mil_sent_on) || null]); }); }) });
  if (has('pos')) sheets.push({ name: 'Штатное расписание', title: 'Штатное расписание', total: true, freezeCols: one ? 1 : 2,
    cols: lc.concat([{ h: 'Отдел', w: 24, total: 'Итого' }, { h: 'Должность', w: 30 }, { h: 'Ставок', t: 'num' }, { h: 'Занято', t: 'num' }, { h: 'Свободно', t: 'num' }, { h: 'Оклад', t: 'money', total: false }]),
    rows: rowsBy(function(id) { return posOf(id).map(function(p) { const f = hPosFree(p), u = Number(p.units) || 0; return lv(id).concat([p.department || '', p.position || '', u, u - f, Math.max(0, f), Number(p.salary) || null]); }); }) });
  if (has('hire')) sheets.push({ name: 'Подбор', title: 'Подбор: вакансии за период', total: true, freezeCols: one ? 1 : 2,
    cols: lc.concat([{ h: 'Вакансия', w: 32, total: 'Итого' }, { h: 'Отдел', w: 24 }, { h: 'Объект', w: 24 }, { h: 'Открыта', t: 'date' }, { h: 'Закрыть до', t: 'date' }, { h: 'Кандидатов', t: 'int' }, { h: 'На собеседовании', t: 'int' }, { h: 'Оффер', t: 'int' }, { h: 'Статус' }]),
    rows: rowsBy(function(id) { return d.vacancies.filter(function(x) { return Number(x.legal_entity_id || 0) === id && vacancyInPeriod(x); }).map(function(x) {
      const cs = d.cands.filter(function(c) { return c.vacancy_id === x.id && candidateInPeriod(c); }), n = function(s) { return cs.filter(function(c) { return c.stage === s; }).length; };
      return lv(id).concat([x.title || '', x.department || '', x.object_name || '', hD(x.opened_on) || null, hD(x.due_on) || null, cs.length, n('interview'), n('offer'), HR_VACANCY_ST[x.status] || x.status || '']);
    }); }) });
  const raw = function(part, name, fields, records) {
    if (!has(part)) return;
    sheets.push({ name: name, title: name, freezeCols: 1,
      cols: fields.map(function(f) { return { h: f[1], t: f[2] === 'date' ? 'date' : f[2] === 'num' ? 'num' : 'text', w: 28, total: false }; }),
      rows: records.map(function(r) { return fields.map(function(f) { return hXlsValue(r, f); }); }) });
  };
  const inSelectedLe = function(r) { return leIds.indexOf(Number(r.legal_entity_id || 0)) !== -1; };
  const employeeIds = rowsBy(function(id) { return people(id).map(function(e) { return e.id; }); });
  raw('le', 'Реквизиты юрлиц', H_LE.filter(function(f) { return hHasHr() || H_LE_MIL.indexOf(f) === -1; }), d.les.filter(function(l) { return leIds.indexOf(l.id) !== -1; }));
  raw('sout', 'СОУТ', H_SOUT, d.sout.filter(function(r) { return inSelectedLe(r) && overlapsPeriod(r.assessed_on, r.next_on); }));
  raw('lna', 'Локальные акты', H_LNA, d.lna.filter(function(r) { return (!r.legal_entity_id || inSelectedLe(r)) && overlapsPeriod(r.approved_on, r.review_on); }));
  raw('prog', 'Мотивационные программы', H_PROG, d.progs.filter(function(r) { return overlapsPeriod(r.start_on, r.end_on); }));
  raw('event', 'Мероприятия', H_EVENT.concat([['participants', 'Участники', 'text']]), d.events.filter(function(r) { return inPeriod(r.event_date); }));
  const scopedVacancies = d.vacancies.filter(function(r) { return inSelectedLe(r) && (!o.department || r.department === o.department) && (!o.object || r.object_name === o.object); });
  const vacancyIds = scopedVacancies.map(function(r) { return r.id; });
  const periodVacancies = scopedVacancies.filter(vacancyInPeriod);
  raw('hire', 'Вакансии подробно', H_VACANCY.concat([['closed_on', 'Закрыта', 'date'], ['position_id', 'Позиция штатного расписания', 'text']]), periodVacancies);
  raw('hire', 'Кандидаты', H_CAND.concat([['employee_id', 'Оформлен как сотрудник', 'text'], ['comp_scores', 'Оценки по компетенциям', 'text']]), d.cands.filter(function(r) { return vacancyIds.indexOf(Number(r.vacancy_id)) !== -1 && candidateInPeriod(r); }));
  raw('vac', 'Отпуска подробно', H_VAC.concat([['days', 'Дней', 'num']]), d.vacs.filter(function(r) { return employeeIds.indexOf(Number(r.employee_id)) !== -1 && inPeriod(r.start_date); }).map(function(r) { return Object.assign({}, r, { days: hVacDays(r) }); }));
  raw('ot', 'Обучение подробно', H_SAFETY, d.safety.filter(function(r) { return (!r.employee_id || employeeIds.indexOf(Number(r.employee_id)) !== -1) && safetyInPeriod(r); }));
  raw('pos', 'Штат подробно', H_POS, d.pos.filter(inSelectedLe));
  if (hHasHr()) raw('own', 'Доли подробно', H_OWN, (d.owners || []).filter(function(r) { return inSelectedLe(r) && overlapsPeriod(r.since_on, r.until_on); }));
  if (hHasHr() && has('docs')) {
    sheets.push({ name: 'Личное дело', title: 'Личное дело: отметки и загруженные документы', freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32 }, { h: 'Документ', w: 38 }, { h: 'Есть в личном деле' }, { h: 'Отмечен вручную' }, { h: 'Загружено файлов', t: 'int', total: false }]),
      rows: rowsBy(function(id) { return [].concat.apply([], people(id).map(function(e) {
        return hXlsDocs(e).map(function(d) { return lv(id).concat([e.full_name, d.doc, d.present ? 'да' : 'нет', d.manual ? 'да' : 'нет', d.files]); });
      })); }) });
  }
  if (hHasHr() && has('acks')) {
    sheets.push({ name: 'Ознакомления с ЛНА', title: 'Ознакомления с локальными актами', freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32 }, { h: 'Документ', w: 38 }, { h: 'Требуется ознакомление' }, { h: 'Ознакомлен' }, { h: 'Дата ознакомления', t: 'date' }]),
      rows: rowsBy(function(id) { return [].concat.apply([], staffOf(id).map(function(e) { return d.lna.filter(function(l) { return (!l.legal_entity_id || Number(l.legal_entity_id) === id) && overlapsPeriod(l.approved_on, l.review_on); }).map(function(l) {
        const date = (l.acks || {})[e.id]; return inPeriod(date) || !date ? lv(id).concat([e.full_name, l.title, l.need_ack ? 'да' : 'нет', date ? 'да' : 'нет', hD(date) || null]) : null;
      }).filter(Boolean); })); }) });
  }
  if (hHasHr() && has('acts')) {
    sheets.push({ name: 'Акты самозанятых', title: 'Акты самозанятых за ' + hDate(from) + ' – ' + hDate(to), freezeCols: one ? 1 : 2,
      cols: lc.concat([{ h: 'Сотрудник', w: 32 }, { h: 'Месяц' }, { h: 'Акт подписан' }, { h: 'Дата отметки', t: 'date' }, { h: 'Загружено файлов', t: 'int', total: false }]),
      rows: rowsBy(function(id) { return [].concat.apply([], people(id).filter(function(e) { return typ(e) === 'self'; }).map(function(e) {
        const months = [], start = new Date(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, 1), end = new Date(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, 1);
        for (let m = new Date(start); m <= end; m.setMonth(m.getMonth() + 1)) months.push(m.getFullYear() + '-' + ('0' + (m.getMonth() + 1)).slice(-2));
        return months.map(function(month) { const date = (e.acts || {})[month]; return lv(id).concat([e.full_name, month, date ? 'да' : 'нет', hD(date) || null, hFilesOf('act', e.id, month).length]); });
      })); }) });
  }
  if (has('own') && hHasHr() && leIds.some(Boolean)) sheets.push.apply(sheets, hOwnSheets(leIds, o.schema, { from: from, to: to }));
  return {
    title: one ? 'HR — ' + leName(leIds[0]) : 'HR по юрлицам',
    filters: [['Дата расчёта', asOf], ['Статус сотрудников', ({ current: 'Работающие + уволенные за период', active: 'Только работающие', fired: 'Уволенные за период', all: 'Все, работавшие в периоде' })[o.status || 'current']], ['Отдел', o.department || 'Все'], ['Объект', o.object || 'Все'], ['Период', hDate(from) + ' – ' + hDate(to)], ['Юрлица', leIds.map(leName).join(', ')], ['Кого учитывать', o.types.map(function(k) { return HR_EMP_TYPE[k]; }).join(', ')]],
    notes: [['Автоматические показатели', 'Стаж, возраст и сроки рассчитаны на дату расчёта; испытание — от фактического выхода или даты начала в карточке кандидата и указанного числа месяцев. Отрицательное число дней означает истёкший срок. Для 29 февраля ближайший день рождения в невисокосный год — 1 марта.'], ['Дата рождения', 'Если год рождения неизвестен (в системе записан 1900), полная дата и возраст пустые. День и месяц доступны отдельным столбцом.'], ['Личное дело', 'Документы и личные поля показывают текущее состояние карточек сотрудников, работавших в выбранном периоде.'], ['Акты самозанятых', 'Показаны месяцы выбранного периода; отсутствие отметки само по себе не означает долг по акту.'], ['Стаж и возраст', 'Полные годовщины на дату расчёта; стаж уволенных — до даты увольнения, если она раньше. Пустая или будущая дата — пустая ячейка. От приёма и от фактического выхода считаются отдельно.'], ['Статистика', 'Сотрудники включены, если работали в выбранном периоде; приём, увольнения, мероприятия и отпуска фильтруются по датам периода. Текущие реквизиты карточек не являются историческим срезом.'], ['Юрлицо', 'Человек, оформленный в нескольких юрлицах (совместительство, директор), учитывается в каждом'],
      ['Остаток с даты приёма', 'Лист «Отпуск с даты приёма»: начисление по рабочим годам от даты приёма до сегодняшнего дня, для уволенных — до даты увольнения. За неполный год — пропорционально месяцам, хвост от 15 дней округляется до месяца. Списываются только ежегодные отпуска «По приказу» и «По приказу факт», начавшиеся к дате расчёта; праздники исключены. Период выгрузки отбирает сотрудников, но не ограничивает историю расчёта. Отрицательный остаток — отпуск авансом; без даты приёма расчёт не выполняется.'],
      ['Отпуска', 'Остатки и планирование показаны отдельно по каждому календарному году выбранного периода. Сотрудник включён только за годы работы; остаток за год = норма минус ежегодный отпуск за вычетом федеральных нерабочих праздничных дней. Перенос с прошлых лет не учитывается.'],
      ['Охрана труда', 'Только штатные работающие; по каждому виду — самая срочная запись; «скоро» — срок в ближайшие 30 дней'],
      ['Область фильтров', 'Все события и записи с датами действия отфильтрованы по выбранному периоду. Реквизиты, штатное расписание и другие поля без истории отражают текущее состояние на дату выгрузки.'],
      ['Штатное расписание', 'Занято — работающие штатные с той же должностью в этом юрлице, по ставкам'],
      ['Учредители', 'Доли — действующие на сегодня; вышедшие — на листе «Учредители» с датой выхода; «Сумма долей» должна быть 100 %']],
    sheets: sheets.length ? sheets : [{ name: 'Пусто', cols: [{ h: 'Нет данных' }], rows: [] }]
  };
}
function hOnClick(e) {
  if (hDirectorDashboard()) return;
  const c = function(s) { return e.target.closest ? e.target.closest(s) : null; };
  if (c('a[href^="tel:"], a[href^="mailto:"], a[target], a[data-hrfile], a.hr-cb')) return;
  if (c('[data-att-jump]')) { e.preventDefault(); const target = hRoot().querySelector('#hr-attention'); if (target) target.scrollIntoView(); return; }
  const vacView = c('[data-vac-view]');
  if (vacView && hHrRead()) { hr.vacView = vacView.getAttribute('data-vac-view'); hRenderVac(); return; }
  const tab = c('[data-tab]');
  if (tab) { hr.tab = tab.getAttribute('data-tab'); hr.only = null; hRender(); try { window.scrollTo(0, 0); } catch (err) { /* песочница */ } return; }
  const act = c('[data-act]'), a = act && act.getAttribute('data-act');
  if (hAccountReadOnly() && a && !['unonly','sv','year','hv','ov','ohist','sickxlsx','hrxlsx','hrxlsxle'].includes(a)) return;
  if (a === 'newemp') return hOpenNewEmp();
  if (a === 'hrxlsx') { try { hrExportXlsx(); } catch (err) { console.error(err); } return; }
  if (a === 'hrxlsxle') return hOpenExport();
  if (a === 'unonly') { hr.only = null; hRenderStaff(); return; }
  if (a === 'sv') { hr.staffView = act.getAttribute('data-v'); hRenderStaff(); return; }
  if (a === 'newdep') return hEditDept(null, hDepTop(), function(x) { if (x) hOpenDept(x.id); });
  if (a === 'newle') return hOpenLe(null);
  if (a === 'year') { hr.year += Number(act.getAttribute('data-d')); (hr.tab === 'hire' ? hRenderHire : hr.tab === 'sick' ? hRender : hRenderVac)(); return; }
  if (a === 'newsick') return hOpenSick(null, {});
  if (a === 'sickxlsx') return hSickXlsx();
  if (a === 'newvac') return hOpenVac(null, {});
  if (a === 'vac1c') return hVacImport1c();
  if (a === 'newpb') return hOpenSafety(null, { kind: HR_PB_COMMON[0][0] });
  if (a === 'newsout') return hOpenSout(null);
  if (a === 'newlna') return hOpenLna(null);
  if (a === 'newprog') return hOpenProg(null);
  if (a === 'newev') return hOpenEvent(null);
  if (a === 'hv') { hr.hireView = act.getAttribute('data-v'); hRenderHire(); return; }
  if (a === 'newcand') return hOpenCand(null, hr.hireVac ? { vacancy_id: Number(hr.hireVac) } : {});
  if (a === 'newvacancy') return hOpenVacancy(null);
  if (a === 'newpos') return hOpenPos(null);
  if (a === 'newown') return hOpenOwn(null, { owner_kind: 'emp', legal_entity_id: act.getAttribute('data-le') ? Number(act.getAttribute('data-le')) : null });
  if (a === 'ov') { hr.ownView = act.getAttribute('data-v'); hRenderOwn(); return; }
  if (a === 'pos2vac') { const p = hr.d.pos.find(function(x) { return x.id === Number(act.getAttribute('data-id')); }); return hOpenVacancy(null, { title: p.position, legal_entity_id: p.legal_entity_id, department: p.department, position_id: p.id, salary: p.salary ? String(p.salary) : '' }); }
  const go = c('[data-go]');
  if (go) return hGo(JSON.parse(go.getAttribute('data-go')));
  const le = c('[data-le]');
  if (le) return hOpenLe(hLe(le.getAttribute('data-le')));
  const vdc = c('[data-vdays]');
  if (vdc) return hEditVacDays(hEmp(vdc.getAttribute('data-vdays')));
  const sb = c('[data-sick]');
  if (sb) { e.stopPropagation(); return hOpenSick(hr.d.sick.find(function(v) { return v.id === Number(sb.getAttribute('data-sick')); })); }
  const vb = c('[data-vac]');
  if (vb) { e.stopPropagation(); return hOpenVac(hr.d.vacs.find(function(v) { return v.id === Number(vb.getAttribute('data-vac')); })); }
  const tr = c('[data-track]');
  if (tr && hCan()) {   // клик по пустому месту шкалы — новый отпуск с этой даты
    const r = tr.getBoundingClientRect(), y = hr.year, diy = hDays(y + '-01-01', (y + 1) + '-01-01');
    const s = new Date(y, 0, 1 + Math.floor((e.clientX - r.left) / r.width * diy));
    if (hr.tab === 'sick') return hOpenSick(null, { employee_id: Number(tr.getAttribute('data-track')), start_date: hIso(s), end_date: hIso(s) });
    const en = new Date(s); en.setDate(en.getDate() + 13);
    return hOpenVac(null, { employee_id: Number(tr.getAttribute('data-track')), start_date: hIso(s), end_date: hIso(en) });
  }
  const cell = c('[data-cell]');
  if (cell) { const p = cell.getAttribute('data-cell').split('|'); return hOpenSafetyCell(Number(p[0]), p[1]); }
  const empA = c('a[data-emp]');   // ссылка на человека внутри строки записи (штатное расписание) — открыть человека, а не строку
  if (empA) return hOpenEmp(Number(empA.getAttribute('data-emp')));
  const rec = c('[data-rec]');
  if (rec) {
    const p = rec.getAttribute('data-rec').split(':'), id = Number(p[1]);
    const find = function(l) { return l.find(function(x) { return x.id === id; }); };
    if (p[0] === 'safety') return hOpenSafety(find(hr.d.safety));
    if (p[0] === 'sout') return hOpenSout(find(hr.d.sout));
    if (p[0] === 'lna') return hOpenLna(find(hr.d.lna));
    if (p[0] === 'prog') return hOpenProg(find(hr.d.progs));
    if (p[0] === 'ev') return hOpenEvent(find(hr.d.events));
    if (p[0] === 'cand') return hOpenCand(find(hr.d.cands));
    if (p[0] === 'vacancy') return hOpenVacancy(find(hr.d.vacancies));
    if (p[0] === 'pos') return hOpenPos(find(hr.d.pos));
    if (p[0] === 'own') return hCan() ? hOpenOwn(find(hr.d.owners)) : undefined;
  }
  const dep = c('[data-dep]');
  if (dep) return hOpenDept(Number(dep.getAttribute('data-dep')));
  const emp = c('[data-emp]');
  if (emp && !c('select')) hOpenEmp(Number(emp.getAttribute('data-emp')));
}

// ---------- главный экран дашборда HR: плитки разделов + лента «Требует внимания» ----------
// A full read-only workspace: the same visual components as HR, with only
// director-allowed collection/field projections and no editable record dialogs.
function hDirectorViews() {
  const d = hr.d, today = hToday(), date = v => hDate(v) || '—';
  const employeeDataReady = (hr.directorAvailability || {}).crm_employees === 'ok';
  const employee = id => (hEmp(id) || {}).full_name || '—';
  const le = id => (hLe(id) || {}).name || '—';
  const status = (dict, v) => dict[v] || v || '—';
  const due = v => !v ? '—' : hD(v) < today ? 'Просрочено' : hDays(today, v) <= 30 ? 'Скоро' : 'Актуально';
  const tab = (title, collection, values, headers, row) => ({title, collection, values, headers, row});
  return {
    staff: [tab('Сотрудники', 'crm_employees', d.emps, ['ФИО','Должность','Отдел','Юрлица','Объект','График','Статус'], e => [e.full_name || [e.last_name,e.first_name,e.middle_name].filter(Boolean).join(' '),e.position,e.department,hLes(e).map(le).join(', '),e.object_name,e.work_schedule,status(HR_EMP_ST,e.status)])],
    org: [tab('Подразделения', 'crm_departments', d.depts, ['Отдел','В составе','Руководитель','Сотрудников'], x => [x.name,x.parent_name,employee(x.head_employee_id),employeeDataReady ? d.emps.filter(e => e.department === x.name && e.status !== 'fired').length : '—'])],
    entities: [tab('Юрлица', 'crm_legal_entities', d.les, ['Юрлицо','Руководитель','Проверка ЕГРЮЛ','Сотрудников'], x => [x.name,x.director,date(x.egrul_checked_on),employeeDataReady ? hActive().filter(e => hInLe(e,x.id)).length : '—'])],
    vac: [tab('Отпуска', 'crm_vacations', d.vacs, ['Сотрудник','Вид','Начало','Окончание','Дней','Статус','График'], x => [employee(x.employee_id),status(HR_VAC_KINDS,x.kind),date(x.start_date),date(x.end_date),x.days,status(HR_VAC_ST,x.status),x.in_schedule == null ? '—' : x.in_schedule === true || x.in_schedule === 'yes' ? 'По графику' : 'Вне графика'])],
    safety: [tab('Охрана труда и пожарная безопасность', 'crm_safety', d.safety, ['Сотрудник','Раздел','Вид','Проведено','Следующая дата','Срок'], x => [employee(x.employee_id),x.area,x.kind,date(x.done_on),date(x.next_on),due(x.next_on)]),
      tab('СОУТ по рабочим местам','crm_sout',d.sout,['Рабочее место','Юрлицо','Проведено','Следующая дата','Срок'],x => [x.workplace,le(x.legal_entity_id),date(x.assessed_on),date(x.next_on),due(x.next_on)])],
    hire: [tab('Вакансии', 'crm_vacancies', d.vacancies, ['Вакансия','Юрлицо','Отдел','Объект','Открыта','Закрыть до','Закрыта','Статус'], x => [x.title,le(x.legal_entity_id),x.department,x.object_name,date(x.opened_on),date(x.due_on),date(x.closed_on),status(HR_VACANCY_ST,x.status)])],
    events: [tab('Мероприятия', 'crm_hr_events', d.events, ['Название','Вид','Дата','Место'], x => [x.title,status(HR_EVENT_KINDS,x.kind),date(x.event_date),x.place])]
  };
}
function hDirectorTable(view, query, activeOnly) {
  const availability = (hr.directorAvailability || {})[view.collection];
  const header = '<div class="hr-card-t">' + hEsc(view.title) + '</div>';
  if (availability !== 'ok') return '<section class="hr-card">' + header + '<div class="hr-hint">' + (availability === 'restricted' ? 'Недоступно для текущей роли.' : 'Не удалось загрузить данные. Обновите страницу.') + '</div></section>';
  const rows = view.values.filter(x => !activeOnly || view.collection !== 'crm_employees' || x.status !== 'fired').map(view.row).filter(row => !query || row.some(value => String(value ?? '').toLocaleLowerCase('ru').includes(query)));
  return '<section class="hr-card" tabindex="0" role="region" aria-label="' + hEsc(view.title) + '" style="overflow-x:auto;">' + header + '<div class="hr-hint">Записей: ' + rows.length + '</div>' + (rows.length ? '<table><thead><tr>' + view.headers.map(x => '<th>' + hEsc(x) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map(value => '<td>' + hEsc(value == null || value === '' ? '—' : String(value)) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' : '<div class="hr-hint">' + (query ? 'По запросу ничего не найдено.' : 'Записей нет.') + '</div>') + '</section>';
}
function hRenderDirectorOverview() {
  const d = hr.d, today = hToday(), staff = hActive(), views = hDirectorViews();
  const tabs = [['home','Обзор'],['staff','Сотрудники'],['org','Структура'],['entities','Юрлица'],['vac','Отпуска'],['safety','Охрана труда и СОУТ'],['hire','Вакансии'],['events','Мероприятия']];
  const section = tabs.some(x => x[0] === hr.dirTab) ? hr.dirTab : 'home';
  const state = hr.directorAvailability || {};
  const isReady = c => state[c] === 'ok';
  const count = (c,n) => isReady(c) ? n : '—';
  const sub = (c, text) => isReady(c) ? text : state[c] === 'restricted' ? 'Недоступно для текущей роли' : 'Не удалось загрузить';
  const line = (title, detail) => '<div><span>' + hEsc(title) + '</span><span class="hr-hint">' + hEsc(detail) + '</span></div>';
  const group = (title,c,rows) => '<section class="hr-card"><h3 class="hr-card-t">' + hEsc(title) + '</h3><div class="hr-lines">' + (!isReady(c) ? '<div class="hr-hint">' + sub(c,'') + '</div>' : rows.length ? rows.join('') : '<div class="hr-hint">Записей нет</div>') + '</div></section>';
  const vacations = d.vacs.filter(v => v.status !== 'cancelled' && hD(v.end_date) >= today && hDays(today,v.start_date) <= 30 && hEmp(v.employee_id));
  const overdue = d.safety.filter(r => r.next_on && hDue(r.next_on) === 'late' && hSafetyLast(r.employee_id,r.kind)?.id === r.id);
  const open = d.vacancies.filter(v => v.status === 'open');
  const nextEvents = d.events.filter(r => hD(r.event_date) >= today);
  const tiles = [['staff','crm_employees',staff.length,'действующие сотрудники'],['org','crm_departments',d.depts.length,'подразделения'],['entities','crm_legal_entities',d.les.length,'юрлица'],['vac','crm_vacations',vacations.length,'отпуска на 30 дней'],['safety','crm_safety',overdue.length,'просрочено'],['hire','crm_vacancies',open.length,'открытые вакансии'],['events','crm_hr_events',nextEvents.length,'ближайшие мероприятия']];
  const button = (key, title, css, body) => '<button type="button" class="' + css + '" data-dir-tab="' + key + '"' + (section === key ? ' aria-current="page"' : '') + '>' + (body || hEsc(title)) + '</button>';
  hRoot().innerHTML = '<div class="hr-head"><h2 class="hr-title">Кадры</h2><button type="button" class="hr-btn" data-hr-pdf>Скачать PDF</button><button type="button" class="hr-btn" data-dir-refresh>Обновить</button><span class="hr-hint">Просмотр · без изменения записей</span></div>'
    + '<nav class="hr-tabs" aria-label="Разделы кадров">' + tabs.map(x => button(x[0],x[1],'hr-tab' + (section === x[0] ? ' on' : ''))).join('') + '</nav>'
    + (section === 'home' ? '<div data-dir-content><div class="hr-tiles">' + tiles.map(x => button(x[0],'','hr-tile hr-sect','<span class="hr-tile-l">' + hEsc(tabs.find(t => t[0] === x[0])[1]) + '</span><span class="hr-tile-v">' + count(x[1],x[2]) + '</span><span class="hr-tile-n">' + hEsc(sub(x[1],x[3])) + '</span><span class="hr-tile-go">Открыть →</span>')).join('') + '</div><div class="hr-cols"><div>'
      + group('Отпуска на ближайший месяц','crm_vacations',vacations.map(v => line(hEmp(v.employee_id).full_name,hDate(v.start_date) + ' – ' + hDate(v.end_date))))
      + group('Охрана труда: просрочено','crm_safety',overdue.map(r => line(hEmp(r.employee_id)?.full_name || r.area || r.kind,hDate(r.next_on)))) + '</div><div>'
      + group('Открытые вакансии','crm_vacancies',open.map(v => line(v.title,hDate(v.due_on))))
      + group('Ближайшие мероприятия','crm_hr_events',nextEvents.map(r => line(r.title,hDate(r.event_date)))) + '</div></div></div>'
      : '<div class="hr-bar"><input type="text" data-dir-search aria-label="Поиск по разделу" placeholder="Поиск по разделу" value="' + hEsc(hr.dirQuery || '') + '">' + (section === 'staff' ? '<label class="hr-hint"><input type="checkbox" data-dir-inactive' + (hr.dirInactive ? ' checked' : '') + '> Показывать уволенных</label>' : '') + '</div><div data-dir-content></div>');
  const content = hRoot().querySelector('[data-dir-content]');
  if (section !== 'home') {
    const renderRows = () => { content.innerHTML = views[section].map(view => hDirectorTable(view,String(hr.dirQuery || '').trim().toLocaleLowerCase('ru'),!hr.dirInactive)).join(''); };
    renderRows();
    hRoot().querySelector('[data-dir-search]').addEventListener('input',e => { hr.dirQuery = e.target.value; renderRows(); });
    hRoot().querySelector('[data-dir-inactive]')?.addEventListener('change',e => { hr.dirInactive = e.target.checked; renderRows(); });
  }
  hRoot().querySelector('[data-dir-refresh]').addEventListener('click',async e => { e.target.disabled = true; try { await hReload(); } catch (_) { e.target.disabled = false; hToast('Не удалось обновить данные'); } });
  hRoot().querySelectorAll('[data-dir-tab]').forEach(node => node.addEventListener('click',() => { hr.dirTab = node.dataset.dirTab; hr.dirQuery = ''; hRenderDirectorOverview(); }));
  hWirePdf(content,['На дату: ' + hDate(today),tabs.find(x => x[0] === section)[1]],'.hr-card, .hr-tile');
}
function hRenderHome() {
  const d = hr.d, act = hActive(), t = hToday(), al = hAlerts();
  const byType = function(k) { return act.filter(function(e) { return (e.employment_type || 'staff') === k; }).length; };
  const onVac = act.filter(hVacNow), soon = d.vacs.filter(function(v) { const n = hDays(t, v.start_date); return n > 0 && n <= 30 && hEmp(v.employee_id); });
  const liable = (d.priv || []).filter(function(p) { const e = hEmp(p.employee_id); return p.mil_status === 'liable' && e && e.status !== 'fired'; }).length;
  const nextEv = d.events.filter(function(x) { return hD(x.event_date) >= t; }).sort(function(a, b) { return hD(a.event_date).localeCompare(hD(b.event_date)); })[0];
  const lateSafety = hStaff().reduce(function(n, e) { return n + HR_SAFETY.filter(function(k) { const r = hSafetyLast(e.id, k[0]); return r && r.next_on && hDue(r.next_on) === 'late'; }).length; }, 0);
  const noAck = d.lna.reduce(function(n, l) { return n + hLnaMissing(l).length; }, 0);
  // плитка = раздел: название, главная цифра, пояснение, сколько там пунктов «требует внимания»
  const tile = function(sec, v, n) {
    const a = al.filter(function(x) { return x.sec === sec && x.lvl < 2; }), red = a.some(function(x) { return x.lvl === 0; });
    return '<button type="button" class="hr-tile hr-sect" data-tab="' + sec + '"><span class="hr-tile-l">' + HR_SECTIONS[sec] + (a.length ? ' <span class="hr-chip ' + (red ? 'red' : 'orange') + '">' + a.length + '</span>' : '') + '</span>'
      + '<span class="hr-tile-v">' + v + '</span><span class="hr-tile-n">' + n + '</span><span class="hr-tile-go">Открыть →</span></button>';
  };
  const lvlC = ['#c23b3b', '#8a5a00', '#1c2d58'];
  const leRows = d.les.map(function(l) { return [l.id, l.name]; }).concat([['', 'Юрлицо не указано']]).map(function(x) {
    const l = act.filter(function(e) { return x[0] === '' ? !hLes(e).length : hInLe(e, x[0]); });
    if (!l.length) return '';
    const n = function(k) { return l.filter(function(e) { return (e.employment_type || 'staff') === k; }).length; };
    return '<tr data-go="' + hEsc(JSON.stringify({ tab: 'staff', le: x[0] === '' ? '-' : String(x[0]), type: '' })) + '" style="cursor:pointer;"><td>' + hEsc(x[1]) + '</td><td class="n">' + n('staff') + '</td><td class="n">' + n('external') + '</td><td class="n">' + n('self') + '</td><td class="n"><b>' + l.length + '</b></td></tr>';
  }).join('');
  hBody().innerHTML = '<a class="hr-att-jump" href="#hr-attention" data-att-jump>К требованиям внимания (' + al.length + ') ↓</a><div class="hr-home-groups"><section><h2>Команда</h2><div class="hr-tiles hr-dashboard-tiles">'
    + tile('staff', act.length, 'штат ' + byType('staff') + ' · внештатные ' + byType('external') + ' · самозанятые ' + byType('self'))
    + tile('hire', d.vacancies.filter(function(v) { return v.status === 'open'; }).length + ' <small style="font-size:13px;font-weight:400;">вакансий</small>',
        'кандидатов в работе ' + d.cands.filter(function(c) { return ['new', 'interview', 'offer'].indexOf(c.stage) !== -1; }).length
        + ' · собеседований на неделе ' + d.cands.filter(function(c) { return c.stage === 'interview' && c.interview_on && hDays(t, c.interview_on) >= 0 && hDays(t, c.interview_on) <= 7; }).length
        + ' · свободно ставок ' + d.pos.reduce(function(n, p) { return n + Math.max(0, hPosFree(p)); }, 0))
    + '</div></section><section><h2>Отсутствия</h2><div class="hr-tiles hr-dashboard-tiles">'
    + tile('vac', onVac.length + ' <small style="font-size:13px;font-weight:400;">в отпуске</small>', soon.length ? 'в ближайший месяц уходят ' + soon.length : 'в ближайший месяц никто не уходит')
    + tile('sick', (d.sick || []).filter(function(v) { return hD(v.start_date) <= t && hD(v.end_date) >= t; }).length, 'на больничном')
    + '</div></section><section><h2>Безопасность и учёт</h2><div class="hr-tiles hr-dashboard-tiles">'
    + tile('safety', lateSafety ? '<span style="color:#c23b3b;">' + lateSafety + '</span> <small style="font-size:13px;font-weight:400;">просрочено</small>' : '✓', 'обучение, инструктажи, пожарная безопасность, СОУТ · ' + d.sout.length + ' раб. мест')
    + tile('mil', liable + ' <small style="font-size:13px;font-weight:400;">на учёте</small>', 'организации: сверки и планы; военнообязанные')
    + '</div></section><section><h2>Документы и юрлица</h2><div class="hr-tiles hr-dashboard-tiles">'
    + tile('docs', d.lna.length + ' <small style="font-size:13px;font-weight:400;">ЛНА</small>', (noAck ? 'не ознакомлены: ' + noAck + ' · ' : '') + (nextEv ? 'ближайшее мероприятие ' + hDate(nextEv.event_date).slice(0, 5) : 'мероприятий не запланировано'))
    + (function() {
        const withOwn = d.les.filter(function(l) { return hOwnersOf(l.id).length; }).length, owners = {};
        (d.owners || []).filter(hOwnNow).forEach(function(o) { owners[hOwnKey(o)] = 1; });
        return tile('own', withOwn + ' <small style="font-size:13px;font-weight:400;">из ' + d.les.length + ' юрлиц</small>', 'учредители указаны · учредителей ' + Object.keys(owners).length);
      })()
    + '</div></section></div><div class="hr-cols"><div>'
    + '<div class="hr-card" id="hr-attention"><div class="hr-card-t">Требует внимания <small>' + al.length + '</small></div>'
    + (al.length ? al.map(function(x) {
        return '<div class="hr-al" data-go="' + hEsc(JSON.stringify(x.go)) + '"><span class="hr-dot" style="background:' + lvlC[x.lvl] + ';"></span><div class="hr-al-t">' + hEsc(x.text) + (x.sub ? '<div class="hr-al-s">' + hEsc(x.sub) + '</div>' : '') + '</div></div>';
      }).join('') : '<div class="hr-hint">Всё в порядке</div>') + '</div></div><div>'
    + '<div class="hr-card"><div class="hr-card-t">По юрлицам</div><table><thead><tr><th></th><th class="n">Штат</th><th class="n">Внешт.</th><th class="n">Самоз.</th><th class="n">Всего</th></tr></thead><tbody>' + leRows + '</tbody></table>'
    + (d.les.length ? '' : '<div class="hr-hint">Юрлица пока не заведены: «Воинский учёт» → «+ Юрлицо».</div>') + '</div>'
    + '<div class="hr-card"><div class="hr-card-t">Отпуска в ближайший месяц</div>' + (soon.length || onVac.length ? '<div class="hr-lines">'
      + onVac.map(function(e) { const v = hVacNow(e); return '<div data-go="' + hEsc(JSON.stringify({ vac: v.id })) + '" style="cursor:pointer;"><span>' + hEsc(e.full_name) + '</span><span class="hr-chip green">в отпуске до ' + hDate(v.end_date).slice(0, 5) + '</span></div>'; }).join('')
      + soon.map(function(v) { return '<div data-go="' + hEsc(JSON.stringify({ vac: v.id })) + '" style="cursor:pointer;"><span>' + hEsc(hEmp(v.employee_id).full_name) + '</span><span class="hr-hint">' + hDate(v.start_date).slice(0, 5) + '–' + hDate(v.end_date).slice(0, 5) + '</span></div>'; }).join('')
      + '</div>' : '<div class="hr-hint">Никто не уходит</div>') + '</div>'
    + hActsCard()
    + '</div></div>';
}
// самозанятые: отметка ежемесячного акта (за прошлый и текущий месяц)
function hActsCard() {
  const self = hActive().filter(function(e) { return e.employment_type === 'self'; });
  if (!self.length) return '';
  const pm = hPrevMonth(), cm = hToday().slice(0, 7);
  return '<div class="hr-card"><div class="hr-card-t">Акты самозанятых</div><table><thead><tr><th></th><th class="n">' + hMonthName(pm) + '</th><th class="n">' + hMonthName(cm) + '</th></tr></thead><tbody>'
    + self.map(function(e) {
        const a = e.acts || {}, c = function(m) {
          const fs = hFilesOf('act', e.id, m);
          return '<td class="n" style="white-space:nowrap;"><label style="cursor:pointer;"><input type="checkbox" data-act-m="' + e.id + '|' + m + '"' + (a[m] ? ' checked' : '') + (!hCan() ? ' disabled' : '') + '>' + (a[m] && hDate(a[m]) ? ' <span class="hr-hint">' + hDate(a[m]).slice(0, 5) + '</span>' : '') + '</label>'
            + fs.map(function(f) { return ' ' + hFileA(f.file || {}, '📄', (f.file || {}).title); }).join('')
            + (hCanHrAttach() ? ' <label class="hr-btn sm" style="cursor:pointer;padding:0 6px;" title="Загрузить подписанный акт">📎<input type="file" data-act-up="' + e.id + '|' + m + '" style="display:none;"></label>' : '') + '</td>';
        };
        return '<tr><td><a data-emp="' + e.id + '" style="cursor:pointer;">' + hEsc(e.full_name) + '</a>' + (e.object_name ? '<div class="hr-hint">' + hEsc(e.object_name) + '</div>' : '') + '</td>' + c(pm) + c(cm) + '</tr>';
      }).join('') + '</tbody></table></div>';
}
async function hSaveAct(empId, month, on) {
  const e = hEmp(empId), acts = Object.assign({}, e.acts || {});
  if (on) acts[month] = hToday(); else delete acts[month];
  try { await ctx.api.resource('crm_employees').update({ filterByTk: empId, values: { acts: acts } }); await hReload(); } catch (err) { hToast('Не удалось сохранить'); }
}

// ---------- воинский учёт: организации (сверка, план) и военнообязанные ----------
// ---------- юрлица и учредители: по компаниям и по людям ----------
function hRenderOwn() {
  const d = hr.d, t = hToday(), byLe = hr.ownView !== 'person';
  const plus = '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>';
  const bar = function(p) { return '<div class="hr-own-bar"><i style="width:' + Math.max(0, Math.min(100, Number(p) || 0)) + '%;"></i></div>'; };
  const head = '<div class="hr-actions" style="margin:0 0 12px;">'
    + [['le', 'По компаниям'], ['person', 'По учредителям']].map(function(x) { return '<button class="hr-btn' + ((x[0] === 'le') === byLe ? ' pri' : '') + '" data-act="ov" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('')
    + '<label style="margin-left:8px;font-size:13.5px;cursor:pointer;"><input type="checkbox" data-act="ohist"' + (hr.ownHist ? ' checked' : '') + '> Показывать вышедших</label>'
    + (hCan() ? '<button class="hr-new" data-act="newown" style="margin-left:auto;">' + plus + 'Учредитель</button>' : '') + '</div>'
    + '<div class="hr-hint" style="margin:-4px 0 12px;">Доли — по ЕГРЮЛ и уставу. Вышедшего учредителя не удаляйте: укажите дату выхода — он останется в истории компании.</div>';
  if (!d.les.length) { hBody().innerHTML = head + '<div class="hr-hint">Юрлица не заведены: «Воинский учёт» → «+ Юрлицо».</div>'; return; }
  if (byLe) {
    hBody().innerHTML = head + '<div class="hr-own-grid">' + d.les.map(function(l) {
      const cur = hOwnersOf(l.id), past = hr.ownHist ? hOwnersOf(l.id, true).filter(function(o) { return !hOwnNow(o); }) : [], sum = hOwnSum(l.id);
      const dir = String(l.director || '').trim(), eg = l.egrul_checked_on, egOld = !eg || hDays(eg, t) > 365;
      const row = function(o, gone) {
        const name = hOwnName(o), emp = o.owner_kind === 'emp' && hEmp(o.employee_id);
        return '<div class="hr-own-r' + (gone ? ' gone' : '') + '" data-rec="own:' + o.id + '"><div class="hr-own-n">'
          + (emp ? '<a data-emp="' + emp.id + '" class="hr-link">' + hEsc(name) + '</a>' : hEsc(name))
          + ' <span class="hr-chip">' + (o.owner_kind === 'le' ? 'юрлицо' : o.owner_kind === 'ext' ? 'не из CRM' : hOwnRole(o)) + '</span>'
          + (hIsDirector(l, o) ? '<span class="hr-chip blue">он же руководитель</span>' : '')
          + (gone ? '<span class="hr-hint"> вышел ' + hDate(o.until_on) + '</span>' : o.since_on ? '<span class="hr-hint"> с ' + hDate(o.since_on) + '</span>' : '')
          + '</div><b class="hr-own-p">' + hPct(o.share_pct) + '</b>' + bar(gone ? 0 : o.share_pct) + '</div>';
      };
      return '<div class="hr-card hr-own-c"><div class="hr-card-t"><a data-le="' + l.id + '" class="hr-link">' + hEsc(l.name) + '</a>' + (l.inn ? ' <small>ИНН ' + hEsc(l.inn) + '</small>' : '')
        + (hCan() ? '<button class="hr-btn sm" data-act="newown" data-le="' + l.id + '">' + plus + 'Учредитель</button>' : '') + '</div>'
        + '<div class="hr-hint" style="margin:-4px 0 8px;">' + (dir ? hEsc(dir) : 'руководитель не указан') + ' · ЕГРЮЛ: <span class="' + (egOld ? 'hr-soon' : 'hr-ok') + '">' + (eg ? 'сверено ' + hDate(eg) : 'не сверяли') + '</span></div>'
        + (cur.length ? cur.map(function(o) { return row(o, false); }).join('') : '<div class="hr-hint">Учредители не указаны</div>')
        + past.map(function(o) { return row(o, true); }).join('')
        + (cur.length ? '<div class="hr-own-sum">Итого <b class="' + (Math.abs(sum - 100) > 0.001 ? 'hr-late' : 'hr-ok') + '">' + hPct(sum) + '</b>' + (Math.abs(sum - 100) > 0.001 ? ' <span class="hr-late">— должно быть 100 %</span>' : '') + '</div>' : '')
        + '</div>';
    }).join('') + '</div>';
    return;
  }
  // по учредителям: один человек / компания — во всех юрлицах сразу
  const g = {};
  (d.owners || []).filter(function(o) { return hr.ownHist || hOwnNow(o); }).forEach(function(o) {
    const k = hOwnKey(o);
    (g[k] = g[k] || { name: hOwnName(o), kind: o.owner_kind, emp: o.owner_kind === 'emp' ? hEmp(o.employee_id) : null, list: [] }).list.push(o);
  });
  const people = Object.keys(g).map(function(k) { return g[k]; }).sort(function(a, b) {
    const n = function(x) { return x.list.filter(hOwnNow).length; };
    return n(b) - n(a) || String(a.name).localeCompare(String(b.name), 'ru');
  });
  hBody().innerHTML = head + (people.length ? '<div class="hr-card" tabindex="0" role="region" aria-label="Учредители"><table><thead><tr><th>Учредитель</th><th class="n">Компаний</th><th>Доли</th><th>Руководитель в</th></tr></thead><tbody>' + people.map(function(p) {
      const now = p.list.filter(hOwnNow);
      const dirIn = p.emp ? d.les.filter(function(l) { return hIsDirector(l, { owner_kind: 'emp', employee_id: p.emp.id }); }) : [];
      return '<tr><td>' + (p.emp ? '<a data-emp="' + p.emp.id + '" class="hr-link"><b>' + hEsc(p.name) + '</b></a>' : '<b>' + hEsc(p.name) + '</b>') + '<div class="hr-hint">' + hEsc(HR_OWN_KIND[p.kind] || '') + '</div></td>'
        + '<td class="n"><b>' + now.length + '</b></td><td><div class="hr-chips">' + p.list.map(function(o) {
          const l = hLe(o.legal_entity_id), gone = !hOwnNow(o);
          return '<span class="hr-chip' + (gone ? '' : Number(o.share_pct) >= 100 ? ' green' : ' blue') + '" data-rec="own:' + o.id + '" style="cursor:pointer;' + (gone ? 'text-decoration:line-through;' : '') + '">' + hEsc(l ? l.name : '?') + ' — ' + hPct(o.share_pct) + '</span>';
        }).join('') + '</div></td><td>' + (dirIn.length ? hEsc(dirIn.map(function(l) { return l.name; }).join(', ')) : '<span class="hr-none">—</span>') + '</td></tr>';
    }).join('') + '</tbody></table></div>' : '<div class="hr-hint">Учредители пока не указаны. Нажмите «+ Учредитель» или переключитесь на «По компаниям».</div>');
}

function hRenderMil() {
  const d = hr.d, t = hToday(), y = new Date().getFullYear(), act = hActive();
  const liable = act.filter(function(e) { const p = hPriv(e.id); return p && p.mil_status === 'liable'; });
  const unknown = hStaff().filter(function(e) { const p = hPriv(e.id); return !p || !p.mil_status; });
  const orgs = d.les.map(function(l) {
    const n = liable.filter(function(e) { return hInLe(e, l.id); }).length, all = act.filter(function(e) { return hInLe(e, l.id); }).length;
    const chk = l.mil_check_on ? (hDays(l.mil_check_on, t) > 365 ? 'late' : hDays(l.mil_check_on, t) > 330 ? 'soon' : 'ok') : 'none';
    const plan = Number(l.mil_plan_year || 0);
    return '<tr data-le="' + l.id + '"><td>' + hEsc(l.name) + '</td><td>' + (l.mil_office ? hEsc(l.mil_office) : '<span class="hr-none">—</span>') + '</td>'
      + '<td class="hr-' + chk + '">' + (hDate(l.mil_check_on) || '—') + '</td><td class="' + (plan >= y + 1 ? 'hr-ok' : plan === y ? '' : 'hr-soon') + '">' + (plan || '—') + '</td>'
      + '<td class="n">' + n + '</td><td class="n hr-hint">' + all + '</td></tr>';
  }).join('');
  const col = function(k) { return H_MIL.find(function(f) { return f[0] === k; }); };
  hBody().innerHTML = '<div class="hr-card"><div class="hr-card-t">Организации<button class="hr-btn sm" data-act="newle"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Юрлицо</button></div>'
    + '<div class="hr-hint" style="margin:-4px 0 8px;">Ежегодная сверка с военкоматом; план воинского учёта на следующий год — осенью (приказ об организации ВУ, план, карточка организации по форме 18). Нажмите на строку, чтобы отметить.</div>'
    + (orgs ? '<table><thead><tr><th>Юрлицо</th><th>Военкомат</th><th>Последняя сверка</th><th>План на год</th><th class="n">На учёте</th><th class="n">Всего людей</th></tr></thead><tbody>' + orgs + '</tbody></table>' : '<div class="hr-hint">Юрлица не заведены.</div>') + '</div>'
    + '<div class="hr-card"><div class="hr-card-t">Военнообязанные <small>' + liable.length + '</small></div>'
    + (liable.length ? '<table><thead><tr><th>Сотрудник</th><th>Юрлицо</th><th>Звание</th><th>Категория годности</th><th>Военкомат</th><th>Сведения в военкомат</th></tr></thead><tbody>' + liable.map(function(e) {
        const p = hPriv(e.id), ev = e.status === 'fired' ? e.fired_on : e.hired_on, sent = p.mil_sent_on && (!ev || hD(p.mil_sent_on) >= hD(ev));
        return '<tr data-emp="' + e.id + '"><td>' + hEsc(e.full_name) + '</td><td>' + hEsc(hLes(e).map(hLe).filter(Boolean).map(function(l) { return l.name; }).join(', ')) + '</td><td>' + hShow(col('mil_rank'), p.mil_rank) + '</td>'
          + '<td>' + hEsc(p.mil_fitness || '—') + '</td><td>' + hShow(col('mil_office'), p.mil_office) + '</td><td class="' + (sent ? 'hr-ok' : 'hr-none') + '">' + (p.mil_sent_on ? hDate(p.mil_sent_on) : '—') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<div class="hr-hint">Никто не отмечен. Отметьте в карточке сотрудника → «Воинский учёт».</div>')
    + (unknown.length ? '<div class="hr-hint" style="margin-top:8px;">Не указано, военнообязан ли: <a data-go="' + hEsc(JSON.stringify({ ids: unknown.map(function(e) { return e.id; }), title: 'Воинский учёт не заполнен' })) + '" style="color:#1c2d58;cursor:pointer;">' + hPeople(unknown.length) + '</a></div>' : '') + '</div>';
}

// ---------- сотрудники: список и структура ----------
function hRenderStaff() {
  const hrm = HR_MODE === 'hr', view = hr.staffView, org = view === 'org';
  const leSel = '<select data-f="le"><option value="">Все юрлица</option>' + hr.d.les.map(function(l) { return '<option value="' + l.id + '"' + (String(hr.le) === String(l.id) ? ' selected' : '') + '>' + hEsc(l.name) + '</option>'; }).join('') + '<option value="-"' + (hr.le === '-' ? ' selected' : '') + '>— юрлицо не указано —</option></select>';
  const deptSel = '<select data-f="dept"><option value="">Все отделы</option>' + hDeptNames().map(function(n) { return '<option' + (hr.dept === n ? ' selected' : '') + '>' + hEsc(n) + '</option>'; }).join('') + '</select>';
  const typeSel = '<select data-f="type"><option value="">Любой тип занятости</option>' + Object.keys(HR_EMP_TYPE).map(function(k) { return '<option value="' + k + '"' + (hr.type === k ? ' selected' : '') + '>' + HR_EMP_TYPE[k] + '</option>'; }).join('') + '</select>';
  hBody().innerHTML = '<div class="hr-bar">'
    + (hrm ? '<span class="hr-seg"><button data-act="sv" data-v="table" class="' + (!org ? 'on' : '') + '">Таблица</button><button data-act="sv" data-v="org" class="' + (org ? 'on' : '') + '">Структура</button></span>' : '')
    + (!org ? '<input type="text" data-f="q" placeholder="Найти: фамилия, должность, телефон" value="' + hEsc(hr.q) + '">' + leSel + deptSel + (hrm ? typeSel : '')
      + '<label class="hr-hint" style="margin:0;cursor:pointer;"><input type="checkbox" data-f="fired"' + (hr.fired ? ' checked' : '') + '> уволенные</label>'
      : '<input type="text" data-f="oq" placeholder="Найти: фамилия, должность, отдел, объект" value="' + hEsc(hr.orgQ) + '">'
        + (hCan() ? '<button class="hr-btn sm" data-act="newle"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Юрлицо</button><button class="hr-btn sm" data-act="newdep"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Отдел</button>' : ''))
    + '</div>' + (hr.only && !org ? '<div class="hr-only">Показаны: <b>' + hEsc(hr.only.title) + '</b> (' + hr.only.ids.length + ')<button class="hr-btn sm" data-act="unonly" style="margin-left:auto;">Показать всех</button></div>' : '')
    + '<div data-staff-list></div>';
  if (org) hRenderOrg(); else hRenderStaffList();
}
// отбор сотрудников по фильтрам раздела
function hStaffFiltered() {
  const q = hr.q.trim().toLowerCase();
  return hr.d.emps.filter(function(e) {
    if (hr.only) return hr.only.ids.indexOf(e.id) !== -1;
    if (!hr.fired && e.status === 'fired') return false;
    if (hr.le === '-' ? hLes(e).length : (hr.le && !hInLe(e, hr.le))) return false;
    if (HR_MODE === 'hr' && hr.type && (e.employment_type || 'staff') !== hr.type) return false;
    if (hr.dept && e.department !== hr.dept) return false;
    if (q && [e.full_name, e.middle_name, e.position, e.email, e.phone, e.department, e.object_name].join(' ').toLowerCase().indexOf(q) === -1) return false;
    return true;
  });
}
// дашборд HR: сводная таблица — по строке на человека, всё кадровое в столбцах
function hRenderHrTable(box) {
  const y = new Date().getFullYear(), list = hStaffFiltered().sort(function(a, b) { return String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
  const cellOt = function(e) {
    if ((e.employment_type || 'staff') !== 'staff') return '<span class="hr-none">не нужно</span>';
    const recs = HR_SAFETY.map(function(k) { const r = hSafetyLast(e.id, k[0]); return r ? hDue(r.next_on) : 'none'; });
    const late = recs.filter(function(x) { return x === 'late'; }).length, soon = recs.filter(function(x) { return x === 'soon'; }).length, has = recs.filter(function(x) { return x !== 'none'; }).length;
    return late ? '<span class="hr-late">просрочено ' + late + '</span>' : soon ? '<span class="hr-soon">скоро ' + soon + '</span>' : has ? '<span class="hr-ok">✓ ' + has + ' из ' + HR_SAFETY.length + '</span>' : '<span class="hr-none">нет данных</span>';
  };
  const cellMil = function(e) { const p = hPriv(e.id); return !p || !p.mil_status ? '<span class="hr-none">?</span>' : p.mil_status === 'liable' ? (p.mil_rank ? hEsc(p.mil_rank) : 'на учёте') : '<span class="hr-hint">нет</span>'; };
  const cellFile = function(e) {
    const need = e.employment_type === 'self' ? HR_FILE_DOCS_SELF.length : (e.employment_type || 'staff') === 'staff' ? HR_FILE_DOCS.length : 4, n = ((hPriv(e.id) || {}).file_docs || []).length;
    return '<span class="' + (n >= need ? 'hr-ok' : n ? 'hr-soon' : 'hr-none') + '">' + n + ' / ' + need + '</span>';
  };
  box.innerHTML = list.length ? '<div class="hr-card" tabindex="0" role="region" aria-label="Сотрудники"><table><thead><tr><th>Сотрудник</th><th>Юрлицо</th><th>Тип</th><th class="n">Отпуск, осталось</th><th>ОТ и ПБ</th><th>Воинский учёт</th><th>Личное дело</th><th>СОУТ</th></tr></thead><tbody>'
    + list.map(function(e) {
        const so = hSout(e.sout_id), v = hVacNow(e), st = e.employment_type || 'staff';
        return '<tr data-emp="' + e.id + '"' + (e.status === 'fired' ? ' style="opacity:.55;"' : '') + '><td><b style="font-weight:600;">' + hEsc(e.full_name) + '</b><div class="hr-hint" style="margin:0;">' + hEsc([e.position, e.department].filter(Boolean).join(' · ')) + '</div></td>'
          + '<td>' + (hEsc(hLes(e).map(hLe).filter(Boolean).map(function(l) { return l.name; }).join(', ')) || '<span class="hr-none">—</span>') + '</td>'
          + '<td>' + (st === 'staff' ? 'штат' + (e.rate && e.rate !== '1' ? ', ' + hEsc(e.rate) : '') : st === 'self' ? 'самозанятый' : 'внештатный') + '</td>'
          + '<td class="n">' + (st === 'staff' ? (v ? '<span class="hr-chip green">в отпуске</span> ' : '') + hVacLeft(e, y) + ' дн.' : '') + '</td>'
          + '<td>' + cellOt(e) + '</td><td>' + cellMil(e) + '</td><td>' + cellFile(e) + '</td>'
          + '<td>' + (so ? hEsc(so.work_class || '—') : '<span class="hr-none">—</span>') + '</td></tr>';
      }).join('') + '</tbody></table><div class="hr-hint">' + hPeople(list.length) + '. Нажмите на строку — откроется карточка со всеми данными.</div></div>'
    : '<div class="hr-empty"><b>Никого не нашли</b>Измените поиск или фильтры.</div>';
}
function hEmpChips(e) {
  const out = [], v = hVacNow(e), t = e.employment_type || 'staff';
  if (e.status === 'fired') out.push('<span class="hr-chip">уволен</span>');
  if (t !== 'staff') out.push('<span class="hr-chip purple">' + (t === 'self' ? 'самозанятый' : 'внештатный') + (e.contract_until ? ' до ' + hDate(e.contract_until) : '') + '</span>');
  if (v) out.push('<span class="hr-chip green">в отпуске до ' + hDate(v.end_date).slice(0, 5) + '</span>');
  hLes(e).map(hLe).filter(Boolean).forEach(function(l) { out.push('<span class="hr-chip blue">' + hEsc(l.name) + '</span>'); });
  if (e.object_name) out.push('<span class="hr-chip">' + hEsc(e.object_name) + '</span>');
  return out.join('');
}
function hRenderStaffList() {
  const box = hRoot().querySelector('[data-staff-list]'); if (!box || hr.staffView === 'org') return;
  if (HR_MODE === 'hr') return hRenderHrTable(box);
  const list = hStaffFiltered();
  const groups = {}, order = hDeptNames().concat(['Без отдела']);
  list.forEach(function(e) { const k = e.department || 'Без отдела'; (groups[k] = groups[k] || []).push(e); });
  const heads = {};
  hr.d.depts.forEach(function(d) { if (d.head_employee_id) heads[d.head_employee_id] = 1; });
  // одна таблица на всех: заголовок отдела — строкой, столбцы выровнены по всей странице
  const tel = function(p) { return p ? '<a href="tel:' + hEsc(String(p).replace(/[^\d+]/g, '')) + '">' + hEsc(String(p).replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2-$3-$4')) + '</a>' : '<span class="hr-none">—</span>'; };
  const body = order.filter(function(n) { return groups[n]; }).map(function(n) {
    const people = groups[n].sort(function(a, b) { return (heads[b.id] ? 1 : 0) - (heads[a.id] ? 1 : 0) || String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
    return '<tr class="hr-dept"><td colspan="5">' + hEsc(n) + ' <span>' + people.length + '</span></td></tr>' + people.map(function(e) {
      const v = hVacNow(e), t = e.employment_type || 'staff';
      const tags = (heads[e.id] ? '<span class="hr-chip blue">руководитель</span>' : '') + (v ? '<span class="hr-chip green">в отпуске до ' + hDate(v.end_date).slice(0, 5) + '</span>' : '')
        + (t !== 'staff' ? '<span class="hr-chip purple">' + (t === 'self' ? 'самозанятый' : 'внештатный') + '</span>' : '') + (e.status === 'fired' ? '<span class="hr-chip">уволен</span>' : '');
      return '<tr data-emp="' + e.id + '"' + (e.status === 'fired' ? ' style="opacity:.55;"' : '') + '><td class="nm">' + hAva(e.full_name) + '<b>' + hEsc(e.full_name) + '</b>' + tags + '</td>'
        + '<td>' + (hEsc(e.position) || '<span class="hr-none">—</span>') + '</td>'
        + '<td>' + (hEsc(hLes(e).map(hLe).filter(Boolean).map(function(l) { return l.name; }).join(', ')) || '<span class="hr-none">—</span>') + '</td>'
        + '<td class="ph">' + tel(e.phone) + '</td><td>' + (e.email ? '<a href="mailto:' + hEsc(e.email) + '">' + hEsc(e.email) + '</a>' : '<span class="hr-none">—</span>') + '</td></tr>';
    }).join('');
  }).join('');
  box.innerHTML = body ? '<div class="hr-card hr-list"><table><thead><tr><th>Сотрудник</th><th>Должность</th><th>Юрлицо</th><th>Телефон</th><th>Почта</th></tr></thead><tbody>' + body + '</tbody></table></div>'
    : '<div class="hr-empty"><b>Никого не нашли</b>Измените поиск или фильтры.</div>';
}
// ---------- оргструктура: кто чем занимается и как связаться ----------
// Видна всем. Отдел — кликабельный (окно отдела: руководитель, люди, подотделы, чат и письмо всему отделу).
// У каждого человека кнопки связи: мессенджер (если есть настоящая учётка в CRM), внутренняя почта, телефон.
// Править структуру (отделы, подчинённость, руководители) — HR и администратор в дашборде HR.
const HR_MSG_PAGE = '/admin/msgspage01', HR_MAIL_PAGE = '/admin/mailpage01';
const HR_OBJ_DEPT = cfg('org.objDept');   // люди этого отдела группируются по объектам
function hPhone(p) { return String(p || '').replace(/^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/, '+7 $1 $2-$3-$4'); }
// учётка, через которую человек реально читает мессенджер; тестовые test.* — не канал связи
function hUser(e) { const u = e && e.user_id ? (hr.d.users || []).find(function(x) { return x.id === Number(e.user_id); }) : null; return u && !/^test\./.test(u.username || '') ? u : null; }
function hIsMe(e) { return !!(hr.me && e && e.user_id && Number(e.user_id) === Number(hr.me.id)); }
function hContacts(e, big) {
  if (!e || e.status === 'fired') return '';
  const u = hUser(e), me = hIsMe(e), b = [];
  if (u && !me) b.push('<a class="hr-cb" href="' + HR_MSG_PAGE + '?dm=' + u.id + '" title="Написать в мессенджере">💬' + (big ? ' Написать' : '') + '</a>');
  if (e.email && !me) b.push('<a class="hr-cb" href="' + HR_MAIL_PAGE + '?to=' + encodeURIComponent(e.email) + '" title="Письмо: ' + hEsc(e.email) + '">✉️' + (big ? ' Письмо' : '') + '</a>');
  if (e.phone) b.push('<a class="hr-cb" href="tel:' + hEsc(String(e.phone).replace(/[^\d+]/g, '')) + '" title="Позвонить: ' + hEsc(hPhone(e.phone)) + '">📞' + (big ? ' ' + hEsc(hPhone(e.phone)) : '') + '</a>');
  return b.length ? '<span class="hr-cbs">' + b.join('') + '</span>' : '';
}
function hDep(id) { return hr.d.depts.find(function(x) { return x.id === Number(id); }) || null; }
function hDepByName(n) { return hr.d.depts.find(function(x) { return x.name === n; }) || null; }
function hDepKids(dep) { return hr.d.depts.filter(function(x) { return x.parent_name === dep.name && x.id !== dep.id; }).sort(function(a, b) { return (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name), 'ru'); }); }
function hDepHead(dep) { const h = dep && dep.head_employee_id ? hEmp(dep.head_employee_id) : null; return h && h.status !== 'fired' ? h : null; }
function hDepOwn(dep) { return hActive().filter(function(e) { return e.department === dep.name; }); }
function hDepAll(dep, seen) {   // все люди отдела вместе с подотделами
  seen = seen || {}; if (seen[dep.id]) return []; seen[dep.id] = 1;
  return hDepOwn(dep).concat.apply(hDepOwn(dep), hDepKids(dep).map(function(k) { return hDepAll(k, seen); }));
}
function hDepPath(dep) { const p = []; let x = dep; while (x && p.indexOf(x) === -1 && p.length < 12) { p.unshift(x); x = hDepByName(x.parent_name); } return p; }
function hDepTop() { return hr.d.depts.find(function(x) { return !x.parent_name || !hDepByName(x.parent_name); }) || null; }
function hDepVisible(dep) { return hDepAll(dep).length > 0 || !!hDepHead(dep) || hCan(); }
// руководитель человека: глава его отдела, а для самого главы — глава вышестоящего
function hBoss(e) {
  let dep = hDepByName(e.department), n = 0;
  while (dep && n++ < 12) { const h = hDepHead(dep); if (h && h.id !== e.id) return h; dep = hDepByName(dep.parent_name); }
  return null;
}
function hPersonRow(e, opts) {
  opts = opts || {};
  const v = hVacNow(e);
  return '<div class="hr-pr" data-emp="' + e.id + '">' + hAva(e.full_name) + '<div class="hr-pr-t"><b>' + hEsc(e.full_name) + '</b>'
    + (v ? ' <span class="hr-chip green">в отпуске до ' + hDate(v.end_date).slice(0, 5) + '</span>' : '')
    + '<span>' + hEsc([e.position || 'должность не указана'].concat(opts.dept ? [e.department] : []).concat(opts.obj && e.object_name ? [e.object_name] : []).filter(Boolean).join(' · ')) + '</span></div>'
    + hContacts(e) + '</div>';
}
function hDepTile(dep, depth) {
  const h = hDepHead(dep), all = hDepAll(dep), own = hDepOwn(dep).filter(function(e) { return !h || e.id !== h.id; });
  const kids = hDepKids(dep).filter(hDepVisible);
  const people = dep.name === HR_OBJ_DEPT
    ? '<div class="hr-dt-n">' + hPeople(own.length) + ' · объектов: ' + Object.keys(own.reduce(function(a, e) { if (e.object_name) a[e.object_name] = 1; return a; }, {})).length + '</div>'
    : own.length > 6 ? '<div class="hr-dt-n">' + hPeople(own.length) + '</div>'
    : own.map(function(e) { return hPersonRow(e); }).join('');
  return '<div class="hr-dt' + (depth ? ' sub' : '') + '"><div class="hr-dt-h" data-dep="' + dep.id + '"><b>' + hEsc(dep.name) + '</b><span>' + all.length + ' чел. ›</span></div>'
    + (h ? '<div class="hr-dt-head">' + hPersonRow(h) + '</div>' : '<div class="hr-hint" style="margin:4px 0;">руководитель не назначен</div>')
    + people + kids.map(function(k) { return hDepTile(k, (depth || 0) + 1); }).join('') + '</div>';
}
function hOrgLes() {
  if (!hr.d.les.length) return hCan() ? '<div class="hr-hint" style="margin-bottom:16px;">Юрлица не заведены.</div>' : '';
  const act = hActive();
  return '<div class="hr-card-t" style="margin:4px 0 6px;">Юрлица группы</div><div class="hr-le">' + hr.d.les.map(function(l) {
    const raw = String(l.director || ''), role = (raw.match(/^([^:]+):/) || [])[1] || 'Руководитель', name = raw.replace(/^[^:]*:\s*/, '').trim();
    const de = name ? act.find(function(e) { return hNorm(name).indexOf(hNorm(e.last_name + ' ' + e.first_name)) === 0; }) : null;
    const n = act.filter(function(e) { return hInLe(e, l.id); }).length;
    return '<div class="hr-le-c"' + (hCan() ? ' data-le="' + l.id + '"' : '') + '><b>' + hEsc(l.name) + '</b><span class="hr-hint">'
      + (name ? hEsc(role) + ': ' + (de ? '<a data-emp="' + de.id + '">' + hEsc(name) + '</a>' : hEsc(name)) : 'руководитель не указан') + (n ? ' · ' + n + ' чел.' : '') + '</span></div>';
  }).join('') + '</div>';
}
function hRenderOrg() {
  const box = hRoot().querySelector('[data-staff-list]'); if (!box) return;
  const q = hNorm(hr.orgQ || '');
  if (q) { box.innerHTML = hOrgSearch(q); return; }
  const top = hDepTop();
  if (!top) { box.innerHTML = hOrgLes() + '<div class="hr-empty"><b>Структура пока не заполнена</b></div>'; return; }
  const ceo = hDepHead(top), board = hDepOwn(top).filter(function(e) { return !ceo || e.id !== ceo.id; });
  const cols = hDepKids(top).filter(hDepVisible);
  const lost = hActive().filter(function(e) { return !e.department || !hDepByName(e.department); });
  box.innerHTML = '<div class="hr-org">'
    + '<div class="hr-org-top"><div class="hr-org-ceo-c"><div class="hr-dt-h" data-dep="' + top.id + '"><b>' + hEsc(top.name) + '</b><span>' + hActive().length + ' чел. ›</span></div>'
    + (ceo ? hPersonRow(ceo) : '<div class="hr-hint">руководитель не назначен</div>')
    + (board.length ? '<div class="hr-org-board">' + board.map(function(e) { return hPersonRow(e); }).join('') + '</div>' : '') + '</div></div>'
    + '<div class="hr-org-line"></div>'
    + '<div class="hr-org-cols">' + cols.map(function(c) { return '<div class="hr-org-col">' + hDepTile(c, 0) + '</div>'; }).join('') + '</div>'
    + (lost.length ? '<div class="hr-card" style="margin-top:12px;"><div class="hr-card-t">Отдел не указан <small>' + lost.length + '</small></div>' + lost.map(function(e) { return hPersonRow(e); }).join('') + '</div>' : '')
    + '<div style="margin-top:18px;">' + hOrgLes() + '</div></div>';
}
// поиск по людям (имя, должность, отдел, объект) и по отделам (название)
function hOrgSearch(q) {
  const words = q.split(' ').filter(Boolean);
  const hit = function(s) { s = hNorm(s); return words.every(function(w) { return s.indexOf(w) !== -1; }); };
  const deps = hr.d.depts.filter(function(d) { return hDepVisible(d) && hit(d.name); });
  const people = hActive().filter(function(e) { return hit([e.full_name, e.middle_name, e.position, e.department, e.object_name, e.email].join(' ')); });
  if (!deps.length && !people.length) return '<div class="hr-empty"><b>Ничего не нашли</b>Попробуйте фамилию, должность, отдел или объект.</div>';
  return (deps.length ? '<div class="hr-card"><div class="hr-card-t">Отделы <small>' + deps.length + '</small></div>' + deps.map(function(d) {
      const h = hDepHead(d);
      return '<div class="hr-sr" data-dep="' + d.id + '"><b>' + hEsc(d.name) + '</b> <span class="hr-hint">' + hEsc(hDepPath(d).slice(0, -1).map(function(x) { return x.name; }).join(' › ')) + '</span>'
        + (h ? '<div class="hr-hint">Руководитель: ' + hEsc(h.full_name) + '</div>' : '') + '</div>';
    }).join('') + '</div>' : '')
    + (people.length ? '<div class="hr-card"><div class="hr-card-t">Сотрудники <small>' + people.length + '</small></div>' + people.map(function(e) { return hPersonRow(e, { dept: true, obj: true }); }).join('') + '</div>' : '');
}
// окно отдела
function hOpenDept(id) {
  if (!hDep(id)) return;
  const m = hModal('<div data-dep-box></div>', true);
  m.addEventListener('click', function(ev) {
    const c = function(s) { return ev.target.closest ? ev.target.closest(s) : null; };
    if (c('a[href]')) return;
    const d = c('[data-dep]'); if (d) { hRenderDept(m, Number(d.getAttribute('data-dep'))); m.scrollTop = 0; return; }
    const ed = c('[data-depedit]'); if (ed) return hEditDept(hDep(ed.getAttribute('data-depedit')), null, function(x) { if (x && document.body.contains(m)) hRenderDept(m, x.id); else m.remove(); });
    const nd = c('[data-depnew]'); if (nd) return hEditDept(null, hDep(nd.getAttribute('data-depnew')), function(x) { if (x && document.body.contains(m)) hRenderDept(m, x.id); });
    const em = c('[data-emp]'); if (em) hOpenEmp(Number(em.getAttribute('data-emp')));
  });
  hRenderDept(m, id);
}
function hRenderDept(m, id) {
  const dep = hDep(id), box = m.querySelector('[data-dep-box]'); if (!dep) { m.remove(); return; }
  const path = hDepPath(dep), h = hDepHead(dep), own = hDepOwn(dep).filter(function(e) { return !h || e.id !== h.id; });
  const kids = hDepKids(dep).filter(hDepVisible), all = hDepAll(dep), can = hCan();
  const chatIds = all.filter(function(e) { return hUser(e) && !hIsMe(e); }).map(function(e) { return hUser(e).id; }).filter(function(x, i, a) { return a.indexOf(x) === i; });
  const mails = all.filter(function(e) { return e.email && !hIsMe(e); }).map(function(e) { return e.email; }).filter(function(x, i, a) { return a.indexOf(x) === i; });
  let people;
  if (dep.name === HR_OBJ_DEPT) {   // по объектам: управляющий и персонал объекта вместе
    const g = {};
    own.forEach(function(e) { const k = e.object_name || 'Объект не указан'; (g[k] = g[k] || []).push(e); });
    const isMgr = function(e) { return /управляющ/i.test(e.position || ''); };
    people = Object.keys(g).sort(function(a, b) { return (a === 'Объект не указан') - (b === 'Объект не указан') || a.localeCompare(b, 'ru'); }).map(function(k) {
      const list = g[k].sort(function(a, b) { return isMgr(b) - isMgr(a) || String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
      return '<div class="hr-obj"><div class="hr-obj-h">' + hEsc(k) + ' <span>' + list.length + '</span></div>' + list.map(function(e) { return hPersonRow(e); }).join('') + '</div>';
    }).join('');
  } else people = own.map(function(e) { return hPersonRow(e); }).join('');
  box.innerHTML = '<div class="hr-box-h"><div class="hr-box-t">'
    + (path.length > 1 ? '<div class="hr-crumbs">' + path.slice(0, -1).map(function(x) { return '<a data-dep="' + x.id + '">' + hEsc(x.name) + '</a>'; }).join(' › ') + ' ›</div>' : '')
    + hEsc(dep.name) + '<small>' + hPeople(all.length) + (kids.length ? ' · подотделов: ' + kids.length : '') + '</small>'
    + '<div class="hr-cbs" style="margin-top:8px;">'
    + (chatIds.length ? '<a class="hr-cb" href="' + HR_MSG_PAGE + '?group=' + chatIds.join(',') + '&name=' + encodeURIComponent(dep.name) + '">💬 Чат отдела</a>' : '')
    + (mails.length ? '<a class="hr-cb" href="' + HR_MAIL_PAGE + '?to=' + encodeURIComponent(mails.join(',')) + '">✉️ Письмо всему отделу</a>' : '')
    + (can ? '<button class="hr-btn sm" data-depedit="' + dep.id + '">Изменить отдел</button><button class="hr-btn sm" data-depnew="' + dep.id + '">+ Подотдел</button>' : '') + '</div>'
    + '</div><button class="hr-x">✕</button></div><div class="hr-box-b">'
    + '<div class="hr-sec full"><div class="hr-sec-t">Руководитель</div>' + (h ? '<div class="hr-dt-head">' + hPersonRow(h) + '</div>' + '<div style="margin-top:6px;">' + hContacts(h, true) + '</div>' : '<div class="hr-hint">Не назначен</div>') + '</div>'
    + (people ? '<div class="hr-sec full"><div class="hr-sec-t">Сотрудники <span class="hr-hint" style="font-weight:400;">' + own.length + '</span></div>' + people + '</div>' : '')
    + (kids.length ? '<div class="hr-sec full"><div class="hr-sec-t">Подотделы</div><div class="hr-org-cols">' + kids.map(function(k) {
        const kh = hDepHead(k);
        return '<div class="hr-sr" data-dep="' + k.id + '"><b>' + hEsc(k.name) + '</b> <span class="hr-hint">' + hDepAll(k).length + ' чел.</span>' + (kh ? '<div class="hr-hint">Руководитель: ' + hEsc(kh.full_name) + '</div>' : '') + '</div>';
      }).join('') + '</div></div>' : '')
    + '</div>';
}
const H_DEP = [['name', 'Название отдела', 'text', null, true], ['parent_name', 'Входит в', 'select', null], ['head_employee_id', 'Руководитель', 'select', null],
  ['sort', 'Порядок среди соседних отделов', 'num']];
function hEditDept(dep, parent, after) {
  const under = function(x, root) { let n = 0; while (x && n++ < 12) { if (x.id === root.id) return true; x = hDepByName(x.parent_name); } return false; };
  const spec = H_DEP.map(function(f) {
    if (f[0] === 'parent_name') return [f[0], f[1], 'select', function() { return hr.d.depts.filter(function(x) { return !dep || !under(x, dep); }).map(function(x) { return [x.name, x.name]; }); }];
    if (f[0] === 'head_employee_id') return [f[0], f[1], 'select', function() { return hActive().map(function(e) { return [e.id, e.full_name + (e.position ? ' — ' + e.position : '')]; }); }];
    return f;
  });
  hEdit({ coll: 'crm_departments', rec: dep, preset: { parent_name: parent ? parent.name : null }, spec: spec, title: dep ? dep.name : 'Новый отдел', wide: true,
    wire: function(m) {   // удалить можно только пустой отдел
      const del = m.querySelector('[data-del]');
      if (del && dep && (hDepOwn(dep).length || hDepKids(dep).length)) { del.disabled = true; del.title = 'Сначала переведите людей и подотделы'; }
    },
    prepare: async function(v) {
      const clash = hr.d.depts.find(function(x) { return x.name === v.name && (!dep || x.id !== dep.id); });
      if (clash) return 'Отдел с таким названием уже есть';
      if (dep && v.name !== dep.name) {   // отдел у людей и подчинённость хранятся названием — переименовать везде
        for (const e of hr.d.emps.filter(function(x) { return x.department === dep.name; })) await ctx.api.resource('crm_employees').update({ filterByTk: e.id, values: { department: v.name } });
        for (const k of hDepKids(dep)) await ctx.api.resource('crm_departments').update({ filterByTk: k.id, values: { parent_name: v.name } });
      }
      return v;
    },
    after: after });
}
function hOpenLe(l) {
  hEdit({ coll: 'crm_legal_entities', rec: l, spec: H_LE, title: l ? l.name : 'Новое юрлицо', files: 'le', wide: true,
    extra: function(rec) {   // учредители — только посмотреть, правка в «Юрлица и учредители»
      const own = rec ? hOwnersOf(rec.id) : [];
      return rec ? '<div class="hr-sec full" style="margin-top:12px;"><div class="hr-sec-t">Учредители</div>' + (own.length ? '<div class="hr-lines">'
        + own.map(function(o) { return '<div><span>' + hEsc(hOwnName(o)) + '</span><b>' + hPct(o.share_pct) + '</b></div>'; }).join('') + '</div>' : '<div class="hr-hint">Не указаны</div>')
        + '<div class="hr-hint" style="margin-top:6px;">Изменить — на дашборде HR → «Юрлица и учредители».</div></div>' : '';
    } });
}
function hEmpVals(v) {
  v.full_name = v.last_name + (v.first_name ? ' ' + v.first_name : '');
  if (v.status === 'fired' && !v.fired_on) v.fired_on = hToday();
  // дата увольнения наступила — значит уволен (HR ставит дату и забывает статус); будущая дата — ещё работает. Вернуть на работу — очистить дату
  if (v.fired_on && hD(v.fired_on) <= hToday()) v.status = 'fired';
  if (!v.employment_type) v.employment_type = 'staff';
  if (!v.status) v.status = 'active';
  return v;
}
function hOpenNewEmp() {
  hEdit({ coll: 'crm_employees', spec: H_MAIN, title: 'Новый сотрудник', preset: { employment_type: 'staff', status: 'active', vacation_days: 28, hired_on: hToday() },
    prepare: function(v) { return hEmpVals(v); }, after: function(r) { if (r && r.id) hOpenEmp(r.id); } });
}

// личное дело: пункт — есть ли документ (отметка или загруженный файл), файлы пункта, загрузка прямо в пункт; ниже — прочие документы
function hFileDocsView(e, p, list) {
  const have = p.file_docs || [];
  return '<div class="hr-lines">' + list.map(function(k) {
      const fs = hFilesOf('emp', e.id, k), ok = have.indexOf(k) !== -1 || fs.length;
      return '<div><span><span class="' + (ok ? 'hr-ok' : 'hr-none') + '" style="display:inline-block;width:18px;">' + (ok ? '✓' : '○') + '</span>' + hEsc(k) + '</span>'
        + '<span class="hr-fcell">' + fs.map(function(f) { return hFileLink(f) + (hCan() ? '<button type="button" class="hr-fdel" data-fdel-emp="' + f.id + '" title="Открепить">✕</button>' : ''); }).join(' ')
        + (hCanHrAttach() ? '<label class="hr-btn sm" style="cursor:pointer;" title="Загрузить скан">📎<input type="file" multiple data-fdoc="' + hEsc(k) + '" style="display:none;"></label>' : '') + '</span></div>';
    }).join('') + '</div><div class="hr-hint" style="margin-top:6px;">' + list.filter(function(k) { return have.indexOf(k) !== -1 || hFilesOf('emp', e.id, k).length; }).length + ' из ' + list.length
    + ' · отметка без файла — «Изменить», файл — 📎 у пункта</div>' + hFilesBox('emp', e.id, list);
}

// Кадровый перевод: только HR/admin в дашборде «Кадры». Сервер повторно проверяет права и версию карточки.
function hTransferView() { return HR_MODE === 'hr' && hHasHr() && hRoleNames().some(r => ['hr','admin'].includes(r) || (r === 'company_director' && hr.directorHrEnabled)); }
function hTransferCan() { return hCan() && hTransferView(); }
async function hTransferApi(action,id,values) {
  const r=await ctx.api.request({url:'crmHrTransfer:'+action,method:values?'POST':'GET',params:values?undefined:{filterByTk:id},data:values,skipNotify:true});
  return r.data?.data ?? r.data;
}
function hTransferSection() {
  return '<div class="hr-sec full" data-transfer-section><div class="hr-sec-t">История изменений<button type="button" class="hr-btn sm" data-transfer-history aria-expanded="false">Показать</button></div><div class="hr-hint">Кадровые события и зафиксированные изменения по сотруднику.</div><div data-transfer-list hidden></div></div>';
}
const HR_HISTORY_FIELDS={position:'Должность',department:'Отдел',legal_entity_id:'Основное юрлицо',extra_le_ids:'Дополнительные юрлица',employment_type:'Тип занятости',rate:'Ставка',status:'Статус',hired_on:'Дата приёма',started_on:'Фактический выход',fired_on:'Дата увольнения',contract_until:'Договор до',object_name:'Объект',work_schedule:'График работы',vacation_days:'Дней отпуска в год',sout_id:'Рабочее место (СОУТ)'};
function hHistoryValue(field,value){
  if(value===null||value===undefined||value==='')return 'не указано';
  if(field==='legal_entity_id')return hLe(value)?.name||'Юрлицо №'+value;
  if(field==='extra_le_ids')return Array.isArray(value)?value.map(x=>hLe(x)?.name||'Юрлицо №'+x).join(', ')||'не указано':'не указано';
  if(field==='sout_id')return hSout(value)?.workplace||'Рабочее место №'+value;
  if(field==='employment_type')return HR_EMP_TYPE[value]||String(value);
  if(field==='status')return HR_EMP_ST[value]||String(value);
  if(['hired_on','started_on','fired_on','contract_until'].includes(field))return hDate(value)||String(value);
  return String(value);
}
function hTransferHistoryList(data){
  const rows=Array.isArray(data?.events)?data.events:[],facts=Array.isArray(data?.facts)?data.facts:[];
  const factHtml=facts.length?'<div style="padding:8px 0;border-bottom:1px solid #eef0f5"><div class="hr-hint" style="font-size:11.5px;margin-bottom:4px">Сведения из текущей карточки (не журнал прошлых изменений)</div>'+facts.map(f=>'<div style="font-size:13px;margin:3px 0"><b>'+hEsc(f.label)+'</b>: '+hEsc(hDate(f.date)||f.date)+'</div>').join('')+'</div>':'';
  const events=rows.map(row=>{
    const when=row.recorded_at;const date=when&&!isNaN(Date.parse(when))?new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(when))+' МСК':'Дата не указана';
    const author=row.author_name||(row.actor_id?'Пользователь №'+row.actor_id:'Источник не указан');
    const title={transfer:'Перевод на новую должность',card_created:'Создана карточка',card_changed:'Изменение карточки',private_changed:'Кадровые реквизиты обновлены',card_deleted:'Удалена карточка'}[row.kind]||'Кадровое событие';
    const fields=(Array.isArray(row.changes)?row.changes:[]).filter(f=>Object.hasOwn(HR_HISTORY_FIELDS,f.field)).map(f=>'<div style="margin:4px 0"><b>'+hEsc(HR_HISTORY_FIELDS[f.field])+':</b> <span class="hr-hint">'+hEsc(hHistoryValue(f.field,f.before))+'</span> → <b>'+hEsc(hHistoryValue(f.field,f.after))+'</b></div>').join('');
    return '<div style="padding:8px 0;border-bottom:1px solid #eef0f5;font-size:13px;overflow-wrap:anywhere"><div class="hr-hint" style="font-size:11.5px;margin-bottom:3px">'+hEsc(date)+' · '+hEsc(author)+'</div><b>'+hEsc(title)+'</b>'+(row.kind==='transfer'&&row.effective_on?' <span class="hr-hint">· с '+hEsc(hDate(row.effective_on))+'</span>':'')+fields+(row.comment?'<div style="white-space:pre-wrap;color:#5b6478;font-size:12px;margin-top:3px">'+hEsc(row.comment)+'</div>':'')+'</div>';
  }).join('');
  return '<div style="margin-top:8px">'+(events||'<div class="hr-hint" style="padding:6px 0">Новых зафиксированных изменений пока нет</div>')+(data?.truncated?'<div class="hr-hint">Показаны 500 последних событий.</div>':'')+factHtml+'</div>';
}
function hTransferRequestId(){
  if(typeof crypto!=='undefined'&&crypto.randomUUID)return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const a=Math.random()*16|0;return(c==='x'?a:a&3|8).toString(16);});
}
function hTransferModal(card,id,opts){
  const current=opts.currentPosition??'',scopeRole=ctx.api.auth?.role,scopeToken=hToken(),req=hTransferRequestId();
  const valid=()=>scopeRole===ctx.api.auth?.role&&scopeToken===hToken()&&hTransferCan();
  const scopeText=opts.scope==='shared'?'Меняется общая должность; все связи с юрлицами сохраняются':opts.scope==='unassigned'?'Юрлицо не указано; привязка не создаётся':'Только внутри текущего юридического лица';
  const entityText=opts.scope==='shared'?'Несколько юрлиц (без изменения связей)':opts.entityName||'Не указано (без привязки)';
  const m=hModal('<div class="hr-box-h"><div class="hr-box-t">Перевод на новую должность<small>'+hEsc(scopeText)+'</small></div><button type="button" class="hr-x" aria-label="Закрыть">✕</button></div><div class="hr-box-b"><div class="hr-sec"><div class="hr-kv"><div class="k">Юрлицо</div><div class="v">'+hEsc(entityText)+'</div><div class="k">Текущая должность</div><div class="v">'+hEsc(current||'Не указана')+'</div><div class="k">Дата перевода</div><div class="v">Сегодня · применяется сразу (МСК)</div></div></div><form data-transfer-form><div class="hr-form"><div class="hr-f full"><label for="hr-transfer-position">Новая должность *</label><input id="hr-transfer-position" name="position" list="hr-transfer-suggestions" maxlength="160" required autocomplete="off"><datalist id="hr-transfer-suggestions">'+(opts.suggestions||[]).map(x=>'<option value="'+hEsc(x)+'">').join('')+'</datalist></div><div class="hr-f full"><label for="hr-transfer-comment">Комментарий (необязательно)</label><textarea id="hr-transfer-comment" name="comment" rows="3" maxlength="1000" placeholder="Например, номер приказа. Без личных данных."></textarea></div></div><div role="status" class="hr-hint" data-transfer-message>Юрлицо, отдел, ставка, статус и даты трудоустройства не меняются. Запись фиксирует изменение в CRM, кадровые документы оформляются отдельно.</div><div class="hr-actions"><button type="submit" class="hr-btn pri" data-transfer-submit disabled>Перевести</button><button type="button" class="hr-btn" data-transfer-cancel>Отмена</button></div></form></div>');
  const form=m.querySelector('form'),input=form.querySelector('[name=position]'),note=form.querySelector('[name=comment]'),save=form.querySelector('[data-transfer-submit]'),msg=form.querySelector('[data-transfer-message]'),cancel=m.querySelector('[data-transfer-cancel]'),close=m.querySelector('.hr-x');
  let busy=false,uncertain=false,stale=false;
  const refresh=()=>save.disabled=busy||stale||!input.value.trim()||input.value.trim()===current.trim()||!valid();
  input.oninput=refresh;
  cancel.onclick=()=>{if(!busy)m.remove();};
  form.onsubmit=async ev=>{
    ev.preventDefault();if(busy||save.disabled||!valid())return;
    busy=true;input.readOnly=true;note.readOnly=true;cancel.disabled=true;close.disabled=true;save.disabled=true;msg.textContent='Сохраняем перевод…';
    try{await hTransferApi('issue',id,{employeeId:id,entityId:opts.entityId,expectedVersion:opts.version,newPosition:input.value.trim(),comment:note.value.trim(),requestId:req});}
    catch(err){
      const status=err?.response?.status;uncertain=!status||status>=500;stale=status===409||status===403;
      msg.textContent=uncertain?'Ответ не получен. Нажмите повторно для того же запроса: второй перевод не создастся.':status===409?'Карточка изменилась. Закройте форму и откройте заново.':status===403?'Недостаточно действующих прав.':'Не удалось сохранить перевод. Проверьте данные.';
      busy=false;input.readOnly=uncertain;note.readOnly=uncertain;cancel.disabled=false;close.disabled=false;refresh();return;
    }
    m.remove();try{await hReload();if(card.isConnected){card.__transferHistoryOpen=true;hRenderEmp(card,id);}hToast('Перевод зарегистрирован');}catch{hToast('Перевод сохранён. Обновите страницу для нового состояния.');}
  };input.focus();
}
async function hTransferWire(card,box,id){
  const area=box.querySelector('[data-transfer-section]');if(!area)return;
  const role=ctx.api.auth?.role,token=hToken();
  const valid=()=>area.isConnected&&role===ctx.api.auth?.role&&token===hToken()&&hTransferView();
  const history=area.querySelector('[data-transfer-history]'),target=area.querySelector('[data-transfer-list]');
  let loading=false,loaded=false;
  const show=async()=>{
    card.__transferHistoryOpen=!target.hidden;history.textContent=target.hidden?'Показать':'Скрыть';history.setAttribute('aria-expanded',String(!target.hidden));
    if(target.hidden||loading||loaded)return;
    loading=true;target.textContent='Загрузка…';
    try{const r=await hTransferApi('history',id);if(!valid())return;target.innerHTML=hTransferHistoryList(r);loaded=true;}
    catch{if(valid())target.textContent='Не удалось загрузить историю. Закройте и откройте её повторно.';}finally{loading=false;}
  };
  history.onclick=()=>{target.hidden=!target.hidden;show();};if(card.__transferHistoryOpen){target.hidden=false;show();}
  if(card.__edit || !hTransferCan())return;
  const action=document.createElement('button');action.type='button';action.className='hr-btn sm';action.textContent='Перевести на новую должность';action.setAttribute('data-transfer-open','');action.disabled=true;
  const h=box.querySelector('[data-sec="main"] .hr-sec-t');if(!h)return;h.insertBefore(action,h.querySelector('button')||null);
  const hint=document.createElement('div');hint.className='hr-hint';hint.style.marginTop='6px';h.parentElement.append(hint);
  try{
    const opts=await hTransferApi('options',id);if(!valid())return;
    if(opts?.allowTransfer){action.disabled=false;action.onclick=()=>{if(valid())hTransferModal(card,id,opts);};}
    else{hint.textContent=opts?.reason||'Перевод недоступен';action.title=hint.textContent;}
  }catch{if(valid()){hint.textContent='Сервис кадровых переводов недоступен';action.title=hint.textContent;}}
}

// ---------- карточка сотрудника: всё о человеке в одном окне ----------
function hOpenEmp(id) {
  if (!hHasHr()) return;
  const e = hEmp(id);
  if (!e) { hToast('Сотрудник не найден'); return; }
  const m = hModal('<div data-hr-emp></div>', true);
  m.__edit = '';
  hRenderEmp(m, id);
}
function hRenderEmp(m, id) {
  const e = hEmp(id), can = hCan(), canView = HR_MODE === 'hr' && hHrEditor() && hHasHr(), p = hPriv(id) || {}, box = m.querySelector('[data-hr-emp]'), t = hToday(), y = new Date().getFullYear();
  const staff = (e.employment_type || 'staff') === 'staff', ed = m.__edit;
  const fileList = e.employment_type === 'self' ? HR_FILE_DOCS_SELF : staff ? HR_FILE_DOCS : ['Договор с внештатным сотрудником', 'Копия паспорта', 'СНИЛС и ИНН', 'Согласие на обработку персональных данных'];
  const H_FILE = [['file_docs', 'Есть в личном деле', 'multi', fileList]];
  const sec = function(key, title, spec, rec, full, view) {
    const editing = ed === key;
    return '<div class="hr-sec' + (full || editing ? ' full' : '') + '" data-sec="' + key + '"><div class="hr-sec-t">' + title
      + (can && spec ? (editing ? '' : '<button class="hr-btn sm" data-edit="' + key + '">Изменить</button>') : '') + '</div>'
      + (editing ? hForm(spec, rec) + '<div class="hr-actions"><button class="hr-btn pri" data-secsave="' + key + '">Сохранить</button><button class="hr-btn" data-edit="">Отмена</button></div>'
        : (view || hKv(spec, rec))) + '</div>';
  };
  const lines = function(arr, empty) { return arr.length ? '<div class="hr-lines">' + arr.join('') + '</div>' : '<div class="hr-hint">' + empty + '</div>'; };
  // основное: полное ФИО первой строкой; HR видит все поля (пустые — прочерком, чтобы было видно, что не заполнено), остальные — справочник
  const PUBLIC = ['position', 'department', 'legal_entity_id', 'extra_le_ids', 'object_name', 'phone', 'email', 'work_schedule', 'birthday'];   // справочник для всех
  const fio = [e.last_name, e.first_name, e.middle_name].filter(Boolean).join(' ') || e.full_name;
  const mainView = hKv([['__fio', 'ФИО', 'text']].concat(H_MAIN.filter(function(f) {
      if (HR_MODE !== 'hr') return PUBLIC.indexOf(f[0]) !== -1 && (e[f[0]] || f[0] === 'phone') && !(Array.isArray(e[f[0]]) && !e[f[0]].length);
      return ['note', 'last_name', 'first_name', 'middle_name'].indexOf(f[0]) === -1 && !(f[0] === 'contract_until' && staff) && !(f[0] === 'fired_on' && e.status !== 'fired' && !e.fired_on);
    })), Object.assign({}, e, { __fio: fio }))
    + (e.note && HR_MODE === 'hr' ? '<div class="hr-hint" style="white-space:pre-wrap;margin-top:8px;">' + hEsc(e.note) + '</div>' : '');
  // отпуска
  // вся история отпусков за время работы — по годам, новые сверху; у каждого года — сколько дней ежегодного использовано
  const vacs = hr.d.vacs.filter(function(v) { return Number(v.employee_id) === e.id; }).sort(function(a, b) { return hD(b.start_date).localeCompare(hD(a.start_date)); });
  const vacLine = function(v) { return '<div data-rec="vac:' + v.id + '"><span>' + hDate(v.start_date) + ' – ' + hDate(v.end_date) + ' · ' + hVacDays(v) + ' дн.' + (hVacCls(v) !== 'sched' ? ' · ' + hEsc(hVacCls(v) === 'other' ? v.kind : HR_VAC_CLS[hVacCls(v)]) : '') + '</span><span class="hr-chip' + (v.status === 'ordered' ? ' blue' : '') + '">' + hEsc(HR_VAC_ST[v.status] || '') + '</span></div>'; };
  const bal = staff && HR_MODE === 'hr' ? hVacBalance(e) : null;
  // отпуска группируются по рабочим годам от даты приёма (без даты — по календарным); долг за рабочий год = начислено за него − ежегодный отпуск, начатый в нём (до сегодня)
  const today = hToday(), groups = {};
  const wyOf = function(d) { if (!e.hired_on || hD(d) < hD(e.hired_on)) return 'c' + hD(d).slice(0, 4); let k = 0; while (hAddM(e.hired_on, 12 * (k + 1)) <= hD(d)) k++; return k; };
  vacs.forEach(function(v) { const k = wyOf(v.start_date); (groups[k] = groups[k] || []).push(v); });
  if (bal) bal.years.forEach(function(w, k) { groups[k] = groups[k] || []; });
  const keys = Object.keys(groups).sort(function(a, b) { const na = a[0] === 'c' ? +a.slice(1) * 1e4 : +a, nb = b[0] === 'c' ? +b.slice(1) * 1e4 : +b; return a[0] === b[0] ? nb - na : (a[0] === 'c' ? 1 : -1); });
  const used = function(list, upTo) { return list.reduce(function(n, v) { return n + (hVacDeducts(v) && (!upTo || hD(v.start_date) <= upTo) ? hVacDays(v) : 0); }, 0); };
  const balView = !staff || HR_MODE !== 'hr' ? '' : '<div style="margin:0 0 6px;font-size:13.5px;">' + (bal && bal.left < 0 ? 'Взято авансом: <b>' + hN2(-bal.left) + ' дн.' : 'Компания должна: <b>' + (bal ? hN2(bal.left) + ' дн.' : '— <span class="hr-hint">нет даты приёма</span>')) + '</b>'
    + ' <span class="hr-hint">· норма ' + (e.vacation_days || 28) + ' дн. в год' + (can ? ' <a data-vdays style="color:#1c2d58;cursor:pointer;">✎ изменить</a>' : '') + '</span></div>';
  const vacView = balView
    + (keys.length ? keys.map(function(k) {
        const list = groups[k], cal = k[0] === 'c';
        const from = cal ? '' : hAddM(e.hired_on, 12 * k), to = cal ? '' : hIso(new Date(new Date(hAddM(e.hired_on, 12 * (+k + 1)) + 'T00:00:00') - 86400000));
        const w = !cal && bal ? bal.years[+k] : null, d = w ? hR2(w.acc - used(list, today)) : 0;
        return '<div style="margin:10px 0 4px;font-weight:600;font-size:13.5px;">' + (cal ? k.slice(1) : hDate(from) + ' – ' + hDate(to)) + ' <span class="hr-hint" style="font-weight:400;">· ежегодного ' + used(list) + ' дн.'
          + (w ? (d > 0 ? ' · долг ' + hN2(d) + ' дн.' : d < 0 ? ' · сверх начисленного ' + hN2(-d) + ' дн.' : '') : '') + '</span></div>'
          + lines(list.map(vacLine), '');
      }).join('') : lines([], 'Отпусков нет'))
    + (can ? '<div class="hr-actions" style="margin-top:8px;"><button class="hr-btn sm" data-newvac><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Отпуск</button></div>' : '');
  const sick = can && hr.d.sick;
  const sickView = sick ? lines(sick.filter(function(v) { return Number(v.employee_id) === e.id; }).reverse().map(function(v) {
    return '<div data-rec="sick:' + v.id + '"><span>' + hDate(v.start_date) + ' – ' + hDate(v.end_date) + ' · ' + hSickDays(v) + ' дн.</span><span class="hr-chip">' + hEsc(HR_SICK_TYPES[v.leave_type] || 'Вид не указан') + '</span></div>';
  }), 'Больничных нет')
    + '<div class="hr-actions" style="margin-top:8px;"><button class="hr-btn sm" data-newsick><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Больничный</button></div>' : '';
  // охрана труда
  const so = hSout(e.sout_id);
  const otView = (staff ? lines(HR_SAFETY.map(function(k) {
      const r = hSafetyLast(e.id, k[0]), s = r ? hDue(r.next_on) : 'none';
      return '<div data-rec="cell:' + k[0] + '"><span>' + hEsc(k[0]) + '</span><span class="hr-' + s + '">' + (r ? (r.next_on ? 'до ' + hDate(r.next_on) : '✓ ' + hDate(r.done_on)) : 'нет записи') + '</span></div>';
    }), '') : '<div class="hr-hint">Для внештатных и самозанятых инструктажи не ведутся.</div>')
    + '<div class="hr-hint" style="margin-top:8px;">СОУТ: ' + (so ? hEsc(so.workplace) + (so.work_class ? ' — класс <span class="hr-cls" style="background:' + HR_SOUT_CLS[so.work_class] + '22;color:' + HR_SOUT_CLS[so.work_class] + ';">' + hEsc(so.work_class) + '</span>' : '') : 'рабочее место не указано') + '</div>';
  // документы (ЛНА)
  const lnas = hr.d.lna.filter(function(l) { return l.need_ack && hLnaFor(l).some(function(x) { return x.id === e.id; }); });
  const lnaView = lines(lnas.map(function(l) {
    const a = (l.acks || {})[e.id];
    return '<div><span>' + hEsc(l.title) + '</span>' + (a ? '<span class="hr-ok">✓ ' + hDate(a) + '</span>' : '<span class="hr-late">не ознакомлен</span>' + (can ? ' <input type="date" data-ackd="' + l.id + '" value="' + hToday() + '" title="Дата ознакомления" style="font-size:12px;padding:1px 4px;"> <button class="hr-btn sm" data-ack="' + l.id + '">Ознакомлен</button>' : '')) + '</div>';
  }), staff ? 'Документов для ознакомления нет' : 'Не требуется');
  // мероприятия и задачи
  const evs = hr.d.events.filter(function(x) { return (x.participants || []).indexOf(e.id) !== -1; });
  const evView = lines(evs.slice(0, 10).map(function(x) { return '<div data-rec="ev:' + x.id + '"><span>' + hEsc(x.title) + '</span><span class="hr-hint">' + hDate(x.event_date) + '</span></div>'; }), 'Пока не участвовал(а)');
  const tasks = hr.d.tasks.filter(function(x) { return (e.user_id && Number(x.executor_id) === Number(e.user_id)) || (x.executor_name && x.executor_name === e.full_name) || Number(x.employee_id) === e.id; });
  const taskView = lines(tasks.slice(0, 8).map(function(x) { return '<div data-task="' + x.id + '"><span>' + hEsc(x.title) + '</span><span class="' + (x.due_date && hD(x.due_date) < t ? 'hr-late' : 'hr-hint') + '">' + (x.due_date ? 'срок ' + hDate(x.due_date) : '') + '</span></div>'; }), 'Открытых задач нет')
    + '<div class="hr-actions" style="margin-top:8px;"><a class="hr-btn sm" href="' + HR_TASKS_PAGE + '?new=' + (e.user_id ? 'u' + e.user_id : 'e' + e.id) + '">Поставить задачу</a>' + (can ? '<a class="hr-btn sm" href="' + HR_TASKS_PAGE + '?new=hr:' + e.id + '"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Кадровая задача</a>' : '') + '</div>';
  const milView = p.mil_status === 'liable' ? hKv(H_MIL.filter(function(f) { return p[f[0]] || f[0] === 'mil_office' || f[0] === 'mil_vus'; }), p) : hKv(H_MIL.slice(0, 1), p);
  const prog = hr.d.progs.find(function(x) { return x.id === Number(p.program_id); });
  const motView = '<div class="hr-kv"><div class="k">Программа</div><div class="v">' + (prog ? '<a class="hr-link" data-rec="prog:' + prog.id + '" style="color:#1c2d58;cursor:pointer;">' + hEsc(prog.title) + '</a>' : '<span class="hr-none">—</span>') + '</div>'
    + '<div class="k">Мотивация</div><div class="v">' + (p.motivation ? hEsc(p.motivation) : '<span class="hr-none">—</span>') + '</div></div>';
  const cand = hr.d.cands.find(function(c) { return Number(c.employee_id) === e.id; });
  const wpFilled = H_WP.filter(function(f) { return p[f[0]]; });
  const wpView = (wpFilled.length ? hKv(wpFilled, p) + (p.wp_reviewed_on ? '<div class="hr-hint">обновлён ' + hDate(p.wp_reviewed_on) + '</div>' : '') : '<div class="hr-hint">Не заполнен.</div>')
    + (cand && cand.comp_scores && Object.keys(cand.comp_scores).length ? '<div class="hr-hint" style="margin-top:8px;"><b style="color:#3a4256;">На собеседовании' + (cand.interview_on ? ' ' + hDate(cand.interview_on) : '') + ':</b> '
      + HR_COMPS.filter(function(k) { return cand.comp_scores[k]; }).map(function(k) { return hEsc(k) + ' ' + cand.comp_scores[k]; }).join(' · ') + (cand.note ? '<div style="white-space:pre-wrap;">' + hEsc(cand.note) + '</div>' : '') + '</div>' : '')
    + '<div class="hr-hint" style="margin-top:8px;">Только факты о работе: без здоровья, личной жизни и оценок характера. Сотрудник вправе запросить и прочитать эту запись.</div>';
  // доли в юрлицах: сейчас и вышел
  const ownList = (hr.d.owners || []).filter(function(o) { return o.owner_kind === 'emp' && Number(o.employee_id) === e.id; });
  const ownView = ownList.length ? lines(ownList.map(function(o) {
    const l = hLe(o.legal_entity_id), now = hOwnNow(o);
    return '<div data-rec="own:' + o.id + '"><span' + (now ? '' : ' class="hr-none"') + '>' + hEsc(l ? l.name : '?') + (now ? (hIsDirector(l, o) ? ' · он же руководитель' : '') : ' · вышел ' + hDate(o.until_on)) + '</span><b' + (now ? '' : ' class="hr-none"') + '>' + hPct(o.share_pct) + '</b></div>';
  }), '') : '';
  const v = hVacNow(e), sen = hSeniority(e);
  box.innerHTML = '<div class="hr-box-h">' + hAva(e.full_name) + '<div class="hr-box-t">' + hEsc([e.last_name, e.first_name, e.middle_name].filter(Boolean).join(' ') || e.full_name)
    + '<small>' + hEsc([e.position, e.department].filter(Boolean).join(' · ') || '—') + '</small>'
    + '<div class="hr-chips" style="margin-top:6px;">' + hLes(e).map(hLe).filter(Boolean).map(function(l) { return '<span class="hr-chip blue">' + hEsc(l.name) + '</span>'; }).join('')
    + (e.rate && e.rate !== '1' ? '<span class="hr-chip">' + hEsc(e.rate) + ' ставки</span>' : '') + (e.object_name ? '<span class="hr-chip">' + hEsc(e.object_name) + '</span>' : '') + '<span class="hr-chip' + (staff ? '' : ' purple') + '">' + HR_EMP_TYPE[e.employment_type || 'staff'] + '</span>'
    + (e.status === 'fired' ? '<span class="hr-chip">уволен ' + hDate(e.fired_on) + '</span>' : v ? '<span class="hr-chip green">в отпуске до ' + hDate(v.end_date) + '</span>' : '<span class="hr-chip green">работает</span>')
    + (sen ? '<span class="hr-chip">стаж ' + sen + '</span>' : '')
    + (e.phone ? '<a class="hr-chip" style="text-decoration:none;" href="tel:' + hEsc(String(e.phone).replace(/[^\d+]/g, '')) + '">' + hEsc(e.phone) + '</a>' : '')
    + (e.email ? '<a class="hr-chip" style="text-decoration:none;" href="mailto:' + hEsc(e.email) + '">' + hEsc(e.email) + '</a>' : '') + '</div>'
    + (e.status !== 'fired' ? '<div style="margin-top:8px;">' + hContacts(e, true) + '</div>' : '')
    + (function() {
        const b = hBoss(e), d = hDepByName(e.department);
        return b || d ? '<div class="hr-hint" style="margin-top:8px;">' + (d ? 'Отдел: <a data-dep="' + d.id + '" class="hr-link">' + hEsc(d.name) + '</a>' : '') + (b ? (d ? ' · ' : '') + 'Руководитель: <a data-emp="' + b.id + '" class="hr-link">' + hEsc(b.full_name) + '</a>' : '') + '</div>' : '';
      })()
    + '</div><button class="hr-x">✕</button></div>'
    + '<div class="hr-box-b"><div class="hr-secs">'
    + (!hDirectorAccount() && document.documentElement.classList.contains('crm-admin') ? '<div class="hr-sec full" style="padding:0;border:none;">' + crmAccountBox(e, e.user_id ? (hr.d.users || []).find(function(x) { return x.id === Number(e.user_id); }) : null) + '</div>' : '')
    + (HR_MODE !== 'hr' && hHasHr() ? '<div class="hr-sec full" style="background:#e9edf5;border-color:#dde5f3;">Кадровые данные (отпуска, охрана труда, воинский учёт, личное дело) — <a href="' + HR_DASH_PAGE + '?open=emp:' + e.id + '" style="color:#1c2d58;">открыть в дашборде HR →</a></div>' : '')
    + sec('main', HR_MODE === 'hr' ? 'Основное' : 'Контакты и работа', H_MAIN, e, false, mainView)
    + sec('vac', 'Отпуска', null, null, false, vacView)
    + (sick ? sec('sick', 'Больничные', null, null, false, sickView) : '')
    + (canView ? sec('mot', 'Мотивация', H_MOT, p, false, motView) : '')
    + (canView ? sec('wp', 'Рабочий профиль <span class="hr-lock">🔒 доступно уполномоченным ролям</span>', H_WP, p, true, wpView) : '')
    + (HR_MODE === 'hr' ? sec('ot', 'Охрана труда и СОУТ', null, null, false, otView) : '')
    + (canView ? sec('mil', 'Воинский учёт', H_MIL, p, false, milView) : '')
    + (canView ? sec('pers', 'Личные данные <span class="hr-lock">🔒 доступно уполномоченным ролям</span>', H_PERSONAL, p) : '')
    + (canView ? sec('file', 'Личное дело', H_FILE, p, true, hFileDocsView(e, p, fileList)) : '')
    + (HR_MODE === 'hr' ? sec('lna', 'Ознакомление с документами', null, null, false, lnaView) + sec('ev', 'Мероприятия', null, null, false, evView) : '')
    + (HR_MODE === 'hr' && ownView ? sec('own', 'Учредитель юрлиц', null, null, false, ownView) : '')
    + sec('tasks', 'Задачи', null, null, true, taskView)
    + (hTransferView() ? hTransferSection() : '')
    + '</div></div>';
  if(hTransferView()) hTransferWire(m,box,id);
  // события карточки
  const back = function() { if (document.body.contains(m)) hRenderEmp(m, id); };
  const ns = box.querySelector('[data-newsick]');
  if (ns) ns.addEventListener('click', function() { hOpenSick(null, { employee_id: e.id }, back); });
  box.querySelectorAll('.hr-box-h [data-emp]').forEach(function(a) { a.addEventListener('click', function() { m.remove(); hOpenEmp(Number(a.getAttribute('data-emp'))); }); });
  box.querySelectorAll('.hr-box-h [data-dep]').forEach(function(a) { a.addEventListener('click', function() { m.remove(); hOpenDept(Number(a.getAttribute('data-dep'))); }); });
  box.querySelectorAll('[data-edit]').forEach(function(b) { b.addEventListener('click', function() { m.__edit = b.getAttribute('data-edit'); hRenderEmp(m, id); }); });
  box.querySelectorAll('[data-secsave]').forEach(function(b) {
    b.addEventListener('click', async function() {
      const key = b.getAttribute('data-secsave'), spec = { main: H_MAIN, mot: H_MOT, wp: H_WP, mil: H_MIL, pers: H_PERSONAL, file: H_FILE }[key];
      let vals = hRead(box.querySelector('[data-sec="' + key + '"]'), spec);
      if (typeof vals === 'string') { hToast(vals); return; }
      if (key === 'wp') {
        if ((vals.wp_assessment || vals.wp_assessment_result) && !vals.wp_consent_on) { hToast('Результат формальной оценки — только с письменным согласием сотрудника: укажите дату согласия'); return; }
        vals.wp_reviewed_on = hToday();
      }
      b.disabled = true;
      try {
        if (key === 'main') await ctx.api.resource('crm_employees').update({ filterByTk: id, values: hEmpVals(vals) });
        else if (hPriv(id)) await ctx.api.resource('crm_hr_private').update({ filterByTk: hPriv(id).id, values: vals });
        else { vals.employee_id = id; await ctx.api.resource('crm_hr_private').create({ values: vals }); }
        m.__edit = '';
        await hReload(); hRenderEmp(m, id); hToast('Сохранено');
      } catch (err) { hToast('Не удалось сохранить'); b.disabled = false; }
    });
  });
  box.querySelectorAll('[data-ack]').forEach(function(b) {
    b.addEventListener('click', async function() {
      const l = hr.d.lna.find(function(x) { return x.id === Number(b.getAttribute('data-ack')); });
      const d = box.querySelector('[data-ackd="' + l.id + '"]');
      const acks = Object.assign({}, l.acks || {}); acks[id] = (d && d.value) || t;
      try { await ctx.api.resource('crm_lna').update({ filterByTk: l.id, values: { acks: acks } }); await hReload(); hRenderEmp(m, id); } catch (err) { hToast('Не удалось сохранить'); }
    });
  });
  box.querySelectorAll('[data-rec]').forEach(function(r) {
    r.addEventListener('click', function() {
      const k = r.getAttribute('data-rec'), i = k.indexOf(':'), typ = k.slice(0, i), val = k.slice(i + 1);
      if (typ === 'vac') { if (can) hOpenVac(hr.d.vacs.find(function(x) { return x.id === Number(val); }), null, back); }
      else if (typ === 'sick' && sick) hOpenSick(sick.find(function(x) { return x.id === Number(val); }), null, back);
      else if (typ === 'cell') { if (can) hOpenSafetyCell(id, val, back); }
      else if (typ === 'ev') { if (can) hOpenEvent(hr.d.events.find(function(x) { return x.id === Number(val); }), back); }
      else if (typ === 'own') { if (can) hOpenOwn(hr.d.owners.find(function(x) { return x.id === Number(val); }), null, back); }
      else if (typ === 'prog') hOpenProg(hr.d.progs.find(function(x) { return x.id === Number(val); }));
    });
  });
  box.querySelectorAll('[data-task]').forEach(function(r) { r.addEventListener('click', function() { location.href = HR_TASKS_PAGE + '?open=task:' + r.getAttribute('data-task'); }); });
  box.querySelectorAll('[data-fdoc]').forEach(function(inp) {
    inp.addEventListener('change', async function(ev) {
      const files = Array.prototype.slice.call(ev.target.files || []), doc = inp.getAttribute('data-fdoc'); ev.target.value = '';
      if (!files.length) return;
      const n = await hAttach(files, 'emp', id, doc, m);
      const pr = hPriv(id), docs = ((pr && pr.file_docs) || []).slice();
      if (n && docs.indexOf(doc) === -1) {   // загруженный документ — отмечен в личном деле
        docs.push(doc);
        try { if (pr) await ctx.api.resource('crm_hr_private').update({ filterByTk: pr.id, values: { file_docs: docs } }); else await ctx.api.resource('crm_hr_private').create({ values: { employee_id: id, file_docs: docs } }); } catch (err) { /* файл уже загружен */ }
      }
      await hReload(); hRenderEmp(m, id); if (n) hToast('Загружено: ' + doc);
    });
  });
  box.querySelectorAll('[data-fdel-emp]').forEach(function(b) {
    b.addEventListener('click', async function() {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Открепить?'; return; }
      try { await ctx.api.resource('crm_hr_files').destroy({ filterByTk: Number(b.getAttribute('data-fdel-emp')) }); await hLoadFiles(); hRenderEmp(m, id); } catch (err) { hToast('Не удалось открепить'); }
    });
  });
  if (can) hWireFiles(m, 'emp', function() { return id; });
  const vd = box.querySelector('[data-vdays]');
  if (vd) vd.addEventListener('click', function() { hEditVacDays(hEmp(id), function() { hRenderEmp(m, id); }); });
  const nv = box.querySelector('[data-newvac]');
  if (nv) nv.addEventListener('click', function() { hOpenVac(null, { employee_id: id }, function() { hRenderEmp(m, id); }); });
}

// ---------- отпуска ----------
const HR_RU_HOLIDAYS = [['01-01','Новогодние каникулы'],['01-02','Новогодние каникулы'],['01-03','Новогодние каникулы'],['01-04','Новогодние каникулы'],['01-05','Новогодние каникулы'],['01-06','Новогодние каникулы'],['01-07','Рождество Христово'],['01-08','Новогодние каникулы'],['02-23','День защитника Отечества'],['03-08','Международный женский день'],['05-01','Праздник Весны и Труда'],['05-09','День Победы'],['06-12','День России'],['11-04','День народного единства']];
function hRuHolidays(year) { return HR_RU_HOLIDAYS.map(function(x) { return { date: year + '-' + x[0], name: x[1] }; }); }
function hVacDays(v) {
  const start = hD(v.start_date), end = hD(v.end_date);
  if (!start || !end) return Number(v.days) || 0;
  const days = hDays(start, end) + 1;
  if (days <= 0 || (v.kind && v.kind !== HR_VAC_KINDS[0])) return Math.max(0, days);
  let holidays = 0;
  for (let y = Number(start.slice(0, 4)); y <= Number(end.slice(0, 4)); y++) hRuHolidays(y).forEach(function(h) { if (h.date >= start && h.date <= end) holidays++; });
  return days - holidays;
}
// норма ежегодного отпуска сотрудника (28 по ТК; больше — ненормированный день, северные, вредность)
function hEditVacDays(e, after) {
  const m = hModal('<div class="hr-box-h"><div class="hr-box-t">Дней отпуска в год — ' + hEsc(e.full_name) + '</div><button class="hr-x">✕</button></div><div class="hr-box-b">'
    + '<div class="hr-hint" style="margin-bottom:8px;">По закону — 28 календарных дней; больше — за ненормированный день, вредные условия и т. п.</div>'
    + '<input type="number" min="0" max="365" step="1" data-n value="' + (Number(e.vacation_days) || 28) + '" style="width:120px;font-size:16px;padding:6px 10px;">'
    + '<div class="hr-actions"><button class="hr-btn pri" data-ok>Сохранить</button><button class="hr-btn hr-x">Отмена</button></div></div>');
  const inp = m.querySelector('[data-n]'); inp.focus(); inp.select();
  const save = async function() {
    const n = Math.round(Number(inp.value));
    if (!(n >= 0 && n <= 365)) { hToast('Укажите число дней от 0 до 365'); return; }
    try { await ctx.api.resource('crm_employees').update({ filterByTk: e.id, values: { vacation_days: n } }); m.remove(); await hReload(); hToast('Сохранено'); if (after) after(); }
    catch (err) { hToast('Не удалось сохранить'); }
  };
  m.querySelector('[data-ok]').addEventListener('click', save);
  inp.addEventListener('keydown', function(ev) { if (ev.key === 'Enter') save(); });
}
function hOpenVac(v, preset, after) {
  if (!hCan()) { if (v) hOpenEmp(v.employee_id); return; }
  hEdit({ coll: 'crm_vacations', rec: v, files: 'vac', preset: Object.assign({ kind: HR_VAC_KINDS[0], status: 'plan' }, preset || {}), spec: H_VAC,
    title: v ? 'Отпуск: ' + ((hEmp(v.employee_id) || {}).full_name || '') : 'Новый отпуск',
    extra: function() { return '<div class="hr-hint" data-vd style="margin-top:8px;"></div>'; },
    wire: function(m) {
      const upd = function() {
        const s = m.querySelector('[data-v="start_date"]').value, en = m.querySelector('[data-v="end_date"]').value, e = hEmp(m.querySelector('[data-v="employee_id"]').value), kind = m.querySelector('[data-v="kind"]').value;
        const n = s && en ? hVacDays({ start_date: s, end_date: en, kind: kind }) : 0;
        m.querySelector('[data-vd]').innerHTML = n > 0 ? n + ' ' + hNoun(n, 'день к списанию', 'дня к списанию', 'дней к списанию') + (kind === HR_VAC_KINDS[0] ? ' · федеральные праздничные дни исключены' : '') + (e ? ' · осталось у сотрудника в ' + s.slice(0, 4) + ': ' + hVacLeft(e, s.slice(0, 4)) + ' дн. (до этого отпуска)' : '') : '';
      };
      const sch = function() { m.querySelector('[data-fk="in_schedule"]').style.display = m.querySelector('[data-v="kind"]').value === HR_VAC_KINDS[0] ? '' : 'none'; };
      m.querySelectorAll('[data-v]').forEach(function(x) { x.addEventListener('change', upd); x.addEventListener('change', sch); });
      upd(); sch();
    },
    prepare: function(vals) {
      if (vals.end_date < vals.start_date) return 'Окончание раньше начала';
      vals.days = hVacDays(vals);
      if (vals.kind === HR_VAC_KINDS[0] && !vals.days) return 'Период целиком состоит из нерабочих праздничных дней';
      // график на год утверждается до 17 декабря: отпуск текущего года, добавленный сейчас, — скорее всего внеплановый
      if (vals.kind !== HR_VAC_KINDS[0]) vals.in_schedule = null;
      else if (!vals.in_schedule) vals.in_schedule = Number(vals.start_date.slice(0, 4)) > new Date().getFullYear() ? 'yes' : 'no';
      const clash = hr.d.vacs.find(function(x) { return Number(x.employee_id) === Number(vals.employee_id) && (!v || x.id !== v.id) && hD(x.start_date) <= vals.end_date && hD(x.end_date) >= vals.start_date; });
      if (clash) return 'Пересекается с отпуском ' + hDate(clash.start_date) + ' – ' + hDate(clash.end_date);
      return vals;
    }, after: after });
}
function hRenderVac() {
  const box = hBody();
  if (!hHrRead()) { hRenderVacCalendar(box); return; }
  box.innerHTML = '<div class="hr-tabs" role="group" aria-label="Разделы справочника">' + [['calendar', 'Календарь'], ['files', 'PDF по отделам']].map(function(v) {
    return '<button type="button" class="hr-tab' + (hr.vacView === v[0] ? ' on' : '') + '" data-vac-view="' + v[0] + '">' + v[1] + '</button>';
  }).join('') + '</div><div data-vac-body></div>';
  const panel = box.querySelector('[data-vac-body]');
  if (hr.vacView === 'files') hRenderVacPdfs(panel); else hRenderVacCalendar(panel);
}
function hFilterVacPdfs() {
  const box = hRoot().querySelector('[data-files="vac_schedule"]');
  if (!box) return;
  const q = hr.vacPdfQ.trim().toLocaleLowerCase('ru');
  box.querySelector('[data-flist]').querySelectorAll(':scope > div').forEach(function(row) {
    row.style.display = row.textContent.toLocaleLowerCase('ru').indexOf(q) === -1 ? 'none' : '';
  });
}
function hRenderVacPdfs(box) {
  HR_DOC_KINDS.vac_schedule = ['Общий график'].concat(hr.d.depts.map(function(d) { return d.name; }))
    .filter(function(v, i, a) { return v && a.indexOf(v) === i; });
  box.innerHTML = '<div class="hr-bar"><button class="hr-btn sm" data-act="year" data-d="-1" aria-label="Предыдущий год">←</button><b>' + hr.year + '</b>'
    + '<button class="hr-btn sm" data-act="year" data-d="1" aria-label="Следующий год">→</button>'
    + '<input type="text" data-f="vacPdfQ" aria-label="Поиск PDF по имени файла или отделу" placeholder="Файл или отдел" value="' + hEsc(hr.vacPdfQ) + '"></div>'
    + '<div class="hr-hint">Графики отпусков за ' + hr.year + ' год. Выберите отдел и прикрепите PDF. Нажмите на имя файла, чтобы открыть.</div>'
    + '<div class="hr-card hr-vac-pdfs">' + hFilesBox('vac_schedule', hr.year) + '</div>';
  const year = hr.year;
  hWireFiles(box, 'vac_schedule', function() { return year; }, hFilterVacPdfs);
  hFilterVacPdfs();
}

function hSickDays(v) { return hDays(v.start_date, v.end_date) + 1; }
function hSickYear(y) {
  return (hr.d.sick || []).filter(function(v) { return hD(v.start_date) <= y + '-12-31' && hD(v.end_date) >= y + '-01-01'; });
}
const HR_SICK_TYPES = { official: 'Официальный', unofficial: 'Неофициальный' };
const HR_SICK_FILE_LIMIT = 4 * 1024 * 1024;
function hWireSickFiles(m, record) {
  const input = m.querySelector('[data-sick-upload]'), list = m.querySelector('[data-sick-files]');
  const files = ctx.api.resource('crm_sick_leave_files'), browser = document.defaultView;
  const load = async function() {
    const rows = hRows(await files.list({ paginate: false, filter: { sick_leave_id: record.id }, fields: ['id', 'name'] }));
    list.innerHTML = rows.map(function(f) {
      return '<div><button type="button" class="hr-btn sm" data-sick-download="' + f.id + '">' + hEsc(f.name) + '</button>'
        + (hCan() ? '<button type="button" class="hr-fdel" data-sick-remove="' + f.id + '" aria-label="Удалить вложение">✕</button>' : '') + '</div>';
    }).join('') || '<div class="hr-hint">Файлов нет</div>';
  };
  load().catch(function() { list.textContent = 'Не удалось загрузить список файлов'; });
  input?.addEventListener('change', async function() {
    const selected = Array.from(input.files || []);
    input.value = ''; input.disabled = true;
    try {
      for (const file of selected) {
        if (!file.size || file.size > HR_SICK_FILE_LIMIT) { hToast('Файл должен быть не больше 4 МБ: ' + file.name); continue; }
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
        await files.create({ values: { sick_leave_id: record.id, name: file.name, content: browser.btoa(binary) } });
      }
    } catch (e) { hToast('Не удалось прикрепить файл'); }
    finally {
      input.disabled = false;
      await load().catch(function() { list.textContent = 'Не удалось обновить список файлов'; });
    }
  });
  list.addEventListener('click', async function(e) {
    const button = e.target.closest('button');
    if (!button) return;
    const id = Number(button.dataset.sickDownload || button.dataset.sickRemove);
    if (!id) return;
    try {
      if (button.dataset.sickRemove) {
        if (!button.dataset.sure) { button.dataset.sure = '1'; button.textContent = 'Удалить?'; return; }
        await files.destroy({ filterByTk: id }); await load(); return;
      }
      const file = hRows(await files.get({ filterByTk: id, fields: ['name', 'content'] }))[0];
      const bytes = Uint8Array.from(browser.atob(file.content), function(c) { return c.charCodeAt(0); });
      const link = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
      link.href = url; link.download = file.name;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(function() { URL.revokeObjectURL(url); }, 60000);
    } catch (err) { hToast('Не удалось выполнить действие с файлом'); }
  });
}
function hOpenSick(v, preset, after) {
  if (!hHrRead() || !hr.d.sick) return;
  if (!hCan()) {
    if (!v) return;
    const spec = [['employee_id','Сотрудник','select',hEmpOpts],['leave_type','Вид больничного','select',HR_SICK_TYPES],['start_date','С','date'],['end_date','По','date'],['document_no','Номер больничного','text'],['note','Заметки','textarea']];
    const m = hModal('<div class="hr-box-h"><div class="hr-box-t">Больничный</div><button class="hr-x">✕</button></div><div class="hr-box-b">' + hForm(spec,v) + '<div class="hr-files"><b>Вложения</b><div class="hr-lines" data-sick-files></div></div></div>');
    m.querySelectorAll('input,select,textarea').forEach(n => n.disabled = true); hWireSickFiles(m,v); return;
  }
  hEdit({ coll: 'crm_sick_leaves', rec: v, preset: preset, title: v ? 'Больничный: ' + ((hEmp(v.employee_id) || {}).full_name || '') : 'Новый больничный',
    spec: [['employee_id', 'Сотрудник', 'select', hEmpOpts, 1], ['leave_type', 'Вид больничного', 'select', HR_SICK_TYPES, 1], ['start_date', 'С', 'date', null, 1], ['end_date', 'По (включительно)', 'date', null, 1],
      ['document_no', 'Номер больничного', 'text'], ['note', 'Заметки', 'textarea']],
    extra: function() { return v ? '<div class="hr-files"><div class="hr-files-h"><b>Вложения</b><label class="hr-btn sm">Прикрепить<input type="file" multiple data-sick-upload hidden></label></div><div class="hr-lines" data-sick-files></div><div class="hr-hint">Необязательно, до 4 МБ на файл</div></div>' : '<div class="hr-hint">После сохранения можно прикрепить файлы.</div>'; },
    wire: function(m) { if (v) hWireSickFiles(m, v); },
    after: function(saved) { if (after) after(); if (!v && saved) hOpenSick(saved, null, after); },
    prepare: function(vals) {
      if (vals.end_date < vals.start_date) return 'Окончание раньше начала';
      const clash = hr.d.sick.find(function(x) { return Number(x.employee_id) === Number(vals.employee_id) && (!v || x.id !== v.id) && hD(x.start_date) <= vals.end_date && hD(x.end_date) >= vals.start_date; });
      if (clash) return 'Пересекается с больничным ' + hDate(clash.start_date) + ' – ' + hDate(clash.end_date);
      return vals;
    } });
}
function hSickXlsx() {
  if (!hCan() || !hr.d.sick) return;
  crmXlsx('Больничные ' + hr.year, { sheets: [{ name: 'Больничные', title: 'Больничные за ' + hr.year + ' год',
    cols: [{ h: 'Сотрудник', w: 30 }, { h: 'Отдел', w: 22 }, { h: 'С', t: 'date' }, { h: 'По', t: 'date' }, { h: 'Дней', t: 'int' }, { h: 'Вид', w: 18 }, { h: 'Номер больничного', w: 22 }, { h: 'Заметки', w: 36 }],
    rows: hSickYear(hr.year).map(function(v) { const e = hEmp(v.employee_id) || {}; return [e.full_name || '', e.department || '', hD(v.start_date), hD(v.end_date), hSickDays(v), HR_SICK_TYPES[v.leave_type] || '', v.document_no || '', v.note || '']; })
  }] });
}
function hRenderVacCalendar(box, sick) {
  if (sick && (!hHrRead() || !hr.d.sick)) { box.innerHTML = '<div class="hr-empty">Больничные недоступны</div>'; return; }
  const y = hr.year, diy = hDays(y + '-01-01', (y + 1) + '-01-01'), t = hToday(), can = hCan();
  const mw = HR_MONTHS.map(function(x, i) { return hDays(hIso(new Date(y, i, 1)), hIso(new Date(y, i + 1, 1))) / diy * 100; });
  const bg = mw.map(function(w, i) { return '<i style="width:' + w + '%;"' + (i % 2 ? ' class="odd"' : '') + '></i>'; }).join('');
  const people = hStaff().sort(function(a, b) { return String(a.department || 'я').localeCompare(String(b.department || 'я'), 'ru') || String(a.full_name).localeCompare(String(b.full_name), 'ru'); });
  const ys = y + '-01-01', ye = y + '-12-31';
  const holidays = hRuHolidays(y).map(function(h) { return '<i class="hr-holiday" title="' + hEsc(h.name + ' — ' + hDate(h.date)) + '" style="left:' + (hDays(ys, h.date) / diy * 100) + '%;width:' + (100 / diy) + '%;"></i>'; }).join('');
  const records = sick ? hSickYear(y) : hr.d.vacs;
  let lastDept = null;
  const rows = people.map(function(e) {
    const bars = records.filter(function(v) { return Number(v.employee_id) === e.id && hD(v.start_date) <= ye && hD(v.end_date) >= ys; }).map(function(v) {
      const s = Math.max(0, hDays(ys, v.start_date)), en = Math.min(diy - 1, hDays(ys, v.end_date));
      if (sick) return '<span class="hr-vb other" data-sick="' + v.id + '" title="' + hEsc(hDate(v.start_date) + ' – ' + hDate(v.end_date) + ', ' + hSickDays(v) + ' календ. дн. · ' + (HR_SICK_TYPES[v.leave_type] || 'Вид не указан')) + '" style="left:' + (s / diy * 100) + '%;width:' + ((en - s + 1) / diy * 100) + '%;">' + (en - s >= 6 ? hSickDays(v) : '') + '</span>';
      const demo = String(v.note || '').indexOf('ДЕМО') === 0, cls = hVacCls(v) + (v.status === 'plan' ? ' draft' : '') + (demo ? ' demo' : '');
      return '<span class="hr-vb ' + cls + '" data-vac="' + v.id + '" title="' + hEsc(hDate(v.start_date) + ' – ' + hDate(v.end_date) + ', ' + hVacDays(v) + ' дн. к списанию · ' + HR_VAC_CLS[hVacCls(v)] + (hVacCls(v) === 'other' ? ' (' + v.kind + ')' : '') + ' · ' + (HR_VAC_ST[v.status] || '') + (demo ? ' · ДЕМО' : '')) + '" style="left:' + (s / diy * 100) + '%;width:' + ((en - s + 1) / diy * 100) + '%;">' + (en - s >= 6 ? hVacDays(v) : '') + '</span>';
    }).join('');
    const now = t.slice(0, 4) === String(y) ? '<span class="hr-now" style="left:' + (hDays(ys, t) / diy * 100) + '%;"></span>' : '';
    const left = sick ? 0 : hVacLeft(e, y);
    const grp = e.department !== lastDept ? '<tr><td colspan="3" style="font-weight:600;padding-top:12px;">' + hEsc(e.department || 'Без отдела') + '</td></tr>' : '';
    lastDept = e.department;
    return grp + '<tr><td class="nm" data-emp="' + e.id + '">' + hEsc(e.full_name) + '</td><td><div class="hr-track"' + (can ? ' data-track="' + e.id + '"' : '') + '>' + bg + holidays + bars + now + '</div></td>'
      + (sick ? '<td class="rest">' + records.filter(function(v) { return Number(v.employee_id) === e.id; }).reduce(function(n, v) { return n + hDays(hD(v.start_date) < ys ? ys : hD(v.start_date), hD(v.end_date) > ye ? ye : hD(v.end_date)) + 1; }, 0) + '</td>' : '<td class="rest' + (left < 0 ? ' hr-late' : left > 0 && y <= new Date().getFullYear() ? '' : ' hr-ok') + '"' + (can ? ' data-vdays="' + e.id + '" style="cursor:pointer;"' : '') + ' title="осталось из ' + (e.vacation_days || 28) + (can ? ' — нажмите, чтобы изменить норму' : '') + '">' + left + ' <span class="hr-hint">из ' + (e.vacation_days || 28) + '</span></td>') + '</tr>';
  }).join('');
  if (sick) {
    box.innerHTML = '<div class="hr-bar"><button class="hr-btn" data-act="year" data-d="-1">‹ ' + (y - 1) + '</button><b style="font-size:16px;">' + y + '</b><button class="hr-btn" data-act="year" data-d="1">' + (y + 1) + ' ›</button>'
      + (can ? '<button class="hr-btn" data-act="sickxlsx" style="margin-left:auto;">⬇ Выгрузить в Excel</button><button class="hr-new" data-act="newsick">＋ Больничный</button>' : '') + '</div>'
      + '<div class="hr-hint">Нажмите на шкалу, чтобы добавить больничный с выбранной даты, или на полоску, чтобы изменить запись.</div>'
      + '<div class="hr-card"><table class="hr-tl"><thead><tr><td class="nm"></td><td><div class="hr-months">' + HR_MONTHS.map(function(x, i) { return '<i style="width:' + mw[i] + '%;">' + x + '</i>'; }).join('') + '</div></td><td class="rest hr-hint">дней за год</td></tr></thead><tbody>'
      + (rows || '<tr><td colspan="3" class="hr-hint">Нет штатных сотрудников</td></tr>') + '</tbody></table></div>';
    return;
  }
  box.innerHTML = '<div class="hr-bar"><button class="hr-btn" data-act="year" data-d="-1" title="Отпуска прошлого года">‹ ' + (y - 1) + '</button><b style="font-size:16px;">' + y + '</b><button class="hr-btn" data-act="year" data-d="1">' + (y + 1) + ' ›</button>'
    + '<div class="hr-legend" style="margin-left:12px;">' + ['sched', 'unsched', 'unpaid', 'other'].map(function(k) { return '<span><i class="hr-vb ' + k + '" style="position:static;display:inline-block;height:10px;"></i>' + HR_VAC_CLS[k] + '</span>'; }).join('')
      + '<span><i class="hr-holiday-legend"></i>праздничный день</span><span><i class="hr-vb sched draft" style="position:static;display:inline-block;height:10px;"></i>бледная — оформление «—» (приказа пока нет)</span><span><i style="background:#c23b3b;width:2px;"></i>сегодня</span></div>'
    + (can ? '<button class="hr-btn" data-act="vac1c" style="margin-left:auto;margin-right:8px;" title="Отчёт 1С «Отпуска сотрудников», сохранённый в Excel">⬆ Загрузить из 1С</button>' : '')
    + (can ? '<button class="hr-new" data-act="newvac" style="margin-left:0;"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Отпуск</button>' : '') + '</div>'
    + (can ? '<div class="hr-hint" style="margin-bottom:8px;">Нажмите на пустое место в строке сотрудника — откроется новый отпуск с этой даты. Нажмите на отпуск — изменить. Справа — сколько дней ежегодного отпуска осталось запланировать и из скольких; нажмите на число, чтобы изменить норму дней в году.</div>' : '')
    + (function() {   // итог года по видам: сколько дней и у скольких людей
        const yv = hr.d.vacs.filter(function(v) { const e = hEmp(v.employee_id); return e && e.status !== 'fired' && hD(v.start_date).slice(0, 4) === String(y); });
        const debtAll = HR_MODE === 'hr' ? hStaff().reduce(function(n, e) { const b = hVacBalance(e); return n + (b && b.left > 0 ? b.left : 0); }, 0) : null;
        return '<div class="hr-tiles">' + (debtAll === null ? '' : '<div class="hr-tile"><div class="hr-tile-l">Компания должна дней отпуска</div><div class="hr-tile-v">' + hN2(debtAll) + ' <small style="font-size:13px;font-weight:400;">дн.</small></div></div>') + ['sched', 'unsched', 'unpaid', 'other'].map(function(k) {
          const l = yv.filter(function(v) { return hVacCls(v) === k; }), dd = l.reduce(function(n, v) { return n + hVacDays(v); }, 0);
          const ppl = l.map(function(v) { return v.employee_id; }).filter(function(x, i, a) { return a.indexOf(x) === i; }).length;
          return '<div class="hr-tile"><div class="hr-tile-l"><i class="hr-vb ' + k + '" style="position:static;display:inline-block;width:10px;height:10px;margin-right:6px;"></i>' + HR_VAC_CLS[k] + '</div><div class="hr-tile-v">' + dd + ' <small style="font-size:13px;font-weight:400;">дн.</small></div><div class="hr-tile-n">' + (ppl ? hPeople(ppl) + ', ' + l.length + ' ' + hNoun(l.length, 'отпуск', 'отпуска', 'отпусков') : 'нет') + '</div></div>';
        }).join('') + '</div>';
      })()
    + '<div class="hr-card"><table class="hr-tl"><thead><tr><td class="nm"></td><td><div class="hr-months">' + HR_MONTHS.map(function(x, i) { return '<i style="width:' + mw[i] + '%;">' + x + '</i>'; }).join('') + '</div></td><td class="rest hr-hint">осталось</td></tr></thead><tbody>'
    + (rows || '<tr><td colspan="3" class="hr-hint">Нет штатных сотрудников</td></tr>') + '</tbody></table></div>'
    + '<div class="hr-hint">Красным отмечены федеральные нерабочие праздники: они не списываются из ежегодного отпуска. Перенесённые выходные считаются днями отпуска.</div>';
}


// ---------- загрузка из 1С: отчёт «Отпуска сотрудников», сохранённый в Excel ----------
// Колонки ищутся по заголовкам (Сотрудник, Вид отпуска, Компенс., Начало, Окончание, Приказ → строкой ниже Дата/Номер), поэтому порядок колонок не важен.
// Сотрудник — по «Фамилия Имя», иначе по фамилии и отчеству (в CRM «Алена», в 1С «Елена»). Денежные компенсации при увольнении не грузятся.
// Такой же отпуск (те же даты) уже есть без приказа — ему ставится «По приказу» и номер; пересечение с другими датами — не грузится, показывается списком.
function hVacImport1c() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.xlsx';
  inp.addEventListener('change', async function() {
    const f = inp.files[0]; if (!f) return;
    let rows;
    try { rows = await crmXlsxRead(f); } catch (e) { hToast(e.message || 'Не удалось прочитать файл'); return; }
    const p = hVac1cParse(rows);
    if (typeof p === 'string') { hToast(p); return; }
    hVac1cPreview(f.name, p);
  });
  inp.click();
}
function hVac1cKind(s) {
  s = String(s || '').toLowerCase();
  return /без сохранения|за свой/.test(s) ? HR_VAC_KINDS[1] : /учеб/.test(s) ? HR_VAC_KINDS[2] : /беремен|родам/.test(s) ? HR_VAC_KINDS[3] : /уход/.test(s) ? HR_VAC_KINDS[4] : HR_VAC_KINDS[0];
}
function hVac1cDate(v) {
  if (typeof v === 'number' && v > 20000 && v < 80000) return hIso(new Date(1899, 11, 30 + Math.floor(v)));   // дата числом Excel
  const m = String(v || '').trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  return m ? m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
}
function hVac1cParse(rows) {
  const t = function(x) { return String(x == null ? '' : x).trim(); };
  const hi = rows.findIndex(function(r) { return r.some(function(x) { return t(x) === 'Сотрудник'; }) && r.some(function(x) { return t(x) === 'Начало'; }); });
  if (hi < 0) return 'Не похоже на отчёт 1С «Отпуска сотрудников»: нет колонок «Сотрудник» и «Начало»';
  const h = rows[hi], sub = rows[hi + 1] || [], col = function(re) { return h.findIndex(function(x) { return re.test(t(x)); }); };
  const c = { emp: col(/^Сотрудник$/), kind: col(/^Вид отпуска/), comp: col(/^Компенс/), start: col(/^Начало$/), end: col(/^Окончание$/), order: col(/^Приказ/) };
  if (c.end < 0) return 'В отчёте нет колонки «Окончание»';
  const after = function(name) { return c.order < 0 ? -1 : sub.findIndex(function(x, i) { return i >= c.order && t(x) === name; }); };
  c.oDate = after('Дата'); c.oNum = after('Номер');
  const norm = function(s) { return t(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' '); };
  const byFi = {}, byFo = {}, push = function(o, k, e) { (o[k] = o[k] || []).push(e); };
  hr.d.emps.forEach(function(e) {
    const p = norm(e.full_name).split(' ');
    push(byFi, p[0] + ' ' + p[1], e);
    if (e.middle_name) push(byFo, norm(e.last_name || p[0]) + ' ' + norm(e.middle_name), e);
  });
  const find = function(name) {
    const p = norm(name).split(' '), a = byFi[p[0] + ' ' + p[1]], b = byFo[p[0] + ' ' + p[2]];
    return a && a.length === 1 ? a[0] : b && b.length === 1 ? b[0] : null;
  };
  const out = { add: [], upd: [], same: 0, clash: [], miss: {}, comp: 0, bad: 0 };
  const known = hr.d.vacs.slice();
  rows.slice(hi + 2).forEach(function(r) {
    const name = t(r[c.emp]); if (!name || (!t(r[c.start]) && !t(r[c.end]))) return;
    if (c.comp >= 0 && /^да$/i.test(t(r[c.comp]))) { out.comp++; return; }
    const e = find(name);
    if (!e) { out.miss[name] = (out.miss[name] || 0) + 1; return; }
    const s = hVac1cDate(r[c.start]), en = hVac1cDate(r[c.end]);
    if (!s || !en || en < s) { out.bad++; return; }
    const num = c.oNum >= 0 ? t(r[c.oNum]) : '', od = c.oDate >= 0 ? hVac1cDate(r[c.oDate]) : '';
    const v = { employee_id: e.id, kind: hVac1cKind(c.kind >= 0 ? r[c.kind] : ''), start_date: s, end_date: en, days: 0, status: num ? 'ordered' : 'none',
      note: (num ? 'Приказ № ' + num + (od ? ' от ' + hDate(od) : '') + ' ' : '') + '(1С)' };
    v.days = hVacDays(v);
    if (v.kind === HR_VAC_KINDS[0] && !v.days) { out.bad++; return; }
    const hit = known.filter(function(x) { return Number(x.employee_id) === e.id && hD(x.start_date) <= en && hD(x.end_date) >= s; });
    if (!hit.length) { out.add.push(v); known.push(v); return; }
    const same = hit.length === 1 && hD(hit[0].start_date) === s && hD(hit[0].end_date) === en ? hit[0] : null;
    if (same && same.id && same.status !== 'ordered' && num) out.upd.push({ id: same.id, e: e, v: v, values: { status: 'ordered', kind: v.kind, note: (same.note ? same.note + ' · ' : '') + v.note } });
    else if (same) out.same++;
    else out.clash.push({ e: e, v: v, x: hit[0] });
  });
  return out;
}
function hVac1cPreview(fileName, p) {
  const nm = function(id) { return (hEmp(id) || {}).full_name || ''; };
  const line = function(v) { return '<tr><td>' + hEsc(nm(v.employee_id)) + '</td><td>' + hDate(v.start_date) + ' – ' + hDate(v.end_date) + '</td><td>' + v.days + '</td><td>' + hEsc(v.kind === HR_VAC_KINDS[0] ? 'ежегодный' : v.kind) + '</td><td class="hr-hint">' + hEsc(v.note) + '</td></tr>'; };
  const by = function(a, b) { return nm(a.employee_id).localeCompare(nm(b.employee_id), 'ru') || a.start_date.localeCompare(b.start_date); };
  const years = {}; p.add.forEach(function(v) { years[v.start_date.slice(0, 4)] = (years[v.start_date.slice(0, 4)] || 0) + 1; });
  const miss = Object.keys(p.miss).sort();
  const box = function(html) { return '<div style="max-height:300px;overflow:auto;border:1px solid #dfe3ec;border-radius:8px;margin:6px 0 14px;"><table>' + html + '</table></div>'; };
  const m = hModal('<div class="hr-box-h"><div class="hr-box-t">Загрузка отпусков из 1С</div><button class="hr-x">✕</button></div><div class="hr-box-b">'
    + '<div class="hr-hint" style="margin-bottom:10px;">' + hEsc(fileName) + '</div>'
    + '<div style="line-height:1.8;"><b>Добавить: ' + p.add.length + '</b>' + (p.add.length ? ' <span class="hr-hint">(' + Object.keys(years).sort().reverse().map(function(y) { return y + ' — ' + years[y]; }).join(', ') + ')</span>' : '')
    + '<br>Отметить приказ у уже внесённых: <b>' + p.upd.length + '</b><br>Уже есть в CRM: ' + p.same
    + (p.comp ? '<br><span class="hr-hint">Компенсации при увольнении не загружаются: ' + p.comp + '</span>' : '')
    + (p.bad ? '<br><span class="hr-hint">Строк без понятных дат: ' + p.bad + '</span>' : '') + '</div>'
    + (p.add.length ? '<div style="margin-top:12px;font-weight:600;">Будут добавлены</div>' + box(p.add.slice().sort(by).map(line).join('')) : '')
    + (p.upd.length ? '<div style="font-weight:600;">Получат «По приказу»</div>' + box(p.upd.map(function(u) { return line(u.v); }).join('')) : '')
    + (p.clash.length ? '<div style="font-weight:600;">Не загружены — в CRM на эти дни уже другой отпуск (проверьте вручную)</div>' + box(p.clash.map(function(k) {
        return '<tr><td>' + hEsc(k.e.full_name) + '</td><td>1С: ' + hDate(k.v.start_date) + ' – ' + hDate(k.v.end_date) + '</td><td>в CRM: ' + hDate(k.x.start_date) + ' – ' + hDate(k.x.end_date) + '</td></tr>'; }).join('')) : '')
    + (miss.length ? '<div style="font-weight:600;">Нет в CRM — пропущены (уволенные или не заведены)</div><div class="hr-hint" style="margin:6px 0 14px;">' + miss.map(function(n) { return hEsc(n) + ' (' + p.miss[n] + ')'; }).join(', ') + '</div>' : '')
    + '<div class="hr-actions"><button class="hr-btn pri" data-go' + (p.add.length || p.upd.length ? '' : ' disabled') + '>Загрузить</button><button class="hr-btn hr-x">Отмена</button></div></div>', true);
  const go = m.querySelector('[data-go]');
  go.addEventListener('click', async function() {
    const jobs = p.add.map(function(v) { return function() { return ctx.api.resource('crm_vacations').create({ values: v }); }; })
      .concat(p.upd.map(function(u) { return function() { return ctx.api.resource('crm_vacations').update({ filterByTk: u.id, values: u.values }); }; }));
    let done = 0, fail = 0, i = 0;
    go.disabled = true; m.querySelectorAll('.hr-x').forEach(function(x) { x.style.display = 'none'; });
    const worker = async function() {
      while (i < jobs.length) { const j = jobs[i++]; try { await j(); } catch (e) { fail++; } done++; go.textContent = 'Загружено ' + done + ' из ' + jobs.length + '…'; }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    m.remove();
    await hReload();
    hToast(fail ? 'Загружено ' + (done - fail) + ', не удалось ' + fail + ' — повторите загрузку, загруженное не задвоится' : 'Загружено: добавлено ' + p.add.length + ', отмечен приказ ' + p.upd.length);
  });
}

// ---------- охрана труда: инструктажи (матрица), пожарная безопасность, СОУТ ----------
function hOpenSafetyCell(empId, kind, after) {
  const hist = hr.d.safety.filter(function(s) { return Number(s.employee_id) === empId && s.kind === kind; }).sort(function(a, b) { return hD(b.done_on).localeCompare(hD(a.done_on)); });
  const e = hEmp(empId);
  hOpenSafety(null, { employee_id: empId, kind: kind, done_on: hToday() }, after,
    (e ? e.full_name + ': ' : '') + kind,
    hist.length ? '<div style="margin-top:14px;"><b style="font-size:13.5px;">История</b><div class="hr-lines">' + hist.map(function(s) {
      return '<div data-srec="' + s.id + '" style="cursor:pointer;"><span>' + hDate(s.done_on) + (s.doc ? ' · ' + hEsc(s.doc) : '') + '</span><span class="hr-hint">' + (s.next_on ? 'следующее ' + hDate(s.next_on) : '') + '</span></div>';
    }).join('') + '</div></div>' : '');
}
function hOpenSafety(s, preset, after, title, extraHtml) {
  const m = hEdit({ coll: 'crm_safety', rec: s, files: 'safety', preset: preset, spec: H_SAFETY, title: title || (s ? s.kind : 'Новая запись'),
    extra: function() { return extraHtml || ''; },
    prepare: function(v) {
      const k = HR_SAFETY.find(function(x) { return x[0] === v.kind; }) || HR_PB_COMMON.find(function(x) { return x[0] === v.kind; });
      v.area = (k && k[1] === 'ot') ? 'ot' : 'pb';
      const months = k ? (k.length === 2 ? k[1] : k[2]) : 0;
      if (!v.next_on && months) v.next_on = hAddMonths(v.done_on, months);
      return v;
    }, after: after });
  m.querySelectorAll('[data-srec]').forEach(function(r) { r.addEventListener('click', function() { m.remove(); hOpenSafety(hr.d.safety.find(function(x) { return x.id === Number(r.getAttribute('data-srec')); }), null, after); }); });
}
function hOpenSout(s) {
  hEdit({ coll: 'crm_sout', rec: s, files: 'sout', spec: H_SOUT, title: s ? 'СОУТ: ' + s.workplace : 'Новое рабочее место (СОУТ)',
    extra: function(r) {
      const who = r ? hActive().filter(function(e) { return Number(e.sout_id) === r.id; }) : [];
      return r ? '<div class="hr-hint" style="margin-top:10px;">На этом рабочем месте: ' + (who.length ? hEsc(who.map(function(e) { return e.full_name; }).join(', ')) : 'никто не указан') + '. Привязка — в карточке сотрудника.</div>' : '';
    },
    prepare: function(v) { if (!v.next_on && v.assessed_on) v.next_on = hAddMonths(v.assessed_on, 60); return v; } });
}
function hRenderSafety() {
  const d = hr.d, t = hToday();
  const people = hStaff().filter(function(e) { return !hr.mxLe || hInLe(e, hr.mxLe); });
  const cell = function(e, k) {
    const r = hSafetyLast(e.id, k[0]);
    if (!r) return '<td class="c hr-none" data-cell="' + e.id + '|' + hEsc(k[0]) + '">—</td>';
    const s = hDue(r.next_on);
    return '<td class="c hr-' + s + '" data-cell="' + e.id + '|' + hEsc(k[0]) + '" title="проведено ' + hDate(r.done_on) + '">' + (r.next_on ? (s === 'late' ? '⚠ ' : '') + hDate(r.next_on) : '✓ ' + hDate(r.done_on)) + '</td>';
  };
  const common = {};
  d.safety.filter(function(s) { return !s.employee_id; }).forEach(function(s) { if (!common[s.kind] || hD(s.done_on) >= hD(common[s.kind].done_on)) common[s.kind] = s; });
  const ck = Object.keys(common).sort();
  hBody().innerHTML = '<div class="hr-card"><div class="hr-card-t">Обучение и инструктажи по ОТ и ПБ <small>штатные сотрудники</small>'
    + (d.les.length ? '<select data-f="mxLe" style="margin-left:auto;font-weight:400;"><option value="">Все юрлица</option>' + d.les.map(function(l) { return '<option value="' + l.id + '"' + (hr.mxLe === String(l.id) ? ' selected' : '') + '>' + hEsc(l.name) + '</option>'; }).join('') + '</select>' : '') + '</div>'
    + '<div class="hr-legend" style="margin-bottom:8px;"><span class="hr-ok">дата — когда следующее</span><span class="hr-soon">меньше 30 дней</span><span class="hr-late">⚠ просрочено</span><span class="hr-ok">✓ — однократное, проведено</span><span class="hr-none">— нет записи</span></div>'
    + '<table class="hr-mx"><thead><tr><th>Сотрудник</th>' + HR_SAFETY.map(function(k) { return '<th class="c" title="' + hEsc(k[0] + (k[2] ? ', раз в ' + k[2] + ' мес.' : ', однократно')) + '">' + hEsc(k[3]) + '</th>'; }).join('') + '</tr></thead><tbody>'
    + people.map(function(e) { return '<tr><td class="nm" data-emp="' + e.id + '" style="cursor:pointer;white-space:nowrap;">' + hEsc(e.full_name) + '</td>' + HR_SAFETY.map(function(k) { return cell(e, k); }).join('') + '</tr>'; }).join('')
    + '</tbody></table><div class="hr-hint">Нажмите на ячейку — отметить проведение (дата следующего посчитается по типовому периоду) или посмотреть историю.</div></div>'
    + '<div class="hr-cols"><div class="hr-card"><div class="hr-card-t">Пожарная безопасность: общие мероприятия<button class="hr-btn sm" data-act="newpb"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Запись</button></div>'
    + (ck.length ? '<table><thead><tr><th>Что</th><th>Проведено</th><th>Следующее</th></tr></thead><tbody>' + ck.map(function(k) {
        const s = common[k], st = s.next_on ? hDue(s.next_on) : 'ok';
        return '<tr data-rec="safety:' + s.id + '"><td>' + hEsc(k) + (s.doc ? '<div class="hr-hint">' + hEsc(s.doc) + '</div>' : '') + '</td><td>' + hDate(s.done_on) + '</td><td class="hr-' + st + '">' + (hDate(s.next_on) || '—') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<div class="hr-hint">Нет записей. Например: проверка огнетушителей, тренировка по эвакуации, проверка пожарной сигнализации.</div>') + '</div>'
    + '<div class="hr-card"><div class="hr-card-t">СОУТ — специальная оценка условий труда<button class="hr-btn sm" data-act="newsout"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Рабочее место</button></div>'
    + '<div class="hr-hint" style="margin:-4px 0 8px;">Оценка каждого рабочего места раз в 5 лет; класс условий: 1–2 допустимые, 3.1–4 вредные и опасные (доплаты, доп. отпуск).</div>'
    + (d.sout.length ? '<table><thead><tr><th>Рабочее место</th><th>Класс</th><th class="n">Людей</th><th>Следующая</th></tr></thead><tbody>' + d.sout.map(function(s) {
        const c = HR_SOUT_CLS[s.work_class] || '#5b6478', n = hActive().filter(function(e) { return Number(e.sout_id) === s.id; }).length;
        const st = s.next_on ? (hD(s.next_on) < t ? 'late' : hDays(t, s.next_on) <= 180 ? 'soon' : 'ok') : 'none';
        return '<tr data-rec="sout:' + s.id + '"><td>' + hEsc(s.workplace) + (hLe(s.legal_entity_id) ? '<div class="hr-hint">' + hEsc(hLe(s.legal_entity_id).name) + '</div>' : '') + '</td><td>' + (s.work_class ? '<span class="hr-cls" style="background:' + c + '22;color:' + c + ';">' + hEsc(s.work_class) + '</span>' : '—') + '</td><td class="n">' + n + '</td><td class="hr-' + st + '">' + (hDate(s.next_on) || '—') + '</td></tr>';
      }).join('') + '</tbody></table>' : '<div class="hr-hint">Рабочие места не заведены.</div>') + '</div></div>';
}

// ---------- документы и программы: ЛНА, мотивационные программы, мероприятия ----------
function hOpenLna(l) {
  let fileId = l ? l.file_id : null;
  hEdit({ coll: 'crm_lna', files: 'lna', rec: l ? Object.assign({}, l, { need_ack: l.need_ack ? '1' : '0' }) : null, preset: { need_ack: '1' }, spec: H_LNA, title: l ? l.title : 'Новый документ (ЛНА)', wide: true,
    extra: function() {
      const who = l ? hLnaFor(l) : hStaff();
      return '<div class="hr-actions" style="margin-top:12px;"><span class="hr-hint" style="margin:0;" data-fname>' + (l && l.file ? 'Файл: ' + hFileA(l.file, hEsc(l.file.title || l.file.filename || 'открыть')) : 'Файл не прикреплён') + '</span>'
        + (hCanHrAttach() ? '<label class="hr-btn sm" style="cursor:pointer;">Прикрепить файл<input type="file" data-file style="display:none;"></label>' : '') + '</div>'
        + hPicker(who, function(e) { return ((l && l.acks) || {})[e.id] || false; }, true);
    },
    wire: function(m) {
      hWirePicker(m);
      m.querySelector('[data-file]')?.addEventListener('change', async function(ev) {
        const f = ev.target.files[0]; if (!f) return;
        m.querySelector('[data-fname]').textContent = 'Загружаю…';
        try { fileId = (await hUpload(f)).id; m.querySelector('[data-fname]').textContent = 'Файл: ' + f.name; } catch (err) { m.querySelector('[data-fname]').textContent = 'Не удалось загрузить файл'; }
      });
    },
    prepare: function(v, m) {
      v.need_ack = v.need_ack !== '0';
      if (hCanHrAttach()) v.file_id = fileId || null;
      const old = (l && l.acks) || {}, acks = {};
      hPicked(m).forEach(function(id) { const d = m.querySelector('[data-pdate="' + id + '"]'); acks[id] = (d && d.value) || old[id] || hToday(); });
      v.acks = acks;
      return v;
    } });
}
function hOpenProg(p) {
  hEdit({ coll: 'crm_hr_programs', rec: p, files: 'prog', spec: H_PROG, title: p ? p.title : 'Новая мотивационная программа',
    extra: function(r) {
      if (!r) return '';
      const who = (hr.d.priv || []).filter(function(x) { return Number(x.program_id) === r.id; }).map(function(x) { return hEmp(x.employee_id); }).filter(Boolean);
      return '<div class="hr-hint" style="margin-top:10px;">Участники: ' + (who.length ? hEsc(who.map(function(e) { return e.full_name; }).join(', ')) : 'пока нет') + '. Программа назначается в карточке сотрудника, раздел «Мотивация».</div>';
    } });
}
function hOpenEvent(x, after) {
  hEdit({ coll: 'crm_hr_events', rec: x, files: 'event', spec: H_EVENT, title: x ? x.title : 'Новое мероприятие', wide: true,
    extra: function() { return hPicker(hActive(), function(e) { return ((x && x.participants) || []).indexOf(e.id) !== -1; }); },
    wire: hWirePicker,
    prepare: function(v, m) { v.participants = hPicked(m); return v; }, after: after });
}
function hRenderDocs() {
  const d = hr.d, t = hToday();
  const lnaRows = d.lna.map(function(l) {
    const all = hLnaFor(l).length, miss = hLnaMissing(l).length;
    return '<tr data-rec="lna:' + l.id + '"><td>' + hEsc(l.title) + '<div class="hr-hint">' + hEsc([l.kind, hLe(l.legal_entity_id) ? hLe(l.legal_entity_id).name : 'все юрлица'].filter(Boolean).join(' · ')) + '</div></td>'
      + '<td>' + hEsc([l.number ? '№ ' + l.number : '', l.approved_on ? 'от ' + hDate(l.approved_on) : ''].filter(Boolean).join(' ')) + '</td>'
      + '<td class="' + (l.review_on && hD(l.review_on) < t ? 'hr-late' : '') + '">' + (hDate(l.review_on) || '—') + '</td>'
      + '<td class="n ' + (miss ? 'hr-soon' : 'hr-ok') + '">' + (l.need_ack ? (all - miss) + ' из ' + all : 'не нужно') + '</td>'
      + '<td>' + (l.file ? hFileA(l.file, '📄 файл') : '') + '</td></tr>';
  }).join('');
  const progCount = function(p) { return (d.priv || []).filter(function(x) { return Number(x.program_id) === p.id && hEmp(x.employee_id) && hEmp(x.employee_id).status !== 'fired'; }).length; };
  const up = d.events.filter(function(x) { return hD(x.event_date) >= t; }).reverse(), past = d.events.filter(function(x) { return hD(x.event_date) < t; });
  const evRow = function(x) { return '<tr data-rec="ev:' + x.id + '"><td>' + hDate(x.event_date) + '</td><td>' + hEsc(x.title) + '<div class="hr-hint">' + hEsc([x.kind, x.place].filter(Boolean).join(' · ')) + '</div></td><td class="n">' + (x.participants || []).length + '</td><td class="n">' + (x.budget ? Number(x.budget).toLocaleString('ru-RU') + ' ₽' : '') + '</td></tr>'; };
  hBody().innerHTML = '<div class="hr-card"><div class="hr-card-t">Локальные нормативные акты<button class="hr-btn sm" data-act="newlna"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Документ</button></div>'
    + (lnaRows ? '<table><thead><tr><th>Документ</th><th>Приказ</th><th>Пересмотр</th><th class="n">Ознакомлены</th><th></th></tr></thead><tbody>' + lnaRows + '</tbody></table>'
      : '<div class="hr-hint">Документов нет. Обычно это правила внутреннего трудового распорядка, положения об оплате труда и премировании, о персональных данных, инструкции по охране труда и пожарной безопасности.</div>') + '</div>'
    + '<div class="hr-cols"><div class="hr-card"><div class="hr-card-t">Корпоративные мероприятия и тимбилдинги<button class="hr-btn sm" data-act="newev"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Мероприятие</button></div>'
    + (d.events.length ? '<table><thead><tr><th>Дата</th><th>Мероприятие</th><th class="n">Участников</th><th class="n">Бюджет</th></tr></thead><tbody>'
        + (up.length ? '<tr><td colspan="4" class="hr-hint" style="font-weight:600;">Впереди</td></tr>' + up.map(evRow).join('') : '')
        + (past.length ? '<tr><td colspan="4" class="hr-hint" style="font-weight:600;">Прошедшие</td></tr>' + past.map(evRow).join('') : '') + '</tbody></table>'
      : '<div class="hr-hint">Мероприятий пока нет.</div>') + '</div>'
    + '<div class="hr-card"><div class="hr-card-t">Мотивационные программы<button class="hr-btn sm" data-act="newprog"><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Программа</button></div>'
    + (d.progs.length ? '<div class="hr-lines">' + d.progs.map(function(p) {
        const on = (!p.end_on || hD(p.end_on) >= t);
        return '<div data-rec="prog:' + p.id + '" style="cursor:pointer;"><span><b>' + hEsc(p.title) + '</b><div class="hr-hint">' + hEsc([p.kind, p.start_on || p.end_on ? (hDate(p.start_on) || '…') + ' – ' + (hDate(p.end_on) || 'бессрочно') : ''].filter(Boolean).join(' · ')) + '</div></span>'
          + '<span class="hr-chip' + (on ? ' green' : '') + '">' + progCount(p) + ' чел.</span></div>';
      }).join('') + '</div>' : '<div class="hr-hint">Программ пока нет. У каждого сотрудника в карточке → «Мотивация» указывается его программа и что его мотивирует.</div>') + '</div></div>';
}

// ---------- подбор и штат: воронка кандидатов, вакансии, штатное расписание ----------
function hVacancy(id) { return hr.d.vacancies.find(function(v) { return v.id === Number(id); }) || null; }
function hNorm(x) { return String(x || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }
// занятые ставки позиции = работающие штатные сотрудники того же юрлица с той же должностью (совпадение текста без учёта регистра)
function hPosPeople(p) { return hStaff().filter(function(e) { return hInLe(e, p.legal_entity_id) && hNorm(e.position) === hNorm(p.position); }); }
function hPosFree(p) { return (Number(p.units) || 0) - hPosPeople(p).reduce(function(n, e) { return n + (Number(e.rate) || 1); }, 0); }
function hRub(v) { return v ? Number(v).toLocaleString('ru-RU') + ' ₽' : ''; }
function hCandLine(c) {
  const v = hVacancy(c.vacancy_id);
  return '<b>' + hEsc(c.full_name) + '</b>' + (v ? '<div class="hr-hint" style="margin:0;">' + hEsc(v.title) + '</div>' : '')
    + (c.stage === 'interview' && c.interview_on ? '<div class="hr-hint" style="margin:0;">📅 ' + hDate(c.interview_on).slice(0, 5) + (c.interview_time ? ' ' + hEsc(c.interview_time) : '') + '</div>' : '')
    + (c.stage === 'offer' && c.offer_on ? '<div class="hr-hint" style="margin:0;">оффер ' + hDate(c.offer_on).slice(0, 5) + (c.start_on ? ' · выход ' + hDate(c.start_on).slice(0, 5) : '') + '</div>' : '')
    + (c.rating ? '<div class="hr-hint" style="margin:0;">' + '★'.repeat(Number(c.rating)) + '</div>' : '')
    + (function() { const x = Object.values(c.comp_scores || {}); return x.length ? '<div class="hr-hint" style="margin:0;">компетенции ' + (x.reduce(function(a, b) { return a + b; }, 0) / x.length).toFixed(1) + ' из 5</div>' : ''; })();
}
function hRenderHire() {
  const d = hr.d, t = hToday(), v = hr.hireView;
  const seg = '<span class="hr-seg">' + [['funnel', 'Кандидаты'], ['vac', 'Вакансии'], ['pos', 'Штатное расписание']].map(function(x) { return '<button data-act="hv" data-v="' + x[0] + '" class="' + (v === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</span>';
  const btn = { funnel: ['newcand', '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Кандидат'], vac: ['newvacancy', '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Вакансия'], pos: ['newpos', '<svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Должность'] }[v];
  let body = '';
  if (v === 'funnel') {
    const vsel = '<select data-f="hireVac"><option value="">Все вакансии</option>' + d.vacancies.filter(function(x) { return x.status === 'open' || x.status === 'paused' || String(x.id) === hr.hireVac; })
      .map(function(x) { return '<option value="' + x.id + '"' + (String(x.id) === hr.hireVac ? ' selected' : '') + '>' + hEsc(x.title) + '</option>'; }).join('') + '</select>';
    const list = d.cands.filter(function(c) { return !hr.hireVac || String(c.vacancy_id) === hr.hireVac; });
    const week = list.filter(function(c) { return c.stage === 'interview' && c.interview_on && hDays(t, c.interview_on) >= 0 && hDays(t, c.interview_on) <= 7; });
    const col = function(st, items) {
      return '<div class="hr-kb-col"><div class="hr-kb-h">' + HR_STAGES[st] + ' <span>' + items.length + '</span></div>'
        + items.map(function(c) { return '<div class="hr-kb-c" data-rec="cand:' + c.id + '">' + hCandLine(c) + '</div>'; }).join('') + '</div>';
    };
    const recent = function(c) { return hDays(c.updatedAt || c.createdAt || t, t) <= 30; };   // вышедшие и отказы — за последний месяц
    const by = function(st) { return list.filter(function(c) { return c.stage === st; }); };
    const closed = list.filter(function(c) { return (c.stage === 'rejected' || c.stage === 'declined'); });
    body = '<div class="hr-bar">' + vsel + '</div>'
      + (week.length ? '<div class="hr-card"><div class="hr-card-t">Собеседования на неделе <small>' + week.length + '</small></div><div class="hr-lines">'
        + week.map(function(c) { return '<div data-rec="cand:' + c.id + '"><span>' + hEsc(c.full_name) + ' <span class="hr-hint">' + hEsc((hVacancy(c.vacancy_id) || {}).title || '') + '</span></span><span>' + hDate(c.interview_on).slice(0, 5) + (c.interview_time ? ' ' + hEsc(c.interview_time) : '') + '</span></div>'; }).join('') + '</div></div>' : '')
      + '<div class="hr-kb">' + col('new', by('new')) + col('interview', by('interview')) + col('offer', by('offer')) + col('hired', by('hired').filter(recent)) + '</div>'
      + (closed.length ? '<div class="hr-card" style="margin-top:12px;"><div class="hr-card-t">Отказы <small>' + closed.length + '</small></div><div class="hr-lines">'
        + closed.map(function(c) { return '<div data-rec="cand:' + c.id + '"><span>' + hEsc(c.full_name) + ' <span class="hr-hint">' + hEsc((hVacancy(c.vacancy_id) || {}).title || '') + '</span></span><span class="hr-hint">' + HR_STAGES[c.stage] + (c.reject_reason ? ': ' + hEsc(c.reject_reason) : '') + '</span></div>'; }).join('') + '</div></div>' : '')
      + (d.cands.length ? '' : '<div class="hr-hint" style="margin-top:8px;">Кандидатов пока нет. Добавьте вакансию, затем кандидатов с резюме — резюме прикрепляется в карточке кандидата.</div>');
  } else if (v === 'vac') {
    const row = function(x) {
      const cs = d.cands.filter(function(c) { return c.vacancy_id === x.id; }), n = function(st) { return cs.filter(function(c) { return c.stage === st; }).length; };
      const age = x.opened_on ? hDays(x.opened_on, x.closed_on || t) : null, late = x.status === 'open' && x.due_on && hD(x.due_on) < t;
      return '<tr data-rec="vacancy:' + x.id + '"><td><b>' + hEsc(x.title) + '</b><div class="hr-hint">' + hEsc([hLe(x.legal_entity_id) ? hLe(x.legal_entity_id).name : '', x.department, x.object_name].filter(Boolean).join(' · ')) + '</div></td>'
        + '<td>' + (hDate(x.opened_on) || '—') + (age !== null ? '<div class="hr-hint">' + age + ' дн.</div>' : '') + '</td><td class="' + (late ? 'hr-late' : '') + '">' + (hDate(x.due_on) || '—') + '</td>'
        + '<td class="n">' + cs.length + '</td><td class="n">' + n('interview') + '</td><td class="n">' + n('offer') + '</td>'
        + '<td><span class="hr-chip ' + ({ open: 'blue', paused: 'orange', closed: 'green' }[x.status] || '') + '">' + hEsc(HR_VACANCY_ST[x.status] || x.status || '') + '</span></td></tr>';
    };
    const act = d.vacancies.filter(function(x) { return x.status === 'open' || x.status === 'paused'; }), done = d.vacancies.filter(function(x) { return x.status !== 'open' && x.status !== 'paused'; });
    const head = '<table><thead><tr><th>Вакансия</th><th>Открыта</th><th>Закрыть до</th><th class="n">Кандидатов</th><th class="n">На собес.</th><th class="n">Оффер</th><th></th></tr></thead><tbody>';
    body = '<div class="hr-card">' + (act.length ? head + act.map(row).join('') + '</tbody></table>' : '<div class="hr-hint">Открытых вакансий нет.</div>') + '</div>'
      + (done.length ? '<div class="hr-card"><div class="hr-card-t">Закрытые и отменённые <small>' + done.length + '</small></div>' + head + done.map(row).join('') + '</tbody></table></div>' : '');
  } else {
    const y = hr.year;
    const groups = d.les.map(function(l) { return [l, d.pos.filter(function(p) { return Number(p.legal_entity_id) === l.id; })]; }).filter(function(g) { return g[1].length; });
    const tbl = groups.map(function(g) {
      const l = g[0], ps = g[1], units = ps.reduce(function(n, p) { return n + (Number(p.units) || 0); }, 0), fund = ps.reduce(function(n, p) { return n + (Number(p.units) || 0) * (Number(p.salary) || 0); }, 0);
      const known = ps.map(function(p) { return hNorm(p.position); });
      const extra = hStaff().filter(function(e) { return hInLe(e, l.id) && known.indexOf(hNorm(e.position)) === -1; });
      return '<div class="hr-card"><div class="hr-card-t">' + hEsc(l.name) + ' <small>' + units + ' ' + hNoun(units, 'ставка', 'ставки', 'ставок') + (fund ? ' · ФОТ по окладам ' + hRub(fund) + ' в мес.' : '') + '</small></div>'
        + '<table><thead><tr><th>Подразделение</th><th>Должность</th><th class="n">Ставок</th><th class="n">Оклад</th><th>Занято</th><th class="n">Свободно</th><th></th></tr></thead><tbody>'
        + ps.map(function(p) {
            const ppl = hPosPeople(p), free = hPosFree(p), vac = d.vacancies.find(function(v) { return v.status === 'open' && Number(v.position_id) === p.id; });
            return '<tr data-rec="pos:' + p.id + '"><td>' + hEsc(p.department || '') + '</td><td>' + hEsc(p.position) + '</td><td class="n">' + (p.units || 0) + '</td><td class="n">' + hRub(p.salary) + '</td>'
              + '<td>' + ppl.map(function(e) { return '<a data-emp="' + e.id + '" style="color:#1c2d58;cursor:pointer;">' + hEsc(e.full_name) + '</a>' + (Number(e.rate) && Number(e.rate) !== 1 ? ' (' + e.rate + ')' : ''); }).join(', ') + '</td>'
              + '<td class="n ' + (free > 0 ? 'hr-soon' : free < 0 ? 'hr-late' : 'hr-ok') + '">' + (free > 0 ? free : free < 0 ? 'сверх ' + (-free) : '—') + '</td>'
              + '<td>' + (free > 0 ? (vac ? '<a data-go="' + hEsc(JSON.stringify({ vacancy: vac.id })) + '" class="hr-chip blue" style="cursor:pointer;">вакансия открыта</a>' : '<button class="hr-btn sm" data-act="pos2vac" data-id="' + p.id + '">Открыть вакансию</button>') : '') + '</td></tr>';
          }).join('') + '</tbody></table>'
        + (extra.length ? '<div class="hr-hint" style="margin-top:6px;">Работают, но должности нет в штатном расписании: ' + extra.map(function(e) { return '<a data-emp="' + e.id + '" style="color:#1c2d58;cursor:pointer;">' + hEsc(e.full_name) + '</a> (' + hEsc(e.position || 'должность не указана') + ')'; }).join(', ') + '</div>' : '') + '</div>';
    }).join('');
    const moves = d.les.map(function(l) {
      const inY = function(v) { return v && hD(v).slice(0, 4) === String(y); };
      const all = d.emps.filter(function(e) { return hInLe(e, l.id) && (e.employment_type || 'staff') === 'staff'; });
      const hi = all.filter(function(e) { return inY(e.hired_on); }).length, fi = all.filter(function(e) { return inY(e.fired_on); }).length;
      return hi || fi ? '<tr><td>' + hEsc(l.name) + '</td><td class="n">' + hi + '</td><td class="n">' + fi + '</td></tr>' : '';
    }).join('');
    body = (tbl || '<div class="hr-card"><div class="hr-hint">Штатное расписание пока не заведено. Добавьте должности по каждому юрлицу («+ Должность») — занятость посчитается по сотрудникам с той же должностью в этом юрлице, свободные ставки появятся в ленте «Требует внимания». PDF штатного расписания можно прикрепить к юрлицу (документ «Штатное расписание»).</div></div>')
      + '<div class="hr-card"><div class="hr-card-t">Принято и уволено (штат)<span style="margin-left:auto;display:flex;gap:6px;align-items:center;font-weight:400;"><button class="hr-btn sm" data-act="year" data-d="-1">‹</button><b>' + y + '</b><button class="hr-btn sm" data-act="year" data-d="1">›</button></span></div>'
      + (moves ? '<table><thead><tr><th>Юрлицо</th><th class="n">Принято</th><th class="n">Уволено</th></tr></thead><tbody>' + moves + '</tbody></table>' : '<div class="hr-hint">За ' + y + ' год движений нет.</div>') + '</div>';
  }
  hBody().innerHTML = '<div class="hr-bar">' + seg + '<button class="hr-new" data-act="' + btn[0] + '">' + btn[1] + '</button></div>' + body;
}
function hOpenPos(p) {
  hEdit({ coll: 'crm_staff_positions', rec: p, spec: H_POS, preset: { units: 1 }, title: p ? p.position : 'Новая должность в штатном расписании',
    extra: function(r) { return r ? '<div class="hr-hint" style="margin-top:10px;">Занято: ' + (hPosPeople(r).map(function(e) { return hEsc(e.full_name); }).join(', ') || 'никем') + '. Совпадение по юрлицу и тексту должности в карточке сотрудника.</div>' : ''; },
    prepare: function(v) { if (v.units <= 0) return 'Ставок должно быть больше нуля'; return v; } });
}
function hOpenVacancy(x, preset) {
  const m = hEdit({ coll: 'crm_vacancies', rec: x, files: 'vacancy', spec: H_VACANCY, wide: true, preset: Object.assign({ status: 'open', opened_on: hToday() }, preset || {}),
    title: x ? 'Вакансия: ' + x.title : 'Новая вакансия',
    extra: function(r) {
      if (!r) return '';
      const cs = hr.d.cands.filter(function(c) { return c.vacancy_id === r.id; });
      return '<div class="hr-actions" style="margin:14px 0 6px;"><b style="font-size:13.5px;">Кандидаты (' + cs.length + ')</b><button type="button" class="hr-btn sm" data-newcand><svg class=nb-plus viewBox=0,0,12,12 width=.75em height=.75em style=vertical-align:-.04em;margin-right:.4em;flex:none aria-hidden=true><path d=M6,1.5V10.5M1.5,6H10.5 stroke=currentColor stroke-width=1.8 stroke-linecap=round /></svg>Кандидат</button></div>'
        + (cs.length ? '<div class="hr-lines">' + cs.map(function(c) { return '<div data-cand="' + c.id + '" style="cursor:pointer;"><span>' + hEsc(c.full_name) + '</span><span class="hr-chip ' + HR_STAGE_C[c.stage] + '">' + hEsc(HR_STAGES[c.stage] || '') + '</span></div>'; }).join('') + '</div>' : '<div class="hr-hint">Пока нет</div>');
    },
    wire: function(mm, r) {
      if (!r) return;
      mm.querySelector('[data-newcand]').addEventListener('click', function() { mm.remove(); hOpenCand(null, { vacancy_id: r.id }); });
      mm.querySelectorAll('[data-cand]').forEach(function(el) { el.addEventListener('click', function() { mm.remove(); hOpenCand(hr.d.cands.find(function(c) { return c.id === Number(el.getAttribute('data-cand')); })); }); });
    },
    prepare: function(v) {
      if (!v.opened_on) v.opened_on = hToday();
      if (preset && preset.position_id && !x) v.position_id = preset.position_id;
      if ((v.status === 'closed' || v.status === 'cancelled') && !(x && x.closed_on)) v.closed_on = hToday();
      if (v.status === 'open' || v.status === 'paused') v.closed_on = null;
      return v;
    } });
  return m;
}
function hOpenCand(c, preset) {
  hEdit({ coll: 'crm_candidates', rec: c, files: 'cand', spec: H_CAND, wide: true, preset: Object.assign({ stage: 'new', probation: 3 }, preset || {}),
    title: c ? c.full_name : 'Новый кандидат',
    extra: function(r) {
      const sc = (r && r.comp_scores) || {};
      const comps = '<div class="hr-f full" data-fk="comps" style="margin-top:12px;"><label>Оценка по компетенциям после собеседования (1 — слабо, 5 — отлично)</label><div class="hr-form">'
        + HR_COMPS.map(function(k) { return '<div class="hr-f"><label>' + hEsc(k) + '</label><select data-comp="' + hEsc(k) + '"><option value="">—</option>' + [1, 2, 3, 4, 5].map(function(n) { return '<option' + (Number(sc[k]) === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>'; }).join('') + '</div></div>';
      if (!r) return comps + '<div class="hr-hint" style="margin-top:8px;">Резюме прикрепите ниже — сохранится вместе с кандидатом.</div>';
      const e = r.employee_id ? hEmp(r.employee_id) : null;
      return comps + '<div class="hr-actions" style="margin-top:12px;"><button type="button" class="hr-btn" data-offer>📄 Скачать оффер (Word)</button>'
        + (e ? '<button type="button" class="hr-btn" data-toemp>Карточка сотрудника →</button>' : '<button type="button" class="hr-btn" data-hire>Оформить сотрудником</button>')
        + '<span class="hr-hint" style="margin:0;">Оффер собирается из условий вакансии и этой карточки (оклад, выход, испытательный срок); в Word его можно поправить.</span></div>';
    },
    wire: function(m, r) {
      // поля по этапу: собеседование — с этапа «Собеседование», оффер и выход — с «Оффера», причина — только у отказов
      const ord = ['new', 'interview', 'offer', 'hired'], show = {
        interview_on: 1, interview_time: 1, rating: 1, offer_on: 2, offer_salary: 2, offer_salary_after: 2, probation: 2, start_on: 2 };
      const upd = function() {
        const st = m.querySelector('[data-v="stage"]').value, lvl = ord.indexOf(st), out = lvl === -1;
        Object.keys(show).forEach(function(k) { const el = m.querySelector('[data-fk="' + k + '"]'); if (el) el.style.display = (out ? 1 : lvl) >= show[k] ? '' : 'none'; });
        m.querySelector('[data-fk="reject_reason"]').style.display = out ? '' : 'none';
        m.querySelector('[data-fk="comps"]').style.display = lvl >= 1 || out ? '' : 'none';
        const o = m.querySelector('[data-offer]'), h = m.querySelector('[data-hire]');
        if (o) o.style.display = lvl >= 1 || out ? '' : 'none';
        if (h) h.style.display = lvl >= 2 ? '' : 'none';
      };
      m.querySelector('[data-v="stage"]').addEventListener('change', upd);
      upd();
      if (!r) return;
      m.querySelector('[data-offer]').addEventListener('click', function() { hOfferDoc(r); });
      const h = m.querySelector('[data-hire]'); if (h) h.addEventListener('click', function() { m.remove(); hHireCand(r); });
      const g = m.querySelector('[data-toemp]'); if (g) g.addEventListener('click', function() { m.remove(); hOpenEmp(r.employee_id); });
    },
    prepare: function(v, m) {
      if (v.stage === 'offer' && !v.offer_on) v.offer_on = hToday();
      if (v.interview_time && !/^\d{1,2}[:.]\d{2}$/.test(v.interview_time)) return 'Время собеседования — в виде 14:00';
      if (v.interview_time) v.interview_time = v.interview_time.replace('.', ':');
      v.comp_scores = {};
      m.querySelectorAll('[data-comp]').forEach(function(x) { if (x.value) v.comp_scores[x.getAttribute('data-comp')] = Number(x.value); });
      return v;
    },
    after: function(saved) { if (saved && saved.stage === 'hired' && !saved.employee_id && (!c || c.stage !== 'hired')) hHireCand(saved); } });
}
// вышел на работу → карточка сотрудника, заполненная из кандидата и вакансии; вакансия закрывается
function hHireCand(c) {
  const v = hVacancy(c.vacancy_id) || {}, n = String(c.full_name || '').trim().split(/\s+/);
  const pos = v.position_id ? hr.d.pos.find(function(p) { return p.id === Number(v.position_id); }) : null;
  hEdit({ coll: 'crm_employees', spec: H_MAIN, title: 'Оформить сотрудником: ' + c.full_name,
    preset: { last_name: n[0], first_name: n[1] || '', middle_name: n.slice(2).join(' '), position: pos ? pos.position : v.title, department: v.department, legal_entity_id: v.legal_entity_id,
      object_name: v.object_name, phone: c.phone, email: c.email, employment_type: 'staff', status: 'active', vacation_days: 28, hired_on: c.start_on || hToday() },
    prepare: function(x) { return hEmpVals(x); },
    after: async function(r) {
      if (!r || !r.id) return;
      try {
        await ctx.api.resource('crm_candidates').update({ filterByTk: c.id, values: { employee_id: r.id, stage: 'hired', start_on: r.hired_on || c.start_on } });
        if (v.id && v.status === 'open') await ctx.api.resource('crm_vacancies').update({ filterByTk: v.id, values: { status: 'closed', closed_on: hToday() } });
        await hReload();
      } catch (e) { hToast('Сотрудник создан, но кандидат не обновился'); }
      hOpenEmp(r.id);
    } });
}
// оффер — по шаблону HR (исх. письмо: должность, обязанности, место, выход, испытательный срок, оклад, режим, руководитель); .doc = HTML, Word открывает
function hOfferDoc(c) {
  const v = hVacancy(c.vacancy_id) || {}, le = hLe(v.legal_entity_id), n = String(c.full_name || '').trim().split(/\s+/);
  const io = n.slice(1).join(' ') || c.full_name, mid = n[2] || '';
  const dear = /(вна|чна|кызы)$/i.test(mid) ? 'Уважаемая' : /(вич|ич|оглы)$/i.test(mid) ? 'Уважаемый' : 'Уважаемый(ая)';
  const p = function(x) { return '<p>' + x + '</p>'; }, gap = '____________';
  const dl = function(iso) { const m = hD(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? '«' + Number(m[3]) + '» ' + ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][Number(m[2]) - 1] + ' ' + m[1] + ' г.' : gap; };
  const prob = Number(c.probation) || 3;
  const html = '<html><head><meta charset="utf-8"><style>body{font-family:"Times New Roman";font-size:12pt;} p{margin:0 0 8pt;} h3{font-size:12pt;margin:12pt 0 6pt;}</style></head><body>'
    + p('Исх. № ' + gap + ' от ' + hDate(hToday()) + ' г.') + '<p style="text-align:center;"><b>' + dear + ' ' + hEsc(io) + '!</b></p>'
    + p('Компания «' + hEsc(le ? le.name : gap) + '», ознакомившись с Вашим профессиональным опытом, выражает Вам свое уважение и высокую оценку Ваших компетенций.')
    + p('Рады предложить Вам занять позицию <b>' + hEsc(v.title || gap) + '</b>.')
    + '<h3>1. Основные условия трудового договора</h3>'
    + p('Должностные обязанности: ' + hEsc(v.duties || gap).replace(/\n/g, '<br>'))
    + p('Место работы: ' + hEsc(v.place || gap)) + p('Дата выхода на работу: ' + dl(c.start_on))
    + p('Испытательный срок: ' + prob + ' ' + hNoun(prob, 'календарный месяц', 'календарных месяца', 'календарных месяцев') + '. В течение испытательного срока условия договора, включая размер оплаты труда, действуют в полном объеме.')
    + '<h3>2. Компенсационный пакет</h3>'
    + p('Официальный оклад NET (после вычета налогов): ' + hEsc(c.offer_salary || gap) + ' рублей ежемесячно на испытательный срок' + (c.offer_salary_after ? ', после прохождения испытательного срока — ' + hEsc(c.offer_salary_after) + ' рублей на руки' : '') + '.')
    + p('Годовая премия (бонус): по итогам года по результатам выполнения согласованных ключевых показателей эффективности.')
    + '<h3>3. Социальный пакет и льготы</h3>' + p('Полное соблюдение ТК РФ (официальное оформление, оплачиваемый отпуск — 28 календарных дней, больничные).')
    + '<h3>4. Регламент работы и подчиненность</h3>' + p('Режим работы: ' + hEsc(v.schedule || 'пятидневная рабочая неделя (пн–пт)')) + p('Непосредственный руководитель: ' + hEsc(v.manager || gap))
    + p('&nbsp;') + p('Предложение действительно в течение 5 рабочих дней с даты письма.') + p('&nbsp;') + p('С уважением,') + p((le && le.director ? hEsc(le.director) : gap))
    + '</body></html>';
  const url = URL.createObjectURL(new Blob(['﻿' + html], { type: 'application/msword' })), a = document.createElement('a');
  a.href = url; a.download = 'Оффер ' + c.full_name + '.doc';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function() { URL.revokeObjectURL(url); }, 60000);
}
// @include src/_crm-workspace-ui.js
