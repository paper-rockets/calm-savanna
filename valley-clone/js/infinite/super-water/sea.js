// Super Water look for the endless world: FFT ocean waves lift the sea,
// their slopes light it (sky mirror, sun glitter, whitecaps). Lake and river spectra are independent.
// 2026-10-13: distant slope de-tiling, GGX glints, reef tint and thin-wave
// transmission adapted from E:\Z Current Projects\Super Water V3\pro\js\ocean-material.js.
import * as THREE from 'three';
import { createFFTOcean, CASCADES } from './fft-ocean.js';
import { createShoreBreakers } from './shore-breakers.js';
import { SHORE_WAVES_GLSL } from './shore-waves.js';
import { FOG_A, FOG_B, FOG_C } from '../aerial-look.js';
import { qualityFor } from '../quality.js';
import { createToonMask } from './toon-water.js';
import { CLOUD_LOOK, CLOUD_DENSITY_GLSL } from '../procedural-clouds.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../../cloud-shadow.js';

// Packed linear data with generated mipmaps: one lookup replaces repeated
// procedural cell searches, and distant foam integrates instead of sparkling.
const shoreFoamTexture=new THREE.TextureLoader().load(new URL('../../../assets/water/shore-foam.png',import.meta.url).href);
shoreFoamTexture.wrapS=shoreFoamTexture.wrapT=THREE.RepeatWrapping;
shoreFoamTexture.minFilter=THREE.LinearMipmapLinearFilter;
shoreFoamTexture.magFilter=THREE.LinearFilter;
const surfVariation=new THREE.TextureLoader().load(new URL('../../../assets/water/surf-variation.png',import.meta.url).href);
surfVariation.wrapS=surfVariation.wrapT=THREE.RepeatWrapping;
const U = {
  tSurfVariation: {value:surfVariation},tShoreFlow: {value:null},
  tShoreFoam: {value:shoreFoamTexture},
  uSwellScale: { value: 1 }, uSwellSize: { value: 1 }, uSwellDir: { value: new THREE.Vector2(.864,.503) },
  uTime: { value: 0 }, uStorm: { value: 0 }, uRain: { value: 0 }, uRainDetail: { value: 1 }, uLite: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff3dc') }, uSunK: { value: 1 },
  uZenith: { value: new THREE.Color('#72a3c8') }, uHorizon: { value: new THREE.Color('#c6d9df') },
  uShallow: { value: new THREE.Color('#3fc2b4') }, uMid: { value: new THREE.Color('#1fa5c4') }, uDeep: { value: new THREE.Color('#1858ae') },
  uWaterLight: { value: 1 }, uGloom: { value: 0 },
  uBodyTint: { value: new THREE.Color('white') }, uShoreFoam: { value: 1 },
  uSavannaLake: { value: new THREE.Vector4() }, // centre XZ, surface height and radius
  uLakeMid: { value: new THREE.Color('#609c88') }, uLakeDeep: { value: new THREE.Color('#214548') },
  tLakeReflect:{value:null},uLakeReflectMatrix:{value:new THREE.Matrix4()},uLakeReflectLevel:{value:0},uLakeReflectValid:{value:0},
  uRiverMid: { value: new THREE.Color('#51b8b5') }, uRiverDeep: { value: new THREE.Color('#23535d') },
  tLakeS0: { value: null }, tLakeS1: { value: null }, tLakeS2: { value: null },
  tRiverS0: { value: null }, tRiverS1: { value: null }, tRiverS2: { value: null },
  uLakeL: { value: new THREE.Vector3(...CASCADES) }, uRiverL: { value: new THREE.Vector3(...CASCADES) },
  uLakeGust: {value:1},uRiverGust: {value:1},uLakeReflection:{value:0.25},
  uShoreRect: { value: new THREE.Vector4() }, tShore: { value: null }, uSeaLevel: { value: 0 },
  uCoastSurface: { value: 0 },
  uShoreDetailRect: { value: new THREE.Vector4() }, tShoreDetail: { value: null }, // 2 m contact around blocks and steep walls
  uShoreFarRect: { value: new THREE.Vector4() }, tShoreFar: { value: null },   // coarse 16 km seabed map: soft far coastlines only
  uGust: { value: 1 }, uClarity: { value: 1 }, uSpecMul: { value: 1 }, uReflMul: { value: 1 }, uTint: { value: new THREE.Color('#ffffff') },
  // Super Water V3 editor options: Toon Stylized look, opaque surface, sky-only reflection, 4th (open sea) colour per water
  uStyle: { value: 0 }, uOpacity: { value: 0 }, uSkyReflection: { value: 0 },
  uToonBands: { value: 3 }, uToonContrast: { value: 0.65 }, uToonFoam: { value: 0.7 }, uToonPattern: { value: 0.45 }, uToonScale: { value: 1 }, tToonMask: { value: null },
  uFar: { value: new THREE.Color('#344f60') }, uFarOn: { value: 0 }, uLakeFar: { value: new THREE.Color('#425961') }, uRiverFar: { value: new THREE.Color('#526b5e') },
  uLakeShallow: { value: new THREE.Color('#609c88') }, uRiverShallow: { value: new THREE.Color('#51b8b5') },
  uRough: { value: .1 }, uReef: { value: .55 }, uReefCol: { value: new THREE.Color(.32,.4,.34) },
  tFftD0: { value: null }, tFftD1: { value: null }, tFftD2: { value: null },
  tFftS0: { value: null }, tFftS1: { value: null }, tFftS2: { value: null },
  uFftL: { value: new THREE.Vector3(...CASCADES) }, uFftN: { value: 128 },
};

// Ground, confidence, signed distance in metres and ocean connectivity.
// The fine map owns the near shoreline, including boulders and rock pools.
const SHORE_GLSL = /* glsl */`
uniform sampler2D tShoreFlow;
vec2 coastNormal(vec2 p){
 vec2 uv=(p-uShoreDetailRect.xy)*uShoreDetailRect.zw;
 if(uShoreDetailRect.z<=0.0||any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return uSwellDir;
 vec2 n=texture2D(tShoreFlow,uv).rg*2.0-1.0;
 return length(n)>.1?normalize(n):uSwellDir;
}
vec4 coastSample(sampler2D tex,vec2 uv,float valid){
 vec3 data=texture2D(tex,uv).rgb;
 return vec4(data.r*64.0-32.0+uSeaLevel,valid,data.g*128.0-64.0,data.b);
}
vec4 coastGround(vec2 p){
 vec2 uv=(p-uShoreDetailRect.xy)*uShoreDetailRect.zw;
 float detail=uShoreDetailRect.z>0.0 && all(greaterThanEqual(uv,vec2(0.0))) && all(lessThanEqual(uv,vec2(1.0)))?1.0:0.0;
 detail*=1.0-smoothstep(.38,.48,length(uv-.5));
 if(detail>.999)return coastSample(tShoreDetail,uv,1.0);
 vec2 cuv=(p-uShoreRect.xy)*uShoreRect.zw;
 float valid=uShoreRect.z>0.0 && all(greaterThanEqual(cuv,vec2(0.0))) && all(lessThanEqual(cuv,vec2(1.0)))?1.0:0.0;
 valid*=1.0-smoothstep(.38,.48,length(cuv-.5));
 vec4 result=coastSample(tShore,cuv,valid);
 if(detail>.001)result=mix(result,coastSample(tShoreDetail,uv,1.0),detail);
 result.y=max(valid,detail);return result;
}`;

