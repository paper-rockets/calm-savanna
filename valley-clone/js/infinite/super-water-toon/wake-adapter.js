// Original wake engine plus reset when the followed village boat changes.
// Ship wake in one 512px picture; legacy coverage = 400 m, Pro coverage follows hull size:
//   R = extra water height (m), G = foam 0..1, B = how much the wake smooths the small ripples.
// The ship's path is kept as a list of points; a ribbon along that path is drawn into the picture,
// so the wake follows the ship's real course and bends when it turns.
// The wave pattern approximates a Kelvin wake: inside a 19.5 degree V there are
// curved "transverse" waves across the track and short "divergent" waves along the arms, both
// from one formula (Lamb's crest curves). Portable: KELVIN_GLSL is plain GLSL.
import * as THREE from 'three';
import { SAFE_HASH_GLSL } from './vendor/pro/js/water-glsl.js';
import { wakeScaleFor } from './vendor/pro/js/wake-scale.js';

export const WAKE_SIZE = 400, WAKE_RES = 512;
const CAP = 360, STEP = 1.0, COLS = 9, LIFE = 70;

export const KELVIN_GLSL = /* glsl */`
// x: metres behind the bow along the track, y: metres sideways, U: ship speed (m/s)
// returns height of the wave pattern for unit amplitude
float kelvin(float x, float y, float U, out float crestFoam){
  crestFoam = 0.0;
  if (x < 0.5 || U < 0.3) return 0.0;
  float K = 9.81/(U*U);
  float q = abs(y)/x;                       // 0 on the track, 0.354 at the edge of the V
  float r2 = 1.0 - 8.0*q*q;
  #ifdef SCALE_WAKE
  // Do not extend the clipped divergent branch outside the V: that made two solid ridges.
  float inside = smoothstep(0.0, 0.12, r2);
  #else
  float inside = smoothstep(-0.25, 0.04, r2);
  #endif
  if (inside <= 0.0) return 0.0;
  float r = sqrt(max(r2, 0.0));
  float tT = 2.0*q/(1.0 + r);               // transverse branch (tan of the wave angle)
  float tD = (1.0 + r)/max(4.0*q, 1e-3);    // divergent branch
  float gT = pow(1.0 + tT*tT, 1.5)/(1.0 + 2.0*tT*tT), gD = pow(1.0 + tD*tD, 1.5)/(1.0 + 2.0*tD*tD);
  float phT = K*x*gT, phD = K*x*gD;
  // the divergent waves get very short close to the track: fade them before they become noise
  float lenD = 6.2832/(K*(1.0 + tD*tD));    // wavelength: k = K / cos^2(angle)
  #ifdef SCALE_WAKE
  float cusp = clamp(pow(max(r, 0.08), -0.18), 1.0, 1.5);
  #else
  float cusp = clamp(pow(max(r, 0.03), -0.3), 1.0, 2.6);
  #endif           // waves pile up along the V's edge
  #ifdef SCALE_WAKE
  float decay = 1.0/sqrt(1.0 + x/(2.0*uLen));
  #else
  float decay = 1.0/sqrt(1.0 + x*0.04);
  #endif
  #ifdef SCALE_WAKE
  float wavelengthScale = uExtent/400.0;
  float hT = 0.55*cos(phT)*smoothstep(0.0, 0.6, r)*exp(-x/(8.0*uLen));
  #else
  float wavelengthScale = 1.0;
  float hT = 0.55*cos(phT)*smoothstep(0.0, 0.6, r)*exp(-x*0.004);
  #endif
  float hD = cos(phD + 0.785)*smoothstep(2.0*wavelengthScale, 6.0*wavelengthScale, lenD)*cusp;
  #ifdef SCALE_WAKE
  crestFoam = smoothstep(0.75, 1.0, cos(phD + 0.785))*cusp*smoothstep(3.0*wavelengthScale, 7.0*wavelengthScale, lenD)*exp(-x/(1.5*uLen));
  #else
  crestFoam = smoothstep(0.75, 1.0, cos(phD + 0.785))*cusp*smoothstep(3.0, 7.0, lenD)*exp(-x*0.03);
  #endif
  return (hT + hD)*decay*inside;
}`;

