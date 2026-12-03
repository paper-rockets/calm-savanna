// Ground material for the chunks: the toon look + the same grain pictures the village ground uses
// (grass, rock, sand), picked per point by a 3-number weight stored on every vertex ("mix").
// Fields get crop rows / furrows near the camera (direction + strength stored per vertex in "aField").
// The grain fades out with distance, so far land stays calm and cheap.
import * as THREE from 'three';
import { SHORE_WAVES_GLSL } from './super-water/shore-waves.js';
import { SAND_GLSL,SAND_UNIFORMS } from '../sand-surface.js';
import { DETAIL, GRAIN, RELIEF, WEATHERING, TINT_MEAN, LAYER } from '../toon.js';
import { RELIEF_NORMAL_GLSL, APPLY_RELIEF_GLSL } from '../toon-relief.js';
import { PAINTED_MEADOW_GLSL, MEADOW_UNIFORM } from '../painted-meadow.js';
import { CLOUD_SHADOW, CLOUD_SHADOW_GLSL } from '../cloud-shadow.js';
import { GROUND_ATLAS, GROUND_ATLAS_GLSL, AERIAL_NOISE, AERIAL_DETAIL_GLSL } from './aerial-look.js';
import { NEAR_ATLAS, NEAR_ATLAS_GLSL } from './near-atlas.js';
import { GROUND_LOOK, GROUND_LOOK_GLSL } from './ground-look.js';
import { PAINTED_DAY } from '../painted-bounce.js';
import { CROPS_NEW, CROP_UNIFORMS, CROP_GLSL } from './crop-look.js';
import { CROP_PAINT_UNIFORMS, CROP_PAINT_GLSL } from './crop-paint.js';
import { valleyGroundDepth } from './valley-ground.js';


