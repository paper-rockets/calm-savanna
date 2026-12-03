// Trees from valley-sandbox (js/infinite/fluffy-trees.js), planted on the island.
// The tree generator, leaf pictures and tree materials in ./fluffy are the sandbox's own files, unchanged.
// Placement is simple and cheap: groves of woodland on gentle ground above the beach, one tree shape per species
// (random size and turn per tree), and ONE instanced mesh per species and detail level (5 species x 5 levels = 25
// draw calls at most). The meshes are refilled from the cached tree list when the camera has moved.
// Add ?trees=0 to the address to turn them off.
import * as THREE from 'three';
import { forestAt, FOREST_FRINGE } from '../world/valley-shape.js';
import { makeTreeSpec, buildTree } from './fluffy/treegen.js';
import { SPECIES } from './fluffy/species.js';
import { createTreeMaterials, sharedUniforms, setTreeStyle } from './fluffy/tree-material.js';
import { loadLeafTextures } from './fluffy/leaf-textures.js';
import { setModelData } from './fluffy/model-tree.js';
import { readGlbMesh } from './fluffy/glb-read.js';
import { setGhibliModels } from './fluffy/ghibli-models.js';
import { setModelColours } from './fluffy/palettes.js';

const PHONE = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
const STYLE = 4; // Cozy cel, the look the game had
// These species use levels 1-4 only (the sandbox's own rule)
const NO_NEAR = new Set(['Oak', 'Birch', 'Silver Birch/Aspen', 'Beech/Elm', 'Palm']);
// species and how often they come up in a grove
const MIX = [['Oak', 0.30], ['Beech/Elm', 0.22], ['Birch', 0.20], ['Silver Birch/Aspen', 0.16], ['Poplar', 0.12]];
const LEVEL_DIST = [40, 90, 220, 500]; // metres: level 0 up to here, then 1, 2, 3; beyond = level 4 (horizon)
const CAP = [300, 700, 1400, 3000, 6000]; // instances per species and level
const TILE = 128;
const RADIUS = PHONE ? 800 : 1100;
const DENSITY = PHONE ? 0.65 : 1;

const rnd = (s) => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

// smooth value noise for the groves (whole-number hash)
function hash(x, z) {
  let h = Math.imul(x | 0, 0x9E3779B1) + Math.imul(z | 0, 0x85EBCA77) | 0;
  h ^= h >>> 15; h = Math.imul(h, 0x2C1B3C6D); h ^= h >>> 12; h = Math.imul(h, 0x297A2D39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// the sandbox's per-tree colour turn (patchVertex in fluffy-trees.js): the shader wants aTree and aGrow per tree
const range = (v, d) => Array.isArray(v) ? v : [d, d];
function patchVertex(sh, sp) {
  const hue = (sp.hue ?? 0.15).toFixed(3), [s0, s1] = range(sp.sat, 1).map((v) => v.toFixed(3)), [b0, b1] = range(sp.bright, 1).map((v) => v.toFixed(3));
  sh.vertexShader = sh.vertexShader
    .replace('attribute vec4 aTree;', 'vec4 aTree;')
    .replace('attribute vec4 aGrow;', 'const vec4 aGrow = vec4(0.0, 0.0, 0.0, -1.0);')
    .replace('void main() {', `
void main() {
  #ifdef USE_INSTANCING
    vec2 fluffyAt = instanceMatrix[3].xz;
  #else
    vec2 fluffyAt = vec2(0.0);
  #endif
  vec3 fluffyHash = fract(sin(vec3(dot(fluffyAt, vec2(12.9898, 78.233)), dot(fluffyAt, vec2(39.35, 11.13)), dot(fluffyAt, vec2(73.17, 27.91)))) * 43758.5453);
  aTree = vec4((fluffyHash.x - 0.5) * 2.0 * ${hue}, mix(${s0}, ${s1}, fluffyHash.y), mix(${b0}, ${b1}, fluffyHash.z), 1.0);`);
}

function toGeometry(d) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('aInfo', new THREE.BufferAttribute(d.info, 3));
  g.setIndex(new THREE.BufferAttribute(d.index, 1));
  return g;
}

// the five levels of one tree, scaled so the closest level is `height` metres tall
function fluffyTree(name, seed, height) {
  const spec = makeTreeSpec(name, seed);
  const built = [0, 1, 2, 3, 4].map((lod) => (NO_NEAR.has(name) && lod === 0) ? null : toGeometry(buildTree(spec, lod)));
  const levels = built.map((g, lod) => g || built[lod + 1]);
  levels[0].computeBoundingBox();
  const s = height / Math.max(0.1, levels[0].boundingBox.max.y);
  for (const g of new Set(levels)) { g.scale(s, s, s); g.computeBoundingBox(); g.computeBoundingSphere(); }
  return levels;
}

async function loadAssets() {
  const get = (f) => fetch(f).then((r) => { if (!r.ok) throw Error(f + ' ' + r.status); return r; });
  const birch = get('assets/fluffy/birch-model.glb').then((r) => r.arrayBuffer()).then((b) => setModelData('birch', readGlbMesh(b, 'tree')));
  const ghibli = Promise.all([get('assets/ghibli-models/models.json').then((r) => r.json()), get('assets/ghibli-models/models.bin').then((r) => r.arrayBuffer())])
    .then(([json, bin]) => { setGhibliModels(json, bin); setModelColours(json.models); return Object.fromEntries(json.models.filter((m) => m.leafPicture).map((m) => [m.name, m.leafPicture])); });
  const fluffyLeaf = new Promise((ok, bad) => new THREE.TextureLoader().load('assets/fluffy/fluffy-leaves.png', ok, undefined, bad))
    .then((t) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; });
  const [leaves, , fluffy] = await Promise.all([ghibli, birch, fluffyLeaf]);
  return loadLeafTextures(fluffy, leaves);
}