export function createWake({ safeHash = false, scaleAware = false } = {}) {   // safeHash: phone-safe noise (Pro)
  const N = CAP*COLS;
  const px = new Float64Array(CAP), pz = new Float64Array(CAP), born = new Float64Array(CAP);
  const dirx = new Float32Array(CAP), dirz = new Float32Array(CAP), spd = new Float32Array(CAP);
  const pos = new Float32Array(N*3), aS = new Float32Array(N), aC = new Float32Array(N), aAge = new Float32Array(N), aU = new Float32Array(N);
  const idx = [];
  for (let i = 0; i < CAP - 1; i++) for (let j = 0; j < COLS - 1; j++) { const a = i*COLS + j, b = a + COLS; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry();
  for (const [name, arr, n] of [['position', pos, 3], ['aS', aS, 1], ['aC', aC, 1], ['aAge', aAge, 1], ['aU', aU, 1]])
    geo.setAttribute(name, new THREE.BufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const uCenter = { value: new THREE.Vector2() }, uTime = { value: 0 }, uLen = { value: 28 }, uBeam = { value: 7 }, uAmp = { value: 0.35 };
  const uSize = { value: 1 }, uExtent = { value: WAKE_SIZE };
  const uWakeScale = { value: new THREE.Vector4(0.3, 28, 0.018, 1) }, uFadeTime = { value: 18 };
  const mat = new THREE.ShaderMaterial({ defines: { ...(safeHash ? { SAFE_HASH: '' } : {}), ...(scaleAware ? { SCALE_WAKE: '' } : {}) },
    uniforms: { uCenter, uTime, uLen, uBeam, uAmp, uSize, uExtent, uWakeScale, uFadeTime },
    depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: /* glsl */`attribute float aS, aC, aAge, aU; uniform vec2 uCenter; uniform float uExtent;
      varying float vS, vC, vAge, vU;
      void main(){ vS = aS; vC = aC; vAge = aAge; vU = aU;
        gl_Position = vec4((position.xz - uCenter)/(uExtent*0.5), 0.0, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uTime, uLen, uBeam, uAmp, uSize; uniform vec4 uWakeScale; uniform float uExtent, uFadeTime;
      varying float vS, vC, vAge, vU;
      ${SAFE_HASH_GLSL}
      #ifdef SAFE_HASH
      float h1(vec2 p){ return safeHash(p); }
      #else
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
      #endif
      float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
        return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
      ${KELVIN_GLSL}
      void main(){
        float s = vS, c = vC, U = vU;
        #ifdef SCALE_WAKE
        float life = exp(-vAge/uFadeTime);
        #else
        float life = exp(-vAge/35.0);
        #endif
        float crest;
        #ifdef SCALE_WAKE
        // Ship-generated wave energy is tied to speed and bounded by the measured hull.
        float height = min(uWakeScale.x, 0.08*U*U/9.81);
        float h = kelvin(s, c, U, crest)*uAmp*height;
        #else
        float h = kelvin(s, c, U, crest)*uAmp*uSize*min(U/6.0, 1.6);
        #endif
        // churned water behind the stern: a widening band, fading with distance
        float stern = s - uLen;
        #ifdef SCALE_WAKE
        float band = min(0.3*uBeam + uWakeScale.z*max(stern, 0.0), 0.8*uBeam);
        float foamDistance = uWakeScale.y;
        #else
        float band = 0.55*uBeam + 0.08*max(stern, 0.0);
        float foamDistance = 140.0;
        #endif
        float churn = exp(-pow(c/band, 2.0))*smoothstep(-uLen*0.3, 0.0, stern)*exp(-max(stern, 0.0)/foamDistance);
        // its white water: long streaks along the track (the water is torn lengthwise, not in blobs),
        // that thin out and split up further back; thick just behind the stern. Centred on the track
        // behind the stern (a sideways wander here made the trail look out of line with the ship);
        // only far back does it drift a little
        #ifdef SCALE_WAKE
        float fresh = exp(-max(stern, 0.0)/(0.6*uLen));
        #else
        float fresh = exp(-max(stern, 0.0)/22.0);
        #endif
        #ifdef SCALE_WAKE
        float cw = c/max(band, 0.001) + (n1(vec2(3.1, s/uLen*0.4)) - 0.5)*0.15*smoothstep(3.0*uLen, 10.0*uLen, stern);
        #else
        float cw = c/max(band, 1.0) + (n1(vec2(3.1, s*0.025)) - 0.5)*0.25*smoothstep(40.0, 160.0, stern);
        #endif
        #ifdef SCALE_WAKE
        float ns = s*uWakeScale.w;
        #else
        float ns = s;
        #endif
        float streak = n1(vec2(cw*2.6, ns*0.035 - uTime*0.01))*0.65 + n1(vec2(cw*5.5 + 7.0, ns*0.07))*0.35;
        float gaps = smoothstep(0.25, 0.6, n1(vec2(cw*1.2 + 2.0, ns*0.018)));
        float foam = churn*smoothstep(0.5, 0.78, streak*mix(0.85, 1.1, gaps) + 0.32*fresh)*mix(0.5, 0.9, fresh);
        // bow wave: white water pushed up along the hull sides
        float side = abs(c) - 0.5*uBeam*sqrt(max(1.0 - pow(1.0 - 2.0*clamp(s/uLen, 0.0, 1.0), 2.0), 0.15));
        #ifdef SCALE_WAKE
        float bow = exp(-pow(side/(0.22*uBeam), 2.0))*(1.0 - smoothstep(0.0, uLen*0.9, s))*smoothstep(-0.4*uBeam, 0.2*uBeam, s);
        #else
        float bow = exp(-pow(side/1.6, 2.0))*smoothstep(uLen*0.9, 0.0, s)*smoothstep(-2.0, 1.0, s);
        #endif
        foam = max(foam, bow*smoothstep(0.2, 0.6, n1(vec2(c*2.0, s*1.5 - uTime*1.2))));
        #ifdef SCALE_WAKE
        h += bow*0.25*uAmp*height;
        foam *= 0.7;
        foam = max(foam, crest*0.18*smoothstep(0.35, 0.7, n1(vec2(c, s)*uWakeScale.w*0.5)));
        float speedK = smoothstep(0.0, sqrt(9.81*uLen)*0.25, U);
        churn *= 0.45;
        #else
        h += bow*0.45*uAmp*uSize*min(U/6.0, 1.5);
        foam = max(foam, crest*0.75*smoothstep(0.25, 0.65, n1(vec2(c*0.5, s*0.5))));
        float speedK = smoothstep(0.5, 3.0, U);
        #endif
        gl_FragColor = vec4(h*life, clamp(foam*life*speedK, 0.0, 1.0), churn*life*speedK, 1.0);
      }`,
  });
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; scene.add(mesh);
  const target = new THREE.WebGLRenderTarget(WAKE_RES, WAKE_RES, { type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  let head = -1, count = 0, lastX = NaN, lastZ = NaN, lead = 0, pathStep = STEP, lifetime = LIFE;
  const rect = new THREE.Vector4(0, 0, WAKE_SIZE, 0);

  // ship: { bow: Vector3 (front tip on the water), dir: Vector3 (unit, forward), speed: m/s, length, beam }
  function update(t, ship) {
    uTime.value = t; uLen.value = ship.length; uBeam.value = ship.beam;
    if (scaleAware) {
      const scale = wakeScaleFor(ship.length, ship.beam);
      uExtent.value = scale.extent; uFadeTime.value = scale.fadeTime;
      pathStep = scale.pathStep; lifetime = scale.fadeTime*4;
      uWakeScale.value.set(scale.heightCap, scale.foamDistance, scale.spread, scale.noiseScale);
    }
    // wave height grows with the hull (1 = a 16 m x 4.8 m galleon at the waterline); crest spacing
    // depends only on speed, as in a real wake
    uSize.value = THREE.MathUtils.clamp(Math.sqrt(ship.length*ship.beam/(16*4.8)), 0.3, 2.5);
    const bx = ship.bow.x, bz = ship.bow.z;
    if (!Number.isFinite(lastX) || Math.hypot(bx - lastX, bz - lastZ) >= pathStep) {
      head = (head + 1) % CAP; count = Math.min(count + 1, CAP);
      px[head] = bx; pz[head] = bz; dirx[head] = ship.dir.x; dirz[head] = ship.dir.z; spd[head] = ship.speed; born[head] = t;
      lastX = bx; lastZ = bz;
    }
    lead = Math.hypot(bx - px[head], bz - pz[head]);
    while (count && t - born[(head - count + 1 + CAP) % CAP] > lifetime) count--;
    if (count < 2) { mesh.visible = false; rect.w = 0; return rect; }
    let s = lead, prev = head;
    for (let n = 0; n < count; n++) {
      const i = (head - n + CAP) % CAP;
      if (n) s += Math.hypot(px[i] - px[prev], pz[i] - pz[prev]);
      prev = i;
      const half = scaleAware ? Math.min(ship.beam + s*0.5, uExtent.value*0.4) : Math.min(ship.beam + s*0.5 + 6, 160);
      for (let col = 0; col < COLS; col++) {
        const v = n*COLS + col, off = half*(col/(COLS - 1)*2 - 1);
        // ribbon point: this path point pushed sideways (the path point's own sideways direction)
        pos[v*3] = px[i] - dirz[i]*off; pos[v*3 + 1] = 0; pos[v*3 + 2] = pz[i] + dirx[i]*off;
        aS[v] = s; aC[v] = off; aAge[v] = Math.max(0, t - born[i]); aU[v] = spd[i];
      }
    }
    for (const a of Object.values(geo.attributes)) a.needsUpdate = true;
    geo.setDrawRange(0, (count - 1)*(COLS - 1)*6);
    mesh.visible = true;
    // picture centre: behind the ship, so most of the 400 m holds the trail; snapped to whole pixels
    const extent = uExtent.value, cell = extent/WAKE_RES;
    const cx = bx - ship.dir.x*(extent*0.4), cz = bz - ship.dir.z*(extent*0.4);
    uCenter.value.set(Math.round(cx/cell)*cell, Math.round(cz/cell)*cell);
    rect.set(uCenter.value.x, uCenter.value.y, extent, 1);
    return rect;
  }
  const clearColor = new THREE.Color();
  function render(renderer) {
    const prev = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    renderer.setRenderTarget(target); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
    if (mesh.visible) renderer.render(scene, cam);
    renderer.setRenderTarget(prev); renderer.setClearColor(clearColor, alpha);
  }
  // debug: where the path points are (for the Wake probes switch)
  function points() { const out = []; for (let n = 0; n < count; n += 6) { const i = (head - n + CAP) % CAP; out.push([px[i], pz[i]]); } return out; }
  return { texture: target.texture, update, render, points, uAmp, clear(){count=0;lastX=lastZ=NaN;mesh.visible=false;rect.w=0;} };
}
