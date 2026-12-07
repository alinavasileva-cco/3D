// Only furniture preferences are transferable. Renderer preferences, pairing
// information and other applications on the same origin have separate storage.
const designKeys = new Set(`
cabinet1_anaar148001_v1
cabinet1_blind_color_v1
cabinet1_bonrow_844227_v03
cabinet1_bubble_mart_40_v1
cabinet1_chess_v3
cabinet1_decoo_858_v4_window_enabled
cabinet1_desk_styling_v1
cabinet1_ferris_bs3_placement_v1
cabinet1_fillis_v4_placement_v1
cabinet1_hex_rack_books_v2
cabinet1_jay157_filled_v2
cabinet1_laohao_books_v1
cabinet1_library_v4_finish_v1
cabinet1_linen_v7
cabinet1_loft_new_v4
cabinet1_main_desk_variant_v1
cabinet1_matmi148107_v1
cabinet1_mushroom_010088_v2
cabinet1_neptun_v2_placement_v1
cabinet1_nessi_v2
cabinet1_oskar_v1_placement_v1
cabinet1_pipe_2152838_v3
cabinet1_postermarkt_wall_v1
cabinet1_preppy_v9_placement_v1
cabinet1_rain_placement_v1
cabinet1_rods_v5
cabinet1_rug_choice_visibility_v1
cabinet1_rug_design-aq71_v1
cabinet1_rug_design-double_v1
cabinet1_rug_design-forest_v1
cabinet1_rug_design-geometry_v1
cabinet1_rug_design-indian_v1
cabinet1_rug_design-lebowski_v1
cabinet1_rug_design-phone_v1
cabinet1_rug_design-sea_v1
cabinet1_rug_design-twin_v1
cabinet1_rug_slot2_v1
cabinet1_smeg_ecf02_tabletop_v1
cabinet1_smeg_fab5lor6_v14_placement_v1
cabinet1_spin_placement_v1
cabinet1_stologram_placement_v2
cabinet1_storyz_bs3_placement_v1
cabinet1_storyz_tv_collection_v1
cabinet1_table_v4_placement_v1
cabinet1_tilden_v3
cabinet1_tkano_160x230_v1
cabinet1_two_work_chairs_v1
cabinet1_workspace_v4_v1
cabinet_floor_lamps_20261205_v1
nature-approved-v1
`.trim().split(/\s+/));
const maxBytes = 128 * 1024;
const prefix = '#design=1.';
const shareKey = () => location.hash || location.search;
const openedHash = shareKey();
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const registryURL = new URL('../designs/published.json', import.meta.url);
async function publishedDesigns() {
 const response=await fetch(registryURL,{cache:'no-store'});
 if(!response.ok)throw Error('Не удалось загрузить опубликованные расстановки.');
 const value=await response.json();
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Некорректный реестр расстановок.');
 return value;
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
function snapshotSignature(snapshot){
 const items=Object.fromEntries(Object.entries(snapshot.items).map(([k,v])=>{try{return [k,JSON.parse(v)]}catch{return [k,v]}}));
 return JSON.stringify(canonical({items,view:snapshot.view}));
}
async function namedLinkFor(snapshot){
 const entries=await publishedDesigns();
 const signature=snapshotSignature(snapshot);
 for(const [name,token] of Object.entries(entries)){
  if(!slugPattern.test(name)||typeof token!=='string')continue;
  try{if(snapshotSignature(await unpack(token))!==signature)continue;}catch{continue;}
  const url=new URL(location.pathname,location.origin);url.searchParams.set('design',name);return url.href;
 }
 return null;
}
let draft = null;
let persistTimer;


function persist() {
 clearTimeout(persistTimer);
 if (draft && shareKey() === openedHash) history.replaceState({...history.state, cabinetCopy: {hash: openedHash, draft}}, '');
}
function changed() {
 clearTimeout(persistTimer);
 persistTimer = setTimeout(persist, 300);
}
export const designStore = {
 getItem(key) {
  return draft ? draft.items[key] ?? null : localStorage.getItem(key);
 },
 setItem(key, value) {
  if (!draft) return localStorage.setItem(key, value);
  draft.items[key] = String(value);
  changed();
 },
 removeItem(key) {
  if (!draft) return localStorage.removeItem(key);
  delete draft.items[key];
  changed();
 }
};

function validData(value, depth = 0) {
 if (depth > 10) return false;
 if (value === null || typeof value === 'boolean') return true;
 if (typeof value === 'number') return Number.isFinite(value);
 if (typeof value === 'string') return value.length <= 256 && !/[<>&"'\\:\u0000-\u001f]/.test(value)
  && !['__proto__','constructor','prototype'].includes(value);
 return typeof value === 'object' && Object.entries(value).every(([k,v]) =>
  k.length <= 100 && validData(k,depth+1) && validData(v,depth+1));
}
function validate(data) {
 if (!data || !data.items || Array.isArray(data.items) || typeof data.items !== 'object') throw Error();
 for (const [k,v] of Object.entries(data.items)) {
  if (!designKeys.has(k) || typeof v !== 'string') throw Error();
  let parsed;
  try { parsed = JSON.parse(v); } catch { parsed = v; }
  if (!validData(parsed)) throw Error();
 }
 const v = data.view;
 if (!v || !['entrance','diagonal','window','top','center'].includes(v.preset)
  || !['half-open','half-closed'].includes(v.blinds)
  || !['day','rainy','whiteNight','night'].includes(v.light) || typeof v.ceiling !== 'boolean'
  || !Number.isFinite(v.walls) || v.walls<0 || v.walls>100
  || ![v.eye,v.target].every(a => Array.isArray(a) && a.length===3 && a.every(n=>Number.isFinite(n)&&Math.abs(n)<10000))) throw Error();
 return data;
}
async function unpack(token) {
 if (token.length > maxBytes*2 || !/^[gz][a-zA-Z0-9_-]+$/.test(token)) throw Error();
 const binary = atob(token.slice(1).replace(/-/g,'+').replace(/_/g,'/'));
 let bytes = Uint8Array.from(binary,c=>c.charCodeAt(0));
 if (token[0]==='g') {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const parts=[]; let size=0;
  while (true) {
   const {done,value}=await reader.read();
   if (done) break;
   size+=value.length;
   if (size>maxBytes) { await reader.cancel(); throw Error(); }
   parts.push(value);
  }
  bytes=new Uint8Array(await new Blob(parts).arrayBuffer());
 }
 if (bytes.length>maxBytes) throw Error();
 return validate(JSON.parse(new TextDecoder().decode(bytes)));
}
export function designSettings() {
 const items={};
 for (const key of designKeys) {
  const value=designStore.getItem(key);
  if (value!==null) items[key]=value;
 }
 return items;
}
async function linkFor(view,items=designSettings()) {
 const source=new Blob([JSON.stringify(validate({items,view}))]);
 if (source.size>maxBytes) throw Error('Дизайн слишком велик для ссылки.');
 const gzip=typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
 const buffer=gzip ? await new Response(source.stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer() : await source.arrayBuffer();
 let binary='';
 for (const byte of new Uint8Array(buffer)) binary+=String.fromCharCode(byte);
 const url=new URL(location.href);
 url.search='';
 url.hash=prefix+(gzip?'g':'z')+btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 return url.href;
}

export async function openDesign() {
 window.addEventListener('hashchange',()=>location.reload());
 const named = new URLSearchParams(location.search).get('design');
 if (!location.hash.startsWith('#design=') && named===null) {
  const raw=sessionStorage.getItem('cabinet-layout-restore-v1');
  if(!raw)return null;
  sessionStorage.removeItem('cabinet-layout-restore-v1');
  return validate(JSON.parse(raw)).view;
 }
 const back=document.getElementById('personalDesign');
 back.hidden=false;
 back.href=location.pathname;
 try {
  const previous=history.state?.cabinetCopy;
  if(location.hash.startsWith('#design=')){
   if(!location.hash.startsWith(prefix))throw Error();
   draft=previous?.hash===shareKey()?validate(previous.draft):await unpack(location.hash.slice(prefix.length));
  }else{
   if(!named||named.length>100||!slugPattern.test(named))throw Error();
   const entries=await publishedDesigns();
   if(!Object.hasOwn(entries,named)||typeof entries[named]!=='string')throw Error();
   draft=previous?.hash===shareKey()?validate(previous.draft):await unpack(entries[named]);
  }
  return draft.view;
 } catch {
  // Do not fall through to the recipient's personal store on a damaged link.
  throw Error('Ссылка на дизайн повреждена или её версия не поддерживается. Откройте «Мой кабинет».');
 }
}

export function installSharing(readView,ready=()=>true) {
 if (draft) window.addEventListener('pagehide',()=>{draft.view=readView();persist();});
 const dialog=document.getElementById('shareDialog'), field=document.getElementById('designLink');
 const note=document.getElementById('shareNote'), copy=document.getElementById('copyDesign');
 const send=document.getElementById('sendDesign');
 send.hidden=typeof navigator.share!=='function';
 async function shareSnapshot(snapshot=null){
  document.getElementById('layoutDialog')?.close();
  dialog.showModal();
  field.value=''; copy.disabled=send.disabled=true;note.textContent='Подготовка ссылки…';
  try {
   if(!snapshot&&!ready())throw Error('Дождись загрузки мебели.');
   const data=validate(snapshot||{view:readView(),items:designSettings()});
   const named=await namedLinkFor(data).catch(()=>null);
   field.value=named||await linkFor(data.view,data.items);
   copy.disabled=send.disabled=false;note.textContent=named?'Именная ссылка открывает копию опубликованной расстановки.':'Эта версия ещё не опубликована в общем реестре. Доступна длинная ссылка на копию расстановки.';
  } catch(e) {note.textContent=e.message||'Не удалось создать ссылку.';}
 }
 document.getElementById('shareDesign').addEventListener('click',()=>shareSnapshot());
 installLayouts(readView,ready,shareSnapshot);
 copy.addEventListener('click',async()=>{
  try { await navigator.clipboard.writeText(field.value);note.textContent='Ссылка скопирована.'; }
  catch {field.focus();field.select();note.textContent='Скопируйте выделенную ссылку.';}
 });
 send.addEventListener('click',async()=>{
  try {await navigator.share({title:'Дизайн кабинета',url:field.value});}
  catch(e){if(e.name!=='AbortError') note.textContent='Скопируйте ссылку и отправьте её в сообщении.';}
 });
 document.getElementById('closeShare').onclick=()=>dialog.close();
 document.getElementById('shareDesign').disabled=false;
}

/* Local named arrangements. Stored independently of live furniture keys. */
const layoutsKey='cabinet-saved-layouts-v1';
function readLayouts(){
 const raw=localStorage.getItem(layoutsKey);
 if(!raw)return [];
 const parsed=JSON.parse(raw);
 if(!Array.isArray(parsed))throw Error('Список расстановок повреждён.');
 return parsed.filter(x=>x&&typeof x.id==='string'&&typeof x.name==='string'&&x.snapshot);
}
function snapshotFor(readView){
 const snapshot=validate({items:designSettings(),view:readView()});
 if(new Blob([JSON.stringify(snapshot)]).size>maxBytes)throw Error('Расстановка слишком велика.');
 return snapshot;
}
function restoreLayout(snapshot){
 validate(snapshot);
 // Validate before touching live preferences; retain an in-memory rollback copy.
 const backup=Object.fromEntries([...designKeys].map(k=>[k,localStorage.getItem(k)]));
 try{
  for(const key of designKeys){
   if(Object.hasOwn(snapshot.items,key))localStorage.setItem(key,snapshot.items[key]);
   else localStorage.removeItem(key);
  }
  sessionStorage.setItem('cabinet-layout-restore-v1',JSON.stringify(snapshot));
 }catch(e){
  for(const [k,v] of Object.entries(backup)){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v)}catch{}}
  sessionStorage.removeItem('cabinet-layout-restore-v1');throw e;
 }
 // Use the ordinary personal cabinet, not a read-only shared-copy hash.
 history.replaceState(null,'',location.pathname);location.reload();
}
function installLayouts(readView,ready,shareSnapshot){
 const save=document.getElementById('saveLayout'),open=document.getElementById('openLayouts'),sd=document.getElementById('saveLayoutDialog'),od=document.getElementById('layoutDialog');
 const name=document.getElementById('layoutName'),saveNote=document.getElementById('saveLayoutNote'),list=document.getElementById('savedLayouts'),note=document.getElementById('layoutsNote'),load=document.getElementById('loadLayout'),share=document.getElementById('shareSavedLayout'),remove=document.getElementById('deleteLayout');
 const refresh=()=>{
  const selected=list.value;list.replaceChildren();
  let entries;try{entries=readLayouts()}catch(e){note.textContent=e.message;entries=[]}
  list.add(new Option(entries.length?'Выбери расстановку':'Нет сохранённых расстановок',''));
  for(const x of entries)list.add(new Option(x.name,x.id));
  if(entries.some(x=>x.id===selected))list.value=selected;
  load.disabled=share.disabled=remove.disabled=!list.value;
 };
 save.disabled=open.disabled=false;
 save.onclick=()=>{name.value='';saveNote.textContent='';sd.showModal();name.focus()};
 document.getElementById('saveLayoutForm').addEventListener('submit',e=>{
  e.preventDefault();try{
   const title=name.value.trim();if(!title)throw Error('Введи название.');
   if(!ready())throw Error('Дождись полной загрузки мебели.');
   const entries=readLayouts(),existing=entries.find(x=>x.name===title);
   if(existing&&!confirm('Заменить сохранённую расстановку «'+title+'»?'))return;
   const snapshot=snapshotFor(readView),entry={id:existing?.id||crypto.randomUUID(),name:title,savedAt:new Date().toISOString(),snapshot};
   const next=existing?entries.map(x=>x.id===existing.id?entry:x):[entry,...entries];
   localStorage.setItem(layoutsKey,JSON.stringify(next));sd.close();refresh();list.value=entry.id;load.disabled=share.disabled=remove.disabled=false;
   note.textContent='Расстановка «'+title+'» сохранена.';od.showModal();
  }catch(e){saveNote.textContent=e.message||'Не удалось сохранить.'}
 });
 document.getElementById('cancelLayoutSave').onclick=()=>sd.close();
 open.onclick=()=>{note.textContent='Расстановки хранятся в этом браузере.';refresh();od.showModal()};
 list.onchange=()=>{load.disabled=share.disabled=remove.disabled=!list.value;note.textContent=''};
 const selected=()=>{const x=readLayouts().find(x=>x.id===list.value);if(!x)throw Error('Выбери сохранённую расстановку.');return x};
 load.onclick=()=>{try{const x=selected();if(!confirm('Открыть «'+x.name+'»? Несохранённые изменения текущей расстановки будут заменены.'))return;restoreLayout(x.snapshot)}catch(e){note.textContent=e.message||'Не удалось открыть.'}};
 share.onclick=()=>{try{void shareSnapshot(selected().snapshot)}catch(e){note.textContent=e.message}};
 remove.onclick=()=>{try{const x=selected();if(!confirm('Удалить сохранённую расстановку «'+x.name+'»? Текущий интерьер не изменится.'))return;const entries=readLayouts();localStorage.setItem(layoutsKey,JSON.stringify(entries.filter(entry=>entry.id!==x.id)));refresh();note.textContent='Расстановка «'+x.name+'» удалена.'}catch(e){note.textContent=e.message||'Не удалось удалить.'}};
 document.getElementById('closeLayouts').onclick=()=>od.close();
}
