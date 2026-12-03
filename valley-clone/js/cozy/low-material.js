// One texture-free material per family, with the existing colour controls.
import * as THREE from 'three';
const caches=new WeakMap();
export function setLowStyle(materials,style='painted'){
 let cache=caches.get(materials);if(!cache)caches.set(materials,cache={style,families:new Map()});cache.style=style;
 for(const m of cache.families.values())m.userData.lowToon.value=style==='toon'?.72:0;
}
export function lowMaterial(materials,family){
 let cache=caches.get(materials);if(!cache)caches.set(materials,cache={style:'painted',families:new Map()});
 if(cache.families.has(family))return cache.families.get(family);
 const material=new THREE.MeshStandardMaterial({name:`low-${family}`,vertexColors:true,roughness:.95,metalness:0,side:THREE.FrontSide});
 const toon={value:cache.style==='toon'?.72:0},palette=materials.stone?.userData.paletteUniforms||{storyPalette:{value:Array.from({length:7},()=>new THREE.Vector3())},storyPaletteEnabled:{value:Array(7).fill(0)}};
 material.userData.lowToon=toon;
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,palette,{lowToon:toon});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float surfaceId; varying float vLowSurface;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLowSurface=surfaceId;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vLowSurface; uniform vec3 storyPalette[7]; uniform float storyPaletteEnabled[7]; uniform float lowToon;').replace('#include <color_fragment>',`#include <color_fragment>
   int category=int(floor(vLowSurface+0.5));
   if(category>0 && category<7 && storyPaletteEnabled[category]>0.5){
    vec3 base=diffuseColor.rgb; float luminance=dot(base,vec3(0.2126,0.7152,0.0722));
    float reference=category==1?0.49:category==2?0.58:category==3?0.22:category==4?0.19:category==5?0.76:0.28;
    vec3 pigment=storyPalette[category]*clamp(luminance/reference,0.28,1.8);
    diffuseColor.rgb=max(vec3(0.0),pigment+(base-vec3(luminance))*0.10);
   }`).replace('#include <opaque_fragment>',`
   float lum=dot(outgoingLight,vec3(0.2126,0.7152,0.0722));
   float band=(floor(lum*6.0)+0.5)/6.0;
   outgoingLight*=mix(1.0,clamp(band/max(lum,0.09),0.82,1.13),lowToon);
   #include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=> 'low-vertex-palette-toon-v1';cache.families.set(family,material);return material;
}
