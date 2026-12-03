// Savanna 2 "Painted canopies" trees and bushes in the game (owner 2026-11-22: "trees ready, Painted" / "and bushes").
// The look was made and approved in tree-optimize-sandbox.html (view=painted, Trees chat). This file does in the game
// exactly what that sandbox does for each tree and detail level, with the sandbox's own presets:
//   acacia: leaf cards thinned (36 / 42 / 85 / 100 % by level), wood 29 % at close and near pieces, crown shaped into an
//           umbrella, a painted fill under the cards at close and near pieces, the painted canopy colours
//   baobab: crown shaped into clusters, fills inside the leaf clusters at close and near pieces (paid for by fewer cards),
//           painted canopy colours and painted bark
//   bush:   fewer, larger cards plus a painted fill at close and near pieces, the fill edge on the material
// The canopy shapes, fills and materials are the sandbox's own functions (sandbox-painted-canopies.js, not changed
// here). optimise() and cardBudgetForFill() are copied word for word from tree-optimize-sandbox.html (2026-11-22),
// because they live inside that page. &canopies=0 in the address = the game's previous trees, to compare.
import * as THREE from 'three';
import { BUSH_FILL_TRIANGLES, shapePaintedCanopy, installPaintedCanopyMaterial, addSoftCanopyFill, addBaobabCanopyFill,
  installCanopyFillEdge, installPaintedBaobabBark } from '../../sandbox-painted-canopies.js';

export const PAINTED_CANOPIES = typeof location === 'undefined' || new URLSearchParams(location.search).get('canopies') !== '0';

