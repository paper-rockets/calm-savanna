// 3D grass blades round the camera, ported from valley-sandbox (js/infinite/valley-grass.js,
// valley-grass-material.js, valley-grass-look.js). Blade shape, wind, colour gradient, lush/dry patches,
// bare dirt and translucency are the stylized-meadow app's, in metres.
//
// The ground near the camera is cut into squares (4 units). Each square gets its blades once, sitting exactly
// on the drawn ground (level 0 of the clipmap: a 4 m grid split into triangles a-c-b and b-c-d), only where the
// ground is grass: not beach, steep rock or water. Each square has three blade sets (close / middle / far)
// and shows one by its distance. Off when the camera is high up. Add ?grass=0 to the address to turn it off.
import * as THREE from 'three';
import { ITerrainWorld } from '../types';

const PHONE = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);

// detail levels: tile size (units), where close / middle end (units), and per set: blade rows (0 = Segments),
// share of blades kept, width multiplier
const DETAIL_LEVELS: Record<string, { tile: number; near: number; mid: number; sets: number[][] }> = {
  high: { tile: 4, near: 9, mid: 17, sets: [[0, 1, 1], [2, 0.85, 1.15], [1, 0.5, 1.7]] },
  low: { tile: 4, near: 6.5, mid: 13, sets: [[0, 1, 1], [2, 0.6, 1.35], [1, 0.35, 2.0]] },
};

export const GRASS = {
  unit: 2, // metres per app unit (human size)
  detail: PHONE ? 'low' : 'high',
  reach: PHONE ? 14 : 20, // units round the camera that get blades
  density: 67.6, minWidth: 0.06, maxWidth: 0.06, minLength: 0.15, maxLength: 0.25, tiltMax: 0.16, segments: 3,
  colorBottom: '#4f7c13', colorTop: '#79a01c', gradStart: 0.15, gradEnd: 1.0, gradPower: 1.6, brightness: 0.8,
  patchStrength: 0.73, patchScale: 0.9, patchBias: 1.6,
  dirtColor: '#ac956c', dirtCoverage: 0.2, dirtScale: 0.4, dirtSoftness: 0.06, dirtWarp: 0.2, dirtCut: 1.0, dirtBlend: 0.8,
  gndVarColor: '#c4a77d', gndVarStrength: 0.9, gndVarScale: 1.24, grainStrength: 0.95, grainScale: 6.7,
  tintFloor: 1,
  transColor: '#c1e54d', transStrength: 2.5, transPower: 6.4, transTip: 1.0,
  windStrength: 0.1, windSpeed: 1.3, windFreq: 0.47, windDir: 243, windTurb: 0.04, windLean: 0.05,
};

const col = () => new THREE.Color();
/** One set of uniforms shared by the blades and the ground paint (terrain-shader.ts). */
export const GRASS_U = {
  uGrassTime: { value: 0 }, uGrassCam: { value: new THREE.Vector3() }, uGrassReach: { value: 40 },
  uGrassOn: { value: 0 },
  uWindDir: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0 }, uWindSpeed: { value: 0 },
  uWindFreq: { value: 0 }, uWindTurb: { value: 0 }, uWindLean: { value: 0 },
  uGrassBottom: { value: col() }, uGrassTop: { value: col() }, uGradStart: { value: 0 }, uGradEnd: { value: 1 },
  uGradPower: { value: 1 }, uBrightness: { value: 1 },
  uPatchLush: { value: col() }, uPatchDry: { value: col() }, uPatchStrength: { value: 0 }, uPatchScale: { value: 1 }, uPatchBias: { value: 1 },
  uDirtColor: { value: col() }, uDirtCoverage: { value: 0 }, uDirtScale: { value: 1 }, uDirtSoftness: { value: 0.06 },
  uDirtWarp: { value: 0 }, uDirtCut: { value: 1 }, uDirtBlend: { value: 0.8 },
  uGndVarColor: { value: col() }, uGndVarStrength: { value: 0 }, uGndVarScale: { value: 1 },
  uGndGrainStrength: { value: 0 }, uGndGrainScale: { value: 1 }, uTintFloor: { value: 0 },
  uGSunDir: { value: new THREE.Vector3(0, 1, 0) }, uGSunColor: { value: new THREE.Color(1, 1, 1) },
  uTransColor: { value: col() }, uTransStrength: { value: 0 }, uTransPower: { value: 6 }, uTransTip: { value: 1 },
};