const VERT = /* glsl */`
attribute vec2 aWaveStep;
attribute vec4 aWaterInfo;
uniform sampler2D tShore,tShoreDetail;
uniform vec4 uShoreRect,uShoreDetailRect;
uniform float uSeaLevel, uTime, uStorm, uShoreFoam;
uniform sampler2D tFftD0, tFftD1;
uniform vec3 uFftL; uniform float uFftN;
varying vec3 vWPos; varying vec2 vRest; varying vec3 vCol;
varying vec4 vWaterInfo;varying float vShoreHeight;
${SHORE_WAVES_GLSL}
${SHORE_GLSL}
#include <fog_pars_vertex>
#ifdef USE_COLOR
#endif
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vRest = wp.xz;
  vWaterInfo = aWaterInfo;vShoreHeight=0.0;
#ifdef SEA
  vec4 shore=coastGround(wp.xz);
  float ground=shore.x,valid=shore.y;
  float depth = uSeaLevel-ground;
  float damping = mix(1.0,smoothstep(0.0,5.0,max(depth,0.0)),valid);
  // the two big wave fields lift the mesh, read at a blur level that matches the point spacing
  float s = max(aWaveStep.x, aWaveStep.y);
  vec3 d = textureLod(tFftD0, wp.xz/uFftL.x, max(0.0, log2(s*uFftN/uFftL.x))).xyz;
  d += textureLod(tFftD1, wp.xz/uFftL.y, max(0.0, log2(s*uFftN/uFftL.y))).xyz;
  // Long waves die out in the shallows; a small surge washes up and drains back.
  wp.xyz += vec3(d.x, d.y, d.z) * damping;
  // shore surf lifts the water, so each crest really runs up the sand and drains back
  if(valid>0.0 && uShoreFoam>0.001 && uSwellScale>.0001 && shore.z>= -6.0 && shore.z<=23.0){
    vShoreHeight=shoreSurf(vRest,shore.z,depth,coastNormal(vRest),uTime,uStorm).x*valid*min(uShoreFoam,1.0);
    wp.y+=vShoreHeight;
  }
  vCol = vec3(0.0);
#else
  vCol = color;
#endif
  vWPos = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform sampler2D tShoreFoam;
uniform sampler2D tFftD0, tFftS0, tFftS1, tFftS2;
uniform sampler2D tLakeS0,tLakeS1,tLakeS2,tRiverS0,tRiverS1,tRiverS2,tShore,tShoreFar,tShoreDetail;
uniform vec3 uLakeL,uRiverL,uLakeMid,uLakeDeep,uRiverMid,uRiverDeep,uBodyTint,uFar,uLakeFar,uRiverFar,uLakeShallow,uRiverShallow;
uniform float uStyle,uOpacity,uSkyReflection,uToonBands,uToonContrast,uToonFoam,uToonPattern,uToonScale,uFarOn;
uniform sampler2D tToonMask;
uniform vec4 uShoreRect,uShoreFarRect,uShoreDetailRect;
uniform float uSeaLevel,uTime,uShoreFoam,uCoastSurface;
uniform float uLakeGust,uRiverGust,uLakeReflection;
uniform vec4 uSavannaLake;
uniform sampler2D tLakeReflect;uniform mat4 uLakeReflectMatrix;uniform float uLakeReflectLevel,uLakeReflectValid;
uniform vec3 uFftL, uSunDir, uSunCol, uZenith, uHorizon, uMid, uDeep, uShallow;
uniform float uLite;
  uniform float uSunK, uWaterLight, uGloom, uRain, uRainDetail, uStorm, uGust, uClarity, uSpecMul, uReflMul, uRough, uReef;
  uniform vec3 uTint,uReefCol;
varying vec3 vWPos; varying vec2 vRest; varying vec3 vCol;
varying vec4 vWaterInfo;varying float vShoreHeight;
#include <common>
#include <fog_pars_fragment>
${CLOUD_DENSITY_GLSL}
${CLOUD_SHADOW_GLSL}
${SHORE_WAVES_GLSL}
${SHORE_GLSL}
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*0.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash12(i), hash12(i+vec2(1.0,0.0)), u.x), mix(hash12(i+vec2(0.0,1.0)), hash12(i+vec2(1.0,1.0)), u.x), u.y); }
// Super Water glitter: every little cell holds one tiny wobbling mirror that flashes when its tilt
// sends the sun straight into the eye. Each mirror sits anywhere in its cell, so the 2x2 nearest cells are checked.
float sparkleAt(vec2 p, float cell, vec2 need, float pxc, float t){
  vec2 gc = p / cell; vec2 base = floor(gc - 0.5);
  float rad = max(0.08, 0.7*pxc), sum = 0.0;
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++){
    vec2 ci = base + vec2(float(i), float(j));
    float h1 = hash12(ci), h2 = hash12(ci + 17.3), h3 = hash12(ci + 41.9), h4 = hash12(ci + 73.1), h5 = hash12(ci + 91.7);
    float a = h2*6.2832 + t*(0.7 + 1.6*h5);
    vec2 tilt = 0.3*sqrt(-2.0*log(max(h3, 0.002))) * vec2(cos(a), sin(a));
    float flash = 1.0-smoothstep(0.02,0.075,length(tilt-need));
    vec2 lp = gc - (ci + vec2(h1, h4));
    sum += flash * exp(-dot(lp, lp)/(rad*rad));
  }
  return sum * (0.0064/(rad*rad));
}
// the sky the water mirrors (same gradient idea as the sky dome), plus a soft sun glow
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uHorizon, uZenith, pow(y, 0.5));
  c = mix(c, uHorizon*1.08, exp(-y*18.0)*0.5);
  c += uSunCol * pow(max(dot(d, uSunDir), 0.0), 10.0) * 0.22 * uSunK;
  vec4 cloud=vgCloudRay(vWPos,d);
  c=mix(c,cloud.rgb*0.86,cloud.a);
  return c;
}
void main(){
  vec2 p = vRest;
  vec3 toCam = cameraPosition - vWPos; float dist = length(toCam); vec3 V = toCam / dist;
  float fp = max(length(dFdx(p)), length(dFdy(p)));
  float distant = max(smoothstep(0.06, 0.55, fp), smoothstep(28.0, 105.0, dist));
  // Keep long swells, depth colour and reflections at every distance. Fade only detail
  // that is smaller than a pixel or far enough to alias; nearby water uses the exact look.
  float fineDetail = 1.0-max(smoothstep(mix(250.0,70.0,uLite),mix(1000.0,260.0,uLite),dist),smoothstep(0.75,3.0,fp));
  vec2 dpdx=dFdx(p), dpdy=dFdy(p);
  float gustFine=0.5;
  if(fineDetail>0.001)gustFine=mix(0.5,vnoise(p*0.037),fineDetail);
  float gustN = vnoise(p*0.011-uSwellDir*uTime*.004)*0.7 + gustFine*0.3;
  float gust = mix(1.0, mix(0.6, 1.35, smoothstep(0.25, 0.75, gustN)), uGust);
#ifdef SEA
  vec4 shore=coastGround(p);
  float ground=shore.x,shoreValid=shore.y;
  float depth = uSeaLevel-ground;
  float shoreDistance=shore.z;
  vec2 shoreNormal=uSwellDir;
  vec4 surf=vec4(0.0);
  if(shoreValid>.001 && uShoreFoam>.001 && uSwellScale>.0001 && shoreDistance>= -6.0 && shoreDistance<=23.0){
    shoreNormal=coastNormal(p);
    surf=shoreSurf(p,shoreDistance,depth,shoreNormal,uTime,uStorm)*shoreValid*min(uShoreFoam,1.0);
  }
  // Preserve precise run-up between the 1 m geometry samples, as in the
  // original Super Water. The same analytic height owns clipping and colour.
  float surfaceH=vWPos.y+surf.x-vShoreHeight;
  // Only the dense continuous surface draws the near surf. The coarse ocean
  // uses the same material on the other side of this boundary.
  // Evaluate the ownership boundary on the same view ray for both meshes.
  // Different wave interpolation otherwise opens thin cracks at the seam.
  vec2 coverageP=p;
  if(abs(vWPos.y-cameraPosition.y)>.01)coverageP=cameraPosition.xz+(vWPos.xz-cameraPosition.xz)*(uSeaLevel-cameraPosition.y)/(vWPos.y-cameraPosition.y);
  float coastRange=length(coverageP-cameraPosition.xz),coverageDistance=64.0;
  if(uCoastSurface>.5 && coastRange<225.0)coverageDistance=coastGround(coverageP).z;
  bool localSurface=uCoastSurface>.5 && uShoreFoam>.001 && shoreValid>.999 && coverageDistance<22.0 && coverageDistance> -6.0 && coastRange<220.0;
#ifdef COASTAL
  if(!localSurface)discard;
#else
  if(localSurface)discard;
#endif
  // A disconnected below-sea-level hollow is not open ocean.
  // (only ground below sea level: dry beach above it still takes the wave run-up, else its front is cut into scallops)
  if(shoreValid>.99 && shore.w<.01 && shoreDistance< -1.0 && depth>0.0)discard;
  // The water's edge fades out over about a pixel instead of a hard cut, so coastlines are smooth lines, not pixel
  // staircases (user 2026-10-10). Near: the 8 m seabed map; farther out the coarse 32 m map (no surf, edge only).
  float fineWd = surfaceH-ground, fineEw = max(fwidth(fineWd),0.03);
  // under the land: stop before any wave texture is read
  if (shoreValid>0.99 && fineWd < -fineEw) discard;
  // fade over the last ~8 cm: the coarser ground triangles then cut water that is already almost clear (no jagged edge)
  float edgeA = shoreValid>0.0 ? smoothstep(-fineEw,fineEw+.08,fineWd) : 1.0;
  if (shoreValid<0.99 && uShoreFarRect.z>0.0){
    vec2 fuv=(p-uShoreFarRect.xy)*uShoreFarRect.zw;
    if(all(greaterThanEqual(fuv,vec2(0.0))) && all(lessThanEqual(fuv,vec2(1.0)))){
      float farWd = vWPos.y-(texture2D(tShoreFar,fuv).r*64.0-32.0+uSeaLevel), farEw = max(fwidth(farWd),0.05);
      vec2 frim=min(fuv,1.0-fuv);
      float farA = mix(1.0, smoothstep(-farEw,farEw,farWd), smoothstep(0.0,0.04,min(frim.x,frim.y)));
      edgeA = mix(farA, edgeA, shoreValid);
    }
  }
  vec4 a=texture2D(tFftS0,p/uFftL.x),b=texture2D(tFftS1,p/uFftL.y),c=vec4(0.0);
  if(fineDetail>0.001)c=textureGrad(tFftS2,p/uFftL.z,dpdx/uFftL.z,dpdy/uFftL.z)*fineDetail;
  vec2 g = a.xy + b.xy*gust + c.xy*gust*(1.0 - 0.5*uRain);
  float slopeVar=max(a.z-dot(a.xy,a.xy),0.0)+max(b.z-dot(b.xy,b.xy),0.0)+max(c.z-dot(c.xy,c.xy),0.0);
  float foamA=a.w,foamB=b.w;
  float bigH = texture2D(tFftD0, p/uFftL.x).y;
  // Super Water V3: only distant deep water receives warped, rotated copies.
  // Variance normalization keeps the far ocean as lively as the near FFT field
  // without changing the displaced mesh or the near-water look.
  float farDetile=smoothstep(120.0,400.0,dist)*smoothstep(12.0,30.0,depth)*(1.0-uLite);
  if(farDetile>.001){
    vec2 warp=(vec2(vnoise(p*.0027+vec2(5.3,17.1)),vnoise(p*.0021+vec2(91.7,2.6)))-.5)*190.0;
    vec2 qa=p+warp,qb=mat2(.97,.24,-.24,.97)*p*.87+vec2(37.0,91.0)+warp.yx*.73;
    vec4 fa0=texture2D(tFftS0,qa/uFftL.x),fb1=texture2D(tFftS1,qb/uFftL.y+.31);
    float m0=.25+.5*vnoise(p*.0031+vec2(3.0,7.0)),m1=.25+.5*vnoise(p*.0083+vec2(9.0,21.0));
    float k0=inversesqrt((1.0-m0)*(1.0-m0)+m0*m0),k1=inversesqrt((1.0-m1)*(1.0-m1)+m1*m1);
    float patches=.75+.3*vnoise(p*.0016+vec2(uTime*.004,5.0))+.2*vnoise(p*.0047-2.0);
    vec2 f0=mix(a.xy,fa0.xy,m0)*k0,f1=mix(b.xy,fb1.xy,m1)*k1;
    vec2 gFar=(f0+f1*gust+c.xy*gust*(1.0-.5*uRain))*patches;
    float farVar=max(mix(a.z,fa0.z,m0)*k0*k0-dot(f0,f0),0.0)+max(mix(b.z,fb1.z,m1)*k1*k1-dot(f1,f1),0.0)+max(c.z-dot(c.xy,c.xy),0.0);
    g=mix(g,gFar,farDetile);slopeVar=mix(slopeVar,farVar*patches*patches,farDetile);
    foamA=mix(foamA,mix(a.w,fa0.w,m0),farDetile);foamB=mix(foamB,mix(b.w,fb1.w,m1),farDetile);
    float farH=mix(bigH,texture2D(tFftD0,qb/uFftL.x).y,m0)*k0;
    bigH=mix(bigH,farH,farDetile);
  }
  g *= mix(1.0,mix(0.15,1.0,smoothstep(0.0,5.0,max(depth,0.0))),shoreValid);
  float fftFoam = 0.0;
  float onCrest = smoothstep(-0.3, 0.8, bigH);
  float breakZone = mix(1.0, smoothstep(0.35, 0.65, gustN), uGust);
  fftFoam = clamp((foamA + foamB*0.9*onCrest)*1.6, 0.0, 1.0)*breakZone*mix(1.0,smoothstep(2.0,9.0,depth),shoreValid);
#else
  float river = step(0.5,vWaterInfo.y);
  // River ripples drift with the current; short-fetch lake waves stay wind-driven.
  vec2 drift=vec2(0.0);
  if(river<0.5 && fineDetail>0.001)drift=vec2(vnoise(p*.008),vnoise(p*.008+17.0))*3.0*fineDetail;
  vec2 inlandP = p + drift*(1.0-river) - vWaterInfo.zw*uTime*0.65*river;
  vec2 ipdx=dFdx(inlandP),ipdy=dFdy(inlandP);
  vec4 ia,ib,ic=vec4(0.0);
  if (river > 0.5) {
    ia=texture2D(tRiverS0,inlandP/uRiverL.x);ib=texture2D(tRiverS1,inlandP/uRiverL.y);
    if(fineDetail>0.001)ic=textureGrad(tRiverS2,inlandP/uRiverL.z,ipdx/uRiverL.z,ipdy/uRiverL.z)*fineDetail;
  } else {
    ia=texture2D(tLakeS0,inlandP/uLakeL.x);ib=texture2D(tLakeS1,inlandP/uLakeL.y);
    if(fineDetail>0.001)ic=textureGrad(tLakeS2,inlandP/uLakeL.z,ipdx/uLakeL.z,ipdy/uLakeL.z)*fineDetail;
  }
  float depth = max(vWaterInfo.x,0.0);
  float inlandGust=mix(1.0,mix(0.7,1.2,gustN),mix(uLakeGust,uRiverGust,river));
  vec2 lakeSlope=ia.xy*0.5+ib.xy*0.65+ic.xy*0.22;
  lakeSlope*=mix(0.4,0.85,uStorm);
  // Small irregular wind ripples keep a calm lake from becoming a glass sheet.
  vec2 wind=vec2(0.864,0.503),crossWind=vec2(-0.503,0.864);
  if(fineDetail>0.001){
    lakeSlope+=wind*sin(dot(p,wind)*2.3+vnoise(p*0.12)*4.0-uTime*1.7)*0.018*fineDetail;
    lakeSlope+=crossWind*sin(dot(p,crossWind)*3.7+vnoise(p*0.09)*3.0-uTime*1.1)*0.009*fineDetail;
  }
  vec2 g = mix(lakeSlope,ia.xy+ib.xy+ic.xy,river)*smoothstep(0.0,0.8,depth)*inlandGust;
  float fftFoam = clamp((ia.w+ib.w)*0.7,0.0,1.0)*uStorm;
  float slopeVar=0.0;
#endif
  // Brief impact rings, computed on the surface: no extra particles or draw calls.
  float rainImpact=0.0;
  if(uRain*uRainDetail>0.01 && dist<140.0){
    vec2 cell=floor(p*0.55),local=fract(p*0.55);
    float seed=hash12(cell);
    if(seed<uRainDetail){
    vec2 center=vec2(0.25)+0.5*vec2(seed,fract(seed*19.37));
    vec2 delta=local-center;
    float r=length(delta),age=fract(uTime*1.4+seed*13.0);
    float ring=r-age*0.24;
    float pulse=cos(ring*110.0)*exp(-abs(ring)*65.0)*(1.0-age)*smoothstep(0.0,0.05,age);
    float coverage=uRain*(1.0-smoothstep(65.0,140.0,dist))*smoothstep(0.0,0.2,depth);
    g+=delta/max(r,0.005)*pulse*0.1*coverage;
    rainImpact=max(0.0,pulse)*coverage;
    }
  }
  #ifndef SEA
  vec4 surf=vec4(0.0);
#endif
  vec2 gBase=g;
#ifdef SEA
  {
    float dhdx=dFdx(surf.x),dhdy=dFdy(surf.x),det=dpdx.x*dpdy.y-dpdx.y*dpdy.x;
    if(abs(det)>max(1e-10,length(dpdx)*length(dpdy)*0.0001))
      g+=clamp(vec2(dhdx*dpdy.y-dhdy*dpdx.y,dhdy*dpdx.x-dhdx*dpdy.x)/det,vec2(-0.6),vec2(0.6))*(1.0-smoothstep(0.6,2.5,fp));
  }
#endif
  vec3 N = normalize(vec3(-g.x, 1.0, -g.y));

  // ---- water body: aqua mid-sea to navy; rivers and lakes carry their own depth colours
#ifdef SEA
  vec3 deepBody = mix(uMid,uDeep,0.62+0.25*vnoise(p*0.004));
  // shallows: clear turquoise over the sand, then the usual aqua to deep blue (was a milky grey-blue, user 2026-10-10)
  vec3 turq = vec3(0.02,0.40,0.50);   // measured from the 15 coast pictures (#17a1c3 average)
  // Super Water V3 depth ramp: pale aqua over the sand, teal, then navy; the open sea keeps its own blend
  float rampD=max(depth,0.0)/uClarity;
  vec3 rampBody=mix(uShallow,uMid,smoothstep(0.15,1.6,rampD));
  rampBody=mix(rampBody,uDeep,smoothstep(1.2,5.5,rampD));
  vec3 body = mix(deepBody,rampBody,shoreValid);
  body = mix(body,uFar,smoothstep(6.0,12.0,depth)*uFarOn);
  // Super Water V3 reef/weed variation: warped patches begin below the wash,
  // so the last metre of beach stays clean and the pattern never forms rows.
  vec2 reefQ=mat2(.8,.6,-.6,.8)*p+(vec2(vnoise(p*.02),vnoise(p*.02+7.0))-.5)*30.0;
  float reefN=vnoise(reefQ*.045+11.0)*.6+vnoise(reefQ*.13-4.0)*.28+vnoise(p*.41)*.12;
  float reef=uReef*smoothstep(.56,.74,reefN)*smoothstep(1.2,3.5,depth)*(1.0-smoothstep(10.0,14.0,depth))*shoreValid;
  body*=mix(vec3(1.0),uReefCol,reef*.48);
#else
  vec3 shallow = mix(uLakeMid,uRiverMid,river), deep = mix(uLakeDeep,uRiverDeep,river);
  vec3 surfaceShallow = mix(uLakeShallow,uRiverShallow,river);
  vec3 body = mix(mix(surfaceShallow,shallow,smoothstep(0.1,1.2,depth)),deep,1.0-exp(-depth/(3.5*uClarity)))*uTint;
#endif
  body *= uBodyTint;
  vec3 cloudShade=vgCloudShade(p);
  body *= cloudShade;
  body = mix(body, vec3(0.035, 0.085, 0.095), uGloom*0.6);
  vec2 lxz = normalize(uSunDir.xz + vec2(1e-4));
  float face = dot(N.xz, lxz)*0.8;
  body *= uWaterLight * clamp(1.0 + face, mix(0.75, 0.56, distant), mix(1.3, 1.48, distant));
  float paintedLake = 0.0;
#ifndef SEA
  paintedLake = (1.0-river)*float(length(p-uSavannaLake.xy)<uSavannaLake.w && abs(vWPos.y-uSavannaLake.z)<.85);
  if (paintedLake>.5) {
    // Flat toon blue, a lighter band at the edge (owner 2026-11-21: the dark teal read as a grey-green stain; was
    // .113,.293,.308 -> .025,.137,.165 over 0-2.65 m). Linear colours: #5bbbe0 at the edge, #2f8fd0 over the rest.
    vec3 tint=mix(vec3(.104,.505,.752),vec3(.024,.280,.639),smoothstep(.2,.75,depth));
    // Broad reflections break into short, wind-driven highlights that thin with distance.
    float swell=dot(p,vec2(.28,-.89))-.47*uTime;
    float wind=dot(p,vec2(.61,.33))+.37*uTime;
    float phase=2.35*swell+1.25*sin(wind)+.63*sin(1.06*wind+1.32*swell);
    float shimmer=.7*sin(phase)+.3*sin(1.88*phase+.6*cos(wind));
    float breaks=smoothstep(.18,.78,vnoise(p*.31+vec2(0.0,.035*uTime)));
    float crease=smoothstep(.43,.97,shimmer)*breaks*(1.0-smoothstep(.6,2.5,fwidth(phase)));
    // only half the time-of-day water tint: a warm evening tint turned the blue grey-brown
    body=(tint*(1.0+.065*sin(swell+sin(wind)))+vec3(.041,.079,.073)*crease)*mix(vec3(1.0),uBodyTint,.5)*uWaterLight;
    N=normalize(N+vec3(.022,-.002,-.033)*cos(phase)*breaks);
    body*=mix(vec3(1.0),cloudShade,.46);
    body=mix(body,vec3(.027,.059,.074),uGloom*.48);
  }
#endif
#ifdef SEA
  // Looking down through the shallow shelf needs enough water colour to
  // avoid washing the sand into a broad cream band. Low views keep clear run-up.
  float overhead=smoothstep(.45,.85,V.y);
  float absorptionDistance=mix(.8,.22,overhead)*uClarity;
  float bodyA = mix(1.0,clamp(.10+.90*(1.0-exp(-max(fineWd,0.0)/absorptionDistance)),.10,1.0),shoreValid);
  float filmOptics=smoothstep(.015,.45,max(fineWd,0.0))*smoothstep(.02,.8,max(depth,0.0));
  // Light through the thin shore-facing side of a crest, adapted from Pro.
  vec2 shoreSlope=g-gBase;
  float transmit=smoothstep(.06,.5,dot(shoreSlope,shoreNormal))*smoothstep(.02,.32,max(surf.y,surf.x));
  vec3 transmitted=mix(turq,vec3(.20,.62,.43),.42)*(uWaterLight+uSunCol*max(uSunDir.y,0.0)*.22);
  body=mix(body,transmitted,transmit*.28*filmOptics);
#else
  float bodyA = clamp(1.0-exp(-max(depth,0.08)/(1.2*uClarity)),0.12,0.98);
  if (paintedLake>.5) bodyA=.90*(1.0-exp(-max(0.0,depth)*7.0));
#endif
  bodyA = mix(bodyA,1.0,uOpacity);   // opaque mode (editor): the surface covers the seabed

  // ---- reflection of the sky, strongest at grazing angles
  vec3 R = reflect(-V, N);
  vec3 refl = skyCol(R) * mix(1.0, 0.55, uGloom);
#ifndef SEA
  if(river<0.5 && uSkyReflection<0.5 && uLakeReflectValid>0.5 && abs(vWPos.y-uLakeReflectLevel)<0.6){
    vec4 projected=uLakeReflectMatrix*vec4(vWPos,1.0);
    vec2 uv=projected.xy/max(projected.w,0.001)+N.xz*0.014;
    if(projected.w>0.0 && all(greaterThan(uv,vec2(0.0))) && all(lessThan(uv,vec2(1.0)))){
      // painted mirror: only animals are drawn into it (alpha 0 elsewhere, so the sky shows), colours in flat brush steps
      vec4 rt=texture2D(tLakeReflect,uv);
      vec3 painted=floor(rt.rgb*6.0+0.5)/6.0;
      refl=mix(refl,painted,rt.a*0.85);
    }
  }
#endif
  refl = mix(refl, body*0.9, 1.0-smoothstep(-0.12,0.0,R.y));
  if(uRain>0.01) refl = mix(refl, mix(uHorizon, uZenith, 0.35)*0.85, uRain*0.6);
  // surf tilt lights the crests but does not make the beach water mirror-like (that drew solid cyan specks)
  float cosT = max(dot(normalize(vec3(-gBase.x,1.0,-gBase.y)), V), 0.0);
  float F = clamp((0.025+0.975*pow(1.0-cosT,5.0))*uReflMul,0.0,0.92);
#ifdef SEA
  // Millimetres of wash do not become an opaque blue sky mirror.
  F*=mix(1.0,filmOptics,shoreValid);
#endif
#ifndef SEA
  F*=mix(uLakeReflection,1.0,river);
  if (paintedLake>.5) F=clamp(F+.27*pow(1.0-cosT,2.0),0.0,.38)*smoothstep(0.0,.11,depth);   // max .51 -> .38: the pale sky washed the blue out
#endif

  // ---- sun glitter: small sharp glints near, a broad path far
  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  float slopeVariance = dot(dFdx(N), dFdx(N)) + dot(dFdy(N), dFdy(N));
  float shin = min(mix(520.0, 100.0, smoothstep(25.0, 500.0, dist)), 2.0/max(slopeVariance*2.0+slopeVar*2.0*distant, 0.002));
  shin = max(shin, mix(2500.0, 120.0, distant));
  // Fast integrates subpixel sunlight rather than scattering pinpricks.
  shin=min(shin,mix(2500.0,520.0,uLite));
  float glit = pow(nh, shin)*shin*0.009*mix(1.0, 0.035, distant)*mix(0.35, 1.0, distant);
  float sheen = pow(nh, 40.0)*0.015*mix(1.0, 0.18, distant);
  // Super Water V3 GGX lobe supplies the broad, physically-shaped sun path;
  // the existing integrated glints remain for the stylized close sparkle.
  float rough=uRough+.2*smoothstep(40.0,3000.0,dist)+uRain*.12;
  float a2=rough*rough,dd=nh*nh*(a2-1.0)+1.0;
  float ggx=min(a2/(3.14159*dd*dd),22.0)*F*max(dot(N,uSunDir),0.0)*.025;
  vec3 spec = uSunCol*(glit + sheen + ggx)*uSpecMul*uSunK*step(0.0, uSunDir.y);
  float hot = max(spec.r, max(spec.g, spec.b));
  spec /= 1.0 + max(hot - 0.35, 0.0)/0.55;
#ifdef SEA
  // sparkles where sunlight lands on the sea (none in cloud shadow, fading out by ~220 m)
  if(dist<mix(220.0,110.0,uLite) && uSunDir.y>0.0){
    vec2 need = -H.xz/max(H.y,0.05) + N.xz/max(N.y,0.05);
    if(dot(need,need)<1.3){
      float lvl=log2(max(fp*6.0/0.09,1.0)),l0=floor(lvl),lf=lvl-l0,c0=0.09*exp2(l0);
      float sp=mix(sparkleAt(p,c0,need,fp/c0,uTime),sparkleAt(p+3.7,c0*2.0,need,fp/(c0*2.0),uTime),lf);
      sp*=(1.0-smoothstep(90.0,220.0,dist))*(1.0-distant)*0.5;
      spec+=uSunCol*sp*uSpecMul*uSunK;
    }
  }
#endif
  spec *= smoothstep(0.62, 1.0, cloudShade.r);   // no sun glints inside cloud shadows
  spec *= 1.0 - 0.85*uRain;
#ifndef SEA
  spec*=mix(0.45,0.75,river);
#endif

  // ---- whitecaps: torn lace where crests fold over, drawn out into streaks
  float froth = 0.0,foamLighting=1.0;
  if (fftFoam > 0.01){
    vec2 wd = vec2(0.864, 0.503);
    vec2 q = vec2(dot(p, wd)*0.45, dot(p, vec2(-wd.y, wd.x)));
    // The existing far-water shading already converges to 0.5 lace. Avoid evaluating
    // three noise octaves once that mix is complete, and average subpixel bubble detail.
    float laceW=0.5;
    float tt=uTime;
    if(distant<0.999)laceW=mix(vnoise(q*0.9+vec2(tt*0.04,0.0))*0.4+vnoise(q*3.1-vec2(tt*0.07,0.0))*0.35+vnoise(q*9.0+vec2(0.0,tt*0.1))*0.25,0.5,distant);
    // fresh foam fills a torn patch; old foam only survives on the noise ridges
    float cover = fftFoam*1.2 - (1.0 - laceW)*0.85;
    float bubbles=0.775;
    if(fineDetail>0.001)bubbles=mix(0.775,0.55+0.45*vnoise(q*14.0+vec2(tt*0.2,0.0)),fineDetail);
    froth = smoothstep(0.0, 0.4, cover)*bubbles*mix(0.8, 0.5, distant);
  }
#ifdef SEA
  if(max(surf.y,max(surf.z,surf.w))>.002){
    // Foam is restricted to a breaking front or brief shore wash. Its fine
    // bubbles fade with pixel size; there is no all-shallows foam floor.
    // Use two repeating flow phases. Cross-fading prevents the UVs stretching
    // forever around curved coasts; world-space lace moves shoreward with surf.
    float flow=fract(uTime/8.0),flowB=fract(uTime/8.0+.5);
    vec2 uvA=(p+shoreNormal*flow*2.6)/28.0;
    vec2 uvB=(p+shoreNormal*flowB*2.6)/28.0+vec2(.37,.19);
    vec2 foamDx=dpdx/28.0,foamDy=dpdy/28.0;
    vec3 foamA=textureGrad(tShoreFoam,uvA,foamDx,foamDy).rgb;
    vec3 foamB=textureGrad(tShoreFoam,uvB,foamDx,foamDy).rgb;
    vec3 foam=mix(foamA,foamB,abs(flow-.5)*2.0);
    // Break complete cells into turbulent branches and vary the fresh cap.
    float lace=max(foam.r*smoothstep(.21,.59,foam.b),foam.g*.64);
    lace*=.35+.65*foam.b;
    float cap=surf.y*(.45+1.0*foam.b);
    float trail=surf.z*(.06+.98*lace+.14*foam.g*foam.b);
    float wash=surf.w*(.2+.7*lace);
    // white lace on the leading edge of the run-up sheet, where the water is only centimetres deep
    wash+=surf.w*smoothstep(.0,.02,fineWd)*(1.0-smoothstep(.05,.14,fineWd))*(.45+.5*lace);
    // Super Water V3 tears the band into patches (lace + slow breakup), so no continuous white line
    float breakup=vnoise(p*.11+vec2(uTime*.035,0.0));
    float cover=smoothstep(.3,.62,lace*.75+foam.b*.25+breakup*.3);
    float shoreFroth=clamp((cap+trail)*cover+wash,0.0,.94);
    froth=max(froth,shoreFroth);
    // Reuse the filtered foam samples as shallow bubble relief. Broad diffuse
    // light keeps aerated water soft rather than giving it the water's glints.
    float foamHeight=(foam.b*.026+foam.g*.012)*shoreFroth;
    float fx=dFdx(foamHeight),fy=dFdy(foamHeight);
    float determinant=dpdx.x*dpdy.y-dpdx.y*dpdy.x;
    vec2 bubbleSlope=vec2(0.0);
    if(abs(determinant)>max(1e-10,length(dpdx)*length(dpdy)*.0001))
      bubbleSlope=clamp(vec2(fx*dpdy.y-fy*dpdx.y,fy*dpdx.x-fx*dpdy.x)/determinant,vec2(-.35),vec2(.35));
    bubbleSlope*=1.0-smoothstep(.08,.5,fp);
    vec3 foamNormal=normalize(vec3(-bubbleSlope.x,1.0,-bubbleSlope.y));
    foamLighting=mix(1.0,.84+.20*max(dot(foamNormal,uSunDir),0.0),uSunK);

  }
#endif
  // foam takes its light from the scene (time of day + a little sun); a heavy sky washes it to grey
  vec3 frothLit = vec3(uWaterLight*1.05) + uSunCol*max(uSunDir.y,0.0)*0.06*uSunK;
  vec3 frothCol = vec3(0.95, 0.97, 1.0) * foamLighting * uBodyTint * mix(frothLit, vec3(0.8), uGloom*0.7) * mix(vec3(1.0), cloudShade, 0.6);

  // ---- combine (premultiplied alpha)
  vec3 col = body*bodyA*(1.0 - F) + refl*F + spec*(1.0 - froth);
  col+=vec3(0.065,0.075,0.085)*rainImpact*uWaterLight*bodyA*(1.0-froth);
  float alpha = bodyA*(1.0 - F) + F;
  col = mix(col, frothCol, froth); alpha = mix(alpha, 1.0, froth);
  // ---- Toon Stylized look (Super Water V3): flat light bands, cellular surface pattern, crisp foam edge. Same waves, crests and shore wash.
  if(uStyle>0.5 && paintedLake<.5){
#ifdef SEA
    vec3 tS=uShallow,tM=uMid,tD=uDeep,tF=uFar;
#else
    vec3 tS=mix(uLakeShallow,uRiverShallow,river),tM=mix(uLakeMid,uRiverMid,river),tD=mix(uLakeDeep,uRiverDeep,river),tF=mix(uLakeFar,uRiverFar,river);
#endif
    float cd=max(depth,0.0);
    vec3 tint=mix(tS,tM,smoothstep(0.12,2.0,cd));
    tint=mix(tint,tD,smoothstep(2.0,6.0,cd));
    tint=mix(tint,tF,smoothstep(6.0,12.0,cd));
    float tl=clamp(dot(N,normalize(uSunDir))*0.5+0.5,0.0,1.0);
    float tsteps=max(uToonBands-1.0,1.0),band=0.0,taa=max(fwidth(tl),0.005);
    for(int i=1;i<6;i++){float th=float(i)/(tsteps+1.0);if(float(i)<=tsteps)band+=smoothstep(th-taa,th+taa,tl)/tsteps;}
    tint*=uBodyTint*uWaterLight*mix(1.0,mix(0.55,1.2,band),uToonContrast);
    tint*=cloudShade;
    vec2 tdrift=vec2(uTime*0.016,-uTime*0.011);
#ifndef SEA
    tdrift*=1.0-river;
#endif
    vec2 tmask=texture2D(tToonMask,vRest*0.026*uToonScale+tdrift).rg;
    float lineAA=max(fwidth(tmask.r),0.015);
    float tlace=1.0-smoothstep(0.11-lineAA,0.11+lineAA,tmask.r);
    float tfine=1.0-smoothstep(0.14,0.5,fp*uToonScale);
    float tlines=tlace*uToonPattern*tfine*(0.35+0.65*smoothstep(0.1,0.8,tmask.g));
    tint=mix(tint,tS*uWaterLight*1.1,tlines*0.65);
    float tw=mix(0.18,0.025,uToonFoam)+max(fwidth(froth),0.005);
    float tfoam=smoothstep(0.2-tw,0.2+tw,froth);
    float tfres=pow(1.0-max(dot(N,V),0.0),4.0)*0.18*uReflMul;
    tint=mix(tint,refl,clamp(tfres,0.0,0.35));
    float thl=smoothstep(0.965-max(fwidth(tl),0.005),0.98,max(dot(N,normalize(uSunDir+V)),0.0));
    tint+=uSunCol*thl*0.08*uSpecMul*uSunK*(1.0-uRain);
    tint=mix(tint,frothCol,tfoam);
    float ta=mix(0.9,1.0,max(uOpacity,tfoam));
#ifndef SEA
    ta*=smoothstep(0.0,0.06,depth);
#endif
    col=tint*ta; alpha=ta;
  }
#ifdef SEA
  col *= edgeA; alpha *= edgeA;   // premultiplied: the soft coastline fade
  // Tone mapping and sRGB conversion require straight colour. Applying them
  // to premultiplied RGB brightens translucent water into a milky coastal band.
  col /= max(alpha,.0001);
#else
  if (paintedLake>.5) col /= max(alpha,.0001);
#endif
  // phone GPUs (low precision): a sun glint could come out huge or broken and glow as white blobs and streaks over far
  // ponds and rivers (owner 2026-11-16 Savanna painted); hold the water colour to a sane range
  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  col = clamp(col, 0.0, 1.5);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#ifdef USE_FOG
  #include <fog_fragment>
  gl_FragColor.a = mix(gl_FragColor.a, 1.0, fogFactor);
#endif
#ifdef SEA
  gl_FragColor.rgb *= gl_FragColor.a;
#else
  if (paintedLake>.5) gl_FragColor.rgb *= gl_FragColor.a;
#endif
}`;

