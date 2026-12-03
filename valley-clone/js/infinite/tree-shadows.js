import * as THREE from 'three';
import { shapeFor, shell, speciesFor } from './forests.js';
import { fluffyShadowDepth } from './fluffy-trees.js';
import { TREE_SHAPES } from './tree-data.js';

// Fixed middle-detail casters: the visible full/middle/coarse buckets never
// determine the tree's shadow silhouette. Fade per tree before its source chunk
// leaves the shadow-data radius, so a chunk rebuild cannot remove dark patches.
const uniforms = { uTreeShadowCamera: { value: new THREE.Vector3() }, uTreeShadowRadius: { value: 70 } };
const invisible = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
invisible.onBeforeCompile = shader => { shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ngl_Position=vec4(2.0,2.0,2.0,1.0);'); };
// Three.js supplies the caster's alphaMap to its depth material, including for custom depth.
const invisibleLeaves = invisible.clone();
invisibleLeaves.onBeforeCompile = invisible.onBeforeCompile;
invisibleLeaves.shadowSide = THREE.DoubleSide;
const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
const addFade = shader => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTreeShadowRoot;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vTreeShadowRoot=(modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
#else
  vTreeShadowRoot=(modelMatrix*vec4(0.0,0.0,0.0,1.0)).xyz;
#endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTreeShadowRoot;\nuniform vec3 uTreeShadowCamera;\nuniform float uTreeShadowRadius;')
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float treeShadowDistance=distance(vTreeShadowRoot,uTreeShadowCamera);
float treeShadowAlpha=1.0-smoothstep(uTreeShadowRadius*.65,uTreeShadowRadius,treeShadowDistance);
// Stable screen-space Bayer threshold; PCF filtering softens the fade.
vec2 cell=mod(floor(gl_FragCoord.xy),4.0);
float threshold=(mod(cell.x,2.0)*8.0+mod(cell.y,2.0)*4.0+floor(cell.x/2.0)*2.0+floor(cell.y/2.0)+.5)/16.0;
if(treeShadowAlpha<threshold)discard;`);
};
depth.onBeforeCompile = addFade;
depth.customProgramCacheKey = () => 'stable-tree-shadow-v1';

export function treeShadowGroup(trees, sphere) {
  const group = new THREE.Group(); group.name = 'tree_shadows';
  for (const tree of trees || []) {
    const count=tree.c.length/3;
    if (!count || tree.k>=TREE_SHAPES) continue;
    const species = speciesFor(tree.k);
    const casterDepth = species ? fluffyShadowDepth(species, addFade) : depth;
    if (species) invisibleLeaves.alphaMap = casterDepth.alphaMap;
    const mesh=new THREE.InstancedMesh(shell(shapeFor(tree.k,1)),species ? invisibleLeaves : invisible,count);
    mesh.instanceMatrix=new THREE.InstancedBufferAttribute(tree.m,16);
    mesh.boundingSphere=sphere.clone();mesh.matrixAutoUpdate=false;
    mesh.customDepthMaterial=casterDepth;
    mesh.castShadow=true;
    group.add(mesh);
  }
  return group;
}

export function updateTreeShadows(group, camera, radius, enabled) {
  uniforms.uTreeShadowCamera.value.copy(camera);uniforms.uTreeShadowRadius.value=radius;
  group.visible=enabled;
  for (const mesh of group.children) {
    const data=mesh.instanceMatrix.array;
    let near=false;
    // every tree of this piece stands inside the piece's ball: when the whole ball (plus 40 m spare) is out of reach,
    // no tree can be near, so the tree-by-tree check is skipped (it was 0.35 ms of every frame on the phone)
    const ball=mesh.boundingSphere;
    if(ball&&Math.hypot(ball.center.x-camera.x,ball.center.y-camera.y,ball.center.z-camera.z)-ball.radius-40>radius){mesh.visible=false;mesh.castShadow=false;continue;}
    // squared distance (same answer as Math.hypot, which is slow in the browser)
    const cx=camera.x,cy=camera.y,cz=camera.z,r2=radius*radius;
    for(let i=0,n=mesh.count*16;i<n;i+=16){const dx=data[i+12]-cx,dy=data[i+13]-cy,dz=data[i+14]-cz;if(dx*dx+dy*dy+dz*dz<r2){near=true;break;}}
    mesh.visible=near;mesh.castShadow=near;
  }
}
