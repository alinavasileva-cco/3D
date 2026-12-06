// Cabinet estimate. Values come only from the selected cart; no price lookup or guesses.
import {ZipStore} from '../render-export/cabinet-export.js';
const enc=new TextEncoder();
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const root='http://schemas.openxmlformats.org/';
const rel=root+'package/2006/relationships',office=root+'officeDocument/2006/relationships',main=root+'spreadsheetml/2006/main',draw=root+'drawingml/2006/spreadsheetDrawing',a=root+'drawingml/2006/main';
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relations=entries=>decl+'<Relationships xmlns="'+rel+'">'+entries.map(([id,type,target,external])=>'<Relationship Id="'+id+'" Type="'+office+'/'+type+'" Target="'+xml(target)+'"'+(external?' TargetMode="External"':'')+'/>').join('')+'</Relationships>';
function url(value,photo=false){
 if(!value)return '';
 try{const u=new URL(value,location.href);return ['http:','https:'].includes(u.protocol)||(photo&&u.protocol==='data:'&&/^data:image\/(?:png|jpeg|webp);base64,/i.test(value))?u.href:''}catch{return ''}
}
export function normalizeItems(items){return items.map(i=>({title:String(i.title||''),sku:String(i.sku||''),qty:Number.isFinite(i.qty)&&i.qty>0?i.qty:1,amount:Number.isFinite(i.amount)&&i.amount>=0?i.amount:null,link:url(i.url),photo:url(i.photo,true),note:String(i.priceNote||'')}))}
const headers=['Превью','Позиция','Количество','Цена, ₽','Стоимость, ₽','Ссылка','Примечание'];
async function preview(item){
 if(!item.photo)return null;
 try{
  const im=new Image();im.crossOrigin='anonymous';
  await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('image timeout')),4500);im.onload=()=>{clearTimeout(t);ok()};im.onerror=()=>{clearTimeout(t);no(Error('image unavailable'))};im.src=item.photo});
  const canvas=document.createElement('canvas');canvas.width=112;canvas.height=84;const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,112,84);const scale=Math.min(108/im.naturalWidth,80/im.naturalHeight);const w=im.naturalWidth*scale,h=im.naturalHeight*scale;ctx.drawImage(im,(112-w)/2,(84-h)/2,w,h);
  const b=await new Promise(ok=>canvas.toBlob(ok,'image/jpeg',.9));return b?new Uint8Array(await b.arrayBuffer()):null;
 }catch{return null}
}
function str(ref,v,style=0){return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>'}
function num(ref,v,style=0){return '<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>'}
function formula(ref,f,v,style=2){return '<c r="'+ref+'" s="'+style+'"><f>'+xml(f)+'</f><v>'+v+'</v></c>'}
function stamp(){return new Date().toISOString().slice(0,10)}
function download(blob,name){const u=URL.createObjectURL(blob),el=document.createElement('a');el.href=u;el.download=name;el.click();setTimeout(()=>URL.revokeObjectURL(u),120000)}
export async function makeEstimate(items,progress=()=>{},getPreview=preview){
 const rows=normalizeItems(items);if(!rows.length)throw Error('Корзина пуста.');
 const z=new ZipStore(),put=(n,x)=>z.add(n,typeof x==='string'?enc.encode(x):x),pictures=[],links=[],body=[];
 const total=rows.reduce((s,i)=>s+(i.amount===null?0:i.qty*i.amount),0);
 body.push('<row r="1" ht="30" customHeight="1">'+str('A1','СМЕТА КАБИНЕТА · '+stamp(),3)+'</row>');
 body.push('<row r="2" ht="30" customHeight="1">'+headers.map((v,i)=>str(String.fromCharCode(65+i)+'2',v,1)).join('')+'</row>');
 for(let i=0;i<rows.length;i++){
  const p=rows[i],n=i+3;progress('Подготовка сметы '+(i+1)+'/'+rows.length);
  const pic=await getPreview(p);if(pic){const id=pictures.length+1;pictures.push({id,row:n-1});await put('xl/media/image'+id+'.jpeg',pic)}
  if(p.link)links.push({ref:'F'+n,url:p.link,id:'rIdLink'+(i+1)});
  body.push('<row r="'+n+'" ht="68" customHeight="1">'+str('A'+n,pic?'':(p.photo?'Превью недоступно':'Нет превью'),4)+str('B'+n,p.title+(p.sku?'\n'+p.sku:''),4)+num('C'+n,p.qty,4)+(p.amount===null?str('D'+n,'Цена уточняется',4):num('D'+n,p.amount,2))+(p.amount===null?str('E'+n,'',4):formula('E'+n,'C'+n+'*D'+n,p.qty*p.amount))+str('F'+n,p.link?'Карточка товара':'Нет ссылки',p.link?5:4)+str('G'+n,p.note,4)+'</row>');
 }
 const last=rows.length+3;
 body.push('<row r="'+last+'" ht="26" customHeight="1">'+str('B'+last,'Итого по известным ценам',3)+formula('E'+last,'SUM(E3:E'+(last-1)+')',total,2)+str('G'+last,'Без цены: '+rows.filter(i=>i.amount===null).length+' позиций. Цены могут измениться.',4)+'</row>');
 const sheet=decl+'<worksheet xmlns="'+main+'" xmlns:r="'+office+'"><dimension ref="A1:G'+last+'"/><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'+[19,48,13,19,19,24,46].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+body.join('')+'</sheetData><mergeCells count="1"><mergeCell ref="A1:G1"/></mergeCells>'+(links.length?'<hyperlinks>'+links.map(x=>'<hyperlink ref="'+x.ref+'" r:id="'+x.id+'"/>').join('')+'</hyperlinks>':'')+(pictures.length?'<drawing r:id="rIdDrawing"/>':'')+'</worksheet>';
 const styles=decl+'<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00 &quot;₽&quot;"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><u/><color rgb="FF1565C0"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF264637"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 await put('[Content_Types].xml',decl+'<Types xmlns="'+root+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+(pictures.length?'<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>':'')+'</Types>');
 await put('_rels/.rels',relations([['rId1','officeDocument','xl/workbook.xml']]));
 await put('xl/workbook.xml',decl+'<workbook xmlns="'+main+'" xmlns:r="'+office+'"><sheets><sheet name="Смета" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>');
 await put('xl/_rels/workbook.xml.rels',relations([['rId1','worksheet','worksheets/sheet1.xml'],['rId2','styles','styles.xml']]));
 await put('xl/styles.xml',styles);await put('xl/worksheets/sheet1.xml',sheet);
 if(links.length||pictures.length)await put('xl/worksheets/_rels/sheet1.xml.rels',relations([...links.map(x=>[x.id,'hyperlink',x.url,true]),...(pictures.length?[['rIdDrawing','drawing','../drawings/drawing1.xml']]:[])]));
 if(pictures.length){
  const anchors=pictures.map(p=>'<xdr:oneCellAnchor><xdr:from><xdr:col>0</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>'+p.row+'</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:from><xdr:ext cx="1066800" cy="800100"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="'+p.id+'" name="Preview '+p.id+'"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId'+p.id+'"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="1066800" cy="800100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>').join('');
  await put('xl/drawings/drawing1.xml',decl+'<xdr:wsDr xmlns:xdr="'+draw+'" xmlns:a="'+a+'" xmlns:r="'+office+'">'+anchors+'</xdr:wsDr>');
  await put('xl/drawings/_rels/drawing1.xml.rels',relations(pictures.map(p=>['rId'+p.id,'image','../media/image'+p.id+'.jpeg'])));
 }
 return {blob:await z.finish(),count:rows.length,pictures:pictures.length,total};
}
function field(v){const t=String(v??'').replace(/[\t\r\n]/g,' ');return /^[=+\-@]/.test(t)?"'"+t:t}
export function googleTSV(items){
 const rows=normalizeItems(items),data=rows.map((p,i)=>{
  const photo=p.photo.startsWith('http')?'=IMAGE("'+p.photo.replace(/"/g,'""')+'")':p.photo?'Превью в XLSX':'Нет превью';
  const n=i+2;
  return [photo,field(p.title),p.qty,p.amount===null?'Цена уточняется':p.amount,p.amount===null?'':'=C'+n+'*D'+n,field(p.link),field(p.note)].join('\t');
 });
 return [headers.join('\t'),...data,['','Итого по известным ценам','','','=SUM(E2:E'+(rows.length+1)+')','','Без цены: '+rows.filter(i=>i.amount===null).length+' позиций'].join('\t')].join('\n');
}
export function installEstimate(items){
 const x=document.getElementById('downloadEstimate'),g=document.getElementById('googleEstimate'),note=document.getElementById('estimateNote');let busy=false;
 x.onclick=async()=>{if(busy)return;busy=true;x.disabled=g.disabled=true;try{const result=await makeEstimate(items(),s=>note.textContent=s);download(result.blob,'Смета кабинета '+stamp()+'.xlsx');note.textContent='Смета: '+result.count+' позиций, '+result.pictures+' превью. Файл готов для импорта в Google Таблицы.'}catch(e){note.textContent='Не удалось создать смету: '+e.message}finally{busy=false;x.disabled=g.disabled=!items().length}};
 g.onclick=()=>{
  const selected=items();if(!selected.length)return;
  // Open the user's own Google Sheets; no Google credentials or OAuth secrets in the static site.
  const text=googleTSV(selected);
  const d=document.createElement('dialog');d.className='layout-dialog';const title=document.createElement('h2');title.textContent='Смета в Google Таблицах';const p=document.createElement('p');p.textContent='Скопируй таблицу, открой Google Таблицы и вставь в ячейку A1. Превью загрузятся по доступным публичным ссылкам. Для встроенных изображений используй XLSX.';const copy=document.createElement('button');copy.textContent='Скопировать таблицу';const area=document.createElement('textarea');area.value=text;area.readOnly=true;area.rows=4;area.style.cssText='width:100%;box-sizing:border-box;margin:8px 0;font:11px monospace';const link=document.createElement('a');link.textContent='Создать Google Таблицу ↗';link.href='https://sheets.google.com/create';link.target='_blank';link.rel='noopener noreferrer';link.style.cssText='display:inline-block;color:#cde8d6;padding:10px';const close=document.createElement('button');close.textContent='Закрыть';copy.onclick=async()=>{try{await navigator.clipboard.writeText(text);copy.textContent='Скопировано'}catch{area.focus();area.select();copy.textContent='Выделено — нажми Ctrl+C'}};close.onclick=()=>d.close();d.addEventListener('close',()=>d.remove(),{once:true});d.append(title,p,area,copy,link,close);document.body.append(d);d.showModal();
 };
}
