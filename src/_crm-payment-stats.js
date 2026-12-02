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

function paymentStats(rows, days, now) {
  const today = paymentStatsDate.format(now);
  const from = days ? paymentStatsDate.format(new Date(+now - (days - 1) * 86400000)) : '';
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
    if (days && (!date || date < from || date > today)) continue;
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
  return { groups, objects, months, from, today };
}

function paymentStatsObjectCounts(group, today) {
  return [
    group.rows.filter(paymentStatsWaiting).length,
    group.rows.filter((row) => paymentStatsOverdue(row, today)).length,
    group.rows.filter((row) => row.status === 6).length,
  ];
}

function paymentStatsExport(report, statuses) {
  const { groups, objects, months, from, today } = report;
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
    filters: [['Дата подачи', from ? from + ' — ' + today : 'За всё время'], ['На дату', today]],
    notes: [
      ['Сводка', 'Показатели могут пересекаться. Просрочка входит в число заявок, ожидающих оплаты.'],
      ['Суммы', 'Суммы взяты из заявок. Пустая сумма не участвует в денежном итоге.'],
      ['Этапы', 'Текущие этапы заявок, поданных в выбранном периоде.'],
      ['Просрочка оплаты', 'Срок раньше отчётной даты, заявка ещё на согласовании или оплате.'],
      ['Динамика', 'Подача по месяцам (МСК). За неполный месяц используется только выбранный период.'],
    ],
    sheets: [
      sheet('Сводка', 'Показатель', results(groups, Object.entries(paymentStatsLabels))),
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
      .pay-stats .tk-view { width:100%; min-width:0; }
      .pay-stats-charts { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(310px,100%),1fr)); gap:12px; }
      .pay-report-card { border:1px solid #dfe3ec; border-radius:8px; padding:12px; margin-bottom:12px; min-width:0; background:#fff; }
      .pay-chart-row { display:block; width:100%; padding:5px 0; color:#1f2433; font:inherit; text-align:left; border:none; background:none; }
      button.pay-chart-row { cursor:pointer; }
      button.pay-chart-row:hover, .pay-chart-row[aria-pressed=true] { color:#1c2d58; background:#eef2f9; }
      .pay-chart-label { display:flex; justify-content:space-between; gap:6px; font-size:12.5px; }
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
  let days = 0;
  let selection = '';
  let showMoney = false;

  return function mount(panel, model) {
    const {rows, statuses, renderList, bindCards, refresh, back} = model;
    const report = paymentStats(rows, days, new Date());
    const {groups, objects, months} = report;
    const stages = Object.entries(statuses).filter(([id]) => id !== '0' || groups.has('stage:0'));
    const objectRows = [...objects].sort(([name, a], [other, b]) => b.rows.length - a.rows.length || name.localeCompare(other, 'ru'));
    const stageSeries = stages.map(([id, label]) => [label, groups.get('stage:' + id) || paymentStatsEmpty, 'stage:' + id]);
    const monthSeries = [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, group]) => [month, group]);
    const group = groups.get(selection) || paymentStatsEmpty;
    const title = paymentStatsLabels[selection] || statuses[selection.slice(6)] || '';
    const tile = (key, label) => {
      const result = groups.get(key) || paymentStatsEmpty;
      return `<button type="button" class="tk-view${selection === key ? ' on' : ''}${key === 'overdue' && result.rows.length ? ' bad' : ''}"
        data-pay-stat="${key}" aria-pressed="${selection === key}"><span class="l">${escape(label)}</span><b class="n">${result.rows.length}</b><span class="l">${money(result.cents)}</span></button>`;
    };

    function chart(series, emptyText) {
      if (!series.length) return '<div class="tk-empty">' + emptyText + '</div>';
      const value = (item) => showMoney ? Number(item.cents) : item.rows.length;
      const scale = series.reduce((max, [, item]) => Math.max(max, Math.abs(value(item))), 1);
      return series.map(([label, item, key]) => {
        const tag = key ? 'button' : 'div';
        return `<${tag} class="pay-chart-row"${key ? ` type="button" data-pay-chart="${key}" aria-pressed="${selection === key}"` : ''}>
          <span class="pay-chart-label"><span>${escape(label)}</span><b>${showMoney ? money(item.cents) : item.rows.length}</b></span>
          <span aria-hidden="true" class="pay-chart-track"><span class="pay-chart-bar" style="width:${Math.abs(value(item)) / scale * 100}%"></span></span>
        </${tag}>`;
      }).join('');
    }

    panel.innerHTML = `<div class="pay-stats"><div class="tk-filters">
      <button type="button" class="tk-btn" data-pay-back>← К заявкам</button>
      <select aria-label="Период по дате подачи" data-pay-period>${periods.map(([value, name]) =>
        `<option value="${value}"${value === days ? ' selected' : ''}>${name}</option>`).join('')}</select>
      <button type="button" class="tk-btn" data-pay-stats-refresh>Обновить</button>
      <button type="button" class="tk-btn pri" data-pay-export${groups.get('all').rows.length ? '' : ' disabled'}>Выгрузить в Excel</button>
    </div>
    <div role="status" data-pay-report-status></div>
    <section class="pay-report-card"><h3>Сводка</h3>
      <p class="tk-hint">Период по дате подачи (МСК). Этапы и просрочка показаны на сегодня. Суммы берутся из доступных вам заявок.</p>
      <div class="tk-views">${Object.entries(paymentStatsLabels).map(([key, label]) => tile(key, label)).join('')}</div>
    </section>
    ${selection ? `<section class="pay-report-card"><h3>${escape(title)} · ${group.rows.length}</h3>${renderList(group.rows, 'Заявок в этой группе нет')}</section>` : ''}
    <div class="pay-stats-head"><h3>Графики</h3><select aria-label="Показатель графиков" data-pay-metric>
      <option value="count">Количество заявок</option><option value="sum"${showMoney ? ' selected' : ''}>Сумма заявок, ₽</option></select></div>
    <div class="pay-stats-charts">
      <section class="pay-report-card"><h3>Текущие этапы</h3>${chart(stageSeries, 'Этапов нет')}</section>
      <section class="pay-report-card"><h3>Подача по месяцам</h3>${chart(monthSeries, 'За этот период заявок нет')}</section>
    </div>
    <section class="pay-report-card"><h3>По объектам</h3>
    ${objectRows.length ? `<div class="pay-stats-scroll"><table><thead><tr>
      <th scope="col">Объект</th><th scope="col">Заявок</th><th scope="col">Сумма заявок</th><th scope="col">Ожидают оплаты</th><th scope="col">Просрочено</th><th scope="col">Закрыто</th>
    </tr></thead><tbody>${objectRows.map(([name, data]) => `<tr><td>${escape(name)}</td>
      <td>${data.rows.length}</td><td>${money(data.cents)}</td>
      ${paymentStatsObjectCounts(data, report.today).map((count) => '<td>' + count + '</td>').join('')}</tr>`).join('')}</tbody></table></div>`
      : '<div class="tk-empty">За этот период заявок нет</div>'}</section></div>`;

    panel.querySelector('[data-pay-back]').onclick = back;
    panel.querySelector('[data-pay-stats-refresh]').onclick = refresh;
    panel.querySelector('[data-pay-export]').onclick = () => {
      try { crmXlsx('Статистика заявок на оплату', paymentStatsExport(report, statuses)); }
      catch (error) { panel.querySelector('[data-pay-report-status]').textContent = 'Не удалось сформировать Excel.'; }
    };
    panel.querySelector('[data-pay-period]').onchange = (event) => {
      days = Number(event.target.value);
      mount(panel, model);
      panel.querySelector('[data-pay-period]').focus();
    };
    panel.querySelector('[data-pay-metric]').onchange = (event) => {
      showMoney = event.target.value === 'sum';
      mount(panel, model);
      panel.querySelector('[data-pay-metric]').focus();
    };
    panel.querySelectorAll('[data-pay-stat], [data-pay-chart]').forEach((button) => {
      button.onclick = () => {
        const attr = button.hasAttribute('data-pay-stat') ? 'data-pay-stat' : 'data-pay-chart';
        const key = button.getAttribute(attr);
        selection = selection === key ? '' : key;
        mount(panel, model);
        panel.querySelector('[' + attr + '="' + key + '"]').focus();
      };
    });
    bindCards();
  };
}
