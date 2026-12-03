// Every tree kind of the game (tree-data.js plants them) drawn with the sandbox's leaf-card trees (fluffy-trees.js,
// owner 2026-11-11: "remove all trees and bushes in game, replace with these"). Each kind has two looks; each look is
// one sandbox species with its own seed, scaled to the kind's height. Shore rocks (kind 10) are not plants and stay.
// The sandbox's detail levels in the game (re-copied 2026-11-12). The far levels are the same as before; the sandbox's
// "between" level (LOD 1) is used ONLY by Oak, Birch, Silver Birch, Beech/Elm and Palm, as their close level
// (owner 2026-11-12; fluffy-trees.js NO_NEAR). Every other tree keeps its full near level close up.
//   full (whole trees close to you, under ~70 m) = LOD 0 near (up to 1,960 triangles), or LOD 1 (up to 1,040) for those 5
//   level 0 (to ~175 m inside the near pieces)  = LOD 2 middle  (up to 490)
//   level 1, 2, 3 (middle pieces, far, horizon) = LOD 4 horizon (12-14)
// So every tree has 3 levels (owner 2026-11-12: "each should have 3 LOD", chose close / LOD 2 / LOD 4; LOD 3 not used).
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rockShape } from '../rocks.js';
import { PACK_TREES, PACK_BY_KIND } from '../savanna-tree-data.js';
import { loadSavannaFiles, simplifyPackGeometry } from '../savanna-trees.js';
import { loadFluffy, fluffyTree, fluffyMaterial } from './fluffy-trees.js';
import { ACACIA, paintAcaciaBark, paintAcaciaLeaves } from './fluffy-acacia.js';
import { loadAcaciaModel } from './acacia-model.js';
import { BAOBABS, BAOBAB_TUNE, loadBaobabModels } from './fluffy-baobab.js';
import { paintedStoneGeometry } from './painted-stones.js';
import { compactTreeGeometry } from './tree-lod.js';
import { PAINTED_CANOPIES, paintedCanopyGeometry, paintTreeMaterial, paintedBushMaterial } from './painted-canopy-trees.js';

// kind -> [look A, look B] sandbox species (optional third value: crown width), height in metres before each tree's own size.
// ONLY 5 species anywhere in the game (owner 2026-11-12: "Only the 5, nothing else"): Oak, Birch, Silver Birch/Aspen,
// Beech/Elm, Palm. Pines, cypress, poplars, bushes and small plants become the nearest of these (bushes = small Oak/Beech).
// kinds: 0 oak 1 birch 2 pine 3 palm 4 acacia 5 bush 6 fruit 7 dark broadleaf 8 cypress 9 cloud pine (10 = shore rock)
const BASE = [
  [['Oak', 'Beech/Elm'], 6.8], [['Birch', 'Silver Birch/Aspen'], 7.4], [['Silver Birch/Aspen', 'Beech/Elm'], 8.4], [['Palm', 'Palm'], 7.4],
  [['Oak', 'Beech/Elm', 1.35], 5.4], [['Oak', 'Beech/Elm'], 1.9], [['Oak', 'Birch'], 4.2], [['Beech/Elm', 'Oak'], 8.0],
  [['Silver Birch/Aspen', 'Birch'], 8.6], [['Silver Birch/Aspen', 'Beech/Elm'], 7.0],
];
// the bought pack kinds (savanna-tree-data.js keys) -> nearest of the 5; heights stay the pack's own
const PACK = {
  savannaAcacia: ['Oak', 'Beech/Elm', 1.4], baobab: ['Beech/Elm', 'Oak', 1.2], slenderBaobab: ['Silver Birch/Aspen', 'Beech/Elm'],
  jungleBroad: ['Beech/Elm', 'Oak'], jungleEmergent: ['Beech/Elm', 'Oak'], stranglerFig: ['Beech/Elm', 'Oak', 1.2],
  banana: ['Palm', 'Palm'], fern: ['Oak', 'Beech/Elm'], fanPalm: ['Palm', 'Palm'], fanPalmCluster: ['Palm', 'Palm'],
  packCypress: ['Silver Birch/Aspen', 'Birch'], slimOvalBlush: ['Birch', 'Silver Birch/Aspen'], slimCloud: ['Birch', 'Oak'],
  slimCloudCream: ['Birch', 'Silver Birch/Aspen'], slimWide: ['Oak', 'Birch'], slimWideBlush: ['Birch', 'Oak'],
  cotton: ['Birch', 'Silver Birch/Aspen'], dryGrass: ['Oak', 'Beech/Elm'], aloe: ['Oak', 'Beech/Elm'],
};
export const KIND_TREES = [];
BASE.forEach(([looks, h], k) => { KIND_TREES[k] = { looks, h }; });
for (const def of PACK_TREES) if (PACK[def.key]) KIND_TREES[def.kind] = { looks: PACK[def.key], h: def.height };

