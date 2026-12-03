// Twelve-triangle block envelopes with the original clipped block's six
// orthographic relief projections. This keeps the highlight/weathering detail
// without tessellating every small piece of attached masonry.
import * as THREE from 'three';
import {P} from './builder.js';
import {architectureKit as K} from './building-proof.js';

const SIZE=96,PAD=2;
const faces=[
  {n:[1,0,0],u:[0,0,-1],v:[0,1,0]}, {n:[-1,0,0],u:[0,0,1],v:[0,1,0]},
  {n:[0,1,0],u:[1,0,0],v:[0,0,-1]}, {n:[0,-1,0],u:[1,0,0],v:[0,0,1]},
  {n:[0,0,1],u:[1,0,0],v:[0,1,0]}, {n:[0,0,-1],u:[-1,0,0],v:[0,1,0]}
].map(f=>({n:new THREE.Vector3(...f.n),u:new THREE.Vector3(...f.u),v:new THREE.Vector3(...f.v)}));
let texture;
export const sharedReliefTexture=()=>reliefTexture();
const dot=(arr,i,v)=>arr[i]*v.x+arr[i+1]*v.y+arr[i+2]*v.z;
function reliefTexture(){
  if(texture)return texture;
  const canvas=document.createElement('canvas');canvas.width=SIZE*3;canvas.height=SIZE*2;const ctx=canvas.getContext('2d');
  faces.forEach((f,k)=>{
    const rgba=new Uint8ClampedArray(SIZE*SIZE*4),depth=new Float32Array(SIZE*SIZE).fill(-Infinity);
    for(let i=0;i<rgba.length;i+=4){rgba[i]=rgba[i+1]=128;rgba[i+2]=rgba[i+3]=255;}
    for(let i=0;i<K.ROUND.p.length;i+=9){
      const p=[],n=[];for(let j=0;j<3;j++){const q=i+j*3;p.push([PAD+(dot(K.ROUND.p,q,f.u)+.5)*(SIZE-PAD*2-1),SIZE-1-PAD-(dot(K.ROUND.p,q,f.v)+.5)*(SIZE-PAD*2-1),dot(K.ROUND.p,q,f.n)]);n.push([dot(K.ROUND.n,q,f.u),dot(K.ROUND.n,q,f.v),dot(K.ROUND.n,q,f.n)]);}
      if(n[0][2]<=0)continue;const [a,b,c]=p,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-8)continue;
      for(let y=Math.max(PAD,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(SIZE-PAD-1,Math.ceil(Math.max(a[1],b[1],c[1])));y++)for(let x=Math.max(PAD,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(SIZE-PAD-1,Math.ceil(Math.max(a[0],b[0],c[0])));x++){
        const wa=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den,wb=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,wc=1-wa-wb;if(Math.min(wa,wb,wc)<-.001)continue;const d=a[2]*wa+b[2]*wb+c[2]*wc,q=y*SIZE+x;if(d<depth[q])continue;depth[q]=d;
        for(let j=0;j<3;j++)rgba[q*4+j]=(n[0][j]*wa+n[1][j]*wb+n[2][j]*wc)*127.5+127.5;
      }
    }
    ctx.putImageData(new ImageData(rgba,SIZE,SIZE),k%3*SIZE,Math.floor(k/3)*SIZE);
  });
  texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.NoColorSpace;texture.anisotropy=8;texture.name='six-face-original-block-relief';return texture;
}
const uv=[];
for(let i=0;i<P.box.p.length;i+=3){
  const f=faces.find(f=>dot(P.box.n,i,f.n)>.9),k=faces.indexOf(f),u=dot(P.box.p,i,f.u)+.5,v=dot(P.box.p,i,f.v)+.5;
  uv.push((k%3*SIZE+PAD+u*(SIZE-PAD*2-1))/(SIZE*3),1-(Math.floor(k/3)*SIZE+SIZE-1-PAD-v*(SIZE-PAD*2-1))/(SIZE*2));
}
export const RELIEF_BLOCK={p:P.box.p,n:P.box.n,uv:new Float32Array(uv)};
export function roundedMaterials(materials){
  const made={};
  for(const bucket of ['stone','plaster','render','ground','solid','metal']){
    const material=materials[bucket].clone();material.onBeforeCompile=materials[bucket].onBeforeCompile;material.customProgramCacheKey=materials[bucket].customProgramCacheKey;
    material.normalMap=reliefTexture();material.normalScale=new THREE.Vector2(.8,.8);material.needsUpdate=true;made[bucket]=material;
  }
  return {materials:made,dispose(){for(const m of Object.values(made))m.dispose();}};
}