// painted rock types (Codex cliff pictures): limestone low, sandstone in inland regions, granite high, slate in rare regions
export const SHORE_SAND_GLSL=SHORE_WAVES_GLSL+`
uniform sampler2D tShoreDetail,tShoreFlow,tShoreFoam;
uniform vec4 uShoreDetailRect;
uniform float uTime,uStorm,uShoreWet,uShoreFoam;
vec2 vgMovingWetSand(vec3 p){
 if(uShoreWet<.5||p.y<0.0||p.y>.7||uShoreDetailRect.z<=0.0)return vec2(0.0);
 vec2 uv=(p.xz-uShoreDetailRect.xy)*uShoreDetailRect.zw;
 if(any(lessThan(uv,vec2(0.0)))||any(greaterThan(uv,vec2(1.0))))return vec2(0.0);
 vec4 coast=texture2D(tShoreDetail,uv);
 float sd=coast.g*128.0-64.0;
 if(sd< -6.0||sd>3.5)return vec2(0.0);
 vec4 variation=textureLod(tSurfVariation,p.xz/310.0,0.0);
 vec2 phase=swellPhase(p.xz,0.0,variation,uTime,uStorm);
 vec2 sets=smoothstep(vec2(.22),vec2(.78),.5+.5*sin(vec2(uTime*.16,uTime*.117)+variation.ba*12.0));
 // Recently washed sand stays dark during drainage. No repeated full surf
 // evaluations are needed to look back several seconds along each train.
 vec2 memory=(1.0-smoothstep(vec2(.10),vec2(.78),fract(phase+.045)))*sets;
 float amount=min(uShoreFoam,1.0);
 float reach=max(memory.x,memory.y*.55)*min(uSwellScale,2.0)*(.38+.18*uStorm)*amount;
 float wet=smoothstep(p.y-.12,p.y+.14,reach)*(1.0-smoothstep(5.0,6.0,-sd));
 vec2 normalSea=texture2D(tShoreFlow,uv).rg*2.0-1.0;
 normalSea=length(normalSea)>.1?normalize(normalSea):uSwellDir;
 vec4 surf=shoreSurf(p.xz,sd,-p.y,normalSea,uTime,uStorm)*amount;
 float filmDepth=surf.x-p.y;
 float film=smoothstep(.005,.025,filmDepth)*(1.0-smoothstep(.16,.32,filmDepth));
 vec3 foam=texture2D(tShoreFoam,(p.xz+normalSea*uTime*.32)/28.0).rgb;
 float lace=max(foam.r*smoothstep(.21,.59,foam.b),foam.g*.64)*(.35+.65*foam.b);
 return vec2(wet,min(film*surf.w*(.3+.9*lace),.9));
}
`;
export const ROCK_GLSL = `
#ifndef VG_ROCK_SCALE
#define VG_ROCK_SCALE 1.0
#endif
vec3 vgPow22(vec3 x){ return x * x * (0.8 + 0.2 * x); }
float vgRockNoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  vec4 h = vec4(i.xy, i.xy + 1.0);
  vec4 d = vec4(dot(h.xy, vec2(127.1, 311.7)), dot(h.zy, vec2(127.1, 311.7)), dot(h.xw, vec2(127.1, 311.7)), dot(h.zw, vec2(127.1, 311.7)));
  vec4 r = fract(sin(d) * 43758.5453);
  return mix(mix(r.x, r.y, f.x), mix(r.z, r.w, f.x), f.y);
}
// Warped bedding varies over whole faces; the second scale breaks up the 14 m tile.
// Per-axis gating skips texture fetches on axes with near-zero triplanar weight.
vec4 vgRockTriSample(vec3 q, vec3 tw, float broad, float L){
  mat2 turn=mat2(.94,.342,-.342,.94);
  vec4 a=vec4(0.0), b=vec4(0.0);
  if(tw.x>.005){
    a+=texture(uDetail,vec3(q.zy/17.3,L))*tw.x;
    b+=texture(uDetail,vec3(turn*q.zy/37.7+.19,L))*tw.x;
  }
  if(tw.y>.005){
    a+=texture(uDetail,vec3(q.xz/17.3+.31,L))*tw.y;
    b+=texture(uDetail,vec3(turn*q.xz/37.7+.57,L))*tw.y;
  }
  if(tw.z>.005){
    a+=texture(uDetail,vec3(q.xy/17.3,L))*tw.z;
    b+=texture(uDetail,vec3(turn*q.xy/37.7+.73,L))*tw.z;
  }
  return mix(a,b,.28+.25*broad);
}
vec4 vgRockTri(vec3 wq, vec3 tw, float L){
  float broad=vgRockNoise(wq.xz/43.0+vec2(wq.y*.017,-wq.y*.009));
  vec3 q=wq;
  q.y+=3.4*(broad-.5)+sin(wq.x*.025+wq.z*.031)*1.6;
  q.xz+=vec2(vgRockNoise(wq.xz/19.0+wq.y*.011),vgRockNoise(wq.xz/27.0+17.0)) * 2.2;
  q.y*=.83+.34*vgRockNoise(wq.xz/85.0);
  q/=VG_ROCK_SCALE;
  return vgRockTriSample(q, tw, broad, L);
}
vec4 vgRegionalRock(vec3 wq,vec3 tw,vec4 layers){
 float broad=vgRockNoise(wq.xz/43.0+vec2(wq.y*.017,-wq.y*.009));
 vec3 q=wq;
 q.y+=3.4*(broad-.5)+sin(wq.x*.025+wq.z*.031)*1.6;
 q.xz+=vec2(vgRockNoise(wq.xz/19.0+wq.y*.011),vgRockNoise(wq.xz/27.0+17.0)) * 2.2;
 q.y*=.83+.34*vgRockNoise(wq.xz/85.0);
 q/=VG_ROCK_SCALE;
 float hi=smoothstep(180.0,320.0,wq.y);
 float slate=smoothstep(.70,.82,vgRockNoise(wq.xz/2400.0+17.0));
 float sand= (hi<.999 && wq.y>20.0) ? smoothstep(.48,.62,vgRockNoise(wq.xz/1600.0))*smoothstep(20.0,40.0,wq.y)*(1.0-hi) : 0.0;
 vec4 r=vec4(0.0);
 if(slate<.999){
   if(sand<.999){
     if(hi<.999)r+=vgRockTriSample(q,tw,broad,layers.x)*(1.0-hi);
     if(hi>.001)r+=vgRockTriSample(q,tw,broad,layers.z)*hi;
   }
   if(sand>.001)r=mix(r,vgRockTriSample(q,tw,broad,layers.y),sand);
 }
 if(slate>.001)r=mix(r,vgRockTriSample(q,tw,broad,layers.w),slate);
 return r;
}
vec3 vgRockTone(vec3 p){
  float chalk=vgRockNoise(p.xz/28.0+vec2(p.y*.038,-p.y*.021));
  float stain=vgRockNoise(p.xz/7.7+vec2(p.y*.023,p.y*.047));
  vec3 tone=mix(vec3(.78,.83,.86),vec3(1.12,1.07,.96),smoothstep(.22,.76,chalk));
  float mineral=vgRockNoise(p.xz/155.0+vec2(p.y*.006,-p.y*.004));
  vec3 mineralTone=mix(vec3(.80,.85,.92),vec3(1.13,1.04,.90),smoothstep(.20,.80,mineral));
  return tone*mineralTone*mix(.82,1.07,smoothstep(.18,.84,stain));
}
`;

