// Broad painted ripples on existing water sheets: no extra geometry or render passes.
import * as THREE from 'three';
import { TOON_STYLE } from '../toon.js';
export const WATER_TIME = { value: 0 };
export const WATER_SKY = { value: new THREE.Color('#dae8f1') };
export function makePaintedWater(options = {}) {
  const m = new THREE.MeshStandardMaterial({roughness:0.48,metalness:0,...options});
  m.onBeforeCompile = sh => {
    sh.uniforms.uWaterTime=WATER_TIME; sh.uniforms.uWaterSky=WATER_SKY; sh.uniforms.uPainted=TOON_STYLE;
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 vPaintWater;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvPaintWater=(modelMatrix*vec4(position,1.0)).xyz;');
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>',`#include <common>
uniform float uWaterTime,uPainted;
uniform vec3 uWaterSky;
varying vec3 vPaintWater;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
vec2 pw=vPaintWater.xz;
float pwA=dot(pw,vec2(0.11,0.19))+uWaterTime*0.22;
float pwB=dot(pw,vec2(-0.08,0.14))-uWaterTime*0.16;
float pwRip=sin(pwA+sin(pwB)*0.7)*0.6+sin(pwB)*0.4;
float pwNear=1.0-smoothstep(150.0,1200.0,length(vViewPosition));
float pwWidth=max(fwidth(pwRip)*1.5,0.08);
float pwCrest=smoothstep(0.64-pwWidth,0.64+pwWidth,pwRip);
float pwGlance=pow(1.0-abs(dot(normalize(vViewPosition),normalize(vNormal))),3.0);
diffuseColor.rgb=mix(diffuseColor.rgb,uWaterSky,pwGlance*0.22);
diffuseColor.rgb*=1.0+pwRip*0.035*pwNear;
diffuseColor.rgb=mix(diffuseColor.rgb,uWaterSky,pwCrest*pwNear*mix(0.1,0.17,uPainted));`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec2 pwSlope=vec2(0.11,0.19)*cos(pwA+sin(pwB)*0.7)*0.6+vec2(-0.08,0.14)*cos(pwB)*0.4;
normal=normalize(normal+(viewMatrix*vec4(-pwSlope.x,0.0,-pwSlope.y,0.0)).xyz*pwNear*0.16);`);
  };
  m.customProgramCacheKey=()=> 'painted-water-cozy-v1';
  return m;
}
