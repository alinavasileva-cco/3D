// Approved Club V3 data: exact mesh, normals, triangles and two original fabric tiles.
// Adaptation to the cabinet's Three.js lighting (not a Cycles render).
export async function makeClubTemplate(THREE) {
 const read=async n=>{const r=await fetch(new URL(n,import.meta.url));if(!r.ok)throw Error('Club V3: HTTP '+r.status);return r.json();};
 const [geo,tex]=await Promise.all([read('geometry.json'),read('fabric.json')]);
 const decode=(s,T)=>new T(Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer);
 const textures=tex.map(s=>{
  const d=decode(s,Uint8Array);if(d.length!==512*512)throw Error('Club V3: неполная карта ткани');
  const t=new THREE.DataTexture(d,512,512,THREE.RedFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
 });
 const g=new THREE.Group();g.name='Kave Home Club V3';
 for(const [i,m] of geo.entries()){
  const p=decode(m.p,Float32Array),n=decode(m.n,Float32Array),f=decode(m.i,Uint16Array);
  if(p.length!==n.length||p.length%3||f.length%3)throw Error('Club V3: неверная сетка');
  for(let k=0;k<p.length;k+=3){const y=p[k+1];p[k+1]=p[k+2];p[k+2]=-y;const ny=n[k+1];n[k+1]=n[k+2];n[k+2]=-ny;}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(p,3));geometry.setAttribute('normal',new THREE.BufferAttribute(n,3));geometry.setIndex(new THREE.BufferAttribute(f,1));geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({roughness:.88,metalness:0}));mesh.name=i===0?'Club V3 | корпус':'Club V3 | подголовник';mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
 }
 const b=new THREE.Box3().setFromObject(g),sz=b.getSize(new THREE.Vector3());
 if([sz.x,sz.y,sz.z].some((v,i)=>!Number.isFinite(v)||Math.abs(v-[.79,.84,1.05][i])>.0001)||Math.abs(b.min.y)>.0001)throw Error('Club V3: размер сетки не соответствует 790 × 840 × 1050 мм');
 const colors=[0xb5573e,0xe4d8c3,0xcac2b6];
 function apply(group,color){
  const i=Number(color);if(![0,1,2].includes(i))throw Error('Club V3: неизвестная обивка');
  group.traverse(o=>{if(!o.isMesh)return;
   const mat=o.material;mat.color.setHex(colors[i]);mat.roughness=i===2?.86:.91;mat.metalness=0;mat.side=THREE.DoubleSide;
   const tile=textures[i===2?1:0];
   mat.onBeforeCompile=shader=>{
    shader.uniforms.clubTile={value:tile};
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vClubP; varying vec3 vClubN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvClubP=vec3(position.x,-position.z,position.y); vClubN=vec3(normal.x,-normal.z,normal.y);');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D clubTile; varying vec3 vClubP; varying vec3 vClubN;').replace('#include <map_fragment>',`#include <map_fragment>
    vec3 cw=pow(abs(normalize(vClubN)),vec3(5.0));cw/=max(dot(cw,vec3(1.0)),0.00001);
    float h=texture2D(clubTile,vClubP.yz/.095).r*cw.x+texture2D(clubTile,vClubP.xz/.095).r*cw.y+texture2D(clubTile,vClubP.xy/.095).r*cw.z;
    diffuseColor.rgb*=pow(.67+.55*h,2.2);`);
   };
   mat.customProgramCacheKey=()=> 'club-v3-triplanar-v1';mat.needsUpdate=true;
  });
 }
 return {g,w:sz.x/2,d:sz.z/2,apply};
}
