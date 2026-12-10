import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

const items=[
{id:'preppy',title:'Письменный стол Preppy',brand:'iModern',photo:'../assets/preppy-v9/original.png',model:'../assets/preppy-v9/preppy-v9.glb',source:'https://www.inmyroom.ru/products/1329172-stol-pismennyj-preppy-korichnevogo-cveta',detail:'Орех · модель V9'},
{id:'eureka',title:'Рабочий стол EUREKA',brand:'EUREKA / ERK-L60L-RB',photo:'../table-v8/reference.jpg',model:'../table-01-v4.glb',source:'https://eurekaergonomic.ru/index.php?product_id=140&route=product/product',detail:'L-образный рабочий стол'},
{id:'neptun',title:'Журнальный столик Нептун',brand:'OGOGO',photo:'../neptun-original.webp',model:'../assets/dimension-audit-20261202/neptun.glb',source:'https://ogogo.ru/goods/sa_zsnepg/',detail:'Дерево · зелёные металлические опоры'},
{id:'ferris',title:'Рабочее кресло Ferris',brand:'TopChairs',photo:'../assets/catalog-previews/web/18ec71f105e875.webp',model:'../assets/ferris-v2/ferris.glb',source:'https://spb.zamm.ru/catalog/kresla_i_stulya/kresla_dlya_domashnego_ofisa/kreslo_topchairs_ferris/kreslo_topchairs_ferris_kreslo_rukovoditelya_topchairs_ferris_korichnevoe/',detail:'Тёплый коньячный оттенок · модель V2'},
{id:'elan',title:'Рабочее кресло Elan',brand:'РосКресла',photo:'../assets/elan-v5/original-beige.jpg',model:'./elan.glb',source:'https://roskresla.ru/product/dizajnerskoe-ofisnoe-kreslo-elan-bezhevaya-tkan-bezhevyj-naturalnyj-shpon/',detail:'Бежевое букле · светлый шпон'},
{id:'tilden',title:'Стеллаж Tilden',brand:'COSMO / CB-0398A',photo:'../assets/tilden-v3/original.webp',model:'./tilden.glb',source:'https://www.cosmorelax.ru/catalog/stellazhi/stellazh_cb_0398a_dveri_shpon_orekha_mdf_shpon_orekha_mdf_orekh_karkas_alyuminiy_chyernyy_/#421256',detail:'Стеллаж с закрытой секцией · модель V3'},
{id:'jay157',title:'Стеллаж ДЖЕЙ 157',brand:'SK DESIGN',photo:'../reviews/jay157-v1/original.webp',model:'../reviews/jay157-v1/jay157.glb',source:'https://skdesign.ru/product/jay-157-simple?productId=9da30513-96b4-11ef-a28d-00505699dabd',detail:'Дуб Корбридж · предметная модель'},
{id:'lebowski',title:'Ковёр Большой Лебовски-2',brand:'KOVERVDOM',photo:'../assets/rugs-2026-12-04/lebowski/original.jpg',model:'../assets/rugs-2026-12-04/lebowski/model.glb',source:'https://market.yandex.ru/card/kover-bolshoy-lebovski-2-160kh230-sm-loft-modern-vors-8-mm-242738-kovervdom/103244042299',detail:'160 × 230 см · реконструкция по фотографии',rug:true}
];
const capture=new URLSearchParams(location.search).has('capture'), loader=new GLTFLoader(), root=document.getElementById('portfolio'),dialog=document.getElementById('photo-dialog');
const states=new Map(), active=new Set();let focused=null;
for(const [i,p] of items.entries()){
 const article=document.createElement('article');article.className='piece';article.id=p.id;
 article.innerHTML=`<div class="piece-head"><span class="number">${String(i+1).padStart(2,'0')} / ${String(items.length).padStart(2,'0')}</span><h2>${p.title}</h2><span class="maker">${p.brand}</span></div><div class="pair"><div class="panel original"><span class="tag">Оригинал</span><button class="source-button" aria-label="Увеличить фотографию: ${p.title}"><img src="${p.photo}" alt="Оригинальная фотография: ${p.title}" loading="lazy"></button></div><div class="panel viewer"><div class="stage" data-id="${p.id}"><img class="poster" alt="Предметный рендер ${p.title}"><span class="model-status">Загрузить 3D-модель</span></div><span class="tag">3D-модель</span><div class="toolbar"><button class="orbit prev" aria-label="Повернуть влево">←</button><button class="rotate" aria-label="Вращать 3D-модель"><strong>360°</strong><span>Вращайте модель</span></button><button class="orbit next" aria-label="Повернуть вправо">→</button></div></div></div><div class="meta"><span>${p.detail}</span><a href="${p.source}" target="_blank" rel="noopener">Источник оригинала ↗</a></div>`;
 root.append(article);
 const stage=article.querySelector('.stage'), poster=stage.querySelector('.poster'),status=stage.querySelector('.model-status');
 if(!capture){poster.onload=()=>{if(!stage.dataset.ready)status.textContent=''};poster.src='./renders/'+p.id+'.png?v=20261210-clean';poster.onerror=()=>poster.removeAttribute('src');}
 const state={p,article,stage,poster,status,model:null,loading:null,angle:.38,auto:false,visible:false};states.set(p.id,state);
 article.querySelector('.source-button').onclick=()=>{dialog.querySelector('img').src=p.photo;dialog.querySelector('img').alt=p.title;dialog.showModal()};
 stage.onclick=()=>activate(state).catch(()=>{});
 article.querySelector('.prev').onclick=async()=>{await activate(state);if(state.controls){state.auto=false;orbit(state,-Math.PI/4);}};
 article.querySelector('.next').onclick=async()=>{await activate(state);if(state.controls){state.auto=false;orbit(state,Math.PI/4);}};
 article.querySelector('.rotate').onclick=async()=>{const was=!!state.renderer;await activate(state);if(state.controls){state.auto=was?!state.auto:true;state.controls.autoRotate=state.auto;state.controls.update();}};
}
dialog.querySelector('button').onclick=()=>dialog.close();
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
function orbit(s,step){const q=s.camera.position.clone().sub(s.controls.target);q.applyAxisAngle(new THREE.Vector3(0,1,0),step);s.camera.position.copy(s.controls.target).add(q);s.controls.autoRotate=false;s.controls.update();s.stage.dataset.angle=s.controls.getAzimuthalAngle().toFixed(4);s.renderer.render(s.scene,s.camera);}
function release(s){if(!s.renderer)return;s.resize?.disconnect();s.controls.dispose();s.renderer.dispose();s.renderer.forceContextLoss();s.renderer.domElement.remove();s.pmrem?.dispose();s.env?.dispose();s.renderer=null;s.controls=null;s.camera=null;s.scene=null;s.stage.removeAttribute('data-ready');active.delete(s);s.status.textContent=s.poster.getAttribute('src')?'':'Загрузить 3D-модель';}
async function activate(s){if(s.renderer){focused=s;return;}if(s.loading)return s.loading; s.loading=(async()=>{s.status.textContent=s.poster.getAttribute('src')?'':'Загрузка 3D-модели…';try{
 // Keep at most two WebGL contexts active on normal devices.
 if(!capture&&active.size>=2){const other=[...active].find(x=>x!==s&&!x.visible)||[...active].find(x=>x!==s);if(other)release(other);}
 if(!s.model)s.model=(await loader.loadAsync(s.p.model)).scene;
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:capture});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 const scene=new THREE.Scene();scene.background=new THREE.Color('#ffffff');
 const pmrem=new THREE.PMREMGenerator(renderer);const studio=new RoomEnvironment();const env=pmrem.fromScene(studio,.04);studio.dispose();scene.environment=env.texture;scene.environmentIntensity=1.15;
 const object=s.model.clone(true);object.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(object);if(bounds.isEmpty())throw Error('Пустая геометрия');
 const center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3()),max=Math.max(size.x,size.y,size.z);const pivot=new THREE.Group();object.position.sub(center);object.position.y+=size.y/2;pivot.add(object);pivot.scale.setScalar(2.4/max);scene.add(pivot);object.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
 const height=size.y*2.4/max;
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({opacity:.13,transparent:true,depthWrite:false}));floor.rotation.x=-Math.PI/2;floor.position.y=-.003;floor.receiveShadow=true;scene.add(floor);
 scene.add(new THREE.HemisphereLight('#ffffff','#e3dfd8',2.1));
 const key=new THREE.DirectionalLight('#ffffff',2.8);key.position.set(-3.5,6,4);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.camera.left=-3;key.shadow.camera.right=3;key.shadow.camera.top=3;key.shadow.camera.bottom=-3;key.shadow.normalBias=.012;key.shadow.bias=-.0002;scene.add(key);
 const fill=new THREE.DirectionalLight('#ffffff',1.45);fill.position.set(3,3,-4);scene.add(fill);
 const camera=new THREE.PerspectiveCamera(34,1,.05,70);
 const target=new THREE.Vector3(0,height*.52,0);
 const az=s.p.rug?.16:.36, elevation=s.p.rug?1.24:.18;
 const normalized=size.clone().multiplyScalar(2.4/max);
 const dir=new THREE.Vector3(Math.sin(az)*Math.cos(elevation),Math.sin(elevation),Math.cos(az)*Math.cos(elevation));
 const distance=Math.max(4.4,normalized.length()*.5/Math.sin(THREE.MathUtils.degToRad(17)))*1.10;
 camera.position.copy(target).addScaledVector(dir,distance);
 const controls=new OrbitControls(camera,renderer.domElement);controls.target.copy(target);controls.enableDamping=false;controls.enablePan=false;controls.minAzimuthAngle=-Infinity;controls.maxAzimuthAngle=Infinity;controls.enableZoom=true;controls.minDistance=2.4;controls.maxDistance=13;controls.minPolarAngle=.06;controls.maxPolarAngle=Math.PI*.495;controls.autoRotate=s.auto&&!capture;controls.autoRotateSpeed=2.0;controls.update();
 controls.addEventListener('start',()=>{s.auto=false;controls.autoRotate=false});controls.addEventListener('change',()=>{s.stage.dataset.angle=controls.getAzimuthalAngle().toFixed(4)});
 s.stage.append(renderer.domElement);
 const resize=()=>{const w=s.stage.clientWidth,h=s.stage.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);renderer.render(scene,camera)};resize();
 const observer=new ResizeObserver(resize);observer.observe(s.stage);
 Object.assign(s,{renderer,scene,camera,controls,pmrem,env,resize:observer});s.stage.dataset.ready='true';s.stage.dataset.angle=controls.getAzimuthalAngle().toFixed(4);active.add(s);focused=s;
 }catch(e){s.status.textContent='Не удалось открыть 3D. Нажмите 360° для повтора.';s.stage.dataset.error=e.message;console.error(s.p.id,e);throw e;}finally{s.loading=null;}})();return s.loading;}
let last=0;function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000||.016);last=now;for(const s of active){if(capture||s.visible){s.controls.autoRotate=s.auto&&!capture;s.controls.update(dt);s.renderer.render(s.scene,s.camera);}}}requestAnimationFrame(frame);
if(!capture){const io=new IntersectionObserver(entries=>{for(const entry of entries){const s=states.get(entry.target.dataset.id);s.visible=entry.isIntersecting;if(entry.isIntersecting&&!s.renderer&&!s.loading)activate(s).catch(()=>{});}}, {threshold:.40});for(const s of states.values())io.observe(s.stage);}
window.portfolioTest={ids:items.map(x=>x.id),frame:id=>{const s=states.get(id);s.renderer.render(s.scene,s.camera);return s.renderer.domElement.toDataURL('image/png');},activate:async id=>{const s=states.get(id);s.visible=true;await activate(s);return s.stage.dataset.ready},angle:id=>states.get(id).controls?.getAzimuthalAngle(),release:id=>release(states.get(id))};
