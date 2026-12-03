// Where the trees of one ground piece stand (made in a background worker), as ready-made instance numbers.
// Trees come from ONE fixed world grid (a spot every 7 m, nudged at random), so a tree is always in the same
// place whatever the detail level; far pieces just keep fewer of them. The land-use rules say how many grow.
import { hash } from '../rng.js';
import { PACK_TREE_KINDS, PACK_BY_KIND, PACK_KIND_BY_KEY } from '../savanna-tree-data.js';
import { roadWidth } from '../road-wear.js';

export const TREE_KINDS = PACK_TREE_KINDS;        // 0-10 legacy kinds; pack descriptors retain IDs 11 onward
export const TREE_SHAPES = TREE_KINDS * 2;        // every kind has two looks (tree-shapes.js); output k = kind * 2 + look
const STEP = 7;
export const SIZE = [1, 0.95, 1.05, 1.1, 1, 0.55, 0.62, 1.15, 1, 1, 1, ...Array(TREE_KINDS-11).fill(1)];
const r01 = (...v) => hash(...v) / 4294967296;
const BUSH_TINT = [0.78, 0.82, 0.72];   // Savanna painted bush clumps: same dark olive tint as the bush row behind the start acacia
// canopy colours (screen colours, made linear) — summer greens with a little variety per tree
const lin = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.pow(v / 255, 2.2)); };
export const TINT = [
  ['#ffffff','#d0e6b0','#b5dac8','#e6d3a1','#a9c595'], // oak: fresh, cool, olive
  ['#ffffff','#e9e4a8','#c5e0bb','#d7ead6','#b9d294'],
  ['#ffffff','#b5d0cd','#c2d6aa','#9dbdaf','#d0d7b3'], // pine stays cooler
  ['#ffffff','#d9e7b1','#b6d5be','#d7cf9f'],
  ['#ffffff','#ddd0a0','#c6d4ae','#b6c9b8','#aeb98d'],
  ['#ffffff','#c8dfaa','#aacbbc','#d5d09d'],
  ['#ffffff','#e6d4ac','#bedbac','#b6d6c4','#d5dfa4'],
  ['#ffffff','#acd0bd','#b7c7a2','#9bb6ac','#c4d4b4'],
  ['#ffffff','#acc8c2','#bfcea5','#a0b5a3'],
  ['#ffffff','#b5cfc6','#d5d1a6','#aec59e'],
  ['#ffffff','#d7d9d8','#b8bec0','#c8cbca','#a3aaac'],   // shore rocks: cool greys
  ...Array.from({length:TREE_KINDS-11},()=>['#ffffff','#e4dfc6','#d7e0cb'])
].map(l => l.map(lin));

// Test the actual ground as well as the rendered triangles. A coarse chunk can
// smooth a cliff face into a plantable slope; soil and a whole root footprint
// must still support it. Called only after the random density test.
export function rootFits(land,groundY,x,z,scale,rock=false,small=false){
 const r=rock?Math.min(2.4,.65*scale):small ? .65 : Math.min(2.8,1.5+.6*scale);
 const h=land.height(x,z),g=groundY(x,z),points=[[x+r,z],[x-r,z],[x,z+r],[x,z-r]];
 const hs=points.map(([a,b])=>land.height(a,b)),gs=points.map(([a,b])=>groundY(a,b));
 const actualSlope=Math.max(...hs.map(q=>Math.abs(q-h)))/r,drawSlope=Math.max(...gs.map(q=>Math.abs(q-g)))/r;
 if(Math.max(actualSlope,drawSlope)>(rock ? .70 : small ? .48 : .55))return false;
 if(rock)return true;
 const paint=land.macro?land.macro.getSurface(x,z,h,actualSlope,NaN):land.surface?.(x,z,h,actualSlope);
 if(paint && ((paint.rock||0)>.32 || (paint.sand||0)>.55))return false;
 if(land.macro)for(let i=0;i<points.length;i++){
  const q=land.macro.getSurface(points[i][0],points[i][1],hs[i],actualSlope,NaN);
  if((q.rock||0)>.45 || (q.sand||0)>.65)return false;
 }
 if(land.macro){const d=land.macro.coastAt(x,z);if(land.macro._cr>.22 && d-land.macro.cliffLip(x,z)<r+4)return false;}
 return Math.min(...hs)>.8;
}

