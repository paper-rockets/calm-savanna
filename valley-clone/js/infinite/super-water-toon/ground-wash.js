import { SHORE_SAND_GLSL } from '../ground-material.js';
import { createToonGroundMaterial } from './vendor/toon/js/toon-ground.js';
import { TERRAIN_GLSL } from './vendor/pro/js/water-glsl.js';
import { STREAM_TERRAIN_GLSL } from './terrain.js';
// Transfer the original Toon wash onto the existing land material; land geometry and lighting stay intact.
export function bindToonGround(material,water){
  const reference=createToonGroundMaterial({uniforms:water.uniforms},water.uniforms);
  const frag=reference.fragmentShader.replace(TERRAIN_GLSL,STREAM_TERRAIN_GLSL);
  const prefix=frag.slice(0,frag.indexOf('varying float vGroundH;'));
  const swash=frag.slice(frag.indexOf('// the wash (same'),frag.indexOf('void main(){'))
    .replace('vec3 toonSwash(vec2 p, vec2 ter, float t){','vec3 toonSwash(vec2 p, vec2 ter, float t, float groundSlope){')
    .replace('vec2 g = vec2(terrainAt(p + vec2(0.8, 0.0)).x - ter.x, terrainAt(p + vec2(0.0, 0.8)).x - ter.x)/0.8;', '')
    .replace('float y = ter.x, slope = max(length(g), 0.01);','float y = ter.x, slope = max(groundSlope, 0.035);');
  const wash=frag.slice(frag.indexOf('// the wash: front pushed'),frag.indexOf('vec3 V = cameraPosition')).replace('0.22*shadow','0.12*shadow');
  const rename=code=>code.replace(/\b(?:u[A-Z]\w*|t[A-Z]\w*)\b/g,name=>'swt_'+name);
  const uniforms={};for(const [name,value]of Object.entries(reference.uniforms))uniforms['swt_'+name]=value;
  for(const [name,value]of Object.entries(water.terrain.uniforms))uniforms['swt_'+name]=value;
  uniforms.swt_uEnabled={value:0};uniforms.swt_uSandRatio={value:water.sandRatio};uniforms.swt_uGrassRatio={value:water.grassRatio};
  const code=rename(`#define SAFE_HASH
${prefix}
${swash}
  uniform float uEnabled;uniform vec3 uSandRatio,uGrassRatio;
  vec3 vgToonGroundWash(vec3 col,vec3 world,vec3 worldNormal,float sand,float grass){
    if(uEnabled<.5)return col;
    col*=mix(vec3(1.0),uGrassRatio,clamp(grass,0.0,1.0));
    col*=mix(vec3(1.0),uSandRatio,clamp(sand,0.0,1.0));
    if(sand<.05)return col;
    vec2 p=world.xz;
    vec2 ter=terrainAt(p);
    // The visible ground supplies height and slope. The map still supplies
    // coast distance, so no wash can paint an opaque patch up a hill.
    ter.x=world.y;
    vec3 N=normalize(worldNormal);
    float groundSlope=length(N.xz)/max(abs(N.y),.1);
    if(ter.y>40.0||ter.y< -150.0||ter.x>3.0)return col;
    vec3 sw=toonSwash(p,ter,uTime,groundSlope);
    vec3 L=uSunDir;
    vec3 light=toonLight(uAmbient*.75+uSunColor*max(L.y,0.0)*.32)*.88;
    vec3 foamCol=vec3(.97,1.0,1.0)*uFoamTint*(uAmbient*.6+uSunColor*max(L.y,0.0)*.35+.08);
    vec3 original=col;
    col*=mix(1.0,.93,smoothstep(.2,.6,sw.z));
    ${wash}
    return mix(original,col,clamp(sand,0.0,1.0)*(1.0-smoothstep(2.0,3.0,world.y)));
  }`);
  // Foam tint is a water-editor uniform not present in the reference ground uniform table.
  uniforms.swt_uFoamTint=water.uniforms.uFoamTint;
  const declarations=code.replace('uniform float swt_uEnabled;','uniform vec3 swt_uFoamTint;uniform float swt_uEnabled;');
  const compile=material.onBeforeCompile,cache=material.customProgramCacheKey;let enabled=false;
  material.onBeforeCompile=shader=>{compile(shader);if(!enabled)return;Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=shader.fragmentShader.replace(SHORE_SAND_GLSL,'uniform float uShoreWet;').replace('vec2 moving=vgMovingWetSand(vWpos)*vgMx.z;','vec2 moving=vec2(0.0);').replace(/float wetSand=[^;]+;/,'float wetSand=0.0;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\n'+declarations)
      .replace('#include <opaque_fragment>','outgoingLight=vgToonGroundWash(outgoingLight,vWpos,vWnor,vgMx.z,max(0.0,1.0-vgMx.z-vgMx.y));\n#include <opaque_fragment>');};
  material.customProgramCacheKey=()=>cache()+(enabled?'-full-super-water-toon-wash-v2':'');material.needsUpdate=true;
  return {uniforms,setEnabled(value){value=!!value;if(value!==enabled){enabled=value;material.needsUpdate=true;}uniforms.swt_uEnabled.value=enabled?1:0;}};
}
