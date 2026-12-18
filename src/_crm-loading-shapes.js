// Static placeholders: the wrapper reserves space now; only the ink waits for a slow read.
function crmLoadingShape(kind, label, announce = true) {
  const layouts = {
    list:['item','item','item'], table:['heading','row','row','row'], board:['columns','columns'],
    form:['field','field','field'],calendar:['week','week','week','week','week'],
    cards:['columns','columns'],chart:['heading','canvas'],detail:['heading','line','line'],
    tree:['heading','item','item','item'],map:['canvas'], dashboard:['columns','heading','row','row']
  };
  if (!Object.prototype.hasOwnProperty.call(layouts,kind)) kind='list';
  if (!document.getElementById('kn-crm-loading-shape-style')) {
    const s=document.createElement('style'); s.id='kn-crm-loading-shape-style';
    s.textContent='.knsk{box-sizing:border-box;display:grid;gap:10px;padding:12px;width:100%;min-width:0;position:relative}.knsk .knsk-reader{position:absolute;width:1px;height:1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.knsk .knsk-band{display:grid;align-items:center;gap:8px;min-width:0;visibility:hidden;animation:knsk-show 1ms step-end 140ms forwards}.knsk-band>i{background:var(--knsk-ink,rgba(115,130,148,.15));border-radius:5px;width:100%;height:8px;min-width:0;display:block}.knsk-item{grid-template-columns:24px minmax(0,55%) minmax(0,17%);height:34px}.knsk-item>i:first-child{height:24px;border-radius:50%}.knsk-row,.knsk-week{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);height:27px}.knsk-week>i{height:25px}.knsk-heading{width:37%;height:22px}.knsk-line{width:73%;height:20px}.knsk-field{width:min(100%,520px);height:40px}.knsk-field>i{height:30px}.knsk-columns{grid-template-columns:repeat(3,minmax(0,1fr))}.knsk-columns>i{height:50px}.knsk-canvas>i{height:clamp(96px,16vw,180px)}@keyframes knsk-show{to{visibility:visible}}';
    (document.head||document.documentElement).appendChild(s);
  }
  const labelText=String(label||'Загрузка…').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
  return '<div class="knsk"'+(announce?' role="status"':'')+' data-kn-sk="'+kind+'"><span class="knsk-reader">'+labelText+'</span>'+layouts[kind].map(row=>'<span aria-hidden="true" class="knsk-band knsk-'+row+'">'+'<i></i>'.repeat(({row:4,week:7,item:3,columns:3})[row]||1)+'</span>').join('')+'</div>';
}