// Roadside: small stones, grass clumps and the odd bush just off both edges of the land's roads (near pieces only).
// Walks each road piece this chunk owns (the same pieces ribbons-data.js builds), a spot every 2.5 m per side.
const RS_STEP = 2.5, RS_GRASS = PACK_KIND_BY_KEY.dryGrass ?? 5;
function roadside(land, x0, z0, size, groundY, stampsNear, per) {
  if (!land.roads?.piecesIn) return;
  for (const [li, ks] of land.roads.piecesIn(x0, z0, size)) {
    const L = land.roads.lines[li];
    for (const k of ks) {
      const a = L[k - 1], b = L[k];
      if (!a || !b) continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 0.01) continue;
      const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      for (let s = 0; s * RS_STEP < len; s++) for (const side of [-1, 1]) {
        const hv = hash(Math.round(a.x * 4), Math.round(a.z * 4), s * 2 + (side > 0), land.seed, 'verge');
        const pick = r01(hv, 1);
        if (pick > 0.42) continue;
        const t = (s + r01(hv, 2)) * RS_STEP / len, cx = a.x + (b.x - a.x) * t, cz = a.z + (b.z - a.z) * t;
        const kind = pick < 0.15 ? 10 : pick < 0.36 ? RS_GRASS : 5;
        const hw = (a.w + (b.w - a.w) * t) / 2 * roadWidth(cx, cz);
        const off = side * (hw + (kind === RS_GRASS ? 0.1 : 0.5) + (kind === 5 ? 1.0 : 0.6) * r01(hv, 3));
        const x = cx - dz * off, z = cz + dx * off;
        if (x < x0 - 4 || x >= x0 + size + 4 || z < z0 - 4 || z >= z0 + size + 4) continue;
        if (land.nearWater(x, z, 1.5)) continue;
        const l = stampsNear(x, z);
        if (l && l.some(q => Math.hypot(x - q.x, z - q.z) < q.E * 1.08)) continue;
        const r5 = r01(hv, 5), sc = kind === 10 ? 0.22 + 0.45 * r5 * r5 : kind === 5 ? 0.42 + 0.3 * r5 : 1.1 + 0.8 * r5;
        const rot = r01(hv, 6) * 6.2832, c = Math.cos(rot), sn = Math.sin(rot), sy = sc * (kind === 10 ? 0.6 + 0.4 * r01(hv, 7) : 0.85 + 0.3 * r01(hv, 7));
        if(!rootFits(land,groundY,x,z,sc,kind===10,true))continue;
        const y = groundY(x, z) - (kind === 10 ? 0.06 : 0.03);
        per[kind * 2 + (r01(hv, 9) < 0.5 ? 0 : 1)].m.push(c * sc, 0, -sn * sc, 0, 0, sy, 0, 0, sn * sc, 0, c * sc, 0, x, y, z, 1);
        const tint = TINT[kind][hv % TINT[kind].length], v = 0.86 + 0.24 * r01(hv, 8);
        per[kind * 2 + (r01(hv, 9) < 0.5 ? 0 : 1)].c.push(tint[0] * v, tint[1] * v, tint[2] * v);
      }
    }
  }
}