const toonMask = createToonMask();
U.tToonMask.value = toonMask;

function makeMaterial(sea) {
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  Object.assign(uniforms, U, CLOUD_LOOK, CLOUD_SHADOW, { vgFogA: { value: FOG_A }, vgFogB: { value: FOG_B }, vgFogC: { value: FOG_C } });
  const m = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERT, fragmentShader: FRAG, fog: true, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    side: THREE.DoubleSide, vertexColors: !sea, defines: sea ? { SEA: 1 } : {},
  });
  if (!sea) { m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; }
  m.defaultAttributeValues.aWaterInfo = [4,0,0,1];
  m.defaultAttributeValues.aWaveStep = [4,4];
  return m;
}
// shared by every river / lake / old-style water piece
export const flatWater = makeMaterial(false);

// Sea mesh: ~0.5 m between points around the camera, growing to hundreds of metres far out.
const seaCoordinate = (u, half, a) => Math.sign(u)*half*(a*Math.abs(u) + (1 - a)*Math.abs(u)**5);
function seaStep(u, seg, half, a) {
  const step = 2/seg, c = seaCoordinate(u, half, a);
  return Math.max(Math.abs(c - seaCoordinate(Math.max(-1, u - step), half, a)), Math.abs(seaCoordinate(Math.min(1, u + step), half, a) - c));
}
function seaGeometry(seg = 192, half = 3000, a = 0.0215) {
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg), pos = geo.attributes.position;
  const step = new Float32Array(pos.count*2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    step[i*2] = seaStep(x, seg, half, a); step[i*2+1] = seaStep(y, seg, half, a);
    pos.setXY(i, seaCoordinate(x, half, a), seaCoordinate(y, half, a));
  }
  geo.setAttribute('aWaveStep', new THREE.BufferAttribute(step, 2));
  geo.rotateX(-Math.PI/2);
  return geo;
}
function outerGeometry(inner, outer) {
  const I = [[-inner, -inner], [inner, -inner], [inner, inner], [-inner, inner]], O = [[-outer, -outer], [outer, -outer], [outer, outer], [-outer, outer]];
  const pos = [];
  for (let k = 0; k < 4; k++) { const n = (k + 1)%4;
    for (const [x, z] of [O[k], I[n], O[n], O[k], I[k], I[n]]) pos.push(x, 0, z); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWaveStep', new THREE.Float32BufferAttribute(new Array(pos.length/3*2).fill(60000), 2));
  return g;
}

// Hysteresis prevents a camera near a distance boundary from changing cadence every
// frame. These distances are conservative lower bounds to visible water, not land queries.
function waterLODLevel(distance, previous = 0) {
  if(previous===2)return distance<1300?(distance<450?0:1):2;
  if(previous===1)return distance>1600?2:distance<450?0:1;
  return distance>1600?2:distance>600?1:0;
}
function waterLODHz(baseHz, level) {
  return level===0?baseHz:Math.min(baseHz,level===1?15:8);
}

export function createSuperWater(renderer, scene, seaLevel = 0) {
  const fft = createFFTOcean(renderer, { uStorm: U.uStorm }, { size: 128 });
  const ffts = { ocean: fft, lake: createFFTOcean(renderer,{uStorm:U.uStorm},{size:64,profile:'lake'}), river: createFFTOcean(renderer,{uStorm:U.uStorm},{size:64,profile:'river'}) };
  U.uSeaLevel.value = seaLevel;
  const mat = makeMaterial(true);
  const mesh = new THREE.Mesh(seaGeometry(qualityFor('balanced').seaSegments), mat);
  mesh.frustumCulled = false; mesh.renderOrder = 2;
  const outer = new THREE.Mesh(outerGeometry(3000, 90000), mat); outer.frustumCulled = false; mesh.add(outer);
  mesh.position.y = seaLevel + 0.06;
  scene.add(mesh);
  const breakers=createShoreBreakers(scene,U,mat);
  mesh.add(breakers.group); // lake reflection hides this sea root, including surf
  let lastT = -1, baseStorm = 0, extraStorm = 0;
  const simState = { ran: false }; // true on frames where a wave simulation was redrawn
  let qualityMode='balanced',quality=qualityFor(qualityMode),requestedDetail=128;
  const frustum=new THREE.Frustum(),projection=new THREE.Matrix4();
  const active={lake:false,river:false};
  const nearest={lake:Infinity,river:Infinity},lod={ocean:0,lake:0,river:0};
  const waterCenter=new THREE.Vector3();
  const applyDetail=()=>{
    const n=Math.min(requestedDetail,quality.oceanN),inland=Math.min(requestedDetail,quality.inlandN);
    const changed=fft.size!==n||ffts.lake.size!==inland||ffts.river.size!==inland;
    fft.setSize(n);
    for(const type of ['lake','river'])ffts[type].setSize(inland);
    if(changed)lastT=-1;
  };
  const applyStorm = () => { U.uStorm.value = Math.min(1, baseStorm + extraStorm); };
  return {
    simState,
    mesh, fft, ffts, breakers, uniforms: U,
    get quality(){return qualityMode;},get active(){return active;},
    setDetail(n){requestedDetail=n;applyDetail();},
    setQuality(mode){
      if(mode===qualityMode)return;
      qualityMode=mode;quality=qualityFor(mode);applyDetail();lastT=-1;
      U.uRainDetail.value=quality.rainRipples;U.uLite.value=mode==='fast'?1:0;
      breakers.setQuality(mode);
      mesh.geometry.dispose();mesh.geometry=seaGeometry(quality.seaSegments);
    },
    // call every frame with the water clock (seconds) and the camera
    update(t, camera, skipOcean = false) {
      U.uSwellScale.value=Math.max(0,fft.sea.scale/1.3);U.uSwellSize.value=fft.sea.size;
      U.uSwellDir.value.set(Math.cos(fft.sea.windAngle),Math.sin(fft.sea.windAngle));
      mesh.position.x = Math.round(camera.position.x*2)/2; mesh.position.z = Math.round(camera.position.z*2)/2;
      U.uTime.value = t;
      breakers.group.position.set(-mesh.position.x,-mesh.position.y,-mesh.position.z);
      if(skipOcean){breakers.group.visible=false;U.uCoastSurface.value=0;}else breakers.update(camera);
      const initial=lastT<0;
      lod.ocean=waterLODLevel(Math.abs(camera.position.y-seaLevel),lod.ocean);
      const oceanHz=waterLODHz(quality.oceanHz,lod.ocean);
      const oceanT=Math.max(lastT,Math.floor(t*oceanHz)/oceanHz);
      let simRan = oceanT !== lastT;
      if(!skipOcean){fft.update(oceanT, Math.min(Math.max(oceanT - lastT, 0), 0.2));lastT=oceanT;}else simRan=false;
      simState.oceanHz=oceanHz;
      for (let c = 0; c < 3; c++) { U['tFftD' + c].value = fft.disp[c]; U['tFftS' + c].value = fft.slope[c]; }
      U.uFftN.value = fft.size;
      active.lake=active.river=false;
      nearest.lake=nearest.river=Infinity;
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(projection);
      scene.traverseVisible(o=>{
        if(!o.isMesh || o.material!==flatWater || !frustum.intersectsObject(o))return;
        if(o.userData.waterKinds==null){
          const a=o.geometry.attributes.aWaterInfo;let bits=0;
          if(!a)bits=1;
          else for(let j=0;j<a.count&&bits!==3;j++)bits|=a.getY(j)>.5?2:1;
          o.userData.waterKinds=bits;
        }
        const sphere=o.geometry.boundingSphere;
        waterCenter.copy(sphere.center).applyMatrix4(o.matrixWorld);
        const lowerDistance=Math.max(0,waterCenter.distanceTo(camera.position)-sphere.radius*o.matrixWorld.getMaxScaleOnAxis());
        if(o.userData.waterKinds&1){active.lake=true;nearest.lake=Math.min(nearest.lake,lowerDistance);}
        if(o.userData.waterKinds&2){active.river=true;nearest.river=Math.min(nearest.river,lowerDistance);}
      });
      for (const type of ['lake','river']) {
        const f = ffts[type];
        // lake and river steps are shifted by different fractions of a step so the three simulations land on different frames
        lod[type]=waterLODLevel(nearest[type],lod[type]);
        const inlandHz=waterLODHz(quality.inlandHz,lod[type]);
        const shift = (type === 'lake' ? .25 : .75) / inlandHz;
        const inlandT = Math.max(f.stepT??-Infinity,Math.floor((t + shift) * inlandHz) / inlandHz);
        if (initial || active[type]) { if (inlandT !== f.stepT) simRan = true; f.stepT = inlandT; f.update(inlandT, 1/inlandHz); }
        simState[type+'Hz']=inlandHz;
        const prefix = type === 'lake' ? 'Lake' : 'River';
        U['u'+prefix+'L'].value.set(...CASCADES.map(v=>v*f.sea.size));
        for (let c=0;c<3;c++) U['t'+prefix+'S'+c].value=f.slope[c];
      }
      simState.ran = simRan;
    },
    // water editor: extra roughness on top of the weather (0..1)
    setStormExtra(v) { extraStorm = v; applyStorm(); },
    setDay(t, sunDir, weather = 'clear') {
      U.uZenith.value.set(t.top); U.uHorizon.value.set(t.fog);
      U.uSunCol.value.set(t.sun); U.uSunDir.value.copy(sunDir);
      const dull = weather === 'rain' || weather === 'overcast' ? 0.15 : weather === 'mist' ? 0.5 : 1;
      U.uSunK.value = dull*THREE.MathUtils.smoothstep(sunDir.y, -0.05, 0.08);
      U.uWaterLight.value = (0.2 + 0.8*THREE.MathUtils.clamp(sunDir.y*3 + 0.25, 0, 1))*(dull < 1 ? 0.8 : 1);
      U.uGloom.value = weather === 'rain' || weather === 'overcast' ? 1 : weather === 'mist' ? 0.4 : 0;
      baseStorm = weather === 'rain' ? 0.5 : weather === 'overcast' ? 0.25 : 0; applyStorm();
      U.uRain.value = weather === 'rain' ? 1 : 0;
      if (t.superLook) {
        const L=t.superLook;
        U.uBodyTint.value.setRGB(...L.water,THREE.SRGBColorSpace);
        U.uWaterLight.value = 0.36+(1-L.night)*0.64;   // night floor .12 -> .36 (user: night needs more light)
        U.uSunK.value = L.spec * (L.sunOn+L.moonOn*0.35);
        U.uGloom.value = L.gloom;
      } else U.uBodyTint.value.set('white');
      // Savanna 2 night: Night look slider "Water brightness" (editor.js passes it in t only at night)
      if (t.nightWater !== undefined) U.uWaterLight.value *= t.nightWater;
    },
  };
}
