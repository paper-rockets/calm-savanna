// Continuous shore water plus localized rock-impact spray, in two draws.
import * as THREE from 'three';
import { SHORE_WAVES_GLSL } from './shore-waves.js';
const COMMON=/* glsl */`
uniform float uTime,uSeaLevel,uStorm,uShoreFoam,uWaterLight,uGloom;
uniform vec3 uSunCol,uBodyTint,uMid;
uniform sampler2D tShoreDetail;uniform vec4 uShoreDetailRect;
attribute vec4 aEdge,aNormals;attribute float aShore;
varying vec3 vSurfPos;varying float vSurfFade;
${SHORE_WAVES_GLSL}
float breakerFade(vec3 p){return (1.0-smoothstep(155.0,310.0,distance(p,cameraPosition)))*min(uShoreFoam,1.0);}
`;
const SPRAY_VERT=/* glsl */`
${COMMON}
attribute float aDrop;
varying vec2 vDropUv;varying float vDropAlpha;
#include <fog_pars_vertex>
void main(){
 float r=breakerHash(aEdge.xy*.31+aDrop*17.7),r2=breakerHash(aEdge.zw*.41+aDrop*9.3);
 vec2 edge=mix(aEdge.xy,aEdge.zw,r),normalSea=normalize(mix(aNormals.xy,aNormals.zw,r));
 vec2 impact=shoreSpray(edge,normalSea,uTime,uStorm);
 float age=impact.x;
 float rise=(4.2+2.8*r2)*(1.0+.35*uStorm)*age-4.6*age*age;
 vec2 tangent=vec2(-normalSea.y,normalSea.x);
 vec2 center=edge+normalSea*(.45+age*(.45+1.4*r))+tangent*(r2-.5)*age*1.8;
 vec3 wp=vec3(center.x,uSeaLevel+.18+max(rise,0.0),center.y);
 float size=(.055+.075*r)*(1.0+age*.35);
 vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
 vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
 wp+=(right*position.x+up*position.y*1.5)*size;
 vDropAlpha=smoothstep(.015,.09,age)*(1.0-smoothstep(.70,1.25,age))*step(.03,rise)*smoothstep(.20,.70,aShore)*.75*smoothstep(.26,.65,breakerNoise(edge*.17))*min(uSwellScale,1.0)*impact.y;
 vDropUv=uv;vSurfPos=wp;vSurfFade=breakerFade(wp);
 vec4 mvPosition=viewMatrix*vec4(wp,1.0);gl_Position=projectionMatrix*mvPosition;
 #include <fog_vertex>
}`;
const SPRAY_FRAG=/* glsl */`
uniform float uWaterLight,uGloom;uniform vec3 uSunCol,uBodyTint;
varying vec2 vDropUv;varying float vDropAlpha,vSurfFade;
#include <fog_pars_fragment>
void main(){
 float radius=length((vDropUv-.5)*2.0);
 float a=(1.0-smoothstep(.32,1.0,radius))*vDropAlpha*vSurfFade;
 if(a<.025)discard;
 vec3 light=vec3(uWaterLight*1.06)+uSunCol*.05;
 gl_FragColor=vec4(vec3(.96,.98,1.0)*uBodyTint*mix(light,vec3(.8),uGloom*.7),a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`;