export function createValleyTrees(scene, camera, world, sunLight) {
  const off = new URLSearchParams(location.search).get('trees') === '0';
  const group = new THREE.Group();
  group.name = 'Valley trees';
  scene.add(group);
  const state = { ready: false, buckets: [], tiles: new Map(), queue: [], lastX: 1e9, lastZ: 1e9, dirty: true, shown: 0 };
  if (off) return { group, update() {}, stats: () => ({ off: true }) };

  // sun direction and clock for the tree material, read from the scene's sun each time three draws
  const dir = new THREE.Vector3(0, 1, 0);
  Object.defineProperty(sharedUniforms.uLightDirection, 'value', {
    get() { dir.copy(sunLight.position).sub(sunLight.target ? sunLight.target.position : new THREE.Vector3()).normalize(); return dir; },
    set() {},
  });
  Object.defineProperty(sharedUniforms.uTime, 'value', { get: () => performance.now() / 1000, set() {} });

  loadAssets().then((textures) => {
    const styleEntries = {};
    MIX.forEach(([name], si) => {
      const sp = SPECIES[name];
      const h = range(sp.height, 6);
      const levels = fluffyTree(name, 11 + si * 7, (h[0] + h[1]) / 2);
      const { uniforms, leaf, levelPairs } = createTreeMaterials(name, sp, textures, STYLE);
      styleEntries[name] = { uniforms, leaf };
      for (let lod = 0; lod < 5; lod++) {
        const material = levelPairs[lod].material;
        const prev = material.onBeforeCompile;
        material.onBeforeCompile = function (sh, r) {
          prev.call(this, sh, r); patchVertex(sh, sp);
          // distance haze, the same curve and colour as the terrain, so far trees melt into it instead of staying dark
          sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `
            #include <dithering_fragment>
            {
              float _dd = distance(cameraPosition, vWorldPos);
              float _ff = clamp(1.0 - exp(-pow(_dd * 0.00022, 1.25)), 0.0, 1.0);
              // far crowns are seen as one lit mass: do not let them go nearly black (the ground's shade is lighter than theirs)
              gl_FragColor.rgb = mix(gl_FragColor.rgb, max(gl_FragColor.rgb, vec3(0.20, 0.38, 0.14)), smoothstep(90.0, 420.0, _dd));
              gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.74, 0.85, 0.96), _ff);
            }`);
        };
        material.customProgramCacheKey = () => 'gt-tree-' + name + lod;
        const mesh = new THREE.InstancedMesh(levels[lod], material, CAP[lod]);
        mesh.frustumCulled = false;
        mesh.count = 0;
        mesh.castShadow = false; mesh.receiveShadow = false;
        group.add(mesh);
        (state.buckets[si] ||= [])[lod] = mesh;
      }
    });
    setTreeStyle(STYLE, styleEntries, textures);
    state.ready = true;
  }).catch((e) => console.error('valley trees', e));

  // trees of one 128 m square: [x, y, z, size, turn, species index], planted in groves on gentle ground
  function plant(tx, tz) {
    const out = [];
    const r = rnd((tx * 73856093) ^ (tz * 19349663) ^ (world.config.seed | 0));
    const sea = world.config.seaLevel, x0 = tx * TILE, z0 = tz * TILE, N = 18, CELL = TILE / N; // a spot every 7 m, like the sandbox
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = x0 + (i + r()) * CELL, z = z0 + (j + r()) * CELL;
      const keep = r(), pick = r(), size = 0.8 + r() * 0.55, turn = r() * Math.PI * 2;
      // the sandbox's own wood rule (sandbox-land.js use.at): trees follow valley-shape.js forestAt
      const y = world.getHeightAt(x, z);
      if (y - sea < 6) continue; // not on the beach or in the sea
      const w = forestAt(x, z, y - 26);
      const per = 0.0016 * smooth(FOREST_FRINGE, 0.58, w) + 0.0084 * smooth(0.51, 0.72, w); // trees per square metre
      if (keep > per * CELL * CELL * DENSITY) continue;
      if (world.getSlopeAt(x, z) > 0.2) continue; // not on steep ground
      let acc = 0, sp = 0;
      for (let k = 0; k < MIX.length; k++) { acc += MIX[k][1]; if (pick * 1.0 < acc) { sp = k; break; } }
      out.push([x, y - 0.1, z, size * (w > 0.5 ? 1.5 : 2.1), turn, sp]); // the sandbox's size boost for woods / lone trees
    }
    return out;
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function refill(cx, cz) {
    const counts = state.buckets.map((b) => b.map(() => 0));
    const R2 = RADIUS * RADIUS;
    for (const t of state.tiles.values()) {
      for (const [x, y, z, size, turn, si] of t) {
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        const d = Math.sqrt(d2);
        const lod = d < LEVEL_DIST[0] ? 0 : d < LEVEL_DIST[1] ? 1 : d < LEVEL_DIST[2] ? 2 : d < LEVEL_DIST[3] ? 3 : 4;
        const n = counts[si][lod];
        if (n >= CAP[lod]) continue;
        q.setFromAxisAngle(up, turn);
        pos.set(x, y, z); scl.set(size, size, size);
        m.compose(pos, q, scl);
        state.buckets[si][lod].setMatrixAt(n, m);
        counts[si][lod] = n + 1;
      }
    }
    let shown = 0;
    state.buckets.forEach((b, si) => b.forEach((mesh, lod) => { mesh.count = counts[si][lod]; mesh.instanceMatrix.needsUpdate = true; shown += mesh.count; }));
    state.shown = shown;
  }

  function update() {
    if (!state.ready) return;
    const cam = camera.position;
    // plant squares near the camera, a few per frame, nearest first
    const need = [];
    const a = Math.floor((cam.x - RADIUS) / TILE), b = Math.floor((cam.x + RADIUS) / TILE), c = Math.floor((cam.z - RADIUS) / TILE), d = Math.floor((cam.z + RADIUS) / TILE);
    for (let tz = c; tz <= d; tz++) for (let tx = a; tx <= b; tx++) {
      const key = tx + ',' + tz;
      if (state.tiles.has(key)) continue;
      const dist = Math.hypot((tx + 0.5) * TILE - cam.x, (tz + 0.5) * TILE - cam.z);
      if (dist < RADIUS + TILE) need.push([dist, tx, tz, key]);
    }
    need.sort((p, r) => p[0] - r[0]);
    for (let i = 0; i < Math.min(PHONE ? 2 : 4, need.length); i++) { state.tiles.set(need[i][3], plant(need[i][1], need[i][2])); state.dirty = true; }
    // let go of squares far behind
    if (state.tiles.size > 400) for (const key of [...state.tiles.keys()]) {
      const [tx, tz] = key.split(',').map(Number);
      if (Math.hypot((tx + 0.5) * TILE - cam.x, (tz + 0.5) * TILE - cam.z) > RADIUS * 1.8) state.tiles.delete(key);
    }
    if (state.dirty || Math.hypot(cam.x - state.lastX, cam.z - state.lastZ) > 18) {
      state.dirty = need.length > 4;
      state.lastX = cam.x; state.lastZ = cam.z;
      refill(cam.x, cam.z);
    }
  }
  return { group, update, stats: () => ({ ready: state.ready, tiles: state.tiles.size, shown: state.shown }) };
}
