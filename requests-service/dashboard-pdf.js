'use strict';

const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');

const MAX_DASHBOARD_PDF_BYTES = 512 * 1024;
const MAX_PAGES = 80;
const TEMPLATES = new Set(['ceo','company','hr','aho','manager','it','payments','tasks','meetings','requests']);
const C = { navy: '#1c2d58', ink: '#1f2433', muted: '#4b5568', line: '#cbd3e1', fill: '#eef2f8', alternate: '#f8fafc' };
const text = (s, max, empty = true) => typeof s === 'string' && s.length <= max && (empty || !!s.trim())
  && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(s);
const single = (s,max,empty=true) => text(s,max,empty) && !/[\r\n\t]/.test(s);
const ROOM_STATES = new Map([
  ['Сдано','#dce6f6'],['Свободно','#e6efe8'],['Техническое','#eff0f3'],['Общее','#f7f1df'],['Занятость не подтверждена','#ffffff']
]);
const fixedKeys = (object, keys) => !!object && typeof object === 'object' && !Array.isArray(object)
  && Object.keys(object).every(key => keys.includes(key));
function validDiagram(d) {
  return fixedKeys(d, ['width','height','rooms']) && Number.isFinite(d.width) && Number.isFinite(d.height) && d.width >= 0.01 && d.height >= 0.01
    && d.width + d.height <= 10000 && Array.isArray(d.rooms) && d.rooms.length > 0 && d.rooms.length <= 150
    && d.rooms.every(r => fixedKeys(r, ['label','state','points']) && text(r.label,90) && ROOM_STATES.has(r.state)
      && Array.isArray(r.points) && r.points.length >= 3 && r.points.length <= 40
      && r.points.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
        && p[0] >= 0 && p[0] <= d.width && p[1] >= 0 && p[1] <= d.height));
}
function validDashboardPdf(input) {
  if (!fixedKeys(input, ['template','title','meta','sections']) || !TEMPLATES.has(input.template) || !single(input.title, 120, false) || !Array.isArray(input.meta) || input.meta.length > 10
    || !input.meta.every(s => single(s, 350)) || !Array.isArray(input.sections)
    || !input.sections.length || input.sections.length > (input.template === 'company' ? 250 : 30)) return false;
  let total = 0;
  return input.sections.every(s => {
    if (!fixedKeys(s, ['title','headers','rows','diagram','kind','object']) || !single(s.title, 140, false) || !Array.isArray(s.rows) || (total += s.rows.length) > 1600) return false;
    if (s.object !== undefined && (input.template !== 'company' || !single(s.object,120,false))) return false;
    if (s.diagram !== undefined && (input.template !== 'manager' || !validDiagram(s.diagram))) return false;
    if (s.kind !== undefined) {
      if (s.headers !== undefined || s.diagram !== undefined || !s.rows.length) return false;
      if (s.kind === 'cards') return s.rows.every(r => Array.isArray(r) && r.length === 3 && r.every(v=>text(v,800)));
      if (s.kind === 'notes') return s.rows.every(r => Array.isArray(r) && r.length === 1 && text(r[0],4000));
      if (s.kind === 'bars' && (input.template === 'payments' || (input.template === 'company' && s.object !== undefined))) return s.rows.every(r => Array.isArray(r) && r.length === 3
        && single(r[0],200,false) && single(r[1],120,false) && single(r[2],24,false)
        && /^\d+(?:\.\d+)?%$/.test(r[2]) && Number.parseFloat(r[2]) <= 100);
      return false;
    }
    const cols = s.headers?.length ?? s.rows[0]?.length ?? 1;
    return cols >= 1 && cols <= 8 && (s.headers === undefined || (Array.isArray(s.headers) && s.headers.every(h => single(h, 90))))
      && s.rows.every(row => Array.isArray(row) && row.length === cols && row.every(cell => text(cell, 4000)));
  });
}

