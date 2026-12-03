// Approved Collection 40. Reassembles the original gzip stream; trims only the 0.45 mm front edge.
const sizes=[1500000,1500000,1500000,1500000,1500000,1500000,1500000,1500000,1500000,1500000,1500000,1270791];
const originalSHA='bff79b3ff61f1e9adfaec54aa04bc554b581d266ff21877360b0a9ce33e8b525';
const expect=(v,msg)=>{if(!v)throw Error(msg)};
let pending;
export function correctBubbleBytes(raw){
 const view=new DataView(raw),n=view.getUint32(12,true),offset=28+n;
 expect(raw.byteLength===48126160&&view.getUint32(0,true)===0x46546c67&&view.getUint32(8,true)===raw.byteLength,'Неполная модель Bubble Mart');
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,n)));
 expect(doc.nodes.length===43&&doc.nodes.filter(q=>q.extras.kind==='toy').length===40,'Не совпадает состав витрины');
 let changed=0,modules=0;
 const glo=[Infinity,Infinity,Infinity],ghi=[-Infinity,-Infinity,-Infinity];
 for(const node of doc.nodes){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of doc.meshes[node.mesh].primitives){
   const ac=doc.accessors[p.attributes.POSITION],v=doc.bufferViews[ac.bufferView];
   expect(ac.componentType===5126&&ac.type==='VEC3'&&(!v.byteStride||v.byteStride===12),'Неподдерживаемый формат вершин');
   const pos=new Float32Array(raw,offset+(v.byteOffset||0)+(ac.byteOffset||0),ac.count*3);
   const patch=node.extras.kind==='cabinet'&&doc.materials[p.material].name==='edge';
   const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
   for(let j=0;j<pos.length;j+=3){
    if(patch&&pos[j+2]>.1200001){pos[j+2]=.12;changed++}
    for(let k=0;k<3;k++){const a=pos[j+k];expect(Number.isFinite(a),'Некорректная вершина');if(a<mn[k])mn[k]=a;if(a>mx[k])mx[k]=a;}
   }
   if(patch){ac.min=mn;ac.max=mx;}
   for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],mn[k]);hi[k]=Math.max(hi[k],mx[k]);}
  }
  if(node.extras.kind==='cabinet'){modules++;expect([.31,.32,.24].every((v,k)=>Math.abs(hi[k]-lo[k]-v)<1e-6),'Размер модуля не совпал');}
  for(let k=0;k<3;k++){glo[k]=Math.min(glo[k],lo[k]);ghi[k]=Math.max(ghi[k],hi[k]);}
 }
 expect(changed===54&&modules===3&&[.31,.96,.24].every((v,k)=>Math.abs(ghi[k]-glo[k]-v)<1e-6),'Габариты колонны не совпали');
 const jb=new TextEncoder().encode(JSON.stringify(doc)),pad=(4-jb.length%4)%4,jl=jb.length+pad,bin=new Uint8Array(raw,offset),out=new ArrayBuffer(28+jl+bin.length),dv=new DataView(out),u=new Uint8Array(out);
 dv.setUint32(0,0x46546c67,true);dv.setUint32(4,2,true);dv.setUint32(8,out.byteLength,true);dv.setUint32(12,jl,true);dv.setUint32(16,0x4e4f534a,true);
 u.set(jb,20);u.fill(32,20+jb.length,20+jl);dv.setUint32(20+jl,bin.length,true);dv.setUint32(24+jl,0x004e4942,true);u.set(bin,28+jl);
 return out;
}
async function load(){
 const parts=await Promise.all(sizes.map(async(size,i)=>{
  const res=await fetch(new URL('part'+String(i).padStart(2,'0')+'.bin',import.meta.url));
  expect(res.ok,'Не удалось получить блок '+i+' (HTTP '+res.status+')');
  const bytes=new Uint8Array(await res.arrayBuffer());expect(bytes.length===size,'Неполный блок '+i);return bytes;
 }));
 const packed=new Uint8Array(sizes.reduce((a,b)=>a+b,0));let cursor=0;
 for(const p of parts){packed.set(p,cursor);cursor+=p.length;}
 const raw=await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(globalThis.crypto?.subtle){const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');expect(h===originalSHA,'Контрольная сумма исходного GLB не совпала');}
 return correctBubbleBytes(raw);
}
export function loadBubbleBytes(){if(!pending)pending=load().catch(e=>{pending=null;throw e;});return pending;}
