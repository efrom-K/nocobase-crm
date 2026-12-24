'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const {renderLetterhead}=require('../plugins/aho-poa/letterhead');
const fixture={company:{name:'Общество с ограниченной ответственностью «Учебная организация»',address:'г. Тестовый, улица Примерная, дом 1',inn:'0000000000',ogrn:'0000000000000',kpp:'000000000',role:'Генеральный директор',director:'Синтетический Подписант',basis:'Устав'},place:'г. Тестовый',name:'Учебный Сотрудник',position:'Управляющий',passport:'ТЕСТОВЫЙ-ПАСПОРТ',phone:'+70000000000',scope:'Демонстрационное полномочие (данные теста).\nВторая строка теста & символ < >.',redelegation:'Без права передоверия.',issued:'2026-12-24T11:40',start:'2026-12-24T11:40',end:'2027-12-24T11:40',number:'АХО-Д/2026/101'};
(async()=>{
 const dir=process.env.AHO_WORD_RENDER_DIR||fs.mkdtempSync(path.join(os.tmpdir(),'aho-word-fixture-'));
 fs.mkdirSync(dir,{recursive:true});
 for(const [label,v] of [['company',fixture],['individual',{...fixture,passport:'',phone:'',company:{...fixture.company,name:'Индивидуальный предприниматель Тестовый Представитель',individual:true,director:'',role:'',kpp:'',basis:''}}],['draft',{...fixture,draftReason:['Проверить реквизиты'],company:{...fixture.company,inn:'',address:'',director:'',role:''}}],['long',{...fixture,scope:('Синтетическое многострочное испытание без увеличения полномочий. '.repeat(16)+'\n').repeat(3),company:{...fixture.company,name:'Общество с ограниченной ответственностью «Учебная организация с намеренно длинным названием для контроля переносов»'}}]]){
  const filename=path.join(dir,label+'.docx');fs.writeFileSync(filename,await renderLetterhead(v));
  const xml=execFileSync('unzip',['-p',filename,'word/document.xml'],{encoding:'utf8'});
  assert.match(xml,/Доверенность № АХО-Д\/2026\/101/);assert.match(xml,/24 декабря 2026 г\./);assert.match(xml,/24\.12\.2027 11:40 МСК/);assert.match(xml,/Times New Roman/);assert.match(xml,/w:w="11906"/);assert.match(xml,/Без права передоверия/);assert.match(xml,/____________________/);assert.doesNotMatch(xml,/<w:drawing/);
  if(label==='company'){assert.match(xml,/ТЕСТОВЫЙ-ПАСПОРТ/);assert.match(xml,/\+70000000000/);assert.match(xml,/Вторая строка теста &amp; символ &lt; &gt;/);}
  if(label==='individual'){assert.match(xml,/ОГРНИП/);assert.doesNotMatch(xml,/ТЕСТОВЫЙ-ПАСПОРТ|Контактный телефон|КПП|Устав|Генеральный директор/);}
  if(label==='draft')assert.match(xml,/ЧЕРНОВИК\. НЕ ДЛЯ ПОДПИСИ/);
 }
 console.log('4 synthetic Word layouts passed: '+dir);
})().catch(err=>{console.error(err);process.exit(1)});
