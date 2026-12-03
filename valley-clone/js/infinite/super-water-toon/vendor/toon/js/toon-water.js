// Toon water: the same moving surface as Pro (FFT waves, shore waves, ship wake, all from Pro's
// vertex shader) drawn as a cartoon, after the user's reference pictures (refs\toon): smooth
// sand -> turquoise -> deep blue, a bright wobbly light net in the shallows, big soft light patches
// out at sea, lacy foam (lines with round holes) for
// whitecaps, wake and surf, a fat scalloped white edge at the beach with a soft shadow beside it,
// and the sun sparkles. One pass, no extra scene renders.
import * as THREE from 'three';
import { SKY_GLSL } from '../../pro/js/sky.js';
import { VERT } from '../../pro/js/ocean-material.js';
import { NOISE_GLSL, TERRAIN_GLSL, SHORE_GLSL } from '../../pro/js/water-glsl.js';
import { TOON_NET_GLSL, createNetTexture } from './toon-net.js';
import { BOAT_WATERLINE_GLSL } from './boat-waterline.js';

// Geometry resolves hull contact in the vertex shader so the fragment shader does not write
// gl_FragDepth (preserving hardware Early-Z / Hi-Z culling on desktop and mobile GPUs).
const CONTACT_VERT = VERT.replace('void main(){', `
uniform vec4 uShipHull; uniform mat4 uShipInv; uniform float uContactBeam;
varying float vShipNear;
vec3 boatVertexWaterline(vec3 world){
  vShipNear = 0.0;
  if (uShipHull.w < 0.5) return world;
  vec3 p = (uShipInv*vec4(world, 1.0)).xyz;
  float middle = (uShipHull.x + uShipHull.y)*0.5;
  vShipNear = 1.0 - smoothstep(6.0, 16.0, length(p.xz - vec2(0.0, middle)));
  if (uContactBeam <= 0.0) return world;
  float halfLength = max((uShipHull.y - uShipHull.x)*0.5, 0.01);
  float radius = length(vec2(p.x/uContactBeam, (p.z - middle)/halfLength));
  float contact = 1.0 - smoothstep(0.9, 1.35, radius), up = uShipInv[1][1];
  if (abs(up) > 0.1) world.y -= p.y/up*contact;
  return world;
}
void main(){`)
  .replace('vWorld = w;', 'w = boatVertexWaterline(w); vWorld = w;');

// toon colours, shared with the toon island (wash on the sand uses uTShallow)
export const TOON_PALETTE_GLSL = /* glsl */`
uniform vec3 uTShallow, uTMid, uTDeep, uTFar, uTCrest, uTSand;
// light for toon colours: keeps only part of its tint, so an orange sunset warms the turquoise
// instead of turning it brown
vec3 toonLight(vec3 c){
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  float k = l/(l + 0.45)*1.45;   // dim light (dawn, sunset, storm) is lifted, so the colours stay bright
  return k*mix(vec3(1.0), c/max(l, 1e-3), 0.4);
}`;