function geometry(base,capacity,drops){
 const g=new THREE.InstancedBufferGeometry();g.index=base.index;g.attributes={...base.attributes};
 g.setAttribute('aEdge',new THREE.InstancedBufferAttribute(new Float32Array(capacity*drops*4),4).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('aNormals',new THREE.InstancedBufferAttribute(new Float32Array(capacity*drops*4),4).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('aShore',new THREE.InstancedBufferAttribute(new Float32Array(capacity*drops),1).setUsage(THREE.DynamicDrawUsage));
 if(drops>1){const ids=new Float32Array(capacity*drops);for(let i=0;i<ids.length;i++)ids[i]=i%drops;g.setAttribute('aDrop',new THREE.InstancedBufferAttribute(ids,1));}
 g.instanceCount=0;return g;
}
export function createShoreBreakers(scene,waterUniforms,seaMaterial){
 const capacity=1600,drops=6,dot=new THREE.PlaneGeometry(2,2);
 const sprayGeo=geometry(dot,capacity,drops);
 const uniforms={...THREE.UniformsUtils.merge([THREE.UniformsLib.fog]),...waterUniforms};
 const spray=new THREE.Mesh(sprayGeo,new THREE.ShaderMaterial({uniforms,vertexShader:SPRAY_VERT,fragmentShader:SPRAY_FRAG,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:true}));
 const coastMaterial=seaMaterial.clone();coastMaterial.uniforms=seaMaterial.uniforms;coastMaterial.defines={...seaMaterial.defines,COASTAL:1};
 const surface=new THREE.Mesh(new THREE.BufferGeometry(),coastMaterial);surface.name='shore_water_surface';surface.renderOrder=2;surface.frustumCulled=false;
 const group=new THREE.Group();group.name='shore_breakers';group.add(surface,spray);scene.add(group);
 spray.frustumCulled=false;spray.renderOrder=4;
 let records=new Float32Array(0),quality='balanced',dirty=true,lastX=Infinity,lastZ=Infinity,count=0;
 const select=camera=>{
  const radius=quality==='fast'?155:220,budget=quality==='fast'?650:quality==='detailed'?1600:1100,candidates=[];
  for(let i=0;i<records.length;i+=9){if(records[i+8]<.2)continue;const dx=(records[i]+records[i+2])*.5-camera.position.x,dz=(records[i+1]+records[i+3])*.5-camera.position.z,d=dx*dx+dz*dz;if(d<radius*radius)candidates.push([d,i]);}
  candidates.sort((a,b)=>a[0]-b[0]);count=Math.min(budget,candidates.length);
  for(let j=0;j<count;j++){const i=candidates[j][1];for(let k=0;k<drops;k++){
   sprayGeo.attributes.aEdge.array.set(records.subarray(i,i+4),(j*drops+k)*4);
   sprayGeo.attributes.aNormals.array.set(records.subarray(i+4,i+8),(j*drops+k)*4);
   sprayGeo.attributes.aShore.array[j*drops+k]=records[i+8];
  }}
  for(const a of ['aEdge','aNormals','aShore'])sprayGeo.attributes[a].needsUpdate=true;
  sprayGeo.instanceCount=count*drops;lastX=camera.position.x;lastZ=camera.position.z;dirty=false;
 };
 return {group,
  get stats(){return {available:records.length/9,drawn:count,triangles:(surface.geometry.index?.count||0)/3+count*drops*2,waterTriangles:(surface.geometry.index?.count||0)/3,quality,visible:group.visible};},
  setShore(segments,patch){
   records=segments||new Float32Array(0);dirty=true;waterUniforms.uCoastSurface.value=patch?.idx.length?1:0;
   surface.geometry.dispose();const g=new THREE.BufferGeometry();surface.geometry=g;
   if(patch?.idx.length){
    for(let i=1;i<patch.pos.length;i+=3)patch.pos[i]=waterUniforms.uSeaLevel.value+.06;
    g.setAttribute('position',new THREE.BufferAttribute(patch.pos,3));g.setIndex(new THREE.BufferAttribute(patch.idx,1));
    g.setAttribute('aWaveStep',new THREE.BufferAttribute(new Float32Array(patch.pos.length/3*2).fill(1),2));
   }
   if(!records.length)sprayGeo.instanceCount=count=0;
  },
  setQuality(mode){quality=mode;dirty=true;},
  update(camera){group.visible=waterUniforms.uShoreFoam.value>.001&&camera.position.y<520&&camera.position.y>waterUniforms.uSeaLevel.value-.5;
   const rect=waterUniforms.uShoreDetailRect.value;
   const covered=rect.z>0&&Math.hypot(camera.position.x-rect.x-.5/rect.z,camera.position.z-rect.y-.5/rect.w)<110;
   waterUniforms.uCoastSurface.value=group.visible&&covered&&surface.geometry.index?.count?1:0;
   if(group.visible&&(dirty||Math.hypot(camera.position.x-lastX,camera.position.z-lastZ)>24))select(camera);
  },
  dispose(){group.removeFromParent();surface.geometry.dispose();coastMaterial.dispose();sprayGeo.dispose();spray.material.dispose();}
 };
}
