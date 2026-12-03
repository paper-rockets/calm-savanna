// Settings, shader values and shared GLSL for the valley's 3D grass (valley-grass.js, valley-grass-material.js)
// and its bare dirt on the ground (valley-ground.js). All numbers are the stylized-meadow app's own
// (E:\Z A\stylized-meadow, src/components/grassField: utils/controls.ts, utils/detail.ts, presets.ts "Spring"),
// in the app's units; `unit` says how many metres one app unit is here. Owner 2026-11-12: grass at human
// (Kiki) size: Kiki is about 2 m tall, so 1 unit = 2 m and blades are 0.3-0.5 m tall.
// The Grass panel (valley-grass-panel.js) changes them live and keeps them in localStorage 'valleyGrass'.
import * as THREE from 'three';

const PHONE = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);

// the app's three detail levels (utils/detail.ts): tile size, where close / middle end, and per set:
// blade rows (0 = Segments), share of blades kept, width multiplier
export const DETAIL_LEVELS = {
  full: { tile: 4, near: Infinity, mid: Infinity, sets: [[0, 1, 1], [0, 1, 1], [0, 1, 1]] },
  high: { tile: 4, near: 9, mid: 17, sets: [[0, 1, 1], [2, 0.85, 1.15], [1, 0.5, 1.7]] },
  low: { tile: 4, near: 6.5, mid: 13, sets: [[0, 1, 1], [2, 0.6, 1.35], [1, 0.35, 2.0]] },
};

export const GRASS_DEFAULTS = {
  unit: 2,                    // metres per app unit (human / Kiki scale)
  detail: PHONE ? 'low' : 'high',
  reach: PHONE ? 14 : 20,     // app units round the camera that get blades (the app's field is 28 units across)
  // Blades (rebuilds). Density: the app asks 300 per unit² but caps the field at 53,000 blades on 784 unit²,
  // so what it really draws is about 67.6 per unit².
  density: 67.6, minWidth: 0.06, maxWidth: 0.06, minLength: 0.15, maxLength: 0.25, tiltMax: 0.16, segments: 3,
  // Colour
  colorBottom: '#4f7c13', colorTop: '#79a01c', gradStart: 0.15, gradEnd: 1.0, gradPower: 1.6, brightness: 0.8,
  // Patches (lush / dry drifts, linked to the blade colours as in the app)
  patchStrength: 0.73, patchScale: 0.9, patchBias: 1.6,
  // Ground: bare dirt
  dirtColor: '#ac956c', dirtCoverage: 0.41, dirtScale: 0.4, dirtSoftness: 0.06, dirtWarp: 0.2, dirtCut: 1.0, dirtBlend: 0.8,
  gndVarColor: '#c4a77d', gndVarStrength: 0.9, gndVarScale: 1.24, grainStrength: 0.95, grainScale: 6.7,
  tintFloor: 1,               // paint the ground under the blades in the grass colour (app: Tint Ground To Match)
  // Translucency (sun shining through the blades)
  transColor: '#c1e54d', transStrength: 2.5, transPower: 6.4, transTip: 1.0,
  // Wind
  windStrength: 0.1, windSpeed: 1.3, windFreq: 0.47, windDir: 243, windTurb: 0.04, windLean: 0.05,
};
// the ones that need the blades placed again
export const REBUILD = ['unit', 'detail', 'density', 'minWidth', 'maxWidth', 'minLength', 'maxLength', 'tiltMax', 'segments'];

// savanna island (terrain=island-savanna, savanna-land.js): dry gold blades, red earth, and its own saved settings
const SAVANNA = /[?&]terrain=island-savanna2?(&|$)/.test(location.search);
if (SAVANNA) Object.assign(GRASS_DEFAULTS, { colorBottom: '#7d6a24', colorTop: '#d8b85e', transColor: '#ecd27a', dirtColor: '#a8643a', gndVarColor: '#b98a52', dirtCoverage: 0.5 });
// Savanna painted (island-savanna2): this grass only paints the ground there (no blades, valley-look.js), in the gold of
// the tall painted blades and with no bare red earth, so the ground between and past the blades matches them
// (owner 2026-11-16 "we need better blending"); its own saved settings key, so the savanna's Grass panel settings don't reach it
const PAINTED2 = /[?&]terrain=island-savanna2(&|$)/.test(location.search);
if (PAINTED2) Object.assign(GRASS_DEFAULTS, { colorBottom: '#e2a92e', colorTop: '#efbd48', dirtCoverage: 0, patchStrength: 0.5 });
const KEY = PAINTED2 ? 'savannaPaintedGround' : SAVANNA ? 'savannaGrass' : 'valleyGrass';
export const GRASS = { ...GRASS_DEFAULTS };
try { Object.assign(GRASS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private window */ }
export function saveGrass() { try { localStorage.setItem(KEY, JSON.stringify(GRASS)); } catch (e) { /* ignore */ } }

const col = () => new THREE.Color();
// one set of uniforms shared by the blades and the ground paint
export const GRASS_U = {
  uGrassTime: { value: 0 }, uGrassCam: { value: new THREE.Vector3() }, uGrassReach: { value: 40 },
  uGrassOn: { value: 0 },                                   // 0 = no blades and no dirt (other terrains, &grass=0)
  uWindDir: { value: new THREE.Vector2(1, 0) }, uWindStrength: { value: 0 }, uWindSpeed: { value: 0 },
  uWindFreq: { value: 0 }, uWindTurb: { value: 0 }, uWindLean: { value: 0 },
  uGrassBottom: { value: col() }, uGrassTop: { value: col() }, uGradStart: { value: 0 }, uGradEnd: { value: 1 },
  uGradPower: { value: 1 }, uBrightness: { value: 1 },
  uPatchLush: { value: col() }, uPatchDry: { value: col() }, uPatchStrength: { value: 0 }, uPatchScale: { value: 1 }, uPatchBias: { value: 1 },
  uDirtColor: { value: col() }, uDirtCoverage: { value: 0 }, uDirtScale: { value: 1 }, uDirtSoftness: { value: 0.06 },
  uDirtWarp: { value: 0 }, uDirtCut: { value: 1 }, uDirtBlend: { value: 0.8 },
  uGndVarColor: { value: col() }, uGndVarStrength: { value: 0 }, uGndVarScale: { value: 1 },
  uGndGrainStrength: { value: 0 }, uGndGrainScale: { value: 1 }, uTintFloor: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
  uTransColor: { value: col() }, uTransStrength: { value: 0 }, uTransPower: { value: 6 }, uTransTip: { value: 1 },
};

// settings -> shader values (scales are per app unit, so they are divided by metres per unit)
export function applyGrassUniforms() {
  const g = GRASS, u = GRASS_U, k = g.unit;
  const rad = g.windDir * Math.PI / 180;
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

// The app's dirt mask and noise (shaders/groundMask.ts), word for word; groundDirt = 0 grass .. 1 bare dirt
export const GRASS_GLSL = /* glsl */`
uniform vec3  uDirtColor;
uniform float uDirtScale, uDirtCoverage, uDirtSoftness, uDirtWarp;
float _gmHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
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
