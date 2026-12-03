// Existing original village recipes, split for readable file sizes.
import { makeRng, hash, makeNoise } from './rng.js';
import { Path, chaikin, resample, obb, obbOverlap, circleObb, obbCorners, toWorld, clamp, smooth, lerp, Grid } from './geom.js';
import { THEMES, TYPE_KEYS, typeForSize, autoFeatures, villageName, baseSeason } from './themes.js';
import { makeBaseHeight, coastSd } from './terrain.js';
import { PACK_BY_KIND, PACK_KIND_BY_KEY } from './savanna-tree-data.js';
import { connectHomes } from './cozy-paths.js';
import { shapeFields } from './cozy-fields.js';
const TAU=Math.PI*2;
export function placeVillageHomes(C){
  const {L, S, cfg, seed, rp, N, type, town, themeKey, T, feat, noise, R, E, h0, wigK, slopeLim, HOUSEY, addRoad, addBuilding, branch, closedRing, addPlaza, wander, throughRoad, lotAt, dimsFor, pickKind, houseCount, placeRing}=C;
  // ---------------- 6. houses around squares, then along streets ----------------
  for (const pz of L.plazas) {
    if (pz.kind === 'quay') continue;
    const kindFn = () => (town || pz.kind === 'market') ? (rp.chance(0.8) ? 'townhouse' : 'house') : (N > 20 ? rp.weighted({ townhouse: 1, house: 2 }) : 'house');
    placeRing(pz, kindFn, Math.max(3, Math.round(N * 0.35)));
  }
  const zPasses = type === 'hamlet' ? [0.5, 0.8, 1.1, 1.35] : [0.3, 0.5, 0.7, 0.9, 1.1, 1.3];
  const rank = r => (r.kind === 'main' || r.kind === 'ring' ? 0 : r.kind === 'street' ? 1 : r.kind === 'quay' ? 9 : 2);
  fillLots();
  // a town that has run out of street frontage grows new side streets, like real towns do
  for (let grow = 0; grow < 4 && houseCount() < N * 0.95 && type !== 'hamlet'; grow++) {
    const src = L.roads.filter(r => r.kind !== 'quay' && r.kind !== 'track');
    const add = 2 + Math.floor((N - houseCount()) / 12);
    for (let i = 0; i < add; i++) branch(rp.pick(src), 0.1, 0.9, 3.6, R * rp.range(0.35, 0.7), 0.3, 'lane');
    fillLots();
  }
  function fillLots() {
  const roadOrder = [...L.roads].sort((a, b) => rank(a) - rank(b));
  outer:
  for (const zmax of zPasses) {
    for (const road of roadOrder) {
      if (road.kind === 'quay') continue;
      for (const side of [1, -1]) {
        if (type === 'fishing' && road.kind === 'main' && road.id === 0) {
          // harbour front: only build on the land side
          const p = road.path.at(road.path.len / 2);
          const sd = coastSd(L.coast, noise, p.x + p.nx * side * 8, p.z + p.nz * side * 8);
          if (sd > -8) continue;
        }
        let s = rp.range(1, 6);
        while (s < road.path.len - 2) {
          if (houseCount() >= N) break outer;
          const p = road.path.at(s);
          const dc = Math.hypot(p.x, p.z) / R;
          if (dc > zmax) { s += 4; continue; }
          const dens = town ? clamp(1.25 - dc * 0.6, 0.35, 1) : clamp(1.1 - dc * 0.75, 0.2, 0.95);
          if (rp() > dens) { s += rp.range(3, 9); continue; }
          const kind = pickKind(dc);
          const dims = dimsFor(kind);
          const b = lotAt(road, s, side, kind, dims, { jitter: true });
          s += b ? dims.w + dims.gap : 2;
        }
      }
    }
  }
  }

  // ---------------- 7. farmsteads ----------------
  function farmstead(road, s, side) {
    const p = road.path.at(s);
    const back = road.width / 2 + rp.range(12, 18);
    const cx = p.x + p.nx * side * back, cz = p.z + p.nz * side * back;
    const rot = Math.atan2(-p.nx * side, -p.nz * side);
    const yard = obb(cx, cz, rot, 8, 7);
    const fhW = rp.range(10, 12.5), fhD = rp.range(6.5, 7.5);
    const lr = rp.sign();
    const [fx, fz] = toWorld(yard, lr * (8 + fhD / 2 + 0.5), 0);
    const fh = obb(fx, fz, rot + lr * -Math.PI / 2, fhW / 2, fhD / 2);
    const bw = rp.range(12, 15), bd = rp.range(8.5, 10.5);
    const [bx, bz] = toWorld(yard, 0, -(7 + bd / 2 + 0.5));
    const barn = obb(bx, bz, rot, bw / 2, bd / 2);
    const opt = { margin: 1.2, slope: slopeLim + 0.5 };
    if (!S.rectFree(yard, opt) || !S.rectFree(fh, opt) || !S.rectFree(barn, opt)) return false;
    if (obbOverlap(yard, fh, 0.2) || obbOverlap(yard, barn, 0.2)) return false;
    S.addRect(yard, 'yard'); L.yards.push({ o: yard });
    addBuilding('farmhouse', fh, { frontSpace: 3, farm: true });
    addBuilding('barn', barn, { doorFixed: true, farm: true });
    const [sx, sz] = toWorld(yard, -lr * (8 + 2.8), -2);
    const sh = obb(sx, sz, rot + lr * Math.PI / 2, 3.4, 2.4);
    if (S.rectFree(sh, { margin: 0.4, slope: slopeLim + 1 })) addBuilding('shed', sh, { doorFixed: true, farm: true });
    const [tx, tz] = toWorld(yard, 0, 7);
    L.paths.push({ a: [tx, tz], b: [p.x, p.z], w: 3 });
    return true;
  }
  if (type !== 'farm' && !(type === 'cluster' && N <= 5) && (feat.fields || type === 'hamlet')) {
    const want = type === 'hamlet' ? clamp(Math.round(N / 3.5), 2, 7) : (N < 70 ? rp.int(0, 2) : 0);
    let made = 0;
    const roads = L.roads.filter(r => r.kind !== 'quay');
    for (let i = 0; i < 200 && made < want && roads.length; i++) {
      const r = rp.pick(roads);
      const s = rp.range(0.05, 0.95) * r.path.len;
      const p = r.path.at(s);
      const dc = Math.hypot(p.x, p.z) / R;
      if (dc < (type === 'hamlet' ? 0.25 : 0.85) || dc > 1.35) continue;
      if (farmstead(r, s, rp.sign())) made++;
    }
  }

}
