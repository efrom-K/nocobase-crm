const paymentStatsDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Moscow' });

function paymentStats(rows, days, now) {
  const today = paymentStatsDate.format(now);
  const from = days ? paymentStatsDate.format(new Date(+now - (days - 1) * 86400000)) : '';
  const groups = new Map([
    ['all', { rows: [], cents: 0n }],
    ['overdue', { rows: [], cents: 0n }],
    ['mine', { rows: [], cents: 0n }],
  ]);
  const objects = new Map();
  function add(map, key, row, cents) {
    if (!map.has(key)) map.set(key, { rows: [], cents: 0n });
    const group = map.get(key);
    group.rows.push(row);
    group.cents += cents;
  }
  for (const row of rows) {
    if (days) {
      const created = new Date(row.created);
      if (!row.created || !Number.isFinite(+created)) continue;
      const date = paymentStatsDate.format(created);
      if (date < from || date > today) continue;
    }
    const cents = Number.isFinite(row.amount) ? BigInt(Math.round(row.amount * 100)) : 0n;
    add(groups, 'all', row, cents);
    add(groups, 'stage:' + row.status, row, cents);
    if (row.needsAction) add(groups, 'mine', row, cents);
    if (row.status >= 2 && row.status <= 4 && row.due && row.due.slice(0, 10) < today) {
      add(groups, 'overdue', row, cents);
    }
    add(objects, row.object || 'Без объекта', row, cents);
  }
  return { groups, objects };
}

function paymentStatsDashboard() {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function money(cents) {
    const absolute = cents < 0n ? -cents : cents;
    return (cents < 0n ? '−' : '') + (absolute / 100n).toLocaleString('ru-RU') + ',' + String(absolute % 100n).padStart(2, '0') + ' ₽';
  }
  const periods = [[0, 'За всё время'], [7, 'За 7 дней'], [30, 'За 30 дней'], [90, 'За 90 дней']];
  const labels = { all: 'Все заявки', overdue: 'Просрочена оплата', mine: 'Ждут моего действия' };
  let days = 0;
  let selection = '';

  return function mount(panel, model) {
    const {rows, statuses, renderList, bindCards, refresh, back} = model;
    const {groups, objects} = paymentStats(rows, days, new Date());
    const empty = { rows: [], cents: 0n };
    const stages = Object.entries(statuses).filter(([id]) => id !== '0' || groups.has('stage:0'));
    const objectRows = [...objects].sort(([name, a], [other, b]) => b.rows.length - a.rows.length || name.localeCompare(other, 'ru'));
    const total = groups.get('all').rows.length;
    const group = groups.get(selection) || empty;
    const title = labels[selection] || statuses[selection.slice(6)] || '';
    const tile = (key, label) => {
      const {rows, cents} = groups.get(key) || empty;
      return `<button type="button" class="tk-view${selection === key ? ' on' : ''}${key === 'overdue' && rows.length ? ' bad' : ''}"
        data-pay-stat="${key}" aria-pressed="${selection === key}"><span class="l">${escape(label)}</span><b class="n">${rows.length}</b><span class="l">${money(cents)}</span></button>`;
    };

    panel.innerHTML = `<div class="tk-filters">
      <button type="button" class="tk-btn" data-pay-back>← К заявкам</button>
      <select aria-label="Период по дате подачи" data-pay-period>${periods.map(([value, name]) =>
        `<option value="${value}"${value === days ? ' selected' : ''}>${name}</option>`).join('')}</select>
      <button type="button" class="tk-btn" data-pay-stats-refresh>Обновить</button>
    </div>
    <div class="tk-hint" style="margin-bottom:8px">Период по дате подачи · Только доступные вам заявки</div>
    <div class="tk-views">${Object.entries(labels).map(([key, label]) => tile(key, label)).join('')}</div>
    <h3>По этапам</h3><div class="tk-views">${stages.map(([id, name]) => tile('stage:' + id, name)).join('')}</div>
    ${selection ? `<h3>${escape(title)}</h3>${renderList(group.rows, 'Заявок в этой группе нет')}` : ''}
    <h3>По объектам</h3>
    ${total ? `<div class="tk-list">${objectRows.map(([name, data]) =>
      `<div class="tk-row"><div class="tk-row-title">${escape(name)}</div>
       <div class="tk-row-side"><b>${data.rows.length}</b><div class="tk-hint">${money(data.cents)}</div></div></div>`).join('')}</div>`
      : '<div class="tk-empty">За этот период заявок нет</div>'}`;
    panel.querySelector('[data-pay-back]').onclick = back;
    panel.querySelector('[data-pay-stats-refresh]').onclick = refresh;
    panel.querySelector('[data-pay-period]').onchange = (event) => {
      days = Number(event.target.value);
      mount(panel, model);
      panel.querySelector('[data-pay-period]').focus();
    };
    panel.querySelectorAll('[data-pay-stat]').forEach((button) => {
      button.onclick = () => {
        selection = selection === button.dataset.payStat ? '' : button.dataset.payStat;
        mount(panel, model);
        panel.querySelector('[data-pay-stat="' + button.dataset.payStat + '"]').focus();
      };
    });
    bindCards();
  };
}
