// Painted valley's clouds as meshes you can fly round and through (owner 2026-11-13). Each cloud is built once,
// in workers, from the same shapes Painted valley ray-marches (painted-cloud-shape.js), with the paint's numbers
// worked out at every corner; the graphics card then only lays the paint on (lit / mid / shade / under, with the
// clean light-to-shade edge done per pixel). Drawing every cloud live from the camera cost ~140 ms a frame on
// this PC's graphics chip, so it is built once instead.
//  - every 9 km square of the world may hold one cloud; the biggest-looking ones round the camera are shown
//  - near clouds are built finer than far ones, and built again finer as you come close
//  - a change of sun builds them again (the shadows inside a cloud depend on it); the old ones stay until then
//  - in or near a cloud, a mist covers the view (thicker the deeper you are), so flying in never pops
import * as THREE from 'three';
import { cloudOfCell, towerOfBlock, TOWER_BLOCK, cumulusShape, mulberry, CELL, cloudDistance } from './painted-cloud-shape.js';

import { WANDERLUST_NIGHT, PAINTED_SURFACE_PHASE, NIGHT_LOOK } from './savanna-lighting.js';

export { cumulusShape, mulberry };

const vertex = /* glsl */ `
precision highp sampler3D;
attribute vec3 ns;
attribute vec3 bake;
uniform sampler3D uNoise;
uniform float uTime, uBillowK, uPhase, uScale, uBase, uGrow, uCy;
varying vec3 vN, vNs, vBake, vWorld;
varying float vLy;   // height in the cloud's own frame (world height before any tilt)
void main() {
  // billowing as in the owner's ray-marched clouds (cloud_try_a): noise layers at different sizes drift through the
  // cloud in different directions, so its lumps swell, merge and shrink. Here the noise bends the whole skin smoothly
  // (one smooth warp, the same for neighbouring corners), so the mesh never tears into spikes.
  vec3 q = position / uScale + vec3(uPhase);
  vec3 big = texture(uNoise, (q + vec3(0.55, 0.2, 0.37) * uTime) / 22.0).rgb - 0.5;
  vec3 med = texture(uNoise, (q * 1.13 - vec3(1.05, -0.4, 0.7) * uTime) / 8.0).gbr - 0.5;
  // the cloud's own height (same as world height for clouds that are not tipped: their mesh sits at y = centre)
  float wy = position.y + uCy;
  float lift = smoothstep(uBase - uScale * 0.3, uBase + uScale * 2.5, wy);   // flat bottoms stay flat
  vec3 bend = (big * 1.5 + med * 0.55) * uScale * uBillowK;
  bend.y *= lift;
  bend.xz *= 0.25 + 0.75 * lift;
  vec3 moved = position * uGrow + bend * uGrow;
  vec4 w = modelMatrix * vec4(moved, 1.0);
  vWorld = w.xyz;
  vLy = moved.y + uCy;
  vN = normal;
  vNs = ns;
  vBake = bake;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// smooth tiling 3D noise (3 independent channels) for the billowing, made once
let noise3D = null;
function billowNoise() {
  if (noise3D) return noise3D;
  const N = 32, P = 4, data = new Uint8Array(N * N * N * 4), lat = [];
  const r = mulberry(4242);
  for (let c = 0; c < 3; c++) { const a = new Float32Array(P * P * P); for (let i = 0; i < a.length; i++) a[i] = r(); lat.push(a); }
  const f = x => x * x * x * (x * (x * 6 - 15) + 10);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const gx = x / N * P, gy = y / N * P, gz = z / N * P;
    const x0 = Math.floor(gx), y0 = Math.floor(gy), z0 = Math.floor(gz);
    const u = f(gx - x0), v = f(gy - y0), w = f(gz - z0);
    const o = ((z * N + y) * N + x) * 4;
    for (let c = 0; c < 3; c++) {
      const L = lat[c], at = (i, j, k) => L[((k % P) * P + (j % P)) * P + (i % P)];
      const a = at(x0, y0, z0) + (at(x0 + 1, y0, z0) - at(x0, y0, z0)) * u, b = at(x0, y0 + 1, z0) + (at(x0 + 1, y0 + 1, z0) - at(x0, y0 + 1, z0)) * u;
      const d = at(x0, y0, z0 + 1) + (at(x0 + 1, y0, z0 + 1) - at(x0, y0, z0 + 1)) * u, e = at(x0, y0 + 1, z0 + 1) + (at(x0 + 1, y0 + 1, z0 + 1) - at(x0, y0 + 1, z0 + 1)) * u;
      const lo = a + (b - a) * v, hi = d + (e - d) * v;
      data[o + c] = Math.round((lo + (hi - lo) * w) * 255);
    }
    data[o + 3] = 255;
  }
  noise3D = new THREE.Data3DTexture(data, N, N, N);
  noise3D.format = THREE.RGBAFormat;
  noise3D.minFilter = noise3D.magFilter = THREE.LinearFilter;
  noise3D.wrapS = noise3D.wrapT = noise3D.wrapR = THREE.RepeatWrapping;
  noise3D.needsUpdate = true;
  return noise3D;
}

// Painted valley clouds.js paint(), per pixel from the numbers worked out at the corners
const fragment = /* glsl */ `
uniform vec3 uSunDir, uLit, uMid, uShade, uUnder, uHaze;
uniform float uPaintedPhase, uWanderlustNight;
uniform vec4 uNightLook;
uniform float uEdge, uBase, uScale, uHazeFar, uFoot, uFlat, uTop;
varying vec3 vN, vNs, vBake, vWorld;
varying float vLy;
void main() {
  vec3 Nf = normalize(vN);
  vec3 Ns = normalize(vNs);
  vec3 N = normalize(Ns * 0.8 + Nf);
  vec3 toEye = vec3(vWorld.x - cameraPosition.x, 0.0, vWorld.z - cameraPosition.z);
  vec3 L = normalize(uSunDir + vec3(0.0, 0.5, 0.0) - toEye / max(length(toEye), 1.0) * 0.3);
  float shadow = vBake.x;
  float open = vBake.y;
  float up = smoothstep(0.0, uScale * 7.0, vWorld.y - uBase);
  float light = (dot(N, L) * 0.5 + 0.5) * exp(-shadow * 1.3) + 0.1 * up + 0.04 * (open - 0.5) + 0.1 * N.y;
  float broad = (dot(Ns, L) * 0.5 + 0.5) * exp(-shadow) + 0.25 * up + 0.1 * Ns.y + 0.34 * (vBake.z - 0.5);
  vec3 inShade = mix(uShade, uMid, smoothstep(0.25, 0.85, broad));
  inShade *= 1.0 - 0.07 * (1.0 - smoothstep(0.1, 0.18, open));
  // the light/shade edge stays clean but never sharper than about two pixels (no stair-steps along it)
  float edge = max(uEdge, fwidth(light) * 1.2);
  // the far towers' lit side was one flat white: give it a gentle fall-off away from the sun
  vec3 lit = uLit * mix(1.0, mix(0.8, 1.0, smoothstep(0.58, 1.05, light)), uFoot);
  // painted blue-grey on the sunny side too (owner: sun behind you looked flat white): the lit paint turns
  // towards the mid colour where the cloud is deep, low or turned away from the sun, keeping white tops
  float core = smoothstep(0.55, 1.0, light) * smoothstep(0.45, 0.95, broad);
  lit = mix(mix(lit, uMid * 1.18 + vec3(0.04), 0.62), lit, core);
  vec3 col = mix(inShade, lit, smoothstep(0.575 - edge, 0.575 + edge, light));
  col = mix(uUnder, col, smoothstep(-0.2, 0.5, (vWorld.y - uBase) / (uScale * 2.2) + light));
  if (uFlat > 0.5) {
    // Savanna 2 painted look (owner's cloud sheet 2026-11-16, reference ref-6): cream-white sunlit tops and bumps, pale sky-blue
    // shade on the underside and in the folds between bumps, following the form (normal's up-ness, baked shadow, light), with a
    // soft slightly brushy edge between the two; the base a little deeper blue. Fixed colours (linear light).
    float ht = clamp((vLy - uBase) / max(uTop - uBase, 1.0), 0.0, 1.0);   // 0 at the bottom, 1 at the top (in the cloud's own frame)
    float upN = N.y * 0.5 + 0.5;   // 1 facing up, 0 facing down (the normal is in the cloud's own frame)
    float brush = sin(vWorld.x * 0.006 + sin(vWorld.z * 0.004 + vWorld.y * 0.011) * 2.0) * 0.5 + 0.5;
    float v = 0.42 * clamp(light, 0.0, 1.2) + 0.45 * upN + 0.30 * ht + 0.22 * (open - 0.5) - 0.16 * shadow + 0.05 * (brush - 0.5) - 0.22;
    float e = max(0.07, fwidth(v) * 1.5);
    // colours tuned so that after the game's colour grade they read as ref-6: cream (234,243,208), shade (200,228,218)
    // in the folds, deeper teal-blue (130,203,224) under the base
    vec3 cream = vec3(0.82, 0.97, 0.95);
    vec3 blue = mix(vec3(0.29, 0.60, 0.81), vec3(0.60, 0.74, 0.84), smoothstep(0.0, 0.45, v * 0.8 + ht * 0.4));
    if (uPaintedPhase > 1.5) {
      // Savanna 2 (uWanderlustNight = 1), Savanna Parallax 3D night: flat soft blue-violet clouds only a little lighter than
      // the royal blue sky (lit #5663c0, middle #4654b4, shade #3a48a6); the other painted savanna keeps its own night
      cream = mix(vec3(0.155, 0.218, 0.309), vec3(0.085, 0.165, 0.400), uWanderlustNight);   // night target picture 2026-11-22: dark navy clouds with a lighter blue edge (was violet 0.093, 0.125, 0.527)
      vec3 shade = mix(vec3(0.032, 0.051, 0.092), vec3(0.014, 0.030, 0.115), uWanderlustNight);   // was 0.042, 0.065, 0.382
      vec3 mid = mix(vec3(0.083, 0.120, 0.184), vec3(0.030, 0.062, 0.200), uWanderlustNight);   // was 0.061, 0.089, 0.457
      blue = mix(shade, mid, smoothstep(0.0, 0.45, v * 0.8 + ht * 0.4));
      // Savanna 2: Night look slider "Cloud brightness" (savanna-lighting.js NIGHT_LOOK.w)
      float nightK = mix(1.0, uNightLook.w, uWanderlustNight);
      cream *= nightK; blue *= nightK;
    } else if (uPaintedPhase > 0.5) {
      // The low sun catches the cloud's facing edge and underside. Thick folds remain rust-red.
      float sunFacing = max(dot(N, uSunDir), 0.0);
      // Savanna Parallax 3D sunset clouds (theme.js: ramp #c2321c to #ffc246): flat bright yellow lit from below,
      // the shade side a darker orange (never mauve), most of the cloud yellow
      // 2nd pass: the lit lower side (normal pointing down or at the sun) is bright yellow #ffc246 (linear 1.0, 0.54, 0.06
      // made a little brighter for the grade), the shaded upper side deep orange-red #c2321c (linear 0.54, 0.03, 0.01)
      float lowerLit = smoothstep(0.25, -0.45, N.y);
      float sf = smoothstep(0.0, 0.6, sunFacing);
      v += (sunFacing - 0.35) * 0.22 - N.y * 0.12 + 0.10 + lowerLit * 0.14;
      cream = mix(vec3(1.0, 0.42, 0.05), vec3(1.0, 0.72, 0.13), max(sf, lowerLit));
      blue = mix(vec3(0.50, 0.04, 0.012), vec3(0.78, 0.14, 0.025), smoothstep(0.0, 0.45, v * 0.8 + ht * 0.4));
    }
    col = mix(blue, cream, smoothstep(0.46 - e, 0.46 + e, v));
  }
  // far clouds sink into the haze
  vec3 rd = normalize(vWorld - cameraPosition);
  float t = length(vWorld - cameraPosition);
  float haze = (1.0 - exp(-t / uHazeFar)) * mix(1.0, 0.45, smoothstep(0.03, 0.35, rd.y));
  // horizon clouds: their low parts melt into the haze at the sea's edge
  haze = max(haze, uFoot * 0.92 * (1.0 - smoothstep(-400.0, 2600.0, vWorld.y)));
  // soft clouds: a little more haze, and the outline (where the skin turns away from the eye) fades into the haze
  haze = mix(haze, 1.0, uFoot * 0.12);
  float rim = 1.0 - smoothstep(0.05, 0.6, abs(dot(Nf, rd)));
  haze = mix(haze, 1.0, uFoot * rim * 0.75);
  if (uFlat > 0.5) {
    haze *= 0.35;   // flat look: far clouds stay white and crisp, only a light veil
    if (uPaintedPhase > 0.5 && uPaintedPhase < 1.5) haze *= 0.4;   // dusk: the far clouds keep their yellow and red instead of melting into the orange fog
    // thin rim: the outline melts a little into the sky colour where the skin turns away (opaque meshes, no edge smoothing on phones)
    col = mix(col, uHaze, (1.0 - smoothstep(0.0, 0.3, abs(dot(Nf, rd)))) * 0.2);
  }
  gl_FragColor = vec4(mix(col, uHaze, haze), 1.0);
  #include <colorspace_fragment>
}
`;

const mistVertex = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mistFragment = /* glsl */ `
uniform vec3 uColA, uColB;
uniform float uAlpha, uTime;
uniform vec2 uView, uDrift;
void main() {
  vec2 p = gl_FragCoord.xy / uView.y * 3.0 + uDrift;
  float n = 0.5 + 0.25 * sin(p.x * 1.7 + sin(p.y * 1.3 + uTime * 0.3)) + 0.25 * sin(p.y * 2.3 - p.x * 0.7 + uTime * 0.2);
  vec3 c = mix(uColA, uColB, clamp(n, 0.0, 1.0));
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  gl_FragColor.a = uAlpha;
}
`;

// Painted valley sky.js, the cloud colours for each height of the sun (degrees), in linear light
const KEYS = [
  { e: 2, lit: [1.6, 0.74, 0.4], mid: [0.82, 0.4, 0.42], shade: [0.27, 0.22, 0.45], under: [0.16, 0.14, 0.34] },
  { e: 11, lit: [1.5, 1.1, 0.7], mid: [0.84, 0.64, 0.56], shade: [0.34, 0.34, 0.52], under: [0.22, 0.22, 0.42] },
  { e: 27, lit: [1.26, 1.2, 1.08], mid: [0.62, 0.74, 0.86], shade: [0.37, 0.51, 0.7], under: [0.3, 0.44, 0.64] },
  { e: 50, lit: [1.24, 1.22, 1.16], mid: [0.62, 0.74, 0.86], shade: [0.37, 0.51, 0.7], under: [0.3, 0.44, 0.64] },
];
export function coloursAt(e) {   // also lights the plane's smoke puffs (flight-effects.js)
  let a = KEYS[0], b = KEYS[KEYS.length - 1];
  for (let i = 0; i < KEYS.length - 1; i++) if (e >= KEYS[i].e && e <= KEYS[i + 1].e) { a = KEYS[i]; b = KEYS[i + 1]; break; }
  if (e <= KEYS[0].e) b = a;
  if (e >= b.e) a = b;
  const t = a === b ? 0 : (e - a.e) / (b.e - a.e);
  const out = {};
  for (const k of ['lit', 'mid', 'shade', 'under']) out[k] = a[k].map((v, i) => v + (b[k][i] - v) * t);
  return out;
}

/**
 * @param options.seed which clouds; options.extra clouds of your own (cumulusShape); options.far how far clouds are
 * shown; options.max how many at once; options.cellsClose / cellsNear / cellsFar grid cells across a cloud's width
 * (closer than closeDist / nearDist / further)
 */
export function createPaintedCloudMeshes(scene, { seed = 1, extra = [], far = 42000, max = 14, cellsClose = 88, cellsNear = 48, cellsFar = 24, closeDist = 3000, nearDist = 14000, workers = 2, skinFade = 300, fogLength = 260, horizon = null, flat = false, billow = 1.6, cellCloud = cloudOfCell, towers = true } = {}) {
  extra.forEach((c, i) => { if (!c.key) c.key = 'extra' + i; });
  // Far clouds on the horizon (owner 2026-11-13: "a few at the horizon ... especially over the water ... really far
  // away"): a ring of low-detail heaped clouds that always stands the same distance away, round the camera, their
  // bases low so they sit on the sea's edge. Kept within ~42 km (centre + size) so the god-ray mask, which counts
  // anything past ~43 km as open sky, never takes them for sky. horizon: { cells, towerCells (finer, for the towers only), seed, towers: { count, dist, base, width, height }, banks: { same } } ([lo, hi] metres)
  const ring = [];
  if (horizon) {
    const r = mulberry(horizon.seed ?? 77);
    const range = ([lo, hi]) => lo + (hi - lo) * r();
    // giant towers far out (owner's pictures: a cumulus tower rising out of the sea's edge)
    const T = horizon.towers || { count: 0 };
    for (let i = 0; i < T.count; i++) {
      const a = (i + 0.25 + 0.5 * r()) / T.count * Math.PI * 2, d = range(T.dist);
      const c = cumulusShape(r, Math.sin(a) * d, Math.cos(a) * d, range(T.base), range(T.width), range(T.height), 30, 3);
      c.key = 'horizonTower' + i; c.follow = true; c.foot = 1; c.cells = horizon.towerCells; ring.push(c);
    }
    // a low band of heaped cloud all along the horizon
    const B = horizon.banks || { count: 0 };
    for (let i = 0; i < B.count; i++) {
      const a = (i + r() * 0.8) / B.count * Math.PI * 2, d = range(B.dist);
      const c = cumulusShape(r, Math.sin(a) * d, Math.cos(a) * d, range(B.base), range(B.width), range(B.height), 12, r() < 0.4 ? 1 : 0);
      c.key = 'horizonBank' + i; c.follow = true; c.foot = 1; ring.push(c);
    }
  }
  const group = new THREE.Group();
  group.name = 'Painted cloud meshes';
  scene.add(group);
  const shared = {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uLit: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uShade: { value: new THREE.Color() }, uUnder: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color(0.4, 0.67, 0.85) },
    uEdge: { value: 0.12 },
    uHazeFar: { value: 46000 },
    uTime: { value: 0 },
    uFlat: { value: flat ? 1 : 0 },
    uPaintedPhase: PAINTED_SURFACE_PHASE,
    uWanderlustNight: { value: Number(WANDERLUST_NIGHT) },
    uNightLook: NIGHT_LOOK,
    uBillowK: { value: billow },   // 0 = still shapes, 1 = gentle, more = stronger (owner 2026-11-15 'shape needs to change more': was 1)
    uNoise: { value: billowNoise() },
  };
  // the far horizon clouds are soft (owner: "the super far ones, can we make them soft?"): a wide light/shade edge
  // and outlines that fade into the haze. Solid, so the god-ray mask never takes them for sky.
  const makeMaterial = (c) => new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, fog: false, toneMapped: false,
    uniforms: { ...shared, uEdge: c.foot ? { value: 0.16 } : shared.uEdge, uBase: { value: c.base }, uTop: { value: c.hi ? c.hi[1] : c.base + c.scale * 7 }, uCy: { value: c.centre[1] }, uScale: { value: c.scale }, uFoot: { value: c.foot || 0 }, uGrow: { value: 1 }, uPhase: { value: (c.k || 0) * 7.3 + c.x * 0.0013 }, ...(c.foot ? { uBillowK: { value: 0 } } : {}) },
  });

  // mist over the view when in or near a cloud
  const mistU = {
    uColA: { value: new THREE.Color() }, uColB: { value: new THREE.Color() }, uAlpha: { value: 0 }, uTime: { value: 0 },
    uView: { value: new THREE.Vector2(1, 1) }, uDrift: { value: new THREE.Vector2() },
  };
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    vertexShader: mistVertex, fragmentShader: mistFragment, uniforms: mistU, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
  }));
  mist.frustumCulled = false;
  mist.renderOrder = 1e9;
  mist.visible = false;
  scene.add(mist);
  const settings = { skinFade, fogLength, morph: 3.5, fade: 4 };   // morph was 2 (owner 2026-11-15 'shape needs to change more')
    // morph: how fast shapes change; fade: seconds a cloud takes to form or melt away   // billow: uniforms.uBillowK.value; wind is set by update(..., speed)
  const wind = new THREE.Vector3();   // how far the whole sky has drifted (metres)

  const pool = Array.from({ length: workers }, () => {
    const w = new Worker(new URL('./painted-cloud-worker.js', import.meta.url), { type: 'module' });
    w.busy = null;
    w.onmessage = (e) => {
      if (e.data.billows) { if (!data) data = e.data.billows; return; }
      const job = w.busy; w.busy = null; finish(job, e.data.mesh); pump();
    };
    return w;
  });
  const queue = [];
  const live = new Map();
  const dying = new Map();   // clouds melting away (key -> rec)     // key -> { cloud, mesh, cells, sunKey, pending }
  let sunKey = '';
  let sunArr = [0, 1, 0];
  const dayElevation = THREE.MathUtils.degToRad(38), dayAzimuth = THREE.MathUtils.degToRad(218);
  const daySun = new THREE.Vector3(Math.cos(dayElevation) * Math.cos(dayAzimuth), Math.sin(dayElevation), Math.cos(dayElevation) * Math.sin(dayAzimuth));
  let data = null;  // the billows for the mist test on this thread, sent by a worker
  let lastBuildMs = 0, totalTriangles = 0;

  const slow = { finish: 0, update: 0, pick: 0 };
  function finish(job, m) {
    const tf = performance.now();
    try { finishInner(job, m); } finally { slow.finish = Math.max(slow.finish, performance.now() - tf); }
  }
  function finishInner(job, m) {
    const rec = live.get(job.key);
    lastBuildMs = m.ms;
    if (!rec) return;
    rec.pending = false;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
    g.setAttribute('ns', new THREE.BufferAttribute(m.ns, 3));
    g.setAttribute('bake', new THREE.BufferAttribute(m.bake, 3));
    g.setIndex(new THREE.BufferAttribute(m.index, 1));
    g.computeBoundingSphere();
    if (rec.mesh) { group.remove(rec.mesh); rec.mesh.geometry.dispose(); }
    else { rec.material = makeMaterial(rec.cloud); rec.grow = rec.cloud.follow ? 1 : 0; rec.material.uniforms.uGrow.value = rec.grow; }
    rec.mesh = new THREE.Mesh(g, rec.material);
    rec.mesh.position.set(...rec.cloud.centre);
    if (rec.cloud.stretch) rec.mesh.scale.set(rec.cloud.stretch, 1, rec.cloud.stretch);   // wide flat decks (savanna-painted.js)
    if (rec.cloud.follow) rec.mesh.position.add(followAt); else rec.mesh.position.add(wind);
    rec.mesh.updateMatrixWorld();
    rec.mesh.matrixAutoUpdate = false;
    rec.mesh.userData.triangles = m.triangles;
    group.add(rec.mesh);
    rec.cells = job.cells;
    rec.sunKey = job.sunKey;
  }
  function pump() {
    for (const w of pool) {
      if (w.busy || !queue.length) continue;
      const job = queue.shift();
      const rec = live.get(job.key);
      if (!rec) continue;
      w.busy = job;
      const c = rec.cloud;
      w.postMessage({ job, cloud: { puffs: c.puffs, base: c.base, scale: c.scale, lo: c.lo, hi: c.hi, centre: c.centre, k: c.k, soft: c.soft }, sun: sunArr, cells: job.cells });
    }
  }
  function want(rec, cells) {
    if (rec.pending) return;
    rec.pending = true;
    queue.push({ key: rec.cloud.key, cells, sunKey });
  }

  const picked = new THREE.Vector3(1e12, 0, 0);
  const eyeShift = new THREE.Vector3();
  let windSpeed = 0, ringTurn = 0;
  const followAt = new THREE.Vector3();   // where the horizon ring stands: the camera, along the ground
  let chosen = [];
  function pick(eye) {
    const list = [];
    const ci = Math.floor(eye.x / CELL), cj = Math.floor(eye.z / CELL), reach = Math.ceil(far / CELL);
    const consider = (c) => {
      const dist = Math.hypot(c.x - eye.x, c.z - eye.z);
      if (dist > far) return;
      // clouds already in the sky get a head start, so small changes in the ranking do not swap clouds in and out
      list.push({ c, dist, size: (c.width + c.radius) / Math.max(dist, 1) * (live.has(c.key) || dying.has(c.key) ? 1.3 : 1) });
    };
    for (let j = cj - reach; j <= cj + reach; j++) for (let i = ci - reach; i <= ci + reach; i++) { const c = cellCloud(i, j, seed); if (c) consider(c); }
    if (towers) {
    const bi = Math.floor(ci / TOWER_BLOCK), bj = Math.floor(cj / TOWER_BLOCK), bReach = Math.ceil(reach / TOWER_BLOCK);
    for (let j = bj - bReach; j <= bj + bReach; j++) for (let i = bi - bReach; i <= bi + bReach; i++) { const c = towerOfBlock(i, j, seed); if (c) consider(c); }
    }
    for (const c of extra) consider(c);
    list.sort((a, b) => b.size - a.size);
    chosen = list.slice(0, max);
    // pinned clouds (Savanna painted's composed opening sky) are always shown, on top of max
    for (let i = max; i < list.length; i++) if (list[i].c.pin) chosen.push(list[i]);
    // a cloud already in the sky within 15 km stays (up to 8 over max): a small near cloud used to lose its place to a big
    // far tower and shrink away in plain view (owner 2026-11-15 'some clouds become super small and disappear')
    for (let i = max, extraKept = 0; i < list.length && extraKept < 8; i++) {
      const e = list[i];
      if (!e.c.pin && e.dist < 15000 && (live.has(e.c.key) || dying.has(e.c.key))) { chosen.push(e); extraKept++; }
    }
    const keep = new Set();
    // nearest first into the build queue
    for (const { c, dist } of [...chosen].sort((a, b) => a.dist - b.dist)) {
      keep.add(c.key);
      let rec = live.get(c.key);
      if (!rec && dying.has(c.key)) { rec = dying.get(c.key); dying.delete(c.key); live.set(c.key, rec); }
      if (!rec) { rec = { cloud: c, mesh: null, cells: 0, sunKey: '', pending: false }; live.set(c.key, rec); }
      const edge = dist - c.width * 0.5;
      const cells = c.cells || (edge < closeDist ? cellsClose : edge < nearDist ? cellsNear : cellsFar);
      if (!rec.mesh || rec.cells < cells || rec.sunKey !== sunKey) want(rec, Math.max(cells, rec.cells));
    }
    for (const c of ring) {
      keep.add(c.key);
      let rec = live.get(c.key);
      if (!rec) { rec = { cloud: c, mesh: null, cells: 0, sunKey: '', pending: false }; live.set(c.key, rec); }
      if (!rec.mesh || rec.sunKey !== sunKey) want(rec, c.cells || horizon.cells || 20);
    }
    for (const [key, rec] of live) if (!keep.has(key)) {
      // a cloud that is no longer wanted melts away instead of vanishing
      if (rec.mesh) dying.set(key, rec);
      live.delete(key);
    }
    for (let i = queue.length - 1; i >= 0; i--) if (!live.has(queue[i].key)) queue.splice(i, 1);
    pump();
  }

  const size = new THREE.Vector2();
  const tiltAxis = new THREE.Vector3(), camDir = new THREE.Vector3();
  return {
    group,
    uniforms: shared,
    settings,
    /** sunDir normalised; haze THREE.Color (linear); night 0..1 */
    setLight(sunDir, haze, night = 0) {
      shared.uSunDir.value.copy(sunDir).normalize();
      const k = coloursAt(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(shared.uSunDir.value.y, -1, 1))));
      const dim = 1 - 0.82 * night;
      for (const [name, u] of [['lit', 'uLit'], ['mid', 'uMid'], ['shade', 'uShade'], ['under', 'uUnder']]) shared[u].value.setRGB(k[name][0] * dim, k[name][1] * dim, k[name][2] * dim);
      if (haze) shared.uHaze.value.copy(haze);
      mistU.uColA.value.copy(shared.uMid.value).lerp(shared.uLit.value, 0.45);
      mistU.uColB.value.copy(shared.uLit.value).multiplyScalar(0.92);
      // the shadows inside a cloud are built for one sun: build again once it has moved ~4 degrees
      // Painted dusk and night use the existing baked cloud shapes. Their light is
      // evaluated against the actual sun above, so the preset can change without rebuilding meshes.
      if (flat && PAINTED_SURFACE_PHASE.value > 0.5 && sunKey) return;
      const s = flat && PAINTED_SURFACE_PHASE.value > 0.5 ? daySun : shared.uSunDir.value;
      const key = [s.x, s.y, s.z].map(v => Math.round(v * 14)).join();
      if (key !== sunKey) {
        sunKey = key; sunArr = [s.x, s.y, s.z];
        queue.length = 0;
        for (const rec of live.values()) { rec.pending = false; want(rec, rec.cells || cellsFar); }
        pump();
      }
    },
    update(dt, camera, renderer, speed = 0) {
      windSpeed = speed;
      const tu = performance.now();
      // the sky drifts: clouds are picked as if the camera had moved the other way, then placed + wind
      wind.x -= windSpeed * dt; wind.z -= windSpeed * 0.22 * dt;
      shared.uTime.value += dt * 0.12 * settings.morph;
      eyeShift.set(camera.position.x - wind.x, camera.position.y, camera.position.z - wind.z);
      if (Math.hypot(eyeShift.x - picked.x, eyeShift.z - picked.z) > 400) { picked.copy(eyeShift); pick(picked); }
      const step = dt / Math.max(0.01, settings.fade);
      const place = (rec, g) => {
        rec.grow = g;
        rec.material.uniforms.uGrow.value = g * g * (3 - 2 * g);
        rec.mesh.position.set(rec.cloud.centre[0] + wind.x, rec.cloud.centre[1], rec.cloud.centre[2] + wind.z);
        if (rec.cloud.stretch) {
          // flat painted decks: tipped towards the eye by most of the angle you look up at them, so from the ground you see
          // their side (cream heads, blue foot) as in the paintings, not a big flat underside
          let dx = rec.mesh.position.x - camera.position.x, dz = rec.mesh.position.z - camera.position.z, dh = Math.max(1, Math.hypot(dx, dz));
          const a = THREE.MathUtils.clamp(Math.atan2(rec.mesh.position.y - camera.position.y, dh) * 0.85, -0.7, 0.7);
          // soft clouds (Savanna painted) tip about the camera's own sideways axis, so a base that runs across the view stays level
          if (rec.cloud.soft) { camera.getWorldDirection(camDir); dx = camDir.x; dz = camDir.z; dh = Math.max(1e-4, Math.hypot(dx, dz)); }
          tiltAxis.set(-dz / dh, 0, dx / dh);
          rec.mesh.quaternion.setFromAxisAngle(tiltAxis, a);
        }
        rec.mesh.updateMatrix(); rec.mesh.updateMatrixWorld();   // matrixAutoUpdate is off: updateMatrix() makes the move count
      };
      for (const rec of live.values()) if (!rec.cloud.follow && rec.mesh) place(rec, Math.min(1, rec.grow + step));
      for (const [key, rec] of dying) {
        const g = rec.grow - step;
        if (g <= 0) { group.remove(rec.mesh); rec.mesh.geometry.dispose(); rec.material.dispose(); dying.delete(key); }
        else place(rec, g);
      }
      // the horizon ring goes where the camera goes
      followAt.set(camera.position.x, 0, camera.position.z);
      // and slides slowly round it with the wind, so the horizon is not frozen (owner 2026-11-15: 'completely still')
      ringTurn += dt * windSpeed / 30000 * 2.5;
      const rc = Math.cos(ringTurn), rs = Math.sin(ringTurn);
      for (const c of ring) { const rec = live.get(c.key); if (rec && rec.mesh) { rec.mesh.position.set(c.centre[0] * rc - c.centre[2] * rs + followAt.x, c.centre[1], c.centre[0] * rs + c.centre[2] * rc + followAt.z); rec.mesh.updateMatrix(); rec.mesh.updateMatrixWorld(); } }
      // how deep in a cloud the eye is (or how near its skin)
      let d = 1e9;
      const p = camera.position;
      const ex = p.x - wind.x, ez = p.z - wind.z;
      for (const { c } of chosen) {
        if (Math.hypot(ex - c.centre[0], p.y - c.centre[1], ez - c.centre[2]) > c.radius + c.scale * 3 + settings.skinFade) continue;
        if (data) d = Math.min(d, cloudDistance(c, data, ex, p.y, ez, true));
      }
      const into = settings.skinFade - d;
      const a = into > 0 ? Math.min(0.97, 1 - Math.exp(-into / settings.fogLength)) : 0;
      mistU.uAlpha.value += (a - mistU.uAlpha.value) * Math.min(1, dt * 8);
      mist.visible = mistU.uAlpha.value > 0.004;
      mistU.uTime.value += dt;
      if (renderer) { renderer.getDrawingBufferSize(size); mistU.uView.value.copy(size); }
      // the mist drifts past as you fly
      mistU.uDrift.value.set(p.x * 0.0011 + p.z * 0.0007, p.y * 0.0015);
      totalTriangles = 0;
      for (const rec of live.values()) if (rec.mesh) totalTriangles += rec.mesh.userData.triangles;
      slow.update = Math.max(slow.update, performance.now() - tu);
    },
    windOffset: () => wind,
    setVisible(v) { group.visible = v; if (!v) mist.visible = false; },
    /** Soft ground shadows: one ellipse [x, z, rx, rz] per shown cloud where the sun throws it. */
    footprints(sunDir, groundY = 20) {
      const out = [];
      if (!group.visible || !sunDir || sunDir.y < 0.12) return out;
      for (const rec of [...live.values(), ...dying.values()]) {
        if (!rec.mesh || rec.cloud.follow) continue;
        // shadows thrown half as far as the real sun would (owner 2026-11-15 'still dont see shadows'): with the sun behind you
        // the shadows of the clouds you see fell 5-10 km away in the haze; now they lie closer under their clouds, as painted
        const c = rec.cloud, k = (c.centre[1] - groundY) / sunDir.y * 0.5, g = rec.grow ?? 1;
        if (g < 0.05) continue;
        out.push([c.x + wind.x - sunDir.x * k, c.z + wind.z - sunDir.z * k, c.width * 0.42 * g, c.width * 0.36 * g]);
      }
      return out;
    },
    list: () => chosen.map(({ c, dist }) => ({ x: c.x, z: c.z, base: c.base, width: c.width, height: c.height, centre: c.centre, dist: Math.round(dist) })),
    stats: () => ({ shown: [...live.values()].filter(r => r.mesh).length, chosen: chosen.length, queued: queue.length, building: pool.filter(w => w.busy).length, triangles: totalTriangles, lastBuildMs: Math.round(lastBuildMs), mist: +mistU.uAlpha.value.toFixed(2), slowest: { ...slow } }),
  };
}
