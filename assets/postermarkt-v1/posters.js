
export function installPosters(THREE,env){
 const specs=[{"id":"poster-beige-abstract","title":"Абстракция бежевая","url":"https://postermarkt.com/catalog/postery/poster-abstraktsiya-bezhevaya/","file":"assets/postermarkt-v1/beige-abstract.glb","photo":"assets/postermarkt-v1/beige-abstract.jpg"},{"id":"poster-abstract-flowers-4","title":"Абстракция. Цветы №4","url":"https://postermarkt.com/catalog/postery/poster-abstraktsiya-tsvety-4/","file":"assets/postermarkt-v1/abstract-flowers-4.glb","photo":"assets/postermarkt-v1/abstract-flowers-4.jpg"},{"id":"poster-yellow-flowers","title":"Жёлтые цветы","url":"https://postermarkt.com/catalog/postery/vse-postery/poster-zheltye-tsvety/","file":"assets/postermarkt-v1/yellow-flowers.glb","photo":"assets/postermarkt-v1/yellow-flowers.jpg"},{"id":"poster-dunes","title":"Дюны","url":"https://postermarkt.com/catalog/postery/poster-dyuny/","file":"assets/postermarkt-v1/dunes.glb","photo":"assets/postermarkt-v1/dunes.jpg"},{"id":"poster-plavnye-linii","title":"Плавные линии","url":"https://postermarkt.com/catalog/postery/poster-plavnye-linii/","file":"assets/postermarkt-v1/plavnye-linii.glb","photo":"assets/postermarkt-v1/plavnye-linii.jpg","brand":"Postermarkt","defaultWall":"WALL_S_OPPOSITE_WINDOW","defaultU":1,"defaultY":1.55},{"id":"poster-puteshestvie-v-italiyu","title":"Путешествие в Италию","url":"https://prosto-poster.ru/product/poster-puteshestvie-v-italiyu/","file":"assets/postermarkt-v1/puteshestvie-v-italiyu.glb","photo":"assets/postermarkt-v1/puteshestvie-v-italiyu.webp","brand":"ПростоПостер","defaultWall":"WALL_S_OPPOSITE_WINDOW","defaultU":1.8,"defaultY":1.55},{"id":"poster-zelenaya-vetka","title":"Зелёная ветка","url":"https://postermarkt.com/catalog/postery/vesennie-postery/poster-zelenaya-vetka/","file":"assets/postermarkt-v1/zelenaya-vetka.glb","photo":"assets/postermarkt-v1/zelenaya-vetka.jpg","brand":"Postermarkt","defaultWall":"WALL_S_OPPOSITE_WINDOW","defaultU":2.65,"defaultY":1.55},{"id":"poster-velosipedist-v-zelyenykh-kholmakh","title":"Велосипедист в зелёных холмах","url":"https://postermarkt.com/catalog/postery/vesennie-postery/poster-velosipedist-v-zelyenykh-kholmakh/","file":"assets/postermarkt-v1/velosipedist-v-zelyenykh-kholmakh.glb","photo":"assets/postermarkt-v1/velosipedist-v-zelyenykh-kholmakh.jpg","brand":"Postermarkt","defaultWall":"WALL_W_BEFORE_DOOR","defaultU":0.48,"defaultY":1.55},{"id":"poster-osvoenie-marsa-1","title":"Освоение Марса №1","url":"https://postermarkt.com/catalog/postery/poster-osvoenie-marsa-1/","file":"assets/postermarkt-v1/osvoenie-marsa-1.glb","photo":"assets/postermarkt-v1/osvoenie-marsa-1.jpg","brand":"Postermarkt","defaultWall":"WALL_W_BEFORE_DOOR","defaultU":1.25,"defaultY":1.55},{"id":"poster-dyuny-i-gory","title":"Дюны и горы","url":"https://postermarkt.com/catalog/postery/priroda/poster-dyuny-i-gory/","file":"assets/postermarkt-v1/dyuny-i-gory.glb","photo":"assets/postermarkt-v1/dyuny-i-gory.jpg","brand":"Postermarkt","defaultWall":"WALL_W_LONG_AFTER_STEP","defaultU":3.35,"defaultY":1.55},{"id":"poster-romashki-v-terrakotovoy-vaze","title":"Ромашки в терракотовой вазе","url":"https://postermarkt.com/catalog/postery/vesennie-postery/poster-romashki-v-terrakotovoy-vaze/","file":"assets/postermarkt-v1/romashki-v-terrakotovoy-vaze.glb","photo":"assets/postermarkt-v1/romashki-v-terrakotovoy-vaze.jpg","brand":"Postermarkt","defaultWall":"WALL_W_LONG_AFTER_STEP","defaultU":4.15,"defaultY":1.55},{"id":"poster-gory","title":"Горы","url":"https://postermarkt.com/catalog/postery/priroda/poster-gory/","file":"assets/postermarkt-v1/gory.glb","photo":"assets/postermarkt-v1/gory.jpg","brand":"Postermarkt","defaultWall":"WALL_N_WINDOW_RIGHT","defaultU":2.92,"defaultY":1.55}];
 const stateKey='cabinet1_postermarkt_wall_v1', W=.50,H=.70,gap=.0015,clamp=THREE.MathUtils.clamp;
 let saved={};try{saved=JSON.parse((env.storage || localStorage).getItem(stateKey)||'{}')||{}}catch{}
 const slots=specs.map((d,i)=>({...d,index:i,enabled:saved[d.id]?.enabled===true,wall:typeof saved[d.id]?.wall==='string'?saved[d.id].wall:(d.defaultWall||'WALL_E_OPPOSITE_ENTRANCE'),u:Number.isFinite(saved[d.id]?.u)?saved[d.id].u:(d.defaultU??(.8+i*.9)),y:Number.isFinite(saved[d.id]?.y)?saved[d.id].y:(d.defaultY??1.55),group:null,pending:null,error:''}));
 const wallRules={
 WALL_E_OPPOSITE_ENTRANCE:['Восточная стена','x',-1],
 WALL_N_WINDOW_LEFT:['Слева от окна','z',1],
 WALL_N_WINDOW_RIGHT:['Справа от окна','z',1],
 WALL_N_WINDOW_LOW:['Под окном','z',1],
 WALL_N_WINDOW_TOP:['Над окном','z',1],
 WALL_S_OPPOSITE_WINDOW:['Стена напротив окна','z',-1],
 WALL_W_AFTER_DOOR:['Простенок за дверью','x',1],
 WALL_W_BEFORE_DOOR:['Западная стена до двери','x',1],
 WALL_W_LONG_AFTER_STEP:['Западная стена за выступом','x',1],
 WALL_W_STEP_RETURN:['Торец выступа','z',-1]
 };
 let walls=[],drag=null,ready=false;
 const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
 const $=(s,k)=>document.getElementById(s.id+'-'+k);
 function save(){try{(env.storage || localStorage).setItem(stateKey,JSON.stringify(Object.fromEntries(slots.map(s=>[s.id,{enabled:s.enabled,wall:s.wall,u:s.u,y:s.y}]))))}catch{}}
 function item(s){return {id:s.id,qty:1,category:'Постер',title:(s.brand||'Postermarkt')+' · '+s.title,sku:'50 × 70 см · без рамы',amount:null,photo:s.photo,url:s.url}}
 function wallBy(id){return walls.find(w=>w.id===id)}
 function setMessage(s,msg){$(s,'status').textContent=msg}
 function sync(s){
  const w=wallBy(s.wall),visible=!!(s.enabled&&s.group?.visible);
  $(s,'visible').checked=s.enabled;$(s,'wall').value=w?.id||'';
  $(s,'card').dataset.mounted=String(visible);
  $(s,'wall').disabled=!ready||!s.enabled;$(s,'u').disabled=!w||!s.enabled;$(s,'y').disabled=!w||!s.enabled;
  if(w){
   $(s,'u').min=w.lo+W/2;$(s,'u').max=w.hi-W/2;$(s,'u').value=s.u;
   $(s,'y').min=w.bottom+H/2;$(s,'y').max=w.top-H/2;$(s,'y').value=s.y;
  }
  $(s,'height').textContent=Math.round(s.y*100)+' см';
  if(s.error)setMessage(s,s.error);
  else if(!s.enabled)setMessage(s,'Снят со стены.');
  else if(!ready)setMessage(s,'Ожидание загрузки стен…');
  else if(visible)setMessage(s,'На стене · '+w.label);
  else setMessage(s,'Загрузка модели…');
 }
 // Rectangular interior-facing mounting plane from the actual wall mesh bounding box.
 function buildWalls(){
  const result=[];
  for(const obj of env.walls()){
   const id=obj.name.replace(/^K06_SHELL__/,'');const r=wallRules[id];if(!r)continue;
   obj.updateWorldMatrix(true,false);const box=new THREE.Box3().setFromObject(obj);
   if(box.isEmpty())continue;const [label,axis,sign]=r,along=axis==='x'?'z':'x';
   const lo=box.min[along]+.002,hi=box.max[along]-.002,bottom=box.min.y+.002,top=box.max.y-.002;
   if(hi-lo<W||top-bottom<H)continue;
   const face=sign>0?box.max[axis]:box.min[axis];
   const normal=new THREE.Vector3(axis==='x'?sign:0,0,axis==='z'?sign:0);
   const p=new THREE.Vector3();p[axis]=face;
   result.push({id,label,axis,along,sign,face,lo,hi,bottom,top,normal,plane:new THREE.Plane().setFromNormalAndCoplanarPoint(normal,p)});
  }
  return result;
 }
 function place(s,w,u,y,store=true){
  if(!w||!Number.isFinite(u)||!Number.isFinite(y))return false;
  s.wall=w.id;s.u=clamp(u,w.lo+W/2,w.hi-W/2);s.y=clamp(y,w.bottom+H/2,w.top-H/2);
  if(s.group){
   s.group.position.set(0,s.y,0);
   s.group.position[w.axis]=w.face+w.sign*gap;s.group.position[w.along]=s.u;
   s.group.rotation.set(0,Math.atan2(w.normal.x,w.normal.z),0);
   s.group.visible=s.enabled;s.group.updateMatrixWorld(true);
  }
  sync(s);if(store)save();return true;
 }
 function hide(s){if(s.group)s.group.visible=false;sync(s)}
 async function load(s){
  if(!s.enabled||!ready||!walls.length)return;
  if(s.group){const w=wallBy(s.wall)||walls[0];place(s,w,s.u,s.y);env.refresh();return}
  if(s.pending)return s.pending;
  s.error='';sync(s);
  s.pending=(async()=>{try{
   const response=await fetch(s.file);if(!response.ok)throw Error('HTTP '+response.status);
   const gltf=await env.loader.parseAsync(await response.arrayBuffer(),'');
   const model=gltf.scene;model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model),sz=box.getSize(new THREE.Vector3());
   if(Math.abs(sz.x-W)>1e-4||Math.abs(sz.y-H)>1e-4||Math.abs(sz.z-.002)>1e-4||Math.abs(box.min.z)>1e-4)throw Error('Неверные габариты постера');
   let maps=0;model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(const m of Array.isArray(o.material)?o.material:[o.material]){if(m?.map){maps++;m.map.anisotropy=8;}}}});
   if(!maps)throw Error('Текстура отсутствует');
   const group=new THREE.Group();group.name=s.title;group.userData={productId:s.id,placement:'wall_only'};group.add(model);group.visible=false;env.scene.add(group);s.group=group;
   if(s.enabled){const w=wallBy(s.wall)||walls[0];place(s,w,s.u,s.y)}else hide(s);
  }catch(e){s.error='Ошибка загрузки: '+e.message;hide(s);console.error(s.id,e)}
  finally{s.pending=null;env.refresh()}})();
  return s.pending;
 }
 function setEnabled(id,v){
  const s=slots.find(q=>q.id===id);if(!s)return;
  s.enabled=!!v;s.error='';if(!s.enabled)hide(s);else{sync(s);void load(s)}
  save();env.refresh();
 }
 function roomReady(){
  walls=buildWalls();ready=true;
  for(const s of slots){
   const select=$(s,'wall');select.replaceChildren();
   for(const w of walls){const o=document.createElement('option');o.value=w.id;o.textContent=w.label;select.append(o)}
   if(!walls.length){s.error='Нет стены подходящего размера';hide(s);continue}
   place(s,wallBy(s.wall)||walls[0],s.u,s.y,false);
   if(s.enabled)void load(s);
  }
 }
 for(const s of slots){
  $(s,'visible').addEventListener('change',e=>setEnabled(s.id,e.target.checked));
  $(s,'wall').addEventListener('change',e=>{const w=wallBy(e.target.value);if(w)place(s,w,(w.lo+w.hi)/2,s.y)});
  $(s,'u').addEventListener('input',e=>place(s,wallBy(s.wall),Number(e.target.value),s.y));
  $(s,'y').addEventListener('input',e=>place(s,wallBy(s.wall),s.u,Number(e.target.value)));
  $(s,'reset').addEventListener('click',()=>{const w=wallBy(s.defaultWall||'WALL_E_OPPOSITE_ENTRANCE')||walls[0];if(w)place(s,w,s.defaultU??(.8+s.index*.9),s.defaultY??1.55)});
  sync(s);
 }
 function pointer(e){const b=env.canvas.getBoundingClientRect();mouse.set(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height);ray.setFromCamera(mouse,env.camera)}
 document.addEventListener('pointerdown',e=>{
  if(e.target!==env.canvas||e.button!==0||!ready)return;pointer(e);let best=null;
  for(const s of slots)if(s.enabled&&s.group?.visible){
   const hit=ray.intersectObject(s.group,true)[0];if(hit&&(!best||hit.distance<best.hit.distance))best={s,hit};
  }
  if(!best)return;const {s,hit}=best;const nearer=env.hit(e.clientX,e.clientY);
  if(nearer&&nearer.id!==s.id&&nearer.distance<hit.distance-.001)return;
  const w=wallBy(s.wall);if(!w)return;
  e.preventDefault();e.stopImmediatePropagation();env.stopAnimation();env.controls.enabled=false;env.canvas.style.cursor='grabbing';
  drag={id:e.pointerId,s,wall:w.id,du:s.u-hit.point[w.along],dy:s.y-hit.point.y,x:e.clientX,y:e.clientY,moved:false};
  try{env.canvas.setPointerCapture(e.pointerId)}catch{}
 },true);
 document.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  e.preventDefault();e.stopImmediatePropagation();if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;if(!drag.moved)return;
  pointer(e);const candidates=[];
  for(const w of walls){
   if(ray.ray.direction.dot(w.normal)>=-.0001)continue;
   const p=ray.ray.intersectPlane(w.plane,new THREE.Vector3());if(!p)continue;
   const v=p[w.along];if(v<w.lo||v>w.hi||p.y<w.bottom||p.y>w.top)continue;
   candidates.push({w,p,d:p.distanceTo(ray.ray.origin)});
  }
  candidates.sort((a,b)=>a.d-b.d);if(!candidates.length)return;
  const {w,p}=candidates[0];place(drag.s,w,p[w.along]+(w.id===drag.wall?drag.du:0),p.y+drag.dy,false);
 },true);
 function end(e){
  if(!drag||drag.id!==e.pointerId)return;e.stopImmediatePropagation();const d=drag;drag=null;env.controls.enabled=true;env.canvas.style.cursor='';try{env.canvas.releasePointerCapture(e.pointerId)}catch{}save();
  if(!d.moved&&e.type==='pointerup')env.show({id:d.s.id,item:item(d.s),distance:0},e.clientX,e.clientY);
 }
 document.addEventListener('pointerup',end,true);document.addEventListener('pointercancel',end,true);
 return {roomReady,setEnabled,items:()=>slots.filter(s=>s.enabled).map(item),groups:()=>slots.map(s=>[s.id,s.group]),dragging:()=>!!drag,clear:()=>{for(const s of slots)setEnabled(s.id,false)}};
}
