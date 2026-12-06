// Cabinet scene package v1. Export only the live scene; never write user configuration to the repository.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const enc=new TextEncoder();
const json=x=>enc.encode(JSON.stringify(x,null,2));
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function crc32(b){let c=0xffffffff;for(let i=0;i<b.length;i++)c=crcTable[(c^b[i])&255]^(c>>>8);return (c^0xffffffff)>>>0}
async function sha(b){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('')}
function header(n){const b=new Uint8Array(n),d=new DataView(b.buffer);return {b,u16:(o,v)=>d.setUint16(o,v,true),u32:(o,v)=>d.setUint32(o,v,true)}}
export class ZipStore{
 constructor(writer=null){this.writer=writer;this.parts=[];this.central=[];this.offset=0;this.closed=false}
 async put(b){if(this.writer)await this.writer.write(b);else this.parts.push(b);this.offset+=b.byteLength}
 async add(name,b){if(this.closed)throw Error('Архив закрыт');if(!(b instanceof Uint8Array))b=new Uint8Array(b);const n=enc.encode(name),c=crc32(b),l=b.byteLength,o=this.offset;if(o+l+1000000>0xffffffff)throw Error('ZIP превышает лимит 4 ГБ');
 const h=header(30);h.u32(0,0x04034b50);h.u16(4,20);h.u16(6,0x800);h.u32(14,c);h.u32(18,l);h.u32(22,l);h.u16(26,n.length);await this.put(h.b);await this.put(n);await this.put(b);
 const z=header(46);z.u32(0,0x02014b50);z.u16(4,20);z.u16(6,20);z.u16(8,0x800);z.u32(16,c);z.u32(20,l);z.u32(24,l);z.u16(28,n.length);z.u32(42,o);this.central.push(z.b,n);
 return {file:name,bytes:l,sha256:await sha(b)}}
 async finish(){const o=this.offset;for(const b of this.central)await this.put(b);const z=header(22);z.u32(0,0x06054b50);z.u16(8,this.central.length/2);z.u16(10,this.central.length/2);z.u32(12,this.offset-o);z.u32(16,o);await this.put(z.b);this.closed=true;if(this.writer){await this.writer.close();return null}return new Blob(this.parts,{type:'application/zip'})}
 async abort(){this.closed=true;this.parts=[];if(this.writer)try{await this.writer.abort()}catch{}}
}
function readable(g){if(!g)return false;for(let p=g;p;p=p.parent)if(!p.visible)return false;let yes=false;g.traverseVisible(o=>{if(o.isMesh)yes=true});return yes}
function storage(c){if(c.designSettings)return c.designSettings();return Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('cabinet1_')||k==='cabinet_floor_lamps_20261205_v1'||k==='nature-approved-v1').sort().map(k=>[k,localStorage.getItem(k)]))}
function safeProducts(p){return p.map(({id,qty,title,category,sku,amount,url,priceNote})=>({id,qty,title,category,sku,amount,url,priceNote}))}
function textureInfo(t){if(!t?.isTexture)return null;const i=t.image;return {uuid:t.uuid,name:t.name,source:(i?.currentSrc||i?.src||'').startsWith('data:')?'embedded':(i?.currentSrc||i?.src||null),width:i?.width||i?.videoWidth||null,height:i?.height||i?.videoHeight||null,colorSpace:t.colorSpace,channel:t.channel,offset:t.offset.toArray(),repeat:t.repeat.toArray(),rotation:t.rotation,center:t.center.toArray(),wrapS:t.wrapS,wrapT:t.wrapT,flipY:t.flipY,matrix:t.matrix.toArray()}}
const slots=['map','normalMap','roughnessMap','metalnessMap','aoMap','alphaMap','emissiveMap','transmissionMap','thicknessMap','clearcoatMap','clearcoatNormalMap','clearcoatRoughnessMap','sheenColorMap','sheenRoughnessMap','specularColorMap','specularIntensityMap','iridescenceMap','iridescenceThicknessMap','anisotropyMap','bumpMap','displacementMap','lightMap','envMap'];
function matInfo(m){const o={uuid:m.uuid,name:m.name,type:m.type};for(const k of ['color','emissive','sheenColor','specularColor'])if(m[k]?.isColor)o[k]=m[k].toArray();for(const k of ['roughness','metalness','opacity','transparent','alphaTest','side','transmission','thickness','ior','emissiveIntensity','aoMapIntensity','clearcoat','clearcoatRoughness','sheen','sheenRoughness','specularIntensity','anisotropy','anisotropyRotation','iridescence','bumpScale','displacementScale','displacementBias','depthWrite'])if(m[k]!==undefined)o[k]=m[k];o.textures=Object.fromEntries(slots.filter(k=>m[k]?.isTexture).map(k=>[k,textureInfo(m[k])]));return o}
function sceneSignature(c){c.scene.updateMatrixWorld(true);const arr=[],mats=new Map();for(const root of c.scene.children)root.traverse(o=>{if(o.isMesh&&readable(o)){const ms=(Array.isArray(o.material)?o.material:[o.material]);for(const m of ms)if(m&&!mats.has(m.uuid))mats.set(m.uuid,[m.uuid,m.color?.toArray(),m.opacity,m.roughness,m.metalness,m.transmission,m.emissive?.toArray(),m.emissiveIntensity,...slots.map(k=>m[k]?.uuid||null)]);arr.push([o.uuid,o.matrixWorld.elements.map(x=>+x.toFixed(7)),ms.map(m=>m?.uuid)])}});return JSON.stringify([storage(c),safeProducts(c.items()),arr,[...mats.values()],c.lightingMode?.(),c.fixtureSettings?.()])}
function missing(c){const map=new Map(c.groups());const p=c.items();const errors=[...(c.extraErrors?.()||[])];for(const i of p)if(!readable(map.get(i.id)))errors.push('Не загружен: '+i.title+' ('+i.id+')');for(const [id,g] of c.expected())if(!readable(g))errors.push('Не загружен активный объект: '+id);if(!c.room()||!c.ceiling())errors.push('Не загружена архитектура');if(c.pending())errors.push('Есть незавершённые загрузки');return errors}
async function settled(c,onProgress){let last='',stable=0,problems=[];for(let i=0;i<160;i++){problems=missing(c);let sig=problems.length?'':sceneSignature(c);stable=!problems.length&&sig===last?stable+1:0;last=sig;onProgress('Проверка комплектации: '+(problems.length?problems.join('; '):'стабилизация сцены '+stable+'/3'),0);if(stable>=3)return;await sleep(750)}throw Error(problems.join('; ')||'Сцена меняется, экспорт остановлен')}
function bounds(T,o){if(o.geometry){o.geometry.computeBoundingBox();return o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)}return new T.Box3().setFromObject(o)}
function snap(c){const T=c.THREE,wall=new Set(c.walls()),ceil=c.ceiling(),parts=[],materials=new Map(),warnings=[],owned=[],lights=[];c.scene.updateMatrixWorld(true);
 c.scene.traverse(o=>{if(o.isLight){let shown=true;for(let q=o;q;q=q.parent)shown=shown&&q.visible;const p=o.getWorldPosition(new T.Vector3()).toArray();let v=o.target?.getWorldPosition(new T.Vector3()).toArray();lights.push({name:o.name,type:o.type,position:p,target:v,color:o.color.toArray(),intensity:o.intensity,distance:o.distance,decay:o.decay,angle:o.angle,penumbra:o.penumbra,groundColor:o.groundColor?.toArray(),visible:shown})}});
 let next=0;
 function copy(o,force=false){if(!o.visible&&!force&&!wall.has(o)&&o!==ceil)return null;if(o.isLight||o.isCamera||o.isLine||o.isPoints||o.isSprite)return null;
 if(o.isInstancedMesh){
  if(o.morphTexture)throw Error('Инстансы с morphTexture требуют отдельной проверки: '+o.name);
  const g=new T.Group();g.name=o.name||'Expanded instances';g.position.copy(o.position);g.quaternion.copy(o.quaternion);g.scale.copy(o.scale);g.matrix.copy(o.matrix);g.matrixAutoUpdate=o.matrixAutoUpdate;
  const matrix=new T.Matrix4(),color=new T.Color();
  for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);let material=o.material;
   if(o.instanceColor){o.getColorAt(i,color);const colored=m=>{const x=m.clone();if(x.color)x.color.multiply(color);owned.push(x);return x};material=Array.isArray(material)?material.map(colored):colored(material)}
   const q=new T.Mesh(o.geometry,material);q.name=(o.name||'Instance')+' #'+i;q.matrixAutoUpdate=false;q.matrix.copy(matrix);q.matrixWorld.multiplyMatrices(o.matrixWorld,matrix);const p=copy(q);if(p)g.add(p);
  }
  for(const ch of o.children){const p=copy(ch);if(p)g.add(p)}return g;
 }
 const n=o.clone(false);n.visible=true;
 if(o.isMesh){if(o.isSkinnedMesh||o.isBatchedMesh)throw Error('Непроверенный тип геометрии: '+o.type+' '+o.name+' skinned='+!!o.isSkinnedMesh+' batched='+!!o.isBatchedMesh);const original=Array.isArray(o.material)?o.material:[o.material];const ms=original.map(m=>{if(!m)throw Error('Отсутствует материал: '+o.name);let z=m;if(wall.has(o)){z=m.clone();owned.push(z);z.opacity=1;z.transparent=false;z.depthWrite=true}if(!z.isMeshStandardMaterial&&!z.isMeshBasicMaterial)warnings.push('Материал вне стандартного glTF: '+z.name+' ('+z.type+')');for(const k of slots){if(!z[k]?.isTexture)continue;const i=z[k].image;if(!i||i.complete===false||!(i.width||i.videoWidth)||!(i.height||i.videoHeight))throw Error('Текстура не готова: '+o.name+' '+k);if(['alphaMap','bumpMap','displacementMap','lightMap','envMap'].includes(k))warnings.push('Требуется отдельная проверка карты '+k+': '+z.name)}materials.set(z.uuid,matInfo(z));return z});n.material=Array.isArray(o.material)?ms:ms[0];const id='CAB_'+String(++next).padStart(6,'0');n.name=id+' '+o.name;n.userData={cabinetExportId:id,sourceName:o.name};n._cabinetInfo={id,name:o.name,bounds:bounds(T,o).min.toArray().concat(bounds(T,o).max.toArray()),matrix:o.matrixWorld.toArray(),materials:ms.map(m=>m.uuid),vertices:o.geometry.attributes.position.count,groups:o.geometry.groups.length};}
 for(const ch of o.children){const p=copy(ch,false);if(p)n.add(p)}return n}
 for(const g of c.scene.children){const n=copy(g,g===ceil);if(!n)continue;const nodes=[];n.traverse(o=>{if(o._cabinetInfo)nodes.push(o._cabinetInfo)});if(!nodes.length)continue;parts.push({name:g.name||g.type,root:n,nodes})}
 if(!parts.length)throw Error('Сцена пуста');return {parts,materials:[...materials.values()],warnings:[...new Set(warnings)],owned,lights}}
