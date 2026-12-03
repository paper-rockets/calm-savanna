// Painted savanna look (owner 2026-11-15: a picture of flat golden grass, bright saturated sky, few flat clouds, lavender
// far hills). A separate opt-in mode: ?terrain=island-savanna2 (always painted) or ?terrain=island-savanna&look=painted (painted colours on the normal savanna shape). Without that address nothing here runs, so the
// normal savanna and the sandbox island stay exactly as they are. Colours and light only (no extra detail, no cost).
// Codex-made images (cloud shapes, grass strokes, leaf clumps) can be added on top later.
import { mulberry, CELL } from './painted-cloud-shape.js';
import { SAVANNA2_START_ANGLE } from './savanna2-land.js';
import { VALLEY_GROUND } from './valley-ground.js';

import { PAINTED_SAVANNA, PAINTED_DUSK, PAINTED_NIGHT, WANDERLUST_NIGHT, WANDERLUST_NIGHT_PALETTE } from './savanna-lighting.js';

export { PAINTED_SAVANNA };
export const SAVANNA2_OPENING_LENS = { desktop: 42, portrait: 60, pitch: 3.9, desktopTurn: -.025 };

export const PAINTED_CLOUD_MAX = 24;  // normal game: 30. All directions round you, so about 8-10 of them are in view

// Painted savanna clouds (owner 2026-11-16, reference pictures in reference/savanna-painted/): round heaped cumulus heads
// sitting on a flat base that runs out sideways into long thin tapering wisps, small flat puffs, and thin streaks.
// Built from flattened puffs (5th number of a puff = vertical squash, painted-cloud-shape.js) and marked `soft` (smooth round
// bumps, no fine billows) and `cells` (grid cells across the cloud, from its size). Painted flat by painted-cloud-mesh.js (flat: true).
const HEAD_SIZES = [1, 0.68, 0.5, 0.38];
export function paintedCumulus(random, { x, z, base, W, H, turn, heads, thin = 1, cells = 56, key, pin = false }) {
  const L = [];   // [along, height, across, radius, squash] before turning
  const minRy = W * 0.5 / cells;   // a flat puff is never thinner than the grid can show
  const flat = (u, v, r, sq, lift = 0.75) => {
    const ry = Math.max(r * sq, minRy);
    L.push([u, base + ry * lift, v, r, ry / r]);
  };
  const shift = (random() - 0.5) * W * 0.18;
  // heads: round domes of different sizes, each a big sphere with smaller bumps round its top and shoulders
  const slots = Array.from({ length: heads }, (_, i) => i);
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const span = W * 0.46;
  for (let i = 0; i < heads; i++) {
    const R = H * 0.5 * HEAD_SIZES[i] * (0.92 + 0.16 * random());
    const slot = heads === 1 ? 0.5 : slots[i] / (heads - 1);
    const u = shift + (slot - 0.5) * span + (random() - 0.5) * W * 0.03;
    const cy = base + R * 0.8, v0 = (random() - 0.5) * R * 0.2;
    L.push([u, cy, v0, R, 1]);
    L.push([u + (random() - 0.5) * R * 0.4, cy + R * 0.98, v0, R * (0.48 + 0.1 * random()), 1]);   // a rounded cap on top
    const nb = 4 + (R > H * 0.3 ? 1 : 0);
    for (let b = 0; b < nb; b++) {
      const th = -1.15 + 2.3 * (b + 0.15 + 0.7 * random()) / nb;
      const rb = R * (0.42 + 0.28 * random());
      L.push([u + Math.sin(th) * R * 0.82, cy + Math.cos(th) * R * 0.74, v0 + (random() - 0.5) * R * 0.3, rb, 1]);
    }
    for (const side of [-1, 1]) {   // low shoulders where the dome meets the flat base
      const rb = R * (0.4 + 0.12 * random());
      L.push([u + side * R * (0.85 + 0.2 * random()), base + rb * 0.5, v0 + (random() - 0.5) * R * 0.3, rb, 0.75]);
    }
  }
  // the foot: flat wide puffs along the length, thinning out to a point at both ends
  // (2026-11-17, target ref-6: the base runs out much further than the heads, as long thin streaks)
  const longL = random() < 0.5;
  const lenL = (longL ? 1.25 : 1.0) + 0.2 * random(), lenR = (longL ? 1.0 : 1.25) + 0.2 * random();
  const nf = 15;
  const rF = W * 0.12 * thin;
  for (let f = 0; f < nf; f++) {
    const t = f / (nf - 1) * 2 - 1;
    const profile = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 1.7)), 0.75);
    const r = Math.max(W * 0.04, rF * profile * (0.85 + 0.3 * random()));
    flat(shift + t * W * 0.5 * (t < 0 ? lenL : lenR), (random() - 0.5) * W * 0.05, r, 0.2 + 0.06 * Math.abs(t));
  }
  // a second, thinner streak just under the foot on each side, running out past it to a fine point
  if (heads) for (const side of [-1, 1]) {
    const reach = W * 0.5 * (side < 0 ? lenL : lenR) * (1.15 + 0.2 * random());
    const from = W * 0.12 * (0.5 + random()), n = 6, dip = -W * 0.008 * (1 + random());
    for (let f = 0; f < n; f++) {
      const t = f / (n - 1);
      const r = Math.max(W * 0.035, W * 0.075 * thin * (1 - t * 0.7));
      L.push([shift + side * (from + (reach - from) * t), base + dip, (random() - 0.5) * W * 0.04, r, Math.max(0.12, minRy / r)]);
    }
  }
  const ax = Math.cos(turn), az = Math.sin(turn);
  const puffs = L.map(([u, y, v, r, sq]) => [x + ax * u - az * v, y, z + az * u + ax * v, r, sq]);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of puffs) {
    const ext = [p[3], p[3] * p[4], p[3]];
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - ext[a]); hi[a] = Math.max(hi[a], p[a] + ext[a]); }
  }
  const centre = lo.map((n, a) => (n + hi[a]) / 2);
  return {
    puffs, base, scale: Math.max(H * 0.05, W * 0.012), x, z, width: W, height: H, lo, hi, centre,
    radius: Math.hypot(...hi.map((n, a) => n - lo[a])) / 2, k: Math.floor(random() * 14), stretch: 1, soft: true, cells, key, pin,
  };
}