export function applyGrassUniforms(): void {
  const g = GRASS, u = GRASS_U, k = g.unit;
  const rad = (g.windDir * Math.PI) / 180;
  u.uWindDir.value.set(Math.cos(rad), Math.sin(rad));
  u.uWindStrength.value = g.windStrength * k; u.uWindSpeed.value = g.windSpeed; u.uWindFreq.value = g.windFreq / k;
  u.uWindTurb.value = g.windTurb; u.uWindLean.value = g.windLean * k;
  u.uGrassBottom.value.set(g.colorBottom); u.uGrassTop.value.set(g.colorTop);
  u.uGradStart.value = g.gradStart; u.uGradEnd.value = g.gradEnd; u.uGradPower.value = g.gradPower; u.uBrightness.value = g.brightness;
  u.uPatchLush.value.set(g.colorBottom); u.uPatchDry.value.set(g.colorTop);
  u.uPatchStrength.value = g.patchStrength; u.uPatchScale.value = g.patchScale / k; u.uPatchBias.value = g.patchBias;
  u.uDirtColor.value.set(g.dirtColor); u.uDirtCoverage.value = g.dirtCoverage; u.uDirtScale.value = g.dirtScale / k;
  u.uDirtSoftness.value = g.dirtSoftness; u.uDirtWarp.value = g.dirtWarp; u.uDirtCut.value = g.dirtCut; u.uDirtBlend.value = g.dirtBlend;
  u.uGndVarColor.value.set(g.gndVarColor); u.uGndVarStrength.value = g.gndVarStrength; u.uGndVarScale.value = g.gndVarScale / k;
  u.uGndGrainStrength.value = g.grainStrength; u.uGndGrainScale.value = g.grainScale / k; u.uTintFloor.value = g.tintFloor;
  u.uTransColor.value.set(g.transColor); u.uTransStrength.value = g.transStrength; u.uTransPower.value = g.transPower; u.uTransTip.value = g.transTip;
  u.uGrassReach.value = g.reach * k;
}
applyGrassUniforms();

/** The app's dirt mask and noise (shaders/groundMask.ts), word for word; groundDirt = 0 grass .. 1 bare dirt. */
export const GRASS_GLSL = /* glsl */ `
uniform float uDirtScale, uDirtCoverage, uDirtSoftness, uDirtWarp;
float _gmHash(vec2 p) {
  // whole-number hash: bit-exact on every graphics chip (the sandbox's float hash steps on phone chips)
  uvec2 q = uvec2(ivec2(floor(p)));
  uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
  h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
  return float(h >> 8) * (1.0 / 16777216.0);
}
float _gmNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(_gmHash(i),                  _gmHash(i + vec2(1.0, 0.0)), u.x),
    mix(_gmHash(i + vec2(0.0, 1.0)), _gmHash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float _gmFbm(vec2 p) {
  float v = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 4; i++) {
    v += a * _gmNoise(p);
    n += a;
    p = p * 2.03 + vec2(3.1, 7.7);
    a *= 0.5;
  }
  return v / max(n, 0.001);
}
float groundDirt(vec2 worldXZ) {
  vec2 p = worldXZ * uDirtScale;
  if (uDirtWarp > 0.001) {
    vec2 w = vec2(_gmFbm(p + vec2(11.3, 2.7)), _gmFbm(p + vec2(5.9, 17.1)));
    p += (w - 0.5) * uDirtWarp;
  }
  float n = _gmFbm(p);
  float threshold = 1.0 - uDirtCoverage;
  return smoothstep(threshold - uDirtSoftness, threshold + uDirtSoftness, n);
}
`;

