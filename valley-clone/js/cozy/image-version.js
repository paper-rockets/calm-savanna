// A separate texture-bearing distance level. Existing replay levels remain untouched.
import * as THREE from 'three';
import {buildImageProxy} from './image-proxy-shapes.js';
import {simplifyImageShell} from './image-shell-simplify.js';
import {bakeShell,IMAGE_TILE as TILE} from './image-bake.js';
const caches=new WeakMap();
function familyCache(materials,family){
 let families=caches.get(materials);if(!families)caches.set(materials,families=new Map());if(families.has(family))return families.get(family);
 for(const [key,c]of families)if([...c.entries.values()].every(e=>e.refs===0)){for(const e of c.entries.values())e.geometry.dispose();c.material.dispose();c.texture.dispose();families.delete(key);}
 const columns=family==='classic'?7:5,canvas=document.createElement('canvas');canvas.width=canvas.height=columns*TILE;
 const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
 const material=new THREE.MeshBasicMaterial({name:`image-${family}`,map:texture,side:THREE.DoubleSide,toneMapped:false});material.forceSinglePass=true;
 const cache={family,columns,canvas,ctx:canvas.getContext('2d'),texture,material,entries:new Map(),capacity:columns*columns,tick:0};families.set(family,cache);return cache;
}
function appearance(high,materials){
 const p=materials.stone?.userData.paletteUniforms,t=materials.stone?.userData.storyUniforms?.storyToon?.value||0;
 return JSON.stringify([high.kind,high.seed,high.spec,p?.storyPalette.value.map(v=>v.toArray()),p?.storyPaletteEnabled.value,t]);
}
export async function buildImageVersion(high,materials,renderer){
 const started=performance.now(),proxy=buildImageProxy(high,materials),family=proxy.stats.family,cache=familyCache(materials,family),key=appearance(high,materials);let entry=cache.entries.get(key);
 try{
  if(!entry){let slot=cache.entries.size;if(slot>=cache.capacity){const old=[...cache.entries.values()].filter(e=>!e.refs).sort((a,b)=>a.used-b.used)[0];if(!old)throw Error(`Image ${family} atlas is full of live variants`);slot=old.slot;cache.entries.delete(old.key);old.geometry.dispose();}
   const geometry=await simplifyImageShell(proxy.group.children[0].geometry,600);bakeShell(high,geometry,renderer,cache,slot);entry={key,slot,geometry,refs:0,used:0};cache.entries.set(key,entry);
  }
  entry.refs++;entry.used=++cache.tick;const geometry=entry.geometry.clone(),mesh=new THREE.Mesh(geometry,cache.material),group=new THREE.Group();mesh.name=`image-${family}`;mesh.castShadow=true;mesh.receiveShadow=false;group.add(mesh);
  const triangles=geometry.index.count/3,geometryKB=(Object.values(geometry.attributes).reduce((s,a)=>s+a.array.byteLength,0)+geometry.index.array.byteLength)/1024,textureMB=cache.canvas.width*cache.canvas.height*4*4/3/1048576;
  const {faceBuckets,...shellStats}=geometry.userData;const stats={...shellStats,family,triangles,drawCalls:1,geometryKB,textureMB,textureBaseMB:textureMB*.75,textureSize:[cache.canvas.width,cache.canvas.height],buildingPixels:TILE,atlasSlot:entry.slot,elapsedMs:performance.now()-started,bakedLighting:true};let disposed=false;
  return {kind:high.kind,seed:high.seed,spec:high.spec,group,bounds:new THREE.Box3().setFromObject(group),height:high.height,triangles,stats,dispose(){if(disposed)return;disposed=true;geometry.dispose();entry.refs--;}};
 }finally{proxy.dispose();}
}
export function mergeImages(buildings,transforms=[]){
 if(!buildings.length)throw Error('No image buildings');const material=buildings[0].group.children[0].material;
 if(buildings.some(b=>b.group.children[0].material!==material))throw Error('Image row must share a family atlas');const p=[],n=[],uv=[],indices=[];let offset=0;
 buildings.forEach((b,i)=>{const g=b.group.children[0].geometry,m=transforms[i]||new THREE.Matrix4(),normal=new THREE.Matrix3().getNormalMatrix(m);
  for(let j=0;j<g.attributes.position.count;j++){p.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.position,j).applyMatrix4(m).toArray());n.push(...new THREE.Vector3().fromBufferAttribute(g.attributes.normal,j).applyMatrix3(normal).normalize().toArray());uv.push(g.attributes.uv.getX(j),g.attributes.uv.getY(j));}for(const index of g.index.array)indices.push(index+offset);offset+=g.attributes.position.count;
 });const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeBoundingBox();g.computeBoundingSphere();return new THREE.Mesh(g,material);
}
