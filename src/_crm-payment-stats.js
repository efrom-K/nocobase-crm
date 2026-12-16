const paymentStatsDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });

const paymentStatsLabels = {
  all: 'Подано заявок', unpaid: 'Ожидают оплаты', 'stage:5': 'Закрывающие документы',
  'stage:6': 'Оплачено / закрыто', overdue: 'Просрочена оплата', mine: 'Ждут моего действия',
};
const paymentStatsWaiting = (row) => row.status >= 2 && row.status <= 4;
const paymentStatsOverdue = (row, today) => paymentStatsWaiting(row) && !!row.due && row.due.slice(0, 10) < today;
const paymentStatsEmpty = { rows: [], cents: 0n };

function paymentStatsDay(value) {
  const date = new Date(value);
  return value && Number.isFinite(+date) ? paymentStatsDate.format(date) : '';
}

function paymentStats(rows, days, now, range) {
  const today = paymentStatsDate.format(now);
  const end = range?.end || today;
  const from = range?.start || (days ? paymentStatsDate.format(new Date(+now - (days - 1) * 86400000)) : '');
  const groups = new Map([
    ['all', { rows: [], cents: 0n }],
    ['overdue', { rows: [], cents: 0n }],
    ['mine', { rows: [], cents: 0n }],
  ]);
  const objects = new Map();
  const months = new Map();
  function add(map, key, row, cents) {
    if (!map.has(key)) map.set(key, { rows: [], cents: 0n });
    const group = map.get(key);
    group.rows.push(row);
    group.cents += cents;
  }
  for (const row of rows) {
    const date = paymentStatsDay(row.created);
    if ((days || range) && (!date || date < from || date > end)) continue;
    const cents = Number.isFinite(row.amount) ? BigInt(Math.round(row.amount * 100)) : 0n;
    add(groups, 'all', row, cents);
    add(groups, 'stage:' + row.status, row, cents);
    if (row.needsAction) add(groups, 'mine', row, cents);
    if (paymentStatsWaiting(row)) {
      add(groups, 'unpaid', row, cents);
      if (paymentStatsOverdue(row, today)) add(groups, 'overdue', row, cents);
    }
    add(objects, row.object || 'Без объекта', row, cents);
    add(months, date ? date.slice(0, 7) : 'Без даты', row, cents);
  }
  return { groups, objects, months, from, today, end };
}

const paymentSummaryLabels = {
  current: 'Текущие', all: 'Новые', completed: 'Завершённые',
  late: 'Просроченные', ontime: 'Непросроченные', near: 'Срок близко',
};
const paymentSummaryCurrent = (row) => row.status !== 6;

