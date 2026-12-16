// Export the currently displayed, already authorized report. Never reload
// CRM rows to make a PDF or transfer DOM markup, links, or original files.
const CRM_DASHBOARD_PDF_TEMPLATES = ['ceo','company','hr','aho','manager','it','payments','tasks','meetings','requests'];
function crmPdfScope() {
  try { return { token: localStorage.getItem('NOCOBASE_TOKEN'), role: ctx?.api?.auth?.role }; }
  catch (error) { return {}; }
}
function crmPdfScopeMatches(a, b) { return !!a.token && a.token === b.token && a.role === b.role; }
function crmPdfVisible(node, root) {
  if (!node || !node.getClientRects().length) return false;
  if (typeof node.checkVisibility !== 'function') throw new Error('В этом браузере нельзя надёжно проверить видимость данных. Обновите браузер.');
  if (!node.checkVisibility({ visibilityProperty:true, opacityProperty:true, checkVisibilityCSS:true, checkOpacity:true })) return false;
  for (let el = node; el; el = el.parentElement) {
    if (el.hidden || el.getAttribute('aria-hidden') === 'true' || el.matches('dialog, form, [data-pdf-ignore]')) return false;
    if (el !== node && el.matches('details:not([open])') && node.closest('summary')?.parentElement !== el) return false;
    if (el === root) return true;
  }
  return false;
}
function crmPdfText(node) {
  if (!node) return '';
  return String(node.innerText || '').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ')
    .replace(/\u00a0/g, ' ').split('\n').map(line => line.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n')
    .replace(/\s*открыть\s*[→↓]\s*$/i, '').trim();
}
function crmPdfCells(parts) { return parts.map(part => String(part ?? '').trim()); }
function crmPdfLabel(node, fallback) {
  const title = node.querySelector(':scope > [data-pdf-title], :scope > h2, :scope > h3, :scope > summary, :scope > .c-card-t, :scope > .c-alerts-t, :scope > .hr-card-t, :scope > .st-ch, :scope > .dash-card-title, :scope > .crm-dfloor-plan-title');
  const label = crmPdfText(title?.querySelector('.st-ct') || title).replace(/\s+клик\s*—\s*открыть (?:договор|карточку)\s*$/i, '');
  return label || node.getAttribute('aria-label') || fallback;
}
function crmPdfTable(table, root, sectionTitle) {
  const heading = Array.from(table.querySelectorAll('thead tr')).filter(row => crmPdfVisible(row, root)).pop();
  const head = heading ? Array.from(heading.cells).filter(cell => crmPdfVisible(cell, root)) : [];
  const columns = head.map((cell,index) => ({ index, name: crmPdfText(cell) || (index === 0 ? 'Показатель' : 'Колонка ' + (index + 1)) }))
    .filter(col => !/^(?:действи[ея]|управление|редактирование)$/i.test(col.name));
  const rows = Array.from(table.querySelectorAll('tbody tr')).filter(row => crmPdfVisible(row, root)).map(row => {
    const cells = Array.from(row.cells).filter(cell => crmPdfVisible(cell, root));
    if (cells.length === 1 && cells[0].colSpan > 1) return [crmPdfText(cells[0])];
    const expanded = cells.flatMap(cell => [crmPdfText(cell), ...Array.from({ length: Math.max(0, Math.min(20, cell.colSpan - 1)) }, () => '')]);
    return columns.length ? columns.map(col => expanded[col.index] || '') : expanded;
  });
  const result = [];
  if (!columns.length) return rows.filter(r => r.some(Boolean)).length ? [{ title: sectionTitle, headers: ['Строка'], rows: rows.filter(r => r.some(Boolean)).map(r => [r.filter(Boolean).join(' · ')]) }] : [];
  const limit = 8;
  for (let i = 1; i < columns.length || i === 1; i += limit - 1) {
    const slots = [0, ...columns.slice(i, i + limit - 1).map((_, index) => i + index)];
    const headers = slots.map(index => columns[index].name);
    const groupTitle = columns.length > limit ? sectionTitle + ' · ' + (Math.floor((i - 1) / (limit - 1)) + 1) : sectionTitle;
    result.push({ title: groupTitle, headers: headers, rows: rows.map(row => slots.map(index => row[index] || '')).filter(row => row.some(Boolean)) });
  }
  return result;
}
function crmPdfCapture(root, options) {
  const source = options.sectionSelectors;
  const nodes = source ? Array.from(root.querySelectorAll(source)) : [root];
  const sections = [];
  const tileSelector = '.c-tile,.dash-tile,.hr-tile,.st-tile,.it-tile,.pay-report-tile,.tk-view,[data-pdf-metric]';
  const lineSelector = '.c-row,.c-chip,.c-alerts.ok,.dash-row,.dash-gap,.dash-obj,.dash-rest,.hr-al,.hr-lines > div,.crm-dfloor-legend small,.crm-dfloor-side li,.crm-dfloor-attention .rq-row,.tk-view,.st-note,.st-hint,.rq-empty,.c-empty,.hr-empty,.hr-hint,.it-empty,.dash-empty,.mt-state,p,small[data-pdf-message]';
  for (const node of nodes) {
    if (!crmPdfVisible(node, root)) continue;
    const title = crmPdfLabel(node, options.sectionTitle || 'Сводные показатели');
    const metrics = Array.from(node.querySelectorAll(tileSelector)).filter(tile => crmPdfVisible(tile, root)).map(tile => {
      const label = tile.querySelector('.dash-tile-label,.hr-tile-l,.st-tl,.tk-view .l,[data-pdf-label],:scope > span');
      const value = tile.querySelector('.dash-tile-value,.hr-tile-v,.st-tv,.tk-view .n,[data-pdf-value],:scope > b,:scope > strong');
      const detail = tile.querySelector('.dash-tile-note,.hr-tile-n,.st-tn,.tk-view .l:last-child,[data-pdf-note],:scope > i,:scope > small');
      const valueText = crmPdfText(value);
      return crmPdfCells([crmPdfText(label), value?.querySelector('.dash-edit') ? valueText.replace(/\s+изменить\s*$/i, '') : valueText, crmPdfText(detail)]);
    }).filter(row => row[0] && (row[1] || row[2]));
    if (metrics.length) sections.push({ title: title, kind: 'cards', rows: metrics });
    const details = (node.matches(lineSelector) ? [node] : Array.from(node.querySelectorAll(lineSelector))).filter(line =>
      crmPdfVisible(line, root) && !line.closest('table,' + tileSelector) &&
      (line === node || !line.parentElement.closest(lineSelector))).map(line => line.matches('.c-chip') ? crmPdfOneLine(crmPdfText(line)) : crmPdfText(line)).filter(Boolean);
    if (details.length) sections.push({ title: metrics.length ? title + ' · подробности' : title, kind: 'notes', rows: details.map(line => [line]) });
    const chart = Array.from(node.querySelectorAll('.pay-chart-row')).filter(row => crmPdfVisible(row, root)).map(row => {
      const label = row.querySelector('.pay-chart-label > span');
      const value = row.querySelector('.pay-chart-label > b');
      const width = row.querySelector('.pay-chart-bar')?.style.width || '';
      return [crmPdfText(label), crmPdfText(value), width];
    }).filter(row => row[0] && row[1] && /^\d+(?:\.\d+)?%$/.test(row[2]));
    if (chart.length) sections.push({ title: title, kind: 'bars', rows: chart });
    const tables = Array.from(node.querySelectorAll('table')).filter(table => crmPdfVisible(table, root));
    tables.forEach((table,index) => {
      const name = table.getAttribute('aria-label') || (tables.length > 1 ? title + ' · таблица ' + (index + 1) : title);
      sections.push(...crmPdfTable(table, root, name));
    });
  }
  return sections;
}
function crmPdfOneLine(text) { return String(text || '').replace(/\s+/g,' ').trim(); }
function crmPdfReportPayload(template, title, root, options) {
  const sections = options.sections || crmPdfCapture(root, options);
  return { template, title: crmPdfOneLine(title).slice(0,120), meta: (options.meta || []).map(crmPdfOneLine).filter(Boolean),
    sections: sections.length ? sections.map(section => ({
      ...section, title: crmPdfOneLine(section.title).slice(0,140) || 'Данные',
      ...(section.headers ? { headers: section.headers.map(header => crmPdfOneLine(header).slice(0,90)) } : {})
    })) : [{ title: 'Данные', headers: ['Данные'], rows: options.empty ? [[options.empty]] : [] }]
  };
}
async function crmDashboardPdf(button, template, title, root, options = {}) {
  if (!root || !button || button.disabled || !root.isConnected || !button.isConnected || !CRM_DASHBOARD_PDF_TEMPLATES.includes(template)) return;
  const identity = crmPdfScope();
  const current = () => root.isConnected && button.isConnected && crmPdfScopeMatches(identity, crmPdfScope()) && (!options.isCurrent || options.isCurrent());
  if (!current()) return;
  let status = button.nextElementSibling;
  if (!status || !status.matches('[data-pdf-feedback]')) {
    status = document.createElement('span');
    status.setAttribute('data-pdf-feedback', '');
    status.setAttribute('role','status');
    status.style.cssText = 'font-size:12px;color:#5b6478;';
    button.after(status);
  }
  const originalLabel = button.textContent;
  button.disabled = true; button.textContent = 'Готовим PDF…'; status.textContent = '';
  try {
    const payload = crmPdfReportPayload(template, title, root, options);
    const body = JSON.stringify(payload);
    if (new Blob([body]).size > 512 * 1024 || payload.sections.length > (template === 'company' ? 250 : 30) ||
        payload.sections.reduce((sum, section) => sum + section.rows.length, 0) > 1600) throw new Error('Слишком большой отчёт. Сузьте период или фильтр.');
    const response = await fetch('/rqsvc/dashboard-pdf', {
      method:'POST', headers:{ Authorization:'Bearer ' + identity.token, 'Content-Type':'application/json' }, body:body
    });
    if (!current()) return;
    if (response.status === 413) throw new Error('Слишком большой отчёт. Сузьте период или фильтр.');
    if (!response.ok || !/^application\/pdf\b/i.test(response.headers.get('Content-Type') || '')) throw new Error('Не удалось сформировать PDF. Попробуйте ещё раз.');
    const blob = await response.blob();
    if (!current()) return;
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url;
    link.download = title.replace(/[\\/:*?"<>|]+/g,' ').trim().slice(0,120) + '.pdf';
    document.body.appendChild(link);
    try { link.click(); status.textContent = 'PDF скачан'; }
    finally { link.remove(); setTimeout(function() { URL.revokeObjectURL(url); }, 3000); }
  } catch (error) {
    if (current()) status.textContent = error.message || 'Не удалось скачать PDF';
  } finally {
    if (button.isConnected) { button.disabled = false; button.textContent = originalLabel; }
  }
}
