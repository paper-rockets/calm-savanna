// Trees on the ground pieces: one shape per tree kind, repeated many times in a single draw (instancing).
// The positions come ready-made from the background worker (tree-data.js); this file only holds the shapes.
// Every tree, bush and small plant is a sandbox leaf-card tree (tree-shapes.js, fluffy-trees.js; owner 2026-11-11),
// four detail levels; shore rocks (kind 10) keep the rock material.
import * as THREE from 'three';
import { toonGradient } from '../toon.js';
import { coastRockMaterial } from './coast-rock-mesh.js';
import { compactTreeGeometry } from './tree-lod.js';
import { farFade } from './tree-far-fade.js';
import { fenceShapePositions } from './fence-shape.js';
import { KIND_TREES } from './tree-shapes.js';
import { TREE_SHAPES } from './tree-data.js';
import { fluffyMaterial, fluffyHedgePiece, HEDGE_SPECIES } from './fluffy-trees.js';
import { paintedStoneMaterial } from './painted-stones.js';

// plain painted material: fences, walls, sheep (and the trees' stand-in if the sandbox trees failed to load)
let plainMat = null;
export function treeMaterial() {
  if (!plainMat) { plainMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() }); plainMat.userData.shared = true; }
  return plainMat;
}
// the sandbox species drawn for tree shape s (= kind * 2 + look)
export const speciesFor = s => KIND_TREES[s >> 1]?.materialSpecies ?? KIND_TREES[s >> 1]?.looks[s & 1];
export const kindMaterial = (k) => (k >> 1) === 10 ? farFade(paintedStones ? paintedStoneMaterial() : coastRockMaterial(undefined, true))
  : KIND_TREES[k >> 1]?.glb ? treeMaterial()   // real 3D savanna models (tree-shapes.js savannaPack): painted toon, vertex colours
  : picked && KIND_TREES[k >> 1]?.material ? farFade(KIND_TREES[k >> 1].material)   // own material (Savanna 2 painted bushes, tree-shapes.js)
  : picked && speciesFor(k) ? farFade(fluffyMaterial(speciesFor(k))) : treeMaterial();

// THREE.Color turns '#rrggbb' screen colours into the linear light the renderer works in (do NOT convert twice:
// that made every tree almost black)
const C = hex => new THREE.Color(hex);
function painted(geo, hex, shadeTop = 0.28) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, c = C(hex), col = new Float32Array(p.count * 3);
  g.setAttribute('wood', new THREE.BufferAttribute(new Float32Array(p.count).fill(geo.userData.wood ? 1 : 0), 1));
  g.computeBoundingBox();
  const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - y0) / Math.max(0.01, y1 - y0), k = 1 - shadeTop + shadeTop * t * 1.25;
    col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
function merge(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), wd = new Float32Array(n);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); col.set(g.attributes.color.array, o); wd.set(g.attributes.wood.array, o / 3); o += g.attributes.position.count * 3; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3));
  m.setAttribute('wood', new THREE.BufferAttribute(wd, 1));
  return m;
}
const lump = (r, x, y, z, d, sy = 1) => new THREE.IcosahedronGeometry(r, d).scale(1, sy, 1).translate(x, y, z);

// the trees (tree-shapes.js), once they are built: picked[lod][kind * 2 + look] for lods 0-3, pickedFull = near trees
let picked = null, pickedFull = null, paintedStones = false;
export function setTreeShapes(r) {
  const compact = new WeakMap();
  picked = r.shapes.map(level => level.map(g => {
    if (!compact.has(g)) compact.set(g, compactTreeGeometry(g));
    return compact.get(g);
  }));
  pickedFull = r.full; paintedStones = !!r.paintedStones;
}
export const treeShapesReady = () => !!picked;   // horizon-trees.js waits for the real shapes
// stand-in if the trees failed to build: a small green blob, so the land still shows where woods are
let standIn = null;
export const shapeFor = (s, lod) => picked?.[lod]?.[s] || (standIn ??= merge([painted(lump(2.4, 0, 3.6, 0, 0, 0.9), '#5e9e3c')]));

