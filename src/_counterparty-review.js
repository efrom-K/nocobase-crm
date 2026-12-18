// Contract-bound UI: reuse the existing INN lookup, without a second DaData request.
const COUNTERPARTY_REVIEW_STYLE = `
  .cm-counterparty-result { grid-column:1 / -1; width:100%; min-width:0; max-width:100%; box-sizing:border-box;
    margin:3px 0 6px; color:#465269; overflow-wrap:anywhere; line-height:1.45; }
  .cm-counterparty-result[hidden] { display:none !important; }
  .cm-counterparty-result p { margin:0; }
  .cm-counterparty-result p+p { margin-top:2px; }
  .cm-counterparty-result .cm-review-heading { color:#1f2433; font-weight:600; }
  .cm-counterparty-result .cm-review-positive { color:#1f693f; }
  .cm-counterparty-result .cm-review-alert { color:#9c2534; }
  .cm-counterparty-result .cm-review-caution { color:#785000; }
  .cm-counterparty-result .cm-review-icon { margin-inline-end:5px; font-weight:600; }
  .cm-counterparty-result a { color:#1c2d58; text-decoration:underline; text-underline-offset:2px; }
  .cm-counterparty-result .cm-review-links { margin-top:5px; display:flex; flex-wrap:wrap; gap:4px 12px; }
  .cm-counterparty-result .cm-review-links a { min-width:0; max-width:100%; }
`;
function wireCounterpartyReview(root, collection, id, rec) {
  if (root.__counterpartyCleanup) root.__counterpartyCleanup();
  if (!Number.isSafeInteger(Number(id)) || Number(id) < 1) return;
  if (!document.getElementById('cm-counterparty-style')) {
    const css = document.createElement('style'); css.id = 'cm-counterparty-style';
    css.textContent = COUNTERPARTY_REVIEW_STYLE; document.head.appendChild(css);
  }
  const result = document.createElement('div');
  result.className='cm-bik-hint cm-counterparty-result';
  result.setAttribute('role','status');
  result.setAttribute('aria-label','Проверка контрагента по ИНН');
  result.setAttribute('aria-live','polite');
  result.setAttribute('aria-atomic','true');
  result.hidden=true;
  const boundToken=authToken(), boundRole=ctx.api.auth?.role || '';
  let timer, pending, last, generation=0, anchor, manualNpd;
  function line(text, tone) {
    const e=document.createElement('p');
    if(tone) e.className='cm-review-'+tone;
    const glyph={positive:'✓',alert:'!',caution:'⚠'}[tone];
    if(glyph) {
      const icon=document.createElement('span'); icon.className='cm-review-icon';
      icon.setAttribute('aria-hidden','true'); icon.textContent=glyph; e.appendChild(icon);
    }
    e.appendChild(document.createTextNode(text)); result.appendChild(e);
  }
  function link(label,url) {
    const a=document.createElement('a'); a.href=url; a.textContent=label; a.target='_blank';
    a.rel='noopener noreferrer'; a.referrerPolicy='no-referrer'; return a;
  }
  function displayDate(iso) { return String(iso || '').slice(0,10).split('-').reverse().join('.'); }
  function displayMoney(amount) {
    return String(amount).replace(/\B(?=(\d{3})+\.)/g,'\u202f').replace('.',',')+' ₽';
  }
  function registryOgrn(raw, individual) {
    const n=String(raw || '').replace(/[\s-]/g,''), length=individual ? 15 : 13;
    if(n.length!==length || !/^[0-9]+$/.test(n) || /^0+$/.test(n)) return '';
    return Number(n.slice(0,-1)) % (individual ? 13 : 11) % 10 === Number(n[length-1]) ? n : '';
  }
  function affiliationLink() {
    return link('ФНС: участие в ЮЛ (руководитель или учредитель)', 'https://pb.nalog.ru/');
  }
  function show(report, party, entry, number, enteredOgrn) {
    result.replaceChildren();
    line('Проверка контрагента'+(report.saved ? '' : ' · ИНН из формы'),'heading');
    const key=entry.type, individual=key==='ИП', registry=individual ? 'ЕГРИП' : 'ЕГРЮЛ';
    const p=party && party.found && party.inn===number && party.values?.tenant_type===key;
    if (p) {
      const labels={ACTIVE:individual ? 'ИП действует' : 'действует',
        LIQUIDATING:individual ? 'прекращает деятельность' : 'ликвидируется',
        LIQUIDATED:individual ? 'ИП прекратил деятельность' : 'ликвидирована',
        BANKRUPT:'банкротство по статусу '+registry,REORGANIZING:'реорганизуется'};
      const tone=party.status==='ACTIVE' ? 'positive' :
        ['LIQUIDATING','LIQUIDATED','BANKRUPT'].includes(party.status) ? 'alert' : 'caution';
      line('Регистрация: '+(party.name || 'без названия')+' · '+(labels[party.status] || 'статус не указан')
        +'. '+registry+' через DaData, получено '+displayDate(party.checkedAt)+'.',tone);
      const entered=registryOgrn(enteredOgrn,individual), registered=registryOgrn(party.values.ogrn,individual);
      const ogrn=individual ? 'ОГРНИП' : 'ОГРН';
      if(entered && registered && entered!==registered)
        line(ogrn+' в карточке не совпадает с '+ogrn+' из '+registry+' по этому ИНН. Сверьте реквизиты.','caution');
    } else if (party==='waiting') line('DaData: регистрационный статус проверяется…');
    else if (party && party.found===false) line('DaData: запись не найдена. Регистрационный статус не подтверждён.','caution');
    else line('DaData: регистрационный статус недоступен.','caution');

    const f=report.fns;
    if (f.status==='unavailable') line('ФНС: снимок недоступен. Задолженность не проверена.','caution');
    if (f.status==='not_applicable') line('ФНС: выгрузка задолженности только для юрлиц. Долги ИП по ней не проверяются.');
    if (f.status==='record' || f.status==='not_listed') {
      const exists=f.status==='record', positiveAmount=exists && /[1-9]/.test(String(f.amount));
      line('ФНС · на '+displayDate(f.asOf)+': '+(exists ? 'опубликована сумма задолженности '+displayMoney(f.amount)+'.'
        : 'опубликованной налоговой задолженности не найдено.'),exists ? (positiveAmount && !f.stale ? 'alert' : 'caution') : '');
      line('Снимок опубликован '+displayDate(f.published)+'. Последующие сведения могут отличаться.');
      if (f.stale) line('Снимок старше 120 дней. Используйте более свежие сведения перед подписанием.','caution');
    }
    const refs=document.createElement('div'); refs.className='cm-review-links';
    [
      ['Выгрузка ФНС','https://www.nalog.gov.ru/rn77/opendata/7707329152-debtam/'],
      ['Прозрачный бизнес','https://pb.nalog.ru/'],['Исполнительные производства','https://fssp.gov.ru/iss/ip'],
      ['Банкротство','https://bankrot.fedresurs.ru/'],['Арбитражные дела','https://kad.arbitr.ru/'],
      ['DaData','https://dadata.ru/api/find-party/']
    ].forEach(function(ref){refs.appendChild(link(ref[0],ref[1]));});
    refs.appendChild(affiliationLink()); result.appendChild(refs);
  }
  function showNpd(status, entry) {
    result.replaceChildren();
    const date=displayDate(entry.date);
    const context=entry.today ? ' (сегодня; дата договора не указана)' :
      entry.dateFromForm ? ' (дата из формы)' : ' (дата договора)';
    if(status===true) line('ФНС: НПД подтверждён на '+date+context+'.','positive');
    else if(status===false) line('ФНС: НПД не подтверждён на '+date+context+'.','caution');
    else line('ФНС: статус НПД на '+date+context+' сейчас недоступен.','caution');
    line('НПД — статус налогового режима, не проверка долгов.');
    const refs=document.createElement('div');refs.className='cm-review-links';
    refs.appendChild(link('Проверить НПД в ФНС','https://npd.nalog.ru/check-status/'));
    refs.appendChild(affiliationLink());
    if(status===true && entry.manual && manualNpd) {
      const offer=manualNpd, mark=document.createElement('button');
      mark.type='button'; mark.className='cm-btn-save'; mark.textContent='Отметить как самозанятого';
      mark.addEventListener('click',function(){
        const c=live() && current(); if(c?.edit && c.type==='Физлицо' && c.number===offer.inn && manualNpd===offer) offer.confirm();
      });
      refs.appendChild(mark);
    }
    result.appendChild(refs);
  }
  function showNpdNoDate(reason) {
    result.replaceChildren();line(reason,'caution');
    const refs=document.createElement('div');refs.className='cm-review-links';
    refs.appendChild(affiliationLink());result.appendChild(refs);
  }
  function showAffiliations(a) {
    if (!a || a.status==='disabled' || a.status==='not_applicable') return;
    if (a.status!=='ok') {
      line(a.status==='limited' ? 'DaData: достигнут лимит проверки участия в ЮЛ.' :
        'DaData: данные об участии в ЮЛ недоступны.','caution');
      return;
    }
    function roleFact(label,r) {
      if(r?.status!=='ok') { line(label+': '+(r?.status==='limited'?'лимит DaData':'данные недоступны')+'.','caution'); return; }
      const parts=[(r.incomplete?'не менее ':'')+r.organizations+' ЮЛ по результатам DaData'];
      if(r.organizations>r.unknownStatus) parts.push('действующих среди полученных: '+r.active);
      if(r.unknownStatus) parts.push('статус неизвестен: '+r.unknownStatus);
      line(label+': '+parts.join(' · ')+'.',r.incomplete?'caution':'');
    }
    line('Участие в ЮЛ · DaData, получено '+displayDate(a.checkedAt)+'.');
    roleFact('Учредитель (участник)',a.founder);roleFact('Руководитель',a.manager);
  }
  async function fetchAffiliations(headers, signal) {
    try {
      const r=await fetch('/rqsvc/registry/counterparty-affiliations',{method:'POST',headers:headers,signal:signal,
        body:JSON.stringify({collection:collection,id:Number(id)})});
      return r.ok ? await r.json() : {status:'unavailable'};
    } catch { return {status:'unavailable'}; }
  }
  function current() {
    // Visibility checks have no layout read: card edit/view and stage collapses use explicit display.
    function visible(el) {
      for (let p=el;p && p!==root;p=p.parentElement) if(p.hidden || p.style.display==='none') return false;
      return true;
    }
    const storedDate=root.querySelector('[data-npd-signed-date]')?.getAttribute('data-npd-signed-date') ?? rec.date_signed;
    const dateInput=Array.from(root.querySelectorAll('[data-field="date_signed"]')).find(visible);
    const dateDate=dateInput ? dateInput.value : storedDate;
    const dateFromForm=!!dateInput && (npdIsoDate(dateDate)!==npdIsoDate(storedDate));
    const edit=Array.from(root.querySelectorAll('[data-field="inn"]')).find(visible);
    if (edit) {
      const form=edit.closest('.cm-stage-form,[data-active-form]') || edit.parentElement;
      const section=edit.closest('.cm-section');
      const group=section && form.contains(section) ? section : form; // quick form nests the counterparty section
      const typeEl=group.querySelector('[data-field="tenant_type"]') || form.querySelector('[data-field="tenant_type"]');
      return {group:group, before:group.querySelector('.cm-stage-edit-actions'),
        number:String(edit.value || '').trim(), type:typeEl ? typeEl.value : rec.tenant_type,
        ogrn:group.querySelector('[data-field="ogrn"]')?.value,
        edit:true, date:dateDate, dateFromForm:dateFromForm};
    }
    const view=Array.from(root.querySelectorAll('[data-inn-ro]')).find(visible);
    if (!view) return null;
    const group=view.closest('.cm-grid') || view.closest('.cm-row');
    return {group:group, before:null, number:view.getAttribute('data-inn-ro'),
      type:view.getAttribute('data-inn-review-type') ?? rec.tenant_type,
      ogrn:group?.querySelector('[data-review-ogrn]')?.getAttribute('data-review-ogrn'), edit:false, date:storedDate};
  }
  function eligible(c) {
    if (!c?.group || !/^(?:[0-9]{10}|[0-9]{12})$/.test(c.number) || /^0+$/.test(c.number) || !innValid(c.number)) return false;
    const manual=c.edit && c.type==='Физлицо' && manualNpd?.inn===c.number;
    const type=manual ? 'Самозанятый' : c.type || (c.number.length===10 ? 'Юрлицо' : '');
    if (type==='Самозанятый' && c.number.length===12) {
      const now=todayNpdMoscow(), today=!c.date && c.edit && collection!=='draft_contracts';
      const date=today ? now : npdIsoDate(c.date);
      const invalid=c.date && (!date || date<'2019-01-01' || date>now);
      return {type:type, date:date, today:today, dateFromForm:c.dateFromForm, manual:manual,
        blocked:invalid ? 'Укажите дату договора не раньше 01.01.2019 и не позже сегодняшнего дня.' :
          !date ? 'Дата договора не указана. Статус НПД не проверен.' : '',
        key:c.number+':'+type+':'+date+':'+(manual?'manual':c.edit?'edit':'view')};
    }
    if (c.number.length===10 ? type!=='Юрлицо' : type!=='ИП') return false;
    return {type:type, key:c.number+':'+type};
  }
  function live() {
    return root.isConnected && !root.__cmClosing && (!root.__cmCardLive || root.__cmCardLive()) && authToken()===boundToken && (ctx.api.auth?.role || '')===boundRole;
  }
  function cancel() {
    generation++; clearTimeout(timer);
    if(pending?.controller) pending.controller.abort();
    pending=null;
  }
  function refresh() {
    const c=live() && current(), entry=eligible(c);
    if (!entry || !boundToken) {
      cancel(); result.hidden=true; result.replaceChildren(); anchor=null; return;
    }
    if (c.group!==anchor || !result.isConnected) {
      c.group.insertBefore(result,c.before); anchor=c.group;
    }
    result.hidden=false;
    if (pending?.key===entry.key) return;
    if (last?.key===entry.key && Date.now()-last.at<60000) {
      if(pending) cancel();
      if(entry.blocked) showNpdNoDate(entry.blocked);
      else if(entry.type==='Самозанятый') showNpd(last.npd,entry);
      else show(last.report,last.party,entry,c.number,c.ogrn);
      showAffiliations(last.affiliations); return;
    }
    cancel();
    // Immediately replace facts for the old INN; wait for stable input before requesting anything.
    if(entry.blocked) showNpdNoDate(entry.blocked);
    else { result.replaceChildren(); line(entry.type==='Самозанятый' ? 'Проверяем НПД на '+displayDate(entry.date)+'…' : 'Проверяем сведения по ИНН…'); }
    const my=generation, request={key:entry.key};
    pending=request;
    function same() { return my===generation && live() && eligible(current())?.key===entry.key; }
    timer=setTimeout(async function(){
      if (!same()) { if(pending===request) { cancel(); result.hidden=true; result.replaceChildren(); } return; }
      try {
        const headers={Authorization:'Bearer '+boundToken,'Content-Type':'application/json'};
        if(boundRole) headers['X-Role']=boundRole;
        const opts={method:'POST',headers:headers, body:JSON.stringify({collection:collection,id:Number(id),inn:c.number,partyType:entry.type})};
        try {
          if(typeof AbortController==='function') { request.controller=new AbortController(); opts.signal=request.controller.signal; }
        } catch { /* some NocoBase blocks do not expose this browser constructor */ }
        const rsp=await fetch('/rqsvc/registry/counterparty-review',opts);
        if (!same()) return;
        if(!rsp.ok) {
          result.replaceChildren();
          line(rsp.status===401 || rsp.status===403 ? 'Нет доступа к проверке для этой карточки.' : 'Проверка временно недоступна.','caution');
          return;
        }
        const report=await rsp.json();
        if (!same()) return;
        const extra=report.affiliationsAvailable===true && report.saved===true ? fetchAffiliations(headers,opts.signal) : null;
        async function renderExtra(state) {
          if(!extra) return;
          const affiliations=await extra;
          if (!same() || last!==state) return;
          state.affiliations=affiliations; showAffiliations(affiliations);
        }
        if(entry.type==='Самозанятый') {
          if(!c.edit && report.saved!==true) {
            result.replaceChildren(); line('Статус НПД не проверен: обновите карточку.','caution'); return;
          }
          if(entry.blocked) {
            last={key:entry.key,at:Date.now()};
            showNpdNoDate(entry.blocked); await renderExtra(last);return;
          }
          const npd=await lookupNpd(c.number,entry.date);
          if (!same()) return;
          last={key:entry.key,npd:npd,at:Date.now()};
          showNpd(npd,entry); await renderExtra(last); return;
        }
        const existing=existingPartyLookup(c.number);
        if(existing) show(report,'waiting',entry,c.number,current()?.ogrn);
        const party=existing ? await Promise.resolve(existing).catch(function(){return null;}) : null;
        if (!same()) return;
        last={key:entry.key, report:report, party:party, at:Date.now()};
        show(report,party,entry,c.number,current()?.ogrn);
        await renderExtra(last);
      } catch (e) {
        if(same()) { result.replaceChildren(); line('Проверка временно недоступна.','caution'); }
      } finally {
        if(pending===request) {
          pending=null;
          if(!same()) { result.hidden=true; result.replaceChildren(); }
        }
      }
    },350);
  }
  function changed(e) {
    const f=e.target && e.target.getAttribute('data-field');
    if(f==='inn' || f==='tenant_type') {
      const c=current(); if(c?.number!==manualNpd?.inn || c?.type!=='Физлицо') manualNpd=null;
    }
    if(f==='inn' || f==='tenant_type' || f==='ogrn' || f==='date_signed') refresh();
  }
  root.addEventListener('input',changed);
  root.addEventListener('change',changed);
  root.__counterpartyRefresh=refresh;
  root.__counterpartyPromptNpd=function(inn,confirm) {
    const c=live() && current();
    if(c?.edit && c.type==='Физлицо' && c.number===inn && innValid(inn) && !/^0+$/.test(inn)) {
      manualNpd={inn:inn,confirm:confirm};
      refresh();
    }
  };
  root.__counterpartyCleanup=function(){
    cancel(); root.removeEventListener('input',changed); root.removeEventListener('change',changed);
    result.remove(); delete root.__counterpartyCleanup; delete root.__counterpartyRefresh; delete root.__counterpartyPromptNpd;
  };
  refresh();
}
