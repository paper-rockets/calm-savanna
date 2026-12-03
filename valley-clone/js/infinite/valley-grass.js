// 3D grass blades round the camera in the valley sandbox (owner 2026-11-12: the stylized-meadow app's grass,
// near the camera, on for everyone, at human / Kiki size). Look: valley-grass-material.js; numbers and the
// dirt mask: valley-grass-look.js; live settings: valley-grass-panel.js.
//
// The ground near the camera is cut into squares (the app's tiles, 4 units). Each square gets its blades once,
// sitting exactly on the drawn ground (the same 4 m triangles chunks-data.js builds), only where the ground is
// meadow, woodland or field edge: never on crops, roads, villages, rock, sand or water. Each square has the
// app's three blade sets (close / middle / far, utils/detail.ts) and shows one by its distance.
// Off when the camera is high up. &grass=0 in the address turns it off.
import * as THREE from 'three';
import { bladeShape, makeGrassMaterial } from './valley-grass-material.js';
import { GRASS, GRASS_U, DETAIL_LEVELS, applyGrassUniforms } from './valley-grass-look.js';
import { KIND } from './landuse.js';
import { SEA } from './land.js';

const NS = 4;                               // the drawn ground's finest grid (chunks.js LODS)
const SINK = 1.0;                           // chunks-data.js SINK: ground sinks under a village's own ground
const HIGH = 100;                           // metres above the ground: higher than this, no blades (owner 2026-11-13, was 45)
const PHONE = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
const REACH_MAX = PHONE ? 60 : 100;         // metres: reach grows with height up to this (owner 2026-11-13)

const rnd = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