// Ambient clouds (the sky round you when you turn away from the opening view): one at most in each CELL (2.8 km) square, always
// the same for the same square. Same recipe as the opening sky: big heaps with heads, small flat puffs, thin streaks.
const savCache = new Map();
export function savannaCloudOfCell(i, j, seed = 1) {
  const key = 'S' + i + ',' + j + ',' + seed;
  if (savCache.has(key)) return savCache.get(key);
  // mixed hash (a plain xor of i and j gave some squares the same numbers, so twin clouds)
  let h = Math.imul(i | 0, 0x9e3779b1) ^ 0x5a7a;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) ^ Math.imul(j | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 13), 0x27d4eb2f) ^ Math.imul(seed | 0, 0x165667b1);
  const random = mulberry((h ^ (h >>> 16)) >>> 0);
  let cloud = null;
  if (random() < 0.8) {
    const kind = random(), x = (i + 0.15 + 0.7 * random()) * CELL, z = (j + 0.15 + 0.7 * random()) * CELL;
    // higher the further out, so they stand about 8-15 degrees above the horizon seen from the start (not straight overhead)
    const base = 500 + 0.1 * Math.hypot(x, z) + 450 * random(), turn = random() * Math.PI;
    let W, ratio, heads, thin = 1, cells;
    if (kind < 0.35) { W = 1700 + 900 * random(); ratio = 0.3; heads = 2 + (random() < 0.4 ? 1 : 0); cells = 56; }
    else if (kind < 0.8) { W = 800 + 600 * random(); ratio = 0.26; heads = 1; cells = 40; }
    else { W = 1300 + 900 * random(); ratio = 0.07; heads = 0; thin = 0.6; cells = 44; }
    cloud = paintedCumulus(random, { x, z, base, W, H: W * ratio, turn, heads, thin, cells, key });
  }
  savCache.set(key, cloud);
  return cloud;
}

// what main.js hands createPaintedCloudMeshes in this mode: the shapes above, flat paint, cheaper meshes.
// billow 3: the clouds slowly swell and change shape (owner 2026-11-16 'slowly move and shift shapes'; the bend is measured in
// the cloud's own small scale, so it needs a bigger number than the old clouds' 1.6). They drift with the game's wind.
// The original painted savanna uses cloud cards. Savanna 2 enables these meshes with its opening sky.
export const PAINTED_CLOUD_OPTIONS = { max: 0, cellCloud: savannaCloudOfCell, towers: false, horizon: null, flat: true, billow: 3, far: 26000, cellsClose: 40, cellsNear: 28, cellsFar: 16 };

