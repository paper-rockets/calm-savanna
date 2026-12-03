import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PACK_TREES, PACK_KIND_BY_KEY, PACK_BY_KIND } from './savanna-tree-data.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from './cloud-shadow.js';
import { toonGradient } from './toon.js';

let loading, material;
const models = new Map();
const geometries = new Map();
export const savannaKind = key => PACK_KIND_BY_KEY[key];
export const packKind = savannaKind;

// Retain only vertices still used by an LOD, so distant copies do not keep full-model buffers.
function indexedCopy(g, index) {
  const used = [], remap = new Map(), out = new Uint32Array(index.length);
  for (let i=0;i<index.length;i++) {
    const old = index[i];
    if (!remap.has(old)) { remap.set(old,used.length); used.push(old); }
    out[i] = remap.get(old);
  }
  const h = new THREE.BufferGeometry();
  for (const [key,a] of Object.entries(g.attributes)) {
    const values = new Float32Array(used.length*a.itemSize);
    used.forEach((old,i)=>{
      for (let j=0;j<a.itemSize;j++) values[i*a.itemSize+j]=a.array[old*a.itemSize+j];
    });
    h.setAttribute(key,new THREE.BufferAttribute(values,a.itemSize));
  }
  h.setIndex(new THREE.BufferAttribute(out,1));
  h.userData = {...g.userData,shared:true};
  h.computeBoundingBox(); h.computeBoundingSphere();
  return h;
}

// Imported colour/normal seams can prevent attribute-aware reduction. Position-only
// LODs keep the original colours at surviving vertices and enforce a nonempty ceiling.
export function simplifyPackGeometry(S,g,triangles,error=.25) {
  const target=Math.max(1,Math.floor(triangles)), index=new Uint32Array(g.index.array);
  if(index.length<=target*3)return g;
  const p=g.attributes.position.array;
  let best;
  for(const tolerance of [...new Set([error,.25,.5,1])]) {
    const [out]=S.simplifySloppy(index,p,3,null,target*3,tolerance);
    if(out.length && out.length<=target*3 && (!best || out.length>best.length))best=out;
    if(best?.length>=target*2.7)break;
  }
  if(!best) {
    // Degenerate separate leaves may vanish under meshoptimizer. Select triangles
    // distributed through the source instead of restoring a thousand-face model.
    const count=index.length/3;
    best=new Uint32Array(target*3);
    for(let i=0;i<target;i++)best.set(index.subarray(Math.floor(i*count/target)*3,Math.floor(i*count/target)*3+3),i*3);
  }
  return indexedCopy(g,best);
}