function paymentSummary(rows, report) {
  const {from, today, end} = report;
  const groups = new Map(Object.keys(paymentSummaryLabels).map(key => [key, {rows: [], cents: 0n}]));
  const stages = new Map();
  const people = new Map();
  const deadlines = new Map();
  const byApprover = new Map();
  const funnel = new Map();
  const duration = new Map();
  const unknownClosed = [];
  const inPeriod = date => !!date && date <= end && (!from || date >= from);
  function add(map, key, row) {
    if (!map.has(key)) map.set(key, {rows: [], cents: 0n});
    const group = map.get(key);
    group.rows.push(row);
    group.cents += Number.isFinite(row.amount) ? BigInt(Math.round(row.amount * 100)) : 0n;
  }
  for (const row of rows) {
    const current = paymentSummaryCurrent(row);
    const created = inPeriod(paymentStatsDay(row.created));
    const closedDate = paymentStatsDay(row.closed);
    const completed = !current && inPeriod(closedDate);
    const transitions = row.transitions || [];
    if (created) {
      add(groups, 'all', row);
      const reached = new Set([row.initialStage, ...transitions.map(event => event.stage), row.status]);
      for (const stage of reached) if (Number.isInteger(stage)) add(funnel, stage, row);
    }
    let previous = row.initialStage ? {stage:row.initialStage, date:row.created} : null;
    for (const transition of transitions) {
      if (previous && transition.fromStage === previous.stage && inPeriod(paymentStatsDay(transition.date))) {
        const elapsed = (Date.parse(transition.date) - Date.parse(previous.date)) / 3600000;
        if (Number.isFinite(elapsed) && elapsed >= 0) {
          if (!duration.has(previous.stage)) duration.set(previous.stage, []);
          duration.get(previous.stage).push(elapsed);
        }
      }
      previous = transition;
    }
    if (completed) add(groups, 'completed', row);
    if (!current && !closedDate) unknownClosed.push(row);
    if (current) {
      add(groups, 'current', row);
      add(stages, 'stage:' + row.status, row);
      const due = row.due?.slice(0, 10);
      if (paymentStatsWaiting(row) && due) {
        const remaining = (Date.parse(due) - Date.parse(today)) / 86400000;
        if (remaining < 0) {
          add(groups, 'late', row);
          const overdue = -remaining;
          const range = overdue > 30 ? 'Больше 30 дней' : overdue > 15 ? '16–30 дней'
            : overdue > 10 ? '11–15 дней' : overdue > 5 ? '6–10 дней' : '1–5 дней';
          add(deadlines, range, row);
        } else if (remaining <= 3) {
          add(groups, 'near', row);
        } else if (Number.isFinite(remaining)) {
          add(groups, 'ontime', row);
        }
      }
    }
    const names = new Set(row.responsible?.length ? row.responsible : ['Не указан']);
    if (current || created || completed) for (const name of names) {
      if (!people.has(name)) people.set(name, {current: 0, all: 0, completed: 0});
      const person = people.get(name);
      person.current += Number(current);
      if (current) {
        if (!byApprover.has(row.status)) byApprover.set(row.status, new Map());
        add(byApprover.get(row.status), name, row);
      }
      person.all += Number(created);
      person.completed += Number(completed);
    }
  }
  return {groups, stages, people, deadlines, byApprover, funnel, duration, unknownClosed: unknownClosed.length};
}

function paymentStatsObjectCounts(group, today) {
  return [
    group.rows.filter(paymentStatsWaiting).length,
    group.rows.filter((row) => paymentStatsOverdue(row, today)).length,
    group.rows.filter((row) => row.status === 6).length,
  ];
}

function paymentStatsExport(report, statuses, summary) {
  const { groups, objects, months, from, today, end } = report;
  const rubles = (cents) => Number(cents) / 100;
  const results = (map, rows) => rows.map(([key, title]) => {
    const group = map.get(key) || paymentStatsEmpty;
    return [title, group.rows.length, rubles(group.cents)];
  });
  const count = { h: 'Заявок', t: 'int' };
  const sum = { h: 'Сумма заявок, ₽', t: 'money', w: 22 };
  const sheet = (name, first, rows, total = false) => ({
    name, cols: [{ h: first, w: 38 }, count, sum], rows, total,
  });
  const stages = Object.entries(statuses).map(([id, title]) => ['stage:' + id, title]);
  const entries = groups.get('all').rows;
  return {
    title: 'Статистика заявок на оплату',
    filters: [['Дата подачи', from ? from + ' — ' + end : 'За всё время'], ['На дату', today]],
    notes: [
      ['Сводка', 'Показатели могут пересекаться. Просрочка входит в число заявок, ожидающих оплаты.'],
      ['Суммы', 'Суммы взяты из заявок. Пустая сумма не участвует в денежном итоге.'],
      ['Этапы', 'Текущие этапы заявок, поданных в выбранном периоде.'],
      ['Просрочка оплаты', 'Срок раньше отчётной даты, заявка ещё на согласовании или оплате.'],
      ['Динамика', 'Подача по месяцам (МСК). За неполный месяц используется только выбранный период.'],
    ],
    sheets: [
      sheet('Сводка', 'Показатель', results(summary?.groups || groups, Object.entries(summary ? paymentSummaryLabels : paymentStatsLabels))),
      sheet('По этапам', 'Текущий этап', results(groups, stages), true),
      { name: 'По объектам', total: true, freezeCols: 1, cols: [
        { h: 'Объект', w: 30 }, count, sum, { h: 'Ожидают оплаты', t: 'int' },
        { h: 'Просрочено', t: 'int' }, { h: 'Закрыто', t: 'int' },
      ], rows: [...objects.keys()].sort().map((name) => {
        const group = objects.get(name);
        return [name, group.rows.length, rubles(group.cents), ...paymentStatsObjectCounts(group, today)];
      }) },
      sheet('Динамика', 'Месяц подачи', results(months, [...months.keys()].sort().map((month) => [month, month])), true),
      { name: 'Реестр', freezeCols: 2, total: true, cols: [
        { h: '№', t: 'int', total: false }, { h: 'Назначение', t: 'long', w: 44 },
        { h: 'Объект', w: 26 }, { h: 'Контрагент', w: 30 }, { h: 'Автор', w: 28 },
        { h: 'Дата подачи', t: 'date' }, { h: 'Срок оплаты', t: 'date' }, sum,
        { h: 'Текущий этап', w: 30 }, { h: 'Ждёт моего действия', w: 25 },
      ], rows: entries.map((row) => [Number(row.id), row.purpose, row.object || 'Без объекта', row.counterparty, row.author,
        paymentStatsDay(row.created), row.due?.slice(0, 10),
        Number.isFinite(row.amount) ? rubles(BigInt(Math.round(row.amount * 100))) : null,
        statuses[row.status] || '—', row.needsAction ? 'Да' : '']) },
    ],
  };
}

