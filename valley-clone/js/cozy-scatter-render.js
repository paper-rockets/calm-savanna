// Model slots are optional. Default markers stay merged into the existing props;
// supplied model meshes are instanced by model and preserve original materials.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { P } from './builder.js';
const models=new Map(),manifestURL=new URL('../assets/cozy-scatter.json',import.meta.url);
try{
  const manifest=await (await fetch(manifestURL)).json(),loader=new GLTFLoader();
  for(const [key,slot] of Object.entries(manifest.models||{}))if(slot.url){
    try{const gltf=await loader.loadAsync(new URL(slot.url,manifestURL).href),scene=gltf.scene;scene.updateMatrixWorld(true);
      const box=new THREE.Box3().setFromObject(scene),scale=slot.height/(box.max.y-box.min.y||1),centre=box.getCenter(new THREE.Vector3()),parts=[];
      const root=new THREE.Matrix4().makeScale(scale,scale,scale);root.setPosition(-centre.x*scale,-box.min.y*scale,-centre.z*scale);
      scene.traverse(o=>{if(o.isMesh){const geo=o.geometry.clone();geo.applyMatrix4(root.clone().multiply(o.matrixWorld));for(const m of Array.isArray(o.material)?o.material:[o.material])m.userData.shared=true;parts.push({geometry:geo,material:o.material});}});models.set(key,parts);
    }catch(e){console.warn('Cozy scatter slot remains a marker:',key,e.message);}
  }
}catch(e){console.warn('Cozy scatter manifest unavailable; drawing markers.',e.message);}
const C={pot:'#b57851',basket:'#a4875d',chicken:'#e8d1a2',goat:'#b7a384',sheep:'#e6dec9',gull:'#e5e5dc'};
export function buildScatterMarkers(B,L,terrain){
  for(const p of L.scatter||[]){if(models.has(p.assetKey))continue;
    const y=terrain.sample(p.x,p.z)+(p.perch||0);B.push(p.x,y,p.z,p.rot);const c=C[p.kind];
    if(p.kind==='pot'){B.taper(0,0,0,.19,.25,.42,c,8);B.cyl(0,.42,0,.27,.05,'#cf9875',8);B.cyl(0,.471,0,.18,.006,'#634c36',8);}
    else if(p.kind==='basket'){B.box(0,.16,0,.48,.3,.34,c);B.box(0,.32,0,.4,.035,.26,'#6e593f');}
    else if(p.kind==='gull'){B.sphere(0,.16,0,.22,.12,.12,c,{proto:P.sph0});B.tri([-.3,.18,.02],[0,.2,.09],[.3,.18,.02],c,'solid',true);B.cone(.2,.2,0,.045,.1,'#c9a36a',4,{rz:-Math.PI/2});}
    else{const big=p.kind!=='chicken',len=big?.65:.22;B.sphere(0,big?.5:.23,0,len,big?.3:.16,big?.27:.12,c,{proto:P.sph0});B.sphere(len*.8,big?.68:.38,0,big?.2:.1,big?.21:.12,big?.17:.08,c,{proto:P.sph0});for(const side of [-1,1])for(const end of [-1,1])B.boxB(end*len*.55,0,side*(big?.18:.07),.06,big?.42:.16,.06,'#66594c');if(p.kind==='goat')for(const side of [-1,1])B.cone(len*.8,.88,side*.1,.045,.2,'#84775f',4);}
    B.pop();
  }
}
export function scatterModelGroup(L,terrain){
  const group=new THREE.Group();group.name='cozy_scatter_models';
  const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),pos=new THREE.Vector3(),scale=new THREE.Vector3(1,1,1),axis=new THREE.Vector3(0,1,0);
  for(const [key,parts] of models){const list=(L.scatter||[]).filter(p=>p.assetKey===key);if(!list.length)continue;
    for(const part of parts){const mesh=new THREE.InstancedMesh(part.geometry.clone(),part.material,list.length);
      mesh.name='cozy_'+key;mesh.receiveShadow=true;mesh.castShadow=true;list.forEach((p,i)=>{pos.set(p.x,terrain.sample(p.x,p.z)+(p.perch||0),p.z);q.setFromAxisAngle(axis,p.rot);matrix.compose(pos,q,scale);mesh.setMatrixAt(i,matrix);});mesh.computeBoundingSphere();group.add(mesh);}
  }return group;
}
