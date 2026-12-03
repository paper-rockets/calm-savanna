// Far woods for the valley (terrain=island-sandbox), made in the far-land worker (horizon-worker.js).
// Owner 2026-11-12: the far hills looked bare from the air, "we need some LOD 4 trees there". The near trees live on
// the ground pieces (about 1.5 km round you) and shrink away sooner the higher you fly (tree-far-fade.js); past that
// the far land (horizon-terrain.js) had no trees at all. This plants the cheapest tree level (sandbox LOD 4, 12-14
// triangles) on that far land wherever the same forest rules (land.use.at -> forestAt in valley-shape.js) want woods:
// one tree per grid cell (22 m, 32 m on Fast), placed from a fixed world grid so a tree never moves, worked out once
// per 512 m block and kept. horizon-trees.js draws them and grows them in where the near trees shrink away.
import { hash } from '../rng.js';
import { FOREST_FRINGE, forestAt, islandShape } from './valley-shape.js';
import { SIZE, TINT } from './tree-data.js';

const BLOCK = 512;
const r01 = (...v) => hash(...v) / 4294967296;

// one 512 m block: flat list of trees [x, z, scale, height scale, turn, shape, r, g, b] (shape = kind * 2 + look)
function block(land, bx, bz, G) {
  const out = [], density = land.use.tune?.density ?? 1;
  const x0 = bx * BLOCK, z0 = bz * BLOCK, x1 = x0 + BLOCK, z1 = z0 + BLOCK;
  for (let gz = Math.floor(z0 / G); gz < z1 / G; gz++) for (let gx = Math.floor(x0 / G); gx < x1 / G; gx++) {
    const hv = hash(gx, gz, land.seed, 'farwood');
    if ((hv & 1023) / 1024 >= density) continue;                       // Tree density slider, as the near trees
    // anywhere in the cell (was the middle 70 %, which lined the trees up in rows from the air, owner 2026-11-13)
    const x = (gx + r01(hv, 1)) * G, z = (gz + r01(hv, 2)) * G;
    if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
    if (islandShape(x, z) < -0.06) continue;                           // open sea: skip before the costly checks
    const h = land.natural(x, z);
    if (h < 1 || forestAt(x, z, h - 26) <= FOREST_FRINGE) continue;
    const slope = Math.hypot(land.natural(x + 4, z) - h, land.natural(x, z + 4) - h) / 4;
    if (slope > 0.8) continue;
    const U = land.use.at(x, z, h, slope);
    if (r01(hv, 3) >= Math.min(1, (U.trees || 0) * G * G)) continue;
    if (land.nearWater?.(x, z, 6)) continue;
    const kind = land.use.treeKind(r01(hv, 4));
    if (kind === 10 || !TINT[kind]) continue;
    // a cell holds one tree where the near land has 2-3, so each stands a little bigger (reads as the same cover)
    const s = SIZE[kind] * (0.7 + 0.7 * r01(hv, 5)) * 1.6, t = TINT[kind][hv % TINT[kind].length], v = 0.88 + 0.24 * r01(hv, 8);
    out.push(x, z, s, s * (0.9 + 0.25 * r01(hv, 7)), r01(hv, 6) * 6.2832, kind * 2 + (kind === 1 || r01(hv, 9) < 0.5 ? 0 : 1), t[0] * v, t[1] * v, t[2] * v);
  }
  return out;
}

// all far trees within `reach` metres of (cx, cz), sitting on the drawn far land (heightAt), as per-shape instance lists
export function horizonTrees(land, cx, cz, reach, G, heightAt) {
  const key = G + '|' + JSON.stringify(land.use.tune || null) + '|' + JSON.stringify(land.use.style || null);
  if (land._farWoodsKey !== key) { land._farWoodsKey = key; land._farWoods = new Map(); }
  const per = new Map();
  const b0x = Math.floor((cx - reach) / BLOCK), b1x = Math.floor((cx + reach) / BLOCK);
  const b0z = Math.floor((cz - reach) / BLOCK), b1z = Math.floor((cz + reach) / BLOCK);
  for (let bz = b0z; bz <= b1z; bz++) for (let bx = b0x; bx <= b1x; bx++) {
    const dx = Math.max(0, Math.abs((bx + .5) * BLOCK - cx) - BLOCK / 2), dz = Math.max(0, Math.abs((bz + .5) * BLOCK - cz) - BLOCK / 2);
    if (Math.hypot(dx, dz) > reach) continue;
    const bk = bx + ',' + bz;
    let list = land._farWoods.get(bk);
    if (!list) { list = block(land, bx, bz, G); land._farWoods.set(bk, list); }
    for (let i = 0; i < list.length; i += 9) {
      const x = list[i], z = list[i + 1];
      if (Math.hypot(x - cx, z - cz) > reach) continue;
      const k = list[i + 5];
      let p = per.get(k); if (!p) per.set(k, p = { m: [], c: [] });
      const s = list[i + 2], sy = list[i + 3], c = Math.cos(list[i + 4]), sn = Math.sin(list[i + 4]);
      p.m.push(c * s, 0, -sn * s, 0, 0, sy, 0, 0, sn * s, 0, c * s, 0, x, heightAt(x, z) - 1.2, z, 1);   // a little sunk: the far land is coarse
      p.c.push(list[i + 6], list[i + 7], list[i + 8]);
    }
  }
  const trees = [...per].map(([k, p]) => ({ k, m: new Float32Array(p.m), c: new Float32Array(p.c) }));
  land.decorateChunk?.({ trees });   // the valley's own size and colour touch, exactly as on the near trees
  return trees;
}