const FRAG = /* glsl */`
uniform mat4 projectionMatrix;
uniform sampler2D tSlope0, tSlope1, tSlope2, tWake, tDisp0;
uniform vec3 uL, uFade, uAmbient;
uniform vec4 uWakeRect, uShipHull; uniform mat4 uShipInv; uniform vec2 uHullW[32]; uniform vec2 uWindDir;
uniform float uTime, uFoamAmount, uFog, uRain, uSoft, uWind;
uniform sampler2D tHullMask; uniform vec4 uHullMaskRect; uniform vec2 uHullMaskX; uniform float uHullMaskReady;
uniform vec2 uHullB[32];
uniform float uWakeK;
uniform float uBands, uCaps, uPatches, uSeaNet, uBigShapes, uFarVariation, uShallowSheen; uniform vec3 uFoamTint;
${TOON_PALETTE_GLSL}
${SKY_GLSL}
${NOISE_GLSL}
${TERRAIN_GLSL}
${SHORE_GLSL}
${TOON_NET_GLSL}
${BOAT_WATERLINE_GLSL}
varying vec3 vWorld; varying vec2 vRest; varying float vHeight, vSurf; varying vec4 vTer;
varying vec4 vFast; varying float vShipNear;

vec4 slopeAt(sampler2D tex, vec2 uv, float mixK){
  vec4 a = texture2D(tex, uv);
  if (mixK < 0.05) return a;
  const mat2 R = mat2(0.799, 0.602, -0.602, 0.799);
  vec4 b = texture2D(tex, R*uv*1.37 + 0.31);
  b.xy = (transpose(R)*b.xy)*1.37;
  return mix(a, b, mixK);
}

void main(){
  vec3 surfaceWorld = vShipNear > 0.001 ? boatWaterline(vWorld) : vWorld;
  float shipNear = vShipNear;
  vec3 V = cameraPosition - surfaceWorld; float dist = length(V); V /= dist;
  vec2 p = vRest;
  vec2 gx = dFdx(p), gy = dFdy(p);
  float px = max(abs(gx.x) + abs(gy.x), abs(gx.y) + abs(gy.y));
  float t = uTime;
  vec2 terP = (vTer.y > 110.0 && vTer.x < -22.0) ? vTer.xy : terrainAt(surfaceWorld.xz);
  float depth = -terP.x, sd = terP.y;
  if (terP.x >= 0.0) discard;

  mediump vec3 L = uSunDir;
  mediump vec3 light = toonLight(uAmbient*0.75 + uSunColor*max(L.y, 0.0)*0.32)*0.88;
  mediump vec3 col;

  // Fast distant open-water path (> 550 m and away from land): 1 slope read, vertex-interpolated patches
  // (2026-10-13 Claude) blended over 400-900 m and 95-220 m from shore instead of a hard switch at 550 m: the switch drew a curved line on the sea
  float farMix = (sd > 95.0 && shipNear < 0.01) ? smoothstep(400.0, 900.0, dist)*smoothstep(95.0, 220.0, sd) : 0.0;
  vec3 farCol = vec3(0.0);
  if (farMix > 0.0){
    float farK = smoothstep(300.0, 4000.0, dist);
    float rangeLOD = smoothstep(180.0, 650.0, dist);
    float variation = clamp(uFarVariation, 0.0, 2.0)*(1.0 - shipNear);
    float variationK = min(variation, 1.0);
    vec2 patternP = p + vFast.xy*40.0*variation;
    float fieldN = vFast.z;
    vec2 s0 = texture2D(tSlope0, patternP/uL.x).xy;
    mediump vec3 N = normalize(mix(normalize(vec3(-s0.x, 1.0, -s0.y)), vec3(0.0, 1.0, 0.0), farK*0.8));

    col = mix(uTDeep, uTFar, smoothstep(250.0, 2500.0, dist));
    if (uBigShapes > 0.0){
      float bigN = mix(vFast.w, fieldN, variationK);
      float bwN = 0.06;
      float bigT = smoothstep(0.42 - bwN, 0.42 + bwN, bigN) + smoothstep(0.62 - bwN, 0.62 + bwN, bigN);
      col *= mix(1.0, mix(0.9, 1.1, bigT*0.5), (1.0 - farK*0.6)*uBigShapes);
    }
    vec2 lxz = normalize(L.xz + vec2(1e-3));
    float lit = dot(N.xz, lxz)*2.6;
    float soft = mix(0.04, 0.35, uSoft) + 0.08;
    float tone = smoothstep(-0.25 - soft, -0.25 + soft, lit)*0.5 + smoothstep(0.3 - soft, 0.3 + soft, lit)*0.5;
    col *= mix(0.9, 1.1, tone) * light;

    float NdV = max(dot(N, V), 0.0);
    float omt = 1.0 - NdV, F = omt*omt*omt*omt;
    if (F > 0.25){
      vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
      vec3 skyC = mix(skyColor(normalize(R)), uTFar*light, 0.35);
      col = mix(col, skyC*1.05, smoothstep(0.25, 0.75, F)*0.45);
    }
    if (dist < 3000.0 && (uPatches > 0.01 || uCaps > 0.01)){
      float windK = smoothstep(4.0, 16.0, uWind);
      float foamRegion = mix(1.0, 0.06 + 0.94*smoothstep(0.28, 0.68, fieldN), variationK);
      vec2 drift = patternP*0.035 + vec2(t*0.075, -t*0.051);
      float pn = wNoise(drift);
      float patchA = smoothstep(0.64 - windK*0.12, 0.86, pn)*0.32*uPatches*foamRegion;
      float seaFoamK = (1.0 - smoothstep(1200.0, 3000.0, dist))*2.1;
      float amt = patchA*seaFoamK;
      if (amt > 0.02){
        vec3 foamCol = vec3(0.97, 1.0, 1.0)*uFoamTint*(uAmbient*0.6 + uSunColor*max(L.y, 0.0)*0.35 + 0.08);
        vec2 fleckP = patternP + uWindDir*t*3.8;
        float dNet = texture2D(tNet, fleckP*0.012).r;
        float broadFoam = (1.0 - smoothstep(amt*0.6, amt*0.64 + 0.04, dNet))*smoothstep(0.02, 0.12, amt);
        col = mix(col, foamCol, broadFoam*0.85);
      }
    }
    farCol = col;
  }
  if (farMix < 1.0){
    float shallow = mix(0.15, 1.0, smoothstep(0.5, 14.0, depth));
    float far = smoothstep(60.0, 260.0, dist);
    float rangeLOD = smoothstep(180.0, 650.0, dist)*(1.0 - shipNear);
    float variation = clamp(uFarVariation, 0.0, 2.0)*smoothstep(100.0, 320.0, dist)
                    *smoothstep(12.0, 35.0, depth)*(1.0 - shipNear);
    float variationK = min(variation, 1.0);
    vec2 patternP = p + vFast.xy*mix(220.0, 40.0, rangeLOD)*variation;
    float fieldN = mix(0.5, vFast.z, step(0.001, variation));
    float surfaceHeight = mix(vHeight, vHeight*(0.7 + 0.6*vFast.w), variationK*0.5);

    float mixK = far*smoothstep(-0.15, 0.15, vFast.x)*(1.0 - rangeLOD*0.7);
    vec4 s0 = slopeAt(tSlope0, patternP/uL.x, mixK);
    vec4 s1 = texture2D(tSlope1, patternP/uL.y);
    float near = 1.0 - smoothstep(uFade.z*0.5, uFade.z*2.0, dist);
    vec4 s2 = (near > 0.01 && dist < 320.0) ? texture2D(tSlope2, p/uL.z) : vec4(0.0);
    vec2 slope = (s0.xy + s1.xy*0.45)*shallow;
    float whitecap = max(s0.a, s1.a*0.9)*smoothstep(4.0, 12.0, depth)*uFoamAmount;

    // Analytic shore wave height, foam, and slope without the finite-difference loop
    float shoreFoam = 0.0, shorePulse = 0.0, shoreH = 0.0; vec2 shoreSlope = vec2(0.0), shoreDir = vec2(0.0);
    if (sd < 95.0 && sd > -1.0 && uShoreAmp > 0.0){
      vec3 sw0 = shoreWaveFull(p, terP, uTime);
      shoreH = sw0.x; shoreFoam = sw0.y;
      float dx = terrainAt(p + vec2(1.2, 0.0)).y - sd;
      float dz = terrainAt(p + vec2(0.0, 1.2)).y - sd;
      vec2 dg = vec2(dx, dz);
      shoreDir = dg*inversesqrt(max(dot(dg, dg), 1e-8));
      shoreSlope = shoreDir*sw0.z;
      shorePulse = smoothstep(-0.04, 0.35, shoreH/max(uShoreAmp, 0.1));
    }
    float waterFilm = vSurf - vTer.z + shoreH - terP.x;
    if (terP.x >= 0.0 || (waterFilm < 0.0 && sd < 30.0)) discard;

    float wakeFoam = 0.0, calm = 0.0; vec2 wakeSlope = vec2(0.0);
    if (uWakeRect.w > 0.5){
      vec2 wuv = (p - uWakeRect.xy)/uWakeRect.z + 0.5;
      vec2 e = smoothstep(0.0, 0.04, wuv)*smoothstep(1.0, 0.96, wuv);
      float k = e.x*e.y;
      if (k > 0.0){
        float wpx = 1.0/512.0;
        vec4 a = texture2D(tWake, wuv);
        float bx = texture2D(tWake, wuv + vec2(wpx, 0.0)).r, bz = texture2D(tWake, wuv + vec2(0.0, wpx)).r;
        wakeSlope = vec2(bx - a.r, bz - a.r)/(uWakeRect.z*wpx)*k;
        float foamK = clamp(pow(uWakeK, 0.4)*0.95, 0.0, 1.0);
        wakeFoam = a.g*k*foamK;
        calm = clamp(a.b*k*uWakeK, 0.0, 0.7);
        slope *= 1.0 - calm*0.4;
      }
    }
    slope += shoreSlope*0.6 + wakeSlope*0.2;
    if (uRain > 0.01 && dist < 45.0){
      vec2 g = p*1.6, c = floor(g), f = fract(g) - 0.5;
      float h = wHash(c), ph = fract(uTime*1.3 + h*7.0);
      vec2 o = vec2(fract(h*13.7), fract(h*29.3)) - 0.5;
      float r = length(f - o*0.5), dRing = (r - ph*0.4)*9.0;
      float ring = sin((r - ph*0.4)*50.0)*exp(-dRing*dRing)*(1.0 - ph);
      slope += normalize(f - o*0.5 + 1e-4)*ring*0.5*uRain*(1.0 - dist/45.0);
    }
    float farK = smoothstep(300.0, 4000.0, dist);
    mediump vec3 N = normalize(vec3(-slope.x, 1.0, -slope.y));
    N = normalize(mix(N, vec3(0.0, 1.0, 0.0), farK*0.8));

    float wob = depth < 20.8 ? (wNoise(p*0.06 + t*0.02) - 0.5)*1.35 : 0.0;
    float dz = max(depth + wob, 0.0);
    col = mix(mix(uTSand, uTShallow, 0.55), uTShallow, smoothstep(0.0, 1.6, dz));
    col = mix(col, uTMid, smoothstep(1.0, 6.0, dz));
    col = mix(col, uTDeep, smoothstep(5.0, 20.0, dz));
    col = mix(col, uTFar, smoothstep(250.0, 2500.0, dist));

    float netK = (1.0 - smoothstep(4.0, 16.0, depth))*smoothstep(-0.5, 1.0, sd);
    if (netK > 0.01){
      netK *= smoothstep(0.22, 0.65, wNoise(p*0.03 + vec2(t*0.01, 0.0)))*0.85;
      if (netK > 0.01) col = mix(col, mix(col, vec3(0.92, 1.0, 0.98), 0.55), lightNet(p, 2.6, t, 0.075)*netK);
    }
    float seaK = smoothstep(6.0, 18.0, depth);
    if (seaK*(1.0 - farK) > 0.02){
      vec4 big = netAt(patternP + vec2(t*0.6, t*0.25), 34.0, t*0.4);
      float patchK = smoothstep(0.75, 0.25, big.a);
      col *= mix(1.0, mix(mix(0.93, 0.88, rangeLOD), mix(1.1, 1.16, rangeLOD), patchK), seaK*(1.0 - farK));
    }
    float seaNetK = seaK*(1.0 - smoothstep(90.0, 220.0, dist))*uSeaNet;
    if (seaNetK > 0.02){
      seaNetK *= smoothstep(0.38, 0.68, wNoise(p*0.011 + vec2(0.0, t*0.008)));
      if (seaNetK > 0.01) col = mix(col, mix(col, vec3(0.85, 1.0, 1.0), 0.3), lightNet(p + vec2(t*0.35, 0.0), 3.6, t*0.6, 0.06)*min(seaNetK, 1.0));
    }
    if (seaK*uBigShapes > 0.01){
      float bigN = mix(vFast.w, fieldN, variationK);
      float bwN = 0.04 + px*0.004;
      float bigT = smoothstep(0.42 - bwN, 0.42 + bwN, bigN) + smoothstep(0.62 - bwN, 0.62 + bwN, bigN);
      col *= mix(1.0, mix(0.9, 1.1, bigT*0.5), seaK*(1.0 - farK*0.6)*uBigShapes);
    }
    float hb = surfaceHeight/(0.3 + uWind*0.06);
    float bw = 0.1 + px*0.02;
    float lowB = 1.0 - smoothstep(-0.4 - bw, -0.4 + bw, hb), topB = smoothstep(0.45 - bw, 0.45 + bw, hb);
    float bandK = seaK*(1.0 - farK)*uBands*(1.0 - variationK*0.4)*(1.0 - rangeLOD*0.3);
    col = mix(col, uTDeep*0.8, clamp(lowB*0.4*bandK, 0.0, 1.0));
    col = mix(col, mix(col, uTCrest, 0.6), clamp(topB*0.55*bandK*(1.0 - far*0.5), 0.0, 1.0));

    vec2 lxz = normalize(L.xz + vec2(1e-3));
    float lit = dot(N.xz, lxz)*2.6 + surfaceHeight*0.18*(1.0 - variationK*0.65);
    float soft = mix(0.04, 0.35, uSoft) + px*0.025;
    float tone = smoothstep(-0.25 - soft, -0.25 + soft, lit)*0.5 + smoothstep(0.3 - soft, 0.3 + soft, lit)*0.5;
    col *= mix(mix(0.7, mix(0.86, 0.9, rangeLOD), far), mix(1.16, mix(1.06, 1.1, rangeLOD), far), tone);
    float crest = smoothstep(0.35, 1.6, surfaceHeight*shallow)*(1.0 - farK);
    col = mix(col, uTCrest, crest*0.5*(1.0 - variationK*0.4)*(1.0 - rangeLOD*0.4));
    col *= light;

    if (depth < 5.0 && sd < 35.0){
      float film = max(waterFilm, 0.0);
      vec3 bed = uTSand*0.86*toonLight(uAmbient*0.8 + uSunColor*0.3);
      vec3 transmission = exp(-vec3(0.85, 0.20, 0.12)*film);
      vec3 throughWater = mix(uTShallow*light, bed, transmission);
      float clearK = (1.0 - smoothstep(1.0, 5.0, depth))*(1.0 - smoothstep(1.8, 4.0, film))*(1.0 - rangeLOD*0.65);
      col = mix(col, throughWater, clearK);
    }

    float NdV = max(dot(N, V), 0.0);
    float omt = 1.0 - NdV, F = omt*omt*omt*omt;
    if (F > 0.25){
      vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.02;
      vec3 skyC = mix(skyColor(normalize(R)), uTFar*light, 0.35);
      col = mix(col, skyC*1.05, smoothstep(0.25, 0.75, F)*0.45);
    }

    float sheenZone = smoothstep(-0.2, 0.6, depth)*(1.0 - smoothstep(8.0, 22.0, depth));
    if (uShallowSheen > 0.001 && sheenZone > 0.001){
      float rippleNear = 1.0 - smoothstep(130.0, 520.0, dist);
      vec2 sheenSlope = (s0.xy + s1.xy + s2.xy*rippleNear)*max(shallow, 0.35)
                      + shoreSlope*0.85 + wakeSlope*0.2;
      mediump vec3 sheenN = normalize(vec3(-sheenSlope.x, 1.0, -sheenSlope.y));
      mediump float sOmt = 1.0 - max(dot(sheenN, V), 0.0), sOmt2 = sOmt*sOmt;
      mediump float sheenF = 0.02 + 0.98*sOmt2*sOmt2*sOmt;
      vec3 sheenR = reflect(-V, sheenN); sheenR.y = abs(sheenR.y) + 0.01;
      vec3 sheenSky = skyColor(normalize(sheenR));
      sheenSky = mix(sheenSky, uCloudDark, uCloudCover*0.4*smoothstep(0.0, 0.25, sheenR.y));
      float sheenK = clamp(uShallowSheen, 0.0, 1.0)*sheenZone*(1.0 - rangeLOD*0.8);
      col = mix(col, sheenSky, sheenK*sheenF);
      float rough = 0.12 + uRain*0.12;
      float a2 = rough*rough, nh = max(dot(sheenN, normalize(L + V)), 0.0);
      float dd = nh*nh*(a2 - 1.0) + 1.0;
      float sunSheen = min(a2/(3.14159*dd*dd), 22.0)*sheenF*max(dot(sheenN, L), 0.0);
      col += uSunColor*sunSheen*sheenK*2.0*uSunSize*(1.0 - uCloudCover*0.7);
    }

    vec2 wq = vec2(dot(p, uWindDir), dot(p, vec2(-uWindDir.y, uWindDir.x)));
    float capA = 0.0;
    if (whitecap*1.31 > 0.45){
      float streak = wNoise(vec2(wq.x*0.06, wq.y*0.3) + vec2(t*0.03, 0.0));
      capA = smoothstep(0.45, 1.1, whitecap*(0.4 + 0.9*streak));
    }
    float foamRegion = mix(1.0, 0.06 + 0.94*smoothstep(0.28, 0.68, fieldN), variationK);
    capA *= foamRegion;
    float shoreA = smoothstep(0.025, 0.55, shoreFoam)*mix(0.18, 0.70, shorePulse);
    float wakeA = smoothstep(0.04, 0.8, wakeFoam)*0.5;
    col = mix(col, mix(uTShallow, uTMid, 0.5)*light, smoothstep(0.02, 0.3, wakeFoam)*0.2);
    float amt = max(capA, wakeA);

    float windK = smoothstep(4.0, 16.0, uWind);
    float farMove = smoothstep(150.0, 600.0, dist);
    float seaFoamK = seaK*(1.0 - smoothstep(1200.0, 3000.0, dist))*(1.0 - shipNear)*(1.0 + 1.1*smoothstep(250.0, 700.0, dist));
    float topCap = 0.0, capH = smoothstep(0.55, 1.1, hb);
    vec2 drift = patternP*0.035 + vec2(t*0.025, -t*0.017)*(1.0 + 2.0*farMove);
    float patchA = 0.0;
    if (seaK > 0.01){
      float pn = wNoise(drift);
      if (capH*seaFoamK*uCaps > 0.0) topCap = capH*smoothstep(0.38, 0.72, pn)*(0.35 + 0.4*windK)*uCaps*foamRegion;
      patchA = smoothstep(0.64 - windK*0.12, 0.86, pn)*0.32*uPatches*foamRegion;
    }
    amt = max(amt, max(topCap, patchA)*seaFoamK);
    float farPatch = patchA*seaK*smoothstep(260.0, 520.0, dist)*(1.0 - rangeLOD*0.85);
    float foamVariation = variationK*(1.0 - smoothstep(0.01, 0.25, max(shoreA, wakeA)));
    float foam = 0.0, rim = 0.0;
    float rimAmt = amt*1.35 + 0.06*step(0.02, amt);
    if (max(amt, rimAmt) >= 0.02){
      float netScale = mix(1.6, mix(5.2, 11.0, smoothstep(300.0, 1000.0, dist)), foamVariation);
      vec2 sampleP = mix(p, patternP + uWindDir*t*(1.2 + 2.6*farMove), foamVariation);
      vec4 laceN = netAt(sampleP, netScale, t*mix(0.5, 1.4, farMove*foamVariation));
      float laceFine = foamVariation < 0.6 ? foamFine(p, laceN) : laceN.b;
      foam = foamLaceAt(laceN, laceFine, amt);
      rim = max(foamLaceAt(laceN, laceFine, rimAmt) - foam, 0.0);
    }

    if (shoreA > 0.02){
      vec4 surfNet = netAt(p + shoreDir*t*1.4, 3.4, t*0.5);
      float surfLace = (1.0 - aaStep(shoreA*0.62 + 0.02, surfNet.r))*smoothstep(0.02, 0.12, shoreA);
      foam = max(foam, surfLace);
    }

    amt = max(amt, shoreA);
    float contactFade = smoothstep(0.0, 0.16, waterFilm)*smoothstep(0.0, 2.0, sd);
    foam *= contactFade; rim *= contactFade;
    float edge = 0.0;

    mediump vec3 foamCol = vec3(0.97, 1.0, 1.0)*uFoamTint*(uAmbient*0.6 + uSunColor*max(L.y, 0.0)*0.35 + 0.08);
    col = mix(col, mix(col, foamCol, 0.4), rim);
    col = mix(col, mix(foamCol, uTCrest*light*1.25, 0.45), farPatch*0.6);
    col = mix(col, mix(mix(col, foamCol, 0.75), foamCol, smoothstep(0.35, 0.8, amt + edge)), foam);

    // Sparkles: gated to < 500 m and uses single hash lookup per cell
    if (dist < 500.0 && L.y > 0.0){
      vec3 Ns = normalize(vec3(-(slope.x + s2.x*near*0.5), 1.0, -(slope.y + s2.y*near*0.5)));
      float nhs = max(dot(Ns, normalize(L + V)), 0.0);
      if (nhs > 0.98){
        float glint = pow(nhs, 350.0);
        float okSp = (1.0 - foam)*(1.0 - rim)*(1.0 - shipNear)*(1.0 - calm)*smoothstep(5.0, 12.0, depth);
        if (glint*okSp > 0.02){
          float cs = 1.4*max(1.0, dist/35.0);
          vec2 g = p/cs, c = floor(g);
          float h = wHash(c + 0.37);
          vec2 d = (g - c - 0.5 - (vec2(fract(h*13.7), fract(h*29.3)) - 0.5)*0.5)*cs;
          float r = max(0.26*cs*(0.6 + 0.8*h), px*5.0);
          float star = max(1.0 - smoothstep(0.0, r, abs(d.x) + abs(d.y)*7.0), 1.0 - smoothstep(0.0, r, abs(d.y) + abs(d.x)*7.0));
          star = max(star, 1.0 - smoothstep(0.0, r*0.35, length(d)));
          float tw = sin(fract(t*0.9 + h*17.0)*3.14159);
          float sp = star*step(h, 0.6)*tw*smoothstep(0.02, 0.25, glint*okSp);
          col += uSunColor*sp*0.7*uSunSize*(1.0 - smoothstep(250.0, 500.0, dist));
        }
      }
    }
  }
  col = mix(col, farCol, farMix);

  float fogK = 1.0 - exp(-dist/uFog);
  col = mix(col, skyColor(normalize(vec3(-V.x, 0.02, -V.z))), fogK);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createToonWaterMaterial(waterUniforms) {
  const uniforms = Object.assign({}, waterUniforms, {
    uTShallow: { value: new THREE.Color() }, uTMid: { value: new THREE.Color() }, uTDeep: { value: new THREE.Color() },
    uTFar: { value: new THREE.Color() }, uTCrest: { value: new THREE.Color() }, uTSand: { value: new THREE.Color('#f3dfa6') },
    uSoft: { value: 0.5 }, uWind: { value: 9 }, uShallowSheen: { value: 0.35 },
    tNet: { value: createNetTexture() },
    tHullMask: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uHullMaskRect: { value: new THREE.Vector4() }, uHullMaskX: { value: new THREE.Vector2() }, uHullMaskReady: { value: 0 },
    uContactBeam: { value: 0 }, uWakeK: { value: 1 }, uHullB: { value: Array.from({ length: 32 }, () => new THREE.Vector2(-2, -2)) }, uBands: { value: 1 }, uCaps: { value: 1 }, uPatches: { value: 1 }, uSeaNet: { value: 1 }, uBigShapes: { value: 1 }, uFarVariation: { value: 1 }, uFoamTint: { value: new THREE.Color(1, 1, 1) },
  });
  return new THREE.ShaderMaterial({ defines: { SAFE_HASH: '' }, uniforms, vertexShader: CONTACT_VERT, fragmentShader: FRAG });
}

