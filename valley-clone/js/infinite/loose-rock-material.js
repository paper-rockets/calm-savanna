import * as THREE from 'three';
import { DETAIL,LAYER,toonGradient } from '../toon.js';
import { ROCK_GLSL } from './ground-material.js';
import { COAST_PAINT_GLSL,COAST_PAINT_UNIFORMS } from './coast-paint.js';
import { CLOUD_SHADOW,CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
const materials=new Map();
export function coastRockMaterial(gradient,loose=false) {
  if(materials.has(loose))return materials.get(loose);
  const material = new THREE.MeshToonMaterial({gradientMap:gradient||toonGradient(),vertexColors:true});
  material.onBeforeCompile = sh => {
    sh.uniforms.uDetail=DETAIL;sh.uniforms.uCoastLayers={value:new THREE.Vector4(LAYER.cliff_limestone,LAYER.cliff_sandstone,LAYER.cliff_granite,LAYER.cliff_slate)};
    Object.assign(sh.uniforms,CLOUD_SHADOW,COAST_PAINT_UNIFORMS);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vCoastPos;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec4 coastLocal=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
      coastLocal=instanceMatrix*coastLocal;
      #endif
      vCoastPos=(modelMatrix*coastLocal).xyz;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform mediump sampler2DArray uDetail;uniform vec4 uCoastLayers;varying vec3 vCoastPos;\n'+ROCK_GLSL+COAST_PAINT_GLSL+CLOUD_SHADOW_GLSL)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 w=abs(normalize(cross(dFdx(vCoastPos),dFdy(vCoastPos))));w=pow(w,vec3(4.0));w/=max(0.001,w.x+w.y+w.z);
      // Same geological region and paint as the wall. Loose stones used to keep
      // unrelated dark granite vertex colours even on pale limestone beaches.
      // Loose stones are only a metre or two wide: sample the rock picture finer, or each one sees a plain slice of it.
      vec3 rp=vCoastPos*${loose?'4.5':'1.0'};
      vec3 r=vgRegionalRock(rp,w,uCoastLayers).rgb;
      // Loose shore stones match the terrain faces, including their fine grain.
      // Their previous limestone picture reintroduced brown and black patches.
      vec3 rockPaint=${loose?'vgCoastPaint(vCoastPos)':'pow(r,vec3(2.2))*vgRockTone(rp)'};
      diffuseColor.rgb=mix(diffuseColor.rgb,rockPaint,0.96);
      diffuseColor.rgb*=mix(0.64,1.0,smoothstep(-0.15,2.2,vCoastPos.y));
      diffuseColor.rgb*=vgCloudShade(vCoastPos.xz);`)
      .replace('#include <opaque_fragment>','outgoingLight=vgCoastLight(outgoingLight,diffuseColor.rgb,1.);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey=()=> 'coast-regional-rock-v6-3d-'+loose;
  materials.set(loose,material);
  return material;
}