function paymentStatsDashboard() {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function money(cents) {
    const absolute = cents < 0n ? -cents : cents;
    return (cents < 0n ? '−' : '') + (absolute / 100n).toLocaleString('ru-RU') + ',' + String(absolute % 100n).padStart(2, '0') + ' ₽';
  }

  if (!document.getElementById('pay-stats-style')) {
    const style = document.createElement('style');
    style.id = 'pay-stats-style';
    style.textContent = `
      [data-pay-dashboard].tk-btn.pri:hover, .pay-stats .tk-btn.pri:not(:disabled):hover { background:#2f4a8a; color:#fff; }
      [data-pay-dashboard].tk-btn:focus-visible, .pay-stats button:focus-visible, .pay-stats select:focus-visible {
        outline:2px solid #2f4a8a; outline-offset:2px;
      }
      .pay-stats .tk-filters { gap:8px; }
      .pay-stats .tk-filters button { min-height:36px; }
      @media (max-width:700px) {
        [data-pay-dashboard].tk-btn, .pay-stats .tk-filters button, .pay-stats .tk-filters select { min-height:44px; }
      }
      .pay-stats h3 { margin:0 0 10px; font-size:15px; color:#1c2d58; }
      .pay-stats-head { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; margin:0 0 10px; }
      .pay-stats-head h3 { margin:0; }
      .pay-stats .tk-views { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(150px,100%),1fr)); }
      .pay-stats .tk-view { width:100%; min-width:0; box-sizing:border-box; }
      .pay-stats .tk-view .n { font-size:clamp(15px,2vw,22px); overflow-wrap:anywhere; }
      .pay-stats-charts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr)); gap:12px; }
      .pay-report-card { border:1px solid #dfe3ec; border-radius:8px; padding:12px; margin-bottom:12px; min-width:0; background:#fff; }
      .pay-chart-row { display:block; width:100%; padding:5px 0; color:#1f2433; font:inherit; text-align:left; border:none; background:none; }
      .pay-chart-label { display:flex; justify-content:space-between; flex-wrap:wrap; gap:4px 8px; font-size:12.5px; overflow-wrap:anywhere; }
      .pay-chart-label b { white-space:nowrap; }
      .pay-chart-track { display:block; margin-top:4px; background:#eef2f9; border-radius:3px; height:7px; }
      .pay-chart-bar { display:block; height:100%; border-radius:3px; background:#2f4a8a; }
      .pay-stats-scroll { overflow-x:auto; }
      .pay-stats table { width:100%; border-collapse:collapse; font-size:13px; }
      .pay-stats th, .pay-stats td { padding:7px 9px; border-bottom:1px solid #dfe3ec; white-space:nowrap; text-align:right; }
      .pay-stats th { background:#e9edf5; color:#1c2d58; }
      .pay-stats th:first-child, .pay-stats td:first-child { text-align:left; }
      .pay-stats tbody tr:nth-child(even) { background:#f3f5f9; }
    `;
    document.head.appendChild(style);
  }
  const periods = [[0, 'За всё время'], [7, 'За 7 дней'], [30, 'За 30 дней'], [90, 'За 90 дней']];
  let days = 30;
  let range;
  let object = '';
  let showMoney = true;
  const reportSessionToken = () => {
    try { return localStorage.getItem('NOCOBASE_TOKEN'); } catch (e) { return null; }
  };
  const reportToken = reportSessionToken(), reportRole = ctx?.api?.auth?.role;
  const reportCurrent = () => Boolean(reportToken && reportToken === reportSessionToken() && reportRole === ctx?.api?.auth?.role);

  return function mount(panel, model) {
    const {rows, statuses, refresh, back} = model;
    const objectNames = [...new Set(rows.map(row => row.object || 'Без объекта'))].sort((a,b) => a.localeCompare(b,'ru'));
    const filteredRows = object ? rows.filter(row => (row.object || 'Без объекта') === object) : rows;
    const report = paymentStats(filteredRows, days, new Date(), range);
    const {objects, months} = report;
    const summary = paymentSummary(filteredRows, report);
    const {groups} = summary;
    const stages = Object.entries(statuses).filter(([id]) => id !== '0' || summary.stages.has('stage:0'));
    const objectRows = [...objects].sort(([name, a], [other, b]) => b.rows.length - a.rows.length || name.localeCompare(other, 'ru'));
    const stageSeries = stages.map(([id, label]) => [label, summary.stages.get('stage:' + id) || paymentStatsEmpty]);
    const monthSeries = [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, group]) => [month, group]);
    const tile = (key, label) => {
      const result = groups.get(key) || paymentStatsEmpty;
      return `<div class="tk-view${key === 'late' && result.rows.length ? ' bad' : ''}"><span class="l">${escape(label)}</span><b class="n">${money(result.cents)}</b><span class="l">${result.rows.length} заявок · ${['all','completed'].includes(key) ? 'За период' : 'Сейчас'}</span></div>`;
    };

    const charts = [];
    function chart(series, emptyText) {
      const index = charts.push({series, emptyText}) - 1;
      return '<div data-pay-chart="' + index + '">' + chartRows(series, emptyText) + '</div>';
    }
    function chartRows(series, emptyText) {
      if (!series.length) return '<div class="tk-empty">' + emptyText + '</div>';
      const value = (item) => showMoney ? Number(item.cents) : item.rows.length;
      const scale = series.reduce((max, [, item]) => Math.max(max, Math.abs(value(item))), 1);
      return series.map(([label, item]) => {
        return `<div class="pay-chart-row">
          <span class="pay-chart-label"><span>${escape(label)}</span><b>${showMoney ? money(item.cents) : item.rows.length}</b></span>
          <span aria-hidden="true" class="pay-chart-track"><span class="pay-chart-bar" style="width:${Math.abs(value(item)) / scale * 100}%"></span></span>
        </div>`;
      }).join('');
    }

    panel.innerHTML = `<div class="pay-stats"><div class="tk-filters">
      <button type="button" class="tk-btn" data-pay-back>← К заявкам</button>
      <select aria-label="Период по дате подачи" data-pay-period>${range ? '<option value="" selected disabled>Свои даты</option>' : ''}${periods.map(([value, name]) =>
        `<option value="${value}"${!range && value === days ? ' selected' : ''}>${name}</option>`).join('')}</select>
      <label>С <input type="date" data-pay-from aria-label="Начало периода" value="${escape(report.from)}" max="${report.today}"></label>
      <label>По <input type="date" data-pay-to aria-label="Конец периода" value="${escape(report.end)}" max="${report.today}"></label>
      <button type="button" class="tk-btn" data-pay-range>Применить даты</button>
      <select aria-label="Объект" data-pay-object><option value="">Все объекты</option>${objectNames.map(name =>
        `<option value="${escape(name)}"${name === object ? ' selected' : ''}>${escape(name)}</option>`).join('')}</select>
      <button type="button" class="tk-btn" data-pay-stats-refresh>Обновить</button>
      <button type="button" class="tk-btn" data-pay-pdf>Скачать PDF</button>
      <button type="button" class="tk-btn pri" data-pay-export${filteredRows.length ? '' : ' disabled'}>Выгрузить в Excel</button>
    </div>
    <div role="status" data-pay-report-status></div>
    <section class="pay-report-card"><h3>Сводка</h3>
      <p class="tk-hint">Новые — по дате подачи, завершённые — по дате закрытия (МСК). «Срок близко» — до трёх дней включительно.</p>
      <div class="tk-views">${Object.entries(paymentSummaryLabels).map(([key, label]) => tile(key, label)).join('')}</div>
      ${summary.unknownClosed ? `<p class="tk-hint">У ${summary.unknownClosed} закрытых заявок дата закрытия неизвестна.</p>` : ''}
    </section>
    <section class="pay-report-card"><h3>Ответственные</h3>
      <div class="pay-stats-scroll" tabindex="0" role="region" aria-label="Ответственные"><table><thead><tr><th scope="col">Ответственный</th><th scope="col">Текущие</th><th scope="col">Новые</th><th scope="col">Завершённые</th></tr></thead>
      <tbody>${[...summary.people].sort(([a],[b]) => a.localeCompare(b, 'ru')).map(([name, counts]) =>
        `<tr><th scope="row">${escape(name)}</th><td>${counts.current}</td><td>${counts.all}</td><td>${counts.completed}</td></tr>`).join('')}</tbody></table></div>
      <p class="tk-hint">Ответственные показаны по текущему назначению. При параллельном согласовании заявка может учитываться у нескольких сотрудников.</p>
    </section>
    <div class="pay-stats-head"><h3>Графики</h3><select aria-label="Показатель графиков" data-pay-metric>
      <option value="count"${showMoney ? '' : ' selected'}>Количество заявок</option><option value="sum"${showMoney ? ' selected' : ''}>Сумма заявок, ₽</option></select></div>
    <div class="pay-stats-charts">
      <section class="pay-report-card"><h3>По этапам · Сейчас</h3>${chart(stageSeries, 'Этапов нет')}</section>
      <section class="pay-report-card"><h3>Просрочка по сроку · Сейчас</h3>${chart(["Больше 30 дней", "16–30 дней", "11–15 дней", "6–10 дней", "1–5 дней"].map(key => [key, summary.deadlines.get(key) || paymentStatsEmpty]), "")}</section>
      <section class="pay-report-card"><h3>Подача по месяцам</h3>${chart(monthSeries, 'За этот период заявок нет')}</section>
    </div>
    <section class="pay-report-card"><h3>Статус · Воронка за период</h3>
      ${chart(stages.map(([id,label]) => [label, summary.funnel.get(Number(id)) || paymentStatsEmpty]), 'За период заявок нет')}
      <p class="tk-hint">Учитываются подтверждённые этапы заявок, поданных за период. История переходов старых заявок может быть неполной.</p>
    </section>
    <section class="pay-report-card"><h3>Время согласования на этапах · За период</h3>
      ${summary.duration.size ? `<div class="pay-stats-scroll" tabindex="0" role="region" aria-label="Время согласования"><table><thead><tr><th scope="col">Этап</th><th scope="col">Замеров</th><th scope="col">Медиана, ч</th><th scope="col">Макс., ч</th></tr></thead>
      <tbody>${[...summary.duration].sort(([a],[b]) => a-b).map(([stage, values]) => {
        values.sort((a,b) => a-b);
        const middle = Math.floor(values.length / 2);
        const median = values.length % 2 ? values[middle] : (values[middle-1] + values[middle]) / 2;
        return `<tr><th scope="row">${escape(statuses[stage])}</th><td>${values.length}</td><td>${median.toFixed(1)}</td><td>${values.at(-1).toFixed(1)}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="tk-empty">За период нет переходов с полной датировкой</div>'}
    </section>
    <section class="pay-report-card"><h3>По объектам</h3>
    ${objectRows.length ? `<div class="pay-stats-scroll" tabindex="0" role="region" aria-label="По объектам"><table><thead><tr>
      <th scope="col">Объект</th><th scope="col">Заявок</th><th scope="col">Сумма заявок</th><th scope="col">Ожидают оплаты</th><th scope="col">Просрочено</th><th scope="col">Закрыто</th>
    </tr></thead><tbody>${objectRows.map(([name, data]) => `<tr><td>${escape(name)}</td>
      <td>${data.rows.length}</td><td>${money(data.cents)}</td>
      ${paymentStatsObjectCounts(data, report.today).map((count) => '<td>' + count + '</td>').join('')}</tr>`).join('')}</tbody></table></div>`
      : '<div class="tk-empty">За этот период заявок нет</div>'}</section>
    <section class="pay-report-card"><h3>Согласующие на этапе · Сейчас</h3>
      ${summary.byApprover.size ? `<div class="pay-stats-scroll" tabindex="0" role="region" aria-label="Согласующие на этапе"><table><thead><tr><th scope="col">Этап</th><th scope="col">Согласующий</th><th scope="col">Заявок</th><th scope="col">Сумма</th></tr></thead>
      <tbody>${[...summary.byApprover].sort(([a],[b]) => a-b).map(([stage, people]) =>
        [...people].sort(([a],[b]) => a.localeCompare(b,'ru')).map(([name,data]) =>
          `<tr><th scope="row">${escape(statuses[stage])}</th><td>${escape(name)}</td><td>${data.rows.length}</td><td>${money(data.cents)}</td></tr>`).join('')).join('')}</tbody></table></div>`
        : '<div class="tk-empty">Текущих заявок нет</div>'}
    </section></div>`;

    panel.querySelector('[data-pay-back]').onclick = back;
    panel.querySelector('[data-pay-stats-refresh]').onclick = refresh;
    const pdf = panel.querySelector('[data-pay-pdf]');
    pdf.disabled = !reportCurrent();
    pdf.addEventListener('click', () => {
      if (reportCurrent()) crmDashboardPdf(pdf, 'payments', 'Статистика заявок на оплату', panel.querySelector('.pay-stats'), {
        sectionSelectors: '.pay-report-card',
        meta: ['Период подачи: ' + (report.from || 'без ограничения') + ' — ' + report.end + ' (МСК)',
          'Объект: ' + (object || 'Все доступные объекты'), 'Графики: ' + (showMoney ? 'Сумма заявок, ₽' : 'Количество заявок')]
      });
    });
    panel.querySelector('[data-pay-export]').onclick = () => {
      try { crmXlsx('Статистика заявок на оплату', paymentStatsExport(report, statuses, summary)); }
      catch (error) { panel.querySelector('[data-pay-report-status]').textContent = 'Не удалось сформировать Excel.'; }
    };
    panel.querySelector('[data-pay-object]').onchange = (event) => {
      object = event.target.value;
      mount(panel, model);
      panel.querySelector('[data-pay-object]').focus();
    };
    panel.querySelector('[data-pay-range]').onclick = () => {
      const start = panel.querySelector('[data-pay-from]').value;
      const end = panel.querySelector('[data-pay-to]').value;
      if (!start || !end || start > end || end > report.today) {
        panel.querySelector('[data-pay-report-status]').textContent = 'Укажите начало и конец периода до сегодняшней даты включительно.';
        return;
      }
      range = {start, end};
      mount(panel, model);
      panel.querySelector('[data-pay-range]').focus();
    };
    panel.querySelector('[data-pay-period]').onchange = (event) => {
      days = Number(event.target.value);
      range = undefined;
      mount(panel, model);
      panel.querySelector('[data-pay-period]').focus();
    };
    panel.querySelector('[data-pay-metric]').onchange = (event) => {
      const next = event.target.value === 'sum';
      if (next === showMoney) return;
      showMoney = next;
      // Changing chart units does not change the scoped rows or report period.
      // Keep native controls, focus and table scroll positions intact.
      panel.querySelectorAll('[data-pay-chart]').forEach((chart, index) => {
        const {series, emptyText} = charts[index];
        chart.innerHTML = chartRows(series, emptyText);
      });
    };
  };
}