// bladesOff: only the ground paint under the grass (gold straw, earth), no blades (Savanna 2 draws its own, savanna-grass.js)
export function createValleyGrass({ scene, camera, getLand, bladesOff = false }) {
  let off = new URLSearchParams(location.search).get('grass') === '0';
  const group = new THREE.Group(); group.name = 'Valley grass';
  scene.add(group);
  const tiles = new Map();
  let land = null, level = null, mats = [], shapes = [], tileM = 8;

  function drop(t) { for (const m of t.meshes) { group.remove(m); m.geometry.dispose(); } }
  // (re)start: new detail level / blade numbers -> new sets, every square placed again
  function reset() {
    for (const t of tiles.values()) drop(t);
    tiles.clear();
    for (const m of mats) m.dispose();
    level = DETAIL_LEVELS[GRASS.detail] || DETAIL_LEVELS.high;
    tileM = level.tile * GRASS.unit;
    mats = level.sets.map(s => makeGrassMaterial(s[2]));
    shapes = level.sets.map(s => bladeShape(s[0] > 0 ? s[0] : GRASS.segments));
  }

  // ground height where the drawn ground is: the 4 m grid split into triangles as chunks-data.js does
  // (quad a=(i,j) b=(i+1,j) c=(i,j+1) d=(i+1,j+1), triangles a-c-b and b-c-d)
  function makeGround(x0, z0, size) {
    const gx0 = Math.floor(x0 / NS) * NS, gz0 = Math.floor(z0 / NS) * NS;
    const n = Math.ceil((x0 + size - gx0) / NS) + 1, m = Math.ceil((z0 + size - gz0) / NS) + 1, H = new Float32Array(n * m);
    const sink = land.mode === 'endless' ? .08 : SINK;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = gx0 + i * NS, z = gz0 + j * NS;
      H[j * n + i] = land.height(x, z) - sink * land.cover(x, z);
    }
    return (x, z) => {
      const u = (x - gx0) / NS, v = (z - gz0) / NS;
      const i = Math.min(n - 2, Math.max(0, Math.floor(u))), j = Math.min(m - 2, Math.max(0, Math.floor(v)));
      const fx = u - i, fz = v - j, a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
      return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
    };
  }

  // how much grass grows (0..1), on a 2 m grid over the square
  function makeCover(x0, z0, size, groundAt) {
    const G = 2, n = Math.ceil(size / G) + 1, A = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * G, z = z0 + j * G, h = groundAt(x, z);
      if (h < SEA + 0.4) continue;
      const gx = (land.height(x + NS, z) - land.height(x - NS, z)) / (2 * NS);
      const gz = (land.height(x, z + NS) - land.height(x, z - NS)) / (2 * NS);
      const slope = Math.hypot(gx, gz);
      const wet = land.waterAt ? land.waterAt(x, z, h) : NaN;
      if (Number.isFinite(wet) && wet > h - 0.3) continue;
      const kind = land.use.at(x, z, h, slope).kind;
      let a = kind === KIND.MEADOW || kind === KIND.BORDER ? 1 : kind === KIND.FOREST ? 0.75 : 0;
      if (!a) continue;
      const s = land.surface(x, z, h, slope, wet);
      if (s.crop) continue;
      a *= (1 - Math.min(1, (s.rock || 0) * 1.6)) * (1 - Math.min(1, (s.sand || 0) * 1.4)) * (1 - (s.beach || 0));
      A[j * n + i] = Math.max(0, a);
    }
    return (x, z) => {
      const u = (x - x0) / G, v = (z - z0) / G;
      const i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), fx = u - i, fz = v - j, k = j * n + i;
      return A[k] * (1 - fx) * (1 - fz) + A[k + 1] * fx * (1 - fz) + A[k + n] * (1 - fx) * fz + A[k + n + 1] * fx * fz;
    };
  }

  function build(tx, tz) {
    const T = tileM, x0 = tx * T, z0 = tz * T, k = GRASS.unit;
    const groundAt = makeGround(x0, z0, T), coverAt = makeCover(x0, z0, T, groundAt);
    const r = rnd((tx * 73856093) ^ (tz * 19349663) ^ (land.seed | 0));
    const want = Math.round(GRASS.density * level.tile * level.tile);   // blades per app unit², app tile in units
    const base = new Float32Array(want * 4), shape = new Float32Array(want * 4);
    let n = 0, lo = Infinity, hi = -Infinity;
    for (let i = 0; i < want; i++) {
      const x = x0 + r() * T, z = z0 + r() * T, turn = r() * Math.PI * 2, tilt = (r() - 0.5) * 2 * GRASS.tiltMax;
      const w = (GRASS.minWidth + r() * (GRASS.maxWidth - GRASS.minWidth)) * k, h = (GRASS.minLength + r() * (GRASS.maxLength - GRASS.minLength)) * k;
      const a = coverAt(x, z), keep = r();
      if (keep > a * 1.25) continue;             // fewer blades towards ground with no grass, then none
      const y = groundAt(x, z) - 0.02;
      base.set([x, y, z, turn], n * 4); shape.set([w, h, tilt, Math.min(1, a * 1.15)], n * 4);
      lo = Math.min(lo, y); hi = Math.max(hi, y); n++;
    }
    const t = { cx: x0 + T / 2, cz: z0 + T / 2, meshes: [], shown: -1 };
    if (!n) return t;
    const aBase = new THREE.InstancedBufferAttribute(base.slice(0, n * 4), 4);
    const aShape = new THREE.InstancedBufferAttribute(shape.slice(0, n * 4), 4);
    const top = GRASS.maxLength * k + 0.5;
    const sphere = new THREE.Sphere(new THREE.Vector3(t.cx, (lo + hi + top) / 2, t.cz), Math.hypot(T * 0.71, (hi - lo + top) / 2) + 0.5);
    const made = new Map();
    t.meshes = level.sets.map((s, i) => {
      const key = s.join();
      if (made.has(key)) return made.get(key);   // "Full": one set used at every distance
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', shapes[i].pos); g.setAttribute('normal', shapes[i].nor); g.setIndex(shapes[i].idx);
      g.setAttribute('aBase', aBase); g.setAttribute('aShape', aShape);
      g.instanceCount = Math.max(1, Math.round(n * s[1]));
      g.boundingSphere = sphere;
      const m = new THREE.Mesh(g, mats[i]);
      m.receiveShadow = true; m.castShadow = false; m.visible = false; m.matrixAutoUpdate = false;
      group.add(m); made.set(key, m);
      return m;
    });
    return t;
  }

  const clock = performance.now(), sunDir = new THREE.Vector3();
  let sun = null;
  function update() {
    const L = getLand();
    if (L !== land) { land = L; reset(); }
    const cam = camera.position, k = GRASS.unit;
    GRASS_U.uGrassTime.value = ((performance.now() - clock) / 1000) % 3600;
    GRASS_U.uGrassCam.value.copy(cam);
    if (!sun || !sun.parent) { sun = null; scene.traverse(o => { if (!sun && o.isDirectionalLight && o.castShadow) sun = o; }); }
    if (sun) {
      sunDir.subVectors(sun.getWorldPosition(sunDir), sun.target.getWorldPosition(new THREE.Vector3())).normalize();
      GRASS_U.uSunDir.value.copy(sunDir); GRASS_U.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    }
    GRASS_U.uGrassOn.value = off || !land ? 0 : 1;
    if (off || !land) { group.visible = false; return; }
    const up = Math.max(0, cam.y - Math.max(land.height(cam.x, cam.z), SEA));
    group.visible = up < HIGH && !bladesOff;
    if (up >= HIGH) { GRASS_U.uGrassReach.value = GRASS.reach * k; return; }
    // higher up, blades reach further out so there is grass ahead, not only below; the close / middle / far
    // set is picked by the real (3D) distance, so from high up the thinner far set is used
    const R0 = GRASS.reach * k, R = Math.max(R0, Math.min(REACH_MAX, R0 + up * 0.9)), T = tileM, near = level.near * k, mid = level.mid * k;
    GRASS_U.uGrassReach.value = R;
    if (bladesOff) { GRASS_U.uGrassReach.value = Math.max(R, 140); return; }   // ground paint only, reaching past the tall grass's far ring (90 m) so it fades out beyond the blades
    const ax = Math.floor((cam.x - R) / T), bx = Math.floor((cam.x + R) / T), az = Math.floor((cam.z - R) / T), bz = Math.floor((cam.z + R) / T);
    // build the missing squares, nearest first, a few per frame
    const need = [];
    for (let tz = az; tz <= bz; tz++) for (let tx = ax; tx <= bx; tx++) {
      const d = Math.hypot((tx + 0.5) * T - cam.x, (tz + 0.5) * T - cam.z);
      if (d > R + T * 0.71) continue;
      const key = tx + ',' + tz;
      if (!tiles.has(key)) need.push([d, tx, tz, key]);
    }
    need.sort((a, b) => a[0] - b[0]);
    const per = need.length && need[0][0] < near ? (PHONE ? 2 : 4) : (PHONE ? 1 : 2);
    for (let i = 0; i < Math.min(per, need.length); i++) tiles.set(need[i][3], build(need[i][1], need[i][2]));
    // pick each square's set; let go of squares well out of reach
    for (const [key, t] of tiles) {
      const d = Math.hypot(t.cx - cam.x, t.cz - cam.z);
      if (d > R + T * 3) { drop(t); tiles.delete(key); continue; }
      const d3 = Math.hypot(d, up);
      const want = d > R + T * 0.71 ? -1 : d3 < near ? 0 : d3 < mid ? 1 : 2;
      if (want === t.shown) continue;
      for (const m of t.meshes) m.visible = false;
      if (want >= 0 && t.meshes[want]) t.meshes[want].visible = true;
      t.shown = want;
    }
  }
  // its own frame loop, so main.js only has to create it
  const tick = () => { try { update(); } catch (e) { console.error('valley grass', e); } requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return {
    group, update, tiles, camera, getLand,
    setOn: v => { off = !v; },
    // after a setting changed: rebuild = blade numbers changed, so place every square again
    changed: rebuild => { applyGrassUniforms(); if (rebuild && land) reset(); },
  };
}
