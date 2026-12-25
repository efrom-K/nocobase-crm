'use strict';
// Letterhead is modeled on the supplied 2026-12-24 sample. No source personal
// data, vendor-specific legal clauses, or graphical signatures are retained.
const {Document,Paragraph,TextRun,Packer,TabStopType,AlignmentType,Footer}=require('docx');
const {text,msk}=require('./domain');
const FONT='Times New Roman';
const PAGE={width:11906,height:16838};
const MARGIN={top:568,right:991,bottom:709,left:993,header:720,footer:720};
const MONTHS=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
function date(v,long=false) {
 msk(v);
 const [y,m,d]=v.slice(0,10).split('-');
 return long?Number(d)+' '+MONTHS[Number(m)-1]+' '+y+' г.':d+'.'+m+'.'+y+' '+v.slice(11,16)+' МСК';
}
const optional=(v,label,n=600)=>v==null||v===''?'':text(v,label,n);
const run=(value,opts={})=>new TextRun({text:value,font:FONT,size:24,color:'000000',...opts});
const paragraph=(items,opts={})=>new Paragraph({alignment:AlignmentType.LEFT,spacing:{after:100,line:276},widowControl:true,...opts,children:items.map(x=>typeof x==='string'?run(x):x)});
const center=(value,size,bold=false,after=80)=>paragraph([run(value,{size,bold})],{alignment:AlignmentType.CENTER,spacing:{after,line:250},keepNext:true});
const field=(label,value,opts={})=>paragraph([run(label,{bold:true}),value],opts);
async function renderLetterhead({company,place,name,position,passport,regaddress,phone,scope,redelegation,issued,start,end,number,draftReason,sample=false}){
 const c=company||{},org=text(c.name,'Наименование доверителя',600),person=text(name,'Представитель');
 const corr=(c.individual?'Адрес: ':'Юридический адрес: ')+optional(c.address,'Адрес доверителя');
 const refs=[c.ogrn&&((c.individual?'ОГРНИП ':'ОГРН ')+optional(c.ogrn,'ОГРН')),c.inn&&('ИНН '+optional(c.inn,'ИНН')),c.kpp&&('КПП '+optional(c.kpp,'КПП'))].filter(Boolean).join('     ');
 const signature=c.individual?optional(c.director,'Подписант')||org:optional(c.director,'Подписант');
 const role=c.individual?'Индивидуальный предприниматель':optional(c.role,'Должность подписанта');
 const terms='Начало действия: '+date(start)+'. Срок действия до '+date(end)+'.';
 const header=[center(org,org.length>70?28:40,true,140)];
 if(c.address)header.push(center(corr,22,false,60));
 if(refs)header.push(center(refs,22,false,240));
 const children=[
 ...header,
 center('Доверенность № '+text(number,'Номер доверенности',160),28,true,260),
 paragraph([optional(place,'Место выдачи',180),new TextRun({children:['\t']}),date(issued,true)],{tabStops:[{type:TabStopType.RIGHT,position:PAGE.width-MARGIN.right-MARGIN.left}],spacing:{after:260,line:276},keepNext:true}),
 ];
 if(sample)children.unshift(center('ОБРАЗЕЦ — НЕ ДЛЯ ПОДПИСИ',26,true));
 if(Array.isArray(draftReason)&&draftReason.length)children.push(center('ЧЕРНОВИК. НЕ ДЛЯ ПОДПИСИ',26,true),paragraph([run('Требуется проверка / дополнение: '+draftReason.map(x=>text(x,'Причина черновика',200)).join('; '),{bold:true})]));
 children.push(field('Доверитель: ',org));
 if(c.management){
  const m=c.management;
  children.push(field('Управляющая организация, действующая от имени доверителя без доверенности: ',text(m.name,'Управляющая организация',600)+' (ИНН '+text(m.inn,'ИНН')+', ОГРН '+text(m.ogrn,'ОГРН')+').'));
  children.push(field('Уполномоченный подписант управляющей организации: ',[role,signature].filter(Boolean).join(', ')));
 }else if(!c.individual&&signature)children.push(field('Лицо, уполномоченное подписать доверенность: ',[role,signature].filter(Boolean).join(', ')));
 if(c.basis)children.push(field('Основание полномочий подписанта: ',optional(c.basis,'Основание полномочий',1000)));
 children.push(field('Настоящей доверенностью уполномочивается: ',person,{spacing:{before:200,after:100,line:276}}));
 if(position)children.push(field('Должность: ',optional(position,'Должность представителя')));
 if(passport)children.push(field('Паспортные данные: ',optional(passport,'Паспортные данные')));
 if(regaddress)children.push(field('Адрес регистрации: ',optional(regaddress,'Адрес регистрации')));
 if(phone)children.push(field('Телефон для связи: ',optional(phone,'Контактный телефон',80)));
 children.push(paragraph([run('Полномочия представителя:',{bold:true})],{spacing:{before:260,after:100,line:276},keepNext:true}));
 const clauses=text(scope,'Полномочия представителя',5000).split(/\r?\n/).filter(s=>s.trim());
 const numbered=clauses.map((line,i)=>/^\d+\. .+\.$/.test(line)?i:-1).filter(i=>i>=0),combined=numbered.length>1,last=numbered[numbered.length-1];
 const keepFinal=combined&&clauses.slice(last).join(' ').length<=1500;
 for(const [i,line] of clauses.entries())children.push(paragraph([line],{alignment:AlignmentType.JUSTIFIED,...(combined&&numbered.includes(i)?{keepNext:true,keepLines:true}:{}),...(keepFinal&&i>=last?{keepNext:true,keepLines:true}:{})}));
 if(redelegation)children.push(paragraph([optional(redelegation,'Условие о передоверии',1000)],{spacing:{before:240,after:100,line:276},...(keepFinal?{keepNext:true}:{})}));
 children.push(paragraph([terms],{spacing:{after:140,line:276},...(keepFinal?{keepNext:true}:{})}));
 // Keep the entire signature field together, with ~16 mm unobstructed space
 // for the original ink signature; never produce a seal or signature image.
 children.push(paragraph([[role,c.management?c.management.name+' (от имени '+org+')':org===signature?'':org].filter(Boolean).join(', ')],{spacing:{before:260,after:0,line:276},keepNext:true}));
 children.push(paragraph(['____________________',new TextRun({children:['\t']}),signature],{tabStops:[{type:TabStopType.RIGHT,position:PAGE.width-MARGIN.right-MARGIN.left}],spacing:{before:920,after:80,line:276},keepNext:true}));
 children.push(paragraph([run('(подпись)',{size:18})],{spacing:{after:0,line:240}}));
 const foot=combined?new Footer({children:[paragraph([run(['Доверенность № '+number,sample?'ОБРАЗЕЦ — НЕ ДЛЯ ПОДПИСИ':'',Array.isArray(draftReason)&&draftReason.length?'ЧЕРНОВИК. НЕ ДЛЯ ПОДПИСИ':''].filter(Boolean).join(' · '),{size:18,bold:true})],{alignment:AlignmentType.CENTER,spacing:{after:0,line:240}})]}):null;
 const file=new Document({creator:'АХО',title:'Доверенность № '+number,description:'Для собственноручной подписи',styles:{default:{document:{run:{font:FONT,size:24,color:'000000'},paragraph:{spacing:{after:100,line:276}}}}},sections:[{properties:{page:{size:PAGE,margin:combined?{...MARGIN,bottom:1120,footer:400}:MARGIN}},...(foot?{footers:{default:foot}}:{}),children}]});
 return Packer.toBuffer(file);
}
module.exports={renderLetterhead};