function validateGLB(b,expected){const d=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b.length<20||d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==b.length)throw Error('Некорректный GLB');const n=d.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(b.subarray(20,20+n)));const ids=new Set((j.nodes||[]).map(o=>o.extras?.cabinetExportId).filter(Boolean));for(const e of expected)if(!ids.has(e.id))throw Error('Потерян объект '+e.id+' '+e.name);for(const i of j.images||[])if(i.uri&&!i.uri.startsWith('data:'))throw Error('Внешняя текстура в GLB: '+i.uri);return {nodes:j.nodes?.length||0,meshes:j.meshes?.length||0,images:j.images?.length||0,extensions:j.extensionsUsed||[]}}
const viewGroups=[['general','Общие ракурсы'],['top','Виды сверху'],['workzones','Рабочие зоны'],['lounge','Зона отдыха'],['library','Библиотека'],['details','Детали интерьера']];
const baseViews=[
 {id:'entrance',group:'general',name:'От входа · через дверной проём',pos:[0.12,1.62,2.18],look:[2.65,1.45,1.62],lens:24},
 {id:'reverse',group:'general',name:'От окна · прямо',pos:[1.67,1.60,.55],look:[1.67,1.60,3.8],lens:24},
 {id:'wall-left',group:'general',name:'От левой стены · прямо',pos:[.25,1.60,2.1],look:[2.6,1.60,2.1],lens:24},
 {id:'wall-right',group:'general',name:'От правой стены · прямо',pos:[3.03,1.60,2.1],look:[.55,1.60,2.1],lens:24},
 {id:'left',group:'general',name:'От входа · диагональ слева',pos:[.85,1.60,4.10],look:[3.05,1.60,1.90],lens:24},
 {id:'right',group:'general',name:'От входа · диагональ справа',pos:[2.80,1.62,4.08],look:[.60,1.62,1.88],lens:24},
 {id:'window-left',group:'general',name:'От окна · диагональ слева',pos:[.30,1.60,.35],look:[2.50,1.60,2.55],lens:24},
 {id:'window-right',group:'general',name:'От окна · диагональ справа',pos:[3.00,1.60,.35],look:[.80,1.60,2.55],lens:24},
 {id:'top',group:'top',name:'План сверху · 90°',pos:[1.68,7.2,2.34],look:[1.68,.15,2.34],lens:35,ortho:7.0},
 ...[[-1,1,'front-left'],[1,1,'front-right'],[-1,-1,'back-left'],[1,-1,'back-right']].map(([x,z,id])=>({id:'axon-'+id,group:'top',name:'Аксонометрия · '+({'front-left':'от входа слева','front-right':'от входа справа','back-left':'от окна слева','back-right':'от окна справа'}[id]),pos:[1.68+x*4, .65+Math.hypot(4,4),2.34+z*4],look:[1.68,.65,2.34],lens:35,ortho:7.6,angled:true,cutaway:true})),
 {id:'window',group:'details',name:'Окно · крупно',pos:[1.65,1.60,2.7],look:[1.585,1.60,.15],lens:28}
];
function visibleBounds(c,g){
 const T=c.THREE,b=new T.Box3();g.updateWorldMatrix(true,true);
 g.traverseVisible(o=>{if(o.isMesh){const q=bounds(T,o);if(!q.isEmpty())b.union(q)}});
 return b.isEmpty()?null:b;
}
function cameras(c){
 const out=baseViews.map(x=>({...x,pos:[...x.pos],look:[...x.look]}));
 if(!c)return out;
 c.scene.updateMatrixWorld(true);
 const groups=c.groups().filter(([id,g])=>readable(g)), get=(re)=>groups.filter(([id])=>re.test(id));
 const boundsFor=(entry)=>entry?visibleBounds(c,entry[1]):null;
 const center=b=>b.getCenter(new c.THREE.Vector3()),size=b=>b.getSize(new c.THREE.Vector3());
 const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
 // Use the nearest wall as the back of a furniture zone, then aim from the room.
 function frame(entry,group,id,name,angle=0,detail=false){
  const b=boundsFor(entry);if(!b)return null;
  const t=center(b),sz=size(b),wall=[[t.x,1,0],[3.25-t.x,-1,0],[t.z,0,1],[4.68-t.z,0,-1]].sort((a,b)=>a[0]-b[0])[0];
  const r=angle*Math.PI/180,dx=wall[1]*Math.cos(r)-wall[2]*Math.sin(r),dz=wall[1]*Math.sin(r)+wall[2]*Math.cos(r);
  const height=detail?clamp(t.y,.55,2.05):clamp(t.y+.14,1.12,1.65);
  const distance=detail?clamp(Math.max(sz.x,sz.z,sz.y)*.85,.85,1.8):clamp(Math.max(sz.x,sz.z,sz.y)*1.15,1.4,2.65);
  const px=clamp(t.x+dx*distance,.30,2.99),pz=clamp(t.z+dz*distance,.30,4.12),actual=Math.hypot(px-t.x,pz-t.z);
  if(actual<.45)return null;
  const extent=Math.max(sz.x,sz.z,sz.y*1.25,.4);
  const lens=detail?clamp(actual*36/extent,24,55):clamp(actual*29/extent,18,40);
  return {id,group,name,pos:[px,height,pz],look:[t.x,height,t.z],lens};
 }
 function zone(entry,group,id,name){for(const [angle,suffix,label] of [[0,'front','прямо'],[-45,'left45','45° слева'],[45,'right45','45° справа']]){const v=frame(entry,group,id+'-'+suffix,name+' · '+label,angle);if(v)out.push(v)}}
 const desks=get(/^(table-01-v4|stologram-custom-v1|preppy-v9|oskar-v1|nessi-v2|loft-new-v4)$/).slice(0,3);
 desks.forEach((entry,i)=>zone(entry,'workzones','work'+(i+1),'Рабочая зона '+(i+1)));
 const lounge=get(/^(rain-116|spin-v6|club\d|spin\d|miami)/)[0];
 const library=get(/^library-v6$/)[0]||get(/^(chess-v3|tilden-v3|jay157-filled-v2|laohao-|hex-rack-|loft-new-v4|pipe-)/)[0];
 if(lounge)zone(lounge,'lounge','lounge','Зона отдыха');
 if(library)zone(library,'library','library','Библиотека');
 for(const [entry,id,name] of [[library,'shelves-detail','Книги и декор · крупно'],[get(/^(bonrow-|mushroom-|floor-lamp|floorLamp)/)[0],'lamp-detail','Освещение · крупно'],[lounge||desks[0],'furniture-detail','Мебель и материалы · крупно']]){
  const v=frame(entry,'details',id,name,25,true);if(v)out.push(v);
 }
 const rug=boundsFor(get(/^rug-/)[0]);if(rug){const t=center(rug);out.push({id:'rug-detail',group:'details',name:'Ковёр и паркет · крупно',pos:[clamp(t.x+.8,.3,2.99),2.0,clamp(t.z+1,.3,4.12)],look:[t.x,.10,t.z],lens:32,angled:true})}
 return out;
}
function selectedViews(c,opts){
 const all=cameras(c);
 if(Array.isArray(opts.viewGroups)){const chosen=new Set(opts.viewGroups);return all.filter(v=>chosen.has(v.group))}
 return all.filter(v=>!opts.view||opts.view==='all'||v.id===opts.view);
}
function download(b,name){const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),120000)}
export async function exportPackage(c,opts,onProgress,writer=null){const z=new ZipStore(writer);let data=null;try{const initial=storage(c);const initialIds=new Set([...c.items().map(x=>x.id),...c.expected().map(x=>x[0])]);await settled(c,onProgress);const finalIds=new Set([...c.items().map(x=>x.id),...c.expected().map(x=>x[0])]);for(const id of initialIds)if(!finalIds.has(id))throw Error('При загрузке исчез активный предмет: '+id);const sig=sceneSignature(c),config=storage(c);for(const [k,v] of Object.entries(initial)){if(!(k in config))continue;let a,b;try{a=JSON.parse(v);b=JSON.parse(config[k])}catch{continue}function enabledPaths(x,p='',out=[]){if(x&&typeof x==='object'){for(const [k,v] of Object.entries(x)){if((k==='enabled'||k==='on')&&v===true)out.push(p+'.'+k);else enabledPaths(v,p+'.'+k,out)}}return out}const now=new Set(enabledPaths(b));for(const p of enabledPaths(a))if(!now.has(p))throw Error('При загрузке отключён ранее активный объект: '+k+p)};const products=safeProducts(c.items()),views=selectedViews(c,opts);if(!views.length)throw Error('Ракурс отсутствует в текущей комплектации');c.freeze?.(true);data=snap(c);const {GLTFExporter}=await import('three/addons/exporters/GLTFExporter.js');const entries=[];let total=0;for(let i=0;i<data.parts.length;i++){const p=data.parts[i];onProgress('Экспорт '+(i+1)+'/'+data.parts.length+': '+p.name,i/data.parts.length);await sleep(10);const stage=new c.THREE.Scene();stage.add(p.root);stage.updateMatrixWorld(true);let timer;let buf;try{buf=await Promise.race([new GLTFExporter().parseAsync(stage,{binary:true,onlyVisible:true,maxTextureSize:Infinity}),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Тайм-аут GLB: '+p.name)),90000)})])}finally{clearTimeout(timer)}const b=new Uint8Array(buf);const qa=validateGLB(b,p.nodes);entries.push({...await z.add('parts/'+String(i+1).padStart(3,'0')+'.glb',b),name:p.name,objects:p.nodes,qa});total+=b.byteLength;stage.remove(p.root);p.root=null}
 if(sceneSignature(c)!==sig)throw Error('Конфигурация изменилась во время экспорта. Повтори экспорт.');onProgress('Сохранение метаданных и контрольных сумм',.98);
 const extra=[];extra.push(await z.add('configuration.json',json(config)));extra.push(await z.add('materials.json',json(data.materials)));extra.push(await z.add('cameras.json',json(views)));extra.push(await z.add('lighting.json',json({mode:opts.light,sourceMode:c.lightingMode?.()||'day',fixtures:c.fixtureSettings?.()||[],source:data.lights,environmentIntensity:c.scene.environmentIntensity})));const env=await fetch(new URL('forest_background.png',document.baseURI));if(!env.ok)throw Error('Не загружен фон окружения');extra.push(await z.add('forest_background.png',new Uint8Array(await env.arrayBuffer())));const importer=await fetch(new URL('./import_render.py',import.meta.url),{cache:'no-cache'});if(!importer.ok)throw Error('Не найден скрипт импорта');extra.push(await z.add('import_render.py',new Uint8Array(await importer.arrayBuffer())));
 const manifest={schema:'cabinet-cycles-v1',created:new Date().toISOString(),units:'m',coordinateSystem:'Three.js Y-up; Blender Z-up via (x,-z,y)',source:location.href.split('?')[0],options:opts,products,parts:entries,files:extra,objects:entries.reduce((a,p)=>a+p.objects.length,0),glbBytes:total,warnings:data.warnings,architecturePolicy:'Restore opaque walls and ceiling in export copy only; preserve live furniture visibility.'};
 await z.add('scene_manifest.json',json(manifest));await z.add('integrity.json',json({status:'GLB structural checks passed; Blender validation pending',parts:entries.map(({file,bytes,sha256,qa})=>({file,bytes,sha256,qa})),warnings:data.warnings}));const blob=await z.finish();return {blob,manifest};
 }catch(e){await z.abort();throw e}finally{c.freeze?.(false);for(const m of data?.owned||[])m.dispose()}}

/* Browser images are actual live WebGL renders, not Cycles photographs. */
async function browserImageFormat(blob,w,h,format){
 if(format!=='jpg')return blob;
 const image=await createImageBitmap(blob),canvas=document.createElement('canvas');
 try{canvas.width=w;canvas.height=h;const context=canvas.getContext('2d');if(!context)throw Error('JPEG недоступен');context.fillStyle='#fff';context.fillRect(0,0,w,h);context.drawImage(image,0,0);const result=await new Promise((resolve,reject)=>canvas.toBlob(b=>b&&b.type==='image/jpeg'?resolve(b):reject(Error('Не удалось создать JPG')),'image/jpeg',.95));const header=new Uint8Array(await result.slice(0,2).arrayBuffer());if(header[0]!==255||header[1]!==216)throw Error('Некорректный JPG');return result;}finally{image.close();canvas.width=canvas.height=0;}
}
async function pngFromCanvas(canvas,w,h){
 let timer;
 const blob=await new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(Error('Браузер не смог сохранить кадр PNG')),60000);
  try{canvas.toBlob(b=>{clearTimeout(timer);b?resolve(b):reject(Error('Не удалось создать PNG'))},'image/png')}catch(e){clearTimeout(timer);reject(e)}
 });
 const hbytes=new Uint8Array(await blob.slice(0,24).arrayBuffer()),dv=new DataView(hbytes.buffer);
 if(hbytes.length!==24||dv.getUint32(0)!==0x89504e47||dv.getUint32(4)!==0x0d0a1a0a||dv.getUint32(16)!==w||dv.getUint32(20)!==h)throw Error('PNG не соответствует выбранному разрешению');
 return blob;
}
export async function captureBrowser(c,opts,onProgress=()=>{}){
 if(!c.renderer)throw Error('WebGL недоступен');
 const dims={test:[960,720],hd:[1920,1440],'4k':[3840,2880],fullhd:[1920,1080],qhd:[2560,1440],uhd:[3840,2160]}[opts.browserQuality||opts.quality];
 if(!dims)throw Error('Неизвестное разрешение');
 const [w,h]=dims,T=c.THREE,r=c.renderer,gl=r.getContext();
 const limits=gl.getParameter(gl.MAX_VIEWPORT_DIMS),max=gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
 if(w>Math.min(limits[0],max)||h>Math.min(limits[1],max))throw Error('Видеокарта не поддерживает это разрешение; выбери меньше');
 await settled(c,onProgress);
 const views=selectedViews(c,opts);
 if(!views.length)throw Error('Ракурс не найден');
 const signature=sceneSignature(c),initialStorage=JSON.stringify(storage(c)),initialMode=c.lightingMode?.()||'day';
 const targetMode={day:'day',soft:'rainy',evening:'night'}[opts.light]||initialMode;
 const size=r.getSize(new T.Vector2()),ratio=r.getPixelRatio(),viewport=r.getViewport(new T.Vector4()),scissor=r.getScissor(new T.Vector4()),scissorTest=r.getScissorTest(),target=r.getRenderTarget(),shadowAuto=r.shadowMap.autoUpdate;
 const ceil=c.ceiling(),ceilVisible=ceil?.visible,wallObjects=[],wallMaterials=new Map(),frames=[];
 c.freeze?.(true);
 try{
  for(const o of c.walls()){
   wallObjects.push([o,o.visible,o.castShadow]);o.visible=true;o.castShadow=true;
   for(const m of Array.isArray(o.material)?o.material:[o.material]){
    if(!m||wallMaterials.has(m))continue;wallMaterials.set(m,{opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite});
    m.opacity=1;m.transparent=false;m.depthWrite=true;m.needsUpdate=true;
   }
  }
  if(targetMode!==initialMode)c.applyLighting?.(targetMode);
  r.setRenderTarget(null);r.setPixelRatio(1);r.setSize(w,h,false);r.setScissorTest(false);
  if(r.domElement.width!==w||r.domElement.height!==h||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw Error('WebGL не создал буфер выбранного разрешения');
  for(let i=0;i<views.length;i++){
   const v=views[i];onProgress('Рендер в браузере '+(i+1)+'/'+views.length+': '+v.name,i/views.length);
   await sleep(20);
   if(ceil)ceil.visible=!v.ortho;
   for(const [o] of wallObjects){o.visible=!v.cutaway;o.castShadow=!v.cutaway;}
   const aspect=w/h;
   const cam=v.ortho?new T.OrthographicCamera(-v.ortho/2,v.ortho/2,v.ortho/(2*aspect),-v.ortho/(2*aspect),.025,100):new T.PerspectiveCamera(T.MathUtils.radToDeg(2*Math.atan(36/(2*v.lens*aspect))),aspect,.025,100);
   cam.position.set(...v.pos);
   if(v.ortho&&!v.angled)cam.up.set(0,0,-1);
   cam.lookAt(...v.look);cam.updateMatrixWorld(true);
   r.shadowMap.needsUpdate=true;r.render(c.scene,cam);
   // Read immediately, before the next browser frame clears the drawing buffer.
   const blob=await pngFromCanvas(r.domElement,w,h);
   frames.push({id:v.id,name:v.name,width:w,height:h,blob});
  }
 }finally{
  if(targetMode!==initialMode)c.applyLighting?.(initialMode);
  for(const [o,visible,castShadow] of wallObjects){o.visible=visible;o.castShadow=castShadow}
  for(const [m,p] of wallMaterials){Object.assign(m,p);m.needsUpdate=true}
  if(ceil)ceil.visible=ceilVisible;
  r.setRenderTarget(null);r.setPixelRatio(ratio);r.setSize(size.x,size.y,false);r.setViewport(viewport);r.setScissor(scissor);r.setScissorTest(scissorTest);r.setRenderTarget(target);r.shadowMap.autoUpdate=shadowAuto;r.shadowMap.needsUpdate=true;
  c.freeze?.(false);c.redraw?.();
 }
 if(JSON.stringify(storage(c))!==initialStorage||sceneSignature(c)!==signature)throw Error('Состояние кабинета изменилось во время съёмки. Повтори рендер.');
 onProgress('Кадры PNG созданы: '+frames.length+'/'+views.length,1);
 return frames;
}

const BRIDGE='http://127.0.0.1:8766';
const TOKEN_KEY='cabinet-render-token-v1',JOB_KEY='cabinet-render-job-v1';
function acceptPairing(){const m=location.hash.match(/^#render-token=([A-Za-z0-9_-]{32,100})$/);if(m){sessionStorage.setItem(TOKEN_KEY,m[1]);history.replaceState(null,'',location.pathname+location.search);}}
async function local(path,method='GET',body){const token=sessionStorage.getItem(TOKEN_KEY);if(!token)throw Error('Сначала подключи локальный Blender');const r=await fetch(BRIDGE+path,{method,headers:{'X-Cabinet-Token':token,...(body?{'Content-Type':'application/octet-stream'}:{})},body,cache:'no-store'});if(!r.ok){let msg='Локальный сервер HTTP '+r.status;try{msg=(await r.json()).error||msg}catch{}throw Error(msg)}return path.includes('/images/')?r.blob():r.json()}
function localWriter(id){return {async write(b){for(let i=0;i<b.byteLength;i+=8*1024*1024)await local('/api/jobs/'+id+'/chunk','POST',b.subarray(i,i+8*1024*1024))},async close(){},async abort(){try{await local('/api/jobs/'+id+'/cancel','POST')}catch{}}}}
export function installCabinetExport(c){
 acceptPairing();const b=document.getElementById('cabinetCyclesExport');if(!b)return;
 const d=document.createElement('dialog');d.id='cabinetCyclesDialog';d.style.cssText='max-width:min(620px,94vw);width:100%;max-height:88vh;overflow:auto;border:1px solid #ffffff35;border-radius:16px;background:#1a2024;color:#f5f6f7;padding:22px;font:inherit;box-shadow:0 12px 64px #0009';
 d.innerHTML='<form method="dialog" style="display:grid;gap:12px"><strong style="font-size:20px">Сохранить рендер</strong><div data-views style="display:grid;gap:6px"><div style="display:flex;align-items:center;justify-content:space-between"><strong>Ракурсы</strong><button type="button" data-toggle-views style="font:inherit;font-size:12px">Снять все</button></div><div data-view-groups style="display:grid;gap:5px"></div><small data-view-count aria-live="polite"></small></div><label>Разрешение Cycles (Blender) <select name="quality"><option value="test">Тест · 960 × 720</option><option value="hd">HD · 1920 × 1440</option><option selected value="4k">4K · 3840 × 2880</option></select></label><label>Освещение <select name="light"><option selected value="current">Текущее освещение кабинета</option><option value="day">Дневной свет</option><option value="soft">Рассеянный дневной</option><option value="evening">Вечернее · существующие светильники</option></select></label><label>Разрешение изображения в браузере <select name="browserQuality"><option value="fullhd">Full HD · 1920 × 1080</option><option value="qhd">2K · 2560 × 1440</option><option value="uhd">4K · 3840 × 2160</option><option value="test">Тест · 960 × 720</option><option value="hd">HD (4:3) · 1920 × 1440</option><option selected value="4k">4K (4:3) · 3840 × 2880</option></select></label><label>Формат изображения в браузере <select name="browserFormat"><option value="png">PNG</option><option value="jpg">JPG</option></select></label><p style="font-size:12px;margin:0">Скачивание работает без Blender. Несколько кадров — один ZIP. Количество зависит от активной мебели. Браузерный рендер не является фотореалистичным Cycles. Blender сохраняет оригиналы PNG.</p><button class="cta" type="button" data-browser>Скачать рендер без Blender</button><p data-connection style="font-size:12px;margin:0">Проверка локального Blender</p><a href="http://127.0.0.1:8766/" target="_blank" rel="noopener" data-pair>Подключить Blender на этом компьютере ↗</a><progress max="1" value="0" style="width:100%"></progress><p role="status" style="font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap;margin:0"></p><button class="cta" type="button" data-render>Рендер Cycles в Blender</button><button class="cta" type="button" data-export>Скачать ZIP сцены</button><button type="button" data-cancel hidden>Остановить рендер</button><div data-gallery style="display:grid;gap:12px"></div><button class="cta" type="submit" data-close>Закрыть</button></form>';
 document.body.append(d);
 const browser=d.querySelector('[data-browser]');const f=d.querySelector('form'),status=d.querySelector('[role=status]'),prog=d.querySelector('progress'),go=d.querySelector('[data-export]'),render=d.querySelector('[data-render]'),close=d.querySelector('[data-close]'),conn=d.querySelector('[data-connection]'),pair=d.querySelector('[data-pair]'),cancel=d.querySelector('[data-cancel]'),gallery=d.querySelector('[data-gallery]');
 let busy=false,connected=false,timer=null,polling=false,galleryMode='cycles',job=sessionStorage.getItem(JOB_KEY),seen=new Set(),urls=[];
 function clearGallery(){for(const url of urls)URL.revokeObjectURL(url);urls=[];seen.clear();gallery.replaceChildren()}
 function addImage(im,blob,filename){const url=URL.createObjectURL(blob);urls.push(url);const card=document.createElement('div'),image=document.createElement('img'),label=document.createElement('p'),a=document.createElement('a');image.src=url;image.alt=im.name;image.loading='lazy';image.style.cssText='display:block;width:100%;border-radius:8px';label.textContent=im.name+' · '+im.width+' × '+im.height;a.href=url;a.download=filename;a.textContent='Скачать '+(filename.endsWith('.jpg')?'JPG':'PNG');card.append(image,label,a);gallery.append(card)}
 const groupHost=d.querySelector('[data-view-groups]'),countLabel=d.querySelector('[data-view-count]'),toggleViews=d.querySelector('[data-toggle-views]');
 function groupInputs(){return [...groupHost.querySelectorAll('input[name="viewGroup"]')]}
 function options(){return {...Object.fromEntries(new FormData(f)),viewGroups:groupInputs().filter(x=>x.checked).map(x=>x.value)}}
 function count(){return selectedViews(c,options()).length}
 function syncViews(){const all=cameras(c),n=count();countLabel.textContent='Выбрано ракурсов: '+n+' / '+all.length;toggleViews.textContent=groupInputs().filter(x=>!x.dataset.empty).every(x=>x.checked)?'Снять все':'Выбрать все';buttons()}
 function populateViews(){const views=cameras(c);groupHost.replaceChildren();for(const [id,title] of viewGroups){const n=views.filter(v=>v.group===id).length;const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span'),number=document.createElement('small');label.style.cssText='display:flex;align-items:center;gap:9px;padding:8px 10px;border:1px solid #ffffff24;border-radius:8px';input.type='checkbox';input.name='viewGroup';input.value=id;input.checked=true;if(!n){input.dataset.empty='1';input.checked=false;}name.textContent=title;name.style.flex='1';number.textContent=n?n+' кадров':'Нет зоны';label.append(input,name,number);groupHost.append(label);input.onchange=syncViews}syncViews()}
 toggleViews.onclick=()=>{const inputs=groupInputs().filter(x=>!x.dataset.empty),on=!inputs.every(x=>x.checked);inputs.forEach(x=>x.checked=on);syncViews()};
 function buttons(){const none=!count();browser.disabled=busy||none;go.disabled=busy||none;render.disabled=busy||!connected||none;close.disabled=busy;toggleViews.disabled=busy;for(const x of groupInputs())x.disabled=busy||!!x.dataset.empty;for(const x of [f.elements.quality,f.elements.light,f.elements.browserQuality,f.elements.browserFormat])x.disabled=busy;}
 async function connection(){try{await local('/api/health');connected=true;conn.textContent='Blender подключён · расчёт на этом компьютере';pair.hidden=true}catch(e){connected=false;conn.textContent='Blender не подключён. Для обычного скачивания он не нужен.';pair.hidden=false}buttons()}
 async function poll(){if(!job||polling||busy||galleryMode!=='cycles')return;polling=true;try{const q=await local('/api/jobs/'+job);if(busy||galleryMode!=='cycles')return;const active=['uploading','validating','rendering'].includes(q.state);cancel.hidden=!active;render.disabled=busy||!connected||active||!count();status.textContent=({uploading:'Передача сцены',validating:'Проверка ZIP',rendering:'Blender рассчитывает кадры',done:'Все кадры сохранены',error:'Рендер остановлен',cancelled:'Рендер остановлен'})[q.state]+' · '+q.images.length+'/'+(q.expected||'?')+(q.error?' · '+q.error:'');prog.value=q.expected?q.images.length/q.expected:0;
 for(const im of q.images){if(seen.has(im.name))continue;const blob=await local('/api/jobs/'+job+'/images/'+im.name);if(busy||galleryMode!=='cycles')return;const url=URL.createObjectURL(blob);urls.push(url);seen.add(im.name);const card=document.createElement('div'),image=document.createElement('img'),label=document.createElement('p'),a=document.createElement('a');image.src=url;image.alt=im.name;image.style.cssText='display:block;width:100%;border-radius:8px';label.textContent=im.name+' · '+im.width+' × '+im.height;a.href=url;a.download=im.name;a.textContent='Скачать оригинал PNG';card.append(image,label,a);gallery.append(card)}
 if(!active){clearInterval(timer);timer=null}
 }catch(e){if(busy||galleryMode!=='cycles')return;status.textContent='Не удалось получить статус: '+e.message;clearInterval(timer);timer=null;cancel.hidden=true;render.disabled=busy||!connected||!count();}finally{polling=false}}
 function watch(){clearInterval(timer);timer=setInterval(()=>{if(d.open&&!busy)void poll()},2500);void poll()}
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});d.addEventListener('close',()=>{clearInterval(timer);timer=null});
 // The product tour previews the actual render menu without contacting Blender or starting an export.
 b.addEventListener('cabinet-tour-preview',e=>{
  if(e.detail===false){if(d.dataset.cabinetTourPreview==='true'){d.inert=false;delete d.dataset.cabinetTourPreview;d.close();}return;}
  if(d.open||!window.cabinetBoot?.ready)return;
  populateViews();d.dataset.cabinetTourPreview='true';d.show();d.inert=true;
 });
 b.addEventListener('click',async()=>{populateViews();f.elements.quality.value='4k';f.elements.browserQuality.value='4k';f.elements.browserFormat.value='png';f.elements.light.value='current';status.textContent='';prog.value=0;d.showModal();await connection();if(connected&&job&&galleryMode==='cycles')watch()});
 browser.onclick=async()=>{
  if(busy)return;
  const opts=options(),stamp=new Date().toISOString().replace(/[:.]/g,'-');
  busy=true;galleryMode='browser';buttons();clearInterval(timer);timer=null;clearGallery();cancel.hidden=true;
  try{
   const frames=await captureBrowser(c,opts,(msg,p)=>{status.textContent=msg;prog.value=p});
   const ext=opts.browserFormat==='jpg'?'jpg':'png';
   for(const im of frames){im.blob=await browserImageFormat(im.blob,im.width,im.height,ext);addImage(im,im.blob,'cabinet-web-'+im.id+'.'+ext);}
   if(frames.length===1)download(frames[0].blob,'cabinet-web-'+frames[0].id+'-'+stamp+'.'+ext);
   else{
    status.textContent='Упаковка '+frames.length+' '+ext.toUpperCase()+'…';const z=new ZipStore();
    for(const im of frames)await z.add('cabinet-web-'+im.id+'.'+ext,new Uint8Array(await im.blob.arrayBuffer()));
    download(await z.finish(),'cabinet-web-'+stamp+'.zip');
   }
   status.textContent='Скачивание начато · '+frames.length+' '+ext.toUpperCase()+' · '+frames[0].width+' × '+frames[0].height+' · WebGL';prog.value=1;
  }catch(e){status.textContent='Не удалось создать изображение: '+e.message;console.error('Cabinet browser capture',e)}
  finally{busy=false;buttons()}
 };
 render.onclick=async()=>{if(busy||!connected)return;const opts=options();busy=true;galleryMode='cycles';buttons();let newJob=null;try{const start=await local('/api/jobs','POST');newJob=start.id;job=start.id;clearGallery();sessionStorage.setItem(JOB_KEY,job);const result=await exportPackage(c,opts,(s,p)=>{status.textContent=s;prog.value=p},localWriter(job));status.textContent='Сцена передана · '+result.manifest.objects+' объектов. Проверка Blender.';await local('/api/jobs/'+job+'/finish','POST');}catch(e){status.textContent='Не удалось запустить: '+e.message;if(newJob)try{await local('/api/jobs/'+newJob+'/cancel','POST')}catch{}}finally{busy=false;buttons();if(job)watch()}};
 cancel.onclick=async()=>{if(job){await local('/api/jobs/'+job+'/cancel','POST');void poll()}};
 go.onclick=async()=>{if(busy)return;const opts=options(),name='cabinet-cycles-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip';busy=true;buttons();try{let writer=null;if(window.showSaveFilePicker){try{const h=await showSaveFilePicker({suggestedName:name,types:[{description:'ZIP scene package',accept:{'application/zip':['.zip']}}]});writer=await h.createWritable()}catch(e){if(e.name==='AbortError')return}}const result=await exportPackage(c,opts,(s,p)=>{status.textContent=s;prog.value=p},writer);if(result.blob)download(result.blob,name);prog.value=1;status.textContent='ZIP создан: '+result.manifest.objects+' объектов. Проверка Blender ещё не выполнена.'}catch(e){status.textContent='Экспорт остановлен: '+e.message}finally{busy=false;buttons()}};
}