let brand;
async function dashboardPdf(input) {
  if (!validDashboardPdf(input)) throw new TypeError('Invalid dashboard report');
  if (!brand) {
    const dir = process.env.CONTRACT_PDF_BRAND_DIR || path.join(__dirname, 'brand');
    const mark = fs.readFileSync(path.join(dir, 'kn-mark.svg'), 'utf8');
    brand = { regular: path.join(dir, 'tilda-sans-regular.ttf'), bold: path.join(dir, 'tilda-sans-semibold.ttf'),
      mark: mark.match(/<path[^>]* d="([^"]+)"/)[1] };
  }
  const doc = new PDFDocument({size:'A4', margin: 40, bufferPages:true, info:{Title:input.title, Author:'Консалт Недвижимость'}});
  const chunks = [];
  const output = new Promise((resolve, reject) => {
    doc.on('data', chunk => chunks.push(chunk));
    doc.once('end', () => resolve(Buffer.concat(chunks)));
    doc.once('error', reject);
  });
  const x = 40, w = doc.page.width - x*2, floor = doc.page.height - 67;
  let y, pageCount = 1, object = '';
  doc.registerFont('Regular', brand.regular).registerFont('Bold', brand.bold);
  function paint(value, left, top, width, size = 10, font = 'Regular', color = C.ink, extra = {}) {
    doc.font(font).fontSize(size).fillColor(color).text(value, left, top, {width, lineGap: 1.5, ...extra});
    return doc.y;
  }
  function high(value, width, size = 10, font = 'Regular') {
    return doc.font(font).fontSize(size).heightOfString(value, {width, lineGap:1.5});
  }
  function rule(top) { doc.moveTo(x,top).lineTo(x+w,top).lineWidth(.5).strokeColor(C.line).stroke(); }
  function page(first) {
    if (!first) {
      if (++pageCount > MAX_PAGES) { const e = new Error('Dashboard PDF page limit'); e.code = 'DASHBOARD_PDF_LIMIT'; throw e; }
      doc.addPage();
    }
    doc.save().translate(x,35).scale(.30).rect(0,0,100,100).fill(C.navy).path(brand.mark).fill('#fff').restore();
    paint('КОНСАЛТ НЕДВИЖИМОСТЬ', x+41, 38, w-41, 12, 'Bold');
    paint(first ? 'ПЕЧАТНАЯ ФОРМА · CRM' : object ? 'Объект · ' + object : input.title.replace(/\s+/g,' '), x+41, 54, w-41, 9, 'Regular', C.muted, {lineBreak:false, ellipsis:true});
    rule(77);
    y = 93;
  }
  function colourBand(title, continued = false) {
    const label = title + (continued ? ' · продолжение' : '');
    const size = 12, height = high(label, w-18, size, 'Bold')+12;
    doc.rect(x,y,w,height).fill(C.fill);
    paint(label,x+9,y+6,w-18,size,'Bold',C.navy);
    y += height;
  }
  function widths(n) {
    if (n === 1) return [w];
    if (n === 2) return [w*.35,w*.65];
    return Array(n).fill(w/n);
  }
  function gridRow(cells, widths, height, index, header = false) {
    if (header || index%2) doc.rect(x,y,w,height).fill(header ? '#e4eaf3' : C.alternate);
    let at = x;
    cells.forEach((v,i) => {
      if (v) paint(v,at+5,y+5,widths[i]-10,header ? 9 : 9.5,header?'Bold':'Regular',header?C.navy:C.ink);
      at += widths[i];
    });
    y += height;
    rule(y);
  }
  function lineHeight(cells,widths,header) {
    return Math.max(12,...cells.map((s,i)=>high(s,widths[i]-10,header?9:9.5,header?'Bold':'Regular')))+11;
  }
  function split(cell,width,budget) {
    if (high(cell,width,9.5)<=budget) return [cell,''];
    const chars=Array.from(cell);
    let lo=1, hi=chars.length;
    while (lo<hi) {
      const mid=Math.ceil((lo+hi)/2);
      if (high(chars.slice(0,mid).join(''),width,9.5)<=budget) lo=mid; else hi=mid-1;
    }
    const candidate=chars.slice(0,lo).join('');
    const space=Math.max(candidate.lastIndexOf(' '),candidate.lastIndexOf('\n'));
    const end=space>candidate.length*.75 ? Array.from(candidate.slice(0,space+1)).length : lo;
    return [chars.slice(0,end).join('').trimEnd(),chars.slice(end).join('').trimStart()];
  }
  function box(left, top, width, height, fill = '#f6f8fc') {
    doc.roundedRect(left,top,width,height,7).lineWidth(.65).fillAndStroke(fill,C.line);
  }
  function blockColumns(length) { return length === 2 || length === 4 ? 2 : 3; }
  function cardHeight(row, inner) {
    return high(row[0],inner,9,'Bold')+high(row[1],inner,19,'Bold')+(row[2] ? high(row[2],inner,8.5) : 0)+32;
  }
  function estimateSection(section) {
    const band = high(section.title,w-18,12,'Bold') + 23;
    if (section.kind === 'cards') {
      const n=blockColumns(section.rows.length), width=(w-9*(n-1))/n-24;
      let height=0;
      for(let i=0;i<section.rows.length;i+=n) height+=Math.max(...section.rows.slice(i,i+n).map(row=>cardHeight(row,width)),79)+9;
      return band+height;
    }
    if(section.kind === 'notes') return band+28+section.rows.reduce((sum,row)=>sum+high(row[0],w-37,9.5)+5,0);
    if(section.kind === 'bars') return band+section.rows.reduce((sum,row)=>sum+Math.max(high(row[0],(w-24)*.60,9.5,'Bold'),high(row[1],(w-24)*.37,9.5,'Bold'))+36,0);
    const cols=widths(section.headers?.length ?? section.rows[0]?.length ?? 1);
    return band+(section.headers ? lineHeight(section.headers,cols,true) : 0)+section.rows.reduce((sum,row)=>sum+lineHeight(row,cols,false),0)+10;
  }
  function blockSection(section) {
    const cols = section.kind === 'cards' ? blockColumns(section.rows.length) : 1;
    const gap = 9, cw = (w-gap*(cols-1))/cols, inner=cw-24;
    let first = true;
    const start = () => {
      if (first) { colourBand(section.title); first = false; }
      else { page(false); colourBand(section.title,true); }
      y += 7;
    };
    if(section.kind==='notes') {
      if(y + high(section.title,w-18,12,'Bold')+65>floor) page(false);
      start();
      const pending=section.rows.map(r=>r[0]).filter(Boolean);
      while(pending.length) {
        const batch=[];
        let height=19, bw=inner-13;
        while(pending.length) {
          const available=floor-y-height-5;
          if(available<15) break;
          const need=high(pending[0],bw,9.5)+5;
          if(need<=available) { batch.push([pending.shift(),need]); height+=need; continue; }
          if(batch.length) break;
          const [current,following]=split(pending[0],bw,available-5);
          const rh=high(current,bw,9.5)+5;
          batch.push([current,rh]); height+=rh;
          if(following) pending[0]=following; else pending.shift();
          break;
        }
        if(batch.length) {
          box(x,y,w,height,'#ffffff');
          let top=y+9;
          for(const [line,rh] of batch) {
            doc.circle(x+14,top+6,1.35).fill(C.navy);
            paint(line,x+22,top,bw,9.5);
            top+=rh;
          }
          y+=height+gap;
        }
        if(pending.length) start();
      }
      y+=4;
      return;
    }
    for(let i=0;i<section.rows.length;i+=cols) {
      const row = section.rows.slice(i,i+cols);
        const height = section.kind==='cards' ? Math.max(...row.map(r=>cardHeight(r,inner)),79)
          : Math.max(high(row[0][0],inner*.60,9.5,'Bold'),high(row[0][1],inner*.37,9.5,'Bold'))+27;
        const lead=first ? high(section.title,w-18,12,'Bold')+19 : 0;
        if(first && y+height+lead>floor) page(false);
        if(first || y+height>floor) start();
        if(y+height>floor) { const e=new Error('Dashboard PDF block height'); e.code='DASHBOARD_PDF_LIMIT'; throw e; }
        row.forEach((r,j)=>{
          const left=x+j*(cw+gap);
          box(left,y,cw,height);
          if(section.kind==='cards') {
            let at=paint(r[0],left+12,y+10,inner,9,'Bold',C.muted)+4;
            at=paint(r[1],left+12,at,inner,19,'Bold',C.navy)+3;
            if(r[2]) paint(r[2],left+12,at,inner,8.5,'Regular',C.muted);
          } else {
            paint(r[0],left+12,y+7,inner*.60,9.5,'Bold');
            paint(r[1],left+12+inner*.63,y+7,inner*.37,9.5,'Bold',C.ink,{align:'right'});
            const track=inner; const amount=track*Number.parseFloat(r[2])/100;
            doc.roundedRect(left+12,y+height-13,track,5,2).lineWidth(.45).fillAndStroke('#e0e5ee',C.line);
            if(amount>0) doc.rect(left+12,y+height-13,amount,5).fill(C.navy);
          }
        });
        y+=height+gap;
    }
    y+=7;
  }
  function diagram(d) {
    const scale=Math.min((w-18)/d.width,245/d.height);
    const ox=x+(w-d.width*scale)/2, oy=y+8;
    for(const room of d.rooms) {
      room.points.forEach(([px,py],i)=>{if(i===0) doc.moveTo(ox+px*scale,oy+py*scale); else doc.lineTo(ox+px*scale,oy+py*scale);});
      doc.closePath().lineWidth(.8).fillAndStroke(ROOM_STATES.get(room.state), C.muted);
    }
    for(const [index,room] of d.rooms.entries()) {
      const px=room.points.reduce((n,p)=>n+p[0],0)/room.points.length*scale+ox;
      const py=room.points.reduce((n,p)=>n+p[1],0)/room.points.length*scale+oy;
      doc.circle(px,py,6).fill('#fff');
      paint(String(index+1),px-8,py-4,16,6.5,'Bold',C.ink,{lineBreak:false,align:'center'});
    }
    y=oy+d.height*scale+12;
  }
  try {
    page(true);
    y = paint(input.title,x,y,w,25,'Bold',C.navy)+9;
    for (const meta of input.meta) if (meta.trim()) {
      if (y+high(meta,w,10)+4>floor) page(false);
      y = paint(meta,x,y,w,10,'Regular',C.muted)+3;
    }
    y += 14;
    for (const [index, section] of input.sections.entries()) {
      if (section.object !== object && section.object) {
        const previousObject = object;
        object = section.object;
        const name = 'Объект · ' + object;
        const titleH = high(name,w-20,15,'Bold')+25;
        let need=titleH;
        for(let i=index;i<input.sections.length && input.sections[i].object===object && need<floor-93;i++) need+=estimateSection(input.sections[i]);
        if ((!previousObject && index>0) || y+Math.min(need,floor-93)>floor) page(false);
        doc.roundedRect(x,y,w,titleH,7).fill(C.navy);
        paint(name,x+10,y+9,w-20,15,'Bold','#ffffff');
        y+=titleH+9;
      } else if (!section.object) object='';

      if(section.kind) { blockSection(section); continue; }
      const colWidths=widths(section.headers?.length ?? section.rows[0]?.length ?? 1);
      const headings=section.headers || null;
      const headerHeight=headings ? lineHeight(headings,colWidths,true) : 0;
      const begin=continued=>{
        colourBand(section.title,continued);
        if (headings) gridRow(headings,colWidths,headerHeight,0,true);
      };
      if(y + high(section.title,w-18,12,'Bold') + 12 + headerHeight + (section.diagram ? 285 : section.rows.length ? Math.min(lineHeight(section.rows[0],colWidths,false), 120) : 40)>floor) page(false);
      if(section.diagram) {
        colourBand(section.title);
        diagram(section.diagram);
        if (headings) gridRow(headings,colWidths,headerHeight,0,true);
      } else begin(false);
      if (!section.rows.length) y=paint('Нет данных для выбранного представления.',x+9,y+9,w-18,10,'Regular',C.muted)+10;
      section.rows.forEach((row,index)=>{
        let rest=row.slice();
        for (;;) {
          const height=lineHeight(rest,colWidths,false);
          if (y+height<=floor) { gridRow(rest,colWidths,height,index); break; }
          if (height<=floor-93-headerHeight-high(section.title+' · продолжение',w-18,12,'Bold')-12 || floor-y<42) {
            page(false); begin(true); continue;
          }
          const parts=rest.map((cell,i)=>split(cell,colWidths[i]-10,floor-y-12));
          const current=parts.map(part=>part[0]);
          gridRow(current,colWidths,lineHeight(current,colWidths,false),index);
          rest=parts.map(part=>part[1]);
          if(!rest.some(Boolean)) break;
          page(false); begin(true);
        }
      });
      y += 15;
    }
    const pages = doc.bufferedPageRange().count;
    const date = new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow'}).format();
    for(let i=0;i<pages;i++) {
      doc.switchToPage(i);
      rule(floor+5);
      paint('Выгружено из CRM · '+date,x,floor+13,w-60,8,'Regular',C.muted,{lineBreak:false});
      paint((i+1)+' / '+pages,x+w-60,floor+13,60,8,'Regular',C.muted,{lineBreak:false,align:'right'});
    }
    doc.end();
  } catch(e) { doc.end(); await output; throw e; }
  return output;
}
module.exports = { dashboardPdf, validDashboardPdf, MAX_DASHBOARD_PDF_BYTES };
