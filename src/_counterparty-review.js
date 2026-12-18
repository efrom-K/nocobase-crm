// Contract-bound UI. The host NocoBase block provides authToken, ctx, innValid and the shared registry lookup.
function wireCounterpartyReview(root, collection, id, rec) {
  const parent = root.querySelector('#cm-body');
  if (!parent || !Number.isSafeInteger(Number(id)) || Number(id) < 1) return;
  if (root.__counterpartyCleanup) root.__counterpartyCleanup();
  const panel = document.createElement('details');
  panel.className = 'cm-section cm-counterparty-review';
  const summary = document.createElement('summary');
  summary.textContent = 'Проверка контрагента';
  summary.style.cssText = 'cursor:pointer;font-weight:600';
  const result = document.createElement('div');
  result.setAttribute('aria-live','polite');
  result.style.cssText='display:grid;gap:6px;margin-top:8px;overflow-wrap:anywhere;font-size:13px';
  panel.append(summary,result);
  parent.prepend(panel);
  let number = String(rec.inn || ''), type = rec.tenant_type || '', serial = 0, timer;
  let last = '', lastAuth = null, fetched = 0;
  function line(text) { const e=document.createElement('div'); e.textContent=text; result.appendChild(e); }
  function link(label,url) {
    const a=document.createElement('a'); a.href=url; a.textContent=label; a.target='_blank';
    a.rel='noopener noreferrer'; a.referrerPolicy='no-referrer'; return a;
  }
  function show(report, party, key) {
    result.replaceChildren();
    line('ИНН ' + number + (report.saved ? '' : ' · значение в форме; договор не изменён'));
    const f=report.fns;
    if (f.status==='unavailable') line('ФНС: снимок не загружен или недоступен. Долг не проверен.');
    if (f.status==='not_applicable') line('ФНС: набор задолженности охватывает юрлица, не ИП.');
    if (f.status==='record' || f.status==='not_listed') {
      line(f.status==='record' ? 'ФНС: на '+f.asOf+' опубликовано '+String(f.amount).replace('.',',')+' ₽ задолженности.' :
        'ФНС: на '+f.asOf+' строки по этому ИНН в наборе нет. Это не означает отсутствия долгов.');
      line('Опубликовано: '+f.published+'. Последующие платежи могли не попасть в снимок.');
      if (f.stale) line('Снимок старше 120 дней — перепроверьте перед подписанием.');
    }
    const s = party && party.found && party.values && party.values.tenant_type===key;
    if (s) {
      const flags = {ACTIVE:'действует',LIQUIDATING:'ликвидируется',LIQUIDATED:'ликвидирована',BANKRUPT:'в реестре указан статус банкротства',REORGANIZING:'реорганизуется'};
      line('DaData · ЕГРЮЛ/ЕГРИП: '+(party.name || 'без названия')+'; '+(flags[party.status] || 'статус не указан')+'. Получено из справочника: '+String(party.checkedAt).slice(0,10)+'.');
    } else if (party==='waiting') line('DaData: ждём ответа справочника…');
    else if (party && party.found===false) line('DaData: запись не найдена. Это не юридическое заключение.');
    else line('DaData: нет доступной сверки реквизитов. Статус не подтверждён.');
    const refs = document.createElement('div');
    [
      ['ФНС: набор данных','https://www.nalog.gov.ru/rn77/opendata/7707329152-debtam/'],
      ['Прозрачный бизнес','https://pb.nalog.ru/'],['Исполнительные производства','https://fssp.gov.ru/iss/ip'],
      ['Банкротство','https://bankrot.fedresurs.ru/'],['Арбитражные дела','https://kad.arbitr.ru/'],
      ['DaData: сведения','https://dadata.ru/api/find-party/']
    ].forEach(function(ref,i){ if(i) refs.appendChild(document.createTextNode(' · ')); refs.appendChild(link(ref[0],ref[1])); });
    result.appendChild(refs);
    line('Ссылки для ручной проверки. Решение принимает сотрудник; договор не блокируется.');
  }
  function schedule() {
    clearTimeout(timer);
    const mine=++serial;
    const validType=type || (number.length===10 ? 'Юрлицо' : '');
    if (!/^(?:[0-9]{10}|[0-9]{12})$/.test(number) || !innValid(number) || /^0+$/.test(number) ||
        (number.length===10 ? validType!=='Юрлицо' : validType!=='ИП')) {
      last=''; result.textContent='Укажите корректный ИНН юрлица или выберите тип «ИП». Частных лиц не проверяем.'; return;
    }
    const role=ctx.api.auth && ctx.api.auth.role || '';
    const auth=authToken();
    const cacheKey=[number, validType, role].join(':');
    if (auth===lastAuth && last===cacheKey && Date.now()-fetched<60000) return;
    last=''; result.textContent='Проверяем источники…';
    timer=setTimeout(async function(){
      const same=()=>mine===serial && panel.isConnected && panel.open && role===(ctx.api.auth && ctx.api.auth.role || '') && auth===authToken();
      if (!same()) return;
      try {
        const headers={Authorization:'Bearer '+auth,'Content-Type':'application/json'};
        if(role) headers['X-Role']=role;
        const rsp=await fetch('/rqsvc/registry/counterparty-review',{method:'POST',headers:headers,
          body:JSON.stringify({collection:collection,id:Number(id),inn:number,partyType:validType})});
        if (!same()) return;
        if(!rsp.ok) throw new Error(rsp.status===401 || rsp.status===403 ? 'Нет доступа к проверке для этой карточки.' : 'Проверка временно недоступна.');
        const report=await rsp.json();
        // Reuse the standard requisites result; opening this panel sends no extra DaData requests.
        if (!same()) return;
        const pending=existingPartyLookup(number);
        show(report,pending?'waiting':null,validType);
        if (pending) {
          const party=await Promise.resolve(pending).catch(function(){return null;});
          if (!same()) return;
          show(report,party,validType);
        }
        last=cacheKey; lastAuth=auth; fetched=Date.now();
      } catch (e) {
        if(same()) result.textContent=(e.message==='Нет доступа к проверке для этой карточки.' ? e.message : 'Проверка временно недоступна.')+' Карточку можно сохранить.';
      }
    },350);
  }
  function changed(e) {
    const f=e.target && e.target.getAttribute('data-field');
    if(f!=='inn' && f!=='tenant_type')return;
    if(f==='inn') number=String(e.target.value || '').trim();
    if(f==='tenant_type') type=String(e.target.value || '');
    const scope=e.target.closest('.cm-stage-form,[data-active-form]');
    const other=scope && scope.querySelector('[data-field="'+(f==='inn'?'tenant_type':'inn')+'"]');
    if(other) {if(f==='inn') type=other.value;else number=String(other.value || '').trim();}
    last=''; panel.open=true; schedule();
  }
  panel.addEventListener('toggle',function(){if(panel.open) schedule(); else {clearTimeout(timer);serial++;}});
  root.addEventListener('input',changed);
  root.addEventListener('change',changed);
  root.__counterpartyCleanup=function(){clearTimeout(timer);serial++;root.removeEventListener('input',changed);root.removeEventListener('change',changed);panel.remove();};
}
