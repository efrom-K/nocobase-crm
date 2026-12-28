// Локальный ручной разбор явно размеченного текста. Не записывает звонок,
// не вызывает ИИ/ASR и не сохраняет текст. Не извлекает скрытые/неявные решения.
function mtTranscriptDraft(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Вставьте текст для разбора.');
  if (input.length > 24000) throw new Error('Текст превышает 24 000 символов. Разберите его по частям.');
  const progress = [], decisions = [];
  let other = 0;
  for (const raw of input.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^(?:[-•]\s*)?(обсудили|сделано|ход|решение|решили)\s*:\s*(.+)$/iu);
    if (!match) { other++; continue; }
    const target = /^(решение|решили)$/iu.test(match[1]) ? decisions : progress;
    target.push(match[2]);
  }
  const draft = {progress: progress.join('\n'), decisions: decisions.join('\n'), other};
  if (draft.progress.length > 8000 || draft.decisions.length > 8000) throw new Error('Черновик превышает размер поля протокола. Разберите текст по частям.');
  return draft;
}
function mtTranscriptPanelHtml() {
  return '<details data-meeting-transcript class="mt-section-form">'
    + '<summary>Черновик из текста (локально, без ИИ)</summary><div class="tk-form">'
    + '<p class="full tk-hint">Вставьте только текст, который разрешено обработать и включить в протокол. Данные не отправляются и не сохраняются при разборе. Разметьте строки: «Обсудили: …», «Сделано: …», «Решение: …». Неразмеченные строки не попадут в черновик. Запись звонка и ИИ не настроены.</p>'
    + '<div class="tk-f full"><label>Текст<textarea data-transcript-input maxlength="24000" autocomplete="off" placeholder="Обсудили: …&#10;Решение: …"></textarea></label></div>'
    + '<label class="full"><input type="checkbox" data-transcript-consent> Подтверждаю, что имею разрешение на обработку этого текста и его использование в протоколе</label>'
    + '<div class="tk-actions full"><button type="button" class="tk-btn" data-transcript-parse disabled>Сформировать черновик</button></div>'
    + '<p class="full tk-hint" data-transcript-status role="status" aria-live="polite"></p>'
    + '<div class="full" data-transcript-preview hidden><div class="tk-f"><label>Что сделано<textarea data-transcript-progress readonly></textarea></label></div>'
    + '<div class="tk-f"><label>Важные решения<textarea data-transcript-decisions readonly></textarea></label></div>'
    + '<p class="tk-hint">Проверьте формулировки. Перенос в форму не сохраняет протокол. Заполненные поля не перезаписываются.</p>'
    + '<button type="button" class="tk-btn" data-transcript-apply>Перенести в пустые поля протокола</button></div></div></details>';
}
function mtBindTranscriptPanel(root) {
  const panel = root.querySelector('[data-meeting-transcript]');
  if (!panel) return;
  const get = name => panel.querySelector('[data-transcript-' + name + ']');
  const input = get('input'), consent = get('consent'), parse = get('parse'), status = get('status'), preview = get('preview');
  const progress = get('progress'), decisions = get('decisions'), apply = get('apply');
  const clearDraft = () => {
    progress.value = ''; decisions.value = ''; preview.hidden = true; status.textContent = '';
    parse.disabled = !consent.checked || !input.value.trim();
  };
  // Reopening, changing text or withdrawing consent must discard the previous preview.
  input.addEventListener('input', clearDraft);
  consent.addEventListener('change', clearDraft);
  parse.addEventListener('click', () => {
    clearDraft();
    if (!consent.checked) return;
    try {
      const draft = mtTranscriptDraft(input.value);
      if (!draft.progress && !draft.decisions) { status.textContent = 'Нет явно размеченных строк. Добавьте метки и повторите разбор.'; return; }
      progress.value = draft.progress; decisions.value = draft.decisions;
      status.textContent = 'Черновик готов. Неразмеченных строк пропущено: ' + draft.other + '.';
      preview.hidden = false;
    } catch (e) { status.textContent = e.message; }
  });
  apply.addEventListener('click', () => {
    if (!consent.checked || preview.hidden) return;
    const protocol = root.querySelector('form[data-form="protocol"]');
    if (!protocol) return;
    let copied = 0, skipped = 0;
    for (const [name, source] of [['progress', progress], ['decisions', decisions]]) {
      if (!source.value) continue;
      const field = protocol.querySelector('textarea[name="' + name + '"]');
      if (!field || field.disabled || field.readOnly || field.value.trim()) { skipped++; continue; }
      field.value = source.value; copied++;
    }
    status.textContent = 'Перенесено полей: ' + copied + '. Пропущено: ' + skipped + '. Протокол не сохранён.';
  });
  clearDraft();
}