// ---- copied from tree-optimize-sandbox.html (S = the meshoptimizer simplifier, passed in) ----
function optimise(S, g, woodPct, leafPct, leafSize = 100, coreSize = 100) {
  if (woodPct >= 100 && leafPct >= 100 && leafSize === 100 && coreSize === 100) return g;
  const ix = g.index.array, ai = g.attributes.aInfo, pos = g.attributes.position, nrm = g.attributes.normal, uv = g.attributes.uv;
  const leafTris = [], woodTris = [];
  for (let i = 0; i < ix.length; i += 3) (ai.getX(ix[i]) < 1.5 ? leafTris : woodTris).push(ix[i], ix[i + 1], ix[i + 2]);
  // wood: meshoptimizer, smooth shading and uv kept
  let wood = new Uint32Array(woodTris);
  const target = Math.max(12, Math.round(wood.length / 3 * woodPct / 100)) * 3;
  if (woodPct < 100 && wood.length > target) {
    // The wood has texture seams (the same point stored twice). To the simplifier a seam is an open edge it must not move, so it
    // collapsed the trunks into cones. Weld the copies of each point first (one vertex per position), simplify the welded
    // mesh smoothly, and let the result point at one copy of each vertex.
    const n = pos.count, canon = new Uint32Array(n), seen = new Map(), P0 = pos.array;
    for (let i = 0; i < n; i++) {
      const key = Math.round(P0[i * 3] * 1e4) + ',' + Math.round(P0[i * 3 + 1] * 1e4) + ',' + Math.round(P0[i * 3 + 2] * 1e4);
      const f = seen.get(key); if (f === undefined) { seen.set(key, i); canon[i] = i; } else canon[i] = f;
    }
    const welded = new Uint32Array(wood.length); for (let i = 0; i < wood.length; i++) welded[i] = canon[wood[i]];
    let best = null;
    for (const err of [0.02, 0.06, 0.15, 0.4, 1]) {   // gentlest error that reaches the target
      const [o] = S.simplify(welded, P0, 3, target, err, ['Sparse']);   // Sparse: the trunk pieces are scattered through a big vertex list; without it the simplifier stalled near 90 %
      best = o; if (o.length <= target * 1.15) break;
    }
    wood = best;
  }
  // leaf cards: components of up to 6 triangles of type 0 are cards; thin them, grow the kept ones. Solid cores (type 1) stay.
  const out = g.clone(), P = Float32Array.from(pos.array);
  let leaves = new Uint32Array(leafTris);
  if (leafPct < 100 || leafSize !== 100 || coreSize !== 100) {
    const par = new Map(), find = a => { while (par.get(a) !== a) { par.set(a, par.get(par.get(a))); a = par.get(a); } return a; };
    for (let i = 0; i < leaves.length; i += 3) {
      for (let k = 0; k < 3; k++) if (!par.has(leaves[i + k])) par.set(leaves[i + k], leaves[i + k]);
      par.set(find(leaves[i]), find(leaves[i + 1])); par.set(find(leaves[i + 1]), find(leaves[i + 2]));
    }
    const comps = new Map();
    for (let i = 0; i < leaves.length; i += 3) { const c = find(leaves[i]); (comps.get(c) || comps.set(c, []).get(c)).push(i); }
    const cards = [], keep = [];
    for (const [c, list] of comps) (list.length <= 6 && ai.getX(leaves[list[0]]) < 0.5 ? cards : keep).push(list);
    cards.sort((a, b) => ((a[0] * 2654435761) >>> 0) - ((b[0] * 2654435761) >>> 0));   // fixed shuffle
    // centre and radius of a card / block
    const cen = list => {
      const vs = new Set(); for (const t of list) vs.add(leaves[t]), vs.add(leaves[t + 1]), vs.add(leaves[t + 2]);
      let cx = 0, cy = 0, cz = 0; for (const v of vs) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }
      cx /= vs.size; cy /= vs.size; cz /= vs.size;
      let r = 0; for (const v of vs) r = Math.max(r, Math.hypot(P[v * 3] - cx, P[v * 3 + 1] - cy, P[v * 3 + 2] - cz));
      return { c: [cx, cy, cz], r };
    };
    const ci = cards.map(cen);
    const target = Math.round(cards.length * leafPct / 100);
    let keptIdx = cards.map((_, i) => i);
    if (target < cards.length) {
      // Keep the crown's OUTSIDE, drop the inside first. Thinning evenly also thinned the outer shell, so the crown's outline broke
      // into loose bits ("floaters"); the inner cards are hidden behind the outer ones anyway. Each card gets a direction from the
      // crown's middle (crown squashed to a ball, so the flat acacia works too) and how far out it sits; in each of 128 directions
      // the same share of cards is kept, the outermost ones.
      // Replaced (owner 2026-11-21: still holes from above): the crown is many lumpy clumps, so "outermost per direction" dropped
      // whole clump tops. Now: look at the crown from 32 directions spread over a ball (more from above and the sides than from
      // below), draw each card as a disc into a small depth grid, and count in how many grid cells it is the front card.
      // Cards that are seen most stay; cards never seen in front (hidden inside) go first.
      const ND = 32, score = new Float32Array(cards.length), rs = ci.map(x => x.r).sort((a, b) => a - b), cell = Math.max(0.05, rs[rs.length >> 1] * 0.7);
      for (let d = 0; d < ND; d++) {
        const y = 1 - (d + 0.5) / ND * 1.6, s = Math.sqrt(1 - y * y), a = d * 2.39996;   // spiral, from the top down to a little below the side
        const dir = [Math.cos(a) * s, y, Math.sin(a) * s];
        const up = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        let ux = up[1] * dir[2] - up[2] * dir[1], uy = up[2] * dir[0] - up[0] * dir[2], uz = up[0] * dir[1] - up[1] * dir[0]; const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
        const vx = dir[1] * uz - dir[2] * uy, vy = dir[2] * ux - dir[0] * uz, vz = dir[0] * uy - dir[1] * ux;
        const front = new Map();   // cell -> [depth, card]
        ci.forEach(({ c, r }, i) => {
          const pu = c[0] * ux + c[1] * uy + c[2] * uz, pv = c[0] * vx + c[1] * vy + c[2] * vz, depth = c[0] * dir[0] + c[1] * dir[1] + c[2] * dir[2];   // bigger depth = nearer the viewer
          const rc = Math.max(1, Math.round(r * 0.8 / cell)), cu = Math.round(pu / cell), cv = Math.round(pv / cell);
          for (let a2 = -rc; a2 <= rc; a2++) for (let b2 = -rc; b2 <= rc; b2++) {
            if (a2 * a2 + b2 * b2 > rc * rc) continue;
            const key = (cu + a2) * 100003 + (cv + b2), f = front.get(key);
            if (!f || depth > f[0]) front.set(key, [depth, i]);
          }
        });
        for (const [, i] of front.values()) score[i] += 1;
      }
      keptIdx = cards.map((_, i) => i).sort((a, b) => score[b] - score[a] || a - b).slice(0, target);
    }
    const kept = keptIdx.map(i => cards[i]), grow = Math.min(1.7, 1 / Math.sqrt(leafPct / 100)) * leafSize / 100;
    const res = [];
    for (const list of keep) {
      if (coreSize === 0) continue;   // blocks removed
      if (coreSize !== 100) {
        const vs = new Set(); for (const t of list) vs.add(leaves[t]), vs.add(leaves[t + 1]), vs.add(leaves[t + 2]);
        let cx = 0, cy = 0, cz = 0; for (const v of vs) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }
        cx /= vs.size; cy /= vs.size; cz /= vs.size;
        for (const v of vs) { const k = coreSize / 100; P[v * 3] = cx + (P[v * 3] - cx) * k; P[v * 3 + 1] = cy + (P[v * 3 + 1] - cy) * k; P[v * 3 + 2] = cz + (P[v * 3 + 2] - cz) * k; }
      }
      for (const t of list) res.push(leaves[t], leaves[t + 1], leaves[t + 2]);
    }
    for (const list of kept) {
      const vs = new Set(); for (const t of list) vs.add(leaves[t]), vs.add(leaves[t + 1]), vs.add(leaves[t + 2]);
      let cx = 0, cy = 0, cz = 0; for (const v of vs) { cx += P[v * 3]; cy += P[v * 3 + 1]; cz += P[v * 3 + 2]; }
      cx /= vs.size; cy /= vs.size; cz /= vs.size;
      for (const v of vs) { P[v * 3] = cx + (P[v * 3] - cx) * grow; P[v * 3 + 1] = cy + (P[v * 3 + 1] - cy) * grow; P[v * 3 + 2] = cz + (P[v * 3 + 2] - cz) * grow; }
      for (const t of list) res.push(leaves[t], leaves[t + 1], leaves[t + 2]);
    }
    leaves = new Uint32Array(res);
  }
  const all = new Uint32Array(wood.length + leaves.length); all.set(leaves, 0); all.set(wood, leaves.length);
  out.setAttribute('position', new THREE.BufferAttribute(P, 3));
  out.setIndex(new THREE.BufferAttribute(all, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}
function cardBudgetForFill(geometry, leaf, size, fillTriangles = 170) {
  const info = geometry.getAttribute('aInfo'), index = geometry.getIndex().array;
  let cardTriangles = 0;
  for (let i = 0; i < index.length; i += 3) {
    if (info.getX(index[i]) < 0.5) cardTriangles++;
  }
  const keep = Math.max(5, leaf - Math.ceil(fillTriangles * 100 / Math.max(1, cardTriangles)));
  const growth = (percent) => Math.min(1.7, 1 / Math.sqrt(percent / 100));
  return { leaf: keep, size: size * growth(leaf) / growth(keep) };
}
// ---- end of the copy ----

// The sandbox's settings per detail level (0 close, 1 near pieces, 2 middle, 3 far), as tree-optimize-sandbox.html
// paintedPreset / canopySettings / START give them on load: acacia wood 29 % at close and near pieces (START), others 100 %.
function settingsFor(kind, src, level) {
  if (kind === 'bush') {
    if (level >= 2) return null;   // the sandbox leaves the far bush levels as they are
    const leaf = Math.min(100, level === 0 ? 54 : 62), size = 100 * (level === 0 ? 0.86 : 0.90);
    const budget = cardBudgetForFill(src, leaf, size, BUSH_FILL_TRIANGLES);
    return { wood: 100, leaf: budget.leaf, size: Math.round(budget.size), core: 100 };
  }
  if (kind === 'acacia') return { wood: level < 2 ? 29 : 100, leaf: [36, 42, 85, 100][level], size: [96, 96, 98, 100][level], core: 85 };
  const budget = level < 2 ? cardBudgetForFill(src, 100, 110) : { leaf: 100, size: 110 };
  return { wood: 100, leaf: budget.leaf, size: Math.round(budget.size), core: 100 };
}
// The fill under the leaf cards (aInfo.x about 1.25) blends into the crown (owner 2026-11-22, acacia from above: 'I do not
// like seeing the sheets ... it breaks the smoothness of the painted look'). The sandbox gives the fill real triangle
// normals, so every fill triangle and every edge pad took its own tone and showed as a flat sheet next to the cards, whose
// shading direction follows the round crown. Here, in the game only (the sandbox file is not changed), the fill takes
// the same kind of round crown direction and a tone nearer the cards' average. Geometry only, no shader change.
const BUSH_DOME = 0.16;   // how far the middle of a bush's top is raised, as a share of the bush's height (0 = the sandbox's flat lid)
const FILL_BLEND = { up: 0.7, tone: 0.4 };   // up: how much the direction leans up; tone: 0 = the fill's own tone, 1 = the cards' average
function blendFillIntoCrown(geometry, dome = 0) {
  const pos = geometry.getAttribute('position'), nor = geometry.getAttribute('normal'), info = geometry.getAttribute('aInfo');
  if (!pos || !nor || !info) return geometry;
  let cx = 0, cy = 0, cz = 0, n = 0, tone = 0, fills = 0;
  for (let i = 0; i < pos.count; i++) {
    const k = info.getX(i);
    if (k < 0.5) { cx += pos.getX(i); cy += pos.getY(i); cz += pos.getZ(i); tone += info.getY(i); n++; }
    else if (k > 1.125 && k < 1.375) fills++;
  }
  if (!n || !fills) return geometry;
  cx /= n; cy /= n; cz /= n; tone /= n;
  for (let i = 0; i < pos.count; i++) {
    const k = info.getX(i);
    if (k < 1.125 || k > 1.375) continue;
    let dx = pos.getX(i) - cx, dy = pos.getY(i) - cy, dz = pos.getZ(i) - cz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy = dy / l + FILL_BLEND.up; dz /= l;
    const m = Math.hypot(dx, dy, dz) || 1;
    nor.setXYZ(i, dx / m, dy / m, dz / m);
    info.setY(i, info.getY(i) + (tone - info.getY(i)) * FILL_BLEND.tone);
  }
  // dome (bushes): the fill is a nearly flat lid, which is what made a bush a flat mat from above. Its middle is raised
  // by dome x the crown's height, falling to nothing at its edge, so the top is a rounded mound.
  if (dome > 0) {
    let lo = Infinity, hi = -Infinity, rMax = 0;
    for (let i = 0; i < pos.count; i++) {
      const k = info.getX(i), y = pos.getY(i);
      if (k < 0.5) { if (y < lo) lo = y; if (y > hi) hi = y; }
      else if (k > 1.125 && k < 1.375) rMax = Math.max(rMax, Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz));
    }
    if (rMax > 0 && hi > lo) {
      for (let i = 0; i < pos.count; i++) {
        const k = info.getX(i);
        if (k < 1.125 || k > 1.375) continue;
        const r = Math.min(1, Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz) / rMax);
        pos.setY(i, pos.getY(i) + dome * (hi - lo) * (1 - r * r * r * r));   // flat-topped mound (1 - r^4); 1 - r^2 gave pointed tents (owner 'bushes are worse')
      }
      pos.needsUpdate = true; geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    }
  }
  nor.needsUpdate = true; info.needsUpdate = true;
  return geometry;
}
// one tree's geometry at one level, as the sandbox's previewGeometry builds it (kind: 'acacia', 'baobab' or 'bush')
export function paintedCanopyGeometry(S, kind, src, level) {
  const set = settingsFor(kind, src, level);
  if (!set) return src;
  const reduced = optimise(S, src, set.wood, set.leaf, set.size, set.core);
  const geometry = reduced === src ? src.clone() : reduced;
  if (kind === 'bush') {
    if (set.core > 0) addSoftCanopyFill(THREE, geometry, { compact: true, moreCoverage: true, amount: set.core / 100, foliage: src });
    return blendFillIntoCrown(geometry, BUSH_DOME);
  }
  shapePaintedCanopy(geometry, kind);
  if (level < 2 && set.core > 0) {
    if (kind === 'acacia') addSoftCanopyFill(THREE, geometry, { moreCoverage: true, amount: set.core / 85 });
    else addBaobabCanopyFill(THREE, geometry, set.core / 100);
    blendFillIntoCrown(geometry);
  }
  return geometry;
}