// keep = share of trees kept (1 near, fewer far), grow = their size boost (fewer but bigger reads the same from afar)
export function chunkTrees(land, x0, z0, size, groundY, keep, grow, stampsNear) {
  const per = Array.from({ length: TREE_SHAPES }, () => ({ m: [], c: [] }));
  if (!land.use) return null;
  const n = Math.ceil(size / STEP), gx0 = Math.round(x0 / STEP), gz0 = Math.round(z0 / STEP);
  const seenOrchard = new Set();
  const density = land.use.tune?.density ?? 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const GX = gx0 + i, GZ = gz0 + j, hv = hash(GX, GZ, land.seed, 'tree');
    if ((hv & 1023) / 1024 >= keep * density) continue;   // Tree density slider: thins every distance the same way
    let x = (GX + 0.15 + 0.7 * r01(hv, 1)) * STEP, z = (GZ + 0.15 + 0.7 * r01(hv, 2)) * STEP;
    if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
    const h = groundY(x, z), slope = Math.hypot(groundY(x + 2, z) - h, groundY(x, z + 2) - h) / 2;
    if (slope > 0.8) continue;
    const U = land.use.at(x, z, h, slope);
    let dens = U.trees;
    let rock = false, waterRock = false;
    if(h<0 && h>-1.6 && land.macro && land.macro._cd<-3 && land.macro._cd>-24 && land.macro._cr>.42 && r01(hv,12)<.12) {
      waterRock = true; rock = true; dens = 1;
    }
    if (U.rocks && keep >= 0.6 && r01(hv, 11) < U.rocks * STEP * STEP) { rock = true; dens = 1; }   // shore rocks: near pieces only, on the sand too
    if (h < 0.3 && !rock) continue;
    if (!rock && h < 1) continue;                      // no trees at sea level: coarse far pieces round the shore into the water
    // orchards: neat rows inside the field instead of scattered trees
    if (U.crop && U.crop.orchard) {
      const I = U.I, sp = U.crop.orchard + 1.5, ca = Math.cos(I.ang), sa = Math.sin(I.ang);
      const pu = Math.round(U.pu / sp) * sp, pv = Math.round(U.pv / (sp * 1.1)) * sp * 1.1;
      if (pu < 3 || pv < 3 || pu > I.pw - 3) continue;
      const key = Math.round(x + (pu - U.pu) * ca - (pv - U.pv) * sa) + ',' + Math.round(z + (pu - U.pu) * sa + (pv - U.pv) * ca);
      if (seenOrchard.has(key)) continue; seenOrchard.add(key);
      x += (pu - U.pu) * ca - (pv - U.pv) * sa; z += (pu - U.pu) * sa + (pv - U.pv) * ca;
      dens = 1;
    } else if (U.kind === 7 /* field border */ || (U.kind === 3 && U.edgeD < 3.5)) {
      // hedgerow trees stand on the field edge, one every 20 m or so
      if (U.edge !== 0) continue;
      dens = 0.35 / (STEP * STEP); x = U.snapX; z = U.snapZ;
    }
    if (r01(hv, 3) >= dens * STEP * STEP) continue;
    if (!rock && land.nearWater(x, z, 2.5)) continue;   // the one water rule, with a margin from the shore (rocks may sit on the beach)
    const l = stampsNear(x, z);
    if (l && l.some(s => Math.hypot(x - s.x, z - s.z) < s.E * 0.89 + 2)) continue;
    // U.bush (Savanna painted only, savanna2-land.js): this share of the spots here are bush clumps (kind 5)
    const bush = !rock && U.bush && r01(hv, 15) < U.bush;
    const kind = rock ? 10 : bush ? 5 : land.use.treeKind(r01(hv, 4));
    const def=PACK_BY_KIND[kind];
    if(def?.nearOnly && keep<.6)continue;
    const s = (waterRock ? 0.85 + 0.85 * r01(hv, 5) : rock ? 0.8 + 2.6 * r01(hv, 5) ** 2 : SIZE[kind] * (0.8 + 0.5 * r01(hv, 5)) * (def?.small?1:grow*(U.kind === 2 ? 1.22 : 1))),   // small understory retains its native scale at every distance
      rot = r01(hv, 6) * 6.2832, sy = s * (0.9 + 0.25 * r01(hv, 7));
    // Recheck after orchard / hedge snapping, including the footprint on real terrain.
    if(!rootFits(land,groundY,x,z,s,rock,!!def?.small))continue;
    // trunk base sits at the LOWEST ground round the trunk, a little deeper, so no root ever floats on a slope
    const tr = def?.small ? 0 : Math.min(1.2, 0.3 * s);
    const g0 = tr ? Math.min(groundY(x, z), groundY(x + tr, z), groundY(x - tr, z), groundY(x, z + tr), groundY(x, z - tr)) : groundY(x, z);
    const c = Math.cos(rot), sn = Math.sin(rot), y = g0 - (waterRock ? .7 : def?.small ? .02 : rock ? .42 : .3);
    const P = per[kind * 2 + (kind === 1 || r01(hv, 9) < 0.5 ? 0 : 1)];
    if (kind >= 11 && kind <= 13 && land.mode === 'island-savanna2') {   // acacias and baobabs (baobabs lean less)
      // Savanna painted acacias (owner 2026-11-16: "some variation in the canopy and placement"): each leans a little
      // its own way (up to ~4 degrees) and is stretched differently front-to-back and side-to-side (oval crowns)
      const la = r01(hv, 11) * 6.2832, lk = (kind === 11 ? 0.07 : 0.03) * r01(hv, 12), ex = s * (0.86 + 0.28 * r01(hv, 13)), ez = s * (0.86 + 0.28 * r01(hv, 14));
      P.m.push(c * ex, 0, -sn * ex, 0, Math.cos(la) * lk * sy, sy, Math.sin(la) * lk * sy, 0, sn * ez, 0, c * ez, 0, x, y, z, 1);
    } else P.m.push(c * s, 0, -sn * s, 0, 0, sy, 0, 0, sn * s, 0, c * s, 0, x, y, z, 1);
    const t = bush ? BUSH_TINT : TINT[kind][hv % TINT[kind].length], v = 0.88 + 0.24 * r01(hv, 8);
    P.c.push(t[0] * v, t[1] * v, t[2] * v);
  }
  // trees a land puts at fixed spots (Savanna painted: the one big acacia in the start view, savanna2-land.js)
  for (const t of land.use.fixedTrees?.() || []) {
    if (t.x < x0 || t.x >= x0 + size || t.z < z0 || t.z >= z0 + size) continue;
    const c = Math.cos(t.rot), sn = Math.sin(t.rot), s = t.scale, y = groundY(t.x, t.z) - 0.3 + (t.dy || 0), P = per[t.kind * 2 + t.look];
    const width = s * (t.width ?? 1);
    P.m.push(c * width, 0, -sn * width, 0, 0, s, 0, 0, sn * width, 0, c * width, 0, t.x, y, t.z, 1);
    const tn = t.tint || TINT[t.kind][0]; P.c.push(tn[0], tn[1], tn[2]);
  }
  if (keep >= 1) roadside(land, x0, z0, size, groundY, stampsNear, per);
  const out = [];
  per.forEach((p, k) => { if (p.c.length) out.push({ k, m: new Float32Array(p.m), c: new Float32Array(p.c) }); });
  return out.length ? out : null;
}