// one blade, unit size (base width 1, height 1), flat in XY; seg rows and one tip vertex
function bladeShape(seg: number) {
  const pos = new Float32Array((seg * 2 + 1) * 3), nor = new Float32Array((seg * 2 + 1) * 3);
  for (let i = 0; i < seg; i++) {
    const t = i / seg, w = 0.5 * Math.pow(1 - t, 1.2);
    pos[i * 6] = -w; pos[i * 6 + 1] = t; pos[i * 6 + 3] = w; pos[i * 6 + 4] = t;
  }
  pos[seg * 6 + 1] = 1;
  for (let i = 2; i < nor.length; i += 3) nor[i] = 1;
  const idx: number[] = [];
  for (let i = 0; i < seg - 1; i++) { const l = i * 2; idx.push(l, l + 2, l + 1, l + 1, l + 2, l + 3); }
  const l = (seg - 1) * 2; idx.push(l, seg * 2, l + 1);
  return {
    pos: new THREE.BufferAttribute(pos, 3),
    nor: new THREE.BufferAttribute(nor, 3),
    idx: new THREE.BufferAttribute(new Uint16Array(idx), 1),
  };
}

const VERT_HEAD = /* glsl */ `
  attribute vec4 aBase;   // foot x, y, z (metres), turn (radians)
  attribute vec4 aShape;  // width, height (metres), lean (radians), grass amount 0..1
  uniform float uGrassTime, uGrassReach, uWindStrength, uWindSpeed, uWindFreq, uWindTurb, uWindLean, uWidthMul;
  uniform float uPatchScale, uDirtCut;
  uniform vec3 uGrassCam;
  uniform vec2 uWindDir;
  varying float vBH;
  varying float vDirt;
  varying float vPatch;
  varying vec3 vGWorld;
  varying vec3 vBladeN;
  ${GRASS_GLSL}
`;
const VERT_BODY = /* glsl */ `
  vec2 gFoot = aBase.xz;
  // blades thin out to nothing towards the edge of the ring, so it has no hard line
  float gFade = 1.0 - smoothstep(uGrassReach * 0.7, uGrassReach, distance(gFoot, uGrassCam.xz));
  vDirt = groundDirt(gFoot);
  vPatch = _gmFbm(gFoot * uPatchScale);
  float gShrink = (1.0 - uDirtCut * vDirt) * aShape.w * gFade;
  float gY = position.y;
  vBH = gY * gShrink;
  float gH = aShape.y * gShrink, gMask = vBH * vBH;
  vec2 gSide = vec2(cos(aBase.w), sin(aBase.w)), gFace = vec2(-gSide.y, gSide.x);
  vec3 transformed = vec3(gFoot.x, aBase.y, gFoot.y);
  transformed.xz += gSide * position.x * aShape.x * uWidthMul;
  transformed.y += gY * gH * cos(aShape.z);
  transformed.xz += gFace * gY * gH * sin(aShape.z);
  float gA = dot(gFoot, uWindDir) * uWindFreq;
  float gPri = sin(gA + uGrassTime * uWindSpeed);
  float gSec = sin(gA * 2.6 + uGrassTime * uWindSpeed * 1.8 + 1.3) * 0.35;
  float gTur = sin(dot(gFoot, vec2(-uWindDir.y, uWindDir.x)) * uWindFreq * 1.9 + uGrassTime * uWindSpeed * 0.7 + 2.6) * uWindTurb;
  transformed.xz += uWindDir * ((gPri + gSec + gTur) * uWindStrength + uWindLean) * gMask;
  vGWorld = transformed;
  vBladeN = vec3(gFace.x, 0.0, gFace.y);
`;
const FRAG_HEAD = /* glsl */ `
  varying float vBH;
  varying float vDirt;
  varying float vPatch;
  varying vec3 vGWorld;
  varying vec3 vBladeN;
  uniform vec3 uGrassBottom, uGrassTop, uDirtColor, uPatchLush, uPatchDry, uGSunDir, uGSunColor, uTransColor;
  uniform float uBrightness, uGradStart, uGradEnd, uGradPower, uDirtBlend, uPatchStrength, uPatchBias;
  uniform float uTransStrength, uTransPower, uTransTip;
  // same drifting cloud shadows as the terrain, so blades and ground darken together
  uniform float uTime, uCloudSpeed, uCloudScale, uCloudDensity, uCloudDarkness;
  uniform vec3 uSkyColor, uSunColor, uSunDirection;
  uniform float uAmbientIntensity, uSunIntensity;
  float gcHash(vec2 p) {
    uvec2 q = uvec2(ivec2(p));
    uint h = q.x * 0x9E3779B1u + q.y * 0x85EBCA77u;
    h ^= h >> 15; h *= 0x2C1B3C6Du; h ^= h >> 12; h *= 0x297A2D39u; h ^= h >> 15;
    return float(h >> 8) * (1.0 / 16777216.0);
  }
  float gcNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(gcHash(i), gcHash(i + vec2(1.0, 0.0)), u.x), mix(gcHash(i + vec2(0.0, 1.0)), gcHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float gcShadow(vec2 xz) {
    vec2 windDir = normalize(vec2(0.85, 0.45));
    vec2 p = (xz + windDir * uTime * uCloudSpeed) * uCloudScale;
    float c = (gcNoise(p) + gcNoise(p * 2.15 + vec2(4.2, 8.7)) * 0.48) / 1.48;
    float cutoff = 1.0 - uCloudDensity;
    return 1.0 - smoothstep(cutoff - 0.14, cutoff + 0.14, c) * uCloudDarkness;
  }
`;
const FRAG_COLOUR = /* glsl */ `
  float _gT = clamp((vBH - uGradStart) / max(uGradEnd - uGradStart, 0.001), 0.0, 1.0);
  _gT = pow(_gT, uGradPower);
  vec3 _bladeCol = mix(uGrassBottom, uGrassTop, _gT);
  float _pt = pow(clamp(vPatch, 0.0, 1.0), uPatchBias);
  _bladeCol = mix(_bladeCol, mix(uPatchLush, uPatchDry, _pt), uPatchStrength);
  _bladeCol = mix(_bladeCol, uDirtColor, vDirt * uDirtBlend);
  float _cloudShade = gcShadow(vGWorld.xz);
  vec4 diffuseColor = vec4(pow(max(_bladeCol, vec3(0.0)), vec3(1.0 / 2.2)) * uBrightness, opacity);
`;
const FRAG_TRANS = /* glsl */ `
  {
    // the terrain's own light on flat ground (terrain-shader.ts), so blades and ground match
    vec3 _Ls = normalize(uSunDirection);
    float _diff = smoothstep(0.0, 1.0, clamp((_Ls.y + 0.28) / 1.28, 0.0, 1.0));
    vec3 _lit = uSkyColor * uAmbientIntensity + uSunColor * (_diff * uSunIntensity * _cloudShade);
    vec3 _L = normalize(uGSunDir), _V = normalize(cameraPosition - vGWorld);
    float _back = pow(max(dot(_V, -_L), 0.0), uTransPower);
    float _thin = mix(1.0, vBH, uTransTip);
    float _edge = 1.0 - abs(dot(normalize(vBladeN), _L));
    float _sunLeft = smoothstep(0.62, 1.0, _cloudShade);
    vec3 _col = diffuseColor.rgb * _lit + uTransColor * uGSunColor * uTransStrength * _back * _thin * _edge * _sunLeft * 0.11;
    gl_FragColor = vec4(_col, 1.0);
  }
`;