// field edges: a 4 m piece of hedge / fence / stone wall (built along +x), and a sheep
let edgeShapes = null;
function railFenceGeometry() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(fenceShapePositions(), 3));
  g.computeVertexNormals();
  return g;
}
function edgePieces() {
  if (edgeShapes) return edgeShapes;
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  edgeShapes = [
    fluffyHedgePiece(),   // hedge piece, 4 m long: a row of small Beech/Elm (only 5 species, owner 2026-11-12)
    /oldfence/.test(location.search) ? merge([painted(box(0.14, 1.0, 0.14, -1.9, 0.5, 0), '#7a5a3a', 0), painted(box(4, 0.1, 0.07, 0, 0.75, 0), '#8a6a46', 0), painted(box(4, 0.1, 0.07, 0, 0.42, 0), '#8a6a46', 0)])
      : merge([painted(railFenceGeometry(), '#8a6a46', 0.3)]),   // rail fence piece from the 3d models folder
    merge([painted(box(4.05, 0.62, 0.55, 0, 0.31, 0), '#9a968a', 0.3), painted(box(4.05, 0.1, 0.62, 0, 0.66, 0), '#86847a', 0)]),
    merge([painted(lump(0.5, 0, 0.55, 0, 1, 0.75).scale(1.45, 1, 1), '#f4f2ea', 0.2), painted(box(0.26, 0.28, 0.24, 0.72, 0.68, 0), '#2e2c28', 0),
      painted(box(0.1, 0.35, 0.1, 0.35, 0.17, 0.2), '#2e2c28', 0), painted(box(0.1, 0.35, 0.1, -0.35, 0.17, -0.2), '#2e2c28', 0)]),
  ];
  return edgeShapes;
}
export function hedgeGroup(h, sphere) {
  if (!h) return null;
  const g = new THREE.Group(); g.name = 'hedges';
  h.forEach((a, type) => {
    const n = a.length / 5; if (!n) return;
    const m = new Float32Array(n * 16);
    for (let i = 0; i < n; i++) {
      const x = a[i * 5], y = a[i * 5 + 1], z = a[i * 5 + 2], ang = -a[i * 5 + 3], s = a[i * 5 + 4] / 4;
      const c = Math.cos(ang), sn = Math.sin(ang), sx = type === 3 ? 1 : s;
      m.set([c * sx, 0, -sn * sx, 0, 0, 1, 0, 0, sn, 0, c, 0, x, y - 0.05, z, 1], i * 16);
    }
    const im = new THREE.InstancedMesh(shell(edgePieces()[type]), type === 0 ? farFade(fluffyMaterial(HEDGE_SPECIES)) : treeMaterial(), n);
    im.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16);
    im.userData.bush = type === 0;
    im.boundingSphere = sphere.clone(); im.matrixAutoUpdate = false; im.castShadow = false; im.receiveShadow = true;
    g.add(im);
  });
  return g;
}