// The opening sky, in world space (owner 2026-11-17): three depth rows in the start direction, seen the same on the PC view
// (about 79 degrees wide) and the phone view (about 30 degrees wide, turned 0.33 rad right). Each cloud:
// [azimuth right of the PC heading (deg), elevation of its base (deg), width (deg), height / width, heads, depth (m), grid cells]
// High row: big heaps. Middle row: medium. Low row near the horizon: small flat ones. Neighbours sit at clearly different heights.
const OPENING_SKY = [
  [-27, 14.5, 20, .32, 3, 9500, 72], [24, 13.5, 20, .31, 3, 9500, 72], [8, 19.5, 9, .09, 0, 9500, 44],
  [-14, 6.2, 13, .32, 2, 13000, 64], [1, 9.5, 15, .34, 3, 13000, 72], [-23, 5.5, 12, .28, 1, 13000, 56], [18, 8.5, 9, .3, 1, 13000, 52], [33, 5.5, 7, .3, 1, 13000, 44],
  [-34, 3.8, 7, .25, 1, 18000, 36], [-2, 4.2, 8, .22, 1, 18000, 40], [10, 3.6, 6.5, .2, 0, 18000, 36], [25, 3.6, 8, .22, 1, 18000, 36], [-17, 3.4, 6, .2, 0, 18000, 32],
  [-30, 11.2, 8, .07, 0, 12000, 40],
];

export function savannaAmbientCloudOfCell(i, j, seed) {
  const cloud = savannaCloudOfCell(i, j, seed);
  if (!cloud) return null;
  const fx = Math.cos(SAVANNA2_START_ANGLE), fz = Math.sin(SAVANNA2_START_ANGLE);
  const distance = cloud.x * fx + cloud.z * fz, across = cloud.z * fx - cloud.x * fz;
  // Reserve the opening sector for the composed opening sky, while retaining the surrounding procedural sky.
  return distance > 0 && distance < 20000 && Math.abs(across) < distance * 1.2 ? null : cloud;
}

export function savannaOpeningClouds(seed) {
  const random = mulberry(seed + 617);
  const heading = SAVANNA2_START_ANGLE + SAVANNA2_OPENING_LENS.desktopTurn, rad = Math.PI / 180;
  return OPENING_SKY.map(([az, el, wDeg, ratio, heads, depth, cells], i) => {
    const a = heading + az * rad;
    const x = Math.cos(a) * depth, z = Math.sin(a) * depth;
    const base = 25 + Math.tan(el * rad) * depth;
    const W = wDeg * rad * depth;
    // its length runs across the view direction (so its base stays level in the picture), a little crooked
    return paintedCumulus(random, { x, z, base, W, H: W * ratio, turn: heading + Math.PI / 2 + (random() - 0.5) * 0.12, heads, thin: heads ? 1 : 0.7, cells, key: 'opening-sky-' + i, pin: true });
  });
}

// grass: dense wind-swept gold-orange strokes, leaning one way with lighter combed streaks and weeds in front corners
export const PAINTED_GRASS = { base: '#d96e14', tip: '#f5b838', height: 0.65, scale: 2.5, density: 1.5, cover: 1.0, clumps: -0.1 };

// the Studio Ghibli shading look (soft painted light, warm sun) unless the address names a shader
export function paintedShaderInAddress() {
  if (!PAINTED_SAVANNA) return;
  const url = new URL(location.href);
  if (!url.searchParams.has('shader')) { url.searchParams.set('shader', 'studio'); history.replaceState(null, '', url); }
}

// day sky: saturated blue overhead, lavender haze at the horizon so the far hills turn blue-purple
export function applyPaintedSavanna(editor) {
  if (!PAINTED_SAVANNA) return;
  Object.assign(editor.palettes[0], {
    // sky colours from Savanna Contemplation's painted sky (art/layers/sky.png: top, middle, at the horizon), owner 2026-11-16
    zenith: '#03a6f4', mid: '#1cb9fa', horizon: '#43d6fb', cloud: '#fffdf2',
    sun: '#fff1d2', sunIntensity: 3.2, ambient: '#a4bae0', ambientIntensity: 1.05,
  });
  Object.assign(editor.palettes[1], PAINTED_DUSK);
  Object.assign(editor.palettes[2], WANDERLUST_NIGHT ? WANDERLUST_NIGHT_PALETTE : PAINTED_NIGHT);
  editor.sky.skyUniforms.uWanderlustNight.value = Number(WANDERLUST_NIGHT);
  editor.sky.skyUniforms.uPaintedLook.value = 1;
  editor.settings.gradientMidOffset = 0.035;
  editor.settings.gradientPower = 0.75;
  const savanna2 = new URLSearchParams(location.search).get('terrain') === 'island-savanna2';
  const portrait = innerWidth < innerHeight;
  if (savanna2) editor.settings.domeClouds = false;   // Show 3D clouds controls the single procedural layer
  if (savanna2) { editor.settings.godRays = false; editor.settings.hazeShafts = false; }   // the painted target has no sun rays or halo in the sky
  // Savanna 2 night moon (Savanna Parallax 3D night.js: a big cream full moon with a soft pale halo, up in the sky ahead):
  // the start view looks along 223.6 degrees, so the moon stands 12 degrees to the right of centre and 15 degrees up
  // (moonHeight 5400 / 20000 = tan 15 degrees); no Milky Way picture, the Parallax night has only small white stars.
  if (savanna2) Object.assign(editor.settings, { moonAzimuth: 236, moonHeight: 5400, moonSize: 1.8, moonColor: '#fbf3d2', moonBrightness: 1, moonGlow: 0.55, moonGlowRadius: 1.8, moonGlowColor: '#c9cff2', mwOpacity: 0 });
  editor.settings.cameraFov = savanna2 ? SAVANNA2_OPENING_LENS[portrait ? 'portrait' : 'desktop'] : 50;
  // Savanna 2: the far mountains are real ground 2.5-4.5 km out (2026-11-17), so the haze runs further and they show through it
  editor.settings.fogNearDist = savanna2 ? 900 : 700;
  editor.settings.fogFarDist = savanna2 ? 9000 : 3600;
  VALLEY_GROUND.uSav2Paint.value = savanna2 ? 1 : 0;   // combed gold streaks on the plain (valley-ground.js vgSav2Paint)
  editor.apply();
  nameLabelSavanna2();
  if (!savanna2) closeUpCamera();
}