function makeGrassMaterial(widthMul: number, cloudUniforms: Record<string, { value: unknown }>): THREE.MeshLambertMaterial {
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.toneMapped = false; // the terrain shader does not tone-map either
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, GRASS_U, cloudUniforms, { uWidthMul: { value: widthMul } });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace('#include <begin_vertex>', VERT_BODY)
      // every blade lit as if it faced straight up, so turned blades do not flicker light/dark (app)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n  transformedNormal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));');
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', FRAG_COLOUR)
      .replace('#include <opaque_fragment>', FRAG_TRANS)
      .replace('#include <colorspace_fragment>', '');   // screen colours already, like the terrain shader
  };
  return mat;
}

const NS = 4; // clipmap level 0 grid spacing (metres)
const HIGH = 100; // metres above the ground: higher than this, no blades
const REACH_MAX = PHONE ? 60 : 100;

const rnd = (s: number) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

interface Tile { cx: number; cz: number; meshes: THREE.Mesh[]; shown: number }

export function createValleyGrass(
  scene: THREE.Scene,
  camera: THREE.Camera,
  world: ITerrainWorld,
  sunLight: THREE.DirectionalLight,
  cloudUniforms: Record<string, { value: unknown }>
) {
  const off = new URLSearchParams(location.search).get('grass') === '0';
  const group = new THREE.Group();
  group.name = 'Valley grass';
  scene.add(group);
  const tiles = new Map<string, Tile>();
  let level = DETAIL_LEVELS[GRASS.detail] || DETAIL_LEVELS.high;
  let mats: THREE.MeshLambertMaterial[] = [];
  let shapes: ReturnType<typeof bladeShape>[] = [];
  let tileM = 8;
  const sea = () => world.config.seaLevel;

  function drop(t: Tile) { for (const m of t.meshes) { group.remove(m); m.geometry.dispose(); } }
  function reset() {
    for (const t of tiles.values()) drop(t);
    tiles.clear();
    for (const m of mats) m.dispose();
    level = DETAIL_LEVELS[GRASS.detail] || DETAIL_LEVELS.high;
    tileM = level.tile * GRASS.unit;
    mats = level.sets.map((s) => makeGrassMaterial(s[2], cloudUniforms));
    shapes = level.sets.map((s) => bladeShape(s[0] > 0 ? s[0] : GRASS.segments));
  }
  reset();

  // ground height where the drawn ground is: the 4 m grid split into triangles a-c-b and b-c-d
  function makeGround(x0: number, z0: number, size: number) {
    const gx0 = Math.floor(x0 / NS) * NS, gz0 = Math.floor(z0 / NS) * NS;
    const n = Math.ceil((x0 + size - gx0) / NS) + 1, m = Math.ceil((z0 + size - gz0) / NS) + 1;
    const H = new Float32Array(n * m);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) H[j * n + i] = world.getHeightAt(gx0 + i * NS, gz0 + j * NS);
    return (x: number, z: number) => {
      const u = (x - gx0) / NS, v = (z - gz0) / NS;
      const i = Math.min(n - 2, Math.max(0, Math.floor(u))), j = Math.min(m - 2, Math.max(0, Math.floor(v)));
      const fx = u - i, fz = v - j, a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
      return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    };
  }

  // how much grass grows (0..1), on a 2 m grid over the square: not on beach, water or steep rock
  function makeCover(x0: number, z0: number, size: number, groundAt: (x: number, z: number) => number) {
    const G = 2, n = Math.ceil(size / G) + 1, A = new Float32Array(n * n);
    const sl = sea();
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * G, z = z0 + j * G, h = groundAt(x, z);
      const above = h - sl;
      if (above < 1.2) continue;
      const slope = world.getSlopeAt(x, z); // 0 flat .. 1 vertical
      let a = 1 - Math.min(1, Math.max(0, (slope - 0.18) / 0.2)); // thins out on steep ground
      a *= Math.min(1, Math.max(0, (above - 1.2) / 2.6)); // beach edge: sparse, then full
      A[j * n + i] = Math.max(0, a);
    }
    return (x: number, z: number) => {
      const u = (x - x0) / G, v = (z - z0) / G;
      const i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), fx = u - i, fz = v - j, k = j * n + i;
      return A[k] * (1 - fx) * (1 - fz) + A[k + 1] * fx * (1 - fz) + A[k + n] * (1 - fx) * fz + A[k + n + 1] * fx * fz;
    };
  }

  function build(tx: number, tz: number): Tile {
    const T = tileM, x0 = tx * T, z0 = tz * T, k = GRASS.unit;
    const groundAt = makeGround(x0, z0, T), coverAt = makeCover(x0, z0, T, groundAt);
    const r = rnd((tx * 73856093) ^ (tz * 19349663) ^ (world.config.seed | 0));
    const want = Math.round(GRASS.density * level.tile * level.tile);
    const base = new Float32Array(want * 4), shape = new Float32Array(want * 4);
    let n = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < want; i++) {
      const x = x0 + r() * T, z = z0 + r() * T, turn = r() * Math.PI * 2, tilt = (r() - 0.5) * 2 * GRASS.tiltMax;
      const w = (GRASS.minWidth + r() * (GRASS.maxWidth - GRASS.minWidth)) * k;
      const h = (GRASS.minLength + r() * (GRASS.maxLength - GRASS.minLength)) * k;
      const a = coverAt(x, z), keep = r();
      if (keep > a * 1.25) continue;
      const y = groundAt(x, z) - 0.02;
      base.set([x, y, z, turn], n * 4); shape.set([w, h, tilt, Math.min(1, a * 1.15)], n * 4);
      lo = Math.min(lo, y); hi = Math.max(hi, y); n++;
    }
    const t: Tile = { cx: x0 + T / 2, cz: z0 + T / 2, meshes: [], shown: -1 };
    if (!n) return t;
    const aBase = new THREE.InstancedBufferAttribute(base.slice(0, n * 4), 4);
    const aShape = new THREE.InstancedBufferAttribute(shape.slice(0, n * 4), 4);
    const top = GRASS.maxLength * k + 0.5;
    const sphere = new THREE.Sphere(new THREE.Vector3(t.cx, (lo + hi + top) / 2, t.cz), Math.hypot(T * 0.71, (hi - lo + top) / 2) + 0.5);
    t.meshes = level.sets.map((s, i) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', shapes[i].pos); g.setAttribute('normal', shapes[i].nor); g.setIndex(shapes[i].idx);
      g.setAttribute('aBase', aBase); g.setAttribute('aShape', aShape);
      g.instanceCount = Math.max(1, Math.round(n * s[1]));
      g.boundingSphere = sphere;
      const m = new THREE.Mesh(g, mats[i]);
      m.castShadow = false; m.receiveShadow = false; m.visible = false; m.matrixAutoUpdate = false;
      group.add(m);
      return m;
    });
    return t;
  }

  const clock = performance.now();
  const sunDir = new THREE.Vector3();
  function update(): void {
    const cam = camera.position, k = GRASS.unit;
    GRASS_U.uGrassTime.value = ((performance.now() - clock) / 1000) % 3600;
    GRASS_U.uGrassCam.value.copy(cam);
    sunDir.copy(sunLight.position).sub(sunLight.target.position).normalize();
    GRASS_U.uGSunDir.value.copy(sunDir);
    GRASS_U.uGSunColor.value.copy(sunLight.color).multiplyScalar(sunLight.intensity);
    GRASS_U.uGrassOn.value = off ? 0 : 1;
    if (off) { group.visible = false; return; }
    const up = Math.max(0, cam.y - Math.max(world.getHeightAt(cam.x, cam.z), sea()));
    group.visible = up < HIGH;
    if (!group.visible) { GRASS_U.uGrassReach.value = GRASS.reach * k; return; }
    const R0 = GRASS.reach * k, R = Math.max(R0, Math.min(REACH_MAX, R0 + up * 0.9)), T = tileM, near = level.near * k, mid = level.mid * k;
    GRASS_U.uGrassReach.value = R;
    const ax = Math.floor((cam.x - R) / T), bx = Math.floor((cam.x + R) / T), az = Math.floor((cam.z - R) / T), bz = Math.floor((cam.z + R) / T);
    const need: [number, number, number, string][] = [];
    for (let tz = az; tz <= bz; tz++) for (let tx = ax; tx <= bx; tx++) {
      const d = Math.hypot((tx + 0.5) * T - cam.x, (tz + 0.5) * T - cam.z);
      if (d > R + T * 0.71) continue;
      const key = tx + ',' + tz;
      if (!tiles.has(key)) need.push([d, tx, tz, key]);
    }
    need.sort((a, b) => a[0] - b[0]);
    const per = need.length && need[0][0] < near ? (PHONE ? 2 : 4) : (PHONE ? 1 : 2);
    for (let i = 0; i < Math.min(per, need.length); i++) tiles.set(need[i][3], build(need[i][1], need[i][2]));
    for (const [key, t] of tiles) {
      const d = Math.hypot(t.cx - cam.x, t.cz - cam.z);
      if (d > R + T * 3) { drop(t); tiles.delete(key); continue; }
      const d3 = Math.hypot(d, up);
      const wantSet = d > R + T * 0.71 ? -1 : d3 < near ? 0 : d3 < mid ? 1 : 2;
      if (wantSet === t.shown) continue;
      for (const m of t.meshes) m.visible = false;
      if (wantSet >= 0 && t.meshes[wantSet]) t.meshes[wantSet].visible = true;
      t.shown = wantSet;
    }
  }
  return { group, update, tiles };
}
