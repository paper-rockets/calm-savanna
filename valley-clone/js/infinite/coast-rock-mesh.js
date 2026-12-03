// Shared Tripo geometry; each chunk draws batches of instances, with no photographic maps.
import * as THREE from 'three';
import { COAST_ROCK_SHAPES } from './coast-rock-data.js';
import { paintedCoastMaterial } from './coast-painted-material.js';
export { coastRockMaterial } from './loose-rock-material.js';
const GEOMETRIES=COAST_ROCK_SHAPES.map(({pos,nor,uv,idx,far})=>{
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 g.setIndex(new THREE.BufferAttribute(idx,1));g.computeBoundingSphere();
 const distant=g.clone();distant.setIndex(new THREE.BufferAttribute(far,1));return [g,distant];
});
export function coastRockMesh(records,gradient,res=64){
 if(!records?.length)return null;
 const group=new THREE.Group();group.name='coastal_tripo';group.userData.bands=records.filter(r=>r.band).length;
 group.userData.clusters=records.length-group.userData.bands;
 const material=paintedCoastMaterial(gradient),matrix=new THREE.Matrix4(),color=new THREE.Color();
 for(let kind=0;kind<GEOMETRIES.length;kind++){
  const list=records.filter(r=>r.shape===kind);if(!list.length)continue;
  const mesh=new THREE.InstancedMesh(GEOMETRIES[kind][res>=64?0:1],material,list.length);
  list.forEach((r,i)=>{const c=Math.cos(r.rot),s=Math.sin(r.rot);
   matrix.set(c*r.sx,0,s*r.sz,r.x,0,r.sy,0,r.y,-s*r.sx,0,c*r.sz,r.z,0,0,0,1);
   mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.setRGB(r.tint,r.tint,r.tint));
  });mesh.instanceMatrix.needsUpdate=true;mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);
 }
 return group;
}