// A light wrapper per InstancedMesh around a shared tree shape (same GPU buffers, no copy). three caches the vertex
// setup per GEOMETRY, so hundreds of InstancedMeshes sharing ONE geometry redid that setup on every draw (measured:
// ~30 % of all main-thread time in flight). Free it with freeShell, never geometry.dispose() (that would delete the
// shared buffers).
export function shell(geo) {
  const g = new THREE.BufferGeometry();
  g.index = geo.index;
  for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
  for (const gr of geo.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.boundingSphere = geo.boundingSphere; g.boundingBox = geo.boundingBox;
  if (geo.userData.savannaAsset) g.userData.savannaAsset = geo.userData.savannaAsset;
  g.userData.shell = true;
  return g;
}
export function freeShell(g) { g.index = null; g.attributes = {}; g.dispose(); }

// trees for one chunk from the worker's numbers; sphere = the chunk's bounding ball (for quick culling)
export function treeGroup(trees, res, sphere) {
  if (!trees) return null;
  const lod = res >= 64 ? 0 : res >= 32 ? 1 : res >= 16 ? 2 : 3;
  const g = new THREE.Group(); g.name = 'trees';
  const inst = (geo, m, c, n, k) => {
    const im = new THREE.InstancedMesh(shell(geo), kindMaterial(k, lod), n);
    im.instanceMatrix = new THREE.InstancedBufferAttribute(m, 16);
    im.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
    im.boundingSphere = sphere.clone();
    im.userData.bush = (k >> 1) === 5; im.visible = n > 0;
    im.matrixAutoUpdate = false; im.castShadow = lod === 0; im.receiveShadow = true;   // far trees: shadows too small to see
    g.add(im);
    return im;
  };
  const near = lod === 0 && pickedFull ? [] : null;
  for (const t of trees) {
    if (t.k >= TREE_SHAPES) continue;
    const n = t.c.length / 3;
    if (n === 0) continue;
    if (!near) { const im = inst(shapeFor(t.k, lod), t.m, t.c, n, t.k); if (treeDebug.tint) tintFar(im); continue; }
    // One chunk can contain trees hundreds of metres from the camera. Keep full,
    // close and middle-detail instance buckets instead of drawing the entire chunk close.
    const coarse = inst(shapeFor(t.k, 1), new Float32Array(t.m), new Float32Array(t.c), n, t.k);
    const mid = inst(shapeFor(t.k, 0), new Float32Array(t.m.length), new Float32Array(t.c.length), n, t.k);
    const full = inst(pickedFull[t.k], new Float32Array(t.m.length), new Float32Array(t.c.length), n, t.k);
    full.count = mid.count = 0; full.visible = mid.visible = false;
    near.push({ mid, full, coarse, m: t.m, c: t.c, membership: new Uint8Array(n).fill(255) });
  }
  if (near) g.userData.near = near;
  return g;
}

// Debug (tree-debug.js): colour every tree by its level, close = red, LOD 2 = yellow, LOD 4 = blue.
// The tint goes through the per-tree colour, so it costs nothing extra; switching back restores the real colours.
export const treeDebug = { tint: false };
const TINT = [[1, 0.25, 0.2], [1, 0.9, 0.2], [0.3, 0.5, 1]];
function tintFar(im) {
  const a = im.instanceColor.array;
  if (!im.userData.realColour) im.userData.realColour = a.slice();
  if (treeDebug.tint) for (let i = 0; i < a.length; i += 3) a.set(TINT[2], i); else a.set(im.userData.realColour);
  im.instanceColor.needsUpdate = true;
}
// re-colour every tree group (after the switch changes); near groups are re-sorted on their next split
export function applyTreeTint(groups) {
  for (const g of groups) {
    if (!g) continue;
    if (g.userData.near) { for (const e of g.userData.near) e.membership.fill(255); g.userData.at = null; }
    else for (const im of g.children) tintFar(im);
  }
}
// how many trees are at each level now: [close, LOD 2, LOD 4]
export function countTreeLevels(groups) {
  const n = [0, 0, 0];
  for (const g of groups) {
    if (!g || !g.visible) continue;
    if (g.userData.near) for (const e of g.userData.near) { n[0] += e.full.count; n[1] += e.mid.count; n[2] += e.coarse.count; }
    else for (const im of g.children) n[2] += im.count;
  }
  return n;
}

// Detail follows each tree's actual 3D camera distance, including flight altitude.
// A small boundary margin keeps trees from switching back and forth as the camera bobs.
export function splitNear(g, x, z, r, cameraY = NaN, coarseRadius = Infinity) {
  const fullMargin = Math.max(2, Math.min(5, r * .035));
  const coarseMargin = Math.max(3, Math.min(7, coarseRadius * .035));
  const hasHeight = Number.isFinite(cameraY);
  for (const entry of g.userData.near) {
    const { mid, full, coarse, m, c, membership } = entry;
    const n = c.length / 3;
    let changed = false;
    for (let i = 0; i < n; i++) {
      const dx = m[i * 16 + 12] - x, dz = m[i * 16 + 14] - z;
      const dy = hasHeight ? m[i * 16 + 13] - cameraY : 0;
      const distance2 = dx * dx + dy * dy + dz * dz, previous = membership[i];
      const fullLimit = r <= 0 || previous === 255 ? r : r + (previous === 0 ? fullMargin : -fullMargin);
      const coarseLimit = previous === 255 ? coarseRadius : coarseRadius + (previous === 2 ? -coarseMargin : coarseMargin);
      const detail = fullLimit > 0 && distance2 < fullLimit * fullLimit ? 0
        : distance2 < coarseLimit * coarseLimit ? 1 : 2;
      if (previous !== detail) { membership[i] = detail; changed = true; }
    }
    if (!changed) continue;
    const meshes = [full, mid, coarse], counts = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const detail = membership[i], im = meshes[detail], at = counts[detail]++;
      im.instanceMatrix.array.set(m.subarray(i * 16, i * 16 + 16), at * 16);
      im.instanceColor.array.set(treeDebug.tint ? TINT[detail] : c.subarray(i * 3, i * 3 + 3), at * 3);
    }
    for (let detail = 0; detail < 3; detail++) {
      const im = meshes[detail]; im.count = counts[detail]; im.visible = im.count > 0;
      if (!im.count) continue;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, im.count * 16); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, im.count * 3); im.instanceColor.needsUpdate = true;
    }
  }
}
