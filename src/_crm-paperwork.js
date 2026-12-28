// Native NocoBase RunJS React/Ant Design components. This renderer never changes the
// existing paperwork HTTP API, access decisions, stored scans or contract reference rules.
(async function(){
 const kind=paperworkKind,journal=kind==='journal',title=journal?'Журнал учета':'Исходящая корреспонденция';
 const {React,antd,antdIcons,dayjs}=ctx.libs||{};
 if(!React||!antd||!dayjs){ctx.render('Не удалось загрузить компоненты CRM. Обновите страницу.');return;}
 const h=React.createElement,{useState,useEffect,useRef}=React;
 const {Table,Button,Card,Input,Select,AutoComplete,DatePicker,Form,Modal,Upload,Alert,Space,Checkbox,Popover,Spin,Typography}=antd;
 const icon=(name)=>antdIcons?.[name]?h(antdIcons[name]):null;
 const token=localStorage.getItem('NOCOBASE_TOKEN'),role=ctx.api.auth?.role;
 const alive=()=>ctx.element.isConnected&&role===ctx.api.auth?.role&&token===localStorage.getItem('NOCOBASE_TOKEN');
 const query=v=>Object.entries(v).map(([k,val])=>encodeURIComponent(k)+'='+encodeURIComponent(val??'')).join('&');
 async function req(path='',data,raw=false){
  if(!alive())throw Error('Обновите вкладку');
  const r=await fetch('/rqsvc/paperwork/'+kind+path,{method:data===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'X-Role':role,'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data),cache:'no-store'});
  if(!alive())throw Error('Активная роль изменилась');
  if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'Не удалось выполнить запрос');
  return raw?r.blob():r.json();
 }
 const headings=journal?{object:'Объект',day:'Дата',number:'Номер договора',inn:'ИНН',party:'Контрагент'}:{sender:'Юрлицо-отправитель',object:'Объект',number:'Номер',day:'Дата',party:'Организация / адресат',summary:'Содержание',contract:'Договор',scan:'Скан письма'};
 const keys=Object.keys(headings),defaultHidden=journal?[]:['object'],legacyOutgoingKeys=['object','number','day','party','summary','contract','scan'],extra={kpp:'КПП',ogrn:'ОГРН / ОГРНИП',legal_address:'Юридический адрес',director:'Руководитель',director_post:'Должность руководителя',tenant_type:'Тип контрагента'};
 const css=`
/* Canonical registry-tabs.js + objects-sidebar.js + global-search.js colors/geometry.
   Native Ant Design owns components, focus handling, table sorter and pagination. */
.pw-layout{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,20fr);gap:16px;min-width:0;color:#1f2433}
.pw-main,.pw-sidebar{min-width:0}
.pw-sidebar details{border:1px solid #dfe3ec;border-radius:8px;background:#fff}
.pw-sidebar :focus-visible{outline:2px solid #2f4a8a;outline-offset:2px}.pw-sidebar summary{padding:10px 12px;color:#1c2d58;font-weight:600;cursor:pointer;overflow-wrap:anywhere}
.pw-filter-title{margin:4px 6px 6px;color:#3a4256;font-size:12px;font-weight:600}
.pw-objects{padding:2px 0 10px}
.pw-object{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 10px;border:0;border-radius:6px;cursor:pointer;font:inherit;font-size:15px;font-weight:500;color:#1f2433;background:none;width:100%;margin:1px 0;text-align:left;overflow-wrap:anywhere}
.pw-object:hover{background:#f3f5f9}.pw-object.active{background:#eef2f9;color:#1c2d58;font-weight:700}
.pw-toolbar-card{margin-bottom:16px}.pw-search{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}
.pw-search .pw-search-input{flex:1 1 240px;min-width:0;max-width:420px;min-height:38px;border-color:#c3cad8;border-radius:6px}
.pw-search .ant-btn{min-height:38px;font:inherit;font-size:13px;font-weight:600;padding:6px 12px}.pw-reg-tools{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end}.pw-reg-tools .ant-btn{min-height:34px}
.pw-layout .ant-btn,.pw-editor .ant-btn,.pw-cols-modal .ant-btn{border-radius:6px;box-shadow:none!important}.pw-layout .ant-btn-default,.pw-editor .ant-btn-default{border-color:#c3cad8;color:#1c2d58}
.pw-layout .ant-btn-primary,.pw-editor .ant-btn-primary{background:#1c2d58;border-color:#1c2d58;color:#fff;font-weight:600}
.pw-layout .ant-btn-primary:not(:disabled):hover,.pw-editor .ant-btn-primary:not(:disabled):hover{background:#2f4a8a;border-color:#2f4a8a}
.pw-native .ant-table-thead > tr > th{background:#e9edf5!important;color:#1f2433!important;font-weight:600!important;font-size:12.5px;border-bottom:1px solid #c3cad8!important}
.pw-native .ant-table-tbody > tr.ant-table-row > td{color:#1f2433;font-size:13.5px;border-bottom-color:#dfe3ec!important;overflow-wrap:anywhere}
.pw-native .ant-table-tbody > tr.ant-table-row.pw-zebra:not(.cm-notif-row) > td{background:#f8f9fc}
.pw-native .ant-table-tbody > tr.ant-table-row:not(.cm-notif-row):hover > td{background:#eef2f9!important}
.pw-native .ant-table-cell a{color:#1c2d58}
.pw-native .ant-table-pagination{margin-bottom:0}
.pw-native .ant-table-tbody .ant-btn-link{height:auto;padding:0;color:#1c2d58}
.pw-cols-title{font-weight:600;color:#1f2433;margin-bottom:8px}.pw-cols-note{font-size:12px;color:#5b6478;margin-bottom:12px}.pw-cols-row{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:5px 0;border-bottom:1px solid #dfe3ec}.pw-cols-row .ant-checkbox-wrapper{flex:1}.pw-cols-footer{display:flex;justify-content:flex-end;margin-top:12px}
.pw-editor .ant-modal-content{border-radius:10px}.pw-editor .ant-modal-title{color:#1f2433;font-weight:600}
.pw-editor .ant-form-item-label>label{font-size:13px;font-weight:500;color:#3a4256}
.pw-editor .ant-input,.pw-editor .ant-picker,.pw-editor .ant-select-selector{border-color:#c3cad8!important;border-radius:6px!important}
.pw-editor-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 12px}.pw-editor-wide{grid-column:1/-1}
.pw-editor-actions{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:12px}
.pw-editor .ant-form-item{margin-bottom:14px}.pw-editor .ant-picker,.pw-editor .ant-select,.pw-editor .ant-picker-input{width:100%}
.pw-mobile-sort{display:none}
@media(max-width:700px){
 .pw-layout{display:block}.pw-sidebar{margin-bottom:12px}.pw-sidebar summary{min-height:42px}
 .pw-objects{display:flex;flex-direction:row;overflow-x:auto;gap:6px;padding:2px 2px 8px;-webkit-overflow-scrolling:touch}
 .pw-object{flex:0 0 auto;width:auto;background:#f3f5f9;border-radius:16px;padding:6px 12px;margin:0;white-space:nowrap;max-width:200px;overflow:hidden;text-overflow:ellipsis}
 .pw-object.active{background:#1c2d58;color:#fff}.pw-search .pw-search-input{flex:1 1 100%;max-width:none;min-height:42px}
 .pw-search .ant-btn{flex:1 1 120px;min-height:42px}.pw-reg-tools{justify-content:flex-start}.pw-reg-tools .ant-btn{min-height:40px}
 .pw-mobile-sort{display:flex;gap:6px;margin-top:8px}.pw-mobile-sort .ant-select{flex:1;min-width:0}
 .pw-native .ant-card-body,.pw-toolbar-card .ant-card-body{padding:10px!important}.pw-native .ant-table-content,.pw-native .ant-table-body{overflow:visible!important}
 .pw-native .ant-table table{display:block;width:100%!important;min-width:0!important}.pw-native .ant-table colgroup,.pw-native .ant-table thead,.pw-native .ant-table-measure-row{display:none!important}
 .pw-native .ant-table tbody{display:block}.pw-native .ant-table tbody >tr.ant-table-row{display:block;padding:10px 12px;border-bottom:1px solid #dfe3ec}
 .pw-native .ant-table tbody >tr.ant-table-row>td{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:6px;border:none!important;padding:1px 0!important;white-space:normal!important;overflow:visible!important;text-overflow:clip!important;position:static!important;max-width:none!important;width:auto!important;font-size:14px;background:transparent!important}
 .pw-native .ant-table tbody>tr>td[data-l]:not(.crm-m-title)::before{content:attr(data-l) ':';color:#5b6478;flex:none}
 .pw-native .ant-table tbody>tr>td.crm-m-title{font-size:15.5px;font-weight:600;padding-bottom:3px!important}
 .pw-native .ant-table tbody>tr>td .ant-btn{min-height:34px}.pw-editor-grid{grid-template-columns:1fr}
 .pw-editor .ant-modal{max-width:calc(100vw - 16px);margin:8px auto;top:8px}.pw-editor .ant-modal-content{padding:16px}
 .pw-editor input:not([type=file]),.pw-editor textarea,.pw-editor .ant-select-selection-item{font-size:16px!important}
}`;
 const selectedLabel=(options,value)=>options.find(x=>x.value===value)?.label||'';
 const stages={active:'Активный',forming:'Формирующийся',completed:'Архив'};
 const entityOptions=(config,journal)=>[...(config.global&&!journal?[{value:'',label:'Общеофисное (без объекта)'}]:[]),...config.objects.map(o=>({value:String(o.id),label:o.name}))];
 const field=(name,label,component,rules=[],wide=false)=>h(Form.Item,{name,label,rules,key:name,className:wide?'pw-editor-wide':undefined},component);
 const required=message=>[{required:true,message}];
 function Editor({config,record,filterValue,close,changed}){
  const [form]=Form.useForm(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[note,setNote]=useState(''),[parties,setParties]=useState([]),[partyFocused,setPartyFocused]=useState(false),[contracts,setContracts]=useState([]),[files,setFiles]=useState([]);
  const [confirmDelete,setConfirmDelete]=useState(false),aliveRef=useRef(true),lookup=useRef(0),lastInn=useRef(record?.party.inn||''),auto=useRef({...record?.party});
  const name=Form.useWatch('tenant_name',form),inn=Form.useWatch('inn',form),oid=Form.useWatch('object_id',form);
  useEffect(()=>()=>{aliveRef.current=false;lookup.current++;},[]);
  const initial={...record?.party,object_id:record?String(record.object_id??''):(journal?filterValue:undefined)||(config.global&&!journal?'':undefined),sender_entity_id:record?.sender_entity_id!=null?String(record.sender_entity_id):!record&&!journal&&filterValue&&filterValue!=='none'?filterValue:undefined,day:dayjs(record?.day||undefined),number:record?.number||'',summary:record?.summary||'',contract:record?.contract_stage&&record?.contract_id?record.contract_stage+':'+record.contract_id:undefined};
  // Keep old manually-entered values while only clearing stale provider/record values.
  const valuesChanged=(changed)=>{
   if(journal&&Object.hasOwn(changed,'inn')&&changed.inn!==lastInn.current){
    lastInn.current=changed.inn;lookup.current++;setNote('');
    const clear={};for(const [k,v] of Object.entries(auto.current))if(k!=='inn'&&form.getFieldValue(k)===v)clear[k]='';
    auto.current={};form.setFieldsValue(clear);
   }
   if(!journal&&Object.hasOwn(changed,'tenant_name')){
    form.setFieldsValue({inn:'',contract:undefined});setContracts([]);
   }
   if(!journal&&(Object.hasOwn(changed,'inn')||Object.hasOwn(changed,'object_id')))form.setFieldValue('contract',undefined);
  };
  useEffect(()=>{
   if(!journal||!/^(?:\d{10}|\d{12})$/.test(inn||'')||inn===record?.party.inn&&lookup.current===0)return;
   const seq=++lookup.current,before=form.getFieldsValue(),timer=setTimeout(async()=>{
    try{const response=await fetch('/rqsvc/registry/requisites',{method:'POST',headers:{Authorization:'Bearer '+token,'X-Role':role,'Content-Type':'application/json'},body:JSON.stringify({kind:'inn',value:inn})});if(!response.ok)throw Error();const v=await response.json();if(!alive()||!aliveRef.current||seq!==lookup.current)return;if(!v?.data)throw Error();const d=v.data,vals={tenant_name:d.name?.short_with_opf||v.value,kpp:d.kpp,ogrn:d.ogrn,legal_address:d.address?.unrestricted_value||d.address?.value,director:d.management?.name,director_post:d.management?.post,tenant_type:d.type==='INDIVIDUAL'?'ИП':'Юрлицо'},patch={};for(const [k,value] of Object.entries(vals))if(form.getFieldValue(k)===before[k]){patch[k]=value||'';auto.current[k]=patch[k];}form.setFieldsValue(patch);setNote('Реквизиты подставлены. Проверьте перед сохранением.');}
    catch{if(aliveRef.current&&seq===lookup.current)setNote('Не нашли реквизиты. Заполните их вручную.');}
   },300);return()=>clearTimeout(timer);
  },[inn]);
  useEffect(()=>{
   if(journal||!name||name.trim().length<2){setParties([]);return;}
   setParties([]);let current=true;const t=setTimeout(async()=>{try{const rows=await req('/parties?'+query({q:name,object:oid}));if(current)setParties(rows.map((p,i)=>({value:p.tenant_name+(p.inn?' · '+p.inn:'')+' '+String(i+1),label:p.tenant_name+(p.inn?' · '+p.inn:''),party:p})));}catch{if(current)setParties([]);}},220);
   return()=>{current=false;clearTimeout(t);};
  },[name,oid]);
  useEffect(()=>{
   if(journal||!name?.trim()){setContracts([]);return;}
   let current=true;const t=setTimeout(async()=>{try{const rows=await req('/contracts?'+query({name,inn,object:oid}));if(current)setContracts(rows.map(x=>({value:x.stage+':'+x.id,label:x.number+' · '+stages[x.stage],data:x})));}catch{if(current){setContracts([]);setNote('Договоры не загрузились. Письмо можно оформить без договора.');}}},200);
   return()=>{current=false;clearTimeout(t);};
  },[name,inn,oid]);
  const save=async v=>{
   if(busy)return;setBusy(true);setError('');
   try{
    const party={tenant_name:v.tenant_name,inn:v.inn||''};
    if(journal)for(const k of Object.keys(extra))party[k]=v[k]||'';
    const c=contracts.find(x=>x.value===v.contract)?.data;
    if(v.contract&&!c)throw Error('Выберите актуальный договор или «Без договора»');
    const data={object_id:v.object_id?Number(v.object_id):null,day:v.day.format('YYYY-MM-DD'),number:v.number,party,summary:v.summary||'',contract:c?{stage:c.stage,id:c.id}:null,version:record?.version};
    if(!journal&&v.sender_entity_id!=null&&v.sender_entity_id!=='')data.sender_entity_id=Number(v.sender_entity_id);
    else if(!journal&&!record&&config.entitiesReady&&config.entities?.length)throw Error('Выберите юрлицо-отправитель');
    const file=files[0]?.originFileObj||files[0];
    if(!journal&&!record&&!file)throw Error('Приложите скан письма');
    if(file){if(file.size>5*1024*1024)throw Error('Скан больше 5 МБ');const base64=await new Promise((ok,no)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=()=>no(Error('Не удалось прочитать скан'));reader.readAsDataURL(file);});data.scan={name:file.name,data:base64};}
    await req(record?'/'+record.id:'',data);if(aliveRef.current){close();changed();}
   }catch(e){if(aliveRef.current)setError(e.message);}finally{if(aliveRef.current)setBusy(false);}
  };
  const remove=async()=>{setBusy(true);setError('');try{await req('/'+record.id+'/delete',{version:record.version});if(aliveRef.current){close();changed();}}catch(e){if(aliveRef.current)setError(e.message);}finally{if(aliveRef.current)setBusy(false);}};
  const opts=entityOptions(config,journal),filterOption=(input,opt)=>String(opt?.label||'').toLocaleLowerCase().includes(input.toLocaleLowerCase());
  return h(Modal,{open:true,title:record?'Изменить запись':journal?'Присвоить номер договору':'Зарегистрировать письмо',wrapClassName:'pw-editor',width:720,onCancel:busy?()=>{}:close,maskClosable:!busy,keyboard:!busy,footer:null,destroyOnClose:true},
   h(Form,{form,initialValues:initial,layout:'vertical',onValuesChange:valuesChanged,onFinish:save,requiredMark:true},
    h('div',{className:'pw-editor-grid'},
     !journal&&config.entitiesReady&&field('sender_entity_id','Юрлицо-отправитель',h(Select,{showSearch:true,filterOption,options:(config.entities||[]).map(x=>({value:String(x.id),label:x.name})),placeholder:'Выберите юрлицо-отправитель','aria-label':'Юрлицо-отправитель'}),!record&&config.entities?.length?required('Выберите юрлицо-отправитель'):[],true),
     !journal&&record?.sender_hidden&&h(Alert,{className:'pw-editor-wide',type:'info',message:'Сохранённое юрлицо недоступно для текущей роли; если не выбрать новое, оно останется без изменений.',style:{marginBottom:12}}),
     !journal&&!config.entitiesReady&&h(Alert,{className:'pw-editor-wide',type:'warning',message:'Справочник юрлиц недоступен. Поле отправителя останется без изменений.',style:{marginBottom:12}}),
     field('object_id','Объект',h(Select,{showSearch:true,filterOption,options:opts,placeholder:'Выберите объект','aria-label':'Объект'}),journal||!config.global?required('Выберите объект'):[]),
     field('day','Дата',h(DatePicker,{format:'DD.MM.YYYY',allowClear:false,'aria-label':'Дата'}),required('Укажите дату')),
     field('number',journal?'Номер договора':'Номер письма',h(Input,{maxLength:100,placeholder:'Введите номер'}),required('Укажите номер')),
     field('inn',journal?'ИНН':'ИНН (необязательно)',h(Input,{maxLength:12,inputMode:'numeric',placeholder:'10 или 12 цифр'}),[...(journal?required('Укажите ИНН'):[]),{pattern:/^(?:\d{10}|\d{12})?$/,message:'ИНН должен состоять из 10 или 12 цифр'}]),
     field('tenant_name',journal?'Контрагент':'Организация / адресат',journal?h(Input,{maxLength:300,placeholder:'Название контрагента'}):h(AutoComplete,{options:parties,filterOption:false,open:partyFocused&&parties.length>0,onFocus:()=>setPartyFocused(true),onBlur:()=>setPartyFocused(false),onSearch:()=>setPartyFocused(true),placeholder:'Начните вводить название или ФИО',onSelect:(_,opt)=>{form.setFieldsValue({tenant_name:opt.party.tenant_name,inn:opt.party.inn||'',contract:undefined});setParties([]);setPartyFocused(false);},maxLength:300,'aria-label':'Организация / адресат'}),required('Укажите адресата'),true),
     ...(journal?Object.entries(extra).map(([k,label])=>field(k,label,h(Input,{maxLength:k==='legal_address'?1024:300}),[],k==='legal_address')):[
       field('contract','Договор (необязательно)',h(Select,{allowClear:true,showSearch:true,filterOption,options:contracts,placeholder:'Без договора','aria-label':'Договор (необязательно)'}),[],true),
       field('summary','Содержание',h(Input.TextArea,{rows:4,maxLength:2000,showCount:true,placeholder:'Краткое содержание письма'}),required('Укажите содержание'),true),
       h(Form.Item,{label:'Скан письма',key:'scan',className:'pw-editor-wide',required:!record},
        h(Upload,{beforeUpload:()=>false,maxCount:1,fileList:files,accept:'.pdf,.png,.jpg,.jpeg',onChange:info=>setFiles(info.fileList)},h(Button,{icon:icon('UploadOutlined')},record?'Заменить скан':'Выбрать файл')),
        h(Typography.Text,{type:'secondary'},record?'Текущий файл: '+record.scan_name:'PDF, JPEG или PNG до 5 МБ'))
     ])
    ),
    note&&h(Alert,{type:'info',showIcon:true,message:note,style:{marginBottom:8}}),error&&h(Alert,{type:'error',showIcon:true,message:error,style:{marginBottom:8}}),
    confirmDelete&&h(Alert,{type:'warning',message:'Удалить запись № '+record.number+'?',action:h(Space,null,h(Button,{size:'small',onClick:()=>setConfirmDelete(false)},'Отмена'),h(Button,{size:'small',danger:true,loading:busy,onClick:remove},'Удалить')),style:{marginBottom:8}}),
    h('div',{className:'pw-editor-actions'},record&&config.remove&&!confirmDelete&&h(Button,{danger:true,disabled:busy,onClick:()=>setConfirmDelete(true)},'Удалить'),h(Button,{disabled:busy,onClick:close},'Отмена'),h(Button,{type:'primary',htmlType:'submit',loading:busy},'Сохранить'))
   )
  );
 }
 function App(){
  const [config,setConfig]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(true),[rows,setRows]=useState([]),[total,setTotal]=useState(0),[search,setSearch]=useState(''),[term,setTerm]=useState(''),[filterValue,setFilterValue]=useState(''),[order,setOrder]=useState(keys),[hidden,setHidden]=useState(defaultHidden),[page,setPage]=useState(1),[size,setSize]=useState(20),[sort,setSort]=useState(journal?'object':'sender'),[dir,setDir]=useState('asc'),[revision,refresh]=useState(0),[editor,setEditor]=useState(null),[colsOpen,setColsOpen]=useState(false),[active,setActive]=useState(true);
  const scope=useRef(null);
  useEffect(()=>{
   let current=true;
   req('/options').then(o=>{if(!current)return;scope.current='crm.paperwork.settings.'+o.userId+'.'+kind;try{const saved=JSON.parse(localStorage.getItem(scope.current)||'{}');if(Array.isArray(saved.order))setOrder([...new Set([...(!journal&&!saved.order.includes('sender')?['sender']:[]),...saved.order.filter(k=>keys.includes(k)),...keys])]);if(Array.isArray(saved.hidden)&&saved.hidden.filter(k=>keys.includes(k)).length<keys.length){
     // Old versions auto-saved the untouched default on every visit. Only migrate
     // that exact default, preserving customized legacy and all newer preferences.
     const legacyUntouched=!journal&&Array.isArray(saved.order)&&JSON.stringify(saved.order)===JSON.stringify(legacyOutgoingKeys)&&saved.hidden.length===0;
     if(!legacyUntouched)setHidden(saved.hidden.filter(k=>keys.includes(k)));
    }if([10,20,50,100].includes(saved.pageSize))setSize(saved.pageSize);}catch{}setConfig(o);}).catch(e=>{if(current){setError(e.message);setBusy(false);}});
   return()=>{current=false;};
  },[]);
  useEffect(()=>{const t=setTimeout(()=>{setTerm(search);setPage(1);},200);return()=>clearTimeout(t);},[search]);
  useEffect(()=>{if(scope.current)try{localStorage.setItem(scope.current,JSON.stringify({order,hidden,pageSize:size}));}catch{}},[order,hidden,size,config]);
  useEffect(()=>{
   if(!config||!active)return;let current=true;setBusy(true);setError('');
   req('?'+query({q:term,...(journal?{object:filterValue}:{sender:filterValue}),sort,dir,page,size})).then(x=>{if(!current)return;setRows(x.rows);setTotal(x.total);if(!x.rows.length&&page>1)setPage(page-1);}).catch(e=>{if(current){setRows([]);setTotal(0);setError(e.message);}}).finally(()=>{if(current)setBusy(false);});
   return()=>{current=false;};
  },[config,active,term,filterValue,sort,dir,page,size,revision]);
  useEffect(()=>{const t=setInterval(()=>{if(!alive()){setActive(false);setRows([]);setEditor(null);clearInterval(t);return;}if(journal&&!document.hidden&&!editor&&(!ctx.element.getClientRects||ctx.element.getClientRects().length)&&rows.some(r=>!r.href))refresh(n=>n+1);},45000);return()=>clearInterval(t);},[rows,editor]);
  useEffect(()=>{const t=setInterval(()=>{if(!alive()){setActive(false);setRows([]);setEditor(null);clearInterval(t);}},1000);return()=>clearInterval(t);},[]);
  if(!active)return h(Alert,{type:'warning',message:'Обновите вкладку для текущей роли'});
  if(!config)return error?h(Alert,{type:'error',message:error}):h(Spin,{tip:'Загрузка…'},h('div',{style:{height:120}}));
  const selectFilter=v=>{setFilterValue(v);setPage(1);};
  const getObject=id=>config.objects.find(o=>o.id===id)?.name||'Общеофисное';
  const download=async r=>{try{const blob=await req('/'+r.id+'/scan',undefined,true),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.scan_name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(e){setError(e.message);}};
  const visible=order.filter(k=>!hidden.includes(k));
  const columns=visible.map((key,i)=>({title:headings[key],dataIndex:key,key,sorter:!['contract','scan'].includes(key),sortOrder:sort===key?(dir==='asc'?'ascend':'descend'):null,onCell:()=>({'data-l':headings[key],className:i===0?'crm-m-title':undefined}),render:(_,r)=>{
   const value={sender:r.sender_hidden?'Юрлицо недоступно':r.sender_label||'Не указано',object:getObject(r.object_id),number:r.number,day:r.day.split('-').reverse().join('.'),inn:r.party.inn,party:r.party.tenant_name,summary:r.summary,contract:r.contract_label}[key]||'';
   if(key==='scan')return h(Button,{type:'link',icon:icon('DownloadOutlined'),onClick:()=>download(r)},'Скачать');
   if(r.href&&((key==='number'&&journal)||key==='contract'))return h('a',{href:r.href},value||r.number);
   return value||'—';
  }}));
  if(config.write)columns.push({key:'actions',title:'Действия',onCell:()=>({'data-l':'Действия'}),render:(_,r)=>h(Button,{type:'link',onClick:()=>setEditor({record:r}),icon:icon('EditOutlined')},'Изменить')});
  const columnSettings=h('div',{className:'pw-cols-modal',style:{minWidth:245,maxWidth:360}},h('div',{className:'pw-cols-title'},'Столбцы таблицы «'+title+'»'),h('div',{className:'pw-cols-note'},'Отметьте нужные и расставьте порядок стрелками. Настройка личная.'),
   ...order.map((k,i)=>h('div',{className:'pw-cols-row',key:k},h(Checkbox,{checked:!hidden.includes(k),disabled:!hidden.includes(k)&&visible.length===1,onChange:e=>setHidden(old=>e.target.checked?old.filter(x=>x!==k):[...old,k])},headings[k]),h(Button,{size:'small',disabled:i===0,icon:icon('ArrowUpOutlined'),'aria-label':'Переместить выше: '+headings[k],onClick:()=>setOrder(old=>{const n=[...old];[n[i-1],n[i]]=[n[i],n[i-1]];return n;})}),h(Button,{size:'small',disabled:i===order.length-1,icon:icon('ArrowDownOutlined'),'aria-label':'Переместить ниже: '+headings[k],onClick:()=>setOrder(old=>{const n=[...old];[n[i+1],n[i]]=[n[i],n[i+1]];return n;})}))),h('div',{className:'pw-cols-footer'},h(Space,null,h(Button,{onClick:()=>{setHidden(defaultHidden);setOrder(keys);}},'Сбросить'),h(Button,{type:'primary',onClick:()=>setColsOpen(false)},'Готово'))));
  const filterRows=journal?[{value:'',label:'Все объекты'},...config.objects.map(o=>({value:String(o.id),label:o.name}))]:[{value:'',label:'Все юрлица'},...(config.entities||[]).map(x=>({value:String(x.id),label:x.name})),{value:'none',label:'Не указано'}];
  return h(React.Fragment,null,h('style',null,css),h('section',{className:'pw-layout','aria-label':title},
    h('aside',{className:'pw-sidebar'},h('details',{open:window.innerWidth>700?true:undefined},h('summary',null,journal?'Фильтры по объектам':'Фильтр по юрлицам',filterValue&&h('small',{style:{color:'#3a4256',fontWeight:400}},' · '+selectedLabel(filterRows,filterValue))),h('div',{className:'pw-filter-title'},journal?'Объекты':'Юрлица-отправители'),h('div',{className:'pw-objects'},...filterRows.map(o=>h('button',{key:o.value,type:'button',className:'pw-object'+(o.value===filterValue?' active':''),'aria-pressed':o.value===filterValue,onClick:()=>selectFilter(o.value)},o.label))))),
    h('div',{className:'pw-main'},
     h(Card,{size:'small',className:'pw-toolbar-card'},h('div',{className:'pw-search'},h(Input,{type:'search',className:'pw-search-input',allowClear:true,placeholder:journal?'Поиск по договорам, ИНН и контрагентам':'Поиск по номерам, адресатам и содержанию',prefix:icon('SearchOutlined'),value:search,onChange:e=>setSearch(e.target.value),'aria-label':'Поиск'}),config.write&&h(Button,{type:'primary',icon:icon('PlusOutlined'),onClick:()=>setEditor({})},journal?'Присвоить номер':'Зарегистрировать письмо'))),
     h(Card,{size:'small',className:'pw-toolbar-card'},h('div',{className:'pw-reg-tools'},h(Button,{icon:icon('ReloadOutlined'),onClick:()=>refresh(n=>n+1)},'Обновить'),h(Popover,{content:columnSettings,trigger:'click',open:colsOpen,onOpenChange:setColsOpen,placement:'bottomRight'},h(Button,{icon:icon('SettingOutlined')},'Столбцы'))),
     h('div',{className:'pw-mobile-sort'},h(Select,{value:sort,'aria-label':'Сортировка',options:keys.filter(k=>!['contract','scan'].includes(k)).map(k=>({value:k,label:headings[k]})),onChange:v=>{setSort(v);setPage(1);}}),h(Button,{onClick:()=>{setDir(dir==='asc'?'desc':'asc');setPage(1);}},dir==='asc'?'↑':'↓'))),
     error&&h(Alert,{type:'error',message:error,showIcon:true,style:{marginBottom:8}}),
     h(Card,{size:'small',className:'pw-native'},h(Table,{rowKey:'id',rowClassName:(_,index)=>index%2===0?'pw-zebra':'',className:'pw-native-table','aria-label':title,columns,dataSource:rows,loading:busy,size:'middle',locale:{emptyText:'Записей нет',triggerDesc:'Сортировать по убыванию',triggerAsc:'Сортировать по возрастанию',cancelSort:'Отменить сортировку'},sortDirections:['ascend','descend','ascend'],scroll:window.innerWidth>700?{x:'max-content'}:undefined,pagination:{current:page,pageSize:size,total,showSizeChanger:true,pageSizeOptions:[10,20,50,100],showTotal:n=>'Всего: '+n,locale:{items_per_page:'/ стр.',prev_page:'Назад',next_page:'Далее'}},onChange:(pagination,_,sorter,info)=>{if(info.action==='sort'){if(sorter.columnKey){setSort(sorter.columnKey);setDir(sorter.order==='descend'?'desc':'asc');}setPage(1);}else{setPage(pagination.pageSize!==size?1:pagination.current);setSize(pagination.pageSize);}}}))
    )
   ),editor&&h(Editor,{key:editor.record?.id||'new',config,record:editor.record,filterValue,close:()=>setEditor(null),changed:()=>{setPage(1);refresh(n=>n+1);}}));
 }
 ctx.render(h(App));
})();
