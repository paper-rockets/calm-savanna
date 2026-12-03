// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function placeGroundLots(C){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad}=C;
  // ---------------- 8. inn, shops, gardens, sheds, fences ----------------
  const houses = L.buildings.filter(b => b.kind === 'house' || b.kind === 'townhouse');
  if (N >= 10 && houses.length) {
    const cand = houses.filter(b => b.w >= 6.8).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    if (cand[0]) { cand[0].kind = 'inn'; cand[0].doorX = 0; }
  }
  if (N >= 15) {
    // the bakery: a house near the middle, not the inn
    const rb = makeRng(hash(seed, 'bakery'));
    const cand = L.buildings.filter(b => (b.kind === 'house' || b.kind === 'townhouse') && b.w >= 5.4).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    const pick = cand[Math.min(cand.length - 1, rb.int(0, 3))];
    if (pick) { pick.kind = 'bakery'; pick.shop = false; }
  }
  for (const b of L.buildings) {
    if ((b.kind === 'townhouse' || b.kind === 'house') && Math.hypot(b.x, b.z) < R * 0.45 && rp.chance(town ? 0.45 : 0.3)) b.shop = true;
  }
  connectHomes(L, S);
  const rg = makeRng(hash(seed, 'gardens'));
  for (const b of L.buildings) {
    if (!HOUSEY.has(b.kind) || b.kind === 'hall') continue;
    const o = b.o;
    const pG = { cottage: 0.8, house: 0.6, farmhouse: 0.5, townhouse: town ? 0.15 : 0.35, inn: 0.4 }[b.kind] ?? 0;
    if (rg() < pG) {
      const gd = rg.range(5, 10), gw = b.w + rg.range(-0.5, 2.5);
      const [x, z] = toWorld(o, rg.range(-0.6, 0.6), -(o.hd + gd / 2 + 0.35));
      const go = obb(x, z, o.rot, gw / 2, gd / 2);
      if (S.rectFree(go, { margin: 0.3, slope: slopeLim + 1, roadMargin: 0.6 })) {
        S.addRect(go, 'garden');
        L.gardens.push({ o: go, owner: b.id, kind: rg.weighted({ veg: 3, flowers: 3, lawn: 2, orchard: 1.5 }), edge: rg.weighted(T.gardenEdge) });
      }
    }
    if ((b.kind === 'cottage' || b.kind === 'house') && rg.chance(0.25)) {
      const side = rg.sign();
      const [x, z] = toWorld(o, side * (o.hw + 2.3), -o.hd * 0.4);
      const so = obb(x, z, o.rot, 1.6, 1.3);
      if (S.rectFree(so, { margin: 0.35, slope: slopeLim + 1 })) addBuilding('shed', so, { doorFixed: true, owner: b.id });
    }
    if ((b.kind === 'cottage' || b.kind === 'house') && (b.frontSpace || 0) >= 3 && rg.chance(0.4)) {
      const zf = o.hd + b.frontSpace - 0.9;
      const k = rg.weighted(T.gardenEdge);
      const a = toWorld(o, -o.hw - 0.8, zf), g1 = toWorld(o, b.doorX - 0.7, zf), g2 = toWorld(o, b.doorX + 0.7, zf), c = toWorld(o, o.hw + 0.8, zf);
      L.fences.push({ pts: [a, g1], kind: k }, { pts: [g2, c], kind: k });
    }
  }
  // ---------------- 9. fields ----------------
  const rf = makeRng(hash(seed, 'fields'));
  if (feat.fields) {
    const inner = R * (type === 'hamlet' ? 0.4 : town ? 0.85 : 0.75);
    const want = Math.round(clamp((4 * E * E - Math.PI * inner * inner) / 1300, 6, 70) * (type === 'market' ? 0.7 : 1) * (cfg.fieldDensity ?? 1));
    for (let tries = 0; tries < want * 14 && L.fields.length < want; tries++) {
      let o;
      if (L.fields.length && rf() < 0.6) {
        const f = rf.pick(L.fields).o;
        const side = rf.int(0, 3), gap = rf.range(1.4, 2.6);
        const hw = rf.range(9, 22), hd = rf.range(7, 16);
        let lx = 0, lz = 0;
        if (side === 0) { lx = f.hw + gap + hw; lz = rf.range(-0.5, 0.5) * f.hd; }
        else if (side === 1) { lx = -(f.hw + gap + hw); lz = rf.range(-0.5, 0.5) * f.hd; }
        else if (side === 2) { lz = f.hd + gap + hd; lx = rf.range(-0.5, 0.5) * f.hw; }
        else { lz = -(f.hd + gap + hd); lx = rf.range(-0.5, 0.5) * f.hw; }
        const [x, z] = toWorld(f, lx, lz);
        o = obb(x, z, f.rot + rf.range(-0.05, 0.05), hw, hd);
      } else {
        const a = rf() * TAU, d = rf.range(inner, cfg.clipR ? Math.min(E, cfg.clipR * 1.3) : E);
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        let rot = rf() * Math.PI;
        const nr = S.nearestRoad(x, z, 50);
        if (nr) { const q = nr.c.ref.path.at(nr.c.s); rot = Math.atan2(q.tx, q.tz); }
        o = obb(x, z, rot, rf.range(10, 24), rf.range(8, 17));
      }
      if (Math.hypot(o.x, o.z) < inner) continue;
      if (!S.rectFree(o, { margin: 1.2, roadMargin: 1.8, slope: 7, edge: 1 })) continue;
      L.fields.push({ id: L.fields.length, o, crop: rf.weighted(T.crops), edge: rf.weighted(T.fieldEdge), gate: rf.int(0, 3) });
      S.addRect(o, 'field');
    }
  }

  shapeFields(L);

}
