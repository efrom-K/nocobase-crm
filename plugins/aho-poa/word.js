'use strict';
const {Document,Paragraph,TextRun,Table,TableRow,TableCell,Packer,WidthType,AlignmentType,TableLayoutType,BorderStyle}=require('docx');
const {Problem}=require('./domain');
const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const errors=()=>{throw new Problem(503,'Некорректный макет утверждённого бланка');};
function number(v,def,min,max){if(v==null)return def;if(!Number.isFinite(v)||v<min||v>max)errors();return v;}
function style(x={},base={}){
 const safeFonts=['Arial','Times New Roman','Calibri','Cambria','Aptos'];
 const font=x.font||base.font||'Times New Roman';if(!safeFonts.includes(font))errors();
 const align=x.align||base.align||'left';if(!['left','right','center','both'].includes(align))errors();
 return {font,align,size:number(x.size,base.size||24,14,48),bold:x.bold??base.bold??false,before:number(x.before,base.before||0,0,1440),after:number(x.after,base.after??100,0,1440),line:number(x.line,base.line||300,160,540),firstLine:number(x.firstLine,base.firstLine||0,0,1440)};
}
async function word(doc,layout={}){
 const base=style(layout.base),margin={top:1134,bottom:1134,left:1361,right:1021};
 for(const k of Object.keys(margin)) margin[k]=number(layout.margin?.[k],margin[k],0,2880);
 const para=(text,p={})=>{const s=style(p,base);return new Paragraph({alignment:s.align==='both'?AlignmentType.JUSTIFIED:s.align,spacing:{before:s.before,after:s.after,line:s.line},indent:{firstLine:s.firstLine},widowControl:true,keepNext:p.keepNext===true,children:String(text).split('\n').map((line,i)=>new TextRun({text:line,font:s.font,size:s.size,bold:s.bold,break:i?1:0}))});};
 const blocks=layout.blocks||['title',...doc.lines.map((_,i)=>i)],seen=new Set();let titleCount=0;
 const ref=(index,ps={})=>{if(index==='title'){titleCount++;return para(doc.title,{bold:true,align:'center',size:30,after:220,keepNext:true,...ps});}if(index==='blank')return para('',ps);
 if(!Number.isInteger(index)||index<0||index>=doc.lines.length||seen.has(index))errors();seen.add(index);return para(doc.lines[index],ps);};
 const part=x=>typeof x==='object'?ref(x.index,x):ref(x);
 const children=blocks.map(b=>{
  if(!b?.table)return part(b);
  if(!Array.isArray(b.table)||!b.table.length||b.table.length>50)errors();
  const cols=b.table[0].length;if(!cols||cols>5)errors();const usable=11906-margin.left-margin.right;
  const w=b.widths||Array.from({length:cols},(_,i)=>Math.floor(usable/cols)+(i===0?usable%cols:0));if(w.length!==cols||w.some(x=>!Number.isInteger(x)||x<=0)||w.reduce((a,b)=>a+b,0)>usable+1)errors();
  const noBorder={style:BorderStyle.NIL,size:0,color:'FFFFFF'};
  return new Table({layout:TableLayoutType.FIXED,borders:{top:noBorder,bottom:noBorder,left:noBorder,right:noBorder,insideHorizontal:noBorder,insideVertical:noBorder},columnWidths:w,width:{type:WidthType.DXA,size:w.reduce((a,b)=>a+b,0)},rows:b.table.map(row=>{if(row.length!==cols)errors();
   return new TableRow({cantSplit:true,children:row.map((cell,i)=>new TableCell({width:{size:w[i],type:WidthType.DXA},children:(Array.isArray(cell)?cell:[cell]).map(part)}))});})});
 });
 if(titleCount!==1||seen.size!==doc.lines.length)errors();
 const pkg=new Document({creator:'АХО',title:doc.title,description:'Печатный экземпляр для собственноручной подписи',styles:{default:{document:{run:{font:base.font,size:base.size}}}},sections:[{properties:{page:{size:{width:11906,height:16838},margin}},children}]});
 return Packer.toBuffer(pkg);
}
module.exports={word,mime};