// how much of the painted (daytime) canopy colour shows: 1 by day, 0 at dusk and night, where the trees keep the game's own
// dusk and night crowns (owner 2026-11-22 "theres light where there shouldnt be light": the day colours replaced them).
// Set each frame by editor.js from the sky's dusk and night blend.
export const PAINTED_CANOPY_DAY = { value: 1 };
const STRENGTH = PAINTED_CANOPY_DAY;
// the tree materials, as the sandbox's paintedMaterial: acacia and baobab materials get the painted canopy colours (and
// the baobabs the painted bark) in place; the bushes get their own copy of the acacia material with only the fill edge
// Softness (owner 2026-11-22: 'can softness be added to trees'; savanna-lighting.js TREE_SOFT, uniform uTreeSoft declared
// by fluffy-trees.js gameLook): the painted crown's hard-edged colour patches melt into a soft version of the same crown:
// the same tone, wide gentle steps, the soft colours the Trees chat picked for its own soft canopy
// (sandbox-painted-canopies.js SOFT_CANOPY_PALETTES, copied here because that file is not ours to change).
const SOFT_CROWN = { acacia: ['#41462b', '#6b733d', '#929950', '#aaa767'], baobab: ['#4b4531', '#756b40', '#988650', '#af9a62'] };
const CROWN_OUT = 'gl_FragColor.rgb = mix(gl_FragColor.rgb, paintedLeaves, uPaintedCanopyTrial);';
const linVec = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 'vec3(' + [n >> 16, (n >> 8) & 255, n & 255].map(v => f(v).toFixed(4)).join(', ') + ')'; };
function installCrownSoftness(material, species) {
  const pal = SOFT_CROWN[species]; if (!pal || material.userData.crownSoftness) return;
  material.userData.crownSoftness = true;
  const [shade, middle, light, sun] = pal.map(linVec), prev = material.onBeforeCompile, key = material.customProgramCacheKey?.bind(material);
  material.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    // dusk and night: the day paint that blends the fill into the crown is off, and the fill showed as flat sheets
    // (owner 2026-12-02, circled them), so the fill is not drawn then
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'void main() {\n  if (uPaintedCanopyTrial < 0.5 && vInfo.x > 1.125 && vInfo.x < 1.375) discard;');
    sh.fragmentShader = sh.fragmentShader.replace(CROWN_OUT, `
        float softTone = 0.16 + 0.47 * canopyHeight + 0.15 * canopyUp + 0.10 * canopySun + 0.32 * (canopyMass - 0.5) + 0.11 * (canopyStroke - 0.5) + 0.70 * fillBrush;
        vec3 softPaint = mix(${shade}, ${middle}, smoothstep(0.10, 0.61, softTone));
        softPaint = mix(softPaint, ${light}, smoothstep(0.46, 0.87, softTone));
        softPaint = mix(softPaint, ${sun}, smoothstep(0.68, 0.99, softTone));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(paintedLeaves, softPaint, uTreeSoft), uPaintedCanopyTrial);`);
  };
  material.customProgramCacheKey = () => (key ? key() : '') + '-crown-soft-2';
}
export function paintTreeMaterial(material, species) {
  installPaintedCanopyMaterial(material, { species, strength: STRENGTH });
  installCrownSoftness(material, species);
  if (species === 'baobab') installPaintedBaobabBark(material);
  installCanopyFillEdge(material, { bush: false });
  return material;
}
export function paintedBushMaterial(acaciaMaterial) {
  const material = acaciaMaterial.clone();
  material.onBeforeCompile = acaciaMaterial.onBeforeCompile;
  material.customProgramCacheKey = acaciaMaterial.customProgramCacheKey.bind(acaciaMaterial);
  material.userData.fluffyDepth = acaciaMaterial.userData.fluffyDepth;
  installCanopyFillEdge(material, { bush: true });
  return material;
}
