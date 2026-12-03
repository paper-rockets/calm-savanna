// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function placeVillageLandmarks(C){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad, lotAt, dimsFor, pickKind, houseCount, placeRing}=C;
  // ---------------- 5. landmarks ----------------
  const mainPlaza = L.plazas.find(p => p.kind !== 'quay') || L.plazas[0] || null;
  function placeFacing(pz, kind, dims, extra = {}, rr = rp) {
    const off = pz.kind === 'green' ? pz.r + 5.4 : pz.r;
    const a0 = rr() * TAU;
    for (let i = 0; i < 36; i++) {
      const a = a0 + i * (TAU / 36);
      const rad = off + dims.setback + dims.d / 2;
      const o = obb(pz.x + Math.cos(a) * rad, pz.z + Math.sin(a) * rad, Math.atan2(-Math.cos(a), -Math.sin(a)), dims.w / 2, dims.d / 2);
      if (S.rectFree(o, { margin: dims.margin ?? 1.5, slope: slopeLim + 1 })) return addBuilding(kind, o, { plaza: L.plazas.indexOf(pz), frontSpace: dims.setback, doorFixed: true, ...extra });
    }
    return null;
  }
  function placeAlongMain(kind, dims, extra = {}, rr = rp) {
    const roads = L.roads.filter(r => r.kind === 'main' || r.kind === 'ring' || r.kind === 'street');
    const cands = [];
    for (const r of roads) for (let s = 4; s < r.path.len; s += 3) { const p = r.path.at(s); cands.push({ r, s, d: Math.hypot(p.x, p.z) }); }
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands.slice(0, 160)) for (const side of rr.shuffle([1, -1])) {
      const b = lotAt(c.r, c.s, side, kind, { ...dims, margin: dims.margin ?? 1.5 }, { slope: slopeLim + 1, extra: { doorFixed: true, ...extra } });
      if (b) return b;
    }
    return null;
  }
  function placeHigh(kind, size, rmin, rmax, extra = {}, rr = rp) {
    let best = null;
    for (let i = 0; i < 80; i++) {
      const a = rr() * TAU, d = rr.range(rmin, rmax) * R;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      const o = obb(x, z, rr() * TAU, size / 2, size / 2);
      if (!S.rectFree(o, { margin: 3, slope: 3, roadMargin: 2 })) continue;
      const h = h0(x, z) + rr() * 1.5;
      if (!best || h > best.h) best = { o, h };
    }
    if (!best) return null;
    const b = addBuilding(kind, best.o, { doorFixed: true, ...extra });
    const nr = S.nearestRoad(best.o.x, best.o.z, 60);
    if (nr) L.paths.push({ a: [best.o.x, best.o.z], b: [nr.c.x, nr.c.z], w: 1.4 });
    return b;
  }

  if (feat.church) {
    const small = N < 14 || type === 'hamlet';
    const dims = small ? { w: rp.range(6, 7), d: rp.range(10, 12.5), setback: 2 } : { w: rp.range(9, 11.5), d: rp.range(20, 27), setback: 2.5 };
    const kind = small ? 'chapel' : 'church';
    let ch = null;
    if (mainPlaza && mainPlaza.kind !== 'quay') ch = placeFacing(mainPlaza, kind, dims);
    if (!ch) ch = placeAlongMain(kind, dims);
    if (ch && !small && !T.savanna) {
      // churchyard with graves next to the church
      for (const side of rp.shuffle([1, -1])) {
        const cw = rp.range(9, 13), cd = ch.d * 0.75;
        const [x, z] = toWorld(ch.o, side * (ch.w / 2 + cw / 2 + 0.8), -ch.d * 0.08);
        const o = obb(x, z, ch.rot, cw / 2, cd / 2);
        if (S.rectFree(o, { margin: 0.5, slope: slopeLim })) { S.addRect(o, 'churchyard'); L.churchyards.push({ o, church: ch.id }); break; }
      }
    }
  }
  if (town && mainPlaza && (mainPlaza.kind === 'market' || mainPlaza.kind === 'square')) placeFacing(mainPlaza, 'hall', dimsFor('hall'));
  if (feat.windmill) {
    const n = themeKey === 'dutch' ? rp.int(1, 3) : (type === 'hamlet' || N > 60 ? rp.int(1, 2) : 1);
    for (let i = 0; i < n; i++) placeHigh('windmill', 7.5, 0.7, 1.25);
  }
  if (L.river && (type === 'river' || type === 'hamlet' || rp.chance(0.6))) {
    const rv = L.river;
    const p0 = rv.path.nearest(0, 0).s;
    for (let i = 0; i < 40; i++) {
      const s = p0 + rp.range(-60, 60), side = rp.sign();
      const p = rv.path.at(s);
      const w = rp.range(8, 10), d = rp.range(7, 8.5);
      const dist = rv.hw + 0.7 + w / 2;          // the wheel (0.9 m out from the wall, 2.3 m wide) then dips into the water
      const o = obb(p.x + p.nx * side * dist, p.z + p.nz * side * dist, Math.atan2(p.nz * side, -p.nx * side), w / 2, d / 2);
      if (S.rectFree(o, { margin: 1.2, slope: 3, ignoreTags: ['river'] }) && rv.path.nearest(o.x, o.z).d > rv.hw + 2) {
        addBuilding('watermill', o, { doorFixed: true }); break;
      }
    }
  }
  if (feat.tower) {
    if (type === 'hilltop' && mainPlaza) placeFacing(mainPlaza, 'tower', { w: 6, d: 6, setback: 1.5 });
    else placeHigh('tower', 6, 0.6, 1.05);
  }
  // new landmarks use their own dice, so switching them off gives back the same village as before
  const rx = makeRng(hash(seed, 'landmarks2'));
  if (feat.castle) {
    let c = null;
    for (const size of [26, 22, 18]) { c = placeHigh('castle', size, type === 'hilltop' ? 0.25 : 0.7, type === 'hilltop' ? 0.8 : 1.3, {}, rx); if (c) break; }
  }
  if (N >= 28 && type !== 'hamlet') {
    const yardW = 9, bw = rx.range(14, 16), side = rx.sign();
    const sc = placeAlongMain('school', { w: bw + yardW, d: rx.range(8, 9), setback: 2.2, margin: 1.2 }, { yardW, yardSide: side, doorX: -side * yardW / 2 }, rx)
      || placeAlongMain('school', { w: bw, d: rx.range(8, 9), setback: 2, margin: 1.2 }, {}, rx);
  }
  if (feat.markethall && mainPlaza && mainPlaza.kind !== 'quay') {
    const w = rx.range(12, 16), d = rx.range(8, 10);
    for (const scale of [1, 0.85, 0.7]) {
      if (placeFacing(mainPlaza, 'markethall', { w: w * scale, d: d * scale, setback: 2 }, {}, rx)) break;
    }
  }
  if (feat.ruins) placeHigh('ruins', 14, 0.75, 1.3, {}, rx);
  if (type === 'fishing' && L.coast) {
    const c = L.coast;
    const wig = u => noise.fbm(u / 60, 7.7, 2) * 12 * wigK;
    for (let i = 0; i < 40; i++) {
      const u = rp.sign() * rp.range(0.7, 1.05) * R;
      const off = -rp.range(3, 7);
      const x = c.tx * u + c.cx * (c.o + wig(u) + off), z = c.tz * u + c.cz * (c.o + wig(u) + off);
      // Lighthouses only belong right on open sea coasts facing wide ocean waters:
      if (cfg.heightFn) {
        let isWideSea = true;
        for (const dist of [15, 30, 55, 90]) {
          const sx = x + c.cx * dist, sz = z + c.cz * dist;
          if (h0(sx, sz) > 0.35) { isWideSea = false; break; }
        }
        if (!isWideSea || h0(x, z) > 5.5) continue; // inland dry ground or narrow stream, not ocean!
      }
      const o = obb(x, z, 0, 2.6, 2.6);
      if (S.rectFree(o, { margin: 1, slope: 4, coastM: 0.5, roadMargin: 1 })) { addBuilding('lighthouse', o, { doorFixed: true }); break; }
    }
  }

}
