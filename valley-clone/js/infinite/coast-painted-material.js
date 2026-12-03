import * as THREE from 'three';
import { toonGradient } from '../toon.js';
import { CLOUD_SHADOW,CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { COAST_PAINT_GLSL,COAST_PAINT_UNIFORMS } from './coast-paint.js';
const materials=new Map();
export function paintedCoastMaterial(gradient){
 if(materials.has(gradient))return materials.get(gradient);
 const material=new THREE.MeshToonMaterial({gradientMap:gradient||toonGradient()});material.name='shared_painted_coastal_stone';
 material.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,CLOUD_SHADOW,COAST_PAINT_UNIFORMS);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCoastPos;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vec4 coastLocal=vec4(transformed,1.0);
    #ifdef USE_INSTANCING
    coastLocal=instanceMatrix*coastLocal;
    #endif
    vCoastPos=(modelMatrix*coastLocal).xyz;`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCoastPos;\n'+COAST_PAINT_GLSL+CLOUD_SHADOW_GLSL)
   .replace('#include <color_fragment>',`#include <color_fragment>
    diffuseColor.rgb*=vgCoastPaint(vCoastPos);
    diffuseColor.rgb*=mix(.74,1.,smoothstep(-.1,1.8,vCoastPos.y));
    diffuseColor.rgb*=vgCloudShade(vCoastPos.xz);`)
   .replace('#include <opaque_fragment>','outgoingLight=vgCoastLight(outgoingLight,diffuseColor.rgb,1.);\n#include <opaque_fragment>');
 };
 material.customProgramCacheKey=()=> 'painted-instanced-coast-v5-3d';materials.set(gradient,material);return material;
}