export const GLB_KINDS = [11, 12, 13];   // umbrella acacia, baobab, slender baobab
const ROCK = 10, ROCK_HEIGHT = 1.2, ROCK_BUDGET = [700, 150, 50, 16];
let MO = null;
async function simplifier() {
  if (MO) return MO;
  const m = await import('../vendor/meshopt_simplifier.js');   // meshoptimizer 1.3 (MIT), kept in the project
  await m.MeshoptSimplifier.ready;
  return (MO = m.MeshoptSimplifier);
}
// a granite boulder (js/rocks.js), plain colours (forests.js gives kind 10 the rock material)
function rock(num) {
  let g = rockShape(num);
  g.setAttribute('wood', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
  g.computeBoundingBox();
  const s = ROCK_HEIGHT / Math.max(0.1, g.boundingBox.max.y - g.boundingBox.min.y);
  g.translate(0, -g.boundingBox.min.y - 0.25, 0); g.scale(s, s, s);
  g = mergeVertices(g, 1e-4);
  g.computeBoundingBox();
  return g;
}
// a lighter copy of a rock with about `tris` triangles, smooth shading kept
function lighter(S, g, tris) {
  const idx = new Uint32Array(g.index.array);
  if (idx.length / 3 <= tris) return g;
  const p = g.attributes.position.array, nrm = g.attributes.normal.array, c = g.attributes.color.array;
  const att = new Float32Array(p.length * 2);
  for (let i = 0; i < p.length / 3; i++) for (let j = 0; j < 3; j++) { att[i * 6 + j] = nrm[i * 3 + j]; att[i * 6 + 3 + j] = c[i * 3 + j]; }
  let [out] = S.simplifyWithAttributes(idx, p, 3, att, 6, [0.4, 0.4, 0.4, 1, 1, 1], null, tris * 3, 0.25, []);
  if (out.length / 3 > tris * 1.6) [out] = S.simplifySloppy(idx, p, 3, null, tris * 3, 0.25);
  const h = g.clone();
  h.setIndex(new THREE.BufferAttribute(out, 1));
  return h;
}

function groundBush(g) {
  const info = g.attributes.aInfo;
  const oldIndex = g.index.array, leaves = [];
  // Leaf cards and their solid cores carry types 0 and 1. Drop the bark triangles before uploading the shape.
  for (let i = 0; i < oldIndex.length; i += 3) {
    const a = oldIndex[i], b = oldIndex[i + 1], c = oldIndex[i + 2];
    if (info.getX(a) < 1.5 && info.getX(b) < 1.5 && info.getX(c) < 1.5) leaves.push(a, b, c);
  }
  g.setIndex(new THREE.BufferAttribute(new oldIndex.constructor(leaves), 1));
  const crown = compactTreeGeometry(g);
  crown.computeBoundingBox();
  const { min, max } = crown.boundingBox;
  const height = Math.max(0.1, max.y - min.y);
  // 1.75 m tall (was 1.35): from above the bushes were flat mats barely clearing the tall grass (owner 2026-11-22 'do not
  // forget bushes they look bad'); the tree sandbox still shows them at 1.35
  crown.translate(0, -min.y, 0).scale(1.18, 1.75 / height, 1.18);
  crown.computeBoundingBox();
  crown.computeBoundingSphere();
  return crown;
}

// shapes[lod][kind * 2 + look] for game lods 0-3 (= sandbox LOD 2, 4, 4, 4), full = sandbox LOD 0 (LOD 1 for the NO_NEAR species)
let shapeLoading;
// paintedStones: Painted valley's stones in place of the granite boulders (terrain=island-sandbox, painted-stones.js)
export function buildTreeShapes(opts = {}) {
  return shapeLoading || (shapeLoading = makeTreeShapes(opts).catch(e => { shapeLoading = null; throw e; }));
}
// paintedAcacia (Savanna painted only): kind 11 umbrella acacia = the fluffy leaf-card 'Umbrella Acacia'
// (fluffy-acacia.js), matched to reference/savanna-painted/ref-6.png. Baobabs keep their stand-ins.
async function makeTreeShapes({ paintedStones = false, savannaPack = false, paintedAcacia = false, groundBushes = false } = {}) {
  const [S] = await Promise.all([simplifier(), loadFluffy()]);
  const shapes = [[], [], [], []], full = [], info = [];
  if (paintedAcacia && !savannaPack) {
    KIND_TREES[11] = { looks: [ACACIA, ACACIA], h: 8.4 }; paintAcaciaBark(fluffyMaterial(ACACIA));
    if (new URLSearchParams(location.search).get('acaciapaint') !== '0') paintAcaciaLeaves(fluffyMaterial(ACACIA));   // flat painted crown (2026-11-17); &acaciapaint=0 = the old leafy crown, to compare
    if (groundBushes) KIND_TREES[5].materialSpecies = ACACIA;
    // Painted canopies (owner 2026-11-22, tree-optimize-sandbox.html view=painted; painted-canopy-trees.js): the bushes get
    // their own copy of the acacia material first (fill edge only), then the acacia material takes the painted canopy
    if (PAINTED_CANOPIES) {
      if (groundBushes) KIND_TREES[5].material = paintedBushMaterial(fluffyMaterial(ACACIA));
      paintTreeMaterial(fluffyMaterial(ACACIA), 'acacia');
    }
    // trunk and branches from the owner's acacia model (acacia-model.js; owner approved 2026-11-16); if it fails, the code-built wood stays
    try { info.push('acacia model ' + JSON.stringify(await loadAcaciaModel())); } catch (e) { console.warn('acacia model failed, code-built wood used', e); }
  }
  // Savanna painted baobabs (owner 2026-11-16): the owner's 4 baobab models, slimmed (tools/slim-baobab.mjs, fluffy-baobab.js),
  // in the two baobab slots; this also takes the round regular stand-in trees off the island (owner: "remove the regular trees")
  if (paintedAcacia && !savannaPack) {
    try {
      await loadBaobabModels();
      KIND_TREES[12] = { looks: ['Baobab A', 'Baobab B'], h: 11 }; KIND_TREES[13] = { looks: ['Baobab C', 'Baobab D'], h: 11 };
      for (const n of Object.keys(BAOBABS)) paintAcaciaBark(fluffyMaterial(n));
      if (PAINTED_CANOPIES) for (const n of Object.keys(BAOBABS)) paintTreeMaterial(fluffyMaterial(n), 'baobab');
    } catch (e) { console.warn('baobab models failed, stand-ins used', e); }
  }   // fluffy leaf-card umbrella acacia (fluffy-acacia.js)
  KIND_TREES.forEach((t, k) => {
    if (!t) return;
    t.looks.slice(0, 2).forEach((name, v) => {
      const s = k * 2 + v;
      let L = fluffyTree(name, 11 + s, BAOBABS[name] ? BAOBAB_TUNE.height[BAOBABS[name]] : t.h, typeof t.looks[2] === 'number' ? t.looks[2] : 1);
      if (groundBushes && k === 5) {
        const [close, , middle, far, horizon] = L;
        const nearCrown = groundBush(close);
        L = [nearCrown, nearCrown, groundBush(middle), groundBush(far), groundBush(horizon)];
      }
      const own = name === ACACIA || !!BAOBABS[name], far = own ? L[3] : L[4], mid = own ? L[2] : L[4];   // own-built trees keep their far levels (the 12-triangle horizon level lost their crowns)   // the flat acacia crown vanishes in the 12-triangle horizon level (bare sticks): keep its ~100-triangle far level
      full[s] = L[0]; shapes[0][s] = own ? L[1] : L[2]; shapes[1][s] = mid;   // acacia: its wide crown needs the ~1,000-triangle level in the near pieces (470 showed big flat squares)
      shapes[2][s] = far; shapes[3][s] = far;
      // baobabs: the between copy (~8-10k triangles, real trunk shape) at every distance past close range; lighter copies
      // turned into cones (owner 2026-11-16: "not like the flight game, I don't want a shit LOD like this")
      if (BAOBABS[name]) shapes[0][s] = shapes[1][s] = shapes[2][s] = shapes[3][s] = L[1];
      // Painted canopies (painted-canopy-trees.js): each level rebuilt as the sandbox builds it (same seeds and levels:
      // close, near pieces, middle, far)
      const canopy = PAINTED_CANOPIES && paintedAcacia && !savannaPack
        ? (name === ACACIA ? 'acacia' : BAOBABS[name] ? 'baobab' : groundBushes && k === 5 ? 'bush' : null) : null;
      if (canopy) {
        const src = [full[s], shapes[0][s], shapes[1][s], shapes[2][s]];
        full[s] = paintedCanopyGeometry(S, canopy, src[0], 0);
        shapes[0][s] = paintedCanopyGeometry(S, canopy, src[1], 1);
        shapes[1][s] = paintedCanopyGeometry(S, canopy, src[2], 2);
        shapes[2][s] = shapes[3][s] = paintedCanopyGeometry(S, canopy, src[3], 3);
        // Bushes (owner 2026-11-22 "improve bush shapes, use the Painted version made by codex"): past about 80 to 100 m
        // every bush was the old 8-triangle flat-card level, so from the air the thickets were flat spiky mats. The
        // middle level now uses the Painted near-pieces bush (about 200 triangles, with its fill); only far off (levels
        // 2 and 3) do they stay 8 triangles.
        if (canopy === 'bush') shapes[1][s] = shapes[0][s];
        info.push(`${k}:${name} painted ${[full[s], shapes[0][s], shapes[1][s], shapes[2][s]].map(g => g.index.count / 3).join('/')}`);
      }
      info.push(`${k}:${name} ${L.map(g => g.index.count / 3).join('/')}`);
    });
  });
  // Savanna 2: the real 3D umbrella acacia and baobab models (assets/savanna GLBs, vertex-coloured, drawn with the
  // painted toon material) in place of the fluffy-oak stand-ins. Close = the model, middle = its low copy, far = lighter copies.
  if (savannaPack) for (const k of GLB_KINDS) {
    const def = PACK_BY_KIND[k];
    const [a, b, la, lb] = await loadSavannaFiles([...def.files, ...def.lowFiles]);
    [[a, la], [b, lb]].forEach(([hi, lo], v) => {
      const s = k * 2 + v;
      full[s] = hi; shapes[0][s] = lo;
      shapes[1][s] = simplifyPackGeometry(S, lo, 500); shapes[2][s] = shapes[3][s] = simplifyPackGeometry(S, lo, 220);
    });
    KIND_TREES[k].glb = true;
    info.push(`${k}:GLB ${def.key}`);
  }
  ['r2', 'r7'].forEach((num, v) => {
    const g = paintedStones ? paintedStoneGeometry(11 + v * 17) : rock(+num.slice(1)), s = ROCK * 2 + v;
    full[s] = g;
    ROCK_BUDGET.forEach((tris, lod) => { shapes[lod][s] = lighter(S, g, tris); });
  });
  return { shapes, full, info, paintedStones };
}