// A transient fetch failure must not permanently remove plants and settlements.
// Retry only transport errors; missing/corrupt models still report their real error.
async function loadPlantAsset(loader, url) {
  for (let attempt = 0; ; attempt++) {
    try { return await loader.loadAsync(url); }
    catch (error) {
      const transport = error instanceof TypeError || /network|Failed to fetch|Load failed|ERR_/i.test(error?.message || '') || error?.target?.status === 0;
      if (!transport || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
}

async function loadGeometry(loader,file) {
  if(geometries.has(file))return geometries.get(file);
  const pending=(async()=>{
    const gltf=await loadPlantAsset(loader,new URL('../assets/savanna/'+file+'.glb',import.meta.url).href);
    gltf.scene.updateMatrixWorld(true);
    const parts=[],oldGeometries=new Set(),oldMaterials=new Set();
    gltf.scene.traverse(o=>{
      if(!o.isMesh)return;
      const source=o.geometry.clone().applyMatrix4(o.matrixWorld),geometry=new THREE.BufferGeometry();
      // GLB interleaved/normalized attributes must be converted through their accessors.
      for(const key of ['position','normal','color']) {
        const a=source.attributes[key];if(!a)continue;
        const values=new Float32Array(a.count*3);
        for(let i=0;i<a.count;i++)values.set([a.getX(i),a.getY(i),a.getZ(i)],i*3);
        geometry.setAttribute(key,new THREE.BufferAttribute(values,3));
      }
      const count=geometry.attributes.position.count;
      geometry.setIndex(source.index?source.index.clone():new THREE.BufferAttribute(Uint32Array.from({length:count},(_,i)=>i),1));
      source.dispose();
      if(!geometry.attributes.normal)geometry.computeVertexNormals();
      if(!geometry.attributes.color) {
        const rgb=new Float32Array(count*3),c=(Array.isArray(o.material)?o.material[0]:o.material).color;
        for(let i=0;i<count;i++)rgb.set(c?[c.r,c.g,c.b]:[1,1,1],i*3);
        geometry.setAttribute('color',new THREE.BufferAttribute(rgb,3));
      }
      geometry.setAttribute('wood',new THREE.BufferAttribute(new Float32Array(count).fill(1),1));
      parts.push(geometry);oldGeometries.add(o.geometry);
      for(const m of Array.isArray(o.material)?o.material:[o.material])oldMaterials.add(m);
    });
    oldGeometries.forEach(g=>g.dispose());oldMaterials.forEach(m=>m.dispose());
    if(!parts.length)throw Error('No plant mesh in '+file);
    const geometry=parts.length===1?parts[0]:mergeGeometries(parts,false);
    if(parts.length>1)parts.forEach(g=>g.dispose());
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    geometry.userData.shared=true;geometry.userData.savannaAsset=file;
    return geometry;
  })().catch(e=>{geometries.delete(file);throw e;});
  geometries.set(file,pending);return pending;
}

// Source GLBs are Y-up, ground-origin, metre-scale, one primitive and vertex colours.
export function loadSavannaTrees() {
  if (loading) return loading;
  const loader = new GLTFLoader();
  const files=[...new Map(PACK_TREES.flatMap(t=>t.files.map((file,i)=>[file,t.lowFiles[i]]))).entries()];
  let next=0;
  loading=(async()=>{
    const {MeshoptSimplifier:S}=await import('./vendor/meshopt_simplifier.js');await S.ready;
    // Four imports at a time avoid a burst of 88 GLB decodes on phones.
    const imports=await Promise.allSettled(Array.from({length:4},async()=>{
      while(next<files.length) {
        const [file,lowFile]=files[next++];
        if(models.has(file))continue;
        const source=await loadGeometry(loader,file);
        const low=lowFile?await loadGeometry(loader,lowFile):simplifyPackGeometry(S,source,700,.15);
        models.set(file,[source,low]);
      }
    }));
    const failed=imports.find(r=>r.status==='rejected');
    if(failed)throw failed.reason;
  })().catch(e=>{loading=null;throw e;});
  return loading;
}
export const loadPackTrees=loadSavannaTrees;
// load only the named GLB files (infinite game, Savanna 2: just the acacias and baobabs, not all 88 plants)
export const loadSavannaFiles = files => { const loader = new GLTFLoader(); return Promise.all(files.map(f => loadGeometry(loader, f))); };

export function savannaSource(kind, look = 0, low = false) {
  const def=PACK_BY_KIND[kind];
  return def?models.get(def.files[look&1])?.[low?1:0]:null;
}
export const packSource=savannaSource;

export function savannaMaterial() {
  if (material) return material;
  material = new THREE.MeshToonMaterial({ vertexColors:true, gradientMap:toonGradient(), side:THREE.DoubleSide });
  material.userData.shared = true;
  material.onBeforeCompile = sh => {
    Object.assign(sh.uniforms,CLOUD_SHADOW);
    sh.vertexShader = sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vSavannaWorld;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 sw = vec4(position,1.0);
        #ifdef USE_INSTANCING
          sw = instanceMatrix * sw;
        #endif
        vSavannaWorld = (modelMatrix * sw).xz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec2 vSavannaWorld;\n${CLOUD_SHADOW_GLSL}`)
      .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb *= vgCloudShade(vSavannaWorld);');
  };
  material.customProgramCacheKey = () => 'savanna-pack-cloud-v1';
  return material;
}

export function savannaGrove(trees, { geometryFor = null, materialFor = null, castShadow = true } = {}) {
  const group = new THREE.Group(); group.name = 'savanna_trees'; group.userData.cat = 'trees';
  const batches = new Map();
  for (const t of trees) {
    const kind = typeof t.kind==='number'?t.kind:savannaKind(t.kind), look = ((Math.floor(t.x*7.3)^Math.floor(t.z*3.7))>>>0)%2, key = kind+':'+look;
    if (!batches.has(key)) batches.set(key,{ kind,look,trees:[] });
    batches.get(key).trees.push(t);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
  for (const {kind,look,trees:list} of batches.values()) {
    const def=PACK_BY_KIND[kind],shape = geometryFor ? geometryFor(kind,look) : savannaSource(kind,look,!!def?.useLowClose);
    if (!shape) throw Error('Savanna trees must be loaded before building a village.');
    const mesh = new THREE.InstancedMesh(shape,materialFor ? materialFor(kind,look) : savannaMaterial(),list.length);
    mesh.name = def.key;
    list.forEach((t,i) => {
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,((t.x*12.9898+t.z*78.233)%6.283));
      mesh.setMatrixAt(i,m.compose(v.set(t.x,t.y-(def.small ? .02 : .3),t.z),q,s.setScalar(t.s||1)));
    });
    mesh.castShadow = castShadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh);
  }
  return group;
}