export function makeChunkMaterial(gradient) {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient, side: THREE.DoubleSide });
  // Mark every detailed-ground pixel, including ones hidden by a tree/house.
  // The horizon's boundary underlay may fill holes but cannot paint over it.
  Object.assign(m,{stencilWrite:true,stencilRef:1,stencilWriteMask:1,stencilFuncMask:1,
    stencilFunc:THREE.AlwaysStencilFunc,stencilFail:THREE.KeepStencilOp,
    stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp});
  const U = {
    uDetail: DETAIL, uMeadow: MEADOW_UNIFORM, uGrain: GRAIN, uRelief:RELIEF, uWeather: WEATHERING, uOn: { value: 0 }, uGrassTex: { value: 1 },
    uLg: GROUND_LOOK.uLg, uLr: { value: LAYER.bigrock }, uLs: { value: LAYER.sand }, uLd: { value: LAYER.drygrass },
    uLcL: { value: LAYER.cliff_limestone }, uLcS: { value: LAYER.cliff_sandstone }, uLcG: { value: LAYER.cliff_granite }, uLcK: { value: LAYER.cliff_slate },
    uTintG: GROUND_LOOK.uTintG, uTintR: { value: TINT_MEAN.value[LAYER.bigrock] }, uTintS: { value: TINT_MEAN.value[LAYER.sand] }, uTintD: { value: TINT_MEAN.value[LAYER.drygrass] },
    uFadeA: { value: 250 }, uFadeB: { value: 900 }, uSeaY: { value: 0 },
    uBeachDay:PAINTED_DAY,...CLOUD_SHADOW,...SAND_UNIFORMS,...GROUND_ATLAS,...NEAR_ATLAS,uAerialNoise:AERIAL_NOISE,...GROUND_LOOK,
  };
  m.userData.uniforms = U;
  Object.assign(m.userData.uniforms,{
    uShoreWet:{value:0},uShoreFoam:{value:0},uTime:{value:0},uStorm:{value:0},uSwellScale:{value:0},uSwellSize:{value:1},uSwellDir:{value:new THREE.Vector2(.864,.503)},
    tSurfVariation:{value:null},tShoreDetail:{value:null},tShoreFlow:{value:null},tShoreFoam:{value:null},uShoreDetailRect:{value:new THREE.Vector4()}
  });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, CROP_UNIFORMS, CROP_PAINT_UNIFORMS);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aMix;\nattribute vec3 aField;\nattribute vec3 aRockD;\nattribute vec3 aSandD;\nattribute float aCoast;\nattribute float aBeach;\nvarying float vBeach;\nvarying float vCoastWeight;\nvarying vec3 vRockD;\nvarying vec3 vSandD;\nvarying vec3 vMix;\nvarying vec3 vField;\nvarying vec3 vWpos;\nvarying vec3 vWnor;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoastWeight = aCoast;\nvBeach = aBeach;\nvMix = aMix;\nvRockD = aRockD;\nvSandD = aSandD;\nvField = aField;\nvec4 worldPos = modelMatrix * vec4(position, 1.0);\nvWpos = worldPos.xyz;\nvWnor = normalize((modelMatrix * vec4(normal, 0.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform mediump sampler2DArray uDetail;\nuniform float uBeachDay, uSeaY, uGrain, uRelief, uWeather, uOn, uGrassTex, uLg, uLr, uLs, uLd, uLcL, uLcS, uLcG, uLcK, uFadeA, uFadeB;\nuniform vec3 uTintG, uTintR, uTintS, uTintD;\nuniform float uGlTex, uGlScale, uGlStrength, uGlRock, uGlRockScale, uGlRockStr, uGlSlope, uGlRelief, uGlGrassN, uGlRockN;\n#define VG_ROCK_SCALE uGlRockScale\nvarying float vCoastWeight;\nvarying float vBeach;\nvarying vec3 vMix;\nvarying vec3 vRockD;\nvarying vec3 vSandD;\nvec3 vgMx;\nvarying vec3 vField;\nvarying vec3 vWpos;\nvarying vec3 vWnor;\nfloat vgReliefHeight=0.0;float vgReliefStrength=0.0;float vgCropPx=-1.0;\n' + SHORE_SAND_GLSL + RELIEF_NORMAL_GLSL + ROCK_GLSL + PAINTED_MEADOW_GLSL + CLOUD_SHADOW_GLSL + SAND_GLSL + AERIAL_DETAIL_GLSL + GROUND_ATLAS_GLSL + NEAR_ATLAS_GLSL + GROUND_LOOK_GLSL + CROP_GLSL + CROP_PAINT_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float dist = length(vViewPosition);
        vec3 nWnor = normalize(vWnor);
        float coastBlend = clamp((vBeach + vCoastWeight) * 1.5, 0.0, 1.0);
        float edgeNear = 1.0 - smoothstep(900.0, 1800.0, dist);
        vec2 edgeSoft = vec2(max(.035, fwidth(vMix.y) * .7), clamp(.09 + fwidth(vMix.z) * 1.5, .09, .17));
        float edgeT = 0.5;
        vgMx = vMix;
        if (edgeNear * (1.0 - coastBlend) > 0.001) {
          edgeT = clamp(.5 + (vgRockNoise(vWpos.xz / 7.0 + 3.1) * .45 + vgRockNoise(vWpos.xz / 23.0 - 8.3) * .35 + vgRockNoise(vWpos.xz / 2.6 + 11.7) * .2 - .5) * 1.8, .18, .82);
          vec2 w = vMix.yz, sharp = clamp(smoothstep(vec2(edgeT) - edgeSoft, vec2(edgeT) + edgeSoft, w), w - vec2(1.0, .2), w + vec2(1.0, .2));
          // valley islands: only real faces (painted rock over ~0.6) get the crisp edge; half-rocky ground (scree,
          // rocky tops, middling slopes) stays a soft blend. The crisp edge broke it into hard rock blotches that
          // read as red / blue camouflage (owner 2026-11-15; see &gpaint=1).
          float edgeK = mix(1.0, smoothstep(0.55, 0.85, w.x), uValleyDepth);
          sharp = mix(w, sharp, edgeNear * (1.0 - coastBlend) * vec2(edgeK, 1.0));
          diffuseColor.rgb = max(diffuseColor.rgb + (sharp.x - w.x) * vRockD + (sharp.y - w.y) * vSandD, vec3(0.0));
          vgMx = vec3(max(0.0, 1.0 - sharp.x - sharp.y), sharp);
        }
        vec3 beforeAtlas = diffuseColor.rgb;
        float atlasWeight = smoothstep(0.55, 0.88, nWnor.y) * (1.0 - smoothstep(0.02, 0.15, vMix.y)) * (1.0 - coastBlend);
        float vgNear = atlasWeight > 0.001 ? vgNearAtlas(diffuseColor.rgb, vWpos.xz) : 0.0;
        diffuseColor.rgb = mix(beforeAtlas, diffuseColor.rgb, atlasWeight);
        vgNear *= atlasWeight;
        // Fill where the 1 m near picture runs out, before field color and rows are chosen.
        if (uValleyDepth > 0.001 && dist > 370.0 && vgNear < 0.999 && atlasWeight > 0.001) {
          vec4 farPaint = vgGroundAtlasSample(vWpos.xz);
          if (farPaint.a > 0.004) {
            float farWeight = farPaint.a * (1.0 - vgNear) * atlasWeight * smoothstep(370.0, 620.0, dist);
            diffuseColor.rgb = mix(diffuseColor.rgb, farPaint.rgb / farPaint.a, farWeight);
            vgNear += farWeight;
          }
        }
        float vgSlopeAt = uGlSlope - 0.32 * uValleyDepth;   // valley islands: grass holds on steeper ground (was 0.22; owner 2026-11-15: rock blotches on middling slopes)
        float vgSteep = 1.0 - smoothstep(0.61 + vgSlopeAt, 0.84 + vgSlopeAt, nWnor.y);
        vgSteep = mix(vgSteep, smoothstep(edgeT - .12, edgeT + .12, vgSteep), edgeNear * (1.0 - coastBlend));
        float vgRock = vgValleyEdge(max(vgMx.y, vgSteep * (1.0 - vgMx.z)), vWpos);
        vec3 vgBase = diffuseColor.rgb;
        float crop = step(vField.z, -.0001);
        float rows = max(0.0, abs(vField.z) - crop * .001);
        // valley island: inside the sharp near picture the field edge is per pixel, so rows and crop marks follow it
        // too (the per-corner values left blocky row patches on the grass strips between fields)
        float vgFp = vgNear > 0.001 ? vgValleyField(diffuseColor.rgb) : -1.0;
        if (vgFp >= 0.0) { crop = mix(crop, step(.5, vgFp), vgNear); rows = mix(rows, .7 * vgFp, vgNear); }
        vgCropPx = crop;   // for paint added after this block (island-paint.js)
        float vgWarm = smoothstep(0.85, 1.25, vColor.r / max(vColor.g, 0.001));   // dry / crop-coloured ground
        if (vgFp >= 0.0) vgWarm = mix(vgWarm, vgWarm * vgFp, vgNear);
        vec2 cropPick = uValleyDepth < .001 && uCropPaint > .5 && crop > .5 && dist < 2200.0 ? vgCropPick(vColor.rgb, vField.z) : vec2(0.0);
        float rowRange = mix(1.0, 1.0 - smoothstep(28.0, 82.0, dist), uValleyDepth);
        if (rows > 0.01 && dist < 420.0 && cropPick.y < .99 && rowRange > .001) {
          float th = 0.5 * atan(vField.y, vField.x);
          float wob = (vgRockNoise(vWpos.xz / 23.0) - 0.5) * 1.6 + (vgRockNoise(vWpos.xz / 7.0 + 3.1) - 0.5) * 0.5;
          float ph = (dot(vWpos.xz, vec2(-sin(th), cos(th))) + wob) / 1.7;
          float stripe = smoothstep(0.15, 0.85, 0.5 + 0.5 * cos(ph * 6.2832));
          float rowAA = 1.0 - smoothstep(0.18, 0.45, fwidth(ph));
          float rowPatch = mix(0.45, 1.0, vgRockNoise(vWpos.xz / 31.0 + 7.7));
          float rowEdge = smoothstep(0.12, 0.3, rows);
          diffuseColor.rgb *= 1.0 - rows * 0.3 * rowRange * rowPatch * rowEdge * rowAA * (1.0 - stripe) * (1.0 - smoothstep(160.0, 420.0, dist)) * (1.0 - cropPick.y);
        }
        if (uValleyDepth < .001 && uCropsNew > .5 && rows > .01) diffuseColor.rgb = vgCropLook(diffuseColor.rgb, vWpos.xz, vec3(vField.xy, rows), dist, vgRockNoise(vWpos.xz / 48.0) * .6 + vgRockNoise(vWpos.xz / 17.0 + 2.3) * .4);
        float fade = (1.0 - smoothstep(uFadeA, uFadeB, dist)) * uOn * uGrassTex * uGlTex * uGlStrength;
        if (fade > 0.001) {
          vec3 wp = vWpos;
          vec3 lum = vec3(0.299, 0.587, 0.114);
          vec2 xz = wp.xz;
          vec3 gC = vec3(0.5);
          float warm = vgWarm;
          if (vgMx.x > 0.005) {
            vec4 gA = texture(uDetail, vec3(xz / (3.2 * uGlScale), uLg)), gB = texture(uDetail, vec3(xz / (13.0 * uGlScale) + 0.37, uLg));
            vgReliefHeight = gA.a * .7 + gB.a * .3;
            vgReliefStrength = vgMx.x * (1.0 - crop) * uRelief * uGlRelief * uGlGrassN * 1.15 * (1.0 - smoothstep(40.0, 130.0, dist)) * mix(1.0, 0.08, uValleyDepth);
            gC = gA.rgb * 0.6 + gB.rgb * 0.4;
            if (warm > 0.005) {
              vec3 dC = texture(uDetail, vec3(xz / (3.2 * uGlScale), uLd)).rgb * 0.6 + texture(uDetail, vec3(xz / (13.0 * uGlScale) + 0.37, uLd)).rgb * 0.4;
              gC = mix(gC, dC, warm);
            }
          }
          vec4 sA = vgMx.z > 0.005 ? texture(uDetail, vec3(xz / 3.0, uLs)) : vec4(0.5);
          vec4 rA = vec4(0.5);
          if (vgMx.y > 0.01) {
            vec3 bf = nWnor * nWnor; bf = bf * bf;
            bf /= max(0.0001, bf.x + bf.y + bf.z);
            mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
            vec4 r1 = vec4(0.0), r2 = vec4(0.0);
            if (bf.x > 0.005) { r1 += texture(uDetail, vec3(wp.zy / 41.0, uLr)) * bf.x; r2 += texture(uDetail, vec3(R * wp.zy / 97.0, uLr)) * bf.x; }
            if (bf.y > 0.005) { r1 += texture(uDetail, vec3(wp.xz / 41.0, uLr)) * bf.y; r2 += texture(uDetail, vec3(R * wp.xz / 97.0, uLr)) * bf.y; }
            if (bf.z > 0.005) { r1 += texture(uDetail, vec3(wp.xy / 41.0, uLr)) * bf.z; r2 += texture(uDetail, vec3(R * wp.xy / 97.0, uLr)) * bf.z; }
            rA = mix(vec4(0.5), r1 * 0.4 + r2 * 0.6, 0.7);
          }

          float st = 0.025 * vgMx.x + 0.45 * vgMx.y + 0.4 * vgMx.z;
          vec3 colL = vgPow22(gC) * vgMx.x + vgPow22(rA.rgb) * vgMx.y + vgPow22(sA.rgb) * vgMx.z;
          vec3 means = mix(uTintG, uTintD, warm) * vgMx.x + uTintR * vgMx.y + uTintS * vgMx.z;
          vec3 variation = clamp(colL / max(means, vec3(0.01)), vec3(0.7), vec3(1.4));
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.0), variation, min(1.0, uWeather * (0.4 - vgMx.x * 0.34))), fade);
          float grain = clamp(dot(colL, lum) / max(dot(means, lum), 0.01), 0.7, 1.4);
          diffuseColor.rgb *= mix(1.0, mix(1.0, grain, min(1.0, st * uGrain)), fade);
        }
        if (cropPick.y > .001) {
          float cropH;
          diffuseColor.rgb = vgCropPaint(diffuseColor.rgb, vWpos.xz, vField, cropPick, dist, cropH);
          float cropRel = cropPick.y * uRelief * uGlRelief * (1.0 - smoothstep(40.0, 160.0, dist));
          vgReliefHeight = mix(vgReliefHeight, cropH, cropPick.y);
          vgReliefStrength = max(vgReliefStrength, cropRel);
        }
        float rockFar = (1.0 - smoothstep(700.0, 1500.0, dist)) * uOn * uGlRock, rockCrisp = 0.0, rockH = 0.5; vec3 rockCol = vec3(0.0);
        if (vgRock > 0.02 && rockFar > 0.001) {
          vec3 tw2 = nWnor * nWnor; vec3 tw = tw2 * tw2 * tw2; tw /= max(1e-4, tw.x + tw.y + tw.z);
          vec3 wq = vWpos;
          vec4 rk=vgRegionalRock(wq,tw,vec4(uLcL,uLcS,uLcG,uLcS));   // slate slot uses sandstone: no cold blue-grey patches (owner 2026-11-15)
          rockCol = pow(rk.rgb, vec3(2.2))*vgRockTone(wq);
          // valley islands: the rock picture keeps only its light and dark; the colour comes from the island's own
          // painted stone (savanna warm brown, green island pale), so steep hills are no longer a red / blue / green
          // camouflage of different rock pictures (owner 2026-11-15)
          { float lr = dot(rockCol, vec3(.2126,.7152,.0722)), lb = max(.02, dot(vgBase, vec3(.2126,.7152,.0722)));
            rockCol = mix(rockCol, vgBase * clamp(lr / lb, .6, 1.4), .85 * uValleyDepth); }
          rockH = rk.a;
          rockCrisp = clamp(vgRock + (rockH - 0.5) * 0.14 * vgRock * (1.0 - vgRock), 0.0, 1.0);
          vgRock = mix(vgRock, rockCrisp, rockFar);
          vgReliefHeight = mix(vgReliefHeight, rockH, rockCrisp * fade);
          vgReliefStrength = mix(vgReliefStrength, uRelief * uGlRelief * uGlRockN * 1.4 * (1.0 - smoothstep(60.0, 300.0, dist)), rockCrisp * min(fade, 1.0));
        }
        if (uGrassTex > 0.5) {
          float grassMask = max(0.0, 1.0 - vgRock - vgMx.z) * (1.0 - crop);
          if (grassMask > 0.001) {
            // not on Savanna 2 (2026-11-21): the meadow picture is switched on by a hard "is this green" test, so on the
            // waterhole's green ring it drew straight-edged blocks of a second green along the ground's triangles
            if (uSav2Paint < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, vgPaintMeadow(diffuseColor.rgb, vWpos.xz), grassMask * (1.0 - rows));
            diffuseColor.rgb = vgAerialDetail(vgBase, diffuseColor.rgb, vWpos.xz, dist, grassMask * (1.0 - min(rows * 4.0, 1.0)));
            if (uGroundPbr > .5) diffuseColor.rgb = vgGroundPbr(diffuseColor.rgb, vWpos.xz, dist, grassMask * vgMx.x, vgWarm);
          }
        }
        float gAtlasW = smoothstep(220.0, 520.0, dist) * (1.0 - vgNear) * atlasWeight * (1.0 - uValleyDepth);
        if (gAtlasW > 0.001) diffuseColor.rgb = vgGroundAtlas(diffuseColor.rgb, vWpos.xz, gAtlasW);
        if (vgRock > 0.02 && rockFar > 0.001) {
          diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, min(1.0, vgRock * rockFar * 0.72 * uGlRockStr));
        }
        vgReliefStrength*=1.0-smoothstep(.05,.3,vCoastWeight);
        if (vgMx.z * (1.0 - vBeach) > 0.001) diffuseColor.rgb=vgSandSurface(diffuseColor.rgb,vWpos,nWnor,vgMx.z * (1.0 - vBeach));
        float wetSand=(1.0-smoothstep(0.05,0.85,vWpos.y-uSeaY))*smoothstep(-0.35,0.0,vWpos.y-uSeaY)*vgMx.z;
        float shoreFilm=0.0;
        if(vgMx.z>.05&&dist<260.0&&uShoreWet>.5){
          vec2 moving=vgMovingWetSand(vWpos)*vgMx.z;
          float movingFade=1.0-smoothstep(180.0,260.0,dist);
          wetSand=mix(wetSand,max(wetSand,moving.x*.72),movingFade);
          shoreFilm=moving.y*movingFade;
        }
        vec3 wetTone=mix(vec3(.70,.68,.66),vec3(.91,.89,.85),vBeach);
        diffuseColor.rgb*=mix(vec3(1.0),wetTone,wetSand);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.88,.92,.95),shoreFilm);
        float wetRock = (1.0-smoothstep(0.15,2.6,vWpos.y-uSeaY))*smoothstep(-0.5,0.1,vWpos.y-uSeaY)*vgRock;
        diffuseColor.rgb*=mix(vec3(1.0),vec3(.64,.68,.66),wetRock);
        vgRockPx = max(vgRock, vgMx.z * (1.0 - clamp(vBeach, 0.0, 1.0)));   // painted rock dabs go on just before the light (valley-ground.js)
        vgGrassPx = max(0.0, 1.0 - vgRockPx) * (1.0 - crop) * (1.0 - clamp(vBeach, 0.0, 1.0));   // open grass, for the painted strokes (valley-ground.js)
        diffuseColor.rgb = vgGroundLook(diffuseColor.rgb, vWpos.xz);
        diffuseColor.rgb *= vgCloudShade(vWpos.xz);
        {
          float wall = (1.0-smoothstep(.05,.3,vCoastWeight)) * smoothstep(0.5, 0.7, 1.0 - nWnor.y) * smoothstep(0.35, 0.85, vgMx.y) * (1.0 - smoothstep(140.0, 420.0, dist));
          if (wall > 0.01) {
            float panel=vgRockNoise(vWpos.xz/35.0);
            float wob=(vgRockNoise(vWpos.xz/8.0)-.5)*3.0;
            float bedding=(vWpos.y+wob)*mix(.85,1.7,panel);
            float joint=1.0-smoothstep(.025,.10,abs(fract(bedding)-.5));
            joint*=smoothstep(.32,.65,vgRockNoise(vWpos.xz/4.0+vWpos.y*.16));
            float along=dot(vWpos.xz,normalize(vec2(-nWnor.z,nWnor.x)+1e-4));
            float c=abs(fract(along/7.1+vgRockNoise(vec2(along*.09,vWpos.y*.14))*.8)-.5);
            float crack=(1.0-smoothstep(.014,.045,c))*smoothstep(.28,.58,vgRockNoise(vWpos.xz/11.0+vWpos.y*.05));
            float streak=smoothstep(.58,.79,vgRockNoise(vWpos.xz/4.8))*(.45+.55*smoothstep(2.0,16.0,vWpos.y));
            float shade=1.0-.12*joint-.20*crack-.13*streak;
            diffuseColor.rgb *= mix(1.0, shade, wall);
          }
        }
      }`)
      .replace('#include <opaque_fragment>', `
        float beachMask=clamp(vBeach,0.0,1.0);
        if(beachMask>.001){
          vec3 lum=vec3(.2126,.7152,.0722);
          vec3 illumination=outgoingLight/max(diffuseColor.rgb,vec3(.01));
          float level=dot(outgoingLight,lum)/max(dot(diffuseColor.rgb,lum),.01);
          float daylight=smoothstep(.25,.8,level);
          float softLevel=mix(level,clamp(1.0+(level-1.0)*.08,.88,1.08),daylight);
          vec3 tint=clamp(illumination/max(level,.01),vec3(.88),vec3(1.08));
          vec3 sandLight=diffuseColor.rgb*softLevel*mix(vec3(1.0),tint,.3);
          outgoingLight=mix(outgoingLight,sandLight,beachMask*smoothstep(.05,.35,uBeachDay));
        }
        #include <opaque_fragment>`)
      .replace('#include <normal_fragment_maps>' ,'#include <normal_fragment_maps>\n'+APPLY_RELIEF_GLSL);
    valleyGroundDepth(sh, true);   // hill light and shade + far haze, valley island only (valley-ground.js)
    // test view &gpaint=1: red = rock weight after the sharp edge, green = painted rock weight (vMix.y), blue = sand
    if (/[?&]gpaint=1/.test(location.search)) sh.fragmentShader = sh.fragmentShader.replace(/#include <opaque_fragment>(?![\s\S]*#include <opaque_fragment>)/, 'outgoingLight = vec3(vgMx.y, vMix.y, vgMx.z);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'homeland-chunk-3d-v34-coast-blend' + (CROPS_NEW.value ? '-crops' : '') + (CROP_PAINT_UNIFORMS.uCropPaint.value ? '-croppaint' : '') + (CROP_PAINT_UNIFORMS.uGroundPbr.value ? '-groundpbr' : '');
  return m;
}