// The label under the minimap says "Savanna painted" (owner 2026-11-16, was "Savanna 2") in this mode (the editor rewrites it with "Gemini" every half second,
// so a watcher puts the name back; no change to the shared editor file).
export function nameLabelSavanna2() {
  if (!PAINTED_SAVANNA) return;
  const el = document.getElementById('location-label');
  if (!el) return;
  const set = () => { if (el.textContent !== 'Savanna painted') el.textContent = 'Savanna painted'; };
  new MutationObserver(set).observe(el, { childList: true, characterData: true, subtree: true });
  set();
}

export function placeSavanna2Opening(land, camera, controls) {
  const portrait = innerWidth < innerHeight;
  const lens = SAVANNA2_OPENING_LENS;
  const heading = SAVANNA2_START_ANGLE + (portrait ? .33 : lens.desktopTurn);
  const eye = land.height(0, 0) + 1.5;   // owner 2026-11-18 "cam too high", then "lower": was +5, then +2.2, which looked down on the animals and cut off their feet
  const distance = 60;
  controls.minDistance = 1;
  controls.maxPolarAngle = Math.max(controls.maxPolarAngle, Math.PI / 2 + .09);
  camera.fov = portrait ? lens.portrait : lens.desktop;
  camera.updateProjectionMatrix();
  camera.position.set(0, eye, 0);
  controls.target.set(Math.cos(heading) * distance, eye + Math.tan(lens.pitch * Math.PI / 180) * distance, Math.sin(heading) * distance);
  controls.update();
}

// The original savanna's painted look picks a low viewpoint aimed at its own hills.
export function closeUpCamera() {
  if (!PAINTED_SAVANNA) return;
  const t = setInterval(() => {
    const inf = globalThis.__inf;
    if (!inf?.controls || !inf?.camera || !inf?.land) return;
    // wait until the game has placed its own start view (main.js go(): 420 m back, 230 m up, set after loading), then
    // replace it with the eye-level view (owner 2026-11-16: "the loading spot, the starting spot, to match target")
    const cam0 = inf.camera.position, up = cam0.y - inf.land.height(cam0.x, cam0.z);
    if ((up < 150 || Math.hypot(cam0.x, cam0.z) < 200) && (closeUpCamera.tries = (closeUpCamera.tries || 0) + 1) < 600) return;
    clearInterval(t);
    const { controls, camera, land } = inf;
    controls.minDistance = 1;
    inf.cameraPitch = 9;
    let heading = 0, bestH = -Infinity;
    for (let i = 0; i < 32; i++) {
      const a = i / 32 * Math.PI * 2;
      let h = 0; for (const d of [1500, 2000, 2500]) h += land.height(Math.cos(a) * d, Math.sin(a) * d);
      if (h > bestH) { bestH = h; heading = a; }
    }
    const gx = 0, gz = 0, g = land.height(gx, gz);
    // on a narrow (phone) screen turn a little right so the start view's big acacia (savanna2-land.js, 20 degrees right) is in it
    const turn = innerWidth < innerHeight ? 0.22 : 0;
    const dx = Math.cos(heading + turn), dz = Math.sin(heading + turn), far = 60;
    camera.fov = 50; camera.updateProjectionMatrix();
    controls.target.set(gx + dx * far, g + 1.7 + Math.tan(9 * Math.PI / 180) * far, gz + dz * far);
    camera.position.set(gx, g + 1.7, gz);
    controls.update();
  }, 200);
}
